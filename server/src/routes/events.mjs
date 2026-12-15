import { Router } from 'express';
import { adjustBalance, runInTransaction } from '../db.mjs';
import { ensureActiveEvents, getEventsSnapshot } from '../eventsEngine.mjs';

/**
 * 24-Hour rotating competitive Events endpoints (leaderboards, milestones & frame/car prizes).
 */
export function createEventsRouter({ db, requireAuth }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const snapshot = getEventsSnapshot(db, req.user.id);
    res.json(snapshot);
  });

  router.post('/:eventId/join', requireAuth, (req, res) => {
    const { eventId } = req.params;
    ensureActiveEvents(db);
    const ev = db
      .prepare("SELECT id FROM events WHERE id = ? AND status = 'active'")
      .get(eventId);
    if (!ev) {
      return res.status(404).json({ error: 'Active 24h event not found' });
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO event_participants (event_id, user_id, score, milestone_claimed, updated_at)
       VALUES (?, ?, 0, 0, ?)`
    ).run(ev.id, req.user.id, nowIso);
    res.json(getEventsSnapshot(db, req.user.id));
  });

  router.post('/:eventId/claim-milestone', requireAuth, (req, res) => {
    const { eventId } = req.params;
    ensureActiveEvents(db);
    const ev = db
      .prepare("SELECT * FROM events WHERE id = ? AND status = 'active'")
      .get(eventId);
    if (!ev) {
      return res.status(404).json({ error: 'Active 24h event not found or already closed' });
    }

    let result;
    try {
      result = runInTransaction(db, () => {
        const part = db
          .prepare('SELECT * FROM event_participants WHERE event_id = ? AND user_id = ?')
          .get(ev.id, req.user.id);
        if (!part || Number(part.score || 0) < ev.milestone_target) {
          const err = new Error(
            `Reach ${ev.milestone_target.toLocaleString()} ${ev.unit_label || 'Pts'} first to unlock this milestone!`
          );
          err.statusCode = 400;
          throw err;
        }
        if (part.milestone_claimed) {
          const err = new Error('24h event milestone bonus already claimed in this round');
          err.statusCode = 409;
          throw err;
        }
        db.prepare(
          'UPDATE event_participants SET milestone_claimed = 1 WHERE event_id = ? AND user_id = ?'
        ).run(ev.id, req.user.id);

        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: ev.milestone_coins,
          txType: 'EVENT_MILESTONE',
          referenceId: ev.id,
          note: `24h Event Milestone: ${ev.title} (+${ev.milestone_coins.toLocaleString()} Coins)`,
        });
        return { coinsAwarded: ev.milestone_coins, coinBalance };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    res.json({
      ...result,
      ...getEventsSnapshot(db, req.user.id),
    });
  });

  return router;
}
