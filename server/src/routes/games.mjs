import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { GAMES_CATALOG, GREEDY_CAT_ITEMS } from '../config.mjs';
import { adjustBalance, applyUserProgression, getUserBadges, runInTransaction } from '../db.mjs';
import { recordEventProgress } from '../eventsEngine.mjs';
import { sanitizeUser } from '../auth.mjs';
import {
  computeRouletteBetReturn,
  generateRoyalLuckyNumbers,
  getRouletteColor,
  isValidRouletteTarget,
} from './gameAiEngine.mjs';

const playSchema = z.object({
  gameId: z.enum([
    'royal_roulette',
    'mines',
    'greedy_cat',
    'lucky_olympus',
    'lion_tiger',
    'crash',
    'fishing',
    'slot_frenzy',
    'chicken_cross',
    'teen_patti',
    'ludo',
  ]),
  betAmount: z.number().int().min(100).max(50000000),
  currency: z.enum(['COIN', 'DIAMOND', 'FUN']).optional().default('COIN'),
  practice: z.boolean().optional().default(false),
  choice: z.any().optional(),
});

const minesStartSchema = z.object({
  betAmount: z.number().int().min(30000).max(50000000),
  minesCount: z.number().int().min(1).max(24).optional().default(3),
  currency: z.enum(['COIN', 'FUN']).optional().default('COIN'),
});

const minesRevealSchema = z.object({
  roundId: z.string().min(4),
  tileIndex: z.number().int().min(0).max(24),
});

const minesCashoutSchema = z.object({
  roundId: z.string().min(4),
});

function randFloat() {
  return crypto.randomInt(0, 10000) / 10000;
}

const VEG_IDS = ['tomato', 'pepper', 'carrot', 'corn'];
const NONVEG_IDS = ['shrimp', 'meat', 'fish', 'chicken'];

function resolveGreedyCat(choice, totalBet) {
  // True mathematical 1/multiplier inverse weighting across the 8 foods:
  // 4 Veg plates @ 5x each, 4 Non-Veg plates @ 10x / 15x / 25x / 45x -> ~97.1% theoretical RTP (zero arbitrage).
  const weights = [
    { id: 'tomato', weight: 2000 },
    { id: 'pepper', weight: 2000 },
    { id: 'carrot', weight: 2000 },
    { id: 'corn', weight: 2000 },
    { id: 'shrimp', weight: 1000 },
    { id: 'meat', weight: 667 },
    { id: 'fish', weight: 400 },
    { id: 'chicken', weight: 222 },
  ];
  const totalW = weights.reduce((s, w) => s + w.weight, 0);
  let pick = crypto.randomInt(0, totalW);
  let winner = GREEDY_CAT_ITEMS[1];
  for (const w of weights) {
    pick -= w.weight;
    if (pick < 0) {
      winner = GREEDY_CAT_ITEMS.find((x) => x.id === w.id) || winner;
      break;
    }
  }

  // Multi-apply support: Expand `salad` (4 Veg @ 5x) and `pizza` / `nonveg` (4 Non-Veg @ 10x/15x/25x/45x)
  // AND stack with any direct plate stakes simultaneously!
  const effectiveStakes = {};
  const addStake = (id, amt) => {
    if (amt > 0) effectiveStakes[id] = (effectiveStakes[id] || 0) + amt;
  };

  if (choice && typeof choice === 'object' && choice.stakes && typeof choice.stakes === 'object') {
    const entries = Object.entries(choice.stakes).filter(([, v]) => Number(v) > 0);
    const rawSum = entries.reduce((acc, [, v]) => acc + Number(v), 0);
    const scale = rawSum > 0 ? totalBet / rawSum : 0;
    for (const [key, val] of entries) {
      const scaled = Math.floor(Number(val) * scale);
      if (key === 'salad') {
        const split = Math.floor(scaled / VEG_IDS.length);
        for (const vid of VEG_IDS) addStake(vid, split);
      } else if (key === 'pizza' || key === 'nonveg') {
        const split = Math.floor(scaled / NONVEG_IDS.length);
        for (const nvid of NONVEG_IDS) addStake(nvid, split);
      } else if (GREEDY_CAT_ITEMS.some((i) => i.id === key)) {
        addStake(key, scaled);
      }
    }
  } else {
    const selectedId = typeof choice === 'string' ? choice : choice?.selectedId || 'tomato';
    if (selectedId === 'salad') {
      const split = Math.floor(totalBet / VEG_IDS.length);
      for (const vid of VEG_IDS) addStake(vid, split);
    } else if (selectedId === 'pizza' || selectedId === 'nonveg') {
      const split = Math.floor(totalBet / NONVEG_IDS.length);
      for (const nvid of NONVEG_IDS) addStake(nvid, split);
    } else {
      addStake(selectedId, totalBet);
    }
  }

  const winningStake = effectiveStakes[winner.id] || 0;
  const exactPayout = Math.floor(winningStake * winner.multiplier);
  const multiplier = totalBet > 0 ? Number((exactPayout / totalBet).toFixed(2)) : 0;

  return {
    multiplier,
    exactPayout,
    detail: {
      winningItem: winner,
      winningGroup: winner.group === 'salad' ? 'Veg Salad (5x)' : `Non-Veg (${winner.multiplier}x)`,
      effectiveStakes,
      winningStake,
      roundNumber: 775800 + (Date.now() % 99999),
    },
  };
}

