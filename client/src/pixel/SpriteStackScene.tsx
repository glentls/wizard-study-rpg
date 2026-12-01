import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { VoxelModel } from './voxel';
import { playHover } from '../game/sound';

/**
 * Sprite-stacking renderer: a canvas that draws voxel models as stacks of 2D slices, so the
 * scene looks 3D (and can be spun around by dragging) while everything stays pixel art.
 *
 * The world is a flat plane in voxel units. The canvas renders at low resolution
 * (screen / pixelSize) and is upscaled with nearest-neighbour, which keeps pixels chunky and crisp.
 *
 * Interactive objects get a real <button> label floating above them, so they work with keyboard,
 * screen readers and touch, and the button element is what gets passed to onActivate (handy as a
 * zoom origin for scene transitions).
 */
export interface StackObject {
  id: string;
  /** Sprite-stacked 3D model. */
  model?: VoxelModel;
  /** Flat sprite that always faces the camera (characters, signs, particles). Drawn with its feet at (x, y). */
  billboard?: HTMLCanvasElement;
  x: number;
  y: number;
  /** Height above the ground plane, in voxels. */
  z?: number;
  /** The model's own rotation in radians. */
  rot?: number;
  /** Self-rotation speed in rad/s (crystals, portals). */
  spin?: number;
  /** Floating bob amplitude in voxels. */
  bob?: number;
  /** Draw before everything else, never depth-sorted (terrain / island base). */
  ground?: boolean;
  /** Text for the floating button label. Objects with onActivate are interactive. */
  label?: string;
  /** Accessible name if different from the label. */
  ariaLabel?: string;
  onActivate?: (el: Element) => void;
  /** Still clickable (to explain why), but styled as locked. */
  disabled?: boolean;
  /** Override hit-test radius (voxels). */
  hitRadius?: number;
  /** Extra height (voxels) above the object's origin for the floating label. */
  labelHeight?: number;
}

export interface Projection {
  /** World -> low-res canvas pixel. depth grows towards the viewer. */
  project: (x: number, y: number, z?: number) => { x: number; y: number; depth: number };
  angle: number;
  tilt: number;
  zoom: number;
  width: number;
  height: number;
  /** Seconds since mount. */
  t: number;
}

