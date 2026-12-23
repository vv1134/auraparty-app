import { useState } from 'react';
import { AuraIcon } from './icons/AuraSvgIcons';

interface GopGopCardBannerProps {
  uid?: string;
  compact?: boolean;
  onOpenStore?: () => void;
  onOpenVip?: () => void;
}

/**
 * Exclusive GHOP GHOP BANK VIP Physical-Style Emerald & Gold Card (Front + Back).
 * Rendered strictly ONLY for Sheru Bhai (UID 58731334).
 */
export function GopGopCardBanner({ uid = '58731334', compact = false, onOpenStore, onOpenVip }: GopGopCardBannerProps) {
  const [vaultOpen, setVaultOpen] = useState(false);
  const [showBack, setShowBack] = useState(false);

  return (
    <>
      <div
        style={{
          borderRadius: compact ? 14 : 18,
          overflow: 'hidden',
          border: '1.5px solid rgba(250, 204, 21, 0.78)',
          background: 'linear-gradient(145deg, #062119 0%, #09141d 100%)',
          padding: compact ? 10 : 12,
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.6), 0 0 22px rgba(16, 185, 129, 0.25)',
          marginBottom: compact ? 8 : 12,
          textAlign: 'left',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: 'rgba(245, 194, 66, 0.18)',
              border: '1px solid rgba(253, 224, 71, 0.65)',
              borderRadius: 999,
              padding: '2px 9px',
              fontSize: 9.5,
              fontWeight: 900,
              color: '#fef08a',
              letterSpacing: 0.4,
            }}
          >
            <AuraIcon name="crown" size={11} />
            <span>GHOP GHOP BANK • VIP BLACK EDITION</span>
          </div>
          <button
            type="button"
            onClick={() => setShowBack((v) => !v)}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(253,224,71,0.55)',
              borderRadius: 999,
              padding: '3px 10px',
              color: '#fde047',
              fontSize: 10,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {showBack ? '↻ Show Front' : '↻ Flip Back'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setVaultOpen(true)}
          style={{
            display: 'block',
            width: '100%',
            padding: 0,
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            borderRadius: 12,
            overflow: 'hidden',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.65)',
          }}
        >
          <img
            src={showBack ? '/assets/art/ghop_card_back.jpg' : '/assets/art/ghop_card_front.jpg'}
            alt={showBack ? 'GHOP GHOP BANK VIP Card Back' : 'GHOP GHOP BANK VIP Card Front'}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              aspectRatio: '1.618 / 1',
              objectFit: 'cover',
            }}
          />
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginTop: 8,
            fontSize: 10.5,
            color: '#d1fae5',
            fontWeight: 700,
          }}
        >
          <span>SHERU BHAI • UID {uid} • ∞ WEALTH</span>
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: '#fde047',
              fontSize: 10.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Inspect Vault ›
          </button>
        </div>
      </div>

      {vaultOpen ? (
        <div className="modal-backdrop" onClick={() => setVaultOpen(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'linear-gradient(180deg, #072219 0%, #090d16 100%)',
              border: '1.5px solid #facc15',
              color: '#fff',
              maxWidth: 400,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 900, color: '#fde047', letterSpacing: 0.7 }}>
                  GHOP GHOP BANK • VIP RESERVE
                </div>
                <div style={{ fontSize: 16, fontWeight: 900, color: '#fff' }}>
                  SHERU BHAI • UID {uid}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBack((v) => !v)}
                style={{
                  background: 'rgba(245, 194, 66, 0.16)',
                  border: '1px solid #fde047',
                  borderRadius: 999,
                  padding: '5px 11px',
                  color: '#fef08a',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {showBack ? '↻ Front Side' : '↻ Back Side'}
              </button>
            </div>

            <div
              style={{
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid rgba(250, 204, 21, 0.65)',
                marginBottom: 10,
                boxShadow: '0 10px 26px rgba(0, 0, 0, 0.7)',
              }}
            >
              <img
                src={showBack ? '/assets/art/ghop_card_back.jpg' : '/assets/art/ghop_card_front.jpg'}
                alt="GHOP GHOP BANK VIP Card"
                style={{ width: '100%', height: 'auto', display: 'block' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => setShowBack(false)}
                style={{
                  padding: 4,
                  borderRadius: 8,
                  border: !showBack ? '1.5px solid #facc15' : '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(0,0,0,0.4)',
                  cursor: 'pointer',
                }}
              >
                <img src="/assets/art/ghop_card_front.jpg" alt="Front Side" style={{ width: '100%', borderRadius: 5, display: 'block' }} />
              </button>
              <button
                type="button"
                onClick={() => setShowBack(true)}
                style={{
                  padding: 4,
                  borderRadius: 8,
                  border: showBack ? '1.5px solid #facc15' : '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(0,0,0,0.4)',
                  cursor: 'pointer',
                }}
              >
                <img src="/assets/art/ghop_card_back.jpg" alt="Back Side" style={{ width: '100%', borderRadius: 5, display: 'block' }} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 14, textAlign: 'left', fontSize: 12 }}>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(250,204,21,0.25)' }}>
                💳 <strong>Card No:</strong> 4532 8901 2345 8888 • <strong>CVC:</strong> 786 (Exclusive to UID {uid})
              </div>
              <div style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(52,211,153,0.25)' }}>
                🎁 <strong>Unlimited Gifting &amp; Store (0 Coins Needed):</strong> Unlock VIP 10, Premium Video Entries, Aura Props &amp; Gifts with full Charm/Diamonds for recipients!
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {onOpenStore ? (
                <button
                  type="button"
                  className="gold-btn"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setVaultOpen(false);
                    onOpenStore();
                  }}
                >
                  Open VIP Store
                </button>
              ) : null}
              {onOpenVip ? (
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setVaultOpen(false);
                    onOpenVip();
                  }}
                >
                  VIP 1–10 Pass
                </button>
              ) : null}
              <button type="button" className="secondary-btn" onClick={() => setVaultOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
