import { useEffect, useRef, useState } from 'react';
import { LudoDiceSvg, LudoPawnSvg } from './MultiplayerGameArt';
import { playGameFx } from '../../../utils/soundFx';

interface LudoMoveRecord {
  seq: number;
  seatIdx: number;
  tokenIdx: number;
  fromStep: number;
  toStep: number;
  dice: number;
  captured?: Array<{ seatIdx: number; tokenIdx: number; fromStep: number }>;
}

interface LudoMultiplayerGameProps {
  tableId: string;
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    seq?: number;
    tokens: number[][];
    colors: string[];
    phase: 'roll' | 'move';
    dice: number | null;
    lastDice: number | null;
    lastDiceSeat?: number | null;
    lastMove?: LudoMoveRecord | null;
    turnIndex: number;
    lastEvent?: string;
  };
  disabled?: boolean;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
}

const COLOR_HEX: Record<string, { bg: string; glow: string }> = {
  red: { bg: '#dc2626', glow: '#f87171' },
  green: { bg: '#059669', glow: '#34d399' },
  yellow: { bg: '#d97706', glow: '#facc15' },
  blue: { bg: '#2563eb', glow: '#60a5fa' },
};

// Exact cell centers (%) measured on the 13x13 (5 + 3 + 5) Baroque Ludo board asset
const GRID_PCT = [5.03, 12.35, 19.68, 27.0, 34.33, 42.0, 49.95, 57.9, 65.59, 72.93, 80.27, 87.62, 94.96];

// 44-tile clockwise outer perimeter [rowIdx, colIdx] in 0..12 grid
const PERIM_44: Array<[number, number]> = [
  [5, 1], [5, 2], [5, 3], [5, 4],
  [4, 5], [3, 5], [2, 5], [1, 5], [0, 5],
  [0, 6], [0, 7],
  [1, 7], [2, 7], [3, 7], [4, 7],
  [5, 8], [5, 9], [5, 10], [5, 11], [5, 12],
  [6, 12], [7, 12],
  [7, 11], [7, 10], [7, 9], [7, 8],
  [8, 7], [9, 7], [10, 7], [11, 7], [12, 7],
  [12, 6], [12, 5],
  [11, 5], [10, 5], [9, 5], [8, 5],
  [7, 4], [7, 3], [7, 2], [7, 1], [7, 0],
  [6, 0], [5, 0],
];

const LOCAL_QUADRANT_POS = [0, 0.85, 1.7, 2.55, 3.4, 4.25, 5.1, 6.0, 6.9, 7.8, 8.7, 9.45, 10.15];

const HOME_LANES: Array<Array<[number, number]>> = [
  [[6, 1], [6, 2], [6, 3], [6, 4], [6, 4.65], [6, 5.2]],
  [[1, 6], [2, 6], [3, 6], [4, 6], [4.65, 6], [5.2, 6]],
  [[6, 11], [6, 10], [6, 9], [6, 8], [6, 7.35], [6, 6.8]],
  [[11, 6], [10, 6], [9, 6], [8, 6], [7.35, 6], [6.8, 6]],
];

const FINISH_CENTER_PCT: Array<[number, number]> = [
  [49.95, 43.2],
  [43.2, 49.95],
  [49.95, 56.7],
  [56.7, 49.95],
];

const YARD_DOCK_PCT: Array<Array<[number, number]>> = [
  [[12.55, 12.55], [12.55, 25.73], [25.73, 12.55], [25.73, 25.73]],
  [[12.55, 73.29], [12.55, 86.47], [25.73, 73.29], [25.73, 86.47]],
  [[73.29, 73.29], [73.29, 86.47], [86.47, 73.29], [86.47, 86.47]],
  [[73.29, 12.55], [73.29, 25.73], [86.47, 12.55], [86.47, 25.73]],
];

function gridCoordToPct(val: number): number {
  const clamped = Math.max(0, Math.min(12, val));
  const lo = Math.floor(clamped);
  const hi = Math.min(12, lo + 1);
  const t = clamped - lo;
  return GRID_PCT[lo] + (GRID_PCT[hi] - GRID_PCT[lo]) * t;
}

