import crypto from 'node:crypto';
import { calculateLevelFromXp, GIFT_CATALOG } from './config.mjs';
import { hashPassword } from './auth.mjs';
import { runInTransaction } from './db.mjs';

export const AI_CAST_PERSONAS = [
  {
    id: 'ai_bot_aarav',
    uid: '8801001',
    name: 'Aarav Verma',
    gender: 'male',
    age: 24,
    bio: 'Late Night Voice Host & Shayari King 🎙️🔥 Always active in Royal Vibes!',
    avatarUrl: '/assets/avatars/avatar_ai_host.jpg',
    coverUrl: '/assets/art/cover_cosmic_aurora.jpg',
    vipLevel: 4,
    userLevel: 8,
    xp: 2200,
    equippedFrame: 'vip_frame_4',
    equippedEnter: 'vip_enter_4',
    equippedBubble: 'bubble_royal_gold',
    equippedMicWave: 'mic_hex_neon',
    preferredRoomId: 'room_ai_vibes',
  },
  {
    id: 'ai_bot_diya',
    uid: '8801002',
    name: 'Diya Kapoor',
    gender: 'female',
    age: 22,
    bio: 'Queen of Music Parties & Ludo Adda 👑🎶 Drop a Hi!',
    avatarUrl: '/assets/avatars/avatar_empress.jpg',
    coverUrl: '/assets/art/cover_rose_villa.jpg',
    vipLevel: 5,
    userLevel: 9,
    xp: 3100,
    equippedFrame: 'vip_frame_5',
    equippedEnter: 'vip_enter_5',
    equippedBubble: 'bubble_love_heart',
    equippedMicWave: 'mic_ss_violet',
    preferredRoomId: 'room_ai_music',
  },
  {
    id: 'ai_bot_kabir',
    uid: '8801003',
    name: 'Kabir Singh',
    gender: 'male',
    age: 26,
    bio: 'Carrom Striker & Greedy Cat 15x Hunter 🎲🏎️ Challenge me!',
    avatarUrl: '/assets/avatars/avatar_cyber_dj.jpg',
    coverUrl: '/assets/art/cover_cyber_rooftop.jpg',
    vipLevel: 3,
    userLevel: 6,
    xp: 1450,
    equippedFrame: 'vip_frame_3',
    equippedEnter: 'vip_enter_3',
    equippedBubble: 'bubble_hayi_cyan',
    equippedMicWave: 'mic_cyan_arc',
    preferredRoomId: 'room_ai_gaming',
  },
  {
    id: 'ai_bot_rohan',
    uid: '8801004',
    name: 'Rohan Sharma',
    gender: 'male',
    age: 25,
    bio: 'DJ Beats, Crash 10x & Chill Voice Lounge 🎧✨',
    avatarUrl: '/assets/avatars/avatar_prince.jpg',
    coverUrl: '/assets/art/cover_emerald_penthouse.jpg',
    vipLevel: 2,
    userLevel: 5,
    xp: 980,
    equippedFrame: 'vip_frame_2',
    equippedEnter: 'vip_enter_2',
    equippedBubble: 'bubble_emerald_vip',
    equippedMicWave: 'mic_hex_neon',
    preferredRoomId: 'room_ai_vibes',
  },
  {
    id: 'ai_bot_vikram',
    uid: '8801005',
    name: 'Vikram Rathore',
    gender: 'male',
    age: 27,
    bio: 'Overlord Arena Host • Teen Patti & Slots Pro ⚔️🪙',
    avatarUrl: '/assets/avatars/avatar_overlord.jpg',
    coverUrl: '/assets/art/cover_cosmic_aurora.jpg',
    vipLevel: 6,
    userLevel: 10,
    xp: 4200,
    equippedFrame: 'vip_frame_6',
    equippedEnter: 'vip_enter_6',
    equippedBubble: 'bubble_royal_gold',
    equippedMicWave: 'mic_ss_violet',
    preferredRoomId: 'room_ai_gaming',
  },
  {
    id: 'ai_bot_arjun',
    uid: '8801006',
    name: 'Arjun Malhotra',
    gender: 'male',
    age: 23,
    bio: 'VIP Hypercar Collector & Party Host 🏎️💛 Come vibe with us!',
    avatarUrl: '/assets/avatars/avatar_ai_star.jpg',
    coverUrl: '/assets/art/cover_emerald_penthouse.jpg',
    vipLevel: 4,
    userLevel: 7,
    xp: 1850,
    equippedFrame: 'frame_royal_wings',
    equippedEnter: 'enter_hypercar',
    equippedBubble: 'bubble_emerald_vip',
    equippedMicWave: 'mic_cyan_arc',
    preferredRoomId: 'room_ai_music',
  },
];

