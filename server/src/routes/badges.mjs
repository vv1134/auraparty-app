import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { BADGE_CATALOG } from '../config.mjs';
import { sanitizeUser } from '../auth.mjs';
import { adjustBalance, getUserBadges, runInTransaction, syncUserVipAndFrames } from '../db.mjs';

const applyBadgeSchema = z.object({
  badgeId: z.string().min(1),
  reason: z.string().trim().max(240).optional().default(''),
});

const merchantSellSchema = z.object({
  buyerUid: z.string().trim().min(3).max(20),
  amountCoins: z.number().int().min(10).max(15_000_000),
  note: z.string().trim().max(120).optional().default('Official Merchant Coin Sale'),
});

const whatsappSchema = z.object({
  whatsappNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{8,16}$/, 'Enter valid WhatsApp number with country code (e.g. +919876543210)'),
});

const lastHeartbeatByUser = new Map();

/**
 * Creates Official Badges, Time-Spent Milestones, Badge Applications & Official Merchant Coin Reselling routes.
 */
export function createBadgesRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const dbOwned = getUserBadges(db, req.user.id);
    const owned =
      req.user.role === 'super_admin'
        ? [
            ...dbOwned,
            ...BADGE_CATALOG.filter(
              (b) => b.id !== 'merchant' && b.id !== 'super_merchant' && !dbOwned.some((o) => o.badge_id === b.id)
            ).map((b) => ({
              badge_id: b.id,
              granted_by: 'system',
              note: 'Aura Super Admin Infinity Unlock',
              created_at: new Date().toISOString(),
            })),
          ]
        : dbOwned;
    const applications = db
      .prepare('SELECT * FROM badge_applications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.user.id);

    const merchants = db
      .prepare(
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_badge, u.whatsapp_number, ub.badge_id AS seller_role, ub.created_at AS merchant_since
         FROM user_badges ub
         JOIN users u ON u.id = ub.user_id
         WHERE ub.badge_id IN ('super_merchant', 'merchant') AND u.is_banned = 0
         ORDER BY CASE WHEN ub.badge_id = 'super_merchant' THEN 0 ELSE 1 END, ub.created_at ASC LIMIT 40`
      )
      .all();

    const transfers = db
      .prepare(
        `SELECT mt.*, m.name AS merchant_name, m.uid AS merchant_uid,
                b.name AS buyer_name, b.uid AS buyer_uid
         FROM merchant_transfers mt
         JOIN users m ON m.id = mt.merchant_id
         JOIN users b ON b.id = mt.buyer_id
         WHERE mt.merchant_id = ? OR mt.buyer_id = ?
         ORDER BY mt.created_at DESC LIMIT 30`
      )
      .all(req.user.id, req.user.id);

    res.json({
      catalog: BADGE_CATALOG,
      ownedBadges: owned,
      applications,
      activeMinutes: req.user.active_minutes || 0,
      equippedBadge: req.user.equipped_badge || '',
      merchants,
      transfers,
    });
  });

  // Tracks user active time in app & auto-unlocks milestone badges (30m / 3h / 10h)
  router.post('/heartbeat', requireAuth, (req, res) => {
    const nowMs = Date.now();
    const lastMs = lastHeartbeatByUser.get(req.user.id) || 0;
    const increment = nowMs - lastMs >= 45_000 ? 1 : 0;
    if (increment > 0) {
      lastHeartbeatByUser.set(req.user.id, nowMs);
    }

    const now = new Date().toISOString();
    const nextMins = (req.user.active_minutes || 0) + increment;
    const newlyUnlocked = [];

    runInTransaction(db, () => {
      if (increment > 0) {
        db.prepare('UPDATE users SET active_minutes = ? WHERE id = ?').run(nextMins, req.user.id);
      }
      for (const b of BADGE_CATALOG) {
        if (b.autoUnlock && nextMins >= (b.minMinutes || 0)) {
          const exists = db
            .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
            .get(req.user.id, b.id);
          if (!exists) {
            db.prepare(
              `INSERT INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
               VALUES (?, ?, ?, 'system', ?, ?)`
            ).run(`ub_${crypto.randomUUID()}`, req.user.id, b.id, `Unlocked after ${b.minMinutes} active mins`, now);
            newlyUnlocked.push(b);
          }
        }
      }
    });

    res.json({
      activeMinutes: nextMins,
      newlyUnlocked,
      badges: getUserBadges(db, req.user.id),
    });
  });

  // Claim any earned time-spent milestone manually (useful for instant sync or testing)
  router.post('/claim-milestone', requireAuth, (req, res) => {
    const badgeId = String(req.body?.badgeId || '');
    const badge = BADGE_CATALOG.find((b) => b.id === badgeId && b.autoUnlock);
    if (!badge) return res.status(404).json({ error: 'Milestone badge not found' });
    const activeMinutes = req.user.active_minutes || 0;
    if (activeMinutes < (badge.minMinutes || 0)) {
      return res.status(400).json({
        error: `Spend at least ${badge.minMinutes} minutes in app (${activeMinutes}/${badge.minMinutes}m complete)`,
      });
    }
    const already = db
      .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .get(req.user.id, badge.id);
    if (already) return res.status(409).json({ error: 'Badge already owned' });

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
       VALUES (?, ?, ?, 'system', 'Milestone claimed', ?)`
    ).run(`ub_${crypto.randomUUID()}`, req.user.id, badge.id, now);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.status(201).json({ badges, user: sanitizeUser(updated, true, badges) });
  });

  // Apply for an Official Badge (Merchant, Official Host, Royal Partner) with Real Coin fee
  router.post('/apply', requireAuth, (req, res) => {
    const parsed = applyBadgeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { badgeId, reason } = parsed.data;
    const badge = BADGE_CATALOG.find((b) => b.id === badgeId && !b.adminOnly && !b.autoUnlock);
    if (!badge) {
      return res.status(400).json({ error: 'This badge can only be granted directly by Super Admin or via milestones' });
    }

    const owned = db
      .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .get(req.user.id, badgeId);
    if (owned) return res.status(409).json({ error: 'You already hold this badge' });

    const pending = db
      .prepare("SELECT 1 FROM badge_applications WHERE user_id = ? AND badge_id = ? AND status = 'pending'")
      .get(req.user.id, badgeId);
    if (pending) return res.status(409).json({ error: 'Application already pending Admin review' });

    const now = new Date().toISOString();
    const appId = `bapp_${crypto.randomUUID()}`;

    try {
      const result = runInTransaction(db, () => {
        let coinBalance = req.user.coin_balance;
        if (badge.coinFee > 0) {
          coinBalance = adjustBalance(db, {
            userId: req.user.id,
            currency: 'COIN',
            delta: -badge.coinFee,
            txType: 'BADGE_APPLICATION_FEE',
            referenceId: appId,
            note: `Applied for ${badge.name} badge (Fee: ${badge.coinFee} Real Coins)`,
          });
        }

        db.prepare(
          `INSERT INTO badge_applications (id, user_id, badge_id, coin_fee_paid, reason, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'pending', ?)`
        ).run(appId, req.user.id, badgeId, badge.coinFee, reason, now);

        const appRow = db.prepare('SELECT * FROM badge_applications WHERE id = ?').get(appId);
        return { application: appRow, coinBalance };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Equip or unequip an owned badge
  router.post('/equip', requireAuth, (req, res) => {
    const badgeId = String(req.body?.badgeId || '');
    if (badgeId && req.user.role !== 'super_admin') {
      const owned = db
        .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
        .get(req.user.id, badgeId);
      if (!owned) return res.status(403).json({ error: 'You do not own this badge yet' });
    }
    db.prepare('UPDATE users SET equipped_badge = ? WHERE id = ?').run(badgeId, req.user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.json({ user: sanitizeUser(updated, true, badges), equippedBadge: badgeId });
  });

  // Official Merchant or Super Merchant adds/updates their WhatsApp contact number
  router.patch('/whatsapp', requireAuth, (req, res) => {
    const parsed = whatsappSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const isSeller = db
      .prepare("SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id IN ('merchant', 'super_merchant')")
      .get(req.user.id);
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    if (!isSeller && !isAdmin) {
      return res.status(403).json({ error: 'Only Official Merchants or Super Merchants can register a seller WhatsApp number' });
    }

    const cleaned = parsed.data.whatsappNumber.replace(/\s+/g, '');
    db.prepare('UPDATE users SET whatsapp_number = ? WHERE id = ?').run(cleaned, req.user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const badges = getUserBadges(db, req.user.id);
    res.json({ user: sanitizeUser(updated, true, badges), whatsappNumber: cleaned });
  });

  // Super Merchant (or Super Admin) can appoint a user as Official Merchant under their supply chain
  router.post('/super-merchant-appoint', requireAuth, (req, res) => {
    const targetUid = String(req.body?.targetUid || '').trim();
    if (!targetUid) return res.status(400).json({ error: 'Target UID is required' });

    const isSuperMerchant = db
      .prepare("SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = 'super_merchant'")
      .get(req.user.id);
    if (!isSuperMerchant && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Merchant or Super Admin can appoint Official Merchants' });
    }

    const target = db.prepare('SELECT * FROM users WHERE uid = ? OR custom_uid = ? OR id = ?').get(targetUid, targetUid, targetUid);
    if (!target || target.is_banned) return res.status(404).json({ error: 'Target user not found' });

    const now = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare(
        `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
         VALUES (?, ?, 'merchant', ?, ?, ?)`
      ).run(`ub_${crypto.randomUUID()}`, target.id, req.user.id, `Appointed by ${req.user.name}`, now);
      db.prepare(
        "UPDATE users SET merchant_parent_id = ?, equipped_badge = CASE WHEN equipped_badge = '' THEN 'merchant' ELSE equipped_badge END WHERE id = ?"
      ).run(req.user.id, target.id);
      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
         VALUES (?, ?, ?, ?, 'reward', 'badges', '{}', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        target.id,
        'Official Merchant Appointed! Add Your WhatsApp',
        `${req.user.name} appointed you as Official Merchant! Open Badges Center and add your WhatsApp number so buyers can message you directly.`,
        now
      );
    });

    res.status(201).json({ ok: true, targetId: target.id, targetName: target.name });
  });

  // Official Merchant / Super Merchant Coin Resell / Transfer to any user or downstream Merchant by UID
  router.post('/merchant-sell', requireAuth, (req, res) => {
    const parsed = merchantSellSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { buyerUid, amountCoins, note } = parsed.data;

    const sellerBadges = db
      .prepare("SELECT badge_id FROM user_badges WHERE user_id = ? AND badge_id IN ('merchant', 'super_merchant')")
      .all(req.user.id)
      .map((r) => r.badge_id);
    const isSuperMerchant = sellerBadges.includes('super_merchant');
    const isMerchant = sellerBadges.includes('merchant') || isSuperMerchant;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    if (!isMerchant && !isAdmin) {
      return res.status(403).json({ error: 'Official Merchant or Super Merchant badge required to sell Real Coins' });
    }

    const buyer = db
      .prepare('SELECT * FROM users WHERE uid = ? OR custom_uid = ?')
      .get(buyerUid, buyerUid);
    if (!buyer) {
      return res.status(404).json({ error: `No user found with UID ${buyerUid}` });
    }
    if (buyer.id === req.user.id) {
      return res.status(400).json({ error: 'Cannot transfer Merchant coins to yourself' });
    }
    if (buyer.is_banned) {
      return res.status(400).json({ error: 'Target account is suspended' });
    }

    const txId = `mch_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    try {
      const outcome = runInTransaction(db, () => {
        const merchantCoinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -amountCoins,
          txType: 'MERCHANT_COIN_SALE',
          referenceId: txId,
          note: `Sold ${amountCoins} Real Coins to ${buyer.name} (UID ${buyer.uid}) • ${note}`,
        });

        const buyerCoinBalance = adjustBalance(db, {
          userId: buyer.id,
          currency: 'COIN',
          delta: amountCoins,
          txType: 'MERCHANT_COIN_PURCHASE',
          referenceId: txId,
          note: `Received ${amountCoins} Real Coins from Official Merchant ${req.user.name} (UID ${req.user.uid})`,
        });

        // Accumulate cumulative recharged coins into buyer VIP 1-10 progression & auto-grant VIP frames
        const vipState = syncUserVipAndFrames(db, buyer.id, amountCoins, 0, now);

        db.prepare(
          `INSERT INTO merchant_transfers (id, merchant_id, buyer_id, coins_amount, reference_note, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(txId, req.user.id, buyer.id, amountCoins, note, now);

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 'wallet', '{}', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          buyer.id,
          `🪙 +${amountCoins.toLocaleString()} Real Coins Received!`,
          `Official Merchant ${req.user.name} (UID ${req.user.uid}) transferred ${amountCoins.toLocaleString()} Real Coins to your wallet.${vipState.vipLevel > (buyer.vip_level || 0) ? ` 🎉 VIP ${vipState.vipLevel} Unlocked!` : ''}`,
          now
        );

        return { txId, merchantCoinBalance, buyerCoinBalance, ...vipState };
      });

      notifyUser?.(buyer.id, {
        type: 'notification_banner',
        title: `🪙 +${amountCoins.toLocaleString()} Real Coins Added!`,
        body: `From Official Merchant ${req.user.name}`,
      });

      res.status(201).json({
        ...outcome,
        buyer: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(buyer.id)),
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  return router;
}
