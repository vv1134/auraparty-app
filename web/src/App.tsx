import { useCallback, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from './api';
import { UserProfile } from './types';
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

type MainTab = 'party' | 'discover' | 'rewards' | 'message' | 'my';
type Route =
  | { name: 'tabs' }
  | { name: 'room'; roomId: string }
  | { name: 'wallet' }
  | { name: 'rankings'; initialTab: 'gift' | 'cp' | 'family' }
  | { name: 'admin' };

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('party');
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
    setUser(res.user);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    refreshUser()
      .catch(() => setStoredToken(''))
      .finally(() => setLoading(false));
  }, [refreshUser]);

  const handleLogout = () => {
    setStoredToken('');
    setUser(null);
    setRoute({ name: 'tabs' });
    setActiveTab('party');
  };

  return (
    <div className="app-viewport">
      <div className="phone-shell">
        {toast ? <div className="toast-banner">{toast}</div> : null}

        {loading ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(160deg, #042116 0%, #0a3d2a 100%)',
              color: 'var(--gold-light)',
            }}
          >
            <div style={{ fontSize: 38, marginBottom: 10 }}>👑</div>
            <div style={{ fontWeight: 800 }}>Loading AuraParty...</div>
          </div>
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
            onToast={showToast}
          />
        ) : route.name === 'wallet' ? (
          <WalletView
            onBack={() => setRoute({ name: 'tabs' })}
            onRefreshUser={refreshUser}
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

              {activeTab === 'message' ? <MessagesView user={user} /> : null}

              {activeTab === 'my' ? (
                <ProfileView
                  user={user}
                  onRefreshUser={refreshUser}
                  onOpenWallet={() => setRoute({ name: 'wallet' })}
                  onOpenAdmin={() => setRoute({ name: 'admin' })}
                  onOpenRankings={(initialTab) => setRoute({ name: 'rankings', initialTab })}
                  onOpenParty={() => setActiveTab('party')}
                  onLogout={handleLogout}
                  onToast={showToast}
                />
              ) : null}
            </div>

            {/* Golden 5-Tab Bottom Bar with Elevated "$" Medallion */}
            <nav className="bottom-nav">
              <button
                onClick={() => setActiveTab('party')}
                className={`nav-item ${activeTab === 'party' ? 'active' : ''}`}
              >
                <span style={{ fontSize: 19 }}>🕌</span>
                <span>Party</span>
              </button>

              <button
                onClick={() => setActiveTab('discover')}
                className={`nav-item ${activeTab === 'discover' ? 'active' : ''}`}
              >
                <span style={{ fontSize: 19 }}>🪔</span>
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
                <span style={{ fontSize: 19 }}>✉️</span>
                <span>Message</span>
              </button>

              <button
                onClick={() => setActiveTab('my')}
                className={`nav-item ${activeTab === 'my' ? 'active' : ''}`}
              >
                <span style={{ fontSize: 19 }}>🌙</span>
                <span>My</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
