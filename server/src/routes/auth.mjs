import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  hashPassword,
  verifyPassword,
  signToken,
  sanitizeUser,
  sealAccountBackup,
  unsealAccountBackup,
} from '../auth.mjs';
import { generateUid, getUserBadges, runInTransaction, adjustBalance } from '../db.mjs';

function buildRecoveryBlob(db, user, jwtSecret) {
  const inventory = db
    .prepare('SELECT id, item_id, category, expires_at, created_at FROM user_inventory WHERE user_id = ?')
    .all(user.id);
  const badges = getUserBadges(db, user.id);
  return sealAccountBackup(
    {
      v: 2,
      id: user.id,
      uid: user.uid,
      role: user.role || 'user',
      name: user.name,
      email: user.email,
      phone: user.phone,
      passwordHash: user.password_hash,
      avatarUrl: user.avatar_url,
      countryCode: user.country_code,
      gender: user.gender,
      age: user.age,
      bio: user.bio,
      coinBalance: user.coin_balance,
      funCoins: user.fun_coins || 0,
      funCoinsClaimed: Boolean(user.fun_coins_claimed),
      activeMinutes: user.active_minutes || 0,
      diamondBalance: user.diamond_balance,
      gemBalance: user.gem_balance,
      charmScore: user.charm_score,
      vipLevel: user.vip_level,
      userLevel: user.user_level,
      xp: user.xp,
      kycStatus: user.kyc_status,
      kycUpiId: user.kyc_upi_id || '',
      inviteCode: user.invite_code,
      checkinStreak: user.checkin_streak,
      lastCheckinDate: user.last_checkin_date || '',
      customUid: user.custom_uid || '',
      equippedFrame: user.equipped_frame || '',
      equippedEnterEffect: user.equipped_enter_effect || '',
      equippedChatBubble: user.equipped_chat_bubble || '',
      equippedMicWave: user.equipped_mic_wave || '',
      equippedChatCard: user.equipped_chat_card || '',
      equippedTheme: user.equipped_theme || '',
      equippedBadge: user.equipped_badge || '',
      agencyId: user.agency_id || '',
      hostPoints: user.host_points || 0,
      nobleTier: user.noble_tier || 0,
      createdAt: user.created_at,
      inventory,
      badges,
    },
    jwtSecret
  );
}
import { ECONOMY } from '../config.mjs';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(30),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8).max(16),
  password: z.string().min(6).max(100),
  gender: z.enum(['male', 'female', 'other']).optional().default('other'),
  age: z.number().int().min(18).max(99).optional().default(22),
  inviteCode: z.string().trim().max(20).optional().default(''),
  avatarDataUrl: z.string().max(3_500_000).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  asAdmin: z.boolean().optional().default(false),
});

const kycSchema = z.object({
  panNumber: z
    .string()
    .trim()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i, 'Invalid PAN format (e.g. ABCDE1234F)'),
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'Invalid UPI ID (e.g. name@okicici)'),
  bankAccount: z
    .union([z.literal(''), z.string().trim().min(8).max(20)])
    .optional()
    .default(''),
  ifsc: z.string().trim().max(11).optional().default(''),
});

const avatarSchema = z.object({
  imageDataUrl: z.string().min(20).max(3_500_000),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(30).optional(),
  bio: z.string().trim().max(180).optional(),
});

