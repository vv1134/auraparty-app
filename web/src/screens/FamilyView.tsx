import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { OrnateHeader } from '../components/OrnateHeader';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { AuraIcon } from '../components/icons/AuraSvgIcons';
import { UserProfile } from '../types';

interface FamilyViewProps {
  user: UserProfile;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
  onRefreshUser?: () => void;
  onToast: (msg: string) => void;
}

const DEFAULT_LEVEL_TIERS = [
  { level: 1, minXp: 0, maxMembers: 50, title: 'Lv.1 Starter Family' },
  { level: 2, minXp: 2500000, maxMembers: 75, title: 'Lv.2 Rising Clan' },
  { level: 3, minXp: 10000000, maxMembers: 100, title: 'Lv.3 Golden Dynasty' },
  { level: 4, minXp: 30000000, maxMembers: 150, title: 'Lv.4 Diamond Empire' },
  { level: 5, minXp: 100000000, maxMembers: 200, title: 'Lv.5 Sovereign House' },
  { level: 6, minXp: 300000000, maxMembers: 300, title: 'Lv.6 Imperial Legacy' },
];

export function FamilyView({ user: _user, onBack, onOpenRoom, onRefreshUser, onToast }: FamilyViewProps) {
  const [tab, setTab] = useState<'my' | 'all' | 'levels'>('all');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBio, setNewBio] = useState('');
  const [busy, setBusy] = useState(false);

  const loadFamilies = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && !data) setLoading(true);
    setError('');
    try {
      const res = await apiRequest<any>('/api/families');
      setData(res);
      if (res?.myFamily) {
        setTab((prev) => (prev === 'all' && !search ? 'my' : prev));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load families');
    } finally {
      setLoading(false);
    }
  }, [data, search]);

  useEffect(() => {
    loadFamilies().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/families/create', {
        method: 'POST',
        body: { name: newName.trim(), bio: newBio.trim() || undefined },
      });
      setShowCreate(false);
      setNewName('');
      setNewBio('');
      await loadFamilies({ silent: true });
      onRefreshUser?.();
      setTab('my');
      onToast('Family created at Lv.1 (Max 50 members)! 3,000,000 Coins deducted.');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (codeOverride?: string) => {
    const code = (codeOverride ?? joinCode).trim();
    if (!code) {
      onToast('Enter a Family Code');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/families/join', { method: 'POST', body: { familyCode: code } });
      setJoinCode('');
      await loadFamilies({ silent: true });
      onRefreshUser?.();
      setTab('my');
      onToast(`Joined Family ${code}!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/families/leave', { method: 'POST' });
      await loadFamilies({ silent: true });
      onRefreshUser?.();
      setTab('all');
      onToast('Left family');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleContribute = async (amountCoins: number) => {
    setBusy(true);
    try {
      const res = await apiRequest<any>('/api/families/contribute', {
        method: 'POST',
        body: { amountCoins },
      });
      await loadFamilies({ silent: true });
      onRefreshUser?.();
      if (res?.prog?.leveledUp) {
        onToast(`🎉 Family Leveled Up to Lv.${res.prog.level} (Max ${res.prog.maxMembers} Members)!`);
      } else {
        onToast(`Added +${amountCoins.toLocaleString()} Family XP!`);
      }
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckin = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<any>('/api/families/checkin', { method: 'POST' });
      await loadFamilies({ silent: true });
      if (res?.prog?.leveledUp) {
        onToast(`🎉 Family Check-In +5,000 XP! Leveled Up to Lv.${res.prog.level}!`);
      } else {
        onToast('✅ Daily Family Check-In claimed: +5,000 Battle XP!');
      }
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const myFamily = data?.myFamily;
  const families = (data?.families || []) as any[];
  const levelTiers = (data?.levelTiers || DEFAULT_LEVEL_TIERS) as typeof DEFAULT_LEVEL_TIERS;
  const creationFee = data?.creationFeeCoins || 5000;
  const filtered = families.filter((f) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(f.name || '').toLowerCase().includes(q) ||
      String(f.family_code || '').toLowerCase().includes(q) ||
      String(f.owner_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', color: '#fff' }}>
      <OrnateHeader
        title="Families • Pariwar Hub"
        onBack={onBack}
        rightElement={
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="ap-tap"
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: '1px solid var(--gold-primary)',
              borderRadius: 14,
              padding: '5px 10px',
              color: 'var(--gold-light)',
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            + Create (5K 🪙)
          </button>
        }
      />

      <div style={{ display: 'flex', gap: 6, padding: '10px 14px' }}>
        {[
          { key: 'my', label: myFamily ? `My Family (Lv.${myFamily.level})` : 'My Family' },
          { key: 'all', label: `All Families (${families.length})` },
          { key: 'levels', label: 'Level & Slots' },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
              className="ap-tap"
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

      <div className="scroll-area" style={{ padding: '4px 14px 36px' }}>
        {loading && !data ? (
          <ListRowsSkeleton rows={5} />
        ) : error && !data ? (
          <ErrorRetryCard title="Couldn't load Families" message={error} onRetry={() => loadFamilies()} />
        ) : (
          <>
            {showCreate ? (
              <form
                onSubmit={handleCreate}
                style={{
                  background: 'linear-gradient(145deg, rgba(46,16,80,0.9), rgba(14,10,28,0.95))',
                  border: '1.5px solid var(--gold-primary)',
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 14, color: '#fde047' }}>Create New Family</strong>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#6ee7b7' }}>Fee: {creationFee.toLocaleString()} 🪙</span>
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>
                  Lv.1 starts with max 50 members. Level up via Family XP &amp; gifts to unlock 75 → 100 → 150 → 200 → 300 slots!
                </div>
                <input
                  className="input-dark"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Family Name (e.g. Royal Legends)"
                  style={{ margin: '8px 0 6px' }}
                />
                <input
                  className="input-dark"
                  value={newBio}
                  onChange={(e) => setNewBio(e.target.value)}
                  placeholder="Family Motto (optional)"
                  style={{ marginBottom: 10 }}
                />
                <button type="submit" disabled={busy} className="gold-btn" style={{ width: '100%', padding: 10 }}>
                  {busy ? 'Creating...' : `Create Family (${creationFee.toLocaleString()} Coins)`}
                </button>
              </form>
            ) : null}

            {tab === 'my' ? (
          myFamily ? (
            <>
              <div
                style={{
                  background: 'radial-gradient(circle at top, #1f1147 0%, #0f101d 75%)',
                  borderRadius: 18,
                  border: '1.5px solid var(--gold-primary)',
                  padding: 16,
                  textAlign: 'center',
                  marginBottom: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                  <AuraIcon name="palace" size={54} />
                </div>
                <div style={{ fontSize: 20, fontWeight: 900 }}>{myFamily.name}</div>
                <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                  Code: <strong>{myFamily.family_code}</strong> • {myFamily.tierTitle} • Leader: <strong>{myFamily.owner?.name}</strong>
                </div>

                {/* Member Slot Cap Bar */}
                <div style={{ marginTop: 10, background: 'rgba(0,0,0,0.28)', borderRadius: 10, padding: 10, textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, marginBottom: 4 }}>
                    <span>Family Slots (Lv.{myFamily.level})</span>
                    <span style={{ color: myFamily.is_full ? '#f87171' : '#34d399' }}>
                      {myFamily.member_count} / {myFamily.max_members} Members
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.round((myFamily.member_count / Math.max(1, myFamily.max_members)) * 100))}%`,
                        height: '100%',
                        background: myFamily.is_full ? '#ef4444' : 'linear-gradient(90deg, #a855f7, #fde047)',
                      }}
                    />
                  </div>
                </div>

                {/* Level-Up XP Bar */}
                <div style={{ marginTop: 8, background: 'rgba(0,0,0,0.28)', borderRadius: 10, padding: 10, textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, marginBottom: 4 }}>
                    <span style={{ color: '#fde047' }}>Family XP: {Number(myFamily.xp || 0).toLocaleString()}</span>
                    <span style={{ color: '#93c5fd' }}>
                      {myFamily.nextLevel
                        ? `Next Lv.${myFamily.nextLevel} (${myFamily.nextMaxMembers} slots) @ ${Number(myFamily.nextMinXp).toLocaleString()} XP`
                        : 'MAX LEVEL'}
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${
                          myFamily.nextMinXp
                            ? Math.min(100, Math.round((Number(myFamily.xp || 0) / myFamily.nextMinXp) * 100))
                            : 100
                        }%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #10b981, #fde047)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Daily Family Battle Check-In + Boost Family Level Card */}
              <div className="card-white" style={{ marginBottom: 14, borderColor: 'rgba(250,204,21,0.45)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div>
                    <strong style={{ fontSize: 13, color: '#fde047', display: 'block' }}>Daily Family Battle Check-In</strong>
                    <div style={{ fontSize: 10.5, color: '#a7f3d0' }}>Free +5,000 XP once every day for your Clan</div>
                  </div>
                  <button
                    disabled={busy || Boolean(myFamily.checkedInToday)}
                    onClick={handleCheckin}
                    className="gold-btn"
                    style={{
                      padding: '7px 12px',
                      fontSize: 11,
                      opacity: myFamily.checkedInToday ? 0.55 : 1,
                      flexShrink: 0,
                    }}
                  >
                    {myFamily.checkedInToday ? 'Checked In ✓' : 'Claim +5K XP'}
                  </button>
                </div>
                <strong style={{ fontSize: 13, color: '#fde047' }}>Level Up Family & Expand Member Slots</strong>
                <div style={{ fontSize: 11, color: '#cbd5e1', margin: '4px 0 8px' }}>
                  Every room gift automatically grants Family XP (1 Coin = 1 XP), or contribute Real Coins below to level up faster:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {[500, 2500, 10000].map((amt) => (
                    <button
                      key={amt}
                      disabled={busy}
                      onClick={() => handleContribute(amt)}
                      className="gold-btn"
                      style={{ padding: '8px 4px', fontSize: 11 }}
                    >
                      +{amt.toLocaleString()} XP
                      <div style={{ fontSize: 9, opacity: 0.8 }}>{amt.toLocaleString()} 🪙</div>
                    </button>
                  ))}
                </div>
              </div>

              <strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>
                Members Leaderboard ({myFamily.members?.length || 0}/{myFamily.max_members})
              </strong>
              {(myFamily.members || []).map((m: any) => (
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
                    marginBottom: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <AvatarDisplay avatarUrl={m.avatar_url} size={38} userLevel={m.user_level} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800 }}>
                        {m.name} {m.role === 'leader' ? '👑' : ''}
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>
                        UID: {m.custom_uid || m.uid} • Lv.{m.user_level}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: '#fde047' }}>
                    {Number(m.xp_contributed || 0).toLocaleString()} XP
                  </div>
                </div>
              ))}

              {myFamily.isMember && !myFamily.isLeader ? (
                <button
                  disabled={busy}
                  onClick={handleLeave}
                  style={{
                    width: '100%',
                    padding: 10,
                    marginTop: 6,
                    borderRadius: 12,
                    border: '1px solid rgba(248,113,113,0.45)',
                    background: 'rgba(239,68,68,0.12)',
                    color: '#fca5a5',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Leave Family
                </button>
              ) : null}

              {(myFamily.rooms || []).length > 0 ? (
                <div style={{ marginTop: 14 }}>
                  <strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>Family Rooms</strong>
                  {myFamily.rooms.map((r: any) => (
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
                      <AvatarDisplay avatarUrl={r.logo_url || r.host_avatar} size={42} shape="square" />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{r.title}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>Host: {r.host_name}</div>
                      </div>
                      <span style={{ fontSize: 11, color: '#34d399', fontWeight: 700 }}>{r.member_count} live</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="card-white" style={{ textAlign: 'center', padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#fde047', marginBottom: 6 }}>
                You haven&apos;t joined a Family yet
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 12 }}>
                Join any Family below or create your own Lv.1 Family (50 slots) for 5,000 Coins!
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input-dark"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Enter Family Code (e.g. 8888)"
                />
                <button disabled={busy} onClick={() => handleJoin()} className="emerald-btn">Join</button>
              </div>
            </div>
          )
        ) : null}

        {tab === 'all' ? (
          <>
            <input
              className="input-dark"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search families by name, leader or code..."
              style={{ marginBottom: 12 }}
            />
            {filtered.map((f) => {
              const isMine = data?.myFamilyId === f.id;
              return (
                <div
                  key={f.id}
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
                      <strong style={{ fontSize: 14, color: '#fde047' }}>{f.name}</strong>
                      <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 999, background: 'rgba(168,85,247,0.28)', color: '#e9d5ff', fontWeight: 800 }}>
                        Lv.{f.level}
                      </span>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>#{f.family_code}</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3 }}>
                      Leader: {f.owner_name} • {f.member_count}/{f.max_members} Members • {Number(f.xp || 0).toLocaleString()} XP
                    </div>
                  </div>
                  {isMine ? (
                    <span style={{ fontSize: 11, fontWeight: 900, color: '#34d399', padding: '6px 8px' }}>Joined ✓</span>
                  ) : f.is_full ? (
                    <span style={{ fontSize: 10, fontWeight: 800, color: '#f87171', padding: '6px 8px' }}>
                      Full ({f.member_count}/{f.max_members})
                    </span>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => handleJoin(f.family_code)}
                      className="emerald-btn"
                      style={{ padding: '7px 14px', fontSize: 12 }}
                    >
                      Join
                    </button>
                  )}
                </div>
              );
            })}
          </>
        ) : null}

        {tab === 'levels' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="card-white" style={{ marginBottom: 4 }}>
              <strong style={{ fontSize: 14, color: '#fde047' }}>Family Level Capacity Guide</strong>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>
                Every Family begins at Lv.1 with 50 maximum members. Earn XP via gifts or coin contributions to unlock higher member limits:
              </div>
            </div>
            {levelTiers.map((tier) => (
              <div
                key={tier.level}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(245,194,66,0.28)',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>{tier.title}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>Requires {tier.minXp.toLocaleString()} Family XP</div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 900, color: '#34d399' }}>Max {tier.maxMembers}</div>
              </div>
            ))}
          </div>
        ) : null}
          </>
        )}
      </div>
    </div>
  );
}
