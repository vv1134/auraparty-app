import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  AGENCY_SALARY_TIERS,
  currentCycleMonth,
  diamondsToAgencyInr,
  ECONOMY,
} from '../config.mjs';
import { adjustBalance, runInTransaction } from '../db.mjs';

const createAgencySchema = z.object({
  name: z.string().trim().min(3).max(36),
  bio: z.string().trim().max(160).optional().default('Welcome to our AuraParty Creator Agency!'),
  logoIcon: z.string().trim().max(12).optional().default('🦁'),
});

const joinAgencySchema = z.object({
  agencyCode: z.string().trim().min(3).max(24),
});

function matchSalaryTier(diamonds = 0) {
  const d = Math.max(0, Number(diamonds || 0));
  let matched = null;
  let nextTier = AGENCY_SALARY_TIERS[0];
  for (let i = 0; i < AGENCY_SALARY_TIERS.length; i += 1) {
    if (d >= AGENCY_SALARY_TIERS[i].targetDiamonds) {
      matched = AGENCY_SALARY_TIERS[i];
      nextTier = AGENCY_SALARY_TIERS[i + 1] || null;
    }
  }
  return { matched, nextTier };
}

function listAllAgencies(db) {
  const rows = db
    .prepare(
      `SELECT a.*, u.name AS owner_name, u.uid AS owner_uid, u.avatar_url AS owner_avatar
       FROM agencies a
       JOIN users u ON u.id = a.owner_id
       ORDER BY a.monthly_diamonds DESC, a.total_points DESC, a.created_at ASC
       LIMIT 100`
    )
    .all();
  return rows.map((a) => {
    const maxMembers = Number(a.max_members || ECONOMY.AGENCY_MAX_MEMBERS || 100);
    const memberCount = Number(a.member_count || 0);
    return {
      ...a,
      max_members: maxMembers,
      is_full: memberCount >= maxMembers,
      monthly_inr: diamondsToAgencyInr(a.monthly_diamonds || 0),
    };
  });
}

function buildAgencyDetail(db, agencyRow, viewerUserId = '') {
  if (!agencyRow) return null;
  const cycle = currentCycleMonth();
  const owner = db
    .prepare('SELECT id, uid, custom_uid, name, avatar_url, vip_level, diamond_balance FROM users WHERE id = ?')
    .get(agencyRow.owner_id);

  const memberEarningsRows = db
    .prepare(
      `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level,
              u.charm_score, am.role, am.joined_at,
              COALESCE(ame.diamonds_earned, 0) AS monthly_diamonds,
              COALESCE(ame.coins_gifted, 0) AS monthly_coins_gifted,
              COALESCE(ame.gifts_count, 0) AS monthly_gifts_count
       FROM agency_members am
       JOIN users u ON u.id = am.user_id
       LEFT JOIN agency_member_earnings ame
         ON ame.agency_id = am.agency_id AND ame.user_id = am.user_id AND ame.cycle_month = ?
       WHERE am.agency_id = ?
       ORDER BY monthly_diamonds DESC, u.charm_score DESC
       LIMIT 100`
    )
    .all(cycle, agencyRow.id);

  const memberEarnings = memberEarningsRows.map((m) => {
    const d = Number(m.monthly_diamonds || 0);
    const tierInfo = matchSalaryTier(d);
    return {
      ...m,
      monthlyDiamonds: d,
      monthlyInr: diamondsToAgencyInr(d),
      matchedTier: tierInfo.matched,
      nextTier: tierInfo.nextTier,
    };
  });

  const rooms = db
    .prepare(
      `SELECT r.id, r.room_code, r.title, r.logo_url, r.member_count, r.heat_score,
              u.name AS host_name, u.avatar_url AS host_avatar
       FROM agency_members am
       JOIN rooms r ON r.host_id = am.user_id
       JOIN users u ON u.id = r.host_id
       WHERE am.agency_id = ?
       ORDER BY r.heat_score DESC LIMIT 20`
    )
    .all(agencyRow.id);

  const monthlyDiamonds = agencyRow.cycle_month === cycle ? Number(agencyRow.monthly_diamonds || 0) : 0;
  const maxMembers = Number(agencyRow.max_members || ECONOMY.AGENCY_MAX_MEMBERS || 100);
  const memberCount = memberEarningsRows.length || Number(agencyRow.member_count || 1);
  const createdMs = Date.parse(agencyRow.created_at) || Date.now();
  const ageDays = Math.max(1, Math.floor((Date.now() - createdMs) / 86400000));
  const isOwner = Boolean(viewerUserId && viewerUserId === agencyRow.owner_id);
  const isMember = Boolean(viewerUserId && memberEarningsRows.some((m) => m.id === viewerUserId));

  return {
    ...agencyRow,
    max_members: maxMembers,
    member_count: memberCount,
    is_full: memberCount >= maxMembers,
    ageDays,
    cycleMonth: cycle,
    monthlyDiamonds,
    monthlyInr: diamondsToAgencyInr(monthlyDiamonds),
    ownerDiamondBalance: Number(owner?.diamond_balance || 0),
    ownerWithdrawableInr: diamondsToAgencyInr(owner?.diamond_balance || 0),
    isOwner,
    isMember,
    owner: owner ? { id: owner.id, uid: owner.custom_uid || owner.uid, name: owner.name, avatar_url: owner.avatar_url, vip_level: owner.vip_level } : null,
    hosts: memberEarningsRows,
    memberEarnings,
    rooms,
  };
}

