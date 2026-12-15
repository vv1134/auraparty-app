import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { adjustBalance, applyUserProgression, getUserBadges, runInTransaction } from '../db.mjs';
import { recordEventProgress } from '../eventsEngine.mjs';
import { sanitizeUser } from '../auth.mjs';
import {
  chooseBestCardsMove,
  chooseBestLudoToken,
  chooseBestTttCell,
  computeRouletteBetReturn,
  createInitialRouletteState,
  generateRoyalLuckyNumbers,
  generateSmartRouletteBotBets,
  getRouletteColor,
  isValidRouletteTarget,
  planSmartCarromShot,
} from './gameAiEngine.mjs';

const createTableSchema = z.object({
  gameType: z.enum(['ludo', 'ttt', 'carrom', 'cards', 'roulette']),
  mode: z.enum(['free', 'coins']).default('free'),
  stakeCoins: z.number().int().min(0).max(50_000_000).default(0),
  maxPlayers: z.number().int().min(2).max(4).default(2),
  roomId: z.string().trim().max(80).optional().default(''),
  invitedUserId: z.string().trim().max(80).optional().default(''),
  withBot: z.boolean().optional().default(false),
  autoMatch: z.boolean().optional().default(true),
});

const actionSchema = z.object({
  action: z.string().min(1).max(40),
  payload: z.record(z.any()).optional().default({}),
});

const LUDO_COLORS = ['red', 'green', 'blue', 'yellow'];
const LUDO_STARTS = [0, 11, 22, 33];
const LUDO_SAFE_TILES = new Set([0, 9, 11, 18, 20, 22, 31, 33, 40, 42]);
const LUDO_HOME_STEP = 47;
const CARD_COLORS = ['red', 'emerald', 'gold', 'sapphire'];
const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildCardDeck() {
  const deck = [];
  for (const color of CARD_COLORS) {
    for (let n = 1; n <= 9; n++) deck.push({ id: `${color}_${n}_a`, color, value: String(n) });
    for (let n = 2; n <= 9; n++) deck.push({ id: `${color}_${n}_b`, color, value: String(n) });
    deck.push({ id: `${color}_p2_a`, color, value: '+2' });
    deck.push({ id: `${color}_skip_a`, color, value: 'Skip' });
    deck.push({ id: `${color}_rev_a`, color, value: 'Rev' });
  }
  deck.push({ id: 'wild_1', color: 'wild', value: 'Wild' });
  deck.push({ id: 'wild_2', color: 'wild', value: 'Wild' });
  deck.push({ id: 'wild4_1', color: 'wild', value: '+4' });
  deck.push({ id: 'wild4_2', color: 'wild', value: '+4' });
  return shuffleArray(deck);
}

function createInitialCarromPucks() {
  const cx = 200;
  const cy = 200;
  const pucks = [{ id: 'queen', color: 'queen', x: cx, y: cy, pocketed: false }];
  // Inner ring of 6
  for (let i = 0; i < 6; i++) {
    const ang = (i * 60 * Math.PI) / 180;
    pucks.push({
      id: `p_in_${i}`,
      color: i % 2 === 0 ? 'white' : 'black',
      x: Math.round((cx + Math.cos(ang) * 23) * 10) / 10,
      y: Math.round((cy + Math.sin(ang) * 23) * 10) / 10,
      pocketed: false,
    });
  }
  // Outer ring of 12
  for (let i = 0; i < 12; i++) {
    const ang = ((i * 30 + 15) * Math.PI) / 180;
    pucks.push({
      id: `p_out_${i}`,
      color: i % 2 === 0 ? 'white' : 'black',
      x: Math.round((cx + Math.cos(ang) * 45) * 10) / 10,
      y: Math.round((cy + Math.sin(ang) * 45) * 10) / 10,
      pocketed: false,
    });
  }
  return pucks;
}

function createInitialGameState(gameType, players) {
  if (gameType === 'ttt') {
    return {
      board: Array(9).fill(null),
      seq: 1,
      turnIndex: 0,
      winLine: null,
      lastEvent: `${players[0]?.name || 'Player 1'}'s turn (X)`,
    };
  }
  if (gameType === 'ludo') {
    return {
      tokens: players.map(() => [0, -1, -1, -1]),
      colors: players.map((_, i) => LUDO_COLORS[i % LUDO_COLORS.length]),
      seq: 1,
      phase: 'roll',
      dice: null,
      lastDice: null,
      lastDiceSeat: null,
      lastMove: null,
      consecutiveSixes: 0,
      turnIndex: 0,
      lastEvent: `${players[0]?.name || 'Red'} rolls first!`,
    };
  }
  if (gameType === 'carrom') {
    return {
      pucks: createInitialCarromPucks(),
      scores: players.map(() => 0),
      queenClaimedBy: null,
      queenPendingSeat: null,
      seq: 1,
      turnIndex: 0,
      shotCount: 0,
      lastShot: null,
      lastEvent: `${players[0]?.name || 'Striker'} to break!`,
    };
  }
  if (gameType === 'roulette') {
    return createInitialRouletteState(players);
  }
  // Royal Color Cards (UNO style)
  const deck = buildCardDeck();
  const hands = players.map(() => deck.splice(0, 7));
  const firstIdx = deck.findIndex((c) => c.color !== 'wild');
  const firstCard = firstIdx >= 0 ? deck.splice(firstIdx, 1)[0] : deck.shift();
  return {
    hands,
    deck,
    discardPile: [firstCard],
    discardTop: firstCard,
    activeColor: firstCard.color,
    direction: 1,
    seq: 1,
    turnIndex: 0,
    lastEvent: `${players[0]?.name || 'Player 1'} opens on ${firstCard.color.toUpperCase()} ${firstCard.value}`,
  };
}

function getLudoGlobalTile(seatIdx, relStep) {
  if (relStep < 0 || relStep > 42) return -1;
  return (LUDO_STARTS[seatIdx % 4] + relStep) % 44;
}

