import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AGENCY_SALARY_TIERS, COIN_PACKAGES, ECONOMY, VIP_TIERS } from '../config.mjs';
import { adjustBalance, getUserBadges, runInTransaction, syncUserVipAndFrames } from '../db.mjs';
import { sanitizeUser } from '../auth.mjs';
import { hasGopGopCard, resolveSheruPaymentMode } from '../sheru.mjs';
import {
  createCashfreeOrder,
  initiateCashfreePayout,
  verifyCashfreeWebhookSignature,
} from '../cashfree.mjs';

const rechargeSchema = z.object({
  packageId: z.string().min(1),
  paymentMethod: z.enum(['UPI', 'GPAY', 'PAYTM', 'CARD']).optional().default('UPI'),
});

const payoutSchema = z.object({
  diamonds: z.number().int().min(ECONOMY.MIN_PAYOUT_DIAMONDS),
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'Invalid UPI ID')
    .optional(),
});

const exchangeDiamondsSchema = z.object({
  diamonds: z.number().int().min(1).max(50_000_000),
  target: z.enum(['coin', 'fun']).optional().default('coin'),
});

/**
 * Fulfills a paid wallet order exactly once inside a SQLite transaction.
 */
function fulfillOrderOnce(db, orderId, paymentMethod = 'UPI') {
  return runInTransaction(db, () => {
    const order = db
      .prepare('SELECT * FROM wallet_orders WHERE order_id = ?')
      .get(orderId);
    if (!order) {
      const err = new Error('Order not found');
      err.statusCode = 404;
      throw err;
    }
    if (order.status === 'PAID') {
      const user = db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(order.user_id);
      return { order, alreadyProcessed: true, coinBalance: user.coin_balance };
    }
    if (order.status !== 'CREATED') {
      const err = new Error(`Cannot fulfill order in status ${order.status}`);
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE wallet_orders
       SET status = 'PAID', payment_method = ?, paid_at = ?
       WHERE order_id = ?`
    ).run(paymentMethod, now, orderId);

    const coinBalance = adjustBalance(db, {
      userId: order.user_id,
      currency: 'COIN',
      delta: order.coins_total,
      txType: 'CASHFREE_RECHARGE',
      referenceId: order.order_id,
      note: `Cashfree ${paymentMethod} recharge ₹${order.amount_inr} (+${order.coins_total} Coins)`,
    });

    // Auto-unlock VIP 1-10 & corresponding VIP Frames based on cumulative recharged Coins
    syncUserVipAndFrames(db, order.user_id, order.coins_total, 0, now);

    db.prepare(
      `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
       VALUES (?, ?, ?, ?, 'reward', 0, ?)`
    ).run(
      `ntc_${crypto.randomUUID()}`,
      order.user_id,
      'Recharge Credited',
      `Received ${order.coins_total} Coins for ₹${order.amount_inr} (${order.order_id}).`,
      now
    );

    const updatedOrder = db
      .prepare('SELECT * FROM wallet_orders WHERE order_id = ?')
      .get(orderId);
    return { order: updatedOrder, alreadyProcessed: false, coinBalance };
  });
}

/**
 * Creates Cashfree recharge, webhook verification, ledger, and creator payout routes.
 */
export function createWalletRouter({ db, config, requireAuth }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const orders = db
      .prepare('SELECT * FROM wallet_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.user.id);
    const payouts = db
      .prepare('SELECT * FROM payout_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.user.id);
    const merchants = db
      .prepare(
        `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level,
                u.whatsapp_number, ub.badge_id AS seller_role
         FROM user_badges ub
         JOIN users u ON u.id = ub.user_id
         WHERE ub.badge_id IN ('super_merchant', 'merchant') AND u.is_banned = 0
         ORDER BY CASE WHEN ub.badge_id = 'super_merchant' THEN 0 ELSE 1 END, ub.created_at ASC LIMIT 30`
      )
      .all();

    const ownedAgency = db
      .prepare('SELECT id, agency_code, name, member_count, max_members, monthly_diamonds FROM agencies WHERE owner_id = ?')
      .get(req.user.id);
    const isAgencyOwner = Boolean(ownedAgency);
    const canWithdrawCash = isAgencyOwner || req.user.role === 'super_admin' || req.user.role === 'admin';

    res.json({
      coinBalance: req.user.coin_balance,
      welcomeCoinsClaimed: Boolean(req.user.welcome_coins_claimed),
      funCoins: req.user.fun_coins || 0,
      funCoinsClaimed: Boolean(req.user.fun_coins_claimed),
      diamondBalance: req.user.diamond_balance,
      gemBalance: req.user.gem_balance,
      hasGopGopCard: hasGopGopCard(req.user),
      kycStatus: req.user.kyc_status,
      kycUpiId: req.user.kyc_upi_id,
      isAgencyOwner,
      canWithdrawCash,
      ownedAgency: ownedAgency || null,
      agencySalaryTiers: AGENCY_SALARY_TIERS,
      packages: COIN_PACKAGES,
      economy: ECONOMY,
      vipTiers: VIP_TIERS,
      vipLevel: req.user.vip_level || 0,
      vipPoints: req.user.vip_points || 0,
      cashfreeMode: config.cashfree.clientId ? config.cashfree.env : 'sandbox_local',
      merchants,
      orders,
      payouts,
    });
  });

  router.get('/records', requireAuth, (req, res) => {
    const ledger = db
      .prepare('SELECT * FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user.id);
    const orders = db
      .prepare('SELECT * FROM wallet_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(req.user.id);
    const payouts = db
      .prepare('SELECT * FROM payout_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(req.user.id);
    res.json({ ledger, orders, payouts });
  });

  router.post('/recharge', requireAuth, async (req, res) => {
    const parsed = rechargeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const pkg = COIN_PACKAGES.find((p) => p.id === parsed.data.packageId);
    if (!pkg) {
      return res.status(404).json({ error: 'Coin package not found' });
    }

    const orderId = `ORD_${Date.now()}_${crypto.randomInt(1000, 9999)}`;
    const coinsTotal = pkg.coinsBase + pkg.coinsBonus;

    try {
      const cfSession = await createCashfreeOrder({
        orderId,
        amountInr: pkg.amountInr,
        user: req.user,
        paymentMethod: parsed.data.paymentMethod,
        config,
      });

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO wallet_orders (
          id, order_id, user_id, package_id, amount_inr, coins_base, coins_bonus, coins_total,
          gateway, cf_order_id, cf_payment_session_id, payment_method, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'cashfree', ?, ?, ?, 'CREATED', ?)`
      ).run(
        `wo_${crypto.randomUUID()}`,
        orderId,
        req.user.id,
        pkg.id,
        pkg.amountInr,
        pkg.coinsBase,
        pkg.coinsBonus,
        coinsTotal,
        cfSession.cfOrderId,
        cfSession.paymentSessionId,
        parsed.data.paymentMethod,
        now
      );

      const order = db.prepare('SELECT * FROM wallet_orders WHERE order_id = ?').get(orderId);
      res.status(201).json({ order, checkout: cfSession });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // Hosted Cashfree Drop-in checkout page for mobile WebBrowser
  router.get('/checkout-page', (req, res) => {
    const sessionId = String(req.query.session_id || '');
    const env = req.query.env === 'production' ? 'production' : 'sandbox';
    if (!sessionId) return res.status(400).send('Missing session_id');

    res.type('html').send(`<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cashfree Checkout</title>
<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script></head>
<body style="font-family:sans-serif;text-align:center;padding:32px;background:#082d20;color:#ffe69a;">
  <h2>Opening Cashfree Secure Checkout...</h2>
  <p>Supports Google Pay, Paytm, UPI & Cards</p>
  <script>
    const cashfree = Cashfree({ mode: ${JSON.stringify(env)} });
    cashfree.checkout({ paymentSessionId: ${JSON.stringify(sessionId)}, redirectTarget: "_self" });
  </script>
</body></html>`);
  });

  // Local Sandbox checkout page shown ONLY when no live/sandbox Cashfree merchant keys are configured
  router.get('/sandbox-checkout', (req, res) => {
    if (config.cashfree.clientId) {
      return res.status(403).send('Disabled when Cashfree merchant keys are configured.');
    }
    const orderId = String(req.query.order_id || '');
    const order = db.prepare('SELECT * FROM wallet_orders WHERE order_id = ?').get(orderId);
    if (!order) return res.status(404).send('Order not found');

    res.type('html').send(`<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cashfree Local Sandbox</title></head>
<body style="font-family:sans-serif;padding:24px;background:#062c1e;color:#fff7dc;">
  <div style="max-width:420px;margin:auto;background:#0c4530;padding:20px;border-radius:16px;border:1px solid #f3c14b;">
    <h2 style="color:#f3c14b;margin-top:0;">Cashfree Local Sandbox</h2>
    <p style="font-size:13px;color:#bde7d2;">No Cashfree Merchant API keys are set in .env yet. Use the app button "Simulate Sandbox Success" to test webhook-like coin fulfillment safely without real money.</p>
    <p><strong>Order:</strong> ${order.order_id}</p>
    <p><strong>Amount:</strong> ₹${order.amount_inr}</p>
    <p><strong>Coins:</strong> ${order.coins_total}</p>
    <p><strong>Status:</strong> ${order.status}</p>
  </div>
</body></html>`);
  });

  // Strictly limited to local sandbox testing when no Cashfree keys exist
  router.post('/sandbox-complete', requireAuth, (req, res) => {
    if (config.cashfree.env === 'production' || config.cashfree.clientId) {
      return res.status(403).json({
        error: 'Sandbox simulation is disabled when Cashfree merchant credentials or production mode are active.',
      });
    }
    const orderId = String(req.body?.orderId || '');
    const order = db.prepare('SELECT * FROM wallet_orders WHERE order_id = ?').get(orderId);
    if (!order || order.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Order not found for current user' });
    }
    try {
      const result = fulfillOrderOnce(db, orderId, order.payment_method || 'UPI');
      res.json({ ...result, mode: 'sandbox_local' });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Official Cashfree PG v4 Webhook endpoint with HMAC-SHA256 verification
  router.post('/webhook/cashfree', (req, res) => {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const rawBody = req.rawBody || '';

    if (!config.cashfree.webhookSecret) {
      return res.status(503).json({ error: 'CASHFREE_WEBHOOK_SECRET not configured' });
    }

    const isValid = verifyCashfreeWebhookSignature({
      rawBody,
      timestamp,
      signature,
      secret: config.cashfree.webhookSecret,
    });
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid Cashfree webhook signature' });
    }

    const orderId = req.body?.data?.order?.order_id;
    const paymentStatus = req.body?.data?.payment?.payment_status;
    const method = req.body?.data?.payment?.payment_group || 'UPI';

    if (!orderId) {
      return res.status(400).json({ error: 'Missing order_id in webhook payload' });
    }

    if (paymentStatus === 'SUCCESS') {
      try {
        const result = fulfillOrderOnce(db, orderId, String(method).toUpperCase());
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }

    if (paymentStatus === 'FAILED' || paymentStatus === 'USER_DROPPED') {
      db.prepare("UPDATE wallet_orders SET status = 'FAILED' WHERE order_id = ? AND status = 'CREATED'").run(
        orderId
      );
    }

    res.json({ ok: true, ignoredStatus: paymentStatus });
  });

  router.post('/payout', requireAuth, async (req, res) => {
    const ownedAgency = db
      .prepare('SELECT id, name, agency_code FROM agencies WHERE owner_id = ?')
      .get(req.user.id);
    if (!ownedAgency && req.user.role !== 'super_admin' && req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'Cash withdrawals are exclusive to Agency Owners. Regular users can only exchange Diamonds for Real Coins in Wallet.',
      });
    }

    const parsed = payoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    if (req.user.kyc_status !== 'verified') {
      return res.status(403).json({
        error: 'Complete KYC verification in Profile before withdrawing Creator Diamonds.',
      });
    }

    const upiId = parsed.data.upiId || req.user.kyc_upi_id;
    if (!upiId) {
      return res.status(400).json({ error: 'A valid UPI ID is required for payout' });
    }

    const { diamonds } = parsed.data;
    const amountInr = Number((diamonds / ECONOMY.DIAMONDS_PER_INR).toFixed(2));
    const transferId = `PAY_${Date.now()}_${crypto.randomInt(1000, 9999)}`;
    const now = new Date().toISOString();

    let nextDiamonds;
    try {
      nextDiamonds = runInTransaction(db, () => {
        const bal = adjustBalance(db, {
          userId: req.user.id,
          currency: 'DIAMOND',
          delta: -diamonds,
          txType: 'PAYOUT_REQUEST',
          referenceId: transferId,
          note: `Creator payout request ₹${amountInr} to ${upiId}`,
        });

        db.prepare(
          `INSERT INTO payout_requests (
            id, transfer_id, user_id, diamonds_debited, amount_inr, upi_id,
            gateway, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'cashfree_payouts', 'PROCESSING', ?, ?)`
        ).run(`pr_${crypto.randomUUID()}`, transferId, req.user.id, diamonds, amountInr, upiId, now, now);

        return bal;
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }

    try {
      const cfTransfer = await initiateCashfreePayout({
        transferId,
        amountInr,
        upiId,
        user: req.user,
        config,
      });

      db.prepare(
        `UPDATE payout_requests SET cf_transfer_id = ?, status = ?, updated_at = ? WHERE transfer_id = ?`
      ).run(cfTransfer.cfTransferId, cfTransfer.status, new Date().toISOString(), transferId);

      const payout = db.prepare('SELECT * FROM payout_requests WHERE transfer_id = ?').get(transferId);
      return res.status(201).json({
        payout,
        diamondBalance: nextDiamonds,
        mode: cfTransfer.mode,
      });
    } catch (err) {
      // Refund diamonds atomically if gateway call fails synchronously
      runInTransaction(db, () => {
        adjustBalance(db, {
          userId: req.user.id,
          currency: 'DIAMOND',
          delta: diamonds,
          txType: 'PAYOUT_REFUND',
          referenceId: transferId,
          note: `Refund for failed payout ${transferId}`,
        });
        db.prepare(
          "UPDATE payout_requests SET status = 'FAILED', updated_at = ? WHERE transfer_id = ?"
        ).run(new Date().toISOString(), transferId);
      });
      return res.status(err.statusCode || 502).json({ error: err.message });
    }
  });

  // One-time Free 1,000,000 Real Welcome Coins claim for existing/migrated accounts
  router.post('/claim-welcome-coins', requireAuth, (req, res) => {
    const grantCoins = ECONOMY.WELCOME_FREE_COINS || 1000000;
    const now = new Date().toISOString();

    try {
      const coinBalance = runInTransaction(db, () => {
        const fresh = db
          .prepare('SELECT welcome_coins_claimed FROM users WHERE id = ?')
          .get(req.user.id);
        if (fresh?.welcome_coins_claimed) {
          const err = new Error(`Free ${grantCoins.toLocaleString()} Welcome Coins bonus has already been claimed on this account`);
          err.statusCode = 409;
          throw err;
        }

        db.prepare('UPDATE users SET welcome_coins_claimed = 1 WHERE id = ?').run(req.user.id);
        const bal = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: grantCoins,
          txType: 'WELCOME_CLAIM_1M',
          referenceId: `welcome1m_${req.user.id}`,
          note: `One-time Welcome Gift (+${grantCoins.toLocaleString()} Free Real Coins)`,
        });
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 'wallet', '{}', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          req.user.id,
          `🪙 +${grantCoins.toLocaleString()} Free Coins Claimed!`,
          `Your 1-time +${grantCoins.toLocaleString()} Free Real Coins have been added to your Wallet!`,
          now
        );
        return bal;
      });
      res.status(201).json({
        granted: grantCoins,
        coinBalance,
        welcomeCoinsClaimed: true,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // One-time Free Fun Coins into dedicated FUN wallet (strictly separated from Real Coins & Diamonds)
  router.post('/claim-fun-coins', requireAuth, (req, res) => {
    const grantCoins = ECONOMY.FUN_BONUS_COINS || 100000;
    const now = new Date().toISOString();

    try {
      const funCoins = runInTransaction(db, () => {
        const fresh = db
          .prepare('SELECT fun_coins_claimed FROM users WHERE id = ?')
          .get(req.user.id);
        if (fresh?.fun_coins_claimed) {
          const err = new Error(`Free ${grantCoins.toLocaleString()} Fun Coins bonus has already been claimed on this account`);
          err.statusCode = 409;
          throw err;
        }

        db.prepare('UPDATE users SET fun_coins_claimed = 1 WHERE id = ?').run(req.user.id);
        const bal = adjustBalance(db, {
          userId: req.user.id,
          currency: 'FUN',
          delta: grantCoins,
          txType: 'FREE_FUN_BONUS',
          referenceId: `fun_v116_${req.user.id}`,
          note: `One-time Welcome Fun Play Bonus (+${grantCoins.toLocaleString()} Fun Coins — practice games only)`,
        });
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 'games', '{}', 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          req.user.id,
          `🪙 +${grantCoins.toLocaleString()} Fun Coins Added!`,
          `Your 1-time ${grantCoins.toLocaleString()} Fun Coins bonus is ready in your Fun Play Wallet for practice play!`,
          now
        );
        return bal;
      });
      res.status(201).json({
        granted: grantCoins,
        funCoins,
        coinBalance: req.user.coin_balance,
        funCoinsClaimed: true,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Convert Creator Diamonds into Real Coins (5 Diamonds = 1 Coin) OR Fun Coins (1 Diamond = 5 Fun Coins)
  router.post('/exchange-diamonds', requireAuth, (req, res) => {
    const parsed = exchangeDiamondsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const target = parsed.data.target === 'fun' ? 'fun' : 'coin';
    const refId = `d2${target === 'fun' ? 'f' : 'c'}_${crypto.randomUUID()}`;

    if (target === 'fun') {
      const rate = ECONOMY.FUN_COINS_PER_EXCHANGE_DIAMOND || 5;
      const diamondsSpent = parsed.data.diamonds;
      const funAdded = diamondsSpent * rate;
      try {
        const result = runInTransaction(db, () => {
          const diamondBalance = adjustBalance(db, {
            userId: req.user.id,
            currency: 'DIAMOND',
            delta: -diamondsSpent,
            txType: 'DIAMOND_TO_FUN_DEBIT',
            referenceId: refId,
            note: `Converted ${diamondsSpent.toLocaleString()} Diamonds into ${funAdded.toLocaleString()} Fun Coins (1:${rate})`,
          });
          const funCoins = adjustBalance(db, {
            userId: req.user.id,
            currency: 'FUN',
            delta: funAdded,
            txType: 'DIAMOND_TO_FUN_CREDIT',
            referenceId: refId,
            note: `Received ${funAdded.toLocaleString()} Fun Coins from Diamonds`,
          });
          return { diamondBalance, funCoins, coinBalance: req.user.coin_balance };
        });

        return res.status(201).json({
          target,
          diamondsSpent,
          coinsAdded: 0,
          funAdded,
          rate,
          ...result,
        });
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }

    const rate = ECONOMY.DIAMONDS_PER_EXCHANGE_COIN || 5;
    const coinsAdded = Math.floor(parsed.data.diamonds / rate);
    if (coinsAdded < 1) {
      return res.status(400).json({ error: `Minimum ${rate} Diamonds required to convert to 1 Real Coin` });
    }
    const diamondsSpent = coinsAdded * rate;

    try {
      const result = runInTransaction(db, () => {
        const diamondBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'DIAMOND',
          delta: -diamondsSpent,
          txType: 'DIAMOND_TO_COIN_DEBIT',
          referenceId: refId,
          note: `Converted ${diamondsSpent.toLocaleString()} Diamonds into ${coinsAdded.toLocaleString()} Real Coins (Rate ${rate}:1)`,
        });
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: coinsAdded,
          txType: 'DIAMOND_TO_COIN_CREDIT',
          referenceId: refId,
          note: `Received ${coinsAdded.toLocaleString()} Real Coins from Diamonds`,
        });
        return { diamondBalance, coinBalance, funCoins: req.user.fun_coins || 0 };
      });

      res.status(201).json({
        target,
        diamondsSpent,
        coinsAdded,
        funAdded: 0,
        rate,
        ...result,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Direct VIP 1-10 Purchase using Real Coins (or 0 Coins via Sheru Bhai Gop Gop Card)
  router.post('/buy-vip', requireAuth, (req, res) => {
    const targetLevel = Number(req.body?.level || 0);
    const tier = VIP_TIERS.find((t) => t.level === targetLevel);
    if (!tier) {
      return res.status(400).json({ error: 'Select a valid VIP tier (1 to 10)' });
    }
    if ((req.user.vip_level || 0) >= tier.level) {
      return res.status(409).json({ error: `You already hold VIP ${req.user.vip_level}` });
    }
    let usingGopGopCard = false;
    try {
      usingGopGopCard = resolveSheruPaymentMode(req.user, req.body?.paymentMode);
    } catch (err) {
      return res.status(err.statusCode || 403).json({ error: err.message });
    }
    const vipCost = usingGopGopCard ? 0 : tier.coinThreshold;
    const now = new Date().toISOString();
    const refId = `vip_${tier.level}_${Date.now()}`;

    try {
      const outcome = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -vipCost,
          txType: usingGopGopCard ? 'GOP_GOP_VIP_UNLOCK' : 'VIP_PURCHASE',
          referenceId: refId,
          note: usingGopGopCard
            ? `👑 Gop Gop Card ∞ Unlocked ${tier.name} (0 Coins charged)`
            : `Unlocked ${tier.name} directly with ${tier.coinThreshold.toLocaleString()} Real Coins`,
        });
        const pointsNeeded = Math.max(0, tier.coinThreshold - Number(req.user.vip_points || 0));
        const vipState = syncUserVipAndFrames(db, req.user.id, pointsNeeded, tier.level, now);
        const curEnter = String(req.user.equipped_enter_effect || '');
        const nextEnter = curEnter.startsWith('pventry_')
          ? curEnter
          : tier.enterEffectId || `vip_enter_${tier.level}`;
        db.prepare('UPDATE users SET equipped_frame = ?, equipped_enter_effect = ? WHERE id = ?').run(
          tier.frameId,
          nextEnter,
          req.user.id
        );
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'reward', 'profile', ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          req.user.id,
          `👑 Unlocked ${tier.name}!`,
          usingGopGopCard
            ? `Gop Gop Card activated VIP ${tier.level} & exclusive frame at 0 Coins!`
            : `Exclusive ${tier.frameId} & VIP ${tier.level} perks activated and equipped.`,
          JSON.stringify({ vipLevel: tier.level, frameId: tier.frameId, gopGopCard: usingGopGopCard }),
          now
        );
        return { coinBalance, gopGopCardUsed: usingGopGopCard, ...vipState };
      });
      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      return res.status(201).json({
        ...outcome,
        tier,
        user: sanitizeUser(updatedUser, true, getUserBadges(db, req.user.id)),
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  return router;
}