/**
 * Creates Host Kendra, Host Data Analytics, Multi-Agency System (5k Coins / 100 Max Members /
 * Owner Gift Diamond Routing & Breakdown), and 1-Month Salary Target Chart routes.
 */
export function createAgencyRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/list', requireAuth, (req, res) => {
    res.json({
      agencies: listAllAgencies(db),
      creationFeeCoins: ECONOMY.AGENCY_CREATION_FEE_COINS || 3000000,
      maxMembersCap: ECONOMY.AGENCY_MAX_MEMBERS || 100,
    });
  });

  router.get('/target-sheet', requireAuth, (_req, res) => {
    res.json({
      cycleMonth: currentCycleMonth(),
      durationPolicy: '1-Month Cycle • No Hourly/Daily Session Timer Required',
      ratePerLakhInr: ECONOMY.AGENCY_INR_PER_LAKH_DIAMONDS || 800,
      diamondsPerInr: ECONOMY.DIAMONDS_PER_INR || 125,
      tiers: AGENCY_SALARY_TIERS,
    });
  });

  router.get('/host-center', requireAuth, (req, res) => {
    const hostPoints = Number(req.user.host_points || 0);
    const giftDiamonds = db
      .prepare("SELECT COALESCE(SUM(delta), 0) AS total FROM ledger_entries WHERE user_id = ? AND currency = 'DIAMOND' AND delta > 0")
      .get(req.user.id).total;
    const totalXcoinsEarned = giftDiamonds + hostPoints;

    const hostLevel = Math.max(1, Math.floor(totalXcoinsEarned / 60000) + 1);
    const nextTarget = hostLevel * 60000;
    const gap = Math.max(0, nextTarget - totalXcoinsEarned);
    const projectedIncomeP = Math.round(nextTarget * 0.6);

    const sessionsRaw = db
      .prepare('SELECT * FROM host_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.user.id);
    const nowMs = Date.now();
    const sessions = sessionsRaw.map((s) => {
      if (!s.ended_at && s.created_at) {
        const startMs = Date.parse(s.created_at) || nowMs;
        const liveMins = Math.max(Number(s.duration_mins || 1), Math.round((nowMs - startMs) / 60000));
        return { ...s, duration_mins: liveMins };
      }
      return s;
    });

    const totalMins = sessions.reduce((acc, s) => acc + Number(s.duration_mins || 0), 0);
    const validDays = new Set(sessions.filter((s) => Number(s.duration_mins || 0) >= 5).map((s) => String(s.created_at || '').slice(0, 10))).size;

    const sourceRows = db
      .prepare(
        `SELECT CASE
                  WHEN gh.room_id = '' THEN 'others'
                  WHEN COALESCE(r.room_mode, 'audio') IN ('video_live', 'video_pk') THEN 'live'
                  ELSE 'mic'
                END AS bucket,
                COALESCE(SUM(gh.creator_diamonds), 0) AS total
         FROM gift_history gh
         LEFT JOIN rooms r ON r.id = gh.room_id
         WHERE gh.recipient_id = ?
         GROUP BY bucket`
      )
      .all(req.user.id);
    const sourceMap = Object.fromEntries(sourceRows.map((r) => [r.bucket, Number(r.total || 0)]));
    const giftInMic = sourceMap.mic || 0;
    const giftInLive = sourceMap.live || 0;
    const giftOthers = sourceMap.others || Math.max(0, giftDiamonds - giftInMic - giftInLive);

    // Real 6-month Diamond trend from verified DIAMOND credit ledger entries
    const ledgerByMonthRows = db
      .prepare(
        `SELECT substr(created_at, 1, 7) AS ym, COALESCE(SUM(delta), 0) AS total
         FROM ledger_entries
         WHERE user_id = ? AND currency = 'DIAMOND' AND delta > 0
         GROUP BY ym`
      )
      .all(req.user.id);
    const monthTotals = Object.fromEntries(ledgerByMonthRows.map((r) => [r.ym, Number(r.total || 0)]));
    const MONTH_ABBR = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
    const baseDate = new Date();
    const trend = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - offset, 1));
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      trend.push({
        label: MONTH_ABBR[d.getUTCMonth()],
        value: monthTotals[ym] || 0,
      });
    }

    const cycle = currentCycleMonth();
    const myAgencyRow = req.user.agency_id
      ? db.prepare('SELECT * FROM agencies WHERE id = ?').get(req.user.agency_id)
      : db.prepare('SELECT * FROM agencies WHERE owner_id = ?').get(req.user.id);
    const fallbackRow = myAgencyRow || db.prepare('SELECT * FROM agencies ORDER BY total_points DESC LIMIT 1').get();
    const agenciesList = listAllAgencies(db);

    const myMonthlyHostDiamonds = myAgencyRow
      ? (db
          .prepare('SELECT diamonds_earned FROM agency_member_earnings WHERE agency_id = ? AND user_id = ? AND cycle_month = ?')
          .get(myAgencyRow.id, req.user.id, cycle)?.diamonds_earned || 0)
      : 0;

    res.json({
      hostCenter: {
        hostPoints: hostPoints || giftDiamonds,
        progressCurrent: totalXcoinsEarned,
        progressTarget: nextTarget,
        hostLevel,
        gap,
        projectedIncomeP,
      },
      hostData: {
        totalXcoins: hostPoints || giftDiamonds,
        sources: {
          giftsOnMic: giftInMic,
          giftInLive,
          others: giftOthers,
        },
        trend,
        validDays,
        totalDurationMins: totalMins,
        sessions,
      },
      agency: buildAgencyDetail(db, fallbackRow, req.user.id),
      myAgencyId: myAgencyRow?.id || '',
      isAgencyOwner: Boolean(
        db.prepare('SELECT 1 FROM agencies WHERE owner_id = ?').get(req.user.id)
      ),
      myMonthlyHostDiamonds,
      myMonthlyHostInr: diamondsToAgencyInr(myMonthlyHostDiamonds),
      agenciesList,
      creationFeeCoins: ECONOMY.AGENCY_CREATION_FEE_COINS || 3000000,
      maxMembersCap: ECONOMY.AGENCY_MAX_MEMBERS || 100,
      salaryChart: {
        cycleMonth: cycle,
        durationPolicy: '1-Month Cycle • No Hourly/Daily Timer',
        ratePerLakhInr: ECONOMY.AGENCY_INR_PER_LAKH_DIAMONDS || 800,
        tiers: AGENCY_SALARY_TIERS,
      },
    });
  });

  router.post('/create', requireAuth, (req, res) => {
    const parsed = createAgencySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const alreadyOwns = db.prepare('SELECT id, name, agency_code FROM agencies WHERE owner_id = ?').get(req.user.id);
    if (alreadyOwns) {
      return res.status(409).json({
        error: `You already own Agency "${alreadyOwns.name}" (Code: ${alreadyOwns.agency_code})`,
      });
    }

    const { name, bio, logoIcon } = parsed.data;
    const feeCoins = ECONOMY.AGENCY_CREATION_FEE_COINS || 3000000;
    const maxMembers = ECONOMY.AGENCY_MAX_MEMBERS || 100;
    const id = `ag_${crypto.randomUUID().slice(0, 8)}`;
    let code = String(1000 + crypto.randomInt(8999));
    while (db.prepare('SELECT 1 FROM agencies WHERE agency_code = ?').get(code)) {
      code = String(10000 + crypto.randomInt(89999));
    }
    const now = new Date().toISOString();
    const cycle = currentCycleMonth();

    try {
      const result = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -feeCoins,
          txType: 'AGENCY_CREATE',
          referenceId: id,
          note: `Created Agency "${name}" (Code ${code}, Max ${maxMembers} members, Fee ${feeCoins.toLocaleString()} Coins)`,
        });

        // Cleanly leave any previous non-owned agency membership
        const oldMemberships = db.prepare('SELECT agency_id FROM agency_members WHERE user_id = ?').all(req.user.id);
        db.prepare('DELETE FROM agency_members WHERE user_id = ?').run(req.user.id);
        for (const m of oldMemberships) {
          const cnt = db.prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?').get(m.agency_id).c;
          db.prepare('UPDATE agencies SET member_count = ? WHERE id = ?').run(cnt, m.agency_id);
        }

        db.prepare(
          `INSERT INTO agencies (id, agency_code, name, owner_id, bio, logo_icon, member_count, max_members, total_points, monthly_diamonds, cycle_month, creation_fee_coins, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0, 0, ?, ?, ?)`
        ).run(id, code, name, req.user.id, bio, logoIcon, maxMembers, cycle, feeCoins, now);

        db.prepare(
          'INSERT OR REPLACE INTO agency_members (agency_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
        ).run(id, req.user.id, 'owner', now);

        db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(id, req.user.id);

        const agency = db.prepare('SELECT * FROM agencies WHERE id = ?').get(id);
        return { agency, coinBalance };
      });

      res.status(201).json({
        agency: buildAgencyDetail(db, result.agency, req.user.id),
        coinBalance: result.coinBalance,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/join', requireAuth, (req, res) => {
    const parsed = joinAgencySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid Agency Code (e.g. 7150)' });
    }
    const target = db
      .prepare('SELECT * FROM agencies WHERE agency_code = ? OR id = ?')
      .get(parsed.data.agencyCode, parsed.data.agencyCode);
    if (!target) return res.status(404).json({ error: 'Agency code not found' });

    const ownedOther = db
      .prepare('SELECT id, name FROM agencies WHERE owner_id = ? AND id != ?')
      .get(req.user.id, target.id);
    if (ownedOther) {
      return res.status(409).json({
        error: `Agency Owners cannot join another Agency (you own "${ownedOther.name}")`,
      });
    }

    const now = new Date().toISOString();
    try {
      runInTransaction(db, () => {
        const alreadyInTarget = db
          .prepare('SELECT 1 FROM agency_members WHERE agency_id = ? AND user_id = ?')
          .get(target.id, req.user.id);
        const cap = Number(target.max_members || ECONOMY.AGENCY_MAX_MEMBERS || 100);
        const currentCount = db
          .prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?')
          .get(target.id).c;
        if (!alreadyInTarget && currentCount >= cap) {
          const err = new Error(`Agency "${target.name}" is full (${currentCount}/${cap} members limit reached)`);
          err.statusCode = 409;
          throw err;
        }

        const oldMemberships = db
          .prepare('SELECT agency_id FROM agency_members WHERE user_id = ? AND agency_id != ?')
          .all(req.user.id, target.id);
        db.prepare('DELETE FROM agency_members WHERE user_id = ? AND agency_id != ?').run(req.user.id, target.id);
        for (const m of oldMemberships) {
          const cnt = db.prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?').get(m.agency_id).c;
          db.prepare('UPDATE agencies SET member_count = ? WHERE id = ?').run(cnt, m.agency_id);
        }

        if (!alreadyInTarget) {
          db.prepare(
            'INSERT INTO agency_members (agency_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
          ).run(target.id, req.user.id, 'host', now);
        }
        db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(target.id, req.user.id);
        const cnt = db.prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?').get(target.id).c;
        db.prepare('UPDATE agencies SET member_count = ? WHERE id = ?').run(cnt, target.id);

        if (!alreadyInTarget) {
          db.prepare(
            `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
             VALUES (?, ?, ?, ?, 'agency', 'agency', '{}', 0, ?)`
          ).run(
            `ntc_${crypto.randomUUID()}`,
            target.owner_id,
            `🦁 New Host Joined ${target.name}`,
            `${req.user.name} (UID ${req.user.custom_uid || req.user.uid}) joined your agency (${cnt}/${cap} members).`,
            now
          );
        }
      });

      notifyUser?.(target.owner_id, {
        type: 'notification_push',
        notification: {
          title: `🦁 New Host Joined ${target.name}`,
          body: `${req.user.name} joined your Agency!`,
          category: 'agency',
          actionRoute: 'agency',
          createdAt: now,
        },
      });

      const refreshed = db.prepare('SELECT * FROM agencies WHERE id = ?').get(target.id);
      res.json({ agency: buildAgencyDetail(db, refreshed, req.user.id) });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/leave', requireAuth, (req, res) => {
    const agId = req.user.agency_id;
    if (!agId) return res.status(400).json({ error: 'You are not in an Agency' });
    const ag = db.prepare('SELECT * FROM agencies WHERE id = ?').get(agId);
    if (ag && ag.owner_id === req.user.id) {
      return res.status(400).json({ error: 'Agency Owners cannot leave their own Agency' });
    }
    runInTransaction(db, () => {
      db.prepare('DELETE FROM agency_members WHERE agency_id = ? AND user_id = ?').run(agId, req.user.id);
      db.prepare("UPDATE users SET agency_id = '' WHERE id = ?").run(req.user.id);
      const cnt = db.prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?').get(agId).c;
      db.prepare('UPDATE agencies SET member_count = ? WHERE id = ?').run(cnt, agId);
    });
    res.json({ ok: true });
  });

  return router;
}
