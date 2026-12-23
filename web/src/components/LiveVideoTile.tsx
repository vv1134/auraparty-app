import { useEffect, useRef } from 'react';
import { Video, VideoOff, Heart, Gift, Swords } from 'lucide-react';
import { AvatarDisplay } from './AvatarDisplay';
import { VipName } from './VipName';

export type BeautyFilterPreset = 'none' | 'soft' | 'warm' | 'glam';

export function getBeautyFilterCss(preset: BeautyFilterPreset): string {
  switch (preset) {
    case 'soft':
      return 'brightness(1.07) contrast(0.95) saturate(1.08) blur(0.25px)';
    case 'warm':
      return 'brightness(1.06) contrast(1.04) saturate(1.22) sepia(0.1)';
    case 'glam':
      return 'brightness(1.1) contrast(1.08) saturate(1.26)';
    default:
      return 'none';
  }
}

interface LiveVideoTileProps {
  side?: 'solo' | 'left' | 'right';
  streamerName?: string;
  streamerAvatar?: string;
  streamerVip?: number;
  streamerLevel?: number;
  stream: MediaStream | null;
  isSelf?: boolean;
  hasVideoTrack?: boolean;
  isSpeaking?: boolean;
  beautyFilter?: BeautyFilterPreset;
  score?: number;
  votes?: number;
  pkActive?: boolean;
  canJoinChallenger?: boolean;
  canStartCam?: boolean;
  onJoinChallenger?: () => void;
  onStartCam?: () => void;
  onVote?: () => void;
  onGift?: () => void;
  onTapProfile?: () => void;
  aspectRatio?: string;
}

