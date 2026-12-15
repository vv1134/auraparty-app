import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { computeFamilyTier, ECONOMY, FAMILY_LEVEL_TIERS } from '../config.mjs';
import { adjustBalance, applyFamilyXp, runInTransaction } from '../db.mjs';

const createFamilySchema = z.object({
  name: z.string().trim().min(3).max(36),
  bio: z.string().trim().max(160).optional().default('Strong together — level up to expand family slots!'),
  crestIcon: z.string().trim().max(12).optional().default('🏰'),
});

const joinFamilySchema = z.object({
  familyCode: z.string().trim().min(3).max(24),
});

const contributeSchema = z.object({
  amountCoins: z.number().int().min(100).max(5_000_000),
});

function formatFamilyRow(f) {
  if (!f) return null;
  const tier = computeFamilyTier(f.xp || 0);
  const maxMembers = Math.max(Number(f.max_members || 50), tier.maxMembers);
  const memberCount = Number(f.member_count || 0);
  return {
    ...f,
    level: tier.level,
    max_members: maxMembers,
    is_full: memberCount >= maxMembers,
    tierTitle: tier.title,
    nextLevel: tier.nextLevel,
    nextMinXp: tier.nextMinXp,
    nextMaxMembers: tier.nextMaxMembers,
  };
}

function buildFamilyDetail(db, famRow, viewerUserId = '') {
  if (!famRow) return null;
  const owner = db
    .prepare('SELECT id, uid, custom_uid, name, avatar_url, vip_level FROM users WHERE id = ?')
    .get(famRow.owner_id);

  const members = db
    .prepare(
      `SELECT u.id, u.uid, u.custom_uid, u.name, u.avatar_url, u.vip_level, u.user_level,
              fm.role, fm.xp_contributed, fm.joined_at
       FROM family_members fm
       JOIN users u ON u.id = fm.user_id
       WHERE fm.family_id = ?
       ORDER BY fm.xp_contributed DESC, fm.joined_at ASC
       LIMIT 300`
    )
    .all(famRow.id);

  const rooms = db
    .prepare(
      `SELECT r.id, r.room_code, r.title, r.logo_url, r.member_count, r.heat_score,
              u.name AS host_name, u.avatar_url AS host_avatar
       FROM family_members fm
       JOIN rooms r ON r.host_id = fm.user_id
       JOIN users u ON u.id = r.host_id
       WHERE fm.family_id = ?
       ORDER BY r.heat_score DESC LIMIT 12`
    )
    .all(famRow.id);

  const base = formatFamilyRow({ ...famRow, member_count: members.length });
  const today = new Date().toISOString().slice(0, 10);
  const checkedInToday = Boolean(
    viewerUserId &&
      db.prepare('SELECT value FROM schema_meta WHERE key = ?').get(`family_checkin:${famRow.id}:${viewerUserId}`)?.value === today
  );
  return {
    ...base,
    owner: owner ? { id: owner.id, uid: owner.custom_uid || owner.uid, name: owner.name, avatar_url: owner.avatar_url, vip_level: owner.vip_level } : null,
    isLeader: Boolean(viewerUserId && viewerUserId === famRow.owner_id),
    isMember: Boolean(viewerUserId && members.some((m) => m.id === viewerUserId)),
    checkedInToday,
    members,
    rooms,
  };
}

/**
 * Creates Multi-Family (Clan) directory, 5,000 Coin creation, 50-slot initial cap,
 * and XP/level-up member expansion routes.
 */
