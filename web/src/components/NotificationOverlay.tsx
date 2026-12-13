import { GlobalBanner, LuckyBag } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon } from './icons/AuraSvgIcons';

interface NotificationOverlayProps {
  banner: GlobalBanner | null;
  luckyBagBanner: LuckyBag | null;
  onDismissBanner: () => void;
  onDismissLuckyBag: () => void;
  onOpenLuckyBag: (bag: LuckyBag) => void;
  onPlayGame: (gameId?: string) => void;
  onOpenRoom: (roomId: string) => void;
}

export function NotificationOverlay({
  banner,
  luckyBagBanner,
  onDismissBanner,
  onDismissLuckyBag,
  onOpenLuckyBag,
  onPlayGame,
  onOpenRoom,
}: NotificationOverlayProps) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 10,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'calc(100% - 20px)',
        maxWidth: 420,
        zIndex: 92,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        pointerEvents: 'none',
      }}
    >
      {/* Screenshot #5 Lucky Bag Crimson-Gold Notification Banner */}
      {luckyBagBanner ? (
        <div
          className="banner-slide-in"
          style={{
            pointerEvents: 'auto',
            background: 'linear-gradient(90deg, #b91c1c 0%, #ef4444 45%, #f59e0b 100%)',
            borderRadius: 999,
            border: '2px solid #fde047',
            padding: '6px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
            color: '#fff',
          }}
        >
          <AvatarDisplay avatarUrl={luckyBagBanner.sender_avatar} size={32} fallback="LB" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {luckyBagBanner.sender_name}
            </div>
            <div style={{ fontSize: 11, color: '#fef08a', fontWeight: 700 }}>
              {luckyBagBanner.message || 'sent you a lucky bag'} ({luckyBagBanner.remaining_slots} left)
            </div>
          </div>
          <AuraIcon name="lucky_bag" size={26} />
          <button
            onClick={() => onOpenLuckyBag(luckyBagBanner)}
            style={{
              background: 'linear-gradient(135deg, #fde047, #f59e0b)',
              border: '1px solid #fff',
              borderRadius: 999,
              padding: '5px 12px',
              color: '#451a03',
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            open
          </button>
          <button
            onClick={onDismissLuckyBag}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: 14, cursor: 'pointer', padding: '0 2px' }}
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* Reference Video Cosmic-Violet / Imperial Gold Global Big Win & Luxury Gift Banner */}
      {banner ? (
        <div
          className="banner-slide-in shimmer-card"
          style={{
            pointerEvents: 'auto',
            background:
              banner.kind === 'level_up'
                ? 'linear-gradient(90deg, #4c1d95 0%, #7e22ce 50%, #ec4899 100%)'
                : banner.kind === 'big_win'
                ? 'linear-gradient(90deg, #581c87 0%, #9333ea 50%, #c026d3 100%)'
                : 'linear-gradient(90deg, #7f1d1d 0%, #b91c1c 50%, #d97706 100%)',
            borderRadius: 999,
            border: '2px solid #fde047',
            padding: '7px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 10px 28px rgba(88,28,135,0.55)',
            color: '#fff',
          }}
        >
          <div style={{ position: 'relative' }}>
            <AvatarDisplay avatarUrl={banner.userAvatar} size={34} fallback="VIP" />
            <span style={{ position: 'absolute', top: -7, left: 8 }}>
              <AuraIcon name="crown" size={16} />
            </span>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: '#fde047' }}>
              {banner.userName} {banner.vipLevel ? `VIP${banner.vipLevel}` : ''}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.25 }}>
              {banner.kind === 'big_win'
                ? `wins ${(banner.amount || 0).toLocaleString()} coins at ${banner.gameName || 'Game Center'}!`
                : banner.kind === 'luxury_gift'
                ? `sent ${banner.giftName} to ${banner.recipientName}!`
                : `leveled up! Receive gifts to grow faster!`}
            </div>
          </div>
          {banner.kind === 'big_win' ? (
            <button
              onClick={() => onPlayGame(banner.gameId)}
              style={{
                background: 'linear-gradient(135deg, #fde047, #eab308)',
                border: '1px solid #fff',
                borderRadius: 999,
                padding: '5px 12px',
                color: '#451a03',
                fontSize: 12,
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              play
            </button>
          ) : banner.roomId ? (
            <button
              onClick={() => onOpenRoom(banner.roomId!)}
              style={{
                background: 'linear-gradient(135deg, #fde047, #eab308)',
                border: '1px solid #fff',
                borderRadius: 999,
                padding: '5px 10px',
                color: '#451a03',
                fontSize: 11,
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              Visit
            </button>
          ) : null}
          <button
            onClick={onDismissBanner}
            style={{ background: 'none', border: 'none', color: '#ffe', fontSize: 13, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}
