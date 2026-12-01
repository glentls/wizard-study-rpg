import { useEffect, useRef } from 'react';
import { P } from '../pixel/palette';
import './transition.css';

/**
 * Clean iris wipe between scenes: a solid night-coloured circle closes on the clicked origin
 * (with a thin gold rim), then opens again on the new scene from the screen centre.
 *   phase "out": the hole shrinks to nothing around the origin.
 *   phase "in":  the hole grows from the centre until the screen is clear.
 * Under prefers-reduced-motion nothing animates (the stage just fades).
 */
export function PixelTransition({ phase, origin, ms }: { phase: 'idle' | 'out' | 'in'; direction: 'in' | 'out'; origin: { x: number; y: number }; ms: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || phase === 'idle') return;
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (canvas.width !== Math.round(W * dpr)) canvas.width = Math.round(W * dpr);
    if (canvas.height !== Math.round(H * dpr)) canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ox = phase === 'out' ? (origin.x / 100) * W : W / 2;
    const oy = phase === 'out' ? (origin.y / 100) * H : H / 2;
    const far = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)) + 8;
    const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const open = phase === 'out' ? 1 - ease(k) : ease(k);
      const r = open * far;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = P.night;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      if (r > 0.5) ctx.arc(ox, oy, r, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      if (r > 0.5 && open < 1) {
        ctx.strokeStyle = P.gold;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (k < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase, origin.x, origin.y, ms]);

  // Clear once idle so the last frame never lingers.
  useEffect(() => {
    if (phase !== 'idle') return;
    const c = ref.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }, [phase]);

  return <canvas ref={ref} className={`px-transition${phase === 'idle' ? '' : ' px-transition--on'}`} aria-hidden="true" />;
}
