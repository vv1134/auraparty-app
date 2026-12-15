import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';

interface HostCenterViewProps {
  user: UserProfile;
  initialSubView?: 'center' | 'data' | 'agency';
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
  onToast: (msg: string) => void;
}

export function HostCenterView({
  user,
  initialSubView = 'center',
  onBack,
  onOpenRoom,
  onToast,
}: HostCenterViewProps) {
  const [view, setView] = useState<'center' | 'data' | 'agency'>(initialSubView);
  const [roomFilter, setRoomFilter] = useState<'Party Room' | 'LIVE Room'>('Party Room');
  const [payload, setPayload] = useState<any>(null);
  const [policyVisible, setPolicyVisible] = useState(false);
  const [academyVisible, setAcademyVisible] = useState(false);
  const [joinCode, setJoinCode] = useState('7150');
  const [newAgencyName, setNewAgencyName] = useState('');
  const [showCreateAgency, setShowCreateAgency] = useState(false);

  const loadData = useCallback(async () => {
    const res = await apiRequest('/api/agency/host-center');
    setPayload(res);
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleJoinAgency = async () => {
    try {
      await apiRequest('/api/agency/join', { method: 'POST', body: { agencyCode: joinCode.trim() } });
      await loadData();
      onToast(`Joined Agency ${joinCode.trim()}!`);
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgencyName.trim()) return;
    try {
      await apiRequest('/api/agency/create', {
        method: 'POST',
        body: { name: newAgencyName.trim() },
      });
      setShowCreateAgency(false);
      setNewAgencyName('');
      await loadData();
      onToast('Agency created!');
    } catch (err: any) {
      onToast(err.message);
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

  // Screenshot #1: Agency Page ("Aapka Apna Pariwar")
  if (view === 'agency') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090910', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
          <button onClick={() => setView('center')} className="back-btn" style={{ color: '#fff' }}>‹</button>
          <strong style={{ fontSize: 15, color: 'var(--gold-light)' }}>Agency • Pariwar</strong>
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
            + Create
          </button>
        </div>

        <div className="scroll-area" style={{ padding: '6px 14px 90px' }}>
          {showCreateAgency ? (
            <form onSubmit={handleCreateAgency} style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: 12, marginBottom: 14 }}>
              <strong style={{ fontSize: 13 }}>Create Your Own Agency</strong>
              <input
                className="input-dark"
                value={newAgencyName}
                onChange={(e) => setNewAgencyName(e.target.value)}
                placeholder="Agency Name (e.g. Royal Star Family)"
                style={{ margin: '8px 0' }}
              />
              <button type="submit" className="gold-btn" style={{ width: '100%', padding: 9 }}>Create Agency</button>
            </form>
          ) : null}

          {/* Majestic Lion Crown Banner (Screenshot #1) */}
          <div
            className="shimmer-card"
            style={{
              background: 'radial-gradient(circle at top, #3b1d0a 0%, #14121d 70%)',
              borderRadius: 18,
              border: '1.5px solid var(--gold-primary)',
              padding: 16,
              textAlign: 'center',
              marginBottom: 14,
            }}
          >
            <img
              src="/assets/art/crest_lion.jpg"
              alt="Agency Crest"
              style={{
                width: 84,
                height: 84,
                borderRadius: 20,
                objectFit: 'cover',
                border: '2px solid #f5c242',
                boxShadow: '0 0 24px rgba(245, 194, 66, 0.45)',
              }}
            />
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 8 }}>{agency?.name || 'Aapka Apna Pariwar'}</div>
            <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
              🇮🇳 | Agency ID: {agency?.agency_code || '7150'}
            </div>
            <span
              style={{
                display: 'inline-block',
                marginTop: 6,
                background: 'rgba(255,255,255,0.12)',
                borderRadius: 999,
                padding: '3px 12px',
                fontSize: 11,
                color: '#cbd5e1',
              }}
            >
              {agency?.ageDays || 1} din pehle banaya gaya
            </span>
            <p style={{ fontSize: 12, color: '#e2e8f0', marginTop: 10, lineHeight: 1.45 }}>
              {agency?.bio}
            </p>
          </div>

          {/* Join by Code Box */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <input
              className="input-dark"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter Agency Code (e.g. 7150)"
            />
            <button onClick={handleJoinAgency} className="emerald-btn" style={{ whiteSpace: 'nowrap' }}>
              Join Code
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#cbd5e1' }}>Agency Prabandhak</span>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gold-light)' }}>
              {agency?.owner?.name || 'Admin'} 👑
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 14 }}>Hosts ({agency?.hosts?.length || 0})</strong>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>Verified Roster ›</span>
          </div>
          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '14px 10px 12px', marginBottom: 14 }}>
            {(agency?.hosts || []).map((h: any) => (
              <div key={h.id} style={{ textAlign: 'center', flexShrink: 0 }}>
                <AvatarDisplay avatarUrl={h.avatar_url} size={40} frameId="frame_golden_laurel" />
                <div style={{ fontSize: 10, marginTop: 4 }}>{h.name}</div>
              </div>
            ))}
          </div>

          <strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>
            Agency Kamre ({agency?.rooms?.length || 0})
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
        </div>

        {/* Bottom CTA Bar (Screenshot #1) */}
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
            onClick={() => onToast(`DM Agency Prabandhak (${agency?.owner?.name || 'Owner'}) or use Code ${agency?.agency_code || '7150'}`)}
            style={{ background: '#fff', color: '#111', border: 'none', borderRadius: 999, padding: '11px', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}
          >
            Agency se sampark karein
          </button>
          <button
            onClick={() => onToast(`Share Agency Code ${agency?.agency_code || '7150'} to invite Hosts!`)}
            style={{ background: 'linear-gradient(135deg, #9333ea, #a855f7)', color: '#fff', border: 'none', borderRadius: 999, padding: '11px', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}
          >
            Host invite karo
          </button>
        </div>
      </div>
    );
  }

  // Screenshot #15: Host Data Analytics (Donut + Trend Chart + Live Record)
  if (view === 'data') {
    const trendMax = Math.max(750, ...hd.trend.map((p: any) => p.value));
    const sessions = (hd.sessions || []).filter((s: any) => s.room_type === roomFilter);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0e0e18', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
          <button onClick={() => setView('center')} className="back-btn" style={{ color: '#fff' }}>‹</button>
          <strong style={{ fontSize: 16 }}>Host data</strong>
          <span style={{ fontSize: 12, opacity: 0.7 }}>UTC+5</span>
        </div>

        <div className="scroll-area" style={{ padding: '6px 14px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Xcoin Source</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#fde047', margin: '4px 0 8px' }}>
                🪙 {hd.totalXcoins.toLocaleString()}
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span>🟣 Gifts on the Mic: <strong>{hd.sources.giftsOnMic}</strong></span>
                <span>🔵 Gift in LIVE: <strong>{hd.sources.giftInLive}</strong></span>
                <span>🟢 Others: <strong>{hd.sources.others}</strong></span>
              </div>
            </div>
            {/* Donut SVG */}
            <svg width="104" height="104" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="34" fill="none" stroke="#312e81" strokeWidth="18" />
              <circle cx="50" cy="50" r="34" fill="none" stroke="#9333ea" strokeWidth="18" strokeDasharray="140 214" />
              <circle cx="50" cy="50" r="34" fill="none" stroke="#0284c7" strokeWidth="18" strokeDasharray="55 214" strokeDashoffset="-140" />
              <circle cx="50" cy="50" r="34" fill="none" stroke="#10b981" strokeWidth="18" strokeDasharray="24 214" strokeDashoffset="-195" />
            </svg>
          </div>

          <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Xcoins Trend</div>
          <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 14, padding: 12, marginBottom: 14 }}>
            <svg width="100%" height="120" viewBox="0 0 300 100">
              <polyline
                fill="none"
                stroke="#a855f7"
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
                    background: roomFilter === t ? '#9333ea' : 'rgba(255,255,255,0.1)',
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
                  <strong style={{ color: '#fde047' }}>+{s.xcoins_earned} 🪙</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // Screenshot #11: Host Kendra Home
  const progressPct = Math.min(100, Math.round((hc.progressCurrent / hc.progressTarget) * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'linear-gradient(180deg, #3b1768 0%, #0f0f1a 45%)', color: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
        <button onClick={onBack} className="back-btn" style={{ color: '#fff' }}>‹</button>
        <strong style={{ fontSize: 16 }}>Host Kendra</strong>
        <span style={{ width: 24 }} />
      </div>

      <div className="scroll-area" style={{ padding: '8px 14px 24px' }}>
        {/* Host Earnings & Level Progress Card */}
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(124,58,237,0.4), rgba(30,27,75,0.85))',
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

          <div style={{ fontSize: 12, color: '#cbd5e1' }}>Host aay</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#fde047', marginBottom: 10 }}>
            ℗ {hc.hostPoints.toLocaleString()}
          </div>

          <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginBottom: 6 }}>
            <div style={{ width: `${progressPct}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #fde047)' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#e2e8f0', marginBottom: 10 }}>
            <span>{hc.progressCurrent.toLocaleString()}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <AuraIcon name="coin" size={13} /> {hc.progressCurrent.toLocaleString()} / {hc.progressTarget.toLocaleString()}
            </span>
            <strong>Lv.{hc.hostLevel}</strong>
          </div>
          <div style={{ fontSize: 11, color: '#d8b4fe', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <AuraIcon name="coin" size={13} /> {hc.gap.toLocaleString()} gap, Income will reach ℗ {hc.projectedIncomeP.toLocaleString()}
          </div>
        </div>

        {/* 4 Action Icons (Gemini 3D Art) */}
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
              { icon: 'agency', label: 'agency', onClick: () => setView('agency') },
              { icon: 'trophy', label: 'Host data', onClick: () => setView('data') },
              { icon: 'megaphone', label: 'Policy', onClick: () => setPolicyVisible(true) },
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
            <h3 style={{ margin: '0 0 8px' }}>📣 Host Policy & Earnings</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0 }}>
              • Hosts receive 70% Creator Diamonds on every room gift.<br />
              • 10 Diamonds = ₹1 INR withdrawable via UPI (min 1,000 Diamonds) after PAN & UPI KYC.<br />
              • Reaching every 60,000 Coin milestone unlocks higher Host Levels and priority discovery!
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
              1. Welcome guests by name and launch Team PK, Lucky Bag, or Live Quiz.<br />
              2. Equip custom Frames & Mic Waves from the Store to stand out.<br />
              3. Join an active Agency (e.g. Code 7150) for agency events & co-hosts!
            </p>
            <button onClick={() => setAcademyVisible(false)} className="emerald-btn" style={{ width: '100%', marginTop: 12 }}>Got It</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