export function createFamiliesRouter({ db, requireAuth, notifyUser }) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const rows = db
      .prepare(
        `SELECT f.*, u.name AS owner_name, u.uid AS owner_uid, u.avatar_url AS owner_avatar
         FROM families f
         JOIN users u ON u.id = f.owner_id
         ORDER BY f.level DESC, f.xp DESC, f.created_at ASC
         LIMIT 100`
      )
      .all()
      .map(formatFamilyRow);

    const myFamRow = req.user.family_id
      ? db.prepare('SELECT * FROM families WHERE id = ?').get(req.user.family_id)
      : db.prepare('SELECT * FROM families WHERE owner_id = ?').get(req.user.id);

    res.json({
      families: rows,
      myFamily: buildFamilyDetail(db, myFamRow, req.user.id),
      myFamilyId: myFamRow?.id || '',
      levelTiers: FAMILY_LEVEL_TIERS,
      creationFeeCoins: ECONOMY.FAMILY_CREATION_FEE_COINS || 3000000,
      initialMaxMembers: ECONOMY.FAMILY_INITIAL_MAX_MEMBERS || 50,
    });
  });

  router.post('/create', requireAuth, (req, res) => {
    const parsed = createFamilySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const owned = db.prepare('SELECT id, name, family_code FROM families WHERE owner_id = ?').get(req.user.id);
    if (owned) {
      return res.status(409).json({
        error: `You already lead Family "${owned.name}" (Code: ${owned.family_code})`,
      });
    }

    const { name, bio, crestIcon } = parsed.data;
    const feeCoins = ECONOMY.FAMILY_CREATION_FEE_COINS || 3000000;
    const initialCap = ECONOMY.FAMILY_INITIAL_MAX_MEMBERS || 50;
    const id = `fam_${crypto.randomUUID().slice(0, 8)}`;
    let code = String(2000 + crypto.randomInt(7999));
    while (db.prepare('SELECT 1 FROM families WHERE family_code = ?').get(code)) {
      code = String(10000 + crypto.randomInt(89999));
    }
    const now = new Date().toISOString();

    try {
      const result = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -feeCoins,
          txType: 'FAMILY_CREATE',
          referenceId: id,
          note: `Created Family "${name}" (Code ${code}, Lv.1 cap ${initialCap}, Fee ${feeCoins.toLocaleString()} Coins)`,
        });

        const oldFams = db.prepare('SELECT family_id FROM family_members WHERE user_id = ?').all(req.user.id);
        db.prepare('DELETE FROM family_members WHERE user_id = ?').run(req.user.id);
        for (const m of oldFams) {
          const cnt = db.prepare('SELECT COUNT(*) AS c FROM family_members WHERE family_id = ?').get(m.family_id).c;
          db.prepare('UPDATE families SET member_count = ? WHERE id = ?').run(cnt, m.family_id);
        }

        db.prepare(
          `INSERT INTO families (id, family_code, name, owner_id, bio, crest_icon, level, xp, max_members, member_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, 1, ?)`
        ).run(id, code, name, req.user.id, bio, crestIcon, initialCap, now);

        db.prepare(
          'INSERT INTO family_members (family_id, user_id, role, xp_contributed, joined_at) VALUES (?, ?, ?, 0, ?)'
        ).run(id, req.user.id, 'leader', now);

        db.prepare('UPDATE users SET family_id = ? WHERE id = ?').run(id, req.user.id);

        return { family: db.prepare('SELECT * FROM families WHERE id = ?').get(id), coinBalance };
      });

      res.status(201).json({
        family: buildFamilyDetail(db, result.family, req.user.id),
        coinBalance: result.coinBalance,
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/join', requireAuth, (req, res) => {
    const parsed = joinFamilySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid Family Code' });
    }
    const target = db
      .prepare('SELECT * FROM families WHERE family_code = ? OR id = ?')
      .get(parsed.data.familyCode, parsed.data.familyCode);
    if (!target) return res.status(404).json({ error: 'Family not found' });

    const ownedOther = db
      .prepare('SELECT id, name FROM families WHERE owner_id = ? AND id != ?')
      .get(req.user.id, target.id);
    if (ownedOther) {
      return res.status(409).json({ error: `You already lead Family "${ownedOther.name}"` });
    }

    const now = new Date().toISOString();
    try {
      runInTransaction(db, () => {
        const alreadyIn = db
          .prepare('SELECT 1 FROM family_members WHERE family_id = ? AND user_id = ?')
          .get(target.id, req.user.id);
        const tier = computeFamilyTier(target.xp || 0);
        const cap = Math.max(Number(target.max_members || 50), tier.maxMembers);
        const cnt = db
          .prepare('SELECT COUNT(*) AS c FROM family_members WHERE family_id = ?')
          .get(target.id).c;

        if (!alreadyIn && cnt >= cap) {
          const err = new Error(
            `Family "${target.name}" is full (${cnt}/${cap} members at Lv.${tier.level}). Level up the Family to unlock more slots!`
          );
          err.statusCode = 409;
          throw err;
        }

        const oldFams = db
          .prepare('SELECT family_id FROM family_members WHERE user_id = ? AND family_id != ?')
          .all(req.user.id, target.id);
        db.prepare('DELETE FROM family_members WHERE user_id = ? AND family_id != ?').run(req.user.id, target.id);
        for (const m of oldFams) {
          const cOld = db.prepare('SELECT COUNT(*) AS c FROM family_members WHERE family_id = ?').get(m.family_id).c;
          db.prepare('UPDATE families SET member_count = ? WHERE id = ?').run(cOld, m.family_id);
        }

        if (!alreadyIn) {
          db.prepare(
            'INSERT INTO family_members (family_id, user_id, role, xp_contributed, joined_at) VALUES (?, ?, ?, 0, ?)'
          ).run(target.id, req.user.id, 'member', now);
        }
        db.prepare('UPDATE users SET family_id = ? WHERE id = ?').run(target.id, req.user.id);
        const nextCount = db.prepare('SELECT COUNT(*) AS c FROM family_members WHERE family_id = ?').get(target.id).c;
        db.prepare('UPDATE families SET member_count = ? WHERE id = ?').run(nextCount, target.id);
      });

      notifyUser?.(target.owner_id, {
        type: 'notification_push',
        notification: {
          title: `🏰 New Member Joined ${target.name}`,
          body: `${req.user.name} joined your Family!`,
          category: 'notice',
          actionRoute: 'families',
          createdAt: now,
        },
      });

      const refreshed = db.prepare('SELECT * FROM families WHERE id = ?').get(target.id);
      res.json({ family: buildFamilyDetail(db, refreshed, req.user.id) });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  router.post('/leave', requireAuth, (req, res) => {
    const famId = req.user.family_id;
    if (!famId) return res.status(400).json({ error: 'You are not in a Family' });
    const fam = db.prepare('SELECT * FROM families WHERE id = ?').get(famId);
    if (fam && fam.owner_id === req.user.id) {
      return res.status(400).json({ error: 'Family Leaders cannot leave their own Family' });
    }
    runInTransaction(db, () => {
      db.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').run(famId, req.user.id);
      db.prepare("UPDATE users SET family_id = '' WHERE id = ?").run(req.user.id);
      const cnt = db.prepare('SELECT COUNT(*) AS c FROM family_members WHERE family_id = ?').get(famId).c;
      db.prepare('UPDATE families SET member_count = ? WHERE id = ?').run(cnt, famId);
    });
    res.json({ ok: true });
  });

  router.post('/contribute', requireAuth, (req, res) => {
    const parsed = contributeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Minimum contribution is 100 Real Coins' });
    }
    const famId = req.user.family_id;
    if (!famId) return res.status(400).json({ error: 'Join or create a Family first' });
    const fam = db.prepare('SELECT * FROM families WHERE id = ?').get(famId);
    if (!fam) return res.status(404).json({ error: 'Family not found' });

    const { amountCoins } = parsed.data;
    try {
      const result = runInTransaction(db, () => {
        const coinBalance = adjustBalance(db, {
          userId: req.user.id,
          currency: 'COIN',
          delta: -amountCoins,
          txType: 'FAMILY_CONTRIBUTION',
          referenceId: famId,
          note: `Contributed ${amountCoins.toLocaleString()} Coins to upgrade Family "${fam.name}"`,
        });
        const prog = applyFamilyXp(db, famId, req.user.id, amountCoins);
        const refreshed = db.prepare('SELECT * FROM families WHERE id = ?').get(famId);
        return { coinBalance, prog, family: buildFamilyDetail(db, refreshed, req.user.id) };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Daily Free Family Check-In (+5,000 Battle XP once per UTC day)
  router.post('/checkin', requireAuth, (req, res) => {
    const famId = req.user.family_id;
    if (!famId) return res.status(400).json({ error: 'Join or create a Family first' });
    const fam = db.prepare('SELECT * FROM families WHERE id = ?').get(famId);
    if (!fam) return res.status(404).json({ error: 'Family not found' });

    const today = new Date().toISOString().slice(0, 10);
    const metaKey = `family_checkin:${famId}:${req.user.id}`;
    const existing = db.prepare('SELECT value FROM schema_meta WHERE key = ?').get(metaKey);
    if (existing?.value === today) {
      return res.status(400).json({ error: 'Already checked in for your Family today!' });
    }

    const rewardXp = 5000;
    const result = runInTransaction(db, () => {
      db.prepare('INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)').run(metaKey, today);
      const prog = applyFamilyXp(db, famId, req.user.id, rewardXp);
      const refreshed = db.prepare('SELECT * FROM families WHERE id = ?').get(famId);
      return {
        ok: true,
        addedXp: rewardXp,
        prog,
        family: buildFamilyDetail(db, refreshed, req.user.id),
      };
    });
    res.status(201).json(result);
  });

  return router;
}
