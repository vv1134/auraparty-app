import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createAppServer } from '../src/app.mjs';

function startTestServer(overrides = {}) {
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auraparty-uploads-'));
  const ctx = createAppServer({
    dbPath: ':memory:',
    jwtSecret: 'test-secret-123',
    cfWebhookSecret: 'cf_whsec_test_999',
    uploadsDir,
    ...overrides,
  });
  return new Promise((resolve) => {
    ctx.server.listen(0, '127.0.0.1', () => {
      const addr = ctx.server.address();
      resolve({
        ...ctx,
        uploadsDir,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        wsUrl: `ws://127.0.0.1:${addr.port}/ws`,
      });
    });
  });
}

async function api(baseUrl, path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('AuraParty full backend lifecycle: Auth, Cashfree Webhook, Atomic Gifting, KYC Payout, Rooms & Safe WS Games', async (t) => {
  const srv = await startTestServer();
  t.after(() => {
    srv.wss.close();
    srv.server.closeAllConnections?.();
    srv.server.close();
    srv.db.close();
    fs.rmSync(srv.uploadsDir, { recursive: true, force: true });
  });

  // 1. Register Sender & Creator Host (with invite code)
  const regCreator = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Priya Host',
      email: 'priya@example.com',
      phone: '+919876543210',
      password: 'password123',
      gender: 'female',
      age: 23,
    },
  });
  assert.equal(regCreator.status, 201);
  const creatorToken = regCreator.data.token;
  const creatorUser = regCreator.data.user;

  const regSender = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Atharv Fan',
      email: 'atharv@example.com',
      phone: '+919876543211',
      password: 'password123',
      gender: 'male',
      age: 24,
      inviteCode: creatorUser.inviteCode,
    },
  });
  assert.equal(regSender.status, 201);
  const senderToken = regSender.data.token;

  // Creator should have received referral Gems (50 welcome + 500 invite) & 1,000,000 Welcome Real Coins
  const creatorMe = await api(srv.baseUrl, '/api/auth/me', { token: creatorToken });
  assert.equal(creatorMe.data.user.gemBalance, 550);
  assert.equal(creatorMe.data.user.coinBalance, 1000000);

  // 2. Cashfree Order Creation + HMAC Webhook Verification (and Replay Protection)
  const orderRes = await api(srv.baseUrl, '/api/wallet/recharge', {
    method: 'POST',
    token: senderToken,
    body: { packageId: 'pkg_500', paymentMethod: 'GPAY' },
  });
  assert.equal(orderRes.status, 201);
  const orderId = orderRes.data.order.order_id;
  assert.equal(orderRes.data.order.coins_total, 22500000);

  const webhookPayload = JSON.stringify({
    data: {
      order: { order_id: orderId },
      payment: { payment_status: 'SUCCESS', payment_group: 'UPI' },
    },
  });
  const ts = String(Date.now());
  const validSig = crypto
    .createHmac('sha256', 'cf_whsec_test_999')
    .update(`${ts}${webhookPayload}`)
    .digest('base64');

  // Bad signature rejected
  const badWebhook = await api(srv.baseUrl, '/api/wallet/webhook/cashfree', {
    method: 'POST',
    headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': 'tampered' },
    body: webhookPayload,
  });
  assert.equal(badWebhook.status, 401);

  // Valid signature credits coins once (1,000,000 welcome + 22,500,000 pack = 23,500,000)
  const goodWebhook = await api(srv.baseUrl, '/api/wallet/webhook/cashfree', {
    method: 'POST',
    headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': validSig },
    body: webhookPayload,
  });
  assert.equal(goodWebhook.status, 200);
  assert.equal(goodWebhook.data.alreadyProcessed, false);
  assert.equal(goodWebhook.data.coinBalance, 23500000);

  // Idempotent replay does NOT double-credit
  const replayWebhook = await api(srv.baseUrl, '/api/wallet/webhook/cashfree', {
    method: 'POST',
    headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': validSig },
    body: webhookPayload,
  });
  assert.equal(replayWebhook.status, 200);
  assert.equal(replayWebhook.data.alreadyProcessed, true);
  assert.equal(replayWebhook.data.coinBalance, 23500000);

  // 3. Creator creates a Room & Sender joins seat 2 and sends a Gift (3000 Coins -> 2100 Diamonds)
  const roomRes = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: creatorToken,
    body: { title: 'Priya Royal Room' },
  });
  assert.equal(roomRes.status, 201);
  const roomId = roomRes.data.room.id;

  const seatRes = await api(srv.baseUrl, `/api/rooms/${roomId}/seats`, {
    method: 'POST',
    token: senderToken,
    body: { seatNumber: 2, action: 'take' },
  });
  assert.equal(seatRes.status, 200);
  assert.equal(seatRes.data.seats[1].user_id, regSender.data.user.id);

  // Self-gift rejected
  const selfGift = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: senderToken,
    body: { roomId, recipientId: regSender.data.user.id, giftId: 'gift_rose', quantity: 1 },
  });
  assert.equal(selfGift.status, 400);

  // Valid gift to creator (4,000,000 Coins -> 2,400,000 Creator Diamonds @ 60%, zero-arbitrage)
  const giftRes = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: senderToken,
    body: { roomId, recipientId: creatorUser.id, giftId: 'gift_bag', quantity: 1 },
  });
  assert.equal(giftRes.status, 201);
  assert.equal(giftRes.data.senderCoinBalance, 19500000);
  assert.equal(giftRes.data.creatorDiamonds, 2400000);
  assert.equal(giftRes.data.recipientDiamondBalance, 2400000);

  // 4. Cash Payout is restricted to Verified Agency Owners only (1,00,000 💎 = ₹800 -> 125 💎 = ₹1)
  const nonAgencyOwnerPayout = await api(srv.baseUrl, '/api/wallet/payout', {
    method: 'POST',
    token: creatorToken,
    body: { diamonds: 10000, upiId: 'priya@okicici' },
  });
  assert.equal(nonAgencyOwnerPayout.status, 403);

  // Creator uses welcome Coins + seeded balance (3,000,000 fee) to open their Agency, then verify KYC -> unverified vs verified payout
  srv.db.prepare('UPDATE users SET coin_balance = coin_balance + 3000000 WHERE id = ?').run(creatorUser.id);
  const createAgencyRes = await api(srv.baseUrl, '/api/agency/create', {
    method: 'POST',
    token: creatorToken,
    body: { name: 'Priya Star Agency' },
  });
  assert.equal(createAgencyRes.status, 201);

  const unverifiedPayout = await api(srv.baseUrl, '/api/wallet/payout', {
    method: 'POST',
    token: creatorToken,
    body: { diamonds: 10000, upiId: 'priya@okicici' },
  });
  assert.equal(unverifiedPayout.status, 403);

  const kycRes = await api(srv.baseUrl, '/api/auth/kyc', {
    method: 'POST',
    token: creatorToken,
    body: { panNumber: 'ABCDE1234F', upiId: 'priya@okicici' },
  });
  assert.equal(kycRes.status, 200);
  assert.equal(kycRes.data.user.kycStatus, 'verified');

  // Withdraw 15,000 Diamonds -> ₹120 (remaining 2,385,000)
  const payoutRes = await api(srv.baseUrl, '/api/wallet/payout', {
    method: 'POST',
    token: creatorToken,
    body: { diamonds: 15000 },
  });
  assert.equal(payoutRes.status, 201);
  assert.equal(payoutRes.data.payout.amount_inr, 120);
  assert.equal(payoutRes.data.diamondBalance, 2385000);

  // 5. Discover Posts, Daily Check-in, and Messages Records
  const postRes = await api(srv.baseUrl, '/api/discover/posts', {
    method: 'POST',
    token: creatorToken,
    body: { topic: 'Party', content: 'Trivia session starting soon!' },
  });
  assert.equal(postRes.status, 201);
  const likeRes = await api(srv.baseUrl, `/api/discover/posts/${postRes.data.post.id}/like`, {
    method: 'POST',
    token: senderToken,
  });
  assert.equal(likeRes.status, 200);
  assert.equal(likeRes.data.likesCount, 1);

  const checkinRes = await api(srv.baseUrl, '/api/rewards/checkin', {
    method: 'POST',
    token: senderToken,
  });
  assert.equal(checkinRes.status, 200);
  assert.equal(checkinRes.data.rewardGems, 100);

  const msgSummary = await api(srv.baseUrl, '/api/messages/summary', { token: creatorToken });
  assert.equal(msgSummary.status, 200);
  assert.ok(msgSummary.data.rewardRecords.length >= 3);

  // 6. Real-time WebSocket Chat + Safe Mini-Games (Live Quiz & 1v1 Tic-Tac-Toe)
  const ws1 = new WebSocket(`${srv.wsUrl}?token=${creatorToken}`);
  const ws2 = new WebSocket(`${srv.wsUrl}?token=${senderToken}`);

  await Promise.all([
    new Promise((r) => ws1.once('open', r)),
    new Promise((r) => ws2.once('open', r)),
  ]);

  const waitForMsg = (ws, predicate) =>
    new Promise((resolve) => {
      const handler = (raw) => {
        const parsed = JSON.parse(raw.toString('utf8'));
        if (predicate(parsed)) {
          ws.off('message', handler);
          resolve(parsed);
        }
      };
      ws.on('message', handler);
    });

  const joined1 = waitForMsg(ws1, (m) => m.type === 'game_state');
  const joined2 = waitForMsg(ws2, (m) => m.type === 'game_state');
  ws1.send(JSON.stringify({ type: 'join_room', roomId }));
  ws2.send(JSON.stringify({ type: 'join_room', roomId }));
  await Promise.all([joined1, joined2]);

  const chatPromise = waitForMsg(ws2, (m) => m.type === 'chat_message' && m.message?.content === 'Namaste everyone!');
  ws1.send(JSON.stringify({ type: 'chat', content: 'Namaste everyone!' }));
  const chatEvent = await chatPromise;
  assert.equal(chatEvent.message.sender_name, 'Priya Host');

  const quizPromise = waitForMsg(ws2, (m) => m.type === 'game_state' && m.games?.quiz?.active === true);
  ws1.send(JSON.stringify({ type: 'quiz_start' }));
  const quizState = await quizPromise;
  assert.equal(quizState.games.quiz.question.id, 'q1');

  const tttStartPromise = waitForMsg(ws2, (m) => m.type === 'game_state' && m.games?.ttt?.active === true);
  ws1.send(JSON.stringify({ type: 'ttt_start' }));
  await tttStartPromise;

  const tttJoinPromise = waitForMsg(ws1, (m) => m.type === 'game_state' && m.games?.ttt?.playerO !== null);
  ws2.send(JSON.stringify({ type: 'ttt_join' }));
  const tttState = await tttJoinPromise;
  assert.equal(tttState.games.ttt.playerO.name, 'Atharv Fan');

  // WebRTC Voice Signaling Relay (hello -> offer -> answer -> speaking)
  const rtcHelloPromise = waitForMsg(
    ws2,
    (m) => m.type === 'rtc_hello' && m.fromUserId === creatorUser.id && m.hasMic === true
  );
  ws1.send(JSON.stringify({ type: 'rtc_hello', hasMic: true }));
  await rtcHelloPromise;

  const rtcOfferPromise = waitForMsg(
    ws2,
    (m) => m.type === 'rtc_offer' && m.fromUserId === creatorUser.id
  );
  ws1.send(
    JSON.stringify({
      type: 'rtc_offer',
      targetUserId: regSender.data.user.id,
      sdp: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' },
    })
  );
  const relayedOffer = await rtcOfferPromise;
  assert.equal(relayedOffer.sdp.type, 'offer');

  const rtcSpeakPromise = waitForMsg(
    ws2,
    (m) => m.type === 'rtc_speaking' && m.userId === creatorUser.id && m.isSpeaking === true
  );
  ws1.send(JSON.stringify({ type: 'rtc_speaking', isSpeaking: true }));
  await rtcSpeakPromise;

  // Free On-Seat Animation (resolves seated sender seat_number automatically & broadcasts reactionId)
  const seatReactPromise = waitForMsg(
    ws1,
    (m) => m.type === 'reaction' && m.reactionId === 'clap' && m.seatNumber === 2
  );
  ws2.send(JSON.stringify({ type: 'reaction', reactionId: 'clap', emoji: '👏' }));
  const seatReactEvent = await seatReactPromise;
  assert.equal(seatReactEvent.targetUserId, regSender.data.user.id);

  ws1.terminate();
  ws2.terminate();

  // Profile Photo Upload + Network Info
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const avatarRes = await api(srv.baseUrl, '/api/auth/avatar', {
    method: 'POST',
    token: creatorToken,
    body: { imageDataUrl: `data:image/png;base64,${tinyPngBase64}` },
  });
  assert.equal(avatarRes.status, 200);
  assert.ok(avatarRes.data.avatarUrl.startsWith('/uploads/'));

  const fetchedAvatar = await fetch(`${srv.baseUrl}${avatarRes.data.avatarUrl}`);
  assert.equal(fetchedAvatar.status, 200);

  const netRes = await api(srv.baseUrl, '/api/network-info', { token: creatorToken });
  assert.equal(netRes.status, 200);
  assert.ok(Array.isArray(netRes.data.urls));

  // 7. Admin Login, RBAC Enforcement, KYC Review, Payout Refund & Notice Broadcast
  const nonAdminLogin = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'priya@example.com', password: 'password123', asAdmin: true },
  });
  assert.equal(nonAdminLogin.status, 403);

  const nonAdminAccess = await api(srv.baseUrl, '/api/admin/overview', { token: creatorToken });
  assert.equal(nonAdminAccess.status, 403);

  const adminLogin = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@auraparty.app', password: 'Admin@Aura2026', asAdmin: true },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'super_admin');
  const adminToken = adminLogin.data.token;

  const overview = await api(srv.baseUrl, '/api/admin/overview', { token: adminToken });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.stats.paidInr, 500);

  // Admin rejects payout -> atomically refunds 15000 Diamonds back to creator (2385000 + 15000 = 2400000)
  const payoutReject = await api(srv.baseUrl,
    `/api/admin/payouts/${payoutRes.data.payout.id}`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'FAILED' },
    }
  );
  assert.equal(payoutReject.status, 200);
  assert.equal(payoutReject.data.payout.status, 'FAILED');

  const creatorAfterRefund = await api(srv.baseUrl, '/api/auth/me', { token: creatorToken });
  assert.equal(creatorAfterRefund.data.user.diamondBalance, 2400000);

  const noticeRes = await api(srv.baseUrl, '/api/admin/notices', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Maintenance Window', body: 'Scheduled security update tonight.' },
  });
  assert.equal(noticeRes.status, 201);

  // 8. Verify 50+ Gifts Catalog, Admin Grant Coins, and Admin Ban/Unban
  const giftsCatalogRes = await api(srv.baseUrl, '/api/gifts', { token: senderToken });
  assert.equal(giftsCatalogRes.status, 200);
  assert.ok(giftsCatalogRes.data.gifts.length >= 50);

  const grantRes = await api(srv.baseUrl, `/api/admin/users/${regSender.data.user.id}/coins`, {
    method: 'POST',
    token: adminToken,
    body: { delta: 10000, note: 'Test support credit' },
  });
  assert.equal(grantRes.status, 200);
  assert.equal(grantRes.data.coinBalance, 19510000);

  const banRes = await api(srv.baseUrl, `/api/admin/users/${regSender.data.user.id}/ban`, {
    method: 'POST',
    token: adminToken,
    body: { banned: true, reason: 'Test suspension' },
  });
  assert.equal(banRes.status, 200);

  const bannedMe = await api(srv.baseUrl, '/api/auth/me', { token: senderToken });
  assert.equal(bannedMe.status, 403);

  const unbanRes = await api(srv.baseUrl, `/api/admin/users/${regSender.data.user.id}/ban`, {
    method: 'POST',
    token: adminToken,
    body: { banned: false },
  });
  assert.equal(unbanRes.status, 200);

  const restoredMe = await api(srv.baseUrl, '/api/auth/me', { token: senderToken });
  assert.equal(restoredMe.status, 200);

  // 9. Deduct Coins, Permissions Restrictions, Multi-Admin, Platform Revenue & Withdraw, Room Kick
  const deductRes = await api(srv.baseUrl, `/api/admin/users/${regSender.data.user.id}/coins`, {
    method: 'POST',
    token: adminToken,
    body: { currency: 'COIN', delta: -5000, note: 'Test deduct' },
  });
  assert.equal(deductRes.status, 200);
  assert.equal(deductRes.data.coinBalance, 19505000);

  // Restrict permissions -> enforce 403 -> restore
  const permRestrict = await api(
    srv.baseUrl,
    `/api/admin/users/${regSender.data.user.id}/permissions`,
    {
      method: 'PATCH',
      token: adminToken,
      body: { canGift: false, canSpeak: false, canCreateRoom: false },
    }
  );
  assert.equal(permRestrict.status, 200);

  const blockedGift = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: senderToken,
    body: { roomId, recipientId: creatorUser.id, giftId: 'gift_rose', quantity: 1 },
  });
  assert.equal(blockedGift.status, 403);

  const blockedSeat = await api(srv.baseUrl, `/api/rooms/${roomId}/seats`, {
    method: 'POST',
    token: senderToken,
    body: { seatNumber: 3, action: 'take' },
  });
  assert.equal(blockedSeat.status, 403);

  const blockedRoom = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: senderToken,
    body: { title: 'Blocked Room' },
  });
  assert.equal(blockedRoom.status, 403);

  // Host kicks Seat 2 & updates announcement
  const kickRes = await api(srv.baseUrl, `/api/rooms/${roomId}/kick-seat`, {
    method: 'POST',
    token: creatorToken,
    body: { seatNumber: 2 },
  });
  assert.equal(kickRes.status, 200);

  const annRes = await api(srv.baseUrl, `/api/rooms/${roomId}/announcement`, {
    method: 'PATCH',
    token: creatorToken,
    body: { announcement: 'Updated live room rules!' },
  });
  assert.equal(annRes.status, 200);

  // Platform 40% Commission (1,600,000 Coins = ₹40 @ 40,000 Coins/₹1) & Admin Withdrawal
  const revBefore = await api(srv.baseUrl, '/api/admin/revenue', { token: adminToken });
  assert.equal(revBefore.status, 200);
  assert.equal(revBefore.data.summary.totalCommissionInr, 40);
  assert.equal(revBefore.data.summary.availableInr, 40);

  const overWithdraw = await api(srv.baseUrl, '/api/admin/revenue/withdraw', {
    method: 'POST',
    token: adminToken,
    body: { amountInr: 150, upiId: 'owner@okicici' },
  });
  assert.equal(overWithdraw.status, 400);

  const adminWithdraw = await api(srv.baseUrl, '/api/admin/revenue/withdraw', {
    method: 'POST',
    token: adminToken,
    body: { amountInr: 25, upiId: 'owner@okicici' },
  });
  assert.equal(adminWithdraw.status, 201);
  assert.equal(adminWithdraw.data.summary.availableInr, 15);

  // Multi-Admin: Create Co-Admin, log in as Co-Admin, verify Co-Admin can moderate but cannot withdraw owner revenue
  const createCoAdmin = await api(srv.baseUrl, '/api/admin/admins', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Co Admin',
      email: 'coadmin@auraparty.app',
      phone: '+919911223344',
      password: 'CoAdmin@2026',
    },
  });
  assert.equal(createCoAdmin.status, 201);
  assert.equal(createCoAdmin.data.admin.role, 'admin');

  const coAdminLogin = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'coadmin@auraparty.app', password: 'CoAdmin@2026', asAdmin: true },
  });
  assert.equal(coAdminLogin.status, 200);
  assert.equal(coAdminLogin.data.user.role, 'admin');

  const coAdminOverview = await api(srv.baseUrl, '/api/admin/overview', {
    token: coAdminLogin.data.token,
  });
  assert.equal(coAdminOverview.status, 200);

  const coAdminWithdrawBlocked = await api(srv.baseUrl, '/api/admin/revenue/withdraw', {
    method: 'POST',
    token: coAdminLogin.data.token,
    body: { amountInr: 10, upiId: 'coadmin@okicici' },
  });
  assert.equal(coAdminWithdrawBlocked.status, 403);
});
