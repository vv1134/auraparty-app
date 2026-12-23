import React, { useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

interface SkeletonBoxProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: React.CSSProperties;
  className?: string;
}

export function SkeletonBox({
  width = '100%',
  height = 14,
  radius = 10,
  style,
  className = '',
}: SkeletonBoxProps) {
  return (
    <div
      className={`ap-skeleton ${className}`}
      style={{
        width,
        height,
        borderRadius: radius,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}

interface SmartImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  wrapperStyle?: React.CSSProperties;
  skeletonRadius?: number | string;
}

export function SmartImage({
  src,
  alt = '',
  style,
  wrapperStyle,
  skeletonRadius = 0,
  onLoad,
  onError,
  ...rest
}: SmartImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
        height: '100%',
        ...wrapperStyle,
      }}
    >
      {!loaded && !failed ? (
        <div
          className="ap-skeleton"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: skeletonRadius,
          }}
        />
      ) : null}
      {!failed ? (
        <img
          src={src}
          alt={alt}
          {...rest}
          onLoad={(e) => {
            setLoaded(true);
            onLoad?.(e);
          }}
          onError={(e) => {
            setFailed(true);
            onError?.(e);
          }}
          className="ap-img-fade"
          style={{
            ...style,
            opacity: loaded ? 1 : 0,
          }}
        />
      ) : null}
    </div>
  );
}

export function ErrorRetryCard({
  title = 'Unable to connect',
  message = 'Check your internet connection or tap below to retry.',
  onRetry,
  retryLabel = 'Retry',
}: {
  title?: string;
  message?: string;
  onRetry: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      className="card-white ap-page-enter"
      style={{
        textAlign: 'center',
        padding: '24px 18px',
        marginBottom: 12,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: 'var(--danger-soft)',
          border: '1px solid var(--danger)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--danger)',
        }}
      >
        <WifiOff size={20} />
      </div>
      <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-ink)' }}>{title}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 260, lineHeight: 1.45 }}>{message}</div>
      <button
        type="button"
        onClick={onRetry}
        className="royal-btn ap-tap"
        style={{
          marginTop: 4,
          padding: '8px 18px',
          fontSize: 12.5,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <RefreshCw size={13} />
        <span>{retryLabel}</span>
      </button>
    </div>
  );
}

export function PartySkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SkeletonBox height={72} radius={16} />
      <div style={{ display: 'flex', gap: 8, overflow: 'hidden' }}>
        {[82, 74, 68, 92, 78].map((w, idx) => (
          <SkeletonBox key={idx} width={w} height={30} radius={999} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              position: 'relative',
              aspectRatio: '1 / 1.06',
              borderRadius: 16,
              overflow: 'hidden',
              background: 'var(--surface-card)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <SkeletonBox width={36} height={18} radius={6} />
              <SkeletonBox width={40} height={18} radius={999} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <SkeletonBox width={74} height={18} radius={8} />
              <SkeletonBox width="86%" height={13} radius={6} />
              <SkeletonBox width="56%" height={10} radius={6} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiscoverSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <SkeletonBox width={128} height={18} radius={8} />
        <SkeletonBox width={64} height={26} radius={999} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="card-white"
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10 }}
          >
            <SkeletonBox width={38} height={38} radius={10} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <SkeletonBox width="75%" height={12} radius={6} />
              <SkeletonBox width="45%" height={10} radius={6} />
            </div>
          </div>
        ))}
      </div>
      <SkeletonBox height={38} radius={16} />
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="card-white" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <SkeletonBox width={40} height={40} radius="50%" />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <SkeletonBox width="48%" height={13} radius={6} />
              <SkeletonBox width="32%" height={10} radius={6} />
            </div>
          </div>
          <SkeletonBox width="90%" height={13} radius={6} />
          <SkeletonBox height={idx === 0 ? 150 : 62} radius={12} />
          <div style={{ display: 'flex', gap: 14 }}>
            <SkeletonBox width={48} height={16} radius={8} />
            <SkeletonBox width={74} height={16} radius={8} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="card-white"
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}
        >
          <SkeletonBox width={44} height={44} radius="50%" />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <SkeletonBox width="56%" height={13} radius={6} />
            <SkeletonBox width="82%" height={10} radius={6} />
          </div>
          <SkeletonBox width={54} height={24} radius={999} />
        </div>
      ))}
    </div>
  );
}

