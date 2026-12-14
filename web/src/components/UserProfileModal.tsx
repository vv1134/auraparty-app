import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { AvatarDisplay } from './AvatarDisplay';
import { BadgeChip } from './badges/BadgeChip';
import { LuxuryGiftArt } from './gifts/LuxuryGiftArt';
import { AuraIcon } from './icons/AuraSvgIcons';
import { ChatPeer } from './DirectChatModal';
import { getProfileAuraTier } from '../utils/profileTier';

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
  const modalTier = getProfileAuraTier(p?.userLevel || 1);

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
    <div className="modal-backdrop bottom" style={{ zIndex: 110 }} onClick={onClose}>
      <div
        className="modal-sheet"
        style={{
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, #151b38 0%, #090c1b 100%)',
          color: '#fff',
          borderTop: '2px solid var(--gold-primary)',
          padding: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            position: 'relative',
            padding: '16px 14px 12px',
            backgroundImage: `${modalTier.cardOverlay}, url('/assets/art/banner_dragon.jpg')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            borderBottom: `2px solid ${modalTier.borderColor}`,
            borderRadius: '20px 20px 0 0',
          }}
        >
          <button
            onClick={onClose}
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              background: 'rgba(0,0,0,0.5)',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '50%',
              width: 30,
              height: 30,
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>

          {loading || !p ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#cbd5e1', fontSize: 13 }}>
              Loading Royal Profile...
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <AvatarDisplay
                  avatarUrl={p.avatarUrl}
                  size={70}
                  frameId={p.equippedFrame || undefined}
                  userLevel={p.userLevel}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 18, color: '#fff' }}>{p.name}</strong>
                    <span style={{ background: modalTier.pillBg, color: '#fff', fontSize: 9, fontWeight: 900, padding: '1px 6px', borderRadius: 999 }}>
                      {modalTier.tierIcon} {modalTier.tierName}
                    </span>
                    {p.equippedBadge ? <BadgeChip badgeId={p.equippedBadge} compact /> : null}
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                    <span style={{ background: '#0284c7', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 800 }}>
                      {p.gender === 'female' ? '♀' : '♂'} {p.age}
                    </span>
                    <span style={{ background: '#16a34a', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 800 }}>
                      Lv.{p.userLevel}
                    </span>
                    <span style={{ background: '#ea580c', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 800 }}>
                      VIP {p.vipLevel}
                    </span>
                    <span style={{ background: 'rgba(245,194,66,0.22)', color: '#fde047', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 800 }}>
                      ♡ {Number(p.charmScore || 0).toLocaleString()} Charm
                    </span>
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
                      fontWeight: 700,
                      padding: 0,
                      marginTop: 4,
                      cursor: 'pointer',
                    }}
                  >
                    ID: {p.customUid || p.uid} 📋 {data.followsMe ? '• Follows You' : ''}
                  </button>
                </div>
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

              {/* Family / Agency Strip */}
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
                    <AuraIcon name="lion" size={16} /> Family: <strong>{data.agency.name}</strong> (ID: {data.agency.agency_code})
                  </span>
                  <span style={{ color: '#fde047', fontWeight: 800 }}>{data.agency.member_count} members</span>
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

            <div className="scroll-area" style={{ flex: 1, padding: '12px 14px 20px' }}>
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
                          {u.name} {u.equipped_badge ? <BadgeChip badgeId={u.equipped_badge} compact /> : null}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>UID: {u.custom_uid || u.uid} • Lv.{u.user_level}</div>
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
