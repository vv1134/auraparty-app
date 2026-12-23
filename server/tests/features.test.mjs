import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createAppServer } from '../src/app.mjs';

function startTestServer() {
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auraparty-feat-'));
  const ctx = createAppServer({ dbPath: ':memory:', jwtSecret: 'feat-secret', uploadsDir });
  return new Promise((resolve) => {
    ctx.server.listen(0, '127.0.0.1', () => {
      const addr = ctx.server.address();
      resolve({ ...ctx, uploadsDir, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function api(baseUrl, urlPath, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
}

test('Store, 9 Games (Practice + Coins), Agency/Host Kendra, Lucky Bag, Rocket, Tiered Gifts & Notifications', async (t) => {
  const srv = await startTestServer();
  t.after(() => {
    srv.aiCast?.stopAiCast?.();
    srv.wss.close();
    srv.server.closeAllConnections?.();
    srv.server.close();
    srv.db.close();
    fs.rmSync(srv.uploadsDir, { recursive: true, force: true });
  });

  const hostRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Host Anik', email: 'anik@example.com', phone: '+919811111111', password: 'password123', gender: 'male', age: 25 },
  });
  const fanRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Fan Atharv', email: 'fan@example.com', phone: '+919822222222', password: 'password123', gender: 'male', age: 24 },
  });
  assert.equal(hostRes.status, 201);
  assert.equal(fanRes.status, 201);

  const hostToken = hostRes.data.token;
  const fanToken = fanRes.data.token;
  const hostId = hostRes.data.user.id;
  const fanId = fanRes.data.user.id;

  // New accounts receive 1,000,000 Welcome Coins automatically; seed extra for store/gift/agency checks
  assert.equal(hostRes.data.user.coinBalance, 1000000);
  assert.equal(fanRes.data.user.coinBalance, 1000000);
  srv.db.prepare('UPDATE users SET coin_balance = 80000000 WHERE id = ?').run(fanId);

  // 1. Store buy + equip + custom ID + New Gift & Welcome Mount catalogs
  const storeCatRes = await api(srv.baseUrl, '/api/store', { token: fanToken });
  assert.equal(storeCatRes.status, 200);
  for (const eid of ['enter_butterfly', 'enter_royal_chariot', 'enter_love_car', 'enter_neon_phoenix']) {
    assert.ok(storeCatRes.data.catalog.some((x) => x.id === eid), `Missing store entrance ${eid}`);
  }
  const giftsCatRes = await api(srv.baseUrl, '/api/gifts', { token: fanToken });
  assert.equal(giftsCatRes.status, 200);
  for (const gid of ['gift_kiss', 'gift_lucky_clover', 'gift_magic_wand', 'gift_ferris_wheel']) {
    assert.ok(giftsCatRes.data.gifts.some((x) => x.id === gid), `Missing gift ${gid}`);
  }

  const buyRes = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: fanToken,
    body: { itemId: 'frame_golden_laurel', autoEquip: true },
  });
  assert.equal(buyRes.status, 201);
  assert.equal(buyRes.data.user.equippedFrame, 'frame_golden_laurel');

  const buyEnterRes = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: fanToken,
    body: { itemId: 'enter_butterfly', autoEquip: true },
  });
  assert.equal(buyEnterRes.status, 201);
  assert.equal(buyEnterRes.data.user.equippedEnterEffect, 'enter_butterfly');

  const cidRes = await api(srv.baseUrl, '/api/store/custom-id', {
    method: 'POST',
    token: fanToken,
    body: { customUid: '10000001' },
  });
  assert.equal(cidRes.status, 200);
  assert.equal(cidRes.data.user.customUid, '10000001');

  // 2. All 11 games work in practice mode AND real coin mode (min bet 30,000 Coins)
  const gameIds = ['royal_roulette', 'mines', 'greedy_cat', 'lucky_olympus', 'lion_tiger', 'crash', 'fishing', 'slot_frenzy', 'chicken_cross', 'teen_patti', 'ludo'];
  for (const gameId of gameIds) {
    const pRes = await api(srv.baseUrl, '/api/games/play', {
      method: 'POST',
      token: fanToken,
      body: { gameId, betAmount: 30000, practice: true },
    });
    assert.equal(pRes.status, 200);
    assert.equal(pRes.data.practice, true);
  }
  const lowBetRejected = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: fanToken,
    body: { gameId: 'greedy_cat', betAmount: 15000, currency: 'COIN', practice: false, choice: { selectedId: 'tomato' } },
  });
  assert.equal(lowBetRejected.status, 400);

  const coinGame = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: fanToken,
    body: { gameId: 'greedy_cat', betAmount: 30000, currency: 'COIN', practice: false, choice: { selectedId: 'tomato' } },
  });
  assert.equal(coinGame.status, 201);

  const tpPotGame = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: fanToken,
    body: { gameId: 'teen_patti', betAmount: 30000, practice: true, choice: { pot: 'B' } },
  });
  assert.equal(tpPotGame.status, 200);
  assert.equal(tpPotGame.data.detail?.mode, 'three_pots');
  assert.equal(tpPotGame.data.detail?.chosenPot, 'B');
  assert.ok(['A', 'B', 'C'].includes(tpPotGame.data.detail?.winnerPot));
  assert.equal(tpPotGame.data.detail?.pots?.A?.cards?.length, 3);
  assert.equal(tpPotGame.data.detail?.pots?.B?.cards?.length, 3);
  assert.equal(tpPotGame.data.detail?.pots?.C?.cards?.length, 3);

  const gamesSummary = await api(srv.baseUrl, '/api/games/summary', { token: fanToken });
  assert.equal(gamesSummary.status, 200);
  assert.equal(gamesSummary.data.games.length, 11);

  // 3. Room Levels (Lv.1 locks -> Lv.3 Celebrity Seat & Lucky Bag -> Lv.5 Cinema) + Tiered Gift + Rocket progression
  const roomRes = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostToken,
    body: { title: 'Yuzi Royal Mic' },
  });
  const roomId = roomRes.data.room.id;
  assert.equal(roomRes.data.room.room_level, 1);

  // Starter Lv.1 room blocks Lv.2 theme & Lv.3 lucky bag until room levels up
  const blockedTheme = await api(srv.baseUrl, `/api/rooms/${roomId}/theme`, {
    method: 'PATCH',
    token: hostToken,
    body: { themeId: 'royal_gold' },
  });
  assert.equal(blockedTheme.status, 403);

  const blockedBag = await api(srv.baseUrl, `/api/rooms/${roomId}/lucky-bag`, {
    method: 'POST',
    token: fanToken,
    body: { totalCoins: 1000, totalSlots: 3 },
  });
  assert.equal(blockedBag.status, 403);

  // Send Royal Gift -> levels up room via real gifting heat!
  const giftRes = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: fanToken,
    body: { roomId, recipientId: hostId, giftId: 'gift_crown', quantity: 5 },
  });
  assert.equal(giftRes.status, 201);
  assert.equal(giftRes.data.giftTier, 'S');
  assert.ok(giftRes.data.rocket.progress_coins >= 25000);
  assert.ok(giftRes.data.roomLevel >= 3);

  // Lv.3 unlocked Lucky Bag, Theme, and Celebrity Seat (#8)
  const unlockedTheme = await api(srv.baseUrl, `/api/rooms/${roomId}/theme`, {
    method: 'PATCH',
    token: hostToken,
    body: { themeId: 'royal_gold' },
  });
  assert.equal(unlockedTheme.status, 200);

  const celebRes = await api(srv.baseUrl, `/api/rooms/${roomId}/seat-control`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'toggle_celebrity' },
  });
  assert.equal(celebRes.status, 200);
  assert.equal(celebRes.data.celebritySeatEnabled, true);

  const bagRes = await api(srv.baseUrl, `/api/rooms/${roomId}/lucky-bag`, {
    method: 'POST',
    token: fanToken,
    body: { totalCoins: 100000, totalSlots: 3 },
  });
  assert.equal(bagRes.status, 201);

  const openBagRes = await api(srv.baseUrl, `/api/rooms/${roomId}/lucky-bag/${bagRes.data.bag.id}/open`, {
    method: 'POST',
    token: hostToken,
  });
  assert.equal(openBagRes.status, 200);
  assert.ok(openBagRes.data.coinsWon >= 1);

  // 4. Host Kendra & Agency (Aapka Apna Pariwar 7150)
  const joinAg = await api(srv.baseUrl, '/api/agency/join', {
    method: 'POST',
    token: fanToken,
    body: { agencyCode: '7150' },
  });
  assert.equal(joinAg.status, 200);
  assert.equal(joinAg.data.agency.agency_code, '7150');

  const hc = await api(srv.baseUrl, '/api/agency/host-center', { token: hostToken });
  assert.equal(hc.status, 200);
  assert.ok(hc.data.hostCenter.hostPoints >= 350);

  // 5. Notifications mark-all-read & 1-Time Fun Coins Wallet (strictly separated from Real Coins)
  const msgSummary = await api(srv.baseUrl, '/api/messages/summary', { token: hostToken });
  assert.ok(msgSummary.data.notices.length >= 1);
  const readAll = await api(srv.baseUrl, '/api/messages/notices/read-all', { method: 'POST', token: hostToken });
  assert.equal(readAll.status, 200);

  const funClaim = await api(srv.baseUrl, '/api/wallet/claim-fun-coins', { method: 'POST', token: fanToken });
  assert.equal(funClaim.status, 201);
  assert.equal(funClaim.data.granted, 10000000);
  assert.equal(funClaim.data.funCoins, 10000000);

  // Second Fun Coins claim MUST be blocked (1-time per account!)
  const secondFunClaim = await api(srv.baseUrl, '/api/wallet/claim-fun-coins', { method: 'POST', token: fanToken });
  assert.equal(secondFunClaim.status, 409);

  // Play Greedy Cat Multi-Apply (Salad + Tomato + Non-Veg) using FUN Wallet
  const greedyFun = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: fanToken,
    body: {
      gameId: 'greedy_cat',
      betAmount: 40000,
      currency: 'FUN',
      practice: false,
      choice: { stakes: { salad: 20000, tomato: 10000, nonveg: 10000 } },
    },
  });
  assert.equal(greedyFun.status, 201);
  assert.equal(greedyFun.data.currency, 'FUN');

  // 6. Badges System: Apply with Real Coins -> Admin Approves Merchant -> Merchant Sells Real Coins by UID -> Admin Audit Ledger
  const badgeApply = await api(srv.baseUrl, '/api/badges/apply', {
    method: 'POST',
    token: fanToken,
    body: { badgeId: 'merchant', reason: 'Verified coin seller business' },
  });
  assert.equal(badgeApply.status, 201);

  const adminLogin = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@auraparty.app', password: 'Admin@Aura2026', asAdmin: true },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.uid, '100');
  assert.equal(adminLogin.data.user.charmScore, 0);
  assert.equal(adminLogin.data.user.coinBalance, 0);
  assert.equal(adminLogin.data.user.vipLevel, 0);
  assert.equal(adminLogin.data.user.userLevel, 1);
  assert.equal(adminLogin.data.user.equippedFrame, 'vip_frame_super_admin');
  assert.equal(adminLogin.data.user.equippedEnterEffect, 'vip_enter_super_admin');
  assert.equal(adminLogin.data.user.coverUrl, '/assets/art/cover_super_admin_sovereign.jpg');
  assert.equal(adminLogin.data.user.isInfinityLevel, true);
  assert.equal(adminLogin.data.user.welcomeCoinsClaimed, false);
  const adminToken = adminLogin.data.token;
  const adminRooms = await api(srv.baseUrl, '/api/rooms?tab=mine', { token: adminToken });
  assert.equal(adminRooms.status, 200);
  assert.ok(adminRooms.data.rooms.some((r) => r.room_code === '100' && r.room_level === 5));

  const appApprove = await api(srv.baseUrl, `/api/admin/badges/applications/${badgeApply.data.application.id}`, {
    method: 'POST',
    token: adminToken,
    body: { status: 'approved', reviewNote: 'Merchant approved' },
  });
  assert.equal(appApprove.status, 200);

  const grantOfficial = await api(srv.baseUrl, `/api/admin/users/${hostId}/badges`, {
    method: 'POST',
    token: adminToken,
    body: { badgeId: 'official', action: 'grant' },
  });
  assert.equal(grantOfficial.status, 200);
  assert.ok(grantOfficial.data.badges.some((b) => b.badge_id === 'official'));

  // Merchant sells 4,000,000 Real Coins to Host by UID -> Auto-unlocks VIP 1 & VIP 1 Frame!
  srv.db.prepare('UPDATE users SET coin_balance = coin_balance + 5000000 WHERE id = ?').run(fanId);
  const hostMeBefore = await api(srv.baseUrl, '/api/auth/me', { token: hostToken });
  const merchantSell = await api(srv.baseUrl, '/api/badges/merchant-sell', {
    method: 'POST',
    token: fanToken,
    body: { buyerUid: hostMeBefore.data.user.uid, amountCoins: 4000000, note: 'Test VIP1 recharge purchase' },
  });
  assert.equal(merchantSell.status, 201);
  assert.equal(merchantSell.data.buyerCoinBalance, hostMeBefore.data.user.coinBalance + 4000000);
  assert.equal(merchantSell.data.buyer.vipLevel, 1);

  // Admin real-time ledger records Merchant transfer
  const adminLedger = await api(srv.baseUrl, '/api/admin/ledger', { token: adminToken });
  assert.equal(adminLedger.status, 200);
  assert.ok(adminLedger.data.merchantTransfers.length >= 1);

  // 7. Room Logo, Rules, Mic Seat Lock & Global UID Search + Full Profile + Photo Moments + Conversations
  const roomSettings = await api(srv.baseUrl, `/api/rooms/${roomId}/settings`, {
    method: 'PATCH',
    token: hostToken,
    body: { logoUrl: 'lion_gold', rules: '1. Be kind! 2. Have fun!', title: 'Yuzi Royal Lounge' },
  });
  assert.equal(roomSettings.status, 200);
  assert.equal(roomSettings.data.room.logo_url, 'lion_gold');
  assert.equal(roomSettings.data.room.rules, '1. Be kind! 2. Have fun!');

  // Lock seat 4 -> guest cannot sit -> unlock seat 4
  const lockSeat = await api(srv.baseUrl, `/api/rooms/${roomId}/seat-control`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'lock', seatNumber: 4 },
  });
  assert.equal(lockSeat.status, 200);
  assert.equal(lockSeat.data.seats[3].is_locked, 1);

  const deniedLocked = await api(srv.baseUrl, `/api/rooms/${roomId}/seats`, {
    method: 'POST',
    token: fanToken,
    body: { seatNumber: 4, action: 'take' },
  });
  assert.equal(deniedLocked.status, 403);

  // Follow host + upload Moment photo + search by UID + inspect Full Profile
  await api(srv.baseUrl, `/api/auth/follow/${hostId}`, { method: 'POST', token: fanToken });
  const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const photoPost = await api(srv.baseUrl, '/api/discover/posts', {
    method: 'POST',
    token: hostToken,
    body: { topic: 'Party', content: 'Stage check photo!', imageDataUrl: `data:image/png;base64,${tinyPng}` },
  });
  assert.equal(photoPost.status, 201);
  assert.ok(photoPost.data.post.image_url.startsWith('/uploads/'));

  const searchRes = await api(srv.baseUrl, `/api/auth/search?q=${encodeURIComponent(hostMeBefore.data.user.uid)}`, { token: fanToken });
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.data.users.some((u) => u.id === hostId));

  const roomSearch = await api(srv.baseUrl, `/api/auth/search?q=${encodeURIComponent(roomSettings.data.room.room_code)}`, { token: fanToken });
  assert.equal(roomSearch.status, 200);
  assert.ok(roomSearch.data.rooms.some((r) => r.id === roomId));

  const fullProfile = await api(srv.baseUrl, `/api/auth/profile/${hostId}`, { token: fanToken });
  assert.equal(fullProfile.status, 200);
  assert.equal(fullProfile.data.isFollowing, true);
  assert.equal(fullProfile.data.followersCount, 1);
  assert.ok(fullProfile.data.giftSummary.giftWall.length >= 1);
  assert.ok(fullProfile.data.giftSummary.sentByViewerCoins >= 500);
  assert.ok(fullProfile.data.posts.length >= 1);

  const verRes = await api(srv.baseUrl, '/api/version');
  assert.equal(verRes.status, 200);
  assert.equal(verRes.data.ok, true);

  // 8. Account Backup & Seamless Restore across Ephemeral Server DB Wipe
  const meWithBackup = await api(srv.baseUrl, '/api/auth/me', { token: fanToken });
  assert.ok(meWithBackup.data.recoveryBlob);
  assert.equal(meWithBackup.data.user.funCoinsClaimed, true);
  const savedUid = meWithBackup.data.user.uid;
  const savedCoins = meWithBackup.data.user.coinBalance;
  const savedFunCoins = meWithBackup.data.user.funCoins;

  // Simulate ephemeral Render SQLite reset removing user row
  srv.db.prepare('DELETE FROM users WHERE id = ?').run(fanId);
  const afterWipeMe = await api(srv.baseUrl, '/api/auth/me', { token: fanToken });
  assert.equal(afterWipeMe.status, 401);

  const restoreRes = await api(srv.baseUrl, '/api/auth/restore-account', {
    method: 'POST',
    body: { recoveryBlob: meWithBackup.data.recoveryBlob },
  });
  assert.equal(restoreRes.status, 200);
  assert.equal(restoreRes.data.restored, true);
  assert.equal(restoreRes.data.user.uid, savedUid);
  assert.equal(restoreRes.data.user.coinBalance, savedCoins);
  assert.equal(restoreRes.data.user.funCoins, savedFunCoins);
  assert.equal(restoreRes.data.user.funCoinsClaimed, true);
  assert.equal(restoreRes.data.user.equippedFrame, 'frame_golden_laurel');

  // Verify email+password login with device recoveryBlob also seamlessly restores wiped account
  srv.db.prepare('DELETE FROM users WHERE id = ?').run(fanId);
  const loginRecoverRes = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: {
      email: 'fan@example.com',
      password: 'password123',
      recoveryBlob: meWithBackup.data.recoveryBlob,
    },
  });
  assert.equal(loginRecoverRes.status, 200);
  assert.equal(loginRecoverRes.data.user.uid, savedUid);
  assert.equal(loginRecoverRes.data.user.coinBalance, savedCoins);

  // 9. Super Merchant hierarchy, WhatsApp number, CP Relationship (10k Coins) & Room Admin Kick/Ban
  const superMGrant = await api(srv.baseUrl, `/api/admin/users/${fanId}/badges`, {
    method: 'POST',
    token: adminToken,
    body: { badgeId: 'super_merchant', action: 'grant' },
  });
  assert.equal(superMGrant.status, 200);
  assert.ok(superMGrant.data.badges.some((b) => b.badge_id === 'super_merchant'));

  const waSave = await api(srv.baseUrl, '/api/badges/whatsapp', {
    method: 'PATCH',
    token: fanToken,
    body: { whatsappNumber: '+919876543210' },
  });
  assert.equal(waSave.status, 200);
  assert.equal(waSave.data.whatsappNumber, '+919876543210');

  const appointMerchant = await api(srv.baseUrl, '/api/badges/super-merchant-appoint', {
    method: 'POST',
    token: fanToken,
    body: { targetUid: hostMeBefore.data.user.uid },
  });
  assert.equal(appointMerchant.status, 201);

  // CP relationship proposal (3,000,000 Coins) -> Host proposes to Fan -> Fan accepts
  srv.db.prepare('UPDATE users SET coin_balance = coin_balance + 3500000 WHERE id = ?').run(hostId);
  const cpPropose = await api(srv.baseUrl, '/api/relationships/propose', {
    method: 'POST',
    token: hostToken,
    body: { targetUserId: fanId, relType: 'cp' },
  });
  assert.equal(cpPropose.status, 201);

  const cpAccept = await api(srv.baseUrl, `/api/relationships/${cpPropose.data.relationship.id}/respond`, {
    method: 'POST',
    token: fanToken,
    body: { accept: true },
  });
  assert.equal(cpAccept.status, 200);
  assert.equal(cpAccept.data.relationship.status, 'active');

  const hostProfileWithCp = await api(srv.baseUrl, `/api/auth/profile/${hostId}`, { token: fanToken });
  assert.ok(hostProfileWithCp.data.relationships.some((r) => r.rel_type === 'cp' && r.partner_id === fanId));

  // Room Admin promote & ban protection
  const promoAdmin = await api(srv.baseUrl, `/api/rooms/${roomId}/moderate`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'promote_admin', targetUserId: fanId },
  });
  assert.equal(promoAdmin.status, 200);
  assert.ok(promoAdmin.data.roomAdmins.some((a) => a.user_id === fanId));

  // Promoted Room Admin CANNOT ban/kick the Room Owner!
  const banOwnerFail = await api(srv.baseUrl, `/api/rooms/${roomId}/moderate`, {
    method: 'POST',
    token: fanToken,
    body: { action: 'ban_room', targetUserId: hostId },
  });
  assert.equal(banOwnerFail.status, 403);

  // Direct VIP 3 Purchase (20,000,000 Coins) + VIP 3 Profile Privacy + VIP 10 Anti-Kick
  srv.db.prepare('UPDATE users SET coin_balance = 25000000 WHERE id = ?').run(hostId);
  const buyVip3 = await api(srv.baseUrl, '/api/wallet/buy-vip', {
    method: 'POST',
    token: hostToken,
    body: { level: 3 },
  });
  assert.equal(buyVip3.status, 201);
  assert.equal(buyVip3.data.vipLevel, 3);
  assert.equal(buyVip3.data.user.equippedFrame, 'vip_frame_3');

  const privEnable = await api(srv.baseUrl, '/api/auth/privacy', {
    method: 'PATCH',
    token: hostToken,
    body: { vipHideProfile: true, preferredLanguage: 'hi' },
  });
  assert.equal(privEnable.status, 200);
  assert.equal(privEnable.data.user.vipHideProfile, true);
  assert.equal(privEnable.data.user.preferredLanguage, 'hi');

  // Lower-VIP fan gets privacyProtected stub for Host, then unlock privacy for downstream tests
  const shieldedProfile = await api(srv.baseUrl, `/api/auth/profile/${hostId}`, { token: fanToken });
  assert.equal(shieldedProfile.status, 200);
  assert.equal(shieldedProfile.data.privacyProtected, true);
  assert.equal(shieldedProfile.data.posts.length, 0);

  await api(srv.baseUrl, '/api/auth/privacy', {
    method: 'PATCH',
    token: hostToken,
    body: { vipHideProfile: false },
  });

  // 10. Sustainable Diamond Exchange (5 Diamonds = 1 Real Coin OR 1 Diamond = 5 Fun Coins)
  srv.db.prepare('UPDATE users SET diamond_balance = 500, coin_balance = 100, fun_coins = 0 WHERE id = ?').run(fanId);
  const exchRes = await api(srv.baseUrl, '/api/wallet/exchange-diamonds', {
    method: 'POST',
    token: fanToken,
    body: { diamonds: 250, target: 'coin' },
  });
  assert.equal(exchRes.status, 201);
  assert.equal(exchRes.data.target, 'coin');
  assert.equal(exchRes.data.diamondsSpent, 250);
  assert.equal(exchRes.data.coinsAdded, 50);
  assert.equal(exchRes.data.diamondBalance, 250);
  assert.equal(exchRes.data.coinBalance, 150);

  const exchFunRes = await api(srv.baseUrl, '/api/wallet/exchange-diamonds', {
    method: 'POST',
    token: fanToken,
    body: { diamonds: 20, target: 'fun' },
  });
  assert.equal(exchFunRes.status, 201);
  assert.equal(exchFunRes.data.target, 'fun');
  assert.equal(exchFunRes.data.diamondsSpent, 20);
  assert.equal(exchFunRes.data.funAdded, 100);
  assert.equal(exchFunRes.data.diamondBalance, 230);
  assert.equal(exchFunRes.data.funCoins, 100);

  // 11. Staggered XP leveling & Gamer Badges auto-unlock (150,000+ Real Coins wagered)
  srv.db.prepare('UPDATE users SET xp = 0, user_level = 1, total_wagered = 0, coin_balance = 400000 WHERE id = ?').run(hostId);
  const wagerPlay = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: hostToken,
    body: { gameId: 'greedy_cat', betAmount: 150000, currency: 'COIN', practice: false, choice: { stakes: { tomato: 150000 } } },
  });
  assert.equal(wagerPlay.status, 201);
  assert.ok(wagerPlay.data.user.totalWagered >= 150000);
  assert.ok(wagerPlay.data.user.badges.some((b) => b.badge_id === 'gamer_noob'));
  assert.ok(wagerPlay.data.user.userLevel < 5, 'Staggered curve prevents overnight level jumps');

  // 12. Real Multiplayer Coins Wager Match (TTT 1v1 between Host & Fan, min 30,000) + Pot Settlement
  srv.db.prepare('UPDATE users SET coin_balance = 100000 WHERE id = ?').run(hostId);
  srv.db.prepare('UPDATE users SET coin_balance = 100000 WHERE id = ?').run(fanId);
  const mpCreate = await api(srv.baseUrl, '/api/multiplayer/tables', {
    method: 'POST',
    token: hostToken,
    body: { gameType: 'ttt', mode: 'coins', stakeCoins: 30000, maxPlayers: 2, invitedUserId: fanId },
  });
  assert.equal(mpCreate.status, 201);
  const tableId = mpCreate.data.table.id;
  const hostAfterCreate = await api(srv.baseUrl, '/api/auth/me', { token: hostToken });
  assert.equal(hostAfterCreate.data.user.coinBalance, 70000);

  const mpJoin = await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/join`, {
    method: 'POST',
    token: fanToken,
  });
  assert.equal(mpJoin.status, 200);
  assert.equal(mpJoin.data.table.status, 'playing');

  // Host (X): 0, Fan (O): 3, Host: 1, Fan: 4, Host: 2 -> Host wins 60,000 Coins pot (70K + 60K = 130K)!
  await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/action`, { method: 'POST', token: hostToken, body: { action: 'ttt_move', payload: { cellIndex: 0 } } });
  await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/action`, { method: 'POST', token: fanToken, body: { action: 'ttt_move', payload: { cellIndex: 3 } } });
  await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/action`, { method: 'POST', token: hostToken, body: { action: 'ttt_move', payload: { cellIndex: 1 } } });
  await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/action`, { method: 'POST', token: fanToken, body: { action: 'ttt_move', payload: { cellIndex: 4 } } });
  const mpWin = await api(srv.baseUrl, `/api/multiplayer/tables/${tableId}/action`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'ttt_move', payload: { cellIndex: 2 } },
  });
  assert.equal(mpWin.status, 200);
  assert.equal(mpWin.data.table.status, 'finished');
  assert.equal(mpWin.data.table.winnerId, hostId);
  assert.equal(mpWin.data.user.coinBalance, 130000);

  // Free Ludo / Carrom / Cards vs Bot tables verify cleanly
  for (const gameType of ['ludo', 'carrom', 'cards']) {
    const botMatch = await api(srv.baseUrl, '/api/multiplayer/tables', {
      method: 'POST',
      token: fanToken,
      body: { gameType, mode: 'free', stakeCoins: 0, maxPlayers: 2, withBot: true },
    });
    assert.equal(botMatch.status, 201);
    assert.equal(botMatch.data.table.status, 'playing');
    if (gameType === 'ludo') {
      assert.deepEqual(botMatch.data.table.state.colors, ['red', 'green']);
      const rollRes = await api(srv.baseUrl, `/api/multiplayer/tables/${botMatch.data.table.id}/action`, {
        method: 'POST',
        token: fanToken,
        body: { action: 'ludo_roll', payload: {} },
      });
      assert.equal(rollRes.status, 200);
      // Verify 13x13 44-tile Ludo finishes at exact step 47 (not old 57)
      const ludRow = srv.db.prepare('SELECT state_json FROM multiplayer_tables WHERE id = ?').get(botMatch.data.table.id);
      const stNearWin = JSON.parse(ludRow.state_json);
      stNearWin.tokens = [[47, 47, 47, 45], [-1, -1, -1, -1]];
      stNearWin.turnIndex = 0;
      stNearWin.phase = 'move';
      stNearWin.dice = 2;
      srv.db.prepare('UPDATE multiplayer_tables SET state_json = ? WHERE id = ?').run(JSON.stringify(stNearWin), botMatch.data.table.id);
      const winLudo = await api(srv.baseUrl, `/api/multiplayer/tables/${botMatch.data.table.id}/action`, {
        method: 'POST',
        token: fanToken,
        body: { action: 'ludo_move', payload: { tokenIndex: 3 } },
      });
      assert.equal(winLudo.status, 200);
      assert.equal(winLudo.data.table.status, 'finished');
      assert.equal(winLudo.data.table.winnerId, fanId);
    } else if (gameType === 'cards') {
      assert.equal(botMatch.data.table.state.myHand.length, 7);
      assert.equal(botMatch.data.table.state.hands, undefined);
      const drawRes = await api(srv.baseUrl, `/api/multiplayer/tables/${botMatch.data.table.id}/action`, {
        method: 'POST',
        token: fanToken,
        body: { action: 'cards_draw', payload: {} },
      });
      assert.equal(drawRes.status, 200);
      // Bot waits on its own turn instead of stealing/playing synchronously in 0ms
      assert.equal(drawRes.data.table.state.turnIndex, 1);
      await new Promise((r) => setTimeout(r, 1250));
      const afterBot = await api(srv.baseUrl, `/api/multiplayer/tables/${botMatch.data.table.id}`, { token: fanToken });
      assert.equal(afterBot.status, 200);
      assert.ok(afterBot.data.table.state.seq > drawRes.data.table.state.seq);
    } else if (gameType === 'carrom') {
      const shotRes = await api(srv.baseUrl, `/api/multiplayer/tables/${botMatch.data.table.id}/action`, {
        method: 'POST',
        token: fanToken,
        body: {
          action: 'carrom_shot',
          payload: {
            pucks: botMatch.data.table.state.pucks,
            pocketedIds: ['p_in_0'],
            strikerFouled: false,
          },
        },
      });
      assert.equal(shotRes.status, 200);
      assert.ok(shotRes.data.table.state.scores[0] >= 15);
    }
  }

  // Two-phone Auto-Matchmaking & Live Room Game Invite verification
  const roomHostCreate = await api(srv.baseUrl, '/api/multiplayer/tables', {
    method: 'POST',
    token: hostToken,
    body: { gameType: 'ludo', mode: 'free', maxPlayers: 2, roomId },
  });
  assert.equal(roomHostCreate.status, 201);
  assert.equal(roomHostCreate.data.table.status, 'waiting');
  assert.equal(roomHostCreate.data.matchedExisting, false);

  const roomFanAutoMatch = await api(srv.baseUrl, '/api/multiplayer/tables', {
    method: 'POST',
    token: fanToken,
    body: { gameType: 'ludo', mode: 'free', maxPlayers: 2, roomId },
  });
  assert.equal(roomFanAutoMatch.status, 200);
  assert.equal(roomFanAutoMatch.data.matchedExisting, true);
  assert.equal(roomFanAutoMatch.data.table.id, roomHostCreate.data.table.id);
  assert.equal(roomFanAutoMatch.data.table.status, 'playing');
  assert.equal(roomFanAutoMatch.data.table.players.length, 2);

  const roomMsgs = srv.db
    .prepare("SELECT content FROM room_messages WHERE room_id = ? AND type = 'game' ORDER BY created_at DESC LIMIT 5")
    .all(roomId);
  assert.ok(roomMsgs.some((m) => m.content.includes('LUDO')));

  // VIP 10 Anti-Kick test: upgrade Fan to VIP 10 (400,000,000 Coins) & verify Host cannot kick/ban Fan
  srv.db.prepare('UPDATE users SET coin_balance = 420000000 WHERE id = ?').run(fanId);
  const buyVip10 = await api(srv.baseUrl, '/api/wallet/buy-vip', {
    method: 'POST',
    token: fanToken,
    body: { level: 10 },
  });
  assert.equal(buyVip10.status, 201);
  assert.equal(buyVip10.data.vipLevel, 10);
  const antiKickTry = await api(srv.baseUrl, `/api/rooms/${roomId}/moderate`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'kick_room', targetUserId: fanId },
  });
  assert.equal(antiKickTry.status, 403);
  srv.db.prepare('UPDATE users SET vip_level = 0, vip_points = 0 WHERE id = ?').run(fanId);

  // Synced YouTube / Video Cinema Mode requires Room Level 5 (Highest Room Level)
  srv.db.prepare('UPDATE rooms SET heat_score = 3000, room_level = 3 WHERE id = ?').run(roomId);
  const wsUrl = `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(hostToken)}`;
  const hostWs = new WebSocket(wsUrl);
  t.after(() => { try { hostWs.terminate(); } catch {} });
  await new Promise((res, rej) => {
    hostWs.once('open', res);
    hostWs.once('error', rej);
  });
  hostWs.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 60));

  // Before Lv.5, room_video_update returns Room Level 5 lock notice
  const lockedVidNotice = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Expected room level 5 lock notice')), 2000);
    hostWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'error_notice' && ev.error.includes('Level 5')) {
        clearTimeout(t);
        resolve(ev);
      }
    });
  });
  hostWs.send(JSON.stringify({ type: 'room_video_update', action: 'start', active: true, urlOrId: 'https://youtu.be/jfKfPfyJRdk' }));
  await lockedVidNotice;

  // Room reaches Lv.5 (25,000+ Heat) -> Synced Video Cinema unlocks!
  srv.db.prepare('UPDATE rooms SET heat_score = 26000, room_level = 5 WHERE id = ?').run(roomId);

  const videoBroadcast = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timeout waiting for room_video_state')), 2000);
    hostWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_video_state' && ev.video?.active) {
        clearTimeout(t);
        resolve(ev.video);
      }
    });
  });
  hostWs.send(
    JSON.stringify({
      type: 'room_video_update',
      action: 'start',
      active: true,
      urlOrId: 'https://youtu.be/jfKfPfyJRdk',
      title: 'Lofi Party Stage',
      positionSec: 45,
    })
  );
  const syncedVideo = await videoBroadcast;
  assert.equal(syncedVideo.provider, 'youtube');
  assert.equal(syncedVideo.videoId, 'jfKfPfyJRdk');
  assert.equal(syncedVideo.title, 'Lofi Party Stage');
  assert.ok(syncedVideo.currentPositionSec >= 45);

  // Latecomer joining room receives synced timestamp rather than starting at 0
  const fanWsUrl = `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(fanToken)}`;
  const fanWs = new WebSocket(fanWsUrl);
  await new Promise((res, rej) => {
    fanWs.once('open', res);
    fanWs.once('error', rej);
  });
  const lateJoinVideo = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timeout waiting for late joiner video sync')), 2000);
    fanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_video_state' && ev.video?.active) {
        clearTimeout(t);
        resolve(ev.video);
      }
    });
  });
  fanWs.send(JSON.stringify({ type: 'join_room', roomId }));
  const joinedVideo = await lateJoinVideo;
  assert.equal(joinedVideo.videoId, 'jfKfPfyJRdk');
  assert.ok(joinedVideo.currentPositionSec >= 45);
  assert.equal(joinedVideo.isPlaying, true);
  // Demote fan back to regular guest, then verify non-admin fan CANNOT control video (strictly Admin / Host only)
  const demoteRes = await api(srv.baseUrl, `/api/rooms/${roomId}/moderate`, {
    method: 'POST',
    token: hostToken,
    body: { action: 'demote_admin', targetUserId: fanId },
  });
  assert.equal(demoteRes.status, 200);

  try {
    const errNotice = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Expected error_notice for non-admin video control')), 2000);
      fanWs.on('message', (raw) => {
        const ev = JSON.parse(String(raw));
        if (ev.type === 'error_notice' && ev.error.includes('Admin')) {
          clearTimeout(t);
          resolve(ev);
        }
      });
    });
    fanWs.send(JSON.stringify({ type: 'room_video_update', action: 'pause' }));
    await errNotice;

    // Guest CAN request read-only sync
    const syncReply = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timeout waiting for room_video_sync_req reply')), 2000);
      fanWs.on('message', (raw) => {
        const ev = JSON.parse(String(raw));
        if (ev.type === 'room_video_state' && ev.video?.active) {
          clearTimeout(t);
          resolve(ev.video);
        }
      });
    });
    fanWs.send(JSON.stringify({ type: 'room_video_sync_req' }));
    const resynced = await syncReply;
    assert.equal(resynced.videoId, 'jfKfPfyJRdk');
  } finally {
    fanWs.close();
  }

  // Host heartbeat updates timestamp & /embed/video returns YT.Player wrapper HTML
  hostWs.send(JSON.stringify({ type: 'room_video_update', action: 'heartbeat', positionSec: 125, isPlaying: true }));
  await new Promise((r) => setTimeout(r, 60));
  const embedRes = await fetch(`${srv.baseUrl}/embed/video?provider=youtube&id=jfKfPfyJRdk&start=125&playing=1`);
  assert.equal(embedRes.status, 200);
  const embedHtml = await embedRes.text();
  assert.ok(embedHtml.includes('YT.Player'));

  // Direct MP4 / external app URL also parses cleanly (by Host)
  try {
    const mp4Broadcast = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timeout waiting for direct_video')), 2000);
      hostWs.on('message', (raw) => {
        const ev = JSON.parse(String(raw));
        if (ev.type === 'room_video_state' && ev.video?.provider === 'direct_video') {
          clearTimeout(t);
          resolve(ev.video);
        }
      });
    });
    hostWs.send(
      JSON.stringify({
        type: 'room_video_update',
        action: 'start',
        active: true,
        urlOrId: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        title: 'External MP4 Clip',
      })
    );
    const mp4Video = await mp4Broadcast;
    assert.equal(mp4Video.provider, 'direct_video');
  } finally {
    hostWs.close();
  }

  // Room Entrance Deduplication: never replay vehicle on reconnect/rejoin unless explicit leave_room occurred
  const obsWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(hostToken)}`);
  await new Promise((res, rej) => {
    obsWs.once('open', res);
    obsWs.once('error', rej);
  });
  obsWs.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 80));

  const seenFanEntrances = [];
  obsWs.on('message', (raw) => {
    const ev = JSON.parse(String(raw));
    if (ev.type === 'room_entrance' && ev.userId === fanRes.data.user.id) {
      seenFanEntrances.push(ev);
    }
  });

  // First reset any previous fan room entrance cooldown using explicit leave_room
  const resetWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(fanToken)}`);
  await new Promise((res, rej) => {
    resetWs.once('open', res);
    resetWs.once('error', rej);
  });
  resetWs.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 80));
  resetWs.send(JSON.stringify({ type: 'leave_room' }));
  await new Promise((r) => setTimeout(r, 60));
  resetWs.close();

  const beforeCount = seenFanEntrances.length;
  const fanEntWs1 = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(fanToken)}`);
  await new Promise((res, rej) => {
    fanEntWs1.once('open', res);
    fanEntWs1.once('error', rej);
  });
  fanEntWs1.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(seenFanEntrances.length, beforeCount + 1, 'Expected initial room_entrance broadcast');

  // Re-sending join_room on same socket & reconnecting without leave_room must NOT replay entrance
  fanEntWs1.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 100));
  fanEntWs1.close();
  await new Promise((r) => setTimeout(r, 60));

  const fanEntWs2 = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(fanToken)}`);
  await new Promise((res, rej) => {
    fanEntWs2.once('open', res);
    fanEntWs2.once('error', rej);
  });
  fanEntWs2.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(seenFanEntrances.length, beforeCount + 1, 'Entrance must not replay on reconnect within cooldown');

  // Explicit leave_room clears cooldown, allowing a fresh entrance when truly re-entering
  fanEntWs2.send(JSON.stringify({ type: 'leave_room' }));
  await new Promise((r) => setTimeout(r, 60));
  fanEntWs2.close();
  await new Promise((r) => setTimeout(r, 60));

  const fanEntWs3 = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(fanToken)}`);
  await new Promise((res, rej) => {
    fanEntWs3.once('open', res);
    fanEntWs3.once('error', rej);
  });
  fanEntWs3.send(JSON.stringify({ type: 'join_room', roomId }));
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(seenFanEntrances.length, beforeCount + 2, 'Expected entrance after explicit leave_room');
  fanEntWs3.close();
  obsWs.close();

  // Persistent SQLite Media Blobs + Gemini Avatar Presets + 1-to-1 Private DM Photo Verification
  const tinyPngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const tinyPngUrl = `data:image/png;base64,${tinyPngB64}`;

  const badPresetAv = await api(srv.baseUrl, '/api/auth/avatar', {
    method: 'POST',
    token: fanToken,
    body: { presetUrl: '/assets/avatars/not_allowed.png' },
  });
  assert.equal(badPresetAv.status, 400);

  const presetAv = await api(srv.baseUrl, '/api/auth/avatar', {
    method: 'POST',
    token: fanToken,
    body: { presetUrl: '/assets/avatars/avatar_prince.jpg' },
  });
  assert.equal(presetAv.status, 200);
  assert.equal(presetAv.data.avatarUrl, '/assets/avatars/avatar_prince.jpg');

  const avRes = await api(srv.baseUrl, '/api/auth/avatar', {
    method: 'POST',
    token: fanToken,
    body: { imageDataUrl: tinyPngUrl },
  });
  assert.equal(avRes.status, 200);
  assert.ok(avRes.data.avatarUrl.startsWith('/uploads/'));

  // Cover Art Preset, Exclusive Super Admin Cover Guard & Custom Upload Persistence
  const forbiddenAdminCover = await api(srv.baseUrl, '/api/auth/cover', {
    method: 'POST',
    token: fanToken,
    body: { presetUrl: '/assets/art/cover_super_admin_sovereign.jpg' },
  });
  assert.equal(forbiddenAdminCover.status, 400);

  const presetCover = await api(srv.baseUrl, '/api/auth/cover', {
    method: 'POST',
    token: fanToken,
    body: { presetUrl: '/assets/art/cover_cyber_rooftop.jpg' },
  });
  assert.equal(presetCover.status, 200);
  assert.equal(presetCover.data.coverUrl, '/assets/art/cover_cyber_rooftop.jpg');

  const uploadCover = await api(srv.baseUrl, '/api/auth/cover', {
    method: 'POST',
    token: fanToken,
    body: { imageDataUrl: tinyPngUrl },
  });
  assert.equal(uploadCover.status, 200);
  assert.ok(uploadCover.data.coverUrl.startsWith('/uploads/'));

  const dmPhotoRes = await api(srv.baseUrl, '/api/messages/dm', {
    method: 'POST',
    token: fanToken,
    body: { receiverId: hostRes.data.user.id, content: 'Check this photo', imageDataUrl: tinyPngUrl },
  });
  assert.equal(dmPhotoRes.status, 201);
  assert.ok(dmPhotoRes.data.message.image_url.startsWith('/uploads/'));

  // Simulate ephemeral server disk wipe (Render sleep/redeploy) and confirm SQLite fallback still serves both
  for (const f of fs.readdirSync(srv.uploadsDir)) {
    fs.rmSync(path.join(srv.uploadsDir, f), { force: true });
  }
  const avFetch = await fetch(`${srv.baseUrl}${avRes.data.avatarUrl}`);
  assert.equal(avFetch.status, 200);
  const dmFetch = await fetch(`${srv.baseUrl}${dmPhotoRes.data.message.image_url}`);
  assert.equal(dmFetch.status, 200);

  // Room Settings Screenshot Features, Privacy Auto-Delete on Exit, Message Delete, Seat Mute/Lock & Blocklist/Kick History
  const hostModToken = hostRes.data.token;
  const fanModId = fanRes.data.user.id;

  // 1) Host promotes fan briefly to verify non-host admin powers too, or tests host powers + chat privacy
  // Fan connects & sends 2 chat messages, then exits via leave_room -> messages must auto-delete
  const privacyRoom = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostModToken,
    body: { title: 'Privacy & Control Lounge', announcement: 'Welcome!', rules: 'Respect everyone' },
  });
  assert.equal(privacyRoom.status, 201);
  const pRoomId = privacyRoom.data.room.id;

  const openTestWs = async (tk) => {
    const sock = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(tk)}`);
    await new Promise((res, rej) => {
      sock.once('open', res);
      sock.once('error', rej);
    });
    return sock;
  };
  const waitForWsMsg = (sock, pred, timeoutMs = 4000) =>
    new Promise((res, rej) => {
      const timer = setTimeout(() => {
        sock.off('message', onMsg);
        rej(new Error('Timeout waiting for WS message'));
      }, timeoutMs);
      function onMsg(raw) {
        const parsed = JSON.parse(String(raw));
        if (pred(parsed)) {
          clearTimeout(timer);
          sock.off('message', onMsg);
          res(parsed);
        }
      }
      sock.on('message', onMsg);
    });

  const hostCtlWs = await openTestWs(hostModToken);
  const fanChatWs = await openTestWs(fanToken);
  try {
    hostCtlWs.send(JSON.stringify({ type: 'join_room', roomId: pRoomId }));
    await new Promise((r) => setTimeout(r, 80));

    fanChatWs.send(JSON.stringify({ type: 'join_room', roomId: pRoomId }));
    const msgPromise1 = waitForWsMsg(hostCtlWs, (m) => m.type === 'chat_message' && m.message?.user_id === fanModId && m.message?.type === 'chat');
    await new Promise((r) => setTimeout(r, 80));
    fanChatWs.send(JSON.stringify({ type: 'chat', content: 'Private test chat line 1' }));
    const received1 = await msgPromise1;
    assert.equal(received1.message.content, 'Private test chat line 1');

    // Verify Room Admin / Host can delete a specific chat message directly
    const delSingleMsg = await api(srv.baseUrl, `/api/rooms/${pRoomId}/messages/${received1.message.id}`, {
      method: 'DELETE',
      token: hostModToken,
    });
    assert.equal(delSingleMsg.status, 200);

    // Send second message and exit -> auto-wipe user's chat messages for privacy
    const msgPromise2 = waitForWsMsg(hostCtlWs, (m) => m.type === 'chat_message' && m.message?.user_id === fanModId && m.message?.type === 'chat');
    fanChatWs.send(JSON.stringify({ type: 'chat', content: 'Auto delete on exit line 2' }));
    await msgPromise2;
    const wipedEvtPromise = waitForWsMsg(hostCtlWs, (m) => m.type === 'user_messages_cleared' && m.userId === fanModId);
    fanChatWs.send(JSON.stringify({ type: 'leave_room' }));
    await wipedEvtPromise;
    const afterLeaveRoom = await api(srv.baseUrl, `/api/rooms/${pRoomId}`, { token: hostModToken });
    assert.equal(
      afterLeaveRoom.data.messages.some((m) => m.user_id === fanModId && m.type === 'chat'),
      false,
      'Expected fan chat messages to auto-delete upon exit'
    );

    // 2) Mic Mode 12, Passcode, Super Mic, Public Chat Off, Mic Access Control
    const patchSettings = await api(srv.baseUrl, `/api/rooms/${pRoomId}/settings`, {
      method: 'PATCH',
      token: hostModToken,
      body: {
        micMode: 12,
        passcode: '4321',
        publicChatEnabled: false,
        superMicEnabled: true,
        micAccess: 'invite_only',
      },
    });
    assert.equal(patchSettings.status, 200);
    assert.equal(patchSettings.data.room.mic_mode, 12);
    assert.equal(patchSettings.data.seats.length, 12);

    const lockedEnterNoPass = await api(srv.baseUrl, `/api/rooms/${pRoomId}`, { token: fanToken });
    assert.equal(lockedEnterNoPass.status, 403);
    const lockedEnterWithPass = await api(srv.baseUrl, `/api/rooms/${pRoomId}?passcode=4321`, { token: fanToken });
    assert.equal(lockedEnterWithPass.status, 200);

    // Invite-only mic blocks direct seat take by regular guest
    const blockedSeat = await api(srv.baseUrl, `/api/rooms/${pRoomId}/seats`, {
      method: 'POST',
      token: fanToken,
      body: { seatNumber: 4, action: 'take' },
    });
    assert.equal(blockedSeat.status, 403);

    // Open mic access & pre-mute empty seat #9, then fan sits down -> preserves muted state!
    await api(srv.baseUrl, `/api/rooms/${pRoomId}/settings`, {
      method: 'PATCH',
      token: hostModToken,
      body: { micAccess: 'anyone', publicChatEnabled: true, passcode: '' },
    });
    const muteEmptyRes = await api(srv.baseUrl, `/api/rooms/${pRoomId}/seat-control`, {
      method: 'POST',
      token: hostModToken,
      body: { seatNumber: 9, action: 'mute_seat' },
    });
    assert.equal(muteEmptyRes.status, 200);
    assert.equal(muteEmptyRes.data.seats.find((s) => s.seat_number === 9).is_muted, 1);

    const sitPreMuted = await api(srv.baseUrl, `/api/rooms/${pRoomId}/seats`, {
      method: 'POST',
      token: fanToken,
      body: { seatNumber: 9, action: 'take' },
    });
    assert.equal(sitPreMuted.status, 200);
    assert.equal(sitPreMuted.data.seats.find((s) => s.seat_number === 9).is_muted, 1);

    // 3) Chat-Ban & Unban Chat + Kick History & Permanent Ban / Unban (use adminToken in case fan reached VIP 10 earlier in test)
    const chatBanRes = await api(srv.baseUrl, `/api/rooms/${pRoomId}/moderate`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'ban_chat', targetUserId: fanModId, reason: 'Abusive text' },
    });
    assert.equal(chatBanRes.status, 200);
    assert.equal(chatBanRes.data.chatBannedUsers.some((u) => u.user_id === fanModId), true);

    fanChatWs.send(JSON.stringify({ type: 'join_room', roomId: pRoomId }));
    await new Promise((r) => setTimeout(r, 80));
    const blockedChatPromise = waitForWsMsg(fanChatWs, (m) => m.type === 'error_notice');
    fanChatWs.send(JSON.stringify({ type: 'chat', content: 'Should be blocked while chat banned' }));
    const chatErr = await blockedChatPromise;
    assert.ok(chatErr.error.toLowerCase().includes('chat banned'));

    const kickResMod = await api(srv.baseUrl, `/api/rooms/${pRoomId}/moderate`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'kick_room', targetUserId: fanModId, reason: 'Testing kick history' },
    });
    assert.equal(kickResMod.status, 200);
    assert.ok(kickResMod.data.kickHistory.some((h) => h.user_id === fanModId && h.action_type === 'kick'));

    const banResMod = await api(srv.baseUrl, `/api/rooms/${pRoomId}/moderate`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'ban_room', targetUserId: fanModId, reason: 'Testing blocklist' },
    });
    assert.equal(banResMod.status, 200);
    assert.equal(banResMod.data.bannedUsers.some((b) => b.user_id === fanModId), true);

    const unbanResMod = await api(srv.baseUrl, `/api/rooms/${pRoomId}/moderate`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'unban_room', targetUserId: fanModId },
    });
    assert.equal(unbanResMod.status, 200);
    assert.equal(unbanResMod.data.bannedUsers.some((b) => b.user_id === fanModId), false);
    assert.equal(unbanResMod.data.chatBannedUsers.some((b) => b.user_id === fanModId), false);
  } finally {
    hostCtlWs.close();
    fanChatWs.close();
  }

  // Multi-Agency (5k Coins, 100 Cap, Gift Diamonds -> Agency Owner + Breakdown, 1L=₹800..10M=₹80k Target Chart)
  // + Multi-Family (5k Coins, 50 Initial Cap -> Level Up XP Expansion)
  const regAgencyOwner = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'AgencyBoss', email: 'agboss@example.com', phone: '9888001122', password: 'password123' },
  });
  assert.equal(regAgencyOwner.status, 201);
  const agBossToken = regAgencyOwner.data.token;
  const agBossId = regAgencyOwner.data.user.id;

  srv.db.prepare('UPDATE users SET coin_balance = 100000 WHERE id = ?').run(agBossId);
  const poorCreateAg = await api(srv.baseUrl, '/api/agency/create', {
    method: 'POST',
    token: agBossToken,
    body: { name: 'NoCoinsAgency' },
  });
  assert.equal(poorCreateAg.status, 400);

  srv.db.prepare('UPDATE users SET coin_balance = 15000000 WHERE id = ?').run(agBossId);
  const createAgRes = await api(srv.baseUrl, '/api/agency/create', {
    method: 'POST',
    token: agBossToken,
    body: { name: 'Empire Talent Agency', bio: '₹800 per 1L Diamonds' },
  });
  assert.equal(createAgRes.status, 201);
  assert.equal(createAgRes.data.coinBalance, 12000000);
  assert.equal(createAgRes.data.agency.max_members, 100);
  const empAgencyId = createAgRes.data.agency.id;
  const empAgencyCode = createAgRes.data.agency.agency_code;

  // Fan joins Boss's Agency, receives gift -> Diamonds credit directly to Agency Boss + tracked per host!
  const joinBossAg = await api(srv.baseUrl, '/api/agency/join', {
    method: 'POST',
    token: fanToken,
    body: { agencyCode: empAgencyCode },
  });
  assert.equal(joinBossAg.status, 200);

  const fanBalBefore = srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(fanId).diamond_balance;
  const bossBalBefore = srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(agBossId).diamond_balance;

  const giftToHost = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: agBossToken,
    body: { roomId: 'direct', recipientId: fanId, giftId: 'gift_dragon_throne', quantity: 1 },
  });
  // Lookup a valid gift from catalog cleanly if id differs
  const catalogRes = await api(srv.baseUrl, '/api/gifts', { token: agBossToken });
  const chosenGift = catalogRes.data.gifts.find((g) => g.coinCost >= 1000) || catalogRes.data.gifts[0];
  const validGiftToHost = giftToHost.status === 201
    ? giftToHost
    : await api(srv.baseUrl, '/api/gifts/send', {
        method: 'POST',
        token: agBossToken,
        body: { roomId: 'direct', recipientId: fanId, giftId: chosenGift.id, quantity: 1 },
      });
  assert.equal(validGiftToHost.status, 201);
  assert.equal(validGiftToHost.data.routedToAgencyOwner, true);
  assert.equal(srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(fanId).diamond_balance, fanBalBefore);
  assert.equal(
    srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(agBossId).diamond_balance,
    bossBalBefore + validGiftToHost.data.creatorDiamonds
  );

  const bossCenter = await api(srv.baseUrl, '/api/agency/host-center', { token: agBossToken });
  assert.equal(bossCenter.status, 200);
  assert.ok(bossCenter.data.agenciesList.some((a) => a.id === empAgencyId));
  assert.equal(bossCenter.data.salaryChart.tiers[0].targetDiamonds, 100000);
  assert.equal(bossCenter.data.salaryChart.tiers[0].salaryInr, 800);
  assert.equal(bossCenter.data.salaryChart.tiers.at(-1).targetDiamonds, 10000000);
  assert.equal(bossCenter.data.salaryChart.tiers.at(-1).salaryInr, 80000);
  const fanRowInAg = bossCenter.data.agency.memberEarnings.find((m) => m.id === fanId);
  assert.ok(fanRowInAg && fanRowInAg.monthlyDiamonds >= validGiftToHost.data.creatorDiamonds);

  // Regular user / Host cannot withdraw cash (403), but CAN exchange personal Diamonds -> Real Coins
  srv.db.prepare('UPDATE users SET kyc_status = ?, kyc_upi_id = ?, diamond_balance = diamond_balance + 10000 WHERE id = ?').run('verified', 'fan@okicici', fanId);
  const fanPayoutBlocked = await api(srv.baseUrl, '/api/wallet/payout', {
    method: 'POST',
    token: fanToken,
    body: { diamonds: 10000 },
  });
  assert.equal(fanPayoutBlocked.status, 403);
  const fanExchangeOk = await api(srv.baseUrl, '/api/wallet/exchange-diamonds', {
    method: 'POST',
    token: fanToken,
    body: { diamonds: 200 },
  });
  assert.equal(fanExchangeOk.status, 201);

  // Enforce 100-member Agency cap
  for (let idx = 2; idx < 100; idx += 1) {
    const uidTmp = `dummy_ag_${idx}`;
    const nowIso = new Date().toISOString();
    srv.db.prepare(
      `INSERT INTO users (id, uid, name, email, phone, password_hash, avatar_url, invite_code, created_at)
       VALUES (?, ?, ?, ?, ?, 'x', '/assets/avatars/avatar_overlord.jpg', ?, ?)`
    ).run(uidTmp, String(9100000 + idx), `Host${idx}`, `h${idx}@x.in`, `90000${10000 + idx}`, `INVAG${idx}`, nowIso);
    srv.db.prepare(
      'INSERT INTO agency_members (agency_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    ).run(empAgencyId, uidTmp, 'host', nowIso);
  }
  const extraReg = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Host101', email: 'h101@example.com', phone: '9888001199', password: 'password123' },
  });
  const agFullErr = await api(srv.baseUrl, '/api/agency/join', {
    method: 'POST',
    token: extraReg.data.token,
    body: { agencyCode: empAgencyCode },
  });
  assert.equal(agFullErr.status, 409);

  // Multi-Family Creation (5,000 Coins), Lv.1 50-member Cap, and XP Level-Up Unlocking 75 Slots
  const famCreateRes = await api(srv.baseUrl, '/api/families/create', {
    method: 'POST',
    token: agBossToken,
    body: { name: 'Phoenix Clan' },
  });
  assert.equal(famCreateRes.status, 201);
  assert.equal(famCreateRes.data.family.level, 1);
  assert.equal(famCreateRes.data.family.max_members, 50);
  const famId = famCreateRes.data.family.id;
  const famCode = famCreateRes.data.family.family_code;

  for (let idx = 1; idx < 50; idx += 1) {
    const uidTmp = `dummy_fam_${idx}`;
    const nowIso = new Date().toISOString();
    srv.db.prepare(
      `INSERT INTO users (id, uid, name, email, phone, password_hash, avatar_url, invite_code, created_at)
       VALUES (?, ?, ?, ?, ?, 'x', '/assets/avatars/avatar_overlord.jpg', ?, ?)`
    ).run(uidTmp, String(9200000 + idx), `FamMem${idx}`, `fm${idx}@x.in`, `90100${10000 + idx}`, `FINV${idx}`, nowIso);
    srv.db.prepare(
      'INSERT INTO family_members (family_id, user_id, role, xp_contributed, joined_at) VALUES (?, ?, ?, 0, ?)'
    ).run(famId, uidTmp, 'member', nowIso);
  }
  const famFullErr = await api(srv.baseUrl, '/api/families/join', {
    method: 'POST',
    token: extraReg.data.token,
    body: { familyCode: famCode },
  });
  assert.equal(famFullErr.status, 409);

  // Boss contributes 2,500,000 Coins -> Family levels up to Lv.2 (75 max members) -> Member #51 can now join!
  const famLevelRes = await api(srv.baseUrl, '/api/families/contribute', {
    method: 'POST',
    token: agBossToken,
    body: { amountCoins: 2500000 },
  });
  assert.equal(famLevelRes.status, 201);
  assert.equal(famLevelRes.data.family.level, 2);
  assert.equal(famLevelRes.data.family.max_members, 75);

  const joinAfterLevelUp = await api(srv.baseUrl, '/api/families/join', {
    method: 'POST',
    token: extraReg.data.token,
    body: { familyCode: famCode },
  });
  assert.equal(joinAfterLevelUp.status, 200);
  assert.equal(joinAfterLevelUp.data.family.member_count, 51);

  // Play Store Legal Routes + Self-Service Permanent Account Deletion
  const privRes = await fetch(`${srv.baseUrl}/privacy`);
  assert.equal(privRes.status, 200);
  const privHtml = await privRes.text();
  assert.ok(privHtml.includes('com.auraparty.live'));
  const termsRes = await fetch(`${srv.baseUrl}/terms`);
  assert.equal(termsRes.status, 200);
  const delGuideRes = await fetch(`${srv.baseUrl}/delete-account`);
  assert.equal(delGuideRes.status, 200);

  // Unlisted Direct-Link Google Play Replica Portal (/download & /download-media & APK route)
  const dlRes = await fetch(`${srv.baseUrl}/download`);
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  const dlHtml = await dlRes.text();
  assert.ok(dlHtml.includes('Google Play'));
  assert.ok(dlHtml.includes('AuraParty'));
  assert.ok(dlHtml.includes('/auraparty-app.apk'));
  const dlIconRes = await fetch(`${srv.baseUrl}/download-media/app_icon.jpg`);
  assert.equal(dlIconRes.status, 200);

  // Private 2-Seat 1v1 Audio Room Creation, Passcode Lock & Direct Friend Invite
  const duoCreateRes = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostToken,
    body: {
      title: 'Private 1v1 Talk',
      roomMode: 'duo_1v1',
      passcode: '7744',
      inviteUid: hostMeBefore.data.user.uid === '10000001' ? '10000001' : savedUid,
    },
  });
  assert.equal(duoCreateRes.status, 201);
  assert.equal(duoCreateRes.data.room.mic_mode, 2);
  assert.equal(duoCreateRes.data.room.has_passcode, true);
  const duoRoomId = duoCreateRes.data.room.id;

  const extraDuoJoinDenied = await api(srv.baseUrl, `/api/rooms/${duoRoomId}`, { token: extraReg.data.token });
  assert.equal(extraDuoJoinDenied.status, 403);

  const extraDuoJoinOk = await api(srv.baseUrl, `/api/rooms/${duoRoomId}?passcode=7744`, { token: extraReg.data.token });
  assert.equal(extraDuoJoinOk.status, 200);
  assert.equal(extraDuoJoinOk.data.seats.length, 2);
  assert.equal(extraDuoJoinOk.data.seats.every((s) => s.user_id === null), true);

  const thirdSeatRejected = await api(srv.baseUrl, `/api/rooms/${duoRoomId}/seats`, {
    method: 'POST',
    token: extraReg.data.token,
    body: { seatNumber: 3, action: 'take' },
  });
  assert.equal(thirdSeatRejected.status, 400);

  const inviteDuoRes = await api(srv.baseUrl, `/api/rooms/${duoRoomId}/invite-duo`, {
    method: 'POST',
    token: hostToken,
    body: { uid: extraReg.data.user.uid },
  });
  assert.equal(inviteDuoRes.status, 200);
  const invitedNotices = await api(srv.baseUrl, '/api/messages/summary', { token: extraReg.data.token });
  assert.ok(invitedNotices.data.notices.some((n) => n.action_route === `room:${duoRoomId}`));

  const delAccRes = await api(srv.baseUrl, '/api/auth/account', {
    method: 'DELETE',
    token: fanToken,
  });
  assert.equal(delAccRes.status, 200);
  assert.equal(delAccRes.data.deleted, true);
  const meAfterDel = await api(srv.baseUrl, '/api/auth/me', { token: fanToken });
  assert.equal(meAfterDel.status, 401);

  // Zero Auto-Seat on Room Creation/Entry + Locked Seat Assign Approval + 24h Competitive Events
  const noAutoRoomRes = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: agBossToken,
    body: { title: 'Audience First Lounge' },
  });
  assert.equal(noAutoRoomRes.status, 201);
  const noAutoRoomId = noAutoRoomRes.data.room.id;

  const getNoAutoRoom = await api(srv.baseUrl, `/api/rooms/${noAutoRoomId}`, { token: agBossToken });
  assert.equal(getNoAutoRoom.status, 200);
  assert.equal(getNoAutoRoom.data.seats.every((s) => s.user_id === null), true);

  // Lock all guest seats -> assign_user still unlocks & seats requested user cleanly
  for (let s = 2; s <= 8; s += 1) {
    await api(srv.baseUrl, `/api/rooms/${noAutoRoomId}/seat-control`, {
      method: 'POST',
      token: agBossToken,
      body: { seatNumber: s, action: 'lock' },
    });
  }
  const extraTakeLocked = await api(srv.baseUrl, `/api/rooms/${noAutoRoomId}/seats`, {
    method: 'POST',
    token: extraReg.data.token,
    body: { seatNumber: 2, action: 'take' },
  });
  assert.equal(extraTakeLocked.status, 403);

  const approveLocked = await api(srv.baseUrl, `/api/rooms/${noAutoRoomId}/seat-control`, {
    method: 'POST',
    token: agBossToken,
    body: { seatNumber: 2, action: 'assign_user', targetUserId: extraReg.data.user.id },
  });
  assert.equal(approveLocked.status, 200);
  const approvedSeat2 = approveLocked.data.seats.find((s) => s.seat_number === 2);
  assert.equal(approvedSeat2.user_id, extraReg.data.user.id);
  assert.equal(approvedSeat2.is_locked, 0);

  // 24h Rotating Competitive Events: progress tracking, milestone claim, and 24h settlement
  const eventsInitRes = await api(srv.baseUrl, '/api/events', { token: agBossToken });
  assert.equal(eventsInitRes.status, 200);
  assert.equal(eventsInitRes.data.events.length, 6);
  const giftEvent = eventsInitRes.data.events.find((e) => e.metric === 'gift_coins');
  assert.ok(giftEvent);
  assert.ok(giftEvent.remainingMs > 0);

  srv.db.prepare('UPDATE users SET coin_balance = coin_balance + 1200000 WHERE id = ?').run(agBossId);
  const evtGiftSend = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: agBossToken,
    body: { roomId: noAutoRoomId, recipientId: extraReg.data.user.id, giftId: 'gift_crown', quantity: 1 },
  });
  assert.equal(evtGiftSend.status, 201);

  const eventsAfterGift = await api(srv.baseUrl, '/api/events', { token: agBossToken });
  const updatedGiftEvent = eventsAfterGift.data.events.find((e) => e.id === giftEvent.id);
  assert.ok(updatedGiftEvent.myScore >= 500000);
  assert.equal(updatedGiftEvent.myRank, 1);

  const claimMsRes = await api(srv.baseUrl, `/api/events/${giftEvent.id}/claim-milestone`, {
    method: 'POST',
    token: agBossToken,
  });
  assert.equal(claimMsRes.status, 200);
  assert.equal(claimMsRes.data.coinsAwarded, giftEvent.milestoneCoins);

  const dupClaimMs = await api(srv.baseUrl, `/api/events/${giftEvent.id}/claim-milestone`, {
    method: 'POST',
    token: agBossToken,
  });
  assert.equal(dupClaimMs.status, 409);

  // Simulate 24h expiry -> verifies automatic Frame + Coins payout & Cycle #2 rotation
  srv.db.prepare("UPDATE events SET ends_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(giftEvent.id);
  const settledEventsRes = await api(srv.baseUrl, '/api/events', { token: agBossToken });
  assert.equal(settledEventsRes.status, 200);
  const winnerRow = settledEventsRes.data.recentWinners.find((w) => w.userId === agBossId && w.rank === 1);
  assert.ok(winnerRow);
  assert.equal(winnerRow.frameId, 'frame_royal_wings');
  const wonInv = srv.db
    .prepare("SELECT * FROM user_inventory WHERE user_id = ? AND item_id = 'frame_royal_wings'")
    .get(agBossId);
  assert.ok(wonInv);
  const nextCycleEv = settledEventsRes.data.events.find((e) => e.templateId === giftEvent.templateId);
  assert.equal(nextCycleEv.cycleNumber, 2);

  // Default startup has ZERO AI demo bots/rooms; manual Admin AI Cast controls remain isolated if invoked
  const defaultBotsCount = srv.db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE COALESCE(is_bot, 0) = 1').get().cnt;
  assert.equal(defaultBotsCount, 0);
  const superAdminToken = adminToken;
  const ledgerBeforeBots = srv.db.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(coins_amount), 0) AS sumCoins FROM platform_ledger').get();

  const startAiRes = await api(srv.baseUrl, '/api/admin/ai-cast', {
    method: 'POST',
    token: superAdminToken,
    body: { action: 'start' },
  });
  assert.equal(startAiRes.status, 200);
  assert.equal(startAiRes.data.running, true);
  assert.equal(startAiRes.data.botCount, 6);
  assert.equal(startAiRes.data.roomCount, 3);
  assert.equal(startAiRes.data.bots.every((b) => b.coin_balance === 10000), true);

  // AI rooms appear with seated bots & open seats for humans
  const aiRoomDetail = await api(srv.baseUrl, '/api/rooms/room_ai_vibes', { token: agBossToken });
  assert.equal(aiRoomDetail.status, 200);
  assert.ok(aiRoomDetail.data.seats.filter((s) => s.user_id).length >= 3);
  assert.ok(aiRoomDetail.data.seats.filter((s) => !s.user_id).length >= 4);

  // Bot gameplay + bot-to-bot gift update bot profile only (NEVER platform_ledger or global rankings or events)
  srv.aiCast.playBotGameRound();
  srv.db.prepare('UPDATE users SET coin_balance = 100000 WHERE is_bot = 1').run();
  const botGiftOut = srv.aiCast.performBotToBotGift('room_ai_vibes');
  assert.ok(botGiftOut);

  const ledgerAfterBots = srv.db.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(coins_amount), 0) AS sumCoins FROM platform_ledger').get();
  assert.equal(ledgerAfterBots.cnt, ledgerBeforeBots.cnt);
  assert.equal(ledgerAfterBots.sumCoins, ledgerBeforeBots.sumCoins);

  const recipientBotProf = await api(srv.baseUrl, `/api/auth/profile/${botGiftOut.recipientId}`, { token: agBossToken });
  assert.equal(recipientBotProf.status, 200);
  assert.equal(recipientBotProf.data.profile.isBot, true);
  assert.ok(recipientBotProf.data.profile.diamondBalance >= 0);
  assert.ok(recipientBotProf.data.profile.charmScore > 0);

  const rankingsClean = await api(srv.baseUrl, '/api/rooms/rankings', { token: agBossToken });
  assert.equal(rankingsClean.data.giftRanking.some((u) => String(u.id).startsWith('ai_bot_')), false);
  assert.equal(rankingsClean.data.cpRanking.some((u) => String(u.id).startsWith('ai_bot_')), false);
  assert.equal(rankingsClean.data.familyRanking.some((r) => String(r.id).startsWith('room_ai_')), false);

  const eventsClean = await api(srv.baseUrl, '/api/events', { token: agBossToken });
  assert.equal(
    eventsClean.data.events.some((ev) => ev.leaderboard.some((row) => String(row.userId).startsWith('ai_bot_'))),
    false
  );

  // Purge cleanly removes all demo bots & AI rooms
  const purgeAiRes = await api(srv.baseUrl, '/api/admin/ai-cast', {
    method: 'POST',
    token: superAdminToken,
    body: { action: 'purge' },
  });
  assert.equal(purgeAiRes.status, 200);
  assert.equal(purgeAiRes.data.running, false);
  assert.equal(purgeAiRes.data.botCount, 0);
  assert.equal(purgeAiRes.data.roomCount, 0);

  // v11.6.0: Super Admin Infinity Unlocks (Rooms Lv.5, Store Equip, Badges Equip) & 1M Real Coin Claim + MD Preservation
  const adminRoomNew = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: superAdminToken,
    body: { title: 'Infinity Unlock Lounge' },
  });
  assert.equal(adminRoomNew.status, 201);
  assert.equal(adminRoomNew.data.room.room_level, 5);

  const adminThemeChange = await api(srv.baseUrl, `/api/rooms/${adminRoomNew.data.room.id}/theme`, {
    method: 'PATCH',
    token: superAdminToken,
    body: { themeId: 'royal_gold' },
  });
  assert.equal(adminThemeChange.status, 200);

  const adminEquipVipFrame = await api(srv.baseUrl, '/api/store/equip', {
    method: 'POST',
    token: superAdminToken,
    body: { itemId: 'vip_frame_10' },
  });
  assert.equal(adminEquipVipFrame.status, 200);
  assert.equal(adminEquipVipFrame.data.user.equippedFrame, 'vip_frame_10');

  const adminClaim1M = await api(srv.baseUrl, '/api/wallet/claim-welcome-coins', {
    method: 'POST',
    token: superAdminToken,
  });
  assert.equal(adminClaim1M.status, 201);
  assert.equal(adminClaim1M.data.granted, 1000000);
  assert.equal(adminClaim1M.data.coinBalance, 1000000);

  const dupClaim1M = await api(srv.baseUrl, '/api/wallet/claim-welcome-coins', {
    method: 'POST',
    token: superAdminToken,
  });
  assert.equal(dupClaim1M.status, 409);

  // MD preservation + Full Strip Reset (crowns/frames/badges/rooms/balances) + 1M Claim Offer check via v117_full_strip_reset_v1
  const { initDatabase } = await import('../src/db.mjs');
  const tmpMigPath = path.join(srv.uploadsDir, 'mig_check.sqlite');
  fs.rmSync(tmpMigPath, { force: true });
  const fileDb = initDatabase(tmpMigPath, { admin: { email: 'admin@auraparty.app', password: 'Admin@Aura2026' } });
  fileDb.prepare(
    `INSERT INTO users (id, uid, role, name, email, phone, password_hash, avatar_url, coin_balance, fun_coins, diamond_balance, xp, user_level, vip_level, vip_points, equipped_frame, equipped_enter_effect, equipped_badge, custom_uid, invite_code, welcome_coins_claimed, fun_coins_claimed, created_at)
     VALUES ('u_md', '5550001', 'user', 'MD', 'md@test.in', '+911111111111', 'x', '👑', 7777777, 100000, 5000, 9999, 12, 5, 100000, 'vip_frame_5', 'vip_enter_5', 'vip_partner', '88888888', 'MDINV1', 1, 1, '2026-01-01T00:00:00Z'),
            ('u_tst', '5550002', 'user', 'Test User', 'test@test.in', '+912222222222', 'x', '🎧', 888888, 200000, 3000, 5000, 6, 3, 20000000, 'vip_frame_3', 'vip_enter_3', 'vip_partner', '77777777', 'TSTINV2', 1, 1, '2026-01-01T00:00:00Z')`
  ).run();
  fileDb.prepare(
    `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
     VALUES ('inv_md', 'u_md', 'vip_frame_5', 'frames', '2099-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
            ('inv_tst', 'u_tst', 'vip_frame_3', 'frames', '2099-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`
  ).run();
  fileDb.prepare(
    `INSERT INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
     VALUES ('bdg_md', 'u_md', 'vip_partner', 'admin', 'kept', '2026-01-01T00:00:00Z'),
            ('bdg_tst', 'u_tst', 'vip_partner', 'admin', 'strip', '2026-01-01T00:00:00Z')`
  ).run();
  fileDb.prepare(
    `INSERT INTO rooms (id, room_code, title, host_id, theme_id, category, room_level, heat_score, created_at)
     VALUES ('rm_tst', '5550099', 'Test LV4 Room', 'u_tst', 'royal_gold', 'popular', 4, 15000, '2026-01-01T00:00:00Z')`
  ).run();
  fileDb.prepare("DELETE FROM schema_meta WHERE key IN ('v116_reset_and_offer_v1', 'v117_full_strip_reset_v1')").run();
  fileDb.close();
  const reinitDb = initDatabase(tmpMigPath, { admin: { email: 'admin@auraparty.app', password: 'Admin@Aura2026' } });
  const mdRow = reinitDb.prepare("SELECT coin_balance, user_level, vip_level, equipped_frame, equipped_badge, custom_uid, welcome_coins_claimed, fun_coins_claimed FROM users WHERE id = 'u_md'").get();
  const tstRow = reinitDb.prepare("SELECT coin_balance, fun_coins, diamond_balance, user_level, vip_level, vip_points, equipped_frame, equipped_enter_effect, equipped_badge, custom_uid, welcome_coins_claimed, fun_coins_claimed FROM users WHERE id = 'u_tst'").get();
  const tstInvCnt = reinitDb.prepare("SELECT COUNT(*) AS cnt FROM user_inventory WHERE user_id = 'u_tst'").get().cnt;
  const tstBdgCnt = reinitDb.prepare("SELECT COUNT(*) AS cnt FROM user_badges WHERE user_id = 'u_tst'").get().cnt;
  const mdInvCnt = reinitDb.prepare("SELECT COUNT(*) AS cnt FROM user_inventory WHERE user_id = 'u_md'").get().cnt;
  const mdBdgCnt = reinitDb.prepare("SELECT COUNT(*) AS cnt FROM user_badges WHERE user_id = 'u_md'").get().cnt;
  const tstRoom = reinitDb.prepare("SELECT room_level, heat_score FROM rooms WHERE id = 'rm_tst'").get();
  const admRow = reinitDb.prepare("SELECT coin_balance, user_level, vip_level, equipped_frame, equipped_badge, welcome_coins_claimed FROM users WHERE role = 'super_admin'").get();
  assert.equal(mdRow.coin_balance, 7777777);
  assert.equal(mdRow.user_level, 12);
  assert.equal(mdRow.vip_level, 5);
  assert.equal(mdRow.equipped_frame, 'vip_frame_5');
  assert.equal(mdRow.equipped_badge, 'vip_partner');
  assert.equal(mdRow.welcome_coins_claimed, 0);
  assert.equal(mdRow.fun_coins_claimed, 0);
  assert.equal(mdInvCnt, 1);
  assert.equal(mdBdgCnt, 1);
  assert.equal(tstRow.coin_balance, 0);
  assert.equal(tstRow.fun_coins, 0);
  assert.equal(tstRow.diamond_balance, 0);
  assert.equal(tstRow.user_level, 1);
  assert.equal(tstRow.vip_level, 0);
  assert.equal(tstRow.vip_points, 0);
  assert.equal(tstRow.equipped_frame, '');
  assert.equal(tstRow.equipped_enter_effect, '');
  assert.equal(tstRow.equipped_badge, '');
  assert.equal(tstRow.custom_uid, '');
  assert.equal(tstRow.welcome_coins_claimed, 0);
  assert.equal(tstRow.fun_coins_claimed, 0);
  assert.equal(tstInvCnt, 0);
  assert.equal(tstBdgCnt, 0);
  assert.equal(tstRoom.room_level, 1);
  assert.equal(tstRoom.heat_score, 0);
  assert.equal(admRow.coin_balance, 0);
  assert.equal(admRow.user_level, 1);
  assert.equal(admRow.equipped_frame, 'vip_frame_super_admin');
  assert.equal(admRow.equipped_badge, 'super_admin');
  assert.equal(admRow.welcome_coins_claimed, 0);
  reinitDb.close();

  // v12.0.0 Aura Arena: Animated Gifts/Stickers, Winged Frames, Pegasus Ride, PK Arena, Top-3 Podium, DM Stickers & Family Check-In
  const mastiFanRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Aura Challenger', email: 'aura.challenger@example.com', phone: '+919855551234', password: 'password123', gender: 'male', age: 25 },
  });
  assert.equal(mastiFanRes.status, 201);
  const mastiFanToken = mastiFanRes.data.token;
  const mastiFanId = mastiFanRes.data.user.id;

  const v12Gifts = await api(srv.baseUrl, '/api/gifts', { token: mastiFanToken });
  assert.equal(v12Gifts.status, 200);
  for (const gid of ['gift_pk_gloves', 'gift_treasure_chest', 'gift_pegasus_wings', 'gift_golden_dragon']) {
    const found = v12Gifts.data.gifts.find((g) => g.id === gid);
    assert.ok(found, `Missing Aura gift ${gid}`);
    assert.equal(found.animatedUrl, `/assets/gifts_anim/${gid}.webp`);
  }
  assert.equal(v12Gifts.data.stickers.length, 18);

  const v12Store = await api(srv.baseUrl, '/api/store', { token: mastiFanToken });
  for (const sid of ['frame_aura_angel_wings', 'frame_aura_flame_crown', 'frame_aura_sapphire_wings', 'enter_pegasus_chariot']) {
    assert.ok(v12Store.data.catalog.some((c) => c.id === sid), `Missing Aura store item ${sid}`);
  }

  const v12Events = await api(srv.baseUrl, '/api/events', { token: mastiFanToken });
  for (const eid of ['evt_aura_pk', 'evt_aura_pegasus']) {
    assert.ok(v12Events.data.events.some((e) => e.templateId === eid), `Missing Aura event ${eid}`);
  }

  // PK Arena Live Battle (Start -> Gift Auto-Score -> Top-3 Podium -> Stop)
  const pkRoomId = adminRoomNew.data.room.id;
  const adminRow = srv.db.prepare('SELECT id FROM users WHERE role = ?').get('super_admin');
  srv.db.prepare('UPDATE users SET coin_balance = 50000000 WHERE id = ?').run(mastiFanId);

  const pkHostWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(superAdminToken)}`);
  const pkFanWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(mastiFanToken)}`);
  t.after(() => {
    try { pkHostWs.terminate(); } catch {}
    try { pkFanWs.terminate(); } catch {}
  });
  await Promise.all([
    new Promise((res, rej) => { pkHostWs.once('open', res); pkHostWs.once('error', rej); }),
    new Promise((res, rej) => { pkFanWs.once('open', res); pkFanWs.once('error', rej); }),
  ]);
  pkHostWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  pkFanWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  await new Promise((r) => setTimeout(r, 80));

  const pkStarted = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for team_pk_start')), 2000);
    pkFanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'game_state' && ev.games?.party?.teamPk?.active) {
        clearTimeout(tm);
        resolve(ev.games.party.teamPk);
      }
    });
  });
  pkHostWs.send(JSON.stringify({ type: 'team_pk_start', durationMins: 5, title: 'Aura Red vs Blue PK' }));
  const startedPkState = await pkStarted;
  assert.equal(startedPkState.active, true);

  const listWhilePk = await api(srv.baseUrl, '/api/rooms?tab=popular', { token: mastiFanToken });
  assert.equal(listWhilePk.data.rooms.find((r) => r.id === pkRoomId)?.isPkLive, true);

  // Send PK Gloves (1M Coins) -> auto-adds to Red Team & populates Top-3 Supporter Podium
  const pkGiftRes = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: mastiFanToken,
    body: { roomId: pkRoomId, recipientId: adminRow.id, giftId: 'gift_pk_gloves', quantity: 1 },
  });
  assert.equal(pkGiftRes.status, 201);
  assert.equal(pkGiftRes.data.topGifters[0].userId, mastiFanId);
  assert.ok(pkGiftRes.data.topGifters[0].totalCoins >= 1000000);

  const pkRoomSnapshot = await api(srv.baseUrl, `/api/rooms/${pkRoomId}`, { token: mastiFanToken });
  assert.equal(pkRoomSnapshot.status, 200);
  assert.equal(pkRoomSnapshot.data.roomPk.active, true);
  assert.ok(pkRoomSnapshot.data.roomPk.redScore >= 1000000);
  assert.equal(pkRoomSnapshot.data.topGifters[0].userId, mastiFanId);

  // Animated Sticker Reaction -> broadcasts reaction + persists chat message with stickerId
  const stkChatP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for animated sticker chat message')), 2000);
    pkHostWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'chat_message' && ev.message?.meta_json?.includes('stk_kiss')) {
        clearTimeout(tm);
        resolve(ev.message);
      }
    });
  });
  pkFanWs.send(JSON.stringify({ type: 'reaction', stickerId: 'stk_kiss', postChat: true }));
  const stkChatMsg = await stkChatP;
  assert.equal(JSON.parse(stkChatMsg.meta_json).stickerId, 'stk_kiss');

  pkHostWs.send(JSON.stringify({ type: 'team_pk_stop' }));
  await new Promise((r) => setTimeout(r, 80));

  // Animated Sticker in DM
  const dmStkRes = await api(srv.baseUrl, '/api/messages/dm', {
    method: 'POST',
    token: mastiFanToken,
    body: { receiverId: adminRow.id, content: '', stickerUrl: '/assets/stickers_anim/stk_kiss.webp' },
  });
  assert.equal(dmStkRes.status, 201);
  assert.equal(dmStkRes.data.message.image_url, '/assets/stickers_anim/stk_kiss.webp');

  // Family Daily Check-In (+5,000 Battle XP once per day)
  await api(srv.baseUrl, '/api/families/create', {
    method: 'POST',
    token: mastiFanToken,
    body: { name: 'Aura Warriors', bio: 'PK & Checkin' },
  });
  const famCheckinRes = await api(srv.baseUrl, '/api/families/checkin', {
    method: 'POST',
    token: mastiFanToken,
  });
  assert.equal(famCheckinRes.status, 201);
  assert.equal(famCheckinRes.data.addedXp, 5000);
  assert.equal(famCheckinRes.data.family.checkedInToday, true);

  const dupFamCheckin = await api(srv.baseUrl, '/api/families/checkin', {
    method: 'POST',
    token: mastiFanToken,
  });
  assert.equal(dupFamCheckin.status, 400);

  pkHostWs.terminate();
  pkFanWs.terminate();
  await new Promise((r) => setTimeout(r, 60));

  // v12.1.0: Coin-Aligned User Level Scaling (1L-2L Gifts stay Lv.2, never Lv.40!), Smart Game Bots & Royal Roulette
  const { calculateLevelFromXp } = await import('../src/config.mjs');
  assert.equal(calculateLevelFromXp(0), 1);
  assert.equal(calculateLevelFromXp(200000), 2);
  assert.equal(calculateLevelFromXp(4000000), 7);
  assert.ok(calculateLevelFromXp(152100000) >= 40);

  const lvlRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Level Tester', email: 'lvl.test@example.com', phone: '+919866661111', password: 'password123', gender: 'male', age: 25 },
  });
  assert.equal(lvlRes.status, 201);
  const lvlToken = lvlRes.data.token;
  await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: lvlToken,
    body: { roomId: pkRoomId, recipientId: adminRow.id, giftId: 'gift_gem', quantity: 2 },
  });
  const lvlAfterGift = await api(srv.baseUrl, '/api/auth/me', { token: lvlToken });
  assert.ok(lvlAfterGift.data.user.userLevel <= 3, `2L gift must stay realistic (<= Lv.3), got Lv.${lvlAfterGift.data.user.userLevel}`);

  // Smart Bots unit checks (Ludo spawns 2nd piece on 6 + prioritizes capture, TTT blocks/wins via Minimax, Carrom 2D physics)
  const { chooseBestLudoToken, chooseBestTttCell, planSmartCarromShot } = await import('../src/routes/gameAiEngine.mjs');
  const ludoSpawnPick = chooseBestLudoToken({
    tokensBySeat: [[5, 14, -1, -1], [4, -1, -1, -1]],
    seatIdx: 1,
    dice: 6,
    movable: [0, 1, 2, 3],
    safeTiles: new Set([0, 9, 11, 18, 20, 22, 31, 33, 40, 42]),
    homeStep: 47,
    getGlobalTile: (s, rel) => (rel < 0 || rel > 42 ? -1 : ([0, 11, 22, 33][s % 4] + rel) % 44),
  });
  assert.ok(ludoSpawnPick >= 1, `Smart Ludo AI should spawn a new piece on 6 instead of blindly looping #0 (picked #${ludoSpawnPick})`);

  const ludoCapturePick = chooseBestLudoToken({
    tokensBySeat: [[16, -1, -1, -1], [1, 10, -1, -1]],
    seatIdx: 1,
    dice: 4,
    movable: [0, 1],
    safeTiles: new Set([0, 9, 11, 18, 20, 22, 31, 33, 40, 42]),
    homeStep: 47,
    getGlobalTile: (s, rel) => (rel < 0 || rel > 42 ? -1 : ([0, 11, 22, 33][s % 4] + rel) % 44),
  });
  assert.equal(ludoCapturePick, 0, 'Smart Ludo AI should prioritize capturing exposed enemy at tile 16');

  const tttBlock = chooseBestTttCell(['X', 'X', null, null, 'O', null, null, null, null], 'O', 'X');
  assert.equal(tttBlock, 2, 'Smart TTT Minimax AI must block opponent winning line');

  const carromShot = planSmartCarromShot({
    pucks: [{ id: 'p_target', color: 'white', x: 310, y: 90, pocketed: false }, { id: 'queen', color: 'queen', x: 200, y: 200, pocketed: false }],
    queenPendingSeat: null,
  }, 0);
  assert.ok(carromShot && Number.isFinite(carromShot.vx) && Array.isArray(carromShot.sim.pucks));

  // Royal Roulette 5-Round Multiplayer vs Smart Bot
  const roulCreate = await api(srv.baseUrl, '/api/multiplayer/tables', {
    method: 'POST',
    token: lvlToken,
    body: { gameType: 'roulette', mode: 'free', maxPlayers: 2, withBot: true },
  });
  assert.equal(roulCreate.status, 201);
  assert.equal(roulCreate.data.table.state.round, 1);
  assert.equal(roulCreate.data.table.state.luckyNumbers.length, 3);
  const roulId = roulCreate.data.table.id;

  const overBetTry = await api(srv.baseUrl, `/api/multiplayer/tables/${roulId}/action`, {
    method: 'POST',
    token: lvlToken,
    body: { action: 'roulette_spin', payload: { bets: [{ target: 'red', amount: 999999 }] } },
  });
  assert.equal(overBetTry.status, 400);

  let roulTbl = roulCreate.data.table;
  for (let round = 1; round <= 5 && roulTbl.status === 'playing'; round++) {
    const spinRes = await api(srv.baseUrl, `/api/multiplayer/tables/${roulId}/action`, {
      method: 'POST',
      token: lvlToken,
      body: {
        action: 'roulette_spin',
        payload: {
          bets: [
            { target: 'red', amount: 500 },
            { target: `n:${roulTbl.state.luckyNumbers[0].num}`, amount: 100 },
          ],
        },
      },
    });
    assert.equal(spinRes.status, 200);
    roulTbl = spinRes.data.table;
    assert.ok(roulTbl.state.lastSpin && roulTbl.state.lastSpin.winNum >= 0 && roulTbl.state.lastSpin.winNum <= 36);
  }
  assert.equal(roulTbl.status, 'finished');

  // v12.2.0: Shared Synchronized Room Music (Upload + Range 206 + WS room_music_state Broadcast + DJ Lock + Stop)
  const sampleMp3B64 = Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00AuraPartyBeat').toString('base64');
  const musicUploadRes = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/music`, {
    method: 'POST',
    token: superAdminToken,
    body: { audioDataUrl: `data:audio/mpeg;base64,${sampleMp3B64}`, title: 'Party Test Beat' },
  });
  assert.equal(musicUploadRes.status, 201);
  assert.match(musicUploadRes.data.url, /^\/uploads\/song_.*\.mp3$/);
  const uploadedSongUrl = musicUploadRes.data.url;

  const audioFullRes = await fetch(`${srv.baseUrl}${uploadedSongUrl}`);
  assert.equal(audioFullRes.status, 200);
  assert.equal(audioFullRes.headers.get('content-type'), 'audio/mpeg');
  const audioRangeRes = await fetch(`${srv.baseUrl}${uploadedSongUrl}`, { headers: { Range: 'bytes=0-3' } });
  assert.equal(audioRangeRes.status, 206);
  const rangeBuf = Buffer.from(await audioRangeRes.arrayBuffer());
  assert.equal(rangeBuf.length, 4);
  assert.equal(rangeBuf.subarray(0, 3).toString('utf8'), 'ID3');

  const musicHostWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(superAdminToken)}`);
  const musicFanWs = new WebSocket(`${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(mastiFanToken)}`);
  t.after(() => {
    try { musicHostWs.terminate(); } catch {}
    try { musicFanWs.terminate(); } catch {}
  });
  await Promise.all([
    new Promise((res, rej) => { musicHostWs.once('open', res); musicHostWs.once('error', rej); }),
    new Promise((res, rej) => { musicFanWs.once('open', res); musicFanWs.once('error', rej); }),
  ]);
  musicHostWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  musicFanWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  await new Promise((r) => setTimeout(r, 80));

  const fanMusicStartedP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for room_music_state start')), 2000);
    musicFanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_music_state' && ev.music?.active) {
        clearTimeout(tm);
        resolve(ev.music);
      }
    });
  });
  musicHostWs.send(JSON.stringify({ type: 'room_music_update', action: 'start', audioUrl: uploadedSongUrl, title: 'Party Test Beat' }));
  const startedMusic = await fanMusicStartedP;
  assert.equal(startedMusic.active, true);
  assert.equal(startedMusic.audioUrl, uploadedSongUrl);
  assert.equal(startedMusic.title, 'Party Test Beat');

  const fanHijackErrP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for DJ lock error_notice')), 2000);
    musicFanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'error_notice' && ev.error?.includes('playing music')) {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  musicFanWs.send(JSON.stringify({ type: 'room_music_update', action: 'start', audioUrl: '/assets/audio/ambient_party.wav', title: 'Hijack Try' }));
  const fanHijackErr = await fanHijackErrP;
  assert.ok(fanHijackErr.error.includes('playing music'));

  const fanUploadWhileActiveRes = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/music`, {
    method: 'POST',
    token: mastiFanToken,
    body: { audioDataUrl: `data:audio/mpeg;base64,${sampleMp3B64}`, title: 'Blocked Upload' },
  });
  assert.equal(fanUploadWhileActiveRes.status, 403);

  const roomSnapAfterMusic = await api(srv.baseUrl, `/api/rooms/${pkRoomId}`, { token: mastiFanToken });
  assert.equal(roomSnapAfterMusic.status, 200);
  assert.equal(roomSnapAfterMusic.data.roomMusic?.active, true);
  assert.equal(roomSnapAfterMusic.data.roomMusic?.audioUrl, uploadedSongUrl);

  const fanMusicStoppedP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for room_music_state stop')), 2000);
    musicFanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_music_state' && ev.music?.active === false) {
        clearTimeout(tm);
        resolve(ev.music);
      }
    });
  });
  musicHostWs.send(JSON.stringify({ type: 'room_music_update', action: 'stop' }));
  const stoppedMusic = await fanMusicStoppedP;
  assert.equal(stoppedMusic.active, false);

  musicHostWs.terminate();
  musicFanWs.terminate();
  await new Promise((r) => setTimeout(r, 60));

  // v12.3.0: Single-Player Royal Roulette + Interactive Royal Mines (5x5 Grid, Secret Safety, Cashout & Double-Cashout Guard)
  const claimFun = await api(srv.baseUrl, '/api/wallet/claim-fun-coins', {
    method: 'POST',
    token: mastiFanToken,
  });
  assert.ok([200, 201, 409].includes(claimFun.status));
  srv.db.prepare('UPDATE users SET fun_coins = 5000000, coin_balance = 5000000 WHERE id = ?').run(mastiFanId);

  const soloRouletteRes = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: mastiFanToken,
    body: {
      gameId: 'royal_roulette',
      betAmount: 30000,
      currency: 'COIN',
      practice: false,
      choice: {
        bets: [
          { target: 'red', amount: 20000 },
          { target: 'n:17', amount: 10000 },
        ],
      },
    },
  });
  assert.equal(soloRouletteRes.status, 201);
  assert.equal(soloRouletteRes.data.gameId, 'royal_roulette');
  assert.ok(soloRouletteRes.data.detail.winNum >= 0 && soloRouletteRes.data.detail.winNum <= 36);
  assert.equal(soloRouletteRes.data.detail.luckyNumbers.length, 3);

  // Interactive Mines in Fun Wallet with 1 mine (24 safe tiles) -> reveal 1 tile & cash out cleanly
  const minesLowBetRes = await api(srv.baseUrl, '/api/games/mines/start', {
    method: 'POST',
    token: mastiFanToken,
    body: { betAmount: 5000, minesCount: 1, currency: 'FUN' },
  });
  assert.equal(minesLowBetRes.status, 400);

  const minesStartRes = await api(srv.baseUrl, '/api/games/mines/start', {
    method: 'POST',
    token: mastiFanToken,
    body: { betAmount: 30000, minesCount: 1, currency: 'FUN' },
  });
  assert.equal(minesStartRes.status, 201);
  const minesRoundId = minesStartRes.data.round.id;
  assert.equal(minesStartRes.data.round.status, 'active');
  assert.equal(minesStartRes.data.round.mines, undefined);

  // Concurrent start must return 409 while round is active
  const minesDupStart = await api(srv.baseUrl, '/api/games/mines/start', {
    method: 'POST',
    token: mastiFanToken,
    body: { betAmount: 30000, minesCount: 1, currency: 'FUN' },
  });
  assert.equal(minesDupStart.status, 409);

  // Reveal tiles until we get either a safe tile or a bust (with 1 mine in 25 tiles, pick tile 0; if busted pick fresh round)
  let activeRoundId = minesRoundId;
  let minesRevealedSafe = false;
  let attempts = 0;
  while (!minesRevealedSafe && attempts < 4) {
    attempts += 1;
    const rev = await api(srv.baseUrl, '/api/games/mines/reveal', {
      method: 'POST',
      token: mastiFanToken,
      body: { roundId: activeRoundId, tileIndex: 0 },
    });
    assert.equal(rev.status, 200);
    if (!rev.data.busted) {
      minesRevealedSafe = true;
      assert.ok(rev.data.round.multiplier > 1);
      assert.equal(rev.data.round.mines, undefined);
      const cashout = await api(srv.baseUrl, '/api/games/mines/cashout', {
        method: 'POST',
        token: mastiFanToken,
        body: { roundId: activeRoundId },
      });
      assert.equal(cashout.status, 200);
      assert.equal(cashout.data.cashedOut, true);
      assert.ok(cashout.data.round.payoutAmount > 30000);
      assert.equal(cashout.data.round.mines.length, 1);

      // Double cashout must fail cleanly
      const cashoutAgain = await api(srv.baseUrl, '/api/games/mines/cashout', {
        method: 'POST',
        token: mastiFanToken,
        body: { roundId: activeRoundId },
      });
      assert.equal(cashoutAgain.status, 400);
    } else {
      assert.equal(rev.data.round.status, 'busted');
      assert.equal(rev.data.round.mines.length, 1);
      const retry = await api(srv.baseUrl, '/api/games/mines/start', {
        method: 'POST',
        token: mastiFanToken,
        body: { betAmount: 30000, minesCount: 1, currency: 'FUN' },
      });
      assert.equal(retry.status, 201);
      activeRoundId = retry.data.round.id;
    }
  }
  assert.ok(minesRevealedSafe);

  // v12.3.2: Sheru Bhai custom room entrance suppresses car/vehicle ride and emits 'enter_sheru_bhai'
  const sheruRegRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Sheru Bhai',
      email: 'sheru.bhai@example.com',
      phone: '+919866661234',
      password: 'password123',
      gender: 'male',
      age: 26,
    },
  });
  assert.equal(sheruRegRes.status, 201);
  const sheruToken = sheruRegRes.data.token;
  srv.db
    .prepare("UPDATE users SET vip_level = 10, equipped_enter_effect = 'vip_enter_10' WHERE id = ?")
    .run(sheruRegRes.data.user.id);

  const watcherWs = new WebSocket(
    `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(superAdminToken)}`
  );
  const sheruWs = new WebSocket(
    `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(sheruToken)}`
  );
  t.after(() => {
    try { watcherWs.terminate(); } catch {}
    try { sheruWs.terminate(); } catch {}
  });
  await Promise.all([
    new Promise((res, rej) => { watcherWs.once('open', res); watcherWs.once('error', rej); }),
    new Promise((res, rej) => { sheruWs.once('open', res); sheruWs.once('error', rej); }),
  ]);
  watcherWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  await new Promise((r) => setTimeout(r, 80));

  const sheruEntranceP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for Sheru room_entrance')), 2500);
    watcherWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_entrance' && ev.userId === sheruRegRes.data.user.id) {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  sheruWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  const sheruEntranceEv = await sheruEntranceP;
  assert.equal(sheruEntranceEv.enterEffectId, 'enter_sheru_bhai');
  assert.equal(sheruEntranceEv.userName, 'Sheru Bhai');

  // v12.6.0: Verify auto-restored Sheru Bhai (UID 58731334) + Aura Royal catalog & exclusive Gop Gop Card
  const restoredSheruLogin = await api(srv.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'sheru@auraparty.app', password: process.env.SHERU_DEFAULT_PASSWORD || 'Sheru@58731334' },
  });
  assert.equal(restoredSheruLogin.status, 200);
  assert.equal(restoredSheruLogin.data.user.uid, '58731334');
  assert.equal(restoredSheruLogin.data.user.hasGopGopCard, true);
  assert.equal(restoredSheruLogin.data.user.vipLevel, 10);
  assert.equal(restoredSheruLogin.data.user.equippedEnterEffect, 'enter_sheru_bhai');

  // Verify Aura Royal Collection items exist in Store & Gift catalogs and can be equipped/sent
  const auraStoreRes = await api(srv.baseUrl, '/api/store', { token: restoredSheruLogin.data.token });
  assert.equal(auraStoreRes.status, 200);
  assert.ok(auraStoreRes.data.catalog.some((x) => x.id === 'aura_rank_gold'));
  assert.ok(auraStoreRes.data.catalog.some((x) => x.id === 'aura_card_black_gold'));
  assert.ok(auraStoreRes.data.catalog.some((x) => x.id === 'theme_aura_palace'));
  assert.ok(giftsCatRes.data.gifts.some((g) => g.id === 'gift_aura_treasure'));
  assert.ok(giftsCatRes.data.gifts.some((g) => g.id === 'gift_aura_cp_ring'));

  const auraEquipRes = await api(srv.baseUrl, '/api/store/equip', {
    method: 'POST',
    token: restoredSheruLogin.data.token,
    body: { itemId: 'aura_card_black_gold' },
  });
  assert.equal(auraEquipRes.status, 200);
  assert.equal(auraEquipRes.data.user.equippedChatCard, 'aura_card_black_gold');

  // Free uid '58731334' from auto-seed so legacy test user sheruUidReg below can verify dynamic UID assignment
  srv.db.prepare("DELETE FROM users WHERE id = 'usr_sheru_58731334'").run();

  // v12.3.3: Specific UID 58731334 triggers 'enter_sheru_bhai' regardless of display name
  const sheruUidReg = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Royal Lion Crown',
      email: 'sheru.uid58731334@example.com',
      phone: '+919877771234',
      password: 'password123',
      gender: 'male',
      age: 27,
    },
  });
  assert.equal(sheruUidReg.status, 201);
  srv.db.prepare("UPDATE users SET uid = '58731334', vip_level = 9, equipped_enter_effect = 'vip_enter_9' WHERE id = ?").run(sheruUidReg.data.user.id);
  const uidSheruWs = new WebSocket(
    `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(sheruUidReg.data.token)}`
  );
  t.after(() => {
    try { uidSheruWs.terminate(); } catch {}
  });
  await new Promise((res, rej) => { uidSheruWs.once('open', res); uidSheruWs.once('error', rej); });
  const uidSheruP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for UID 58731334 room_entrance')), 2500);
    watcherWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_entrance' && ev.userId === sheruUidReg.data.user.id) {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  uidSheruWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  const uidSheruEv = await uidSheruP;
  assert.equal(uidSheruEv.enterEffectId, 'enter_sheru_bhai');
  assert.equal(uidSheruEv.userUid, '58731334');

  // v12.4.0: Gop Gop Card (UID 58731334) — 0-coin gifts (with real Diamonds to recipient), VIP 10 & Store + Anti-Spoof
  srv.db.prepare('UPDATE users SET coin_balance = 0, vip_level = 0, vip_points = 0 WHERE id = ?').run(sheruUidReg.data.user.id);
  const sheruMeRes = await api(srv.baseUrl, '/api/auth/me', { token: sheruUidReg.data.token });
  assert.equal(sheruMeRes.status, 200);
  assert.equal(sheruMeRes.data.user.hasGopGopCard, true);

  const sheruPubRes = await api(srv.baseUrl, `/api/auth/profile/${sheruUidReg.data.user.id}`, { token: mastiFanToken });
  assert.equal(sheruPubRes.status, 200);
  assert.equal(sheruPubRes.data.profile.hasGopGopCard, true);
  assert.equal(typeof sheruPubRes.data.profile.diamondBalance, 'number');

  const topGift = giftsCatRes.data.gifts.slice().sort((a, b) => b.coinCost - a.coinCost)[0];
  const recipBefore = srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(hostId)?.diamond_balance || 0;
  const gopGiftRes = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { roomId: pkRoomId, recipientId: hostId, giftId: topGift.id, quantity: 5 },
  });
  assert.equal(gopGiftRes.status, 201);
  assert.equal(gopGiftRes.data.gopGopCardUsed, true);
  assert.equal(gopGiftRes.data.coinsCharged, 0);
  assert.equal(gopGiftRes.data.senderCoinBalance, 0);
  assert.ok(gopGiftRes.data.creatorDiamonds > 0);
  const recipAfter = srv.db.prepare('SELECT diamond_balance FROM users WHERE id = ?').get(hostId)?.diamond_balance || 0;
  assert.equal(recipAfter - recipBefore, gopGiftRes.data.creatorDiamonds);

  const gopVipRes = await api(srv.baseUrl, '/api/wallet/buy-vip', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { level: 10 },
  });
  assert.equal(gopVipRes.status, 201);
  assert.equal(gopVipRes.data.gopGopCardUsed, true);
  assert.equal(gopVipRes.data.user.vipLevel, 10);
  assert.equal(gopVipRes.data.coinBalance, 0);

  const gopStoreRes = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { itemId: 'enter_neon_phoenix', autoEquip: true },
  });
  assert.equal(gopStoreRes.status, 201);
  assert.equal(gopStoreRes.data.coinBalance, 0);

  // Anti-spoof: user named "Sheru Bhai" without UID 58731334 gets NO Gop Gop Card & cannot claim 58731334
  srv.db.prepare('UPDATE users SET coin_balance = 0 WHERE id = ?').run(sheruRegRes.data.user.id);
  const spoofGiftErr = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: sheruRegRes.data.token,
    body: { roomId: pkRoomId, recipientId: hostId, giftId: topGift.id, quantity: 1 },
  });
  assert.equal(spoofGiftErr.status, 400);
  const hijackUidErr = await api(srv.baseUrl, '/api/store/custom-id', {
    method: 'POST',
    token: sheruRegRes.data.token,
    body: { customUid: '58731334' },
  });
  assert.equal(hijackUidErr.status, 403);

  // v12.5.0: Premium Video Entries (50M / 100M / 150M) + Sheru dual payment mode (Coins vs Gop Gop Card) + entry switch
  const pvStoreCat = await api(srv.baseUrl, '/api/store', { token: sheruUidReg.data.token });
  assert.equal(pvStoreCat.status, 200);
  const pvModi = pvStoreCat.data.catalog.find((x) => x.id === 'pventry_modi');
  const pvGandhi = pvStoreCat.data.catalog.find((x) => x.id === 'pventry_gandhi');
  const pvJack = pvStoreCat.data.catalog.find((x) => x.id === 'pventry_jack');
  assert.equal(pvModi?.coinCost, 50000000);
  assert.equal(pvGandhi?.coinCost, 100000000);
  assert.equal(pvJack?.coinCost, 150000000);

  // Regular user cannot spoof paymentMode: 'gop_card'
  const spoofGopStore = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: mastiFanToken,
    body: { itemId: 'pventry_modi', paymentMode: 'gop_card' },
  });
  assert.equal(spoofGopStore.status, 403);
  const spoofGopGift = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: mastiFanToken,
    body: { roomId: pkRoomId, recipientId: hostId, giftId: 'gift_rose', quantity: 1, paymentMode: 'gop_card' },
  });
  assert.equal(spoofGopGift.status, 403);

  // Sheru trying paymentMode: 'coins' at 0 Coins fails safely (must earn coins for coin mode)
  const sheruZeroCoinTry = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { itemId: 'pventry_modi', paymentMode: 'coins' },
  });
  assert.equal(sheruZeroCoinTry.status, 400);

  // Seed 100M earned Coins for Sheru -> Coins purchase deducts 50M; Gop Card purchase deducts 0; Coins gift deducts gift cost
  srv.db.prepare('UPDATE users SET coin_balance = 100000000 WHERE id = ?').run(sheruUidReg.data.user.id);
  const sheruCoinBuy = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { itemId: 'pventry_modi', paymentMode: 'coins', autoEquip: true },
  });
  assert.equal(sheruCoinBuy.status, 201);
  assert.equal(sheruCoinBuy.data.coinBalance, 50000000);

  const sheruCoinGift = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { roomId: pkRoomId, recipientId: hostId, giftId: 'gift_rose', quantity: 1, paymentMode: 'coins' },
  });
  assert.equal(sheruCoinGift.status, 201);
  assert.equal(sheruCoinGift.data.gopGopCardUsed, false);
  assert.ok(sheruCoinGift.data.senderCoinBalance < 50000000);
  const balanceBeforeGopJack = sheruCoinGift.data.senderCoinBalance;

  const sheruGopBuyJack = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { itemId: 'pventry_jack', paymentMode: 'gop_card', autoEquip: true },
  });
  assert.equal(sheruGopBuyJack.status, 201);
  assert.equal(sheruGopBuyJack.data.coinBalance, balanceBeforeGopJack);
  assert.equal(sheruGopBuyJack.data.user.equippedEnterEffect, 'pventry_jack');

  // Leave room explicitly (like navigating back to Store and re-entering room)
  uidSheruWs.send(JSON.stringify({ type: 'leave_room' }));
  await new Promise((r) => setTimeout(r, 60));
  uidSheruWs.terminate();

  // When Sheru equips pventry_jack -> WS emits 'pventry_jack'
  const sheruJackWs = new WebSocket(
    `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(sheruUidReg.data.token)}`
  );
  t.after(() => {
    try { sheruJackWs.terminate(); } catch {}
  });
  await new Promise((res, rej) => { sheruJackWs.once('open', res); sheruJackWs.once('error', rej); });
  const jackEntranceP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for pventry_jack room_entrance')), 2500);
    watcherWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_entrance' && ev.userId === sheruUidReg.data.user.id && ev.enterEffectId === 'pventry_jack') {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  sheruJackWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  const jackEv = await jackEntranceP;
  assert.equal(jackEv.enterEffectId, 'pventry_jack');

  // Unequip pventry_jack & re-enter -> falls back to default Sheru Dialogue ('enter_sheru_bhai')
  const sheruUnequip = await api(srv.baseUrl, '/api/store/equip', {
    method: 'POST',
    token: sheruUidReg.data.token,
    body: { itemId: 'pventry_jack', unequip: true },
  });
  assert.equal(sheruUnequip.status, 200);
  assert.equal(sheruUnequip.data.user.equippedEnterEffect, '');
  sheruJackWs.send(JSON.stringify({ type: 'leave_room' }));
  await new Promise((r) => setTimeout(r, 60));
  const fallbackSheruP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for enter_sheru_bhai fallback')), 2500);
    watcherWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_entrance' && ev.userId === sheruUidReg.data.user.id && ev.enterEffectId === 'enter_sheru_bhai') {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  sheruJackWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  const fallbackEv = await fallbackSheruP;
  assert.equal(fallbackEv.enterEffectId, 'enter_sheru_bhai');

  // Regular user buys & equips pventry_gandhi -> WS emits 'pventry_gandhi'
  srv.db.prepare('UPDATE users SET coin_balance = 150000000 WHERE id = ?').run(mastiFanId);
  const fanBuyGandhi = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: mastiFanToken,
    body: { itemId: 'pventry_gandhi', autoEquip: true },
  });
  assert.equal(fanBuyGandhi.status, 201);
  assert.equal(fanBuyGandhi.data.coinBalance, 50000000);
  const fanGandhiWs = new WebSocket(
    `${srv.baseUrl.replace('http://', 'ws://')}/ws?token=${encodeURIComponent(mastiFanToken)}`
  );
  t.after(() => {
    try { fanGandhiWs.terminate(); } catch {}
  });
  await new Promise((res, rej) => { fanGandhiWs.once('open', res); fanGandhiWs.once('error', rej); });
  const gandhiEntranceP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for pventry_gandhi room_entrance')), 2500);
    watcherWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'room_entrance' && ev.userId === mastiFanId && ev.enterEffectId === 'pventry_gandhi') {
        clearTimeout(tm);
        resolve(ev);
      }
    });
  });
  fanGandhiWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  const gandhiEv = await gandhiEntranceP;
  assert.equal(gandhiEv.enterEffectId, 'pventry_gandhi');

  sheruJackWs.terminate();
  fanGandhiWs.terminate();
  uidSheruWs.terminate();
  watcherWs.terminate();
  sheruWs.terminate();
  await new Promise((r) => setTimeout(r, 50));
});

test('Video Live Streaming, 1v1 Video PK Battles, Audience Voting, TargetSide Gifts & Likes', async (t) => {
  const srv = await startTestServer();
  t.after(() => {
    srv.aiCast?.stopAiCast?.();
    srv.wss.close();
    srv.server.closeAllConnections?.();
    srv.server.close();
    srv.db.close();
    fs.rmSync(srv.uploadsDir, { recursive: true, force: true });
  });

  const hostRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Video Host', email: 'vhost@example.com', phone: '+919877770001', password: 'password123', gender: 'female', age: 24 },
  });
  const challengerRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Video Challenger', email: 'vchallenger@example.com', phone: '+919877770002', password: 'password123', gender: 'male', age: 25 },
  });
  const fanRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Video Fan', email: 'vfan@example.com', phone: '+919877770003', password: 'password123', gender: 'male', age: 23 },
  });
  assert.equal(hostRes.status, 201);
  assert.equal(challengerRes.status, 201);
  assert.equal(fanRes.status, 201);

  const hostToken = hostRes.data.token;
  const challengerToken = challengerRes.data.token;
  const fanToken = fanRes.data.token;
  const hostId = hostRes.data.user.id;
  const challengerId = challengerRes.data.user.id;
  const fanId = fanRes.data.user.id;

  srv.db.prepare('UPDATE users SET coin_balance = 5000000 WHERE id = ?').run(fanId);

  // Create Video Live (4 seats) and 1v1 Video PK (2 seats) rooms
  const liveCreate = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostToken,
    body: { title: 'Video Live Show', category: 'Music', roomMode: 'video_live' },
  });
  assert.equal(liveCreate.status, 201);
  assert.equal(liveCreate.data.room.room_mode, 'video_live');
  assert.equal(liveCreate.data.room.mic_mode, 4);

  const pkCreate = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostToken,
    body: { title: '1v1 Battle Arena', category: 'PK', roomMode: 'video_pk' },
  });
  assert.equal(pkCreate.status, 201);
  assert.equal(pkCreate.data.room.room_mode, 'video_pk');
  assert.equal(pkCreate.data.room.mic_mode, 2);
  const pkRoomId = pkCreate.data.room.id;

  // tab=video lists both video_live and video_pk rooms
  const videoFeed = await api(srv.baseUrl, '/api/rooms?tab=video', { token: fanToken });
  assert.equal(videoFeed.status, 200);
  const videoIds = new Set(videoFeed.data.rooms.map((r) => r.id));
  assert.ok(videoIds.has(liveCreate.data.room.id));
  assert.ok(videoIds.has(pkRoomId));

  // Connect WebSockets for host, challenger, and audience viewer
  const wsUrl = srv.baseUrl.replace('http://', 'ws://');
  const hostWs = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(hostToken)}`);
  const challengerWs = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(challengerToken)}`);
  const fanWs = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(fanToken)}`);
  t.after(() => {
    try { hostWs.terminate(); } catch {}
    try { challengerWs.terminate(); } catch {}
    try { fanWs.terminate(); } catch {}
  });
  await Promise.all([
    new Promise((res, rej) => { hostWs.once('open', res); hostWs.once('error', rej); }),
    new Promise((res, rej) => { challengerWs.once('open', res); challengerWs.once('error', rej); }),
    new Promise((res, rej) => { fanWs.once('open', res); fanWs.once('error', rej); }),
  ]);

  hostWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  challengerWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  fanWs.send(JSON.stringify({ type: 'join_room', roomId: pkRoomId }));
  await new Promise((r) => setTimeout(r, 80));

  // Challenger hops onto Right Video PK stage
  const challengerJoinedP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for game_state with challenger')), 2500);
    fanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      if (ev.type === 'game_state' && ev.games?.party?.teamPk?.rightUserId === challengerId) {
        clearTimeout(tm);
        resolve(ev.games.party.teamPk);
      }
    });
  });
  challengerWs.send(JSON.stringify({ type: 'video_pk_join' }));
  const pkWithChallenger = await challengerJoinedP;
  assert.equal(pkWithChallenger.rightUserId, challengerId);
  assert.equal(pkWithChallenger.mode, 'video_1v1');

  // Host starts 1v1 Video PK Battle
  const pkStartedP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for video_pk_start game_state')), 2500);
    fanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      const tp = ev.games?.party?.teamPk;
      if (ev.type === 'game_state' && tp?.active === true && tp?.mode === 'video_1v1') {
        clearTimeout(tm);
        resolve(tp);
      }
    });
  });
  hostWs.send(JSON.stringify({ type: 'video_pk_start', durationMins: 3, title: 'Supreme 1v1 Clash' }));
  const startedPk = await pkStartedP;
  assert.equal(startedPk.active, true);
  assert.equal(startedPk.mode, 'video_1v1');

  // Fan votes for right side via REST & hits 5s rate-limit cooldown on immediate retry
  const voteRightRes = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/pk-vote`, {
    method: 'POST',
    token: fanToken,
    body: { side: 'right' },
  });
  assert.equal(voteRightRes.status, 200);
  const vrPk = voteRightRes.data.roomPk || voteRightRes.data.pk;
  assert.equal(vrPk.rightVotes ?? vrPk.votesRight, 1);

  const voteCooldownRes = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/pk-vote`, {
    method: 'POST',
    token: fanToken,
    body: { side: 'left' },
  });
  assert.equal(voteCooldownRes.status, 429);

  // Challenger casts a vote for left via WS
  const voteLeftP = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error('Timeout waiting for WS video_pk_vote')), 2500);
    fanWs.on('message', (raw) => {
      const ev = JSON.parse(String(raw));
      const tp = ev.games?.party?.teamPk;
      if (ev.type === 'game_state' && (tp?.leftVotes || 0) >= 1) {
        clearTimeout(tm);
        resolve(tp);
      }
    });
  });
  challengerWs.send(JSON.stringify({ type: 'video_pk_vote', side: 'left' }));
  const afterLeftVote = await voteLeftP;
  assert.equal(afterLeftVote.leftVotes, 1);
  assert.equal(afterLeftVote.rightVotes, 1);

  // Fan sends targeted gifts to left and right sides
  const giftLeft = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: fanToken,
    body: { roomId: pkRoomId, recipientId: hostId, giftId: 'gift_rose', quantity: 2, targetSide: 'left' },
  });
  assert.equal(giftLeft.status, 201);

  const giftRight = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: fanToken,
    body: { roomId: pkRoomId, recipientId: challengerId, giftId: 'gift_rose', quantity: 3, targetSide: 'right' },
  });
  assert.equal(giftRight.status, 201);

  // Check room state reflects PK scores & incremental heart likes
  const likeRes = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/like`, {
    method: 'POST',
    token: fanToken,
  });
  assert.equal(likeRes.status, 200);
  assert.ok((likeRes.data.likesCount ?? 0) >= 1);

  const likeRes2 = await api(srv.baseUrl, `/api/rooms/${pkRoomId}/like`, {
    method: 'POST',
    token: fanToken,
  });
  assert.equal(likeRes2.status, 200);
  assert.equal(likeRes2.data.likesCount, likeRes.data.likesCount + 1);

  const roomDetail = await api(srv.baseUrl, `/api/rooms/${pkRoomId}`, { token: fanToken });
  assert.equal(roomDetail.status, 200);
  const leftPts = roomDetail.data.roomPk.redScore ?? roomDetail.data.roomPk.leftScore ?? 0;
  const rightPts = roomDetail.data.roomPk.blueScore ?? roomDetail.data.roomPk.rightScore ?? 0;
  assert.ok(leftPts > 0, `Expected leftPts > 0, roomPk=${JSON.stringify(roomDetail.data.roomPk)}`);
  assert.ok(rightPts > leftPts, `Expected rightPts > leftPts, got left=${leftPts} right=${rightPts} roomPk=${JSON.stringify(roomDetail.data.roomPk)}`);
  assert.ok((roomDetail.data.room.likes_count || 0) >= 2);

  // Stop PK and challenger leaves stage
  hostWs.send(JSON.stringify({ type: 'video_pk_stop' }));
  challengerWs.send(JSON.stringify({ type: 'video_pk_leave' }));
  await new Promise((r) => setTimeout(r, 80));
  hostWs.terminate();
  challengerWs.terminate();
  fanWs.terminate();
});

test('Clean-Slate Reset, Server-Authoritative Ludo, Host Sessions Analytics, Profile Views & Block/Report Safety', async (t) => {
  const srv = await startTestServer();
  t.after(() => {
    srv.aiCast?.stopAiCast?.();
    srv.wss.close();
    srv.server.closeAllConnections?.();
    srv.server.close();
    srv.db.close();
    fs.rmSync(srv.uploadsDir, { recursive: true, force: true });
  });

  // Clean-slate DB on cold start contains ONLY Super Admin (100) and Sheru Bhai (58731334)
  const seededUsers = srv.db.prepare('SELECT uid, name, role FROM users ORDER BY uid ASC').all();
  assert.equal(seededUsers.length, 2);
  const seededUids = new Set(seededUsers.map((u) => u.uid));
  assert.ok(seededUids.has('100'));
  assert.ok(seededUids.has('58731334'));

  // Register Alice & Bob
  const aliceRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice Host', email: 'alice6@example.com', phone: '+919877771001', password: 'password123', gender: 'female', age: 23 },
  });
  const bobRes = await api(srv.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Bob Viewer', email: 'bob6@example.com', phone: '+919877771002', password: 'password123', gender: 'male', age: 26 },
  });
  assert.equal(aliceRes.status, 201);
  assert.equal(bobRes.status, 201);
  const aliceToken = aliceRes.data.token;
  const bobToken = bobRes.data.token;
  const aliceId = aliceRes.data.user.id;
  const bobId = bobRes.data.user.id;

  // 1. Server-authoritative Solo Ludo ignores client-spoofed didWin and simulates full race on server
  const ludoRes = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: bobToken,
    body: { gameId: 'ludo', betAmount: 30000, currency: 'COIN', choice: { didWin: true, mode: 'race' } },
  });
  assert.equal(ludoRes.status, 201);
  assert.ok(Array.isArray(ludoRes.data.detail.rolls) && ludoRes.data.detail.rolls.length >= 4);
  const expectedWon = ludoRes.data.detail.winner === 'you';
  assert.equal(ludoRes.data.detail.won, expectedWon);
  assert.equal(ludoRes.data.payoutAmount, expectedWon ? Math.floor(30000 * 1.88) : 0);

  // 2. Host Sessions tracking + Real Agency/Host Diamond Analytics
  const roomCreate = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: aliceToken,
    body: { title: 'Alice Live Stage', category: 'Music', roomMode: 'video_live' },
  });
  assert.equal(roomCreate.status, 201);
  const roomId = roomCreate.data.room.id;

  const takeSeat = await api(srv.baseUrl, `/api/rooms/${roomId}/seats`, {
    method: 'POST',
    token: aliceToken,
    body: { seatNumber: 1, action: 'take' },
  });
  assert.equal(takeSeat.status, 200);

  const giftInLive = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: bobToken,
    body: { roomId, recipientId: aliceId, giftId: 'gift_rose', quantity: 1 },
  });
  assert.equal(giftInLive.status, 201);

  const leaveSeat = await api(srv.baseUrl, `/api/rooms/${roomId}/seats`, {
    method: 'POST',
    token: aliceToken,
    body: { seatNumber: 1, action: 'leave' },
  });
  assert.equal(leaveSeat.status, 200);

  const hostCenter = await api(srv.baseUrl, '/api/agency/host-center', { token: aliceToken });
  assert.equal(hostCenter.status, 200);
  assert.ok(hostCenter.data.hostData.sessions.length >= 1);
  assert.equal(hostCenter.data.hostData.sources.giftInLive, giftInLive.data.creatorDiamonds);
  assert.equal(hostCenter.data.hostData.trend.length, 6);
  const prevMonthsSum = hostCenter.data.hostData.trend.slice(0, 5).reduce((s, p) => s + p.value, 0);
  assert.equal(prevMonthsSum, 0, 'Past months with no ledger entries must stay 0 (no fake filler data)');

  // 3. Profile Views tracking & "Who Viewed Me" history
  const profileViewRes = await api(srv.baseUrl, `/api/auth/profile/${aliceId}`, { token: bobToken });
  assert.equal(profileViewRes.status, 200);
  assert.ok(profileViewRes.data.profileViewsCount >= 1);

  const whoViewedRes = await api(srv.baseUrl, '/api/auth/profile-views', { token: aliceToken });
  assert.equal(whoViewedRes.status, 200);
  assert.equal(whoViewedRes.data.views.length, 1);
  assert.equal(whoViewedRes.data.views[0].viewer_id, bobId);

  // 4. Discover Post Comments & Block / Report Safety
  const postRes = await api(srv.baseUrl, '/api/discover/posts', {
    method: 'POST',
    token: bobToken,
    body: { topic: 'Party', content: 'Hello AuraParty v2!' },
  });
  assert.equal(postRes.status, 201);
  const postId = postRes.data.post.id;

  const cmtRes = await api(srv.baseUrl, `/api/discover/posts/${postId}/comments`, {
    method: 'POST',
    token: aliceToken,
    body: { content: 'Welcome!' },
  });
  assert.equal(cmtRes.status, 201);

  const blockRes = await api(srv.baseUrl, `/api/auth/block/${bobId}`, {
    method: 'POST',
    token: aliceToken,
    body: { blocked: true },
  });
  assert.equal(blockRes.status, 200);
  assert.equal(blockRes.data.blocked, true);

  // Blocked user DMs fail cleanly with 403 & Discover feed hides blocked user posts
  const dmBlockedRes = await api(srv.baseUrl, '/api/messages/dm', {
    method: 'POST',
    token: bobToken,
    body: { receiverId: aliceId, content: 'Hi Alice' },
  });
  assert.equal(dmBlockedRes.status, 403);

  const feedAfterBlock = await api(srv.baseUrl, '/api/discover/posts?tab=latest', { token: aliceToken });
  assert.equal(feedAfterBlock.status, 200);
  assert.equal(feedAfterBlock.data.posts.some((p) => p.id === postId), false);

  // Report submission succeeds & Unblock restores DM capability
  const reportRes = await api(srv.baseUrl, '/api/auth/report', {
    method: 'POST',
    token: aliceToken,
    body: { targetUserId: bobId, reason: 'Spam behavior' },
  });
  assert.equal(reportRes.status, 201);
  assert.equal(reportRes.data.reported, true);

  const unblockRes = await api(srv.baseUrl, `/api/auth/block/${bobId}`, {
    method: 'POST',
    token: aliceToken,
    body: { blocked: false },
  });
  assert.equal(unblockRes.status, 200);
  assert.equal(unblockRes.data.blocked, false);
});


