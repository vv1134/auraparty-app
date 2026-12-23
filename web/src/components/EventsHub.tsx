import { useCallback, useEffect, useState } from 'react';
import { Clock, Crown, Flame, Gift, Sparkles, Trophy } from 'lucide-react';
import { apiRequest } from '../api';
import { AvatarDisplay } from './AvatarDisplay';
import { VipName } from './VipName';
import { AuraIcon } from './icons/AuraSvgIcons';
import { ListRowsSkeleton } from './AppSkeleton';

export interface EventLeaderboardEntry {
  rank: number;
  userId: string;
  uid: string;
  name: string;
  avatarUrl: string;
  vipLevel: number;
  userLevel: number;
  equippedFrame: string;
  score: number;
}

export interface LiveEventRow {
  id: string;
  templateId: string;
  cycleNumber: number;
  title: string;
  subtitle: string;
  metric: string;
  unitLabel: string;
  iconUrl: string;
  startsAt: string;
  endsAt: string;
  remainingMs: number;
  milestoneTarget: number;
  milestoneCoins: number;
  firstPrize: {
    coins: number;
    frameId: string;
    frameName: string;
    enterId: string;
    enterName: string;
  };
  secondPrize: {
    coins: number;
    frameId: string;
    frameName: string;
    enterId: string;
    enterName: string;
  };
  thirdPrize: {
    coins: number;
  };
  myJoined: boolean;
  myScore: number;
  myRank: number | null;
  myMilestoneClaimed: boolean;
  leaderboard: EventLeaderboardEntry[];
}

export interface EventWinnerRow {
  id: string;
  eventTitle: string;
  rank: number;
  userId: string;
  userName: string;
  avatarUrl: string;
  vipLevel: number;
  score: number;
  coinsAwarded: number;
  frameId: string;
  frameName: string;
  enterEffectId: string;
  enterName: string;
  cycleNumber: number;
  awardedAt: string;
}

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

interface EventsHubProps {
  currentUserId: string;
  onRefreshUser: () => void;
  onOpenGames?: () => void;
  onOpenPartyRooms: () => void;
  onToast: (msg: string) => void;
}

/**
 * 24-Hour Competitive Events Hub: live countdown tasks, milestones, real-time leaderboards,
 * and automatic free Frames, Entrance Vehicles & Coins for top performers.
 */
