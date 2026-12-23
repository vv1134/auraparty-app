import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { AvatarDisplay } from './AvatarDisplay';
import { formatUserLevelBadge, formatUserVipBadge, isAuraInfinity, VipName } from './VipName';
import { BadgeChip } from './badges/BadgeChip';
import { LuxuryGiftArt } from './gifts/LuxuryGiftArt';
import { AuraIcon } from './icons/AuraSvgIcons';
import { ChatPeer } from './DirectChatModal';
import { getProfileAuraTier } from '../utils/profileTier';
import { SUPER_ADMIN_COVER_URL } from '../utils/vipTiers';
import { GopGopCardBanner } from './GopGopCardBanner';
import { ProfileModalSkeleton } from './AppSkeleton';
import { hasGopGopCard } from '../utils/sheruUtils';

interface UserProfileModalProps {
  targetIdOrUid: string | null;
  currentUserId: string;
  roomModeration?: {
    isHostOrAdmin: boolean;
    seatNumber?: number;
    onKickSeat?: (seatNum: number) => void;
    onLockSeat?: (seatNum: number, lock: boolean) => void;
    isLocked?: boolean;
  };
  onClose: () => void;
  onSelectUser: (nextUserId: string) => void;
  onStartChat: (peer: ChatPeer) => void;
  onSendGiftToUser: (recipient: { id: string; name: string; avatar_url?: string }) => void;
  onRefreshSelf?: () => void;
  onToast: (msg: string) => void;
}

