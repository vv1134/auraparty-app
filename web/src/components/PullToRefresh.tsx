import { ReactNode, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<unknown> | void;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Native-feeling touch pull-to-refresh scroll container replacing forced auto-reloads.
 */
export function PullToRefresh({ onRefresh, children, className = 'scroll-area', style }: PullToRefreshProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing) return;
    const top = scrollRef.current?.scrollTop ?? 0;
    if (top <= 1) {
      startYRef.current = e.touches[0].clientY;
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
      setPullPx(Math.min(82, delta * 0.48));
    } else {
      setPullPx(0);
    }
  };

  const finishPull = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= 52 && !refreshing) {
      setRefreshing(true);
      setPullPx(44);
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
      {pullPx > 8 || refreshing ? (
        <div
          style={{
            height: pullPx,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            color: '#e5c158',
            fontSize: 11,
            fontWeight: 700,
            overflow: 'hidden',
            transition: refreshing ? 'none' : 'height 0.16s ease',
          }}
        >
          <RefreshCw
            size={14}
            style={{
              animation: refreshing ? 'spinSlow 0.8s linear infinite' : undefined,
              transform: refreshing ? undefined : `rotate(${Math.round(pullPx * 4)}deg)`,
            }}
          />
          <span>{refreshing ? 'Refreshing...' : pullPx >= 52 ? 'Release to refresh' : 'Pull down to refresh'}</span>
        </div>
      ) : null}
      {children}
    </div>
  );
}
