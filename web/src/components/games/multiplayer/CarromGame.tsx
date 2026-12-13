import { useEffect, useRef, useState } from 'react';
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
    pucks: Puck[];
    scores: number[];
    queenClaimedBy: number | null;
    queenPendingSeat: number | null;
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
const BASE_Y = 319;

export function CarromGame({ tableId, players, currentUserId, state, disabled, onShootComplete }: CarromGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardImgRef = useRef<HTMLImageElement | null>(null);
  const [boardLoaded, setBoardLoaded] = useState(false);

  const [strikerX, setStrikerX] = useState(200);
  const [animating, setAnimating] = useState<'none' | 'local' | 'remote'>('none');
  const [aimDrag, setAimDrag] = useState<{ x: number; y: number } | null>(null);
  const [remoteAim, setRemoteAim] = useState<{ strikerX: number; aimDrag: { x: number; y: number } | null; fromName: string } | null>(null);
  const lastLiveEmitRef = useRef(0);

  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && animating === 'none' && mySeat >= 0 && mySeat === state.turnIndex;

  // Keep live simulation state in ref so animation loop stays lock-free
  const simRef = useRef<{
    pucks: Puck[];
    striker: { x: number; y: number; vx: number; vy: number; pocketed: boolean };
    pocketedNow: string[];
  }>({
    pucks: state.pucks || [],
    striker: { x: 200, y: BASE_Y, vx: 0, vy: 0, pocketed: false },
    pocketedNow: [],
  });

  // Load 1024px studio rosewood Carrom board asset once
  useEffect(() => {
    const img = new Image();
    img.src = '/assets/games/carrom_board_hd.jpg';
    img.onload = () => {
      boardImgRef.current = img;
      setBoardLoaded(true);
    };
  }, []);

  useEffect(() => {
    if (animating === 'none') {
      const displayX = !isMyTurn && remoteAim ? remoteAim.strikerX : strikerX;
      simRef.current = {
        pucks: (state.pucks || []).map((p) => ({ ...p, vx: 0, vy: 0 })),
        striker: { x: displayX, y: BASE_Y, vx: 0, vy: 0, pocketed: false },
        pocketedNow: [],
      };
    }
  }, [state.pucks, state.shotCount, animating, strikerX, isMyTurn, remoteAim]);

  // Listen to real-time opponent aiming & shot physics events over WebSocket!
  useEffect(() => {
    const onLive = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (!d || d.tableId !== tableId || d.fromUserId === currentUserId) return;
      const evt = d.event;
      if (!evt) return;

      if (evt.kind === 'carrom_aim') {
        const sx = Math.max(78, Math.min(322, Number(evt.strikerX || 200)));
        const drag = evt.aimDrag && Number.isFinite(evt.aimDrag.x) && Number.isFinite(evt.aimDrag.y)
          ? { x: Number(evt.aimDrag.x), y: Number(evt.aimDrag.y) }
          : null;
        setRemoteAim({ strikerX: sx, aimDrag: drag, fromName: d.fromName || 'Opponent' });
        if (animating === 'none') {
          simRef.current.striker.x = sx;
          simRef.current.striker.y = BASE_Y;
        }
      } else if (evt.kind === 'carrom_shoot') {
        setRemoteAim(null);
        const sim = simRef.current;
        sim.pucks = (state.pucks || []).map((p) => ({ ...p, vx: 0, vy: 0 }));
        sim.striker.x = Math.max(78, Math.min(322, Number(evt.strikerX || 200)));
        sim.striker.y = BASE_Y;
        sim.striker.vx = Number(evt.vx || 0);
        sim.striker.vy = Number(evt.vy || 0);
        sim.striker.pocketed = false;
        sim.pocketedNow = [];
        playGameFx('dice');
        setAnimating('remote');
      }
    };
    window.addEventListener('auraparty_mp_live', onLive);
    return () => window.removeEventListener('auraparty_mp_live', onLive);
  }, [animating, currentUserId, state.pucks, tableId]);

  const emitLive = (event: Record<string, unknown>, force = false) => {
    const now = Date.now();
    if (!force && now - lastLiveEmitRef.current < 55) return;
    lastLiveEmitRef.current = now;
    (window as any).__AURAPARTY_SEND_WS__?.({
      type: 'mp_live_event',
      tableId,
      event,
    });
  };

  // Canvas render + 60fps rigid-body collision loop
  useEffect(() => {
    let rafId = 0;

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

      // Blit 1024px Photorealistic Rosewood Carrom Texture
      if (boardImgRef.current && boardLoaded) {
        ctx.drawImage(boardImgRef.current, 0, 0, BOARD, BOARD);
      } else {
        ctx.fillStyle = '#5c280b';
        ctx.fillRect(0, 0, BOARD, BOARD);
        ctx.fillStyle = '#f5e7c6';
        ctx.fillRect(22, 22, BOARD - 44, BOARD - 44);
      }

      // 3D Glossy Specular Carrom Pucks
      for (const p of sim.pucks) {
        if (p.pocketed) continue;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.38)';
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

      // Aiming Guideline (either Local shooter OR Remote opponent live!)
      const activeDrag = isMyTurn ? aimDrag : remoteAim?.aimDrag || null;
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
          ctx.strokeStyle = dist > 85 ? '#ef4444' : dist > 50 ? '#f59e0b' : '#10b981';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sim.striker.x, sim.striker.y);
          ctx.lineTo(sim.striker.x + ux * (dist * 1.9), sim.striker.y + uy * (dist * 1.9));
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(sim.striker.x, sim.striker.y, 18 + dist * 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = isMyTurn ? 'rgba(250, 204, 21, 0.72)' : 'rgba(56, 189, 248, 0.72)';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Glossy Brass Crown Striker
      if (!sim.striker.pocketed) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R, 0, Math.PI * 2);
        const sGrad = ctx.createRadialGradient(sim.striker.x - 4, sim.striker.y - 4, 2, sim.striker.x, sim.striker.y, STRIKER_R);
        sGrad.addColorStop(0, '#fffbeb');
        sGrad.addColorStop(0.55, '#facc15');
        sGrad.addColorStop(1, '#92400e');
        ctx.fillStyle = sGrad;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R * 0.55, 0, Math.PI * 2);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = () => {
      if (animating !== 'none') {
        const mode = animating;
        const stillMoving = stepPhysics();
        drawBoard();
        if (!stillMoving) {
          setAnimating('none');
          if (mode === 'local') {
            const sim = simRef.current;
            onShootComplete({
              pucks: sim.pucks.map(({ vx, vy, ...rest }) => rest),
              pocketedIds: sim.pocketedNow,
              strikerFouled: sim.striker.pocketed,
            }).catch(() => {});
          }
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      } else {
        drawBoard();
      }
    };

    drawBoard();
    if (animating !== 'none') {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animating, aimDrag, remoteAim, boardLoaded, isMyTurn, onShootComplete]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 200, y: 200 };
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD,
      y: ((clientY - rect.top) / rect.height) * BOARD,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setAimDrag(pt);
    emitLive({ kind: 'carrom_aim', strikerX, aimDrag: pt }, true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimDrag || !isMyTurn) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setAimDrag(pt);
    emitLive({ kind: 'carrom_aim', strikerX, aimDrag: pt });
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
      emitLive({ kind: 'carrom_aim', strikerX, aimDrag: null }, true);
      return;
    }
    const power = Math.min(20, dist * 0.21);
    const vx = (dx / dist) * power;
    const vy = (dy / dist) * power;
    sim.striker.vx = vx;
    sim.striker.vy = vy;
    sim.striker.pocketed = false;
    sim.pocketedNow = [];
    emitLive({ kind: 'carrom_shoot', strikerX: sim.striker.x, vx, vy }, true);
    playGameFx('dice');
    setAnimating('local');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {/* Live Scoreboard */}
      <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
        {players.map((p, i) => {
          const active = i === state.turnIndex;
          return (
            <div
              key={p.id}
              style={{
                padding: '5px 10px',
                borderRadius: 999,
                background: active ? 'rgba(250,204,21,0.22)' : 'rgba(255,255,255,0.08)',
                border: active ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.14)',
                fontSize: 11,
                fontWeight: 800,
                color: active ? '#fde047' : '#e2e8f0',
              }}
            >
              {active ? '🎯 ' : ''}
              {p.name}: <strong style={{ color: '#6ee7b7' }}>{state.scores?.[i] ?? 0} pts</strong>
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
        }}
      />

      {/* Baseline Striker Slider */}
      <div style={{ width: '100%', maxWidth: 340, background: 'rgba(0,0,0,0.42)', borderRadius: 12, padding: '8px 12px', border: '1px solid rgba(245,194,66,0.35)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: isMyTurn ? '#fde047' : remoteAim ? '#38bdf8' : '#94a3b8', marginBottom: 4 }}>
          <span>
            {isMyTurn
              ? 'Slide Striker & Pull Down on Board to Shoot!'
              : remoteAim
              ? `🎯 ${remoteAim.fromName} is aiming live...`
              : animating === 'remote'
              ? '🔥 Live Shot in Progress...'
              : state.lastEvent || 'Waiting for opponent...'}
          </span>
        </div>
        <input
          type="range"
          min={104}
          max={296}
          disabled={!isMyTurn}
          value={isMyTurn ? strikerX : remoteAim?.strikerX ?? strikerX}
          onChange={(e) => {
            const val = Number(e.target.value);
            setStrikerX(val);
            emitLive({ kind: 'carrom_aim', strikerX: val, aimDrag });
          }}
          style={{ width: '100%', accentColor: '#f59e0b' }}
        />
      </div>
    </div>
  );
}