const AI_ROOMS_BLUEPRINT = [
  {
    id: 'room_ai_vibes',
    roomCode: '771001',
    title: 'Midnight Royal Vibes 🎙️',
    hostId: 'ai_bot_aarav',
    themeId: 'theme_imperial_damask',
    logoUrl: '/assets/art/cover_cosmic_aurora.jpg',
    announcement: 'Welcome to Midnight Royal Vibes! Tap an open mic seat to chat, play games & chill.',
    heatScore: 2650,
    seatBots: ['ai_bot_aarav', 'ai_bot_rohan', 'ai_bot_diya'],
  },
  {
    id: 'room_ai_gaming',
    roomCode: '771002',
    title: 'Ludo & Greedy Cat Adda 🎲',
    hostId: 'ai_bot_kabir',
    themeId: 'emerald_palace',
    logoUrl: '/assets/art/cover_cyber_rooftop.jpg',
    announcement: 'Full Coin masti! Greedy Cat, Carrom, Ludo & Teen Patti challengers welcome!',
    heatScore: 2150,
    seatBots: ['ai_bot_kabir', 'ai_bot_vikram', 'ai_bot_arjun'],
  },
  {
    id: 'room_ai_music',
    roomCode: '771003',
    title: 'Dil Se Shayari & Music ✨',
    hostId: 'ai_bot_diya',
    themeId: 'theme_treasure_violet',
    logoUrl: '/assets/art/cover_rose_villa.jpg',
    announcement: 'Soft music, shayari, aur full friendly baatcheet — Sabka swagat hai!',
    heatScore: 1920,
    seatBots: ['ai_bot_diya', 'ai_bot_arjun', 'ai_bot_aarav'],
  },
];

const AI_BANTER_THREADS = [
  [
    { role: 0, text: 'Arey waah, aaj room me vibe ekdum royal lag rahi hai 🔥 Sab kaise ho?' },
    { role: 1, text: 'Ekdum mast bhai! Abhi Greedy Cat me ek round jeeta — mazaa aa gaya 😂🪙' },
    { role: 2, text: 'Mujhe bhi Carrom ya Ludo me challenge karo koi, 500 Coins ki match lagate hain!' },
  ],
  [
    { role: 0, text: 'Naye dosto ka dil se swagat hai! Agar mic pe aana ho toh upar khali seat pe tap karo 🎙️' },
    { role: 1, text: 'Haan bilkul, aur neeche chat me bhi batao kaunsi game pasand hai tumhe — Ludo ya Teen Patti?' },
  ],
  [
    { role: 0, text: 'Yaar yeh VIP Hypercar ki entry VFX kitni crazy dikhti hai room me 🏎️💨' },
    { role: 1, text: 'Sach me! Aur 24h Events me bhi top rankers ko free frame aur car mil rahi hai!' },
    { role: 2, text: 'Chalo aaj milke room ki heat aur charm badhate hain ✨👑' },
  ],
  [
    { role: 0, text: 'Koi gaana sunao ya shayari ho jaye aaj ki mehfil me? 🎶💫' },
    { role: 1, text: 'Arz kiya hai: Chamakte sitaare aur pyaare dost, AuraParty pe har shaam ho khaas ✨🥂' },
  ],
  [
    { role: 0, text: 'Bhaiyon aaj mera Coin balance 10,000 se badhkar aage ja raha hai games khel ke 💪🪙' },
    { role: 1, text: 'Nice!! Luck tera full chal raha hai aaj, chalo agla Slot Frenzy ya Crash round try karte hain 🚀' },
  ],
];

const AI_SOLO_GAMES = [
  { id: 'greedy_cat', name: 'Greedy Cat', maxMult: 15 },
  { id: 'slot_frenzy', name: 'Slot Frenzy', maxMult: 8 },
  { id: 'lion_tiger', name: 'Lion vs Tiger', maxMult: 4 },
  { id: 'crash', name: 'Space Crash', maxMult: 5 },
  { id: 'chicken_cross', name: 'Chicken Cross', maxMult: 5 },
  { id: 'teen_patti', name: 'Teen Patti', maxMult: 4 },
];

const AI_DEMO_GIFTS = ['gift_rose', 'gift_crown', 'gift_palace'];

