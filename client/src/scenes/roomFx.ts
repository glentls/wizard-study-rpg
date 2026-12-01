import { useEffect, useState } from 'react';
import { wizardCanvas, type WizardFrame } from '../pixel/characters';
import type { Projection } from '../pixel/SpriteStackScene';
import { noise } from '../pixel/voxel';

/**
 * Shared bits for the sprite-stacked rooms: camera fitting, the wizard billboard frames and
 * cheap stateless canvas particles (everything is a pure function of time, so no particle state).
 */

export const ROOM_PIXEL = 2;
export const ROOM_ANGLE = 0.3;
export const ROOM_TILT = 0.7;

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pick a zoom (art pixels per voxel) that fits a room of the given size into the window. */
export function useRoomCamera(roomW: number, roomD: number, wallH: number) {
  const [size, setSize] = useState(() => ({ w: typeof window === 'undefined' ? 1024 : window.innerWidth, h: typeof window === 'undefined' ? 768 : window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const artW = size.w / ROOM_PIXEL;
  const artH = size.h / ROOM_PIXEL;
  const c = Math.cos(ROOM_ANGLE);
  const s = Math.sin(ROOM_ANGLE);
  const spanW = roomW * c + roomD * s + 8;
  const spanH = (roomW * s + roomD * c) * ROOM_TILT + wallH + 24;
  const raw = Math.min(artW / spanW, artH / spanH);
  const zoom = Math.max(1, Math.min(6, Math.floor(raw * 4) / 4));
  // Push the floor down so the walls (which rise above the floor centre) stay on screen.
  const offsetY = Math.round((wallH * zoom) / 2.4 + 6);
  return { zoom, offsetY, pixelSize: ROOM_PIXEL };
}

/** A slow tick (ms period) for sprite frame swaps; stops under reduced motion. */
export function useTick(ms: number) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const id = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return tick;
}

const wizCache = new Map<string, HTMLCanvasElement>();
export function wizardFrame(frame: WizardFrame, facing: 1 | -1): HTMLCanvasElement {
  const k = frame + facing;
  let c = wizCache.get(k);
  if (!c) wizCache.set(k, (c = wizardCanvas(frame, facing)));
  return c;
}

// ------------------------------------------------------------------ drawing

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, size = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), size, size);
}

/** Soft additive glow (reads as chunky light at the room's low resolution). */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (r <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** A flickering pixel flame with its base at (x, y). */
export function flame(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number, zoom: number, light = 1) {
  const s = Math.max(1, Math.round(zoom));
  const f = noise(Math.floor(t * 9), seed, 0, 3);
  const jx = f < 0.2 ? -1 : f > 0.85 ? 1 : 0;
  const tall = f < 0.5 ? 3 : 2;
  glow(ctx, x, y - s * 2, 10 * zoom * light * (0.85 + f * 0.3), 'rgba(255, 190, 90, 0.55)', 0.8);
  ctx.fillStyle = '#ff8a3d';
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - s * tall), s, s * tall);
  ctx.fillStyle = '#fff1a8';
  ctx.fillRect(Math.round(x - s / 2 + jx * Math.max(0, s - 1)), Math.round(y - s * (tall - 1)), s, s);
  if (tall === 3) dot(ctx, x - s / 2 + jx * s, y - s * 4, '#ffcf6b', s);
}

/** Dust motes drifting through a screen rectangle. */
export function motes(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, t: number, n: number, color: string, seed = 1) {
  for (let i = 0; i < n; i++) {
    const sp = 0.02 + noise(i, 0, 0, seed) * 0.04;
    const px = x0 + ((noise(i, 1, 0, seed) * w + Math.sin(t * 0.7 + i) * 4) % w);
    const py = y0 + h - (((noise(i, 2, 0, seed) + t * sp) % 1) * h);
    const a = 0.25 + 0.6 * Math.abs(Math.sin(t * 1.3 + i * 2.1));
    ctx.globalAlpha = a;
    dot(ctx, px, py, color);
  }
  ctx.globalAlpha = 1;
}

/** Night background: deep gradient + a few twinkling stars (seen through windows). */
export function nightBackground(top: string, bottom: string) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(noise(i, 7, 0, 2) * w);
      const y = Math.floor(noise(i, 8, 0, 2) * h * 0.7);
      const tw = Math.sin(t * (1 + noise(i, 9, 0, 2) * 2) + i) > 0.6;
      dot(ctx, x, y, tw ? '#fff8e7' : '#7d72b8');
    }
  };
}

/** Dotted ring on the ground plane at height z, rotating with time. */
export function ring(p: Projection, ctx: CanvasRenderingContext2D, cx: number, cy: number, z: number, r: number, spin: number, color: string, dash = 0) {
  const n = Math.max(24, Math.round(r * 5));
  ctx.fillStyle = color;
  const s = Math.max(1, Math.round(p.zoom * 0.75));
  for (let i = 0; i < n; i++) {
    if (dash && Math.floor(i / dash) % 2) continue;
    const a = (i / n) * Math.PI * 2 + spin;
    const q = p.project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z);
    ctx.fillRect(q.x, q.y, s, s);
  }
}

/** A polygon of points joined by pixel lines on the ground plane (runes, stars). */
export function runeLines(p: Projection, ctx: CanvasRenderingContext2D, cx: number, cy: number, z: number, r: number, spin: number, points: number, step: number, color: string) {
  ctx.fillStyle = color;
  const s = Math.max(1, Math.round(p.zoom * 0.6));
  const pt = (k: number) => {
    const a = (k / points) * Math.PI * 2 + spin;
    return p.project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z);
  };
  for (let k = 0; k < points; k++) {
    const a = pt(k);
    const b = pt(k + step);
    const len = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let i = 0; i <= len; i += s) {
      const f = len ? i / len : 0;
      ctx.fillRect(Math.round(a.x + (b.x - a.x) * f), Math.round(a.y + (b.y - a.y) * f), s, s);
    }
  }
}
