import crypto from 'node:crypto';
import { EVENT_TEMPLATES, STORE_CATALOG } from './config.mjs';
import { adjustBalance } from './db.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

function findCatalogName(itemId) {
  if (!itemId) return '';
  return STORE_CATALOG.find((i) => i.id === itemId)?.name || itemId;
}

/**
 * Grants an avatar frame or entrance vehicle into user_inventory and auto-equips if the slot is empty.
 */
export function grantInventoryReward(db, userId, itemId, days = 7, nowMs = Date.now()) {
  if (!itemId) return;
  const item = STORE_CATALOG.find((i) => i.id === itemId);
  if (!item) return;
  const existing = db
    .prepare('SELECT id, expires_at FROM user_inventory WHERE user_id = ? AND item_id = ?')
    .get(userId, item.id);
  const baseMs = existing ? Math.max(nowMs, new Date(existing.expires_at).getTime() || nowMs) : nowMs;
  const expiresAt = new Date(baseMs + days * DAY_MS).toISOString();
  const nowIso = new Date(nowMs).toISOString();

  if (existing) {
    db.prepare('UPDATE user_inventory SET expires_at = ? WHERE id = ?').run(expiresAt, existing.id);
  } else {
    db.prepare(
      `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(`inv_evt_${crypto.randomUUID().slice(0, 8)}`, userId, item.id, item.category, expiresAt, nowIso);
  }

  const user = db
    .prepare('SELECT equipped_frame, equipped_enter_effect FROM users WHERE id = ?')
    .get(userId);
  if (user) {
    if (item.category === 'frames' && !user.equipped_frame) {
      db.prepare('UPDATE users SET equipped_frame = ? WHERE id = ?').run(item.id, userId);
    } else if (item.category === 'enter_effect' && !user.equipped_enter_effect) {
      db.prepare('UPDATE users SET equipped_enter_effect = ? WHERE id = ?').run(item.id, userId);
    }
  }
}

function createCycleRow(db, tpl, cycleNumber, nowMs) {
  const startsAt = new Date(nowMs).toISOString();
  const endsAt = new Date(nowMs + DAY_MS).toISOString();
  const id = `evt_${tpl.templateId}_c${cycleNumber}_${crypto.randomUUID().slice(0, 6)}`;
  db.prepare(
    `INSERT INTO events (
       id, template_id, cycle_number, title, subtitle, metric, unit_label, icon_url,
       milestone_target, milestone_coins, first_frame_id, first_enter_id, first_coins,
       second_frame_id, second_enter_id, second_coins, third_coins, starts_at, ends_at, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
  ).run(
    id,
    tpl.templateId,
    cycleNumber,
    tpl.title,
    tpl.subtitle,
    tpl.metric,
    tpl.unitLabel,
    tpl.iconUrl,
    tpl.milestoneTarget,
    tpl.milestoneCoins,
    tpl.firstFrameId || '',
    tpl.firstEnterId || '',
    tpl.firstCoins,
    tpl.secondFrameId || '',
    tpl.secondEnterId || '',
    tpl.secondCoins,
    tpl.thirdCoins,
    startsAt,
    endsAt
  );
  return id;
}

function runWithSavepoint(db, fn) {
  const sp = `sp_evt_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  db.exec(`SAVEPOINT ${sp};`);
  try {
    const out = fn();
    db.exec(`RELEASE SAVEPOINT ${sp};`);
    return out;
  } catch (err) {
    try {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp};`);
    } catch {
      // ignore cleanup failures
    }
    throw err;
  }
}

/**
 * Finalizes any active 24h events whose ends_at has passed, distributes prizes
 * (free Frames, Entrance Vehicles & Coins) to the top rankers, and spawns the next 24h cycle.
 */
