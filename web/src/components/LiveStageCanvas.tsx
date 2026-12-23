import { useEffect, useRef, useState } from 'react';
import { isEffectsEnabled } from '../utils/soundFx';
import { getAppTheme, isDarkAppTheme } from '../utils/appTheme';

interface LiveStageCanvasProps {
  variant?: 'cosmic' | 'gold' | 'room';
  density?: number;
}

export function LiveStageCanvas({ variant = 'cosmic', density = 34 }: LiveStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dark, setDark] = useState(() => (variant === 'room' ? true : isDarkAppTheme(getAppTheme())));

  useEffect(() => {
    if (variant === 'room') {
      setDark(true);
      return;
    }
    const onThemeChange = () => setDark(isDarkAppTheme(getAppTheme()));
    window.addEventListener('auraparty_theme_change', onThemeChange);
    return () => window.removeEventListener('auraparty_theme_change', onThemeChange);
  }, [variant]);

  useEffect(() => {
    if (!isEffectsEnabled()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16) return false;
      const targetW = Math.floor(rect.width * dpr);
      const targetH = Math.floor(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return true;
    };
    syncSize();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncSize();
          })
        : null;
    ro?.observe(canvas);

    const isAmbientTab = variant === 'cosmic';
    const palette = !dark
      ? ['#2563eb', '#d99b18', '#0ea5e9', '#10b981']
      : isAmbientTab
      ? ['#93c5fd', '#7dd3fc', '#cbd5e1', '#60a5fa']
      : variant === 'gold'
      ? ['#fde047', '#f59e0b', '#fbbf24', '#fffbeb']
      : ['#facc15', '#34d399', '#38bdf8', '#c084fc'];

    const particles = Array.from({ length: density }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00028,
      vy: -(0.0002 + Math.random() * 0.00045),
      r: isAmbientTab ? 0.55 + Math.random() * 0.75 : 0.9 + Math.random() * 1.4,
      alpha: isAmbientTab
        ? (dark ? 0.1 : 0.06) + Math.random() * (dark ? 0.2 : 0.14)
        : (dark ? 0.2 : 0.1) + Math.random() * (dark ? 0.42 : 0.2),
      phase: Math.random() * Math.PI * 2,
      color: palette[idx % palette.length],
    }));

    let t = 0;
    const tick = () => {
      t += 0.016;
      if (!syncSize()) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!isAmbientTab) {
        const gx = w * (0.5 + Math.sin(t * 0.35) * 0.22);
        const gy = h * 0.2;
        const rad = ctx.createRadialGradient(gx, gy, 4, gx, gy, Math.max(w, h) * 0.58);
        rad.addColorStop(
          0,
          !dark
            ? 'rgba(37, 99, 235, 0.05)'
            : variant === 'gold'
            ? 'rgba(245, 194, 66, 0.11)'
            : 'rgba(56, 189, 248, 0.11)'
        );
        rad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);
      }

      for (const p of particles) {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = p.y + p.vy;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
        const twinkle = 0.58 + 0.42 * Math.sin(t * 2.1 + p.phase);
        const alpha = p.alpha * twinkle;
        const cx = p.x * w;
        const cy = p.y * h;
        const coreR = p.r * dpr;
        ctx.fillStyle = p.color;
        if (!isAmbientTab) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.beginPath();
          ctx.arc(cx, cy, coreR * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', syncSize);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', syncSize);
    };
  }, [dark, density, variant]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}
