import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { ROOM_THEMES } from '../config.mjs';
import { runInTransaction } from '../db.mjs';

const createRoomSchema = z.object({
  title: z.string().trim().min(3).max(50),
  announcement: z.string().trim().max(180).optional().default('Welcome! Keep chats respectful and enjoy safe social games.'),
  themeId: z.string().optional().default('emerald_palace'),
});

const seatActionSchema = z.object({
  seatNumber: z.number().int().min(1).max(8),
  action: z.enum(['take', 'leave', 'toggle_mute']),
});

const themeUpdateSchema = z.object({
  themeId: z.string().min(1),
});

/**
 * Creates room discovery, live mic seats, room theme, and ranking endpoints.
 */
export function createRoomsRouter({ db, requireAuth, broadcastToRoom }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const tab = String(req.query.tab || 'popular');
    let where = '';
    let order = 'ORDER BY r.is_featured DESC, r.heat_score DESC';

    if (tab === 'new') {
      order = 'ORDER BY r.created_at DESC';
    } else if (tab === 'mine') {
      where = 'WHERE r.host_id = ?';
    } else if (tab === 'events') {
      where = 'WHERE r.is_featured = 1';
    }

    const query = `
      SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar,
             u.vip_level AS host_vip, u.country_code AS host_country
      FROM rooms r
      JOIN users u ON u.id = r.host_id
      ${where}
      ${order}
      LIMIT 40
    `;
    const rows = tab === 'mine' ? db.prepare(query).all(req.user.id) : db.prepare(query).all();
    res.json({ rooms: rows, themes: ROOM_THEMES });
  });

  router.get('/rankings', requireAuth, (_req, res) => {
    const giftRanking = db
      .prepare(
        `SELECT id, uid, name, avatar_url, charm_score, vip_level, user_level
         FROM users ORDER BY charm_score DESC LIMIT 15`
      )
      .all();
    const levelRanking = db
      .prepare(
        `SELECT id, uid, name, avatar_url, xp, user_level, vip_level
         FROM users ORDER BY xp DESC LIMIT 15`
      )
      .all();
    const roomRanking = db
      .prepare(
        `SELECT r.id, r.room_code, r.title, r.heat_score, r.member_count, u.name AS host_name, u.avatar_url AS host_avatar
         FROM rooms r JOIN users u ON u.id = r.host_id
         ORDER BY r.heat_score DESC LIMIT 15`
      )
      .all();

    res.json({
      giftRanking,
      cpRanking: levelRanking,
      familyRanking: roomRanking,
    });
  });

  router.post('/', requireAuth, (req, res) => {
    if (!req.user.can_create_room) {
      return res.status(403).json({ error: 'Room creation permission restricted by Admin' });
    }
    const parsed = createRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { title, announcement, themeId } = parsed.data;
    const validTheme = ROOM_THEMES.some((t) => t.id === themeId) ? themeId : 'emerald_palace';
    const roomId = `room_${crypto.randomUUID()}`;
    const roomCode = String(10000000 + crypto.randomInt(89999999));
    const now = new Date().toISOString();

    const room = runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO rooms (id, room_code, title, host_id, theme_id, category, announcement, member_count, heat_score, created_at)
         VALUES (?, ?, ?, ?, ?, 'new', ?, 1, 50, ?)`
      ).run(roomId, roomCode, title, req.user.id, validTheme, announcement, now);

      const insertSeat = db.prepare(
        `INSERT INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted)
         VALUES (?, ?, ?, 0, 0)`
      );
      for (let s = 1; s <= 8; s++) {
        insertSeat.run(roomId, s, s === 1 ? req.user.id : null);
      }

      db.prepare(
        `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
         VALUES (?, ?, ?, 'system', ?, '{}', ?)`
      ).run(`msg_${crypto.randomUUID()}`, roomId, req.user.id, announcement, now);

      return db
        .prepare(
          `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip
           FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
        )
        .get(roomId);
    });

    res.status(201).json({ room });
  });

  router.get('/:roomId', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db
      .prepare(
        `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip
         FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
      )
      .get(roomId);

    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted,
                u.name, u.uid, u.avatar_url, u.vip_level
         FROM room_seats rs
         LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ?
         ORDER BY rs.seat_number ASC`
      )
      .all(roomId);

    const messages = db
      .prepare(
        `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar, u.vip_level AS sender_vip
         FROM room_messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.room_id = ?
         ORDER BY m.created_at DESC
         LIMIT 50`
      )
      .all(roomId)
      .reverse();

    res.json({ room, seats, messages, themes: ROOM_THEMES });
  });

  router.post('/:roomId/seats', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const parsed = seatActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { seatNumber, action } = parsed.data;
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    let seats;
    try {
      seats = runInTransaction(db, () => {
        const targetSeat = db
          .prepare('SELECT * FROM room_seats WHERE room_id = ? AND seat_number = ?')
          .get(roomId, seatNumber);

        if (action === 'take') {
          if (!req.user.can_speak) {
            const err = new Error('Mic / speaking permission restricted by Admin');
            err.statusCode = 403;
            throw err;
          }
          if (seatNumber === 1 && room.host_id !== req.user.id) {
            const err = new Error('Seat 1 is reserved for the Room Host');
            err.statusCode = 403;
            throw err;
          }
          if (targetSeat.user_id && targetSeat.user_id !== req.user.id) {
            const err = new Error('Seat is already occupied');
            err.statusCode = 409;
            throw err;
          }
          // Vacate any previous seat this user occupied in the room
          db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
            roomId,
            req.user.id
          );
          db.prepare('UPDATE room_seats SET user_id = ?, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
            req.user.id,
            roomId,
            seatNumber
          );
        } else if (action === 'leave') {
          if (targetSeat.user_id === req.user.id || room.host_id === req.user.id) {
            db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
              roomId,
              seatNumber
            );
          }
        } else if (action === 'toggle_mute') {
          if (targetSeat.user_id === req.user.id || room.host_id === req.user.id) {
            db.prepare('UPDATE room_seats SET is_muted = ? WHERE room_id = ? AND seat_number = ?').run(
              targetSeat.is_muted ? 0 : 1,
              roomId,
              seatNumber
            );
          }
        }

        return db
          .prepare(
            `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted,
                    u.name, u.uid, u.avatar_url, u.vip_level
             FROM room_seats rs
             LEFT JOIN users u ON u.id = rs.user_id
             WHERE rs.room_id = ?
             ORDER BY rs.seat_number ASC`
          )
          .all(roomId);
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats });
    res.json({ seats });
  });

  router.patch('/:roomId/theme', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const parsed = themeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid themeId' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.host_id !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only host or admin can change room theme' });
    }
    if (!ROOM_THEMES.some((t) => t.id === parsed.data.themeId)) {
      return res.status(400).json({ error: 'Unknown theme' });
    }
    db.prepare('UPDATE rooms SET theme_id = ? WHERE id = ?').run(parsed.data.themeId, roomId);
    broadcastToRoom?.(roomId, { type: 'theme_updated', roomId, themeId: parsed.data.themeId });
    res.json({ themeId: parsed.data.themeId });
  });

  // Host or Admin: Update room announcement live
  router.patch('/:roomId/announcement', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const announcement = String(req.body?.announcement || '').trim().slice(0, 180);
    if (!announcement) {
      return res.status(400).json({ error: 'Announcement text is required' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.host_id !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only host or admin can edit announcement' });
    }
    db.prepare('UPDATE rooms SET announcement = ? WHERE id = ?').run(announcement, roomId);
    broadcastToRoom?.(roomId, { type: 'room_announcement', roomId, announcement });
    res.json({ announcement });
  });

  // Host or Admin: Kick/vacate a speaker seat
  router.post('/:roomId/kick-seat', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const seatNumber = Number(req.body?.seatNumber);
    if (!Number.isInteger(seatNumber) || seatNumber < 2 || seatNumber > 8) {
      return res.status(400).json({ error: 'Select seat 2..8 to remove speaker' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.host_id !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only host or admin can manage seats' });
    }

    const prevSeat = db
      .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
      .get(roomId, seatNumber);
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
      roomId,
      seatNumber
    );
    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted,
                u.name, u.uid, u.avatar_url, u.vip_level
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);

    broadcastToRoom?.(roomId, {
      type: 'seats_updated',
      roomId,
      seats,
      kickedUserId: prevSeat?.user_id || null,
    });
    res.json({ seats });
  });

  return router;
}
