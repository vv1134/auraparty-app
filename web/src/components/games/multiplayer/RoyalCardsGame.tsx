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

const SUIT_BG: Record<string, string> = {
  red: 'linear-gradient(155deg, #ef4444, #7f1d1d)',
  emerald: 'linear-gradient(155deg, #10b981, #064e3b)',
  gold: 'linear-gradient(155deg, #f59e0b, #78350f)',
  sapphire: 'linear-gradient(155deg, #3b82f6, #1e3a8a)',
  wild: 'linear-gradient(155deg, #9333ea, #111827)',
};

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
      {/* Opponents Bar */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {players.map((p, idx) => {
          const active = idx === state.turnIndex;
          const cnt = state.handCounts?.[idx] ?? 0;
          return (
            <div
              key={p.id}
              style={{
                padding: '5px 10px',
                borderRadius: 12,
                background: active ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.08)',
                border: active ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.12)',
                fontSize: 11,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {active ? '🎴 ' : ''}
              {p.name}: <span style={{ color: '#fde047' }}>{cnt} cards</span>
            </div>
          );
        })}
      </div>

      {/* Center Deck & Discard */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          padding: 16,
          borderRadius: 16,
          background: 'radial-gradient(circle, rgba(6,78,59,0.72), rgba(15,23,42,0.92))',
          border: '1.5px solid rgba(245,194,66,0.4)',
        }}
      >
        <button
          disabled={!isMyTurn}
          onClick={() => {
            playGameFx('dice');
            onAction('cards_draw', {}).catch(() => {});
          }}
          style={{
            width: 72,
            height: 102,
            borderRadius: 12,
            background: 'linear-gradient(155deg, #1e293b, #020617)',
            border: '2px solid #fde047',
            color: '#fde047',
            fontWeight: 900,
            fontSize: 12,
            cursor: isMyTurn ? 'pointer' : 'default',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
          }}
        >
          <span style={{ fontSize: 22 }}>🃏</span>
          <span>DRAW</span>
          <span style={{ fontSize: 9, opacity: 0.75 }}>{state.deckCount ?? 0} left</span>
        </button>

        {top ? (
          <div
            className="card-flip-in"
            style={{
              width: 78,
              height: 108,
              borderRadius: 12,
              background: SUIT_BG[top.color] || SUIT_BG.wild,
              border: '3px solid #fff',
              color: '#fff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(0,0,0,0.55)',
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', opacity: 0.9 }}>
              {state.activeColor}
            </span>
            <strong style={{ fontSize: 24 }}>{top.value}</strong>
          </div>
        ) : null}
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: '#fde047' }}>
        {state.lastEvent || (isMyTurn ? 'Play a matching card or Draw!' : 'Waiting for opponent...')}
      </div>

      {/* Wild Card Color Picker */}
      {wildPendingIdx !== null ? (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          {(['red', 'emerald', 'gold', 'sapphire'] as const).map((col) => (
            <button
              key={col}
              onClick={() => playCard(wildPendingIdx, col)}
              style={{
                padding: '7px 14px',
                borderRadius: 999,
                border: '2px solid #fff',
                background: SUIT_BG[col],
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

      {/* My Fanned Hand */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          padding: '8px 4px',
          justifyContent: hand.length <= 5 ? 'center' : 'flex-start',
        }}
      >
        {hand.map((c, idx) => {
          const playable = isPlayable(c);
          return (
            <button
              key={c.id}
              disabled={!playable}
              onClick={() => {
                if (c.color === 'wild') setWildPendingIdx(idx);
                else playCard(idx);
              }}
              style={{
                minWidth: 58,
                height: 84,
                borderRadius: 10,
                background: SUIT_BG[c.color] || SUIT_BG.wild,
                border: playable ? '2.5px solid #fde047' : '1.5px solid rgba(255,255,255,0.28)',
                color: '#fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                transform: playable ? 'translateY(-4px)' : 'none',
                opacity: playable ? 1 : 0.62,
                cursor: playable ? 'pointer' : 'default',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}>{c.color}</span>
              <strong style={{ fontSize: 18 }}>{c.value}</strong>
            </button>
          );
        })}
      </div>
    </div>
  );
}
