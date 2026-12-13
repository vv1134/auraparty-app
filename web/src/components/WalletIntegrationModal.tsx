import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { apiRequest } from '../api';
import { playNotificationChime } from '../utils/soundFx';

interface WalletIntegrationModalProps {
  visible: boolean;
  onClose: () => void;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
  currentCoins: number;
}

export function WalletIntegrationModal({
  visible,
  onClose,
  onRefreshUser,
  onToast,
  currentCoins,
}: WalletIntegrationModalProps) {
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  const handleClaimFreeCoins = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ granted: number; coinBalance: number }>(
        '/api/wallet/claim-fun-coins',
        { method: 'POST' }
      );
      playNotificationChime('lucky_bag');
      onRefreshUser();
      onToast(`🎉 +${res.granted.toLocaleString()} Free Fun Coins credited!`);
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
          alt="Free Coins"
          style={{
            width: '100%',
            height: 120,
            objectFit: 'cover',
            borderRadius: 14,
            border: '1px solid rgba(245,194,66,0.5)',
            marginBottom: 12,
          }}
        />

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: 'rgba(245, 194, 66, 0.16)',
            border: '1px solid #f5c242',
            borderRadius: 999,
            padding: '4px 12px',
            fontSize: 11,
            fontWeight: 900,
            color: '#fde047',
            marginBottom: 8,
          }}
        >
          <Sparkles size={13} /> WALLET INTEGRATION NOTICE
        </div>

        <h3 style={{ margin: '0 0 6px', fontSize: 18, color: '#ffe994', fontWeight: 900 }}>
          App Wallet Under Integration
        </h3>

        <p style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5, margin: '0 0 12px' }}>
          Live UPI / Cashfree payment integration is currently under progress. Until live billing goes public,
          use <strong style={{ color: '#34d399' }}>100% Free Fun Coins</strong> to play all 9 Games, send
          luxury Gift VFX, Drop Lucky Bags, and equip Store Props!
        </p>

        <div
          style={{
            background: 'rgba(255,255,255,0.06)',
            borderRadius: 12,
            padding: '8px 12px',
            marginBottom: 14,
            fontSize: 12,
            color: '#fde047',
            fontWeight: 800,
          }}
        >
          Current Balance: 🪙 {currentCoins.toLocaleString()} Coins
        </div>

        <button
          disabled={busy}
          onClick={handleClaimFreeCoins}
          className="gold-btn"
          style={{
            width: '100%',
            padding: '13px',
            fontSize: 14,
            boxShadow: '0 6px 22px rgba(245,194,66,0.45)',
            marginBottom: 8,
          }}
        >
          {busy ? 'Crediting Coins...' : '🎁 Claim +50,000 Free Fun Coins'}
        </button>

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
