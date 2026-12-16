import { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { AuraIcon } from './icons/AuraSvgIcons';

interface DiamondExchangeModalProps {
  visible: boolean;
  onClose: () => void;
  diamondBalance: number;
  coinBalance: number;
  funCoins: number;
  initialTarget?: 'coin' | 'fun';
  onSuccess: () => void;
  onToast: (msg: string) => void;
}

const DIAMOND_TO_COIN_RATE = 5; // 5 Diamonds = 1 Real Coin
const FUN_PER_DIAMOND_RATE = 5; // 1 Diamond = 5 Fun Coins

export function DiamondExchangeModal({
  visible,
  onClose,
  diamondBalance,
  coinBalance,
  funCoins,
  initialTarget = 'coin',
  onSuccess,
  onToast,
}: DiamondExchangeModalProps) {
  const [target, setTarget] = useState<'coin' | 'fun'>(initialTarget);
  const [amountInput, setAmountInput] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setTarget(initialTarget);
      const defaultAmt =
        diamondBalance >= 500
          ? '500'
          : diamondBalance >= 50
          ? String(diamondBalance - (diamondBalance % 5 || 0))
          : diamondBalance >= 5
          ? '5'
          : diamondBalance > 0
          ? String(diamondBalance)
          : '';
      setAmountInput(defaultAmt === '0' ? '' : defaultAmt);
    }
  }, [diamondBalance, initialTarget, visible]);

  if (!visible) return null;

  const rawNum = Math.max(0, Math.floor(Number(amountInput || 0)));
  const effectiveDiamonds =
    target === 'coin' ? Math.floor(rawNum / DIAMOND_TO_COIN_RATE) * DIAMOND_TO_COIN_RATE : rawNum;
  const receiveAmount =
    target === 'coin'
      ? Math.floor(rawNum / DIAMOND_TO_COIN_RATE)
      : rawNum * FUN_PER_DIAMOND_RATE;

  const handleExchange = async () => {
    if (receiveAmount < 1) {
      onToast(
        target === 'coin'
          ? 'Kam se kam 5 Diamonds enter karein (5 💎 = 1 Real Coin)'
          : 'Kam se kam 1 Diamond enter karein (1 💎 = 5 Fun Coins)'
      );
      return;
    }
    if (effectiveDiamonds > diamondBalance) {
      onToast('Insufficient Diamond balance');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        target: 'coin' | 'fun';
        diamondsSpent: number;
        coinsAdded: number;
        funAdded: number;
      }>('/api/wallet/exchange-diamonds', {
        method: 'POST',
        body: { diamonds: effectiveDiamonds, target },
      });
      onSuccess();
      onToast(
        res.target === 'fun'
          ? `💎 ${res.diamondsSpent.toLocaleString()} Diamonds → +${res.funAdded.toLocaleString()} Fun Coins added!`
          : `💎 ${res.diamondsSpent.toLocaleString()} Diamonds → +${res.coinsAdded.toLocaleString()} Real Coins added!`
      );
      onClose();
    } catch (err: any) {
      onToast(err.message || 'Exchange failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop bottom" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{
          background: 'linear-gradient(180deg, #131c3c 0%, #090d1e 100%)',
          borderTop: '2px solid rgba(56, 189, 248, 0.55)',
          color: '#fff',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <strong style={{ fontSize: 16, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#67e8f9' }}>
            <AuraIcon name="diamond" size={20} />
            <span>Exchange Creator Diamonds</span>
          </strong>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {/* Live Balances Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            marginBottom: 12,
          }}
        >
          <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(6, 182, 212, 0.14)', border: '1px solid rgba(34, 211, 238, 0.35)' }}>
            <div style={{ fontSize: 10, color: '#a5f3fc' }}>Diamonds</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{diamondBalance.toLocaleString()}</div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(52, 211, 153, 0.35)' }}>
            <div style={{ fontSize: 10, color: '#a7f3d0' }}>Real Coins</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{coinBalance.toLocaleString()}</div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(59, 130, 246, 0.16)', border: '1px solid rgba(96, 165, 250, 0.35)' }}>
            <div style={{ fontSize: 10, color: '#bfdbfe' }}>Fun Coins</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{funCoins.toLocaleString()}</div>
          </div>
        </div>

        {/* Target Switcher */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => setTarget('coin')}
            style={{
              padding: '10px 8px',
              borderRadius: 12,
              border: target === 'coin' ? '1.5px solid #34d399' : '1px solid rgba(255,255,255,0.12)',
              background: target === 'coin' ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255,255,255,0.05)',
              color: '#fff',
              cursor: 'pointer',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 800, color: '#6ee7b7' }}>Real Coins</div>
            <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2 }}>5 💎 = 1 Real Coin</div>
          </button>
          <button
            type="button"
            onClick={() => setTarget('fun')}
            style={{
              padding: '10px 8px',
              borderRadius: 12,
              border: target === 'fun' ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.12)',
              background: target === 'fun' ? 'rgba(2, 132, 199, 0.25)' : 'rgba(255,255,255,0.05)',
              color: '#fff',
              cursor: 'pointer',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 800, color: '#7dd3fc' }}>Fun Coins</div>
            <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2 }}>1 💎 = 5 Fun Coins</div>
          </button>
        </div>

        {/* Amount & Presets */}
        <div style={{ marginBottom: 10 }}>
          <label style={{ display: 'block', fontSize: 11, color: '#cbd5e1', marginBottom: 5 }}>
            Diamonds to Convert
          </label>
          <input
            type="number"
            min={target === 'coin' ? 5 : 1}
            max={diamondBalance}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder={target === 'coin' ? 'Enter multiples of 5 (e.g. 500)' : 'Enter Diamonds (e.g. 100)'}
            style={{
              width: '100%',
              padding: '11px 12px',
              borderRadius: 12,
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(15, 23, 42, 0.85)',
              color: '#fff',
              fontSize: 15,
              fontWeight: 700,
              boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {[50, 250, 1000, 5000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmountInput(String(Math.min(diamondBalance, preset) || preset))}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#e2e8f0',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {preset.toLocaleString()} 💎
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAmountInput(String(diamondBalance))}
              style={{
                padding: '5px 10px',
                borderRadius: 999,
                border: '1px solid rgba(250, 204, 21, 0.45)',
                background: 'rgba(250, 204, 21, 0.16)',
                color: '#fde047',
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              MAX
            </button>
          </div>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            fontSize: 12.5,
          }}
        >
          <span style={{ color: '#cbd5e1' }}>
            Spending: <strong>{effectiveDiamonds.toLocaleString()} 💎</strong>
          </span>
          <span style={{ color: target === 'coin' ? '#6ee7b7' : '#7dd3fc', fontWeight: 800 }}>
            Get: +{receiveAmount.toLocaleString()} {target === 'coin' ? 'Real Coins' : 'Fun Coins'}
          </span>
        </div>

        <button
          type="button"
          disabled={busy || receiveAmount < 1 || effectiveDiamonds > diamondBalance}
          onClick={handleExchange}
          className="emerald-btn"
          style={{ width: '100%', padding: '12px', fontSize: 14, fontWeight: 800 }}
        >
          {busy
            ? 'Exchanging...'
            : receiveAmount < 1
            ? target === 'coin'
              ? 'Minimum 5 💎 required for 1 Real Coin'
              : 'Enter Diamonds to Convert'
            : `Convert ${effectiveDiamonds.toLocaleString()} 💎 → +${receiveAmount.toLocaleString()} ${
                target === 'coin' ? 'Real Coins' : 'Fun Coins'
              }`}
        </button>
      </div>
    </div>
  );
}
