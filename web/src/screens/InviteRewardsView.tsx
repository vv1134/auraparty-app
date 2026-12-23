import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { ErrorRetryCard, RewardsSkeleton } from '../components/AppSkeleton';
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
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [copied, setCopied] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);

  const loadSummary = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && !summary) {
      setLoadingSummary(true);
    }
    setSummaryError('');
    try {
      const res = await apiRequest<RewardsSummary>('/api/rewards/summary');
      setSummary(res);
    } catch (err: any) {
      setSummaryError(err?.message || 'Unable to load rewards');
    } finally {
      setLoadingSummary(false);
    }
  }, [summary]);

  useEffect(() => {
    loadSummary().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyInvite = async () => {
    const code = summary?.inviteCode || user.inviteCode;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      onToast(`Invite code copied: ${code}`);
    } catch {
      onToast(`Share invite code: ${code}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', color: 'var(--text-ink)', background: 'var(--app-bg, var(--bg-light))' }}>
      <LiveStageCanvas variant="cosmic" density={16} />
      <OrnateHeader
        title="Invite & Rewards Hub"
        rightElement={
          <button
            className="icon-btn-circle"
            onClick={() => {
              loadSummary({ silent: true });
              onRefreshUser();
              onToast('Rewards synced');
            }}
            title="Refresh"
          >
            <RefreshCw size={14} />
          </button>
        }
      />

      <div
        className="scroll-area"
        style={{
          padding: '12px 14px 86px',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {loadingSummary && !summary ? (
          <RewardsSkeleton />
        ) : summaryError && !summary ? (
          <ErrorRetryCard
            title="Couldn't load Rewards Hub"
            message={summaryError}
            onRetry={() => loadSummary()}
          />
        ) : (
          <>
            {/* 2 Segment Pills */}
            <div
              style={{
                display: 'flex',
                background: 'var(--surface-muted)',
                borderRadius: 24,
                padding: 4,
                border: '1px solid var(--border-subtle)',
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
                    className="ap-tap"
                    style={{
                      flex: 1,
                      padding: '8px 4px',
                      borderRadius: 20,
                      border: 'none',
                      background: active
                        ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
                        : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-muted)',
                      fontWeight: active ? 700 : 600,
                      fontSize: 12.5,
                      cursor: 'pointer',
                      boxShadow: active ? '0 4px 12px rgba(37, 99, 235, 0.25)' : 'none',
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
          background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 54%, #0f172a 100%)',
          borderRadius: 20,
          padding: 16,
          border: '1px solid rgba(255, 255, 255, 0.16)',
          textAlign: 'center',
          marginBottom: 14,
          boxShadow: '0 14px 30px rgba(37, 99, 235, 0.24)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 14, marginBottom: 8 }}>
          <AuraIcon name="diamond" size={32} />
          <AuraIcon name="crown" size={36} />
          <AuraIcon name="coin" size={32} />
        </div>
        <div style={{ color: '#fef08a', fontSize: 12.5, fontWeight: 600 }}>
          {segment === 'coins'
            ? 'New accounts get 1,000,000 Free Welcome Coins • Official Merchant Rate: ₹100 = 4,000,000 Coins'
            : 'Level up VIP & unlock Wings, Rides & Exclusive Privileges'}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ color: 'rgba(226, 232, 240, 0.92)', fontSize: 14, fontWeight: 600 }}>
            {segment === 'coins' ? 'Your Coins:' : 'Free Gems:'}
          </span>
          <span style={{ color: '#ffffff', fontSize: 26, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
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
        <div style={{ color: 'var(--text-ink)', fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>
          Invite &amp; Check-In Summary
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          {[
            { val: String(summary?.invitedCount || 0), lbl: 'Invited' },
            { val: String(summary?.totalInviteGems || 0), lbl: 'Invite Gems' },
            { val: `${summary?.checkinStreak || 0}d`, lbl: 'Streak' },
            { val: formatUserLevelBadge(user.userLevel, user.role, user.uid), lbl: 'Level' },
          ].map((c) => (
            <div key={c.lbl} style={{ textAlign: 'center' }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  border: '1.5px solid var(--accent-royal-border)',
                  background: 'var(--surface-card)',
                  color: 'var(--text-ink)',
                  boxShadow: 'var(--shadow-card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                {c.val}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>{c.lbl}</div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: 'var(--surface-card)',
          borderRadius: 12,
          padding: '9px 12px',
          marginBottom: 14,
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
          color: 'var(--text-secondary)',
          fontSize: 11.5,
          textAlign: 'center',
          fontWeight: 600,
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

      {/* Reward Summary Card */}
      <div
        style={{
          backgroundImage: "linear-gradient(160deg, rgba(15, 23, 42, 0.88), rgba(30, 58, 138, 0.92)), url('/assets/art/banner_treasure.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          borderRadius: 20,
          padding: 16,
          border: '1px solid rgba(255, 255, 255, 0.16)',
          color: '#fff',
          position: 'relative',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a' }}>Friend Invite Rewards</span>
          <button
            onClick={() => setCheckinVisible(true)}
            style={{
              background: 'linear-gradient(135deg, #fde047, #f59e0b)',
              color: '#2b1b06',
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255, 255, 255, 0.85)',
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
            <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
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
          className="emerald-btn ap-tap"
          style={{
            width: '100%',
            padding: '12px 16px',
            color: '#ffffff',
            fontSize: 14.5,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {copied ? (
            <>
              <Check size={16} />
              <span>Invite Code Copied!</span>
            </>
          ) : (
            <span>Invite Friends (Copy Code) ↗</span>
          )}
        </button>

        <button
          onClick={onOpenWallet}
          className="ap-tap"
          style={{
            width: '100%',
            background: 'none',
            border: 'none',
            color: '#93c5fd',
            fontWeight: 700,
            fontSize: 13,
            marginTop: 10,
            cursor: 'pointer',
          }}
        >
          Open Coin Wallet &amp; Recharges →
        </button>
      </div>
          </>
        )}
      </div>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={summary?.checkinStreak || 0}
        checkedInToday={summary?.checkedInToday || false}
        onSuccess={() => {
          loadSummary({ silent: true }).catch(() => {});
          onRefreshUser();
        }}
      />
    </div>
  );
}
