import { LiveStageCanvas } from './LiveStageCanvas';
import { AuraIcon } from './icons/AuraSvgIcons';

interface SplashScreenProps {
  statusText: string;
  slowNotice?: boolean;
  onRetryNow?: () => void;
}

export function SplashScreen({ statusText, slowNotice, onRetryNow }: SplashScreenProps) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at top, #1b1240 0%, #070a14 68%, #041b14 100%)',
        color: '#fff',
        position: 'relative',
        overflow: 'hidden',
        padding: 24,
      }}
    >
      {/* Atmospheric Palace Art Layer */}
      <img
        src="/assets/art/theme_emperor.jpg"
        alt=""
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.16,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at center, rgba(11,58,40,0.35) 0%, rgba(7,10,20,0.92) 72%)',
          pointerEvents: 'none',
        }}
      />

      <LiveStageCanvas variant="gold" density={42} />

      <div
        className="slide-up-enter"
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: 320,
        }}
      >
        {/* Top Royal Crest Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 14px',
            borderRadius: 999,
            background: 'rgba(245, 194, 66, 0.14)',
            border: '1px solid rgba(245, 194, 66, 0.48)',
            color: '#fde047',
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: 1.1,
            marginBottom: 22,
          }}
        >
          <AuraIcon name="crown" size={14} />
          AURAPARTY VIP • v9.9.1
        </div>

        {/* Triple Orbiting Living Aura Halo + App Icon */}
        <div
          style={{
            position: 'relative',
            width: 176,
            height: 176,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 22,
          }}
        >
          <img
            src="/assets/store/aura_core_emblem.png"
            alt=""
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: -12,
              width: 200,
              height: 200,
              borderRadius: '50%',
              objectFit: 'contain',
              mixBlendMode: 'screen',
              opacity: 0.78,
              pointerEvents: 'none',
            }}
          />
          <div
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '2px dashed rgba(245, 194, 66, 0.72)',
              boxShadow: '0 0 42px rgba(245, 194, 66, 0.3)',
            }}
          />
          <div
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: 12,
              borderRadius: '50%',
              border: '2px solid rgba(52, 211, 153, 0.45)',
              animationDirection: 'reverse',
            }}
          />
          <img
            src="/assets/art/app_icon.jpg"
            alt="AuraParty"
            style={{
              position: 'relative',
              zIndex: 2,
              width: 124,
              height: 124,
              borderRadius: 32,
              border: '3px solid #fde047',
              boxShadow: '0 0 38px rgba(245, 194, 66, 0.72)',
              objectFit: 'cover',
            }}
          />
        </div>

        <div
          style={{
            fontSize: 36,
            fontWeight: 900,
            letterSpacing: 0.7,
            background: 'linear-gradient(135deg, #fffbeb 0%, #f5c242 58%, #e39d1c 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          AuraParty
        </div>

        <div style={{ fontSize: 13, fontWeight: 700, color: '#6ee7b7', marginTop: 6, marginBottom: 24, textAlign: 'center', lineHeight: 1.4 }}>
          Light Up Your Aura • Voice Parties, Ludo, Carrom & Royal VFX
        </div>

        {/* Glowing Shimmer Progress Bar */}
        <div
          className="shimmer-card"
          style={{
            width: 246,
            height: 10,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(245,194,66,0.5)',
            overflow: 'hidden',
            marginBottom: 10,
            boxShadow: '0 0 18px rgba(245,194,66,0.28)',
          }}
        >
          <div
            style={{
              width: '86%',
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #10b981, #fde047, #f59e0b, #38bdf8)',
            }}
          />
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0', lineHeight: 1.5 }}>
          {statusText}
        </div>

        {slowNotice ? (
          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 14,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              fontSize: 11,
              color: '#cbd5e1',
            }}
          >
            Cloud server cold-booting (~30-50s on free plan). Your account & coins stay safe.
            {onRetryNow ? (
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={onRetryNow}
                  style={{
                    background: 'linear-gradient(135deg, #f5c242, #d97706)',
                    color: '#1f1600',
                    borderRadius: 999,
                    padding: '6px 14px',
                    fontSize: 11,
                    fontWeight: 900,
                  }}
                >
                  Retry Connection
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