function getTokenCenterPct(seatIdx: number, tokenIdx: number, step: number): [number, number] {
  const s = seatIdx % 4;
  if (step < 0) return YARD_DOCK_PCT[s][tokenIdx % 4];
  if (step <= 50) {
    const startPerim = s * 11;
    const quadrant = Math.floor(step / 13);
    const local = step % 13;
    const pFloat = (startPerim + quadrant * 11 + LOCAL_QUADRANT_POS[local]) % 44;
    const i0 = Math.floor(pFloat) % 44;
    const i1 = (i0 + 1) % 44;
    const frac = pFloat - Math.floor(pFloat);
    const [r0, c0] = PERIM_44[i0];
    const [r1, c1] = PERIM_44[i1];
    const r = Math.abs(r1 - r0) <= 1 ? r0 + (r1 - r0) * frac : r0;
    const c = Math.abs(c1 - c0) <= 1 ? c0 + (c1 - c0) * frac : c0;
    return [gridCoordToPct(r), gridCoordToPct(c)];
  }
  if (step <= 56) {
    const [r, c] = HOME_LANES[s][Math.min(5, step - 51)];
    return [gridCoordToPct(r), gridCoordToPct(c)];
  }
  return FINISH_CENTER_PCT[s];
}

function cloneTokens(tokens: number[][] | undefined): number[][] {
  return (tokens || []).map((arr) => [...arr]);
}

