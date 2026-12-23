import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { BadgeDefinition, UserBadge, UserProfile } from '../types';
import { OrnateHeader } from '../components/OrnateHeader';
import { ErrorRetryCard, ListRowsSkeleton } from '../components/AppSkeleton';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { BadgeChip, BadgeCrestSvg } from '../components/badges/BadgeChip';
import { AuraIcon } from '../components/icons/AuraSvgIcons';

interface BadgesViewProps {
  user: UserProfile;
  onBack: () => void;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
}

interface BadgesResponse {
  catalog: BadgeDefinition[];
  ownedBadges: UserBadge[];
  applications: any[];
  activeMinutes: number;
  equippedBadge: string;
  merchants: Array<{
    id: string;
    uid: string;
    custom_uid?: string;
    name: string;
    avatar_url: string;
    vip_level: number;
    user_level: number;
    whatsapp_number?: string;
    seller_role?: string;
  }>;
  transfers: Array<{
    id: string;
    merchant_id: string;
    merchant_name: string;
    merchant_uid: string;
    buyer_id: string;
    buyer_name: string;
    buyer_uid: string;
    coins_amount: number;
    reference_note: string;
    created_at: string;
  }>;
}

export function BadgesView({ user, onBack, onRefreshUser, onToast }: BadgesViewProps) {
  const [data, setData] = useState<BadgesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'badges' | 'merchants'>('badges');
  const [busyId, setBusyId] = useState('');
  const [buyerUid, setBuyerUid] = useState('');
  const [sellCoins, setSellCoins] = useState('500');
  const [sellNote, setSellNote] = useState('Official Coin Sale');
  const [waNumber, setWaNumber] = useState(user.whatsappNumber || '');
  const [appointUid, setAppointUid] = useState('');

  const loadBadges = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<BadgesResponse>('/api/badges');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load badges');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBadges().catch(() => {});
  }, [loadBadges]);

  const ownedSet = new Set((data?.ownedBadges || []).map((b) => b.badge_id));
  const pendingMap = new Map(
    (data?.applications || []).filter((a) => a.status === 'pending').map((a) => [a.badge_id, a])
  );
  const isSuperMerchant = ownedSet.has('super_merchant');
  const isMerchantOrAdmin =
    isSuperMerchant || ownedSet.has('merchant') || user.role === 'admin' || user.role === 'super_admin';

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('wa');
    try {
      await apiRequest('/api/badges/whatsapp', {
        method: 'PATCH',
        body: { whatsappNumber: waNumber.trim() },
      });
      await loadBadges();
      onRefreshUser();
      onToast('Seller WhatsApp number saved! Buyers can now message you.');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleAppointMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointUid.trim()) return;
    setBusyId('appoint');
    try {
      const res = await apiRequest<{ targetName: string }>('/api/badges/super-merchant-appoint', {
        method: 'POST',
        body: { targetUid: appointUid.trim() },
      });
      setAppointUid('');
      await loadBadges();
      onToast(`Appointed ${res.targetName} as Official Merchant!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleApply = async (b: BadgeDefinition) => {
    setBusyId(b.id);
    try {
      await apiRequest('/api/badges/apply', {
        method: 'POST',
        body: { badgeId: b.id, reason: `Application for ${b.name}` },
      });
      await loadBadges();
      onRefreshUser();
      onToast(`Applied for ${b.name}! Pending Super Admin approval.`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleClaimMilestone = async (b: BadgeDefinition) => {
    setBusyId(b.id);
    try {
      await apiRequest('/api/badges/claim-milestone', {
        method: 'POST',
        body: { badgeId: b.id },
      });
      await loadBadges();
      onRefreshUser();
      onToast(`🏅 Unlocked ${b.name}!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleEquip = async (badgeId: string) => {
    const nextId = data?.equippedBadge === badgeId ? '' : badgeId;
    setBusyId(badgeId);
    try {
      await apiRequest('/api/badges/equip', {
        method: 'POST',
        body: { badgeId: nextId },
      });
      await loadBadges();
      onRefreshUser();
      onToast(nextId ? 'Badge equipped next to your name!' : 'Badge unequipped');
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleMerchantSell = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(sellCoins, 10);
    if (!buyerUid.trim() || !Number.isFinite(amt) || amt < 10) {
      onToast('Enter valid Buyer UID & Coin amount (min 10).');
      return;
    }
    setBusyId('sell');
    try {
      const res = await apiRequest<{ buyer: { name: string; uid: string } }>('/api/badges/merchant-sell', {
        method: 'POST',
        body: { buyerUid: buyerUid.trim(), amountCoins: amt, note: sellNote.trim() },
      });
      setBuyerUid('');
      await loadBadges();
      onRefreshUser();
      onToast(`🪙 Sold ${amt.toLocaleString()} Real Coins to ${res.buyer.name} (${res.buyer.uid})!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--app-bg, var(--bg-light))', color: 'var(--text-ink)' }}>
      <OrnateHeader title="Badges & Official Merchants" onBack={onBack} />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '10px 14px' }}>
        <button
          onClick={() => setTab('badges')}
          style={{
            padding: '9px',
            borderRadius: 12,
            border: tab === 'badges' ? '1px solid transparent' : '1px solid var(--border-subtle)',
            background: tab === 'badges'
              ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
              : 'var(--surface-card)',
            color: tab === 'badges' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: 12,
            cursor: 'pointer',
            boxShadow: tab === 'badges' ? '0 4px 12px rgba(37, 99, 235, 0.24)' : 'var(--shadow-card)',
          }}
        >
          Royal Badges ({ownedSet.size})
        </button>
        <button
          onClick={() => setTab('merchants')}
          style={{
            padding: '9px',
            borderRadius: 12,
            border: tab === 'merchants' ? '1px solid transparent' : '1px solid var(--border-subtle)',
            background: tab === 'merchants'
              ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
              : 'var(--surface-card)',
            color: tab === 'merchants' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: 12,
            cursor: 'pointer',
            boxShadow: tab === 'merchants' ? '0 4px 12px rgba(37, 99, 235, 0.24)' : 'var(--shadow-card)',
          }}
        >
          Official Merchants ({data?.merchants?.length || 0})
        </button>
      </div>

      <div className="scroll-area" style={{ padding: '0 14px 28px' }}>
        {loading && !data ? (
          <ListRowsSkeleton rows={5} />
        ) : error && !data ? (
          <ErrorRetryCard title="Couldn't load Badges" message={error} onRetry={() => loadBadges()} />
        ) : tab === 'badges' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="card-white" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Your Active Time &amp; Equipped Crest</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-ink)', marginTop: 2 }}>
                  ⏱️ {data?.activeMinutes || 0} active mins • {data?.equippedBadge ? <BadgeChip badgeId={data.equippedBadge} /> : 'None equipped'}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Real Coins</div>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--accent-gold)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <AuraIcon name="coin" size={14} /> {user.coinBalance.toLocaleString()}
                </div>
              </div>
            </div>

            {(data?.catalog || []).map((b) => {
              const owned = ownedSet.has(b.id);
              const pending = pendingMap.has(b.id);
              const equipped = data?.equippedBadge === b.id;
              const canClaimMilestone = b.autoUnlock && !owned && (data?.activeMinutes || 0) >= b.minMinutes;

              return (
                <div
                  key={b.id}
                  className="card-white"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    borderColor: owned ? b.color : 'var(--border-subtle)',
                  }}
                >
                  <BadgeCrestSvg badgeId={b.id} size={42} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', color: 'var(--text-ink)' }}>
                      <strong style={{ fontSize: 13.5 }}>{b.name}</strong>
                      <BadgeChip badgeId={b.id} compact />
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{b.desc}</div>
                    {b.autoUnlock ? (
                      <div style={{ fontSize: 10.5, color: 'var(--text-emerald)', fontWeight: 600, marginTop: 2 }}>
                        Time Progress: {Math.min(data?.activeMinutes || 0, b.minMinutes)}/{b.minMinutes} mins
                      </div>
                    ) : b.adminOnly ? (
                      <div style={{ fontSize: 10.5, color: 'var(--accent-royal)', fontWeight: 600, marginTop: 2 }}>Granted exclusively by Super Admin</div>
                    ) : (
                      <div style={{ fontSize: 10.5, color: 'var(--accent-gold)', fontWeight: 700, marginTop: 2 }}>
                        Application Fee: {b.coinFee.toLocaleString()} Real Coins
                      </div>
                    )}
                  </div>

                  {owned ? (
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleEquip(b.id)}
                      className={equipped ? 'emerald-btn' : 'royal-btn'}
                      style={{ padding: '7px 12px', fontSize: 11 }}
                    >
                      {equipped ? 'Equipped ✓' : 'Equip'}
                    </button>
                  ) : pending ? (
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent-gold)', padding: '6px 8px', background: 'var(--accent-gold-bg)', borderRadius: 10 }}>
                      Pending
                    </span>
                  ) : b.autoUnlock ? (
                    <button
                      disabled={!canClaimMilestone || busyId === b.id}
                      onClick={() => handleClaimMilestone(b)}
                      className="royal-btn"
                      style={{ padding: '7px 12px', fontSize: 11, opacity: canClaimMilestone ? 1 : 0.45 }}
                    >
                      {canClaimMilestone ? 'Claim' : 'Locked'}
                    </button>
                  ) : b.adminOnly ? (
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>Admin Only</span>
                  ) : (
                    <button
                      disabled={busyId === b.id}
                      onClick={() => handleApply(b)}
                      className="gold-btn"
                      style={{ padding: '7px 12px', fontSize: 11 }}
                    >
                      {busyId === b.id ? '...' : `Apply (${b.coinFee})`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isMerchantOrAdmin ? (
              <>
                <form onSubmit={handleSaveWhatsApp} className="card-white" style={{ borderColor: '#22c55e' }}>
                  <strong style={{ fontSize: 13.5, color: 'var(--text-emerald)', display: 'block', marginBottom: 4 }}>
                    Seller WhatsApp Contact {user.whatsappNumber ? '(Saved)' : '(Action Needed!)'}
                  </strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Add your WhatsApp number so coin buyers and Merchants can chat with you directly before purchase.
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input-sand"
                      placeholder="+919876543210"
                      value={waNumber}
                      onChange={(e) => setWaNumber(e.target.value)}
                    />
                    <button disabled={busyId === 'wa'} type="submit" className="emerald-btn" style={{ padding: '8px 14px', fontSize: 12 }}>
                      {busyId === 'wa' ? '...' : 'Save'}
                    </button>
                  </div>
                </form>

                {(isSuperMerchant || user.role === 'super_admin') ? (
                  <form onSubmit={handleAppointMerchant} className="card-white" style={{ borderColor: 'var(--gold-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <BadgeChip badgeId="super_merchant" compact />
                      <strong style={{ fontSize: 13, color: 'var(--text-ink)' }}>Super Merchant Desk: Appoint Official Merchant</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input-sand"
                        placeholder="Target User UID"
                        value={appointUid}
                        onChange={(e) => setAppointUid(e.target.value)}
                      />
                      <button disabled={busyId === 'appoint'} type="submit" className="royal-btn" style={{ padding: '8px 14px', fontSize: 12 }}>
                        Appoint
                      </button>
                    </div>
                  </form>
                ) : null}

                <form onSubmit={handleMerchantSell} className="card-white" style={{ borderColor: 'var(--gold-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <BadgeChip badgeId={isSuperMerchant ? 'super_merchant' : 'merchant'} />
                    <strong style={{ fontSize: 13, color: 'var(--text-ink)' }}>
                      {isSuperMerchant ? 'Wholesale / Retail Coin Transfer' : 'Sell / Transfer Real Coins'}
                    </strong>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Available Stock: <strong style={{ color: 'var(--accent-gold)' }}>{user.coinBalance.toLocaleString()} Real Coins</strong>
                  </div>
                  <input
                    className="input-sand"
                    placeholder="Buyer / Merchant UID"
                    value={buyerUid}
                    onChange={(e) => setBuyerUid(e.target.value)}
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                    <input
                      className="input-sand"
                      type="number"
                      min={10}
                      placeholder="Coins amount"
                      value={sellCoins}
                      onChange={(e) => setSellCoins(e.target.value)}
                    />
                    <input
                      className="input-sand"
                      placeholder="Note / Order Ref"
                      value={sellNote}
                      onChange={(e) => setSellNote(e.target.value)}
                    />
                  </div>
                  <button disabled={busyId === 'sell'} type="submit" className="royal-btn" style={{ width: '100%' }}>
                    {busyId === 'sell' ? 'Transferring...' : 'Transfer Real Coins Now'}
                  </button>
                </form>
              </>
            ) : (
              <div className="card-white" style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                <strong style={{ color: 'var(--text-ink)' }}>How to get Real Coins (₹100 = 4,000,000 Coins):</strong>
                <br />
                Share your UID (<strong style={{ color: 'var(--accent-royal)' }}>{user.customUid || user.uid}</strong>) with any verified <strong>Official Merchant</strong> below to get Real Coins!
                <br />
                Want to become an Official Merchant Coin Seller? Apply under the <strong>Royal Badges</strong> tab!
              </div>
            )}

            <div className="card-white">
              <strong style={{ fontSize: 13.5, color: 'var(--text-ink)', display: 'block', marginBottom: 8 }}>
                Verified Official Coin Merchants
              </strong>
              {(data?.merchants || []).length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No Official Merchants active yet — Super Admin can grant the Merchant badge anytime.</div>
              ) : (
                data?.merchants.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--divider)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AvatarDisplay avatarUrl={m.avatar_url} size={36} userLevel={m.user_level} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-ink)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {m.name} <BadgeChip badgeId={m.seller_role || 'merchant'} compact />
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          UID: {m.custom_uid || m.uid} {m.whatsapp_number ? `• ${m.whatsapp_number}` : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {m.whatsapp_number ? (
                        <a
                          href={`https://wa.me/${m.whatsapp_number.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            padding: '5px 10px',
                            borderRadius: 999,
                            background: '#16a34a',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 800,
                            textDecoration: 'none',
                          }}
                        >
                          WhatsApp
                        </a>
                      ) : null}
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(m.custom_uid || m.uid).catch(() => {});
                          onToast(`Copied UID ${m.custom_uid || m.uid}`);
                        }}
                        className="royal-btn"
                        style={{ padding: '5px 10px', fontSize: 11 }}
                      >
                        Copy UID
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {(data?.transfers || []).length > 0 ? (
              <div className="card-white">
                <strong style={{ fontSize: 13.5, color: 'var(--text-ink)', display: 'block', marginBottom: 6 }}>
                  Recent Merchant Coin Transfers
                </strong>
                {data?.transfers.map((t) => (
                  <div key={t.id} style={{ fontSize: 11.5, padding: '6px 0', borderBottom: '1px solid var(--divider)', display: 'flex', justifyContent: 'space-between', color: 'var(--text-ink)' }}>
                    <span>
                      <strong>{t.merchant_name}</strong> → <strong>{t.buyer_name}</strong> ({t.buyer_uid})
                    </span>
                    <strong style={{ color: 'var(--accent-gold)' }}>+{t.coins_amount.toLocaleString()}</strong>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
