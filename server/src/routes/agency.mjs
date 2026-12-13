import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { runInTransaction } from '../db.mjs';

const createAgencySchema = z.object({
  name: z.string().trim().min(3).max(36),
  bio: z.string().trim().max(160).optional().default('Welcome to our AuraParty Creator Family!'),
  logoIcon: z.string().trim().max(12).optional().default('🦁'),
});

const joinAgencySchema = z.object({
  agencyCode: z.string().trim().min(3).max(16),
});

function buildAgencyDetail(db, agencyRow) {
  if (!agencyRow) return null;
  const owner = db
    .prepare('SELECT id, uid, name, avatar_url, vip_level FROM users WHERE id = ?')
    .get(agencyRow.owner_id);

  const hosts = db
    .prepare(
      `SELECT u.id, u.uid, u.name, u.avatar_url, u.vip_level, u.user_level, u.charm_score, am.role
       FROM agency_members am
       JOIN users u ON u.id = am.user_id
       WHERE am.agency_id = ?
       ORDER BY u.charm_score DESC LIMIT 20`
    )
    .all(agencyRow.id);

  const rooms = db
    .prepare(
      `SELECT r.id, r.room_code, r.title, r.member_count, r.heat_score, u.name AS host_name, u.avatar_url AS host_avatar
       FROM agency_members am
       JOIN rooms r ON r.host_id = am.user_id
       JOIN users u ON u.id = r.host_id
       WHERE am.agency_id = ?
       ORDER BY r.heat_score DESC LIMIT 12`
    )
    .all(agencyRow.id);

  const createdMs = Date.parse(agencyRow.created_at) || Date.now();
  const ageDays = Math.max(1, Math.floor((Date.now() - createdMs) / 86400000));

  return {
    ...agencyRow,
    ageDays,
    owner,
    hosts,
    rooms,
  };
}

/**
 * Creates Host Kendra, Host Data Analytics, and Agency (Pariwar) family routes.
 */
export function createAgencyRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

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

    const sessions = db
      .prepare('SELECT * FROM host_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(req.user.id);

    const totalMins = sessions.reduce((acc, s) => acc + Number(s.duration_mins || 0), 0);
    const validDays = new Set(sessions.filter((s) => s.duration_mins >= 5).map((s) => s.created_at.slice(0, 10))).size;

    const giftInMic = Math.round(giftDiamonds * 0.7);
    const giftInLive = Math.round(giftDiamonds * 0.2);
    const giftOthers = Math.max(0, giftDiamonds - giftInMic - giftInLive);

    const agencyRow = req.user.agency_id
      ? db.prepare('SELECT * FROM agencies WHERE id = ?').get(req.user.agency_id)
      : db.prepare('SELECT * FROM agencies ORDER BY total_points DESC LIMIT 1').get();

    const agenciesList = db.prepare('SELECT id, agency_code, name, logo_icon, member_count FROM agencies ORDER BY total_points DESC LIMIT 10').all();

    res.json({
      hostCenter: {
        hostPoints: giftDiamonds,
        progressCurrent: totalXcoinsEarned,
        progressTarget: nextTarget,
        hostLevel,
        gap,
        projectedIncomeP,
      },
      hostData: {
        totalXcoins: giftDiamonds,
        sources: {
          giftsOnMic: giftInMic,
          giftInLive,
          others: giftOthers,
        },
        trend: [
          { label: 'Jul.', value: 0 },
          { label: 'Aug.', value: 0 },
          { label: 'Sept.', value: 0 },
          { label: 'Oct.', value: 0 },
          { label: 'Nov.', value: Math.max(120, Math.round(giftDiamonds * 0.45)) },
          { label: 'Dec.', value: giftDiamonds },
        ],
        validDays,
        totalDurationMins: totalMins,
        sessions,
      },
      agency: buildAgencyDetail(db, agencyRow),
      agenciesList,
    });
  });

  router.post('/create', requireAuth, (req, res) => {
    const parsed = createAgencySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { name, bio, logoIcon } = parsed.data;
    const id = `ag_${crypto.randomUUID().slice(0, 8)}`;
    const code = String(1000 + crypto.randomInt(8999));
    const now = new Date().toISOString();

    const agency = runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO agencies (id, agency_code, name, owner_id, bio, logo_icon, member_count, total_points, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 500, ?)`
      ).run(id, code, name, req.user.id, bio, logoIcon, now);
      db.prepare(
        'INSERT OR REPLACE INTO agency_members (agency_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
      ).run(id, req.user.id, 'owner', now);
      db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(id, req.user.id);
      return db.prepare('SELECT * FROM agencies WHERE id = ?').get(id);
    });

    res.status(201).json({ agency: buildAgencyDetail(db, agency) });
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

    const now = new Date().toISOString();
    runInTransaction(db, () => {
      db.prepare(
        'INSERT OR IGNORE INTO agency_members (agency_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
      ).run(target.id, req.user.id, 'host', now);
      db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(target.id, req.user.id);
      const cnt = db.prepare('SELECT COUNT(*) AS c FROM agency_members WHERE agency_id = ?').get(target.id).c;
      db.prepare('UPDATE agencies SET member_count = ? WHERE id = ?').run(cnt, target.id);

      db.prepare(
        `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
         VALUES (?, ?, ?, ?, 'agency', 'agency', '{}', 0, ?)`
      ).run(
        `ntc_${crypto.randomUUID()}`,
        target.owner_id,
        `🦁 New Host Joined ${target.name}`,
        `${req.user.name} (UID ${req.user.uid}) joined your agency using code ${target.agency_code}.`,
        now
      );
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
    res.json({ agency: buildAgencyDetail(db, refreshed) });
  });

  return router;
}