export function UserProfileModal({
  targetIdOrUid,
  currentUserId,
  roomModeration,
  onClose,
  onSelectUser,
  onStartChat,
  onSendGiftToUser,
  onRefreshSelf,
  onToast,
}: UserProfileModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [subTab, setSubTab] = useState<'gifts' | 'posts' | 'followers' | 'following'>('gifts');
  const [followBusy, setFollowBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!targetIdOrUid) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/api/auth/profile/${encodeURIComponent(targetIdOrUid)}`);
      setData(res);
    } catch (err: any) {
      onToast(err.message || 'Could not load profile');
      onClose();
    } finally {
      setLoading(false);
    }
  }, [onClose, onToast, targetIdOrUid]);

  useEffect(() => {
    setSubTab('gifts');
    loadProfile().catch(() => {});
  }, [loadProfile]);

  if (!targetIdOrUid) return null;

  const p = data?.profile;
  const isSelf = p?.id === currentUserId;
  const isSuperAdminTarget = p?.role === 'super_admin' || String(p?.uid || '') === '100';
  const isSheruDonTarget = hasGopGopCard(p);
  const modalTier = getProfileAuraTier(p?.userLevel || 1);
  const resolvedCover = p?.coverUrl
    ? resolveMediaUrl(p.coverUrl)
    : isSuperAdminTarget
    ? SUPER_ADMIN_COVER_URL
    : '/assets/art/cover_emerald_penthouse.jpg';

  const toggleFollow = async () => {
    if (!p || isSelf || followBusy) return;
    setFollowBusy(true);
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/auth/follow/${p.id}`, { method: 'POST' });
      onToast(res.following ? `Following ${p.name}!` : `Unfollowed ${p.name}`);
      await loadProfile();
      onRefreshSelf?.();
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setFollowBusy(false);
    }
  };

  const toggleLikePost = async (postId: string) => {
    try {
      const res = await apiRequest<{ liked: boolean; likesCount: number }>(
        `/api/discover/posts/${postId}/like`,
        { method: 'POST' }
      );
      setData((prev: any) =>
        prev
          ? {
              ...prev,
              posts: prev.posts.map((post: any) =>
                post.id === postId ? { ...post, liked_by_me: res.liked ? 1 : 0, likes_count: res.likesCount } : post
              ),
            }
          : prev
      );
    } catch {
      // ignore
    }
  };

  return (
    <div
      data-theme="nocturne"
      style={{
        position: 'fixed',
        top: 0,
        bottom: 0,
        left: '50%',
        transform: 'translateX(-50%)',
        width: '100%',
        maxWidth: 440,
        zIndex: 110,
        display: 'flex',
        flexDirection: 'column',
        background: isSuperAdminTarget
          ? 'linear-gradient(180deg, #0b0714 0%, #051611 45%, #070914 100%)'
          : 'linear-gradient(180deg, #10152b 0%, #070a15 100%)',
        color: '#fff',
        overflow: 'hidden',
      }}
    >
      {/* Full-Page Sticky Navigation Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'calc(10px + env(safe-area-inset-top, 0px)) 12px 10px',
          background: isSuperAdminTarget
            ? 'linear-gradient(90deg, rgba(16,11,30,0.96), rgba(6,38,28,0.96))'
            : 'rgba(11, 15, 30, 0.94)',
          borderBottom: `1.5px solid ${isSuperAdminTarget ? '#e5b842' : modalTier.borderColor}`,
          flexShrink: 0,
          zIndex: 4,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 999,
            padding: '5px 11px',
            color: '#fff',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 12,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          <ChevronLeft size={16} /> Back
        </button>
        <div style={{ fontSize: 13, fontWeight: 900, minWidth: 0, maxWidth: '58%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {p ? (
            <VipName name={p.name} vipLevel={p.vipLevel} role={p.role} uid={p.uid} showBadge />
          ) : (
            'Profile'
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!p) return;
            const uidStr = p.customUid || p.uid;
            navigator.clipboard?.writeText(uidStr).catch(() => {});
            onToast(`Copied UID: ${uidStr}`);
          }}
          style={{
            background: 'rgba(245,194,66,0.16)',
            border: '1px solid rgba(245,194,66,0.5)',
            borderRadius: 999,
            padding: '4px 9px',
            color: '#fde047',
            fontSize: 10.5,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {p ? `ID: ${p.customUid || p.uid}` : 'UID'}
        </button>
      </div>

      {/* Main Full-Page Scrollable Container */}
      <div className="scroll-area" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Edge-to-Edge Cover Art Hero with Seamless Fade */}
        <div
          style={{
            position: 'relative',
            height: 156,
            backgroundImage: `linear-gradient(180deg, rgba(6,8,16,0.14) 0%, rgba(11,14,31,0.42) 55%, rgba(11,14,31,0.94) 90%, #0b0e1f 100%), url('${resolvedCover}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            flexShrink: 0,
          }}
        >
          {isSuperAdminTarget ? (
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 12,
                padding: '3px 10px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, rgba(6,78,59,0.92), rgba(88,28,135,0.92))',
                border: '1px solid #fde047',
                fontSize: 10,
                fontWeight: 700,
                color: '#fef08a',
                boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <AuraIcon name="crown" size={13} />
              <span>IMPERIAL OVERLORD SANCTUARY • UID 100</span>
            </div>
          ) : p && p.vipLevel > 0 ? (
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 12,
                padding: '3px 10px',
                borderRadius: 999,
                background: 'rgba(0,0,0,0.62)',
                border: `1px solid ${modalTier.borderColor}`,
                fontSize: 10,
                fontWeight: 700,
                color: '#fde047',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <AuraIcon name="diamond" size={13} />
              <span>VIP {p.vipLevel} ROYAL SANCTUM</span>
            </div>
          ) : null}
        </div>

        <div
          className={isSuperAdminTarget ? 'super-admin-obsidian-card' : undefined}
          style={{
            position: 'relative',
            padding: '0 14px 14px',
            margin: '-22px 10px 10px',
            borderRadius: 18,
            background: isSuperAdminTarget
              ? undefined
              : 'linear-gradient(180deg, rgba(19,25,52,0.94) 0%, rgba(11,15,32,0.98) 100%)',
            border: isSuperAdminTarget ? undefined : `1px solid ${modalTier.borderColor}`,
            boxShadow: '0 14px 32px rgba(0,0,0,0.58)',
          }}
        >
          {loading || !p ? (
            <ProfileModalSkeleton />
          ) : (
            <>
              {(() => {
                const modalFrameId = p.equippedFrame || (isSuperAdminTarget ? 'vip_frame_super_admin' : undefined);
                return (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: -34, marginBottom: 10 }}>
                    <AvatarDisplay
                      avatarUrl={p.avatarUrl}
                      size={74}
                      frameId={modalFrameId}
                      userLevel={p.userLevel}
                    />
                  </div>
                );
              })()}
              <div style={{ textAlign: 'center' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>
                    <VipName name={p.name} vipLevel={p.vipLevel} role={p.role} uid={p.uid} showBadge />
                  </strong>
                  <span style={{ background: modalTier.pillBg, color: '#fff', fontSize: 9.5, fontWeight: 600, padding: '2px 7px', borderRadius: 999 }}>
                    {modalTier.tierName}
                  </span>
                  {p.isBot ? (
                    <span style={{ background: 'rgba(16,185,129,0.24)', border: '1px solid rgba(110,231,183,0.5)', color: '#6ee7b7', fontSize: 9.5, fontWeight: 800, padding: '2px 7px', borderRadius: 999 }}>
                      AI DEMO CAST
                    </span>
                  ) : null}
                  {p.equippedBadge ? <BadgeChip badgeId={p.equippedBadge} compact /> : null}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
                  <span style={{ background: 'rgba(2,132,199,0.28)', border: '1px solid rgba(56,189,248,0.45)', color: '#bae6fd', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 600 }}>
                    {p.gender === 'female' ? 'F' : 'M'} {p.age}
                  </span>
                  <span
                    style={{
                      background: isAuraInfinity(p.role, p.uid) ? 'rgba(245,194,66,0.22)' : 'rgba(22,163,74,0.25)',
                      border: isAuraInfinity(p.role, p.uid) ? '1px solid #fde047' : '1px solid rgba(74,222,128,0.45)',
                      color: isAuraInfinity(p.role, p.uid) ? '#fef08a' : '#bbf7d0',
                      borderRadius: 999,
                      padding: '2px 8px',
                      fontSize: 10,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    <AuraIcon name="level" size={11} /> {formatUserLevelBadge(p.userLevel, p.role, p.uid)}
                  </span>
                  <span style={{ background: 'rgba(234,88,12,0.25)', border: '1px solid rgba(251,146,60,0.45)', color: '#fed7aa', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <AuraIcon name="heart" size={11} /> {formatUserVipBadge(p.vipLevel, p.role, p.uid)}
                  </span>
                  <span style={{ background: 'rgba(245,194,66,0.16)', border: '1px solid rgba(245,194,66,0.35)', color: '#fde047', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 600 }}>
                    {Number(p.charmScore || 0).toLocaleString()} Charm
                  </span>
                  {!data?.privacyProtected ? (
                    <span
                      style={{
                        background: 'rgba(6,182,212,0.2)',
                        border: '1px solid rgba(34,211,238,0.5)',
                        color: '#a5f3fc',
                        borderRadius: 999,
                        padding: '2px 8px',
                        fontSize: 10,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <AuraIcon name="diamond" size={11} /> {Number(p.diamondBalance || 0).toLocaleString()} Diamonds
                    </span>
                  ) : null}
                </div>
                <button
                  onClick={() => {
                    const uidStr = p.customUid || p.uid;
                    navigator.clipboard?.writeText(uidStr).catch(() => {});
                    onToast(`Copied UID: ${uidStr}`);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#93c5fd',
                    fontSize: 11,
                    fontWeight: 600,
                    padding: 0,
                    marginTop: 5,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span>ID: {p.customUid || p.uid}</span>
                  <AuraIcon name="copy" size={12} />
                  {data.followsMe ? <span>• Follows You</span> : null}
                </button>
              </div>

              {data?.privacyProtected ? (
                <div
                  style={{
                    marginTop: 10,
                    padding: '9px 12px',
                    borderRadius: 12,
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid #34d399',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#a7f3d0',
                  }}
                >
                  🔒 <strong>VIP Profile Privacy Shield Active:</strong> Details, gift wall & followers are hidden from lower VIP levels.
                </div>
              ) : null}

              {isSheruDonTarget && !data?.privacyProtected ? (
                <div style={{ marginTop: 10 }}>
                  <GopGopCardBanner compact uid={p.customUid || p.uid || '58731334'} />
                </div>
              ) : null}

              {p.isBot ? (
                <div
                  style={{
                    marginTop: 10,
                    padding: '9px 11px',
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.16), rgba(245,194,66,0.14))',
                    border: '1px solid rgba(245,194,66,0.38)',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 6,
                    textAlign: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
                      {Number(p.coinBalance || 0).toLocaleString()}
                    </div>
                    <div style={{ fontSize: 9.5, color: '#cbd5e1', fontWeight: 700 }}>Demo Coins</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#67e8f9' }}>
                      {Number(p.diamondBalance || 0).toLocaleString()}
                    </div>
                    <div style={{ fontSize: 9.5, color: '#cbd5e1', fontWeight: 700 }}>Demo 💎</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#c4b5fd' }}>
                      {Number(p.totalWagered || 0).toLocaleString()}
                    </div>
                    <div style={{ fontSize: 9.5, color: '#cbd5e1', fontWeight: 700 }}>Games Played</div>
                  </div>
                </div>
              ) : null}

              {p.bio ? (
                <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 8, lineHeight: 1.4 }}>
                  {p.bio}
                </div>
              ) : null}

              {/* All Earned Badges & Relationships Dual-DP Showcase */}
              {Array.isArray(p.badges) && p.badges.length > 0 ? (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                  {p.badges.map((b: any) => (
                    <BadgeChip key={b.badge_id} badgeId={b.badge_id} compact />
                  ))}
                </div>
              ) : null}

              {p.whatsappNumber ? (
                <a
                  href={`https://wa.me/${p.whatsappNumber.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    marginTop: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    background: 'rgba(34,197,94,0.18)',
                    border: '1px solid #22c55e',
                    color: '#86efac',
                    fontSize: 11,
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  WhatsApp Coin Seller: {p.whatsappNumber}
                </a>
              ) : null}

              {Array.isArray(data.relationships) && data.relationships.length > 0 ? (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#e5b842', letterSpacing: 0.4, marginBottom: 6 }}>
                    LINKED RELATIONSHIPS
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {data.relationships.map((rel: any) => {
                      const relColor =
                        rel.rel_type === 'cp'
                          ? '#ec4899'
                          : rel.rel_type === 'friend'
                          ? '#38bdf8'
                          : rel.rel_type === 'sister'
                          ? '#a855f7'
                          : '#10b981';
                      const relTitle =
                        rel.rel_type === 'cp'
                          ? 'CP Couple'
                          : rel.rel_type === 'brother'
                          ? 'Brother'
                          : rel.rel_type === 'sister'
                          ? 'Sister'
                          : 'Best Friend';
                      return (
                        <button
                          key={rel.id}
                          onClick={() => onSelectUser(rel.partner_id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 9px',
                            borderRadius: 12,
                            background: 'rgba(255,255,255,0.06)',
                            border: `1px solid ${relColor}`,
                            color: '#fff',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                            <AvatarDisplay avatarUrl={p.avatarUrl} size={26} />
                            <span style={{ marginLeft: -8 }}>
                              <AvatarDisplay avatarUrl={rel.partner_avatar} size={26} />
                            </span>
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 9, fontWeight: 900, color: relColor }}>{relTitle}</div>
                            <div style={{ fontSize: 11, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {rel.partner_name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Agency & Family Strips */}
              {data.agency ? (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    borderRadius: 10,
                    background: 'rgba(147,51,234,0.28)',
                    border: '1px solid rgba(192,132,252,0.55)',
                    fontSize: 11,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>
                    <AuraIcon name="lion" size={16} /> Agency: <strong>{data.agency.name}</strong> (Code: {data.agency.agency_code})
                  </span>
                  <span style={{ color: '#fde047', fontWeight: 800 }}>
                    {data.agency.member_count}/{data.agency.max_members || 100}
                  </span>
                </div>
              ) : null}
              {data.family ? (
                <div
                  style={{
                    marginTop: 6,
                    padding: '6px 10px',
                    borderRadius: 10,
                    background: 'rgba(16,185,129,0.22)',
                    border: '1px solid rgba(52,211,153,0.45)',
                    fontSize: 11,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>
                    <AuraIcon name="palace" size={16} /> Family: <strong>{data.family.name}</strong> (Lv.{data.family.level})
                  </span>
                  <span style={{ color: '#6ee7b7', fontWeight: 800 }}>
                    {data.family.member_count}/{data.family.max_members || 50}
                  </span>
                </div>
              ) : null}

              {/* Mutual Action Buttons: Follow, Direct Chat, Send Gift */}
              {!isSelf ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 10 }}>
                    <button
                      disabled={followBusy}
                      onClick={toggleFollow}
                      className={data.isFollowing ? 'card-white' : 'emerald-btn'}
                      style={{
                        padding: '8px 6px',
                        fontSize: 12,
                        fontWeight: 900,
                        borderRadius: 999,
                        border: data.isFollowing ? '1px solid #34d399' : undefined,
                        cursor: 'pointer',
                      }}
                    >
                      {data.isFollowing ? (data.followsMe ? 'Friends ✓' : 'Following ✓') : '+ Follow'}
                    </button>
                    <button
                      onClick={() => {
                        onClose();
                        onStartChat({
                          id: p.id,
                          uid: p.customUid || p.uid,
                          name: p.name,
                          avatar_url: p.avatarUrl,
                          vip_level: p.vipLevel,
                          user_level: p.userLevel,
                          equipped_frame: p.equippedFrame,
                          equipped_badge: p.equippedBadge,
                        });
                      }}
                      className="card-white"
                      style={{
                        padding: '8px 6px',
                        fontSize: 12,
                        fontWeight: 900,
                        borderRadius: 999,
                        border: '1px solid #38bdf8',
                        color: '#bae6fd',
                        cursor: 'pointer',
                      }}
                    >
                      Chat
                    </button>
                    <button
                      onClick={() => {
                        onClose();
                        onSendGiftToUser({ id: p.id, name: p.name, avatar_url: p.avatarUrl });
                      }}
                      className="gold-btn"
                      style={{ padding: '8px 6px', fontSize: 12 }}
                    >
                      Send Gift
                    </button>
                  </div>

                  {/* Send CP / Brother / Sister / Friendship Relationship Bond Proposal */}
                  <div
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                      PROPOSE LINKED PROFILE BADGE
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                      {[
                        { type: 'cp', label: 'CP', cost: '10k' },
                        { type: 'brother', label: 'Bro', cost: '5k' },
                        { type: 'sister', label: 'Sis', cost: '5k' },
                        { type: 'friend', label: 'Bestie', cost: '15k' },
                      ].map((opt) => (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest('/api/relationships/propose', {
                                method: 'POST',
                                body: { targetUserId: p.id, relType: opt.type },
                              });
                              onRefreshSelf?.();
                              onToast(`Sent ${opt.label} proposal (${opt.cost} Coins)!`);
                            } catch (err: any) {
                              onToast(err.message || 'Could not send proposal');
                            }
                          }}
                          style={{
                            padding: '6px 4px',
                            borderRadius: 10,
                            background: 'rgba(229,184,66,0.12)',
                            border: '1px solid rgba(229,184,66,0.35)',
                            color: '#fef0b8',
                            fontSize: 10,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label} ({opt.cost})
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Block & Report User Safety Controls */}
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await apiRequest<{ blocked: boolean }>(`/api/auth/block/${p.id}`, {
                            method: 'POST',
                            body: { blocked: !data.isBlockedByMe },
                          });
                          onToast(res.blocked ? `Blocked ${p.name}` : `Unblocked ${p.name}`);
                          await loadProfile();
                        } catch (err: any) {
                          onToast(err.message || 'Could not update block status');
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 8px',
                        borderRadius: 10,
                        border: data.isBlockedByMe ? '1px solid #34d399' : '1px solid rgba(248,113,113,0.45)',
                        background: data.isBlockedByMe ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.14)',
                        color: data.isBlockedByMe ? '#86efac' : '#fca5a5',
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {data.isBlockedByMe ? '✓ Unblock User' : '🚫 Block User'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const reason = window.prompt(
                          `Report ${p.name} (enter reason: Spam, Harassment, Fake Profile, or Other):`,
                          'Harassment / Abuse'
                        );
                        if (!reason || !reason.trim()) return;
                        try {
                          await apiRequest('/api/auth/report', {
                            method: 'POST',
                            body: { targetUserId: p.id, reason: reason.trim().slice(0, 80) },
                          });
                          onToast(`Report submitted to AuraParty Safety Team.`);
                        } catch (err: any) {
                          onToast(err.message || 'Could not submit report');
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '7px 8px',
                        borderRadius: 10,
                        border: '1px solid rgba(251,191,36,0.4)',
                        background: 'rgba(245,158,11,0.14)',
                        color: '#fde68a',
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      ⚠️ Report User
                    </button>
                  </div>
                </>
              ) : null}

              {roomModeration?.isHostOrAdmin && roomModeration.seatNumber && roomModeration.seatNumber >= 2 ? (
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  {!isSelf ? (
                    <button
                      onClick={() => roomModeration.onKickSeat?.(roomModeration.seatNumber!)}
                      style={{
                        flex: 1,
                        padding: '6px',
                        borderRadius: 12,
                        border: 'none',
                        background: 'var(--danger)',
                        color: '#fff',
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Kick from Mic #{roomModeration.seatNumber}
                    </button>
                  ) : null}
                  <button
                    onClick={() => roomModeration.onLockSeat?.(roomModeration.seatNumber!, !roomModeration.isLocked)}
                    style={{
                      flex: 1,
                      padding: '6px',
                      borderRadius: 12,
                      border: '1px solid #fde047',
                      background: 'rgba(0,0,0,0.45)',
                      color: '#fde047',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {roomModeration.isLocked ? 'Unlock Seat' : 'Lock Seat'}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Sub-Tabs */}
        {p ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid rgba(255,255,255,0.1)', background: '#0e1329' }}>
              {[
                { id: 'gifts', label: `Gift Wall (${data.giftSummary?.totalReceivedQty || 0})` },
                { id: 'posts', label: `Moments (${data.posts?.length || 0})` },
                { id: 'followers', label: `Followers (${data.followersCount || 0})` },
                { id: 'following', label: `Following (${data.followingCount || 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id as any)}
                  style={{
                    background: 'none',
                    border: 'none',
                    borderBottom: subTab === t.id ? '2.5px solid var(--gold-primary)' : '2.5px solid transparent',
                    color: subTab === t.id ? '#fde047' : '#94a3b8',
                    fontSize: 10,
                    fontWeight: 900,
                    padding: '10px 4px',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ padding: '12px 14px 28px' }}>
              {subTab === 'gifts' ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
                    <div className="card-white" style={{ textAlign: 'center', padding: 8 }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>Received Value</div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>
                        {(data.giftSummary?.totalReceivedCoins || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="card-white" style={{ textAlign: 'center', padding: 8 }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>Sent Total</div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#38bdf8' }}>
                        {(data.giftSummary?.totalSentCoins || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="card-white" style={{ textAlign: 'center', padding: 8 }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>You Gifted</div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#34d399' }}>
                        {data.giftSummary?.sentByViewerQty || 0} ({(data.giftSummary?.sentByViewerCoins || 0).toLocaleString()})
                      </div>
                    </div>
                  </div>

                  {(data.giftSummary?.giftWall || []).length === 0 ? (
                    <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, padding: 20 }}>
                      No gifts on Gift Wall yet — be the first to send one!
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
                      {data.giftSummary.giftWall.map((g: any) => (
                        <div key={g.gift_id} className="card-white" style={{ textAlign: 'center', padding: 8 }}>
                          <LuxuryGiftArt giftId={g.gift_id} size={46} />
                          <div style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>{g.gift_name}</div>
                          <div style={{ fontSize: 10, color: '#fde047', fontWeight: 900 }}>×{g.total_qty}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(data.giftSummary?.recentReceived || []).length > 0 ? (
                    <div className="card-white">
                      <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 6, color: '#fde047' }}>Recent Supporters</div>
                      {data.giftSummary.recentReceived.map((r: any) => (
                        <div key={r.id} style={{ fontSize: 11, padding: '5px 0', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between' }}>
                          <span>
                            <strong>{r.sender_name}</strong> sent {r.quantity}x {r.gift_name}
                          </span>
                          <span style={{ color: '#fde047' }}>+{r.total_coins}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}

              {subTab === 'posts' ? (
                (data.posts || []).length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, padding: 24 }}>
                    No photos or moments shared yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {data.posts.map((post: any) => (
                      <div key={post.id} className="card-white">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#fde047', fontWeight: 800, marginBottom: 4 }}>
                          <span>#{post.topic}</span>
                          <span>{new Date(post.created_at).toLocaleDateString()}</span>
                        </div>
                        <div style={{ fontSize: 13, lineHeight: 1.45, marginBottom: post.image_url ? 8 : 4 }}>{post.content}</div>
                        {post.image_url ? (
                          <img
                            src={resolveMediaUrl(post.image_url)}
                            alt="Moment"
                            style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 12, marginBottom: 6 }}
                          />
                        ) : null}
                        <button
                          onClick={() => toggleLikePost(post.id)}
                          style={{ background: 'none', border: 'none', color: '#cbd5e1', fontSize: 12, fontWeight: 800, cursor: 'pointer', padding: 0 }}
                        >
                          {post.liked_by_me ? '❤️' : '🤍'} {post.likes_count} Likes
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {subTab === 'followers' || subTab === 'following' ? (
                (() => {
                  const list = subTab === 'followers' ? data.followers || [] : data.following || [];
                  if (list.length === 0) {
                    return <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, padding: 24 }}>None yet.</div>;
                  }
                  return list.map((u: any) => (
                    <button
                      key={u.id}
                      onClick={() => onSelectUser(u.id)}
                      className="card-white"
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, cursor: 'pointer', textAlign: 'left' }}
                    >
                      <AvatarDisplay avatarUrl={u.avatar_url} size={38} frameId={u.equipped_frame} userLevel={u.user_level} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <VipName name={u.name} vipLevel={u.vip_level} uid={u.uid} /> {u.equipped_badge ? <BadgeChip badgeId={u.equipped_badge} compact /> : null}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>UID: {u.custom_uid || u.uid} • {formatUserLevelBadge(u.user_level, u.role, u.uid)}</div>
                      </div>
                      <span style={{ fontSize: 11, color: '#fde047', fontWeight: 800 }}>View ›</span>
                    </button>
                  ));
                })()
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