function getLudoMovableTokens(tokens, dice) {
  if (!dice) return [];
  const res = [];
  for (let i = 0; i < tokens.length; i++) {
    const pos = tokens[i];
    if (pos === -1 && dice === 6) res.push(i);
    else if (pos >= 0 && pos + dice <= LUDO_HOME_STEP) res.push(i);
  }
  return res;
}

function applySingleGameStep({ gameType, players, state, seatIdx, action, payload }) {
  const player = players[seatIdx];
  let next = structuredClone(state);
  next.seq = Number(state.seq || 0) + 1;
  let winnerId = null;
  let draw = false;

  if (action === 'forfeit') {
    const survivor = players.find((_, idx) => idx !== seatIdx);
    winnerId = survivor ? survivor.id : null;
    next.lastEvent = `${player.name} forfeited! ${survivor?.name || 'Opponent'} wins.`;
    return { nextState: next, winnerId, draw };
  }

  if (gameType === 'ttt') {
    if (seatIdx !== next.turnIndex) throw Object.assign(new Error('Not your turn'), { statusCode: 400 });
    const cell = Number(payload.cellIndex);
    if (!Number.isInteger(cell) || cell < 0 || cell > 8 || next.board[cell]) {
      throw Object.assign(new Error('Invalid board square'), { statusCode: 400 });
    }
    const mark = seatIdx === 0 ? 'X' : 'O';
    next.board[cell] = mark;
    const hitLine = TTT_LINES.find(([a, b, c]) => next.board[a] && next.board[a] === next.board[b] && next.board[a] === next.board[c]);
    if (hitLine) {
      next.winLine = hitLine;
      winnerId = player.id;
      next.lastEvent = `👑 ${player.name} (${mark}) wins!`;
    } else if (next.board.every(Boolean)) {
      draw = true;
      next.lastEvent = '🤝 Match Drawn!';
    } else {
      next.turnIndex = (seatIdx + 1) % players.length;
      next.lastEvent = `${players[next.turnIndex].name}'s turn (${next.turnIndex === 0 ? 'X' : 'O'})`;
    }
    return { nextState: next, winnerId, draw };
  }

  if (gameType === 'ludo') {
    if (seatIdx !== next.turnIndex) throw Object.assign(new Error('Wait for your turn'), { statusCode: 400 });
    if (action === 'ludo_roll') {
      if (next.phase !== 'roll') throw Object.assign(new Error('Select a highlighted piece to move'), { statusCode: 400 });
      const dice = crypto.randomInt(1, 7);
      next.dice = dice;
      next.lastDice = dice;
      next.lastDiceSeat = seatIdx;
      next.lastMove = null;
      if (dice === 6 && next.consecutiveSixes >= 2) {
        next.consecutiveSixes = 0;
        next.dice = null;
        next.turnIndex = (seatIdx + 1) % players.length;
        next.phase = 'roll';
        next.lastEvent = `${player.name} rolled three 6s! ${players[next.turnIndex].name}'s turn.`;
        return { nextState: next, winnerId, draw };
      }
      const movable = getLudoMovableTokens(next.tokens[seatIdx], dice);
      if (movable.length === 0) {
        next.consecutiveSixes = 0;
        next.dice = null;
        next.turnIndex = (seatIdx + 1) % players.length;
        next.phase = 'roll';
        next.lastEvent = `${player.name} rolled ${dice} (no move). ${players[next.turnIndex].name}'s turn!`;
      } else {
        next.phase = 'move';
        next.lastEvent = `${player.name} rolled ${dice}! Pick a highlighted piece.`;
      }
      return { nextState: next, winnerId, draw };
    }

    if (action === 'ludo_move') {
      if (next.phase !== 'move' || !next.dice) throw Object.assign(new Error('Roll dice first'), { statusCode: 400 });
      const tokenIdx = Number(payload.tokenIndex);
      const dice = next.dice;
      const movable = getLudoMovableTokens(next.tokens[seatIdx], dice);
      if (!movable.includes(tokenIdx)) throw Object.assign(new Error('Piece cannot move'), { statusCode: 400 });

      const prevPos = next.tokens[seatIdx][tokenIdx];
      const newPos = prevPos === -1 ? 0 : prevPos + dice;
      next.tokens[seatIdx][tokenIdx] = newPos;

      const capturedList = [];
      let capturedName = '';
      const globalTile = getLudoGlobalTile(seatIdx, newPos);
      if (globalTile >= 0 && !LUDO_SAFE_TILES.has(globalTile)) {
        for (let otherSeat = 0; otherSeat < players.length; otherSeat++) {
          if (otherSeat === seatIdx) continue;
          for (let k = 0; k < 4; k++) {
            const otherTile = getLudoGlobalTile(otherSeat, next.tokens[otherSeat][k]);
            if (otherTile === globalTile) {
              capturedList.push({ seatIdx: otherSeat, tokenIdx: k, fromStep: next.tokens[otherSeat][k] });
              next.tokens[otherSeat][k] = -1;
              capturedName = players[otherSeat].name;
            }
          }
        }
      }

      next.lastMove = {
        seq: next.seq,
        seatIdx,
        tokenIdx,
        fromStep: prevPos,
        toStep: newPos,
        dice,
        captured: capturedList,
      };

      if (next.tokens[seatIdx].every((p) => p === LUDO_HOME_STEP)) {
        winnerId = player.id;
        next.dice = null;
        next.lastEvent = `👑 ${player.name} brought all 4 pieces home and WON!`;
        return { nextState: next, winnerId, draw };
      }

      const bonusTurn = dice === 6 || Boolean(capturedName) || newPos === LUDO_HOME_STEP;
      next.consecutiveSixes = dice === 6 ? next.consecutiveSixes + 1 : 0;
      next.dice = null;
      next.phase = 'roll';
      if (bonusTurn) {
        next.lastEvent = capturedName
          ? `💥 ${player.name} captured ${capturedName}'s token! Bonus roll!`
          : newPos === LUDO_HOME_STEP
          ? `🏠 ${player.name} reached HOME! Bonus roll!`
          : `🎲 ${player.name} rolled 6! Roll again.`;
      } else {
        next.turnIndex = (seatIdx + 1) % players.length;
        next.lastEvent = `${players[next.turnIndex].name}'s turn to roll!`;
      }
      return { nextState: next, winnerId, draw };
    }
    throw Object.assign(new Error('Unknown Ludo action'), { statusCode: 400 });
  }

  if (gameType === 'carrom') {
    if (seatIdx !== next.turnIndex) throw Object.assign(new Error('Wait for your striker turn'), { statusCode: 400 });
    if (action !== 'carrom_shot') throw Object.assign(new Error('Invalid Carrom action'), { statusCode: 400 });

    const incomingPucks = Array.isArray(payload.pucks) ? payload.pucks : next.pucks;
    const pocketedIds = Array.isArray(payload.pocketedIds) ? payload.pocketedIds.map(String) : [];
    const fouled = Boolean(payload.strikerFouled);

    // Sync validated positions back cleanly
    const byId = new Map(incomingPucks.map((p) => [String(p.id), p]));
    let scoredThisShot = 0;
    let pocketedWhiteOrBlack = false;
    let pocketedQueenNow = false;

    next.pucks = next.pucks.map((orig) => {
      if (orig.pocketed) return orig;
      if (pocketedIds.includes(orig.id)) {
        if (orig.color === 'queen') {
          pocketedQueenNow = true;
        } else {
          scoredThisShot += 15;
          pocketedWhiteOrBlack = true;
        }
        return { ...orig, pocketed: true };
      }
      const moved = byId.get(orig.id);
      if (moved && Number.isFinite(moved.x) && Number.isFinite(moved.y)) {
        return {
          ...orig,
          x: Math.max(22, Math.min(378, Number(moved.x))),
          y: Math.max(22, Math.min(378, Number(moved.y))),
        };
      }
      return orig;
    });

    if (next.queenPendingSeat === seatIdx) {
      if (pocketedWhiteOrBlack && !fouled) {
        next.scores[seatIdx] += 50;
        next.queenClaimedBy = seatIdx;
        next.queenPendingSeat = null;
        scoredThisShot += 50;
      } else {
        // Queen returns to center if not covered
        const q = next.pucks.find((p) => p.id === 'queen');
        if (q) {
          q.pocketed = false;
          q.x = 200;
          q.y = 200;
        }
        next.queenPendingSeat = null;
      }
    }

    if (pocketedQueenNow && !fouled) {
      if (pocketedWhiteOrBlack) {
        next.scores[seatIdx] += 50;
        next.queenClaimedBy = seatIdx;
      } else {
        next.queenPendingSeat = seatIdx;
      }
    } else if (pocketedQueenNow && fouled) {
      const q = next.pucks.find((p) => p.id === 'queen');
      if (q) {
        q.pocketed = false;
        q.x = 200;
        q.y = 200;
      }
    }

    if (fouled) {
      next.scores[seatIdx] = Math.max(0, next.scores[seatIdx] - 10);
    } else {
      next.scores[seatIdx] += scoredThisShot;
    }
    next.shotCount += 1;
    next.lastShot = {
      seq: next.seq,
      seatIdx,
      pocketedIds,
      fouled,
    };

    const remainingStandard = next.pucks.filter((p) => !p.pocketed && p.color !== 'queen');
    if (remainingStandard.length === 0) {
      // Highest score wins
      let bestSeat = 0;
      for (let i = 1; i < next.scores.length; i++) {
        if (next.scores[i] > next.scores[bestSeat]) bestSeat = i;
      }
      winnerId = players[bestSeat].id;
      next.lastEvent = `👑 Board Cleared! ${players[bestSeat].name} wins with ${next.scores[bestSeat]} pts!`;
      return { nextState: next, winnerId, draw };
    }

    const keepTurn = !fouled && (pocketedWhiteOrBlack || pocketedQueenNow);
    if (!keepTurn) {
      next.turnIndex = (seatIdx + 1) % players.length;
    }
    next.lastEvent = fouled
      ? `⚠️ Striker foul (-10 pts). ${players[next.turnIndex].name}'s turn!`
      : keepTurn
      ? `🔥 Nice shot by ${player.name}! Shoot again.`
      : `${players[next.turnIndex].name}'s shot!`;
    return { nextState: next, winnerId, draw };
  }

  if (gameType === 'cards') {
    if (seatIdx !== next.turnIndex) throw Object.assign(new Error('Wait for your card turn'), { statusCode: 400 });
    const hand = next.hands[seatIdx];

    const refillDeckIfNeeded = () => {
      if (next.deck.length === 0 && next.discardPile.length > 1) {
        const top = next.discardPile.pop();
        next.deck = shuffleArray(next.discardPile);
        next.discardPile = [top];
      }
    };

    if (action === 'cards_draw') {
      refillDeckIfNeeded();
      const drawn = next.deck.shift();
      if (drawn) hand.push(drawn);
      next.turnIndex = (seatIdx + next.direction + players.length) % players.length;
      next.lastEvent = `${player.name} drew 1 card. ${players[next.turnIndex].name}'s turn.`;
      return { nextState: next, winnerId, draw };
    }

    if (action === 'cards_play') {
      const idx = Number(payload.cardIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= hand.length) {
        throw Object.assign(new Error('Invalid card index'), { statusCode: 400 });
      }
      const card = hand[idx];
      const top = next.discardTop;
      const valid =
        card.color === 'wild' || card.color === next.activeColor || card.value === top.value;
      if (!valid) {
        throw Object.assign(new Error(`Card must match ${next.activeColor.toUpperCase()} or ${top.value}`), {
          statusCode: 400,
        });
      }

      hand.splice(idx, 1);
      next.discardPile.push(card);
      next.discardTop = card;
      next.activeColor =
        card.color === 'wild'
          ? CARD_COLORS.includes(payload.chosenColor)
            ? payload.chosenColor
            : CARD_COLORS[0]
          : card.color;

      if (hand.length === 0) {
        winnerId = player.id;
        next.lastEvent = `👑 ${player.name} played their last card and WON!`;
        return { nextState: next, winnerId, draw };
      }

      let step = next.direction;
      if (card.value === 'Rev') {
        if (players.length === 2) {
          step = 0; // In 2-player UNO, Reverse acts like Skip
        } else {
          next.direction *= -1;
          step = next.direction;
        }
      } else if (card.value === 'Skip') {
        step = next.direction * 2;
      }

      const victimIdx = (seatIdx + next.direction + players.length) % players.length;
      if (card.value === '+2' || card.value === '+4') {
        const count = card.value === '+4' ? 4 : 2;
        for (let k = 0; k < count; k++) {
          refillDeckIfNeeded();
          if (next.deck[0]) next.hands[victimIdx].push(next.deck.shift());
        }
        step = next.direction * 2;
      }

      next.turnIndex = (seatIdx + step + players.length * 4) % players.length;
      next.lastEvent = `${player.name} played ${card.color === 'wild' ? next.activeColor.toUpperCase() : card.color.toUpperCase()} ${card.value}!`;
      return { nextState: next, winnerId, draw };
    }
    throw Object.assign(new Error('Invalid card action'), { statusCode: 400 });
  }

  if (gameType === 'roulette') {
    if (action !== 'roulette_spin') {
      throw Object.assign(new Error('Invalid Roulette action'), { statusCode: 400 });
    }
    const myChips = Math.max(0, Math.floor(Number(next.chips?.[seatIdx] || 0)));
    if (next.ready?.[seatIdx] && players.some((p, i) => !p.isBot && !next.ready[i] && Number(next.chips[i] || 0) > 0)) {
      throw Object.assign(new Error('Wait for remaining players to place bets'), { statusCode: 400 });
    }

    const rawBets = Array.isArray(payload.bets) ? payload.bets.slice(0, 28) : [];
    const cleanBets = [];
    let betSum = 0;
    for (const b of rawBets) {
      const target = String(b?.target || '');
      const amount = Math.floor(Number(b?.amount || 0));
      if (!isValidRouletteTarget(target) || amount <= 0) continue;
      if (betSum + amount > myChips) {
        throw Object.assign(new Error('Total bet exceeds your table chips'), { statusCode: 400 });
      }
      betSum += amount;
      cleanBets.push({ target, amount });
    }
    if (myChips > 0 && cleanBets.length === 0) {
      throw Object.assign(new Error('Place at least one chip on the table before spinning!'), { statusCode: 400 });
    }

    next.pendingBets[seatIdx] = cleanBets;
    next.ready[seatIdx] = true;

    const waitingHuman = players.some(
      (p, idx) => !p.isBot && !next.ready[idx] && Number(next.chips[idx] || 0) > 0
    );
    if (waitingHuman) {
      next.lastEvent = `🎰 ${player.name} locked ${betSum.toLocaleString()} chips! Waiting for opponent...`;
      return { nextState: next, winnerId: null, draw: false };
    }

    // All humans locked -> bots place smart Jili bets & wheel spins!
    for (let i = 0; i < players.length; i++) {
      if (players[i].isBot) {
        next.pendingBets[i] = generateSmartRouletteBotBets(
          next.chips[i],
          next.history || [],
          next.luckyNumbers || []
        );
        next.ready[i] = true;
      }
    }

    const winNum = crypto.randomInt(37);
    const winColor = getRouletteColor(winNum);
    const luckyNumbers = next.luckyNumbers || [];
    const luckyHit = luckyNumbers.find((ln) => ln.num === winNum) || null;
    const perSeatResults = players.map((p, idx) => {
      const seatBets = next.pendingBets[idx] || [];
      let wagered = 0;
      let returned = 0;
      for (const b of seatBets) {
        wagered += b.amount;
        returned += computeRouletteBetReturn(b.target, b.amount, winNum, luckyNumbers);
      }
      const prevChips = Number(next.chips[idx] || 0);
      next.chips[idx] = Math.max(0, prevChips - wagered + returned);
      return {
        seatIdx: idx,
        name: p.name,
        wagered,
        returned,
        net: returned - wagered,
        chipsAfter: next.chips[idx],
      };
    });

    const spinSummary = {
      round: next.round,
      winNum,
      winColor,
      luckyMult: luckyHit?.mult || null,
      results: perSeatResults,
      seq: next.seq,
    };
    next.lastSpin = spinSummary;
    next.history = [...(next.history || []).slice(-19), { round: next.round, num: winNum, color: winColor, luckyMult: luckyHit?.mult || null }];

    const aliveSeats = next.chips.filter((c) => Number(c) > 0).length;
    const matchEnded = next.round >= (next.totalRounds || 5) || aliveSeats <= 1;

    if (matchEnded) {
      const maxChips = Math.max(...next.chips);
      const topSeats = next.chips
        .map((c, idx) => ({ c, idx }))
        .filter((x) => x.c === maxChips);
      if (topSeats.length > 1) {
        draw = true;
        next.lastEvent = `🎡 ${winNum} ${winColor.toUpperCase()}! 🤝 Match Draw at ${maxChips.toLocaleString()} chips!`;
      } else {
        const winSeat = topSeats[0].idx;
        winnerId = players[winSeat].id;
        next.lastEvent = `🎡 ${winNum} ${winColor.toUpperCase()}${luckyHit ? ` (${luckyHit.mult}x!)` : ''}! 👑 ${players[winSeat].name} WINS (${maxChips.toLocaleString()} chips)!`;
      }
      return { nextState: next, winnerId, draw };
    }

    next.round += 1;
    next.pendingBets = players.map(() => []);
    next.ready = players.map((p) => Boolean(p.isBot));
    next.luckyNumbers = generateRoyalLuckyNumbers();
    next.lastEvent = `🎡 Pocket ${winNum} (${winColor.toUpperCase()}${luckyHit ? ` ⚡${luckyHit.mult}x` : ''})! Round ${next.round}/${next.totalRounds} Open!`;
    return { nextState: next, winnerId: null, draw: false };
  }

  throw Object.assign(new Error('Unsupported game'), { statusCode: 400 });
}

