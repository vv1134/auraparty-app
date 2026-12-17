import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { STORE_CATALOG } from '../config.mjs';
import { adjustBalance, getUserBadges, runInTransaction } from '../db.mjs';
import { sanitizeUser } from '../auth.mjs';
import { hasGopGopCard, isProtectedSheruUid, resolveSheruPaymentMode } from '../sheru.mjs';

const buySchema = z.object({
  itemId: z.string().min(1),
  recipientId: z.string().optional(),
  autoEquip: z.boolean().optional().default(true),
  paymentMode: z.enum(['coins', 'gop_card']).optional(),
});

const equipSchema = z.object({
  itemId: z.string().min(1),
  category: z.string().optional(),
  unequip: z.boolean().optional().default(false),
});

const customIdSchema = z.object({
  customUid: z.string().trim().regex(/^[0-9]{6,10}$/, 'Custom ID must be 6 to 10 digits'),
  renew: z.boolean().optional().default(false),
  paymentMode: z.enum(['coins', 'gop_card']).optional(),
});

const CATEGORY_COLUMN_MAP = {
  frames: 'equipped_frame',
  enter_effect: 'equipped_enter_effect',
  premium_entry: 'equipped_enter_effect',
  chat_bubble: 'equipped_chat_bubble',
  mic_voice: 'equipped_mic_wave',
  chat_card: 'equipped_chat_card',
  themes: 'equipped_theme',
};

/**
 * Creates Props Store, Love Store, Prop Warehouse (Backpack), and Custom VIP ID routes.
 */
