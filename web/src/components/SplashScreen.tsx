import { LiveStageCanvas } from './LiveStageCanvas';

interface SplashScreenProps {
  statusText: string;
}

export function SplashScreen({ statusText }: SplashScreenProps) {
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
      <LiveStageCanvas variant="gold" density={36} />

      <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        {/* Rotating Cosmic Ring + Crown Artwork */}
        <div style={{ position: 'relative', width: 146, height: 146, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 22 }}>
          <div
            className="spin-slow"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '3px dashed rgba(245, 194, 66, 0.75)',
              boxShadow: '0 0 36px rgba(245, 194, 66, 0.35)',
            }}
          />
          <img
            src="/assets/art/app_icon.jpg"
            alt="AuraParty"
            style={{
              width: 118,
              height: 118,
              borderRadius: 30,
              border: '2.5px solid #fde047',
              boxShadow: '0 0 32px rgba(245, 194, 66, 0.65)',
              objectFit: 'cover',
            }}
          />
        </div>

        <div
          style={{
            fontSize: 34,
            fontWeight: 900,
            letterSpacing: 0.6,
            background: 'linear-gradient(135deg, #fffbeb 0%, #f5c242 60%, #e39d1c 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            textShadow: '0 4px 20px rgba(245,194,66,0.35)',
          }}
        >
          AuraParty
        </div>

        <div style={{ fontSize: 13, fontWeight: 700, color: '#6ee7b7', marginTop: 6, marginBottom: 26 }}>
          Live Voice Rooms • 9 Games • Royal Gift VFX
        </div>

        {/* Glowing Shimmer Progress Bar */}
        <div
          className="shimmer-card"
          style={{
            width: 220,
            height: 8,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(245,194,66,0.4)',
            overflow: 'hidden',
            marginBottom: 12,
          }}
        >
          <div
            style={{
              width: '72%',
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #34d399, #fde047)',
            }}
          />
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1' }}>
          {statusText}
        </div>
      </div>
    </div>
  );
}
