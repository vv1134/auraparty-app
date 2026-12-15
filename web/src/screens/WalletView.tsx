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

interface WalletSummary {
  coinBalance: number;
  funCoins: number;
  funCoinsClaimed: boolean;
  diamondBalance: number;
  gemBalance: number;
  kycStatus: string;
  kycUpiId: string;
  isAgencyOwner?: boolean;
  canWithdrawCash?: boolean;
  ownedAgency?: {
    id: string;
    agency_code: string;
    name: string;
    member_count: number;
    max_members: number;
    monthly_diamonds: number;
  } | null;
  economy?: {
    DIAMONDS_PER_EXCHANGE_COIN?: number;
    DIAMONDS_PER_INR?: number;
    AGENCY_INR_PER_LAKH_DIAMONDS?: number;
    MIN_PAYOUT_DIAMONDS?: number;
  };
  merchants: MerchantRow[];
  payouts: PayoutRecord[];
}

interface WalletViewProps {
  onBack: () => void;
  onRefreshUser: () => void;
  onOpenIntegrationModal?: () => void;
  onOpenBadges?: () => void;
  onOpenAgency?: () => void;
  onToast: (msg: string) => void;
}

export function WalletView({ onBack, onRefreshUser, onOpenIntegrationModal, onOpenBadges, onOpenAgency, onToast }: WalletViewProps) {
  const [tab, setTab] = useState<'coin' | 'fun' | 'diamond'>('coin');
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [recordsVisible, setRecordsVisible] = useState(false);
  const [ledgerRecords, setLedgerRecords] = useState<any[]>([]);

  const [payoutDiamonds, setPayoutDiamonds] = useState('10000');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [exchangeDiamonds, setExchangeDiamonds] = useState('200');
  const [exchangeBusy, setExchangeBusy] = useState(false);

  const loadWallet = useCallback(async () => {
    const res = await apiRequest<WalletSummary>('/api/wallet');
    setWallet(res);
    if (res.kycUpiId && !payoutUpi) setPayoutUpi(res.kycUpiId);
  }, [payoutUpi]);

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

  const diamondsPerInr = wallet?.economy?.DIAMONDS_PER_INR || 125;
  const minPayoutDiamonds = wallet?.economy?.MIN_PAYOUT_DIAMONDS || 10000;

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numDiamonds = parseInt(payoutDiamonds, 10);
    if (!Number.isFinite(numDiamonds) || numDiamonds < minPayoutDiamonds) {
      onToast(`Minimum withdrawal is ${minPayoutDiamonds.toLocaleString()} Diamonds (₹${(minPayoutDiamonds / diamondsPerInr).toFixed(0)}).`);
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

  const exchangeRate = wallet?.economy?.DIAMONDS_PER_EXCHANGE_COIN || 2;
  const parsedExchangeDiamonds = parseInt(exchangeDiamonds, 10) || 0;
  const convertedCoinsPreview = Math.floor(parsedExchangeDiamonds / exchangeRate);

  const handleExchangeDiamonds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (convertedCoinsPreview < 1) {
      onToast(`Enter at least ${exchangeRate} Diamonds (${exchangeRate} 💎 = 1 Real Coin).`);
      return;
    }
    setExchangeBusy(true);
    try {
      const res = await apiRequest<{ diamondsSpent: number; coinsAdded: number }>('/api/wallet/exchange-diamonds', {
        method: 'POST',
        body: { diamonds: convertedCoinsPreview * exchangeRate },
      });
      await loadWallet();
      onRefreshUser();
      onToast(`Converted ${res.diamondsSpent.toLocaleString()} 💎 into +${res.coinsAdded.toLocaleString()} Real Coins!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setExchangeBusy(false);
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
          { key: 'diamond', label: 'Diamonds' },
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
                  <AuraIcon name="coin" size={16} /> Real Coins Balance (100 Coins = ₹1 • ₹100 = 10,000 Coins)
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
                Official rate: <strong>₹100 = 10,000 Real Coins</strong> (100 Coins = ₹1 INR). Buy directly from verified <strong>Official Merchants</strong> — recharges automatically count toward your <strong>VIP 1–10</strong> progression!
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
                Separate entertainment balance — cannot generate Creator Diamonds or withdrawals.
              </div>
            </div>

            {!wallet?.funCoinsClaimed ? (
              <button
                onClick={() => onOpenIntegrationModal?.()}
                className="gold-btn"
                style={{ width: '100%', padding: 12 }}
              >
                Claim 1-Time +100,000 Fun Coins Bonus
              </button>
            ) : (
              <div className="card-white" style={{ textAlign: 'center', color: '#6ee7b7', fontWeight: 800, fontSize: 12 }}>
                ✓ 1-Time +100,000 Fun Coins Welcome Bonus Claimed
              </div>
            )}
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
                {wallet?.canWithdrawCash
                  ? 'Agency Owner Diamonds (Withdrawable & Exchangeable):'
                  : 'Creator Diamonds (Exchange to Real Coins Only):'}
              </div>
              <div style={{ fontSize: 32, fontWeight: 900 }}>
                {(wallet?.diamondBalance ?? 0).toLocaleString()}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#e3efff' }}>
                Agency Rate: 1,00,000 💎 = ₹800 INR (Est. ₹{((wallet?.diamondBalance ?? 0) / diamondsPerInr).toFixed(2)})
              </div>
            </div>

            {/* Convert Diamonds -> Real Coins (High Exchange Rate) */}
            <form
              className="card-white"
              onSubmit={handleExchangeDiamonds}
              style={{
                marginBottom: 14,
                background: 'linear-gradient(145deg, rgba(16,24,48,0.96), rgba(30,27,75,0.92))',
                border: '1.5px solid rgba(250,204,21,0.45)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#fde047', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <AuraIcon name="diamond" size={18} />
                  <span>Convert Diamonds → Real Coins</span>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(250,204,21,0.2)',
                    color: '#fde047',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  {exchangeRate} <AuraIcon name="diamond" size={11} /> = 1 Coin
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 8 }}>
                Swap your Creator Diamonds instantly for Real Game & Gift Coins at the official {exchangeRate}:1 exchange rate.
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                {[100, 500, 2000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExchangeDiamonds(String(preset))}
                    style={{
                      flex: 1,
                      padding: '5px 4px',
                      borderRadius: 8,
                      border: '1px solid rgba(250,204,21,0.4)',
                      background: parsedExchangeDiamonds === preset ? 'var(--gold-primary)' : 'rgba(255,255,255,0.08)',
                      color: parsedExchangeDiamonds === preset ? '#1c1204' : '#fde047',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {preset} 💎
                  </button>
                ))}
              </div>
              <input
                className="input-sand"
                type="number"
                min={exchangeRate}
                step={exchangeRate}
                value={exchangeDiamonds}
                onChange={(e) => setExchangeDiamonds(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              <button
                type="submit"
                disabled={exchangeBusy || (wallet?.diamondBalance ?? 0) < exchangeRate || convertedCoinsPreview < 1}
                className="gold-btn"
                style={{ width: '100%' }}
              >
                {exchangeBusy
                  ? 'Converting...'
                  : `Convert ${(convertedCoinsPreview * exchangeRate).toLocaleString()} 💎 → +${convertedCoinsPreview.toLocaleString()} Real Coins`}
              </button>
            </form>

            {wallet?.canWithdrawCash ? (
              <form className="card-white" onSubmit={handlePayout} style={{ marginBottom: 16, border: '1.5px solid rgba(52,211,153,0.45)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>Agency Owner Cash Withdrawal</div>
                  <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: 'rgba(16,185,129,0.2)', color: '#6ee7b7' }}>
                    {wallet.ownedAgency ? `Code ${wallet.ownedAgency.agency_code}` : 'ADMIN'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#cbd5e1', margin: '4px 0 10px' }}>
                  KYC Status:{' '}
                  <strong style={{ color: '#34d399' }}>
                    {wallet?.kycStatus?.toUpperCase()}
                  </strong>
                  {wallet?.kycStatus !== 'verified' ? ' — Verify KYC in My tab first.' : ''}
                </div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>
                  Diamonds (Min {minPayoutDiamonds.toLocaleString()} 💎 = ₹{(minPayoutDiamonds / diamondsPerInr).toFixed(0)} • 1L 💎 = ₹800)
                </label>
                <input
                  className="input-sand"
                  type="number"
                  min={minPayoutDiamonds}
                  value={payoutDiamonds}
                  onChange={(e) => setPayoutDiamonds(e.target.value)}
                  style={{ margin: '4px 0 10px' }}
                />
                <label style={{ fontSize: 12, fontWeight: 700 }}>UPI / Payout Account ID</label>
                <input
                  className="input-sand"
                  value={payoutUpi}
                  onChange={(e) => setPayoutUpi(e.target.value)}
                  placeholder="agencyowner@okicici"
                  style={{ margin: '4px 0 12px' }}
                />
                <button
                  type="submit"
                  disabled={payoutBusy || wallet?.kycStatus !== 'verified'}
                  className="emerald-btn"
                  style={{ width: '100%' }}
                >
                  {payoutBusy
                    ? 'Submitting...'
                    : `Withdraw Cash (₹${((parseInt(payoutDiamonds, 10) || 0) / diamondsPerInr).toFixed(2)})`}
                </button>
              </form>
            ) : (
              <div
                className="card-white"
                style={{
                  marginBottom: 16,
                  border: '1.5px solid rgba(251,191,36,0.45)',
                  background: 'linear-gradient(145deg, rgba(30,18,56,0.92), rgba(15,10,28,0.96))',
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 900, color: '#fde047', marginBottom: 4 }}>
                  🔒 Cash Withdrawal: Agency Owners Only
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>
                  Regular users and Hosts can <strong>only exchange Diamonds → Real Coins</strong> above ({exchangeRate} 💎 = 1 Coin). Gift Diamonds earned by Agency Hosts credit directly to your <strong>Agency Owner</strong> for monthly <strong>₹800 / 1 Lakh 💎</strong> settlement, or create your own Agency for 5,000 Coins!
                </p>
                {onOpenAgency ? (
                  <button type="button" onClick={onOpenAgency} className="gold-btn" style={{ width: '100%', padding: '9px 12px' }}>
                    Open Agency & Salary Chart →
                  </button>
                ) : null}
              </div>
            )}

            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Withdrawal History</div>
            {(wallet?.payouts || []).map((p) => (
              <div
                key={p.id}
                className="card-white"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>₹{p.amount_inr} → {p.upi_id}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{p.transfer_id}</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#fde047' }}>{p.status}</span>
              </div>
            ))}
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
