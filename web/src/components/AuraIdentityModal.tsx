import { useState } from 'react';
import { UserProfile } from '../types';
import { computeAuraProfile } from '../utils/profileTier';
import { playNotificationChime } from '../utils/soundFx';

interface AuraIdentityModalProps {
  visible: boolean;
  user: UserProfile;
  onClose: () => void;
  onOpenStoreFrames?: () => void;
  onOpenGames?: () => void;
  onToast?: (msg: string) => void;
}

function getTodayKey() {
  return `auraparty_daily_pulse_${new Date().toISOString().slice(0, 10)}`;
}

export function AuraIdentityModal({
  visible,
  user,
  onClose,
  onOpenStoreFrames,
  onOpenGames,
  onToast,
}: AuraIdentityModalProps) {
  const [pulsed, setPulsed] = useState(() => {
    try {
      return window.localStorage.getItem(getTodayKey()) === '1';
    } catch {
      return false;
    }
  });
  const [bursting, setBursting] = useState(false);

  if (!visible) return null;

  const aura = computeAuraProfile(user);
  const handleIgniteAura = () => {
    playNotificationChime('big_win');
    setBursting(true);
    window.setTimeout(() => setBursting(false), 1100);
    try {
      window.localStorage.setItem(getTodayKey(), '1');
    } catch {
      // ignore storage errors
    }
    setPulsed(true);
    onToast?.(`✨ Aura Ignited! Today's Affinity: ${aura.auraElement} (${aura.dailyResonancePct}% Resonance)`);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          textAlign: 'center',
          border: `2px solid ${aura.borderColor}`,
          boxShadow: aura.boxShadow,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span
            style={{
              background: aura.pillBg,
              color: '#fff',
              fontSize: 10,
              fontWeight: 900,
              padding: '3px 10px',
              borderRadius: 999,
            }}
          >
            ✨ LIVING AURA SYSTEM
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#cbd5e1', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {/* Spinning Cosmic Aura Orb + Breathing Ring */}
        <div
          style={{
            position: 'relative',
            width: 128,
            height: 128,
            margin: '8px auto 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: `2.5px dashed ${aura.borderColor}`,
              boxShadow: `0 0 26px ${aura.borderColor}aa`,
            }}
          />
          <img
            src={aura.orbImage}
            alt="Aura Energy Core"
            className={bursting ? 'winner-roar-pop' : ''}
            style={{
              width: 106,
              height: 106,
              borderRadius: '50%',
              objectFit: 'cover',
              mixBlendMode: 'screen',
              filter: 'drop-shadow(0 0 18px rgba(245,194,66,0.75))',
            }}
          />
        </div>

        <h3 style={{ margin: '0 0 2px', color: '#fde047', fontSize: 18 }}>
          {aura.tierIcon} {aura.tierName}
        </h3>
        <div style={{ fontSize: 11.5, color: aura.accentColor, fontWeight: 800, marginBottom: 8 }}>
          Element: {aura.auraElement} • {aura.auraScore.toLocaleString()} Aura Power
        </div>

        <p style={{ fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.48, margin: '0 0 12px' }}>
          {aura.auraMeaning}
        </p>

        {/* How Aura Powers AuraParty */}
        <div
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(245,194,66,0.32)',
            borderRadius: 14,
            padding: '10px 12px',
            textAlign: 'left',
            fontSize: 11,
            lineHeight: 1.5,
            marginBottom: 12,
          }}
        >
          <div style={{ fontWeight: 900, color: '#fde047', marginBottom: 4 }}>✨ Why It&apos;s Called AuraParty:</div>
          <div>🎙️ <strong>Stage Aura Halo:</strong> Speaking &amp; Room level light up pulsing halos around your seat.</div>
          <div>🔥 <strong>Room Aura Surge:</strong> Send ✨ Aura Sparks, gifts &amp; play games together to level up Room Aura.</div>
          <div>🎁 <strong>Scaled VFX Aura:</strong> Higher Aura Tier amplifies entrance vehicles &amp; full-screen gift showers!</div>
        </div>

        {/* Daily Resonance & Actions */}
        <button
          type="button"
          onClick={handleIgniteAura}
          className="gold-btn"
          style={{ width: '100%', marginBottom: 8 }}
        >
          {pulsed ? `✨ Daily Aura Resonating (${aura.dailyResonancePct}% Peak)` : '✨ Ignite My Daily Aura Pulse'}
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {onOpenStoreFrames ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStoreFrames();
              }}
              className="emerald-btn"
              style={{ fontSize: 11.5, padding: '8px 10px' }}
            >
              💫 Aura Frames &amp; Waves
            </button>
          ) : null}
          {onOpenGames ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGames();
              }}
              style={{
                borderRadius: 999,
                border: '1px solid rgba(245,194,66,0.55)',
                background: 'rgba(255,255,255,0.1)',
                color: '#fde047',
                fontWeight: 800,
                fontSize: 11.5,
                padding: '8px 10px',
                cursor: 'pointer',
              }}
            >
              🎮 Charge in Games
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