function resolveLuckyOlympus() {
  const symbols = ['⚡', '👑', '🔱', '🏺', '💎', '💍'];
  const grid = Array.from({ length: 15 }, () => symbols[crypto.randomInt(symbols.length)]);
  const counts = {};
  for (const s of grid) counts[s] = (counts[s] || 0) + 1;
  const maxSame = Math.max(...Object.values(counts));
  const lightningOrb = randFloat() < 0.18 ? [2, 3, 5, 10][crypto.randomInt(4)] : 1;
  let base = 0;
  if (maxSame >= 7) base = 8;
  else if (maxSame >= 5) base = 1.9;
  else if (maxSame >= 4) base = 0.8;
  const multiplier = Number((base * lightningOrb).toFixed(2));
  return {
    multiplier,
    detail: { grid, lightningOrb, maxSame },
  };
}

function resolveLionTiger(choice) {
  const side = ['lion', 'tiger', 'tie'].includes(choice?.side) ? choice.side : 'lion';
  const lionCard = crypto.randomInt(1, 14);
  const tigerCard = crypto.randomInt(1, 14);
  const outcome = lionCard > tigerCard ? 'lion' : tigerCard > lionCard ? 'tiger' : 'tie';
  const multiplier = outcome === side ? (side === 'tie' ? 8 : 1.92) : 0;
  return {
    multiplier,
    detail: { lionCard, tigerCard, outcome, picked: side },
  };
}

function resolveCrash(choice) {
  const targetCashout = Math.min(25, Math.max(1.1, Number(choice?.targetCashout || 2.0)));
  const r = Math.max(0.01, randFloat());
  const crashPoint = Number(Math.max(1.0, Math.min(30, 0.91 / r)).toFixed(2));
  const won = crashPoint >= targetCashout;
  return {
    multiplier: won ? targetCashout : 0,
    detail: { crashPoint, targetCashout, won },
  };
}

function resolveFishing(choice) {
  const targets = [
    { id: 'goldfish', name: 'Goldfish', mult: 2, catchRate: 0.45 },
    { id: 'clownfish', name: 'Clownfish', mult: 4, catchRate: 0.23 },
    { id: 'puffer', name: 'Puffer', mult: 8, catchRate: 0.11 },
    { id: 'shark', name: 'Golden Shark', mult: 20, catchRate: 0.045 },
  ];
  const t = targets.find((x) => x.id === choice?.targetId) || targets[0];
  const caught = randFloat() < t.catchRate;
  return {
    multiplier: caught ? t.mult : 0,
    detail: { target: t.id, targetName: t.name, caught },
  };
}

function resolveSlotFrenzy() {
  const icons = ['7️⃣', '💎', '👑', '🔔', '🍒', '🍇'];
  const reels = [0, 1, 2].map(() => icons[crypto.randomInt(icons.length)]);
  let multiplier = 0;
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    multiplier = reels[0] === '7️⃣' ? 25 : reels[0] === '💎' ? 15 : 8;
  } else if (reels[0] === reels[1] || reels[1] === reels[2]) {
    multiplier = 1.4;
  }
  return { multiplier, detail: { reels } };
}

function resolveChickenCross(choice) {
  const steps = Math.min(6, Math.max(1, Number(choice?.steps || 2)));
  const laneMultipliers = [1.18, 1.5, 1.95, 2.75, 4.0, 7.2];
  // Genuine per-step survival odds (~80% each lane)
  let trapStep = 7;
  for (let s = 1; s <= 6; s++) {
    if (randFloat() < 0.22) {
      trapStep = s;
      break;
    }
  }
  const survived = steps < trapStep;
  const multiplier = survived ? laneMultipliers[steps - 1] : 0;
  return {
    multiplier,
    detail: { steps, trapStep, survived },
  };
}

const CARD_SUITS = ['♠', '♥', '♦', '♣'];

