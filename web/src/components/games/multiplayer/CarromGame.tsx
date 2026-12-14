import React, { useEffect, useRef, useState } from 'react';
import { playGameFx } from '../../../utils/soundFx';

interface Puck {
  id: string;
  color: 'white' | 'black' | 'queen';
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  pocketed: boolean;
}

interface CarromGameProps {
  tableId: string;
  players: Array<{ id: string; name: string; avatarUrl?: string; isBot?: boolean }>;
  currentUserId: string;
  state: {
    seq?: number;
    pucks: Puck[];
    scores: number[];
    turnIndex: number;
    shotCount: number;
    lastEvent?: string;
  };
  disabled?: boolean;
  onShootComplete: (payload: { pucks: Puck[]; pocketedIds: string[]; strikerFouled: boolean }) => Promise<void>;
}

const BOARD = 400;
const WALL_MARGIN = 40.6;
const POCKETS = [
  { x: 51.6, y: 51.6 },
  { x: 348.4, y: 51.6 },
  { x: 51.6, y: 348.4 },
  { x: 348.4, y: 348.4 },
];
const POCKET_R = 20.5;
const PUCK_R = 9.5;
const STRIKER_R = 13.0;
const BOT_BASE_Y = 319;
const TOP_BASE_Y = 81;
const SLIDER_MIN = 104;
const SLIDER_MAX = 296;

function canonicalBaseYForSeat(seatIdx: number): number {
  return seatIdx % 2 === 0 ? BOT_BASE_Y : TOP_BASE_Y;
}

