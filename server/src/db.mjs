import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.mjs';
import {
  BADGE_CATALOG,
  calculateLevelFromXp,
  computeFamilyTier,
  computeRoomLevelFromStats,
  computeVipLevelFromPoints,
  currentCycleMonth,
  ECONOMY,
  STORE_CATALOG,
  VIP_TIERS,
} from './config.mjs';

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
      seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 13),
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
      action_route TEXT DEFAULT '',
      meta_json TEXT DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      category TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agencies (
      id TEXT PRIMARY KEY,
      agency_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      logo_icon TEXT NOT NULL DEFAULT '🦁',
      member_count INTEGER NOT NULL DEFAULT 1,
      max_members INTEGER NOT NULL DEFAULT 100,
      total_points INTEGER NOT NULL DEFAULT 0,
      monthly_diamonds INTEGER NOT NULL DEFAULT 0,
      cycle_month TEXT NOT NULL DEFAULT '',
      creation_fee_coins INTEGER NOT NULL DEFAULT 5000,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agency_members (
      agency_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'host',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (agency_id, user_id),
      FOREIGN KEY (agency_id) REFERENCES agencies(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agency_member_earnings (
      agency_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      cycle_month TEXT NOT NULL,
      diamonds_earned INTEGER NOT NULL DEFAULT 0,
      coins_gifted INTEGER NOT NULL DEFAULT 0,
      gifts_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (agency_id, user_id, cycle_month),
      FOREIGN KEY (agency_id) REFERENCES agencies(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      family_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      crest_icon TEXT NOT NULL DEFAULT '🏰',
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      max_members INTEGER NOT NULL DEFAULT 50,
      member_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS family_members (
      family_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      xp_contributed INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (family_id, user_id),
      FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS game_rounds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'COIN',
      bet_amount INTEGER NOT NULL,
      payout_amount INTEGER NOT NULL,
      multiplier REAL NOT NULL DEFAULT 0,
      result_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lucky_bags (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      total_coins INTEGER NOT NULL,
      total_slots INTEGER NOT NULL,
      remaining_coins INTEGER NOT NULL,
      remaining_slots INTEGER NOT NULL,
      message TEXT NOT NULL DEFAULT 'Lucky Bag Gift!',
      created_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lucky_bag_claims (
      bag_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      coins_won INTEGER NOT NULL,
      claimed_at TEXT NOT NULL,
      PRIMARY KEY (bag_id, user_id),
      FOREIGN KEY (bag_id) REFERENCES lucky_bags(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_rockets (
      room_id TEXT PRIMARY KEY,
      level INTEGER NOT NULL DEFAULT 1,
      progress_coins INTEGER NOT NULL DEFAULT 0,
      total_launches INTEGER NOT NULL DEFAULT 0,
      reset_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS host_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      room_id TEXT DEFAULT '',
      room_type TEXT NOT NULL DEFAULT 'Party Room',
      duration_mins INTEGER NOT NULL DEFAULT 1,
      xcoins_earned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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

    CREATE TABLE IF NOT EXISTS user_badges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      badge_id TEXT NOT NULL,
      granted_by TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE (user_id, badge_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS badge_applications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      badge_id TEXT NOT NULL,
      coin_fee_paid INTEGER NOT NULL DEFAULT 0,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT DEFAULT '',
      review_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS merchant_transfers (
      id TEXT PRIMARY KEY,
      merchant_id TEXT NOT NULL,
      buyer_id TEXT NOT NULL,
      coins_amount INTEGER NOT NULL,
      reference_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (merchant_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS gift_history (
      id TEXT PRIMARY KEY,
      room_id TEXT DEFAULT '',
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      gift_id TEXT NOT NULL,
      gift_name TEXT NOT NULL,
      gift_icon TEXT DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      total_coins INTEGER NOT NULL DEFAULT 0,
      creator_diamonds INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_gift_history_recipient ON gift_history(recipient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gift_history_sender ON gift_history(sender_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS relationships (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL,
      user_b TEXT NOT NULL,
      rel_type TEXT NOT NULL CHECK (rel_type IN ('cp', 'brother', 'sister', 'friend')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected')),
      coin_cost INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      accepted_at TEXT DEFAULT '',
      FOREIGN KEY (user_a) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (user_b) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_relationships_users ON relationships(user_a, user_b, status);

    CREATE TABLE IF NOT EXISTS profile_views (
      viewer_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 1,
      last_viewed_at TEXT NOT NULL,
      PRIMARY KEY (viewer_id, target_id),
      FOREIGN KEY (viewer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_profile_views_target ON profile_views(target_id, last_viewed_at DESC);

    CREATE TABLE IF NOT EXISTS user_blocks (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      target_user_id TEXT DEFAULT '',
      target_room_id TEXT DEFAULT '',
      target_post_id TEXT DEFAULT '',
      reason TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_admins (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      granted_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_bans (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      banned_by TEXT NOT NULL,
      reason TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_chat_bans (
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      banned_by TEXT NOT NULL,
      reason TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      PRIMARY KEY (room_id, user_id),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS room_kick_history (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      kicked_by TEXT NOT NULL,
      action_type TEXT NOT NULL DEFAULT 'kick',
      reason TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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

    CREATE TABLE IF NOT EXISTS multiplayer_tables (
      id TEXT PRIMARY KEY,
      room_id TEXT DEFAULT NULL,
      game_type TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'free',
      stake_coins INTEGER NOT NULL DEFAULT 0,
      max_players INTEGER NOT NULL DEFAULT 2,
      host_id TEXT NOT NULL,
      invited_user_id TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'waiting',
      players_json TEXT NOT NULL,
      state_json TEXT NOT NULL,
      winner_id TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_mp_room ON multiplayer_tables(room_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_mp_host ON multiplayer_tables(host_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS media_blobs (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_b64 TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL,
      cycle_number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      metric TEXT NOT NULL,
      unit_label TEXT DEFAULT 'Pts',
      icon_url TEXT DEFAULT '',
      milestone_target INTEGER NOT NULL DEFAULT 1000,
      milestone_coins INTEGER NOT NULL DEFAULT 500,
      first_frame_id TEXT DEFAULT '',
      first_enter_id TEXT DEFAULT '',
      first_coins INTEGER NOT NULL DEFAULT 10000,
      second_frame_id TEXT DEFAULT '',
      second_enter_id TEXT DEFAULT '',
      second_coins INTEGER NOT NULL DEFAULT 5000,
      third_coins INTEGER NOT NULL DEFAULT 2500,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finalized'))
    );

    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status, template_id, ends_at);

    CREATE TABLE IF NOT EXISTS event_participants (
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      milestone_claimed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (event_id, user_id),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mines_rounds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'COIN',
      bet_amount INTEGER NOT NULL,
      mines_count INTEGER NOT NULL,
      mines_json TEXT NOT NULL,
      revealed_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'busted', 'cashed_out')),
      multiplier REAL NOT NULL DEFAULT 1,
      payout_amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_mines_user_status ON mines_rounds(user_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS event_winners (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      event_title TEXT NOT NULL,
      rank INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      coins_awarded INTEGER NOT NULL DEFAULT 0,
      frame_id TEXT DEFAULT '',
      enter_effect_id TEXT DEFAULT '',
      cycle_number INTEGER NOT NULL DEFAULT 1,
      awarded_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_event_winners_time ON event_winners(awarded_at DESC);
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
  if (!cols.some((c) => c.name === 'is_bot')) {
    db.exec('ALTER TABLE users ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0;');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  const purgedBots = db.prepare("SELECT value FROM schema_meta WHERE key = 'ai_cast_purged_v115'").get();
  if (!purgedBots) {
    db.prepare('DELETE FROM room_seats WHERE user_id IN (SELECT id FROM users WHERE COALESCE(is_bot, 0) = 1)').run();
    db.prepare('DELETE FROM rooms WHERE host_id IN (SELECT id FROM users WHERE COALESCE(is_bot, 0) = 1)').run();
    db.prepare('DELETE FROM users WHERE COALESCE(is_bot, 0) = 1').run();
    db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_purged_v115', '1')").run();
    db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '1')").run();
  }
  const cosmeticCols = [
    ["custom_uid", "TEXT DEFAULT ''"],
    ["equipped_frame", "TEXT DEFAULT ''"],
    ["equipped_enter_effect", "TEXT DEFAULT ''"],
    ["equipped_chat_bubble", "TEXT DEFAULT ''"],
    ["equipped_mic_wave", "TEXT DEFAULT ''"],
    ["equipped_chat_card", "TEXT DEFAULT ''"],
    ["equipped_theme", "TEXT DEFAULT ''"],
    ["agency_id", "TEXT DEFAULT ''"],
    ["host_points", "INTEGER NOT NULL DEFAULT 0"],
    ["noble_tier", "INTEGER NOT NULL DEFAULT 0"],
    ["fun_coins", "INTEGER NOT NULL DEFAULT 0"],
    ["fun_coins_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["active_minutes", "INTEGER NOT NULL DEFAULT 0"],
    ["equipped_badge", "TEXT DEFAULT ''"],
    ["whatsapp_number", "TEXT DEFAULT ''"],
    ["merchant_parent_id", "TEXT DEFAULT ''"],
    ["google_sub", "TEXT DEFAULT ''"],
    ["total_wagered", "INTEGER NOT NULL DEFAULT 0"],
    ["vip_points", "INTEGER NOT NULL DEFAULT 0"],
    ["vip_hide_profile", "INTEGER NOT NULL DEFAULT 0"],
    ["vip_stealth_mode", "INTEGER NOT NULL DEFAULT 0"],
    ["preferred_language", "TEXT NOT NULL DEFAULT 'en'"],
    ["cover_url", "TEXT DEFAULT ''"],
    ["family_id", "TEXT DEFAULT ''"],
    ["welcome_coins_claimed", "INTEGER NOT NULL DEFAULT 0"],
  ];
  for (const [colName, colDef] of cosmeticCols) {
    if (!cols.some((c) => c.name === colName)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef};`);
    }
  }

  const roomCols = db.prepare('PRAGMA table_info(rooms)').all();
  if (!roomCols.some((c) => c.name === 'logo_url')) {
    db.exec("ALTER TABLE rooms ADD COLUMN logo_url TEXT NOT NULL DEFAULT 'crown_emerald';");
  }
  if (!roomCols.some((c) => c.name === 'rules')) {
    db.exec(
      "ALTER TABLE rooms ADD COLUMN rules TEXT NOT NULL DEFAULT '1. Respect all room members. 2. No spam or abuse on mic. 3. Enjoy games fairly!';"
    );
  }
  if (!roomCols.some((c) => c.name === 'peak_visitors')) {
    db.exec('ALTER TABLE rooms ADD COLUMN peak_visitors INTEGER NOT NULL DEFAULT 1;');
  }
  if (!roomCols.some((c) => c.name === 'room_level')) {
    db.exec('ALTER TABLE rooms ADD COLUMN room_level INTEGER NOT NULL DEFAULT 1;');
  }
  if (!roomCols.some((c) => c.name === 'celebrity_seat_enabled')) {
    db.exec('ALTER TABLE rooms ADD COLUMN celebrity_seat_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!roomCols.some((c) => c.name === 'public_chat_enabled')) {
    db.exec('ALTER TABLE rooms ADD COLUMN public_chat_enabled INTEGER NOT NULL DEFAULT 1;');
  }
  if (!roomCols.some((c) => c.name === 'passcode')) {
    db.exec("ALTER TABLE rooms ADD COLUMN passcode TEXT NOT NULL DEFAULT '';");
  }
  if (!roomCols.some((c) => c.name === 'mic_mode')) {
    db.exec('ALTER TABLE rooms ADD COLUMN mic_mode INTEGER NOT NULL DEFAULT 8;');
  }
  if (!roomCols.some((c) => c.name === 'super_mic_enabled')) {
    db.exec('ALTER TABLE rooms ADD COLUMN super_mic_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!roomCols.some((c) => c.name === 'mic_access')) {
    db.exec("ALTER TABLE rooms ADD COLUMN mic_access TEXT NOT NULL DEFAULT 'anyone';");
  }
  if (!roomCols.some((c) => c.name === 'room_mode')) {
    db.exec("ALTER TABLE rooms ADD COLUMN room_mode TEXT NOT NULL DEFAULT 'party';");
    db.exec("UPDATE rooms SET room_mode = 'duo_1v1' WHERE mic_mode = 2;");
  }
  if (!roomCols.some((c) => c.name === 'likes_count')) {
    db.exec('ALTER TABLE rooms ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0;');
  }

  const dmCols = db.prepare('PRAGMA table_info(direct_messages)').all();
  if (!dmCols.some((c) => c.name === 'image_url')) {
    db.exec("ALTER TABLE direct_messages ADD COLUMN image_url TEXT DEFAULT '';");
  }

  const noticeCols = db.prepare('PRAGMA table_info(notices)').all();
  if (!noticeCols.some((c) => c.name === 'action_route')) {
    db.exec("ALTER TABLE notices ADD COLUMN action_route TEXT DEFAULT '';");
  }
  if (!noticeCols.some((c) => c.name === 'meta_json')) {
    db.exec("ALTER TABLE notices ADD COLUMN meta_json TEXT DEFAULT '{}';");
  }

  const postCols = db.prepare('PRAGMA table_info(posts)').all();
  if (!postCols.some((c) => c.name === 'image_url')) {
    db.exec("ALTER TABLE posts ADD COLUMN image_url TEXT DEFAULT '';");
  }

  const seatCols = db.prepare('PRAGMA table_info(room_seats)').all();
  if (!seatCols.some((c) => c.name === 'is_locked')) {
    db.exec('ALTER TABLE room_seats ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;');
  }
  const seatTableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'room_seats'").get();
  if (seatTableInfo?.sql && seatTableInfo.sql.includes('BETWEEN 1 AND 8')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE room_seats_v2 (
        room_id TEXT NOT NULL,
        seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 13),
        user_id TEXT DEFAULT NULL,
        charm_in_room INTEGER NOT NULL DEFAULT 0,
        is_muted INTEGER NOT NULL DEFAULT 0,
        is_locked INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (room_id, seat_number),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      );
      INSERT INTO room_seats_v2 (room_id, seat_number, user_id, charm_in_room, is_muted, is_locked)
      SELECT room_id, seat_number, user_id, charm_in_room, is_muted, COALESCE(is_locked, 0) FROM room_seats;
      DROP TABLE room_seats;
      ALTER TABLE room_seats_v2 RENAME TO room_seats;
      PRAGMA foreign_keys = ON;
    `);
  }

  ensureAgencyAndRocketSeed(db);

  const adminEmail = config?.admin?.email;
  const adminPassword = config?.admin?.password;
  if (!adminEmail || !adminPassword) return;

  const existing = db.prepare('SELECT id, uid, role FROM users WHERE email = ?').get(adminEmail);
  let adminId = existing?.id;
  if (!existing) {
    const now = new Date().toISOString();
    adminId = `usr_admin_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO users (
        id, uid, role, name, email, phone, password_hash, avatar_url, country_code,
        gender, age, bio, coin_balance, diamond_balance, gem_balance, fun_coins, fun_coins_claimed,
        charm_score, vip_level, vip_points, user_level, xp, total_wagered, kyc_status, invite_code, equipped_badge, created_at
      ) VALUES (?, '100', 'super_admin', 'AuraParty Super Admin', ?, '+919900000000', ?, '🛡️', 'IN', 'other', 28, 'Platform Owner & Compliance Admin', 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 'verified', 'ADMIN00', 'super_admin', ?)`
    ).run(adminId, adminEmail, hashPassword(adminPassword), now);
  } else {
    if (existing.role !== 'super_admin') {
      db.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").run(existing.id);
    }
    if (existing.uid !== '100') {
      const clash = db.prepare('SELECT id FROM users WHERE uid = ? AND id != ?').get('100', existing.id);
      if (clash) db.prepare('UPDATE users SET uid = ? WHERE id = ?').run(generateUid(db), clash.id);
      db.prepare("UPDATE users SET uid = '100', custom_uid = '' WHERE id = ?").run(existing.id);
    }
  }

  // Ensure Super Admin holds official staff badges, Official Agency 7150, clean reset stats, and Room ID 100
  if (adminId) {
    const now = new Date().toISOString();
    const resetDone = db.prepare("SELECT 1 FROM schema_meta WHERE key = 'admin_reset_v107_done'").get();
    if (!resetDone) {
      db.prepare(
        `UPDATE users
         SET uid = '100', custom_uid = '', charm_score = 0, xp = 0, user_level = 1,
             vip_level = 0, vip_points = 0, coin_balance = 0, diamond_balance = 0, gem_balance = 0,
             fun_coins = 0, fun_coins_claimed = 0, host_points = 0, total_wagered = 0,
             active_minutes = 0, checkin_streak = 0, vip_hide_profile = 0, vip_stealth_mode = 0,
             equipped_frame = '', equipped_enter_effect = '', equipped_chat_bubble = '',
             equipped_mic_wave = '', equipped_chat_card = '', equipped_theme = ''
         WHERE id = ?`
      ).run(adminId);
      db.prepare('DELETE FROM gift_history WHERE sender_id = ? OR recipient_id = ?').run(adminId, adminId);
      db.prepare('DELETE FROM game_rounds WHERE user_id = ?').run(adminId);
      db.prepare('DELETE FROM ledger_entries WHERE user_id = ?').run(adminId);
      db.prepare('DELETE FROM user_inventory WHERE user_id = ?').run(adminId);

      const clashRoom = db.prepare("SELECT id FROM rooms WHERE room_code = '100' AND host_id != ?").get(adminId);
      if (clashRoom) {
        db.prepare('UPDATE rooms SET room_code = ? WHERE id = ?').run(String(10000000 + crypto.randomInt(89999999)), clashRoom.id);
      }
      const adminRoom = db.prepare('SELECT id FROM rooms WHERE host_id = ? ORDER BY created_at ASC LIMIT 1').get(adminId);
      if (adminRoom) {
        db.prepare(
          `UPDATE rooms SET room_code = '100', heat_score = 0, room_level = 1, member_count = 1, peak_visitors = 1, celebrity_seat_enabled = 0
           WHERE id = ?`
        ).run(adminRoom.id);
        db.prepare('UPDATE room_seats SET charm_in_room = 0 WHERE room_id = ?').run(adminRoom.id);
      } else {
        const rId = `room_admin_100`;
        db.prepare(
          `INSERT OR IGNORE INTO rooms (id, room_code, title, host_id, theme_id, logo_url, rules, category, announcement, member_count, heat_score, peak_visitors, room_level, celebrity_seat_enabled, created_at)
           VALUES (?, '100', 'AuraParty Official Lounge', ?, 'emerald_palace', 'crown_emerald', '1. Respect all room members. 2. Official Admin Support Room.', 'official', 'Welcome to Official AuraParty Lounge (Room ID: 100)!', 1, 0, 1, 1, 0, ?)`
        ).run(rId, adminId, now);
        const insSeat = db.prepare('INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted) VALUES (?, ?, ?, 0, 0)');
        for (let s = 1; s <= 8; s++) insSeat.run(rId, s, null);
      }
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('admin_reset_v107_done', ?)").run(now);
    }

    const farExpiry = '2099-12-31T23:59:59.000Z';
    const ensureAdminInv = (itemId, cat) => {
      const ex = db.prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?').get(adminId, itemId);
      if (!ex) {
        db.prepare(
          `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(`inv_adm_${crypto.randomUUID().slice(0, 8)}`, adminId, itemId, cat, farExpiry, now);
      }
    };
    ensureAdminInv('vip_frame_super_admin', 'frames');
    ensureAdminInv('vip_enter_super_admin', 'enter_effect');
    for (const item of STORE_CATALOG) {
      ensureAdminInv(item.id, item.category);
    }
    for (const tier of VIP_TIERS) {
      ensureAdminInv(tier.frameId, 'frames');
      ensureAdminInv(tier.enterEffectId, 'enter_effect');
    }
    db.prepare(
      `UPDATE users
       SET cover_url = CASE WHEN cover_url IS NULL OR cover_url = '' THEN '/assets/art/cover_super_admin_sovereign.jpg' ELSE cover_url END,
           avatar_url = CASE WHEN avatar_url IS NULL OR avatar_url = '' OR avatar_url = '🛡️' OR avatar_url = '👑' THEN '/assets/avatars/avatar_overlord.jpg' ELSE avatar_url END,
           equipped_frame = CASE WHEN equipped_frame IS NULL OR equipped_frame = '' THEN 'vip_frame_super_admin' ELSE equipped_frame END,
           equipped_enter_effect = CASE WHEN equipped_enter_effect IS NULL OR equipped_enter_effect = '' THEN 'vip_enter_super_admin' ELSE equipped_enter_effect END
       WHERE id = ?`
    ).run(adminId);

    for (const b of BADGE_CATALOG) {
      if (b.id !== 'merchant' && b.id !== 'super_merchant') {
        db.prepare(
          `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
           VALUES (?, ?, ?, 'system', 'Aura Super Admin Infinity Unlock', ?)`
        ).run(`ub_${crypto.randomUUID().slice(0, 8)}`, adminId, b.id, now);
      }
    }
    db.prepare("UPDATE rooms SET room_level = 5 WHERE host_id = ? AND room_level < 5").run(adminId);

    // One-time v11.7.0 full reset & strip migration:
    // - Reset ALL non-MD, non-super_admin users completely: zero coins/diamonds/fun/XP/wager, Lv.1, VIP 0,
    //   and strip every owned/equipped crown, frame, vehicle, bubble, chat card, mic wave, theme, badge, custom ID, and room level
    // - Preserve MD completely (all balances, XP, levels, VIP, crowns/frames untouched) & enable 1M Claim Offer
    // - Keep Aura Admin (role='super_admin', UID 100) unlocked with AURA ∞ / VIP ∞ + Room Lv.5 while keeping wallet at 0 + 1M Claim Offer
    const v117Done = db.prepare("SELECT value FROM schema_meta WHERE key = 'v117_full_strip_reset_v1'").get();
    if (!v117Done) {
      const isMdSql = "(LOWER(TRIM(name)) = 'md' OR LOWER(TRIM(name)) LIKE 'md %' OR LOWER(TRIM(email)) LIKE 'md@%')";
      const nonMdNonAdminWhere = `role != 'super_admin' AND NOT ${isMdSql}`;
      db.prepare(
        `UPDATE users
         SET coin_balance = 0,
             fun_coins = 0,
             diamond_balance = 0,
             gem_balance = 0,
             charm_score = 0,
             xp = 0,
             user_level = 1,
             vip_level = 0,
             vip_points = 0,
             host_points = 0,
             total_wagered = 0,
             active_minutes = 0,
             checkin_streak = 0,
             last_checkin_date = '',
             custom_uid = '',
             vip_hide_profile = 0,
             vip_stealth_mode = 0,
             equipped_frame = '',
             equipped_enter_effect = '',
             equipped_chat_bubble = '',
             equipped_mic_wave = '',
             equipped_chat_card = '',
             equipped_theme = '',
             equipped_badge = '',
             welcome_coins_claimed = 0,
             fun_coins_claimed = 0
         WHERE ${nonMdNonAdminWhere}`
      ).run();
      db.prepare(`DELETE FROM user_inventory WHERE user_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere})`).run();
      db.prepare(`DELETE FROM user_badges WHERE user_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere})`).run();
      db.prepare(`DELETE FROM badge_applications WHERE user_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere})`).run();
      db.prepare(
        `UPDATE rooms
         SET room_level = 1,
             heat_score = 0,
             peak_visitors = 1,
             celebrity_seat_enabled = 0,
             theme_id = 'emerald_palace'
         WHERE host_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere})`
      ).run();
      db.prepare(
        `UPDATE room_rockets
         SET level = 1,
             progress_coins = 0,
             total_launches = 0
         WHERE room_id IN (SELECT id FROM rooms WHERE host_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere}))`
      ).run();
      db.prepare(
        `UPDATE room_seats
         SET charm_in_room = 0
         WHERE room_id IN (SELECT id FROM rooms WHERE host_id IN (SELECT id FROM users WHERE ${nonMdNonAdminWhere}))`
      ).run();
      db.prepare("UPDATE multiplayer_tables SET status = 'finished' WHERE game_type = 'ludo' AND status != 'finished'").run();
      db.prepare(
        `UPDATE users
         SET coin_balance = 0,
             fun_coins = 0,
             diamond_balance = 0,
             gem_balance = 0,
             charm_score = 0,
             xp = 0,
             user_level = 1,
             vip_level = 0,
             vip_points = 0,
             total_wagered = 0,
             welcome_coins_claimed = 0,
             fun_coins_claimed = 0
         WHERE role = 'super_admin' AND NOT ${isMdSql}`
      ).run();
      db.prepare(
        `UPDATE users
         SET welcome_coins_claimed = 0,
             fun_coins_claimed = 0
         WHERE ${isMdSql}`
      ).run();
      db.prepare("UPDATE rooms SET room_level = 5 WHERE host_id IN (SELECT id FROM users WHERE role = 'super_admin')").run();
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('v116_reset_and_offer_v1', ?)").run(now);
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('v117_full_strip_reset_v1', ?)").run(now);
    }

    // One-time v12.1.0 User Level rescaling (aligned to ₹100 = 4,000,000 Coins, 100K XP base):
    // Recomputes user_level for non-MD, non-super_admin users from actual XP so 100K-200K gifts stay around Lv.2 instead of jumping to Lv.40+.
    const v121LevelDone = db.prepare("SELECT value FROM schema_meta WHERE key = 'v121_user_level_rescale_v1'").get();
    if (!v121LevelDone) {
      const isMdSql = "(LOWER(TRIM(name)) = 'md' OR LOWER(TRIM(name)) LIKE 'md %' OR LOWER(TRIM(email)) LIKE 'md@%')";
      const allUsers = db.prepare(`SELECT id, xp FROM users WHERE role != 'super_admin' AND NOT ${isMdSql}`).all();
      const updStmt = db.prepare('UPDATE users SET user_level = ? WHERE id = ?');
      for (const u of allUsers) {
        updStmt.run(calculateLevelFromXp(u.xp || 0), u.id);
      }
      db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('v121_user_level_rescale_v1', ?)").run(now);
    }
    const agencyExists = db.prepare('SELECT COUNT(*) AS cnt FROM agencies').get().cnt;
    if (agencyExists === 0) {
      db.prepare(
        `INSERT INTO agencies (id, agency_code, name, owner_id, bio, logo_icon, member_count, max_members, total_points, monthly_diamonds, cycle_month, creation_fee_coins, created_at)
         VALUES ('agency_7150', '7150', 'Aapka Apna Pariwar', ?, 'Official AuraParty Creator Agency — Code: 7150 (₹800 per 1L Diamonds)', '🦁', 1, ?, 0, 0, ?, ?, ?)`
      ).run(adminId, ECONOMY.AGENCY_MAX_MEMBERS || 100, currentCycleMonth(), ECONOMY.AGENCY_CREATION_FEE_COINS || 3000000, now);
      db.prepare(
        `INSERT OR IGNORE INTO agency_members (agency_id, user_id, role, joined_at) VALUES ('agency_7150', ?, 'owner', ?)`
      ).run(adminId, now);
      db.prepare("UPDATE users SET agency_id = 'agency_7150' WHERE id = ? AND (agency_id IS NULL OR agency_id = '')").run(adminId);
    }

    // Backfill newly added agencies columns cleanly on existing databases
    const agCols = db.prepare('PRAGMA table_info(agencies)').all();
    const agAdd = [
      ['max_members', `INTEGER NOT NULL DEFAULT ${ECONOMY.AGENCY_MAX_MEMBERS || 100}`],
      ['monthly_diamonds', 'INTEGER NOT NULL DEFAULT 0'],
      ['cycle_month', "TEXT NOT NULL DEFAULT ''"],
      ['creation_fee_coins', `INTEGER NOT NULL DEFAULT ${ECONOMY.AGENCY_CREATION_FEE_COINS || 3000000}`],
    ];
    for (const [col, def] of agAdd) {
      if (!agCols.some((c) => c.name === col)) {
        db.exec(`ALTER TABLE agencies ADD COLUMN ${col} ${def};`);
      }
    }

    const famExists = db.prepare('SELECT COUNT(*) AS cnt FROM families').get().cnt;
    if (famExists === 0) {
      db.prepare(
        `INSERT INTO families (id, family_code, name, owner_id, bio, crest_icon, level, xp, max_members, member_count, created_at)
         VALUES ('family_8888', '8888', 'Royal Aura Family', ?, 'Level up together to expand slots beyond 50 members!', '🏰', 1, 0, ?, 1, ?)`
      ).run(adminId, ECONOMY.FAMILY_INITIAL_MAX_MEMBERS || 50, now);
      db.prepare(
        `INSERT OR IGNORE INTO family_members (family_id, user_id, role, xp_contributed, joined_at) VALUES ('family_8888', ?, 'leader', 0, ?)`
      ).run(adminId, now);
      db.prepare("UPDATE users SET family_id = 'family_8888' WHERE id = ? AND (family_id IS NULL OR family_id = '')").run(adminId);
    }
  }

  // Idempotent restore of Sheru Bhai (UID 58731334 — Exclusive GHOP GHOP BANK VIP Card holder)
  {
    const nowSheru = new Date().toISOString();
    const farExpirySheru = '2099-12-31T23:59:59.000Z';
    const existingSheru = db
      .prepare("SELECT * FROM users WHERE uid = '58731334' OR custom_uid = '58731334' OR LOWER(email) = 'sheru@auraparty.app' LIMIT 1")
      .get();

    let sheruId = existingSheru?.id || null;
    if (!existingSheru) {
      sheruId = 'usr_sheru_58731334';
      const sheruPassword = process.env.SHERU_DEFAULT_PASSWORD || 'Sheru@58731334';
      db.prepare(
        `INSERT INTO users (
          id, uid, custom_uid, role, name, email, phone, password_hash, avatar_url, cover_url, country_code,
          gender, age, bio, coin_balance, diamond_balance, gem_balance, fun_coins, fun_coins_claimed,
          charm_score, vip_level, vip_points, user_level, xp, total_wagered, kyc_status, invite_code,
          equipped_frame, equipped_enter_effect, equipped_badge, equipped_chat_card, equipped_theme, created_at
        ) VALUES (?, '58731334', '', 'user', 'Sheru Bhai', 'sheru@auraparty.app', '+919873133400', ?, '/assets/avatars/avatar_overlord.jpg', '/assets/art/ghop_card_front.jpg', 'IN', 'male', 27, 'King of AuraParty • Exclusive GHOP GHOP BANK VIP Card Owner', 0, 0, 0, 0, 0, 0, 10, 400000000, 50, 240100000, 0, 'verified', 'SHERU1', 'vip_frame_10', 'enter_sheru_bhai', 'aura_vip_9', 'aura_card_black_gold', 'theme_aura_palace', ?)`
      ).run(sheruId, hashPassword(sheruPassword), nowSheru);
    } else {
      // Ensure UID 58731334 stays locked to Sheru Bhai without resetting his live balances or profile edits
      if (existingSheru.uid !== '58731334' && existingSheru.custom_uid !== '58731334') {
        const clash = db.prepare("SELECT id FROM users WHERE uid = '58731334' AND id != ?").get(existingSheru.id);
        if (clash) db.prepare('UPDATE users SET uid = ? WHERE id = ?').run(generateUid(db), clash.id);
        db.prepare("UPDATE users SET uid = '58731334' WHERE id = ?").run(existingSheru.id);
      }
      if (Number(existingSheru.vip_level || 0) < 10) {
        db.prepare('UPDATE users SET vip_level = 10, vip_points = MAX(vip_points, 400000000) WHERE id = ?').run(existingSheru.id);
      }
      if (!existingSheru.equipped_enter_effect) {
        db.prepare("UPDATE users SET equipped_enter_effect = 'enter_sheru_bhai' WHERE id = ?").run(existingSheru.id);
      }
      if (!existingSheru.equipped_frame) {
        db.prepare("UPDATE users SET equipped_frame = 'vip_frame_10' WHERE id = ?").run(existingSheru.id);
      }
    }

    if (sheruId) {
      const ensureSheruInv = (itemId, cat) => {
        const ex = db.prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?').get(sheruId, itemId);
        if (!ex) {
          db.prepare(
            `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(`inv_sh_${crypto.randomUUID().slice(0, 8)}`, sheruId, itemId, cat, farExpirySheru, nowSheru);
        }
      };
      ensureSheruInv('enter_sheru_bhai', 'enter_effect');
      for (const item of STORE_CATALOG) {
        if (item.storeType !== 'admin') ensureSheruInv(item.id, item.category);
      }
      for (const tier of VIP_TIERS) {
        ensureSheruInv(tier.frameId, 'frames');
        ensureSheruInv(tier.enterEffectId, 'enter_effect');
      }
      for (const bId of ['aura_vip_9', 'aura_royal_crown', 'aura_cp_eternal', 'vip_partner']) {
        db.prepare(
          `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
           VALUES (?, ?, ?, 'system', 'Sheru Bhai GHOP GHOP VIP', ?)`
        ).run(`ub_sh_${crypto.randomUUID().slice(0, 8)}`, sheruId, bId, nowSheru);
      }
    }

    // AuraParty v2.0.0 Fresh Clean-Slate Migration:
    // Purge all legacy/dummy users, rooms, posts, messages, transactions, families & stale app data,
    // preserving ONLY Super Admin (UID 100) and Sheru Bhai (UID 58731334).
    const cleanResetDone = db.prepare("SELECT value FROM schema_meta WHERE key = 'aura_clean_reset_v200'").get();
    if (!cleanResetDone) {
      const adminEmailCfg = String(config?.admin?.email || 'admin@auraparty.app').trim();
      const preservedUsers = db
        .prepare(
          `SELECT id FROM users
           WHERE role = 'super_admin'
              OR uid IN ('100', '58731334')
              OR custom_uid = '58731334'
              OR LOWER(email) IN ('sheru@auraparty.app', 'admin@auraparty.app', LOWER(?))`
        )
        .all(adminEmailCfg);
      const keepIds = preservedUsers.map((r) => r.id).filter(Boolean);
      const adminKeepRow = db
        .prepare("SELECT id FROM users WHERE role = 'super_admin' OR uid = '100' OR LOWER(email) = LOWER(?) LIMIT 1")
        .get(adminEmailCfg);
      const keepPlaceholders = keepIds.length ? keepIds.map(() => '?').join(',') : "''";

      db.exec('PRAGMA foreign_keys = OFF;');
      try {
        runInTransaction(db, () => {
          const wipeTables = [
            'follows',
            'posts',
            'post_likes',
            'post_comments',
            'direct_messages',
            'notices',
            'wallet_orders',
            'payout_requests',
            'ledger_entries',
            'platform_ledger',
            'admin_payouts',
            'merchant_transfers',
            'gift_history',
            'relationships',
            'game_rounds',
            'mines_rounds',
            'multiplayer_tables',
            'lucky_bags',
            'lucky_bag_claims',
            'room_rockets',
            'host_sessions',
            'room_tasks',
            'room_messages',
            'room_bans',
            'room_chat_bans',
            'room_kick_history',
            'room_admins',
            'badge_applications',
            'event_participants',
            'event_winners',
            'events',
            'families',
            'family_members',
            'agency_member_earnings',
            'media_blobs',
          ];
          for (const tbl of wipeTables) {
            db.exec(`DELETE FROM ${tbl};`);
          }

          db.prepare("DELETE FROM room_seats WHERE room_id != 'room_admin_100'").run();
          db.prepare(
            "UPDATE room_seats SET user_id = NULL, charm_in_room = 0, is_muted = 0, is_locked = 0 WHERE room_id = 'room_admin_100'"
          ).run();
          db.prepare("DELETE FROM rooms WHERE id != 'room_admin_100'").run();
          db.prepare(
            `UPDATE rooms
             SET title = 'AuraParty Official Lounge',
                 theme_id = 'theme_aura_palace',
                 category = 'popular',
                 announcement = 'Welcome to AuraParty v2.0! Video Live, 1v1 PK Battles & 72 Animated Gifts!',
                 member_count = 1,
                 heat_score = 0,
                 peak_visitors = 1,
                 room_level = 5
             WHERE id = 'room_admin_100'`
          ).run();

          db.prepare("DELETE FROM agencies WHERE id != 'agency_7150'").run();
          db.prepare("DELETE FROM agency_members WHERE agency_id != 'agency_7150'").run();
          if (adminKeepRow?.id) {
            db.prepare('DELETE FROM agency_members WHERE agency_id = ? AND user_id != ?').run('agency_7150', adminKeepRow.id);
            db.prepare(
              `UPDATE agencies
               SET name = 'Aura Official Agency',
                   owner_id = ?,
                   bio = 'Official AuraParty Creator Agency — Code: 7150 (₹800 per 1L Diamonds)',
                   member_count = 1,
                   total_points = 0,
                   monthly_diamonds = 0
               WHERE id = 'agency_7150'`
            ).run(adminKeepRow.id);
          }

          if (keepIds.length) {
            db.prepare(`DELETE FROM user_inventory WHERE user_id NOT IN (${keepPlaceholders})`).run(...keepIds);
            db.prepare(`DELETE FROM user_badges WHERE user_id NOT IN (${keepPlaceholders})`).run(...keepIds);
            db.prepare(`DELETE FROM users WHERE id NOT IN (${keepPlaceholders})`).run(...keepIds);
          }

          db.prepare(
            `UPDATE users
             SET family_id = '',
                 host_points = 0,
                 active_minutes = 0,
                 total_wagered = 0,
                 charm_score = 0,
                 checkin_streak = 0,
                 last_checkin_date = '',
                 agency_id = CASE WHEN role = 'super_admin' OR uid = '100' THEN 'agency_7150' ELSE '' END`
          ).run();

          // Upgrade any legacy item/badge IDs on remaining preserved accounts
          const idRenames = [
            ['yari_svip_9', 'aura_vip_9'],
            ['yari_royal_crown', 'aura_royal_crown'],
            ['yari_cp_eternal', 'aura_cp_eternal'],
            ['yari_card_black_gold', 'aura_card_black_gold'],
            ['yari_card_blue_tassels', 'aura_card_blue_tassels'],
            ['yari_card_green_tassels', 'aura_card_green_tassels'],
            ['yari_card_orange_tassels', 'aura_card_orange_tassels'],
            ['yari_card_pink_tassels', 'aura_card_pink_tassels'],
            ['yari_card_purple_tassels', 'aura_card_purple_tassels'],
            ['yari_card_lucky_tassels', 'aura_card_lucky_tassels'],
            ['theme_yari_palace', 'theme_aura_palace'],
            ['yari_rank_gold', 'aura_rank_gold'],
            ['yari_rank_silver', 'aura_rank_silver'],
            ['yari_rank_bronze', 'aura_rank_bronze'],
            ['yari_family_gold', 'aura_family_gold'],
            ['yari_family_azure', 'aura_family_azure'],
            ['yari_family_emerald', 'aura_family_emerald'],
            ['yari_cp_left', 'aura_cp_left'],
            ['yari_cp_right', 'aura_cp_right'],
            ['yari_imperial_0', 'aura_imperial_0'],
            ['frame_masti_angel_wings', 'frame_aura_angel_wings'],
            ['frame_masti_flame_crown', 'frame_aura_flame_crown'],
            ['frame_masti_sapphire_wings', 'frame_aura_sapphire_wings'],
          ];
          for (const [oldId, newId] of idRenames) {
            db.prepare('UPDATE users SET equipped_badge = ? WHERE equipped_badge = ?').run(newId, oldId);
            db.prepare('UPDATE users SET equipped_frame = ? WHERE equipped_frame = ?').run(newId, oldId);
            db.prepare('UPDATE users SET equipped_chat_card = ? WHERE equipped_chat_card = ?').run(newId, oldId);
            db.prepare('UPDATE users SET equipped_theme = ? WHERE equipped_theme = ?').run(newId, oldId);
            db.prepare('UPDATE OR IGNORE user_inventory SET item_id = ? WHERE item_id = ?').run(newId, oldId);
            db.prepare('DELETE FROM user_inventory WHERE item_id = ?').run(oldId);
            db.prepare('UPDATE OR IGNORE user_badges SET badge_id = ? WHERE badge_id = ?').run(newId, oldId);
            db.prepare('DELETE FROM user_badges WHERE badge_id = ?').run(oldId);
          }

          db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('aura_clean_reset_v200', '1')").run();
          db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('ai_cast_disabled', '1')").run();
        });
      } finally {
        db.exec('PRAGMA foreign_keys = ON;');
      }
    }
  }
}

export function syncUserVipAndFrames(db, userId, addedVipPoints = 0, minTargetLevel = 0, now = new Date().toISOString()) {
  const row = db
    .prepare('SELECT vip_level, vip_points, equipped_frame, equipped_enter_effect FROM users WHERE id = ?')
    .get(userId);
  if (!row) return { vipLevel: 0, vipPoints: 0 };
  const oldVip = Number(row.vip_level || 0);
  const nextPoints = Math.max(0, Number(row.vip_points || 0) + Math.max(0, Math.floor(Number(addedVipPoints || 0))));
  const levelByPoints = computeVipLevelFromPoints(nextPoints);
  const nextVip = Math.max(oldVip, levelByPoints, minTargetLevel);
  db.prepare('UPDATE users SET vip_level = ?, vip_points = ? WHERE id = ?').run(nextVip, nextPoints, userId);

  const farExpiry = new Date(Date.now() + 3650 * 86400000).toISOString();
  const upsertVipItem = (itemId, category) => {
    if (!itemId) return;
    const existingInv = db
      .prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?')
      .get(userId, itemId);
    if (existingInv) {
      db.prepare('UPDATE user_inventory SET expires_at = ? WHERE id = ?').run(farExpiry, existingInv.id);
    } else {
      db.prepare(
        `INSERT INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(`inv_vip_${crypto.randomUUID().slice(0, 8)}`, userId, itemId, category, farExpiry, now);
    }
  };
  for (const t of VIP_TIERS) {
    if (nextVip >= t.level) {
      upsertVipItem(t.frameId, 'frames');
      upsertVipItem(t.enterEffectId, 'enter_effect');
    }
  }
  if (nextVip > oldVip) {
    const newTier = VIP_TIERS.find((t) => t.level === nextVip);
    if (newTier) {
      const curFrame = String(row.equipped_frame || '');
      const curEnter = String(row.equipped_enter_effect || '');
      if (!curFrame || curFrame.startsWith('vip_frame_')) {
        db.prepare('UPDATE users SET equipped_frame = ? WHERE id = ?').run(newTier.frameId, userId);
      }
      if (!curEnter || curEnter.startsWith('vip_enter_')) {
        db.prepare('UPDATE users SET equipped_enter_effect = ? WHERE id = ?').run(newTier.enterEffectId, userId);
      }
    }
  }
  return { vipLevel: nextVip, vipPoints: nextPoints };
}

export function recomputeRoomLevel(db, roomId) {
  const r = db
    .prepare(
      `SELECT r.heat_score, r.peak_visitors, r.room_level, u.role AS host_role
       FROM rooms r LEFT JOIN users u ON u.id = r.host_id WHERE r.id = ?`
    )
    .get(roomId);
  if (!r) return 1;
  if (r.host_role === 'super_admin') {
    if (Number(r.room_level || 1) < 5) {
      db.prepare('UPDATE rooms SET room_level = 5 WHERE id = ?').run(roomId);
    }
    return 5;
  }
  const computed = computeRoomLevelFromStats(r.heat_score, r.peak_visitors);
  const nextLevel = Math.max(Number(r.room_level || 1), computed);
  if (nextLevel !== Number(r.room_level || 1)) {
    db.prepare('UPDATE rooms SET room_level = ? WHERE id = ?').run(nextLevel, roomId);
  }
  return nextLevel;
}

export function getUserBadges(db, userId) {
  return db
    .prepare('SELECT badge_id, granted_by, note, created_at FROM user_badges WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);
}

/**
 * Applies XP, staggered user_level, VIP progression, total_wagered tracking, and auto Gamer Badges.
 */
export function applyUserProgression(db, userId, { addedXp = 0, wageredCoins = 0, now = new Date().toISOString() } = {}) {
  const row = db.prepare('SELECT xp, total_wagered, vip_level FROM users WHERE id = ?').get(userId);
  if (!row) return null;

  const nextXp = Number(row.xp || 0) + Math.max(0, Math.floor(Number(addedXp || 0)));
  const nextLevel = calculateLevelFromXp(nextXp);
  const nextWagered = Number(row.total_wagered || 0) + Math.max(0, Math.floor(Number(wageredCoins || 0)));
  const nextVip = Number(row.vip_level || 0);

  db.prepare(
    'UPDATE users SET xp = ?, user_level = ?, total_wagered = ?, vip_level = ? WHERE id = ?'
  ).run(nextXp, nextLevel, nextWagered, nextVip, userId);

  const unlockedBadges = [];
  for (const b of BADGE_CATALOG) {
    if (b.autoGamer && nextWagered >= (b.minWagered || 0)) {
      const exists = db
        .prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?')
        .get(userId, b.id);
      if (!exists) {
        db.prepare(
          `INSERT INTO user_badges (id, user_id, badge_id, granted_by, note, created_at)
           VALUES (?, ?, ?, 'system', ?, ?)`
        ).run(`ub_${crypto.randomUUID()}`, userId, b.id, `Gamer Milestone: ${b.minWagered}+ Coins played`, now);
        db.prepare(
          `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
           VALUES (?, ?, ?, ?, 'badge_reward', 'badges', ?, 0, ?)`
        ).run(
          `ntc_${crypto.randomUUID()}`,
          userId,
          `🎮 Gamer Badge Unlocked: ${b.name}!`,
          b.desc,
          JSON.stringify({ badgeId: b.id }),
          now
        );
        unlockedBadges.push(b);
      }
    }
  }

  return { xp: nextXp, userLevel: nextLevel, vipLevel: nextVip, totalWagered: nextWagered, unlockedBadges };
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
    FUN: 'fun_coins',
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

/**
 * Credits XP to a Family and recomputes its level & member capacity cap (50 -> 75 -> 100 -> 150 -> 200 -> 300).
 */
export function applyFamilyXp(db, familyId, contributorUserId, addedXp = 0) {
  if (!familyId || addedXp <= 0) return null;
  const fam = db.prepare('SELECT id, xp, level, max_members FROM families WHERE id = ?').get(familyId);
  if (!fam) return null;
  const nextXp = Math.max(0, Number(fam.xp || 0) + Math.floor(addedXp));
  const tier = computeFamilyTier(nextXp);
  db.prepare('UPDATE families SET xp = ?, level = ?, max_members = ? WHERE id = ?').run(
    nextXp,
    tier.level,
    tier.maxMembers,
    familyId
  );
  if (contributorUserId) {
    db.prepare(
      'UPDATE family_members SET xp_contributed = xp_contributed + ? WHERE family_id = ? AND user_id = ?'
    ).run(Math.floor(addedXp), familyId, contributorUserId);
  }
  return {
    familyId,
    xp: nextXp,
    level: tier.level,
    maxMembers: tier.maxMembers,
    leveledUp: tier.level > Number(fam.level || 1),
  };
}

function seedInitialData(db) {
  try {
    const hsCols = new Set(db.prepare('PRAGMA table_info(host_sessions)').all().map((c) => c.name));
    if (!hsCols.has('ended_at')) {
      db.exec("ALTER TABLE host_sessions ADD COLUMN ended_at TEXT DEFAULT ''");
    }
  } catch {
    // ignore if table absent
  }
  // Real-DB-only mode: zero dummy hosts, zero dummy rooms, zero fake posts.
  const noticeCount = db.prepare('SELECT COUNT(*) AS cnt FROM notices').get().cnt;
  if (noticeCount > 0) return;

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
     VALUES (?, NULL, ?, ?, 'notice', 'wallet', '{}', 0, ?)`
  ).run(
    'ntc_safety_1',
    'Official Welcome Bonus & Coin Merchants',
    `Every new member starts with ${(ECONOMY.WELCOME_FREE_COINS || 1000000).toLocaleString()} Free Real Coins! Recharge anytime from Official Merchants at ₹100 = 4,000,000 Real Coins to unlock Gifts, Games & VIP 1–10 tiers!`,
    now
  );
  db.prepare(
    `INSERT INTO notices (id, user_id, title, body, category, action_route, meta_json, is_read, created_at)
     VALUES (?, NULL, ?, ?, 'game_reward', 'games', '{}', 0, ?)`
  ).run(
    'ntc_games_launch',
    '🎮 Game Center Open: 11+ Arcade & Social Games!',
    `Play with your Free Welcome Coins or claim ${(ECONOMY.FUN_BONUS_COINS || 10000000).toLocaleString()} Fun Coins for practice rounds — stakes start from 30,000 Coins across Greedy Cat, Ludo, Carrom & more!`,
    now
  );
}

export function startHostSession(db, { userId, roomId, roomMode = 'audio' } = {}) {
  try {
    if (!userId || !roomId || db.isOpen === false) return null;
    const roomType = roomMode === 'video_live' || roomMode === 'video_pk' ? 'LIVE Room' : 'Party Room';
    const existing = db
      .prepare("SELECT id FROM host_sessions WHERE user_id = ? AND room_id = ? AND COALESCE(ended_at, '') = '' LIMIT 1")
      .get(userId, roomId);
    if (existing) return existing.id;
    const id = `hs_${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO host_sessions (id, user_id, room_id, room_type, duration_mins, xcoins_earned, created_at, ended_at)
       VALUES (?, ?, ?, ?, 1, 0, ?, '')`
    ).run(id, userId, roomId, roomType, new Date().toISOString());
    return id;
  } catch {
    return null;
  }
}

export function finishHostSession(db, { userId, roomId } = {}) {
  try {
    if (!userId || !roomId || db.isOpen === false) return;
    const open = db
      .prepare("SELECT id, created_at FROM host_sessions WHERE user_id = ? AND room_id = ? AND COALESCE(ended_at, '') = '' ORDER BY created_at DESC LIMIT 1")
      .get(userId, roomId);
    if (!open) return;
    const now = new Date().toISOString();
    const mins = Math.max(1, Math.round((Date.now() - (Date.parse(open.created_at) || Date.now())) / 60000));
    db.prepare('UPDATE host_sessions SET duration_mins = ?, ended_at = ? WHERE id = ?').run(mins, now, open.id);
  } catch {
    // ignore teardown errors
  }
}

export function creditHostSessionEarned(db, { userId, roomId, diamonds = 0, roomMode = 'audio' } = {}) {
  try {
    if (!userId || !roomId || !diamonds || db.isOpen === false) return;
    const open = db
      .prepare("SELECT id FROM host_sessions WHERE user_id = ? AND room_id = ? AND COALESCE(ended_at, '') = '' ORDER BY created_at DESC LIMIT 1")
      .get(userId, roomId);
    if (open) {
      db.prepare('UPDATE host_sessions SET xcoins_earned = xcoins_earned + ? WHERE id = ?').run(Math.floor(diamonds), open.id);
    } else {
      const roomType = roomMode === 'video_live' || roomMode === 'video_pk' ? 'LIVE Room' : 'Party Room';
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO host_sessions (id, user_id, room_id, room_type, duration_mins, xcoins_earned, created_at, ended_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, '')`
      ).run(`hs_${crypto.randomUUID()}`, userId, roomId, roomType, Math.floor(diamonds), now);
    }
  } catch {
    // ignore errors
  }
}

function ensureAgencyAndRocketSeed(_db) {
  // Handled cleanly inside ensureRoleColumnAndAdmin with real owners only.
}

/**
 * Returns top Room Supporter / Gifter podium entries (1..limit) for Aura Top-3 Podium UI.
 */
export function queryRoomTopGifters(db, roomId, limit = 3) {
  if (!roomId) return [];
  return db
    .prepare(
      `SELECT u.id AS userId,
              COALESCE(NULLIF(u.custom_uid, ''), u.uid) AS uid,
              u.name,
              u.avatar_url AS avatarUrl,
              u.vip_level AS vipLevel,
              u.user_level AS userLevel,
              u.equipped_frame AS equippedFrame,
              SUM(gh.total_coins) AS totalCoins
       FROM gift_history gh
       JOIN users u ON u.id = gh.sender_id
       WHERE gh.room_id = ?
       GROUP BY gh.sender_id
       ORDER BY totalCoins DESC
       LIMIT ?`
    )
    .all(roomId, Math.max(1, Math.min(10, Number(limit) || 3)));
}
