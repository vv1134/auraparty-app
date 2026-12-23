import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  apiRequest,
  getRecoveryBlob,
  getStoredToken,
  getWsUrl,
  listSavedAccountVaultEntries,
  nativeHapticTap,
  nativeNotify,
  notifyNativeAppReady,
  requestNativePermissions,
  saveAccountVaultEntry,
  setRecoveryBlob,
  setStoredToken,
} from './api';
import { AvatarDisplay } from './components/AvatarDisplay';
import { GiftItem, GlobalBanner, LuckyBag, UserProfile } from './types';
import { SplashScreen } from './components/SplashScreen';
import { AuthView } from './screens/AuthView';
import { PartyView, renderRoomLogo } from './screens/PartyView';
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
import { FamilyView } from './screens/FamilyView';
import { BadgesView } from './screens/BadgesView';
import { GameCenterView } from './components/games/GameCenterView';
import { NotificationOverlay } from './components/NotificationOverlay';
import { WalletIntegrationModal } from './components/WalletIntegrationModal';
import { UserProfileModal } from './components/UserProfileModal';
import { DirectChatModal, ChatPeer } from './components/DirectChatModal';
import { GiftModal } from './components/GiftModal';
import { AuraIcon } from './components/icons/AuraSvgIcons';
import { getNotifyPrefs, playNotificationChime } from './utils/soundFx';
import { AppThemeId, getAppTheme } from './utils/appTheme';
import { hasGopGopCard } from './utils/sheruUtils';
import { setAppLanguage, tr, useAppLanguage } from './utils/i18n';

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
  | { name: 'families' }
  | { name: 'badges' };

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [splashStatus, setSplashStatus] = useState('Initializing secure vault');
  const [splashProgress, setSplashProgress] = useState(18);
  const [slowBoot, setSlowBoot] = useState(false);
  const [bootSeq, setBootSeq] = useState(0);
  const [activeTab, setActiveTab] = useState<MainTab>('party');
  const [visitedTabs, setVisitedTabs] = useState<Record<MainTab, boolean>>({
    party: true,
    discover: false,
    rewards: false,
    message: false,
    my: false,
  });
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const [toast, setToast] = useState('');
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [globalBanner, setGlobalBanner] = useState<GlobalBanner | null>(null);
  const [luckyBagBanner, setLuckyBagBanner] = useState<LuckyBag | null>(null);
  const [walletNoticeOpen, setWalletNoticeOpen] = useState(false);

  // Global v7.0 Profile, Live 1v1 Chat & Direct Gift Modal State
  const [profileTargetId, setProfileTargetId] = useState<string | null>(null);
  const [profileRoomMod, setProfileRoomMod] = useState<{
    roomId: string;
    seatNumber: number;
    isLocked?: boolean;
    onUpdated?: () => void;
  } | null>(null);
  const [chatPeer, setChatPeer] = useState<ChatPeer | null>(null);
  const [directGiftRecipient, setDirectGiftRecipient] = useState<{
    id: string;
    name: string;
    avatar_url?: string;
    user_level?: number;
  } | null>(null);
  const [giftCatalog, setGiftCatalog] = useState<GiftItem[]>([]);
  const [activeRoom, setActiveRoom] = useState<{ id: string; title: string; avatar: string } | null>(null);
  const [roomMinimized, setRoomMinimized] = useState(false);
  const [minBubblePos, setMinBubblePos] = useState<{ right: number; bottom: number }>({ right: 12, bottom: 76 });
  const lang = useAppLanguage();
  const dragRef = useRef<{ startX: number; startY: number; startRight: number; startBottom: number } | null>(null);
  const wasDraggedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const openLiveRoom = useCallback((roomId: string) => {
    setActiveRoom((prev) =>
      prev?.id === roomId ? prev : { id: roomId, title: 'Live Room', avatar: '/assets/avatars/avatar_overlord.jpg' }
    );
    setRoomMinimized(false);
    setRoute({ name: 'tabs' });
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const handleExitRoom = useCallback(() => {
    setActiveRoom(null);
    setRoomMinimized(false);
  }, []);

  const handleMinimizeRoom = useCallback((info: { id: string; title: string; avatar: string }) => {
    setActiveRoom(info);
    setRoomMinimized(true);
  }, []);

  const handleOpenWalletFromRoom = useCallback(() => {
    setRoomMinimized(true);
    setRoute({ name: 'wallet' });
  }, []);

  const handleOpenStoreFromRoom = useCallback((tab?: 'store' | 'love' | 'backpack') => {
    setRoomMinimized(true);
    setRoute({
      name: 'store',
      initialStoreTab: tab === 'love' ? 'love' : 'store',
      initialBackpack: tab === 'backpack',
    });
  }, []);

  const handleOpenGamesFromRoom = useCallback((gameId?: string) => {
    setRoomMinimized(true);
    setRoute({ name: 'games', gameId });
  }, []);

  const handleLuckyBagEvent = useCallback((bag: LuckyBag | null) => {
    setLuckyBagBanner(bag);
    if (bag) playNotificationChime('lucky_bag');
  }, []);

  const handleGlobalBannerEvent = useCallback((b: GlobalBanner) => {
    setGlobalBanner(b);
  }, []);

  const refreshUser = useCallback(async () => {
    const [meRes, msgRes] = await Promise.all([
      apiRequest<{ user: UserProfile; recoveryBlob?: string }>('/api/auth/me'),
      apiRequest<{ unreadCount: number }>('/api/messages/summary').catch(() => ({ unreadCount: 0 })),
    ]);
    setUser(meRes.user);
    if (meRes.user.preferredLanguage) {
      setAppLanguage(meRes.user.preferredLanguage);
    }
    if (meRes.recoveryBlob) {
      setRecoveryBlob(meRes.recoveryBlob);
      saveAccountVaultEntry(meRes.user, meRes.recoveryBlob);
    }
    setUnreadNoticesCount(msgRes.unreadCount || 0);
  }, []);

  const openProfile = useCallback(
    (
      userIdOrUid: string,
      seatMod?: { roomId: string; seatNumber: number; isLocked?: boolean; onUpdated?: () => void }
    ) => {
      setProfileRoomMod(seatMod || null);
      setProfileTargetId(userIdOrUid);
    },
    []
  );

  const openChatPeer = useCallback(
    (
      peer: Partial<ChatPeer> & {
        id: string;
        name: string;
        avatarUrl?: string;
        userLevel?: number;
        vipLevel?: number;
      }
    ) => {
      setChatPeer({
        id: peer.id,
        uid: peer.uid,
        name: peer.name,
        avatar_url: peer.avatar_url ?? peer.avatarUrl,
        user_level: peer.user_level ?? peer.userLevel,
        vip_level: peer.vip_level ?? peer.vipLevel,
        equipped_frame: peer.equipped_frame,
        equipped_badge: peer.equipped_badge,
      });
    },
    []
  );

  const selectTab = useCallback((nextTab: MainTab) => {
    setActiveTab((prev) => {
      if (prev !== nextTab) nativeHapticTap();
      return nextTab;
    });
    setVisitedTabs((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
  }, []);

  useEffect(() => {
    notifyNativeAppReady();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      const startAt = Date.now();
      setSplashProgress(22);
      setSplashStatus('Checking secure vault');
      const token = getStoredToken();
      const savedEntries = listSavedAccountVaultEntries();
      const backup = getRecoveryBlob() || savedEntries[0]?.recoveryBlob || '';

      if (!token && !backup) {
        setSplashProgress(75);
        setSplashStatus('Preparing royal stage');
        await new Promise((r) => setTimeout(r, 620));
        if (!cancelled) {
          setSplashProgress(100);
          setLoading(false);
        }
        return;
      }

      const tryRestoreFromBackup = async () => {
        if (!backup) return false;
        if (!cancelled) {
          setSplashProgress(58);
          setSplashStatus('Restoring account & wallet');
        }
        try {
          const restored = await apiRequest<{
            token: string;
            user: UserProfile;
            recoveryBlob: string;
          }>('/api/auth/restore-account', {
            method: 'POST',
            body: { recoveryBlob: backup },
            timeoutMs: 30000,
          });
          setStoredToken(restored.token);
          if (restored.recoveryBlob) {
            setRecoveryBlob(restored.recoveryBlob);
            saveAccountVaultEntry(restored.user, restored.recoveryBlob);
          }
          if (!cancelled) {
            setUser(restored.user);
            setSplashProgress(96);
            showToast('Account & wallet restored seamlessly!');
          }
          return true;
        } catch {
          return false;
        }
      };

      // Tolerate up to ~50s Render Free cold start so user sessions never get lost on server spin-up
      let authenticated = false;
      for (let attempt = 0; attempt < 11 && !cancelled; attempt++) {
        if (attempt >= 2 && !cancelled) setSlowBoot(true);
        if (attempt > 0) {
          setSplashProgress(Math.min(82, 42 + attempt * 4));
          setSplashStatus(`Connecting to AuraParty Cloud (${attempt}/10)`);
          await new Promise((r) => setTimeout(r, 3500));
        } else {
          setSplashProgress(48);
          setSplashStatus('Syncing profile & balance');
        }

        if (getStoredToken()) {
          try {
            await refreshUser();
            if (!cancelled) {
              setSplashProgress(95);
              setSplashStatus('Entering live stage');
            }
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

      const remainingSplash = Math.max(0, 750 - (Date.now() - startAt));
      if (remainingSplash > 0) {
        await new Promise((r) => setTimeout(r, remainingSplash));
      }
      if (!cancelled) {
        setSplashProgress(100);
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
  }, [bootSeq, refreshUser, showToast]);

  // Global App-Level WebSocket Listener + Active Time Heartbeat for Milestone Badges
  const userIdRef = useRef<string>('');
  userIdRef.current = user?.id || '';

  useEffect(() => {
    if (!user?.id) return;
    if ((!user.welcomeCoinsClaimed || !user.funCoinsClaimed) && !sessionStorage.getItem('auraparty_wallet_notice_seen')) {
      sessionStorage.setItem('auraparty_wallet_notice_seen', '1');
      setWalletNoticeOpen(true);
    }
    apiRequest<{ gifts: GiftItem[] }>('/api/gifts')
      .then((res) => setGiftCatalog(res.gifts || []))
      .catch(() => {});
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
    let disposed = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let backoffMs = 900;

    const connectWs = () => {
      if (disposed) return;
      try {
        ws = new WebSocket(getWsUrl());
        (window as any).__AURAPARTY_SEND_WS__ = (payload: Record<string, unknown>) => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(payload));
            return true;
          }
          return false;
        };
        ws.onopen = () => {
          backoffMs = 900;
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 22000);
        };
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
            } else if (data.type === 'dm_message' && data.message) {
              window.dispatchEvent(new CustomEvent('auraparty-dm', { detail: data.message }));
              if (prefs.sound) playNotificationChime('general');
              if (prefs.push && data.message.sender_id !== userIdRef.current) {
                nativeNotify('New Direct Message', data.message.content || 'You received a message', 'dm');
              }
              if (prefs.banners && data.message.sender_id !== userIdRef.current) {
                showToast(`DM: ${data.message.content}`);
              }
            } else if (data.type === 'multiplayer_table' || data.type === 'multiplayer_refresh' || data.type === 'multiplayer_invite') {
              window.dispatchEvent(new CustomEvent('auraparty_mp_event', { detail: data }));
            } else if (data.type === 'mp_live_event') {
              window.dispatchEvent(new CustomEvent('auraparty_mp_live', { detail: data }));
            }
          } catch {
            // Ignore malformed frame
          }
        };
        ws.onclose = () => {
          if (pingTimer) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!disposed) {
            reconnectTimer = window.setTimeout(connectWs, backoffMs);
            backoffMs = Math.min(5000, Math.round(backoffMs * 1.5));
          }
        };
        ws.onerror = () => {
          try {
            ws?.close();
          } catch {
            // ignore
          }
        };
      } catch {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connectWs, backoffMs);
        }
      }
    };
    connectWs();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      window.clearInterval(hbTimer);
      delete (window as any).__AURAPARTY_SEND_WS__;
      ws?.close();
    };
  }, [refreshUser, showToast, user?.funCoinsClaimed, user?.id]);

  // Android Hardware / Gesture Back Handler (prevents WebView reload or blank screens)
  useEffect(() => {
    (window as any).__AURAPARTY_HANDLE_BACK__ = () => {
      if (directGiftRecipient) {
        setDirectGiftRecipient(null);
        return true;
      }
      if (chatPeer) {
        setChatPeer(null);
        return true;
      }
      if (profileTargetId) {
        setProfileTargetId(null);
        return true;
      }
      if (walletNoticeOpen) {
        setWalletNoticeOpen(false);
        return true;
      }
      if (activeRoom && !roomMinimized) {
        if ((window as any).__AURAPARTY_ROOM_BACK__ && (window as any).__AURAPARTY_ROOM_BACK__()) {
          return true;
        }
        setRoomMinimized(true);
        return true;
      }
      if ((window as any).__AURAPARTY_VIEW_BACK__ && (window as any).__AURAPARTY_VIEW_BACK__()) {
        return true;
      }
      if (route.name !== 'tabs') {
        setRoute({ name: 'tabs' });
        return true;
      }
      if (activeTab !== 'party') {
        selectTab('party');
        return true;
      }
      return false;
    };
    return () => {
      delete (window as any).__AURAPARTY_HANDLE_BACK__;
    };
  }, [activeRoom, activeTab, chatPeer, directGiftRecipient, profileTargetId, roomMinimized, route.name, selectTab, walletNoticeOpen]);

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
    else if (actionRoute === 'agency') setRoute({ name: 'wallet' });
    else if (actionRoute === 'families') setRoute({ name: 'families' });
    else if (actionRoute === 'message') selectTab('message');
    else if (actionRoute.startsWith('room:')) openLiveRoom(actionRoute.slice(5));
  };

  const handleLogout = () => {
    setStoredToken('');
    setRecoveryBlob('');
    setActiveRoom(null);
    setRoomMinimized(false);
    setUser(null);
    setGlobalBanner(null);
    setLuckyBagBanner(null);
    setRoute({ name: 'tabs' });
    setActiveTab('party');
    setVisitedTabs({ party: true, discover: false, rewards: false, message: false, my: false });
  };

  const [appTheme, setAppThemeState] = useState<AppThemeId>(() => getAppTheme());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appTheme);
  }, [appTheme]);

  useEffect(() => {
    const onThemeChange = () => setAppThemeState(getAppTheme());
    window.addEventListener('auraparty_theme_change', onThemeChange);
    return () => window.removeEventListener('auraparty_theme_change', onThemeChange);
  }, []);

  return (
    <div className="app-viewport">
      <div className="phone-shell" data-theme={appTheme}>
        {toast ? (
          <div className="toast-banner" role="status" aria-live="polite">
            <AuraIcon name="sparkles" size={14} />
            <span>{toast}</span>
          </div>
        ) : null}

        {user ? (
          <UserProfileModal
            targetIdOrUid={profileTargetId}
            currentUserId={user.id}
            roomModeration={
              profileRoomMod
                ? {
                    isHostOrAdmin: true,
                    seatNumber: profileRoomMod.seatNumber,
                    isLocked: profileRoomMod.isLocked,
                    onKickSeat: async (seatNum) => {
                      await apiRequest(`/api/rooms/${profileRoomMod.roomId}/kick-seat`, {
                        method: 'POST',
                        body: { seatNumber: seatNum },
                      });
                      setProfileTargetId(null);
                      profileRoomMod.onUpdated?.();
                      showToast(`Removed speaker from seat #${seatNum}`);
                    },
                    onLockSeat: async (seatNum, lock) => {
                      await apiRequest(`/api/rooms/${profileRoomMod.roomId}/seat-control`, {
                        method: 'POST',
                        body: { seatNumber: seatNum, action: lock ? 'lock' : 'unlock' },
                      });
                      profileRoomMod.onUpdated?.();
                      showToast(`Seat #${seatNum} ${lock ? 'locked' : 'unlocked'}`);
                    },
                  }
                : undefined
            }
            onClose={() => {
              setProfileTargetId(null);
              setProfileRoomMod(null);
            }}
            onSelectUser={(nextId) => {
              setProfileRoomMod(null);
              setProfileTargetId(nextId);
            }}
            onStartChat={(peer) => openChatPeer(peer)}
            onSendGiftToUser={(recipient) =>
              setDirectGiftRecipient({
                id: recipient.id,
                name: recipient.name,
                avatar_url: recipient.avatar_url,
              })
            }
            onRefreshSelf={refreshUser}
            onToast={showToast}
          />
        ) : null}

        {user ? (
          <DirectChatModal
            peer={chatPeer}
            currentUserId={user.id}
            onClose={() => setChatPeer(null)}
            onOpenProfile={(peerId) => {
              setChatPeer(null);
              openProfile(peerId);
            }}
            onToast={showToast}
          />
        ) : null}

        {user && directGiftRecipient ? (
          <GiftModal
            visible={Boolean(directGiftRecipient)}
            onClose={() => setDirectGiftRecipient(null)}
            gifts={giftCatalog}
            seats={[]}
            currentUserId={user.id}
            coinBalance={user.coinBalance}
            hasGopGopCard={hasGopGopCard(user)}
            directRecipient={directGiftRecipient}
            onOpenWallet={() => {
              setDirectGiftRecipient(null);
              setRoute({ name: 'wallet' });
            }}
            onSendGift={async ({ recipientId, giftId, quantity, paymentMode }) => {
              await apiRequest('/api/gifts/send', {
                method: 'POST',
                body: { roomId: 'direct', recipientId, giftId, quantity, paymentMode },
              });
              await refreshUser();
              showToast(`Sent gift to ${directGiftRecipient.name}!`);
            }}
          />
        ) : null}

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
              openLiveRoom(roomId);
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
            welcomeCoinsClaimed={Boolean(user.welcomeCoinsClaimed)}
            funCoins={user.funCoins || 0}
            funCoinsClaimed={Boolean(user.funCoinsClaimed)}
          />
        ) : null}

        {user && activeRoom ? (
          <div
            data-theme="nocturne"
            className={!roomMinimized ? 'ap-page-enter' : undefined}
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: roomMinimized ? -1 : 180,
              display: 'flex',
              flexDirection: 'column',
              background: '#060811',
              color: 'var(--text-ink)',
              opacity: roomMinimized ? 0 : 1,
              pointerEvents: roomMinimized ? 'none' : 'auto',
            }}
          >
            <RoomView
              roomId={activeRoom.id}
              user={user}
              onRefreshUser={refreshUser}
              onBack={handleExitRoom}
              onMinimize={handleMinimizeRoom}
              onOpenWallet={handleOpenWalletFromRoom}
              onOpenStore={handleOpenStoreFromRoom}
              onOpenGameCenter={handleOpenGamesFromRoom}
              onLuckyBagEvent={handleLuckyBagEvent}
              onGlobalBannerEvent={handleGlobalBannerEvent}
              onOpenProfile={openProfile}
              onToast={showToast}
            />
          </div>
        ) : null}

        {user && activeRoom && roomMinimized ? (
          <div
            onPointerDown={(e) => {
              wasDraggedRef.current = false;
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                startRight: minBubblePos.right,
                startBottom: minBubblePos.bottom,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d) return;
              const dx = e.clientX - d.startX;
              const dy = e.clientY - d.startY;
              if (Math.hypot(dx, dy) >= 5) {
                wasDraggedRef.current = true;
                const parentEl = e.currentTarget.parentElement;
                const maxR = Math.max(8, (parentEl?.clientWidth || window.innerWidth) - 70);
                const maxB = Math.max(12, (parentEl?.clientHeight || window.innerHeight) - 74);
                setMinBubblePos({
                  right: Math.max(8, Math.min(maxR, d.startRight - dx)),
                  bottom: Math.max(12, Math.min(maxB, d.startBottom - dy)),
                });
              }
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            style={{
              position: 'absolute',
              right: minBubblePos.right,
              bottom: minBubblePos.bottom,
              zIndex: 165,
              width: 62,
              height: 62,
              borderRadius: '50%',
              touchAction: 'none',
              userSelect: 'none',
              willChange: 'right, bottom',
              cursor: 'grab',
            }}
          >
            <div className="minimized-room-ring" />
            <button
              type="button"
              aria-label={`Return to ${activeRoom.title}`}
              onClick={() => {
                if (wasDraggedRef.current) {
                  wasDraggedRef.current = false;
                  return;
                }
                setRoomMinimized(false);
              }}
              style={{
                position: 'relative',
                width: 62,
                height: 62,
                borderRadius: '50%',
                border:
                  appTheme === 'pearl'
                    ? '2px solid rgba(255, 255, 255, 0.96)'
                    : appTheme === 'nocturne'
                    ? '2px solid rgba(96, 165, 250, 0.85)'
                    : '2px solid #fde047',
                background:
                  appTheme === 'pearl'
                    ? 'linear-gradient(145deg, #2563eb, #1d4ed8)'
                    : appTheme === 'nocturne'
                    ? 'linear-gradient(150deg, #172554, #0f172a)'
                    : appTheme === 'damask'
                    ? 'linear-gradient(150deg, #5e0c1f, #2b040c)'
                    : '#062c22',
                padding: 3,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow:
                  appTheme === 'pearl'
                    ? '0 10px 26px rgba(15, 23, 42, 0.28), 0 0 18px rgba(37, 99, 235, 0.35)'
                    : '0 8px 24px rgba(0, 0, 0, 0.72), 0 0 18px rgba(59, 130, 246, 0.42)',
                cursor: 'pointer',
              }}
            >
              <div
                className="minimized-room-spin"
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {renderRoomLogo(activeRoom.avatar, undefined, 54, 'circle')}
              </div>
              <span
                style={{
                  position: 'absolute',
                  bottom: 2,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(6, 78, 59, 0.92)',
                  color: '#6ee7b7',
                  border: '1px solid rgba(52, 211, 153, 0.7)',
                  borderRadius: 999,
                  fontSize: 7.5,
                  fontWeight: 900,
                  padding: '0 5px',
                  lineHeight: '12px',
                  letterSpacing: 0.4,
                }}
              >
                LIVE
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setActiveRoom(null);
                setRoomMinimized(false);
              }}
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                borderRadius: '50%',
                border: '1.5px solid #fecaca',
                background: 'linear-gradient(135deg, #ef4444, #991b1b)',
                color: '#fff',
                fontSize: 11,
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
                cursor: 'pointer',
                zIndex: 4,
              }}
              title="Leave Minimized Room"
            >
              ✕
            </button>
          </div>
        ) : null}

        {loading ? (
          <SplashScreen
            statusText={splashStatus}
            progress={splashProgress}
            slowNotice={slowBoot}
            onRetryNow={() => {
              setSlowBoot(false);
              setBootSeq((s) => s + 1);
            }}
          />
        ) : !user ? (
          <div key="auth" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <AuthView
              onAuthenticated={(loggedInUser) => {
                setUser(loggedInUser);
                setVisitedTabs({ party: true, discover: false, rewards: false, message: false, my: false });
                setRoute(
                  loggedInUser.role === 'admin' || loggedInUser.role === 'super_admin'
                    ? { name: 'admin' }
                    : { name: 'tabs' }
                );
              }}
            />
          </div>
        ) : route.name === 'wallet' ? (
          <div key="wallet" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <WalletView
              onBack={() => setRoute({ name: 'tabs' })}
              onRefreshUser={refreshUser}
              onOpenIntegrationModal={() => setWalletNoticeOpen(true)}
              onOpenBadges={() => setRoute({ name: 'badges' })}
              onOpenAgency={() => setRoute({ name: 'host_center', sub: 'agency' })}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'badges' ? (
          <div key="badges" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <BadgesView
              user={user}
              onBack={() => setRoute({ name: 'tabs' })}
              onRefreshUser={refreshUser}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'games' ? (
          <div key="games" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <GameCenterView
              user={user}
              initialGameId={route.gameId}
              onRefreshUser={refreshUser}
              onBack={() => setRoute({ name: 'tabs' })}
              onOpenWallet={() => setWalletNoticeOpen(true)}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'store' ? (
          <div key="store" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <StoreView
              user={user}
              initialStoreTab={route.initialStoreTab}
              initialBackpack={route.initialBackpack}
              onBack={() => setRoute({ name: 'tabs' })}
              onRefreshUser={refreshUser}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'host_center' ? (
          <div key="host_center" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <HostCenterView
              user={user}
              initialSubView={route.sub || 'center'}
              onBack={() => setRoute({ name: 'tabs' })}
              onOpenRoom={(roomId) => openLiveRoom(roomId)}
              onOpenWallet={() => setRoute({ name: 'wallet' })}
              onRefreshUser={refreshUser}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'families' ? (
          <div key="families" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <FamilyView
              user={user}
              onBack={() => setRoute({ name: 'tabs' })}
              onOpenRoom={(roomId) => openLiveRoom(roomId)}
              onRefreshUser={refreshUser}
              onToast={showToast}
            />
          </div>
        ) : route.name === 'rankings' ? (
          <div key="rankings" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <RankingsView
              initialTab={route.initialTab}
              onBack={() => setRoute({ name: 'tabs' })}
              onOpenProfile={(id) => openProfile(id)}
              onOpenRoom={(roomId) => openLiveRoom(roomId)}
            />
          </div>
        ) : route.name === 'admin' && (user.role === 'admin' || user.role === 'super_admin') ? (
          <div key="admin" className="ap-page-enter" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <AdminView
              currentUser={user}
              onBack={() => setRoute({ name: 'tabs' })}
              onToast={showToast}
            />
          </div>
        ) : (
          <>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
              {visitedTabs.party ? (
                <div
                  className={activeTab === 'party' ? 'ap-tab-enter' : undefined}
                  style={{ display: activeTab === 'party' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                  <PartyView
                    user={user}
                    onRefreshUser={refreshUser}
                    onOpenRoom={(roomId) => openLiveRoom(roomId)}
                    onOpenRankings={(initialTab) => setRoute({ name: 'rankings', initialTab })}
                    onOpenGames={(gameId) => setRoute({ name: 'games', gameId })}
                    onOpenStore={() => setRoute({ name: 'store' })}
                    onOpenFamilies={() => setRoute({ name: 'families' })}
                    onOpenFreeCoins={() => setWalletNoticeOpen(true)}
                    onOpenProfile={(id) => openProfile(id)}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {visitedTabs.discover ? (
                <div
                  className={activeTab === 'discover' ? 'ap-tab-enter' : undefined}
                  style={{ display: activeTab === 'discover' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                  <DiscoverView
                    user={user}
                    onRefreshUser={refreshUser}
                    onOpenMessages={() => selectTab('message')}
                    onOpenProfile={(id) => openProfile(id)}
                    onStartChat={openChatPeer}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {visitedTabs.rewards ? (
                <div
                  className={activeTab === 'rewards' ? 'ap-tab-enter' : undefined}
                  style={{ display: activeTab === 'rewards' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                  <InviteRewardsView
                    user={user}
                    onRefreshUser={refreshUser}
                    onOpenWallet={() => setRoute({ name: 'wallet' })}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {visitedTabs.message ? (
                <div
                  className={activeTab === 'message' ? 'ap-tab-enter' : undefined}
                  style={{ display: activeTab === 'message' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                  <MessagesView
                    user={user}
                    onNavigate={handleNoticeNavigate}
                    onOpenProfile={(id) => openProfile(id)}
                    onStartChat={openChatPeer}
                  />
                </div>
              ) : null}

              {visitedTabs.my ? (
                <div
                  className={activeTab === 'my' ? 'ap-tab-enter' : undefined}
                  style={{ display: activeTab === 'my' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                  <ProfileView
                    user={user}
                    onRefreshUser={refreshUser}
                    onOpenWallet={() => setRoute({ name: 'wallet' })}
                    onOpenAdmin={() => setRoute({ name: 'admin' })}
                    onOpenRankings={(initialTab) => setRoute({ name: 'rankings', initialTab })}
                    onOpenParty={() => selectTab('party')}
                    onOpenStore={(tab) =>
                      setRoute({
                        name: 'store',
                        initialStoreTab: tab === 'love' ? 'love' : 'store',
                        initialBackpack: tab === 'backpack',
                      })
                    }
                    onOpenGames={(gameId) => setRoute({ name: 'games', gameId })}
                    onOpenHostCenter={(sub) => setRoute({ name: 'host_center', sub: sub || 'center' })}
                    onOpenFamilies={() => setRoute({ name: 'families' })}
                    onOpenBadges={() => setRoute({ name: 'badges' })}
                    onOpenPublicProfile={(id) => openProfile(id)}
                    onLogout={handleLogout}
                    onToast={showToast}
                  />
                </div>
              ) : null}
            </div>

            {/* App 5-Tab Bottom Dock with Vector Icons & Elevated Gold Medallion */}
            <nav className="bottom-nav">
              <button
                onClick={() => selectTab('party')}
                className={`nav-item ${activeTab === 'party' ? 'active' : ''}`}
              >
                {activeTab === 'party' ? <span className="nav-active-pill" /> : null}
                <AuraIcon name="party" size={22} />
                <span>{tr('tabParty', lang)}</span>
              </button>

              <button
                onClick={() => selectTab('discover')}
                className={`nav-item ${activeTab === 'discover' ? 'active' : ''}`}
              >
                {activeTab === 'discover' ? <span className="nav-active-pill" /> : null}
                <AuraIcon name="reel" size={22} />
                <span>{tr('tabDiscover', lang)}</span>
              </button>

              <button
                onClick={() => selectTab('rewards')}
                className={`nav-item ${activeTab === 'rewards' ? 'active' : ''}`}
                aria-label="Invite & Creator Hub"
              >
                <span className={`center-medallion ${activeTab === 'rewards' ? 'active' : ''}`}>
                  <AuraIcon name="center_orb" size={44} />
                </span>
              </button>

              <button
                onClick={() => selectTab('message')}
                className={`nav-item ${activeTab === 'message' ? 'active' : ''}`}
              >
                {activeTab === 'message' ? <span className="nav-active-pill" /> : null}
                <AuraIcon name="message" size={22} />
                <span>{tr('tabMessage', lang)}</span>
                {unreadNoticesCount > 0 ? (
                  <span className="nav-badge">{unreadNoticesCount > 99 ? '99+' : unreadNoticesCount}</span>
                ) : null}
              </button>

              <button
                onClick={() => selectTab('my')}
                className={`nav-item ${activeTab === 'my' ? 'active' : ''}`}
              >
                {activeTab === 'my' ? <span className="nav-active-pill" /> : null}
                <AuraIcon name="profile" size={22} />
                <span>{tr('tabMy', lang)}</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
