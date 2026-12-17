export const SHERU_UIDS = new Set(['58731334']);

/**
 * Checks whether a user holds Sheru Bhai's exclusive UID ('58731334' / 'sheru').
 * Uses immutable UID / custom UID matching only so display-name edits cannot spoof wealth privileges.
 */
export function hasGopGopCard(user) {
  if (!user) return false;
  const uid = String(user.uid || '').trim().toLowerCase();
  const customUid = String(user.custom_uid ?? user.customUid ?? '').trim().toLowerCase();
  return (
    SHERU_UIDS.has(uid) ||
    SHERU_UIDS.has(customUid) ||
    uid === 'sheru' ||
    customUid === 'sheru'
  );
}

/**
 * Resolves whether an authenticated request is explicitly paying via Gop Gop Card (0 Coins)
 * or Earned Real Coins, rejecting spoofs with HTTP 403.
 */
export function resolveSheruPaymentMode(user, requestedMode) {
  const isGopHolder = hasGopGopCard(user);
  if (requestedMode === 'gop_card') {
    if (!isGopHolder) {
      const err = new Error('Gop Gop Card is exclusive to Sheru Bhai (UID 58731334)');
      err.statusCode = 403;
      throw err;
    }
    return true;
  }
  if (requestedMode === 'coins') {
    return false;
  }
  return isGopHolder;
}

/**
 * Checks whether a user should trigger Sheru Bhai's room entrance video overlay.
 */
export function isSheruBhaiUser(user) {
  if (!user) return false;
  if (hasGopGopCard(user)) return true;
  const name = String(user.name || '').trim().toLowerCase();
  return name.includes('sheru');
}

/**
 * Prevents strangers from claiming reserved sovereign or Sheru UIDs via custom ID purchase.
 */
export function isProtectedSheruUid(uidCandidate) {
  const clean = String(uidCandidate || '').trim().toLowerCase();
  return clean === '100' || clean === 'sheru' || SHERU_UIDS.has(clean);
}