export function ensureActiveEvents(db, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();

  runWithSavepoint(db, () => {
    const expired = db
      .prepare("SELECT * FROM events WHERE status = 'active' AND ends_at <= ?")
      .all(nowIso);

    for (const ev of expired) {
      db.prepare("UPDATE events SET status = 'finalized' WHERE id = ?").run(ev.id);

      const topRows = db
        .prepare(
          `SELECT ep.user_id, ep.score, u.name AS user_name
           FROM event_participants ep
           JOIN users u ON u.id = ep.user_id
           WHERE ep.event_id = ? AND ep.score > 0
           ORDER BY ep.score DESC, ep.updated_at ASC
           LIMIT 3`
        )
        .all(ev.id);

      topRows.forEach((row, idx) => {
        const rank = idx + 1;
        const coins =
          rank === 1 ? ev.first_coins : rank === 2 ? ev.second_coins : ev.third_coins;
        const frameId = rank === 1 ? ev.first_frame_id : rank === 2 ? ev.second_frame_id : '';
        const enterId = rank === 1 ? ev.first_enter_id : rank === 2 ? ev.second_enter_id : '';

        if (coins > 0) {
          adjustBalance(db, {
            userId: row.user_id,
            currency: 'COIN',
            delta: coins,
            txType: 'EVENT_PRIZE',
            referenceId: `${ev.id}_r${rank}`,
            note: `#${rank} Prize in ${ev.title} (+${coins.toLocaleString()} Coins)`,
          });
        }
        if (frameId) grantInventoryReward(db, row.user_id, frameId, 7, nowMs);
        if (enterId) grantInventoryReward(db, row.user_id, enterId, 7, nowMs);

        db.prepare(
          `INSERT INTO event_winners (
             id, event_id, event_title, rank, user_id, user_name, score,
             coins_awarded, frame_id, enter_effect_id, cycle_number, awarded_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `ew_${crypto.randomUUID().slice(0, 10)}`,
          ev.id,
          ev.title,
          rank,
          row.user_id,
          row.user_name,
          row.score,
          coins,
          frameId || '',
          enterId || '',
          ev.cycle_number || 1,
          nowIso
        );

        const prizeParts = [`+${Number(coins).toLocaleString()} Coins`];
        if (frameId) prizeParts.push(`7d ${findCatalogName(frameId)} Frame`);
        if (enterId) prizeParts.push(`7d ${findCatalogName(enterId)} Ride`);
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'event_reward', 'party', ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          row.user_id,
          `🏆 #${rank} in ${ev.title}!`,
          `24h Event finished! You won ${prizeParts.join(' + ')}.`,
          JSON.stringify({ eventId: ev.id, rank, coins, frameId, enterId }),
          nowIso
        );
      });
    }

    // Guarantee each template has exactly one active 24h cycle
    for (const tpl of EVENT_TEMPLATES) {
      const existingActive = db
        .prepare("SELECT id FROM events WHERE template_id = ? AND status = 'active' LIMIT 1")
        .get(tpl.templateId);
      if (!existingActive) {
        const last = db
          .prepare('SELECT COALESCE(MAX(cycle_number), 0) AS max_c FROM events WHERE template_id = ?')
          .get(tpl.templateId);
        createCycleRow(db, tpl, Number(last?.max_c || 0) + 1, nowMs);
      }
    }
  });
}

/**
 * Increments a user's active 24h Event scores matching the provided metric map.
 */
export function recordEventProgress(db, { userId, metrics = {}, nowMs = Date.now() }) {
  if (!userId) return;
  const activeMetrics = Object.entries(metrics).filter(([, delta]) => Number(delta) > 0);
  if (activeMetrics.length === 0) return;

  ensureActiveEvents(db, nowMs);
  const nowIso = new Date(nowMs).toISOString();

  for (const [metricKey, delta] of activeMetrics) {
    const val = Math.floor(Number(delta));
    if (val <= 0) continue;
    const matchingEvents = db
      .prepare("SELECT id FROM events WHERE status = 'active' AND metric = ?")
      .all(metricKey);
    for (const ev of matchingEvents) {
      db.prepare(
        `INSERT INTO event_participants (event_id, user_id, score, milestone_claimed, updated_at)
         VALUES (?, ?, ?, 0, ?)
         ON CONFLICT(event_id, user_id) DO UPDATE SET
           score = event_participants.score + excluded.score,
           updated_at = excluded.updated_at`
      ).run(ev.id, userId, val, nowIso);
    }
  }
}