/**
 * Evaluates a 3-card Teen Patti hand (values 2..14, optional suits) according to standard
 * hierarchy: Trail > Pure Sequence > Sequence > Color > Pair > High Card.
 */
function evalThreeCardHand(rawCards) {
  const cards = rawCards.map((c) => (typeof c === 'number' ? { v: c, s: '' } : c));
  const sorted = [...cards].sort((x, y) => x.v - y.v);
  const [a, b, c] = sorted.map((card) => card.v);
  const sameSuit = Boolean(sorted[0].s) && sorted.every((card) => card.s === sorted[0].s);
  const isNormalSeq = a + 1 === b && b + 1 === c;
  const isAceLowSeq = a === 2 && b === 3 && c === 14;
  const isSeq = isNormalSeq || isAceLowSeq;
  const seqRank = isAceLowSeq ? 135 : c * 10;

  if (a === b && b === c) {
    return { rank: 6, label: 'Trail (Three of a Kind)', score: 6_000_000 + a };
  }
  if (isSeq && sameSuit) {
    return { rank: 5, label: 'Pure Sequence', score: 5_000_000 + seqRank };
  }
  if (isSeq) {
    return { rank: 4, label: 'Sequence', score: 4_000_000 + seqRank };
  }
  if (sameSuit) {
    return { rank: 3, label: 'Color (Flush)', score: 3_000_000 + c * 225 + b * 15 + a };
  }
  if (a === b || b === c) {
    const pairVal = b;
    const kicker = a === b ? c : a;
    return { rank: 2, label: 'Pair', score: 2_000_000 + pairVal * 20 + kicker };
  }
  return { rank: 1, label: 'High Card', score: 1_000_000 + c * 225 + b * 15 + a };
}

