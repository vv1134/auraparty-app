import { Sparkles } from 'lucide-react';

interface SplashScreenProps {
  statusText?: string;
  progress?: number;
  slowNotice?: boolean;
  onRetryNow?: () => void;
}

/**
 * Full-bleed luxury AuraParty launch canvas synchronized seamlessly with MainActivity's native splash.
 */
export function SplashScreen({
  statusText = 'Initializing AuraParty...',
  progress = 28,
  slowNotice = false,
  onRetryNow,
}: SplashScreenProps) {
  const pct = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div
      style={{
        position: 'relative',
        height: '100%',
        minHeight: '100%',
        width: '100%',
        backgroundColor: '#060913',
        color: '#fff',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '24px 24px calc(44px + env(safe-area-inset-bottom, 0px))',
        userSelect: 'none',
      }}
    >
      {/* Unified 3D Aura Halo Stage */}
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
            'radial-gradient(circle at 50% 41%, rgba(250,204,21,0.12) 0%, rgba(15,29,61,0.42) 50%, rgba(6,9,19,0.94) 100%)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Breathing glow + precision orbital rings aligned over the redesigned Aura emblem */}
      <div
        className="aura-breathe-glow"
        style={{
          position: 'absolute',
          top: '33%',
          left: '50%',
          width: 220,
          height: 220,
          marginLeft: -110,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(250,204,21,0.28) 0%, rgba(56,189,248,0.12) 46%, transparent 72%)',
          filter: 'blur(18px)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />
      <div
        className="ap-splash-orbit"
        style={{
          position: 'absolute',
          top: '31%',
          left: '50%',
          width: 244,
          height: 244,
          marginLeft: -122,
          borderRadius: '50%',
          border: '1px dashed rgba(250, 204, 21, 0.28)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />
      <div
        className="ap-splash-orbit-reverse"
        style={{
          position: 'absolute',
          top: '34.5%',
          left: '50%',
          width: 196,
          height: 196,
          marginLeft: -98,
          borderRadius: '50%',
          border: '1px solid rgba(96, 165, 250, 0.24)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Flagship Bottom-Anchored Typography & Native Progress Capsule */}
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
            fontSize: 31,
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
            opacity: 0.94,
          }}
        >
          LIVE VOICE • ROYAL STAGE
        </div>

        {/* Native App Progress Track */}
        <div
          style={{
            width: 196,
            height: 5,
            borderRadius: 999,
            background: 'rgba(110, 231, 183, 0.14)',
            overflow: 'hidden',
            marginTop: 22,
            position: 'relative',
            boxShadow: 'inset 0 0 0 1px rgba(245, 194, 66, 0.22)',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #d4961a 0%, #f5c242 55%, #fef0b8 100%)',
              boxShadow: '0 0 12px rgba(245, 194, 66, 0.7)',
              transition: 'width 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div className="splash-sweep-bar" />
          </div>
        </div>

        <div
          style={{
            marginTop: 12,
            fontSize: 11.5,
            color: 'rgba(241, 245, 249, 0.88)',
            fontWeight: 600,
            letterSpacing: '0.01em',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span>{statusText}</span>
          <span className="ap-loading-dots" style={{ display: 'inline-flex', gap: 3 }}>
            <span />
            <span />
            <span />
          </span>
        </div>

        {slowNotice ? (
          <div
            className="ap-page-enter"
            style={{
              marginTop: 14,
              width: '100%',
              background: 'rgba(6, 26, 20, 0.86)',
              backdropFilter: 'blur(14px)',
              border: '1px solid rgba(245, 194, 66, 0.42)',
              borderRadius: 16,
              padding: '11px 14px',
              boxShadow: '0 12px 30px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginBottom: 4 }}>
              Waking secure cloud server...
            </div>
            <div style={{ fontSize: 10.5, color: '#cbd5e1', lineHeight: 1.4, marginBottom: 10 }}>
              Establishing encrypted link. Tap below to retry immediately.
            </div>
            {onRetryNow ? (
              <button
                type="button"
                onClick={onRetryNow}
                className="gold-btn ap-tap"
                style={{
                  padding: '7px 18px',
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
            color: 'rgba(254, 240, 184, 0.58)',
          }}
        >
          STABLE EDITION • v2.0.0
        </div>
      </div>
    </div>
  );
}