export function LiveVideoTile({
  side = 'solo',
  streamerName = 'Streamer',
  streamerAvatar,
  streamerVip = 0,
  streamerLevel = 1,
  stream,
  isSelf = false,
  hasVideoTrack = false,
  isSpeaking = false,
  beautyFilter = 'none',
  score = 0,
  votes = 0,
  pkActive = false,
  canJoinChallenger = false,
  canStartCam = false,
  onJoinChallenger,
  onStartCam,
  onVote,
  onGift,
  onTapProfile,
  aspectRatio,
}: LiveVideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const showVideo = Boolean(stream && hasVideoTrack);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (showVideo && stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream, showVideo]);

  const borderColor =
    side === 'left'
      ? '#ef4444'
      : side === 'right'
      ? '#3b82f6'
      : isSpeaking
      ? '#4eff9f'
      : 'rgba(250, 204, 21, 0.55)';

  const badgeGradient =
    side === 'left'
      ? 'linear-gradient(90deg, #dc2626, #f97316)'
      : side === 'right'
      ? 'linear-gradient(90deg, #2563eb, #06b6d4)'
      : 'linear-gradient(90deg, #ec4899, #8b5cf6)';

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 16,
        overflow: 'hidden',
        border: `2px solid ${borderColor}`,
        background:
          side === 'left'
            ? 'radial-gradient(circle at 50% 35%, rgba(185,28,28,0.42), #080d1d 82%)'
            : side === 'right'
            ? 'radial-gradient(circle at 50% 35%, rgba(37,99,235,0.42), #080d1d 82%)'
            : 'radial-gradient(circle at 50% 35%, rgba(139,92,246,0.34), #080d1d 82%)',
        boxShadow: isSpeaking
          ? `0 0 18px ${side === 'right' ? 'rgba(59,130,246,0.55)' : 'rgba(239,68,68,0.5)'}`
          : '0 8px 20px rgba(0,0,0,0.42)',
        aspectRatio: aspectRatio || (side === 'solo' ? '16 / 9' : '4 / 5'),
        minHeight: side === 'solo' ? 168 : 178,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isSelf}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: isSelf ? 'scaleX(-1)' : undefined,
            filter: getBeautyFilterCss(beautyFilter),
          }}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: 10,
          }}
        >
          {canJoinChallenger ? (
            <button
              type="button"
              onClick={onJoinChallenger}
              className="ap-tap"
              style={{
                background: 'linear-gradient(135deg, #2563eb, #0ea5e9)',
                border: '1.5px solid #93c5fd',
                borderRadius: 14,
                padding: '10px 12px',
                color: '#fff',
                fontSize: 11.5,
                fontWeight: 800,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                boxShadow: '0 8px 18px rgba(37,99,235,0.38)',
              }}
            >
              <Swords size={20} />
              <span>Join 1v1 Challenger</span>
            </button>
          ) : (
            <>
              <AvatarDisplay
                avatarUrl={streamerAvatar}
                size={side === 'solo' ? 68 : 54}
                userLevel={streamerLevel}
                isSpeaking={isSpeaking}
              />
              {canStartCam ? (
                <button
                  type="button"
                  onClick={onStartCam}
                  className="ap-tap"
                  style={{
                    background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                    border: '1px solid rgba(255,255,255,0.45)',
                    borderRadius: 999,
                    padding: '4px 10px',
                    color: '#fff',
                    fontSize: 10.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <Video size={12} />
                  <span>Start Cam</span>
                </button>
              ) : (
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: 'rgba(226,232,240,0.75)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'rgba(0,0,0,0.45)',
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  <VideoOff size={10} /> Audio / Connecting...
                </span>
              )}
            </>
          )}
        </div>
      )}

      {/* Subtle gradient scrims for crisp overlay text readability */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          padding: '6px 7px',
          background: 'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, transparent 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 4,
        }}
      >
        <button
          type="button"
          onClick={onTapProfile}
          style={{
            background: 'rgba(15,23,42,0.72)',
            border: '1px solid rgba(255,255,255,0.18)',
            borderRadius: 999,
            padding: '2px 7px 2px 3px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            minWidth: 0,
            maxWidth: '68%',
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              background: badgeGradient,
              borderRadius: 999,
              padding: '1px 5px',
              fontSize: 8.5,
              fontWeight: 900,
              color: '#fff',
              flexShrink: 0,
            }}
          >
            {side === 'left' ? 'L' : side === 'right' ? 'R' : 'LIVE'}
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              color: '#fff',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            <VipName name={streamerName || 'Open Slot'} vipLevel={streamerVip} />
          </span>
        </button>

        {(side !== 'solo' || pkActive) ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
            <span
              style={{
                background: 'rgba(0,0,0,0.72)',
                border: `1px solid ${side === 'right' ? '#60a5fa' : '#f87171'}`,
                borderRadius: 999,
                padding: '1.5px 6px',
                fontSize: 9.5,
                fontWeight: 900,
                color: '#fde047',
              }}
            >
              {score.toLocaleString()}
            </span>
          </div>
        ) : null}
      </div>

      {/* Bottom Interactive Vote + Gift Action Strip during 1v1 / Video PK */}
      {side !== 'solo' ? (
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '6px 7px',
            background: 'linear-gradient(0deg, rgba(0,0,0,0.78) 0%, transparent 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 4,
          }}
        >
          {onVote ? (
            <button
              type="button"
              onClick={onVote}
              className="ap-tap"
              style={{
                flex: 1,
                background:
                  side === 'left'
                    ? 'linear-gradient(135deg, rgba(220,38,38,0.88), rgba(249,115,22,0.88))'
                    : 'linear-gradient(135deg, rgba(37,99,235,0.88), rgba(6,182,212,0.88))',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 999,
                padding: '4px 6px',
                color: '#fff',
                fontSize: 9.5,
                fontWeight: 900,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                cursor: 'pointer',
              }}
            >
              <Heart size={10} fill="#fff" />
              <span>Vote ({votes})</span>
            </button>
          ) : null}
          {onGift ? (
            <button
              type="button"
              onClick={onGift}
              className="ap-tap"
              style={{
                background: 'linear-gradient(135deg, #f59e0b, #eab308)',
                border: '1px solid #fef08a',
                borderRadius: 999,
                padding: '4px 8px',
                color: '#111827',
                fontSize: 9.5,
                fontWeight: 900,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                cursor: 'pointer',
              }}
            >
              <Gift size={10} />
              <span>Gift</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
