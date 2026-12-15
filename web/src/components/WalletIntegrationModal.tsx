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
  funCoins: number;
  funCoinsClaimed: boolean;
}

export function WalletIntegrationModal({
  visible,
  onClose,
  onRefreshUser,
  onToast,
  currentCoins,
  funCoins,
  funCoinsClaimed,
}: WalletIntegrationModalProps) {
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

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
          background: 'linear-gradient(160deg, #161133 0%, #090d1e 65%, #1c1026 100%)',
          border: '2px solid #f5c242',
          boxShadow: '0 0 40px rgba(245, 194, 66, 0.35), 0 0 24px rgba(147, 51, 234, 0.4)',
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

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(56,189,248,0.18)', border: '1px solid #38bdf8', borderRadius: 999, padding: '3px 10px', fontSize: 10, fontWeight: 900, color: '#bae6fd', marginBottom: 8 }}>
          1,000,000 FREE WELCOME COINS + FUN WALLET
        </div>

        <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--gold-light)' }}>
          1-Time +10,000,000 Fun Play Coins!
        </h3>

        <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: '#cbd5e1' }}>
          <strong style={{ color: '#38bdf8' }}>Fun Coins</strong> are for practice play in all 10 games. New accounts get <strong style={{ color: '#fde047' }}>1,000,000 Free Real Coins</strong> on signup &amp; top-up rate is <strong style={{ color: '#fde047' }}>₹100 = 4,000,000 Coins</strong>!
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

        {!funCoinsClaimed ? (
          <button
            disabled={busy}
            onClick={handleClaimFreeCoins}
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
            <AuraIcon name="fun_coin" size={18} />
            {busy ? 'Crediting Fun Wallet...' : 'Claim 1-Time +10,000,000 Fun Coins'}
          </button>
        ) : (
          <div style={{ padding: '10px', borderRadius: 12, background: 'rgba(16,185,129,0.2)', border: '1px solid #34d399', color: '#6ee7b7', fontSize: 12, fontWeight: 800, marginBottom: 8 }}>
            ✓ Welcome 10,000,000 Fun Coins Already Claimed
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
