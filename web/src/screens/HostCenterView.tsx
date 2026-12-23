import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { OrnateHeader } from '../components/OrnateHeader';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';

interface HostCenterViewProps {
  user: UserProfile;
  initialSubView?: 'center' | 'data' | 'agency';
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
  onOpenWallet?: () => void;
  onRefreshUser?: () => void;
  onToast: (msg: string) => void;
}

const DEFAULT_SALARY_TIERS = [
  { tier: 1, label: '1 Lakh', targetDiamonds: 100000, salaryInr: 800 },
  { tier: 2, label: '2 Lakh', targetDiamonds: 200000, salaryInr: 1600 },
  { tier: 3, label: '5 Lakh', targetDiamonds: 500000, salaryInr: 4000 },
  { tier: 4, label: '1 Million (10L)', targetDiamonds: 1000000, salaryInr: 8000 },
  { tier: 5, label: '2 Million (20L)', targetDiamonds: 2000000, salaryInr: 16000 },
  { tier: 6, label: '3 Million (30L)', targetDiamonds: 3000000, salaryInr: 24000 },
  { tier: 7, label: '5 Million (50L)', targetDiamonds: 5000000, salaryInr: 40000 },
  { tier: 8, label: '7.5 Million (75L)', targetDiamonds: 7500000, salaryInr: 60000 },
  { tier: 9, label: '10 Million (1 Cr)', targetDiamonds: 10000000, salaryInr: 80000 },
];

