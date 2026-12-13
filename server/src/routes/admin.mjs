import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword } from '../auth.mjs';
import { initiateCashfreePayout } from '../cashfree.mjs';
import { adjustBalance, generateUid, runInTransaction } from '../db.mjs';

const reviewKycSchema = z.object({
  status: z.enum(['verified', 'unverified']),
  reason: z.string().trim().max(200).optional().default(''),
});

const reviewPayoutSchema = z.object({
  status: z.enum(['SUCCESS', 'FAILED']),
});

const broadcastNoticeSchema = z.object({
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(5).max(400),
});

const banUserSchema = z.object({
  banned: z.boolean(),
  reason: z.string().trim().max(200).optional().default(''),
});

const adjustBalanceSchema = z.object({
  currency: z.enum(['COIN', 'DIAMOND']).optional().default('COIN'),
  delta: z
    .number()
    .int()
    .min(-1000000)
    .max(1000000)
    .refine((n) => n !== 0, 'Amount must be non-zero'),
  note: z.string().trim().max(150).optional().default('Admin balance adjustment'),
});

const permissionsSchema = z.object({
  canChat: z.boolean().optional(),
  canSpeak: z.boolean().optional(),
  canGift: z.boolean().optional(),
  canCreateRoom: z.boolean().optional(),
});

const roleChangeSchema = z.object({
  role: z.enum(['user', 'admin']),
});

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(30),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8).max(16),
  password: z.string().min(6).max(100),
});

const adminWithdrawSchema = z.object({
  amountInr: z.number().min(10).max(500000),
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'Invalid UPI ID (e.g. owner@okicici)'),
});

function getPlatformRevenueSummary(db) {
  const grossPaidInr = db
    .prepare("SELECT COALESCE(SUM(amount_inr), 0) AS total FROM wallet_orders WHERE status = 'PAID'")
    .get().total;
  const totalCommissionInr = db
    .prepare(
      "SELECT COALESCE(SUM(amount_inr), 0) AS total FROM platform_ledger WHERE entry_type = 'GIFT_COMMISSION'"
    )
    .get().total;
  const netLedgerInr = db
    .prepare('SELECT COALESCE(SUM(amount_inr), 0) AS total FROM platform_ledger')
    .get().total;
  const withdrawnInr = db
    .prepare(
      "SELECT COALESCE(SUM(amount_inr), 0) AS total FROM admin_payouts WHERE status IN ('PROCESSING', 'SUCCESS')"
    )
    .get().total;

  return {
    grossPaidInr: Number(grossPaidInr.toFixed(2)),
    totalCommissionInr: Number(totalCommissionInr.toFixed(2)),
    withdrawnInr: Number(withdrawnInr.toFixed(2)),
    availableInr: Math.max(0, Number(netLedgerInr.toFixed(2))),
  };
}

/**
 * Creates role-protected Admin & Super-Admin control panel APIs.
 */
