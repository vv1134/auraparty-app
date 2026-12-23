import { ReactNode, useRef, useState } from 'react';
import { nativeHapticTap } from '../api';

interface PullToRefreshProps {
  onRefresh: () => Promise<unknown> | void;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

const THRESHOLD_PX = 54;

/**
 * Native-feeling elastic pull-to-refresh scroll container with radial SVG progress ring & haptic snap.
 */
export function PullToRefresh({ onRefresh, children, className = 'scroll-area', style }: PullToRefreshProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const hapticFiredRef = useRef(false);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing) return;
    const top = scrollRef.current?.scrollTop ?? 0;
    if (top <= 1) {
      startYRef.current = e.touches[0].clientY;
      hapticFiredRef.current = false;
    } else {
      startYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || refreshing) return;
    const top = scrollRef.current?.scrollTop ?? 0;
    if (top > 1) {
      startYRef.current = null;
      setPullPx(0);
      return;
    }
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      const next = Math.min(84, delta * 0.44);
      if (next >= THRESHOLD_PX && !hapticFiredRef.current) {
        hapticFiredRef.current = true;
        nativeHapticTap();
      } else if (next < THRESHOLD_PX) {
        hapticFiredRef.current = false;
      }
      setPullPx(next);
    } else {
      setPullPx(0);
    }
  };

  const finishPull = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= THRESHOLD_PX && !refreshing) {
      setRefreshing(true);
      setPullPx(48);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullPx(0);
      }
    } else {
      setPullPx(0);
    }
  };

  const progress = Math.min(1, pullPx / THRESHOLD_PX);
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - (refreshing ? 0.72 : progress));

  return (
    <div
      ref={scrollRef}
      className={className}
      style={style}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishPull}
      onTouchCancel={finishPull}
    >
      {pullPx > 6 || refreshing ? (
        <div
          style={{
            height: pullPx,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            color: progress >= 1 || refreshing ? 'var(--accent-royal)' : 'var(--text-muted)',
            fontSize: 11.5,
            fontWeight: 700,
            overflow: 'hidden',
            transition: refreshing ? 'height 0.18s ease' : 'height 0.14s ease',
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            style={{
              transform: refreshing ? undefined : `rotate(${Math.round(progress * 260)}deg)`,
              animation: refreshing ? 'spinSlow 0.8s linear infinite' : undefined,
            }}
          >
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="2.4"
            />
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke={progress >= 1 || refreshing ? 'var(--gold-primary)' : 'var(--accent-royal)'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 12 12)"
            />
          </svg>
          <span>
            {refreshing ? 'Updating...' : progress >= 1 ? 'Release to refresh' : 'Pull to refresh'}
          </span>
        </div>
      ) : null}
      {children}
    </div>
  );
}