export function HostCenterView({
  user,
  initialSubView = 'center',
  onBack,
  onOpenRoom,
  onOpenWallet,
  onRefreshUser,
  onToast,
}: HostCenterViewProps) {
  const [view, setView] = useState<'center' | 'data' | 'agency'>(initialSubView);
  const [agencyTab, setAgencyTab] = useState<'my' | 'all' | 'salary'>('my');
  const [roomFilter, setRoomFilter] = useState<'Party Room' | 'LIVE Room'>('Party Room');
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [policyVisible, setPolicyVisible] = useState(false);
  const [academyVisible, setAcademyVisible] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [agencySearch, setAgencySearch] = useState('');
  const [newAgencyName, setNewAgencyName] = useState('');
  const [newAgencyBio, setNewAgencyBio] = useState('');
  const [showCreateAgency, setShowCreateAgency] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/agency/host-center');
      setPayload(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Host Kendra');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleJoinAgency = async (codeOverride?: string) => {
    const code = (codeOverride ?? joinCode).trim();
    if (!code) {
      onToast('Enter an Agency Code (e.g. 7150)');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/agency/join', { method: 'POST', body: { agencyCode: code } });
      setJoinCode('');
      await loadData();
      onRefreshUser?.();
      setAgencyTab('my');
      onToast(`Joined Agency ${code}!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveAgency = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/agency/leave', { method: 'POST' });
      await loadData();
      onRefreshUser?.();
      onToast('Left agency cleanly');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgencyName.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/agency/create', {
        method: 'POST',
        body: {
          name: newAgencyName.trim(),
          bio: newAgencyBio.trim() || undefined,
        },
      });
      setShowCreateAgency(false);
      setNewAgencyName('');
      setNewAgencyBio('');
      await loadData();
      onRefreshUser?.();
      setAgencyTab('my');
      onToast(`Agency created! 3,000,000 Real Coins deducted.`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTargetSheet = (tiers: typeof DEFAULT_SALARY_TIERS, cycleMonth: string) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1120;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 0, 1120);
      grad.addColorStop(0, '#190a32');
      grad.addColorStop(0.55, '#0b0a1a');
      grad.addColorStop(1, '#04261c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 900, 1120);

      ctx.strokeStyle = '#f5c242';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, 852, 1072);

      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AURAPARTY AGENCY TARGET CHART', 450, 92);

      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(`1-Month Cycle (${cycleMonth})  •  No Hourly / Session Timer  •  ₹800 per 1 Lakh 💎`, 450, 134);

      ctx.fillStyle = '#1f163b';
      ctx.fillRect(54, 175, 792, 54);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('TIER', 80, 209);
      ctx.fillText('TARGET LEVEL', 210, 209);
      ctx.textAlign = 'right';
      ctx.fillText('DIAMONDS REQUIRED', 610, 209);
      ctx.fillText('PAYOUT (INR)', 820, 209);

      tiers.forEach((t, idx) => {
        const y = 240 + idx * 78;
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(54, y, 792, 66);
        ctx.strokeStyle = 'rgba(245,194,66,0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(54, y, 792, 66);

        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`#${t.tier}`, 80, y + 41);

        ctx.fillStyle = '#ffffff';
        ctx.fillText(t.label, 210, y + 41);

        ctx.fillStyle = '#93c5fd';
        ctx.textAlign = 'right';
        ctx.fillText(`${t.targetDiamonds.toLocaleString()} 💎`, 610, y + 41);

        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 25px sans-serif';
        ctx.fillText(`₹${t.salaryInr.toLocaleString()}`, 820, y + 42);
      });

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Gift Diamonds go to Agency Owner for UPI Cash Payout • Hosts can exchange Diamonds -> Coins anytime', 450, 1015);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Agency Creation Fee: 3,000,000 Coins  •  Max 100 Hosts per Agency', 450, 1052);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `AuraParty_10M_Target_Sheet_${cycleMonth}.png`;
      a.click();
      onToast('Saved 10M Target Sheet PNG!');
    } catch {
      onToast('Unable to export PNG on this device');
    }
  };

  const hc = payload?.hostCenter || {
    hostPoints: 0,
    progressCurrent: 0,
    progressTarget: 60000,
    hostLevel: 1,
    gap: 60000,
    projectedIncomeP: 35974,
  };
  const hd = payload?.hostData || {
    totalXcoins: 0,
    sources: { giftsOnMic: 0, giftInLive: 0, others: 0 },
    trend: [],
    validDays: 0,
    totalDurationMins: 0,
    sessions: [],
  };
  const agency = payload?.agency;
  const agenciesList = (payload?.agenciesList || []) as any[];
  const salaryChart = payload?.salaryChart || {
    cycleMonth: 'Current Month',
    durationPolicy: '1-Month Cycle • No Hourly/Daily Timer',
    ratePerLakhInr: 800,
    tiers: DEFAULT_SALARY_TIERS,
  };
  const creationFeeCoins = payload?.creationFeeCoins || 3000000;
  const maxMembersCap = payload?.maxMembersCap || 100;

  if ((loading || error) && !payload) {
    return (
      <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'linear-gradient(180deg, #172554 0%, #090c14 48%)', color: '#fff' }}>
        <OrnateHeader title="Host Kendra" onBack={onBack} />
        <div className="scroll-area" style={{ padding: '12px 14px 24px' }}>
          {loading ? (
            <ListRowsSkeleton rows={5} />
          ) : (
            <ErrorRetryCard title="Couldn't load Host Kendra" message={error} onRetry={() => loadData()} />
          )}
        </div>
      </div>
    );
  }

  if (view === 'agency') {
    const filteredAgencies = agenciesList.filter((a) => {
      const q = agencySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(a.name || '').toLowerCase().includes(q) ||
        String(a.agency_code || '').toLowerCase().includes(q) ||
        String(a.owner_name || '').toLowerCase().includes(q)
      );
    });

    const cap = Number(agency?.max_members || maxMembersCap);
    const memberCount = Number(agency?.member_count || 0);
    const pctCap = Math.min(100, Math.round((memberCount / Math.max(1, cap)) * 100));

    return (
      <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090c14', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 14px 12px' }}>
          <button onClick={() => setView('center')} className="back-btn" style={{ color: '#fff' }}>‹</button>
          <strong style={{ fontSize: 15, color: 'var(--gold-light)' }}>Agency & Salary Hub</strong>
          <button
            onClick={() => setShowCreateAgency((v) => !v)}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: '1px solid var(--gold-primary)',
              borderRadius: 14,
              padding: '4px 10px',
              color: 'var(--gold-light)',
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            + Create (5K 🪙)
          </button>
        </div>

        {/* Sub-Tabs */}
        <div style={{ display: 'flex', gap: 6, padding: '0 14px 10px' }}>
          {[
            { key: 'my', label: 'My Agency' },
            { key: 'all', label: `All Agencies (${agenciesList.length})` },
            { key: 'salary', label: 'Salary 1L–10M' },
          ].map((t) => {
            const active = agencyTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setAgencyTab(t.key as any)}
                style={{
                  flex: 1,
                  padding: '8px 6px',
                  borderRadius: 12,
                  border: '1px solid rgba(245,194,66,0.35)',
                  background: active ? 'var(--gold-primary)' : 'rgba(255,255,255,0.06)',
                  color: active ? '#1c1204' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="scroll-area" style={{ padding: '4px 14px 90px' }}>
          {showCreateAgency ? (
            <form
              onSubmit={handleCreateAgency}
              style={{
                background: 'linear-gradient(145deg, rgba(30,58,138,0.65), rgba(15,23,42,0.95))',
                border: '1.5px solid var(--gold-primary)',
                borderRadius: 16,
                padding: 14,
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14, color: '#fde047' }}>Create Your Own Agency</strong>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#6ee7b7' }}>
                  Fee: {creationFeeCoins.toLocaleString()} 🪙
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>
                Max {maxMembersCap} hosts/members • All member gift Diamonds route to you with host-wise ₹800/1L breakdown & cash withdrawal access!
              </div>
              <input
                className="input-dark"
                value={newAgencyName}
                onChange={(e) => setNewAgencyName(e.target.value)}
                placeholder="Agency Name (e.g. Royal Star Agency)"
                style={{ margin: '8px 0 6px' }}
              />
              <input
                className="input-dark"
                value={newAgencyBio}
                onChange={(e) => setNewAgencyBio(e.target.value)}
                placeholder="Agency Bio / Welcome Note (optional)"
                style={{ marginBottom: 10 }}
              />
              <button type="submit" disabled={busy} className="gold-btn" style={{ width: '100%', padding: 10 }}>
                {busy ? 'Creating...' : `Create Agency (${creationFeeCoins.toLocaleString()} Coins)`}
              </button>
            </form>
          ) : null}

          {agencyTab === 'my' ? (
            <>
              <div
                className="shimmer-card"
                style={{
                  background: 'radial-gradient(circle at top, #3b1d0a 0%, #14121d 70%)',
                  borderRadius: 18,
                  border: '1.5px solid var(--gold-primary)',
                  padding: 16,
                  textAlign: 'center',
                  marginBottom: 12,
                }}
              >
                <img
                  src="/assets/art/crest_lion.jpg"
                  alt="Agency Crest"
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 18,
                    objectFit: 'cover',
                    border: '2px solid #f5c242',
                    boxShadow: '0 0 24px rgba(245, 194, 66, 0.45)',
                  }}
                />
                <div style={{ fontSize: 20, fontWeight: 900, marginTop: 8 }}>{agency?.name || 'Aapka Apna Pariwar'}</div>
                <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                  Agency ID: <strong>{agency?.agency_code || '7150'}</strong> • Owner: <strong>{agency?.owner?.name || 'Admin'} 👑</strong>
                </div>

                {/* Member Capacity Progress (X / 100) */}
                <div style={{ marginTop: 10, textAlign: 'left', background: 'rgba(0,0,0,0.28)', borderRadius: 10, padding: '8px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                    <span style={{ color: '#e2e8f0' }}>Host Capacity</span>
                    <span style={{ color: memberCount >= cap ? '#f87171' : '#34d399' }}>
                      {memberCount} / {cap} Members
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                    <div style={{ width: `${pctCap}%`, height: '100%', background: memberCount >= cap ? '#ef4444' : 'linear-gradient(90deg, #10b981, #fde047)' }} />
                  </div>
                </div>

                {agency?.bio ? (
                  <p style={{ fontSize: 12, color: '#e2e8f0', marginTop: 10, marginBottom: 4, lineHeight: 1.4 }}>{agency.bio}</p>
                ) : null}
              </div>

              {/* Monthly Earnings Pool + Owner Withdrawal Box */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(16,185,129,0.22), rgba(30,27,75,0.9))',
                  border: '1px solid rgba(52,211,153,0.45)',
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 13, color: '#6ee7b7' }}>
                    {agency?.isOwner ? '👑 Owner Revenue Ledger' : '📊 Agency Monthly Target Pool'} ({agency?.cycleMonth || salaryChart.cycleMonth})
                  </strong>
                  <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', color: '#fde047', fontWeight: 700 }}>
                    ₹800 / 1L 💎
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: 12, padding: 10 }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>Agency Monthly Diamonds</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#93c5fd' }}>
                      {(agency?.monthlyDiamonds || 0).toLocaleString()} 💎
                    </div>
                  </div>
                  <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: 12, padding: 10 }}>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>Estimated Payout Value</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#34d399' }}>
                      ₹{(agency?.monthlyInr || 0).toLocaleString()}
                    </div>
                  </div>
                </div>

                {agency?.isOwner ? (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                        Owner Wallet: <strong style={{ color: '#fde047' }}>{(agency.ownerDiamondBalance || 0).toLocaleString()} 💎</strong> (≈ ₹{agency.ownerWithdrawableInr || 0})
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>Only Agency Owner can withdraw & distribute host payouts.</div>
                    </div>
                    {onOpenWallet ? (
                      <button onClick={onOpenWallet} className="emerald-btn" style={{ padding: '7px 12px', fontSize: 11, whiteSpace: 'nowrap' }}>
                        Withdraw ₹ →
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 8 }}>
                    Your Monthly Target: <strong style={{ color: '#fde047' }}>{(payload?.myMonthlyHostDiamonds || 0).toLocaleString()} 💎</strong> (₹{payload?.myMonthlyHostInr || 0}). Paid gift 💎 credit to Owner; convert personal 💎 → Coins in Wallet anytime.
                  </div>
                )}
              </div>

              {/* Member-by-Member Gift Breakdown (Visible clearly to Agency Owner & Hosts) */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 14 }}>Host Diamond & Salary Ledger ({memberCount})</strong>
                <button
                  onClick={() => setAgencyTab('salary')}
                  style={{ background: 'none', border: 'none', color: '#fde047', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                >
                  Target Chart ›
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                {(agency?.memberEarnings || []).map((m: any) => (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 10,
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.06)',
                      border: m.role === 'owner' ? '1px solid rgba(250,204,21,0.5)' : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <AvatarDisplay avatarUrl={m.avatar_url} size={40} frameId="frame_golden_laurel" />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                          <span
                            style={{
                              fontSize: 9,
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: m.role === 'owner' ? '#f59e0b' : 'rgba(56,189,248,0.2)',
                              color: m.role === 'owner' ? '#1c1204' : '#7dd3fc',
                              fontWeight: 900,
                            }}
                          >
                            {m.role === 'owner' ? 'OWNER' : 'HOST'}
                          </span>
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>
                          UID: {m.custom_uid || m.uid} • {m.monthly_gifts_count || 0} gifts • {m.matchedTier ? `Tier: ${m.matchedTier.label}` : 'Target: 1 Lakh 💎'}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#93c5fd' }}>
                        {(m.monthlyDiamonds || 0).toLocaleString()} 💎
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#34d399' }}>
                        ₹{(m.monthlyInr || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Join by Code Box */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  className="input-dark"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Switch / Join by Agency Code (e.g. 7150)"
                />
                <button disabled={busy} onClick={() => handleJoinAgency()} className="emerald-btn" style={{ whiteSpace: 'nowrap' }}>
                  Join
                </button>
              </div>

              {agency?.isMember && !agency?.isOwner ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLeaveAgency}
                  style={{
                    width: '100%',
                    padding: 10,
                    marginBottom: 14,
                    borderRadius: 12,
                    border: '1px solid rgba(248,113,113,0.45)',
                    background: 'rgba(239,68,68,0.12)',
                    color: '#fca5a5',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Leave Current Agency
                </button>
              ) : null}

              <strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>
                Agency Rooms ({agency?.rooms?.length || 0})
              </strong>
              {(agency?.rooms || []).map((r: any) => (
                <button
                  key={r.id}
                  onClick={() => onOpenRoom(r.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 14,
                    padding: 10,
                    marginBottom: 8,
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={r.logo_url || r.host_avatar} size={46} shape="square" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{r.title}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>Host: {r.host_name}</div>
                  </div>
                  <span style={{ fontSize: 12, color: '#ec4899', fontWeight: 600 }}>{r.member_count} live</span>
                </button>
              ))}
            </>
          ) : null}

          {agencyTab === 'all' ? (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  className="input-dark"
                  value={agencySearch}
                  onChange={(e) => setAgencySearch(e.target.value)}
                  placeholder="Search agencies by name, owner or code..."
                />
              </div>

              {filteredAgencies.length === 0 ? (
                <div className="card-white" style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
                  No matching agencies found. Create your own Agency above for 3,000,000 Coins!
                </div>
              ) : (
                filteredAgencies.map((a) => {
                  const isMine = payload?.myAgencyId === a.id;
                  return (
                    <div
                      key={a.id}
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: isMine ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.1)',
                        borderRadius: 16,
                        padding: 12,
                        marginBottom: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14, color: '#fde047' }}>{a.name}</strong>
                          <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', color: '#cbd5e1', fontWeight: 800 }}>
                            Code: {a.agency_code}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 3 }}>
                          Owner: {a.owner_name} • {a.member_count}/{a.max_members} Hosts • {(a.monthly_diamonds || 0).toLocaleString()} 💎
                        </div>
                      </div>
                      {isMine ? (
                        <span style={{ fontSize: 11, fontWeight: 900, color: '#34d399', padding: '6px 10px' }}>Joined ✓</span>
                      ) : a.is_full ? (
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#f87171', padding: '6px 10px' }}>Full (100/100)</span>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => handleJoinAgency(a.agency_code)}
                          className="emerald-btn"
                          style={{ padding: '7px 14px', fontSize: 12 }}
                        >
                          Join
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </>
          ) : null}

          {agencyTab === 'salary' ? (
            <>
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(124,58,237,0.35), rgba(6,78,59,0.55))',
                  border: '1.5px solid var(--gold-primary)',
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047' }}>
                  Monthly Agency Target Chart (1L → 10M)
                </div>
                <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 4 }}>
                  {salaryChart.durationPolicy}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#6ee7b7', marginTop: 4 }}>
                  Rate: ₹{salaryChart.ratePerLakhInr} per 1,00,000 Diamonds • 10M (1 Cr) = ₹80,000
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadTargetSheet(salaryChart.tiers || DEFAULT_SALARY_TIERS, salaryChart.cycleMonth)}
                  className="gold-btn"
                  style={{ width: '100%', marginTop: 10, padding: '9px 12px', fontSize: 12 }}
                >
                  Save 10M Target Sheet (PNG)
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(salaryChart.tiers || DEFAULT_SALARY_TIERS).map((t: any) => (
                  <div
                    key={t.tier}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(250,204,21,0.3)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>Tier #{t.tier} • {t.label}</div>
                      <div style={{ fontSize: 11, color: '#93c5fd', fontWeight: 700 }}>
                        {Number(t.targetDiamonds).toLocaleString()} Diamonds
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 17, fontWeight: 900, color: '#34d399' }}>
                        ₹{Number(t.salaryInr).toLocaleString()}
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>1-Month Target</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>

        {/* Bottom CTA Bar */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: 12,
            background: '#090910',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
          }}
        >
          <button
            onClick={() => setAgencyTab('salary')}
            style={{ background: '#fff', color: '#111', border: 'none', borderRadius: 999, padding: '11px', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}
          >
            Salary Chart (1L–10M)
          </button>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(agency?.agency_code || '7150').catch(() => {});
              onToast(`Copied Agency Code ${agency?.agency_code || '7150'} to invite Hosts!`);
            }}
            style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)', color: '#fff', border: 'none', borderRadius: 999, padding: '11px', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}
          >
            Share Code {agency?.agency_code || '7150'}
          </button>
        </div>
      </div>
    );
  }

  // Host Data Analytics
  if (view === 'data') {
    const trendMax = Math.max(750, ...hd.trend.map((p: any) => p.value));
    const sessions = (hd.sessions || []).filter((s: any) => s.room_type === roomFilter);

    return (
      <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090c14', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 14px 12px' }}>
          <button onClick={() => setView('center')} className="back-btn" style={{ color: '#fff' }}>‹</button>
          <strong style={{ fontSize: 16 }}>Host data</strong>
          <span style={{ fontSize: 12, opacity: 0.7 }}>UTC+5</span>
        </div>

        <div className="scroll-area" style={{ padding: '6px 14px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Monthly Gift Diamonds</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#fde047', margin: '4px 0 8px' }}>
                💎 {(payload?.myMonthlyHostDiamonds ?? hd.totalXcoins).toLocaleString()}
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span>💠 Gifts on the Mic: <strong>{hd.sources.giftsOnMic}</strong></span>
                <span>🔵 Gift in LIVE: <strong>{hd.sources.giftInLive}</strong></span>
                <span>🟢 Others: <strong>{hd.sources.others}</strong></span>
              </div>
            </div>
            {(() => {
              const micVal = Number(hd.sources?.giftsOnMic || 0);
              const liveVal = Number(hd.sources?.giftInLive || 0);
              const otherVal = Number(hd.sources?.others || 0);
              const sum = micVal + liveVal + otherVal;
              const C = 213.63;
              const micDash = sum > 0 ? (micVal / sum) * C : 0;
              const liveDash = sum > 0 ? (liveVal / sum) * C : 0;
              const otherDash = sum > 0 ? Math.max(0, C - micDash - liveDash) : 0;
              return (
                <svg width="104" height="104" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="34" fill="none" stroke="#1e293b" strokeWidth="18" />
                  {micDash > 0 ? (
                    <circle cx="50" cy="50" r="34" fill="none" stroke="#2563eb" strokeWidth="18" strokeDasharray={`${micDash.toFixed(1)} ${C}`} />
                  ) : null}
                  {liveDash > 0 ? (
                    <circle cx="50" cy="50" r="34" fill="none" stroke="#0284c7" strokeWidth="18" strokeDasharray={`${liveDash.toFixed(1)} ${C}`} strokeDashoffset={(-micDash).toFixed(1)} />
                  ) : null}
                  {otherDash > 0 ? (
                    <circle cx="50" cy="50" r="34" fill="none" stroke="#10b981" strokeWidth="18" strokeDasharray={`${otherDash.toFixed(1)} ${C}`} strokeDashoffset={(-(micDash + liveDash)).toFixed(1)} />
                  ) : null}
                </svg>
              );
            })()}
          </div>

          <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Diamonds Trend</div>
          <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <svg width="100%" height="120" viewBox="0 0 300 100">
              <polyline
                fill="none"
                stroke="#3b82f6"
                strokeWidth="3"
                points={hd.trend
                  .map((pt: any, i: number) => `${20 + i * 52},${82 - (pt.value / trendMax) * 65}`)
                  .join(' ')}
              />
              {hd.trend.map((pt: any, i: number) => {
                const x = 20 + i * 52;
                const y = 82 - (pt.value / trendMax) * 65;
                return (
                  <g key={pt.label}>
                    <circle cx={x} cy={y} r="4" fill="#fde047" />
                    <text x={x} y="97" textAnchor="middle" fill="#94a3b8" fontSize="9">
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 }}>
            <strong style={{ fontSize: 15 }}>Live Record</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '12px 0', textAlign: 'center' }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{hd.validDays}</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Valid Days</div>
              </div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{hd.totalDurationMins} Mins</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Duration</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              {(['Party Room', 'LIVE Room'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setRoomFilter(t)}
                  style={{
                    background: roomFilter === t ? '#2563eb' : 'rgba(255,255,255,0.1)',
                    border: 'none',
                    borderRadius: 999,
                    padding: '6px 14px',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {sessions.length === 0 ? (
              <div style={{ fontSize: 12, color: '#94a3b8' }}>No recorded {roomFilter} sessions yet.</div>
            ) : (
              sessions.map((s: any) => (
                <div key={s.id} style={{ padding: '8px 0', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <div>
                    <div>{s.created_at.slice(0, 16).replace('T', ' ')}</div>
                    <div style={{ color: '#94a3b8', fontSize: 11 }}>Duration {s.duration_mins} Mins</div>
                  </div>
                  <strong style={{ color: '#fde047' }}>+{s.xcoins_earned} 💎</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // Host Kendra Home
  const progressPct = Math.min(100, Math.round((hc.progressCurrent / hc.progressTarget) * 100));

  return (
    <div data-theme="nocturne" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'linear-gradient(180deg, #172554 0%, #090c14 48%)', color: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 14px 12px' }}>
        <button onClick={onBack} className="back-btn" style={{ color: '#fff' }}>‹</button>
        <strong style={{ fontSize: 16 }}>Host Kendra</strong>
        <span style={{ width: 24 }} />
      </div>

      <div className="scroll-area" style={{ padding: '8px 14px 24px' }}>
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(37,99,235,0.42), rgba(15,23,42,0.92))',
            borderRadius: 18,
            border: '1px solid rgba(255,255,255,0.16)',
            padding: 16,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <AvatarDisplay avatarUrl={user.avatarUrl} size={44} frameId={user.equippedFrame} />
            <div>
              <strong style={{ fontSize: 16 }}>{user.name}</strong>
              <div style={{ fontSize: 11, color: '#cbd5e1' }}>Creator Host • ID {user.customUid || user.uid}</div>
            </div>
          </div>

          <div style={{ fontSize: 12, color: '#cbd5e1' }}>Monthly Host Diamonds</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#fde047', marginBottom: 10 }}>
            💎 {(payload?.myMonthlyHostDiamonds ?? hc.hostPoints).toLocaleString()}
          </div>

          <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginBottom: 6 }}>
            <div style={{ width: `${progressPct}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #fde047)' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#e2e8f0', marginBottom: 10 }}>
            <span>{hc.progressCurrent.toLocaleString()}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <AuraIcon name="diamond" size={13} /> {hc.progressCurrent.toLocaleString()} / {hc.progressTarget.toLocaleString()}
            </span>
            <strong>Lv.{hc.hostLevel}</strong>
          </div>
          <div style={{ fontSize: 11, color: '#bfdbfe', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <AuraIcon name="coin" size={13} /> 1-Month Target: 1,00,000 💎 = ₹800 (up to 10M = ₹80,000)
          </div>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.06)',
            borderRadius: 16,
            padding: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 8,
            textAlign: 'center',
          }}
        >
          {(
            [
              { icon: 'agency', label: 'Agency Hub', onClick: () => setView('agency') },
              { icon: 'trophy', label: 'Host Data', onClick: () => setView('data') },
              { icon: 'megaphone', label: 'Salary & Policy', onClick: () => setPolicyVisible(true) },
              { icon: 'tasks', label: 'Host Academy', onClick: () => setAcademyVisible(true) },
            ] as Array<{ icon: AuraIconName; label: string; onClick: () => void }>
          ).map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '6px 2px', display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}
            >
              <div style={{ marginBottom: 4 }}>
                <AuraIcon name={item.icon} size={28} />
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1' }}>{item.label}</div>
            </button>
          ))}
        </div>
      </div>

      {policyVisible ? (
        <div className="modal-backdrop" onClick={() => setPolicyVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>📣 Agency Policy & Monthly Payouts</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0 }}>
              • Anyone can create an Agency for <strong>3,000,000 Coins</strong> (max <strong>100 members</strong>).<br />
              • Gift Diamonds to Agency Hosts credit directly to the <strong>Agency Owner</strong> with host-wise INR breakdown.<br />
              • Monthly Target Rate: <strong>₹800 per 1,00,000 💎</strong> up to <strong>₹80,000 (10M 💎)</strong> — valid 1 month with no hourly timer.<br />
              • Cash withdrawal is Agency Owner only; regular users exchange Diamonds → Real Coins anytime.
            </p>
            <button onClick={() => setPolicyVisible(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>Close</button>
          </div>
        </div>
      ) : null}

      {academyVisible ? (
        <div className="modal-backdrop" onClick={() => setAcademyVisible(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>📖 Host Academy</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0 }}>
              1. Join an active Agency or create your own for 3,000,000 Coins.<br />
              2. Hit monthly Diamond milestones (1 Lakh = ₹800 up to 10M = ₹80,000) without any daily session timer.<br />
              3. Your Agency Owner views exact member-wise Diamonds & distributes your monthly payout!
            </p>
            <button onClick={() => setAcademyVisible(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>Got It</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