export function LudoMultiplayerGame({ tableId, players, currentUserId, state, disabled, onAction }: LudoMultiplayerGameProps) {
  const [displayTokens, setDisplayTokens] = useState<number[][]>(() => cloneTokens(state.tokens));
  const [rollingAnim, setRollingAnim] = useState(false);
  const [visualLock, setVisualLock] = useState(false);
  const [hoppingKey, setHoppingKey] = useState<string>('');
  const [rollingName, setRollingName] = useState<string>('');

  const displayTokensRef = useRef<number[][]>(displayTokens);
  displayTokensRef.current = displayTokens;
  const lastSeqRef = useRef<number>(Number(state.seq || 0));
  const animRunIdRef = useRef<number>(0);

  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && !visualLock && mySeat >= 0 && mySeat === state.turnIndex;

  // Live WS pre-roll pulse before server result returns
  useEffect(() => {
    const onLive = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (d?.tableId === tableId && d?.fromUserId !== currentUserId && d?.event?.kind === 'ludo_rolling') {
        setRollingName(d.fromName || 'Opponent');
        setRollingAnim(true);
        playGameFx('dice');
        window.setTimeout(() => {
          setRollingAnim(false);
          setRollingName('');
        }, 550);
      }
    };
    window.addEventListener('auraparty_mp_live', onLive);
    return () => window.removeEventListener('auraparty_mp_live', onLive);
  }, [currentUserId, tableId]);

  // Animate dice reveal and true tile-by-tile token hopping whenever state.seq advances
  useEffect(() => {
    const seq = Number(state.seq || 0);
    if (seq <= lastSeqRef.current) {
      if (seq === 0 || lastSeqRef.current === 0) {
        setDisplayTokens(cloneTokens(state.tokens));
      }
      return;
    }
    lastSeqRef.current = seq;
    const runId = ++animRunIdRef.current;

    const prev = cloneTokens(displayTokensRef.current);
    const target = cloneTokens(state.tokens);

    // Detect every token that advanced forward from prev -> target
    const diffs: Array<{ seatIdx: number; tokenIdx: number; steps: number[] }> = [];
    for (let s = 0; s < target.length; s++) {
      for (let t = 0; t < (target[s] || []).length; t++) {
        const from = prev[s]?.[t] ?? -1;
        const to = target[s][t];
        if (to > from && to >= 0) {
          const steps: number[] = [];
          if (from < 0) {
            steps.push(0);
          } else {
            for (let k = from + 1; k <= to; k++) steps.push(k);
          }
          diffs.push({ seatIdx: s, tokenIdx: t, steps });
        }
      }
    }

    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        timers.push(id);
      });

    const playSequence = async () => {
      const rollerIdx = state.lastDiceSeat ?? state.turnIndex;
      const rollerName = players[rollerIdx]?.name || 'Player';
      const diceWasJustRolled = diffs.length === 0 && state.lastDice != null;

      if (diceWasJustRolled) {
        setVisualLock(true);
        setRollingName(rollerName);
        setRollingAnim(true);
        playGameFx('dice');
        await wait(440);
        if (animRunIdRef.current !== runId) return;
        setRollingAnim(false);
        setRollingName('');
        // If auto-passed (no movable piece), pause briefly so opponent sees the dice number before turn passes
        if (state.phase === 'roll' && state.dice === null) {
          await wait(650);
          if (animRunIdRef.current !== runId) return;
        }
        setDisplayTokens(target);
        setVisualLock(false);
        return;
      }

      if (diffs.length > 0) {
        setVisualLock(true);
        // Hold captured tokens on board until mover lands, then return them to yard
        const working = cloneTokens(prev);
        for (const d of diffs) {
          for (const st of d.steps) {
            if (animRunIdRef.current !== runId) return;
            working[d.seatIdx][d.tokenIdx] = st;
            setHoppingKey(`${d.seatIdx}_${d.tokenIdx}`);
            setDisplayTokens(cloneTokens(working));
            playGameFx('spin');
            await wait(125);
          }
        }
        if (animRunIdRef.current !== runId) return;
        // Check if any token was captured back to yard (-1)
        const hadCapture = prev.some((arr, s) => arr.some((p, k) => p >= 0 && target[s]?.[k] === -1));
        if (hadCapture) {
          playGameFx('lose');
        }
        setHoppingKey('');
        setDisplayTokens(target);
        await wait(120);
        if (animRunIdRef.current !== runId) return;
        setVisualLock(false);
      } else {
        setDisplayTokens(target);
        setVisualLock(false);
      }
    };

    playSequence();

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.seq]);

  const canMoveToken = (seatIdx: number, tokenIdx: number) => {
    if (!isMyTurn || seatIdx !== mySeat || state.phase !== 'move' || !state.dice) return false;
    const pos = displayTokens[seatIdx]?.[tokenIdx] ?? state.tokens[seatIdx]?.[tokenIdx] ?? -1;
    return (pos === -1 && state.dice === 6) || (pos >= 0 && pos + state.dice <= 57);
  };

  const coordBuckets = new Map<string, Array<{ seatIdx: number; tokenIdx: number; color: string; topPct: number; leftPct: number; movable: boolean; hopping: boolean }>>();
  (displayTokens || []).forEach((arr, seatIdx) => {
    const color = state.colors?.[seatIdx] || 'red';
    arr.forEach((step, tokenIdx) => {
      const [topPct, leftPct] = getTokenCenterPct(seatIdx, tokenIdx, step);
      const key = `${topPct.toFixed(1)},${leftPct.toFixed(1)}`;
      const list = coordBuckets.get(key) || [];
      list.push({
        seatIdx,
        tokenIdx,
        color,
        topPct,
        leftPct,
        movable: canMoveToken(seatIdx, tokenIdx),
        hopping: hoppingKey === `${seatIdx}_${tokenIdx}`,
      });
      coordBuckets.set(key, list);
    });
  });

  const currentDice = state.dice || state.lastDice || 6;
  const activePlayerName = players[state.turnIndex]?.name || 'Opponent';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {/* Active Player Badges with Turn Highlight + YOU Tag */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
        {players.map((p, idx) => {
          const active = idx === state.turnIndex && !visualLock;
          const isMe = idx === mySeat;
          const col = COLOR_HEX[state.colors?.[idx] || 'red'];
          const homeCount = (displayTokens?.[idx] || []).filter((t) => t === 57).length;
          return (
            <div
              key={p.id}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: active ? col.bg : 'rgba(255,255,255,0.08)',
                border: active ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.16)',
                boxShadow: active ? `0 0 14px ${col.glow}` : undefined,
                fontSize: 10.5,
                fontWeight: 800,
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <span>{active ? '🎲' : '●'}</span>
              <span>
                {p.name}
                {isMe ? ' (YOU)' : ''}
              </span>
              <span style={{ color: '#fde047' }}>({homeCount}/4)</span>
            </div>
          );
        })}
      </div>

      {/* 1024px Rosewood & Jewel Ludo Board Image + Crisp Hopping Pawns */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 340,
          aspectRatio: '1 / 1',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 14px 34px rgba(0,0,0,0.75)',
          border: '2px solid #eab308',
        }}
      >
        <img
          src="/assets/games/ludo_board_hd.jpg"
          alt="Royal Ludo Board"
          style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover', pointerEvents: 'none' }}
        />

        {/* Yard Ownership Tag ('YOU') cleanly in your corner */}
        {mySeat >= 0 ? (
          <span
            style={{
              position: 'absolute',
              ...(mySeat === 0
                ? { top: 6, left: 6 }
                : mySeat === 1
                ? { top: 6, right: 6 }
                : mySeat === 2
                ? { bottom: 6, right: 6 }
                : { bottom: 6, left: 6 }),
              background: 'rgba(15,23,42,0.88)',
              border: '1px solid #fde047',
              color: '#fde047',
              fontSize: 9,
              fontWeight: 900,
              padding: '2px 6px',
              borderRadius: 8,
              zIndex: 3,
              pointerEvents: 'none',
            }}
          >
            YOU
          </span>
        ) : null}

        {/* Direct Full-Bleed Overlay Mapped Pixel-Exact to 1024x1024 Baroque Board */}
        <div style={{ position: 'absolute', inset: 0 }}>
          {Array.from(coordBuckets.values()).flatMap((group) =>
            group.map((tk, stackIdx) => {
              const offsetX = group.length > 1 ? ((stackIdx % 2) - 0.5) * 2.1 : 0;
              const offsetY = group.length > 1 ? (Math.floor(stackIdx / 2) - 0.5) * 1.8 : 0;
              return (
                <button
                  key={`${tk.seatIdx}_${tk.tokenIdx}`}
                  type="button"
                  disabled={!tk.movable}
                  onClick={() => {
                    if (!tk.movable) return;
                    setVisualLock(true);
                    playGameFx('spin');
                    onAction('ludo_move', { tokenIndex: tk.tokenIdx }).catch(() => setVisualLock(false));
                  }}
                  style={{
                    position: 'absolute',
                    left: `${tk.leftPct + offsetX}%`,
                    top: `${tk.topPct + offsetY}%`,
                    transform: `translate(-50%, ${tk.hopping ? '-72%' : '-56%'}) scale(${tk.hopping ? 1.32 : tk.movable ? 1.24 : 1})`,
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: tk.movable ? 'pointer' : 'default',
                    zIndex: tk.hopping ? 20 : tk.movable ? 14 : 4,
                    transition: 'left 0.11s linear, top 0.11s linear, transform 0.1s ease-out',
                  }}
                  title={`Token #${tk.tokenIdx + 1}`}
                >
                  <LudoPawnSvg color={tk.color} movable={tk.movable} />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Live Dice & Turn-Locked Action Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: 340,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: isMyTurn
            ? 'linear-gradient(135deg, rgba(16,64,40,0.95), rgba(6,44,30,0.95))'
            : 'linear-gradient(135deg, rgba(24,20,44,0.95), rgba(15,23,42,0.95))',
          borderRadius: 14,
          padding: '8px 12px',
          border: isMyTurn ? '1.5px solid #fde047' : '1.5px solid rgba(148,163,184,0.38)',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 800, color: '#fef3c7', flex: 1 }}>
          {rollingAnim
            ? `🎲 ${rollingName || activePlayerName} rolling dice...`
            : visualLock
            ? '✨ Piece moving step by step...'
            : isMyTurn
            ? state.phase === 'move'
              ? `🎯 Rolled ${state.dice}! Tap your glowing piece`
              : `🔥 Your Turn! Tap ROLL`
            : `⏳ Waiting for ${activePlayerName}... (${state.lastEvent || ''})`}
        </div>
        <button
          type="button"
          disabled={!isMyTurn || state.phase !== 'roll'}
          onClick={() => {
            if (!isMyTurn || state.phase !== 'roll') return;
            setVisualLock(true);
            setRollingAnim(true);
            setRollingName('You');
            (window as any).__AURAPARTY_SEND_WS__?.({ type: 'mp_live_event', tableId, event: { kind: 'ludo_rolling' } });
            playGameFx('dice');
            onAction('ludo_roll', {}).catch(() => {
              setRollingAnim(false);
              setVisualLock(false);
            });
          }}
          className="gold-btn"
          style={{
            padding: '5px 12px',
            fontSize: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            opacity: isMyTurn && state.phase === 'roll' ? 1 : 0.65,
            cursor: isMyTurn && state.phase === 'roll' ? 'pointer' : 'not-allowed',
          }}
        >
          <LudoDiceSvg value={currentDice} rolling={rollingAnim} size={28} />
          <span>
            {rollingAnim
              ? '...'
              : state.phase === 'move' && isMyTurn
              ? `Move (${state.dice})`
              : isMyTurn
              ? 'ROLL'
              : `${currentDice}`}
          </span>
        </button>
      </div>
    </div>
  );
}