/**
 * Builds the full live 24h Events dashboard payload with leaderboards and recent winners.
 */
export function getEventsSnapshot(db, userId, nowMs = Date.now()) {
  ensureActiveEvents(db, nowMs);
  const activeEvents = db
    .prepare("SELECT * FROM events WHERE status = 'active' ORDER BY rowid ASC")
    .all();

  const events = activeEvents.map((ev) => {
    const leaderboard = db
      .prepare(
        `SELECT ep.user_id, ep.score, u.uid, u.custom_uid, u.name, u.avatar_url,
                u.vip_level, u.user_level, u.equipped_frame
         FROM event_participants ep
         JOIN users u ON u.id = ep.user_id
         WHERE ep.event_id = ? AND ep.score > 0
         ORDER BY ep.score DESC, ep.updated_at ASC
         LIMIT 10`
      )
      .all(ev.id)
      .map((r, i) => ({
        rank: i + 1,
        userId: r.user_id,
        uid: r.custom_uid || r.uid,
        name: r.name,
        avatarUrl: r.avatar_url,
        vipLevel: r.vip_level,
        userLevel: r.user_level,
        equippedFrame: r.equipped_frame || '',
        score: r.score,
      }));

    const myRow = db
      .prepare('SELECT score, milestone_claimed FROM event_participants WHERE event_id = ? AND user_id = ?')
      .get(ev.id, userId);
    const myScore = Number(myRow?.score || 0);
    const higherCount =
      myScore > 0
        ? db
            .prepare('SELECT COUNT(*) AS cnt FROM event_participants WHERE event_id = ? AND score > ?')
            .get(ev.id, myScore).cnt
        : null;

    const endsMs = new Date(ev.ends_at).getTime() || nowMs;
    return {
      id: ev.id,
      templateId: ev.template_id,
      cycleNumber: ev.cycle_number,
      title: ev.title,
      subtitle: ev.subtitle,
      metric: ev.metric,
      unitLabel: ev.unit_label || 'Pts',
      iconUrl: ev.icon_url,
      startsAt: ev.starts_at,
      endsAt: ev.ends_at,
      remainingMs: Math.max(0, endsMs - nowMs),
      milestoneTarget: ev.milestone_target,
      milestoneCoins: ev.milestone_coins,
      firstPrize: {
        coins: ev.first_coins,
        frameId: ev.first_frame_id || '',
        frameName: findCatalogName(ev.first_frame_id),
        enterId: ev.first_enter_id || '',
        enterName: findCatalogName(ev.first_enter_id),
      },
      secondPrize: {
        coins: ev.second_coins,
        frameId: ev.second_frame_id || '',
        frameName: findCatalogName(ev.second_frame_id),
        enterId: ev.second_enter_id || '',
        enterName: findCatalogName(ev.second_enter_id),
      },
      thirdPrize: {
        coins: ev.third_coins,
      },
      myJoined: Boolean(myRow),
      myScore,
      myRank: higherCount !== null ? higherCount + 1 : null,
      myMilestoneClaimed: Boolean(myRow?.milestone_claimed),
      leaderboard,
    };
  });

  const recentWinners = db
    .prepare(
      `SELECT ew.*, u.avatar_url, u.vip_level, u.equipped_frame
       FROM event_winners ew
       LEFT JOIN users u ON u.id = ew.user_id
       ORDER BY ew.awarded_at DESC, ew.rank ASC
       LIMIT 15`
    )
    .all()
    .map((w) => ({
      id: w.id,
      eventTitle: w.event_title,
      rank: w.rank,
      userId: w.user_id,
      userName: w.user_name,
      avatarUrl: w.avatar_url || '',
      vipLevel: w.vip_level || 0,
      score: w.score,
      coinsAwarded: w.coins_awarded,
      frameId: w.frame_id || '',
      frameName: findCatalogName(w.frame_id),
      enterEffectId: w.enter_effect_id || '',
      enterName: findCatalogName(w.enter_effect_id),
      cycleNumber: w.cycle_number,
      awardedAt: w.awarded_at,
    }));

  return { serverNow: new Date(nowMs).toISOString(), events, recentWinners };
}