export function createAdminRouter({ db, config, requireAuth, requireAdmin, requireSuperAdmin }) {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get('/overview', (_req, res) => {
    const totalUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'user'").get().cnt;
    const adminCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role IN ('admin', 'super_admin')")
      .get().cnt;
    const bannedCount = db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_banned = 1').get().cnt;
    const totalRooms = db.prepare('SELECT COUNT(*) AS cnt FROM rooms').get().cnt;
    const totalPosts = db.prepare('SELECT COUNT(*) AS cnt FROM posts').get().cnt;
    const pendingKyc = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE kyc_status IN ('pending', 'unverified') AND kyc_pan != ''")
      .get().cnt;
    const pendingPayouts = db
      .prepare("SELECT COUNT(*) AS cnt FROM payout_requests WHERE status = 'PROCESSING'")
      .get().cnt;
    const revenue = getPlatformRevenueSummary(db);

    res.json({
      stats: {
        totalUsers,
        adminCount,
        bannedCount,
        totalRooms,
        totalPosts,
        pendingKyc,
        pendingPayouts,
        paidInr: revenue.grossPaidInr,
        commissionInr: revenue.totalCommissionInr,
        availablePlatformInr: revenue.availableInr,
      },
    });
  });

  router.get('/users', (_req, res) => {
    const users = db
      .prepare(
        `SELECT id, uid, role, is_banned, can_chat, can_speak, can_gift, can_create_room,
                name, email, phone, avatar_url, coin_balance, diamond_balance, gem_balance,
                vip_level, user_level, kyc_status, kyc_pan, kyc_upi_id, created_at
         FROM users
         ORDER BY CASE role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, created_at DESC
         LIMIT 150`
      )
      .all();
    res.json({ users });
  });

  router.patch('/users/:userId/permissions', (req, res) => {
    const parsed = permissionsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { userId } = req.params;
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'super_admin') {
      return res.status(400).json({ error: 'Cannot restrict Super Admin permissions' });
    }

    const nextChat = parsed.data.canChat ?? Boolean(target.can_chat);
    const nextSpeak = parsed.data.canSpeak ?? Boolean(target.can_speak);
    const nextGift = parsed.data.canGift ?? Boolean(target.can_gift);
    const nextCreate = parsed.data.canCreateRoom ?? Boolean(target.can_create_room);

    db.prepare(
      `UPDATE users
       SET can_chat = ?, can_speak = ?, can_gift = ?, can_create_room = ?
       WHERE id = ?`
    ).run(nextChat ? 1 : 0, nextSpeak ? 1 : 0, nextGift ? 1 : 0, nextCreate ? 1 : 0, userId);

    if (!nextSpeak) {
      db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id = ?').run(userId);
    }

    res.json({
      ok: true,
      userId,
      permissions: {
        canChat: nextChat,
        canSpeak: nextSpeak,
        canGift: nextGift,
        canCreateRoom: nextCreate,
      },
    });
  });

  router.post('/users/:userId/ban', (req, res) => {
    const parsed = banUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { userId } = req.params;
    const target = db.prepare('SELECT id, role, name FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'super_admin' || (target.role === 'admin' && req.user.role !== 'super_admin')) {
      return res.status(403).json({ error: 'Cannot ban this admin account' });
    }

    const { banned, reason } = parsed.data;
    const now = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare('UPDATE users SET is_banned = ? WHERE id = ?').run(banned ? 1 : 0, userId);
      if (banned) {
        db.prepare('UPDATE room_seats SET user_id = NULL, is_muted = 0 WHERE user_id = ?').run(userId);
      }
      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
         VALUES (?, ?, ?, ?, 'notice', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        userId,
        banned ? 'Account Suspended' : 'Account Restored',
        banned
          ? `Your account was permanently suspended by Admin.${reason ? ` Reason: ${reason}` : ''}`
          : 'Your account has been restored by Admin.',
        now
      );
    });

    res.json({ ok: true, userId, isBanned: banned });
  });

  router.delete('/users/:userId', requireSuperAdmin, (req, res) => {
    const { userId } = req.params;
    const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'super_admin') {
      return res.status(400).json({ error: 'Cannot delete Super Admin' });
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    res.json({ ok: true, deletedUserId: userId });
  });

  router.post('/users/:userId/coins', (req, res) => {
    const parsed = adjustBalanceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { userId } = req.params;
    const target = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const { currency, delta, note } = parsed.data;
    const refId = `adm_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    try {
      const nextBalance = runInTransaction(db, () => {
        const bal = adjustBalance(db, {
          userId,
          currency,
          delta,
          txType: 'ADMIN_ADJUSTMENT',
          referenceId: refId,
          note: `${note} (by ${req.user.name})`,
        });

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          userId,
          'Admin Wallet Adjustment',
          `Admin ${delta > 0 ? 'added' : 'deducted'} ${Math.abs(delta)} ${currency} (${note}).`,
          now
        );

        return bal;
      });
      res.json({
        ok: true,
        userId,
        currency,
        coinBalance: currency === 'COIN' ? nextBalance : undefined,
        diamondBalance: currency === 'DIAMOND' ? nextBalance : undefined,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Multi-Admin: Promote/Demote & Create New Admin (Super Admin only)
  router.post('/users/:userId/role', requireSuperAdmin, (req, res) => {
    const parsed = roleChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { userId } = req.params;
    const target = db.prepare('SELECT id, role, name FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'super_admin') {
      return res.status(400).json({ error: 'Cannot change Super Admin role' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(parsed.data.role, userId);
    res.json({ ok: true, userId, role: parsed.data.role });
  });

  router.post('/admins', requireSuperAdmin, (req, res) => {
    const parsed = createAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { name, email, phone, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (exists) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const id = `usr_adm_${crypto.randomUUID().slice(0, 8)}`;
    const uid = generateUid(db);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (
        id, uid, role, name, email, phone, password_hash, avatar_url, country_code,
        gender, age, bio, coin_balance, diamond_balance, gem_balance,
        charm_score, vip_level, user_level, xp, kyc_status, invite_code, created_at
      ) VALUES (?, ?, 'admin', ?, ?, ?, ?, '🛡️', 'IN', 'other', 25, 'Co-Admin & Moderator', 0, 0, 0, 0, 5, 10, 5000, 'verified', ?, ?)`
    ).run(id, uid, name, normalizedEmail, phone, hashPassword(password), `ADM${uid.slice(-5)}`, now);

    const created = db
      .prepare('SELECT id, uid, role, name, email, phone, created_at FROM users WHERE id = ?')
      .get(id);
    res.status(201).json({ admin: created });
  });

  // Platform Commission Revenue & Admin Withdrawal (Super Admin only)
  router.get('/revenue', (_req, res) => {
    const summary = getPlatformRevenueSummary(db);
    const ledger = db
      .prepare('SELECT * FROM platform_ledger ORDER BY created_at DESC LIMIT 40')
      .all();
    const payouts = db
      .prepare(
        `SELECT ap.*, u.name AS admin_name
         FROM admin_payouts ap JOIN users u ON u.id = ap.admin_user_id
         ORDER BY ap.created_at DESC LIMIT 30`
      )
      .all();
    res.json({ summary, ledger, payouts });
  });

  router.post('/revenue/withdraw', requireSuperAdmin, async (req, res) => {
    const parsed = adminWithdrawSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { amountInr, upiId } = parsed.data;
    const roundedInr = Number(amountInr.toFixed(2));
    const transferId = `ADM_PAY_${Date.now()}_${crypto.randomInt(1000, 9999)}`;
    const now = new Date().toISOString();

    try {
      runInTransaction(db, () => {
        const { availableInr } = getPlatformRevenueSummary(db);
        if (roundedInr > availableInr) {
          const err = new Error(`Insufficient platform revenue (Available: ₹${availableInr})`);
          err.statusCode = 400;
          throw err;
        }
        db.prepare(
          `INSERT INTO platform_ledger (id, entry_type, coins_amount, amount_inr, reference_id, actor_user_id, note, created_at)
           VALUES (?, 'ADMIN_PAYOUT', 0, ?, ?, ?, ?, ?)`
        ).run(
          `pl_${crypto.randomUUID()}`,
          -roundedInr,
          transferId,
          req.user.id,
          `Platform profit withdrawal ₹${roundedInr} to ${upiId}`,
          now
        );
        db.prepare(
          `INSERT INTO admin_payouts (id, transfer_id, admin_user_id, amount_inr, upi_id, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'PROCESSING', ?, ?)`
        ).run(`ap_${crypto.randomUUID()}`, transferId, req.user.id, roundedInr, upiId, now, now);
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    try {
      const cfTransfer = await initiateCashfreePayout({
        transferId,
        amountInr: roundedInr,
        upiId,
        user: req.user,
        config,
      });
      db.prepare(
        'UPDATE admin_payouts SET cf_transfer_id = ?, status = ?, updated_at = ? WHERE transfer_id = ?'
      ).run(cfTransfer.cfTransferId, cfTransfer.status, new Date().toISOString(), transferId);

      const payout = db.prepare('SELECT * FROM admin_payouts WHERE transfer_id = ?').get(transferId);
      return res.status(201).json({
        payout,
        summary: getPlatformRevenueSummary(db),
        mode: cfTransfer.mode,
      });
    } catch (err) {
      runInTransaction(db, () => {
        db.prepare(
          `INSERT INTO platform_ledger (id, entry_type, coins_amount, amount_inr, reference_id, actor_user_id, note, created_at)
           VALUES (?, 'ADMIN_PAYOUT_REFUND', 0, ?, ?, ?, ?, ?)`
        ).run(
          `pl_${crypto.randomUUID()}`,
          roundedInr,
          transferId,
          req.user.id,
          `Refund failed admin payout ${transferId}`,
          new Date().toISOString()
        );
        db.prepare("UPDATE admin_payouts SET status = 'FAILED', updated_at = ? WHERE transfer_id = ?").run(
          new Date().toISOString(),
          transferId
        );
      });
      return res.status(err.statusCode || 502).json({ error: err.message });
    }
  });

  router.post('/kyc/:userId', (req, res) => {
    const parsed = reviewKycSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { userId } = req.params;
    const target = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const { status, reason } = parsed.data;
    const now = new Date().toISOString();

    runInTransaction(db, () => {
      db.prepare('UPDATE users SET kyc_status = ? WHERE id = ?').run(status, userId);
      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
         VALUES (?, ?, ?, ?, 'notice', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        userId,
        status === 'verified' ? 'KYC Approved' : 'KYC Review Update',
        status === 'verified'
          ? 'Your Creator KYC has been approved by Admin. Cashfree UPI payouts are now enabled.'
          : `Your KYC requires resubmission.${reason ? ` Note: ${reason}` : ''}`,
        now
      );
    });

    res.json({ ok: true, userId, kycStatus: status });
  });

  router.get('/payouts', (_req, res) => {
    const payouts = db
      .prepare(
        `SELECT p.*, u.name AS user_name, u.uid AS user_uid
         FROM payout_requests p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.created_at DESC
         LIMIT 60`
      )
      .all();
    res.json({ payouts });
  });

  router.post('/payouts/:payoutId', (req, res) => {
    const parsed = reviewPayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const { payoutId } = req.params;
    const { status } = parsed.data;
    const now = new Date().toISOString();

    try {
      const updated = runInTransaction(db, () => {
        const payout = db.prepare('SELECT * FROM payout_requests WHERE id = ?').get(payoutId);
        if (!payout) {
          const err = new Error('Payout request not found');
          err.statusCode = 404;
          throw err;
        }
        if (payout.status !== 'PROCESSING') {
          const err = new Error(`Payout already finalized (${payout.status})`);
          err.statusCode = 400;
          throw err;
        }

        db.prepare('UPDATE payout_requests SET status = ?, updated_at = ? WHERE id = ?').run(
          status,
          now,
          payoutId
        );

        if (status === 'FAILED') {
          adjustBalance(db, {
            userId: payout.user_id,
            currency: 'DIAMOND',
            delta: payout.diamonds_debited,
            txType: 'PAYOUT_REFUND',
            referenceId: payout.transfer_id,
            note: `Admin rejected/refunded payout ${payout.transfer_id}`,
          });
        }

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          payout.user_id,
          status === 'SUCCESS' ? 'Creator Payout Completed' : 'Creator Payout Refunded',
          status === 'SUCCESS'
            ? `₹${payout.amount_inr} payout (${payout.transfer_id}) marked completed to ${payout.upi_id}.`
            : `Payout ${payout.transfer_id} could not be processed; ${payout.diamonds_debited} Diamonds refunded.`,
          now
        );

        return db.prepare('SELECT * FROM payout_requests WHERE id = ?').get(payoutId);
      });

      res.json({ payout: updated });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.get('/orders', (_req, res) => {
    const orders = db
      .prepare(
        `SELECT o.*, u.name AS user_name, u.uid AS user_uid
         FROM wallet_orders o
         JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC
         LIMIT 60`
      )
      .all();
    res.json({ orders });
  });

  router.post('/notices', (req, res) => {
    const parsed = broadcastNoticeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const id = `ntc_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
       VALUES (?, NULL, ?, ?, 'notice', 0, ?)`
    ).run(id, parsed.data.title, parsed.data.body, now);

    res.status(201).json({
      notice: { id, title: parsed.data.title, body: parsed.data.body, created_at: now },
    });
  });

  router.post('/rooms/:roomId/feature', (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT id, is_featured FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const nextFeatured = room.is_featured ? 0 : 1;
    db.prepare('UPDATE rooms SET is_featured = ? WHERE id = ?').run(nextFeatured, roomId);
    res.json({ ok: true, roomId, isFeatured: Boolean(nextFeatured) });
  });

  router.delete('/rooms/:roomId', (req, res) => {
    const { roomId } = req.params;
    const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
    res.json({ ok: true, deletedRoomId: roomId });
  });

  return router;
}
