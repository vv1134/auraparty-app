import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { ECONOMY, GIFT_CATALOG } from '../config.mjs';
import { adjustBalance, runInTransaction } from '../db.mjs';

const sendGiftSchema = z.object({
  roomId: z.string().min(1),
  recipientId: z.string().min(1),
  giftId: z.string().min(1),
  quantity: z.number().int().min(1).max(99).optional().default(1),
});

/**
 * Creates gift catalog and atomic Coins -> Creator Diamonds gifting routes.
 */
export function createGiftsRouter({ db, requireAuth, broadcastToRoom }) {
  const router = Router();

  router.get('/', requireAuth, (_req, res) => {
    res.json({
      gifts: GIFT_CATALOG,
      creatorShareRatio: ECONOMY.CREATOR_SHARE_RATIO,
      diamondsPerInr: ECONOMY.DIAMONDS_PER_INR,
    });
  });

  router.post('/send', requireAuth, (req, res) => {
    const parsed = sendGiftSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const { roomId, recipientId, giftId, quantity } = parsed.data;
    if (!req.user.can_gift) {
      return res.status(403).json({ error: 'Gifting permission restricted by Admin' });
    }
    if (recipientId === req.user.id) {
      return res.status(400).json({ error: 'Cannot send a paid gift to yourself' });
    }

    const gift = GIFT_CATALOG.find((g) => g.id === giftId);
    if (!gift) return res.status(404).json({ error: 'Gift not found' });

    const room = db.prepare('SELECT id, title FROM rooms WHERE id = ?').get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const recipient = db.prepare('SELECT id, name, avatar_url FROM users WHERE id = ?').get(recipientId);
    if (!recipient) return res.status(404).json({ error: 'Recipient not found' });

    const totalCoins = gift.coinCost * quantity;
    const creatorDiamonds = Math.floor(totalCoins * ECONOMY.CREATOR_SHARE_RATIO);
    const platformCommissionCoins = totalCoins - creatorDiamonds;
    const platformCommissionInr = Number(
      (platformCommissionCoins / ECONOMY.COINS_PER_INR).toFixed(2)
    );
    const refId = `gift_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    let txResult;
    try {
      txResult = runInTransaction(db, () => {
        const senderCoinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -totalCoins,
          txType: 'GIFT_SENT',
          referenceId: refId,
          note: `Sent ${quantity}x ${gift.name} to ${recipient.name}`,
        });

        const recipientDiamondBalance = adjustBalance(db, {
          userId: recipient.id,
          currency: 'DIAMOND',
          delta: creatorDiamonds,
          txType: 'GIFT_RECEIVED',
          referenceId: refId,
          note: `Received ${quantity}x ${gift.name} from ${req.user.name} (+${creatorDiamonds} Diamonds)`,
        });

        // Record 30% Platform Commission transparently in platform_ledger
        db.prepare(
          `INSERT INTO platform_ledger (id, entry_type, coins_amount, amount_inr, reference_id, actor_user_id, note, created_at)
           VALUES (?, 'GIFT_COMMISSION', ?, ?, ?, ?, ?, ?)`
        ).run(
          `pl_${crypto.randomUUID()}`,
          platformCommissionCoins,
          platformCommissionInr,
          refId,
          req.user.id,
          `30% platform share from ${quantity}x ${gift.name} (${totalCoins} Coins)`,
          now
        );

        // Update charm, room heat, and sender XP/level
        db.prepare('UPDATE users SET charm_score = charm_score + ? WHERE id = ?').run(
          totalCoins,
          recipient.id
        );
        db.prepare(
          'UPDATE room_seats SET charm_in_room = charm_in_room + ? WHERE room_id = ? AND user_id = ?'
        ).run(totalCoins, roomId, recipient.id);
        db.prepare('UPDATE rooms SET heat_score = heat_score + ? WHERE id = ?').run(
          Math.max(5, Math.floor(totalCoins / 10)),
          roomId
        );

        const nextXp = req.user.xp + totalCoins;
        const nextLevel = Math.max(1, Math.floor(nextXp / 500) + 1);
        db.prepare('UPDATE users SET xp = ?, user_level = ? WHERE id = ?').run(
          nextXp,
          nextLevel,
          req.user.id
        );

        const msgId = `msg_${crypto.randomUUID()}`;
        const msgText = `sent ${quantity}x ${gift.icon} ${gift.name} to ${recipient.name} (+${creatorDiamonds} 💎)`;
        const meta = JSON.stringify({
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.icon,
          quantity,
          totalCoins,
          creatorDiamonds,
          recipientId: recipient.id,
          recipientName: recipient.name,
        });

        db.prepare(
          `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
           VALUES (?, ?, ?, 'gift', ?, ?, ?)`
        ).run(msgId, roomId, req.user.id, msgText, meta, now);

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          recipient.id,
          'Creator Gift Received',
          `${req.user.name} sent ${quantity}x ${gift.name}. You earned ${creatorDiamonds} Diamonds.`,
          now
        );

        return {
          senderCoinBalance,
          recipientDiamondBalance,
          totalCoins,
          creatorDiamonds,
          message: {
            id: msgId,
            room_id: roomId,
            user_id: req.user.id,
            sender_name: req.user.name,
            sender_avatar: req.user.avatar_url,
            sender_vip: req.user.vip_level,
            type: 'gift',
            content: msgText,
            meta_json: meta,
            created_at: now,
          },
        };
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    const updatedSeats = db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted,
                u.name, u.uid, u.avatar_url, u.vip_level
         FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
      )
      .all(roomId);

    broadcastToRoom?.(roomId, {
      type: 'gift_sent',
      roomId,
      message: txResult.message,
      seats: updatedSeats,
      gift: {
        id: gift.id,
        name: gift.name,
        icon: gift.icon,
        quantity,
        senderName: req.user.name,
        recipientName: recipient.name,
        creatorDiamonds: txResult.creatorDiamonds,
      },
    });

    res.status(201).json(txResult);
  });

  return router;
}