function computeSingleBotStep({ gameType, players, state, carromPlan = null }) {
  const bot = players[state?.turnIndex];
  if (!bot || !bot.isBot) return null;

  if (gameType === 'ttt') {
    const botMark = state.turnIndex === 0 ? 'X' : 'O';
    const oppMark = botMark === 'X' ? 'O' : 'X';
    const pick = chooseBestTttCell([...state.board], botMark, oppMark);
    if (pick < 0) return null;
    return applySingleGameStep({ gameType, players, state, seatIdx: state.turnIndex, action: 'ttt_move', payload: { cellIndex: pick } });
  }

  if (gameType === 'ludo') {
    if (state.phase === 'roll') {
      return applySingleGameStep({ gameType, players, state, seatIdx: state.turnIndex, action: 'ludo_roll', payload: {} });
    }
    const movable = getLudoMovableTokens(state.tokens[state.turnIndex], state.dice);
    if (movable.length === 0) return null;
    const pickedToken = chooseBestLudoToken({
      tokensBySeat: state.tokens,
      seatIdx: state.turnIndex,
      dice: state.dice,
      movable,
      safeTiles: LUDO_SAFE_TILES,
      homeStep: LUDO_HOME_STEP,
      getGlobalTile: getLudoGlobalTile,
    });
    return applySingleGameStep({
      gameType,
      players,
      state,
      seatIdx: state.turnIndex,
      action: 'ludo_move',
      payload: { tokenIndex: pickedToken ?? movable[0] },
    });
  }

  if (gameType === 'carrom') {
    const plan = carromPlan || planSmartCarromShot(state, state.turnIndex);
    return applySingleGameStep({
      gameType,
      players,
      state,
      seatIdx: state.turnIndex,
      action: 'carrom_shot',
      payload: {
        pucks: plan.sim.pucks,
        pocketedIds: plan.sim.pocketedIds,
        strikerFouled: plan.sim.strikerFouled,
      },
    });
  }

  if (gameType === 'cards') {
    const hand = state.hands[state.turnIndex] || [];
    const pick = chooseBestCardsMove({
      hand,
      topCard: state.discardTop,
      activeColor: state.activeColor,
      direction: state.direction,
      hands: state.hands,
      seatIdx: state.turnIndex,
      cardColors: CARD_COLORS,
    });
    if (pick) {
      return applySingleGameStep({
        gameType,
        players,
        state,
        seatIdx: state.turnIndex,
        action: 'cards_play',
        payload: { cardIndex: pick.cardIndex, chosenColor: pick.chosenColor },
      });
    }
    return applySingleGameStep({ gameType, players, state, seatIdx: state.turnIndex, action: 'cards_draw', payload: {} });
  }

  return null;
}

