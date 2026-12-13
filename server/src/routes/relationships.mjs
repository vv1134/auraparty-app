import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { RELATIONSHIP_TYPES } from '../config.mjs';
import { adjustBalance, runInTransaction } from '../db.mjs';

const proposeSchema = z.object({
  targetUserId: z.string().min(1),
  relType: z.enum(['cp', 'brother', 'sister', 'friend']),
});

/**
 * Queries active and pending social bonds (CP, Brother, Sister, Friendship) for a user.
 */
export function getUserRelationships(db, userId) {
  const active = db
    .prepare(
      `SELECT r.id, r.rel_type, r.coin_cost, r.created_at, r.accepted_at,
              CASE WHEN r.user_a = ? THEN r.user_b ELSE r.user_a END AS partner_id,
              u.uid AS partner_uid, u.custom_uid AS partner_custom_uid,
              u.name AS partner_name, u.avatar_url AS partner_avatar,
              u.vip_level AS partner_vip, u.user_level AS partner_level,
              u.equipped_frame AS partner_frame, u.equipped_badge AS partner_badge
       FROM relationships r
       JOIN users u ON u.id = (CASE WHEN r.user_a = ? THEN r.user_b ELSE r.user_a END)
       WHERE r.status = 'active' AND (r.user_a = ? OR r.user_b = ?)
       ORDER BY r.accepted_at DESC`
    )
    .all(userId, userId, userId, userId);

  const incoming = db
    .prepare(
      `SELECT r.id, r.rel_type, r.coin_cost, r.created_at,
              u.id AS from_id, u.uid AS from_uid, u.name AS from_name,
              u.avatar_url AS from_avatar, u.user_level AS from_level, u.vip_level AS from_vip
       FROM relationships r
       JOIN users u ON u.id = r.user_a
       WHERE r.status = 'pending' AND r.user_b = ?
       ORDER BY r.created_at DESC`
    )
    .all(userId);

  const outgoing = db
    .prepare(
      `SELECT r.id, r.rel_type, r.coin_cost, r.created_at,
              u.id AS to_id, u.uid AS to_uid, u.name AS to_name, u.avatar_url AS to_avatar
       FROM relationships r
       JOIN users u ON u.id = r.user_b
       WHERE r.status = 'pending' AND r.user_a = ?
       ORDER BY r.created_at DESC`
    )
    .all(userId);

  return { active, incoming, outgoing };
}

/**
 * Creates CP (10k), Brother (5k), Sister (5k), and Best Friend (15k) relationship endpoints.
 */
