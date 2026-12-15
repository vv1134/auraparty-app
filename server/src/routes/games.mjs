import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { GAMES_CATALOG, GREEDY_CAT_ITEMS } from '../config.mjs';
import { adjustBalance, applyUserProgression, getUserBadges, runInTransaction } from '../db.mjs';
import { recordEventProgress } from '../eventsEngine.mjs';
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
  betAmount: z.number().int().min(100).max(50000000),
  currency: z.enum(['COIN', 'DIAMOND', 'FUN']).optional().default('COIN'),
  practice: z.boolean().optional().default(false),
  choice: z.any().optional(),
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
  const roll = crypto.randomInt(1, 7);
  const pickHigh = choice?.target === 'exact6' ? roll === 6 : roll >= 4;
  const won = typeof choice?.didWin === 'boolean' ? choice.didWin : pickHigh;
  const mult = choice?.target === 'exact6' ? 5.2 : 1.85;
  return {
    multiplier: won ? mult : 0,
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
        let progression = null;
        if (!isFunWallet) {
          gainedXp = Math.max(500, Math.min(250000, Math.floor(betAmount / 10)));
          progression = applyUserProgression(db, req.user.id, {
            addedXp: gainedXp,
            wageredCoins: currency === 'COIN' ? betAmount : 0,
            now,
          });

          db.prepare(
            `INSERT INTO game_rounds (id, user_id, game_id, currency, bet_amount, payout_amount, multiplier, result_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(roundId, req.user.id, gameId, currency, betAmount, payoutAmount, outcome.multiplier, JSON.stringify(outcome.detail), now);

          if (currency === 'COIN') {
            recordEventProgress(db, {
              userId: req.user.id,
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
              req.user.id,
              `🏆 Big Win in ${gameId.toUpperCase()}!`,
              `You won ${payoutAmount.toLocaleString()} ${currency} (${outcome.multiplier}x)!`,
              JSON.stringify({ gameId, payoutAmount, currency }),
              now
            );
          }
        }

        return { balanceAfter: bal, gainedXp };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    if (!isFunWallet && (payoutAmount >= 500 || outcome.multiplier >= 5)) {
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

  return router;
}
