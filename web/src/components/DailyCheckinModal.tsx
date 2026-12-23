import { useState } from 'react';
import { apiRequest } from '../api';

interface DailyCheckinModalProps {
  visible: boolean;
  onClose: () => void;
  streak: number;
  checkedInToday: boolean;
  onSuccess: () => void;
}

const DAYS = [100, 200, 350, 500, 750, 1000, 2000];

export function DailyCheckinModal({
  visible,
  onClose,
  streak,
  checkedInToday,
  onSuccess,
}: DailyCheckinModalProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!visible) return null;

  const handleClaim = async () => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await apiRequest<{ rewardGems: number; streak: number }>('/api/rewards/checkin', {
        method: 'POST',
      });
      setFeedback(`Claimed Day ${res.streak}: +${res.rewardGems} Free Entertainment Gems!`);
      onSuccess();
    } catch (err: any) {
      setFeedback(err.message || 'Already claimed today');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          color: 'var(--text-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ color: 'var(--text-ink)', fontSize: 17 }}>
            🎁 Daily Check-In Rewards
          </strong>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '6px 0 14px' }}>
          Free daily streak Gems for profile perks (non-wagering entertainment reward).
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 8,
            marginBottom: 14,
          }}
        >
          {DAYS.map((gems, idx) => {
            const day = idx + 1;
            const claimed = day <= streak;
            return (
              <div
                key={day}
                style={{
                  background: claimed ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface-muted)',
                  borderRadius: 12,
                  padding: '8px 4px',
                  textAlign: 'center',
                  border: `1px solid ${claimed ? '#10b981' : 'var(--border-subtle)'}`,
                  color: 'var(--text-ink)',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-secondary)' }}>Day {day}</div>
                <div style={{ fontSize: 16, margin: '2px 0' }}>💎</div>
                <div style={{ fontSize: 11.5, color: claimed ? 'var(--text-emerald)' : 'var(--accent-royal)', fontWeight: 800 }}>
                  +{gems}
                </div>
              </div>
            );
          })}
        </div>

        {feedback ? (
          <div style={{ color: 'var(--text-emerald)', fontSize: 12, fontWeight: 700, textAlign: 'center', marginBottom: 10 }}>
            {feedback}
          </div>
        ) : null}

        <button
          disabled={busy || checkedInToday}
          onClick={handleClaim}
          className={checkedInToday ? 'emerald-btn' : 'royal-btn'}
          style={{ width: '100%' }}
        >
          {busy ? 'Claiming...' : checkedInToday ? 'Already Claimed Today ✓' : 'Claim Today’s Gems'}
        </button>
      </div>
    </div>
  );
}
