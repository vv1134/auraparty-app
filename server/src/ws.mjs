import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { verifyToken } from './auth.mjs';
import { QUIZ_BANK, WORD_PUZZLES } from './config.mjs';

function checkTttWinner(board) {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return board.every(Boolean) ? 'DRAW' : null;
}

/**
 * Attaches a real-time WebSocket server for room chats, live seat/gift sync, and safe mini-games.
 */
export function attachWebSocketServer({ server, db, jwtSecret }) {
  const wss = new WebSocketServer({ noServer: true });
  const roomSockets = new Map(); // roomId -> Set<WebSocket>
  const roomGames = new Map(); // roomId -> { quiz, ttt, word }

  function attachUpgradeServer(httpOrHttpsServer) {
    httpOrHttpsServer.on('upgrade', (req, socket, head) => {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    });
  }
  attachUpgradeServer(server);

  function getOrInitGameState(roomId) {
    if (!roomGames.has(roomId)) {
      roomGames.set(roomId, {
        quiz: { active: false, index: 0, question: null, answeredBy: {}, scores: {} },
        ttt: {
          active: false,
          board: Array(9).fill(null),
          playerX: null,
          playerO: null,
          turn: 'X',
          winner: null,
        },
        word: { active: false, index: 0, puzzle: null, winnerName: null },
      });
    }
    return roomGames.get(roomId);
  }

  function broadcastToRoom(roomId, payload, excludeWs = null) {
    const set = roomSockets.get(roomId);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client !== excludeWs && client.readyState === 1) {
        client.send(raw);
      }
    }
  }

  function sendToUserInRoom(roomId, targetUserId, payload) {
    const set = roomSockets.get(roomId);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client.user?.id === targetUserId && client.readyState === 1) {
        client.send(raw);
      }
    }
  }

  function leaveCurrentRoom(ws) {
    if (!ws.roomId) return;
    const prevRoomId = ws.roomId;
    const set = roomSockets.get(prevRoomId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) roomSockets.delete(prevRoomId);
    }
    if (ws.user?.id) {
      broadcastToRoom(prevRoomId, {
        type: 'rtc_peer_stopped',
        roomId: prevRoomId,
        fromUserId: ws.user.id,
      });
    }
    ws.hasMic = false;
    ws.roomId = null;
  }

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws', 'http://localhost');
    const token = reqUrl.searchParams.get('token') || '';
    const payload = verifyToken(token, jwtSecret);

    if (!payload?.sub) {
      ws.close(4001, 'Unauthorized');
      return;
    }
    const user = db.prepare('SELECT id, uid, name, avatar_url, vip_level, is_banned, can_chat, can_speak FROM users WHERE id = ?').get(payload.sub);
    if (!user || user.is_banned) {
      ws.close(4001, 'Unauthorized or suspended');
      return;
    }

    ws.user = user;
    ws.roomId = null;
    ws.hasMic = false;

    ws.on('message', (buf) => {
      let msg;
      try {
        msg = JSON.parse(buf.toString('utf8'));
      } catch {
        return;
      }

      if (msg.type === 'join_room' && msg.roomId) {
        const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(msg.roomId);
        if (!room) return;
        leaveCurrentRoom(ws);
        ws.roomId = room.id;
        ws.hasMic = false;
        if (!roomSockets.has(room.id)) roomSockets.set(room.id, new Set());
        roomSockets.get(room.id).add(ws);

        const games = getOrInitGameState(room.id);
        ws.send(JSON.stringify({ type: 'game_state', roomId: room.id, games: sanitizeGameState(games) }));

        const existingPeers = [];
        for (const client of roomSockets.get(room.id)) {
          if (client !== ws && client.user?.id) {
            existingPeers.push({
              userId: client.user.id,
              name: client.user.name,
              hasMic: Boolean(client.hasMic),
            });
          }
        }
        ws.send(JSON.stringify({ type: 'rtc_room_peers', roomId: room.id, peers: existingPeers }));
        broadcastToRoom(
          room.id,
          {
            type: 'rtc_hello',
            roomId: room.id,
            fromUserId: user.id,
            fromName: user.name,
            hasMic: false,
          },
          ws
        );

        const sysMsg = {
          id: `sys_${crypto.randomUUID()}`,
          room_id: room.id,
          user_id: user.id,
          sender_name: user.name,
          sender_avatar: user.avatar_url,
          sender_vip: user.vip_level,
          type: 'system',
          content: `${user.name} enters the room`,
          created_at: new Date().toISOString(),
        };
        broadcastToRoom(room.id, { type: 'chat_message', roomId: room.id, message: sysMsg });
        return;
      }

      if (!ws.roomId) return;
      const roomId = ws.roomId;
      const games = getOrInitGameState(roomId);

      if (msg.type === 'chat') {
        const freshPerms = db.prepare('SELECT is_banned, can_chat FROM users WHERE id = ?').get(user.id);
        if (!freshPerms || freshPerms.is_banned || !freshPerms.can_chat) {
          ws.send(JSON.stringify({ type: 'error_notice', error: 'Chat permission restricted by Admin' }));
          return;
        }
        const text = String(msg.content || '').trim().slice(0, 240);
        if (!text) return;
        const msgId = `msg_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
           VALUES (?, ?, ?, 'chat', ?, '{}', ?)`
        ).run(msgId, roomId, user.id, text, now);

        broadcastToRoom(roomId, {
          type: 'chat_message',
          roomId,
          message: {
            id: msgId,
            room_id: roomId,
            user_id: user.id,
            sender_name: user.name,
            sender_avatar: user.avatar_url,
            sender_vip: user.vip_level,
            type: 'chat',
            content: text,
            created_at: now,
          },
        });
        return;
      }

      // Safe Social Mini-Game 1: Live Quiz / Trivia
      if (msg.type === 'quiz_start') {
        const nextIdx = games.quiz.question ? (games.quiz.index + 1) % QUIZ_BANK.length : 0;
        games.quiz = {
          active: true,
          index: nextIdx,
          question: QUIZ_BANK[nextIdx],
          answeredBy: {},
          scores: games.quiz.scores || {},
        };
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'quiz_answer' && games.quiz.active && games.quiz.question) {
        if (games.quiz.answeredBy[user.id] !== undefined) return;
        const choice = Number(msg.optionIndex);
        const correct = choice === games.quiz.question.answerIndex;
        games.quiz.answeredBy[user.id] = { choice, correct };
        if (correct) {
          games.quiz.scores[user.name] = (games.quiz.scores[user.name] || 0) + 10;
          db.prepare('UPDATE users SET xp = xp + 10 WHERE id = ?').run(user.id);
        }
        broadcastToRoom(roomId, {
          type: 'game_state',
          roomId,
          games: sanitizeGameState(games),
          lastQuizEvent: { userName: user.name, correct },
        });
        return;
      }

      // Safe Social Mini-Game 2: 1v1 Tic-Tac-Toe
      if (msg.type === 'ttt_start') {
        games.ttt = {
          active: true,
          board: Array(9).fill(null),
          playerX: { id: user.id, name: user.name },
          playerO: null,
          turn: 'X',
          winner: null,
        };
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'ttt_join' && games.ttt.active && !games.ttt.playerO) {
        if (games.ttt.playerX?.id === user.id) return;
        games.ttt.playerO = { id: user.id, name: user.name };
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'ttt_move' && games.ttt.active && !games.ttt.winner) {
        const idx = Number(msg.cellIndex);
        if (idx < 0 || idx > 8 || games.ttt.board[idx]) return;
        const symbol =
          games.ttt.playerX?.id === user.id
            ? 'X'
            : games.ttt.playerO?.id === user.id
            ? 'O'
            : null;
        if (!symbol || symbol !== games.ttt.turn) return;

        games.ttt.board[idx] = symbol;
        games.ttt.winner = checkTttWinner(games.ttt.board);
        games.ttt.turn = symbol === 'X' ? 'O' : 'X';
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      // Safe Social Mini-Game 3: Word Guess / Emoji Puzzle
      if (msg.type === 'word_start') {
        const nextIdx = games.word.puzzle ? (games.word.index + 1) % WORD_PUZZLES.length : 0;
        games.word = {
          active: true,
          index: nextIdx,
          puzzle: WORD_PUZZLES[nextIdx],
          winnerName: null,
        };
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'word_guess' && games.word.active && games.word.puzzle && !games.word.winnerName) {
        const guess = String(msg.guess || '').trim().toUpperCase();
        if (guess === games.word.puzzle.word) {
          games.word.winnerName = user.name;
          db.prepare('UPDATE users SET xp = xp + 15 WHERE id = ?').run(user.id);
          broadcastToRoom(roomId, {
            type: 'game_state',
            roomId,
            games: sanitizeGameState(games),
          });
        } else {
          ws.send(JSON.stringify({ type: 'word_guess_feedback', correct: false, guess }));
        }
        return;
      }

      // Live Reaction emoji pulse
      if (msg.type === 'reaction' && msg.emoji) {
        const allowed = ['👏', '❤️', '🔥', '😂', '👑', '🎉'];
        const emoji = String(msg.emoji);
        if (allowed.includes(emoji)) {
          broadcastToRoom(roomId, {
            type: 'reaction',
            roomId,
            userId: user.id,
            userName: user.name,
            emoji,
          });
        }
        return;
      }

      // Live Voice Chat (WebRTC Signaling Relay)
      if (msg.type === 'rtc_hello') {
        const fresh = db.prepare('SELECT is_banned, can_speak FROM users WHERE id = ?').get(user.id);
        ws.hasMic = Boolean(msg.hasMic) && Boolean(fresh && !fresh.is_banned && fresh.can_speak);
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_hello',
            roomId,
            fromUserId: user.id,
            fromName: user.name,
            hasMic: ws.hasMic,
          },
          ws
        );
        return;
      }

      if (msg.type === 'rtc_stopped') {
        ws.hasMic = false;
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_peer_stopped',
            roomId,
            fromUserId: user.id,
          },
          ws
        );
        return;
      }

      if (msg.type === 'rtc_speaking') {
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_speaking',
            roomId,
            userId: user.id,
            isSpeaking: Boolean(msg.isSpeaking),
          },
          ws
        );
        return;
      }

      if (
        (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') &&
        msg.targetUserId
      ) {
        sendToUserInRoom(roomId, String(msg.targetUserId), {
          type: msg.type,
          roomId,
          fromUserId: user.id,
          ...(msg.sdp ? { sdp: msg.sdp } : {}),
          ...(msg.candidate ? { candidate: msg.candidate } : {}),
        });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
    });
  });

  return { wss, broadcastToRoom, attachUpgradeServer };
}

function sanitizeGameState(games) {
  return {
    quiz: games.quiz.question
      ? {
          active: games.quiz.active,
          question: {
            id: games.quiz.question.id,
            question: games.quiz.question.question,
            options: games.quiz.question.options,
            answerIndex: games.quiz.question.answerIndex,
          },
          answeredCount: Object.keys(games.quiz.answeredBy).length,
          scores: games.quiz.scores,
        }
      : { active: false, question: null, answeredCount: 0, scores: {} },
    ttt: games.ttt,
    word: games.word.puzzle
      ? {
          active: games.word.active,
          emojis: games.word.puzzle.emojis,
          hint: games.word.puzzle.hint,
          length: games.word.puzzle.word.length,
          winnerName: games.word.winnerName,
          revealedWord: games.word.winnerName ? games.word.puzzle.word : null,
        }
      : { active: false },
  };
}
