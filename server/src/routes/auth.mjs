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
} from '../auth.mjs';
import { generateUid, runInTransaction, adjustBalance } from '../db.mjs';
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
    res.status(201).json({ token, user: sanitizeUser(user, true) });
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
    res.json({ token, user: sanitizeUser(user, true) });
  });

  router.get('/me', requireAuth, (req, res) => {
    const followCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_id = ?')
      .get(req.user.id).cnt;
    const fansCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE following_id = ?')
      .get(req.user.id).cnt;

    res.json({
      user: {
        ...sanitizeUser(req.user, true),
        followCount,
        fansCount,
      },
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
      res.json({ user: sanitizeUser(updated, true), avatarUrl: avatarPath });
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
    res.json({ user: sanitizeUser(updated, true) });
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
      user: sanitizeUser(updated, true),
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