export function WalletSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SkeletonBox height={68} radius={16} />
      <SkeletonBox height={108} radius={18} />
      <div className="card-white" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SkeletonBox width="55%" height={15} radius={6} />
        <SkeletonBox width="92%" height={12} radius={6} />
        <ListRowsSkeleton rows={3} />
      </div>
    </div>
  );
}

export function StoreSkeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="card-white"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}
        >
          <SkeletonBox height={96} radius={12} />
          <SkeletonBox width="78%" height={13} radius={6} />
          <SkeletonBox width="48%" height={11} radius={6} />
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <SkeletonBox height={30} radius={999} style={{ flex: 1 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RewardsSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SkeletonBox height={126} radius={20} />
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, padding: '6px 0' }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <SkeletonBox width={54} height={54} radius="50%" />
            <SkeletonBox width={40} height={10} radius={6} />
          </div>
        ))}
      </div>
      <SkeletonBox height={38} radius={12} />
      <SkeletonBox height={190} radius={20} />
    </div>
  );
}

export function ProfileModalSkeleton() {
  return (
    <div style={{ padding: '0 4px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <SkeletonBox width={76} height={76} radius="50%" style={{ marginTop: -34, border: '3px solid var(--surface-card)' }} />
      <SkeletonBox width={150} height={18} radius={8} />
      <div style={{ display: 'flex', gap: 6 }}>
        <SkeletonBox width={54} height={20} radius={999} />
        <SkeletonBox width={62} height={20} radius={999} />
        <SkeletonBox width={58} height={20} radius={999} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, width: '100%', marginTop: 6 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonBox key={i} height={44} radius={12} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: '100%' }}>
        <SkeletonBox height={40} radius={999} />
        <SkeletonBox height={40} radius={999} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%', marginTop: 4 }}>
        <SkeletonBox height={74} radius={12} />
        <SkeletonBox height={74} radius={12} />
        <SkeletonBox height={74} radius={12} />
      </div>
    </div>
  );
}

export function DirectChatSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 4px' }}>
      {[
        { mine: false, w: '66%' },
        { mine: true, w: '54%' },
        { mine: false, w: '78%' },
        { mine: true, w: '46%' },
      ].map((b, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: b.mine ? 'flex-end' : 'flex-start' }}>
          <SkeletonBox width={b.w} height={38} radius={16} />
        </div>
      ))}
    </div>
  );
}

export function RoomStageSkeleton() {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        background: 'linear-gradient(180deg, #1b0b38 0%, #0d061c 58%, #070310 100%)',
        display: 'flex',
        flexDirection: 'column',
        padding: 'calc(12px + env(safe-area-inset-top, 0px)) 12px calc(14px + env(safe-area-inset-bottom, 0px))',
        gap: 12,
      }}
    >
      {/* Top Room Pill */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
          <SkeletonBox width={36} height={36} radius={10} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <SkeletonBox width="64%" height={13} radius={6} />
            <SkeletonBox width="40%" height={10} radius={6} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <SkeletonBox width={30} height={30} radius="50%" />
          <SkeletonBox width={30} height={30} radius="50%" />
          <SkeletonBox width={30} height={30} radius="50%" />
        </div>
      </div>

      {/* Info Chips */}
      <div style={{ display: 'flex', gap: 6 }}>
        <SkeletonBox width={94} height={22} radius={999} />
        <SkeletonBox width={76} height={22} radius={999} />
        <SkeletonBox width={46} height={22} radius={999} />
      </div>

      {/* Throne */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
        <SkeletonBox width={210} height={68} radius={20} />
      </div>

      {/* 7 Guest Mic Seats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, padding: '4px 6px' }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <SkeletonBox width={52} height={52} radius="50%" />
            <SkeletonBox width={42} height={9} radius={5} />
          </div>
        ))}
      </div>

      {/* Chat Shimmer Lines */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8, paddingBottom: 6 }}>
        <SkeletonBox width="78%" height={28} radius={12} />
        <SkeletonBox width="62%" height={28} radius={12} />
        <SkeletonBox width="84%" height={34} radius={12} />
      </div>

      {/* Bottom Room Dock */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <SkeletonBox height={38} radius={999} style={{ flex: 1 }} />
        <SkeletonBox width={38} height={38} radius="50%" />
        <SkeletonBox width={38} height={38} radius="50%" />
        <SkeletonBox width={44} height={44} radius="50%" />
      </div>
    </div>
  );
}
