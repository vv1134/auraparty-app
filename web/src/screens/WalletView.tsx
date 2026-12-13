import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';

interface CoinPackage {
  id: string;
  amountInr: number;
  coinsBase: number;
  coinsBonus: number;
  badge: string;
}

interface WalletOrder {
  id: string;
  order_id: string;
  amount_inr: number;
  coins_total: number;
  payment_method: string;
  status: string;
}

interface PayoutRecord {
  id: string;
  transfer_id: string;
  diamonds_debited: number;
  amount_inr: number;
  upi_id: string;
  status: string;
}

interface WalletSummary {
  coinBalance: number;
  diamondBalance: number;
  gemBalance: number;
  kycStatus: string;
  kycUpiId: string;
  packages: CoinPackage[];
  cashfreeMode: string;
  orders: WalletOrder[];
  payouts: PayoutRecord[];
}

interface WalletViewProps {
  onBack: () => void;
  onRefreshUser: () => void;
  onOpenIntegrationModal?: () => void;
  onToast: (msg: string) => void;
}

export function WalletView({ onBack, onRefreshUser, onOpenIntegrationModal, onToast }: WalletViewProps) {
  const [tab, setTab] = useState<'coin' | 'diamond' | 'gem'>('coin');
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'GPAY' | 'PAYTM' | 'CARD'>('UPI');
  const [pendingSandboxOrder, setPendingSandboxOrder] = useState<WalletOrder | null>(null);
  const [recordsVisible, setRecordsVisible] = useState(false);
  const [busyOrder, setBusyOrder] = useState(false);

  const [payoutDiamonds, setPayoutDiamonds] = useState('1000');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);

  const loadWallet = useCallback(async () => {
    const res = await apiRequest<WalletSummary>('/api/wallet');
    setWallet(res);
    if (res.kycUpiId && !payoutUpi) setPayoutUpi(res.kycUpiId);
  }, [payoutUpi]);

  useEffect(() => {
    loadWallet().catch(() => {});
  }, [loadWallet]);

  const handleSelectPackage = async (pkg: CoinPackage) => {
    setBusyOrder(true);
    try {
      const res = await apiRequest<{
        order: WalletOrder;
        checkout: { mode: string; checkoutUrl: string };
      }>('/api/wallet/recharge', {
        method: 'POST',
        body: { packageId: pkg.id, paymentMethod },
      });

      if (res.checkout.mode === 'sandbox_local') {
        setPendingSandboxOrder(res.order);
        onToast(`Sandbox Order ${res.order.order_id} created. Tap Simulate below.`);
      } else {
        window.location.href = res.checkout.checkoutUrl;
      }
      await loadWallet();
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyOrder(false);
    }
  };

  const handleCompleteSandbox = async () => {
    if (!pendingSandboxOrder) return;
    setBusyOrder(true);
    try {
      const res = await apiRequest<{ coinBalance: number }>('/api/wallet/sandbox-complete', {
        method: 'POST',
        body: { orderId: pendingSandboxOrder.order_id },
      });
      setPendingSandboxOrder(null);
      await loadWallet();
      onRefreshUser();
      onToast(`Sandbox Credited! New Coin Balance: ${res.coinBalance.toLocaleString()}`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyOrder(false);
    }
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numDiamonds = parseInt(payoutDiamonds, 10);
    if (!Number.isFinite(numDiamonds) || numDiamonds < 1000) {
      onToast('Minimum withdrawal is 1,000 Diamonds (₹100).');
      return;
    }
    setPayoutBusy(true);
    try {
      const res = await apiRequest<{ payout: PayoutRecord; mode: string }>('/api/wallet/payout', {
        method: 'POST',
        body: { diamonds: numDiamonds, upiId: payoutUpi.trim() || undefined },
      });
      await loadWallet();
      onRefreshUser();
      onToast(`Payout ${res.payout.transfer_id} (₹${res.payout.amount_inr}) ${res.payout.status}`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setPayoutBusy(false);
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
          { key: 'coin', label: 'Coin' },
          { key: 'diamond', label: 'Diamond' },
          { key: 'gem', label: 'Gem' },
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
                minWidth: 70,
                fontSize: 15,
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
        {/* Wallet Under Integration Banner */}
        <div
          className="shimmer-card"
          style={{
            background: 'linear-gradient(135deg, #3b1d68 0%, #1e1b4b 100%)',
            border: '1.5px solid #f5c242',
            borderRadius: 14,
            padding: 12,
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#fde047' }}>
              🚧 Wallet Under Integration
            </div>
            <div style={{ fontSize: 11, color: '#e2e8f0', marginTop: 2 }}>
              Live UPI/Card billing is integrating. Use Free Fun Coins to play & enjoy!
            </div>
          </div>
          <button
            onClick={() => onOpenIntegrationModal?.()}
            className="gold-btn"
            style={{ padding: '7px 12px', fontSize: 11, whiteSpace: 'nowrap' }}
          >
            +50K Free 🪙
          </button>
        </div>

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
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>🪙 balance:</div>
                <div style={{ fontSize: 32, fontWeight: 900, color: '#fff' }}>
                  {(wallet?.coinBalance ?? 0).toLocaleString()}
                </div>
              </div>
              <button
                onClick={() => setRecordsVisible(true)}
                style={{
                  border: '1px solid #fff',
                  borderRadius: 18,
                  padding: '6px 12px',
                  background: 'rgba(0,0,0,0.12)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Recharge records
              </button>
            </div>

            <div
              style={{
                background: 'linear-gradient(90deg, #e85a34, #f29238)',
                borderRadius: 12,
                padding: 11,
                color: '#fff',
                fontWeight: 800,
                fontSize: 12,
                marginBottom: 14,
              }}
            >
              🎁 Support your favorite chatroom creators — 70% goes directly to them!
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 15 }}>Recharge methods</strong>
              <span className="card-white" style={{ padding: '4px 10px', borderRadius: 14, fontSize: 12, fontWeight: 700 }}>
                🇮🇳 India
              </span>
            </div>

            <div
              className="card-white"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                borderColor: 'var(--gold-border)',
                marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 22 }}>🏦</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800 }}>Cashfree Payments (Official PG)</div>
                <div style={{ fontSize: 11, color: 'var(--emerald-mid)', fontWeight: 700 }}>
                  Mode: {wallet?.cashfreeMode === 'production' ? 'Live INR' : 'Sandbox Test Mode'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {(['UPI', 'GPAY', 'PAYTM', 'CARD'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  style={{
                    flex: 1,
                    padding: '8px 4px',
                    borderRadius: 12,
                    border: `1px solid ${paymentMethod === m ? 'var(--gold-primary)' : 'rgba(255,255,255,0.16)'}`,
                    background: paymentMethod === m ? 'var(--gold-primary)' : 'rgba(255,255,255,0.08)',
                    color: paymentMethod === m ? 'var(--text-dark)' : '#cbd5e1',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {m === 'GPAY' ? 'GPay' : m === 'PAYTM' ? 'Paytm' : m}
                </button>
              ))}
            </div>

            {pendingSandboxOrder ? (
              <div
                style={{
                  background: '#e7f8ee',
                  borderRadius: 14,
                  padding: 12,
                  border: '1.5px solid var(--emerald-bright)',
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--emerald-deep)' }}>
                  🧪 Sandbox Order Pending: {pendingSandboxOrder.order_id} (₹{pendingSandboxOrder.amount_inr})
                </div>
                <div style={{ fontSize: 11, color: 'var(--emerald-dark)', margin: '6px 0' }}>
                  No live Cashfree keys are configured in server `.env`. Complete this test order to verify coin crediting without charging real money.
                </div>
                <button
                  disabled={busyOrder}
                  onClick={handleCompleteSandbox}
                  className="emerald-btn"
                  style={{ width: '100%' }}
                >
                  Simulate Cashfree Success (+{pendingSandboxOrder.coins_total} Coins)
                </button>
              </div>
            ) : null}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {(wallet?.packages || []).map((pkg) => (
                <button
                  key={pkg.id}
                  disabled={busyOrder}
                  onClick={() => handleSelectPackage(pkg)}
                  className="card-white"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      background: '#e55c3c',
                      color: '#fff',
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: 8,
                      marginBottom: 6,
                    }}
                  >
                    {pkg.badge}
                  </span>
                  <span style={{ fontSize: 24 }}>🪙</span>
                  <span style={{ fontSize: 15, fontWeight: 900, marginTop: 4 }}>
                    {pkg.coinsBase.toLocaleString()}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                    +{pkg.coinsBonus.toLocaleString()}
                  </span>
                  <span
                    className="gold-btn"
                    style={{ width: '100%', padding: '6px 4px', fontSize: 12, textAlign: 'center' }}
                  >
                    INR {pkg.amountInr}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {tab === 'diamond' ? (
          <>
            <div
              style={{
                borderRadius: 16,
                padding: 18,
                background: 'linear-gradient(135deg, #275bb5, #4c8bf5)',
                color: '#fff',
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: '#e3efff' }}>
                💎 Creator Diamonds (Withdrawable):
              </div>
              <div style={{ fontSize: 32, fontWeight: 900 }}>
                {(wallet?.diamondBalance ?? 0).toLocaleString()}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#e3efff' }}>
                ≈ ₹{((wallet?.diamondBalance ?? 0) / 10).toFixed(2)} INR (10 💎 = ₹1)
              </div>
            </div>

            <form className="card-white" onSubmit={handlePayout} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>Withdraw via Cashfree Payouts</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 10px' }}>
                KYC Status:{' '}
                <strong style={{ color: 'var(--emerald-mid)' }}>
                  {wallet?.kycStatus?.toUpperCase()}
                </strong>
                {wallet?.kycStatus !== 'verified' ? ' — Verify KYC in My tab first.' : ''}
              </div>
              <label style={{ fontSize: 12, fontWeight: 700 }}>Diamonds (Min 1,000 = ₹100)</label>
              <input
                className="input-sand"
                type="number"
                min={1000}
                value={payoutDiamonds}
                onChange={(e) => setPayoutDiamonds(e.target.value)}
                style={{ margin: '4px 0 10px' }}
              />
              <label style={{ fontSize: 12, fontWeight: 700 }}>UPI ID</label>
              <input
                className="input-sand"
                value={payoutUpi}
                onChange={(e) => setPayoutUpi(e.target.value)}
                placeholder="creator@okicici"
                style={{ margin: '4px 0 12px' }}
              />
              <button
                type="submit"
                disabled={payoutBusy || wallet?.kycStatus !== 'verified'}
                className="emerald-btn"
                style={{ width: '100%' }}
              >
                {payoutBusy
                  ? 'Requesting...'
                  : `Request UPI Payout (₹${((parseInt(payoutDiamonds, 10) || 0) / 10).toFixed(2)})`}
              </button>
            </form>

            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Recent Payouts</div>
            {(wallet?.payouts || []).map((p) => (
              <div
                key={p.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>₹{p.amount_inr} → {p.upi_id}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.transfer_id}</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-dark)' }}>{p.status}</span>
              </div>
            ))}
          </>
        ) : null}

        {tab === 'gem' ? (
          <div
            style={{
              borderRadius: 16,
              padding: 18,
              background: 'linear-gradient(135deg, #b833ff, #7214bd)',
              color: '#fff',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700 }}>✨ Free Entertainment Gems:</div>
            <div style={{ fontSize: 32, fontWeight: 900 }}>
              {(wallet?.gemBalance ?? 0).toLocaleString()}
            </div>
            <div style={{ fontSize: 12 }}>
              Earned from Daily Check-ins & Invites (Non-cash profile rewards)
            </div>
          </div>
        ) : null}
      </div>

      {recordsVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setRecordsVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong style={{ fontSize: 17 }}>Recharge & Order Records</strong>
              <button
                onClick={() => setRecordsVisible(false)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            {(wallet?.orders || []).length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No recharge orders yet.</div>
            ) : (
              wallet?.orders.map((o) => (
                <div
                  key={o.id}
                  className="card-white"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      INR {o.amount_inr} → +{o.coins_total} Coins ({o.payment_method})
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{o.order_id}</div>
                  </div>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: o.status === 'PAID' ? 'var(--emerald-mid)' : 'var(--gold-dark)',
                    }}
                  >
                    {o.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
