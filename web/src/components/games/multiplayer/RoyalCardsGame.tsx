import { useState } from 'react';
import { playGameFx } from '../../../utils/soundFx';

interface CardItem {
  id: string;
  color: 'red' | 'emerald' | 'gold' | 'sapphire' | 'wild';
  value: string;
}

interface RoyalCardsGameProps {
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    myHand?: CardItem[];
    handCounts?: number[];
    deckCount?: number;
    discardTop?: CardItem;
    activeColor: string;
    turnIndex: number;
    lastEvent?: string;
  };
  disabled?: boolean;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}

const SUIT_THEME: Record<string, { bg: string; ring: string; emblem: string }> = {
  red: { bg: 'linear-gradient(160deg, #dc2626 0%, #7f1d1d 100%)', ring: '#fca5a5', emblem: '♦' },
  emerald: { bg: 'linear-gradient(160deg, #10b981 0%, #064e3b 100%)', ring: '#6ee7b7', emblem: '♣' },
  gold: { bg: 'linear-gradient(160deg, #f59e0b 0%, #78350f 100%)', ring: '#fde047', emblem: '★' },
  sapphire: { bg: 'linear-gradient(160deg, #2563eb 0%, #172554 100%)', ring: '#93c5fd', emblem: '♠' },
  wild: { bg: 'linear-gradient(160deg, #7e22ce 0%, #111827 100%)', ring: '#facc15', emblem: '👑' },
};

function OrnateCardFace({ card, activeColor }: { card: CardItem; activeColor?: string }) {
  const th = SUIT_THEME[card.color] || SUIT_THEME.wild;
  const displayLabel =
    card.value === 'Rev' ? '⇄' : card.value === 'Skip' ? '⊘' : card.value === 'Wild' ? '👑' : card.value;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        borderRadius: 11,
        background: th.bg,
        border: `2px solid ${th.ring}`,
        color: '#fff',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'inset 0 0 12px rgba(0,0,0,0.45)',
      }}
    >
      {/* Top-Left Corner Pip */}
      <span style={{ position: 'absolute', top: 4, left: 6, fontSize: 10, fontWeight: 900, lineHeight: 1 }}>
        {displayLabel}
      </span>
      {/* Tilted Casino Oval Crest */}
      <div
        style={{
          width: '74%',
          height: '60%',
          borderRadius: '50%',
          border: '1.5px solid rgba(255,255,255,0.4)',
          background: 'rgba(0,0,0,0.22)',
          transform: 'rotate(-16deg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <strong style={{ fontSize: 22, transform: 'rotate(16deg)', textShadow: '0 2px 6px rgba(0,0,0,0.65)' }}>
          {displayLabel}
        </strong>
      </div>
      {/* Bottom-Right Corner Pip */}
      <span style={{ position: 'absolute', bottom: 4, right: 6, fontSize: 10, fontWeight: 900, lineHeight: 1 }}>
        {activeColor && card.color === 'wild' ? activeColor.slice(0, 1).toUpperCase() : th.emblem}
      </span>
    </div>
  );
}

