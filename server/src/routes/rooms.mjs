import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { ROCKET_LEVEL_THRESHOLDS, ROOM_LOGOS, ROOM_THEMES } from '../config.mjs';
import { adjustBalance, runInTransaction } from '../db.mjs';

const createRoomSchema = z.object({
  title: z.string().trim().min(3).max(50),
  announcement: z.string().trim().max(180).optional().default('Welcome! Keep chats respectful and enjoy safe social games.'),
  rules: z.string().trim().max(400).optional().default('1. Respect all room guests. 2. No spam or abusive audio. 3. Have fun!'),
  logoUrl: z.string().max(3_500_000).optional().default('crown_emerald'),
  themeId: z.string().optional().default('emerald_palace'),
});

const roomSettingsSchema = z.object({
  title: z.string().trim().min(3).max(50).optional(),
  announcement: z.string().trim().max(180).optional(),
  rules: z.string().trim().max(400).optional(),
  themeId: z.string().min(1).optional(),
  logoUrl: z.string().max(3_500_000).optional(),
});

function resolveRoomLogoValue(logoUrl, roomId, uploadsDir) {
  if (!logoUrl) return 'crown_emerald';
  if (ROOM_LOGOS.some((l) => l.id === logoUrl)) return logoUrl;
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(logoUrl);
  if (match && uploadsDir) {
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2_500_000) {
      const err = new Error('Room logo image must be under 2.5 MB.');
      err.statusCode = 400;
      throw err;
    }
    fs.mkdirSync(uploadsDir, { recursive: true });
    const filename = `room_logo_${roomId.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), buffer);
    return `/uploads/${filename}`;
  }
  if (logoUrl.startsWith('/uploads/') || logoUrl.startsWith('https://')) return logoUrl;
  return 'crown_emerald';
}

const seatActionSchema = z.object({
  seatNumber: z.number().int().min(1).max(8),
  action: z.enum(['take', 'leave', 'toggle_mute']),
});

const themeUpdateSchema = z.object({
  themeId: z.string().min(1),
});

function isRoomController(db, room, user) {
  if (!room || !user) return false;
  if (room.host_id === user.id || user.role === 'admin' || user.role === 'super_admin') {
    return true;
  }
  return Boolean(
    db.prepare('SELECT 1 FROM room_admins WHERE room_id = ? AND user_id = ?').get(room.id, user.id)
  );
}

/**
 * Creates room discovery, live mic seats, room theme, moderation, and ranking endpoints.
 */
export function createRoomsRouter({ db, requireAuth, broadcastToRoom, notifyUser, uploadsDir }) {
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
             u.vip_level AS host_vip, u.country_code AS host_country,
             u.equipped_badge AS host_badge
      FROM rooms r
      JOIN users u ON u.id = r.host_id
      ${where}
      ${order}
      LIMIT 40
    `;
    const rows = tab === 'mine' ? db.prepare(query).all(req.user.id) : db.prepare(query).all();
    res.json({ rooms: rows, themes: ROOM_THEMES, roomLogos: ROOM_LOGOS });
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
    const { title, announcement, rules, logoUrl, themeId } = parsed.data;
    const validTheme = ROOM_THEMES.some((t) => t.id === themeId) ? themeId : 'emerald_palace';
    const roomId = `room_${crypto.randomUUID()}`;
    const roomCode = String(10000000 + crypto.randomInt(89999999));
    let resolvedLogo = 'crown_emerald';
    try {
      resolvedLogo = resolveRoomLogoValue(logoUrl, roomId, uploadsDir);
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
    const now = new Date().toISOString();

    const room = runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO rooms (id, room_code, title, host_id, theme_id, logo_url, rules, category, announcement, member_count, heat_score, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, 1, 50, ?)`
      ).run(roomId, roomCode, title, req.user.id, validTheme, resolvedLogo, rules, announcement, now);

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

    const isBannedFromRoom = Boolean(
      db.prepare('SELECT 1 FROM room_bans WHERE room_id = ? AND user_id = ?').get(roomId, req.user.id)
    );
    if (isBannedFromRoom && !isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'You are banned from entering this room' });
    }

    const roomAdmins = db
      .prepare(
        `SELECT ra.user_id, u.name, u.uid, u.avatar_url, ra.created_at
         FROM room_admins ra JOIN users u ON u.id = ra.user_id
         WHERE ra.room_id = ?`
      )
      .all(roomId);
    const bannedUsers = isRoomController(db, room, req.user)
      ? db
          .prepare(
            `SELECT rb.user_id, u.name, u.uid, rb.reason, rb.created_at
             FROM room_bans rb JOIN users u ON u.id = rb.user_id
             WHERE rb.room_id = ?`
          )
          .all(roomId)
      : [];

    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs
         LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ?
         ORDER BY rs.seat_number ASC`
      )
      .all(roomId);

    const messages = db
      .prepare(
        `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar, u.vip_level AS sender_vip,
                u.user_level AS sender_level, u.equipped_frame AS sender_frame, u.equipped_badge AS sender_badge
         FROM room_messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.room_id = ?
         ORDER BY m.created_at DESC
         LIMIT 50`
      )
      .all(roomId)
      .reverse();

    let rocket = db.prepare('SELECT * FROM room_rockets WHERE room_id = ?').get(roomId);
    if (!rocket) {
      const resetAt = new Date(Date.now() + 15 * 3600 * 1000).toISOString();
      db.prepare(
        'INSERT OR IGNORE INTO room_rockets (room_id, level, progress_coins, total_launches, reset_at) VALUES (?, 1, 0, 0, ?)'
      ).run(roomId, resetAt);
      rocket = { room_id: roomId, level: 1, progress_coins: 0, total_launches: 0, reset_at: resetAt };
    }

    const activeLuckyBag = db
      .prepare(
        `SELECT lb.*, u.name AS sender_name, u.avatar_url AS sender_avatar,
                EXISTS(SELECT 1 FROM lucky_bag_claims lbc WHERE lbc.bag_id = lb.id AND lbc.user_id = ?) AS claimed_by_me
         FROM lucky_bags lb
         JOIN users u ON u.id = lb.sender_id
         WHERE lb.room_id = ? AND lb.remaining_slots > 0
         ORDER BY lb.created_at DESC LIMIT 1`
      )
      .get(req.user.id, roomId);

    res.json({
      room,
      seats,
      messages,
      themes: ROOM_THEMES,
      roomLogos: ROOM_LOGOS,
      roomAdmins,
      bannedUsers,
      isRoomAdmin: isRoomController(db, room, req.user),
      rocket,
      rocketLevels: ROCKET_LEVEL_THRESHOLDS,
      activeLuckyBag: activeLuckyBag || null,
    });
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
            const err = new Error('Seat 1 (Host Throne) is reserved for the Room Owner');
            err.statusCode = 403;
            throw err;
          }
          if (targetSeat.is_locked && !isRoomController(db, room, req.user)) {
            const err = new Error('Seat is locked by the Room Owner');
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
            `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                    u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                    u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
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

  // Room Owner / Admin full room moderation: promote_admin, demote_admin, kick_room, ban_room, unban_room
  router.post('/:roomId/moderate', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const action = String(req.body?.action || '');
    const targetUserId = String(req.body?.targetUserId || '');
    const reason = String(req.body?.reason || '').trim().slice(0, 120);

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!targetUserId) return res.status(400).json({ error: 'targetUserId is required' });
    if (targetUserId === room.host_id && action !== 'unban_room') {
      return res.status(403).json({ error: 'Room Owner cannot be kicked, banned, or demoted' });
    }

    const isOwnerOrStaff =
      room.host_id === req.user.id || req.user.role === 'admin' || req.user.role === 'super_admin';
    if ((action === 'promote_admin' || action === 'demote_admin') && !isOwnerOrStaff) {
      return res.status(403).json({ error: 'Only the Room Owner can promote or demote Room Admins' });
    }
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admins can moderate' });
    }

    const now = new Date().toISOString();
    if (action === 'promote_admin') {
      db.prepare(
        'INSERT OR IGNORE INTO room_admins (room_id, user_id, granted_by, created_at) VALUES (?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, now);
    } else if (action === 'demote_admin') {
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else if (action === 'kick_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: false });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: false });
    } else if (action === 'ban_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare(
        'INSERT OR REPLACE INTO room_bans (room_id, user_id, banned_by, reason, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, reason || 'Removed by Host/Admin', now);
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: true });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: true });
    } else if (action === 'unban_room') {
      db.prepare('DELETE FROM room_bans WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else {
      return res.status(400).json({ error: 'Invalid moderation action' });
    }

    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    const roomAdmins = db
      .prepare(
        `SELECT ra.user_id, u.name, u.uid, u.avatar_url, ra.created_at
         FROM room_admins ra JOIN users u ON u.id = ra.user_id WHERE ra.room_id = ?`
      )
      .all(roomId);
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats, roomAdmins });
    res.json({ ok: true, seats, roomAdmins });
  });

  router.patch('/:roomId/theme', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const parsed = themeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid themeId' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only host or room admin can change room theme' });
    }
    if (!ROOM_THEMES.some((t) => t.id === parsed.data.themeId)) {
      return res.status(400).json({ error: 'Unknown theme' });
    }
    db.prepare('UPDATE rooms SET theme_id = ? WHERE id = ?').run(parsed.data.themeId, roomId);
    broadcastToRoom?.(roomId, { type: 'theme_updated', roomId, themeId: parsed.data.themeId });
    res.json({ themeId: parsed.data.themeId });
  });

  // Host or Admin: Full Room Settings (Logo, Rules, Title, Announcement, Theme)
  router.patch('/:roomId/settings', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const parsed = roomSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admin can configure room settings' });
    }

    const nextTitle = parsed.data.title ?? room.title;
    const nextAnnouncement = parsed.data.announcement ?? room.announcement;
    const nextRules = parsed.data.rules ?? room.rules;
    const nextTheme = parsed.data.themeId && ROOM_THEMES.some((t) => t.id === parsed.data.themeId)
      ? parsed.data.themeId
      : room.theme_id;
    let nextLogo = room.logo_url || 'crown_emerald';
    if (parsed.data.logoUrl !== undefined) {
      try {
        nextLogo = resolveRoomLogoValue(parsed.data.logoUrl, roomId, uploadsDir);
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }

    db.prepare(
      `UPDATE rooms SET title = ?, announcement = ?, rules = ?, theme_id = ?, logo_url = ? WHERE id = ?`
    ).run(nextTitle, nextAnnouncement, nextRules, nextTheme, nextLogo, roomId);

    const updatedRoom = db
      .prepare(
        `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip
         FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
      )
      .get(roomId);

    broadcastToRoom?.(roomId, { type: 'room_settings_updated', roomId, room: updatedRoom });
    res.json({ room: updatedRoom });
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
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only host or room admin can edit announcement' });
    }
    db.prepare('UPDATE rooms SET announcement = ? WHERE id = ?').run(announcement, roomId);
    broadcastToRoom?.(roomId, { type: 'room_announcement', roomId, announcement });
    res.json({ announcement });
  });

  // Host or Room Admin: Kick/vacate a speaker seat
  router.post('/:roomId/kick-seat', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const seatNumber = Number(req.body?.seatNumber);
    if (!Number.isInteger(seatNumber) || seatNumber < 2 || seatNumber > 8) {
      return res.status(400).json({ error: 'Select seat 2..8 to remove speaker' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only host or room admin can manage seats' });
    }

    const prevSeat = db
      .prepare('SELECT user_id FROM room_seats WHERE room_id = ? AND seat_number = ?')
      .get(roomId, seatNumber);
    if (prevSeat?.user_id === room.host_id) {
      return res.status(403).json({ error: 'Cannot remove the Room Owner' });
    }
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
      roomId,
      seatNumber
    );
    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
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

  // Host / Admin Advanced Mic Stage Control: lock, unlock, mute_all, unmute_all, assign_user
  router.post('/:roomId/seat-control', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const action = String(req.body?.action || '');
    const seatNumber = Number(req.body?.seatNumber || 0);
    const targetUserId = String(req.body?.targetUserId || '');

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admin can control mic stage' });
    }

    if (action === 'lock' && seatNumber >= 2 && seatNumber <= 8) {
      db.prepare('UPDATE room_seats SET is_locked = 1, user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'unlock' && seatNumber >= 2 && seatNumber <= 8) {
      db.prepare('UPDATE room_seats SET is_locked = 0 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'mute_all') {
      db.prepare('UPDATE room_seats SET is_muted = 1 WHERE room_id = ? AND seat_number >= 2 AND user_id IS NOT NULL').run(roomId);
    } else if (action === 'unmute_all') {
      db.prepare('UPDATE room_seats SET is_muted = 0 WHERE room_id = ? AND seat_number >= 2').run(roomId);
    } else if (action === 'assign_user' && targetUserId) {
      const freeSeat = db.prepare('SELECT seat_number FROM room_seats WHERE room_id = ? AND seat_number >= 2 AND user_id IS NULL AND is_locked = 0 ORDER BY seat_number ASC LIMIT 1').get(roomId);
      if (!freeSeat) return res.status(400).json({ error: 'No unlocked empty mic seat available' });
      db.prepare('UPDATE room_seats SET user_id = NULL WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('UPDATE room_seats SET user_id = ?, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(targetUserId, roomId, freeSeat.seat_number);
    } else {
      return res.status(400).json({ error: 'Invalid seat-control action' });
    }

    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats });
    res.json({ seats });
  });

  // Room Owner / Admin full room moderation: promote_admin, demote_admin, kick_room, ban_room, unban_room
  router.post('/:roomId/moderate', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const action = String(req.body?.action || '');
    const targetUserId = String(req.body?.targetUserId || '');
    const reason = String(req.body?.reason || '').trim().slice(0, 120);

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!targetUserId) return res.status(400).json({ error: 'targetUserId is required' });
    if (targetUserId === room.host_id && action !== 'unban_room') {
      return res.status(403).json({ error: 'Room Owner cannot be kicked, banned, or demoted' });
    }

    const isOwnerOrStaff =
      room.host_id === req.user.id || req.user.role === 'admin' || req.user.role === 'super_admin';
    if ((action === 'promote_admin' || action === 'demote_admin') && !isOwnerOrStaff) {
      return res.status(403).json({ error: 'Only the Room Owner can promote or demote Room Admins' });
    }
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admins can moderate' });
    }

    const now = new Date().toISOString();
    if (action === 'promote_admin') {
      db.prepare(
        'INSERT OR IGNORE INTO room_admins (room_id, user_id, granted_by, created_at) VALUES (?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, now);
    } else if (action === 'demote_admin') {
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else if (action === 'kick_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: false });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: false });
    } else if (action === 'ban_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare(
        'INSERT OR REPLACE INTO room_bans (room_id, user_id, banned_by, reason, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, reason || 'Removed by Host/Admin', now);
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: true });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: true });
    } else if (action === 'unban_room') {
      db.prepare('DELETE FROM room_bans WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else {
      return res.status(400).json({ error: 'Invalid moderation action' });
    }

    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    const roomAdmins = db
      .prepare(
        `SELECT ra.user_id, u.name, u.uid, u.avatar_url, ra.created_at
         FROM room_admins ra JOIN users u ON u.id = ra.user_id WHERE ra.room_id = ?`
      )
      .all(roomId);
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats, roomAdmins });
    res.json({ ok: true, seats, roomAdmins });
  });

  // Drop a Lucky Bag in Room (Screenshot #5)
  router.post('/:roomId/lucky-bag', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const totalCoins = Math.max(10, Math.min(50000, Math.floor(Number(req.body?.totalCoins || 100))));
    const totalSlots = Math.max(2, Math.min(20, Math.floor(Number(req.body?.totalSlots || 5))));
    const message = String(req.body?.message || 'sent you a lucky bag').trim().slice(0, 80);

    const room = db.prepare('SELECT id, title FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const bagId = `bag_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    let bag;
    let coinBalance;
    try {
      const tx = runInTransaction(db, () => {
        coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -totalCoins,
          txType: 'LUCKY_BAG_DROP',
          referenceId: bagId,
          note: `Dropped Lucky Bag (${totalCoins} Coins / ${totalSlots} slots) in ${room.title}`,
        });
        db.prepare(
          `INSERT INTO lucky_bags (id, room_id, sender_id, total_coins, total_slots, remaining_coins, remaining_slots, message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(bagId, roomId, req.user.id, totalCoins, totalSlots, totalCoins, totalSlots, message, now);
        db.prepare(
          `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
           VALUES (?, ?, ?, 'system', ?, ?, ?)`
        ).run(`msg_${crypto.randomUUID()}`, roomId, req.user.id, `🧧 dropped a Lucky Bag (${totalCoins} Coins for ${totalSlots} people)!`, JSON.stringify({ bagId }), now);

        bag = db
          .prepare(
            `SELECT lb.*, u.name AS sender_name, u.avatar_url AS sender_avatar
             FROM lucky_bags lb JOIN users u ON u.id = lb.sender_id WHERE lb.id = ?`
          )
          .get(bagId);
        return { bag, coinBalance };
      });
      bag = tx.bag;
      coinBalance = tx.coinBalance;
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    broadcastToRoom?.(roomId, {
      type: 'lucky_bag_banner',
      roomId,
      bag: { ...bag, claimed_by_me: 0 },
    });

    res.status(201).json({ bag, coinBalance });
  });

  // Claim / Open an active Lucky Bag (Screenshot #5 Banner "[open]")
  router.post('/:roomId/lucky-bag/:bagId/open', requireAuth, (req, res) => {
    const { roomId, bagId } = req.params;
    const now = new Date().toISOString();

    let claimResult;
    try {
      claimResult = runInTransaction(db, () => {
        const bag = db.prepare('SELECT * FROM lucky_bags WHERE id = ? AND room_id = ?').get(bagId, roomId);
        if (!bag) {
          const err = new Error('Lucky bag not found');
          err.statusCode = 404;
          throw err;
        }
        const already = db
          .prepare('SELECT coins_won FROM lucky_bag_claims WHERE bag_id = ? AND user_id = ?')
          .get(bagId, req.user.id);
        if (already) {
          const err = new Error(`You already opened this lucky bag (+${already.coins_won} Coins)`);
          err.statusCode = 409;
          throw err;
        }
        if (bag.remaining_slots <= 0 || bag.remaining_coins <= 0) {
          const err = new Error('All lucky bag rewards were already claimed!');
          err.statusCode = 410;
          throw err;
        }

        const won =
          bag.remaining_slots === 1
            ? bag.remaining_coins
            : Math.max(1, crypto.randomInt(1, Math.max(2, Math.floor((bag.remaining_coins / bag.remaining_slots) * 1.8))));
        const cappedWon = Math.min(bag.remaining_coins - (bag.remaining_slots - 1), won);

        db.prepare('UPDATE lucky_bags SET remaining_coins = remaining_coins - ?, remaining_slots = remaining_slots - 1 WHERE id = ?').run(
          cappedWon,
          bagId
        );
        db.prepare('INSERT INTO lucky_bag_claims (bag_id, user_id, coins_won, claimed_at) VALUES (?, ?, ?, ?)').run(
          bagId,
          req.user.id,
          cappedWon,
          now
        );

        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: cappedWon,
          txType: 'LUCKY_BAG_CLAIM',
          referenceId: bagId,
          note: `Opened Lucky Bag (+${cappedWon} Coins)`,
        });

        const updatedBag = db
          .prepare(
            `SELECT lb.*, u.name AS sender_name, u.avatar_url AS sender_avatar
             FROM lucky_bags lb JOIN users u ON u.id = lb.sender_id WHERE lb.id = ?`
          )
          .get(bagId);

        return { coinsWon: cappedWon, coinBalance, bag: { ...updatedBag, claimed_by_me: 1 } };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    broadcastToRoom?.(roomId, {
      type: 'chat_message',
      roomId,
      message: {
        id: `msg_lb_${crypto.randomUUID()}`,
        room_id: roomId,
        user_id: req.user.id,
        sender_name: req.user.name,
        type: 'system',
        content: `🧧 opened the Lucky Bag and won +${claimResult.coinsWon} Coins!`,
        created_at: now,
      },
    });

    res.json(claimResult);
  });

  // Room Rocket summary + Top contributors
  router.get('/:roomId/rocket', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const rocket = db.prepare('SELECT * FROM room_rockets WHERE room_id = ?').get(roomId);
    const kings = db
      .prepare(
        `SELECT rs.user_id, rs.charm_in_room, u.name, u.avatar_url, u.vip_level
         FROM room_seats rs JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.charm_in_room DESC LIMIT 5`
      )
      .all(roomId);
    res.json({ rocket, rocketLevels: ROCKET_LEVEL_THRESHOLDS, kings });
  });

  return router;
}
