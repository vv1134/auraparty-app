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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(100, Math.floor(rect.width * dpr));
      canvas.height = Math.max(100, Math.floor(rect.height * dpr));
    };
    resize();

    const palette = !dark
      ? ['#2563eb', '#d99b18', '#0ea5e9', '#10b981']
      : variant === 'gold'
      ? ['#fde047', '#f59e0b', '#fbbf24', '#fffbeb']
      : variant === 'room'
      ? ['#facc15', '#34d399', '#38bdf8', '#c084fc']
      : ['#60a5fa', '#f5c242', '#38bdf8', '#34d399'];

    const particles = Array.from({ length: density }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0004,
      vy: -(0.0003 + Math.random() * 0.0007),
      r: 1.0 + Math.random() * 2.2,
      alpha: (dark ? 0.25 : 0.12) + Math.random() * (dark ? 0.6 : 0.24),
      phase: Math.random() * Math.PI * 2,
      color: palette[idx % palette.length],
    }));

    let t = 0;
    const tick = () => {
      t += 0.016;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const gx = w * (0.5 + Math.sin(t * 0.35) * 0.25);
      const gy = h * 0.2;
      const rad = ctx.createRadialGradient(gx, gy, 4, gx, gy, Math.max(w, h) * 0.6);
      rad.addColorStop(
        0,
        !dark
          ? 'rgba(37, 99, 235, 0.06)'
          : variant === 'gold'
          ? 'rgba(245, 194, 66, 0.14)'
          : variant === 'room'
          ? 'rgba(56, 189, 248, 0.14)'
          : 'rgba(37, 99, 235, 0.14)'
      );
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      for (const p of particles) {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = p.y + p.vy;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
        const twinkle = 0.55 + 0.45 * Math.sin(t * 2.4 + p.phase);
        const alpha = p.alpha * twinkle;
        const cx = p.x * w;
        const cy = p.y * h;
        const coreR = p.r * dpr;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.25;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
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
