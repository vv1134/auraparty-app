import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { finishHostSession, startHostSession } from '../db.mjs';
import { z } from 'zod';
import { saveAudioDataUrl, saveMediaDataUrl } from '../mediaStore.mjs';
import { ROCKET_LEVEL_THRESHOLDS, ROOM_LEVEL_THRESHOLDS, ROOM_LOGOS, ROOM_THEMES } from '../config.mjs';
import { adjustBalance, queryRoomTopGifters, recomputeRoomLevel, runInTransaction } from '../db.mjs';

const createRoomSchema = z.object({
  title: z.string().trim().min(3).max(50),
  announcement: z.string().trim().max(180).optional().default('Welcome! Keep chats respectful and enjoy safe social games.'),
  rules: z.string().trim().max(400).optional().default('1. Respect all room guests. 2. No spam or abusive audio. 3. Have fun!'),
  logoUrl: z.string().max(3_500_000).optional().default('crown_emerald'),
  themeId: z.string().optional().default('emerald_palace'),
  roomMode: z.enum(['party', 'duo_1v1', 'video_live', 'video_pk']).optional().default('party'),
  passcode: z.string().trim().max(16).optional().default(''),
  inviteUid: z.string().trim().max(32).optional().default(''),
});

const roomSettingsSchema = z.object({
  title: z.string().trim().min(3).max(50).optional(),
  announcement: z.string().trim().max(180).optional(),
  rules: z.string().trim().max(400).optional(),
  themeId: z.string().min(1).optional(),
  logoUrl: z.string().max(3_500_000).optional(),
  publicChatEnabled: z.boolean().optional(),
  passcode: z.string().trim().max(16).optional(),
  micMode: z.number().int().refine((n) => [2, 4, 8, 9, 10, 12].includes(n)).optional(),
  superMicEnabled: z.boolean().optional(),
  micAccess: z.enum(['anyone', 'invite_only', 'admin_only']).optional(),
});

function resolveRoomLogoValue(db, logoUrl, roomId, uploadsDir) {
  if (!logoUrl) return 'crown_emerald';
  if (ROOM_LOGOS.some((l) => l.id === logoUrl)) return logoUrl;
  if (/^data:image\//i.test(logoUrl)) {
    return saveMediaDataUrl({
      db,
      uploadsDir,
      dataUrl: logoUrl,
      prefix: 'room_logo',
      suffix: roomId,
      errorLabel: 'Room logo image',
    });
  }
  if (logoUrl.startsWith('/uploads/') || logoUrl.startsWith('https://')) return logoUrl;
  return 'crown_emerald';
}

