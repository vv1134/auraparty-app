import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  apiRequest,
  getRecoveryBlob,
  getStoredToken,
  getWsUrl,
  nativeNotify,
  requestNativePermissions,
  setRecoveryBlob,
  setStoredToken,
} from './api';
import { GlobalBanner, LuckyBag, UserProfile } from './types';
import { SplashScreen } from './components/SplashScreen';
import { AuthView } from './screens/AuthView';
import { PartyView } from './screens/PartyView';
import { DiscoverView } from './screens/DiscoverView';
import { InviteRewardsView } from './screens/InviteRewardsView';
import { MessagesView } from './screens/MessagesView';
import { ProfileView } from './screens/ProfileView';
import { RoomView } from './screens/RoomView';
import { WalletView } from './screens/WalletView';
import { RankingsView } from './screens/RankingsView';
import { AdminView } from './screens/AdminView';
import { StoreView } from './screens/StoreView';
import { HostCenterView } from './screens/HostCenterView';
import { BadgesView } from './screens/BadgesView';
import { GameCenterView } from './components/games/GameCenterView';
import { NotificationOverlay } from './components/NotificationOverlay';
import { WalletIntegrationModal } from './components/WalletIntegrationModal';
import { AuraIcon } from './components/icons/AuraSvgIcons';
import { getNotifyPrefs, playNotificationChime } from './utils/soundFx';

