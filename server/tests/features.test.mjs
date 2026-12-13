import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

  // Give fan 5000 test coins in memory DB for lifecycle test
  srv.db.prepare('UPDATE users SET coin_balance = 5000 WHERE id = ?').run(fanId);

  // 1. Store buy + equip + custom ID
  const buyRes = await api(srv.baseUrl, '/api/store/buy', {
    method: 'POST',
    token: fanToken,
    body: { itemId: 'frame_golden_laurel', autoEquip: true },
  });
  assert.equal(buyRes.status, 201);
  assert.equal(buyRes.data.user.equippedFrame, 'frame_golden_laurel');

  const cidRes = await api(srv.baseUrl, '/api/store/custom-id', {
    method: 'POST',
    token: fanToken,
    body: { customUid: '10000001' },
  });
  assert.equal(cidRes.status, 200);
  assert.equal(cidRes.data.user.customUid, '10000001');

  // 2. All 9 games work in practice mode AND real coin mode
  const gameIds = ['greedy_cat', 'lucky_olympus', 'lion_tiger', 'crash', 'fishing', 'slot_frenzy', 'chicken_cross', 'teen_patti', 'ludo'];
  for (const gameId of gameIds) {
    const pRes = await api(srv.baseUrl, '/api/games/play', {
      method: 'POST',
      token: fanToken,
      body: { gameId, betAmount: 100, practice: true },
    });
    assert.equal(pRes.status, 200);
    assert.equal(pRes.data.practice, true);
  }
  const coinGame = await api(srv.baseUrl, '/api/games/play', {
    method: 'POST',
    token: fanToken,
    body: { gameId: 'greedy_cat', betAmount: 100, currency: 'COIN', practice: false, choice: { selectedId: 'tomato' } },
  });
  assert.equal(coinGame.status, 201);

  const gamesSummary = await api(srv.baseUrl, '/api/games/summary', { token: fanToken });
  assert.equal(gamesSummary.status, 200);
  assert.equal(gamesSummary.data.games.length, 9);

  // 3. Room + Lucky Bag + Tiered Gift + Rocket progression
  const roomRes = await api(srv.baseUrl, '/api/rooms', {
    method: 'POST',
    token: hostToken,
    body: { title: 'Yuzi Royal Mic' },
  });
  const roomId = roomRes.data.room.id;

  const bagRes = await api(srv.baseUrl, `/api/rooms/${roomId}/lucky-bag`, {
    method: 'POST',
    token: fanToken,
    body: { totalCoins: 100, totalSlots: 3 },
  });
  assert.equal(bagRes.status, 201);

  const openBagRes = await api(srv.baseUrl, `/api/rooms/${roomId}/lucky-bag/${bagRes.data.bag.id}/open`, {
    method: 'POST',
    token: hostToken,
  });
  assert.equal(openBagRes.status, 200);
  assert.ok(openBagRes.data.coinsWon >= 1);

  const giftRes = await api(srv.baseUrl, '/api/gifts/send', {
    method: 'POST',
    token: fanToken,
    body: { roomId, recipientId: hostId, giftId: 'gift_crown', quantity: 1 },
  });
  assert.equal(giftRes.status, 201);
  assert.equal(giftRes.data.giftTier, 'A');
  assert.ok(giftRes.data.rocket.progress_coins >= 500);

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

  // 5. Notifications mark-all-read & Free Fun Coins integration claim
  const msgSummary = await api(srv.baseUrl, '/api/messages/summary', { token: hostToken });
  assert.ok(msgSummary.data.notices.length >= 1);
  const readAll = await api(srv.baseUrl, '/api/messages/notices/read-all', { method: 'POST', token: hostToken });
  assert.equal(readAll.status, 200);

  const funClaim = await api(srv.baseUrl, '/api/wallet/claim-fun-coins', { method: 'POST', token: fanToken });
  assert.equal(funClaim.status, 201);
  assert.equal(funClaim.data.granted, 50000);
  assert.ok(funClaim.data.coinBalance >= 50000);

  // 6. Account Backup & Seamless Restore across Ephemeral Server DB Wipe
  const meWithBackup = await api(srv.baseUrl, '/api/auth/me', { token: fanToken });
  assert.ok(meWithBackup.data.recoveryBlob);
  const savedUid = meWithBackup.data.user.uid;
  const savedCoins = meWithBackup.data.user.coinBalance;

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
  assert.equal(restoreRes.data.user.equippedFrame, 'frame_golden_laurel');
});
