import { Router } from 'express';
import { ECONOMY } from '../config.mjs';
import { adjustBalance, runInTransaction, todayIsoDate } from '../db.mjs';

/**
 * Creates invite stats, creator earnings progress, and daily check-in routes.
 */
export function createRewardsRouter({ db, requireAuth }) {
  const router = Router();

  router.get('/summary', requireAuth, (req, res) => {
    const invitedCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM users WHERE invited_by = ?')
      .get(req.user.id).cnt;

    const totalGiftDiamonds = db
      .prepare(
        "SELECT COALESCE(SUM(delta), 0) AS total FROM ledger_entries WHERE user_id = ? AND currency = 'DIAMOND' AND delta > 0"
      )
      .get(req.user.id).total;

    const totalInviteGems = db
      .prepare(
        "SELECT COALESCE(SUM(delta), 0) AS total FROM ledger_entries WHERE user_id = ? AND tx_type = 'INVITE_REWARD'"
      )
      .get(req.user.id).total;

    const recentActivity = db
      .prepare(
        `SELECT l.tx_type, l.currency, l.delta, l.created_at, u.name, u.user_level, u.avatar_url
         FROM ledger_entries l
         JOIN users u ON u.id = l.user_id
         WHERE l.delta > 0
         ORDER BY l.created_at DESC
         LIMIT 8`
      )
      .all();

    const today = todayIsoDate();
    const checkedInToday = req.user.last_checkin_date === today;

    res.json({
      inviteCode: req.user.invite_code,
      invitedCount,
      inviteRewardGemsPerUser: ECONOMY.INVITE_REWARD_GEMS,
      totalInviteGems,
      totalCreatorDiamonds: totalGiftDiamonds,
      totalCreatorInr: Number((totalGiftDiamonds / ECONOMY.DIAMONDS_PER_INR).toFixed(2)),
      withdrawableDiamonds: req.user.diamond_balance,
      withdrawableInr: Number((req.user.diamond_balance / ECONOMY.DIAMONDS_PER_INR).toFixed(2)),
      coinBalance: req.user.coin_balance,
      gemBalance: req.user.gem_balance,
      checkinStreak: req.user.checkin_streak,
      checkedInToday,
      checkinSchedule: ECONOMY.DAILY_CHECKIN_GEMS,
      recentActivity,
    });
  });

  router.post('/checkin', requireAuth, (req, res) => {
    const today = todayIsoDate();
    if (req.user.last_checkin_date === today) {
      return res.status(409).json({ error: 'Daily check-in already claimed today' });
    }

    const result = runInTransaction(db, () => {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const nextStreak =
        req.user.last_checkin_date === yesterday ? (req.user.checkin_streak % 7) + 1 : 1;
      const rewardGems = ECONOMY.DAILY_CHECKIN_GEMS[nextStreak - 1] || 25;

      db.prepare('UPDATE users SET last_checkin_date = ?, checkin_streak = ? WHERE id = ?').run(
        today,
        nextStreak,
        req.user.id
      );

      const gemBalance = adjustBalance(db, {
        userId: req.user.id,
        currency: 'GEM',
        delta: rewardGems,
        txType: 'DAILY_CHECKIN',
        referenceId: `checkin_${today}`,
        note: `Day ${nextStreak} free entertainment check-in (+${rewardGems} Gems)`,
      });

      return { streak: nextStreak, rewardGems, gemBalance, date: today };
    });

    res.json(result);
  });

  return router;
}
