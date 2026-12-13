import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../api';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { UserProfile } from '../types';

interface RewardsSummary {
  inviteCode: string;
  invitedCount: number;
  totalInviteGems: number;
  totalCreatorDiamonds: number;
  withdrawableInr: number;
  coinBalance: number;
  gemBalance: number;
  checkinStreak: number;
  checkedInToday: boolean;
  recentActivity: {
    currency: string;
    delta: number;
    name: string;
    user_level: number;
    avatar_url: string;
  }[];
}

interface InviteRewardsViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenWallet: () => void;
  onToast: (msg: string) => void;
}

export function InviteRewardsView({
  user,
  onRefreshUser,
  onOpenWallet,
  onToast,
}: InviteRewardsViewProps) {
  const [segment, setSegment] = useState<'coins' | 'inr' | 'privileges'>('inr');
  const [summary, setSummary] = useState<RewardsSummary | null>(null);
  const [checkinVisible, setCheckinVisible] = useState(false);

  const loadSummary = useCallback(async () => {
    const res = await apiRequest<RewardsSummary>('/api/rewards/summary');
    setSummary(res);
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  const handleCopyInvite = async () => {
    const code = summary?.inviteCode || user.inviteCode;
    try {
      await navigator.clipboard.writeText(code);
      onToast(`Invite code copied: ${code}`);
    } catch {
      onToast(`Share invite code: ${code}`);
    }
  };

  return (
    <div
      className="scroll-area"
      style={{
        background: 'linear-gradient(160deg, #042116 0%, #0a3d2a 60%, #062c1e 100%)',
        padding: '14px 14px 86px',
        color: '#fff',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ width: 24 }} />
        <strong style={{ fontSize: 19 }}>Invite & Creator Hub</strong>
        <button
          onClick={() => {
            loadSummary();
            onRefreshUser();
          }}
          style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {/* 3 Segment Pills */}
      <div
        style={{
          display: 'flex',
          background: 'rgba(0,0,0,0.35)',
          borderRadius: 24,
          padding: 4,
          border: '1px solid var(--gold-border)',
          marginBottom: 14,
        }}
      >
        {[
          { key: 'coins', label: 'Coins' },
          { key: 'inr', label: 'INR (Creator)' },
          { key: 'privileges', label: 'Privileges' },
        ].map((item) => {
          const active = segment === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setSegment(item.key as any)}
              style={{
                flex: 1,
                padding: '8px 4px',
                borderRadius: 20,
                border: active ? '1px solid var(--gold-light)' : 'none',
                background: active ? 'var(--emerald-bright)' : 'transparent',
                color: active ? '#fff' : '#c4b898',
                fontWeight: active ? 800 : 700,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Hero Treasure Card */}
      <div
        style={{
          background: 'linear-gradient(135deg, #176b43 0%, #0a3f29 60%, #124e34 100%)',
          borderRadius: 20,
          padding: 18,
          border: '2px solid var(--gold-primary)',
          textAlign: 'center',
          marginBottom: 14,
        }}
      >
        <div style={{ fontSize: 42, marginBottom: 6 }}>💎 👑 🪙</div>
        <div style={{ color: 'var(--gold-light)', fontSize: 13, fontWeight: 700 }}>
          {segment === 'coins'
            ? 'Recharge Coins via Cashfree UPI/Cards'
            : segment === 'privileges'
            ? 'Level up VIP & Host Badges transparently'
            : 'Earn 70% Creator Diamonds on room gifts'}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: 10, marginTop: 10 }}>
          <span style={{ color: '#d7f7e4', fontSize: 15, fontWeight: 700 }}>
            {segment === 'coins' ? 'Your Coins:' : segment === 'privileges' ? 'Free Gems:' : 'Withdrawable:'}
          </span>
          <span style={{ color: 'var(--gold-primary)', fontSize: 28, fontWeight: 900 }}>
            {segment === 'coins'
              ? `🪙 ${(summary?.coinBalance ?? user.coinBalance).toLocaleString()}`
              : segment === 'privileges'
              ? `💎 ${(summary?.gemBalance ?? user.gemBalance).toLocaleString()}`
              : `₹${(summary?.withdrawableInr ?? 0).toFixed(2)}`}
          </span>
        </div>
      </div>

      {/* 4 Circular Ledger Rings */}
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ color: 'var(--gold-light)', fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
          Verified Ledger Summary
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          {[
            { val: String(summary?.invitedCount || 0), lbl: 'Invited' },
            { val: String(summary?.totalInviteGems || 0), lbl: 'Invite Gems' },
            { val: String(summary?.totalCreatorDiamonds || 0), lbl: 'Diamonds' },
            { val: `Lv.${user.userLevel}`, lbl: 'Level' },
          ].map((c) => (
            <div key={c.lbl} style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  border: '2px solid var(--gold-primary)',
                  background: 'rgba(20,148,72,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: 13,
                }}
              >
                {c.val}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-emerald)', marginTop: 4 }}>{c.lbl}</div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: 'rgba(0,0,0,0.35)',
          borderRadius: 12,
          padding: '7px 12px',
          marginBottom: 14,
          border: '1px solid rgba(245,194,66,0.25)',
          color: '#a8f2c8',
          fontSize: 12,
          textAlign: 'center',
          fontWeight: 600,
        }}
      >
        {summary?.recentActivity?.[0]
          ? `${summary.recentActivity[0].name} (Lv.${summary.recentActivity[0].user_level}) +${summary.recentActivity[0].delta} ${summary.recentActivity[0].currency}`
          : '👑 All rewards and creator gifts are logged on your verified ledger.'}
      </div>

      {/* Cosmic Glass Reward Summary Card */}
      <div
        className="shimmer-card"
        style={{
          backgroundImage: "linear-gradient(160deg, rgba(16,20,44,0.88), rgba(10,13,30,0.94)), url('/assets/art/banner_treasure.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          borderRadius: 20,
          padding: 16,
          border: '2px solid var(--gold-primary)',
          color: '#fff',
          position: 'relative',
        }}
      >
        <button
          onClick={() => setCheckinVisible(true)}
          style={{
            position: 'absolute',
            right: 12,
            top: -12,
            background: 'var(--gold-light)',
            color: '#2b1b06',
            padding: '4px 10px',
            borderRadius: 12,
            border: '1.5px solid var(--gold-rich)',
            fontSize: 11,
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          🎁 receive
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <AvatarDisplay avatarUrl={user.avatarUrl} size={46} fallback="🎧" />
            <span
              style={{
                display: 'inline-block',
                background: 'var(--emerald-bright)',
                color: '#fff',
                fontSize: 10,
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: 10,
              }}
            >
              Lv.{user.userLevel}
            </span>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>
              Verified Creator Earnings (10 💎 = ₹1)
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, color: '#fde047', margin: '2px 0' }}>
              ₹{(summary?.withdrawableInr ?? 0).toFixed(2)}
            </div>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--emerald-mid)' }}>
              Your Invite Code: {summary?.inviteCode || user.inviteCode}
            </div>
          </div>
        </div>

        <button
          onClick={handleCopyInvite}
          className="emerald-btn"
          style={{ width: '100%', padding: '12px 16px', color: 'var(--gold-light)', fontSize: 15 }}
        >
          Invite users (Copy Code) ↗
        </button>

        <button
          onClick={onOpenWallet}
          style={{
            width: '100%',
            background: 'none',
            border: 'none',
            color: 'var(--emerald-mid)',
            fontWeight: 800,
            fontSize: 13,
            marginTop: 10,
            cursor: 'pointer',
          }}
        >
          Open Wallet & Cashfree Payouts →
        </button>
      </div>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={summary?.checkinStreak || 0}
        checkedInToday={summary?.checkedInToday || false}
        onSuccess={() => {
          loadSummary().catch(() => {});
          onRefreshUser();
        }}
      />
    </div>
  );
}