/**
 * Autonomous AI Demo Cast Engine for Live Demo Testing & Ad Video Recording:
 * - Seeds AI personas with 10,000 starting Coins & AI-hosted party rooms
 * - Drives multi-turn AI conversations, live speaking mic waves, contextual human replies,
 *   isolated Coin gameplay earnings (profile-only), and AI-to-AI visual gifts.
 * - Strictly excludes AI activity from platform_ledger, agencies, events & global rankings.
 */
export function createAiCastEngine({ db, broadcastToRoom }) {
  let running = false;
  let tickTimer = null;
  let tickCount = 0;
  let scriptIndex = 0;
  const speakingTimers = new Set();
  const humanReplyCooldown = new Map();
  const sharedPassHash = hashPassword(`AuraBotDemo_${crypto.randomUUID()}`);

  function getBotRoomVisitors(roomId) {
    if (!running) return [];
    const seatedBots = db
      .prepare(
        `SELECT u.id, u.uid, u.role, u.name, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_badge, u.gender
         FROM room_seats rs
         JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? AND COALESCE(u.is_bot, 0) = 1
         ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    return seatedBots;
  }

  function fetchRoomSeats(roomId) {
    return db
      .prepare(
        `SELECT rs.seat_number, rs.user_id, rs.charm_in_room, rs.is_muted, rs.is_locked,
                u.name, u.uid, u.role, u.avatar_url, u.vip_level, u.user_level,
                u.equipped_frame, u.equipped_mic_wave, u.equipped_badge
         FROM room_seats rs
         LEFT JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ?
         ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
  }

  function emitBotLine(roomId, bot, text) {
    if (!running || !bot || !text) return;
    const msgId = `aimsg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const meta = JSON.stringify({
      chatBubble: bot.equipped_chat_bubble || '',
      frame: bot.equipped_frame || '',
      userLevel: bot.user_level || 5,
      isBot: true,
    });
    db.prepare(
      `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
       VALUES (?, ?, ?, 'chat', ?, ?, ?)`
    ).run(msgId, roomId, bot.id, text, meta, now);

    broadcastToRoom?.(roomId, {
      type: 'rtc_speaking',
      roomId,
      userId: bot.id,
      isSpeaking: true,
    });
    broadcastToRoom?.(roomId, {
      type: 'chat_message',
      roomId,
      message: {
        id: msgId,
        room_id: roomId,
        user_id: bot.id,
        sender_name: bot.name,
        sender_avatar: bot.avatar_url,
        sender_vip: bot.vip_level || 0,
        sender_role: bot.role || 'user',
        sender_level: bot.user_level || 5,
        sender_badge: bot.equipped_badge || '',
        meta_json: meta,
        type: 'chat',
        content: text,
        created_at: now,
      },
    });
    broadcastToRoom?.(roomId, {
      type: 'ai_voice_line',
      roomId,
      userId: bot.id,
      userName: bot.name,
      gender: bot.gender || 'male',
      text,
    });

    const stopSpeakTimer = setTimeout(() => {
      speakingTimers.delete(stopSpeakTimer);
      try {
        if (db.isOpen !== false) {
          broadcastToRoom?.(roomId, {
            type: 'rtc_speaking',
            roomId,
            userId: bot.id,
            isSpeaking: false,
          });
        }
      } catch {
        // ignore shutdown
      }
    }, 2600);
    stopSpeakTimer.unref?.();
    speakingTimers.add(stopSpeakTimer);
  }

  function ensureBotsAndRoomsSeeded({ resetBalances = false } = {}) {
    const now = new Date().toISOString();
    const farExpiry = new Date(Date.now() + 365 * 86400000).toISOString();

    runInTransaction(db, () => {
      for (const p of AI_CAST_PERSONAS) {
        const existing = db.prepare('SELECT id, coin_balance FROM users WHERE id = ?').get(p.id);
        if (!existing) {
          db.prepare(
            `INSERT INTO users (
               id, uid, role, is_bot, name, email, phone, password_hash, avatar_url, cover_url,
               country_code, gender, age, bio, coin_balance, diamond_balance, gem_balance,
               charm_score, vip_level, user_level, xp, kyc_status, invite_code,
               equipped_frame, equipped_enter_effect, equipped_chat_bubble, equipped_mic_wave, created_at
             ) VALUES (?, ?, 'user', 1, ?, ?, ?, ?, ?, ?, 'IN', ?, ?, ?, 10000, 0, 0, 0, ?, ?, ?, 'unverified', ?, ?, ?, ?, ?, ?)`
          ).run(
            p.id,
            p.uid,
            p.name,
            `${p.id}@demo.auraparty.local`,
            `+9199${p.uid.slice(-8)}`,
            sharedPassHash,
            p.avatarUrl,
            p.coverUrl,
            p.gender,
            p.age,
            p.bio,
            p.vipLevel,
            p.userLevel,
            p.xp,
            `AI${p.uid.slice(-5)}`,
            p.equippedFrame,
            p.equippedEnter,
            p.equippedBubble,
            p.equippedMicWave,
            now
          );
        } else if (resetBalances) {
          db.prepare('UPDATE users SET coin_balance = 10000, diamond_balance = 0, charm_score = 0 WHERE id = ?').run(
            p.id
          );
        }

        const ensureInv = (itemId, cat) => {
          if (!itemId) return;
          db.prepare(
            `INSERT OR IGNORE INTO user_inventory (id, user_id, item_id, category, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(`inv_${p.id}_${itemId}`, p.id, itemId, cat, farExpiry, now);
        };
        ensureInv(p.equippedFrame, 'frames');
        ensureInv(p.equippedEnter, 'enter_effect');
        ensureInv(p.equippedBubble, 'chat_bubble');
        ensureInv(p.equippedMicWave, 'mic_voice');
      }

      for (const rSpec of AI_ROOMS_BLUEPRINT) {
        const roomRow = db.prepare('SELECT id FROM rooms WHERE id = ?').get(rSpec.id);
        if (!roomRow) {
          db.prepare(
            `INSERT INTO rooms (
               id, room_code, title, host_id, theme_id, logo_url, rules, category, announcement,
               member_count, heat_score, peak_visitors, room_level, is_featured, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'popular', ?, ?, ?, ?, 2, 1, ?)`
          ).run(
            rSpec.id,
            rSpec.roomCode,
            rSpec.title,
            rSpec.hostId,
            rSpec.themeId,
            rSpec.logoUrl,
            '1. Respect everyone. 2. Tap any open mic seat to join the voice party. 3. Have fun!',
            rSpec.announcement,
            rSpec.seatBots.length,
            rSpec.heatScore,
            Math.max(4, rSpec.seatBots.length + 1),
            now
          );
          for (let s = 1; s <= 8; s++) {
            const seatUser = s <= rSpec.seatBots.length ? rSpec.seatBots[s - 1] : null;
            db.prepare(
              `INSERT OR IGNORE INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted, is_locked)
               VALUES (?, ?, ?, 0, 0, 0)`
            ).run(rSpec.id, s, seatUser);
          }
          db.prepare(
            `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
             VALUES (?, ?, ?, 'system', ?, '{}', ?)`
          ).run(`msg_init_${rSpec.id}`, rSpec.id, rSpec.hostId, rSpec.announcement, now);
        } else {
          // Re-seat initial bots gently into empty slots if stage looks empty
          const occupied = db
            .prepare('SELECT COUNT(*) AS cnt FROM room_seats WHERE room_id = ? AND user_id IS NOT NULL')
            .get(rSpec.id).cnt;
          if (occupied === 0) {
            for (let idx = 0; idx < rSpec.seatBots.length; idx++) {
              db.prepare('UPDATE room_seats SET user_id = ? WHERE room_id = ? AND seat_number = ? AND user_id IS NULL').run(
                rSpec.seatBots[idx],
                rSpec.id,
                idx + 1
              );
            }
          }
        }
      }
    });
  }

  function spawnAdditionalAiRoom(customTitle) {
    const hostBot = AI_CAST_PERSONAS[crypto.randomInt(0, AI_CAST_PERSONAS.length)];
    const partnerBot = AI_CAST_PERSONAS.find((b) => b.id !== hostBot.id) || AI_CAST_PERSONAS[0];
    const roomId = `room_ai_dyn_${crypto.randomUUID().slice(0, 8)}`;
    const roomCode = String(772000 + crypto.randomInt(100, 999));
    const title =
      customTitle ||
      ['Sufi Night & Chai Lounge ☕', 'VIP Hypercar Adda 🏎️', 'Desi Comedy & Shayari Club 🎭'][
        crypto.randomInt(0, 3)
      ];
    const now = new Date().toISOString();

    runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO rooms (
           id, room_code, title, host_id, theme_id, logo_url, rules, category, announcement,
           member_count, heat_score, peak_visitors, room_level, is_featured, created_at
         ) VALUES (?, ?, ?, ?, 'theme_royal_empress', ?, ?, 'new', ?, 2, 650, 2, 1, 1, ?)`
      ).run(
        roomId,
        roomCode,
        title,
        hostBot.id,
        hostBot.coverUrl,
        '1. Friendly party room. 2. Tap an open seat to talk. 3. Enjoy!',
        `${hostBot.name} opened ${title}! Come say hi!`,
        now
      );
      for (let s = 1; s <= 8; s++) {
        const uid = s === 1 ? hostBot.id : s === 2 ? partnerBot.id : null;
        db.prepare(
          'INSERT INTO room_seats (room_id, seat_number, user_id, charm_in_room, is_muted, is_locked) VALUES (?, ?, ?, 0, 0, 0)'
        ).run(roomId, s, uid);
      }
      db.prepare(
        `INSERT INTO room_messages (id, room_id, user_id, type, content, meta_json, created_at)
         VALUES (?, ?, ?, 'system', ?, '{}', ?)`
      ).run(`msg_dyn_${roomId}`, roomId, hostBot.id, `${hostBot.name} created this live party room!`, now);
    });
    return roomId;
  }

  function playBotGameRound() {
    const bot = AI_CAST_PERSONAS[crypto.randomInt(0, AI_CAST_PERSONAS.length)];
    const botRow = db.prepare('SELECT * FROM users WHERE id = ? AND is_bot = 1').get(bot.id);
    if (!botRow) return null;

    // Auto top-up demo play chips only on bot profile (zero impact on real ledgers)
    if (Number(botRow.coin_balance || 0) < 1200) {
      db.prepare('UPDATE users SET coin_balance = 10000 WHERE id = ?').run(bot.id);
      botRow.coin_balance = 10000;
    }

    const stake = [200, 500, 1000][crypto.randomInt(0, 3)];
    if (botRow.coin_balance < stake) return null;

    const game = AI_SOLO_GAMES[crypto.randomInt(0, AI_SOLO_GAMES.length)];
    const roll = crypto.randomInt(0, 100);
    // ~54% win probability in demo showcases so bots realistically earn & fluctuate around 10K+ Coins
    const mult = roll < 20 ? game.maxMult : roll < 54 ? 2 : 0;
    const payout = stake * mult;
    const netDelta = payout - stake;
    const nextCoins = Math.max(0, Number(botRow.coin_balance) + netDelta);
    const addedXp = Math.max(10, Math.floor(stake / 20));
    const nextXp = Number(botRow.xp || 0) + addedXp;
    const nextLevel = calculateLevelFromXp(nextXp);

    // Update STRICTLY the bot's own profile row (never platform_ledger, never eventsEngine, never rankings)
    db.prepare(
      `UPDATE users
       SET coin_balance = ?, xp = ?, user_level = ?, total_wagered = COALESCE(total_wagered, 0) + ?
       WHERE id = ? AND is_bot = 1`
    ).run(nextCoins, nextXp, nextLevel, stake, bot.id);

    const activeSeat = db
      .prepare('SELECT room_id FROM room_seats WHERE user_id = ? LIMIT 1')
      .get(bot.id);

    if (activeSeat && payout > stake) {
      const updatedBot = db.prepare('SELECT * FROM users WHERE id = ?').get(bot.id);
      emitBotLine(
        activeSeat.room_id,
        updatedBot,
        `Boom! Abhi ${game.name} me ${mult}x maar ke +${payout.toLocaleString()} Coins jeete 🪙🔥 (Mera balance: ${nextCoins.toLocaleString()} Coins)`
      );
    }

    return { botId: bot.id, game: game.id, stake, payout, coinBalance: nextCoins };
  }

  function performBotToBotGift(roomId) {
    const seatedBots = db
      .prepare(
        `SELECT u.*
         FROM room_seats rs
         JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? AND u.is_bot = 1
         ORDER BY rs.seat_number ASC`
      )
      .all(roomId);
    if (seatedBots.length < 2) return null;

    const sender = seatedBots.find((b) => Number(b.coin_balance || 0) >= 10000) || seatedBots[0];
    const recipient = seatedBots.find((b) => b.id !== sender.id);
    if (!sender || !recipient || Number(sender.coin_balance || 0) < 10000) return null;

    const affordableGifts = AI_DEMO_GIFTS
      .map((id) => GIFT_CATALOG.find((g) => g.id === id))
      .filter((g) => g && sender.coin_balance >= g.coinCost);
    const gift =
      affordableGifts.length > 0
        ? affordableGifts[crypto.randomInt(0, affordableGifts.length)]
        : GIFT_CATALOG.find((g) => g.id === 'gift_heart') || GIFT_CATALOG[0];
    if (!gift || sender.coin_balance < gift.coinCost) return null;

    const totalCoins = gift.coinCost;
    const demoDiamonds = Math.floor(totalCoins * 0.6);
    const now = new Date().toISOString();
    const refId = `aigift_${crypto.randomUUID().slice(0, 10)}`;

    // Isolated strictly to bot sender & bot recipient profiles (NEVER platform_ledger or agencies!)
    runInTransaction(db, () => {
      db.prepare('UPDATE users SET coin_balance = coin_balance - ?, xp = xp + ? WHERE id = ? AND is_bot = 1').run(
        totalCoins,
        totalCoins,
        sender.id
      );
      db.prepare(
        'UPDATE users SET diamond_balance = diamond_balance + ?, charm_score = charm_score + ? WHERE id = ? AND is_bot = 1'
      ).run(demoDiamonds, totalCoins, recipient.id);
      db.prepare('UPDATE room_seats SET charm_in_room = charm_in_room + ? WHERE room_id = ? AND user_id = ?').run(
        totalCoins,
        roomId,
        recipient.id
      );
      db.prepare(
        `INSERT INTO gift_history (id, room_id, sender_id, recipient_id, gift_id, gift_name, gift_icon, quantity, total_coins, creator_diamonds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(refId, roomId, sender.id, recipient.id, gift.id, gift.name, gift.icon, totalCoins, demoDiamonds, now);
    });

    const updatedSeats = fetchRoomSeats(roomId);
    const giftMsg = {
      id: `msg_${refId}`,
      room_id: roomId,
      user_id: sender.id,
      sender_name: sender.name,
      sender_avatar: sender.avatar_url,
      sender_vip: sender.vip_level || 0,
      sender_role: 'user',
      sender_level: sender.user_level || 5,
      type: 'gift',
      content: `sent 1x ${gift.name} to ${recipient.name}`,
      created_at: now,
    };
    broadcastToRoom?.(roomId, {
      type: 'gift_sent',
      roomId,
      seats: updatedSeats,
      message: giftMsg,
      gift: {
        id: gift.id,
        name: gift.name,
        icon: gift.icon,
        quantity: 1,
        totalCoins,
        creatorDiamonds: demoDiamonds,
        senderId: sender.id,
        senderName: sender.name,
        senderAvatar: sender.avatar_url,
        senderLevel: sender.user_level || 5,
        senderVip: sender.vip_level || 0,
        recipientId: recipient.id,
        recipientName: recipient.name,
        recipientAvatar: recipient.avatar_url,
      },
    });
    return { senderId: sender.id, recipientId: recipient.id, giftId: gift.id };
  }

  function moveBotToRoomSeat() {
    const rooms = db
      .prepare(
        `SELECT r.id, r.title
         FROM rooms r JOIN users u ON u.id = r.host_id
         WHERE COALESCE(u.is_bot, 0) = 1
         ORDER BY r.created_at ASC`
      )
      .all();
    if (rooms.length === 0) return;

    const targetRoom = rooms[crypto.randomInt(0, rooms.length)];
    const emptySeat = db
      .prepare(
        'SELECT seat_number FROM room_seats WHERE room_id = ? AND seat_number >= 2 AND seat_number <= 5 AND user_id IS NULL AND is_locked = 0 ORDER BY seat_number ASC LIMIT 1'
      )
      .get(targetRoom.id);
    if (!emptySeat) return;

    const candidate = AI_CAST_PERSONAS.find(
      (b) => !db.prepare('SELECT 1 FROM room_seats WHERE room_id = ? AND user_id = ?').get(targetRoom.id, b.id)
    );
    if (!candidate) return;
    const botRow = db.prepare('SELECT * FROM users WHERE id = ?').get(candidate.id);
    if (!botRow) return;

    // Move bot cleanly from a non-host seat if occupied elsewhere
    const oldRooms = db
      .prepare(
        `SELECT rs.room_id FROM room_seats rs
         JOIN rooms r ON r.id = rs.room_id
         WHERE rs.user_id = ? AND r.host_id != ?`
      )
      .all(botRow.id, botRow.id);
    if (oldRooms.length > 0 && crypto.randomInt(0, 10) < 4) {
      const prevRoomId = oldRooms[0].room_id;
      db.prepare('UPDATE room_seats SET user_id = NULL WHERE room_id = ? AND user_id = ?').run(prevRoomId, botRow.id);
      broadcastToRoom?.(prevRoomId, { type: 'seats_updated', roomId: prevRoomId, seats: fetchRoomSeats(prevRoomId) });
    }

    const alreadyInTarget = db
      .prepare('SELECT 1 FROM room_seats WHERE room_id = ? AND user_id = ?')
      .get(targetRoom.id, botRow.id);
    if (alreadyInTarget) return;

    db.prepare('UPDATE room_seats SET user_id = ? WHERE room_id = ? AND seat_number = ? AND user_id IS NULL').run(
      botRow.id,
      targetRoom.id,
      emptySeat.seat_number
    );

    const updatedSeats = fetchRoomSeats(targetRoom.id);
    broadcastToRoom?.(targetRoom.id, {
      type: 'room_entrance',
      roomId: targetRoom.id,
      userId: botRow.id,
      role: 'user',
      userName: botRow.name,
      userAvatar: botRow.avatar_url,
      equippedFrame: botRow.equipped_frame || '',
      vipLevel: botRow.vip_level || 0,
      userLevel: botRow.user_level || 5,
      enterEffectId: botRow.equipped_enter_effect || 'enter_hypercar',
    });
    broadcastToRoom?.(targetRoom.id, {
      type: 'seats_updated',
      roomId: targetRoom.id,
      seats: updatedSeats,
    });
    emitBotLine(targetRoom.id, botRow, `Hey guys, main bhi aa gaya seat #${emptySeat.seat_number} pe! 🎙️✨`);
  }

  function runAiTick() {
    if (!running || db.isOpen === false) return;
    try {
      tickCount += 1;
      const aiRooms = db
        .prepare(
          `SELECT r.id FROM rooms r
           JOIN users u ON u.id = r.host_id
           WHERE COALESCE(u.is_bot, 0) = 1
           ORDER BY r.heat_score DESC`
        )
        .all();
      if (aiRooms.length === 0) return;

      const roomPick = aiRooms[tickCount % aiRooms.length];
      const seatedBots = db
        .prepare(
          `SELECT u.*
           FROM room_seats rs
           JOIN users u ON u.id = rs.user_id
           WHERE rs.room_id = ? AND COALESCE(u.is_bot, 0) = 1
           ORDER BY rs.seat_number ASC`
        )
        .all(roomPick.id);

      if (seatedBots.length > 0) {
        const thread = AI_BANTER_THREADS[scriptIndex % AI_BANTER_THREADS.length];
        const line = thread[tickCount % thread.length];
        const speaker = seatedBots[(line.role + tickCount) % seatedBots.length];
        emitBotLine(roomPick.id, speaker, line.text);
        if (tickCount % thread.length === 0) {
          scriptIndex += 1;
        }
      }

      if (tickCount % 2 === 0) {
        playBotGameRound();
      }
      if (tickCount % 5 === 0) {
        performBotToBotGift(roomPick.id);
      }
      if (tickCount % 6 === 0) {
        moveBotToRoomSeat();
      }
    } catch {
      // keep autonomous background loop resilient
    }
  }

  function buildSmartConversationalReply(botName, humanName, rawText) {
    const t = String(rawText || '').toLowerCase();
    if (/(hi|hello|hey|hlo|namaste|salam|kesa|kaise|haal)/.test(t)) {
      return `Hey ${humanName}! Swagat hai bhai 🙌 Sab ekdum badhiya hai — upar khali mic seat pe tap karke join karo!`;
    }
    if (/(ludo|carrom|uno|game|greedy|crash|slot|teen patti|khel)/.test(t)) {
      return `${humanName}, Game Center me full masti chal rahi hai! 🎲 Abhi ek Greedy Cat ya Ludo match lagate hain!`;
    }
    if (/(gift|car|rose|coin|diamond|paisa|jeet)/.test(t)) {
      return `Bilkul ${humanName}! 🪙✨ Games khel ke Coins jeet sakte ho aur 24h Events me Free Frame & Hypercar milta hai!`;
    }
    if (/(mic|seat|baith|aana|lock|request)/.test(t)) {
      return `${humanName}, khali seat pe seedha tap karo ya agar locked hai toh Request Seat bhej do — abhi approve kar denge! 🎙️`;
    }
    const cleanSnippet = String(rawText || '').trim().slice(0, 32);
    return `Sahi baat boli ${humanName} ("${cleanSnippet}") 😄🔥 Aaj full party mood me hain sab yahan!`;
  }

  async function generateGeminiReplyOrFallback(bot, humanName, text) {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (apiKey) {
      try {
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 3200);
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `You are ${bot.name}, a warm Indian voice party host inside AuraParty app. Reply naturally in short friendly Hinglish/English (under 18 words, max 1 emoji) to ${humanName} who said: "${String(
                        text || ''
                      ).slice(0, 140)}".`,
                    },
                  ],
                },
              ],
            }),
          }
        );
        clearTimeout(timeout);
        if (resp.ok) {
          const data = await resp.json();
          const candidate = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (candidate) return candidate.slice(0, 180);
        }
      } catch {
        // Fallback smoothly when Gemini API is unavailable or timed out
      }
    }
    return buildSmartConversationalReply(bot.name, humanName, text);
  }

  function handleHumanRoomChat(roomId, humanUser, text) {
    if (!running || !humanUser || humanUser.is_bot) return;
    const cooldownKey = `${roomId}:${humanUser.id}`;
    const lastTs = humanReplyCooldown.get(cooldownKey) || 0;
    if (Date.now() - lastTs < 1200) return;
    humanReplyCooldown.set(cooldownKey, Date.now());

    const seatedBot = db
      .prepare(
        `SELECT u.*
         FROM room_seats rs
         JOIN users u ON u.id = rs.user_id
         WHERE rs.room_id = ? AND COALESCE(u.is_bot, 0) = 1
         ORDER BY RANDOM() LIMIT 1`
      )
      .get(roomId);
    if (!seatedBot) return;

    const timer = setTimeout(async () => {
      speakingTimers.delete(timer);
      if (!running || db.isOpen === false) return;
      try {
        const reply = await generateGeminiReplyOrFallback(seatedBot, humanUser.name, text);
        emitBotLine(roomId, seatedBot, reply);
      } catch {
        // ignore reply failures
      }
    }, 1050);
    timer.unref?.();
    speakingTimers.add(timer);
  }

  function handleHumanJoinRoom(roomId, humanUser) {
    if (!running || !humanUser || humanUser.is_bot) return;
    const hostBot = db
      .prepare(
        `SELECT u.*
         FROM rooms r
         JOIN users u ON u.id = r.host_id
         WHERE r.id = ? AND COALESCE(u.is_bot, 0) = 1`
      )
      .get(roomId);
    if (!hostBot) return;

    const timer = setTimeout(() => {
      speakingTimers.delete(timer);
      if (!running || db.isOpen === false) return;
      try {
        emitBotLine(
          roomId,
          hostBot,
          `Welcome ${humanUser.name}! 👑 Niche chat me baat karo ya kisi bhi khali mic seat pe tap karke stage join karo!`
        );
      } catch {
        // ignore
      }
    }, 1400);
    timer.unref?.();
    speakingTimers.add(timer);
  }

  function startAiCast({ resetBalances = false } = {}) {
    ensureBotsAndRoomsSeeded({ resetBalances });
    if (!running) {
      running = true;
      tickTimer = setInterval(runAiTick, 4500);
      tickTimer.unref?.();
    }
    return getStatus();
  }

  function stopAiCast({ purge = false } = {}) {
    running = false;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    for (const t of speakingTimers) clearTimeout(t);
    speakingTimers.clear();

    if (purge && db.isOpen !== false) {
      runInTransaction(db, () => {
        db.prepare('DELETE FROM room_seats WHERE user_id IN (SELECT id FROM users WHERE COALESCE(is_bot, 0) = 1)').run();
        db.prepare('DELETE FROM rooms WHERE host_id IN (SELECT id FROM users WHERE COALESCE(is_bot, 0) = 1)').run();
        db.prepare('DELETE FROM users WHERE COALESCE(is_bot, 0) = 1').run();
      });
    }
    return getStatus();
  }

  function getStatus() {
    const bots = db
      .prepare(
        `SELECT id, uid, name, avatar_url, coin_balance, diamond_balance, charm_score, user_level, vip_level
         FROM users WHERE COALESCE(is_bot, 0) = 1 ORDER BY uid ASC`
      )
      .all();
    const aiRooms = db
      .prepare(
        `SELECT r.id, r.room_code, r.title, r.member_count, r.heat_score
         FROM rooms r JOIN users u ON u.id = r.host_id
         WHERE COALESCE(u.is_bot, 0) = 1`
      )
      .all();
    return {
      running,
      botCount: bots.length,
      roomCount: aiRooms.length,
      bots,
      aiRooms,
    };
  }

  return {
    startAiCast,
    stopAiCast,
    getStatus,
    getBotRoomVisitors,
    handleHumanRoomChat,
    handleHumanJoinRoom,
    playBotGameRound,
    performBotToBotGift,
    spawnAdditionalAiRoom,
    runAiTick,
  };
}
