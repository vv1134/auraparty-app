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
import { saveMediaDataUrl } from '../mediaStore.mjs';
import { getUserRelationships } from './relationships.mjs';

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
      welcomeCoinsClaimed: Boolean(user.welcome_coins_claimed),
      funCoins: user.fun_coins || 0,
      funCoinsClaimed: Boolean(user.fun_coins_claimed),
      activeMinutes: user.active_minutes || 0,
      diamondBalance: user.diamond_balance,
      gemBalance: user.gem_balance,
      charmScore: user.charm_score,
      vipLevel: user.vip_level,
      vipPoints: user.vip_points || 0,
      vipHideProfile: Boolean(user.vip_hide_profile),
      vipStealthMode: Boolean(user.vip_stealth_mode),
      preferredLanguage: user.preferred_language || 'en',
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
  recoveryBlob: z.string().optional().default(''),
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
  imageDataUrl: z.string().min(20).max(3_500_000).optional(),
  presetUrl: z.string().max(240).optional(),
});

const coverSchema = z.object({
  imageDataUrl: z.string().max(3_500_000).optional(),
  presetUrl: z.string().max(240).optional(),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(30).optional(),
  bio: z.string().trim().max(180).optional(),
});

function saveAvatarDataUrl(db, dataUrl, userId, uploadsDir) {
  return saveMediaDataUrl({
    db,
    uploadsDir,
    dataUrl,
    prefix: 'avatar',
    suffix: userId,
    errorLabel: 'Profile photo',
  });
}

/**
 * Re-inserts a verified encrypted account snapshot into SQLite after ephemeral container restart.
 */
