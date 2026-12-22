import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { BadgeChip } from '../components/badges/BadgeChip';
import { AuraIcon } from '../components/icons/AuraSvgIcons';
import { DiamondExchangeModal } from '../components/DiamondExchangeModal';
import { ErrorRetryCard, ListRowsSkeleton, WalletSkeleton } from '../components/AppSkeleton';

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
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [walletError, setWalletError] = useState('');
  const [recordsVisible, setRecordsVisible] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [ledgerRecords, setLedgerRecords] = useState<any[]>([]);
  const [exchangeVisible, setExchangeVisible] = useState(false);

  const loadWallet = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && !wallet) {
      setLoadingWallet(true);
    }
    setWalletError('');
    try {
      const res = await apiRequest<WalletSummary>('/api/wallet');
      setWallet(res);
    } catch (err: any) {
      setWalletError(err?.message || 'Unable to load wallet');
    } finally {
      setLoadingWallet(false);
    }
  }, [wallet]);

  useEffect(() => {
    loadWallet().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openRecords = async () => {
    setRecordsVisible(true);
    setLoadingRecords(true);
    try {
      const res = await apiRequest<{ ledger: any[] }>('/api/wallet/records');
      setLedgerRecords(res.ledger || []);
    } catch {
      // ignore
    } finally {
      setLoadingRecords(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <OrnateHeader title="Wallet" onBack={onBack} />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-around',
          background: 'rgba(18, 8, 36, 0.84)',
          backdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(245,194,66,0.22)',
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
              className="ap-tap"
              style={{
                background: 'none',
                border: 'none',
                paddingBottom: 9,
                minWidth: 92,
                fontSize: 14,
                fontWeight: active ? 800 : 600,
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

      <div className="scroll-area" style={{ padding: 14, color: '#fff' }}>
        {loadingWallet && !wallet ? (
          <WalletSkeleton />
        ) : walletError && !wallet ? (
          <ErrorRetryCard
            title="Couldn't load Wallet"
            message={walletError}
            onRetry={() => loadWallet()}
          />
        ) : (
          <>
            <div
              style={{
                borderRadius: 16,
                padding: '12px 14px',
                background: 'linear-gradient(90deg, rgba(8,145,178,0.42), rgba(30,58,138,0.45))',
                border: '1px solid rgba(34,211,238,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <AuraIcon name="diamond" size={28} />
                <div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#ecfeff' }}>
                    {(wallet?.diamondBalance ?? 0).toLocaleString()}{' '}
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#a5f3fc' }}>Creator Diamonds</span>
                  </div>
                  <div style={{ fontSize: 10, color: '#cffafe' }}>
                    5 💎 = 1 Real Coin • 1 💎 = 5 Fun Coins
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExchangeVisible(true)}
                className="gold-btn ap-tap"
                style={{ padding: '7px 12px', fontSize: 11, flexShrink: 0 }}
              >
                Exchange ⇄
              </button>
            </div>

            {tab === 'coin' ? (
              <>
                <div
                  className="shimmer-card"
                  style={{
                    borderRadius: 18,
                    padding: 18,
                    background: 'linear-gradient(135deg, #3b2406 0%, #683e09 55%, #271503 100%)',
                    border: '1px solid rgba(245, 194, 66, 0.55)',
                    boxShadow: '0 12px 28px rgba(0, 0, 0, 0.45)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 12,
                    color: '#fff',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fde68a', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <AuraIcon name="coin" size={16} />
                      <span>Real Coins Balance</span>
                    </div>
                    <div style={{ fontSize: 30, fontWeight: 900, color: '#fff', marginTop: 4, letterSpacing: '-0.02em' }}>
                      {(wallet?.coinBalance ?? 0).toLocaleString()}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#fcd34d', marginTop: 2, opacity: 0.9 }}>
                      40,000 Coins = ₹1 • ₹100 = 4,000,000 Coins
                    </div>
                  </div>
                  <button
                    onClick={openRecords}
                    className="ap-tap"
                    style={{
                      border: '1px solid rgba(254, 240, 184, 0.55)',
                      borderRadius: 999,
                      padding: '7px 14px',
                      background: 'rgba(0,0,0,0.32)',
                      color: '#fef08a',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    History
                  </button>
                </div>

                <div className="card-white" style={{ marginBottom: 12, borderColor: 'rgba(245, 158, 11, 0.45)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong style={{ fontSize: 14, color: 'var(--gold-light)' }}>Official Coin Merchants</strong>
                    {onOpenBadges ? (
                      <button onClick={onOpenBadges} className="gold-btn ap-tap" style={{ padding: '4px 10px', fontSize: 11 }}>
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
                              className="ap-tap"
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
                            className="gold-btn ap-tap"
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
                    borderRadius: 18,
                    padding: 18,
                    background: 'linear-gradient(135deg, #0284c7, #1e3a8a)',
                    border: '1px solid rgba(56, 189, 248, 0.45)',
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
                    className="gold-btn ap-tap"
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
          </>
        )}
      </div>

      {recordsVisible ? (
        <div className="modal-backdrop bottom" onClick={() => setRecordsVisible(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '72vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 10px' }}>Wallet Audit History</h3>
            {loadingRecords ? (
              <ListRowsSkeleton rows={4} />
            ) : ledgerRecords.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 24, color: '#94a3b8', fontSize: 12.5 }}>
                No wallet transactions yet.
              </div>
            ) : (
              ledgerRecords.map((l) => (
                <div key={l.id} style={{ padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{l.note}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{l.tx_type} • {new Date(l.created_at).toLocaleString()}</div>
                  </div>
                  <strong style={{ color: l.delta >= 0 ? '#34d399' : '#f87171' }}>
                    {l.delta >= 0 ? `+${l.delta}` : l.delta} {l.currency}
                  </strong>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      <DiamondExchangeModal
        visible={exchangeVisible}
        onClose={() => setExchangeVisible(false)}
        diamondBalance={wallet?.diamondBalance ?? 0}
        coinBalance={wallet?.coinBalance ?? 0}
        funCoins={wallet?.funCoins ?? 0}
        initialTarget={tab}
        onSuccess={() => {
          loadWallet().catch(() => {});
          onRefreshUser();
        }}
        onToast={onToast}
      />
    </div>
  );
}
