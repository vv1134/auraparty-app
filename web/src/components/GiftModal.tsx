import { useState } from 'react';
import { GiftItem, SeatMember } from '../types';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon } from './icons/AuraSvgIcons';
import { LuxuryGiftArt } from './gifts/LuxuryGiftArt';

interface GiftModalProps {
  visible: boolean;
  onClose: () => void;
  gifts: GiftItem[];
  seats: SeatMember[];
  currentUserId: string;
  coinBalance: number;
  hasGopGopCard?: boolean;
  directRecipient?: { id: string; name: string; avatar_url?: string; user_level?: number } | null;
  targetSide?: 'left' | 'right';
  onOpenWallet: () => void;
  onPreviewGift?: (gift: GiftItem, recipientId?: string) => void;
  onSendGift: (payload: {
    recipientId: string;
    giftId: string;
    quantity: number;
    paymentMode?: 'coins' | 'gop_card';
    targetSide?: 'left' | 'right';
  }) => Promise<void>;
}

export function GiftModal({
  visible,
  onClose,
  gifts,
  seats,
  currentUserId,
  coinBalance,
  hasGopGopCard = false,
  directRecipient,
  targetSide,
  onOpenWallet,
  onPreviewGift,
  onSendGift,
}: GiftModalProps) {
  const seatRecipients = seats.filter((s) => s.user_id && s.user_id !== currentUserId);
  const eligibleRecipients: SeatMember[] =
    directRecipient && directRecipient.id !== currentUserId
      ? [
          {
            seat_number: 1,
            user_id: directRecipient.id,
            name: directRecipient.name,
            avatar_url: directRecipient.avatar_url || '👑',
            user_level: directRecipient.user_level || 1,
            is_muted: 0,
            charm_in_room: 0,
          },
          ...seatRecipients.filter((s) => s.user_id !== directRecipient.id),
        ]
      : seatRecipients;
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedGiftId, setSelectedGiftId] = useState(gifts[0]?.id || 'gift_rose');
  const [quantity, setQuantity] = useState(1);
  const [gopPayMode, setGopPayMode] = useState<'gop_card' | 'coins'>('gop_card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!visible) return null;

  const categories = ['All', ...Array.from(new Set(gifts.map((g) => g.category)))];
  const visibleGifts =
    selectedCategory === 'All'
      ? gifts
      : gifts.filter((g) => g.category === selectedCategory);

  const targetId =
    selectedRecipientId && eligibleRecipients.some((r) => r.user_id === selectedRecipientId)
      ? selectedRecipientId
      : eligibleRecipients[0]?.user_id || '';

  const activeGift = gifts.find((g) => g.id === selectedGiftId) || gifts[0];
  const totalCost = activeGift ? activeGift.coinCost * quantity : 0;
  const creatorDiamonds = Math.floor(totalCost * 0.7);
  const effectiveGopMode = hasGopGopCard && gopPayMode === 'gop_card';

  const handleSend = async () => {
    if (!targetId || !activeGift) return;
    setBusy(true);
    setError('');
    try {
      await onSendGift({
        recipientId: targetId,
        giftId: activeGift.id,
        quantity,
        paymentMode: effectiveGopMode ? 'gop_card' : 'coins',
        ...(targetSide ? { targetSide } : {}),
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Could not send gift');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop bottom" onClick={onClose}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ color: 'var(--gold-light)', fontSize: 16 }}>🎁 Send Creator Gift</strong>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <p style={{ fontSize: 11, color: 'var(--text-emerald)', margin: '6px 0 10px' }}>
          Send animated 3D gifts to boost speaker charm, Room Heat &amp; your VIP progression!
        </p>

        {hasGopGopCard ? (
          <div
            style={{
              marginBottom: 10,
              padding: '8px 10px',
              borderRadius: 12,
              background: 'linear-gradient(90deg, rgba(245, 194, 66, 0.2), rgba(16, 185, 129, 0.18))',
              border: '1px solid rgba(250, 204, 21, 0.65)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, fontWeight: 800, color: '#fef08a' }}>
              <span>👑 SHERU PAYMENT METHOD</span>
              <span style={{ color: '#6ee7b7' }}>
                {effectiveGopMode ? '0 🪙 (Unlimited)' : `Earned: ${coinBalance.toLocaleString()} 🪙`}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                onClick={() => setGopPayMode('gop_card')}
                style={{
                  padding: '6px 8px',
                  borderRadius: 10,
                  border: effectiveGopMode ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.16)',
                  background: effectiveGopMode ? 'rgba(245, 194, 66, 0.32)' : 'rgba(15, 23, 42, 0.5)',
                  color: '#fff',
                  fontSize: 11,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                👑 Gop Card (0 🪙)
              </button>
              <button
                type="button"
                onClick={() => setGopPayMode('coins')}
                style={{
                  padding: '6px 8px',
                  borderRadius: 10,
                  border: !effectiveGopMode ? '1.5px solid #34d399' : '1px solid rgba(255,255,255,0.16)',
                  background: !effectiveGopMode ? 'rgba(16, 185, 129, 0.3)' : 'rgba(15, 23, 42, 0.5)',
                  color: '#fff',
                  fontSize: 11,
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                🪙 Earned Coins
              </button>
            </div>
          </div>
        ) : null}

        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Select Seated Speaker:</div>
        {eligibleRecipients.length === 0 ? (
          <div style={{ fontSize: 12, color: '#f7b29c', marginBottom: 10 }}>
            No other speakers are currently seated on mic.
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 12, paddingBottom: 2 }}>
            {eligibleRecipients.map((r) => {
              const selected = r.user_id === targetId;
              return (
                <button
                  key={r.seat_number}
                  onClick={() => setSelectedRecipientId(r.user_id!)}
                  style={{
                    flexShrink: 0,
                    padding: '6px 10px',
                    borderRadius: 20,
                    background: selected ? 'rgba(245,194,66,0.28)' : 'rgba(255,255,255,0.08)',
                    border: `1px solid ${selected ? 'var(--gold-primary)' : 'rgba(245,194,66,0.25)'}`,
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <AvatarDisplay avatarUrl={r.avatar_url} size={20} fallback="🎤" />
                  <span>{r.seat_number === 1 ? 'Host' : `#${r.seat_number}`} {r.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Category Tabs for 54+ Gifts */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 10, paddingBottom: 2 }}>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  flexShrink: 0,
                  padding: '4px 10px',
                  borderRadius: 14,
                  border: 'none',
                  background: active ? 'var(--gold-primary)' : 'rgba(255,255,255,0.1)',
                  color: active ? 'var(--text-dark)' : '#fff',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            marginBottom: 12,
            maxHeight: 220,
            overflowY: 'auto',
            paddingRight: 2,
          }}
        >
          {visibleGifts.map((g) => {
            const selected = g.id === activeGift?.id;
            return (
              <button
                key={g.id}
                onClick={() => setSelectedGiftId(g.id)}
                style={{
                  background: selected ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.06)',
                  border: `1px solid ${selected ? 'var(--gold-primary)' : 'rgba(255,255,255,0.1)'}`,
                  borderRadius: 12,
                  padding: '10px 6px',
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <span style={{ fontSize: 10, opacity: 0.7 }}>{g.category}</span>
                  {g.tier && g.tier !== 'standard' ? (
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 900,
                        padding: '1px 5px',
                        borderRadius: 6,
                        background:
                          g.tier === 'SS' ? '#9333ea' : g.tier === 'S' ? '#ec4899' : g.tier === 'A' ? '#f59e0b' : '#2563eb',
                        color: '#fff',
                      }}
                    >
                      {g.tier} VFX
                    </span>
                  ) : null}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                  <LuxuryGiftArt giftId={g.id} category={g.category} size={52} />
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{g.name}</div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--gold-primary)',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    marginTop: 2,
                  }}
                >
                  <AuraIcon name="coin" size={13} />
                  {g.coinCost}
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold-light)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Coins: <AuraIcon name="coin" size={15} />
            {effectiveGopMode ? '∞ Gop Card' : coinBalance.toLocaleString()}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1, 5, 10].map((q) => (
              <button
                key={q}
                onClick={() => setQuantity(q)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 14,
                  border: 'none',
                  background: quantity === q ? 'var(--gold-primary)' : 'rgba(255,255,255,0.12)',
                  color: quantity === q ? 'var(--text-dark)' : '#fff',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                x{q}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div style={{ color: '#ff9696', fontSize: 12, textAlign: 'center', marginBottom: 8 }}>
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onOpenWallet}
            style={{
              padding: '10px 12px',
              borderRadius: 22,
              background: 'none',
              border: '1px solid var(--gold-primary)',
              color: 'var(--gold-primary)',
              fontWeight: 800,
              fontSize: 12,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            + Coins
          </button>
          {onPreviewGift && activeGift ? (
            <button
              type="button"
              onClick={() => onPreviewGift(activeGift, targetId)}
              style={{
                padding: '10px 12px',
                borderRadius: 22,
                background: 'rgba(147, 51, 234, 0.25)',
                border: '1px solid rgba(192, 132, 252, 0.65)',
                color: '#f3e8ff',
                fontWeight: 800,
                fontSize: 12,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              ▶ Preview
            </button>
          ) : null}
          <button
            disabled={busy || !targetId}
            onClick={handleSend}
            className="emerald-btn"
            style={{ flex: 1 }}
          >
            {busy ? (
              'Sending...'
            ) : effectiveGopMode ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                👑 Send Free (Gop Card) → {creatorDiamonds}
                <AuraIcon name="diamond" size={14} />
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                Send ({totalCost}
                <AuraIcon name="coin" size={14} />→ {creatorDiamonds}
                <AuraIcon name="diamond" size={14} />)
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