function buildShuffledDeck() {
  const deck = [];
  for (const s of CARD_SUITS) {
    for (let v = 2; v <= 14; v++) deck.push({ v, s });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function resolveTeenPatti(choice) {
  const deck = buildShuffledDeck();
  const rawPot = typeof choice?.pot === 'string' ? choice.pot.toUpperCase() : '';
  const potKeys = ['A', 'B', 'C'];

  if (potKeys.includes(rawPot)) {
    const chosenPot = rawPot;
    const dealt = {
      A: deck.slice(0, 3),
      B: deck.slice(3, 6),
      C: deck.slice(6, 9),
    };
    const pots = {};
    for (const k of potKeys) {
      const ev = evalThreeCardHand(dealt[k]);
      pots[k] = { cards: dealt[k], hand: ev.label, rank: ev.rank, score: ev.score };
    }
    const topScore = Math.max(pots.A.score, pots.B.score, pots.C.score);
    const tiedWinners = potKeys.filter((k) => pots[k].score === topScore);
    const winnerPot = tiedWinners[0];
    const isTieForPlayer = tiedWinners.length > 1 && tiedWinners.includes(chosenPot);
    const won = tiedWinners.length === 1 && winnerPot === chosenPot;
    const multiplier = won ? 2.85 : isTieForPlayer ? 1 : 0;

    const otherPots = potKeys.filter((k) => k !== chosenPot);
    const bestOtherPot = pots[otherPots[0]].score >= pots[otherPots[1]].score ? otherPots[0] : otherPots[1];

    return {
      multiplier,
      detail: {
        mode: 'three_pots',
        chosenPot,
        winnerPot,
        pots,
        playerCards: dealt[chosenPot].map((card) => card.v),
        dealerCards: dealt[bestOtherPot].map((card) => card.v),
        playerHand: pots[chosenPot].hand,
        dealerHand: pots[bestOtherPot].hand,
        won,
      },
    };
  }

  const playerHandCards = deck.slice(0, 3);
  const dealerHandCards = deck.slice(3, 6);
  const pEval = evalThreeCardHand(playerHandCards);
  const dEval = evalThreeCardHand(dealerHandCards);
  const won = pEval.score > dEval.score;
  const multiplier = won ? (pEval.rank >= 4 ? 3.2 : 1.9) : pEval.score === dEval.score ? 1 : 0;
  return {
    multiplier,
    detail: {
      playerCards: playerHandCards.map((card) => card.v),
      dealerCards: dealerHandCards.map((card) => card.v),
      playerHand: pEval.label,
      dealerHand: dEval.label,
      won,
    },
  };
}

function resolveLudo(choice) {
  // Optional fast high-6 mode if explicitly selected
  if (choice?.target === 'exact6') {
    const roll = crypto.randomInt(1, 7);
    const won = roll === 6;
    return {
      multiplier: won ? 5.2 : 0,
      detail: { mode: 'exact6', dice: roll, won, rolls: [] },
    };
  }

  // Server-authoritative 24-step Solo Ludo Circuit race: Player vs Lion Bot
  const GOAL = 24;
  let youPos = 0;
  let botPos = 0;
  const rolls = [];
  let winner = 'bot';
  let lastPlayerRoll = 1;

  for (let round = 0; round < 60; round += 1) {
    // Player turn (max 2 consecutive 6s bonus)
    let sixStreak = 0;
    while (true) {
      const roll = crypto.randomInt(1, 7);
      lastPlayerRoll = roll;
      youPos = Math.min(GOAL, youPos + roll);
      rolls.push({ actor: 'you', roll, youPos, botPos });
      if (youPos >= GOAL) {
        winner = 'you';
        break;
      }
      if (roll === 6 && sixStreak < 2) {
        sixStreak += 1;
        continue;
      }
      break;
    }
    if (youPos >= GOAL) break;

    // Lion Bot turn (max 2 consecutive 6s bonus)
    let botSixStreak = 0;
    while (true) {
      const botRoll = crypto.randomInt(1, 7);
      botPos = Math.min(GOAL, botPos + botRoll);
      rolls.push({ actor: 'bot', roll: botRoll, youPos, botPos });
      if (botPos >= GOAL) {
        winner = 'bot';
        break;
      }
      if (botRoll === 6 && botSixStreak < 2) {
        botSixStreak += 1;
        continue;
      }
      break;
    }
    if (botPos >= GOAL) break;
  }

  const won = winner === 'you';
  return {
    multiplier: won ? 1.88 : 0,
    detail: { mode: 'race', dice: lastPlayerRoll, youPos, botPos, winner, won, rolls },
  };
}

function resolveRoyalRoulette(choice, totalBet) {
  const luckyNumbers = generateRoyalLuckyNumbers();
  const winNum = crypto.randomInt(37);
  const winColor = getRouletteColor(winNum);

  const normalizedBets = [];
  if (Array.isArray(choice?.bets) && choice.bets.length > 0) {
    const valid = choice.bets
      .filter((b) => isValidRouletteTarget(b?.target) && Number(b?.amount) > 0)
      .slice(0, 64);
    const rawSum = valid.reduce((sum, b) => sum + Number(b.amount), 0);
    if (rawSum > 0) {
      let allocated = 0;
      valid.forEach((b, idx) => {
        const amt =
          idx === valid.length - 1
            ? Math.max(0, totalBet - allocated)
            : Math.floor((Number(b.amount) / rawSum) * totalBet);
        allocated += amt;
        if (amt > 0) normalizedBets.push({ target: String(b.target), amount: amt });
      });
    }
  }

  if (normalizedBets.length === 0) {
    const fallbackTarget = isValidRouletteTarget(choice?.target) ? String(choice.target) : 'red';
    normalizedBets.push({ target: fallbackTarget, amount: totalBet });
  }

  let exactPayout = 0;
  for (const b of normalizedBets) {
    exactPayout += computeRouletteBetReturn(b.target, b.amount, winNum, luckyNumbers);
  }
  const luckyHit = luckyNumbers.find((ln) => ln.num === winNum)?.mult || null;
  const multiplier = totalBet > 0 ? Number((exactPayout / totalBet).toFixed(2)) : 0;

  return {
    multiplier,
    exactPayout,
    detail: {
      winNum,
      winColor,
      luckyNumbers,
      luckyMult: luckyHit,
      bets: normalizedBets,
      exactPayout,
    },
  };
}

export function computeMinesMultiplier(minesCount, safeReveals) {
  const k = Math.floor(Number(safeReveals || 0));
  if (k <= 0) return 1;
  const m = Math.max(1, Math.min(24, Math.floor(Number(minesCount || 3))));
  const maxSafe = 25 - m;
  const clampedK = Math.min(k, maxSafe);
  let prob = 1;
  for (let i = 0; i < clampedK; i++) {
    prob *= (25 - m - i) / (25 - i);
  }
  return Math.max(1.01, Number((0.97 / prob).toFixed(2)));
}

function generateMinePositions(minesCount) {
  const m = Math.max(1, Math.min(24, Math.floor(Number(minesCount || 3))));
  const indices = Array.from({ length: 25 }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, m).sort((a, b) => a - b);
}

function resolveMinesQuick(choice) {
  const minesCount = Math.max(1, Math.min(24, Math.floor(Number(choice?.minesCount || 3))));
  const safeTarget = Math.max(1, Math.min(25 - minesCount, Math.floor(Number(choice?.picks || 2))));
  const mines = new Set(generateMinePositions(minesCount));
  const pool = Array.from({ length: 25 }, (_, i) => i);
  const picked = [];
  for (let i = 0; i < safeTarget; i++) {
    const j = crypto.randomInt(i, pool.length);
    [pool[i], pool[j]] = [pool[j], pool[i]];
    picked.push(pool[i]);
  }
  const hitMine = picked.some((idx) => mines.has(idx));
  const multiplier = hitMine ? 0 : computeMinesMultiplier(minesCount, safeTarget);
  return {
    multiplier,
    detail: { minesCount, picked, mines: [...mines], won: !hitMine },
  };
}

const GAME_RESOLVERS = {
  royal_roulette: resolveRoyalRoulette,
  mines: resolveMinesQuick,
  greedy_cat: resolveGreedyCat,
  lucky_olympus: resolveLuckyOlympus,
  lion_tiger: resolveLionTiger,
  crash: resolveCrash,
  fishing: resolveFishing,
  slot_frenzy: resolveSlotFrenzy,
  chicken_cross: resolveChickenCross,
  teen_patti: resolveTeenPatti,
  ludo: resolveLudo,
};

function recordRealRoundEffects(db, { userId, roundId, gameId, currency, betAmount, payoutAmount, multiplier, detail, now }) {
  const gainedXp = Math.max(500, Math.min(250000, Math.floor(betAmount / 10)));
  applyUserProgression(db, userId, {
    addedXp: gainedXp,
    wageredCoins: currency === 'COIN' ? betAmount : 0,
    now,
  });

  db.prepare(
    `INSERT INTO game_rounds (id, user_id, game_id, currency, bet_amount, payout_amount, multiplier, result_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(roundId, userId, gameId, currency, betAmount, payoutAmount, multiplier, JSON.stringify(detail), now);

  if (currency === 'COIN') {
    recordEventProgress(db, {
      userId,
      metrics: {
        game_wager: betAmount,
        combined_spend: betAmount,
      },
    });
  }

  if (payoutAmount >= 500000) {
    db.prepare(
      `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
       VALUES (?, ?, ?, ?, 'game_reward', 'games', ?, 0, ?)`
    ).run(
      `ntc_${crypto.randomUUID()}`,
      userId,
      `🏆 Big Win in ${gameId.toUpperCase()}!`,
      `You won ${payoutAmount.toLocaleString()} ${currency} (${multiplier}x)!`,
      JSON.stringify({ gameId, payoutAmount, currency }),
      now
    );
  }
  return gainedXp;
}

function maybeBroadcastBigWin(broadcastGlobal, { roundId, gameId, user, payoutAmount, currency, multiplier, now }) {
  if (currency === 'FUN') return;
  if (payoutAmount < 500 && multiplier < 5) return;
  const gameMeta = GAMES_CATALOG.find((g) => g.id === gameId);
  broadcastGlobal?.({
    type: 'global_banner',
    banner: {
      id: roundId,
      kind: 'big_win',
      gameId,
      gameName: gameMeta?.name || gameId,
      userName: user.name,
      userAvatar: user.avatar_url,
      vipLevel: user.vip_level,
      amount: payoutAmount,
      currency,
      multiplier,
      createdAt: now,
    },
  });
}

function serializeMinesRound(row, includeMines = false) {
  if (!row) return null;
  const revealed = JSON.parse(row.revealed_json || '[]');
  const nextReveals = revealed.length + 1;
  const maxSafe = 25 - row.mines_count;
  const mult = row.status === 'busted' ? 0 : computeMinesMultiplier(row.mines_count, revealed.length);
  const nextMultiplier =
    row.status === 'active' && nextReveals <= maxSafe
      ? computeMinesMultiplier(row.mines_count, nextReveals)
      : mult;
  const currentPayout = row.status === 'busted' ? 0 : Math.floor(row.bet_amount * mult);
  const nextPayout = Math.floor(row.bet_amount * nextMultiplier);
  const out = {
    id: row.id,
    currency: row.currency,
    betAmount: row.bet_amount,
    minesCount: row.mines_count,
    revealed,
    status: row.status,
    multiplier: mult,
    currentPayout,
    nextMultiplier,
    nextPayout,
    payoutAmount: row.payout_amount,
    createdAt: row.created_at,
  };
  if (includeMines || row.status !== 'active') {
    out.mines = JSON.parse(row.mines_json || '[]');
  }
  return out;
}

/**
 * Creates Game Center routes: 9 interactive games, Daily King & Lucky Star leaderboards, and global big-win broadcasts.
 */
export function createGamesRouter({ db, requireAuth, broadcastGlobal }) {
  const router = Router();

  router.get('/summary', requireAuth, (req, res) => {
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const luckyStars = db
      .prepare(
        `SELECT u.id, u.uid, u.name, u.avatar_url, u.vip_level,
                COALESCE(SUM(gr.payout_amount), 0) AS total_won
         FROM game_rounds gr
         JOIN users u ON u.id = gr.user_id
         WHERE gr.payout_amount > 0
         GROUP BY gr.user_id
         ORDER BY total_won DESC
         LIMIT 5`
      )
      .all();

    const greedyKings = db
      .prepare(
        `SELECT u.id, u.name, u.avatar_url, COALESCE(SUM(gr.payout_amount), 0) AS total_won
         FROM game_rounds gr
         JOIN users u ON u.id = gr.user_id
         WHERE gr.game_id = 'greedy_cat' AND gr.payout_amount > 0
         GROUP BY gr.user_id
         ORDER BY total_won DESC
         LIMIT 5`
      )
      .all();

    const aajKiJeet = db
      .prepare(
        `SELECT COALESCE(SUM(payout_amount), 0) AS total
         FROM game_rounds
         WHERE user_id = ? AND created_at LIKE ?`
      )
      .get(req.user.id, `${todayPrefix}%`).total;

    const myRecords = db
      .prepare(
        `SELECT id, game_id, currency, bet_amount, payout_amount, multiplier, result_json, created_at
         FROM game_rounds
         WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 20`
      )
      .all(req.user.id);

    res.json({
      games: GAMES_CATALOG,
      greedyCatItems: GREEDY_CAT_ITEMS,
      luckyStars,
      greedyKings,
      aajKiJeet,
      myRecords,
    });
  });

  router.post('/play', requireAuth, (req, res) => {
    const parsed = playSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { gameId, betAmount, currency, practice, choice } = parsed.data;
    if (!practice && betAmount < 30000) {
      return res.status(400).json({ error: 'Minimum game wager is 30,000 Coins' });
    }
    const resolver = GAME_RESOLVERS[gameId];
    if (!resolver) return res.status(404).json({ error: 'Game not found' });

    const outcome = resolver(choice, betAmount);
    const payoutAmount =
      typeof outcome.exactPayout === 'number'
        ? outcome.exactPayout
        : Math.floor(betAmount * outcome.multiplier);
    const roundId = `gr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    if (practice) {
      return res.json({
        roundId,
        gameId,
        practice: true,
        currency: 'FUN',
        betAmount,
        payoutAmount,
        multiplier: outcome.multiplier,
        detail: outcome.detail,
      });
    }

    const isFunWallet = currency === 'FUN';
    let updatedBalances;
    try {
      updatedBalances = runInTransaction(db, () => {
        let bal = adjustBalance(db, {
          userId: req.user.id,
          currency,
          delta: -betAmount,
          txType: isFunWallet ? 'FUN_GAME_WAGER' : 'GAME_WAGER',
          referenceId: roundId,
          note: `Played ${gameId} (${betAmount} ${currency})`,
        });

        if (payoutAmount > 0) {
          bal = adjustBalance(db, {
            userId: req.user.id,
            currency,
            delta: payoutAmount,
            txType: isFunWallet ? 'FUN_GAME_WIN' : 'GAME_WIN',
            referenceId: roundId,
            note: `Won ${payoutAmount} ${currency} (${outcome.multiplier}x) in ${gameId}`,
          });
        }

        // Only Real Coin / Diamond play earns XP, progressive levels, Gamer Badges & public winner broadcasts
        let gainedXp = 0;
        if (!isFunWallet) {
          gainedXp = recordRealRoundEffects(db, {
            userId: req.user.id,
            roundId,
            gameId,
            currency,
            betAmount,
            payoutAmount,
            multiplier: outcome.multiplier,
            detail: outcome.detail,
            now,
          });
        }

        return { balanceAfter: bal, gainedXp };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    maybeBroadcastBigWin(broadcastGlobal, {
      roundId,
      gameId,
      user: req.user,
      payoutAmount,
      currency,
      multiplier: outcome.multiplier,
      now,
    });

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.status(201).json({
      roundId,
      gameId,
      practice: false,
      currency,
      betAmount,
      payoutAmount,
      multiplier: outcome.multiplier,
      detail: outcome.detail,
      ...updatedBalances,
      user: sanitizeUser(updatedUser, true, badges),
    });
  });

  // -------------------------------------------------------------------------
  // Interactive Single-Player Royal Mines (5x5 Grid, 1-24 Mines, Cashout Anytime)
  // -------------------------------------------------------------------------
  router.get('/mines/active', requireAuth, (req, res) => {
    const row = db
      .prepare(
        `SELECT * FROM mines_rounds WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`
      )
      .get(req.user.id);
    res.json({ round: serializeMinesRound(row, false) });
  });

  router.post('/mines/start', requireAuth, (req, res) => {
    const parsed = minesStartSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { betAmount, minesCount, currency } = parsed.data;
    const existing = db
      .prepare(
        `SELECT * FROM mines_rounds WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`
      )
      .get(req.user.id);
    if (existing) {
      return res.status(409).json({
        error: 'Finish or cash out your active Mines round first.',
        round: serializeMinesRound(existing, false),
      });
    }

    const roundId = `mr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const isFunWallet = currency === 'FUN';
    const mines = generateMinePositions(minesCount);

    let updatedBalances;
    let roundRow;
    try {
      const txOut = runInTransaction(db, () => {
        const bal = adjustBalance(db, {
          userId: req.user.id,
          currency,
          delta: -betAmount,
          txType: isFunWallet ? 'FUN_GAME_WAGER' : 'GAME_WAGER',
          referenceId: roundId,
          note: `Started Royal Mines (${minesCount} mines, ${betAmount} ${currency})`,
        });

        db.prepare(
          `INSERT INTO mines_rounds (id, user_id, currency, bet_amount, mines_count, mines_json, revealed_json, status, multiplier, payout_amount, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, '[]', 'active', 1, 0, ?, ?)`
        ).run(roundId, req.user.id, currency, betAmount, minesCount, JSON.stringify(mines), now, now);

        const inserted = db.prepare('SELECT * FROM mines_rounds WHERE id = ?').get(roundId);
        return { bal, inserted };
      });
      updatedBalances = txOut.bal;
      roundRow = txOut.inserted;
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.status(201).json({
      round: serializeMinesRound(roundRow, false),
      ...updatedBalances,
      user: sanitizeUser(updatedUser, true, badges),
    });
  });

  router.post('/mines/reveal', requireAuth, (req, res) => {
    const parsed = minesRevealSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { roundId, tileIndex } = parsed.data;
    const now = new Date().toISOString();

    let result;
    try {
      result = runInTransaction(db, () => {
        const row = db
          .prepare('SELECT * FROM mines_rounds WHERE id = ? AND user_id = ?')
          .get(roundId, req.user.id);
        if (!row) {
          const e = new Error('Mines round not found');
          e.statusCode = 404;
          throw e;
        }
        if (row.status !== 'active') {
          const e = new Error('This Mines round is already finished');
          e.statusCode = 400;
          throw e;
        }
        const revealed = JSON.parse(row.revealed_json || '[]');
        if (revealed.includes(tileIndex)) {
          const e = new Error('Tile already revealed');
          e.statusCode = 400;
          throw e;
        }

        const mines = JSON.parse(row.mines_json || '[]');
        const nextRevealed = [...revealed, tileIndex];
        const isFunWallet = row.currency === 'FUN';

        if (mines.includes(tileIndex)) {
          const upd = db
            .prepare(
              `UPDATE mines_rounds
               SET revealed_json = ?, status = 'busted', multiplier = 0, payout_amount = 0, updated_at = ?
               WHERE id = ? AND status = 'active'`
            )
            .run(JSON.stringify(nextRevealed), now, roundId);
          if (upd.changes !== 1) {
            throw new Error('Round state changed concurrently');
          }

          if (!isFunWallet) {
            recordRealRoundEffects(db, {
              userId: req.user.id,
              roundId,
              gameId: 'mines',
              currency: row.currency,
              betAmount: row.bet_amount,
              payoutAmount: 0,
              multiplier: 0,
              detail: { minesCount: row.mines_count, revealed: nextRevealed, mines, bustedAt: tileIndex },
              now,
            });
          }

          const updated = db.prepare('SELECT * FROM mines_rounds WHERE id = ?').get(roundId);
          return {
            busted: true,
            autoCashout: false,
            tileIndex,
            round: serializeMinesRound(updated, true),
            balances: null,
          };
        }

        const newMult = computeMinesMultiplier(row.mines_count, nextRevealed.length);
        const payoutAmount = Math.floor(row.bet_amount * newMult);
        const maxSafe = 25 - row.mines_count;

        if (nextRevealed.length >= maxSafe) {
          const upd = db
            .prepare(
              `UPDATE mines_rounds
               SET revealed_json = ?, status = 'cashed_out', multiplier = ?, payout_amount = ?, updated_at = ?
               WHERE id = ? AND status = 'active'`
            )
            .run(JSON.stringify(nextRevealed), newMult, payoutAmount, now, roundId);
          if (upd.changes !== 1) {
            throw new Error('Round state changed concurrently');
          }

          const bal = adjustBalance(db, {
            userId: req.user.id,
            currency: row.currency,
            delta: payoutAmount,
            txType: isFunWallet ? 'FUN_GAME_WIN' : 'GAME_WIN',
            referenceId: roundId,
            note: `Cleared board in Royal Mines (${newMult}x)`,
          });

          if (!isFunWallet) {
            recordRealRoundEffects(db, {
              userId: req.user.id,
              roundId,
              gameId: 'mines',
              currency: row.currency,
              betAmount: row.bet_amount,
              payoutAmount,
              multiplier: newMult,
              detail: { minesCount: row.mines_count, revealed: nextRevealed, mines, cleared: true },
              now,
            });
          }

          const updated = db.prepare('SELECT * FROM mines_rounds WHERE id = ?').get(roundId);
          return {
            busted: false,
            autoCashout: true,
            tileIndex,
            round: serializeMinesRound(updated, true),
            balances: bal,
          };
        }

        const upd = db
          .prepare(
            `UPDATE mines_rounds
             SET revealed_json = ?, multiplier = ?, updated_at = ?
             WHERE id = ? AND status = 'active'`
          )
          .run(JSON.stringify(nextRevealed), newMult, now, roundId);
        if (upd.changes !== 1) {
          throw new Error('Round state changed concurrently');
        }
        const updated = db.prepare('SELECT * FROM mines_rounds WHERE id = ?').get(roundId);
        return {
          busted: false,
          autoCashout: false,
          tileIndex,
          round: serializeMinesRound(updated, false),
          balances: null,
        };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    if (result.autoCashout) {
      maybeBroadcastBigWin(broadcastGlobal, {
        roundId,
        gameId: 'mines',
        user: req.user,
        payoutAmount: result.round.payoutAmount,
        currency: result.round.currency,
        multiplier: result.round.multiplier,
        now,
      });
    }

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.json({
      busted: result.busted,
      autoCashout: result.autoCashout,
      tileIndex: result.tileIndex,
      round: result.round,
      ...(result.balances || {}),
      user: sanitizeUser(updatedUser, true, badges),
    });
  });

  router.post('/mines/cashout', requireAuth, (req, res) => {
    const parsed = minesCashoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { roundId } = parsed.data;
    const now = new Date().toISOString();

    let result;
    try {
      result = runInTransaction(db, () => {
        const row = db
          .prepare('SELECT * FROM mines_rounds WHERE id = ? AND user_id = ?')
          .get(roundId, req.user.id);
        if (!row) {
          const e = new Error('Mines round not found');
          e.statusCode = 404;
          throw e;
        }
        if (row.status !== 'active') {
          const e = new Error('This Mines round is already finished');
          e.statusCode = 400;
          throw e;
        }
        const revealed = JSON.parse(row.revealed_json || '[]');
        if (revealed.length < 1) {
          const e = new Error('Reveal at least 1 safe gem before cashing out');
          e.statusCode = 400;
          throw e;
        }

        const mines = JSON.parse(row.mines_json || '[]');
        const mult = computeMinesMultiplier(row.mines_count, revealed.length);
        const payoutAmount = Math.floor(row.bet_amount * mult);
        const isFunWallet = row.currency === 'FUN';

        const upd = db
          .prepare(
            `UPDATE mines_rounds
             SET status = 'cashed_out', multiplier = ?, payout_amount = ?, updated_at = ?
             WHERE id = ? AND status = 'active'`
          )
          .run(mult, payoutAmount, now, roundId);
        if (upd.changes !== 1) {
          throw new Error('Round already settled');
        }

        const bal = adjustBalance(db, {
          userId: req.user.id,
          currency: row.currency,
          delta: payoutAmount,
          txType: isFunWallet ? 'FUN_GAME_WIN' : 'GAME_WIN',
          referenceId: roundId,
          note: `Cashed out ${payoutAmount} ${row.currency} (${mult}x) in Royal Mines`,
        });

        if (!isFunWallet) {
          recordRealRoundEffects(db, {
            userId: req.user.id,
            roundId,
            gameId: 'mines',
            currency: row.currency,
            betAmount: row.bet_amount,
            payoutAmount,
            multiplier: mult,
            detail: { minesCount: row.mines_count, revealed, mines, cashedOut: true },
            now,
          });
        }

        const updated = db.prepare('SELECT * FROM mines_rounds WHERE id = ?').get(roundId);
        return { round: serializeMinesRound(updated, true), balances: bal };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    maybeBroadcastBigWin(broadcastGlobal, {
      roundId,
      gameId: 'mines',
      user: req.user,
      payoutAmount: result.round.payoutAmount,
      currency: result.round.currency,
      multiplier: result.round.multiplier,
      now,
    });

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.json({
      cashedOut: true,
      round: result.round,
      ...result.balances,
      user: sanitizeUser(updatedUser, true, badges),
    });
  });

  return router;
}
