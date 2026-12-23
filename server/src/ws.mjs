import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { finishHostSession } from './db.mjs';
import { verifyToken } from './auth.mjs';
import { ANIMATED_STICKERS, QUIZ_BANK, WORD_PUZZLES } from './config.mjs';
import { recomputeRoomLevel } from './db.mjs';
import { recordEventProgress } from './eventsEngine.mjs';
import { hasGopGopCard, isSheruBhaiUser } from './sheru.mjs';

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
  let aiCastEngine = null;
  function setAiCastEngine(engine) {
    aiCastEngine = engine;
  }
  const roomSockets = new Map(); // roomId -> Set<WebSocket>
  const userSockets = new Map(); // userId -> Set<WebSocket>
  const roomGames = new Map(); // roomId -> { quiz, ttt, word, party }
  const roomVisitedUsers = new Map(); // roomId -> Set<userId> for fair per-visitor heat boosts
  const roomRecentEntrances = new Map(); // `${roomId}:${userId}` -> timestampMs to stop duplicate vehicle replays
  const roomVideoStates = new Map(); // roomId -> { active, videoId, title, updatedBy, updatedAt }
  const roomMusicStates = new Map(); // roomId -> { active, audioUrl, title, isPlaying, basePositionSec, updatedAtMs, djId, djName }
  const pkTimers = new Map(); // roomId -> Timeout handle
  const pkVoteCooldowns = new Map(); // `${roomId}:${userId}` -> timestampMs

  function parseRoomVideoSource(raw) {
    const rawStr = String(raw || '').trim();
    if (!rawStr) return null;
    const urlMatch = rawStr.match(/https?:\/\/[^\s"'<>]+/i);
    const str = urlMatch ? urlMatch[0] : rawStr;
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
      return { provider: 'youtube', videoId: str, mediaUrl: '' };
    }
    try {
      const normalized = str.startsWith('http://') || str.startsWith('https://') ? str : `https://${str}`;
      const u = new URL(normalized);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') {
        const id = u.pathname.replace(/^\/+/, '').split('/')[0];
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? { provider: 'youtube', videoId: id, mediaUrl: '' } : null;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        const v = u.searchParams.get('v');
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return { provider: 'youtube', videoId: v, mediaUrl: '' };
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0]) && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
          return { provider: 'youtube', videoId: parts[1], mediaUrl: '' };
        }
        return null;
      }
      if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const match = u.pathname.match(/\/(?:video\/)?(\d{5,15})/);
        if (match) return { provider: 'vimeo', videoId: match[1], mediaUrl: '' };
        return null;
      }
      if (host === 'dailymotion.com' || host === 'dai.ly') {
        const match = host === 'dai.ly'
          ? u.pathname.match(/\/([a-zA-Z0-9]+)/)
          : u.pathname.match(/\/video\/([a-zA-Z0-9]+)/);
        if (match) return { provider: 'dailymotion', videoId: match[1], mediaUrl: '' };
        return null;
      }
      if (host === 'drive.google.com') {
        const mFile = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
        const qId = u.searchParams.get('id');
        const gid = mFile?.[1] || (qId && /^[a-zA-Z0-9_-]+$/.test(qId) ? qId : '');
        if (gid) return { provider: 'gdrive', videoId: gid, mediaUrl: '' };
        return null;
      }
      if (u.protocol === 'https:') {
        return { provider: 'direct_video', videoId: u.toString(), mediaUrl: u.toString() };
      }
    } catch {
      // Ignore malformed URLs
    }
    return null;
  }

  function serializeVideoState(video) {
    if (!video || !video.active) return { active: false };
    const now = Date.now();
    const elapsed = video.isPlaying ? Math.max(0, (now - (video.updatedAtMs || now)) / 1000) : 0;
    const currentPositionSec = Math.max(0, Math.floor((video.basePositionSec || 0) + elapsed));
    return {
      ...video,
      currentPositionSec,
      serverNowMs: now,
    };
  }

  function serializeMusicState(music) {
    if (!music || !music.active) return { active: false };
    const now = Date.now();
    const elapsed = music.isPlaying ? Math.max(0, (now - (music.updatedAtMs || now)) / 1000) : 0;
    const currentPositionSec = Math.max(0, Math.floor((music.basePositionSec || 0) + elapsed));
    return {
      ...music,
      currentPositionSec,
      serverNowMs: now,
    };
  }

  function parseRoomAudioUrl(raw) {
    const str = String(raw || '').trim();
    if (!str || str.length > 500) return '';
    if (str.startsWith('/uploads/') || str.startsWith('/assets/audio/')) return str;
    try {
      const u = new URL(str);
      if (u.protocol === 'https:') return u.toString();
    } catch {}
    return '';
  }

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
        party: {
          teamPk: {
            active: false,
            mode: 'team',
            title: 'Aura PK Battle',
            startsAt: 0,
            endsAt: 0,
            redScore: 0,
            blueScore: 0,
            leftVotes: 0,
            rightVotes: 0,
            leftUserId: '',
            leftName: '',
            leftAvatar: '',
            rightUserId: '',
            rightName: '',
            rightAvatar: '',
          },
          vote: { active: false, question: '', options: [], counts: [], voters: {} },
          lastLuckyNumber: null,
          lastSuperWinner: null,
          micRequests: [],
        },
      });
    }
    return roomGames.get(roomId);
  }

  function clearRoomPkTimer(roomId) {
    const t = pkTimers.get(roomId);
    if (t) {
      clearTimeout(t);
      pkTimers.delete(roomId);
    }
  }

  function finalizeRoomPk(roomId, actorUserId = '') {
    clearRoomPkTimer(roomId);
    const games = roomGames.get(roomId);
    const curPk = games?.party?.teamPk;
    if (!curPk || !curPk.active) return curPk || null;
    const red = Number(curPk.redScore || 0);
    const blue = Number(curPk.blueScore || 0);
    const isVideo = curPk.mode === 'video_1v1';
    const leftLabel = isVideo ? curPk.leftName || 'Left Challenger' : 'RED TEAM';
    const rightLabel = isVideo ? curPk.rightName || 'Right Challenger' : 'BLUE TEAM';
    const winnerSide = red === blue ? 'draw' : red > blue ? 'left' : 'right';
    const winText =
      winnerSide === 'draw'
        ? `🤝 PK Battle Ended in a DRAW (${red.toLocaleString()} vs ${blue.toLocaleString()})!`
        : winnerSide === 'left'
        ? `🏆 ${leftLabel} WINS PK Battle (${red.toLocaleString()} vs ${blue.toLocaleString()})!`
        : `🏆 ${rightLabel} WINS PK Battle (${blue.toLocaleString()} vs ${red.toLocaleString()})!`;
    games.party.teamPk = {
      ...curPk,
      active: false,
      endsAt: 0,
      redScore: red,
      blueScore: blue,
      winnerSide,
      lastResult: winText,
    };
    const chatUid =
      actorUserId ||
      curPk.leftUserId ||
      db.prepare('SELECT host_id FROM rooms WHERE id = ?').get(roomId)?.host_id ||
      '';
    if (chatUid) {
      broadcastToRoom(roomId, {
        type: 'chat_message',
        roomId,
        message: {
          id: `sys_pkend_${crypto.randomUUID()}`,
          room_id: roomId,
          user_id: chatUid,
          sender_name: '🏆 PK Result',
          type: 'game',
          content: winText,
          created_at: new Date().toISOString(),
        },
      });
    }
    broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
    broadcastToRoom(roomId, { type: 'video_pk_ended', roomId, pk: games.party.teamPk });
    return games.party.teamPk;
  }

  function resolvePkChallengerSlots(roomId, opponentUserId = '') {
    const roomRow = db
      .prepare(
        `SELECT r.host_id, u.name AS host_name, u.avatar_url AS host_avatar
         FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
      )
      .get(roomId);
    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, u.name, u.avatar_url
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? AND rs.seat_number IN (1, 2) ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    const s1 = seats.find((s) => s.seat_number === 1 && s.user_id);
    const s2 = seats.find((s) => s.seat_number === 2 && s.user_id);
    const oppRow =
      opponentUserId
        ? db.prepare('SELECT id, name, avatar_url FROM users WHERE id = ?').get(opponentUserId)
        : null;
    const leftUserId = s1?.user_id || roomRow?.host_id || '';
    const leftName = s1?.name || roomRow?.host_name || 'Host';
    const leftAvatar = s1?.avatar_url || roomRow?.host_avatar || '';
    const rightUserId = oppRow?.id || s2?.user_id || '';
    const rightName = oppRow?.name || s2?.name || '';
    const rightAvatar = oppRow?.avatar_url || s2?.avatar_url || '';
    return { leftUserId, leftName, leftAvatar, rightUserId, rightName, rightAvatar };
  }

  function startRoomPk(roomId, actorUserId, { durationMins = 5, title = '', pkMode = 'team', opponentUserId = '' } = {}) {
    clearRoomPkTimer(roomId);
    const games = getOrInitGameState(roomId);
    const cleanMins = [1, 3, 5, 10].includes(Number(durationMins)) ? Number(durationMins) : 5;
    const slots = resolvePkChallengerSlots(roomId, opponentUserId);
    const cleanTitle =
      String(title || (pkMode === 'video_1v1' ? '1v1 Video PK Showdown' : 'Aura Red vs Blue PK')).slice(0, 48);
    const nowMs = Date.now();
    const endsAt = nowMs + cleanMins * 60000;
    games.party.teamPk = {
      active: true,
      mode: pkMode === 'video_1v1' ? 'video_1v1' : 'team',
      title: cleanTitle,
      startsAt: nowMs,
      endsAt,
      redScore: 0,
      blueScore: 0,
      leftVotes: 0,
      rightVotes: 0,
      leftUserId: slots.leftUserId,
      leftName: slots.leftName,
      leftAvatar: slots.leftAvatar,
      rightUserId: slots.rightUserId,
      rightName: slots.rightName,
      rightAvatar: slots.rightAvatar,
      mvpName: '',
      lastResult: '',
    };
    const timer = setTimeout(() => {
      finalizeRoomPk(roomId, actorUserId);
    }, cleanMins * 60000);
    if (typeof timer.unref === 'function') timer.unref();
    pkTimers.set(roomId, timer);

    broadcastToRoom(roomId, {
      type: 'chat_message',
      roomId,
      message: {
        id: `sys_pk_${crypto.randomUUID()}`,
        room_id: roomId,
        user_id: actorUserId,
        sender_name: pkMode === 'video_1v1' ? '⚔️ 1v1 Video PK' : '🥊 PK Arena',
        type: 'game',
        content:
          pkMode === 'video_1v1'
            ? `⚔️ ${cleanTitle} LIVE (${cleanMins}m)! Send gifts & vote for Left or Right streamer!`
            : `🥊 ${cleanTitle} STARTED (${cleanMins}m)! Send gifts to Red Team (Seats 1–4) or Blue Team (Seats 5+)!`,
        created_at: new Date().toISOString(),
      },
    });
    broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
    return games.party.teamPk;
  }

  function setRoomPkChallenger(roomId, targetUser, action = 'join') {
    const games = getOrInitGameState(roomId);
    const roomRow = db.prepare('SELECT id, host_id, room_mode, mic_mode FROM rooms WHERE id = ?').get(roomId);
    if (!roomRow) {
      const err = new Error('Room not found');
      err.statusCode = 404;
      throw err;
    }
    const pk = games.party.teamPk;
    if (action === 'leave') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ? AND seat_number = 2').run(
        roomId,
        targetUser.id
      );
      if (pk.rightUserId === targetUser.id) {
        pk.rightUserId = '';
        pk.rightName = '';
        pk.rightAvatar = '';
      }
    } else {
      if (pk.leftUserId === targetUser.id) {
        const err = new Error('Host is already streaming on Left stage');
        err.statusCode = 400;
        throw err;
      }
      const seat2 = db.prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = 2').get(roomId);
      if (seat2?.user_id && seat2.user_id !== targetUser.id) {
        const err = new Error('Right 1v1 Challenger slot is currently occupied');
        err.statusCode = 409;
        throw err;
      }
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUser.id);
      db.prepare(
        'INSERT INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted, is_locked) VALUES (?, 2, ?, 0, 0, 0) ON CONFLICT(room_id, seat_number) DO UPDATE SET user_id = excluded.user_id, is_muted = 0, is_locked = 0'
      ).run(roomId, targetUser.id);
      if (!pk.leftUserId) {
        const slots = resolvePkChallengerSlots(roomId, targetUser.id);
        pk.leftUserId = slots.leftUserId;
        pk.leftName = slots.leftName;
        pk.leftAvatar = slots.leftAvatar;
      }
      pk.mode = 'video_1v1';
      pk.rightUserId = targetUser.id;
      pk.rightName = targetUser.name;
      pk.rightAvatar = targetUser.avatar_url || '';
    }
    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.role, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    broadcastToRoom(roomId, { type: 'seats_updated', roomId, seats });
    broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
    return { pk: games.party.teamPk, seats };
  }

  function castPkVote(roomId, voterUser, side = 'left') {
    const games = roomGames.get(roomId);
    const pk = games?.party?.teamPk;
    if (!pk || !pk.active) {
      const err = new Error('Start a PK Battle first to cast audience votes');
      err.statusCode = 400;
      throw err;
    }
    const cleanSide = side === 'right' || side === 'blue' ? 'right' : 'left';
    const coolKey = `${roomId}:${voterUser.id}`;
    const lastTs = pkVoteCooldowns.get(coolKey) || 0;
    const nowMs = Date.now();
    if (nowMs - lastTs < 2000) {
      const err = new Error('Wait 2 seconds between PK votes');
      err.statusCode = 429;
      throw err;
    }
    pkVoteCooldowns.set(coolKey, nowMs);

    if (cleanSide === 'right') {
      pk.rightVotes = Number(pk.rightVotes || 0) + 1;
      pk.blueScore = Number(pk.blueScore || 0) + 100;
    } else {
      pk.leftVotes = Number(pk.leftVotes || 0) + 1;
      pk.redScore = Number(pk.redScore || 0) + 100;
    }
    broadcastToRoom(roomId, {
      type: 'pk_vote_pulse',
      roomId,
      side: cleanSide,
      userName: voterUser.name,
      leftVotes: pk.leftVotes,
      rightVotes: pk.rightVotes,
    });
    broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
    return pk;
  }

  function sendJson(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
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

  function notifyUser(userId, payload) {
    const set = userSockets.get(userId);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client.readyState === 1) {
        client.send(raw);
      }
    }
  }

  function broadcastGlobal(payload) {
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === 1) {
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

  function getRoomVisitors(roomId) {
    const set = roomSockets.get(roomId);
    if (!set) return [];
    const seen = new Map();
    for (const client of set) {
      if (client.user?.id && !seen.has(client.user.id)) {
        seen.set(client.user.id, {
          id: client.user.id,
          uid: client.user.uid,
          custom_uid: client.user.custom_uid || '',
          role: client.user.role || 'user',
          name: client.user.name,
          avatar_url: client.user.avatar_url,
          vip_level: client.user.vip_level || 0,
          user_level: client.user.user_level || 1,
          equipped_frame: client.user.equipped_frame || '',
          equipped_enter_effect: client.user.equipped_enter_effect || '',
          equipped_badge: client.user.equipped_badge || '',
        });
      }
    }
    const botVisitors = aiCastEngine?.getBotRoomVisitors?.(roomId) || [];
    for (const bv of botVisitors) {
      if (bv?.id && !seen.has(bv.id)) {
        seen.set(bv.id, bv);
      }
    }
    return Array.from(seen.values());
  }

  const pendingExitTimers = new Map();

  function isRoomControllerWs(room, userObj) {
    if (!room || !userObj) return false;
    if (room.host_id === userObj.id || userObj.role === 'admin' || userObj.role === 'super_admin') {
      return true;
    }
    return Boolean(
      db.prepare('SELECT 1 FROM room_admins WHERE room_id = ? AND user_id = ?').get(room.id, userObj.id)
    );
  }

  function clearUserRoomChat(roomId, userId) {
    try {
      if (!roomId || !userId || db.isOpen === false) return;
      const del = db
        .prepare("DELETE FROM room_messages WHERE room_id = ? AND user_id = ? AND type = 'chat'")
        .run(roomId, userId);
      if (del.changes > 0) {
        broadcastToRoom(roomId, { type: 'user_messages_cleared', roomId, userId });
      }
    } catch {
      // Ignore if DB closed during server teardown
    }
  }

  function leaveCurrentRoom(ws, { explicitExit = false } = {}) {
    if (!ws.roomId) return;
    const prevRoomId = ws.roomId;
    const set = roomSockets.get(prevRoomId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) roomSockets.delete(prevRoomId);
    }
    if (ws.user?.id) {
      const exitingUserId = ws.user.id;
      const timerKey = `${prevRoomId}:${exitingUserId}`;
      const prevTimer = pendingExitTimers.get(timerKey);
      if (prevTimer) {
        clearTimeout(prevTimer);
        pendingExitTimers.delete(timerKey);
      }
      broadcastToRoom(prevRoomId, {
        type: 'rtc_peer_stopped',
        roomId: prevRoomId,
        fromUserId: exitingUserId,
      });
      const remVisitors = getRoomVisitors(prevRoomId);
      const stillInRoom = remVisitors.some((v) => v.id === exitingUserId);
      if (!stillInRoom) {
        if (explicitExit) {
          roomRecentEntrances.delete(`${prevRoomId}:${exitingUserId}`);
          broadcastToRoom(prevRoomId, { type: 'user_left_room', roomId: prevRoomId, userId: exitingUserId });
          clearUserRoomChat(prevRoomId, exitingUserId);
          finishHostSession(db, { userId: exitingUserId, roomId: prevRoomId });
        } else {
          // Allow 6s reconnect grace on network drop before wiping private chat messages
          const cleanupTimer = setTimeout(() => {
            pendingExitTimers.delete(timerKey);
            if (db.isOpen === false) return;
            const backInRoom = getRoomVisitors(prevRoomId).some((v) => v.id === exitingUserId);
            if (!backInRoom) {
              clearUserRoomChat(prevRoomId, exitingUserId);
              finishHostSession(db, { userId: exitingUserId, roomId: prevRoomId });
            }
          }, 6000);
          if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();
          pendingExitTimers.set(timerKey, cleanupTimer);
        }
      }
      if (db.isOpen !== false) {
        try {
          const nextMembers = Math.max(1, remVisitors.length);
          db.prepare('UPDATE rooms SET member_count = ? WHERE id = ?').run(nextMembers, prevRoomId);
          const statsRow = db.prepare('SELECT heat_score, member_count, peak_visitors FROM rooms WHERE id = ?').get(prevRoomId);
          broadcastToRoom(prevRoomId, {
            type: 'room_visitors',
            roomId: prevRoomId,
            visitors: remVisitors,
          });
          if (statsRow) {
            broadcastToRoom(prevRoomId, {
              type: 'room_stats_updated',
              roomId: prevRoomId,
              ...statsRow,
            });
          }
        } catch {
          // Ignore DB closed during server teardown
        }
      }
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
    const user = db
      .prepare(
        `SELECT id, uid, custom_uid, role, name, avatar_url, vip_level, user_level, is_banned, can_chat, can_speak,
                equipped_frame, equipped_enter_effect, equipped_chat_bubble, equipped_mic_wave, equipped_badge
         FROM users WHERE id = ?`
      )
      .get(payload.sub);
    if (!user || user.is_banned) {
      ws.close(4001, 'Unauthorized or suspended');
      return;
    }

    ws.user = user;
    ws.roomId = null;
    ws.hasMic = false;
    if (!userSockets.has(user.id)) userSockets.set(user.id, new Set());
    userSockets.get(user.id).add(ws);

    ws.on('message', (buf) => {
      let msg;
      try {
        msg = JSON.parse(buf.toString('utf8'));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }

      if (msg.type === 'leave_room') {
        const prevRoomId = ws.roomId;
        leaveCurrentRoom(ws, { explicitExit: true });
        if (prevRoomId) {
          roomRecentEntrances.delete(`${prevRoomId}:${user.id}`);
          broadcastToRoom(prevRoomId, { type: 'user_left_room', roomId: prevRoomId, userId: user.id });
        }
        return;
      }

      if (msg.type === 'join_room' && msg.roomId) {
        const room = db.prepare('SELECT id, host_id, passcode FROM rooms WHERE id = ?').get(msg.roomId);
        if (!room) return;
        const isBanned = db.prepare('SELECT 1 FROM room_bans WHERE room_id = ? AND user_id = ?').get(room.id, user.id);
        if (isBanned && !isRoomControllerWs(room, user) && Number(user.vip_level || 0) < 10) {
          ws.send(JSON.stringify({ type: 'kicked_from_room', roomId: room.id, targetUserId: user.id, banned: true }));
          return;
        }
        if (room.passcode && !isRoomControllerWs(room, user) && String(msg.passcode || '') !== room.passcode) {
          ws.send(JSON.stringify({ type: 'passcode_required', roomId: room.id }));
          return;
        }
        const wasAlreadyInSameRoom =
          ws.roomId === room.id ||
          (roomSockets.has(room.id) &&
            Array.from(roomSockets.get(room.id)).some((c) => c !== ws && c.user?.id === user.id));
        if (ws.roomId && ws.roomId !== room.id) {
          leaveCurrentRoom(ws, { explicitExit: true });
        } else if (ws.roomId === room.id) {
          // Already joined on this exact socket — just re-sync video/games state without re-triggering entrance
          const games = getOrInitGameState(room.id);
          ws.send(JSON.stringify({ type: 'game_state', roomId: room.id, games: sanitizeGameState(games) }));
          return;
        }
        ws.roomId = room.id;
        ws.hasMic = false;
        const tKey = `${room.id}:${user.id}`;
        if (pendingExitTimers.has(tKey)) {
          clearTimeout(pendingExitTimers.get(tKey));
          pendingExitTimers.delete(tKey);
        }
        if (!roomSockets.has(room.id)) roomSockets.set(room.id, new Set());
        roomSockets.get(room.id).add(ws);

        const games = getOrInitGameState(room.id);
        ws.send(JSON.stringify({ type: 'game_state', roomId: room.id, games: sanitizeGameState(games) }));
        ws.send(JSON.stringify({ type: 'mic_requests', roomId: room.id, requests: games.party.micRequests }));

        const activeVideo = roomVideoStates.get(room.id);
        if (activeVideo && activeVideo.active) {
          ws.send(JSON.stringify({ type: 'room_video_state', roomId: room.id, video: serializeVideoState(activeVideo) }));
        }
        const activeMusic = roomMusicStates.get(room.id);
        if (activeMusic && activeMusic.active) {
          ws.send(JSON.stringify({ type: 'room_music_state', roomId: room.id, music: serializeMusicState(activeMusic) }));
        }

        const existingPeers = [];
        for (const client of roomSockets.get(room.id)) {
          if (client !== ws && client.user?.id) {
            existingPeers.push({
              userId: client.user.id,
              name: client.user.name,
              hasMic: Boolean(client.hasMic),
              hasVideo: Boolean(client.hasVideo),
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
            hasVideo: false,
          },
          ws
        );

        const freshJoinUser = db
          .prepare(
            `SELECT uid, custom_uid, role, name, avatar_url, vip_level, user_level, equipped_enter_effect, equipped_chat_bubble, equipped_frame, equipped_badge
             FROM users WHERE id = ?`
          )
          .get(user.id) || user;
        ws.user = { ...ws.user, ...freshJoinUser };

        const visitors = getRoomVisitors(room.id);
        const visitorCount = Math.max(1, visitors.length);
        if (!roomVisitedUsers.has(room.id)) roomVisitedUsers.set(room.id, new Set());
        const visitedSet = roomVisitedUsers.get(room.id);
        const firstVisit = !visitedSet.has(user.id);
        visitedSet.add(user.id);
        const visitorHeatBonus = firstVisit ? 25 : 0;
        if (firstVisit) {
          recordEventProgress(db, { userId: user.id, metrics: { room_activity: 15 } });
        }

        db.prepare(
          `UPDATE rooms
           SET member_count = ?,
               peak_visitors = MAX(COALESCE(peak_visitors, 1), ?),
               heat_score = heat_score + ?
           WHERE id = ?`
        ).run(visitorCount, visitorCount, visitorHeatBonus, room.id);

        const roomLevel = recomputeRoomLevel(db, room.id);
        const roomStats = db.prepare('SELECT heat_score, member_count, peak_visitors, room_level FROM rooms WHERE id = ?').get(room.id);

        broadcastToRoom(room.id, {
          type: 'room_visitors',
          roomId: room.id,
          visitors,
        });
        if (roomStats) {
          broadcastToRoom(room.id, {
            type: 'room_stats_updated',
            roomId: room.id,
            ...roomStats,
            room_level: roomLevel,
          });
        }

        const isSheruBhai = isSheruBhaiUser(ws.user);
        const equippedEnter = String(ws.user.equipped_enter_effect || '').trim();
        const isPremiumVideoEquipped = equippedEnter.startsWith('pventry_');
        const enterEffectId = isPremiumVideoEquipped
          ? equippedEnter
          : isSheruBhai
          ? 'enter_sheru_bhai'
          : equippedEnter ||
            (ws.user.vip_level > 0
              ? `vip_enter_${Math.min(10, Number(ws.user.vip_level))}`
              : ws.user.role === 'super_admin'
              ? 'vip_enter_super_admin'
              : 'welcome_aura_carpet');
        const entKey = `${room.id}:${user.id}`;
        const prevEnt = roomRecentEntrances.get(entKey);
        const lastEntMs = typeof prevEnt === 'number' ? prevEnt : prevEnt?.ts || 0;
        const prevEffectId = typeof prevEnt === 'object' ? prevEnt?.effectId || '' : '';
        const effectChanged = Boolean(prevEffectId && prevEffectId !== enterEffectId);
        const entranceCooldownMs = isSheruBhai || isPremiumVideoEquipped ? 5000 : 60 * 1000;
        const shouldBroadcastEntrance =
          !wasAlreadyInSameRoom && (effectChanged || Date.now() - lastEntMs > entranceCooldownMs);
        if (shouldBroadcastEntrance) {
          roomRecentEntrances.set(entKey, { ts: Date.now(), effectId: enterEffectId });
          const sysMsg = {
            id: `sys_${crypto.randomUUID()}`,
            room_id: room.id,
            user_id: user.id,
            sender_name: ws.user.name,
            sender_avatar: ws.user.avatar_url,
            sender_vip: ws.user.vip_level,
            sender_role: ws.user.role || 'user',
            sender_level: ws.user.user_level,
            sender_frame: ws.user.equipped_frame || '',
            sender_badge: ws.user.equipped_badge || '',
            type: 'system',
            content: `${ws.user.name} enters the room`,
            created_at: new Date().toISOString(),
          };
          broadcastToRoom(room.id, { type: 'chat_message', roomId: room.id, message: sysMsg });
          broadcastToRoom(room.id, {
            type: 'room_entrance',
            roomId: room.id,
            userId: user.id,
            userUid: String(ws.user.custom_uid || ws.user.uid || ''),
            rawUid: String(ws.user.uid || ''),
            customUid: String(ws.user.custom_uid || ''),
            role: ws.user.role || 'user',
            userName: ws.user.name,
            userAvatar: ws.user.avatar_url,
            equippedFrame: ws.user.equipped_frame || '',
            vipLevel: ws.user.vip_level || 0,
            userLevel: ws.user.user_level || 1,
            enterEffectId,
          });
        }
        if (!wasAlreadyInSameRoom) {
          aiCastEngine?.handleHumanJoinRoom?.(room.id, { id: user.id, ...ws.user });
        }
        return;
      }

      // Real-Time Multiplayer Game Telemetry Relay (Live Carrom Aim/Strike & Ludo Dice Animation across phones)
      if (msg.type === 'mp_live_event' && msg.tableId && msg.event) {
        const tableId = String(msg.tableId);
        const tbl = db
          .prepare('SELECT players_json FROM multiplayer_tables WHERE id = ? AND status = ?')
          .get(tableId, 'playing');
        if (!tbl) return;
        const players = JSON.parse(tbl.players_json || '[]');
        if (!players.some((p) => p.id === user.id)) return;
        for (const p of players) {
          if (!p.isBot && p.id !== user.id) {
            notifyUser(p.id, {
              type: 'mp_live_event',
              tableId,
              fromUserId: user.id,
              fromName: ws.user?.name || user.name,
              event: msg.event,
            });
          }
        }
        return;
      }

      if (!ws.roomId) return;
      const roomId = ws.roomId;
      const games = getOrInitGameState(roomId);

      if (msg.type === 'chat') {
        const freshPerms = db
          .prepare(
            'SELECT is_banned, can_chat, vip_level, user_level, equipped_chat_bubble, equipped_chat_card, equipped_frame, equipped_badge FROM users WHERE id = ?'
          )
          .get(user.id);
        if (!freshPerms || freshPerms.is_banned || !freshPerms.can_chat) {
          sendJson(ws, { type: 'error_notice', error: 'Chat permission restricted by Admin' });
          return;
        }
        const roomRow = db.prepare('SELECT id, host_id, public_chat_enabled FROM rooms WHERE id = ?').get(roomId);
        const controller = isRoomControllerWs(roomRow, user);
        if (roomRow && !roomRow.public_chat_enabled && !controller) {
          sendJson(ws, { type: 'error_notice', error: 'Public Chat is disabled by Room Owner/Admin' });
          return;
        }
        if (!controller) {
          const isChatBanned = db
            .prepare('SELECT 1 FROM room_chat_bans WHERE room_id = ? AND user_id = ?')
            .get(roomId, user.id);
          if (isChatBanned) {
            sendJson(ws, { type: 'error_notice', error: 'You are Chat Banned in this room by Owner/Admin' });
            return;
          }
        }
        const text = String(msg.content || '').trim().slice(0, 240);
        if (!text) return;
        const msgId = `msg_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        const meta = JSON.stringify({
          chatBubble: freshPerms.equipped_chat_bubble || '',
          chatCard: freshPerms.equipped_chat_card || '',
          frame: freshPerms.equipped_frame || '',
          userLevel: freshPerms.user_level || 1,
        });
        db.prepare(
          `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
           VALUES (?, ?, ?, 'chat', ?, ?, ?)`
        ).run(msgId, roomId, user.id, text, meta, now);
        recordEventProgress(db, { userId: user.id, metrics: { room_activity: 2 } });

        broadcastToRoom(roomId, {
          type: 'chat_message',
          roomId,
          message: {
            id: msgId,
            room_id: roomId,
            user_id: user.id,
            sender_name: ws.user.name,
            sender_avatar: ws.user.avatar_url,
            sender_vip: freshPerms.vip_level,
            sender_role: ws.user.role || 'user',
            sender_level: freshPerms.user_level || 1,
            sender_badge: freshPerms.equipped_badge || '',
            meta_json: meta,
            type: 'chat',
            content: text,
            created_at: now,
          },
        });
        aiCastEngine?.handleHumanRoomChat?.(roomId, ws.user, text);
        return;
      }

      if (msg.type === 'raise_hand') {
        const reqSeatNum = Number(msg.seatNumber || 0) || undefined;
        const existingIdx = games.party.micRequests.findIndex((r) => r.userId === user.id);
        if (existingIdx === -1) {
          games.party.micRequests.push({
            userId: user.id,
            uid: user.uid,
            name: ws.user.name,
            avatarUrl: ws.user.avatar_url,
            avatar_url: ws.user.avatar_url,
            userLevel: ws.user.user_level || 1,
            seatNumber: reqSeatNum,
          });
        } else if (reqSeatNum) {
          games.party.micRequests[existingIdx].seatNumber = reqSeatNum;
        }
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        broadcastToRoom(roomId, { type: 'mic_requests', roomId, requests: games.party.micRequests });
        return;
      }

      if (msg.type === 'clear_hand' && msg.targetUserId) {
        games.party.micRequests = games.party.micRequests.filter((r) => r.userId !== String(msg.targetUserId));
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        broadcastToRoom(roomId, { type: 'mic_requests', roomId, requests: games.party.micRequests });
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
          recordEventProgress(db, { userId: user.id, metrics: { room_activity: 15 } });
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
          recordEventProgress(db, { userId: user.id, metrics: { room_activity: 20 } });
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

      // Room Party & 1v1 Video PK Battle Arena (Start / Stop / Join / Leave / Vote / Cheer)
      if (msg.type === 'team_pk_start' || msg.type === 'video_pk_start') {
        const roomRow = db.prepare('SELECT id, host_id, room_mode FROM rooms WHERE id = ?').get(roomId);
        if (!isRoomControllerWs(roomRow, user)) {
          sendJson(ws, { type: 'error_notice', error: 'Only Room Host or Admin can start PK Battle' });
          return;
        }
        const pkMode =
          msg.type === 'video_pk_start' || msg.mode === 'video_1v1' || roomRow?.room_mode === 'video_pk'
            ? 'video_1v1'
            : 'team';
        startRoomPk(roomId, user.id, {
          durationMins: msg.durationMins,
          title: msg.title || (msg.mode === 'mic_pk' ? 'Aura Mic PK Battle' : ''),
          pkMode,
          opponentUserId: msg.opponentUserId ? String(msg.opponentUserId) : '',
        });
        return;
      }

      if (msg.type === 'team_pk_stop' || msg.type === 'video_pk_stop') {
        const roomRow = db.prepare('SELECT id, host_id FROM rooms WHERE id = ?').get(roomId);
        if (!isRoomControllerWs(roomRow, user)) {
          sendJson(ws, { type: 'error_notice', error: 'Only Room Host or Admin can end PK Battle' });
          return;
        }
        finalizeRoomPk(roomId, user.id);
        return;
      }

      if (msg.type === 'video_pk_join' || msg.type === 'video_pk_leave') {
        try {
          const out = setRoomPkChallenger(roomId, ws.user, msg.type === 'video_pk_leave' ? 'leave' : 'join');
          broadcastToRoom(roomId, {
            type: 'chat_message',
            roomId,
            message: {
              id: `sys_pkjoin_${crypto.randomUUID()}`,
              room_id: roomId,
              user_id: user.id,
              sender_name: '⚔️ 1v1 Video PK',
              type: 'game',
              content:
                msg.type === 'video_pk_leave'
                  ? `steered out of the Right 1v1 PK spot.`
                  : `stepped onto Right Stage to challenge 1v1 LIVE!`,
              created_at: new Date().toISOString(),
            },
          });
          sendJson(ws, { type: 'video_pk_challenger_ack', pk: out.pk });
        } catch (err) {
          sendJson(ws, { type: 'error_notice', error: err.message || 'Could not update 1v1 Challenger slot' });
        }
        return;
      }

      if (msg.type === 'video_pk_vote' || msg.type === 'pk_vote') {
        try {
          castPkVote(roomId, ws.user, msg.side === 'right' || msg.side === 'blue' ? 'right' : 'left');
        } catch (err) {
          sendJson(ws, { type: 'error_notice', error: err.message || 'Vote unavailable right now' });
        }
        return;
      }

      if (msg.type === 'team_pk_cheer' && games.party.teamPk.active) {
        const side = msg.side === 'blue' || msg.side === 'right' ? 'blueScore' : 'redScore';
        games.party.teamPk[side] += Math.min(100, Math.max(10, Number(msg.points || 10)));
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'room_like') {
        db.prepare('UPDATE rooms SET likes_count = COALESCE(likes_count, 0) + 1 WHERE id = ?').run(roomId);
        const rRow = db.prepare('SELECT likes_count FROM rooms WHERE id = ?').get(roomId);
        broadcastToRoom(roomId, {
          type: 'room_liked',
          roomId,
          userId: user.id,
          userName: ws.user?.name || user.name,
          likesCount: Number(rRow?.likes_count || 1),
        });
        return;
      }

      // Room Party Feature: Lucky Number (1..100)
      if (msg.type === 'lucky_number_draw') {
        const luckyNum = crypto.randomInt(1, 101);
        games.party.lastLuckyNumber = { userName: ws.user.name, number: luckyNum, at: new Date().toISOString() };
        const msgId = `sys_ln_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        broadcastToRoom(roomId, {
          type: 'chat_message',
          roomId,
          message: {
            id: msgId,
            room_id: roomId,
            user_id: user.id,
            sender_name: ws.user.name,
            type: 'game',
            content: `🍀 rolled Lucky Number: ${luckyNum}!`,
            created_at: now,
          },
        });
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      // Room Party Feature: Super Winner Wheel
      if (msg.type === 'super_winner_spin') {
        const seated = db
          .prepare('SELECT u.id, u.name FROM room_seats rs JOIN users u ON u.id = rs.user_id WHERE rs.room_id = ?')
          .all(roomId);
        const winner = seated.length > 0 ? seated[crypto.randomInt(seated.length)] : { id: user.id, name: ws.user.name };
        games.party.lastSuperWinner = { winnerName: winner.name, at: new Date().toISOString() };
        broadcastToRoom(roomId, {
          type: 'chat_message',
          roomId,
          message: {
            id: `sys_sw_${crypto.randomUUID()}`,
            room_id: roomId,
            user_id: user.id,
            sender_name: '🎡 Super Winner',
            type: 'game',
            content: `🎡 Super Winner selected: 👑 ${winner.name}!`,
            created_at: new Date().toISOString(),
          },
        });
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      // Room Party Feature: Room Vote
      if (msg.type === 'vote_start') {
        const question = String(msg.question || 'Next room song / topic?').trim().slice(0, 80);
        const options = Array.isArray(msg.options) && msg.options.length >= 2
          ? msg.options.slice(0, 4).map((o) => String(o).trim().slice(0, 32)).filter(Boolean)
          : ['Bollywood Hits 🎶', 'Shayari Night 🌙', 'Trivia Battle 🧠'];
        games.party.vote = {
          active: true,
          question,
          options,
          counts: options.map(() => 0),
          voters: {},
        };
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      if (msg.type === 'vote_cast' && games.party.vote.active) {
        const idx = Number(msg.optionIndex);
        if (!Number.isInteger(idx) || idx < 0 || idx >= games.party.vote.options.length) return;
        const prev = games.party.vote.voters[user.id];
        if (prev !== undefined && games.party.vote.counts[prev] > 0) {
          games.party.vote.counts[prev] -= 1;
        }
        games.party.vote.voters[user.id] = idx;
        games.party.vote.counts[idx] += 1;
        broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
        return;
      }

      // Live Reaction, Animated Aura GIF/WebP Stickers & On-Seat Pulse
      if (msg.type === 'reaction' && (msg.emoji || msg.reactionId || msg.stickerId)) {
        const allowedEmojis = ['👏', '❤️', '🔥', '😂', '👑', '🎉', '😘', '😭', '🥳', '✨', '😍', '🤑', '🥊', '😇', '🥁', '☕', '🙏', '🎤', '🍀', '🚀', '🌹', '🌙'];
        const legacyMap = { clap: 'stk_clap', laugh: 'stk_laugh', love: 'stk_love', fire: 'stk_fire', kiss: 'stk_kiss', party: 'stk_crown' };
        const rawId = String(msg.stickerId || msg.reactionId || '');
        const mappedId = legacyMap[rawId] || rawId;
        const matchedSticker = ANIMATED_STICKERS.find((s) => s.id === mappedId) || null;
        const emojiByLegacy = { clap: '👏', laugh: '😂', love: '❤️', fire: '🔥', kiss: '😘', party: '🎉' };
        const emoji = matchedSticker
          ? matchedSticker.emoji
          : allowedEmojis.includes(String(msg.emoji || ''))
          ? String(msg.emoji)
          : emojiByLegacy[rawId] || '';
        const finalReactionId = matchedSticker ? matchedSticker.id : (rawId || '');
        if (emoji || finalReactionId) {
          let targetSeat = Number(msg.seatNumber || 0) || null;
          let targetUserId = msg.targetUserId ? String(msg.targetUserId) : '';
          if (!targetSeat && !targetUserId) {
            const selfSeat = db
              .prepare('SELECT seat_number FROM room_seats WHERE room_id = ? AND user_id = ? LIMIT 1')
              .get(roomId, user.id);
            if (selfSeat) {
              targetSeat = selfSeat.seat_number;
              targetUserId = user.id;
            }
          } else if (targetSeat && !targetUserId) {
            const seatRow = db
              .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
              .get(roomId, targetSeat);
            if (seatRow?.user_id) targetUserId = seatRow.user_id;
          } else if (targetUserId && !targetSeat) {
            const seatRow = db
              .prepare('SELECT seat_number FROM room_seats WHERE room_id = ? AND user_id = ? LIMIT 1')
              .get(roomId, targetUserId);
            if (seatRow) targetSeat = seatRow.seat_number;
          }
          broadcastToRoom(roomId, {
            type: 'reaction',
            roomId,
            userId: user.id,
            userName: user.name,
            targetUserId: targetUserId || undefined,
            seatNumber: targetSeat || undefined,
            reactionId: rawId || finalReactionId,
            stickerId: matchedSticker ? matchedSticker.id : '',
            emoji: emoji || '✨',
          });

          // If an Animated Aura Sticker was tapped in the Room Drawer, also post it cleanly in Room Chat!
          const isExplicitSticker = Boolean(msg.stickerId || rawId.startsWith('stk_') || msg.postChat === true);
          if (matchedSticker && isExplicitSticker && msg.postChat !== false) {
            const freshPerms = db
              .prepare('SELECT is_banned, can_chat, vip_level, user_level, equipped_chat_bubble, equipped_chat_card, equipped_frame, equipped_badge FROM users WHERE id = ?')
              .get(user.id);
            const roomRow = db.prepare('SELECT id, host_id, public_chat_enabled FROM rooms WHERE id = ?').get(roomId);
            const controller = isRoomControllerWs(roomRow, user);
            const isChatBanned = !controller && Boolean(db.prepare('SELECT 1 FROM room_chat_bans WHERE room_id = ? AND user_id = ?').get(roomId, user.id));
            if (freshPerms && !freshPerms.is_banned && freshPerms.can_chat && (roomRow?.public_chat_enabled || controller) && !isChatBanned) {
              const stkMsgId = `msg_${crypto.randomUUID()}`;
              const nowIso = new Date().toISOString();
              const meta = JSON.stringify({
                stickerId: matchedSticker.id,
                stickerLabel: matchedSticker.label,
                chatBubble: freshPerms.equipped_chat_bubble || '',
                chatCard: freshPerms.equipped_chat_card || '',
                userLevel: freshPerms.user_level || 1,
              });
              db.prepare(
                `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
                 VALUES (?, ?, ?, 'chat', ?, ?, ?)`
              ).run(stkMsgId, roomId, user.id, `${matchedSticker.emoji} ${matchedSticker.label}`, meta, nowIso);
              broadcastToRoom(roomId, {
                type: 'chat_message',
                roomId,
                message: {
                  id: stkMsgId,
                  room_id: roomId,
                  user_id: user.id,
                  sender_name: ws.user.name,
                  sender_avatar: ws.user.avatar_url,
                  sender_vip: freshPerms.vip_level,
                  sender_role: ws.user.role || 'user',
                  sender_level: freshPerms.user_level || 1,
                  sender_badge: freshPerms.equipped_badge || '',
                  meta_json: meta,
                  type: 'chat',
                  content: `${matchedSticker.emoji} ${matchedSticker.label}`,
                  created_at: nowIso,
                },
              });
            }
          }
        }
        return;
      }

      // Live Voice Chat (WebRTC Signaling Relay)
      if (msg.type === 'room_music_sync_req') {
        const existing = roomMusicStates.get(roomId);
        sendJson(ws, {
          type: 'room_music_state',
          roomId,
          music: existing ? serializeMusicState(existing) : { active: false },
        });
        return;
      }

      if (msg.type === 'room_music_update') {
        const room = db.prepare('SELECT id, host_id FROM rooms WHERE id = ?').get(roomId);
        const isOwnerOrAdmin = isRoomControllerWs(room, user);
        const isSeated = Boolean(
          db.prepare('SELECT 1 FROM room_seats WHERE room_id = ? AND user_id = ?').get(roomId, user.id)
        );
        const existing = roomMusicStates.get(roomId);
        const djStillPresent = existing?.active
          ? getRoomVisitors(roomId).some((v) => v.id === existing.djId)
          : false;

        if (existing && existing.active) {
          if (!isOwnerOrAdmin && existing.djId !== user.id && djStillPresent) {
            sendJson(ws, {
              type: 'error_notice',
              error: `🎵 ${existing.djName || 'Host/DJ'} is already playing music in this room!`,
            });
            return;
          }
        } else if (!isOwnerOrAdmin && !isSeated) {
          sendJson(ws, {
            type: 'error_notice',
            error: 'Take a mic seat or ask Host/Admin to start Room Music',
          });
          return;
        }

        const action = String(msg.action || (msg.active === false ? 'stop' : 'start'));
        if (action === 'stop' || msg.active === false) {
          roomMusicStates.delete(roomId);
          broadcastToRoom(roomId, {
            type: 'room_music_state',
            roomId,
            music: { active: false, djName: ws.user?.name || user.name },
          });
          return;
        }

        const now = Date.now();
        if (existing && existing.active && ['pause', 'play', 'seek', 'sync'].includes(action)) {
          const live = serializeMusicState(existing);
          const requestedPos = Number.isFinite(Number(msg.positionSec))
            ? Math.max(0, Number(msg.positionSec))
            : live.currentPositionSec;
          const nextPlaying =
            action === 'pause' ? false : action === 'play' ? true : typeof msg.isPlaying === 'boolean' ? msg.isPlaying : existing.isPlaying;
          const updated = {
            ...existing,
            isPlaying: nextPlaying,
            basePositionSec: requestedPos,
            updatedAtMs: now,
          };
          roomMusicStates.set(roomId, updated);
          broadcastToRoom(roomId, {
            type: 'room_music_state',
            roomId,
            music: serializeMusicState(updated),
          });
          return;
        }

        const effectiveRoomLevel = user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
        if (effectiveRoomLevel < 2) {
          sendJson(ws, {
            type: 'error_notice',
            error: `Room Music unlocks at Room Level 2 (500+ Score). Current Level: Lv.${effectiveRoomLevel}`,
          });
          return;
        }

        const safeUrl = parseRoomAudioUrl(msg.audioUrl);
        if (!safeUrl) {
          sendJson(ws, { type: 'error_notice', error: 'Invalid room audio source.' });
          return;
        }

        const cleanTitle = String(msg.title || 'Room Music').trim().slice(0, 64) || 'Room Music';
        const musicState = {
          active: true,
          trackId: `trk_${crypto.randomUUID().slice(0, 8)}`,
          audioUrl: safeUrl,
          title: cleanTitle,
          isPlaying: true,
          basePositionSec: Math.max(0, Number(msg.positionSec || 0)),
          updatedAtMs: now,
          djId: user.id,
          djName: ws.user?.name || user.name,
        };
        roomMusicStates.set(roomId, musicState);
        broadcastToRoom(roomId, {
          type: 'room_music_state',
          roomId,
          music: serializeMusicState(musicState),
        });
        return;
      }

      if (msg.type === 'room_video_sync_req') {
        const existing = roomVideoStates.get(roomId);
        sendJson(ws, {
          type: 'room_video_state',
          roomId,
          video: existing ? serializeVideoState(existing) : { active: false },
        });
        return;
      }

      if (msg.type === 'room_video_update') {
        const room = db.prepare('SELECT host_id FROM rooms WHERE id = ?').get(roomId);
        const isOwnerOrAdmin =
          room?.host_id === user.id ||
          user.role === 'admin' ||
          user.role === 'super_admin' ||
          Boolean(db.prepare('SELECT 1 FROM room_admins WHERE room_id = ? AND user_id = ?').get(roomId, user.id));
        if (!isOwnerOrAdmin) {
          sendJson(ws, { type: 'error_notice', error: 'Only Group Admin / Room Host can control the video player' });
          return;
        }
        const action = String(msg.action || (msg.active === false ? 'stop' : 'start'));
        if (action === 'stop' || msg.active === false) {
          roomVideoStates.delete(roomId);
          broadcastToRoom(roomId, {
            type: 'room_video_state',
            roomId,
            video: { active: false, updatedBy: ws.user?.name || user.name },
          });
          return;
        }

        const existing = roomVideoStates.get(roomId);
        const now = Date.now();
        if (existing && existing.active && ['pause', 'play', 'seek', 'sync', 'heartbeat'].includes(action)) {
          const live = serializeVideoState(existing);
          const requestedPos = Number.isFinite(Number(msg.positionSec))
            ? Math.max(0, Number(msg.positionSec))
            : live.currentPositionSec;
          const nextPlaying =
            action === 'pause'
              ? false
              : action === 'play'
                ? true
                : typeof msg.isPlaying === 'boolean'
                  ? msg.isPlaying
                  : existing.isPlaying;
          const drift = Math.abs(requestedPos - live.currentPositionSec);
          const stateChanged = nextPlaying !== existing.isPlaying;
          const updated = {
            ...existing,
            isPlaying: nextPlaying,
            basePositionSec: requestedPos,
            updatedAtMs: now,
            updatedBy: ws.user?.name || user.name,
          };
          roomVideoStates.set(roomId, updated);
          if (action !== 'heartbeat' || stateChanged || drift > 2.5) {
            broadcastToRoom(roomId, { type: 'room_video_state', roomId, video: serializeVideoState(updated) });
          }
          return;
        }

        const parsed = parseRoomVideoSource(msg.urlOrId);
        if (!parsed) {
          sendJson(ws, {
            type: 'error_notice',
            error: 'Paste a valid YouTube, Vimeo, Dailymotion, Google Drive, or HTTPS MP4 video link',
          });
          return;
        }
        const effectiveRoomLevel = user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
        if (effectiveRoomLevel < 5) {
          sendJson(ws, {
            type: 'error_notice',
            error: `Room Video Cinema unlocks at Room Level 5 (Highest Level — 25,000+ Room Heat)! Current Room Level: Lv.${effectiveRoomLevel}`,
          });
          return;
        }
        const videoState = {
          active: true,
          provider: parsed.provider,
          videoId: parsed.videoId,
          mediaUrl: parsed.mediaUrl,
          title: String(msg.title || 'Room Cinema Stage').trim().slice(0, 80) || 'Room Cinema Stage',
          isPlaying: true,
          basePositionSec: Math.max(0, Number(msg.positionSec || 0)),
          updatedAtMs: now,
          updatedBy: ws.user?.name || user.name,
        };
        roomVideoStates.set(roomId, videoState);
        broadcastToRoom(roomId, { type: 'room_video_state', roomId, video: serializeVideoState(videoState) });
        return;
      }

      if (msg.type === 'rtc_hello') {
        const fresh = db.prepare('SELECT is_banned, can_speak FROM users WHERE id = ?').get(user.id);
        const permitted = Boolean(fresh && !fresh.is_banned && fresh.can_speak);
        ws.hasMic = Boolean(msg.hasMic) && permitted;
        ws.hasVideo = Boolean(msg.hasVideo) && permitted;
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_hello',
            roomId,
            fromUserId: user.id,
            fromName: user.name,
            hasMic: ws.hasMic,
            hasVideo: ws.hasVideo,
          },
          ws
        );
        return;
      }

      if (msg.type === 'rtc_stopped') {
        ws.hasMic = false;
        ws.hasVideo = false;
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
        const seatMuteRow = db
          .prepare('SELECT is_muted FROM room_seats WHERE room_id = ? AND user_id = ? LIMIT 1')
          .get(roomId, user.id);
        const userSpeakRow = db.prepare('SELECT can_speak FROM users WHERE id = ?').get(user.id);
        const mutedOnServer = Boolean(seatMuteRow?.is_muted === 1 || userSpeakRow?.can_speak === 0);
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_speaking',
            roomId,
            userId: user.id,
            isSpeaking: mutedOnServer ? false : Boolean(msg.isSpeaking),
          },
          ws
        );
        return;
      }

      if (msg.type === 'rtc_sheru_voice') {
        if (!hasGopGopCard(ws.user)) return;
        broadcastToRoom(
          roomId,
          {
            type: 'rtc_sheru_voice',
            roomId,
            userId: user.id,
            enabled: Boolean(msg.enabled),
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
      const uSet = userSockets.get(user.id);
      if (uSet) {
        uSet.delete(ws);
        if (uSet.size === 0) userSockets.delete(user.id);
      }
    });
  });

  wss.on('close', () => {
    for (const t of pendingExitTimers.values()) clearTimeout(t);
    pendingExitTimers.clear();
    for (const t of pkTimers.values()) clearTimeout(t);
    pkTimers.clear();
  });

  function recordPkGiftScore(roomId, recipientId, totalCoins, senderName = '', targetSide = '') {
    const games = roomGames.get(roomId);
    if (!games?.party?.teamPk?.active) return null;
    if (games.party.teamPk.endsAt && Date.now() > games.party.teamPk.endsAt) {
      finalizeRoomPk(roomId);
      return null;
    }
    const pk = games.party.teamPk;
    let side = 'redScore';
    if (targetSide === 'right' || targetSide === 'blue') {
      side = 'blueScore';
    } else if (targetSide === 'left' || targetSide === 'red') {
      side = 'redScore';
    } else if (pk.rightUserId && recipientId === pk.rightUserId) {
      side = 'blueScore';
    } else {
      const seatRow = db
        .prepare('SELECT seat_number FROM room_seats WHERE room_id = ? AND user_id = ? LIMIT 1')
        .get(roomId, recipientId);
      const seatNum = Number(seatRow?.seat_number || 1);
      if (pk.mode === 'video_1v1') {
        side = seatNum === 2 ? 'blueScore' : 'redScore';
      } else {
        side = seatNum >= 5 ? 'blueScore' : 'redScore';
      }
    }
    pk[side] += Math.max(0, Number(totalCoins || 0));
    if (senderName) pk.mvpName = senderName;
    broadcastToRoom(roomId, { type: 'game_state', roomId, games: sanitizeGameState(games) });
    return pk;
  }

  function isRoomPkActive(roomId) {
    const pk = roomGames.get(roomId)?.party?.teamPk;
    return Boolean(pk?.active && (!pk.endsAt || Date.now() <= pk.endsAt));
  }

  function getRoomPkSnapshot(roomId) {
    const pk = roomGames.get(roomId)?.party?.teamPk;
    if (!pk) {
      return {
        active: false,
        mode: 'team',
        title: 'Aura PK Battle',
        endsAt: 0,
        redScore: 0,
        blueScore: 0,
        leftVotes: 0,
        rightVotes: 0,
      };
    }
    if (pk.active && pk.endsAt && Date.now() > pk.endsAt) {
      finalizeRoomPk(roomId);
    }
    return pk;
  }

  function getRoomMusicSnapshot(roomId) {
    const music = roomMusicStates.get(roomId);
    return music ? serializeMusicState(music) : { active: false };
  }

  return {
    wss,
    broadcastToRoom,
    notifyUser,
    broadcastGlobal,
    attachUpgradeServer,
    setAiCastEngine,
    recordPkGiftScore,
    isRoomPkActive,
    getRoomPkSnapshot,
    getRoomMusicSnapshot,
    castPkVote,
    setRoomPkChallenger,
  };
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
    party: games.party,
  };
}