function saveAvatarDataUrl(dataUrl, userId, uploadsDir) {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) {
    const err = new Error('Please choose a valid PNG, JPG, or WEBP image.');
    err.statusCode = 400;
    throw err;
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 2_500_000) {
    const err = new Error('Profile photo must be under 2.5 MB.');
    err.statusCode = 400;
    throw err;
  }
  fs.mkdirSync(uploadsDir, { recursive: true });
  const filename = `avatar_${userId.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);
  return `/uploads/${filename}`;
}

/**
 * Creates authentication, profile, avatar upload, follow, and creator KYC routes.
 */
export function createAuthRouter({ db, config, requireAuth, uploadsDir }) {
  const router = Router();

  router.post('/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { name, email, phone, password, gender, age, inviteCode, avatarDataUrl } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const userId = `usr_${crypto.randomUUID()}`;
    let avatarValue = gender === 'female' ? '🌟' : '🎧';
    if (avatarDataUrl && uploadsDir) {
      try {
        avatarValue = saveAvatarDataUrl(avatarDataUrl, userId, uploadsDir);
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }

    const uid = generateUid(db);
    const ownInviteCode = `AP${uid.slice(-6)}`;
    const now = new Date().toISOString();

    const user = runInTransaction(db, () => {
      let inviterId = '';
      if (inviteCode) {
        const inviter = db
          .prepare('SELECT id, name FROM users WHERE invite_code = ?')
          .get(inviteCode.toUpperCase());
        if (inviter) {
          inviterId = inviter.id;
        }
      }

      db.prepare(
        `INSERT INTO users (
          id, uid, name, email, phone, password_hash, avatar_url, country_code,
          gender, age, bio, coin_balance, diamond_balance, gem_balance,
          charm_score, vip_level, user_level, xp, kyc_status, invite_code, invited_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, 0, 0, 50, 0, 0, 1, 0, 'unverified', ?, ?, ?)`
      ).run(
        userId,
        uid,
        name,
        normalizedEmail,
        phone,
        hashPassword(password),
        avatarValue,
        gender,
        age,
        'New on AuraParty! Ready for chatrooms & trivia.',
        ownInviteCode,
        inviterId,
        now
      );

      // Welcome entertainment Gems + optional inviter reward
      db.prepare(
        `INSERT INTO ledger_entries (id, user_id, currency, delta, balance_after, tx_type, reference_id, note, created_at)
         VALUES (?, ?, 'GEM', 50, 50, 'WELCOME_BONUS', ?, 'Welcome free entertainment Gems', ?)`
      ).run(`led_${crypto.randomUUID()}`, userId, userId, now);

      if (inviterId) {
        adjustBalance(db, {
          userId: inviterId,
          currency: 'GEM',
          delta: ECONOMY.INVITE_REWARD_GEMS,
          txType: 'INVITE_REWARD',
          referenceId: userId,
          note: `Referral reward for inviting ${name}`,
        });
      }

      return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    });

    const token = signToken(user, config.jwtSecret);
    const recoveryBlob = buildRecoveryBlob(db, user, config.jwtSecret);
    const badges = getUserBadges(db, user.id);
    res.status(201).json({ token, user: sanitizeUser(user, true, badges), recoveryBlob });
  });

  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(parsed.data.email.toLowerCase());

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (user.is_banned) {
      return res.status(403).json({ error: 'Account is suspended by Admin' });
    }
    if (parsed.data.asAdmin && user.role !== 'admin' && user.role !== 'super_admin') {
      return res.status(403).json({ error: 'This account does not have Admin privileges' });
    }

    const token = signToken(user, config.jwtSecret);
    const recoveryBlob = buildRecoveryBlob(db, user, config.jwtSecret);
    const badges = getUserBadges(db, user.id);
    res.json({ token, user: sanitizeUser(user, true, badges), recoveryBlob });
  });

  // Seamless Encrypted Account Restore across ephemeral Render deploys / APK updates
  router.post('/restore-account', (req, res) => {
    const blob = String(req.body?.recoveryBlob || '');
    const snap = unsealAccountBackup(blob, config.jwtSecret);
    if (!snap || !snap.id || !snap.email) {
      return res.status(401).json({ error: 'Invalid or expired account recovery receipt' });
    }

    let user = db
      .prepare('SELECT * FROM users WHERE id = ? OR email = ?')
      .get(snap.id, snap.email.toLowerCase());

    if (!user) {
      const now = new Date().toISOString();
      user = runInTransaction(db, () => {
        const uidCandidate = db.prepare('SELECT 1 FROM users WHERE uid = ?').get(snap.uid)
          ? generateUid(db)
          : snap.uid;
        const inviteCandidate = db.prepare('SELECT 1 FROM users WHERE invite_code = ?').get(snap.inviteCode)
          ? `AP${uidCandidate.slice(-6)}`
          : snap.inviteCode || `AP${uidCandidate.slice(-6)}`;

        db.prepare(
          `INSERT INTO users (
            id, uid, role, name, email, phone, password_hash, avatar_url, country_code,
            gender, age, bio, coin_balance, fun_coins, fun_coins_claimed, active_minutes,
            diamond_balance, gem_balance, charm_score, vip_level, user_level, xp,
            kyc_status, kyc_upi_id, invite_code, last_checkin_date, checkin_streak,
            custom_uid, equipped_frame, equipped_enter_effect, equipped_chat_bubble,
            equipped_mic_wave, equipped_chat_card, equipped_theme, equipped_badge,
            agency_id, host_points, noble_tier, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          snap.id,
          uidCandidate,
          snap.role || 'user',
          snap.name,
          snap.email.toLowerCase(),
          snap.phone || '+910000000000',
          snap.passwordHash,
          snap.avatarUrl || '👑',
          snap.countryCode || 'IN',
          snap.gender || 'other',
          Number(snap.age || 22),
          snap.bio || '',
          Number(snap.coinBalance || 0),
          Number(snap.funCoins || 0),
          snap.funCoinsClaimed ? 1 : 0,
          Number(snap.activeMinutes || 0),
          Number(snap.diamondBalance || 0),
          Number(snap.gemBalance || 0),
          Number(snap.charmScore || 0),
          Number(snap.vipLevel || 0),
          Number(snap.userLevel || 1),
          Number(snap.xp || 0),
          snap.kycStatus || 'unverified',
          snap.kycUpiId || '',
          inviteCandidate,
          snap.lastCheckinDate || '',
          Number(snap.checkinStreak || 0),
          snap.customUid || '',
          snap.equippedFrame || '',
          snap.equippedEnterEffect || '',
          snap.equippedChatBubble || '',
          snap.equippedMicWave || '',
          snap.equippedChatCard || '',
          snap.equippedTheme || '',
          snap.equippedBadge || '',
          snap.agencyId || '',
          Number(snap.hostPoints || 0),
          Number(snap.nobleTier || 0),
          snap.createdAt || now
        );

        if (Array.isArray(snap.inventory)) {
          const insInv = db.prepare(
            'INSERT OR IGNORE INTO user_inventory (id, user_id, item_id, category, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          );
          for (const inv of snap.inventory) {
            if (inv?.item_id && inv?.expires_at > now) {
              insInv.run(inv.id || `inv_${crypto.randomUUID()}`, snap.id, inv.item_id, inv.category || 'frames', inv.expires_at, inv.created_at || now);
            }
          }
        }
        if (Array.isArray(snap.badges)) {
          const insBadge = db.prepare(
            'INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          );
          for (const b of snap.badges) {
            if (b?.badge_id) {
              insBadge.run(`ub_${crypto.randomUUID().slice(0, 8)}`, snap.id, b.badge_id, b.granted_by || 'restore', b.note || '', b.created_at || now);
            }
          }
        }
        return db.prepare('SELECT * FROM users WHERE id = ?').get(snap.id);
      });
    }

    if (user.is_banned) {
      return res.status(403).json({ error: 'Account is suspended by Admin' });
    }
    const token = signToken(user, config.jwtSecret);
    const recoveryBlob = buildRecoveryBlob(db, user, config.jwtSecret);
    const badges = getUserBadges(db, user.id);
    res.json({ token, user: sanitizeUser(user, true, badges), recoveryBlob, restored: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    const followCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_id = ?')
      .get(req.user.id).cnt;
    const fansCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE following_id = ?')
      .get(req.user.id).cnt;
    const recoveryBlob = buildRecoveryBlob(db, req.user, config.jwtSecret);
    const badges = getUserBadges(db, req.user.id);

    res.json({
      user: {
        ...sanitizeUser(req.user, true, badges),
        followCount,
        fansCount,
      },
      recoveryBlob,
    });
  });

  router.post('/avatar', requireAuth, (req, res) => {
    const parsed = avatarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid image payload' });
    }
    try {
      const avatarPath = saveAvatarDataUrl(
        parsed.data.imageDataUrl,
        req.user.id,
        uploadsDir
      );
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(
        avatarPath,
        req.user.id
      );
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      res.json({ user: sanitizeUser(updated, true, getUserBadges(db, req.user.id)), avatarUrl: avatarPath });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.patch('/profile', requireAuth, (req, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const nextName = parsed.data.name ?? req.user.name;
    const nextBio = parsed.data.bio ?? req.user.bio;
    db.prepare('UPDATE users SET name = ?, bio = ? WHERE id = ?').run(
      nextName,
      nextBio,
      req.user.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updated, true, getUserBadges(db, req.user.id)) });
  });

  router.post('/kyc', requireAuth, (req, res) => {
    const parsed = kycSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { panNumber, upiId, bankAccount, ifsc } = parsed.data;
    const nextStatus = config.cashfree.env === 'production' ? 'pending' : 'verified';

    db.prepare(
      `UPDATE users
       SET kyc_pan = ?, kyc_upi_id = ?, kyc_bank_account = ?, kyc_ifsc = ?, kyc_status = ?
       WHERE id = ?`
    ).run(panNumber.toUpperCase(), upiId, bankAccount, ifsc.toUpperCase(), nextStatus, req.user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({
      message:
        nextStatus === 'verified'
          ? 'KYC verified for sandbox payouts.'
          : 'KYC submitted for compliance review.',
      user: sanitizeUser(updated, true, getUserBadges(db, req.user.id)),
    });
  });

  router.post('/follow/:targetUserId', requireAuth, (req, res) => {
    const { targetUserId } = req.params;
    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Cannot follow yourself' });
    }
    const target = db.prepare('SELECT id FROM users WHERE id = ?').get(targetUserId);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }

    const exists = db
      .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
      .get(req.user.id, targetUserId);

    if (exists) {
      db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(
        req.user.id,
        targetUserId
      );
      return res.json({ following: false });
    }

    db.prepare(
      'INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)'
    ).run(req.user.id, targetUserId, new Date().toISOString());
    res.json({ following: true });
  });

  return router;
}
