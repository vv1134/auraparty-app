import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIcon } from '../components/icons/AuraSvgIcons';

interface PayoutRecord {
  id: string;
  transfer_id: string;
  diamonds_debited: number;
  amount_inr: number;
  upi_id: string;
  status: string;
}

interface MerchantRow {
  id: string;
  uid: string;
  custom_uid?: string;
  name: string;
  avatar_url: string;
  vip_level: number;
  user_level: number;
  whatsapp_number?: string;
  seller_role?: string;
}

interface CoinPackageRow {
  id: string;
  amountInr: number;
  coinsBase: number;
  coinsBonus: number;
  badge?: string;
}

interface WalletSummary {
  coinBalance: number;
  funCoins: number;
  funCoinsClaimed: boolean;
  diamondBalance: number;
  gemBalance: number;
  packages?: CoinPackageRow[];
  cashfreeMode?: string;
  merchants: MerchantRow[];
}

interface WalletViewProps {
  onBack: () => void;
  onRefreshUser: () => void;
  onOpenIntegrationModal?: () => void;
  onOpenBadges?: () => void;
  onOpenAgency?: () => void;
  onToast: (msg: string) => void;
}

export function WalletView({ onBack, onRefreshUser, onOpenIntegrationModal, onOpenBadges, onToast }: WalletViewProps) {
  const [tab, setTab] = useState<'coin' | 'fun'>('coin');
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [recordsVisible, setRecordsVisible] = useState(false);
  const [ledgerRecords, setLedgerRecords] = useState<any[]>([]);
  const [buyingPackId, setBuyingPackId] = useState('');
  const [pendingSandboxOrder, setPendingSandboxOrder] = useState<{ orderId: string; amountInr: number; coinsTotal: number } | null>(null);

  const loadWallet = useCallback(async () => {
    const res = await apiRequest<WalletSummary>('/api/wallet');
    setWallet(res);
  }, []);

  useEffect(() => {
    loadWallet().catch(() => {});
  }, [loadWallet]);

  const openRecords = async () => {
    setRecordsVisible(true);
    try {
      const res = await apiRequest<{ ledger: any[] }>('/api/wallet/records');
      setLedgerRecords(res.ledger || []);
    } catch {
      // ignore
    }
  };

  const handleBuyPackage = async (pack: CoinPackageRow) => {
    setBuyingPackId(pack.id);
    try {
      const res = await apiRequest<{
        order: { order_id: string; amount_inr: number; coins_total: number };
        checkout: { checkoutUrl?: string; mode?: string };
      }>('/api/wallet/recharge', {
        method: 'POST',
        body: { packageId: pack.id, paymentMethod: 'UPI' },
      });
      if (res.checkout?.mode === 'sandbox_local' || wallet?.cashfreeMode === 'sandbox_local') {
        setPendingSandboxOrder({
          orderId: res.order.order_id,
          amountInr: res.order.amount_inr,
          coinsTotal: res.order.coins_total,
        });
        onToast(`Order ₹${res.order.amount_inr} created — tap Complete Sandbox Test below!`);
      } else if (res.checkout?.checkoutUrl) {
        window.open(res.checkout.checkoutUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      onToast(err.message || 'Could not start recharge');
    } finally {
      setBuyingPackId('');
    }
  };

  const handleCompleteSandbox = async () => {
    if (!pendingSandboxOrder) return;
    setBuyingPackId(pendingSandboxOrder.orderId);
    try {
      await apiRequest('/api/wallet/sandbox-complete', {
        method: 'POST',
        body: { orderId: pendingSandboxOrder.orderId },
      });
      onToast(`+${pendingSandboxOrder.coinsTotal.toLocaleString()} Real Coins credited!`);
      setPendingSandboxOrder(null);
      await loadWallet();
      onRefreshUser();
    } catch (err: any) {
      onToast(err.message || 'Could not complete sandbox order');
    } finally {
      setBuyingPackId('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <OrnateHeader title="Wallet" onBack={onBack} />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-around',
          background: '#111631',
          borderBottom: '1px solid rgba(245,194,66,0.3)',
          paddingTop: 8,
          flexShrink: 0,
        }}
      >
        {[
          { key: 'coin', label: 'Real Coins' },
          { key: 'fun', label: 'Fun Wallet' },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
              style={{
                background: 'none',
                border: 'none',
                paddingBottom: 8,
                minWidth: 80,
                fontSize: 14,
                fontWeight: active ? 900 : 700,
                color: active ? 'var(--gold-light)' : '#94a3b8',
                borderBottom: active ? '3px solid var(--gold-primary)' : '3px solid transparent',
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="scroll-area" style={{ padding: 14, background: 'var(--bg-light)', color: '#fff' }}>
        {tab === 'coin' ? (
          <>
            <div
              style={{
                borderRadius: 16,
                padding: 18,
                background: 'linear-gradient(135deg, #ffdf6d 0%, #f5b82e 55%, #de9310 100%)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
                color: '#2b1b06',
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <AuraIcon name="coin" size={16} /> Real Coins Balance (40,000 Coins = ₹1 • ₹100 = 4,000,000 Coins)
                </div>
                <div style={{ fontSize: 32, fontWeight: 900, color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.4)' }}>
                  {(wallet?.coinBalance ?? 0).toLocaleString()}
                </div>
              </div>
              <button
                onClick={openRecords}
                style={{
                  border: '1px solid #fff',
                  borderRadius: 18,
                  padding: '6px 12px',
                  background: 'rgba(0,0,0,0.2)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                History
              </button>
            </div>

            {(wallet?.packages || []).length > 0 ? (
              <div className="card-white" style={{ marginBottom: 12, borderColor: 'rgba(250,204,21,0.4)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 14, color: 'var(--gold-light)' }}>Instant Coin Recharge Packs</strong>
                  <span style={{ fontSize: 10, fontWeight: 800, color: '#6ee7b7' }}>₹100 = 4,000,000 Coins</span>
                </div>
                {pendingSandboxOrder ? (
                  <div style={{ background: 'rgba(16,185,129,0.16)', border: '1px solid #34d399', borderRadius: 12, padding: 10, marginBottom: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#a7f3d0', marginBottom: 6 }}>
                      Order ₹{pendingSandboxOrder.amountInr} → +{pendingSandboxOrder.coinsTotal.toLocaleString()} Coins
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(buyingPackId)}
                      onClick={handleCompleteSandbox}
                      className="emerald-btn"
                      style={{ width: '100%', padding: '8px 12px', fontSize: 12 }}
                    >
                      {buyingPackId ? 'Crediting...' : 'Complete Sandbox Top-Up ✓'}
                    </button>
                  </div>
                ) : null}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {(wallet?.packages || []).map((pack) => {
                    const totalPack = pack.coinsBase + pack.coinsBonus;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        disabled={Boolean(buyingPackId)}
                        onClick={() => handleBuyPackage(pack)}
                        style={{
                          padding: '10px 8px',
                          borderRadius: 12,
                          border: '1px solid rgba(250,204,21,0.35)',
                          background: 'rgba(255,255,255,0.05)',
                          color: '#fff',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <strong style={{ fontSize: 15, color: '#fde047' }}>₹{pack.amountInr}</strong>
                          {pack.badge ? (
                            <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 999, background: 'rgba(236,72,153,0.3)', color: '#f9a8d4' }}>
                              {pack.badge}
                            </span>
                          ) : null}
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#e2e8f0' }}>
                          {totalPack >= 1000000 ? `${(totalPack / 1000000).toFixed(totalPack % 1000000 === 0 ? 0 : 1)}M` : totalPack.toLocaleString()} Coins
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>
                          {pack.coinsBonus > 0 ? `Includes +${(pack.coinsBonus / 1000000).toFixed(1)}M bonus` : '40,000 Coins / ₹1'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="card-white" style={{ marginBottom: 12, borderColor: '#f59e0b' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong style={{ fontSize: 14, color: 'var(--gold-light)' }}>Official Coin Merchants</strong>
                {onOpenBadges ? (
                  <button onClick={onOpenBadges} className="gold-btn" style={{ padding: '4px 10px', fontSize: 11 }}>
                    Open Merchant Desk
                  </button>
                ) : null}
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>
                Official rate: <strong>₹100 = 4,000,000 Real Coins</strong> (40,000 Coins = ₹1 INR). Buy directly from verified <strong>Official Merchants</strong> — recharges automatically count toward your <strong>VIP 1–10</strong> progression!
              </p>

              {(wallet?.merchants || []).length === 0 ? (
                <div style={{ fontSize: 12, color: '#94a3b8' }}>No Official Merchants listed yet — contact Super Admin or apply for the Official Merchant badge!</div>
              ) : (
                wallet?.merchants.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '9px 0',
                      borderTop: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <AvatarDisplay avatarUrl={m.avatar_url} size={36} userLevel={m.user_level} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {m.name} <BadgeChip badgeId={m.seller_role || 'merchant'} compact />
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          UID: {m.custom_uid || m.uid} {m.whatsapp_number ? `• ${m.whatsapp_number}` : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      {m.whatsapp_number ? (
                        <a
                          href={`https://wa.me/${m.whatsapp_number.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            padding: '6px 10px',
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
                        className="gold-btn"
                        style={{ padding: '6px 10px', fontSize: 11 }}
                      >
                        UID
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : null}

        {tab === 'fun' ? (
          <>
            <div
              style={{
                borderRadius: 16,
                padding: 18,
                background: 'linear-gradient(135deg, #0284c7, #1e3a8a)',
                color: '#fff',
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: '#bae6fd', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AuraIcon name="fun_coin" size={18} /> Fun Play Wallet (Practice Games Only)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, marginTop: 4 }}>
                {(wallet?.funCoins ?? 0).toLocaleString()}
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                Separate entertainment balance for practice play across all 10 AuraParty games.
              </div>
            </div>

            {!wallet?.funCoinsClaimed ? (
              <button
                onClick={() => onOpenIntegrationModal?.()}
                className="gold-btn"
                style={{ width: '100%', padding: 12 }}
              >
                Claim 1-Time +10,000,000 Fun Coins Bonus
              </button>
            ) : (
              <div className="card-white" style={{ textAlign: 'center', color: '#6ee7b7', fontWeight: 800, fontSize: 12 }}>
                ✓ 1-Time +10,000,000 Fun Coins Welcome Bonus Claimed
              </div>
            )}
          </>
        ) : null}
      </div>

      {recordsVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setRecordsVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '72vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 10px' }}>Wallet Audit History</h3>
            {ledgerRecords.map((l) => (
              <div key={l.id} style={{ padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{l.note}</div>
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>{l.tx_type} • {new Date(l.created_at).toLocaleString()}</div>
                </div>
                <strong style={{ color: l.delta >= 0 ? '#34d399' : '#f87171' }}>
                  {l.delta >= 0 ? `+${l.delta}` : l.delta} {l.currency}
                </strong>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
