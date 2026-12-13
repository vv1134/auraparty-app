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
const POCKETS = [
  { x: 30, y: 30 },
  { x: 370, y: 30 },
  { x: 30, y: 370 },
  { x: 370, y: 370 },
];
const POCKET_R = 19;
const PUCK_R = 10.5;
const STRIKER_R = 14.5;
const BASE_Y = 340;

export function CarromGame({ players, currentUserId, state, disabled, onShootComplete }: CarromGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strikerX, setStrikerX] = useState(200);
  const [animating, setAnimating] = useState(false);
  const [aimDrag, setAimDrag] = useState<{ x: number; y: number } | null>(null);

  const mySeat = players.findIndex((p) => p.id === currentUserId);
  const isMyTurn = !disabled && !animating && mySeat >= 0 && mySeat === state.turnIndex;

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

  useEffect(() => {
    if (!animating) {
      simRef.current = {
        pucks: (state.pucks || []).map((p) => ({ ...p, vx: 0, vy: 0 })),
        striker: { x: strikerX, y: BASE_Y, vx: 0, vy: 0, pocketed: false },
        pocketedNow: [],
      };
    }
  }, [state.pucks, state.shotCount, animating, strikerX]);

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

      // 2 substeps per frame for tight billiard/carrom collisions without tunneling
      for (let sub = 0; sub < 2; sub++) {
        for (const b of bodies) {
          if (b.pocketed) continue;
          b.x += b.vx * 0.5;
          b.y += b.vy * 0.5;

          // Wall bounce within wooden rim [20..380]
          const minC = 20 + b.r;
          const maxC = BOARD - 20 - b.r;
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

          // Pocket check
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

        // Elastic circle-circle collision solver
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

      // Surface friction damping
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

      // Sync back to simRef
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

      // Mahogany Wooden Frame
      const woodGrad = ctx.createLinearGradient(0, 0, BOARD, BOARD);
      woodGrad.addColorStop(0, '#5c280b');
      woodGrad.addColorStop(0.5, '#3b1704');
      woodGrad.addColorStop(1, '#5c280b');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(0, 0, BOARD, BOARD);

      // Gold outer bevel + 4 Brass Corner Rivets
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(4, 4, BOARD - 8, BOARD - 8);
      for (const [rx, ry] of [[10, 10], [BOARD - 10, 10], [10, BOARD - 10], [BOARD - 10, BOARD - 10]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
      }

      // Playing Surface (Warm Royal Ivory-Cedar Board)
      const feltGrad = ctx.createRadialGradient(200, 200, 20, 200, 200, 250);
      feltGrad.addColorStop(0, '#fff9eb');
      feltGrad.addColorStop(1, '#e8d0a3');
      ctx.fillStyle = feltGrad;
      ctx.fillRect(18, 18, BOARD - 36, BOARD - 36);

      // Ornate 8-Petal Royal Rose Mandala Centerpiece
      ctx.save();
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(200, 200, 52, 0, Math.PI * 2);
      ctx.stroke();
      for (let petal = 0; petal < 8; petal++) {
        const ang = (petal * Math.PI) / 4;
        ctx.beginPath();
        ctx.ellipse(200 + Math.cos(ang) * 34, 200 + Math.sin(ang) * 34, 15, 7, ang, 0, Math.PI * 2);
        ctx.fillStyle = petal % 2 === 0 ? 'rgba(220, 38, 38, 0.14)' : 'rgba(217, 119, 6, 0.14)';
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(200, 200, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.28)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 4 Diagonal Foul Lines & Arrows
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.lineWidth = 1.2;
      for (const [sx, sy, ex, ey] of [
        [68, 68, 145, 145],
        [332, 68, 255, 145],
        [68, 332, 145, 255],
        [332, 332, 255, 255],
      ]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }

      // Baselines
      for (const yPos of [BASE_Y, 60]) {
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(76, yPos - 10);
        ctx.lineTo(324, yPos - 10);
        ctx.moveTo(76, yPos + 10);
        ctx.lineTo(324, yPos + 10);
        ctx.stroke();
        for (const cx of [76, 324]) {
          ctx.beginPath();
          ctx.arc(cx, yPos, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#dc2626';
          ctx.fill();
          ctx.stroke();
        }
      }

      // 4 Deep Corner Pockets
      for (const pk of POCKETS) {
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, POCKET_R + 2, 0, Math.PI * 2);
        ctx.fillStyle = '#d97706';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, POCKET_R - 1, 0, Math.PI * 2);
        ctx.fillStyle = '#090d16';
        ctx.fill();
      }

      // 3D Glossy Specular Carrom Pucks
      for (const p of sim.pucks) {
        if (p.pocketed) continue;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PUCK_R, 0, Math.PI * 2);
        const pGrad = ctx.createRadialGradient(p.x - 3, p.y - 3, 1.5, p.x, p.y, PUCK_R);
        if (p.color === 'queen') {
          pGrad.addColorStop(0, '#f87171');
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

        // Inner concentric lathe grooves
        ctx.beginPath();
        ctx.arc(p.x, p.y, PUCK_R * 0.56, 0, Math.PI * 2);
        ctx.strokeStyle = p.color === 'black' ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Aiming Guideline when dragging
      if (aimDrag && isMyTurn) {
        const dx = sim.striker.x - aimDrag.x;
        const dy = sim.striker.y - aimDrag.y;
        const dist = Math.min(115, Math.hypot(dx, dy));
        if (dist > 8) {
          const ux = dx / Math.hypot(dx, dy);
          const uy = dy / Math.hypot(dx, dy);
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
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Striker
      if (!sim.striker.pocketed) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sim.striker.x, sim.striker.y, STRIKER_R, 0, Math.PI * 2);
        const sGrad = ctx.createRadialGradient(sim.striker.x - 3, sim.striker.y - 3, 2, sim.striker.x, sim.striker.y, STRIKER_R);
        sGrad.addColorStop(0, '#fef08a');
        sGrad.addColorStop(0.65, '#eab308');
        sGrad.addColorStop(1, '#92400e');
        ctx.fillStyle = sGrad;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = () => {
      if (animating) {
        const stillMoving = stepPhysics();
        drawBoard();
        if (!stillMoving) {
          setAnimating(false);
          const sim = simRef.current;
          onShootComplete({
            pucks: sim.pucks.map(({ vx, vy, ...rest }) => rest),
            pocketedIds: sim.pocketedNow,
            strikerFouled: sim.striker.pocketed,
          }).catch(() => {});
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      } else {
        drawBoard();
      }
    };

    drawBoard();
    if (animating) {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animating, aimDrag, isMyTurn, onShootComplete]);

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
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!aimDrag || !isMyTurn) return;
    setAimDrag(toCanvasCoords(e.clientX, e.clientY));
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

    if (dist < 10) return;
    const power = Math.min(20, dist * 0.21);
    sim.striker.vx = (dx / dist) * power;
    sim.striker.vy = (dy / dist) * power;
    sim.striker.pocketed = false;
    sim.pocketedNow = [];
    playGameFx('dice');
    setAnimating(true);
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
                borderRadius: 12,
                background: active ? 'rgba(250,204,21,0.2)' : 'rgba(255,255,255,0.08)',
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

      {/* Interactive Physics Canvas */}
      <canvas
        ref={canvasRef}
        width={BOARD}
        height={BOARD}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          width: '100%',
          maxWidth: 330,
          aspectRatio: '1 / 1',
          borderRadius: 14,
          touchAction: 'none',
          cursor: isMyTurn ? 'crosshair' : 'default',
          boxShadow: '0 10px 28px rgba(0,0,0,0.65)',
        }}
      />

      {/* Baseline Striker Slider */}
      <div style={{ width: '100%', maxWidth: 330, background: 'rgba(0,0,0,0.38)', borderRadius: 12, padding: '8px 12px', border: '1px solid rgba(245,194,66,0.35)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: isMyTurn ? '#fde047' : '#94a3b8', marginBottom: 4 }}>
          <span>{isMyTurn ? 'Slide Striker & Pull Down on Board to Shoot!' : state.lastEvent || 'Waiting for opponent...'}</span>
        </div>
        <input
          type="range"
          min={78}
          max={322}
          disabled={!isMyTurn}
          value={strikerX}
          onChange={(e) => setStrikerX(Number(e.target.value))}
          style={{ width: '100%', accentColor: '#f59e0b' }}
        />
      </div>
    </div>
  );
}
