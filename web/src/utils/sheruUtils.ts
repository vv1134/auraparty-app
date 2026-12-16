export const SHERU_UIDS = new Set(['58731334']);

export function hasGopGopCard(user?: {
  hasGopGopCard?: boolean;
  uid?: string | null;
  customUid?: string | null;
  custom_uid?: string | null;
} | null): boolean {
  if (!user) return false;
  if (user.hasGopGopCard) return true;
  const uid = String(user.uid || '').trim().toLowerCase();
  const customUid = String(user.customUid ?? user.custom_uid ?? '').trim().toLowerCase();
  return (
    SHERU_UIDS.has(uid) ||
    SHERU_UIDS.has(customUid) ||
    uid === 'sheru' ||
    customUid === 'sheru'
  );
}
