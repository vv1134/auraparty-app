import { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  DEFAULT_CLOUD_SERVER,
  getServerBaseUrl,
  removeAccountVaultEntry,
  requestNativePermissions,
  resolveMediaUrl,
  setServerBaseUrl,
} from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AVATAR_PRESETS, AvatarDisplay, getFrameClearance } from '../components/AvatarDisplay';
import { VipName } from '../components/VipName';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { PullToRefresh } from '../components/PullToRefresh';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIdentityModal } from '../components/AuraIdentityModal';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { computeAuraProfile } from '../utils/profileTier';
import { AppThemeId, getAppTheme, setAppTheme } from '../utils/appTheme';
import { AppLanguage, clearAppCacheSafe, setAppLanguage, tr, useAppLanguage } from '../utils/i18n';
import { COVER_PRESETS, SUPER_ADMIN_COVER_URL, VIP_TIERS } from '../utils/vipTiers';

interface ProfileViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenWallet: () => void;
  onOpenAdmin: () => void;
  onOpenRankings: (tab: 'gift' | 'cp' | 'family') => void;
  onOpenParty: () => void;
  onOpenStore: (tab?: 'store' | 'love' | 'backpack') => void;
  onOpenGames: (gameId?: string) => void;
  onOpenHostCenter: (sub?: 'center' | 'data' | 'agency') => void;
  onOpenBadges: () => void;
  onOpenPublicProfile?: (userIdOrUid: string) => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export function ProfileView({
  user,
  onRefreshUser,
  onOpenWallet,
  onOpenAdmin,
  onOpenRankings,
  onOpenParty,
  onOpenStore,
  onOpenGames,
  onOpenHostCenter,
  onOpenBadges,
  onOpenPublicProfile,
  onLogout,
  onToast,
}: ProfileViewProps) {
  const [kycModalVisible, setKycModalVisible] = useState(false);
  const [panInput, setPanInput] = useState('');
  const [upiInput, setUpiInput] = useState(user.kycUpiId || '');
  const [bankInput, setBankInput] = useState('');
  const [ifscInput, setIfscInput] = useState('');
  const [kycBusy, setKycBusy] = useState(false);
  const [kycError, setKycError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [avatarModalVisible, setAvatarModalVisible] = useState(false);
  const [coverModalVisible, setCoverModalVisible] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editBio, setEditBio] = useState(user.bio || '');
  const [infoModal, setInfoModal] = useState<'vip' | 'noble' | 'level' | 'server' | 'privacy' | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [auraModalVisible, setAuraModalVisible] = useState(false);
  const lang = useAppLanguage();
  const [previewSvipTier, setPreviewSvipTier] = useState(Math.max(1, user.vipLevel || 1));
  const [vipBuyBusy, setVipBuyBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [cacheNotice, setCacheNotice] = useState('');
  const [serverUrlInput, setServerUrlInput] = useState(getServerBaseUrl() || DEFAULT_CLOUD_SERVER);
  const [relData, setRelData] = useState<{ active: any[]; incoming: any[] }>({ active: [], incoming: [] });

  const loadRel = useCallback(async () => {
    try {
      const res = await apiRequest<{ active: any[]; incoming: any[] }>('/api/relationships/mine');
      setRelData({ active: res.active || [], incoming: res.incoming || [] });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadRel();
  }, [loadRel]);

  const respondRel = async (relId: string, accept: boolean) => {
    try {
      await apiRequest(`/api/relationships/${relId}/respond`, {
        method: 'POST',
        body: { accept },
      });
      await loadRel();
      onRefreshUser();
      onToast(accept ? 'Relationship bond is now active on both profiles!' : 'Declined & Coins refunded');
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const imageDataUrl = await resizeImageToDataUrl(file);
      await apiRequest('/api/auth/avatar', {
        method: 'POST',
        body: { imageDataUrl },
      });
      onRefreshUser();
      setAvatarModalVisible(false);
      onToast('Profile photo updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAvatarPreset = async (presetUrl: string) => {
    setUploadingPhoto(true);
    try {
      await apiRequest('/api/auth/avatar', {
        method: 'POST',
        body: { presetUrl },
      });
      onRefreshUser();
      setAvatarModalVisible(false);
      onToast('Royal Gemini portrait applied!');
    } catch (err: any) {
      onToast(err.message || 'Could not update portrait');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const imageDataUrl = await resizeImageToDataUrl(file, 960, 0.86);
      await apiRequest('/api/auth/cover', {
        method: 'POST',
        body: { imageDataUrl },
      });
      onRefreshUser();
      setCoverModalVisible(false);
      onToast('Profile Cover Art updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not update cover art');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCoverPreset = async (presetUrl: string) => {
    setUploadingCover(true);
    try {
      await apiRequest('/api/auth/cover', {
        method: 'POST',
        body: { presetUrl },
      });
      onRefreshUser();
      setCoverModalVisible(false);
      onToast('Profile Cover preset applied!');
    } catch (err: any) {
      onToast(err.message || 'Could not update cover preset');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: { name: editName.trim(), bio: editBio.trim() },
      });
      setEditProfileVisible(false);
      onRefreshUser();
      onToast('Profile updated!');
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const submitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError('');
    setKycBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/kyc', {
        method: 'POST',
        body: {
          panNumber: panInput.trim(),
          upiId: upiInput.trim(),
          bankAccount: bankInput.trim(),
          ifsc: ifscInput.trim(),
        },
      });
      onRefreshUser();
      setKycModalVisible(false);
      onToast(res.message);
    } catch (err: any) {
      setKycError(err.message || 'KYC submission failed');
    } finally {
      setKycBusy(false);
    }
  };

  const copyId = () => {
    const idVal = user.customUid || user.uid;
    navigator.clipboard?.writeText(idVal).catch(() => {});
    onToast(`Copied ID: ${idVal}`);
  };

  // Feature Hub Icons with High-Craft Vector SVGs & Badges Portal
  const featureHub: Array<{ icon: AuraIconName; label: string; sub: string; onClick: () => void }> = [
    { icon: 'vip', label: 'VIP Kendra', sub: `VIP ${user.vipLevel}`, onClick: () => setInfoModal('vip') },
    { icon: 'badge_shield', label: 'Badges & Merchants', sub: `${user.badges?.length || 0} owned`, onClick: onOpenBadges },
    { icon: 'level', label: 'Level', sub: `Lv.${user.userLevel}`, onClick: () => setInfoModal('level') },
    { icon: 'agency', label: 'Group / Agency', sub: user.agencyId ? 'Joined' : 'Join 7150', onClick: () => onOpenHostCenter('agency') },
    { icon: 'relationship', label: 'Relationship', sub: 'CP Rank', onClick: () => onOpenRankings('cp') },
    { icon: 'store', label: 'Store', sub: 'Royal Frames', onClick: () => onOpenStore('store') },
    { icon: 'backpack', label: 'Backpack', sub: 'Equip', onClick: () => onOpenStore('backpack') },
    { icon: 'gamepad', label: 'Game Center', sub: '9 Games', onClick: () => onOpenGames() },
    { icon: 'ludo_dice', label: 'LUDO', sub: 'Play Now', onClick: () => onOpenGames('ludo') },
  ];

  const menuItems: Array<{ icon: AuraIconName; label: string; badge?: string; onPress: () => void }> = [
    {
      icon: 'badge_shield',
      label: 'Creator KYC & Payouts',
      badge: user.kycStatus === 'verified' ? 'Verified' : 'Action Needed',
      onPress: () => setKycModalVisible(true),
    },
    {
      icon: 'mic',
      label: 'Mera Kamra (My Rooms)',
      onPress: onOpenParty,
    },
    {
      icon: 'palace',
      label: 'Family Rankings',
      onPress: () => onOpenRankings('family'),
    },
    {
      icon: 'settings',
      label: tr('settingsTitle', lang),
      badge: lang.toUpperCase(),
      onPress: () => setInfoModal('server'),
    },
    {
      icon: 'lock',
      label: tr('deleteAccountBtn', lang),
      onPress: () => {
        setDeleteConfirmText('');
        setInfoModal('privacy');
      },
    },
  ];

  const auraTier = computeAuraProfile(user);
  const isSuperAdmin = user.role === 'super_admin' || String(user.uid) === '100';
  const activeFrameId = user.equippedFrame || (isSuperAdmin ? 'vip_frame_super_admin' : undefined);
  const frameClearance = getFrameClearance(activeFrameId, 80);
  const activeCoverUrl = user.coverUrl
    ? resolveMediaUrl(user.coverUrl)
    : isSuperAdmin
    ? SUPER_ADMIN_COVER_URL
    : '/assets/art/cover_emerald_penthouse.jpg';
  const xpSpan = Math.max(1, auraTier.nextLevelXp - auraTier.currentLevelXp);
  const xpProgressPct = Math.max(4, Math.min(100, Math.round(((user.xp - auraTier.currentLevelXp) / xpSpan) * 100)));

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: isSuperAdmin
          ? 'linear-gradient(180deg, #0b0714 0%, #051611 50%, #070914 100%)'
          : 'var(--bg-light)',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant={isSuperAdmin ? 'cosmic' : 'gold'} density={24} />
      <OrnateHeader
        title={
          isSuperAdmin ? (
            <>
              <AuraIcon name="crown" size={18} />
              <span>Overlord • {tr('meHeader', lang)}</span>
            </>
          ) : (
            tr('meHeader', lang)
          )
        }
        rightElement={
          <button
            type="button"
            onClick={() => setInfoModal('server')}
            style={{
              background: isSuperAdmin ? 'linear-gradient(135deg, rgba(6,78,59,0.85), rgba(88,28,135,0.85))' : 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(245,194,66,0.55)',
              color: '#fde047',
              borderRadius: 999,
              padding: '4px 10px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <AuraIcon name="settings" size={14} />
            <span>Settings</span>
          </button>
        }
      />

      <PullToRefresh
        onRefresh={async () => {
          await Promise.all([onRefreshUser(), loadRel()]);
          onToast('Profile refreshed');
        }}
        style={{ position: 'relative', zIndex: 1, padding: '12px 14px 86px' }}
      >
        {/* Dynamic Cover Art + Level-Evolving Profile Header Card */}
        <div
          className={`shimmer-card ${isSuperAdmin ? 'super-admin-obsidian-card' : ''}`}
          style={{
            background: isSuperAdmin
              ? undefined
              : `linear-gradient(180deg, rgba(16,22,46,0.96), rgba(9,13,26,0.98))`,
            borderRadius: 18,
            border: isSuperAdmin ? undefined : `2px solid ${auraTier.borderColor}`,
            boxShadow: isSuperAdmin ? undefined : auraTier.boxShadow,
            overflow: 'hidden',
            color: '#fff',
            marginBottom: 12,
          }}
        >
          {/* Full-Bleed Profile Cover Banner with Seamless Bottom Fade */}
          <div
            style={{
              position: 'relative',
              height: 152,
              backgroundImage: `linear-gradient(180deg, rgba(6,8,16,0.14) 0%, rgba(11,14,31,0.34) 55%, rgba(11,14,31,0.95) 90%, #0b0e1f 100%), url('${activeCoverUrl}')`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                background: isSuperAdmin
                  ? 'linear-gradient(135deg, rgba(6,78,59,0.92), rgba(88,28,135,0.92))'
                  : auraTier.pillBg,
                color: '#fef08a',
                fontSize: 10,
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 999,
                border: isSuperAdmin ? '1px solid rgba(253,224,71,0.65)' : undefined,
                boxShadow: '0 4px 12px rgba(0,0,0,0.55)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <AuraIcon name={isSuperAdmin ? 'crown' : 'sparkles'} size={13} />
              <span>{isSuperAdmin ? 'IMPERIAL OVERLORD • UID 100' : auraTier.tierName}</span>
            </span>
            <button
              type="button"
              onClick={() => setCoverModalVisible(true)}
              style={{
                background: 'rgba(9, 12, 24, 0.78)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(245,194,66,0.55)',
                borderRadius: 999,
                padding: '4px 10px',
                color: '#fde047',
                fontSize: 10.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <AuraIcon name="cover_gallery" size={14} />
              <span>Cover Art</span>
            </button>
          </div>

          <div style={{ padding: '0 14px 14px', position: 'relative' }}>
            {/* Centered Portrait Hero with Guaranteed Frame Crown & Tail Clearance */}
            <div
              style={{
                position: 'relative',
                display: 'flex',
                justifyContent: 'center',
                marginTop: -44,
                marginBottom: Math.max(12, frameClearance.bottom + 10),
              }}
            >
              <button
                type="button"
                onClick={() => setAvatarModalVisible(true)}
                style={{
                  position: 'absolute',
                  left: 0,
                  bottom: 0,
                  background: 'rgba(16, 22, 42, 0.85)',
                  border: '1px solid rgba(52, 211, 153, 0.5)',
                  color: '#a7f3d0',
                  borderRadius: 12,
                  padding: '4px 9px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <AuraIcon name="camera" size={14} />
                <span>{uploadingPhoto ? 'Saving' : 'Photo'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAvatarModalVisible(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  position: 'relative',
                  display: 'inline-flex',
                }}
                aria-label="Change Profile Photo"
              >
                <AvatarDisplay
                  avatarUrl={user.avatarUrl}
                  size={80}
                  frameId={activeFrameId}
                  micWaveId={user.equippedMicWave}
                  userLevel={user.userLevel}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditName(user.name);
                  setEditBio(user.bio || '');
                  setEditProfileVisible(true);
                }}
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  background: 'rgba(16, 22, 42, 0.85)',
                  border: '1px solid rgba(245,194,66,0.5)',
                  color: '#fde047',
                  borderRadius: 12,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <AuraIcon name="edit" size={14} />
                <span>Edit</span>
              </button>
            </div>

            {/* Full-Width Identity, Badges & Metadata (100% Clear of Frame) */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap', fontSize: 18, fontWeight: 700 }}>
                <VipName name={user.name} vipLevel={user.vipLevel} role={user.role} uid={user.uid} showBadge />
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(245,194,66,0.28)',
                    color: '#fde047',
                    letterSpacing: 0.4,
                  }}
                >
                  IN
                </span>
                <BadgeChip badgeId={user.equippedBadge || user.badges?.[0]?.badge_id} compact />
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                <span style={{ background: 'rgba(2,132,199,0.28)', border: '1px solid rgba(56,189,248,0.45)', color: '#bae6fd', borderRadius: 999, padding: '2px 9px', fontSize: 10.5, fontWeight: 600 }}>
                  {user.gender === 'female' ? 'F' : 'M'} {user.age}
                </span>
                <span style={{ background: 'rgba(22,163,74,0.25)', border: '1px solid rgba(74,222,128,0.45)', color: '#bbf7d0', borderRadius: 999, padding: '2px 9px', fontSize: 10.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <AuraIcon name="level" size={12} /> Lv.{user.userLevel}
                </span>
                <span style={{ background: 'rgba(234,88,12,0.25)', border: '1px solid rgba(251,146,60,0.45)', color: '#fed7aa', borderRadius: 999, padding: '2px 9px', fontSize: 10.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <AuraIcon name="heart" size={12} /> VIP {user.vipLevel}
                </span>
                <span style={{ background: 'rgba(245,194,66,0.14)', border: '1px solid rgba(245,194,66,0.35)', color: isSuperAdmin ? '#6ee7b7' : auraTier.accentColor, borderRadius: 999, padding: '2px 9px', fontSize: 10.5, fontWeight: 600 }}>
                  {user.xp.toLocaleString()} / {auraTier.nextLevelXp.toLocaleString()} XP
                </span>
              </div>

              <button
                type="button"
                onClick={copyId}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#93c5fd',
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: 0,
                  marginTop: 7,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <span>ID: {user.customUid || user.uid}</span>
                <AuraIcon name="copy" size={13} />
              </button>
            </div>

          {/* Stats Row */}
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.12)', textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{user.charmScore.toLocaleString()}</div>
              <div style={{ fontSize: 11, color: '#a6dec1', fontWeight: 500 }}>Charm</div>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{user.followCount ?? 0}</div>
              <div style={{ fontSize: 11, color: '#a6dec1', fontWeight: 500 }}>Following</div>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{user.fansCount ?? 0}</div>
              <div style={{ fontSize: 11, color: '#a6dec1', fontWeight: 500 }}>Prashansak</div>
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            <div style={{ height: 5, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden' }}>
              <div style={{ width: `${xpProgressPct}%`, height: '100%', borderRadius: 999, background: auraTier.pillBg }} />
            </div>
            <button
              type="button"
              onClick={() => setAuraModalVisible(true)}
              style={{
                width: '100%',
                marginTop: 8,
                padding: '6px 10px',
                borderRadius: 11,
                background: 'rgba(15, 23, 42, 0.52)',
                border: `1px solid ${auraTier.borderColor}`,
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <img
                  src={auraTier.orbImage}
                  alt=""
                  className="spin-slow"
                  style={{ width: 20, height: 20, borderRadius: '50%', mixBlendMode: 'screen' }}
                />
                <AuraIcon name="sparkles" size={14} />
                <span style={{ fontWeight: 600 }}>{auraTier.auraScore.toLocaleString()} Aura • {auraTier.auraElement}</span>
              </span>
              <span style={{ color: auraTier.accentColor, fontWeight: 600 }}>Why Aura? ›</span>
            </button>
          </div>
          {onOpenPublicProfile ? (
            <button
              type="button"
              onClick={() => onOpenPublicProfile(user.id)}
              style={{
                width: '100%',
                marginTop: 10,
                padding: '7px 12px',
                borderRadius: 12,
                background: 'rgba(245,194,66,0.14)',
                border: '1px solid rgba(245,194,66,0.48)',
                color: '#fde047',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              View My Full Public Profile, Gifts Wall & Photos ›
            </button>
          ) : null}
          </div>
        </div>

        {/* Linked Relationships Dual-DP Showcase & Incoming Bond Invites */}
        {relData.incoming.length > 0 ? (
          <div className="card-white" style={{ marginBottom: 10, borderColor: '#ec4899' }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#f9a8d4', marginBottom: 8 }}>
              Incoming Relationship Invites ({relData.incoming.length})
            </div>
            {relData.incoming.map((inv) => (
              <div
                key={inv.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 0',
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AvatarDisplay avatarUrl={inv.from_avatar} size={34} />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800 }}>
                      {inv.from_name} → <span style={{ color: '#fde047' }}>{inv.rel_type.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>Gift value: {inv.coin_cost.toLocaleString()} Coins</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button onClick={() => respondRel(inv.id, true)} className="emerald-btn" style={{ padding: '5px 10px', fontSize: 11 }}>
                    Accept
                  </button>
                  <button
                    onClick={() => respondRel(inv.id, false)}
                    style={{ padding: '5px 10px', fontSize: 11, borderRadius: 999, border: 'none', background: '#ef4444', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {relData.active.length > 0 ? (
          <div className="card-white" style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#e5b842', marginBottom: 8 }}>
              CP, FAMILY & BEST FRIENDSHIPS
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {relData.active.map((rel) => {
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
                    onClick={() => onOpenPublicProfile?.(rel.partner_id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(229,184,66,0.38)',
                      color: '#fff',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                      <AvatarDisplay avatarUrl={user.avatarUrl} size={28} />
                      <span style={{ marginLeft: -9 }}>
                        <AvatarDisplay avatarUrl={rel.partner_avatar} size={28} />
                      </span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 9, fontWeight: 900, color: '#f9a8d4' }}>{relTitle}</div>
                      <div style={{ fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {rel.partner_name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Twin Luxury Obsidian Glass Wallet & Store Hero Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
          <button
            type="button"
            onClick={onOpenWallet}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(145deg, rgba(168, 85, 247, 0.32) 0%, rgba(18, 16, 40, 0.94) 100%)',
              borderRadius: 18,
              padding: '12px 13px',
              border: '1px solid rgba(232, 121, 249, 0.42)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: '0 10px 24px rgba(88, 28, 135, 0.34)',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#fdf4ff' }}>Wallet</div>
              <div style={{ fontSize: 11, color: '#fde047', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <AuraIcon name="coin" size={14} /> {user.coinBalance.toLocaleString()}
              </div>
            </div>
            <AuraIcon name="wallet" size={38} />
          </button>

          <button
            type="button"
            onClick={() => onOpenStore('store')}
            className="shimmer-card"
            style={{
              background: 'linear-gradient(145deg, rgba(245, 158, 11, 0.32) 0%, rgba(28, 15, 24, 0.94) 100%)',
              borderRadius: 18,
              padding: '12px 13px',
              border: '1px solid rgba(251, 191, 36, 0.42)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: '0 10px 24px rgba(180, 83, 9, 0.32)',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#fffbeb' }}>Store</div>
              <div style={{ fontSize: 11, color: '#fed7aa', fontWeight: 500, marginTop: 2 }}>Frames • Cars</div>
            </div>
            <AuraIcon name="store" size={38} />
          </button>
        </div>

        {/* Triple Wallet Bar: Real Coins, Fun Coins & Withdrawable Diamonds */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
          <button
            onClick={onOpenWallet}
            className="card-white"
            style={{
              border: '1px solid rgba(245, 194, 66, 0.45)',
              padding: '11px 8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="coin" size={30} />
            <div style={{ fontSize: 10.5, color: '#cbd5e1', fontWeight: 500 }}>Real Coins</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#fde047' }}>{user.coinBalance.toLocaleString()}</div>
          </button>
          <button
            onClick={onOpenWallet}
            className="card-white"
            style={{
              border: '1px solid rgba(56, 189, 248, 0.45)',
              padding: '11px 8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="fun_coin" size={30} />
            <div style={{ fontSize: 10.5, color: '#cbd5e1', fontWeight: 500 }}>Fun Coins</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8' }}>{(user.funCoins || 0).toLocaleString()}</div>
          </button>
          <button
            onClick={onOpenWallet}
            className="card-white"
            style={{
              border: '1px solid rgba(16, 185, 129, 0.45)',
              padding: '11px 8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="diamond" size={30} />
            <div style={{ fontSize: 10.5, color: '#cbd5e1', fontWeight: 500 }}>Diamonds</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#6ee7b7' }}>{user.diamondBalance.toLocaleString()}</div>
          </button>
        </div>

        {/* Host Kendra Banner Card */}
        <button
          onClick={() => onOpenHostCenter('center')}
          style={{
            width: '100%',
            borderRadius: 18,
            padding: '12px 14px',
            marginBottom: 10,
            display: 'flex',
            alignItems: 'center',
            background: 'linear-gradient(145deg, rgba(109, 40, 217, 0.38) 0%, rgba(19, 14, 42, 0.94) 100%)',
            border: '1px solid rgba(245, 194, 66, 0.4)',
            boxShadow: '0 10px 26px rgba(0, 0, 0, 0.35)',
            color: '#fff',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <AuraIcon name="mic" size={34} />
          <div style={{ flex: 1, marginLeft: 12 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--gold-light)' }}>Host Kendra</div>
            <div style={{ fontSize: 11, color: '#e9d5ff', fontWeight: 500 }}>Live data, Host aay & Agency Pariwar ›</div>
          </div>
          <span style={{ fontSize: 20, color: 'var(--gold-light)' }}>›</span>
        </button>

        {/* Admin Control Panel Card */}
        {user.role === 'admin' || user.role === 'super_admin' ? (
          <button
            onClick={onOpenAdmin}
            style={{
              width: '100%',
              borderRadius: 18,
              padding: '12px 14px',
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              background: 'linear-gradient(145deg, rgba(16, 185, 129, 0.32) 0%, rgba(10, 26, 22, 0.94) 100%)',
              border: '1px solid rgba(52, 211, 153, 0.44)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.35)',
              color: '#fff',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <AuraIcon name="badge_shield" size={34} />
            <div style={{ flex: 1, marginLeft: 12 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: '#fde047' }}>Admin Control Panel</div>
              <div style={{ fontSize: 11, color: '#a7f3d0', fontWeight: 500 }}>Review KYC, Payouts, Orders & Rooms</div>
            </div>
            <span style={{ fontSize: 20, color: '#fde047' }}>›</span>
          </button>
        ) : null}

        {/* 9-Icon Feature Hub Grid (Screenshot #13) */}
        <div
          className="card-white"
          style={{
            padding: '12px 8px',
            marginBottom: 12,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
            textAlign: 'center',
          }}
        >
          {featureHub.map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
                padding: '4px 2px',
              }}
            >
              <AuraIcon name={item.icon} size={30} />
              <span style={{ fontSize: 11, fontWeight: 800, color: '#f8fafc', marginTop: 2 }}>{item.label}</span>
              <span style={{ fontSize: 9, color: '#fde047', fontWeight: 700 }}>{item.sub}</span>
            </button>
          ))}
        </div>

        {/* Promo Live Event Banner */}
        <button
          onClick={() => onOpenGames('greedy_cat')}
          className="damask-gold-frame"
          style={{
            width: '100%',
            borderRadius: 14,
            padding: '10px 14px',
            marginBottom: 12,
            background: 'linear-gradient(90deg, #7e22ce, #db2777)',
            border: '1.5px solid var(--gold-primary)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AuraIcon name="sparkles" size={14} />
              <span>LIVE Event: Greedy Cat 45x + Lucky Star!</span>
            </div>
            <div style={{ fontSize: 10.5, color: '#fce7f3', fontWeight: 500, marginTop: 2 }}>Tap to enter Game Center (Coins or Free Practice)</div>
          </div>
          <AuraIcon name="gamepad" size={26} />
        </button>

        {/* Bottom Menu Links */}
        <div className="card-white" style={{ padding: '0 12px' }}>
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={item.onPress}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '13px 0',
                background: 'none',
                border: 'none',
                borderBottom: '1px solid var(--divider)',
                cursor: 'pointer',
                textAlign: 'left',
                color: '#f8fafc',
              }}
            >
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(245,194,66,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AuraIcon name={item.icon} size={20} />
              </span>
              <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600 }}>{item.label}</span>
              {item.badge ? (
                <span
                  style={{
                    background: 'var(--sandstone)',
                    border: '1px solid var(--gold-border)',
                    color: 'var(--emerald-mid)',
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 10,
                  }}
                >
                  {item.badge}
                </span>
              ) : null}
              <span style={{ fontSize: 18, color: 'var(--text-muted)' }}>›</span>
            </button>
          ))}
        </div>

        <button
          onClick={onLogout}
          style={{
            width: '100%',
            marginTop: 16,
            padding: '12px',
            borderRadius: 20,
            border: '1px solid var(--danger)',
            background: 'rgba(220,38,38,0.16)',
            color: '#fca5a5',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Sign Out
        </button>
      </PullToRefresh>

      {/* Info Modals for VIP Kendra, Noble, Level Gift VFX Guide & Server Settings */}
      {infoModal ? (
        <div className="modal-backdrop" onClick={() => setInfoModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            {infoModal === 'level' ? (
              <>
                <h3 style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <AuraIcon name="badge_shield" size={20} />
                  <span>User Level & Gamer Evolution</span>
                </h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px' }}>
                  Current: <strong>Lv.{user.userLevel} ({auraTier.tierName})</strong> • XP: <strong>{user.xp.toLocaleString()}</strong> / {auraTier.nextLevelXp.toLocaleString()} • Wagered: <strong>{(user.totalWagered || 0).toLocaleString()} Coins</strong>
                </p>
                <div style={{ fontSize: 12, lineHeight: 1.65 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AuraIcon name="level" size={14} /> <span><strong>Lv.1–4 (Rising Star):</strong> Sapphire Glow + 30m/3h Milestones</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AuraIcon name="badge_shield" size={14} /> <span><strong>Lv.5–14 (Emerald Knight):</strong> Emerald Crest Card + Extended Particles</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AuraIcon name="lion" size={14} /> <span><strong>Lv.15–29 (Imperial Gold):</strong> Gold Aura Frame + Full-Screen Spotlights</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AuraIcon name="sparkles" size={14} /> <span><strong>Lv.30–49 (Sovereign Mystic):</strong> Violet Sovereign UI + VIP Gifts</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AuraIcon name="crown" size={14} /> <span><strong>Lv.50+ (Supreme Cosmic Emperor):</strong> Cyan-Gold Emperor UI + Meteor VFX</span></div>
                </div>
              </>
            ) : infoModal === 'vip' || infoModal === 'noble' ? (
              (() => {
                const cur = VIP_TIERS.find((t) => t.level === previewSvipTier) || VIP_TIERS[0];
                const curPoints = user.vipPoints || 0;
                const unlocked = (user.vipLevel || 0) >= cur.level;
                const progressPct = Math.min(100, Math.round((curPoints / cur.coinThreshold) * 100));
                return (
                  <div style={{ textAlign: 'center', maxHeight: '72vh', overflowY: 'auto' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5, marginBottom: 10 }}>
                      {VIP_TIERS.map((tier) => (
                        <button
                          key={tier.level}
                          type="button"
                          onClick={() => setPreviewSvipTier(tier.level)}
                          style={{
                            padding: '4px 4px',
                            borderRadius: 999,
                            border: previewSvipTier === tier.level ? '1.5px solid #fff' : '1px solid rgba(255,255,255,0.16)',
                            background: previewSvipTier === tier.level ? tier.color : (user.vipLevel || 0) >= tier.level ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.08)',
                            color: previewSvipTier === tier.level && tier.level >= 7 ? '#1c1917' : '#fff',
                            fontSize: 10,
                            fontWeight: 900,
                            cursor: 'pointer',
                          }}
                        >
                          VIP{tier.level}
                        </button>
                      ))}
                    </div>

                    {/* Live VIP Frame + Crown Pedestal */}
                    <div
                      style={{
                        position: 'relative',
                        padding: '14px 10px',
                        borderRadius: 18,
                        background: `radial-gradient(circle at top, ${cur.glow}, rgba(10,12,26,0.96) 75%)`,
                        border: `1.5px solid ${cur.color}`,
                        marginBottom: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                        <AvatarDisplay
                          avatarUrl={user.avatarUrl}
                          size={66}
                          frameId={cur.frameId}
                          userLevel={user.userLevel}
                        />
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 900, color: cur.color }}>{cur.name}</div>
                      <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                        Your Tier: <strong>VIP {user.vipLevel}</strong> • Recharged: <strong>{curPoints.toLocaleString()}</strong> / {cur.coinThreshold.toLocaleString()} 🪙 ({cur.shortLabel})
                      </div>
                      <div style={{ marginTop: 8, padding: '6px 8px', borderRadius: 12, background: 'rgba(0,0,0,0.42)', border: `1px solid ${cur.color}55` }}>
                        <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fde047', marginBottom: 4 }}>
                          🏎️ EXCLUSIVE VIP {cur.level} ANIMATED ENTRY RIDE
                        </div>
                        <img
                          src={`/assets/store/${cur.enterEffectId}.png`}
                          alt=""
                          style={{ height: 48, width: 'auto', maxWidth: '100%', objectFit: 'contain', filter: `drop-shadow(0 4px 12px ${cur.glow})` }}
                        />
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.12)', marginTop: 8, overflow: 'hidden' }}>
                        <div style={{ width: `${progressPct}%`, height: '100%', background: cur.color }} />
                      </div>
                    </div>

                    <div style={{ textAlign: 'left', marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {cur.perks.map((perk) => (
                        <div
                          key={perk}
                          style={{
                            background: 'rgba(255,255,255,0.06)',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 10,
                            padding: '7px 10px',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#e2e8f0',
                          }}
                        >
                          ✨ {perk}
                        </div>
                      ))}
                    </div>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setInfoModal(null);
                          onOpenStore('backpack');
                        }}
                        className="emerald-btn"
                        style={{ width: '100%', marginBottom: 6 }}
                      >
                        ✓ VIP {cur.level} Unlocked — Equip VIP {cur.level} Frame
                      </button>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <button
                          type="button"
                          disabled={vipBuyBusy}
                          onClick={async () => {
                            setVipBuyBusy(true);
                            try {
                              await apiRequest('/api/wallet/buy-vip', {
                                method: 'POST',
                                body: { level: cur.level },
                              });
                              onRefreshUser();
                              onToast(`👑 Unlocked ${cur.name} & equipped VIP ${cur.level} Frame!`);
                            } catch (err: any) {
                              onToast(err.message || 'Not enough Real Coins for direct unlock');
                            } finally {
                              setVipBuyBusy(false);
                            }
                          }}
                          className="gold-btn"
                          style={{ width: '100%' }}
                        >
                          {vipBuyBusy
                            ? 'Unlocking...'
                            : `👑 Unlock VIP ${cur.level} Now (${cur.coinThreshold.toLocaleString()} Coins)`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInfoModal(null);
                            onOpenWallet();
                          }}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            borderRadius: 14,
                            border: '1px solid rgba(52,211,153,0.5)',
                            background: 'rgba(16,185,129,0.16)',
                            color: '#6ee7b7',
                            fontSize: 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Or Recharge {cur.coinThreshold.toLocaleString()} Coins (₹{(cur.coinThreshold / 100).toLocaleString()}) via Merchants →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : infoModal === 'privacy' ? (
              <div style={{ marginTop: 4 }}>
                <h3 style={{ margin: '0 0 6px' }}>🛡️ Privacy Policy & Account Safety</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px', lineHeight: 1.5 }}>
                  All connections use encrypted HTTPS (TLS). Microphone access is used strictly during active live voice seats, and optional uploads are stored securely.
                </p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                  <a
                    href={`${getServerBaseUrl() || DEFAULT_CLOUD_SERVER}/privacy`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="emerald-btn"
                    style={{ textDecoration: 'none', padding: '7px 12px', fontSize: 11 }}
                  >
                    Privacy Policy
                  </a>
                  <a
                    href={`${getServerBaseUrl() || DEFAULT_CLOUD_SERVER}/terms`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gold-btn"
                    style={{ textDecoration: 'none', padding: '7px 12px', fontSize: 11 }}
                  >
                    Terms of Service
                  </a>
                  <a
                    href={`${getServerBaseUrl() || DEFAULT_CLOUD_SERVER}/delete-account`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '7px 12px',
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.1)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      color: '#e2e8f0',
                      fontSize: 11,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Deletion Guide
                  </a>
                </div>
                <div
                  style={{
                    borderTop: '1px solid rgba(255,255,255,0.12)',
                    paddingTop: 10,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fca5a5', marginBottom: 4 }}>
                    🗑️ Delete Account Permanently
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 8 }}>
                    Type <strong>DELETE</strong> below to erase your profile, balances, messages, and sessions permanently.
                  </div>
                  <input
                    className="input-sand"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    style={{ marginBottom: 8 }}
                  />
                  <button
                    type="button"
                    disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                    onClick={async () => {
                      setDeleteBusy(true);
                      try {
                        await apiRequest('/api/auth/account', { method: 'DELETE' });
                        removeAccountVaultEntry(user.email);
                        onToast('Account permanently deleted.');
                        setInfoModal(null);
                        onLogout();
                      } catch (err: any) {
                        onToast(err.message || 'Could not delete account');
                      } finally {
                        setDeleteBusy(false);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '9px 14px',
                      borderRadius: 14,
                      border: '1px solid #ef4444',
                      background: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? '#dc2626' : 'rgba(220,38,38,0.2)',
                      color: '#fff',
                      fontWeight: 800,
                      cursor: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {deleteBusy ? 'Deleting...' : 'Permanently Delete My Account'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                <h3 style={{ margin: '0 0 10px' }}>⚙️ {tr('settingsTitle', lang)}</h3>

                {/* 1. App Language Switcher */}
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>🌐 {tr('languageLabel', lang)}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
                  {(
                    [
                      { id: 'en', label: 'English' },
                      { id: 'hi', label: 'हिन्दी' },
                      { id: 'pa', label: 'ਪੰਜਾਬੀ' },
                    ] as Array<{ id: AppLanguage; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={async () => {
                        setAppLanguage(opt.id);
                        try {
                          await apiRequest('/api/auth/privacy', { method: 'PATCH', body: { preferredLanguage: opt.id } });
                          onRefreshUser();
                        } catch {
                          // Local switch still succeeds cleanly
                        }
                        onToast(`Language changed to ${opt.label}`);
                      }}
                      style={{
                        padding: '8px 6px',
                        borderRadius: 12,
                        border: lang === opt.id ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                        background: lang === opt.id ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.06)',
                        color: lang === opt.id ? '#fde047' : '#fff',
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* 2. VIP 3+ & VIP 10 Privacy Toggles */}
                <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(16,185,129,0.35)', borderRadius: 12, padding: 10, marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#6ee7b7', marginBottom: 6 }}>
                    🛡️ VIP Privacy Controls {(user.vipLevel || 0) >= 3 ? `(VIP ${user.vipLevel} Unlocked)` : '(Unlocks at VIP 3)'}
                  </div>
                  {(user.vipLevel || 0) >= 10 ? (
                    <div style={{ fontSize: 11, color: '#fde047', fontWeight: 800, marginBottom: 6 }}>
                      👑 VIP 10 Anti-Kick Protection is Active automatically in all rooms!
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <button
                      type="button"
                      disabled={privacyBusy || (user.vipLevel || 0) < 3}
                      onClick={async () => {
                        setPrivacyBusy(true);
                        try {
                          await apiRequest('/api/auth/privacy', {
                            method: 'PATCH',
                            body: { vipHideProfile: !user.vipHideProfile },
                          });
                          onRefreshUser();
                          onToast(!user.vipHideProfile ? '🔒 VIP Profile Privacy Enabled!' : 'Profile visible publicly');
                        } catch (err: any) {
                          onToast(err.message);
                        } finally {
                          setPrivacyBusy(false);
                        }
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 10,
                        border: '1px solid rgba(255,255,255,0.18)',
                        background: user.vipHideProfile ? 'rgba(16,185,129,0.25)' : 'rgba(0,0,0,0.28)',
                        color: '#fff',
                        fontSize: 11,
                        fontWeight: 800,
                        display: 'flex',
                        justifyContent: 'space-between',
                        cursor: (user.vipLevel || 0) >= 3 ? 'pointer' : 'not-allowed',
                        opacity: (user.vipLevel || 0) >= 3 ? 1 : 0.55,
                      }}
                    >
                      <span>Hide Profile from Lower VIPs</span>
                      <span>{user.vipHideProfile ? 'ON ✓' : 'OFF'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={privacyBusy || (user.vipLevel || 0) < 3}
                      onClick={async () => {
                        setPrivacyBusy(true);
                        try {
                          await apiRequest('/api/auth/privacy', {
                            method: 'PATCH',
                            body: { vipStealthMode: !user.vipStealthMode },
                          });
                          onRefreshUser();
                          onToast(!user.vipStealthMode ? '🕶️ Stealth Visit Mode Enabled!' : 'Stealth Mode OFF');
                        } catch (err: any) {
                          onToast(err.message);
                        } finally {
                          setPrivacyBusy(false);
                        }
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 10,
                        border: '1px solid rgba(255,255,255,0.18)',
                        background: user.vipStealthMode ? 'rgba(168,85,247,0.28)' : 'rgba(0,0,0,0.28)',
                        color: '#fff',
                        fontSize: 11,
                        fontWeight: 800,
                        display: 'flex',
                        justifyContent: 'space-between',
                        cursor: (user.vipLevel || 0) >= 3 ? 'pointer' : 'not-allowed',
                        opacity: (user.vipLevel || 0) >= 3 ? 1 : 0.55,
                      }}
                    >
                      <span>Stealth Profile & Room Mode</span>
                      <span>{user.vipStealthMode ? 'ON ✓' : 'OFF'}</span>
                    </button>
                  </div>
                </div>

                {/* 3. Clear App Cache & Account Deletion */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => {
                      const res = clearAppCacheSafe();
                      const kb = Math.max(1, Math.round(res.freedBytes / 1024));
                      setCacheNotice(`Cleared ${res.clearedKeys} cached entries (~${kb} KB freed)`);
                      onToast(`🧹 App Cache Cleared (~${kb} KB freed)`);
                    }}
                    style={{
                      padding: '9px 8px',
                      borderRadius: 12,
                      border: '1px solid #38bdf8',
                      background: 'rgba(56,189,248,0.16)',
                      color: '#bae6fd',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <AuraIcon name="sparkles" size={13} />
                      <span>{tr('clearCacheBtn', lang)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmText('');
                      setInfoModal('privacy');
                    }}
                    style={{
                      padding: '9px 8px',
                      borderRadius: 12,
                      border: '1px solid #ef4444',
                      background: 'rgba(239,68,68,0.18)',
                      color: '#fca5a5',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <AuraIcon name="lock" size={13} />
                      <span>{tr('deleteAccountBtn', lang)}</span>
                    </span>
                  </button>
                </div>
                {cacheNotice ? (
                  <div style={{ fontSize: 11, color: '#6ee7b7', marginBottom: 10, fontWeight: 700 }}>{cacheNotice}</div>
                ) : null}

                {/* 4. App Look Theme */}
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 600 }}>
                  App Theme Look:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
                  {(
                    [
                      { id: 'damask', label: 'Imperial Damask', icon: 'palace' as AuraIconName, sub: 'Ruby Crimson & Gold', bg: 'linear-gradient(135deg, #6e0f23, #3a0612)' },
                      { id: 'emerald', label: 'Royal Emerald', icon: 'diamond' as AuraIconName, sub: 'Deep Obsidian & Jade', bg: 'linear-gradient(135deg, #0b4a33, #071923)' },
                    ] as Array<{ id: AppThemeId; label: string; icon: AuraIconName; sub: string; bg: string }>
                  ).map((opt) => {
                    const selected = getAppTheme() === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAppTheme(opt.id);
                          onToast(`${opt.label} Activated!`);
                        }}
                        style={{
                          padding: '9px 8px',
                          borderRadius: 12,
                          background: opt.bg,
                          border: selected ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                          boxShadow: selected ? '0 0 14px rgba(253,224,71,0.45)' : 'none',
                          color: '#fff',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: selected ? '#fde047' : '#fff', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <AuraIcon name={opt.icon} size={14} />
                          <span>{opt.label}</span>
                        </div>
                        <div style={{ fontSize: 9, color: '#e2e8f0', marginTop: 2 }}>{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Server URL & App Permissions</div>
                <input
                  className="input-sand"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder={DEFAULT_CLOUD_SERVER}
                  style={{ marginBottom: 10 }}
                />
                <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
                  <button
                    className="emerald-btn"
                    style={{ flex: 1 }}
                    onClick={() => {
                      setServerBaseUrl(serverUrlInput);
                      onToast('Server URL saved!');
                      setInfoModal(null);
                    }}
                  >
                    Save URL
                  </button>
                  <button
                    className="gold-btn"
                    onClick={() => {
                      requestNativePermissions();
                      onToast('Requested Mic & Notification permissions!');
                    }}
                  >
                    🔔 Permissions
                  </button>
                </div>
              </div>
            )}
            <button onClick={() => setInfoModal(null)} className="gold-btn" style={{ width: '100%', marginTop: 10 }}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {/* Edit Profile & KYC Modals (Preserved cleanly) */}
      {editProfileVisible ? (
        <div className="modal-backdrop" onClick={() => setEditProfileVisible(false)}>
          <form className="modal-card" onSubmit={handleSaveProfile} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="edit" size={20} />
              <span>Edit Profile</span>
            </h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Display Name</label>
            <input className="input-sand" value={editName} onChange={(e) => setEditName(e.target.value)} style={{ margin: '4px 0 10px' }} required />
            <label style={{ fontSize: 12, fontWeight: 700 }}>Bio</label>
            <input className="input-sand" value={editBio} onChange={(e) => setEditBio(e.target.value)} style={{ margin: '4px 0 12px' }} />
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setEditProfileVisible(false)} style={{ padding: '10px 18px', borderRadius: 18, border: 'none', background: 'var(--sandstone-muted)', fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" className="emerald-btn" style={{ flex: 1 }}>Save Changes</button>
            </div>
          </form>
        </div>
      ) : null}

      {kycModalVisible ? (
        <div className="modal-backdrop" onClick={() => setKycModalVisible(false)}>
          <form className="modal-card" onSubmit={submitKyc} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="badge_shield" size={20} />
              <span>Creator KYC Verification</span>
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Required before withdrawing Creator Diamonds to your UPI via Cashfree Payouts.
            </p>
            <input className="input-sand" value={panInput} onChange={(e) => setPanInput(e.target.value)} placeholder="PAN Number (e.g. ABCDE1234F)" style={{ marginBottom: 8 }} required />
            <input className="input-sand" value={upiInput} onChange={(e) => setUpiInput(e.target.value)} placeholder="Payout UPI ID (e.g. name@okicici)" style={{ marginBottom: 8 }} required />
            <input className="input-sand" value={bankInput} onChange={(e) => setBankInput(e.target.value)} placeholder="Bank Account (Optional)" style={{ marginBottom: 8 }} />
            <input className="input-sand" value={ifscInput} onChange={(e) => setIfscInput(e.target.value)} placeholder="IFSC Code (Optional)" style={{ marginBottom: 8 }} />
            {kycError ? <div style={{ color: 'var(--danger)', fontSize: 12, textAlign: 'center', marginBottom: 8 }}>{kycError}</div> : null}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setKycModalVisible(false)} style={{ padding: '10px 18px', borderRadius: 18, border: 'none', background: 'var(--sandstone-muted)', fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" disabled={kycBusy} className="emerald-btn" style={{ flex: 1 }}>
                {kycBusy ? 'Saving...' : 'Verify & Save KYC'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {avatarModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setAvatarModalVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '78vh', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ margin: '0 0 6px', color: '#fde047', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="crown" size={20} />
              <span>Profile Portrait Studio</span>
            </h3>
            <p style={{ fontSize: 11.5, color: '#cbd5e1', margin: '0 0 10px' }}>
              Choose a Gemini 3D royal portrait or upload your own picture from gallery.
            </p>
            <label
              className="emerald-btn"
              style={{ width: '100%', textAlign: 'center', marginBottom: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <AuraIcon name="camera" size={16} />
              <span>{uploadingPhoto ? 'Uploading Portrait...' : 'Upload Photo from Phone'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} disabled={uploadingPhoto} style={{ display: 'none' }} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 10 }}>
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => handleAvatarPreset(preset.url)}
                  style={{
                    borderRadius: 14,
                    padding: 8,
                    border: `1.5px solid ${user.avatarUrl === preset.url ? '#34d399' : 'rgba(245,194,66,0.42)'}`,
                    background: 'rgba(15, 20, 42, 0.9)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    color: '#fff',
                  }}
                >
                  <img
                    src={preset.url}
                    alt={preset.name}
                    style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid rgba(245,194,66,0.65)' }}
                  />
                  <div style={{ textAlign: 'left', minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#fde047' }}>{preset.name}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>Gemini Studio</div>
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAvatarModalVisible(false)} className="gold-btn" style={{ width: '100%' }}>
              Done
            </button>
          </div>
        </div>
      ) : null}

      {coverModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setCoverModalVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '78vh', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ margin: '0 0 6px', color: '#fde047', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="cover_gallery" size={20} />
              <span>Profile Cover Art</span>
            </h3>
            <p style={{ fontSize: 11.5, color: '#cbd5e1', margin: '0 0 10px' }}>
              Upload a wide cover photo from your phone or choose a royal Gemini sanctuary theme.
            </p>
            {isSuperAdmin && activeCoverUrl !== SUPER_ADMIN_COVER_URL ? (
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => handleCoverPreset(SUPER_ADMIN_COVER_URL)}
                className="gold-btn"
                style={{ width: '100%', marginBottom: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <AuraIcon name="sparkles" size={16} />
                <span>Restore Overlord Sanctuary Cover</span>
              </button>
            ) : null}
            <label
              className="emerald-btn"
              style={{ width: '100%', textAlign: 'center', marginBottom: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <AuraIcon name="camera" size={16} />
              <span>{uploadingCover ? 'Uploading Cover Art...' : 'Upload Cover Photo from Phone'}</span>
              <input type="file" accept="image/*" onChange={handleCoverUpload} disabled={uploadingCover} style={{ display: 'none' }} />
            </label>
            <div className="scroll-area" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              {[
                ...(isSuperAdmin
                  ? [{ id: 'overlord', name: 'Overlord Sanctuary (Exclusive)', url: SUPER_ADMIN_COVER_URL, tag: 'Overlord' }]
                  : []),
                ...COVER_PRESETS,
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => handleCoverPreset(preset.url)}
                  style={{
                    borderRadius: 12,
                    overflow: 'hidden',
                    border: `2px solid ${user.coverUrl === preset.url ? '#34d399' : 'rgba(245,194,66,0.45)'}`,
                    background: '#0b1022',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <img src={preset.url} alt={preset.name} style={{ width: '100%', height: 68, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: '5px 7px', fontSize: 10.5, fontWeight: 800, color: '#fde047' }}>
                    {preset.name}
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setCoverModalVisible(false)} className="gold-btn" style={{ width: '100%' }}>
              Done
            </button>
          </div>
        </div>
      ) : null}

      <AuraIdentityModal
        visible={auraModalVisible}
        user={user}
        onClose={() => setAuraModalVisible(false)}
        onOpenStoreFrames={() => {
          setAuraModalVisible(false);
          onOpenStore('store');
        }}
        onOpenGames={() => {
          setAuraModalVisible(false);
          onOpenGames();
        }}
        onToast={onToast}
      />
    </div>
  );
}
