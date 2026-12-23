import crypto from 'node:crypto';
import { Router } from 'express';
import { creditHostSessionEarned } from '../db.mjs';
import { z } from 'zod';
import {
  ANIMATED_STICKERS,
  currentCycleMonth,
  diamondsToAgencyInr,
  ECONOMY,
  GIFT_CATALOG,
  getGiftAnimationTier,
  ROCKET_LEVEL_THRESHOLDS,
} from '../config.mjs';
import { adjustBalance, applyFamilyXp, applyUserProgression, queryRoomTopGifters, recomputeRoomLevel, runInTransaction } from '../db.mjs';
import { recordEventProgress } from '../eventsEngine.mjs';
import { resolveSheruPaymentMode } from '../sheru.mjs';

const sendGiftSchema = z.object({
  roomId: z.string().optional().default('direct'),
  recipientId: z.string().min(1),
  giftId: z.string().min(1),
  quantity: z.number().int().min(1).max(99).optional().default(1),
  paymentMode: z.enum(['coins', 'gop_card']).optional(),
  targetSide: z.enum(['left', 'right']).optional(),
});

/**
 * Creates gift catalog and atomic Coins -> Creator Diamonds gifting routes.
 */
export function createGiftsRouter({ db, requireAuth, broadcastToRoom, notifyUser, broadcastGlobal, recordPkGiftScore }) {
  const router = Router();

  router.get('/', requireAuth, (_req, res) => {
    const giftsWithTiers = GIFT_CATALOG.map((g) => ({
      ...g,
      animatedUrl: `/assets/gifts_anim/${g.id}.webp`,
      tier: getGiftAnimationTier(g.coinCost, 1),
    }));
    res.json({
      gifts: giftsWithTiers,
      stickers: ANIMATED_STICKERS,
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

    const isRoomGift = roomId && roomId !== 'direct';
    const room = isRoomGift ? db.prepare('SELECT id, title FROM rooms WHERE id = ?').get(roomId) : null;
    if (isRoomGift && !room) return res.status(404).json({ error: 'Room not found' });

    const recipient = db
      .prepare('SELECT id, name, avatar_url, agency_id, family_id FROM users WHERE id = ?')
      .get(recipientId);
    if (!recipient) return res.status(404).json({ error: 'Recipient not found' });

    const agencyRow = recipient.agency_id
      ? db.prepare('SELECT id, name, owner_id, cycle_month, monthly_diamonds FROM agencies WHERE id = ?').get(recipient.agency_id)
      : null;
    const diamondRecipientId = agencyRow?.owner_id || recipient.id;
    const routedToAgencyOwner = Boolean(agencyRow && agencyRow.owner_id && agencyRow.owner_id !== recipient.id);
    const cycleMonth = currentCycleMonth();

    let usingGopGopCard = false;
    try {
      usingGopGopCard = resolveSheruPaymentMode(req.user, parsed.data.paymentMode);
    } catch (err) {
      return res.status(err.statusCode || 403).json({ error: err.message });
    }
    const totalCoins = gift.coinCost * quantity;
    const coinsCharged = usingGopGopCard ? 0 : totalCoins;
    const creatorDiamonds = Math.floor(totalCoins * ECONOMY.CREATOR_SHARE_RATIO);
    const platformCommissionCoins = usingGopGopCard ? 0 : totalCoins - creatorDiamonds;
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
          delta: -coinsCharged,
          txType: usingGopGopCard ? 'GOP_GOP_GIFT' : 'GIFT_SENT',
          referenceId: refId,
          note: usingGopGopCard
            ? `👑 Gop Gop Card ∞: Sent ${quantity}x ${gift.name} (${totalCoins.toLocaleString()} Coins value) to ${recipient.name}`
            : `Sent ${quantity}x ${gift.name} to ${recipient.name}`,
        });

        const recipientDiamondBalance = adjustBalance(db, {
          userId: diamondRecipientId,
          currency: 'DIAMOND',
          delta: creatorDiamonds,
          txType: 'GIFT_RECEIVED',
          referenceId: refId,
          note: routedToAgencyOwner
            ? `Agency Host ${recipient.name} gifted ${quantity}x ${gift.name} by ${req.user.name} (+${creatorDiamonds} 💎 -> Agency Owner)`
            : `Received ${quantity}x ${gift.name} from ${req.user.name} (+${creatorDiamonds} Diamonds)`,
        });

        if (agencyRow) {
          if (agencyRow.cycle_month !== cycleMonth) {
            db.prepare('UPDATE agencies SET monthly_diamonds = 0, cycle_month = ? WHERE id = ?').run(
              cycleMonth,
              agencyRow.id
            );
          }
          db.prepare(
            'UPDATE agencies SET total_points = total_points + ?, monthly_diamonds = monthly_diamonds + ?, cycle_month = ? WHERE id = ?'
          ).run(creatorDiamonds, creatorDiamonds, cycleMonth, agencyRow.id);

          db.prepare(
            `INSERT INTO agency_member_earnings (agency_id, user_id, cycle_month, diamonds_earned, coins_gifted, gifts_count, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(agency_id, user_id, cycle_month) DO UPDATE SET
               diamonds_earned = agency_member_earnings.diamonds_earned + excluded.diamonds_earned,
               coins_gifted = agency_member_earnings.coins_gifted + excluded.coins_gifted,
               gifts_count = agency_member_earnings.gifts_count + excluded.gifts_count,
               updated_at = excluded.updated_at`
          ).run(agencyRow.id, recipient.id, cycleMonth, creatorDiamonds, totalCoins, quantity, now);
        }

        const famId = recipient.family_id || req.user.family_id;
        if (famId) {
          const famContributor = famId === req.user.family_id ? req.user.id : recipient.id;
          applyFamilyXp(db, famId, famContributor, totalCoins);
        }

        // Record Platform Commission transparently in platform_ledger
        const platformPct = Math.round((1 - ECONOMY.CREATOR_SHARE_RATIO) * 100);
        db.prepare(
          `INSERT INTO platform_ledger (id, entry_type, coins_amount, amount_inr, reference_id, actor_user_id, note, created_at)
           VALUES (?, 'GIFT_COMMISSION', ?, ?, ?, ?, ?, ?)`
        ).run(
          `pl_${crypto.randomUUID()}`,
          platformCommissionCoins,
          platformCommissionInr,
          refId,
          req.user.id,
          `${platformPct}% platform share from ${quantity}x ${gift.name} (${totalCoins} Coins)`,
          now
        );

        // Record gift history for User Profile Gift Walls
        db.prepare(
          `INSERT INTO gift_history (id, room_id, sender_id, recipient_id, gift_id, gift_name, gift_icon, quantity, total_coins, creator_diamonds, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          refId,
          isRoomGift ? roomId : 'direct',
          req.user.id,
          recipient.id,
          gift.id,
          gift.name,
          gift.icon,
          quantity,
          totalCoins,
          creatorDiamonds,
          now
        );

        // Update charm, room heat, and sender XP/level
        db.prepare('UPDATE users SET charm_score = charm_score + ? WHERE id = ?').run(
          totalCoins,
          recipient.id
        );
        let nextRoomLevel = 1;
        let updatedHeatScore = 0;
        if (isRoomGift) {
          db.prepare(
            'UPDATE room_seats SET charm_in_room = charm_in_room + ? WHERE room_id = ? AND user_id = ?'
          ).run(totalCoins, roomId, recipient.id);
          db.prepare('UPDATE rooms SET heat_score = heat_score + ? WHERE id = ?').run(
            Math.max(10, Math.floor(totalCoins / 10)),
            roomId
          );
          nextRoomLevel = recomputeRoomLevel(db, roomId);
          updatedHeatScore = db.prepare('SELECT heat_score FROM rooms WHERE id = ?').get(roomId)?.heat_score || 0;
          creditHostSessionEarned(db, {
            userId: recipient.id,
            roomId,
            diamonds: creatorDiamonds,
            roomMode: room?.room_mode,
          });
        }

        const { userLevel: nextLevel, vipLevel: nextVip } = applyUserProgression(db, req.user.id, {
          addedXp: totalCoins,
          wageredCoins: 0,
          now,
        });
        db.prepare('UPDATE users SET host_points = host_points + ? WHERE id = ?').run(
          creatorDiamonds,
          recipient.id
        );

        recordEventProgress(db, {
          userId: req.user.id,
          metrics: {
            gift_coins: totalCoins,
            combined_spend: totalCoins,
            room_activity: isRoomGift ? 15 : 8,
          },
        });
        recordEventProgress(db, {
          userId: recipient.id,
          metrics: {
            room_activity: Math.max(10, Math.floor(totalCoins / 100)),
          },
        });

        let rocket = null;
        let nextRocketLevel = 1;
        let nextRocketProgress = 0;
        let nextLaunches = 0;
        if (isRoomGift) {
          rocket = db.prepare('SELECT * FROM room_rockets WHERE room_id = ?').get(roomId);
          if (!rocket) {
            const resetAt = new Date(Date.now() + 15 * 3600 * 1000).toISOString();
            db.prepare('INSERT INTO room_rockets (room_id, level, progress_coins, total_launches, reset_at) VALUES (?, 1, 0, 0, ?)').run(roomId, resetAt);
            rocket = { room_id: roomId, level: 1, progress_coins: 0, total_launches: 0, reset_at: resetAt };
          }
          nextRocketProgress = rocket.progress_coins + totalCoins;
          nextRocketLevel = rocket.level;
          nextLaunches = rocket.total_launches;
          const threshold = ROCKET_LEVEL_THRESHOLDS.find((r) => r.level === nextRocketLevel) || ROCKET_LEVEL_THRESHOLDS[4];
          if (nextRocketProgress >= threshold.targetCoins) {
            if (nextRocketLevel < 5) {
              nextRocketLevel += 1;
            } else {
              nextRocketProgress = 0;
              nextRocketLevel = 1;
            }
            nextLaunches += 1;
          }
          db.prepare('UPDATE room_rockets SET level = ?, progress_coins = ?, total_launches = ? WHERE room_id = ?').run(
            nextRocketLevel,
            nextRocketProgress,
            nextLaunches,
            roomId
          );
        }

        const giftTier = getGiftAnimationTier(gift.coinCost, quantity);
        const msgId = `msg_${crypto.randomUUID()}`;
        const msgText = usingGopGopCard
          ? `sent ${quantity}x ${gift.name} to ${recipient.name} via 👑 Gop Gop Card (+${creatorDiamonds} Diamonds)`
          : `sent ${quantity}x ${gift.name} to ${recipient.name} (+${creatorDiamonds} Diamonds)`;
        const meta = JSON.stringify({
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.icon,
          giftTier,
          quantity,
          totalCoins,
          coinsCharged,
          gopGopCardUsed: usingGopGopCard,
          creatorDiamonds,
          senderLevel: nextLevel,
          senderVip: Math.max(req.user.vip_level, nextVip),
          recipientId: recipient.id,
          recipientName: recipient.name,
        });

        if (isRoomGift) {
          db.prepare(
            `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
             VALUES (?, ?, ?, 'gift', ?, ?, ?)`
          ).run(msgId, roomId, req.user.id, msgText, meta, now);
        }

        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'gift_received', ?, ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          recipient.id,
          '🎁 Creator Gift Received',
          routedToAgencyOwner
            ? `${req.user.name} (Lv.${nextLevel}) sent ${quantity}x ${gift.name}. +${creatorDiamonds} 💎 credited to Agency "${agencyRow.name}" Target Tracker!`
            : `${req.user.name} (Lv.${nextLevel}) sent ${quantity}x ${gift.name}. You earned ${creatorDiamonds} Diamonds.`,
          isRoomGift ? `room:${roomId}` : 'message',
          JSON.stringify({ giftId: gift.id, giftTier, roomId: isRoomGift ? roomId : '' }),
          now
        );

        if (routedToAgencyOwner) {
          db.prepare(
            `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
             VALUES (?, ?, ?, ?, 'agency', 'agency', ?, 0, ?)`
          ).run(
            `ntc_${crypto.randomUUID()}`,
            agencyRow.owner_id,
            `💎 Agency Host Gift: +${creatorDiamonds.toLocaleString()} 💎`,
            `${recipient.name} earned ${creatorDiamonds.toLocaleString()} Diamonds (₹${diamondsToAgencyInr(creatorDiamonds)}) from ${req.user.name}. Added directly to your Agency Owner balance!`,
            JSON.stringify({ agencyId: agencyRow.id, hostId: recipient.id, diamonds: creatorDiamonds }),
            now
          );
        }

        return {
          senderCoinBalance,
          coinsCharged,
          gopGopCardUsed: usingGopGopCard,
          recipientDiamondBalance,
          diamondRecipientId,
          routedToAgencyOwner,
          totalCoins,
          creatorDiamonds,
          giftTier,
          roomLevel: nextRoomLevel,
          roomHeatScore: updatedHeatScore,
          senderLevel: nextLevel,
          senderVip: Math.max(req.user.vip_level, nextVip),
          rocket: rocket
            ? {
                level: nextRocketLevel,
                progress_coins: nextRocketProgress,
                total_launches: nextLaunches,
                reset_at: rocket.reset_at,
              }
            : null,
          message: {
            id: msgId,
            room_id: roomId,
            user_id: req.user.id,
            sender_name: req.user.name,
            sender_avatar: req.user.avatar_url,
            sender_vip: Math.max(req.user.vip_level, nextVip),
            sender_level: nextLevel,
            sender_badge: req.user.equipped_badge || '',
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

    let topGifters = [];
    if (isRoomGift) {
      recordPkGiftScore?.(roomId, recipient.id, txResult.totalCoins, req.user.name, parsed.data.targetSide);
      topGifters = queryRoomTopGifters(db, roomId, 3);
      const updatedSeats = db
        .prepare(
          `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                  u.name, u.uid, u.avatar_url, u.vip_level, u.user_level,
                  u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
           FROM room_seats rs LEFT JOIN users u ON u.id = rs.user_id
           WHERE rs.room_id = ? ORDER BY rs.seat_number ASC`
        )
        .all(roomId);

      broadcastToRoom?.(roomId, {
        type: 'gift_sent',
        roomId,
        message: txResult.message,
        seats: updatedSeats,
        topGifters,
        rocket: txResult.rocket,
        roomLevel: txResult.roomLevel,
        roomHeatScore: txResult.roomHeatScore,
        gift: {
          id: gift.id,
          name: gift.name,
          icon: gift.icon,
          tier: txResult.giftTier,
          coinCost: gift.coinCost,
          totalCoins: txResult.totalCoins,
          quantity,
          senderId: req.user.id,
          senderName: req.user.name,
          senderAvatar: req.user.avatar_url,
          senderLevel: txResult.senderLevel,
          senderVip: txResult.senderVip,
          senderFrame: req.user.equipped_frame || '',
          recipientId: recipient.id,
          recipientName: recipient.name,
          recipientAvatar: recipient.avatar_url,
          creatorDiamonds: txResult.creatorDiamonds,
          gopGopCardUsed: usingGopGopCard,
          targetSide: parsed.data.targetSide || undefined,
        },
      });
    }

    notifyUser?.(recipient.id, {
      type: 'notification_push',
      notification: {
        title: `🎁 ${req.user.name} sent ${quantity}x ${gift.name}`,
        body: routedToAgencyOwner
          ? `+${txResult.creatorDiamonds} 💎 added to Agency Target!`
          : `You received +${txResult.creatorDiamonds} Creator Diamonds!`,
        category: 'gift_received',
        actionRoute: `room:${roomId}`,
        createdAt: now,
      },
    });
    if (routedToAgencyOwner) {
      notifyUser?.(agencyRow.owner_id, {
        type: 'notification_push',
        notification: {
          title: `💎 Agency +${txResult.creatorDiamonds.toLocaleString()} Diamonds`,
          body: `${recipient.name} received ${quantity}x ${gift.name} (₹${diamondsToAgencyInr(txResult.creatorDiamonds)})`,
          category: 'agency',
          actionRoute: 'agency',
          createdAt: now,
        },
      });
    }

    if (txResult.giftTier === 'S' || txResult.giftTier === 'SS' || txResult.totalCoins >= 5000000) {
      broadcastGlobal?.({
        type: 'global_banner',
        banner: {
          id: refId,
          kind: 'luxury_gift',
          roomId,
          userName: req.user.name,
          userAvatar: req.user.avatar_url,
          vipLevel: txResult.senderVip,
          senderLevel: txResult.senderLevel,
          giftName: `${quantity}x ${gift.icon} ${gift.name}`,
          recipientName: recipient.name,
          amount: txResult.totalCoins,
          currency: 'COIN',
          createdAt: now,
        },
      });
    }

    res.status(201).json({ ...txResult, topGifters });
  });

  return router;
}
