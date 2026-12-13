import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.mjs';

/**
 * Opens the SQLite database, initializes tables, and seeds initial rooms/content if empty.
 */
export function initDatabase(dbPath, config = {}) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      uid TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_banned INTEGER NOT NULL DEFAULT 0,
      can_chat INTEGER NOT NULL DEFAULT 1,
      can_speak INTEGER NOT NULL DEFAULT 1,
      can_gift INTEGER NOT NULL DEFAULT 1,
      can_create_room INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      country_code TEXT NOT NULL DEFAULT 'IN',
      gender TEXT NOT NULL DEFAULT 'other',
      age INTEGER NOT NULL DEFAULT 22,
      bio TEXT NOT NULL DEFAULT '',
      coin_balance INTEGER NOT NULL DEFAULT 0 CHECK (coin_balance >= 0),
      diamond_balance INTEGER NOT NULL DEFAULT 0 CHECK (diamond_balance >= 0),
      gem_balance INTEGER NOT NULL DEFAULT 0 CHECK (gem_balance >= 0),
      charm_score INTEGER NOT NULL DEFAULT 0,
      vip_level INTEGER NOT NULL DEFAULT 0,
      user_level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      kyc_status TEXT NOT NULL DEFAULT 'unverified',
      kyc_pan TEXT DEFAULT '',
      kyc_upi_id TEXT DEFAULT '',
      kyc_bank_account TEXT DEFAULT '',
      kyc_ifsc TEXT DEFAULT '',
      invite_code TEXT UNIQUE NOT NULL,
      invited_by TEXT DEFAULT '',
      last_checkin_date TEXT DEFAULT '',
      checkin_streak INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL,
      following_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower_id, following_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      room_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      host_id TEXT NOT NULL,
      theme_id TEXT NOT NULL DEFAULT 'emerald_palace',
      category TEXT NOT NULL DEFAULT 'popular',
      announcement TEXT NOT NULL DEFAULT '',
      member_count INTEGER NOT NULL DEFAULT 1,
      heat_score INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      featured_rank INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_seats (
      room_id TEXT NOT NULL,
      seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 8),
      user_id TEXT DEFAULT NULL,
      charm_in_room INTEGER NOT NULL DEFAULT 0,
      is_muted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (room_id, seat_number),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS room_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'chat',
      content TEXT NOT NULL,
      meta_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallet_orders (
      id TEXT PRIMARY KEY,
      order_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      package_id TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      coins_base INTEGER NOT NULL,
      coins_bonus INTEGER NOT NULL,
      coins_total INTEGER NOT NULL,
      gateway TEXT NOT NULL DEFAULT 'cashfree',
      cf_order_id TEXT DEFAULT '',
      cf_payment_session_id TEXT DEFAULT '',
      payment_method TEXT DEFAULT 'UPI',
      status TEXT NOT NULL DEFAULT 'CREATED',
      created_at TEXT NOT NULL,
      paid_at TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payout_requests (
      id TEXT PRIMARY KEY,
      transfer_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      diamonds_debited INTEGER NOT NULL,
      amount_inr REAL NOT NULL,
      upi_id TEXT NOT NULL,
      gateway TEXT NOT NULL DEFAULT 'cashfree_payouts',
      cf_transfer_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PROCESSING',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      currency TEXT NOT NULL,
      delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      tx_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT 'Party',
      content TEXT NOT NULL,
      image_tag TEXT DEFAULT '',
      likes_count INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      content TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY,
      user_id TEXT DEFAULT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'notice',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      task_key TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      claimed INTEGER NOT NULL DEFAULT 0,
      reset_date TEXT NOT NULL,
      UNIQUE (user_id, task_key, reset_date)
    );

    CREATE TABLE IF NOT EXISTS platform_ledger (
      id TEXT PRIMARY KEY,
      entry_type TEXT NOT NULL,
      coins_amount INTEGER NOT NULL DEFAULT 0,
      amount_inr REAL NOT NULL,
      reference_id TEXT NOT NULL,
      actor_user_id TEXT DEFAULT '',
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_payouts (
      id TEXT PRIMARY KEY,
      transfer_id TEXT UNIQUE NOT NULL,
      admin_user_id TEXT NOT NULL,
      amount_inr REAL NOT NULL,
      upi_id TEXT NOT NULL,
      cf_transfer_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PROCESSING',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  seedInitialData(db);
  ensureRoleColumnAndAdmin(db, config);
  return db;
}

function ensureRoleColumnAndAdmin(db, config) {
  const cols = db.prepare('PRAGMA table_info(users)').all();
  if (!cols.some((c) => c.name === 'role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';");
  }
  if (!cols.some((c) => c.name === 'is_banned')) {
    db.exec('ALTER TABLE users ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0;');
  }
  for (const permCol of ['can_chat', 'can_speak', 'can_gift', 'can_create_room']) {
    if (!cols.some((c) => c.name === permCol)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${permCol} INTEGER NOT NULL DEFAULT 1;`);
    }
  }

  const adminEmail = config?.admin?.email;
  const adminPassword = config?.admin?.password;
  if (!adminEmail || !adminPassword) return;

  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(adminEmail);
  if (!existing) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (
        id, uid, role, name, email, phone, password_hash, avatar_url, country_code,
        gender, age, bio, coin_balance, diamond_balance, gem_balance,
        charm_score, vip_level, user_level, xp, kyc_status, invite_code, created_at
      ) VALUES (?, ?, 'super_admin', 'AuraParty Super Admin', ?, '+919900000000', ?, '🛡️', 'IN', 'other', 28, 'Platform Owner & Compliance Admin', 0, 0, 0, 0, 5, 10, 10000, 'verified', 'ADMIN00', ?)`
    ).run(`usr_admin_${crypto.randomUUID().slice(0, 8)}`, generateUid(db), adminEmail, hashPassword(adminPassword), now);
  } else if (existing.role !== 'super_admin') {
    db.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").run(existing.id);
  }
}

/**
 * Executes a callback inside an exclusive SQLite write transaction.
 */
export function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

/**
 * Atomically updates a user's Coin, Diamond, or Gem balance and appends an immutable ledger row.
 */
export function adjustBalance(db, { userId, currency, delta, txType, referenceId, note }) {
  const columnMap = {
    COIN: 'coin_balance',
    DIAMOND: 'diamond_balance',
    GEM: 'gem_balance',
  };
  const col = columnMap[currency];
  if (!col) throw new Error(`Unsupported currency: ${currency}`);

  const row = db.prepare(`SELECT ${col} AS bal FROM users WHERE id = ?`).get(userId);
  if (!row) throw new Error('User not found');

  const nextBalance = row.bal + delta;
  if (nextBalance < 0) {
    const err = new Error(`Insufficient ${currency.toLowerCase()} balance`);
    err.statusCode = 400;
    throw err;
  }

  db.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).run(nextBalance, userId);

  const entryId = `led_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO ledger_entries (id, user_id, currency, delta, balance_after, tx_type, reference_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(entryId, userId, currency, delta, nextBalance, txType, referenceId, note, new Date().toISOString());

  return nextBalance;
}

export function generateUid(db) {
  for (let i = 0; i < 10; i++) {
    const candidate = String(10000000 + crypto.randomInt(89999999));
    const exists = db.prepare('SELECT 1 FROM users WHERE uid = ?').get(candidate);
    if (!exists) return candidate;
  }
  return String(Date.now()).slice(-8);
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function seedInitialData(db) {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (count > 0) return;

  const now = new Date().toISOString();
  const samplePass = hashPassword('AuraParty@2026');

  const creators = [
    {
      id: 'usr_host_1',
      uid: '10601191',
      name: 'Aarav Live',
      email: 'aarav@auraparty.app',
      phone: '+919800000001',
      avatar_url: '👑',
      gender: 'male',
      age: 24,
      bio: 'Music, trivia & friendly hangout rooms every evening!',
      coin_balance: 500,
      diamond_balance: 2400,
      gem_balance: 300,
      charm_score: 138100,
      vip_level: 3,
      user_level: 8,
      xp: 8200,
      kyc_status: 'verified',
      kyc_upi_id: 'aarav@okicici',
      invite_code: 'AARAV01',
    },
    {
      id: 'usr_host_2',
      uid: '10602488',
      name: 'Riya World',
      email: 'riya@auraparty.app',
      phone: '+919800000002',
      avatar_url: '🌸',
      gender: 'female',
      age: 23,
      bio: 'Chill chats, Shayari & Bollywood Quiz nights',
      coin_balance: 300,
      diamond_balance: 4800,
      gem_balance: 450,
      charm_score: 94200,
      vip_level: 2,
      user_level: 6,
      xp: 5600,
      kyc_status: 'verified',
      kyc_upi_id: 'riya@ybl',
      invite_code: 'RIYA02',
    },
    {
      id: 'usr_host_3',
      uid: '10603904',
      name: 'Kabir Studio',
      email: 'kabir@auraparty.app',
      phone: '+919800000003',
      avatar_url: '🎙️',
      gender: 'male',
      age: 26,
      bio: 'Open mic & Tic-Tac-Toe community championship',
      coin_balance: 200,
      diamond_balance: 1500,
      gem_balance: 150,
      charm_score: 52300,
      vip_level: 2,
      user_level: 5,
      xp: 4100,
      kyc_status: 'unverified',
      kyc_upi_id: '',
      invite_code: 'KABIR03',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, uid, name, email, phone, password_hash, avatar_url, country_code, gender, age, bio,
      coin_balance, diamond_balance, gem_balance, charm_score, vip_level, user_level, xp,
      kyc_status, kyc_upi_id, invite_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of creators) {
    insertUser.run(
      u.id, u.uid, u.name, u.email, u.phone, samplePass, u.avatar_url,
      u.gender, u.age, u.bio, u.coin_balance, u.diamond_balance, u.gem_balance,
      u.charm_score, u.vip_level, u.user_level, u.xp, u.kyc_status, u.kyc_upi_id,
      u.invite_code, now
    );
  }

  const rooms = [
    {
      id: 'room_1',
      room_code: '10601191',
      title: 'Royal Emerald Gala & Quiz',
      host_id: 'usr_host_1',
      theme_id: 'emerald_palace',
      category: 'popular',
      announcement: 'Welcome! Respect everyone, enjoy safe mini-games and support creators transparently.',
      member_count: 23,
      heat_score: 1850,
      is_featured: 1,
      featured_rank: 1,
    },
    {
      id: 'room_2',
      room_code: '10602488',
      title: 'Riya World • Shayari & Chai',
      host_id: 'usr_host_2',
      theme_id: 'royal_gold',
      category: 'popular',
      announcement: 'Evening poetry & emoji word puzzles! Tap any open mic seat to join.',
      member_count: 14,
      heat_score: 1420,
      is_featured: 1,
      featured_rank: 2,
    },
    {
      id: 'room_3',
      room_code: '10603904',
      title: 'Creators Hub • Tic-Tac-Toe Cup',
      host_id: 'usr_host_3',
      theme_id: 'midnight_sky',
      category: 'new',
      announcement: 'Challenge friends in 1v1 Tic-Tac-Toe & Live Quiz!',
      member_count: 7,
      heat_score: 690,
      is_featured: 0,
      featured_rank: null,
    },
  ];

  const insertRoom = db.prepare(`
    INSERT INTO rooms (id, room_code, title, host_id, theme_id, category, announcement, member_count, heat_score, is_featured, featured_rank, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSeat = db.prepare(`
    INSERT INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted)
    VALUES (?, ?, ?, 0, 0)
  `);

  for (const r of rooms) {
    insertRoom.run(
      r.id, r.room_code, r.title, r.host_id, r.theme_id, r.category,
      r.announcement, r.member_count, r.heat_score, r.is_featured, r.featured_rank, now
    );
    for (let s = 1; s <= 8; s++) {
      insertSeat.run(r.id, s, s === 1 ? r.host_id : null);
    }
    db.prepare(
      `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
       VALUES (?, ?, ?, 'system', ?, '{}', ?)`
    ).run(`msg_seed_${r.id}`, r.id, r.host_id, r.announcement, now);
  }

  const posts = [
    {
      id: 'post_1',
      user_id: 'usr_host_1',
      topic: 'Party',
      content: 'Hosting tonight’s Royal Emerald Trivia night at 9 PM! Join the room and play live Quiz & Word Guess.',
      image_tag: 'emerald_stage',
      likes_count: 24,
      comments_count: 1,
    },
    {
      id: 'post_2',
      user_id: 'usr_host_2',
      topic: 'Family',
      content: 'Thank you everyone for the Golden Roses in today’s session! Creator Diamonds credited transparently.',
      image_tag: 'golden_roses',
      likes_count: 18,
      comments_count: 0,
    },
    {
      id: 'post_3',
      user_id: 'usr_host_3',
      topic: 'Game',
      content: 'Anyone up for a clean 1v1 Tic-Tac-Toe match? Hop into Creators Hub room!',
      image_tag: 'board_match',
      likes_count: 11,
      comments_count: 0,
    },
  ];

  const insertPost = db.prepare(`
    INSERT INTO posts (id, user_id, topic, content, image_tag, likes_count, comments_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of posts) {
    insertPost.run(p.id, p.user_id, p.topic, p.content, p.image_tag, p.likes_count, p.comments_count, now);
  }

  db.prepare(
    `INSERT INTO post_comments (id, post_id, user_id, content, created_at)
     VALUES (?, 'post_1', 'usr_host_2', 'Count me in! Ready for the trivia crown 👑', ?)`
  ).run('cmt_seed_1', now);

  db.prepare(
    `INSERT INTO notices (id, user_id, title, body, category, is_read, created_at)
     VALUES (?, NULL, ?, ?, 'notice', 0, ?)`
  ).run(
    'ntc_safety_1',
    'Community Safety & Transparent Payout Policy',
    'All Coin recharges run via Cashfree UPI/Cards. Gifts credit 70% Creator Diamonds (₹0.10/Diamond), withdrawable after KYC verification.',
    now
  );
}