function restoreUserFromSnap(db, snap) {
  const now = new Date().toISOString();
  return runInTransaction(db, () => {
    const uidCandidate = db.prepare('SELECT 1 FROM users WHERE uid = ?').get(snap.uid)
      ? generateUid(db)
      : snap.uid;
    const inviteCandidate = db.prepare('SELECT 1 FROM users WHERE invite_code = ?').get(snap.inviteCode)
      ? `AP${uidCandidate.slice(-6)}`
      : snap.inviteCode || `AP${uidCandidate.slice(-6)}`;

    db.prepare(
      `INSERT INTO users (
        id, uid, role, name, email, phone, password_hash, avatar_url, cover_url, country_code,
        gender, age, bio, coin_balance, welcome_coins_claimed, fun_coins, fun_coins_claimed, active_minutes,
        diamond_balance, gem_balance, charm_score, vip_level, vip_points, vip_hide_profile, vip_stealth_mode, preferred_language, user_level, xp,
        kyc_status, kyc_upi_id, invite_code, last_checkin_date, checkin_streak,
        custom_uid, equipped_frame, equipped_enter_effect, equipped_chat_bubble,
        equipped_mic_wave, equipped_chat_card, equipped_theme, equipped_badge,
        agency_id, host_points, noble_tier, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      snap.id,
      uidCandidate,
      snap.role || 'user',
      snap.name,
      snap.email.toLowerCase(),
      snap.phone || '+910000000000',
      snap.passwordHash,
      snap.avatarUrl || '👑',
      snap.coverUrl || '',
      snap.countryCode || 'IN',
      snap.gender || 'other',
      Number(snap.age || 22),
      snap.bio || '',
      Number(snap.coinBalance || 0),
      snap.welcomeCoinsClaimed ? 1 : 0,
      Number(snap.funCoins || 0),
      snap.funCoinsClaimed ? 1 : 0,
      Number(snap.activeMinutes || 0),
      Number(snap.diamondBalance || 0),
      Number(snap.gemBalance || 0),
      Number(snap.charmScore || 0),
      Number(snap.vipLevel || 0),
      Number(snap.vipPoints || 0),
      snap.vipHideProfile ? 1 : 0,
      snap.vipStealthMode ? 1 : 0,
      snap.preferredLanguage || 'en',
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

/**
 * Creates authentication, profile, avatar upload, follow, and creator KYC routes.
 */
export function createAuthRouter({ db, config, requireAuth, uploadsDir, verifyGoogleToken }) {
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
        avatarValue = saveAvatarDataUrl(db, avatarDataUrl, userId, uploadsDir);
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
          gender, age, bio, coin_balance, welcome_coins_claimed, diamond_balance, gem_balance,
          charm_score, vip_level, user_level, xp, kyc_status, invite_code, invited_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, ?, 1, 0, 50, 0, 0, 1, 0, 'unverified', ?, ?, ?)`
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
        'New on AuraParty! Ready for voice chat & games.',
        ECONOMY.WELCOME_FREE_COINS,
        ownInviteCode,
        inviterId,
        now
      );

      // Welcome 1,000,000 Real Coins + entertainment Gems + optional inviter reward
      db.prepare(
        `INSERT INTO ledger_entries (id, user_id, currency, delta, balance_after, tx_type, reference_id, note, created_at)
         VALUES (?, ?, 'COIN', ?, ?, 'WELCOME_FREE_COINS', ?, 'Welcome Free Real Coins Bonus', ?)`
      ).run(`led_coin_${crypto.randomUUID()}`, userId, ECONOMY.WELCOME_FREE_COINS, ECONOMY.WELCOME_FREE_COINS, userId, now);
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
    const normalizedEmail = parsed.data.email.toLowerCase();
    let user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(normalizedEmail);

    if (!user && parsed.data.recoveryBlob) {
      const snap = unsealAccountBackup(parsed.data.recoveryBlob, config.jwtSecret);
      if (snap && snap.email && snap.email.toLowerCase() === normalizedEmail && snap.passwordHash) {
        if (verifyPassword(parsed.data.password, snap.passwordHash)) {
          user = restoreUserFromSnap(db, snap);
        }
      }
    }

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

  // Google / Gmail OAuth Sign-In (verifies ID Token via Google tokeninfo or custom test verifier)
  router.post('/google', async (req, res) => {
    const idToken = String(req.body?.credential || req.body?.idToken || '').trim();
    if (!idToken) {
      return res.status(400).json({ error: 'Google ID token (credential) is required' });
    }

    let tokenInfo;
    try {
      if (verifyGoogleToken) {
        tokenInfo = await verifyGoogleToken(idToken);
      } else {
        const resp = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
        );
        if (!resp.ok) {
          return res.status(401).json({ error: 'Invalid Google credential' });
        }
        tokenInfo = await resp.json();
      }
    } catch {
      return res.status(401).json({ error: 'Could not verify Google account' });
    }

    const email = String(tokenInfo?.email || '').trim().toLowerCase();
    const googleSub = String(tokenInfo?.sub || '').trim();
    const verified = tokenInfo?.email_verified === true || tokenInfo?.email_verified === 'true';
    if (!email || !verified || !googleSub) {
      return res.status(401).json({ error: 'Verified Gmail account is required' });
    }
    if (config.googleClientId && tokenInfo?.aud && tokenInfo.aud !== config.googleClientId) {
      return res.status(401).json({ error: 'Google Client ID mismatch' });
    }

    let user = db
      .prepare('SELECT * FROM users WHERE google_sub = ? OR email = ?')
      .get(googleSub, email);

    if (user) {
      if (user.is_banned) {
        return res.status(403).json({ error: 'Account is suspended by Admin' });
      }
      if (!user.google_sub) {
        db.prepare('UPDATE users SET google_sub = ? WHERE id = ?').run(googleSub, user.id);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      }
    } else {
      const userId = `usr_${crypto.randomUUID()}`;
      const uid = generateUid(db);
      const ownInviteCode = `AP${uid.slice(-6)}`;
      const now = new Date().toISOString();
      const displayName = String(tokenInfo?.name || email.split('@')[0] || 'Aura Member').slice(0, 30);
      const avatarVal = tokenInfo?.picture && String(tokenInfo.picture).startsWith('http')
        ? String(tokenInfo.picture)
        : '👑';

      user = runInTransaction(db, () => {
        db.prepare(
          `INSERT INTO users (
            id, uid, name, email, phone, password_hash, avatar_url, country_code,
            gender, age, bio, coin_balance, welcome_coins_claimed, diamond_balance, gem_balance,
            charm_score, vip_level, user_level, xp, kyc_status, invite_code, invited_by, google_sub, created_at
          ) VALUES (?, ?, ?, ?, '+910000000000', ?, ?, 'IN', 'other', 22, 'Joined via Google • Ready for AuraParty!', ?, 1, 0, 50, 0, 0, 1, 0, 'unverified', ?, '', ?, ?)`
        ).run(
          userId,
          uid,
          displayName,
          email,
          hashPassword(crypto.randomBytes(24).toString('hex')),
          avatarVal,
          ECONOMY.WELCOME_FREE_COINS,
          ownInviteCode,
          googleSub,
          now
        );

        db.prepare(
          `INSERT INTO ledger_entries (id, user_id, currency, delta, balance_after, tx_type, reference_id, note, created_at)
           VALUES (?, ?, 'COIN', ?, ?, 'WELCOME_FREE_COINS', ?, 'Welcome Free Real Coins Bonus', ?)`
        ).run(`led_coin_${crypto.randomUUID()}`, userId, ECONOMY.WELCOME_FREE_COINS, ECONOMY.WELCOME_FREE_COINS, userId, now);
        db.prepare(
          `INSERT INTO ledger_entries (id, user_id, currency, delta, balance_after, tx_type, reference_id, note, created_at)
           VALUES (?, ?, 'GEM', 50, 50, 'WELCOME_BONUS', ?, 'Welcome free entertainment Gems', ?)`
        ).run(`led_${crypto.randomUUID()}`, userId, userId, now);

        return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      });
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
      user = restoreUserFromSnap(db, snap);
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
    const parsed = avatarSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid image payload' });
    }
    const ALLOWED_AVATAR_PRESETS = new Set([
      '/assets/avatars/avatar_prince.jpg',
      '/assets/avatars/avatar_empress.jpg',
      '/assets/avatars/avatar_overlord.jpg',
      '/assets/avatars/avatar_cyber_dj.jpg',
    ]);
    try {
      let avatarPath = '';
      if (typeof parsed.data.presetUrl === 'string' && ALLOWED_AVATAR_PRESETS.has(parsed.data.presetUrl)) {
        avatarPath = parsed.data.presetUrl;
      } else if (parsed.data.imageDataUrl) {
        avatarPath = saveAvatarDataUrl(
          db,
          parsed.data.imageDataUrl,
          req.user.id,
          uploadsDir
        );
      } else {
        return res.status(400).json({ error: 'Provide an avatar image or preset' });
      }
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

  router.post('/cover', requireAuth, (req, res) => {
    const parsed = coverSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cover art payload' });
    }
    const ALLOWED_PRESETS = new Set([
      '',
      '/assets/art/cover_cyber_rooftop.jpg',
      '/assets/art/cover_emerald_penthouse.jpg',
      '/assets/art/cover_cosmic_aurora.jpg',
      '/assets/art/cover_rose_villa.jpg',
    ]);
    if (req.user.role === 'super_admin') {
      ALLOWED_PRESETS.add('/assets/art/cover_super_admin_sovereign.jpg');
    }
    try {
      let nextCover = '';
      if (typeof parsed.data.presetUrl === 'string') {
        if (!ALLOWED_PRESETS.has(parsed.data.presetUrl)) {
          return res.status(400).json({ error: 'Invalid cover preset selected' });
        }
        nextCover = parsed.data.presetUrl;
      } else if (parsed.data.imageDataUrl) {
        nextCover = saveMediaDataUrl({
          db,
          uploadsDir,
          dataUrl: parsed.data.imageDataUrl,
          prefix: 'cover',
          suffix: req.user.id,
          errorLabel: 'Profile cover art',
        });
      } else {
        return res.status(400).json({ error: 'Provide an image upload or preset cover' });
      }
      db.prepare('UPDATE users SET cover_url = ? WHERE id = ?').run(nextCover, req.user.id);
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      res.json({ user: sanitizeUser(updated, true, getUserBadges(db, req.user.id)), coverUrl: nextCover });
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

  // Global UID & Name Search for both Users and Live Rooms
  router.get('/search', requireAuth, (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ users: [], rooms: [] });
    }
    const likeQ = `%${q}%`;
    const users = db
      .prepare(
        `SELECT id, uid, custom_uid, role, name, avatar_url, bio, vip_level, user_level, charm_score,
                equipped_frame, equipped_badge, agency_id
         FROM users
         WHERE is_banned = 0 AND (uid = ? OR custom_uid = ? OR uid LIKE ? OR custom_uid LIKE ? OR LOWER(name) LIKE LOWER(?))
         ORDER BY CASE WHEN uid = ? OR custom_uid = ? THEN 0 ELSE 1 END, charm_score DESC
         LIMIT 25`
      )
      .all(q, q, likeQ, likeQ, likeQ, q, q)
      .map((u) => ({
        ...u,
        badges: getUserBadges(db, u.id),
      }));

    const rooms = db
      .prepare(
        `SELECT r.*, u.name AS host_name, u.avatar_url AS host_avatar, u.vip_level AS host_vip, u.equipped_badge AS host_badge
         FROM rooms r
         JOIN users u ON u.id = r.host_id
         WHERE r.room_code = ? OR r.room_code LIKE ? OR LOWER(r.title) LIKE LOWER(?)
         ORDER BY CASE WHEN r.room_code = ? THEN 0 ELSE 1 END, r.heat_score DESC
         LIMIT 20`
      )
      .all(q, likeQ, likeQ, q);

    res.json({ users, rooms });
  });

  // Full Public User Profile (UID lookup, Badges, Family, Followers/Following, Gift Wall & Moments)
  router.get('/profile/:targetIdOrUid', requireAuth, (req, res) => {
    const ref = String(req.params.targetIdOrUid || '').trim();
    const target = db
      .prepare('SELECT * FROM users WHERE id = ? OR uid = ? OR custom_uid = ?')
      .get(ref, ref, ref);
    if (!target) {
      return res.status(404).json({ error: 'User profile not found' });
    }

    const badges = getUserBadges(db, target.id);
    const agency = target.agency_id
      ? db
          .prepare('SELECT id, agency_code, name, logo_icon, member_count, max_members FROM agencies WHERE id = ?')
          .get(target.agency_id)
      : null;
    const family = target.family_id
      ? db
          .prepare('SELECT id, family_code, name, crest_icon, level, member_count, max_members FROM families WHERE id = ?')
          .get(target.family_id)
      : null;

    const followers = db
      .prepare(
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level, u.equipped_frame, u.equipped_badge
         FROM follows f JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = ?
         ORDER BY f.created_at DESC LIMIT 40`
      )
      .all(target.id);

    const following = db
      .prepare(
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level, u.equipped_frame, u.equipped_badge
         FROM follows f JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ?
         ORDER BY f.created_at DESC LIMIT 40`
      )
      .all(target.id);

    const followersCount = db.prepare('SELECT COUNT(*) AS cnt FROM follows WHERE following_id = ?').get(target.id).cnt;
    const followingCount = db.prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_id = ?').get(target.id).cnt;
    const isFollowing = Boolean(
      db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(req.user.id, target.id)
    );
    const followsMe = Boolean(
      db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(target.id, req.user.id)
    );

    const giftWall = db
      .prepare(
        `SELECT gift_id, gift_name, SUM(quantity) AS total_qty, SUM(total_coins) AS total_coins
         FROM gift_history
         WHERE recipient_id = ?
         GROUP BY gift_id, gift_name
         ORDER BY total_coins DESC`
      )
      .all(target.id);

    const giftTotals = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total_qty, COALESCE(SUM(total_coins), 0) AS total_coins
         FROM gift_history WHERE recipient_id = ?`
      )
      .get(target.id);

    const sentTotals = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total_qty, COALESCE(SUM(total_coins), 0) AS total_coins
         FROM gift_history WHERE sender_id = ?`
      )
      .get(target.id);

    const sentByViewer = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total_qty, COALESCE(SUM(total_coins), 0) AS total_coins
         FROM gift_history WHERE sender_id = ? AND recipient_id = ?`
      )
      .get(req.user.id, target.id);

    const recentReceived = db
      .prepare(
        `SELECT gh.*, u.name AS sender_name, u.uid AS sender_uid, u.avatar_url AS sender_avatar
         FROM gift_history gh
         JOIN users u ON u.id = gh.sender_id
         WHERE gh.recipient_id = ?
         ORDER BY gh.created_at DESC LIMIT 12`
      )
      .all(target.id);

    const posts = db
      .prepare(
        `SELECT p.*, u.name AS author_name, u.uid AS author_uid, u.avatar_url AS author_avatar,
                u.gender AS author_gender, u.age AS author_age, u.vip_level AS author_vip,
                u.user_level AS author_level, u.equipped_frame AS author_frame, u.equipped_badge AS author_badge,
                EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) AS liked_by_me
         FROM posts p
         JOIN users u ON u.id = p.user_id
         WHERE p.user_id = ?
         ORDER BY p.created_at DESC LIMIT 25`
      )
      .all(req.user.id, target.id);

    const relationships = getUserRelationships(db, target.id);
    const isSelfOrAdmin = req.user.id === target.id || req.user.role === 'super_admin';
    const isBlockedByMe = Boolean(
      db.prepare('SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').get(req.user.id, target.id)
    );
    const hasBlockedMe = Boolean(
      db.prepare('SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').get(target.id, req.user.id)
    );

    if (req.user.id !== target.id && !req.user.vip_stealth_mode) {
      db.prepare(
        `INSERT INTO profile_views (viewer_id, target_id, view_count, last_viewed_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(viewer_id, target_id) DO UPDATE SET
           view_count = view_count + 1,
           last_viewed_at = excluded.last_viewed_at`
      ).run(req.user.id, target.id, new Date().toISOString());
    }
    const profileViewsCount =
      db.prepare('SELECT COALESCE(SUM(view_count), 0) AS cnt FROM profile_views WHERE target_id = ?').get(target.id).cnt || 0;

    const isPrivacyLocked =
      !isSelfOrAdmin &&
      Number(target.vip_level || 0) >= 3 &&
      Boolean(target.vip_hide_profile) &&
      Number(req.user.vip_level || 0) < Number(target.vip_level || 0);

    if (isPrivacyLocked) {
      return res.json({
        privacyProtected: true,
        isBlockedByMe,
        hasBlockedMe,
        profileViewsCount,
        profile: {
          ...sanitizeUser(target, false, badges),
          bio: '🔒 Protected by VIP Profile Shield',
        },
        agency,
        family,
        relationships: [],
        followersCount,
        followingCount,
        isFollowing,
        followsMe,
        followers: [],
        following: [],
        giftSummary: {
          totalReceivedQty: 0,
          totalReceivedCoins: 0,
          totalSentQty: 0,
          totalSentCoins: 0,
          sentByViewerQty: sentByViewer.total_qty,
          sentByViewerCoins: sentByViewer.total_coins,
          giftWall: [],
          recentReceived: [],
        },
        posts: [],
      });
    }

    res.json({
      privacyProtected: false,
      isBlockedByMe,
      hasBlockedMe,
      profileViewsCount,
      profile: {
        ...sanitizeUser(target, target.id === req.user.id, badges),
        diamondBalance: Number(target.diamond_balance || 0),
      },
      agency,
      family,
      relationships: relationships.active,
      followersCount,
      followingCount,
      isFollowing,
      followsMe,
      followers,
      following,
      giftSummary: {
        totalReceivedQty: giftTotals.total_qty,
        totalReceivedCoins: giftTotals.total_coins,
        totalSentQty: sentTotals.total_qty,
        totalSentCoins: sentTotals.total_coins,
        sentByViewerQty: sentByViewer.total_qty,
        sentByViewerCoins: sentByViewer.total_coins,
        giftWall,
        recentReceived,
      },
      posts,
    });
  });

  // VIP 3+ Profile Privacy & App Language Preferences
  router.patch('/privacy', requireAuth, (req, res) => {
    const body = req.body || {};
    const updates = [];
    const params = [];

    if (typeof body.vipHideProfile === 'boolean') {
      if (body.vipHideProfile && Number(req.user.vip_level || 0) < 3 && req.user.role !== 'super_admin') {
        return res.status(403).json({ error: 'VIP 3 or higher required to enable Profile Privacy Shield' });
      }
      updates.push('vip_hide_profile = ?');
      params.push(body.vipHideProfile ? 1 : 0);
    }

    if (typeof body.vipStealthMode === 'boolean') {
      if (body.vipStealthMode && Number(req.user.vip_level || 0) < 3 && req.user.role !== 'super_admin') {
        return res.status(403).json({ error: 'VIP 3 or higher required to enable Stealth Room/Profile Mode' });
      }
      updates.push('vip_stealth_mode = ?');
      params.push(body.vipStealthMode ? 1 : 0);
    }

    if (typeof body.preferredLanguage === 'string' && ['en', 'hi', 'pa'].includes(body.preferredLanguage)) {
      updates.push('preferred_language = ?');
      params.push(body.preferredLanguage);
    }

    if (updates.length > 0) {
      params.push(req.user.id);
      db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updated, true, getUserBadges(db, req.user.id)) });
  });

  // Who Viewed My Profile history
  router.get('/profile-views', requireAuth, (req, res) => {
    const views = db
      .prepare(
        `SELECT pv.viewer_id, pv.view_count, pv.last_viewed_at,
                u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level, u.equipped_frame, u.role
         FROM profile_views pv
         JOIN users u ON u.id = pv.viewer_id
         WHERE pv.target_id = ?
         ORDER BY pv.last_viewed_at DESC
         LIMIT 50`
      )
      .all(req.user.id);
    const totalViews =
      db.prepare('SELECT COALESCE(SUM(view_count), 0) AS cnt FROM profile_views WHERE target_id = ?').get(req.user.id).cnt || 0;
    res.json({ views, totalViews });
  });

  // Blocked Users List & Toggle Block
  router.get('/blocks', requireAuth, (req, res) => {
    const blockedUsers = db
      .prepare(
        `SELECT ub.blocked_id, ub.created_at, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level
         FROM user_blocks ub
         JOIN users u ON u.id = ub.blocked_id
         WHERE ub.blocker_id = ?
         ORDER BY ub.created_at DESC`
      )
      .all(req.user.id);
    res.json({ blockedUsers });
  });

  router.post('/block/:targetId', requireAuth, (req, res) => {
    const targetId = String(req.params.targetId || '').trim();
    if (!targetId || targetId === req.user.id) {
      return res.status(400).json({ error: 'Cannot block your own account' });
    }
    const target = db.prepare('SELECT id, role FROM users WHERE id = ? OR uid = ? OR custom_uid = ?').get(targetId, targetId, targetId);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'Cannot block yourself' });

    const existing = db.prepare('SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').get(req.user.id, target.id);
    const forceState = typeof req.body?.blocked === 'boolean' ? req.body.blocked : null;
    const shouldBlock = forceState !== null ? forceState : !existing;

    if (shouldBlock) {
      db.prepare('INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').run(
        req.user.id,
        target.id,
        new Date().toISOString()
      );
      db.prepare('DELETE FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)').run(
        req.user.id,
        target.id,
        target.id,
        req.user.id
      );
    } else {
      db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(req.user.id, target.id);
    }

    res.json({ blocked: shouldBlock, targetUserId: target.id });
  });

  // Safety Report Endpoint (User, Room, or Moment)
  router.post('/report', requireAuth, (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim().slice(0, 300);
    const targetUserId = String(req.body?.targetUserId || '').trim();
    const targetRoomId = String(req.body?.targetRoomId || '').trim();
    const targetPostId = String(req.body?.targetPostId || '').trim();
    if (reason.length < 2 || reason.length > 80) {
      return res.status(400).json({ error: 'Please select or enter a report reason' });
    }
    if (!targetUserId && !targetRoomId && !targetPostId) {
      return res.status(400).json({ error: 'Specify a user, room, or post to report' });
    }
    const reportId = `rpt_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO reports (id, reporter_id, target_user_id, target_room_id, target_post_id, reason, details, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
    ).run(reportId, req.user.id, targetUserId, targetRoomId, targetPostId, reason, details, new Date().toISOString());

    res.status(201).json({ reported: true, reportId });
  });

  // Play Store Data Safety: Self-service permanent account deletion endpoint
  router.delete('/account', requireAuth, (req, res) => {
    if (req.user.role === 'super_admin') {
      return res.status(400).json({ error: 'Platform Super Admin cannot self-delete via this panel' });
    }
    const uid = req.user.id;
    runInTransaction(db, () => {
      db.prepare('UPDATE room_seats SET user_id = NULL, charm_in_room = 0, is_muted = 0 WHERE user_id = ?').run(uid);
      db.prepare('DELETE FROM notices WHERE user_id = ?').run(uid);
      db.prepare('DELETE FROM room_tasks WHERE user_id = ?').run(uid);
      db.prepare("DELETE FROM multiplayer_tables WHERE host_id = ? AND status = 'waiting'").run(uid);
      db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    });
    res.json({ deleted: true, message: 'Account and associated personal records permanently deleted.' });
  });

  return router;
}