export function createStoreRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const now = new Date().toISOString();
    const inventory =
      req.user.role === 'super_admin'
        ? STORE_CATALOG.map((item) => ({
            id: `inv_aura_${item.id}`,
            user_id: req.user.id,
            item_id: item.id,
            category: item.category,
            expires_at: '2099-12-31T23:59:59.000Z',
            created_at: now,
          }))
        : db
            .prepare(
              `SELECT * FROM user_inventory
               WHERE user_id = ? AND expires_at > ?
               ORDER BY created_at DESC`
            )
            .all(req.user.id, now);

    const friends = db
      .prepare('SELECT id, uid, name, avatar_url FROM users WHERE id != ? ORDER BY charm_score DESC LIMIT 20')
      .all(req.user.id);

    const visibleCatalog =
      req.user.role === 'super_admin'
        ? STORE_CATALOG
        : STORE_CATALOG.filter((item) => item.storeType !== 'admin');

    res.json({
      catalog: visibleCatalog,
      inventory,
      friends,
      hasGopGopCard: hasGopGopCard(req.user),
      equipped: {
        frames: req.user.equipped_frame || '',
        enter_effect: req.user.equipped_enter_effect || '',
        premium_entry: String(req.user.equipped_enter_effect || '').startsWith('pventry_')
          ? req.user.equipped_enter_effect
          : '',
        chat_bubble: req.user.equipped_chat_bubble || '',
        mic_voice: req.user.equipped_mic_wave || '',
        chat_card: req.user.equipped_chat_card || '',
        themes: req.user.equipped_theme || '',
        customUid: req.user.custom_uid || '',
      },
    });
  });

  router.post('/buy', requireAuth, (req, res) => {
    const parsed = buySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { itemId, recipientId, autoEquip } = parsed.data;
    const item = STORE_CATALOG.find((x) => x.id === itemId);
    if (!item) return res.status(404).json({ error: 'Store item not found' });
    if (item.storeType === 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Exclusive Super Admin item cannot be purchased' });
    }

    const targetUserId = recipientId && recipientId !== req.user.id ? recipientId : req.user.id;
    const targetUser = db.prepare('SELECT id, name FROM users WHERE id = ?').get(targetUserId);
    if (!targetUser) return res.status(404).json({ error: 'Recipient not found' });

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + item.days * 86400000).toISOString();
    const refId = `store_${crypto.randomUUID()}`;
    let usingGopGopCard = false;
    try {
      usingGopGopCard = resolveSheruPaymentMode(req.user, parsed.data.paymentMode);
    } catch (err) {
      return res.status(err.statusCode || 403).json({ error: err.message });
    }
    const chargeCoins = usingGopGopCard ? 0 : item.coinCost;

    let result;
    try {
      result = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -chargeCoins,
          txType: usingGopGopCard
            ? 'GOP_GOP_STORE'
            : targetUserId === req.user.id
            ? 'STORE_BUY'
            : 'STORE_GIFT',
          referenceId: refId,
          note:
            targetUserId === req.user.id
              ? `${usingGopGopCard ? '👑 Gop Gop Card ' : ''}Purchased ${item.name} (${item.days}d)`
              : `${usingGopGopCard ? '👑 Gop Gop Card ' : ''}Sent ${item.name} (${item.days}d) to ${targetUser.name}`,
        });

        const existing = db
          .prepare('SELECT id, expires_at FROM user_inventory WHERE user_id = ? AND item_id = ?')
          .get(targetUserId, item.id);

        if (existing) {
          const baseTime = Math.max(nowMs, Date.parse(existing.expires_at) || nowMs);
          const extended = new Date(baseTime + item.days * 86400000).toISOString();
          db.prepare('UPDATE user_inventory SET expires_at = ? WHERE id = ?').run(extended, existing.id);
        } else {
          db.prepare(
            `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(`inv_${crypto.randomUUID()}`, targetUserId, item.id, item.category, expiresAt, now);
        }

        const eqCol = CATEGORY_COLUMN_MAP[item.category];
        if (eqCol && autoEquip && targetUserId === req.user.id) {
          db.prepare(`UPDATE users SET ${eqCol} = ? WHERE id = ?`).run(item.id, req.user.id);
        }

        if (targetUserId !== req.user.id) {
          const ntcId = `ntc_${crypto.randomUUID()}`;
          db.prepare(
            `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
             VALUES (?, ?, ?, ?, 'gift_received', 'backpack', ?, 0, ?)`
          ).run(
            ntcId,
            targetUserId,
            `🎁 Store Prop Received: ${item.name}`,
            `${req.user.name} sent you ${item.name} for ${item.days} days! Check your Prop Warehouse.`,
            JSON.stringify({ itemId: item.id }),
            now
          );
        }

        return { coinBalance, item };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    if (targetUserId !== req.user.id) {
      notifyUser?.(targetUserId, {
        type: 'notification_push',
        notification: {
          title: `🎁 Received ${item.name}`,
          body: `${req.user.name} sent you ${item.name} (${item.days} days)!`,
          category: 'gift_received',
          actionRoute: 'backpack',
          createdAt: now,
        },
      });
    }

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({ ...result, user: sanitizeUser(updatedUser, true, getUserBadges(db, req.user.id)) });
  });

  router.post('/equip', requireAuth, (req, res) => {
    const parsed = equipSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { itemId, unequip } = parsed.data;
    const item = STORE_CATALOG.find((x) => x.id === itemId);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const eqCol = CATEGORY_COLUMN_MAP[item.category];
    if (!eqCol) return res.status(400).json({ error: 'Item category cannot be equipped' });

    if (!unequip && req.user.role !== 'super_admin') {
      const owned = db
        .prepare('SELECT 1 FROM user_inventory WHERE user_id = ? AND item_id = ? AND expires_at > ?')
        .get(req.user.id, item.id, new Date().toISOString());
      if (!owned) {
        return res.status(403).json({ error: 'Buy this item first or renew expired item' });
      }
    }

    db.prepare(`UPDATE users SET ${eqCol} = ? WHERE id = ?`).run(unequip ? '' : item.id, req.user.id);
    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: sanitizeUser(updatedUser, true, getUserBadges(db, req.user.id)) });
  });

  router.post('/custom-id', requireAuth, (req, res) => {
    const parsed = customIdSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { customUid, renew, paymentMode } = parsed.data;
    if (isProtectedSheruUid(customUid) && req.user.role !== 'super_admin' && !hasGopGopCard(req.user)) {
      return res.status(403).json({ error: 'Reserved Sovereign / Sheru Bhai UID cannot be claimed' });
    }
    let usingGopGopCard = false;
    try {
      usingGopGopCard = resolveSheruPaymentMode(req.user, paymentMode);
    } catch (err) {
      return res.status(err.statusCode || 403).json({ error: err.message });
    }
    const dup = db
      .prepare('SELECT id FROM users WHERE (uid = ? OR custom_uid = ?) AND id != ?')
      .get(customUid, customUid, req.user.id);
    if (dup) return res.status(409).json({ error: 'That Custom ID is already claimed' });

    const cost = req.user.role === 'super_admin' || usingGopGopCard ? 0 : renew ? 3000000 : 5000000;
    try {
      const coinBalance = runInTransaction(db, () => {
        const bal =
          cost > 0
            ? adjustBalance(db, {
                userId: req.user.id,
                currency: 'COIN',
                delta: -cost,
                txType: 'CUSTOM_ID',
                referenceId: `cid_${Date.now()}`,
                note: `${renew ? 'Renewed' : 'Claimed'} Custom VIP ID ${customUid}`,
              })
            : req.user.coin_balance;
        db.prepare('UPDATE users SET custom_uid = ? WHERE id = ?').run(customUid, req.user.id);
        return bal;
      });
      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      res.json({ coinBalance, user: sanitizeUser(updatedUser, true) });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  return router;
}