function sanitizeTableForViewer(row, viewerId) {
  const players = JSON.parse(row.players_json || '[]');
  const rawState = JSON.parse(row.state_json || '{}');
  let safeState = rawState;
  if (row.game_type === 'cards' && Array.isArray(rawState.hands)) {
    const viewerSeat = players.findIndex((p) => p.id === viewerId);
    safeState = {
      ...rawState,
      deck: undefined,
      deckCount: Array.isArray(rawState.deck) ? rawState.deck.length : 0,
      handCounts: rawState.hands.map((h) => h.length),
      myHand: viewerSeat >= 0 ? rawState.hands[viewerSeat] : [],
      hands: undefined,
    };
  } else if (row.game_type === 'roulette' && Array.isArray(rawState.pendingBets)) {
    const viewerSeat = players.findIndex((p) => p.id === viewerId);
    safeState = {
      ...rawState,
      pendingTotals: rawState.pendingBets.map((arr) =>
        (arr || []).reduce((acc, b) => acc + Number(b?.amount || 0), 0)
      ),
      pendingBets: rawState.pendingBets.map((arr, idx) => (idx === viewerSeat ? arr : [])),
    };
  }
  return {
    id: row.id,
    roomId: row.room_id || '',
    gameType: row.game_type,
    mode: row.mode,
    stakeCoins: row.stake_coins,
    potCoins: row.stake_coins * players.filter((p) => !p.isBot).length,
    maxPlayers: row.max_players,
    hostId: row.host_id,
    invitedUserId: row.invited_user_id || '',
    status: row.status,
    players,
    state: safeState,
    winnerId: row.winner_id || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Authoritative Real-Time Multiplayer Arena Router: Ludo, Tic-Tac-Toe, Physics Carrom, Royal Color Cards.
 */
export function createMultiplayerRouter({ db, requireAuth, broadcastToRoom, notifyUser }) {
  const router = Router();
  const botTimers = new Map();
  const plannedCarromShots = new Map();

  function clearBotTimer(tableId) {
    const timers = botTimers.get(tableId);
    if (Array.isArray(timers)) {
      for (const t of timers) clearTimeout(t);
    }
    botTimers.delete(tableId);
    plannedCarromShots.delete(tableId);
  }

  function emitTableUpdate(row) {
    const players = JSON.parse(row.players_json || '[]');
    if (row.room_id) {
      // Per-player notifications for hidden-card games & generic room refresh signal
      broadcastToRoom?.(row.room_id, { type: 'multiplayer_refresh', roomId: row.room_id, tableId: row.id });
    }
    for (const p of players) {
      if (!p.isBot) {
        notifyUser?.(p.id, { type: 'multiplayer_table', table: sanitizeTableForViewer(row, p.id) });
      }
    }
    if (row.invited_user_id && !players.some((p) => p.id === row.invited_user_id)) {
      notifyUser?.(row.invited_user_id, { type: 'multiplayer_table', table: sanitizeTableForViewer(row, row.invited_user_id) });
    }
  }

  function emitLiveBotEvent(row, bot, event) {
    const players = JSON.parse(row.players_json || '[]');
    for (const p of players) {
      if (!p.isBot) {
        notifyUser?.(p.id, {
          type: 'mp_live_event',
          tableId: row.id,
          fromUserId: bot.id,
          fromName: bot.name,
          event,
        });
      }
    }
  }

  function commitStepResult(row, players, stepResult, now) {
    const isFinished = Boolean(stepResult.winnerId) || stepResult.draw;
    const potCoins = row.stake_coins * players.filter((p) => !p.isBot).length;

    runInTransaction(db, () => {
      db.prepare('UPDATE multiplayer_tables SET status = ?, state_json = ?, winner_id = ?, updated_at = ? WHERE id = ?').run(
        isFinished ? 'finished' : 'playing',
        JSON.stringify(stepResult.nextState),
        stepResult.winnerId || '',
        now,
        row.id
      );

      if (isFinished) {
        if (stepResult.draw && potCoins > 0) {
          for (const p of players) {
            if (!p.isBot) {
              adjustBalance(db, {
                userId: p.id,
                currency: 'COIN',
                delta: row.stake_coins,
                txType: 'GAME_TABLE_REFUND',
                referenceId: row.id,
                note: `Draw refund (${row.game_type.toUpperCase()})`,
              });
            }
          }
        } else if (stepResult.winnerId && !String(stepResult.winnerId).startsWith('bot_')) {
          if (potCoins > 0) {
            adjustBalance(db, {
              userId: stepResult.winnerId,
              currency: 'COIN',
              delta: potCoins,
              txType: 'MULTIPLAYER_WIN',
              referenceId: row.id,
              note: `Won ${potCoins.toLocaleString()} Coins in ${row.game_type.toUpperCase()}`,
            });
          }
          // Reward progression on real coin matches
          if (row.stake_coins > 0) {
            for (const p of players) {
              if (!p.isBot) {
                const winBonusXp = p.id === stepResult.winnerId ? Math.max(2500, Math.floor(potCoins / 4)) : Math.max(500, Math.floor(row.stake_coins / 15));
                applyUserProgression(db, p.id, {
                  addedXp: winBonusXp,
                  wageredCoins: row.stake_coins,
                  now,
                });
                recordEventProgress(db, {
                  userId: p.id,
                  metrics: {
                    game_wager: row.stake_coins,
                    combined_spend: row.stake_coins,
                    room_activity: p.id === stepResult.winnerId ? 40 : 10,
                  },
                });
              }
            }
          }
        }
      }
    });

    const updated = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
    emitTableUpdate(updated);
    return updated;
  }

  function executeSingleBotStep(tableId) {
    const carromPlan = plannedCarromShots.get(tableId) || null;
    clearBotTimer(tableId);
    let row;
    try {
      row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(tableId);
    } catch {
      return;
    }
    if (!row || row.status !== 'playing') return;

    const players = JSON.parse(row.players_json || '[]');
    const currentState = JSON.parse(row.state_json || '{}');
    const stepResult = computeSingleBotStep({ gameType: row.game_type, players, state: currentState, carromPlan });
    if (!stepResult) return;

    const now = new Date().toISOString();
    const updated = commitStepResult(row, players, stepResult, now);
    if (updated && updated.status === 'playing') {
      scheduleBotTurnIfNeeded(updated);
    }
  }

  function scheduleBotTurnIfNeeded(rowOrId) {
    let row = typeof rowOrId === 'string'
      ? db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(rowOrId)
      : rowOrId;
    if (!row || row.status !== 'playing') return;
    if (botTimers.has(row.id)) return;

    const players = JSON.parse(row.players_json || '[]');
    const state = JSON.parse(row.state_json || '{}');
    const bot = players[state.turnIndex];
    if (!bot || !bot.isBot) return;

    const handles = [];
    const reg = (fn, ms) => {
      const t = setTimeout(fn, ms);
      t.unref?.();
      handles.push(t);
      return t;
    };

    if (row.game_type === 'ludo') {
      if (state.phase === 'roll') {
        const humanHopMs = state.lastMove?.dice ? Math.min(1800, Math.max(1050, state.lastMove.dice * 135 + 480)) : 1100;
        reg(() => {
          try {
            const fresh = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
            if (fresh && fresh.status === 'playing') {
              emitLiveBotEvent(fresh, bot, { kind: 'ludo_rolling' });
            }
          } catch {
            // ignore if DB closed during shutdown
          }
        }, Math.max(300, humanHopMs - 420));
        reg(() => executeSingleBotStep(row.id), humanHopMs);
      } else {
        reg(() => executeSingleBotStep(row.id), 900);
      }
    } else if (row.game_type === 'carrom') {
      const plan = planSmartCarromShot(state, state.turnIndex);
      plannedCarromShots.set(row.id, plan);
      const { strikerX, strikerY, aimDrag, vx, vy } = plan;

      reg(() => {
        try {
          const fresh = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
          if (fresh && fresh.status === 'playing') {
            emitLiveBotEvent(fresh, bot, { kind: 'carrom_aim', strikerX, strikerY, aimDrag });
          }
        } catch {}
      }, 900);
      reg(() => {
        try {
          const fresh = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
          if (fresh && fresh.status === 'playing') {
            emitLiveBotEvent(fresh, bot, { kind: 'carrom_shoot', strikerX, strikerY, vx, vy });
          }
        } catch {}
      }, 1450);
      reg(() => executeSingleBotStep(row.id), 2700);
    } else {
      reg(() => executeSingleBotStep(row.id), 1050);
    }

    botTimers.set(row.id, handles);
  }

  function joinTableAtomic(row, joiningUser) {
    const players = JSON.parse(row.players_json || '[]');
    if (players.some((p) => p.id === joiningUser.id)) {
      return { row, alreadySeated: true };
    }
    if (players.length >= row.max_players) {
      throw Object.assign(new Error('Table is already full'), { statusCode: 409 });
    }
    players.push({
      id: joiningUser.id,
      name: joiningUser.name,
      avatarUrl: joiningUser.avatar_url,
      userLevel: joiningUser.user_level || 1,
      isBot: false,
    });
    const nextStatus = players.length >= row.max_players ? 'playing' : 'waiting';
    const nextState = nextStatus === 'playing' ? createInitialGameState(row.game_type, players) : {};
    const now = new Date().toISOString();

    runInTransaction(db, () => {
      if (row.stake_coins > 0) {
        adjustBalance(db, {
          userId: joiningUser.id,
          currency: 'COIN',
          delta: -row.stake_coins,
          txType: 'GAME_TABLE_STAKE',
          referenceId: row.id,
          note: `Joined ${row.game_type.toUpperCase()} match (${row.stake_coins} Coins)`,
        });
      }
      db.prepare(
        'UPDATE multiplayer_tables SET status = ?, players_json = ?, state_json = ?, updated_at = ? WHERE id = ?'
      ).run(nextStatus, JSON.stringify(players), JSON.stringify(nextState), now, row.id);
    });

    const updated = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
    return { row: updated, alreadySeated: false };
  }

  router.get('/tables', requireAuth, (req, res) => {
    const roomId = String(req.query.roomId || '').trim();
    const cutoffIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const rows = roomId
      ? db
          .prepare(
            `SELECT * FROM multiplayer_tables
             WHERE room_id = ? AND status IN ('waiting', 'playing', 'finished') AND updated_at >= ?
             ORDER BY updated_at DESC LIMIT 20`
          )
          .all(roomId, cutoffIso)
      : db
          .prepare(
            `SELECT * FROM multiplayer_tables
             WHERE ((status = 'waiting' AND room_id = '' AND updated_at >= ?)
                OR players_json LIKE ?
                OR invited_user_id = ?)
             ORDER BY updated_at DESC LIMIT 25`
          )
          .all(cutoffIso, `%${req.user.id}%`, req.user.id);

    const friends = db
      .prepare(
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.user_level, u.vip_level,
                EXISTS(SELECT 1 FROM follows f1 WHERE f1.follower_id = ? AND f1.following_id = u.id) AS i_follow,
                EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = u.id AND f2.following_id = ?) AS follows_me
         FROM users u
         WHERE u.id != ? AND u.is_banned = 0
         ORDER BY (i_follow + follows_me) DESC, u.user_level DESC LIMIT 30`
      )
      .all(req.user.id, req.user.id, req.user.id);

    res.json({
      tables: rows.map((r) => sanitizeTableForViewer(r, req.user.id)),
      friends,
    });
  });

  router.get('/tables/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Match table not found' });
    scheduleBotTurnIfNeeded(row);
    res.json({ table: sanitizeTableForViewer(row, req.user.id) });
  });

  router.post('/tables', requireAuth, (req, res) => {
    const parsed = createTableSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const data = parsed.data;
    const maxPlayers = data.gameType === 'ttt' ? 2 : data.maxPlayers;
    const stakeCoins = data.mode === 'coins' ? Math.max(30000, data.stakeCoins) : 0;
    if (data.mode === 'coins' && data.withBot) {
      return res.status(400).json({ error: 'Practice bots are only available in Free Play mode' });
    }

    // Auto-Matchmaking: if an identical open waiting table exists (within last 2h), match immediately instead of leaving two 1/2 orphan tables!
    if (!data.withBot && !data.invitedUserId && data.autoMatch) {
      const cutoffIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
      const candidates = db
        .prepare(
          `SELECT * FROM multiplayer_tables
           WHERE status = 'waiting' AND game_type = ? AND mode = ? AND stake_coins = ? AND max_players = ? AND room_id = ? AND invited_user_id = '' AND updated_at >= ?
           ORDER BY created_at ASC LIMIT 10`
        )
        .all(data.gameType, data.mode, stakeCoins, maxPlayers, data.roomId || '', cutoffIso);

      for (const cand of candidates) {
        const candPlayers = JSON.parse(cand.players_json || '[]');
        if (candPlayers.length < cand.max_players && !candPlayers.some((p) => p.id === req.user.id)) {
          try {
            const { row: matchedRow } = joinTableAtomic(cand, req.user);
            emitTableUpdate(matchedRow);
            return res.status(200).json({
              table: sanitizeTableForViewer(matchedRow, req.user.id),
              matchedExisting: true,
            });
          } catch (err) {
            return res.status(err.statusCode || 400).json({ error: err.message });
          }
        }
      }
    }

    const tableId = `mpt_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const players = [
      {
        id: req.user.id,
        name: req.user.name,
        avatarUrl: req.user.avatar_url,
        userLevel: req.user.user_level || 1,
        isBot: false,
      },
    ];
    let status = 'waiting';
    if (data.withBot && data.mode === 'free') {
      players.push({
        id: `bot_aura_${tableId}`,
        name: 'Aura Bot',
        avatarUrl: '🤖',
        userLevel: 5,
        isBot: true,
      });
      status = 'playing';
    }

    const initialState = status === 'playing' ? createInitialGameState(data.gameType, players) : {};

    try {
      runInTransaction(db, () => {
        if (stakeCoins > 0) {
          adjustBalance(db, {
            userId: req.user.id,
            currency: 'COIN',
            delta: -stakeCoins,
            txType: 'GAME_TABLE_STAKE',
            referenceId: tableId,
            note: `Escrowed ${stakeCoins} Coins for ${data.gameType.toUpperCase()} match`,
          });
        }
        db.prepare(
          `INSERT INTO multiplayer_tables (id, room_id, game_type, mode, stake_coins, max_players, host_id, invited_user_id, status, players_json, state_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          tableId,
          data.roomId || '',
          data.gameType,
          data.mode,
          stakeCoins,
          maxPlayers,
          req.user.id,
          data.invitedUserId || '',
          status,
          JSON.stringify(players),
          JSON.stringify(initialState),
          now,
          now
        );

        if (data.invitedUserId && data.invitedUserId !== req.user.id) {
          db.prepare(
            `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
             VALUES (?, ?, ?, ?, 'game_invite', 'games', ?, 0, ?)`
          ).run(
            `ntc_${crypto.randomUUID()}`,
            data.invitedUserId,
            `🎮 ${req.user.name} invited you to ${data.gameType.toUpperCase()}!`,
            stakeCoins > 0 ? `Stake: ${stakeCoins} Real Coins • Join in Game Center!` : 'Free Friendly Match • Join in Game Center!',
            JSON.stringify({ tableId, gameType: data.gameType }),
            now
          );
        }
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(tableId);
    emitTableUpdate(row);

    // If started inside a Live Room, notify ALL room participants via live chat + floating invite bar!
    if (data.roomId && status === 'waiting') {
      const msgId = `msg_mp_${crypto.randomUUID()}`;
      const label = data.gameType.toUpperCase();
      const stakeLabel = stakeCoins > 0 ? `${stakeCoins} Real Coins` : 'Free Friendly Match';
      const inviteText = `🎮 ${req.user.name} started a ${label} table (${stakeLabel})! Tap Games → Arena or the top banner to join!`;
      const meta = JSON.stringify({ tableId, gameType: data.gameType, mode: data.mode, stakeCoins });
      db.prepare(
        `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
         VALUES (?, ?, ?, 'game', ?, ?, ?)`
      ).run(msgId, data.roomId, req.user.id, inviteText, meta, now);
      broadcastToRoom?.(data.roomId, {
        type: 'chat_message',
        roomId: data.roomId,
        message: {
          id: msgId,
          room_id: data.roomId,
          user_id: req.user.id,
          sender_name: req.user.name,
          sender_avatar: req.user.avatar_url,
          type: 'game',
          content: inviteText,
          meta_json: meta,
          created_at: now,
        },
      });
      broadcastToRoom?.(data.roomId, {
        type: 'multiplayer_invite',
        roomId: data.roomId,
        table: sanitizeTableForViewer(row, ''),
      });
    }

    res.status(201).json({ table: sanitizeTableForViewer(row, req.user.id), matchedExisting: false });
  });

  router.post('/tables/:id/join', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Match table not found' });
    if (row.status !== 'waiting') return res.status(400).json({ error: 'Match has already started or ended' });

    try {
      const { row: updated } = joinTableAtomic(row, req.user);
      emitTableUpdate(updated);
      res.json({ table: sanitizeTableForViewer(updated, req.user.id) });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/tables/:id/start', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Table not found' });
    if (row.host_id !== req.user.id) return res.status(403).json({ error: 'Only host can start early' });
    if (row.status !== 'waiting') return res.status(400).json({ error: 'Match not in waiting state' });

    const players = JSON.parse(row.players_json || '[]');
    if (players.length < 2) return res.status(400).json({ error: 'Need at least 2 players to start' });

    const nextState = createInitialGameState(row.game_type, players);
    db.prepare('UPDATE multiplayer_tables SET status = ?, state_json = ?, updated_at = ? WHERE id = ?').run(
      'playing',
      JSON.stringify(nextState),
      new Date().toISOString(),
      row.id
    );
    const updated = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
    clearBotTimer(row.id);
    emitTableUpdate(updated);
    res.json({ table: sanitizeTableForViewer(updated, req.user.id) });
  });

  router.post('/tables/:id/cancel', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Table not found' });
    if (row.host_id !== req.user.id) return res.status(403).json({ error: 'Only host can cancel table' });
    if (row.status !== 'waiting') return res.status(400).json({ error: 'Cannot cancel an active or finished game' });

    const players = JSON.parse(row.players_json || '[]');
    runInTransaction(db, () => {
      if (row.stake_coins > 0) {
        for (const p of players) {
          if (!p.isBot) {
            adjustBalance(db, {
              userId: p.id,
              currency: 'COIN',
              delta: row.stake_coins,
              txType: 'GAME_TABLE_REFUND',
              referenceId: row.id,
              note: `Refund from cancelled ${row.game_type.toUpperCase()} table`,
            });
          }
        }
      }
      db.prepare("UPDATE multiplayer_tables SET status = 'cancelled', updated_at = ? WHERE id = ?").run(
        new Date().toISOString(),
        row.id
      );
    });
    const updated = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(row.id);
    clearBotTimer(row.id);
    emitTableUpdate(updated);
    res.json({ table: sanitizeTableForViewer(updated, req.user.id) });
  });

  router.post('/tables/:id/action', requireAuth, (req, res) => {
    const parsed = actionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const row = db.prepare('SELECT * FROM multiplayer_tables WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Match not found' });
    if (row.status !== 'playing') return res.status(400).json({ error: 'Match is not currently active' });

    const players = JSON.parse(row.players_json || '[]');
    const seatIdx = players.findIndex((p) => p.id === req.user.id);
    if (seatIdx < 0) return res.status(403).json({ error: 'You are not seated in this match' });

    const currentState = JSON.parse(row.state_json || '{}');
    if (
      parsed.data.payload?.expectedSeq !== undefined &&
      Number(parsed.data.payload.expectedSeq) !== Number(currentState.seq || 0)
    ) {
      return res.status(409).json({
        error: 'Board already updated — syncing latest turn!',
        table: sanitizeTableForViewer(row, req.user.id),
      });
    }
    let stepResult;
    try {
      stepResult = applySingleGameStep({
        gameType: row.game_type,
        players,
        state: currentState,
        seatIdx,
        action: parsed.data.action,
        payload: parsed.data.payload,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    const now = new Date().toISOString();
    clearBotTimer(row.id);
    const updated = commitStepResult(row, players, stepResult, now);
    if (updated && updated.status === 'playing') {
      scheduleBotTurnIfNeeded(updated);
    }

    const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.json({
      table: sanitizeTableForViewer(updated, req.user.id),
      user: sanitizeUser(freshUser, true, badges),
    });
  });

  return router;
}