export function RoyalCardsGame({ players, currentUserId, state, disabled, onAction }: RoyalCardsGameProps) {
  const [wildPendingIdx, setWildPendingIdx] = useState<number | null>(null);
  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && mySeat >= 0 && mySeat === state.turnIndex;
  const hand = state.myHand || [];
  const top = state.discardTop;

  const isPlayable = (c: CardItem) =>
    isMyTurn && (c.color === 'wild' || c.color === state.activeColor || c.value === top?.value);

  const playCard = async (idx: number, chosenColor?: string) => {
    playGameFx('spin');
    await onAction('cards_play', { cardIndex: idx, chosenColor });
    setWildPendingIdx(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Opponents Pill Row */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {players.map((p, idx) => {
          const active = idx === state.turnIndex;
          const isMe = idx === mySeat;
          const cnt = state.handCounts?.[idx] ?? 0;
          return (
            <div
              key={p.id}
              style={{
                padding: '5px 10px',
                borderRadius: 12,
                background: active ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.08)',
                border: active ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.12)',
                fontSize: 11,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {active ? '🎴 ' : ''}
              {p.name}{isMe ? ' (YOU)' : ''}: <span style={{ color: '#fde047' }}>{cnt} cards</span>
            </div>
          );
        })}
      </div>

      {/* Royal Casino Felt Stage: Ornate Deck Back + Glowing Discard Pile */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 22,
          padding: 18,
          borderRadius: 20,
          background: 'radial-gradient(circle, #0b5d44 0%, #052e22 65%, #07101f 100%)',
          border: '2px solid #eab308',
          boxShadow: 'inset 0 0 28px rgba(0,0,0,0.55), 0 12px 26px rgba(0,0,0,0.5)',
        }}
      >
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={() => {
            playGameFx('dice');
            onAction('cards_draw', {}).catch(() => {});
          }}
          style={{
            position: 'relative',
            width: 82,
            height: 116,
            borderRadius: 12,
            border: '2px solid #fde047',
            background: '#0f172a',
            color: '#fde047',
            fontWeight: 900,
            fontSize: 11,
            cursor: isMyTurn ? 'pointer' : 'default',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: isMyTurn ? '0 0 22px rgba(250,204,21,0.52)' : '0 6px 14px rgba(0,0,0,0.5)',
          }}
        >
          <img
            src="/assets/games/sprites/card_back_royal.png"
            alt="Draw"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              background: 'rgba(10,14,32,0.82)',
              border: '1px solid #fde047',
              borderRadius: 8,
              padding: '3px 7px',
              textAlign: 'center',
              lineHeight: 1.2,
            }}
          >
            <div>DRAW</div>
            <div style={{ fontSize: 9, color: '#6ee7b7' }}>{state.deckCount ?? 0}</div>
          </div>
        </button>

        {top ? (
          <div className="card-flip-in" style={{ width: 82, height: 116, boxShadow: '0 10px 24px rgba(0,0,0,0.65)' }}>
            <OrnateCardFace card={top} activeColor={state.activeColor} />
          </div>
        ) : null}
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: isMyTurn ? '#fde047' : '#38bdf8' }}>
        {isMyTurn ? '🔥 YOUR TURN — Play matching card or Draw!' : `⏳ Waiting for ${players[state.turnIndex]?.name || 'Opponent'}...`} • Suit:{' '}
        <span style={{ color: '#fff', textTransform: 'uppercase' }}>{state.activeColor}</span>
      </div>

      {/* Wild Card Suit Picker */}
      {wildPendingIdx !== null ? (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          {(['red', 'emerald', 'gold', 'sapphire'] as const).map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => playCard(wildPendingIdx, col)}
              style={{
                padding: '7px 14px',
                borderRadius: 999,
                border: '2px solid #fff',
                background: SUIT_THEME[col].bg,
                color: '#fff',
                fontSize: 11,
                fontWeight: 900,
                cursor: 'pointer',
                textTransform: 'uppercase',
              }}
            >
              {col}
            </button>
          ))}
        </div>
      ) : null}

      {/* Angled Overlapping Fanned Player Hand */}
      <div
        style={{
          display: 'flex',
          overflowX: 'auto',
          padding: '14px 10px 8px',
          justifyContent: hand.length <= 6 ? 'center' : 'flex-start',
        }}
      >
        {hand.map((c, idx) => {
          const playable = isPlayable(c);
          const tilt = (idx - (hand.length - 1) / 2) * 2.4;
          return (
            <button
              key={c.id}
              type="button"
              disabled={!playable}
              onClick={() => {
                if (c.color === 'wild') setWildPendingIdx(idx);
                else playCard(idx);
              }}
              style={{
                width: 64,
                height: 94,
                marginLeft: idx === 0 ? 0 : -12,
                padding: 0,
                border: 'none',
                background: 'transparent',
                transform: `rotate(${tilt}deg) translateY(${playable ? -8 : 0}px)`,
                opacity: playable ? 1 : 0.68,
                cursor: playable ? 'pointer' : 'default',
                flexShrink: 0,
                transition: 'transform 0.16s ease',
              }}
            >
              <OrnateCardFace card={c} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
