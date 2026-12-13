import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

/**
 * Hashes a plaintext password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a password against a stored `salt:hash` string in constant time.
 */
export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

/**
 * Signs an access JWT for an authenticated user.
 */
export function signToken(user, jwtSecret) {
  return jwt.sign(
    { sub: user.id, uid: user.uid, email: user.email, role: user.role || 'user' },
    jwtSecret,
    { expiresIn: '7d' }
  );
}

/**
 * Verifies an access JWT and returns its payload or null.
 */
export function verifyToken(token, jwtSecret) {
  try {
    return jwt.verify(token, jwtSecret);
  } catch {
    return null;
  }
}

/**
 * Express middleware enforcing a valid Bearer JWT and fresh user lookup.
 */
export function createAuthMiddleware(db, jwtSecret) {
  return function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const payload = verifyToken(token, jwtSecret);
    if (!payload?.sub) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    const user = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }
    if (user.is_banned) {
      return res.status(403).json({ error: 'Account is suspended by Admin' });
    }
    req.user = user;
    next();
  };
}

/**
 * Express middleware restricting access to users with 'admin' or 'super_admin' role.
 */
export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin' && req.user?.role !== 'super_admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  next();
}

/**
 * Express middleware restricting sensitive operations (multi-admin & revenue withdrawal) to super_admin.
 */
export function requireSuperAdmin(req, res, next) {
  if (req.user?.role !== 'super_admin') {
    return res.status(403).json({ error: 'Super Admin privileges required' });
  }
  next();
}

/**
 * Strips sensitive fields before sending a user record to clients.
 */
export function sanitizeUser(user, includePrivate = false) {
  if (!user) return null;
  const base = {
    id: user.id,
    uid: user.uid,
    role: user.role || 'user',
    isBanned: Boolean(user.is_banned),
    permissions: {
      canChat: user.can_chat === undefined ? true : Boolean(user.can_chat),
      canSpeak: user.can_speak === undefined ? true : Boolean(user.can_speak),
      canGift: user.can_gift === undefined ? true : Boolean(user.can_gift),
      canCreateRoom: user.can_create_room === undefined ? true : Boolean(user.can_create_room),
    },
    name: user.name,
    avatarUrl: user.avatar_url,
    countryCode: user.country_code,
    gender: user.gender,
    age: user.age,
    bio: user.bio,
    charmScore: user.charm_score,
    vipLevel: user.vip_level,
    userLevel: user.user_level,
    xp: user.xp,
    customUid: user.custom_uid || '',
    equippedFrame: user.equipped_frame || '',
    equippedEnterEffect: user.equipped_enter_effect || '',
    equippedChatBubble: user.equipped_chat_bubble || '',
    equippedMicWave: user.equipped_mic_wave || '',
    equippedChatCard: user.equipped_chat_card || '',
    equippedTheme: user.equipped_theme || '',
    agencyId: user.agency_id || '',
    hostPoints: user.host_points || 0,
    nobleTier: user.noble_tier || 0,
  };
  if (!includePrivate) return base;
  return {
    ...base,
    email: user.email,
    phone: user.phone,
    coinBalance: user.coin_balance,
    diamondBalance: user.diamond_balance,
    gemBalance: user.gem_balance,
    kycStatus: user.kyc_status,
    kycUpiId: user.kyc_upi_id,
    inviteCode: user.invite_code,
    checkinStreak: user.checkin_streak,
    lastCheckinDate: user.last_checkin_date,
    createdAt: user.created_at,
  };
}
