import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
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
import { AVATAR_PRESETS, AvatarDisplay } from '../components/AvatarDisplay';
import { formatUserLevelBadge, formatUserVipBadge, isAuraInfinity, VipName } from '../components/VipName';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { PullToRefresh } from '../components/PullToRefresh';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIdentityModal } from '../components/AuraIdentityModal';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { computeAuraProfile } from '../utils/profileTier';
import { AppThemeId, getAppTheme, isDarkAppTheme, setAppTheme } from '../utils/appTheme';
import { AppLanguage, clearAppCacheSafe, setAppLanguage, tr, useAppLanguage } from '../utils/i18n';
import {
  isClickSoundEnabled,
  isSoundEnabled,
  playUiClick,
  setClickSoundEnabled,
  setSoundEnabled,
} from '../utils/soundFx';
import { COVER_PRESETS, SUPER_ADMIN_COVER_URL, VIP_TIERS } from '../utils/vipTiers';
import { DiamondExchangeModal } from '../components/DiamondExchangeModal';
import { GopGopCardBanner } from '../components/GopGopCardBanner';
import { hasGopGopCard } from '../utils/sheruUtils';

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
  onOpenFamilies: () => void;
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
  onOpenFamilies,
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
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const lang = useAppLanguage();
  const [previewSvipTier, setPreviewSvipTier] = useState(Math.max(1, user.vipLevel || 1));
  const [vipBuyBusy, setVipBuyBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [clickSfxOn, setClickSfxOn] = useState(() => isClickSoundEnabled());
  const [masterSfxOn, setMasterSfxOn] = useState(() => isSoundEnabled());
  const [cacheNotice, setCacheNotice] = useState('');
  const [serverUrlInput, setServerUrlInput] = useState(getServerBaseUrl() || DEFAULT_CLOUD_SERVER);
  const [activeTheme, setActiveTheme] = useState<AppThemeId>(() => getAppTheme());
  const [relData, setRelData] = useState<{ active: any[]; incoming: any[] }>({ active: [], incoming: [] });
  const [profileViewsVisible, setProfileViewsVisible] = useState(false);
  const [profileViewsList, setProfileViewsList] = useState<any[]>([]);
  const [totalProfileViews, setTotalProfileViews] = useState(0);
  const [blockedUsersVisible, setBlockedUsersVisible] = useState(false);
  const [blockedUsersList, setBlockedUsersList] = useState<any[]>([]);

  const loadProfileViewsCount = useCallback(async () => {
    try {
      const res = await apiRequest<{ views: any[]; totalViews: number }>('/api/auth/profile-views');
      setProfileViewsList(res.views || []);
      setTotalProfileViews(Number(res.totalViews || 0));
    } catch {
      // ignore
    }
  }, []);

  const loadBlockedUsers = useCallback(async () => {
    try {
      const res = await apiRequest<{ blockedUsers: any[] }>('/api/auth/blocks');
      setBlockedUsersList(res.blockedUsers || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadProfileViewsCount().catch(() => {});
  }, [loadProfileViewsCount]);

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

  // Feature Hub App Icons (Hide Host Center / Agency behind the scenes)
  const featureHub: Array<{ icon: AuraIconName; label: string; onClick: () => void }> = [
    { icon: 'level', label: 'Level', onClick: () => setInfoModal('level') },
    { icon: 'store', label: 'Store', onClick: () => onOpenStore('store') },
    { icon: 'tasks', label: 'Tasks', onClick: onOpenParty },
    { icon: 'palace', label: 'Family', onClick: onOpenFamilies },
    { icon: 'vip', label: 'VIP', onClick: () => setInfoModal('vip') },
    { icon: 'relationship', label: 'CP', onClick: () => onOpenRankings('cp') },
    { icon: 'backpack', label: 'Backpack', onClick: () => onOpenStore('backpack') },
    { icon: 'gamepad', label: 'Games', onClick: () => onOpenGames() },
    { icon: 'ludo_dice', label: 'Ludo', onClick: () => onOpenGames('ludo') },
    { icon: 'badge_shield', label: 'Badges', onClick: onOpenBadges },
  ];

  const menuItems: Array<{ icon: AuraIconName; label: string; badge?: string; onPress: () => void }> = [
    {
      icon: 'mic',
      label: 'My Live Rooms',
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
  const isSheruDon = hasGopGopCard(user);
  const activeFrameId = user.equippedFrame || (isSuperAdmin ? 'vip_frame_super_admin' : undefined);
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
        position: 'relative',
        background: 'var(--app-bg, var(--bg-light))',
        color: 'var(--text-ink)',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={16} />

      <PullToRefresh
        onRefresh={async () => {
          await Promise.all([onRefreshUser(), loadRel()]);
          onToast('Profile refreshed');
        }}
        style={{ position: 'relative', zIndex: 1, padding: '0 0 86px' }}
      >
        {/* Top Photographic Cover Hero Banner */}
        <div
          style={{
            position: 'relative',
            paddingBottom: 30,
            borderBottomLeftRadius: 26,
            borderBottomRightRadius: 26,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              zIndex: 0,
              overflow: 'hidden',
            }}
          >
            <img
              src={activeCoverUrl}
              alt=""
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.85,
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(15, 23, 42, 0.28) 0%, rgba(15, 23, 42, 0.62) 55%, rgba(15, 23, 42, 0.92) 100%)',
              }}
            />
          </div>

          {/* Icon-Only Cover Art Camera Button & Top-Right Quick Theme + Tools */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 'calc(12px + env(safe-area-inset-top, 0px)) 14px 6px',
            }}
          >
            <button
              type="button"
              onClick={() => setCoverModalVisible(true)}
              aria-label="Change Cover Art"
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(15, 23, 42, 0.56)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.22)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <AuraIcon name="camera" size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  const next: AppThemeId = isDarkAppTheme(activeTheme) ? 'pearl' : 'nocturne';
                  setAppTheme(next);
                  setActiveTheme(next);
                  onToast(next === 'pearl' ? 'Daylight Pearl Enabled' : 'Nocturne Dark Enabled');
                }}
                aria-label={isDarkAppTheme(activeTheme) ? 'Switch to Daylight Pearl' : 'Switch to Nocturne Dark'}
                title={isDarkAppTheme(activeTheme) ? 'Daylight Mode' : 'Dark Mode'}
                style={{
                  height: 36,
                  padding: '0 11px',
                  borderRadius: 999,
                  background: 'rgba(15, 23, 42, 0.58)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                {isDarkAppTheme(activeTheme) ? <Sun size={14} color="#fde047" /> : <Moon size={14} color="#93c5fd" />}
                <span>{isDarkAppTheme(activeTheme) ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditName(user.name);
                  setEditBio(user.bio || '');
                  setEditProfileVisible(true);
                }}
                aria-label="Edit Profile"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: 'rgba(15, 23, 42, 0.56)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <AuraIcon name="edit" size={18} />
              </button>
              <button
                type="button"
                onClick={() => setInfoModal('server')}
                aria-label="Settings"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: 'rgba(15, 23, 42, 0.56)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <AuraIcon name="settings" size={18} />
              </button>
            </div>
          </div>

          {/* Side-by-Side Hero Row */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: '8px 16px 6px',
            }}
          >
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
                flexShrink: 0,
              }}
              aria-label="Change Profile Photo"
            >
              <AvatarDisplay
                avatarUrl={user.avatarUrl}
                size={68}
                frameId={activeFrameId}
                micWaveId={user.equippedMicWave}
                userLevel={user.userLevel}
                reserveFrameSpace
              />
            </button>

            <div style={{ flex: 1, minWidth: 0, color: '#ffffff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 18, fontWeight: 700, color: '#ffffff' }}>
                <VipName name={user.name} vipLevel={user.vipLevel} role={user.role} uid={user.uid} showBadge />
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.16)',
                    color: '#e2e8f0',
                  }}
                >
                  {user.gender === 'female' ? 'F' : 'M'} • IN
                </span>
                <BadgeChip badgeId={user.equippedBadge || user.badges?.[0]?.badge_id} compact />
              </div>

              <button
                type="button"
                onClick={copyId}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#bfdbfe',
                  fontSize: 12,
                  fontWeight: 600,
                  padding: 0,
                  marginTop: 4,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <span>ID: {user.customUid || user.uid}</span>
                <AuraIcon name="copy" size={13} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 7 }}>
                <span
                  style={{
                    background: isAuraInfinity(user.role, user.uid)
                      ? 'linear-gradient(135deg, rgba(16,185,129,0.35), rgba(245,194,66,0.35))'
                      : 'rgba(37, 99, 235, 0.36)',
                    border: isAuraInfinity(user.role, user.uid)
                      ? '1px solid #fde047'
                      : '1px solid rgba(147, 197, 253, 0.5)',
                    color: isAuraInfinity(user.role, user.uid) ? '#fef08a' : '#eff6ff',
                    borderRadius: 999,
                    padding: '2px 8px',
                    fontSize: 10,
                    fontWeight: isAuraInfinity(user.role, user.uid) ? 800 : 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <AuraIcon name="level" size={11} /> {formatUserLevelBadge(user.userLevel, user.role, user.uid)}
                </span>
                <span style={{ background: 'rgba(234,88,12,0.32)', border: '1px solid rgba(251,146,60,0.5)', color: '#fed7aa', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <AuraIcon name="heart" size={11} /> {formatUserVipBadge(user.vipLevel, user.role, user.uid)}
                </span>
                <span style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fde047', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 600 }}>
                  {isAuraInfinity(user.role, user.uid) ? '∞ Authority' : `${user.xp.toLocaleString()} XP`}
                </span>
              </div>

              {!isAuraInfinity(user.role, user.uid) ? (
                <div style={{ marginTop: 7, maxWidth: 210 }}>
                  <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${xpProgressPct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'linear-gradient(90deg, #fde047, #34d399)',
                        transition: 'width 0.4s ease',
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Floating Clean Stats Dock */}
        <div
          className="card-white"
          style={{
            position: 'relative',
            zIndex: 3,
            margin: '-18px 14px 12px',
            padding: '12px 10px',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            textAlign: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-ink)' }}>{user.charmScore.toLocaleString()}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>Charm</div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-ink)' }}>{user.followCount ?? 0}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>Following</div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-ink)' }}>{user.fansCount ?? 0}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>Fans</div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-ink)' }}>{relData.active.length ?? 0}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginTop: 2 }}>Friends</div>
          </div>
        </div>

        <div style={{ padding: '0 14px', position: 'relative', zIndex: 2 }}>
          {/* SVIP / Living Aura Horizontal Gradient Pill Banner */}
          <div
            style={{
              background: 'linear-gradient(120deg, #1e3a8a 0%, #2563eb 56%, #0f172a 100%)',
              borderRadius: 18,
              padding: '11px 14px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginBottom: 10,
              boxShadow: '0 10px 24px rgba(37, 99, 235, 0.22)',
            }}
          >
            <button
              type="button"
              onClick={() => setAuraModalVisible(true)}
              style={{ background: 'none', border: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: 10, color: '#fff', cursor: 'pointer', textAlign: 'left', flex: 1, minWidth: 0 }}
            >
              <AuraIcon name="crown" size={34} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>VIP &amp; Living Aura</div>
                <div style={{ fontSize: 11, color: '#dbeafe', fontWeight: 500, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {auraTier.auraScore.toLocaleString()} Aura • {auraTier.auraElement}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('vip')}
              style={{
                background: 'rgba(255, 255, 255, 0.18)',
                border: '1px solid rgba(255,255,255,0.28)',
                borderRadius: 999,
                padding: '6px 12px',
                color: '#fef08a',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Get VIP
            </button>
          </div>

          {/* Twin Real Coins & Fun Play Coin Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
            <button
              type="button"
              onClick={onOpenWallet}
              style={{
                background: 'linear-gradient(135deg, #16a34a 0%, #065f46 100%)',
                borderRadius: 16,
                padding: '13px 14px',
                border: '1px solid rgba(52, 211, 153, 0.35)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <AuraIcon name="coin" size={30} />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.1 }}>
                    {user.coinBalance.toLocaleString()}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#d1fae5', fontWeight: 500, marginTop: 2 }}>
                    {isSheruDon ? 'Earned Coins (∞ Gop Card)' : 'Real Coins'}
                  </div>
                </div>
              </div>
              <span style={{ fontSize: 16, color: '#d1fae5' }}>›</span>
            </button>

            <button
              type="button"
              onClick={onOpenWallet}
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #1e3a8a 100%)',
                borderRadius: 16,
                padding: '13px 14px',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <AuraIcon name="fun_coin" size={30} />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.1 }}>{(user.funCoins || 0).toLocaleString()}</div>
                  <div style={{ fontSize: 10.5, color: '#e0f2fe', fontWeight: 500, marginTop: 2 }}>Fun Wallet</div>
                </div>
              </div>
              <span style={{ fontSize: 16, color: '#e0f2fe' }}>›</span>
            </button>
          </div>

          {/* Creator Diamonds Balance & Instant Exchange Card */}
          <button
            type="button"
            onClick={() => setExchangeOpen(true)}
            style={{
              width: '100%',
              background: 'linear-gradient(120deg, #0e7490 0%, #0369a1 100%)',
              borderRadius: 16,
              padding: '11px 14px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginBottom: 12,
              cursor: 'pointer',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <AuraIcon name="diamond" size={28} />
              <div style={{ textAlign: 'left', minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.1, color: '#ffffff' }}>
                  {(user.diamondBalance || 0).toLocaleString()} <span style={{ fontSize: 11, fontWeight: 600, color: '#bae6fd' }}>Diamonds</span>
                </div>
                <div style={{ fontSize: 10.5, color: '#e0f2fe', marginTop: 2 }}>
                  5 💎 = 1 Real Coin • 1 💎 = 5 Fun Coins
                </div>
              </div>
            </div>
            <span
              style={{
                background: '#ffffff',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: 11,
                fontWeight: 800,
                color: '#0369a1',
                flexShrink: 0,
              }}
            >
              Exchange ⇄
            </span>
          </button>

          {isSheruDon ? (
            <GopGopCardBanner
              uid={user.customUid || user.uid || '58731334'}
              onOpenStore={() => onOpenStore('store')}
              onOpenVip={() => {
                setPreviewSvipTier(10);
                setInfoModal('vip');
              }}
            />
          ) : null}

          {/* Clean 4-Column Feature App Icon Grid inside Card */}
          <div
            className="card-white"
            style={{
              padding: '14px 8px',
              marginBottom: 12,
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              rowGap: 16,
              columnGap: 6,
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
                  gap: 5,
                  padding: '2px',
                }}
              >
                <AuraIcon name={item.icon} size={34} />
                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>{item.label}</span>
              </button>
            ))}
          </div>

          {user.role === 'admin' || user.role === 'super_admin' ? (
            <button
              onClick={onOpenAdmin}
              className="card-white"
              style={{
                width: '100%',
                marginBottom: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <AuraIcon name="badge_shield" size={30} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-royal)' }}>Admin Control Panel</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>Review KYC, Payouts, Orders &amp; Rooms</div>
              </div>
              <span style={{ fontSize: 18, color: 'var(--accent-royal)' }}>›</span>
            </button>
          ) : null}

          {onOpenPublicProfile ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 8, marginBottom: 10 }}>
              <button
                type="button"
                onClick={() => onOpenPublicProfile(user.id)}
                style={{
                  padding: '10px 10px',
                  borderRadius: 14,
                  background: 'var(--surface-card)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                  color: 'var(--accent-royal)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Public Profile &amp; Wall ›
              </button>
              <button
                type="button"
                onClick={() => {
                  loadProfileViewsCount();
                  setProfileViewsVisible(true);
                }}
                style={{
                  padding: '10px 10px',
                  borderRadius: 14,
                  background: 'var(--surface-card)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                  color: 'var(--text-emerald)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                👀 Visitors ({totalProfileViews})
              </button>
            </div>
          ) : null}
        </div>

        {/* Linked Relationships Dual-DP Showcase & Incoming Bond Invites */}
        <div style={{ padding: '0 14px' }}>
        {relData.incoming.length > 0 ? (
          <div className="card-white" style={{ marginBottom: 10, borderColor: 'var(--accent-royal)' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-royal)', marginBottom: 8 }}>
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
                  borderTop: '1px solid var(--divider)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AvatarDisplay avatarUrl={inv.from_avatar} size={34} />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-ink)' }}>
                      {inv.from_name} → <span style={{ color: 'var(--accent-royal)' }}>{inv.rel_type.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Gift value: {inv.coin_cost.toLocaleString()} Coins</div>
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
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent-gold)', marginBottom: 8 }}>
              CP, FAMILY &amp; BEST FRIENDSHIPS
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
                      background: 'var(--surface-muted)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-ink)',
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
                      <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--accent-royal)' }}>{relTitle}</div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {rel.partner_name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        </div>

        {/* Live Event Banner + Bottom Menu */}
        <div style={{ padding: '0 14px' }}>
        <button
          onClick={() => onOpenGames('greedy_cat')}
          style={{
            width: '100%',
            borderRadius: 18,
            padding: '12px 14px',
            marginBottom: 12,
            background: 'linear-gradient(110deg, #1d4ed8 0%, #0284c7 62%, #0f172a 100%)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            textAlign: 'left',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AuraIcon name="sparkles" size={14} />
              <span>LIVE Event: Greedy Cat 45x + Lucky Star!</span>
            </div>
            <div style={{ fontSize: 11, color: '#e0f2fe', fontWeight: 500, marginTop: 2 }}>Tap to enter Game Center (Coins or Free Practice)</div>
          </div>
          <AuraIcon name="gamepad" size={28} />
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
                color: 'var(--text-ink)',
              }}
            >
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-subtle)',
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
                    background: 'var(--accent-royal-soft)',
                    border: '1px solid var(--accent-royal-border)',
                    color: 'var(--accent-royal)',
                    fontSize: 11,
                    fontWeight: 700,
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
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Sign Out
        </button>
        </div>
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
                  Current: <strong>{formatUserLevelBadge(user.userLevel, user.role, user.uid)} ({isAuraInfinity(user.role, user.uid) ? 'Aura Super Admin Infinity' : auraTier.tierName})</strong>
                  {!isAuraInfinity(user.role, user.uid) ? (
                    <> • XP: <strong>{user.xp.toLocaleString()}</strong> / {auraTier.nextLevelXp.toLocaleString()} • Wagered: <strong>{(user.totalWagered || 0).toLocaleString()} Coins</strong></>
                  ) : ' • All Features, Rooms & Privileges Permanently Unlocked'}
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
                const unlocked = isAuraInfinity(user.role, user.uid) || (user.vipLevel || 0) >= cur.level;
                const progressPct = isAuraInfinity(user.role, user.uid) ? 100 : Math.min(100, Math.round((curPoints / cur.coinThreshold) * 100));
                return (
                  <div style={{ textAlign: 'center', maxHeight: '72vh', overflowY: 'auto' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 5, marginBottom: 10 }}>
                      {VIP_TIERS.map((tier) => (
                        <button
                          key={tier.level}
                          type="button"
                          onClick={() => setPreviewSvipTier(tier.level)}
                          style={{
                            padding: '4px 4px',
                            borderRadius: 999,
                            border: previewSvipTier === tier.level ? '1.5px solid var(--accent-royal)' : '1px solid var(--border-subtle)',
                            background: previewSvipTier === tier.level ? tier.color : (user.vipLevel || 0) >= tier.level ? 'rgba(16,185,129,0.18)' : 'var(--surface-muted)',
                            color: previewSvipTier === tier.level ? (tier.level >= 7 ? '#1c1917' : '#ffffff') : (user.vipLevel || 0) >= tier.level ? 'var(--text-emerald)' : 'var(--text-ink)',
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
                        Your Tier: <strong>{formatUserVipBadge(user.vipLevel, user.role, user.uid)}</strong>
                        {!isAuraInfinity(user.role, user.uid) ? (
                          <> • Recharged: <strong>{curPoints.toLocaleString()}</strong> / {cur.coinThreshold.toLocaleString()} 🪙 ({cur.shortLabel})</>
                        ) : ' • Unlimited Infinity VIP Access'}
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
                            background: 'var(--surface-muted)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 10,
                            padding: '7px 10px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: 'var(--text-ink)',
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
                        {isSheruDon ? (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                            <button
                              type="button"
                              disabled={vipBuyBusy}
                              onClick={async () => {
                                setVipBuyBusy(true);
                                try {
                                  await apiRequest('/api/wallet/buy-vip', {
                                    method: 'POST',
                                    body: { level: cur.level, paymentMode: 'coins' },
                                  });
                                  onRefreshUser();
                                  onToast(`👑 Unlocked ${cur.name} with Earned Coins!`);
                                } catch (err: any) {
                                  onToast(err.message || 'Not enough Real Coins');
                                } finally {
                                  setVipBuyBusy(false);
                                }
                              }}
                              className="emerald-btn"
                              style={{ fontSize: 11, padding: '9px 6px' }}
                            >
                              {vipBuyBusy ? '...' : `🪙 ${(cur.coinThreshold / 1000000).toFixed(0)}M Coins`}
                            </button>
                            <button
                              type="button"
                              disabled={vipBuyBusy}
                              onClick={async () => {
                                setVipBuyBusy(true);
                                try {
                                  await apiRequest('/api/wallet/buy-vip', {
                                    method: 'POST',
                                    body: { level: cur.level, paymentMode: 'gop_card' },
                                  });
                                  onRefreshUser();
                                  onToast(`👑 Gop Gop Card unlocked VIP ${cur.level} (0 🪙)!`);
                                } catch (err: any) {
                                  onToast(err.message || 'Could not unlock VIP');
                                } finally {
                                  setVipBuyBusy(false);
                                }
                              }}
                              className="gold-btn"
                              style={{ fontSize: 11, padding: '9px 6px' }}
                            >
                              {vipBuyBusy ? '...' : `👑 Gop Card (0 🪙)`}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={vipBuyBusy}
                            onClick={async () => {
                              setVipBuyBusy(true);
                              try {
                                await apiRequest('/api/wallet/buy-vip', {
                                  method: 'POST',
                                  body: { level: cur.level, paymentMode: 'coins' },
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
                        )}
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
                            border: '1px solid rgba(16,185,129,0.45)',
                            background: 'rgba(16,185,129,0.12)',
                            color: 'var(--text-emerald)',
                            fontSize: 11,
                            fontWeight: 700,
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
              <div style={{ marginTop: 4, color: 'var(--text-ink)' }}>
                <h3 style={{ margin: '0 0 6px', color: 'var(--text-ink)' }}>🛡️ Privacy Policy &amp; Account Safety</h3>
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
                      background: 'var(--surface-muted)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-ink)',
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
                    borderTop: '1px solid var(--divider)',
                    paddingTop: 10,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--danger)', marginBottom: 4 }}>
                    🗑️ Delete Account Permanently
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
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
                      border: '1px solid var(--danger)',
                      background: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? '#dc2626' : 'var(--danger-soft)',
                      color: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? '#ffffff' : 'var(--danger)',
                      fontWeight: 800,
                      cursor: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {deleteBusy ? 'Deleting...' : 'Permanently Delete My Account'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ maxHeight: '72vh', overflowY: 'auto', color: 'var(--text-ink)' }}>
                <h3 style={{ margin: '0 0 10px', color: 'var(--text-ink)' }}>⚙️ {tr('settingsTitle', lang)}</h3>

                {/* 1. App Language Switcher */}
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>🌐 {tr('languageLabel', lang)}</div>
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
                        border: lang === opt.id ? '1.5px solid var(--accent-royal)' : '1px solid var(--border-subtle)',
                        background: lang === opt.id ? 'var(--accent-royal-soft)' : 'var(--surface-muted)',
                        color: lang === opt.id ? 'var(--accent-royal)' : 'var(--text-ink)',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* 1.5 Sound & Tactile Click Feedback */}
                <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border-subtle)', borderRadius: 14, padding: '10px 12px', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-royal)', marginBottom: 8 }}>
                    Audio &amp; Tactile Feedback
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                      onClick={() => {
                        const next = !clickSfxOn;
                        setClickSoundEnabled(next);
                        setClickSfxOn(next);
                        if (next && masterSfxOn) playUiClick();
                        onToast(next ? 'Button Click Sounds ON!' : 'Button Click Sounds OFF');
                      }}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-ink)',
                        cursor: 'pointer',
                      }}
                    >
                      <span>Button &amp; Tab Click Sounds</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={clickSfxOn}
                        data-checked={clickSfxOn ? 'true' : 'false'}
                        className="ap-switch"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = !clickSfxOn;
                          setClickSoundEnabled(next);
                          setClickSfxOn(next);
                          if (next && masterSfxOn) playUiClick();
                          onToast(next ? 'Button Click Sounds ON!' : 'Button Click Sounds OFF');
                        }}
                      >
                        <span className="ap-switch-thumb" />
                      </button>
                    </div>
                    <div
                      onClick={() => {
                        const next = !masterSfxOn;
                        setSoundEnabled(next);
                        setMasterSfxOn(next);
                        if (next && clickSfxOn) playUiClick();
                        onToast(next ? 'Master App & Game SFX ON!' : 'Master App & Game SFX Muted');
                      }}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-ink)',
                        cursor: 'pointer',
                      }}
                    >
                      <span>Master Sound &amp; Game SFX</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={masterSfxOn}
                        data-checked={masterSfxOn ? 'true' : 'false'}
                        className="ap-switch"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = !masterSfxOn;
                          setSoundEnabled(next);
                          setMasterSfxOn(next);
                          if (next && clickSfxOn) playUiClick();
                          onToast(next ? 'Master App & Game SFX ON!' : 'Master App & Game SFX Muted');
                        }}
                      >
                        <span className="ap-switch-thumb" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. VIP 3+ & VIP 10 Privacy Toggles */}
                <div style={{ background: 'var(--surface-muted)', border: '1px solid var(--border-subtle)', borderRadius: 14, padding: '10px 12px', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-emerald)', marginBottom: 8 }}>
                    VIP Privacy Controls {(user.vipLevel || 0) >= 3 ? `(VIP ${user.vipLevel} Unlocked)` : '(Unlocks at VIP 3)'}
                  </div>
                  {(user.vipLevel || 0) >= 10 ? (
                    <div style={{ fontSize: 11, color: 'var(--accent-gold)', fontWeight: 700, marginBottom: 8 }}>
                      VIP 10 Anti-Kick Protection is Active automatically in all rooms!
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-ink)',
                        opacity: (user.vipLevel || 0) >= 3 ? 1 : 0.55,
                      }}
                    >
                      <span>Hide Profile from Lower VIPs</span>
                      <button
                        type="button"
                        role="switch"
                        disabled={privacyBusy || (user.vipLevel || 0) < 3}
                        aria-checked={Boolean(user.vipHideProfile)}
                        data-checked={user.vipHideProfile ? 'true' : 'false'}
                        className="ap-switch"
                        onClick={async () => {
                          setPrivacyBusy(true);
                          try {
                            await apiRequest('/api/auth/privacy', {
                              method: 'PATCH',
                              body: { vipHideProfile: !user.vipHideProfile },
                            });
                            onRefreshUser();
                            onToast(!user.vipHideProfile ? 'VIP Profile Privacy Enabled!' : 'Profile visible publicly');
                          } catch (err: any) {
                            onToast(err.message);
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                      >
                        <span className="ap-switch-thumb" />
                      </button>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-ink)',
                        opacity: (user.vipLevel || 0) >= 3 ? 1 : 0.55,
                      }}
                    >
                      <span>Stealth Profile &amp; Room Mode</span>
                      <button
                        type="button"
                        role="switch"
                        disabled={privacyBusy || (user.vipLevel || 0) < 3}
                        aria-checked={Boolean(user.vipStealthMode)}
                        data-checked={user.vipStealthMode ? 'true' : 'false'}
                        className="ap-switch"
                        onClick={async () => {
                          setPrivacyBusy(true);
                          try {
                            await apiRequest('/api/auth/privacy', {
                              method: 'PATCH',
                              body: { vipStealthMode: !user.vipStealthMode },
                            });
                            onRefreshUser();
                            onToast(!user.vipStealthMode ? 'Stealth Visit Mode Enabled!' : 'Stealth Mode OFF');
                          } catch (err: any) {
                            onToast(err.message);
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                      >
                        <span className="ap-switch-thumb" />
                      </button>
                    </div>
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
                      border: '1px solid var(--accent-royal-border)',
                      background: 'var(--accent-royal-soft)',
                      color: 'var(--accent-royal)',
                      fontSize: 11,
                      fontWeight: 700,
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
                      border: '1px solid var(--danger)',
                      background: 'var(--danger-soft)',
                      color: 'var(--danger)',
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
                  <div style={{ fontSize: 11, color: 'var(--text-emerald)', marginBottom: 10, fontWeight: 700 }}>{cacheNotice}</div>
                ) : null}

                {/* 4. App Look Theme */}
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 700 }}>
                  App Theme Look:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
                  {(
                    [
                      { id: 'pearl', label: 'Daylight Pearl', icon: 'sparkles' as AuraIconName, sub: 'Clean Porcelain Light', bg: 'linear-gradient(135deg, #ffffff, #e2e8f0)', light: true },
                      { id: 'nocturne', label: 'Nocturne Dark', icon: 'crown' as AuraIconName, sub: 'Obsidian & Royal Blue', bg: 'linear-gradient(135deg, #1e293b, #090c14)', light: false },
                      { id: 'emerald', label: 'Royal Emerald', icon: 'diamond' as AuraIconName, sub: 'Deep Jade & Gold', bg: 'linear-gradient(135deg, #0b4a33, #071923)', light: false },
                      { id: 'damask', label: 'Imperial Damask', icon: 'palace' as AuraIconName, sub: 'Crimson & Baroque Gold', bg: 'linear-gradient(135deg, #6e0f23, #3a0612)', light: false },
                    ] as Array<{ id: AppThemeId; label: string; icon: AuraIconName; sub: string; bg: string; light: boolean }>
                  ).map((opt) => {
                    const selected = activeTheme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAppTheme(opt.id);
                          setActiveTheme(opt.id);
                          onToast(`${opt.label} Activated!`);
                        }}
                        style={{
                          padding: '9px 8px',
                          borderRadius: 12,
                          background: opt.bg,
                          border: selected ? '2px solid #2563eb' : '1px solid var(--border-strong)',
                          boxShadow: selected ? '0 0 0 2px rgba(37,99,235,0.22)' : 'none',
                          color: opt.light ? '#0f172a' : '#ffffff',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: opt.light ? (selected ? '#2563eb' : '#0f172a') : (selected ? '#fde047' : '#ffffff'), display: 'flex', alignItems: 'center', gap: 5 }}>
                          <AuraIcon name={opt.icon} size={14} />
                          <span>{opt.label}</span>
                        </div>
                        <div style={{ fontSize: 9.5, color: opt.light ? '#475569' : '#cbd5e1', marginTop: 2 }}>{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Server URL &amp; App Permissions</div>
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
                <button
                  type="button"
                  onClick={() => {
                    setInfoModal(null);
                    loadBlockedUsers();
                    setBlockedUsersVisible(true);
                  }}
                  style={{
                    width: '100%',
                    marginTop: 8,
                    padding: '9px 10px',
                    borderRadius: 12,
                    border: '1px solid rgba(248,113,113,0.45)',
                    background: 'rgba(239,68,68,0.12)',
                    color: '#fca5a5',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  🚫 Manage Blocked Users
                </button>
              </div>
            )}
            <button onClick={() => setInfoModal(null)} className="royal-btn" style={{ width: '100%', marginTop: 10 }}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {profileViewsVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setProfileViewsVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '74vh', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15, color: 'var(--text-ink)' }}>👀 Who Viewed My Profile ({totalProfileViews})</strong>
              <button type="button" onClick={() => setProfileViewsVisible(false)} style={{ background: 'none', border: 'none', fontSize: 18, color: 'var(--text-muted)', cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {profileViewsList.length === 0 ? (
                <div style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)', padding: 24 }}>No recent visitors recorded yet.</div>
              ) : (
                profileViewsList.map((v) => (
                  <button
                    key={v.viewer_id}
                    type="button"
                    onClick={() => {
                      setProfileViewsVisible(false);
                      onOpenPublicProfile?.(v.viewer_id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'var(--surface-muted)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-ink)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <AvatarDisplay avatarUrl={v.avatar_url} size={38} frameId={v.equipped_frame} userLevel={v.user_level} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>
                        <VipName name={v.name} vipLevel={v.vip_level} role={v.role} uid={v.uid} />
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        Viewed {v.view_count}× • {new Date(v.last_viewed_at).toLocaleDateString()}
                      </div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-royal)' }}>View ›</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {blockedUsersVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setBlockedUsersVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '70vh', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15, color: 'var(--text-ink)' }}>🚫 Blocked Accounts ({blockedUsersList.length})</strong>
              <button type="button" onClick={() => setBlockedUsersVisible(false)} style={{ background: 'none', border: 'none', fontSize: 18, color: 'var(--text-muted)', cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {blockedUsersList.length === 0 ? (
                <div style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)', padding: 24 }}>You haven&apos;t blocked anyone.</div>
              ) : (
                blockedUsersList.map((b) => (
                  <div
                    key={b.blocked_id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'var(--surface-muted)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <AvatarDisplay avatarUrl={b.avatar_url} size={36} userLevel={b.user_level} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-ink)' }}>{b.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>UID: {b.custom_uid || b.uid}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/auth/block/${b.blocked_id}`, {
                            method: 'POST',
                            body: { blocked: false },
                          });
                          setBlockedUsersList((prev) => prev.filter((x) => x.blocked_id !== b.blocked_id));
                          onToast(`Unblocked ${b.name}`);
                        } catch (err: any) {
                          onToast(err.message || 'Could not unblock');
                        }
                      }}
                      className="emerald-btn"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Edit Profile & KYC Modals */}
      {editProfileVisible ? (
        <div className="modal-backdrop" onClick={() => setEditProfileVisible(false)}>
          <form className="modal-card" onSubmit={handleSaveProfile} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--text-ink)' }}>
              <AuraIcon name="edit" size={20} />
              <span>Edit Profile</span>
            </h3>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Display Name</label>
            <input className="input-sand" value={editName} onChange={(e) => setEditName(e.target.value)} style={{ margin: '4px 0 10px' }} required />
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Bio</label>
            <input className="input-sand" value={editBio} onChange={(e) => setEditBio(e.target.value)} style={{ margin: '4px 0 12px' }} />
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setEditProfileVisible(false)} style={{ padding: '10px 18px', borderRadius: 18, border: '1px solid var(--border-subtle)', background: 'var(--surface-muted)', color: 'var(--text-ink)', fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" className="royal-btn" style={{ flex: 1 }}>Save Changes</button>
            </div>
          </form>
        </div>
      ) : null}

      {kycModalVisible ? (
        <div className="modal-backdrop" onClick={() => setKycModalVisible(false)}>
          <form className="modal-card" onSubmit={submitKyc} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--text-ink)' }}>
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
              <button type="button" onClick={() => setKycModalVisible(false)} style={{ padding: '10px 18px', borderRadius: 18, border: '1px solid var(--border-subtle)', background: 'var(--surface-muted)', color: 'var(--text-ink)', fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" disabled={kycBusy} className="royal-btn" style={{ flex: 1 }}>
                {kycBusy ? 'Saving...' : 'Verify & Save KYC'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {avatarModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setAvatarModalVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '78vh', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ margin: '0 0 6px', color: 'var(--text-ink)', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="crown" size={20} />
              <span>Profile Portrait Studio</span>
            </h3>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 10px' }}>
              Choose a 3D royal portrait or upload your own picture from gallery.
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
                    border: `1.5px solid ${user.avatarUrl === preset.url ? 'var(--emerald-mid)' : 'var(--border-subtle)'}`,
                    background: 'var(--surface-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    color: 'var(--text-ink)',
                  }}
                >
                  <img
                    src={preset.url}
                    alt={preset.name}
                    style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--gold-border)' }}
                  />
                  <div style={{ textAlign: 'left', minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-ink)' }}>{preset.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Portrait Studio</div>
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAvatarModalVisible(false)} className="royal-btn" style={{ width: '100%' }}>
              Done
            </button>
          </div>
        </div>
      ) : null}

      {coverModalVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setCoverModalVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '78vh', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ margin: '0 0 6px', color: 'var(--text-ink)', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AuraIcon name="cover_gallery" size={20} />
              <span>Profile Cover Art</span>
            </h3>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 10px' }}>
              Upload a wide cover photo from your phone or choose a sanctuary theme.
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
                    border: `2px solid ${user.coverUrl === preset.url ? 'var(--emerald-mid)' : 'var(--border-subtle)'}`,
                    background: '#0f172a',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <img src={preset.url} alt={preset.name} style={{ width: '100%', height: 68, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: '5px 7px', fontSize: 10.5, fontWeight: 700, color: '#fef08a' }}>
                    {preset.name}
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setCoverModalVisible(false)} className="royal-btn" style={{ width: '100%' }}>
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

      <DiamondExchangeModal
        visible={exchangeOpen}
        onClose={() => setExchangeOpen(false)}
        diamondBalance={user.diamondBalance || 0}
        coinBalance={user.coinBalance || 0}
        funCoins={user.funCoins || 0}
        onSuccess={onRefreshUser}
        onToast={onToast}
      />
    </div>
  );
}
