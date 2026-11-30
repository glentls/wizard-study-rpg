import type { CSSProperties, ReactElement } from 'react';
import { P } from '../pixel/palette';
import './hourglass.css';

/** Half-width of the glass interior per row (rows 2..22); row 12 is the neck. */
const HW = [5, 5, 5, 5, 4, 4, 3, 2, 1, 0, 0, 0, 1, 2, 3, 4, 4, 5, 5, 5, 5];
const TOP = 2;
const NECK = 12;
const BOTTOM = 22;
const CX = 7;
const W = 15;
const H = 25;
const CAPACITY = HW.slice(0, NECK - TOP).reduce((a, h) => a + h * 2 + 1, 0);

/** Fill `cells` sand pixels into rows [from..to] walking in `dir`, each row filled from its centre. */
function sandRows(cells: number, rows: number[]): { y: number; x: number; w: number }[] {
  const out: { y: number; x: number; w: number }[] = [];
  let left = cells;
  for (const y of rows) {
    if (left <= 0) break;
    const full = HW[y - TOP]! * 2 + 1;
    let w = Math.min(full, left);
    if (w < full && w % 2 === 0) w = Math.max(1, w - 1);
    out.push({ y, x: CX - (w - 1) / 2, w });
    left -= w;
  }
  return out;
}

/**
 * The laboratory hourglass, as crisp pixel art (15 x 25 art pixels, `scale` screen px each).
 * `progress` is the fraction of sand that has fallen (0 = all on top, 1 = all at the bottom).
 * When `flipping` is set the glass turns 180 degrees in chunky steps. It flips a full-bottom
 * glass, which looks identical to a full-top one, so the switch to running is seamless.
 */
export function Hourglass({
  progress,
  running,
  flipping,
  done,
  scale = 6,
  className = '',
  style,
}: {
  progress: number;
  running: boolean;
  flipping: boolean;
  done: boolean;
  scale?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const p = flipping ? 1 : Math.min(1, Math.max(0, progress));
  const bottomCells = Math.round(p * CAPACITY);
  const topCells = CAPACITY - bottomCells;
  const topRows = sandRows(topCells, range(NECK - 1, TOP));
  const bottomRows = sandRows(bottomCells, range(BOTTOM, NECK + 1));
  const sandTop = bottomRows.length ? bottomRows[bottomRows.length - 1]!.y : BOTTOM + 1;
  const streaming = running && !flipping && p < 1 && topCells > 0;

  const px: ReactElement[] = [];
  const r = (x: number, y: number, w: number, h: number, fill: string, key: string, cls?: string) =>
    px.push(<rect key={key} x={x} y={y} width={w} height={h} fill={fill} className={cls} />);

  // Glass interior tint and outline.
  for (let y = TOP; y <= BOTTOM; y++) {
    const hw = HW[y - TOP]!;
    r(CX - hw, y, hw * 2 + 1, 1, 'rgba(190, 225, 255, 0.16)', `g${y}`);
    r(CX - hw - 1, y, 1, 1, 'rgba(220, 240, 255, 0.7)', `ol${y}`);
    r(CX + hw + 1, y, 1, 1, 'rgba(220, 240, 255, 0.45)', `or${y}`);
  }
  topRows.forEach((s, i) => r(s.x, s.y, s.w, 1, i === topRows.length - 1 ? P.goldLight : '#f0b545', `t${s.y}`));
  bottomRows.forEach((s, i) => r(s.x, s.y, s.w, 1, i === bottomRows.length - 1 ? P.goldLight : '#e8a93a', `b${s.y}`));
  if (streaming) for (let y = NECK; y < sandTop; y++) r(CX, y, 1, 1, '#ffd36b', `s${y}`, `hg__stream hg__stream--${y % 3}`);
  // Glint on the glass.
  r(CX - 4, TOP + 1, 1, 3, 'rgba(255,255,255,0.75)', 'gl1');
  r(CX - 3, TOP + 4, 1, 1, 'rgba(255,255,255,0.5)', 'gl2');
  // Frame: caps, posts, gold studs.
  for (const y of [0, H - 2]) {
    r(0, y, W, 2, P.wood, `cap${y}`);
    r(0, y, W, 1, P.woodLight, `caph${y}`);
    r(0, y + 1, 1, 1, P.woodDark, `capl${y}`);
    r(W - 1, y + 1, 1, 1, P.woodDark, `capr${y}`);
    r(1, y, 1, 1, P.gold, `stl${y}`);
    r(W - 2, y, 1, 1, P.gold, `str${y}`);
  }
  r(1, 2, 1, H - 4, P.woodDark, 'postl');
  r(W - 2, 2, 1, H - 4, P.woodDark, 'postr');
  r(1, NECK, 1, 1, P.woodLight, 'knl');
  r(W - 2, NECK, 1, 1, P.woodLight, 'knr');

  return (
    <span
      className={`hg${flipping ? ' hg--flip' : ''}${done ? ' hg--done' : ''}${streaming ? ' hg--running' : ''} ${className}`}
      style={{ width: W * scale, height: H * scale, ...style }}
      aria-hidden="true"
    >
      <svg className="hg__svg" viewBox={`0 0 ${W} ${H}`} width={W * scale} height={H * scale} shapeRendering="crispEdges">
        {px}
      </svg>
    </span>
  );
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  const step = from <= to ? 1 : -1;
  for (let i = from; step > 0 ? i <= to : i >= to; i += step) out.push(i);
  return out;
}
