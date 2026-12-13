import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { GAMES_CATALOG, GREEDY_CAT_ITEMS } from '../config.mjs';
import { adjustBalance, runInTransaction } from '../db.mjs';
import { sanitizeUser } from '../auth.mjs';

const playSchema = z.object({
  gameId: z.enum([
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
  betAmount: z.number().int().min(10).max(1000000),
  currency: z.enum(['COIN', 'DIAMOND']).optional().default('COIN'),
  practice: z.boolean().optional().default(false),
  choice: z.any().optional(),
});

function randFloat() {
  return crypto.randomInt(0, 10000) / 10000;
}

function resolveGreedyCat(choice) {
  // Weighted food spin across the 8 foods from Screenshot #17
  const weights = [
    { id: 'tomato', weight: 22 },
    { id: 'pepper', weight: 22 },
    { id: 'carrot', weight: 22 },
    { id: 'corn', weight: 22 },
    { id: 'shrimp', weight: 10 },
    { id: 'meat', weight: 6 },
    { id: 'fish', weight: 3 },
    { id: 'chicken', weight: 2 },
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

  // choice can be { bets: { [foodOrPotId]: fractionWeight } } or a single id
  const selectedId = typeof choice === 'string' ? choice : choice?.selectedId || 'tomato';
  let multiplier = 0;
  if (selectedId === winner.id) {
    multiplier = winner.multiplier;
  } else if (selectedId === 'salad' && winner.group === 'salad') {
    multiplier = 2;
  } else if (selectedId === 'pizza' && winner.group === 'pizza') {
    multiplier = 3.5;
  }

  return {
    multiplier,
    detail: {
      winningItem: winner,
      selectedId,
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
  const lightningOrb = randFloat() < 0.25 ? [2, 3, 5, 10][crypto.randomInt(4)] : 1;
  let base = 0;
  if (maxSame >= 7) base = 8;
  else if (maxSame >= 5) base = 2.5;
  else if (maxSame >= 4) base = 1.4;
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
  const multiplier = outcome === side ? (side === 'tie' ? 8 : 1.95) : 0;
  return {
    multiplier,
    detail: { lionCard, tigerCard, outcome, picked: side },
  };
}

function resolveCrash(choice) {
  const targetCashout = Math.min(25, Math.max(1.1, Number(choice?.targetCashout || 2.0)));
  // Heavy-tailed crash point with house edge
  const r = Math.max(0.01, randFloat());
  const crashPoint = Number(Math.max(1.0, Math.min(30, 0.96 / r)).toFixed(2));
  const won = crashPoint >= targetCashout;
  return {
    multiplier: won ? targetCashout : 0,
    detail: { crashPoint, targetCashout, won },
  };
}

function resolveFishing(choice) {
  const targets = [
    { id: 'goldfish', name: 'Goldfish', mult: 2, catchRate: 0.55 },
    { id: 'clownfish', name: 'Clownfish', mult: 4, catchRate: 0.3 },
    { id: 'puffer', name: 'Puffer', mult: 8, catchRate: 0.16 },
    { id: 'shark', name: 'Golden Shark', mult: 20, catchRate: 0.06 },
  ];
  const t = targets.find((x) => x.id === choice?.targetId) || targets[0];
  const caught = randFloat() < t.catchRate;
  return {
    multiplier: caught ? t.mult : 0,
    detail: { target: t.id, targetName: t.name, caught },
  };
}

function resolveSlotFrenzy() {
  const icons = ['7️⃣', '💎', '👑', '🔔', '🍒'];
  const reels = [0, 1, 2].map(() => icons[crypto.randomInt(icons.length)]);
  let multiplier = 0;
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    multiplier = reels[0] === '7️⃣' ? 25 : reels[0] === '💎' ? 15 : 8;
  } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    multiplier = 1.6;
  }
  return { multiplier, detail: { reels } };
}

function resolveChickenCross(choice) {
  const steps = Math.min(6, Math.max(1, Number(choice?.steps || 2)));
  const laneMultipliers = [1.25, 1.65, 2.25, 3.2, 5.0, 9.0];
  const trapStep = crypto.randomInt(1, 8); // 1..6 crash lane, 7 = clear all 6
  const survived = steps < trapStep;
  const multiplier = survived ? laneMultipliers[steps - 1] : 0;
  return {
    multiplier,
    detail: { steps, trapStep, survived },
  };
}

function evalThreeCardHand(cards) {
  const sorted = [...cards].sort((a, b) => a - b);
  const [a, b, c] = sorted;
  if (a === b && b === c) return { rank: 6, label: 'Trail (Three of a Kind)', score: 600 + a };
  const isSeq = a + 1 === b && b + 1 === c;
  if (isSeq) return { rank: 4, label: 'Sequence', score: 400 + c };
  if (a === b || b === c) return { rank: 2, label: 'Pair', score: 200 + b * 15 + c };
  return { rank: 1, label: 'High Card', score: c * 15 + b };
}

function resolveTeenPatti() {
  const playerCards = [0, 1, 2].map(() => crypto.randomInt(2, 15));
  const dealerCards = [0, 1, 2].map(() => crypto.randomInt(2, 15));
  const pEval = evalThreeCardHand(playerCards);
  const dEval = evalThreeCardHand(dealerCards);
  const won = pEval.score > dEval.score;
  const multiplier = won ? (pEval.rank >= 4 ? 3.5 : 1.95) : pEval.score === dEval.score ? 1 : 0;
  return {
    multiplier,
    detail: { playerCards, dealerCards, playerHand: pEval.label, dealerHand: dEval.label, won },
  };
}

function resolveLudo(choice) {
  // Outcome for Ludo match wager or dice bonus
  const roll = crypto.randomInt(1, 7);
  const won = typeof choice?.didWin === 'boolean' ? choice.didWin : roll >= 4;
  return {
    multiplier: won ? 1.9 : 0,
    detail: { dice: roll, won },
  };
}

const GAME_RESOLVERS = {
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
    const resolver = GAME_RESOLVERS[gameId];
    if (!resolver) return res.status(404).json({ error: 'Game not found' });

    const outcome = resolver(choice);
    const payoutAmount = Math.floor(betAmount * outcome.multiplier);
    const roundId = `gr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    if (practice) {
      return res.json({
        roundId,
        gameId,
        practice: true,
        betAmount,
        payoutAmount,
        multiplier: outcome.multiplier,
        detail: outcome.detail,
      });
    }

    let updatedBalances;
    try {
      updatedBalances = runInTransaction(db, () => {
        let bal = adjustBalance(db, {
          userId: req.user.id,
          currency,
          delta: -betAmount,
          txType: 'GAME_WAGER',
          referenceId: roundId,
          note: `Played ${gameId} (${betAmount} ${currency})`,
        });

        if (payoutAmount > 0) {
          bal = adjustBalance(db, {
            userId: req.user.id,
            currency,
            delta: payoutAmount,
            txType: 'GAME_WIN',
            referenceId: roundId,
            note: `Won ${payoutAmount} ${currency} (${outcome.multiplier}x) in ${gameId}`,
          });
        }

        const gainedXp = Math.max(5, Math.min(200, Math.floor(betAmount / 20)));
        const nextXp = req.user.xp + gainedXp;
        const nextLevel = Math.max(1, Math.floor(nextXp / 500) + 1);
        db.prepare('UPDATE users SET xp = ?, user_level = ? WHERE id = ?').run(nextXp, nextLevel, req.user.id);

        db.prepare(
          `INSERT INTO game_rounds (id, user_id, game_id, currency, bet_amount, payout_amount, multiplier, result_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(roundId, req.user.id, gameId, currency, betAmount, payoutAmount, outcome.multiplier, JSON.stringify(outcome.detail), now);

        if (payoutAmount >= 1000) {
          db.prepare(
            `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
             VALUES (?, ?, ?, ?, 'game_reward', 'games', ?, 0, ?)`
          ).run(
            `ntc_${crypto.randomUUID()}`,
            req.user.id,
            `🏆 Big Win in ${gameId.toUpperCase()}!`,
            `You won ${payoutAmount.toLocaleString()} ${currency} (${outcome.multiplier}x)!`,
            JSON.stringify({ gameId, payoutAmount, currency }),
            now
          );
        }

        return { balanceAfter: bal, gainedXp };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    if (payoutAmount >= 500 || outcome.multiplier >= 5) {
      const gameMeta = GAMES_CATALOG.find((g) => g.id === gameId);
      broadcastGlobal?.({
        type: 'global_banner',
        banner: {
          id: roundId,
          kind: 'big_win',
          gameId,
          gameName: gameMeta?.name || gameId,
          userName: req.user.name,
          userAvatar: req.user.avatar_url,
          vipLevel: req.user.vip_level,
          amount: payoutAmount,
          currency,
          multiplier: outcome.multiplier,
          createdAt: now,
        },
      });
    }

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({
      roundId,
      gameId,
      practice: false,
      betAmount,
      payoutAmount,
      multiplier: outcome.multiplier,
      detail: outcome.detail,
      ...updatedBalances,
      user: sanitizeUser(updatedUser, true),
    });
  });

  return router;
}