const seatActionSchema = z.object({
  seatNumber: z.number().int().min(1).max(13),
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

function formatRoomForViewer(room, controller = false) {
  if (!room) return room;
  return {
    ...room,
    has_passcode: Boolean(room.passcode),
    passcode: controller ? room.passcode || '' : '',
    public_chat_enabled: room.public_chat_enabled ?? 1,
    mic_mode: Number(room.mic_mode || 8),
    super_mic_enabled: room.super_mic_enabled ?? 0,
    mic_access: room.mic_access || 'anyone',
    room_mode: room.room_mode || (Number(room.mic_mode || 8) === 2 ? 'duo_1v1' : 'party'),
    likes_count: Number(room.likes_count || 0),
  };
}

function resolveSeatCapacity(micMode = 8) {
  const numeric = Number(micMode || 8);
  if (numeric === 2 || numeric === 4) return numeric;
  return Math.max(8, Math.min(12, numeric));
}

function ensureAndFetchSeats(db, roomId, micMode = 8) {
  const maxSeats = resolveSeatCapacity(micMode);
  for (let s = 1; s <= maxSeats; s++) {
    db.prepare(
      'INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted, is_locked) VALUES (?, ?, NULL, 0, 0, 0)'
    ).run(roomId, s);
  }
  return db
    .prepare(
      `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
              u.name, u.uid, u.role, u.avatar_url, u.vip_level, u.user_level,
              u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
       FROM room_seats rs
       LEFT JOIN users u ON u.id = rs.user_id
       WHERE rs.room_id = ? AND rs.seat_number <= ?
       ORDER BY rs.seat_number ASC`
    )
    .all(roomId, maxSeats);
}

function getRoomModerationLists(db, roomId) {
  const roomAdmins = db
    .prepare(
      `SELECT ra.user_id, u.name, u.uid, u.avatar_url, ra.created_at
       FROM room_admins ra JOIN users u ON u.id = ra.user_id
       WHERE ra.room_id = ?`
    )
    .all(roomId);
  const bannedUsers = db
    .prepare(
      `SELECT rb.user_id, u.name, u.uid, u.avatar_url, rb.reason, rb.created_at
       FROM room_bans rb JOIN users u ON u.id = rb.user_id
       WHERE rb.room_id = ? ORDER BY rb.created_at DESC`
    )
    .all(roomId);
  const chatBannedUsers = db
    .prepare(
      `SELECT cb.user_id, u.name, u.uid, u.avatar_url, cb.reason, cb.created_at
       FROM room_chat_bans cb JOIN users u ON u.id = cb.user_id
       WHERE cb.room_id = ? ORDER BY cb.created_at DESC`
    )
    .all(roomId);
  const kickHistory = db
    .prepare(
      `SELECT kh.id, kh.user_id, u.name, u.uid, u.avatar_url, kh.kicked_by, k.name AS kicker_name,
              kh.action_type, kh.reason, kh.created_at
       FROM room_kick_history kh
       JOIN users u ON u.id = kh.user_id
       LEFT JOIN users k ON k.id = kh.kicked_by
       WHERE kh.room_id = ?
       ORDER BY kh.created_at DESC LIMIT 60`
    )
    .all(roomId);
  return { roomAdmins, bannedUsers, chatBannedUsers, kickHistory };
}

/**
 * Creates room discovery, live mic seats, video live/PK, moderation, and ranking endpoints.
 */
export function createRoomsRouter({
  db,
  requireAuth,
  broadcastToRoom,
  notifyUser,
  uploadsDir,
  isRoomPkActive,
  getRoomPkSnapshot,
  getRoomMusicSnapshot,
  castPkVote,
  setRoomPkChallenger,
}) {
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
    } else if (tab === 'video') {
      where = "WHERE r.room_mode IN ('video_live', 'video_pk')";
    }

    const query = `
      SELECT r.id, r.room_code, r.title, r.host_id, r.theme_id, r.logo_url, r.rules, r.category,
             r.announcement, r.member_count, r.heat_score, r.room_level, r.peak_visitors,
             r.celebrity_seat_enabled, r.public_chat_enabled, r.mic_mode, r.super_mic_enabled,
             r.mic_access, r.room_mode, COALESCE(r.likes_count, 0) AS likes_count,
             r.is_featured, r.featured_rank, r.created_at,
             CASE WHEN r.passcode != '' THEN 1 ELSE 0 END AS has_passcode,
             u.name AS host_name, u.avatar_url AS host_avatar,
             u.vip_level AS host_vip, u.role AS host_role, u.country_code AS host_country,
             u.equipped_badge AS host_badge
      FROM rooms r
      JOIN users u ON u.id = r.host_id
      ${where}
      ${order}
      LIMIT 40
    `;
    const rows = tab === 'mine' ? db.prepare(query).all(req.user.id) : db.prepare(query).all();
    res.json({
      rooms: rows.map((r) => ({ ...r, isPkLive: Boolean(isRoomPkActive?.(r.id)) })),
      themes: ROOM_THEMES,
      roomLogos: ROOM_LOGOS,
    });
  });

  router.get('/rankings', requireAuth, (_req, res) => {
    const giftRanking = db
      .prepare(
        `SELECT id, uid, role, name, avatar_url, charm_score, vip_level, user_level, equipped_frame
         FROM users WHERE COALESCE(is_bot, 0) = 0 ORDER BY charm_score DESC LIMIT 15`
      )
      .all();
    const levelRanking = db
      .prepare(
        `SELECT id, uid, role, name, avatar_url, xp, user_level, vip_level, equipped_frame
         FROM users WHERE COALESCE(is_bot, 0) = 0 ORDER BY xp DESC LIMIT 15`
      )
      .all();
    const roomRanking = db
      .prepare(
        `SELECT r.id, r.room_code, r.title, r.heat_score, r.member_count, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip, u.role AS host_role
         FROM rooms r JOIN users u ON u.id = r.host_id
         WHERE COALESCE(u.is_bot, 0) = 0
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
    const { title, announcement, rules, logoUrl, themeId, roomMode, passcode, inviteUid } = parsed.data;
    const isDuo = roomMode === 'duo_1v1';
    const isVideoPk = roomMode === 'video_pk';
    const isVideoLive = roomMode === 'video_live';
    const initialMicMode = isDuo || isVideoPk ? 2 : isVideoLive ? 4 : 8;
    const categoryVal = isVideoPk ? 'video_pk' : isVideoLive ? 'video_live' : isDuo ? 'duo_1v1' : 'new';
    const cleanPasscode = String(passcode || '').trim();
    const validTheme = ROOM_THEMES.some((t) => t.id === themeId) ? themeId : 'emerald_palace';
    const roomId = `room_${crypto.randomUUID()}`;
    const roomCode = String(10000000 + crypto.randomInt(89999999));
    let resolvedLogo = 'crown_emerald';
    try {
      resolvedLogo = resolveRoomLogoValue(db, logoUrl, roomId, uploadsDir);
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
    const now = new Date().toISOString();

    const room = runInTransaction(db, () => {
      const initialRoomLevel = req.user.role === 'super_admin' ? 5 : 1;
      db.prepare(
        `INSERT INTO rooms (id, room_code, title, host_id, theme_id, logo_url, rules, category, announcement, passcode, mic_mode, room_mode, member_count, heat_score, room_level, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
      ).run(
        roomId,
        roomCode,
        title,
        req.user.id,
        validTheme,
        resolvedLogo,
        rules,
        categoryVal,
        announcement,
        cleanPasscode,
        initialMicMode,
        roomMode,
        initialRoomLevel,
        now
      );

      const insertSeat = db.prepare(
        `INSERT INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted)
         VALUES (?, ?, ?, 0, 0)`
      );
      for (let s = 1; s <= initialMicMode; s++) {
        insertSeat.run(roomId, s, null);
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

    let invitedUser = null;
    const cleanInvite = String(inviteUid || '').trim();
    if (cleanInvite) {
      invitedUser = db
        .prepare(
          `SELECT id, uid, custom_uid, name FROM users
           WHERE (uid = ? OR custom_uid = ? OR id = ?) AND id != ?`
        )
        .get(cleanInvite, cleanInvite, cleanInvite, req.user.id);
      if (invitedUser) {
        const bodyText = cleanPasscode
          ? `${req.user.name} invited you to 1v1 Audio Room "${title}" (ID: ${roomCode} • Pass: ${cleanPasscode})`
          : `${req.user.name} invited you to Private 1v1 Audio Room "${title}" (ID: ${roomCode})`;
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'duo_invite', ?, ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          invitedUser.id,
          `🎧 1v1 Audio Call Invite from ${req.user.name}`,
          bodyText,
          `room:${roomId}`,
          JSON.stringify({ roomId, roomCode, passcode: cleanPasscode }),
          now
        );
        db.prepare(
          `INSERT INTO direct_messages (id, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 0, ?)`
        ).run(
          `dm_${crypto.randomUUID()}`,
          req.user.id,
          invitedUser.id,
          `🎧 Join my Private 1v1 Audio Room "${title}" (Room ID: ${roomCode}${cleanPasscode ? ` | Passcode: ${cleanPasscode}` : ''})`,
          now
        );
        notifyUser?.(invitedUser.id, {
          type: 'notification_push',
          notification: {
            title: `🎧 1v1 Invite from ${req.user.name}`,
            body: bodyText,
            category: 'duo_invite',
            actionRoute: `room:${roomId}`,
            roomId,
            passcode: cleanPasscode,
          },
        });
      }
    }

    res.status(201).json({
      room: formatRoomForViewer(room, true),
      invitedUser: invitedUser ? { id: invitedUser.id, name: invitedUser.name, uid: invitedUser.custom_uid || invitedUser.uid } : null,
    });
  });

  // Invite a friend by UID into a Private 1v1 / party audio room
  router.post('/:roomId/invite-duo', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const inviteUid = String(req.body?.uid || req.body?.inviteUid || '').trim();
    if (!inviteUid) {
      return res.status(400).json({ error: 'Enter friend UID to send room invite' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const target = db
      .prepare('SELECT id, uid, custom_uid, name FROM users WHERE (uid = ? OR custom_uid = ? OR id = ?) AND id != ?')
      .get(inviteUid, inviteUid, inviteUid, req.user.id);
    if (!target) {
      return res.status(404).json({ error: `User with UID "${inviteUid}" not found` });
    }
    const now = new Date().toISOString();
    const passNote = room.passcode ? ` • Passcode: ${room.passcode}` : '';
    const bodyText = `${req.user.name} invited you to join "${room.title}" (ID: ${room.room_code}${passNote})`;

    db.prepare(
      `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
       VALUES (?, ?, ?, ?, 'duo_invite', ?, ?, 0, ?)`
    ).run(
      `ntc_${crypto.randomUUID()}`,
      target.id,
      `🎧 Audio Room Invite from ${req.user.name}`,
      bodyText,
      `room:${roomId}`,
      JSON.stringify({ roomId, roomCode: room.room_code, passcode: room.passcode || '' }),
      now
    );
    db.prepare(
      `INSERT INTO direct_messages (id, sender_id, receiver_id, content, is_read, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(
      `dm_${crypto.randomUUID()}`,
      req.user.id,
      target.id,
      `🎧 ${bodyText}`,
      now
    );
    notifyUser?.(target.id, {
      type: 'notification_push',
      notification: {
        title: `🎧 Invite from ${req.user.name}`,
        body: bodyText,
        category: 'duo_invite',
        actionRoute: `room:${roomId}`,
        roomId,
        passcode: room.passcode || '',
      },
    });
    res.json({
      ok: true,
      invitedUser: { id: target.id, name: target.name, uid: target.custom_uid || target.uid },
    });
  });

  router.get('/:roomId', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db
      .prepare(
        `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip, u.role AS host_role
         FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
      )
      .get(roomId);

    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const controller = isRoomController(db, room, req.user);
    const isBannedFromRoom = Boolean(
      db.prepare('SELECT 1 FROM room_bans WHERE room_id = ? AND user_id = ?').get(roomId, req.user.id)
    );
    if (isBannedFromRoom && !controller) {
      return res.status(403).json({ error: 'You are banned from entering this room' });
    }
    if (room.passcode && !controller && String(req.query.passcode || '') !== room.passcode) {
      return res.status(403).json({ error: 'This room is locked with a passcode', passcodeRequired: true });
    }

    const modLists = getRoomModerationLists(db, roomId);
    const roomAdmins = modLists.roomAdmins;
    const bannedUsers = controller ? modLists.bannedUsers : [];
    const chatBannedUsers = controller ? modLists.chatBannedUsers : [];
    const kickHistory = controller ? modLists.kickHistory : [];
    const isChatBanned = Boolean(
      db.prepare('SELECT 1 FROM room_chat_bans WHERE room_id = ? AND user_id = ?').get(roomId, req.user.id)
    );

    const seats = ensureAndFetchSeats(db, roomId, room.mic_mode || 8);

    const messages = db
      .prepare(
        `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar, u.vip_level AS sender_vip, u.role AS sender_role,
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

    const effectiveRoomLevel = recomputeRoomLevel(db, roomId);
    room.room_level = effectiveRoomLevel;

    res.json({
      room: formatRoomForViewer(room, controller),
      seats,
      messages,
      themes: ROOM_THEMES,
      roomLogos: ROOM_LOGOS,
      roomLevels: ROOM_LEVEL_THRESHOLDS,
      roomAdmins,
      bannedUsers,
      chatBannedUsers,
      kickHistory,
      isChatBanned,
      isRoomAdmin: controller,
      rocket,
      rocketLevels: ROCKET_LEVEL_THRESHOLDS,
      activeLuckyBag: activeLuckyBag || null,
      topGifters: queryRoomTopGifters(db, roomId, 3),
      roomPk: getRoomPkSnapshot?.(roomId) || {
        active: false,
        mode: room.room_mode === 'video_pk' ? 'video_pk' : 'audio_pk',
        title: room.room_mode === 'video_pk' ? '1v1 Video PK Battle' : 'Aura PK Battle',
        endsAt: 0,
        redScore: 0,
        blueScore: 0,
        leftScore: 0,
        rightScore: 0,
        votesLeft: 0,
        votesRight: 0,
        challenger: null,
      },
      roomMusic: getRoomMusicSnapshot?.(roomId) || { active: false },
    });
  });

  // Upload a phone audio track for synchronized room-wide playback by everyone
  router.post('/:roomId/music', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT id, host_id, room_level FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const effectiveLevel = req.user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
    if (effectiveLevel < 2) {
      return res.status(403).json({ error: 'Room Music unlocks at Room Level 2 (500+ Score)' });
    }

    const controller = isRoomController(db, room, req.user);
    const isSeated = Boolean(
      db.prepare('SELECT 1 FROM room_seats WHERE room_id = ? AND user_id = ?').get(roomId, req.user.id)
    );
    const curMusic = getRoomMusicSnapshot?.(roomId);
    if (curMusic?.active) {
      if (!controller && curMusic.djId !== req.user.id) {
        return res.status(403).json({
          error: `🎵 ${curMusic.djName || 'DJ'} is currently playing music — ask Host/DJ to change track`,
        });
      }
    } else if (!controller && !isSeated) {
      return res.status(403).json({ error: 'Take a mic seat or ask Host/Admin to start Room Music' });
    }

    const audioDataUrl = String(req.body?.audioDataUrl || '');
    const title = String(req.body?.title || 'Room Audio').trim().slice(0, 64) || 'Room Audio';
    try {
      const url = saveAudioDataUrl({
        db,
        uploadsDir,
        dataUrl: audioDataUrl,
        prefix: 'song',
        suffix: `${roomId.slice(-6)}_${req.user.id.slice(-6)}`,
        maxBytes: 10_500_000,
        errorLabel: 'Room audio track',
      });
      res.status(201).json({ ok: true, url, title });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Explicit Room Leave: clears user's own chat messages for privacy & frees mic seat
  router.post('/:roomId/leave', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT id, mic_mode FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.json({ ok: true });

    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(
      roomId,
      req.user.id
    );
    const del = db
      .prepare("DELETE FROM room_messages WHERE room_id = ? AND user_id = ? AND type = 'chat'")
      .run(roomId, req.user.id);

    const seats = ensureAndFetchSeats(db, roomId, room.mic_mode || 8);
    if (del.changes > 0) {
      broadcastToRoom?.(roomId, { type: 'user_messages_cleared', roomId, userId: req.user.id });
    }
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats });
    res.json({ ok: true, clearedMessages: del.changes });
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
    const maxSeats = resolveSeatCapacity(room.mic_mode || 8);
    if (seatNumber > maxSeats) {
      return res.status(400).json({ error: `Current room mic mode supports 1..${maxSeats}` });
    }

    let seats;
    try {
      seats = runInTransaction(db, () => {
        ensureAndFetchSeats(db, roomId, maxSeats);
        const targetSeat = db
          .prepare('SELECT * FROM room_seats WHERE room_id = ? AND seat_number = ?')
          .get(roomId, seatNumber);

        if (action === 'take') {
          const controller = isRoomController(db, room, req.user);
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
          if (targetSeat.is_locked && !controller) {
            const err = new Error('Seat is locked by the Room Owner');
            err.statusCode = 403;
            throw err;
          }
          if ((room.mic_access || 'anyone') !== 'anyone' && !controller && seatNumber >= 2) {
            const err = new Error('Host approval required to take the mic — tap Raise Hand!');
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
          // Preserve pre-muted state if an Admin muted this empty seat beforehand
          const keepMuted = Number(targetSeat.is_muted || 0);
          db.prepare('UPDATE room_seats SET user_id = ?, is_muted = ? WHERE room_id = ? AND seat_number = ?').run(
            req.user.id,
            keepMuted,
            roomId,
            seatNumber
          );
          startHostSession(db, { userId: req.user.id, roomId, roomMode: room.room_mode });
        } else if (action === 'leave') {
          if (targetSeat.user_id === req.user.id || isRoomController(db, room, req.user)) {
            db.prepare('UPDATE room_seats SET user_id = NULL WHERE room_id = ? AND seat_number = ?').run(
              roomId,
              seatNumber
            );
            finishHostSession(db, { userId: targetSeat.user_id || req.user.id, roomId });
          }
        } else if (action === 'toggle_mute') {
          if (targetSeat.user_id === req.user.id || isRoomController(db, room, req.user)) {
            db.prepare('UPDATE room_seats SET is_muted = ? WHERE room_id = ? AND seat_number = ?').run(
              targetSeat.is_muted ? 0 : 1,
              roomId,
              seatNumber
            );
          }
        }

        return ensureAndFetchSeats(db, roomId, maxSeats);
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
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only host or room admin can change room theme' });
    }
    const roomLevel = req.user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
    if (roomLevel < 2 && parsed.data.themeId !== 'emerald_palace') {
      return res.status(403).json({
        error: `Custom Room Themes unlock at Room Level 2 (500+ Room Heat). Current: Lv.${roomLevel}`,
      });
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
    const nextPublicChat =
      parsed.data.publicChatEnabled !== undefined
        ? parsed.data.publicChatEnabled
          ? 1
          : 0
        : (room.public_chat_enabled ?? 1);
    const nextPasscode =
      parsed.data.passcode !== undefined ? parsed.data.passcode : (room.passcode || '');
    const nextMicMode = parsed.data.micMode ?? Number(room.mic_mode || 8);
    const nextSuperMic =
      parsed.data.superMicEnabled !== undefined
        ? parsed.data.superMicEnabled
          ? 1
          : 0
        : (room.super_mic_enabled ?? 0);
    const nextMicAccess = parsed.data.micAccess ?? (room.mic_access || 'anyone');

    const roomLevel = req.user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
    if (parsed.data.themeId && parsed.data.themeId !== room.theme_id && roomLevel < 2) {
      return res.status(403).json({ error: 'Custom Room Themes unlock at Room Level 2 (500+ Room Heat)' });
    }
    const nextTheme = parsed.data.themeId && ROOM_THEMES.some((t) => t.id === parsed.data.themeId)
      ? parsed.data.themeId
      : room.theme_id;
    let nextLogo = room.logo_url || 'crown_emerald';
    if (parsed.data.logoUrl !== undefined) {
      if (parsed.data.logoUrl.startsWith('data:image/') && roomLevel < 4) {
        return res.status(403).json({ error: 'Custom Cover Photo Upload unlocks at Room Level 4 (10,000+ Room Heat)' });
      }
      try {
        nextLogo = resolveRoomLogoValue(db, parsed.data.logoUrl, roomId, uploadsDir);
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }

    db.prepare(
      `UPDATE rooms
       SET title = ?, announcement = ?, rules = ?, theme_id = ?, logo_url = ?,
           public_chat_enabled = ?, passcode = ?, mic_mode = ?, super_mic_enabled = ?, mic_access = ?
       WHERE id = ?`
    ).run(
      nextTitle,
      nextAnnouncement,
      nextRules,
      nextTheme,
      nextLogo,
      nextPublicChat,
      nextPasscode,
      nextMicMode,
      nextSuperMic,
      nextMicAccess,
      roomId
    );

    // Vacate seats higher than new mic mode so nobody remains stranded
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number > ?').run(
      roomId,
      nextMicMode
    );
    const seats = ensureAndFetchSeats(db, roomId, nextMicMode);

    const updatedRoom = db
      .prepare(
        `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip
         FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
      )
      .get(roomId);

    broadcastToRoom?.(roomId, {
      type: 'room_settings_updated',
      roomId,
      room: formatRoomForViewer(updatedRoom, false),
      seats,
    });
    res.json({ room: formatRoomForViewer(updatedRoom, true), seats });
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

  // Host or Room Admin: Kick/vacate a speaker seat (protected for VIP 10 Supreme Emperor)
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
    if (prevSeat?.user_id && req.user.role !== 'super_admin') {
      const targetUser = db.prepare('SELECT vip_level, role FROM users WHERE id = ?').get(prevSeat.user_id);
      if (targetUser?.role === 'super_admin' || Number(targetUser?.vip_level || 0) >= 10) {
        return res.status(403).json({ error: 'Aura Super Admin / VIP 10 has Anti-Kick immunity!' });
      }
    }
    db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
      roomId,
      seatNumber
    );
    const seats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.role, u.avatar_url, u.vip_level, u.user_level,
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

  // Host / Admin Advanced Mic Stage Control: lock, unlock, mute_all, unmute_all, assign_user, toggle_celebrity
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

    if (action === 'toggle_celebrity') {
      const roomLevel = req.user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
      if (roomLevel < 3) {
        return res.status(403).json({ error: 'Celebrity Seat (#8) unlocks at Room Level 3 (2,500+ Room Heat)!' });
      }
      const nextVal = room.celebrity_seat_enabled ? 0 : 1;
      db.prepare('UPDATE rooms SET celebrity_seat_enabled = ? WHERE id = ?').run(nextVal, roomId);
      const updatedRoom = db
        .prepare(
          `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip
           FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.id = ?`
        )
        .get(roomId);
      broadcastToRoom?.(roomId, { type: 'room_settings_updated', roomId, room: updatedRoom });
      return res.json({ room: updatedRoom, celebritySeatEnabled: Boolean(nextVal) });
    }

    const maxSeats = resolveSeatCapacity(room.mic_mode || 8);
    if (action === 'lock' && seatNumber >= 2 && seatNumber <= maxSeats) {
      db.prepare('UPDATE room_seats SET is_locked = 1, user_id = NULL, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'unlock' && seatNumber >= 2 && seatNumber <= maxSeats) {
      db.prepare('UPDATE room_seats SET is_locked = 0 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'mute_seat' && seatNumber >= 2 && seatNumber <= maxSeats) {
      db.prepare('UPDATE room_seats SET is_muted = 1 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'unmute_seat' && seatNumber >= 2 && seatNumber <= maxSeats) {
      db.prepare('UPDATE room_seats SET is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(roomId, seatNumber);
    } else if (action === 'mute_all') {
      db.prepare('UPDATE room_seats SET is_muted = 1 WHERE room_id = ? AND seat_number >= 2').run(roomId);
    } else if (action === 'unmute_all') {
      db.prepare('UPDATE room_seats SET is_muted = 0 WHERE room_id = ? AND seat_number >= 2').run(roomId);
    } else if (action === 'assign_user' && targetUserId) {
      let targetSeat =
        seatNumber >= 2 && seatNumber <= maxSeats
          ? db
              .prepare(
                'SELECT seat_number FROM room_seats WHERE room_id = ? AND seat_number = ? AND user_id IS NULL'
              )
              .get(roomId, seatNumber)
          : null;
      if (!targetSeat) {
        targetSeat = db
          .prepare(
            'SELECT seat_number FROM room_seats WHERE room_id = ? AND seat_number >= 2 AND seat_number <= ? AND user_id IS NULL AND is_locked = 0 ORDER BY seat_number ASC LIMIT 1'
          )
          .get(roomId, maxSeats);
      }
      if (!targetSeat) {
        targetSeat = db
          .prepare(
            'SELECT seat_number FROM room_seats WHERE room_id = ? AND seat_number >= 2 AND seat_number <= ? AND user_id IS NULL ORDER BY seat_number ASC LIMIT 1'
          )
          .get(roomId, maxSeats);
      }
      if (!targetSeat) return res.status(400).json({ error: 'All guest mic seats are currently occupied' });
      db.prepare('UPDATE room_seats SET user_id = NULL WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('UPDATE room_seats SET user_id = ?, is_locked = 0, is_muted = 0 WHERE room_id = ? AND seat_number = ?').run(
        targetUserId,
        roomId,
        targetSeat.seat_number
      );
    } else {
      return res.status(400).json({ error: 'Invalid seat-control action' });
    }

    const seats = ensureAndFetchSeats(db, roomId, maxSeats);
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats });
    res.json({ seats });
  });

  // Room Owner / Admin: Delete any single chat message OR clear public chat history
  router.delete('/:roomId/messages/:messageId', requireAuth, (req, res) => {
    const { roomId, messageId } = req.params;
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admins can delete messages' });
    }
    db.prepare('DELETE FROM room_messages WHERE id = ? AND room_id = ?').run(messageId, roomId);
    broadcastToRoom?.(roomId, { type: 'message_deleted', roomId, messageId });
    res.json({ ok: true, messageId });
  });

  router.delete('/:roomId/messages', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admins can clear chat' });
    }
    db.prepare("DELETE FROM room_messages WHERE room_id = ? AND type = 'chat'").run(roomId);
    broadcastToRoom?.(roomId, { type: 'chat_cleared', roomId });
    res.json({ ok: true });
  });

  // Room Owner / Admin full room moderation (respecting VIP 10 Anti-Kick immunity)
  router.post('/:roomId/moderate', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const action = String(req.body?.action || '');
    const rawTarget = String(req.body?.targetUserId || req.body?.targetUid || '').trim();
    const historyId = String(req.body?.historyId || '');
    const reason = String(req.body?.reason || '').trim().slice(0, 120);

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const isOwnerOrStaff =
      room.host_id === req.user.id || req.user.role === 'admin' || req.user.role === 'super_admin';
    if ((action === 'promote_admin' || action === 'demote_admin') && !isOwnerOrStaff) {
      return res.status(403).json({ error: 'Only the Room Owner can promote or demote Room Admins' });
    }
    if (!isRoomController(db, room, req.user)) {
      return res.status(403).json({ error: 'Only Room Owner or Room Admins can moderate' });
    }

    if (action === 'clear_kick_history') {
      if (historyId) {
        db.prepare('DELETE FROM room_kick_history WHERE id = ? AND room_id = ?').run(historyId, roomId);
      } else {
        db.prepare('DELETE FROM room_kick_history WHERE room_id = ?').run(roomId);
      }
      const modLists = getRoomModerationLists(db, roomId);
      broadcastToRoom?.(roomId, { type: 'room_moderation_updated', roomId, ...modLists });
      return res.json({ ok: true, ...modLists });
    }

    const targetRow = rawTarget
      ? db
          .prepare('SELECT id, uid, name, vip_level FROM users WHERE id = ? OR uid = ? OR custom_uid = ? LIMIT 1')
          .get(rawTarget, rawTarget, rawTarget)
      : null;
    if (!targetRow) return res.status(404).json({ error: 'Target user not found' });
    const targetUserId = targetRow.id;

    if (targetUserId === room.host_id && !['unban_room', 'unban_chat'].includes(action)) {
      return res.status(403).json({ error: 'Room Owner cannot be kicked, banned, or demoted' });
    }

    if (['kick_room', 'ban_room', 'ban_chat'].includes(action) && req.user.role !== 'super_admin') {
      if (targetRow.role === 'super_admin' || Number(targetRow.vip_level || 0) >= 10) {
        return res.status(403).json({ error: 'Aura Super Admin / VIP 10 members have Anti-Kick protection!' });
      }
    }

    const now = new Date().toISOString();
    if (action === 'promote_admin') {
      db.prepare(
        'INSERT OR IGNORE INTO room_admins (room_id, user_id, granted_by, created_at) VALUES (?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, now);
    } else if (action === 'demote_admin') {
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else if (action === 'ban_chat') {
      db.prepare(
        'INSERT OR REPLACE INTO room_chat_bans (room_id, user_id, banned_by, reason, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, reason || 'Chat muted by Room Owner/Admin', now);
      db.prepare("DELETE FROM room_messages WHERE room_id = ? AND user_id = ? AND type = 'chat'").run(roomId, targetUserId);
      broadcastToRoom?.(roomId, { type: 'user_messages_cleared', roomId, userId: targetUserId });
      notifyUser?.(targetUserId, { type: 'room_chat_banned', roomId, banned: true });
    } else if (action === 'unban_chat') {
      db.prepare('DELETE FROM room_chat_bans WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      notifyUser?.(targetUserId, { type: 'room_chat_banned', roomId, banned: false });
    } else if (action === 'kick_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare("DELETE FROM room_messages WHERE room_id = ? AND user_id = ? AND type = 'chat'").run(roomId, targetUserId);
      db.prepare(
        'INSERT INTO room_kick_history (id, room_id, user_id, kicked_by, action_type, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(`kick_${crypto.randomUUID()}`, roomId, targetUserId, req.user.id, 'kick', reason || 'Kicked from room', now);
      broadcastToRoom?.(roomId, { type: 'user_messages_cleared', roomId, userId: targetUserId });
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: false });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: false });
    } else if (action === 'ban_room') {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare("DELETE FROM room_messages WHERE room_id = ? AND user_id = ? AND type = 'chat'").run(roomId, targetUserId);
      db.prepare(
        'INSERT OR REPLACE INTO room_bans (room_id, user_id, banned_by, reason, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(roomId, targetUserId, req.user.id, reason || 'Removed by Host/Admin', now);
      db.prepare(
        'INSERT INTO room_kick_history (id, room_id, user_id, kicked_by, action_type, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(`ban_${crypto.randomUUID()}`, roomId, targetUserId, req.user.id, 'ban', reason || 'Banned permanently from room', now);
      broadcastToRoom?.(roomId, { type: 'user_messages_cleared', roomId, userId: targetUserId });
      broadcastToRoom?.(roomId, { type: 'kicked_from_room', roomId, targetUserId, banned: true });
      notifyUser?.(targetUserId, { type: 'kicked_from_room', roomId, banned: true });
    } else if (action === 'unban_room') {
      db.prepare('DELETE FROM room_bans WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
      db.prepare('DELETE FROM room_chat_bans WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    } else {
      return res.status(400).json({ error: 'Invalid moderation action' });
    }

    const seats = ensureAndFetchSeats(db, roomId, room.mic_mode || 8);
    const modLists = getRoomModerationLists(db, roomId);
    broadcastToRoom?.(roomId, { type: 'seats_updated', roomId, seats, roomAdmins: modLists.roomAdmins });
    broadcastToRoom?.(roomId, { type: 'room_moderation_updated', roomId, ...modLists });
    res.json({ ok: true, seats, ...modLists });
  });

  // Drop a Lucky Bag in Room (Unlocks at Room Level 3)
  router.post('/:roomId/lucky-bag', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const totalCoins = Math.max(50000, Math.min(50000000, Math.floor(Number(req.body?.totalCoins || 100000))));
    const totalSlots = Math.max(2, Math.min(20, Math.floor(Number(req.body?.totalSlots || 5))));
    const message = String(req.body?.message || 'sent you a lucky bag').trim().slice(0, 80);

    const room = db.prepare('SELECT id, title FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const roomLevel = req.user.role === 'super_admin' ? 5 : recomputeRoomLevel(db, roomId);
    if (roomLevel < 3) {
      return res.status(403).json({
        error: `Lucky Bags unlock at Room Level 3 (2,500+ Room Heat)! Current Room Level: Lv.${roomLevel}`,
      });
    }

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

  // Audience PK Vote (Left vs Right) during active Video/Team PK
  router.post('/:roomId/pk-vote', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const side = req.body?.side === 'right' || req.body?.side === 'blue' ? 'right' : 'left';
    if (!castPkVote) {
      return res.status(503).json({ error: 'Real-time PK voting engine unavailable' });
    }
    try {
      const pk = castPkVote(roomId, req.user, side);
      res.json({ ok: true, side, roomPk: pk });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Join or leave Right Challenger slot for 1v1 Video PK
  router.post('/:roomId/pk-challenger', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const action = req.body?.action === 'leave' ? 'leave' : 'join';
    if (!setRoomPkChallenger) {
      return res.status(503).json({ error: '1v1 PK challenger engine unavailable' });
    }
    try {
      const out = setRoomPkChallenger(roomId, req.user, action);
      res.json({ ok: true, roomPk: out.pk, seats: out.seats });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Real-time Heart Tap Likes on Room / Live Video Stream
  router.post('/:roomId/like', requireAuth, (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    db.prepare('UPDATE rooms SET likes_count = COALESCE(likes_count, 0) + 1 WHERE id = ?').run(roomId);
    const updated = db.prepare('SELECT likes_count FROM rooms WHERE id = ?').get(roomId);
    const likesCount = Number(updated?.likes_count || 1);
    broadcastToRoom?.(roomId, {
      type: 'room_liked',
      roomId,
      userId: req.user.id,
      userName: req.user.name,
      likesCount,
    });
    res.json({ ok: true, likesCount });
  });

  return router;
}