export function EventsHub({
  currentUserId,
  onRefreshUser,
  onOpenGames,
  onOpenPartyRooms,
  onToast,
}: EventsHubProps) {
  const [events, setEvents] = useState<LiveEventRow[]>([]);
  const [winners, setWinners] = useState<EventWinnerRow[]>([]);
  const [subTab, setSubTab] = useState<'live' | 'winners'>('live');
  const [expandedId, setExpandedId] = useState<string>('');
  const [busyId, setBusyId] = useState<string>('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    try {
      const res = await apiRequest<{
        events: LiveEventRow[];
        recentWinners: EventWinnerRow[];
      }>('/api/events');
      setEvents(res.events || []);
      setWinners(res.recentWinners || []);
      if (!expandedId && res.events?.[0]?.id) {
        setExpandedId(res.events[0].id);
      }
    } catch (err: any) {
      onToast(err.message || 'Could not load 24h events');
    } finally {
      setLoading(false);
    }
  }, [expandedId, onToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleJoin = async (ev: LiveEventRow) => {
    if (busyId) return;
    setBusyId(ev.id);
    try {
      const res = await apiRequest<{ events: LiveEventRow[]; recentWinners: EventWinnerRow[] }>(
        `/api/events/${ev.id}/join`,
        { method: 'POST' }
      );
      setEvents(res.events || []);
      setWinners(res.recentWinners || []);
      onToast(`Joined ${ev.title}! Start completing tasks to rank #1.`);
    } catch (err: any) {
      onToast(err.message || 'Failed to join event');
    } finally {
      setBusyId('');
    }
  };

  const handleClaimMilestone = async (ev: LiveEventRow) => {
    if (busyId) return;
    setBusyId(ev.id);
    try {
      const res = await apiRequest<{
        coinsAwarded: number;
        events: LiveEventRow[];
        recentWinners: EventWinnerRow[];
      }>(`/api/events/${ev.id}/claim-milestone`, { method: 'POST' });
      setEvents(res.events || []);
      setWinners(res.recentWinners || []);
      onRefreshUser();
      onToast(`🎉 Claimed +${res.coinsAwarded.toLocaleString()} Free Coins from ${ev.title}!`);
    } catch (err: any) {
      onToast(err.message || 'Claim failed');
    } finally {
      setBusyId('');
    }
  };

  const earliestEnd = events.length
    ? Math.min(...events.map((e) => new Date(e.endsAt).getTime() || nowMs))
    : nowMs + 86400000;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 24H Championship Hero Card */}
      <div
        style={{
          position: 'relative',
          borderRadius: 18,
          overflow: 'hidden',
          border: '1px solid var(--border-subtle)',
          minHeight: 152,
          background: '#0f172a',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <img
          src="/assets/art/event_championship_banner.jpg"
          alt="24H Championship Events"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center right',
          }}
        />
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            padding: '14px 14px 12px',
            background:
              'linear-gradient(95deg, rgba(15, 23, 42, 0.94) 0%, rgba(30, 58, 138, 0.84) 56%, rgba(15, 23, 42, 0.2) 100%)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(245,194,66,0.18)', border: '1px solid rgba(245,194,66,0.45)', borderRadius: 999, padding: '3px 9px', fontSize: 10, fontWeight: 800, color: '#fde047', marginBottom: 6 }}>
            <Flame size={11} /> 24H RESET ARENA
          </div>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.18, maxWidth: '68%' }}>
            Win Free Frames, VIP Rides & Coins
          </div>
          <div style={{ fontSize: 11.5, color: '#e2e8f0', marginTop: 4, maxWidth: '66%', lineHeight: 1.35 }}>
            Complete 24-hour tasks to claim milestone Coins + rank Top 3 for exclusive Store Rewards!
          </div>
          <div style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(0,0,0,0.52)', border: '1px solid rgba(110,231,183,0.45)', borderRadius: 999, padding: '4px 10px', fontSize: 11, fontWeight: 700, color: '#6ee7b7' }}>
            <Clock size={12} /> Round Ends: {formatCountdown(earliestEnd - nowMs)}
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={() => setSubTab('live')}
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 12,
            border: subTab === 'live' ? '1px solid transparent' : '1px solid var(--border-subtle)',
            background: subTab === 'live'
              ? 'linear-gradient(135deg, var(--accent-royal), var(--accent-royal-deep))'
              : 'var(--surface-card)',
            color: subTab === 'live' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            boxShadow: subTab === 'live' ? '0 4px 12px rgba(37, 99, 235, 0.24)' : 'none',
          }}
        >
          <Trophy size={14} /> Active 24h Events ({events.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('winners')}
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 12,
            border: subTab === 'winners' ? '1px solid transparent' : '1px solid var(--border-subtle)',
            background: subTab === 'winners'
              ? 'linear-gradient(135deg, var(--accent-royal), var(--accent-royal-deep))'
              : 'var(--surface-card)',
            color: subTab === 'winners' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            boxShadow: subTab === 'winners' ? '0 4px 12px rgba(37, 99, 235, 0.24)' : 'none',
          }}
        >
          <Crown size={14} /> Past 24h Winners ({winners.length})
        </button>
      </div>

      {loading ? (
        <ListRowsSkeleton rows={3} />
      ) : subTab === 'winners' ? (
        winners.length === 0 ? (
          <div className="card-white" style={{ textAlign: 'center', padding: 24 }}>
            <AuraIcon name="trophy" size={42} />
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-ink)', marginTop: 8 }}>
              Round 1 Champions Crown Awaits!
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              When the current 24-hour cycle completes, the #1–#3 winners appear here automatically with their Frames, Entrance Cars &amp; Coins.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {winners.map((w) => (
              <div
                key={w.id}
                className="card-white"
                style={{
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: w.rank === 1 ? '#f5c242' : w.rank === 2 ? '#cbd5e1' : '#d97706',
                    color: '#1f1002',
                    fontWeight: 900,
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  #{w.rank}
                </div>
                <AvatarDisplay avatarUrl={w.avatarUrl} size={38} frameId={w.frameId} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <VipName name={w.userName} vipLevel={w.vipLevel} />
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {w.eventTitle} • Cycle #{w.cycleNumber}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-emerald)', fontWeight: 700, marginTop: 2 }}>
                    Won +{w.coinsAwarded.toLocaleString()} Coins
                    {w.frameName ? ` • ${w.frameName}` : ''}
                    {w.enterName ? ` • ${w.enterName}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        events.map((ev) => {
          const pct = Math.min(100, Math.round((ev.myScore / Math.max(1, ev.milestoneTarget)) * 100));
          const canClaim = ev.myScore >= ev.milestoneTarget && !ev.myMilestoneClaimed;
          const isExpanded = expandedId === ev.id;
          const endsLeft = Math.max(0, (new Date(ev.endsAt).getTime() || nowMs) - nowMs);
          const rewardHeadline = [
            ev.firstPrize.frameName ? `🖼️ ${ev.firstPrize.frameName} (7d)` : '',
            ev.firstPrize.enterName ? `🏎️ ${ev.firstPrize.enterName} (7d)` : '',
            `🪙 ${ev.firstPrize.coins.toLocaleString()} Coins`,
          ]
            .filter(Boolean)
            .join(' + ');

          return (
            <div
              key={ev.id}
              className="card-white"
              style={{
                padding: '12px',
                border: isExpanded ? '1.5px solid var(--accent-royal)' : '1px solid var(--border-subtle)',
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={ev.iconUrl}
                  alt={ev.title}
                  style={{ width: 54, height: 54, objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 4px 10px rgba(15,23,42,0.2))' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ev.title}
                    </span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-emerald)', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: 999, padding: '2px 7px', flexShrink: 0 }}>
                      {formatCountdown(endsLeft)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                    {ev.subtitle}
                  </div>
                </div>
              </div>

              {/* #1 Grand Prize Strip */}
              <div
                style={{
                  marginTop: 10,
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'var(--accent-gold-bg)',
                  border: '1px solid var(--gold-border)',
                  fontSize: 11.5,
                  color: 'var(--accent-gold)',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Crown size={14} style={{ flexShrink: 0 }} />
                <span>#1 Champion Prize: {rewardHeadline}</span>
              </div>

              {/* Personal Task Progress Bar + Milestone Claim */}
              <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--surface-muted)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, marginBottom: 5 }}>
                  <span style={{ color: 'var(--text-ink)', fontWeight: 700 }}>
                    Task Milestone: {ev.myScore.toLocaleString()} / {ev.milestoneTarget.toLocaleString()} {ev.unitLabel}
                  </span>
                  <span style={{ color: 'var(--accent-gold)', fontWeight: 800 }}>
                    +{ev.milestoneCoins.toLocaleString()} Coins
                  </span>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: canClaim || ev.myMilestoneClaimed
                        ? 'linear-gradient(90deg, #10b981, #34d399)'
                        : 'linear-gradient(90deg, var(--accent-royal), var(--gold-primary))',
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                    {ev.myRank ? `Your Rank: #${ev.myRank}` : 'Not ranked yet'}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {canClaim ? (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => handleClaimMilestone(ev)}
                        className="gold-btn"
                        style={{ padding: '5px 12px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Gift size={12} /> Claim +{ev.milestoneCoins.toLocaleString()}
                      </button>
                    ) : ev.myMilestoneClaimed ? (
                      <span style={{ padding: '4px 10px', fontSize: 10.5, borderRadius: 999, background: 'rgba(16,185,129,0.16)', color: 'var(--text-emerald)', fontWeight: 700 }}>
                        Milestone Claimed ✓
                      </span>
                    ) : !ev.myJoined ? (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => handleJoin(ev)}
                        className="royal-btn"
                        style={{ padding: '5px 12px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Sparkles size={12} /> Join Event
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        if (ev.metric === 'game_wager' && onOpenGames) {
                          onOpenGames();
                        } else {
                          onOpenPartyRooms();
                        }
                      }}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 999,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--surface-card)',
                        color: 'var(--text-ink)',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {ev.metric === 'game_wager' ? 'Play Games ›' : 'Enter Room ›'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Leaderboard Toggle & Top Ranked Table */}
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? '' : ev.id)}
                style={{
                  width: '100%',
                  marginTop: 8,
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'var(--surface-muted)',
                  color: 'var(--accent-royal)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>Live 24h Leaderboard ({ev.leaderboard.length} competitors)</span>
                <span>{isExpanded ? 'Hide ▲' : 'View Rankings ▼'}</span>
              </button>

              {isExpanded ? (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {ev.leaderboard.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
                      No scores yet this 24h cycle — be the first to lead #1!
                    </div>
                  ) : (
                    ev.leaderboard.map((row) => (
                      <div
                        key={row.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 10,
                          background:
                            row.userId === currentUserId
                              ? 'rgba(16, 185, 129, 0.12)'
                              : row.rank === 1
                              ? 'var(--accent-gold-bg)'
                              : 'var(--surface-muted)',
                          border:
                            row.userId === currentUserId
                              ? '1px solid rgba(16, 185, 129, 0.45)'
                              : '1px solid transparent',
                        }}
                      >
                        <span
                          style={{
                            width: 22,
                            fontSize: 11.5,
                            fontWeight: 800,
                            color: row.rank === 1 ? 'var(--accent-gold)' : row.rank === 2 ? 'var(--accent-royal)' : row.rank === 3 ? '#ea580c' : 'var(--text-muted)',
                            textAlign: 'center',
                          }}
                        >
                          #{row.rank}
                        </span>
                        <AvatarDisplay avatarUrl={row.avatarUrl} size={30} frameId={row.equippedFrame} userLevel={row.userLevel} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <VipName name={row.name} vipLevel={row.vipLevel} />
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>UID: {row.uid}</div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-gold)' }}>
                          {row.score.toLocaleString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );
}
