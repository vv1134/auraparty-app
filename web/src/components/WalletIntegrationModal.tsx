import { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../api';
import { AuraIcon } from './icons/AuraSvgIcons';
import { playNotificationChime } from '../utils/soundFx';

interface WalletIntegrationModalProps {
  visible: boolean;
  onClose: () => void;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
  currentCoins: number;
  welcomeCoinsClaimed?: boolean;
  funCoins: number;
  funCoinsClaimed: boolean;
}

export function WalletIntegrationModal({
  visible,
  onClose,
  onRefreshUser,
  onToast,
  currentCoins,
  welcomeCoinsClaimed = true,
  funCoins,
  funCoinsClaimed,
}: WalletIntegrationModalProps) {
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  const handleClaimWelcomeCoins = async () => {
    if (welcomeCoinsClaimed) {
      onToast('1,000,000 Free Welcome Coins already claimed on this account.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ granted: number; coinBalance: number }>(
        '/api/wallet/claim-welcome-coins',
        { method: 'POST' }
      );
      playNotificationChime('lucky_bag');
      onRefreshUser();
      onToast(`🎉 +${res.granted.toLocaleString()} Free Real Coins credited to your Wallet!`);
      if (funCoinsClaimed) onClose();
    } catch (err: any) {
      onToast(err.message || 'Could not claim welcome coins');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimFreeCoins = async () => {
    if (funCoinsClaimed) {
      onToast('10,000,000 Fun Coins welcome bonus can only be claimed once per account.');
      onClose();
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ granted: number; funCoins: number }>(
        '/api/wallet/claim-fun-coins',
        { method: 'POST' }
      );
      playNotificationChime('lucky_bag');
      onRefreshUser();
      onToast(`🎉 +${res.granted.toLocaleString()} Fun Coins added to your Fun Wallet!`);
      onClose();
    } catch (err: any) {
      onToast(err.message || 'Could not claim free fun coins');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card banner-slide-in"
        style={{
          background: 'linear-gradient(160deg, #0f172a 0%, #1e3a8a 60%, #090c14 100%)',
          border: '1.5px solid rgba(245, 194, 66, 0.8)',
          boxShadow: '0 18px 46px rgba(15, 23, 42, 0.65), 0 0 28px rgba(37, 99, 235, 0.35)',
          color: '#fff',
          position: 'relative',
          textAlign: 'center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            borderRadius: '50%',
            width: 28,
            height: 28,
            color: '#fff',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>

        <img
          src="/assets/art/banner_treasure.jpg"
          alt="Free Fun Coins"
          style={{
            width: '100%',
            height: 118,
            objectFit: 'cover',
            borderRadius: 14,
            border: '1px solid rgba(245,194,66,0.5)',
            marginBottom: 10,
          }}
        />

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(245,194,66,0.18)', border: '1px solid #f5c242', borderRadius: 999, padding: '3px 10px', fontSize: 10, fontWeight: 900, color: '#fde047', marginBottom: 8 }}>
          1,000,000 FREE WELCOME GIFT + FUN WALLET
        </div>

        <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-light)' }}>
          {!welcomeCoinsClaimed
            ? 'Claim +1,000,000 Free Real Coins!'
            : '1-Time +10,000,000 Fun Play Coins!'}
        </h3>

        <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: '#cbd5e1' }}>
          Claim your 1-Time <strong style={{ color: '#fde047' }}>1,000,000 Free Real Coins</strong> for rooms, gifts &amp; multiplayer games! Top-ups available anytime via <strong style={{ color: '#6ee7b7' }}>Official Coin Merchants</strong> (₹100 = 4,000,000 Coins).
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: '8px 10px', border: '1px solid rgba(245,194,66,0.35)' }}>
            <div style={{ fontSize: 10, color: '#cbd5e1' }}>Real Coins</div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#fde047', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 2 }}>
              <AuraIcon name="coin" size={16} />
              {currentCoins.toLocaleString()}
            </div>
          </div>
          <div style={{ background: 'rgba(56,189,248,0.12)', borderRadius: 12, padding: '8px 10px', border: '1px solid rgba(56,189,248,0.4)' }}>
            <div style={{ fontSize: 10, color: '#bae6fd' }}>Fun Coins</div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 2 }}>
              <AuraIcon name="fun_coin" size={16} />
              {funCoins.toLocaleString()}
            </div>
          </div>
        </div>

        {!welcomeCoinsClaimed ? (
          <button
            disabled={busy}
            onClick={handleClaimWelcomeCoins}
            className="gold-btn"
            style={{
              width: '100%',
              padding: '12px',
              fontSize: 14,
              boxShadow: '0 6px 22px rgba(245,194,66,0.45)',
              marginBottom: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <AuraIcon name="coin" size={18} />
            {busy ? 'Claiming 1,000,000 Coins...' : 'Claim +1,000,000 Free Real Coins!'}
          </button>
        ) : (
          <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(16,185,129,0.2)', border: '1px solid #34d399', color: '#6ee7b7', fontSize: 11.5, fontWeight: 800, marginBottom: 8 }}>
            ✓ 1,000,000 Free Real Coins Claimed
          </div>
        )}

        {!funCoinsClaimed ? (
          <button
            disabled={busy}
            onClick={handleClaimFreeCoins}
            className={!welcomeCoinsClaimed ? 'emerald-btn' : 'gold-btn'}
            style={{
              width: '100%',
              padding: '10px',
              fontSize: 13,
              marginBottom: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <AuraIcon name="fun_coin" size={17} />
            {busy ? 'Crediting Fun Wallet...' : 'Claim +10,000,000 Fun Play Coins'}
          </button>
        ) : (
          <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(56,189,248,0.16)', border: '1px solid #38bdf8', color: '#bae6fd', fontSize: 11.5, fontWeight: 800, marginBottom: 8 }}>
            ✓ 10,000,000 Fun Play Coins Claimed
          </div>
        )}

        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            color: '#94a3b8',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          Continue to App →
        </button>
      </div>
    </div>
  );
}
