import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';

const dmSchema = z.object({
  receiverId: z.string().min(1),
  content: z.string().trim().min(1).max(500),
});

/**
 * Creates system notices, verified ledger reward records, friends list, and direct messages routes.
 */
export function createMessagesRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/summary', requireAuth, (req, res) => {
    const notices = db
      .prepare(
        `SELECT * FROM notices
         WHERE user_id IS NULL OR user_id = ?
         ORDER BY created_at DESC LIMIT 20`
      )
      .all(req.user.id);

    const rewardRecords = db
      .prepare(
        `SELECT * FROM ledger_entries
         WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 30`
      )
      .all(req.user.id);

    const friends = db
      .prepare(
        `SELECT u.id, u.uid, u.name, u.avatar_url, u.vip_level, u.user_level,
                EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS is_following
         FROM users u
         WHERE u.id != ?
         ORDER BY u.charm_score DESC LIMIT 30`
      )
      .all(req.user.id, req.user.id);

    const unreadNotices = notices.filter((n) => !n.is_read).length;

    res.json({
      notices,
      rewardRecords,
      friends,
      unreadCount: unreadNotices,
    });
  });

  router.patch('/notices/:noticeId/read', requireAuth, (req, res) => {
    db.prepare(
      'UPDATE notices SET is_read = 1 WHERE id = ? AND (user_id IS NULL OR user_id = ?)'
    ).run(req.params.noticeId, req.user.id);
    res.json({ ok: true });
  });

  router.post('/notices/read-all', requireAuth, (req, res) => {
    db.prepare(
      'UPDATE notices SET is_read = 1 WHERE user_id IS NULL OR user_id = ?'
    ).run(req.user.id);
    res.json({ ok: true });
  });

  router.get('/dm/:peerId', requireAuth, (req, res) => {
    const { peerId } = req.params;
    const messages = db
      .prepare(
        `SELECT * FROM direct_messages
         WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
         ORDER BY created_at ASC LIMIT 80`
      )
      .all(req.user.id, peerId, peerId, req.user.id);

    db.prepare(
      'UPDATE direct_messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ?'
    ).run(peerId, req.user.id);

    res.json({ messages });
  });

  router.post('/dm', requireAuth, (req, res) => {
    if (!req.user.can_chat) {
      return res.status(403).json({ error: 'Chat permission restricted by Admin' });
    }
    const parsed = dmSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { receiverId, content } = parsed.data;
    const peer = db.prepare('SELECT id FROM users WHERE id = ?').get(receiverId);
    if (!peer) return res.status(404).json({ error: 'Recipient not found' });

    const id = `dm_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO direct_messages (id, sender_id, receiver_id, content, is_read, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(id, req.user.id, receiverId, content, now);

    db.prepare(
      `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
       VALUES (?, ?, ?, ?, 'dm', 'message', ?, 0, ?)`
    ).run(
      `ntc_${crypto.randomUUID()}`,
      receiverId,
      `✉️ Message from ${req.user.name}`,
      content.slice(0, 100),
      JSON.stringify({ peerId: req.user.id }),
      now
    );

    notifyUser?.(receiverId, {
      type: 'notification_push',
      notification: {
        title: `✉️ ${req.user.name}`,
        body: content.slice(0, 100),
        category: 'dm',
        actionRoute: 'message',
        createdAt: now,
      },
    });

    res.status(201).json({
      message: {
        id,
        sender_id: req.user.id,
        receiver_id: receiverId,
        content,
        is_read: 0,
        created_at: now,
      },
    });
  });

  return router;
}
