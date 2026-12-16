import { useState } from 'react';
import { AuraIcon } from './icons/AuraSvgIcons';

interface GopGopCardBannerProps {
  uid?: string;
  compact?: boolean;
  onOpenStore?: () => void;
  onOpenVip?: () => void;
}

export function GopGopCardBanner({ uid = '58731334', compact = false, onOpenStore, onOpenVip }: GopGopCardBannerProps) {
  const [vaultOpen, setVaultOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setVaultOpen(true)}
        style={{
          position: 'relative',
          width: '100%',
          borderRadius: compact ? 14 : 18,
          overflow: 'hidden',
          border: '1.5px solid rgba(250, 204, 21, 0.72)',
          backgroundImage: `linear-gradient(95deg, rgba(6, 12, 18, 0.94) 0%, rgba(10, 22, 20, 0.78) 54%, rgba(10, 14, 22, 0.25) 100%), url('/assets/art/gop_gop_card.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center right',
          padding: compact ? '11px 14px' : '14px 16px',
          textAlign: 'left',
          color: '#fff',
          cursor: 'pointer',
          boxShadow: '0 10px 26px rgba(0, 0, 0, 0.55), 0 0 18px rgba(245, 194, 66, 0.22)',
          marginBottom: compact ? 8 : 12,
        }}
      >
        <div style={{ maxWidth: '68%', position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'rgba(245, 194, 66, 0.22)', border: '1px solid rgba(253, 224, 71, 0.65)', borderRadius: 999, padding: '2px 8px', fontSize: 9.5, fontWeight: 800, color: '#fef08a', letterSpacing: 0.5 }}>
            <AuraIcon name="crown" size={11} />
            <span>GOP GOP CARD • WORLD&apos;S RICHEST</span>
          </div>
          <div style={{ fontSize: compact ? 15 : 17, fontWeight: 900, marginTop: 6, color: '#fde047', textShadow: '0 2px 8px rgba(0,0,0,0.85)', letterSpacing: 0.3 }}>
            गोप गोप कार्ड • ∞ WEALTH
          </div>
          <div style={{ fontSize: 10.5, color: '#d1fae5', fontWeight: 600, marginTop: 3, lineHeight: 1.35 }}>
            0 🪙 Unlimited Gifts • Store • VIP 10 • Boss Voice
          </div>
          <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 4, fontWeight: 700 }}>
            UID {uid} • Tap to inspect privileges ›
          </div>
        </div>
      </button>

      {vaultOpen ? (
        <div className="modal-backdrop" onClick={() => setVaultOpen(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'linear-gradient(180deg, #0b1b18 0%, #090d16 100%)',
              border: '1.5px solid #facc15',
              color: '#fff',
              maxWidth: 380,
            }}
          >
            <div
              style={{
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid rgba(250, 204, 21, 0.5)',
                backgroundImage: `linear-gradient(100deg, rgba(6, 12, 18, 0.92) 0%, rgba(8, 22, 19, 0.72) 55%, rgba(0,0,0,0.2) 100%), url('/assets/art/gop_gop_card.jpg')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center right',
                padding: '16px 14px',
                marginBottom: 12,
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 800, color: '#fde047', letterSpacing: 0.7 }}>
                ROYAL SOVEREIGN BLACK EDITION
              </div>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', marginTop: 4 }}>
                GOP GOP CARD ∞
              </div>
              <div style={{ fontSize: 11, color: '#a7f3d0', marginTop: 2 }}>
                World&apos;s Richest Don • UID {uid}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 14, textAlign: 'left', fontSize: 12 }}>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(250,204,21,0.25)' }}>
                🎁 <strong>Unlimited Gifting (0 Coins Needed):</strong> Send ANY gift x99 to anyone — recipient still receives full Charm &amp; Creator Diamonds!
              </div>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(52,211,153,0.25)' }}>
                👑 <strong>Free VIP 1–10 &amp; All Store Props:</strong> Unlock VIP 10 &amp; any Frames, Rides, Bubbles or Themes for 0 Coins.
              </div>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(192,132,252,0.25)' }}>
                🎙️ <strong>Exclusive Sheru Heavy Boss Voice + Video Entry:</strong> Automatic deep commanding voice on mic seats + full-bleed Sheru entrance.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {onOpenStore ? (
                <button
                  type="button"
                  onClick={() => {
                    setVaultOpen(false);
                    onOpenStore();
                  }}
                  className="gold-btn"
                  style={{ flex: 1, fontSize: 12 }}
                >
                  Open Store (0 🪙)
                </button>
              ) : null}
              {onOpenVip ? (
                <button
                  type="button"
                  onClick={() => {
                    setVaultOpen(false);
                    onOpenVip();
                  }}
                  className="emerald-btn"
                  style={{ flex: 1, fontSize: 12 }}
                >
                  Unlock VIP 10
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setVaultOpen(false)}
                style={{
                  padding: '9px 14px',
                  borderRadius: 999,
                  border: '1px solid rgba(255,255,255,0.25)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