export interface SpriteStackSceneProps {
  objects: StackObject[];
  /** Screen pixels per art pixel. */
  pixelSize?: number;
  /** World units -> art pixels. Integers look crispest. */
  zoom?: number;
  /** Vertical squash of the ground plane (1 = straight top-down, lower = more side-on). */
  tilt?: number;
  initialAngle?: number;
  /** Let the player drag (or use arrow keys / Q E) to spin the camera. */
  rotatable?: boolean;
  /** Idle camera spin in rad/s (stops while dragging and with reduced motion). */
  autoRotate?: number;
  /** World point at the centre of the screen. */
  center?: { x: number; y: number };
  /** Shift the view (in art pixels) e.g. to leave room for a HUD. */
  offsetY?: number;
  /** Screen px at the top that labels must stay below (e.g. the HUD height). */
  labelSafeTop?: number;
  interactive?: boolean;
  background?: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
  underlay?: (ctx: CanvasRenderingContext2D, p: Projection) => void;
  overlay?: (ctx: CanvasRenderingContext2D, p: Projection) => void;
  renderLabel?: (o: StackObject, hovered: boolean) => ReactNode;
  onHoverChange?: (id: string | null) => void;
  className?: string;
  ariaLabel?: string;
  children?: ReactNode;
  /**
   * Ease zoom and center changes instead of snapping (rate per second, e.g. 3).
   * 0 / undefined keeps the old instant behaviour.
   */
  cameraEase?: number;
  /** Called every frame before drawing; may mutate objects (x, y, z, billboard...) for cheap animation. */
  tick?: (t: number, dt: number) => void;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function SpriteStackScene({
  objects,
  pixelSize = 3,
  zoom = 1,
  tilt = 0.72,
  initialAngle = 0,
  rotatable = true,
  autoRotate = 0,
  center = { x: 0, y: 0 },
  offsetY = 0,
  labelSafeTop = 0,
  interactive = true,
  background,
  underlay,
  overlay,
  renderLabel,
  onHoverChange,
  className = '',
  ariaLabel,
  children,
  cameraEase = 0,
  tick,
}: SpriteStackSceneProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const [hovered, setHovered] = useState<string | null>(null);

  // Everything the frame loop reads lives in one ref, so props can change without restarting it.
  const live = useRef({
    objects,
    pixelSize,
    zoom,
    tilt,
    center,
    offsetY,
    labelSafeTop,
    autoRotate,
    background,
    underlay,
    overlay,
    interactive,
    angle: initialAngle,
    hovered: null as string | null,
    drag: null as null | { x: number; startAngle: number; moved: boolean },
    proj: null as Projection | null,
    cameraEase,
    tick,
    view: { zoom, cx: center.x, cy: center.y, offsetY },
  });
  Object.assign(live.current, { objects, pixelSize, zoom, tilt, center, offsetY, labelSafeTop, autoRotate, background, underlay, overlay, interactive, cameraEase, tick });

  const setHover = (id: string | null) => {
    if (live.current.hovered === id) return;
    live.current.hovered = id;
    setHovered(id);
    onHoverChange?.(id);
    if (id) playHover();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = reducedMotion();
    let raf = 0;
    const t0 = performance.now();
    let last = t0;

    const resize = () => {
      const s = live.current.pixelSize;
      canvas.width = Math.max(1, Math.ceil(wrap.clientWidth / s));
      canvas.height = Math.max(1, Math.ceil(wrap.clientHeight / s));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const frame = (now: number) => {
      const L = live.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      if (!L.drag && L.autoRotate && !still) L.angle += L.autoRotate * dt;
      L.tick?.(t, dt);
      // Camera easing: the view chases the target zoom / center (instant with reduced motion).
      const V = L.view;
      const k = L.cameraEase && !still ? 1 - Math.exp(-L.cameraEase * dt) : 1;
      V.zoom += (L.zoom - V.zoom) * k;
      V.cx += (L.center.x - V.cx) * k;
      V.cy += (L.center.y - V.cy) * k;
      V.offsetY += (L.offsetY - V.offsetY) * k;
      if (Math.abs(V.zoom - L.zoom) < 0.002) V.zoom = L.zoom;

      const W = canvas.width;
      const H = canvas.height;
      const { tilt: T, angle: A } = L;
      const Z = V.zoom;
      const cos = Math.cos(A);
      const sin = Math.sin(A);
      const cx = W / 2;
      const cy = H / 2 + V.offsetY;
      const project = (x: number, y: number, z = 0) => {
        const dx = x - V.cx;
        const dy = y - V.cy;
        const rx = dx * cos - dy * sin;
        const ry = dx * sin + dy * cos;
        return { x: cx + rx * Z, y: cy + ry * Z * T - z * Z, depth: ry };
      };
      const proj: Projection = { project, angle: A, tilt: T, zoom: Z, width: W, height: H, t };
      L.proj = proj;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, W, H);
      L.background?.(ctx, W, H, t);
      L.underlay?.(ctx, proj);

      const placed = L.objects.map((o) => {
        const bob = o.bob && !still ? Math.sin(t * 1.6 + o.x * 0.13 + o.y * 0.07) * o.bob : 0;
        const lift = o.id === L.hovered && o.onActivate ? 2 : 0;
        const p = project(o.x, o.y, (o.z ?? 0) + bob + lift);
        return { o, p };
      });
      placed.sort((a, b) => (a.o.ground === b.o.ground ? a.p.depth - b.p.depth : a.o.ground ? -1 : 1));

      for (const { o, p } of placed) {
        const hot = o.id === L.hovered && !!o.onActivate;
        if (hot && 'filter' in ctx) ctx.filter = o.disabled ? 'brightness(1.1)' : 'brightness(1.25) saturate(1.1)';
        if (o.model) {
          const layers = o.model.layers();
          const rot = A + (o.rot ?? 0) + (o.spin && !still ? o.spin * t : 0);
          const hw = o.model.w / 2;
          const hd = o.model.d / 2;
          const reps = Math.max(1, Math.ceil(Z));
          for (let i = 0; i < layers.length; i++) {
            const layer = layers[i]!;
            for (let k = 0; k < reps; k++) {
              ctx.setTransform(1, 0, 0, 1, p.x, p.y - i * Z - k);
              ctx.scale(Z, Z * T);
              ctx.rotate(rot);
              ctx.drawImage(layer, -hw, -hd);
            }
          }
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else if (o.billboard) {
          const b = o.billboard;
          ctx.drawImage(b, p.x - (b.width * Z) / 2, p.y - b.height * Z, b.width * Z, b.height * Z);
        }
        if (hot && 'filter' in ctx) ctx.filter = 'none';

        // Keep the floating label glued above the object.
        const el = labelRefs.current.get(o.id);
        if (el) {
          const top = p.y - (o.labelHeight ?? extentUp(o)) * Z;
          const off = p.x < -8 || p.x > W + 8 || p.y < 0 || top > H + 8;
          el.style.visibility = off ? 'hidden' : '';
          // Tall objects near the top edge: pin the label just below the safe area instead of losing it.
          const topPx = Math.max(top * L.pixelSize, L.labelSafeTop + el.offsetHeight);
          el.style.transform = `translate(${p.x * L.pixelSize}px, ${topPx}px) translate(-50%, -100%)`;
        }
      }

      L.overlay?.(ctx, proj);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ---------------------------------------------------------------- input
  const toArt = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const s = live.current.pixelSize;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };

  const pick = (ax: number, ay: number): StackObject | null => {
    const L = live.current;
    const proj = L.proj;
    if (!proj || !L.interactive) return null;
    let best: { o: StackObject; depth: number } | null = null;
    for (const o of L.objects) {
      if (!o.onActivate) continue;
      const p = proj.project(o.x, o.y, o.z ?? 0);
      const r = (o.hitRadius ?? footprint(o)) * proj.zoom;
      const up = (o.labelHeight ?? extentUp(o)) * proj.zoom;
      if (ax < p.x - r || ax > p.x + r || ay > p.y + r * proj.tilt || ay < p.y - up) continue;
      if (!best || p.depth > best.depth) best = { o, depth: p.depth };
    }
    return best?.o ?? null;
  };

  const activate = (o: StackObject) => {
    const el = labelRefs.current.get(o.id) ?? canvasRef.current;
    if (el) o.onActivate?.(el);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!rotatable) return;
    live.current.drag = { x: e.clientX, startAngle: live.current.angle, moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const L = live.current;
    if (L.drag) {
      const dx = e.clientX - L.drag.x;
      if (Math.abs(dx) > 5) L.drag.moved = true;
      if (L.drag.moved) {
        L.angle = L.drag.startAngle + dx * 0.008;
        return;
      }
    }
    const a = toArt(e);
    setHover(pick(a.x, a.y)?.id ?? null);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const L = live.current;
    const dragged = L.drag?.moved;
    L.drag = null;
    if (dragged) return;
    const a = toArt(e);
    const o = pick(a.x, a.y);
    if (o) activate(o);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!rotatable) return;
    if (e.key === 'ArrowLeft' || e.key === 'q' || e.key === 'Q') live.current.angle -= 0.15;
    else if (e.key === 'ArrowRight' || e.key === 'e' || e.key === 'E') live.current.angle += 0.15;
  };

  const interactiveObjects = useMemo(() => objects.filter((o) => o.onActivate && o.label), [objects]);

  return (
    <div
      ref={wrapRef}
      className={`ss-scene${rotatable ? ' ss-scene--rotatable' : ''}${hovered ? ' ss-scene--hot' : ''} ${className}`}
      onKeyDown={onKeyDown}
    >
      <canvas
        ref={canvasRef}
        className="ss-canvas"
        role="img"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          if (!live.current.drag) setHover(null);
        }}
      />
      {interactive && (
        <div className="ss-labels">
          {interactiveObjects.map((o) => (
            <button
              key={o.id}
              type="button"
              ref={(el) => {
                if (el) labelRefs.current.set(o.id, el);
                else labelRefs.current.delete(o.id);
              }}
              className={`ss-label${hovered === o.id ? ' ss-label--hot' : ''}${o.disabled ? ' ss-label--locked' : ''}`}
              aria-label={o.ariaLabel ?? o.label}
              aria-disabled={o.disabled || undefined}
              onPointerEnter={() => setHover(o.id)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(o.id)}
              onBlur={() => setHover(null)}
              onClick={() => activate(o)}
            >
              {renderLabel ? renderLabel(o, hovered === o.id) : o.label}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

function footprint(o: StackObject) {
  if (o.model) return Math.max(o.model.w, o.model.d) * 0.55;
  if (o.billboard) return o.billboard.width / 2;
  return 6;
}

function extentUp(o: StackObject) {
  if (o.model) return o.model.h + Math.max(o.model.w, o.model.d) * 0.3;
  if (o.billboard) return o.billboard.height;
  return 8;
}