type MainTab = 'party' | 'discover' | 'rewards' | 'message' | 'my';
type Route =
  | { name: 'tabs' }
  | { name: 'room'; roomId: string }
  | { name: 'wallet' }
  | { name: 'rankings'; initialTab: 'gift' | 'cp' | 'family' }
  | { name: 'admin' }
  | { name: 'games'; gameId?: string }
  | { name: 'store'; initialStoreTab?: 'store' | 'love'; initialBackpack?: boolean }
  | { name: 'host_center'; sub?: 'center' | 'data' | 'agency' }
  | { name: 'badges' };

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [splashStatus, setSplashStatus] = useState('Loading AuraParty Experience...');
  const [activeTab, setActiveTab] = useState<MainTab>('party');
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const [toast, setToast] = useState('');
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [globalBanner, setGlobalBanner] = useState<GlobalBanner | null>(null);
  const [luckyBagBanner, setLuckyBagBanner] = useState<LuckyBag | null>(null);
  const [walletNoticeOpen, setWalletNoticeOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const refreshUser = useCallback(async () => {
    const [meRes, msgRes] = await Promise.all([
      apiRequest<{ user: UserProfile; recoveryBlob?: string }>('/api/auth/me'),
      apiRequest<{ unreadCount: number }>('/api/messages/summary').catch(() => ({ unreadCount: 0 })),
    ]);
    setUser(meRes.user);
    if (meRes.recoveryBlob) setRecoveryBlob(meRes.recoveryBlob);
    setUnreadNoticesCount(msgRes.unreadCount || 0);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      const startAt = Date.now();
      const token = getStoredToken();
      const backup = getRecoveryBlob();

      if (!token && !backup) {
        await new Promise((r) => setTimeout(r, 1400));
        if (!cancelled) setLoading(false);
        return;
      }

      const tryRestoreFromBackup = async () => {
        if (!backup) return false;
        if (!cancelled) setSplashStatus('Restoring your account & wallet data...');
        try {
          const restored = await apiRequest<{
            token: string;
            user: UserProfile;
            recoveryBlob: string;
          }>('/api/auth/restore-account', {
            method: 'POST',
            body: { recoveryBlob: backup },
            timeoutMs: 25000,
          });
          setStoredToken(restored.token);
          if (restored.recoveryBlob) setRecoveryBlob(restored.recoveryBlob);
          if (!cancelled) {
            setUser(restored.user);
            showToast('✨ Account & coins restored seamlessly!');
          }
          return true;
        } catch {
          return false;
        }
      };

      // Retry gently if Cloud Server is waking up (Render Free 50s spin-up), never wipe token on 5xx/timeout
      let authenticated = false;
      for (let attempt = 0; attempt < 4 && !cancelled; attempt++) {
        if (attempt > 0) {
          setSplashStatus(`Waking cloud server (${attempt}/3)...`);
          await new Promise((r) => setTimeout(r, 2500));
        } else {
          setSplashStatus('Signing in safely...');
        }

        if (getStoredToken()) {
          try {
            await refreshUser();
            authenticated = true;
            break;
          } catch (err: any) {
            const status = err instanceof ApiError ? err.status : 0;
            if (status === 401 || status === 403) {
              setStoredToken('');
              const ok = await tryRestoreFromBackup();
              authenticated = ok;
              break;
            }
            // Network / 502 / 503 -> retry waking up
          }
        } else if (backup) {
          const ok = await tryRestoreFromBackup();
          if (ok) {
            authenticated = true;
            break;
          }
        }
      }

      const remainingSplash = Math.max(0, 1500 - (Date.now() - startAt));
      if (remainingSplash > 0) {
        await new Promise((r) => setTimeout(r, remainingSplash));
      }
      if (!cancelled) {
        if (!authenticated && !getStoredToken() && !getRecoveryBlob()) {
          setUser(null);
        }
        setLoading(false);
      }
    }

    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [refreshUser, showToast]);

  // Global App-Level WebSocket Listener + Active Time Heartbeat for Milestone Badges
  useEffect(() => {
    if (!user) return;
    if (!user.funCoinsClaimed && !sessionStorage.getItem('auraparty_wallet_notice_seen')) {
      sessionStorage.setItem('auraparty_wallet_notice_seen', '1');
      setWalletNoticeOpen(true);
    }
    const hbTimer = window.setInterval(() => {
      apiRequest<{ newlyUnlocked?: Array<{ name: string }> }>('/api/badges/heartbeat', { method: 'POST' })
        .then((res) => {
          if (res?.newlyUnlocked?.length) {
            showToast(`🏅 Unlocked Badge: ${res.newlyUnlocked[0].name}!`);
            refreshUser();
          }
        })
        .catch(() => {});
    }, 60000);
    requestNativePermissions();
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getWsUrl());
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          const prefs = getNotifyPrefs();

          if (data.type === 'notification_push' && data.notification) {
            setUnreadNoticesCount((c) => c + 1);
            if (prefs.sound) playNotificationChime('general');
            if (prefs.push) {
              nativeNotify(
                data.notification.title || 'AuraParty',
                data.notification.body || '',
                data.notification.category || 'general'
              );
            }
            if (prefs.banners) {
              showToast(`${data.notification.title}: ${data.notification.body}`);
            }
          } else if (data.type === 'global_banner' && data.banner) {
            if (prefs.bigWins && prefs.banners) {
              setGlobalBanner(data.banner);
              setTimeout(() => setGlobalBanner((cur) => (cur?.id === data.banner.id ? null : cur)), 6500);
            }
            if (prefs.sound) {
              playNotificationChime(data.banner.kind === 'big_win' ? 'big_win' : 'general');
            }
            if (prefs.push) {
              nativeNotify(
                data.banner.kind === 'big_win' ? '🏆 Big Win!' : '🎁 Royal Gift!',
                `${data.banner.userName} ${
                  data.banner.kind === 'big_win'
                    ? `won ${(data.banner.amount || 0).toLocaleString()} coins!`
                    : `sent ${data.banner.giftName}!`
                }`,
                data.banner.kind
              );
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };
    } catch {
      // Ignore WS connection error on offline start
    }
    return () => {
      window.clearInterval(hbTimer);
      ws?.close();
    };
  }, [refreshUser, showToast, user]);

  const handleOpenLuckyBag = async (bag: LuckyBag) => {
    try {
      const res = await apiRequest<{ coinsWon: number }>(`/api/rooms/${bag.room_id}/lucky-bag/${bag.id}/open`, {
        method: 'POST',
      });
      setLuckyBagBanner(null);
      refreshUser();
      playNotificationChime('lucky_bag');
      showToast(`🧧 Opened Lucky Bag! You won +${res.coinsWon} Coins!`);
    } catch (err: any) {
      setLuckyBagBanner(null);
      showToast(err.message || 'Lucky bag already claimed');
    }
  };

  const handleNoticeNavigate = (actionRoute: string) => {
    if (actionRoute === 'games') setRoute({ name: 'games' });
    else if (actionRoute === 'wallet') setRoute({ name: 'wallet' });
    else if (actionRoute === 'backpack') setRoute({ name: 'store', initialBackpack: true });
    else if (actionRoute === 'agency') setRoute({ name: 'host_center', sub: 'agency' });
    else if (actionRoute === 'message') setActiveTab('message');
    else if (actionRoute.startsWith('room:')) setRoute({ name: 'room', roomId: actionRoute.slice(5) });
  };

  const handleLogout = () => {
    setStoredToken('');
    setRecoveryBlob('');
    setUser(null);
    setGlobalBanner(null);
    setLuckyBagBanner(null);
    setRoute({ name: 'tabs' });
    setActiveTab('party');
  };

  return (
    <div className="app-viewport">
      <div className="phone-shell">
        {toast ? <div className="toast-banner">{toast}</div> : null}

        {user ? (
          <NotificationOverlay
            banner={globalBanner}
            luckyBagBanner={luckyBagBanner}
            onDismissBanner={() => setGlobalBanner(null)}
            onDismissLuckyBag={() => setLuckyBagBanner(null)}
            onOpenLuckyBag={handleOpenLuckyBag}
            onPlayGame={(gameId) => {
              setGlobalBanner(null);
              setRoute({ name: 'games', gameId });
            }}
            onOpenRoom={(roomId) => {
              setGlobalBanner(null);
              setRoute({ name: 'room', roomId });
            }}
          />
        ) : null}

        {user ? (
          <WalletIntegrationModal
            visible={walletNoticeOpen}
            onClose={() => setWalletNoticeOpen(false)}
            onRefreshUser={refreshUser}
            onToast={showToast}
            currentCoins={user.coinBalance}
            funCoins={user.funCoins || 0}
            funCoinsClaimed={Boolean(user.funCoinsClaimed)}
          />
        ) : null}

        {loading ? (
          <SplashScreen statusText={splashStatus} />
        ) : !user ? (
          <AuthView
            onAuthenticated={(loggedInUser) => {
              setUser(loggedInUser);
              setRoute(
                loggedInUser.role === 'admin' || loggedInUser.role === 'super_admin'
                  ? { name: 'admin' }
                  : { name: 'tabs' }
              );
            }}
          />
        ) : route.name === 'room' ? (
          <RoomView
            roomId={route.roomId}
            user={user}
            onRefreshUser={refreshUser}
            onBack={() => setRoute({ name: 'tabs' })}
            onOpenWallet={() => setRoute({ name: 'wallet' })}
            onOpenStore={(tab) =>
              setRoute({
                name: 'store',
                initialStoreTab: tab === 'love' ? 'love' : 'store',
                initialBackpack: tab === 'backpack',
              })
            }
            onOpenGameCenter={(gameId) => setRoute({ name: 'games', gameId })}
            onLuckyBagEvent={(bag) => {
              setLuckyBagBanner(bag);
              if (bag) playNotificationChime('lucky_bag');
            }}
            onGlobalBannerEvent={(b) => setGlobalBanner(b)}
            onToast={showToast}
          />
        ) : route.name === 'wallet' ? (
          <WalletView
            onBack={() => setRoute({ name: 'tabs' })}
            onRefreshUser={refreshUser}
            onOpenIntegrationModal={() => setWalletNoticeOpen(true)}
            onOpenBadges={() => setRoute({ name: 'badges' })}
            onToast={showToast}
          />
        ) : route.name === 'badges' ? (
          <BadgesView
            user={user}
            onBack={() => setRoute({ name: 'tabs' })}
            onRefreshUser={refreshUser}
            onToast={showToast}
          />
        ) : route.name === 'games' ? (
          <GameCenterView
            user={user}
            initialGameId={route.gameId}
            onRefreshUser={refreshUser}
            onBack={() => setRoute({ name: 'tabs' })}
            onOpenWallet={() => setWalletNoticeOpen(true)}
            onToast={showToast}
          />
        ) : route.name === 'store' ? (
          <StoreView
            user={user}
            initialStoreTab={route.initialStoreTab}
            initialBackpack={route.initialBackpack}
            onBack={() => setRoute({ name: 'tabs' })}
            onRefreshUser={refreshUser}
            onToast={showToast}
          />
        ) : route.name === 'host_center' ? (
          <HostCenterView
            user={user}
            initialSubView={route.sub || 'center'}
            onBack={() => setRoute({ name: 'tabs' })}
            onOpenRoom={(roomId) => setRoute({ name: 'room', roomId })}
            onToast={showToast}
          />
        ) : route.name === 'rankings' ? (
          <RankingsView
            initialTab={route.initialTab}
            onBack={() => setRoute({ name: 'tabs' })}
          />
        ) : route.name === 'admin' && (user.role === 'admin' || user.role === 'super_admin') ? (
          <AdminView
            currentUser={user}
            onBack={() => setRoute({ name: 'tabs' })}
            onToast={showToast}
          />
        ) : (
          <>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {activeTab === 'party' ? (
                <PartyView
                  user={user}
                  onRefreshUser={refreshUser}
                  onOpenRoom={(roomId) => setRoute({ name: 'room', roomId })}
                  onOpenRankings={(initialTab) => setRoute({ name: 'rankings', initialTab })}
                  onOpenGames={(gameId) => setRoute({ name: 'games', gameId })}
                  onOpenStore={() => setRoute({ name: 'store' })}
                  onOpenAgency={() => setRoute({ name: 'host_center', sub: 'agency' })}
                  onOpenFreeCoins={() => setWalletNoticeOpen(true)}
                  onToast={showToast}
                />
              ) : null}

              {activeTab === 'discover' ? (
                <DiscoverView
                  user={user}
                  onRefreshUser={refreshUser}
                  onOpenMessages={() => setActiveTab('message')}
                />
              ) : null}

              {activeTab === 'rewards' ? (
                <InviteRewardsView
                  user={user}
                  onRefreshUser={refreshUser}
                  onOpenWallet={() => setRoute({ name: 'wallet' })}
                  onToast={showToast}
                />
              ) : null}

              {activeTab === 'message' ? (
                <MessagesView
                  user={user}
                  onNavigate={handleNoticeNavigate}
                />
              ) : null}

              {activeTab === 'my' ? (
                <ProfileView
                  user={user}
                  onRefreshUser={refreshUser}
                  onOpenWallet={() => setRoute({ name: 'wallet' })}
                  onOpenAdmin={() => setRoute({ name: 'admin' })}
                  onOpenRankings={(initialTab) => setRoute({ name: 'rankings', initialTab })}
                  onOpenParty={() => setActiveTab('party')}
                  onOpenStore={(tab) =>
                    setRoute({
                      name: 'store',
                      initialStoreTab: tab === 'love' ? 'love' : 'store',
                      initialBackpack: tab === 'backpack',
                    })
                  }
                  onOpenGames={(gameId) => setRoute({ name: 'games', gameId })}
                  onOpenHostCenter={(sub) => setRoute({ name: 'host_center', sub: sub || 'center' })}
                  onOpenBadges={() => setRoute({ name: 'badges' })}
                  onLogout={handleLogout}
                  onToast={showToast}
                />
              ) : null}
            </div>

            {/* Dark Cosmic 5-Tab Bottom Bar with Vector Icons & Elevated Gold Medallion */}
            <nav className="bottom-nav">
              <button
                onClick={() => setActiveTab('party')}
                className={`nav-item ${activeTab === 'party' ? 'active' : ''}`}
              >
                <AuraIcon name="party" size={22} />
                <span>Party</span>
              </button>

              <button
                onClick={() => setActiveTab('discover')}
                className={`nav-item ${activeTab === 'discover' ? 'active' : ''}`}
              >
                <AuraIcon name="discover" size={22} />
                <span>Discover</span>
              </button>

              <button
                onClick={() => setActiveTab('rewards')}
                className={`nav-item ${activeTab === 'rewards' ? 'active' : ''}`}
                aria-label="Invite & Creator Hub"
              >
                <span className={`center-medallion ${activeTab === 'rewards' ? 'active' : ''}`}>
                  $
                </span>
              </button>

              <button
                onClick={() => setActiveTab('message')}
                className={`nav-item ${activeTab === 'message' ? 'active' : ''}`}
              >
                <AuraIcon name="message" size={22} />
                <span>Message</span>
                {unreadNoticesCount > 0 ? (
                  <span className="nav-badge">{unreadNoticesCount > 99 ? '99+' : unreadNoticesCount}</span>
                ) : null}
              </button>

              <button
                onClick={() => setActiveTab('my')}
                className={`nav-item ${activeTab === 'my' ? 'active' : ''}`}
              >
                <AuraIcon name="profile" size={22} />
                <span>My</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