export function createRelationshipsRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/mine', requireAuth, (req, res) => {
    const data = getUserRelationships(db, req.user.id);
    res.json({ ...data, catalog: RELATIONSHIP_TYPES });
  });

  router.post('/propose', requireAuth, (req, res) => {
    const parsed = proposeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { targetUserId, relType } = parsed.data;
    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Cannot send relationship request to yourself' });
    }

    const target = db.prepare('SELECT id, name, is_banned FROM users WHERE id = ?').get(targetUserId);
    if (!target || target.is_banned) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    const cfg = RELATIONSHIP_TYPES[relType];
    if (!cfg) return res.status(400).json({ error: 'Unsupported relationship type' });

    const existingPair = db
      .prepare(
        `SELECT id, status FROM relationships
         WHERE rel_type = ? AND status IN ('pending', 'active')
           AND ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?))`
      )
      .get(relType, req.user.id, targetUserId, targetUserId, req.user.id);
    if (existingPair) {
      return res.status(409).json({
        error: existingPair.status === 'active'
          ? `You already share a ${cfg.label} bond with ${target.name}`
          : `A ${cfg.label} request is already pending`,
      });
    }

    if (relType === 'cp') {
      const hasCp = db
        .prepare(
          "SELECT 1 FROM relationships WHERE rel_type = 'cp' AND status IN ('pending', 'active') AND (user_a = ? OR user_b = ? OR user_a = ? OR user_b = ?)"
        )
        .get(req.user.id, req.user.id, targetUserId, targetUserId);
      if (hasCp) {
        return res.status(409).json({ error: 'CP bond is exclusive — one of you already has an active or pending CP' });
      }
    }

    const relId = `rel_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    try {
      const result = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -cfg.coinCost,
          txType: 'REL_PROPOSAL',
          referenceId: relId,
          note: `Sent ${cfg.label} proposal to ${target.name} (${cfg.coinCost} Coins)`,
        });

        db.prepare(
          `INSERT INTO relationships (id, user_a, user_b, rel_type, status, coin_cost, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?, ?)`
        ).run(relId, req.user.id, targetUserId, relType, cfg.coinCost, now);

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'notice', 'message', ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          targetUserId,
          `${cfg.label} Proposal from ${req.user.name}`,
          `${req.user.name} sent a ${cfg.label} request (${cfg.coinCost.toLocaleString()} Coins)! Open Message/Profile to accept.`,
          JSON.stringify({ relId, relType, fromId: req.user.id }),
          now
        );

        return { relId, coinBalance };
      });

      notifyUser?.(targetUserId, {
        type: 'notification_push',
        notification: {
          title: `${cfg.label} Invite`,
          body: `${req.user.name} wants to bond as your ${cfg.label}!`,
          category: 'notice',
          actionRoute: 'message',
          createdAt: now,
        },
      });

      res.status(201).json({
        relationship: db.prepare('SELECT * FROM relationships WHERE id = ?').get(relId),
        coinBalance: result.coinBalance,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/:relId/respond', requireAuth, (req, res) => {
    const accept = Boolean(req.body?.accept);
    const rel = db.prepare('SELECT * FROM relationships WHERE id = ?').get(req.params.relId);
    if (!rel) return res.status(404).json({ error: 'Relationship request not found' });
    if (rel.status !== 'pending') return res.status(400).json({ error: 'Request already finalized' });

    const isRecipient = rel.user_b === req.user.id;
    const isSenderCancel = rel.user_a === req.user.id && !accept;
    if (!isRecipient && !isSenderCancel) {
      return res.status(403).json({ error: 'Only the invited partner can accept this request' });
    }

    const cfg = RELATIONSHIP_TYPES[rel.rel_type] || { label: rel.rel_type, coinCost: rel.coin_cost };
    const now = new Date().toISOString();

    const updated = runInTransaction(db, () => {
      if (accept) {
        db.prepare("UPDATE relationships SET status = 'active', accepted_at = ? WHERE id = ?").run(now, rel.id);
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 'message', '{}', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          rel.user_a,
          `${cfg.label} Accepted!`,
          `${req.user.name} accepted your ${cfg.label} proposal! Check both profiles for your linked Dual Badge.`,
          now
        );
      } else {
        db.prepare("UPDATE relationships SET status = 'rejected' WHERE id = ?").run(rel.id);
        if (rel.coin_cost > 0) {
          adjustBalance(db, {
            userId: rel.user_a,
            currency: 'COIN',
            delta: rel.coin_cost,
            txType: 'REL_REFUND',
            referenceId: rel.id,
            note: `Refunded ${cfg.label} proposal (${rel.coin_cost} Coins)`,
          });
        }
      }
      return db.prepare('SELECT * FROM relationships WHERE id = ?').get(rel.id);
    });

    if (accept) {
      notifyUser?.(rel.user_a, {
        type: 'notification_push',
        notification: {
          title: `${cfg.label} Bond Active!`,
          body: `${req.user.name} accepted your ${cfg.label} request!`,
          category: 'reward',
          actionRoute: 'message',
          createdAt: now,
        },
      });
    }

    res.json({ relationship: updated });
  });

  router.delete('/:relId', requireAuth, (req, res) => {
    const rel = db.prepare('SELECT * FROM relationships WHERE id = ?').get(req.params.relId);
    if (!rel) return res.status(404).json({ error: 'Relationship not found' });
    if (rel.user_a !== req.user.id && rel.user_b !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to remove this relationship' });
    }
    db.prepare("UPDATE relationships SET status = 'rejected' WHERE id = ?").run(rel.id);
    res.json({ ok: true });
  });

  return router;
}