export function CarromGame({ tableId, players, currentUserId, state, disabled, onShootComplete }: CarromGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardImgRef = useRef<HTMLImageElement | null>(null);
  const strikerImgRef = useRef<HTMLImageElement | null>(null);
  const [boardLoaded, setBoardLoaded] = useState(false);

  const mySeat = players.findIndex((p) => p.id === currentUserId);
  // Seat 1 & 3 view canonical board rotated 180deg so their own baseline is always at screen bottom!
  const flipView = mySeat >= 0 && mySeat % 2 === 1;

  const [screenSliderX, setScreenSliderX] = useState(200);
  const [animating, setAnimating] = useState<'none' | 'local' | 'remote'>('none');
  const [aimDrag, setAimDrag] = useState<{ x: number; y: number } | null>(null);
  const [remoteAim, setRemoteAim] = useState<{ strikerX: number; strikerY: number; aimDrag: { x: number; y: number } | null; fromName: string } | null>(null);

  const activeSeat = state.turnIndex ?? 0;
  const activeBaseY = canonicalBaseYForSeat(activeSeat);
  const isMyTurn = !disabled && animating === 'none' && mySeat >= 0 && mySeat === activeSeat;

  // Refs prevent rAF physics loop & WS listeners from resetting during React re-renders
  const simRef = useRef<{
    pucks: Puck[];
    striker: { x: number; y: number; vx: number; vy: number; pocketed: boolean };
    pocketedNow: string[];
  }>({
    pucks: (state.pucks || []).map((p) => ({ ...p, vx: 0, vy: 0 })),
    striker: { x: 200, y: activeBaseY, vx: 0, vy: 0, pocketed: false },
    pocketedNow: [],
  });

  const animatingRef = useRef<'none' | 'local' | 'remote'>('none');
  animatingRef.current = animating;
  const aimDragRef = useRef<{ x: number; y: number } | null>(null);
  aimDragRef.current = aimDrag;
  const remoteAimRef = useRef<typeof remoteAim>(null);
  remoteAimRef.current = remoteAim;
  const isMyTurnRef = useRef(false);
  isMyTurnRef.current = isMyTurn;
  const flipViewRef = useRef(false);
  flipViewRef.current = flipView;
  const activeBaseYRef = useRef(BOT_BASE_Y);
  activeBaseYRef.current = activeBaseY;
  const onShootCompleteRef = useRef(onShootComplete);
  onShootCompleteRef.current = onShootComplete;
  const latestPucksRef = useRef<Puck[]>(state.pucks || []);
  latestPucksRef.current = state.pucks || [];
  const pendingSyncRef = useRef<boolean>(false);
  const lastLiveEmitRef = useRef(0);
  const lastFrameSyncRef = useRef(0);

  // Reset slider to center cleanly when turn switches to my turn
  useEffect(() => {
    if (isMyTurn) {
      setScreenSliderX(200);
      setRemoteAim(null);
      simRef.current.striker.x = 200;
      simRef.current.striker.y = activeBaseY;
      simRef.current.striker.pocketed = false;
    }
  }, [state.turnIndex, state.seq, isMyTurn, activeBaseY]);

  useEffect(() => {
    const img = new Image();
    img.src = '/assets/games/carrom_board_hd.jpg';
    img.onload = () => {
      boardImgRef.current = img;
      setBoardLoaded(true);
    };
    const sImg = new Image();
    sImg.src = '/assets/games/sprites/piece_carrom_striker.png';
    sImg.onload = () => {
      strikerImgRef.current = sImg;
    };
  }, []);

  // Sync authoritative server pucks ONLY when no local/remote animation is active
  useEffect(() => {
    if (animatingRef.current === 'none') {
      const canonicalStrikerX = isMyTurnRef.current
        ? flipViewRef.current
          ? BOARD - screenSliderX
          : screenSliderX
        : remoteAimRef.current?.strikerX ?? 200;
      simRef.current = {
        pucks: (state.pucks || []).map((p) => ({ ...p, vx: 0, vy: 0 })),
        striker: { x: canonicalStrikerX, y: activeBaseY, vx: 0, vy: 0, pocketed: false },
        pocketedNow: [],
      };
      pendingSyncRef.current = false;
    } else {
      pendingSyncRef.current = true;
    }
  }, [state.pucks, state.shotCount, state.seq, activeBaseY, screenSliderX]);

  // WebSocket live event stream (Aiming, Shooting & Live Physics Keyframes)
  useEffect(() => {
    const onLive = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (!d || d.tableId !== tableId || d.fromUserId === currentUserId) return;
      const evt = d.event;
      if (!evt) return;

      if (evt.kind === 'carrom_aim') {
        const sx = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, Number(evt.strikerX || 200)));
        const sy = Number.isFinite(evt.strikerY) ? Number(evt.strikerY) : activeBaseYRef.current;
        const drag =
          evt.aimDrag && Number.isFinite(evt.aimDrag.x) && Number.isFinite(evt.aimDrag.y)
            ? { x: Number(evt.aimDrag.x), y: Number(evt.aimDrag.y) }
            : null;
        setRemoteAim({ strikerX: sx, strikerY: sy, aimDrag: drag, fromName: d.fromName || 'Opponent' });
        if (animatingRef.current === 'none') {
          simRef.current.striker.x = sx;
          simRef.current.striker.y = sy;
          simRef.current.striker.pocketed = false;
        }
      } else if (evt.kind === 'carrom_shoot') {
        setRemoteAim(null);
        const sim = simRef.current;
        sim.pucks = (latestPucksRef.current || []).map((p) => ({ ...p, vx: 0, vy: 0 }));
        sim.striker.x = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, Number(evt.strikerX || 200)));
        sim.striker.y = Number.isFinite(evt.strikerY) ? Number(evt.strikerY) : activeBaseYRef.current;
        sim.striker.vx = Number(evt.vx || 0);
        sim.striker.vy = Number(evt.vy || 0);
        sim.striker.pocketed = false;
        sim.pocketedNow = [];
        playGameFx('dice');
        animatingRef.current = 'remote';
        setAnimating('remote');
      } else if (evt.kind === 'carrom_frame' && Array.isArray(evt.pucks)) {
        // Live physics frame catchup in case shot packet arrived late
        const sim = simRef.current;
        if (animatingRef.current === 'none') {
          animatingRef.current = 'remote';
          setAnimating('remote');
        }
        if (animatingRef.current === 'remote') {
          sim.pucks = evt.pucks.map((p: any) => ({
            id: String(p.id),
            color: p.color,
            x: Number(p.x),
            y: Number(p.y),
            vx: Number(p.vx || 0),
            vy: Number(p.vy || 0),
            pocketed: Boolean(p.pocketed),
          }));
          if (evt.striker) {
            sim.striker = {
              x: Number(evt.striker.x),
              y: Number(evt.striker.y),
              vx: Number(evt.striker.vx || 0),
              vy: Number(evt.striker.vy || 0),
              pocketed: Boolean(evt.striker.pocketed),
            };
          }
        }
      }
    };
    window.addEventListener('auraparty_mp_live', onLive);
    return () => window.removeEventListener('auraparty_mp_live', onLive);
  }, [currentUserId, tableId]);

  const emitLive = (event: Record<string, unknown>, force = false) => {
    const now = Date.now();
    if (!force && now - lastLiveEmitRef.current < 50) return;
    lastLiveEmitRef.current = now;
    (window as any).__AURAPARTY_SEND_WS__?.({
      type: 'mp_live_event',
      tableId,
      event,
    });
  };

  // Single uninterrupted 60fps rigid-body loop + renderer driven cleanly from refs
  useEffect(() => {
    let rafId = 0;
    let cancelled = false;

    const stepPhysics = () => {
      const sim = simRef.current;
      const bodies: Array<{ id: string; mass: number; r: number; x: number; y: number; vx: number; vy: number; pocketed: boolean; isStriker?: boolean }> = [];

      if (!sim.striker.pocketed) {
        bodies.push({
          id: 'striker',
          mass: 1.75,
          r: STRIKER_R,
          x: sim.striker.x,
          y: sim.striker.y,
          vx: sim.striker.vx,
          vy: sim.striker.vy,
          pocketed: false,
          isStriker: true,
        });
      }
      for (const p of sim.pucks) {
        if (!p.pocketed) {
          bodies.push({
            id: p.id,
            mass: 1,
            r: PUCK_R,
            x: p.x,
            y: p.y,
            vx: p.vx || 0,
            vy: p.vy || 0,
            pocketed: false,
          });
        }
      }

      for (let sub = 0; sub < 2; sub++) {
        for (const b of bodies) {
          if (b.pocketed) continue;
          b.x += b.vx * 0.5;
          b.y += b.vy * 0.5;

          const minC = WALL_MARGIN + b.r;
          const maxC = BOARD - WALL_MARGIN - b.r;
          if (b.x < minC) {
            b.x = minC;
            b.vx = Math.abs(b.vx) * 0.85;
          } else if (b.x > maxC) {
            b.x = maxC;
            b.vx = -Math.abs(b.vx) * 0.85;
          }
          if (b.y < minC) {
            b.y = minC;
            b.vy = Math.abs(b.vy) * 0.85;
          } else if (b.y > maxC) {
            b.y = maxC;
            b.vy = -Math.abs(b.vy) * 0.85;
          }

          for (const pk of POCKETS) {
            const dx = b.x - pk.x;
            const dy = b.y - pk.y;
            if (Math.hypot(dx, dy) < POCKET_R + 1.5) {
              b.pocketed = true;
              b.vx = 0;
              b.vy = 0;
              if (!b.isStriker && !sim.pocketedNow.includes(b.id)) {
                sim.pocketedNow.push(b.id);
                playGameFx('spin');
              } else if (b.isStriker) {
                playGameFx('lose');
              }
              break;
            }
          }
        }

        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          if (a.pocketed) continue;
          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j];
            if (b.pocketed) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.r + b.r;
            if (dist > 0.001 && dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = minDist - dist;
              const totalMass = a.mass + b.mass;
              a.x -= nx * overlap * (b.mass / totalMass);
              a.y -= ny * overlap * (b.mass / totalMass);
              b.x += nx * overlap * (a.mass / totalMass);
              b.y += ny * overlap * (a.mass / totalMass);

              const dvx = b.vx - a.vx;
              const dvy = b.vy - a.vy;
              const relVel = dvx * nx + dvy * ny;
              if (relVel < 0) {
                const restitution = 0.88;
                const impulse = (-(1 + restitution) * relVel) / (1 / a.mass + 1 / b.mass);
                a.vx -= (impulse / a.mass) * nx;
                a.vy -= (impulse / a.mass) * ny;
                b.vx += (impulse / b.mass) * nx;
                b.vy += (impulse / b.mass) * ny;
              }
            }
          }
        }
      }

      let moving = false;
      for (const b of bodies) {
        if (b.pocketed) continue;
        b.vx *= 0.974;
        b.vy *= 0.974;
        if (Math.hypot(b.vx, b.vy) < 0.08) {
          b.vx = 0;
          b.vy = 0;
        } else {
          moving = true;
        }
      }

      const sb = bodies.find((b) => b.isStriker);
      if (sb) {
        sim.striker.x = sb.x;
        sim.striker.y = sb.y;
        sim.striker.vx = sb.vx;
        sim.striker.vy = sb.vy;
        sim.striker.pocketed = sb.pocketed;
      }
      for (const p of sim.pucks) {
        const pb = bodies.find((b) => b.id === p.id);
        if (pb) {
          p.x = pb.x;
          p.y = pb.y;
          p.vx = pb.vx;
          p.vy = pb.vy;
          p.pocketed = pb.pocketed;
        }
      }
      return moving;
    };

    const drawBoard = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sim = simRef.current;
      ctx.clearRect(0, 0, BOARD, BOARD);

      if (boardImgRef.current && boardLoaded) {
        ctx.drawImage(boardImgRef.current, 0, 0, BOARD, BOARD);
      } else {
        ctx.fillStyle = '#5c280b';
        ctx.fillRect(0, 0, BOARD, BOARD);
        ctx.fillStyle = '#f5e7c6';
        ctx.fillRect(40, 40, BOARD - 80, BOARD - 80);
      }

      ctx.save();
      if (flipViewRef.current) {
        ctx.translate(BOARD / 2, BOARD / 2);
        ctx.rotate(Math.PI);
        ctx.translate(-BOARD / 2, -BOARD / 2);
      }

      // Render Carrom Pucks
      for (const p of sim.pucks) {
        if (p.pocketed) continue;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PUCK_R, 0, Math.PI * 2);
        const pGrad = ctx.createRadialGradient(p.x - 3, p.y - 3, 1.5, p.x, p.y, PUCK_R);
        if (p.color === 'queen') {
          pGrad.addColorStop(0, '#fca5a5');
          pGrad.addColorStop(0.65, '#dc2626');
          pGrad.addColorStop(1, '#7f1d1d');
          ctx.strokeStyle = '#fde047';
        } else if (p.color === 'white') {
          pGrad.addColorStop(0, '#ffffff');
          pGrad.addColorStop(0.65, '#fef3c7');
          pGrad.addColorStop(1, '#d97706');
          ctx.strokeStyle = '#92400e';
        } else {
          pGrad.addColorStop(0, '#64748b');
          pGrad.addColorStop(0.6, '#1e293b');
          pGrad.addColorStop(1, '#020617');
          ctx.strokeStyle = '#94a3b8';
        }
        ctx.fillStyle = pGrad;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p.x, p.y, PUCK_R * 0.56, 0, Math.PI * 2);
        ctx.strokeStyle = p.color === 'black' ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Live Aim Vector (Gold for Self, Glowing Cyan for Opponent)
      const activeDrag = isMyTurnRef.current ? aimDragRef.current : remoteAimRef.current?.aimDrag || null;
      if (activeDrag) {
        const dx = sim.striker.x - activeDrag.x;
        const dy = sim.striker.y - activeDrag.y;
        const rawDist = Math.hypot(dx, dy);
        const dist = Math.min(115, rawDist);
        if (rawDist > 8) {
          const ux = dx / rawDist;
          const uy = dy / rawDist;
          ctx.save();
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = dist > 85 ? '#ef4444' : dist > 50 ? '#f59e0b' : isMyTurnRef.current ? '#10b981' : '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sim.striker.x, sim.striker.y);
          ctx.lineTo(sim.striker.x + ux * (dist * 1.9), sim.striker.y + uy * (dist * 1.9));
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(sim.striker.x, sim.striker.y, 18 + dist * 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = isMyTurnRef.current ? 'rgba(250, 204, 21, 0.8)' : 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Render Sculpted Royal Gemini Striker (Gold halo when local turn, Cyan Halo when opponent turn)
      if (!sim.striker.pocketed) {
        ctx.save();
        ctx.shadowColor = isMyTurnRef.current ? 'rgba(250,204,21,0.72)' : 'rgba(56,189,248,0.72)';
        ctx.shadowBlur = 9;
        if (strikerImgRef.current) {
          ctx.beginPath();
          ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R, 0, Math.PI * 2);
          ctx.strokeStyle = isMyTurnRef.current || animatingRef.current === 'local' ? '#fde047' : '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.drawImage(
            strikerImgRef.current,
            sim.striker.x - STRIKER_R,
            sim.striker.y - STRIKER_R,
            STRIKER_R * 2,
            STRIKER_R * 2
          );
        } else {
          ctx.beginPath();
          ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R, 0, Math.PI * 2);
          const sGrad = ctx.createRadialGradient(sim.striker.x - 4, sim.striker.y - 4, 2, sim.striker.x, sim.striker.y, STRIKER_R);
          if (isMyTurnRef.current || animatingRef.current === 'local') {
            sGrad.addColorStop(0, '#fffbeb');
            sGrad.addColorStop(0.55, '#facc15');
            sGrad.addColorStop(1, '#92400e');
          } else {
            sGrad.addColorStop(0, '#e0f2fe');
            sGrad.addColorStop(0.55, '#38bdf8');
            sGrad.addColorStop(1, '#0369a1');
          }
          ctx.fillStyle = sGrad;
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#fff';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R * 0.55, 0, Math.PI * 2);
          ctx.strokeStyle = isMyTurnRef.current || animatingRef.current === 'local' ? '#dc2626' : '#0c4a6e';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = () => {
      if (cancelled) return;
      const mode = animatingRef.current;
      if (mode !== 'none') {
        const stillMoving = stepPhysics();
        // Stream live physics keyframes every 130ms so opponent never gets sudden snap
        if (mode === 'local') {
          const now = Date.now();
          if (now - lastFrameSyncRef.current >= 130) {
            lastFrameSyncRef.current = now;
            const sim = simRef.current;
            (window as any).__AURAPARTY_SEND_WS__?.({
              type: 'mp_live_event',
              tableId,
              event: {
                kind: 'carrom_frame',
                pucks: sim.pucks,
                striker: sim.striker,
              },
            });
          }
        }
        drawBoard();
        if (!stillMoving) {
          animatingRef.current = 'none';
          setAnimating('none');
          if (mode === 'local') {
            const sim = simRef.current;
            onShootCompleteRef.current({
              pucks: sim.pucks.map(({ vx, vy, ...rest }) => rest),
              pocketedIds: sim.pocketedNow,
              strikerFouled: sim.striker.pocketed,
            }).catch(() => {});
          } else if (mode === 'remote' && pendingSyncRef.current) {
            simRef.current = {
              pucks: (latestPucksRef.current || []).map((p) => ({ ...p, vx: 0, vy: 0 })),
              striker: { x: 200, y: activeBaseYRef.current, vx: 0, vy: 0, pocketed: false },
              pocketedNow: [],
            };
            pendingSyncRef.current = false;
          }
        }
      } else {
        drawBoard();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [boardLoaded, tableId]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 200, y: 200 };
    const rx = ((clientX - rect.left) / rect.width) * BOARD;
    const ry = ((clientY - rect.top) / rect.height) * BOARD;
    return flipView ? { x: BOARD - rx, y: BOARD - ry } : { x: rx, y: ry };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setAimDrag(pt);
    emitLive({ kind: 'carrom_aim', strikerX: simRef.current.striker.x, strikerY: activeBaseY, aimDrag: pt }, true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimDrag || !isMyTurn) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setAimDrag(pt);
    emitLive({ kind: 'carrom_aim', strikerX: simRef.current.striker.x, strikerY: activeBaseY, aimDrag: pt });
  };

  const handlePointerUp = () => {
    if (!aimDrag || !isMyTurn) {
      setAimDrag(null);
      return;
    }
    const sim = simRef.current;
    const dx = sim.striker.x - aimDrag.x;
    const dy = sim.striker.y - aimDrag.y;
    const dist = Math.hypot(dx, dy);
    setAimDrag(null);

    if (dist < 10) {
      emitLive({ kind: 'carrom_aim', strikerX: sim.striker.x, strikerY: activeBaseY, aimDrag: null }, true);
      return;
    }
    const power = Math.min(20, dist * 0.21);
    const vx = (dx / dist) * power;
    const vy = (dy / dist) * power;
    sim.striker.vx = vx;
    sim.striker.vy = vy;
    sim.striker.pocketed = false;
    sim.pocketedNow = [];
    emitLive({ kind: 'carrom_shoot', strikerX: sim.striker.x, strikerY: activeBaseY, vx, vy }, true);
    playGameFx('dice');
    animatingRef.current = 'local';
    setAnimating('local');
  };

  const activePlayerName = players[activeSeat]?.name || 'Opponent';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {/* Live Scoreboard with Explicit Active Turn Highlight + YOU Tag */}
      <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
        {players.map((p, i) => {
          const active = i === activeSeat && animating === 'none';
          const isMe = i === mySeat;
          return (
            <div
              key={p.id}
              style={{
                padding: '5px 10px',
                borderRadius: 999,
                background: active ? 'rgba(250,204,21,0.22)' : 'rgba(255,255,255,0.08)',
                border: active ? '2px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
                fontSize: 11,
                fontWeight: 800,
                color: active ? '#fde047' : '#e2e8f0',
              }}
            >
              {active ? '🎯 ' : ''}
              {p.name}
              {isMe ? ' (YOU)' : ''}: <strong style={{ color: '#6ee7b7' }}>{state.scores?.[i] ?? 0} pts</strong>
            </div>
          );
        })}
      </div>

      {/* Interactive Physics Canvas with HD Rosewood Backdrop */}
      <canvas
        ref={canvasRef}
        width={BOARD}
        height={BOARD}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          width: '100%',
          maxWidth: 340,
          aspectRatio: '1 / 1',
          borderRadius: 14,
          touchAction: 'none',
          cursor: isMyTurn ? 'crosshair' : 'default',
          boxShadow: '0 14px 34px rgba(0,0,0,0.72)',
          border: isMyTurn ? '2px solid #fde047' : '2px solid rgba(56,189,248,0.55)',
        }}
      />

      {/* Baseline Striker Slider (Turn-locked when Opponent is Playing) */}
      <div style={{ width: '100%', maxWidth: 340, background: 'rgba(0,0,0,0.48)', borderRadius: 12, padding: '8px 12px', border: `1px solid ${isMyTurn ? '#fde047' : 'rgba(56,189,248,0.4)'}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: isMyTurn ? '#fde047' : remoteAim || animating === 'remote' ? '#38bdf8' : '#cbd5e1', marginBottom: 4 }}>
          <span>
            {isMyTurn
              ? '🎯 YOUR TURN — Slide Striker & Pull Down to Shoot!'
              : remoteAim
              ? `🎯 ${remoteAim.fromName} is aiming live at top...`
              : animating !== 'none'
              ? '🔥 Live Shot in Progress...'
              : `⏳ Waiting for ${activePlayerName}'s shot...`}
          </span>
        </div>
        <input
          type="range"
          min={SLIDER_MIN}
          max={SLIDER_MAX}
          disabled={!isMyTurn}
          value={
            isMyTurn
              ? screenSliderX
              : flipView
              ? BOARD - (remoteAim?.strikerX ?? simRef.current.striker.x)
              : remoteAim?.strikerX ?? simRef.current.striker.x
          }
          onChange={(e) => {
            if (!isMyTurn) return;
            const sx = Number(e.target.value);
            const canonicalX = flipView ? BOARD - sx : sx;
            setScreenSliderX(sx);
            simRef.current.striker.x = canonicalX;
            simRef.current.striker.y = activeBaseY;
            emitLive({ kind: 'carrom_aim', strikerX: canonicalX, strikerY: activeBaseY, aimDrag });
          }}
          style={{ width: '100%', accentColor: isMyTurn ? '#f59e0b' : '#38bdf8', opacity: isMyTurn ? 1 : 0.45 }}
        />
      </div>
    </div>
  );
}
