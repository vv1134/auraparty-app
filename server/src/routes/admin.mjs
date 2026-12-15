import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword } from '../auth.mjs';
import { initiateCashfreePayout } from '../cashfree.mjs';
import { getCloudDbStatus } from '../cloudSync.mjs';
import { BADGE_CATALOG } from '../config.mjs';
import { adjustBalance, generateUid, getUserBadges, runInTransaction } from '../db.mjs';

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
export function createAdminRouter({ db, config, requireAuth, requireAdmin, requireSuperAdmin, aiCast }) {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get('/overview', (_req, res) => {
    const totalUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'user' AND COALESCE(is_bot, 0) = 0").get().cnt;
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
        totalMerchants: db.prepare("SELECT COUNT(DISTINCT user_id) AS cnt FROM user_badges WHERE badge_id = 'merchant'").get().cnt,
        totalSuperMerchants: db.prepare("SELECT COUNT(DISTINCT user_id) AS cnt FROM user_badges WHERE badge_id = 'super_merchant'").get().cnt,
        dbStorage: getCloudDbStatus(),
        pendingKyc,
        pendingPayouts,
        paidInr: revenue.grossPaidInr,
        commissionInr: revenue.totalCommissionInr,
        availablePlatformInr: revenue.availableInr,
        aiCast: aiCast ? aiCast.getStatus() : null,
      },
    });
  });

  router.get('/ai-cast', (_req, res) => {
    if (!aiCast) return res.json({ running: false, botCount: 0, roomCount: 0, bots: [], aiRooms: [] });
    res.json(aiCast.getStatus());
  });

  router.post('/ai-cast', (req, res) => {
    if (!aiCast) return res.status(400).json({ error: 'AI Cast engine unavailable' });
    const action = String(req.body?.action || 'start');
    if (action === 'start') {
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '0')").run();
      return res.json(aiCast.startAiCast());
    }
    if (action === 'reset_coins') {
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '0')").run();
      return res.json(aiCast.startAiCast({ resetBalances: true }));
    }
    if (action === 'spawn_room') {
      aiCast.startAiCast();
      aiCast.spawnAdditionalAiRoom(String(req.body?.title || '').trim().slice(0, 60));
      return res.json(aiCast.getStatus());
    }
    if (action === 'run_tick') {
      aiCast.runAiTick();
      return res.json(aiCast.getStatus());
    }
    if (action === 'stop') {
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '1')").run();
      return res.json(aiCast.stopAiCast({ purge: false }));
    }
    if (action === 'purge') {
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '1')").run();
      return res.json(aiCast.stopAiCast({ purge: true }));
    }
    return res.status(400).json({ error: 'Invalid AI Cast action' });
  });

  router.get('/users', (_req, res) => {
    const users = db
      .prepare(
        `SELECT id, uid, custom_uid, role, is_bot, is_banned, can_chat, can_speak, can_gift, can_create_room,
                name, email, phone, avatar_url, coin_balance, fun_coins, diamond_balance, gem_balance,
                vip_level, user_level, active_minutes, equipped_badge, kyc_status, kyc_pan, kyc_upi_id, created_at
         FROM users
         ORDER BY CASE role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, COALESCE(is_bot, 0) ASC, created_at DESC
         LIMIT 150`
      )
      .all()
      .map((u) => ({
        ...u,
        badges: getUserBadges(db, u.id),
      }));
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

  // Real-time Audit Ledger: tracks every user's Real Coin flows, Merchant sales, Earnings & Withdrawals
  router.get('/ledger', (_req, res) => {
    const entries = db
      .prepare(
        `SELECT l.*, u.name AS user_name, u.uid AS user_uid, u.equipped_badge AS user_badge
         FROM ledger_entries l
         JOIN users u ON u.id = l.user_id
         ORDER BY l.created_at DESC
         LIMIT 150`
      )
      .all();

    const merchantTransfers = db
      .prepare(
        `SELECT mt.*, m.name AS merchant_name, m.uid AS merchant_uid,
                b.name AS buyer_name, b.uid AS buyer_uid
         FROM merchant_transfers mt
         JOIN users m ON m.id = mt.merchant_id
         JOIN users b ON b.id = mt.buyer_id
         ORDER BY mt.created_at DESC
         LIMIT 60`
      )
      .all();

    const totals = {
      circulatingRealCoins: db.prepare("SELECT COALESCE(SUM(coin_balance), 0) AS total FROM users WHERE role = 'user'").get().total,
      circulatingFunCoins: db.prepare("SELECT COALESCE(SUM(fun_coins), 0) AS total FROM users WHERE role = 'user'").get().total,
      pendingCreatorDiamonds: db.prepare("SELECT COALESCE(SUM(diamond_balance), 0) AS total FROM users WHERE role = 'user'").get().total,
      totalMerchantSoldCoins: db.prepare('SELECT COALESCE(SUM(coins_amount), 0) AS total FROM merchant_transfers').get().total,
    };

    res.json({ entries, merchantTransfers, totals });
  });

  // Credit/Deduct Coins by UID or Custom UID (convenient for stocking Official Merchants)
  router.post('/coins-by-uid', (req, res) => {
    const targetUid = String(req.body?.uid || '').trim();
    const parsed = adjustBalanceSchema.safeParse(req.body);
    if (!targetUid || !parsed.success) {
      return res.status(400).json({ error: !targetUid ? 'User UID required' : parsed.error.issues[0].message });
    }
    const target = db.prepare('SELECT * FROM users WHERE uid = ? OR custom_uid = ?').get(targetUid, targetUid);
    if (!target) return res.status(404).json({ error: `User with UID ${targetUid} not found` });

    const { currency, delta, note } = parsed.data;
    const refId = `adm_uid_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    try {
      const nextBalance = runInTransaction(db, () => {
        const bal = adjustBalance(db, {
          userId: target.id,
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
          target.id,
          'Official Admin Coin Credit',
          `Admin ${delta > 0 ? 'credited' : 'deducted'} ${Math.abs(delta).toLocaleString()} ${currency} (${note}).`,
          now
        );
        return bal;
      });
      res.json({ ok: true, userId: target.id, uid: target.uid, name: target.name, currency, nextBalance });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Official Badges Governance: List Applications, Approve/Reject & Direct Grant/Revoke
  router.get('/badges/applications', (_req, res) => {
    const applications = db
      .prepare(
        `SELECT ba.*, u.name AS user_name, u.uid AS user_uid, u.email AS user_email
         FROM badge_applications ba
         JOIN users u ON u.id = ba.user_id
         ORDER BY CASE ba.status WHEN 'pending' THEN 0 ELSE 1 END, ba.created_at DESC
         LIMIT 80`
      )
      .all();
    res.json({ applications, catalog: BADGE_CATALOG });
  });

  router.post('/badges/applications/:appId', (req, res) => {
    const decision = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : '';
    const reviewNote = String(req.body?.reviewNote || '').trim().slice(0, 160);
    if (!decision) return res.status(400).json({ error: 'status must be approved or rejected' });

    const appRow = db.prepare('SELECT * FROM badge_applications WHERE id = ?').get(req.params.appId);
    if (!appRow) return res.status(404).json({ error: 'Application not found' });
    if (appRow.status !== 'pending') return res.status(400).json({ error: 'Application already finalized' });

    const badge = BADGE_CATALOG.find((b) => b.id === appRow.badge_id);
    const now = new Date().toISOString();

    runInTransaction(db, () => {
      db.prepare(
        'UPDATE badge_applications SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?'
      ).run(decision, req.user.id, reviewNote, now, appRow.id);

      if (decision === 'approved') {
        db.prepare(
          `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(`ub_${crypto.randomUUID()}`, appRow.user_id, appRow.badge_id, req.user.id, reviewNote || 'Approved by Admin', now);
        db.prepare(
          "UPDATE users SET equipped_badge = CASE WHEN equipped_badge = '' THEN ? ELSE equipped_badge END WHERE id = ?"
        ).run(appRow.badge_id, appRow.user_id);
      } else if (appRow.coin_fee_paid > 0) {
        adjustBalance(db, {
          userId: appRow.user_id,
          currency: 'COIN',
          delta: appRow.coin_fee_paid,
          txType: 'BADGE_FEE_REFUND',
          referenceId: appRow.id,
          note: `Refund for declined ${badge?.name || appRow.badge_id} badge`,
        });
      }

      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
         VALUES (?, ?, ?, ?, 'notice', ?, '{}', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        appRow.user_id,
        decision === 'approved' ? `🏅 Badge Approved: ${badge?.name || appRow.badge_id}` : 'Badge Application Declined',
        decision === 'approved'
          ? appRow.badge_id === 'merchant' || appRow.badge_id === 'super_merchant'
            ? `Congratulations! You are now an Official ${badge?.name}. Open Badges Center and add your WhatsApp number so buyers can message you directly!`
            : `Congratulations! You now hold the ${badge?.name || appRow.badge_id} official badge.`
          : `Application declined.${appRow.coin_fee_paid > 0 ? ` ${appRow.coin_fee_paid} Real Coins refunded.` : ''}`,
        decision === 'approved' && (appRow.badge_id === 'merchant' || appRow.badge_id === 'super_merchant') ? 'badges' : '',
        now
      );
    });

    res.json({ ok: true, appId: appRow.id, status: decision });
  });

  router.post('/users/:userId/badges', (req, res) => {
    const badgeId = String(req.body?.badgeId || '');
    const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    const note = String(req.body?.note || '').trim().slice(0, 120);
    const badge = BADGE_CATALOG.find((b) => b.id === badgeId);
    if (!badge) return res.status(400).json({ error: 'Unknown badgeId' });
    if (badge.adminOnly && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can grant or revoke Official Staff badges' });
    }
    const target = db.prepare('SELECT id, name FROM users WHERE id = ?').get(req.params.userId);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const now = new Date().toISOString();
    if (action === 'revoke') {
      db.prepare('DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?').run(target.id, badgeId);
      db.prepare("UPDATE users SET equipped_badge = '' WHERE id = ? AND equipped_badge = ?").run(target.id, badgeId);
    } else {
      db.prepare(
        `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(`ub_${crypto.randomUUID()}`, target.id, badgeId, req.user.id, note || `Granted by ${req.user.name}`, now);
      db.prepare("UPDATE users SET equipped_badge = ? WHERE id = ?").run(badgeId, target.id);
      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
         VALUES (?, ?, ?, ?, 'reward', ?, '{}', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        target.id,
        `🏅 Granted Badge: ${badge.name}`,
        badgeId === 'super_merchant' || badgeId === 'merchant'
          ? `${req.user.name} appointed you as ${badge.name}! Open Badges Center and add your WhatsApp number so coin buyers & merchants can contact you.`
          : `Admin ${req.user.name} awarded you the ${badge.name} badge!`,
        badgeId === 'super_merchant' || badgeId === 'merchant' ? 'badges' : '',
        now
      );
    }

    res.json({ ok: true, userId: target.id, badges: getUserBadges(db, target.id) });
  });

  return router;
}
