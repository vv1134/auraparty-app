import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../api';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { AuraIcon } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';
import { formatUserLevelBadge, formatUserVipBadge } from '../components/VipName';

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
  const [segment, setSegment] = useState<'coins' | 'privileges'>('coins');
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
        background: 'linear-gradient(180deg, #270944 0%, #16062d 55%, #0a0317 100%)',
        padding: '14px 14px 86px',
        color: '#fff',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ width: 24 }} />
        <strong style={{ fontSize: 18, fontWeight: 700 }}>Invite &amp; Rewards Hub</strong>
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

      {/* 2 Segment Pills */}
      <div
        style={{
          display: 'flex',
          background: 'rgba(0,0,0,0.35)',
          borderRadius: 24,
          padding: 4,
          border: '1px solid rgba(255,255,255,0.12)',
          marginBottom: 14,
        }}
      >
        {[
          { key: 'coins', label: 'Real Coins' },
          { key: 'privileges', label: 'VIP & Privileges' },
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
                border: active ? '1px solid rgba(240,171,252,0.65)' : 'none',
                background: active ? 'linear-gradient(90deg, #db2777, #9333ea)' : 'transparent',
                color: active ? '#fff' : '#cbd5e1',
                fontWeight: active ? 700 : 500,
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
          background: 'linear-gradient(145deg, rgba(88,28,135,0.68) 0%, rgba(30,14,62,0.88) 100%)',
          borderRadius: 20,
          padding: 16,
          border: '1px solid rgba(245,194,66,0.42)',
          textAlign: 'center',
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 14, marginBottom: 8 }}>
          <AuraIcon name="diamond" size={32} />
          <AuraIcon name="crown" size={36} />
          <AuraIcon name="coin" size={32} />
        </div>
        <div style={{ color: 'var(--gold-light)', fontSize: 12.5, fontWeight: 600 }}>
          {segment === 'coins'
            ? 'New accounts get 1,000,000 Free Welcome Coins • Official Merchant Rate: ₹100 = 4,000,000 Coins'
            : 'Level up VIP & unlock Wings, Rides & Exclusive Privileges'}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600 }}>
            {segment === 'coins' ? 'Your Coins:' : 'Free Gems:'}
          </span>
          <span style={{ color: 'var(--gold-primary)', fontSize: 26, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {segment === 'coins' ? (
              <><AuraIcon name="coin" size={24} /> {(summary?.coinBalance ?? user.coinBalance).toLocaleString()}</>
            ) : (
              <><AuraIcon name="diamond" size={24} /> {(summary?.gemBalance ?? user.gemBalance).toLocaleString()}</>
            )}
          </span>
        </div>
      </div>

      {/* 4 Circular Ledger Rings */}
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ color: 'var(--gold-light)', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
          Invite &amp; Check-In Summary
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
          {[
            { val: String(summary?.invitedCount || 0), lbl: 'Invited' },
            { val: String(summary?.totalInviteGems || 0), lbl: 'Invite Gems' },
            { val: `${summary?.checkinStreak || 0}d`, lbl: 'Streak' },
            { val: formatUserLevelBadge(user.userLevel, user.role, user.uid), lbl: 'Level' },
          ].map((c) => (
            <div key={c.lbl} style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  border: '1.5px solid rgba(245,194,66,0.55)',
                  background: 'rgba(88,28,135,0.42)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                {c.val}
              </div>
              <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 4 }}>{c.lbl}</div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: 'rgba(18,7,36,0.65)',
          borderRadius: 12,
          padding: '8px 12px',
          marginBottom: 14,
          border: '1px solid rgba(255,255,255,0.1)',
          color: '#e9d5ff',
          fontSize: 11.5,
          textAlign: 'center',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
        }}
      >
        <AuraIcon name="crown" size={14} />
        <span>
          {summary?.recentActivity?.[0]
            ? `${summary.recentActivity[0].name} (Lv.${summary.recentActivity[0].user_level}) +${summary.recentActivity[0].delta} ${summary.recentActivity[0].currency}`
            : 'All rewards and creator gifts are logged on your verified ledger.'}
        </span>
      </div>

      {/* Cosmic Glass Reward Summary Card (Non-Clipped Check-In Header) */}
      <div
        style={{
          backgroundImage: "linear-gradient(160deg, rgba(28,12,56,0.88), rgba(14,6,30,0.94)), url('/assets/art/banner_treasure.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          borderRadius: 20,
          padding: 16,
          border: '1px solid rgba(245,194,66,0.42)',
          color: '#fff',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fde047' }}>Friend Invite Rewards</span>
          <button
            onClick={() => setCheckinVisible(true)}
            style={{
              background: 'linear-gradient(135deg, #fde047, #f59e0b)',
              color: '#2b1b06',
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid #fff',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <AuraIcon name="gift" size={14} />
            <span>Daily Reward</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            <AvatarDisplay avatarUrl={user.avatarUrl} size={52} frameId={user.equippedFrame} reserveFrameSpace />
            <span
              style={{
                display: 'inline-block',
                background: '#16a34a',
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 10,
              }}
            >
              {formatUserLevelBadge(user.userLevel, user.role, user.uid)}
            </span>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span>Each invited friend gets 1,000,000 Free Welcome Coins + you earn 500 Gems!</span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#fde047', margin: '4px 0' }}>
              {formatUserVipBadge(user.vipLevel, user.role, user.uid)} • {(summary?.gemBalance ?? user.gemBalance).toLocaleString()} Gems
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#6ee7b7' }}>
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
          Open Coin Wallet &amp; Recharges →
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
