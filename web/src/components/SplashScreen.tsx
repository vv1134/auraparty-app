import { Sparkles } from 'lucide-react';

interface SplashScreenProps {
  statusText?: string;
  slowNotice?: boolean;
  onRetryNow?: () => void;
}

/**
 * Full-bleed luxury AuraParty launch canvas synchronized pixel-for-pixel with MainActivity's native splash.
 */
export function SplashScreen({
  statusText = 'Preparing royal stage...',
  slowNotice = false,
  onRetryNow,
}: SplashScreenProps) {
  return (
    <div
      style={{
        position: 'relative',
        height: '100%',
        minHeight: '100%',
        width: '100%',
        backgroundColor: '#030d0b',
        color: '#fff',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '24px 24px 48px',
        userSelect: 'none',
      }}
    >
      {/* Unified Gemini 9:16 3D Aura Halo Stage */}
      <img
        src="/assets/art/splash_royal_v114.jpg"
        alt=""
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center center',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />

      {/* Soft cinematic vignette preserving the luminous center halo */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 41%, rgba(245,194,66,0.08) 0%, rgba(3,13,11,0.18) 52%, rgba(3,13,11,0.88) 100%)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Subtle breathing ambient ring aligned over the 3D Aura Prism */}
      <div
        className="aura-breathe-glow"
        style={{
          position: 'absolute',
          top: '34%',
          left: '50%',
          width: 210,
          height: 210,
          marginLeft: -105,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245,194,66,0.22) 0%, rgba(16,185,129,0.08) 45%, transparent 72%)',
          filter: 'blur(18px)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Clean Bottom-Anchored Flagship Typography & Seamless Shimmer Loader */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 320,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div
          className="vip-name-shimmer"
          style={{
            fontSize: 30,
            fontWeight: 900,
            letterSpacing: '0.26em',
            paddingLeft: '0.26em',
            background: 'linear-gradient(90deg, #fef0b8 0%, #f5c242 40%, #ffffff 55%, #e5b842 100%)',
            backgroundSize: '200% auto',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            textShadow: '0 8px 28px rgba(0, 0, 0, 0.45)',
          }}
        >
          AURAPARTY
        </div>

        <div
          style={{
            marginTop: 6,
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: '0.22em',
            color: '#6ee7b7',
            opacity: 0.92,
          }}
        >
          LIVE VOICE • ROYAL STAGE
        </div>

        {/* Continuous smooth shimmer track */}
        <div
          style={{
            width: 156,
            height: 3.5,
            borderRadius: 999,
            background: 'rgba(110, 231, 183, 0.14)',
            overflow: 'hidden',
            marginTop: 22,
            position: 'relative',
            boxShadow: 'inset 0 0 0 1px rgba(245, 194, 66, 0.18)',
          }}
        >
          <div className="splash-sweep-bar" />
        </div>

        <div
          style={{
            marginTop: 12,
            fontSize: 11.5,
            color: 'rgba(226, 232, 240, 0.82)',
            fontWeight: 500,
            letterSpacing: '0.02em',
          }}
        >
          {statusText}
        </div>

        {slowNotice ? (
          <div
            style={{
              marginTop: 14,
              width: '100%',
              background: 'rgba(6, 26, 20, 0.82)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(245, 194, 66, 0.38)',
              borderRadius: 14,
              padding: '10px 14px',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.48)',
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fde68a', marginBottom: 4 }}>
              Waking secure cloud node...
            </div>
            <div style={{ fontSize: 10.5, color: '#cbd5e1', lineHeight: 1.4, marginBottom: 8 }}>
              First cold-start takes a few seconds. Tap retry to ping immediately.
            </div>
            {onRetryNow ? (
              <button
                type="button"
                onClick={onRetryNow}
                className="gold-btn"
                style={{
                  padding: '6px 16px',
                  fontSize: 11.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkles size={13} />
                Reconnect Now
              </button>
            ) : null}
          </div>
        ) : null}

        <div
          style={{
            marginTop: 18,
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: '0.18em',
            color: 'rgba(254, 240, 184, 0.42)',
          }}
        >
          VIP EDITION • v11.4.0
        </div>
      </div>
    </div>
  );
}
