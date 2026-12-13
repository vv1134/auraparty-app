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
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level, u.equipped_frame, u.equipped_badge,
                EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS is_following
         FROM users u
         WHERE u.id != ?
         ORDER BY is_following DESC, u.charm_score DESC LIMIT 40`
      )
      .all(req.user.id, req.user.id);

    const conversations = db
      .prepare(
        `SELECT peer.id AS peer_id, peer.uid AS peer_uid, peer.name AS peer_name, peer.avatar_url AS peer_avatar,
                peer.vip_level AS peer_vip, peer.user_level AS peer_level, peer.equipped_badge AS peer_badge,
                dm.content AS last_message, dm.created_at AS last_at,
                (SELECT COUNT(*) FROM direct_messages u2 WHERE u2.sender_id = peer.id AND u2.receiver_id = ? AND u2.is_read = 0) AS unread_count
         FROM users peer
         JOIN direct_messages dm ON dm.id = (
           SELECT id FROM direct_messages d3
           WHERE (d3.sender_id = ? AND d3.receiver_id = peer.id) OR (d3.sender_id = peer.id AND d3.receiver_id = ?)
           ORDER BY d3.created_at DESC LIMIT 1
         )
         ORDER BY dm.created_at DESC LIMIT 30`
      )
      .all(req.user.id, req.user.id, req.user.id);

    const unreadNotices = notices.filter((n) => !n.is_read).length;

    res.json({
      notices,
      rewardRecords,
      friends,
      conversations,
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
      type: 'dm_message',
      message: {
        id,
        sender_id: req.user.id,
        receiver_id: receiverId,
        sender_name: req.user.name,
        sender_avatar: req.user.avatar_url,
        content,
        created_at: now,
      },
    });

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
