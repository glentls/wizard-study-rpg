import type { CSSProperties } from 'react';

/**
 * One-shot spell animations in the dungeon. Each cast becomes an Fx that lives for FX_MS[kind]
 * and is drawn in scene coordinates. All motion is CSS (see `.fx-*` in styles.css), so the art
 * pass can restyle or replace any effect without touching the scene logic.
 */

export interface Point {
  x: number;
  y: number;
}

export type FxKind = 'fire-ember' | 'fire-lash' | 'fire-phoenix' | 'water-bubble' | 'water-mist' | 'water-tide' | 'poof' | 'coins';

export interface Fx {
  id: number;
  kind: FxKind;
  from: Point;
  to: Point[];
  label?: string;
}

/** How long each effect stays on screen. */
export const FX_MS: Record<FxKind, number> = {
  'fire-ember': 650,
  'fire-lash': 1500,
  'fire-phoenix': 1200,
  'water-bubble': 800,
  'water-mist': 1600,
  'water-tide': 1200,
  poof: 600,
  coins: 1200,
};

/** When the projectile reaches its target (ms), so hits can land in sync. */
export const FX_HIT_MS: Partial<Record<FxKind, number>> = {
  'fire-ember': 320,
  'fire-lash': 260,
  'water-bubble': 480,
};

const vars = (o: Record<string, string | number>): CSSProperties => o as CSSProperties;

export function SpellFx({ fx, groundY }: { fx: Fx; groundY: number }) {
  const { from, to } = fx;
  const target = to[0] ?? { x: from.x + 300, y: from.y };
  const dx = target.x - from.x;
  const dy = target.y - from.y;

  switch (fx.kind) {
    case 'fire-ember':
      return (
        <g>
          <g transform={`translate(${from.x} ${from.y})`}>
            <g className="fx-fly" style={vars({ '--dx': `${dx}px`, '--dy': `${dy}px`, animationDuration: '330ms' })}>
              <circle r={16} fill="#fb923c" opacity={0.35} />
              <circle r={8} fill="#fde68a" />
              <path d="M-8 0 Q-26 -6 -34 0 Q-26 6 -8 0" fill="#f97316" opacity={0.8} />
            </g>
          </g>
          <Burst at={target} color="#fb923c" delay={300} />
        </g>
      );

    case 'fire-lash': {
      const mid = { x: (from.x + target.x) / 2, y: Math.min(from.y, target.y) - 90 };
      return (
        <g>
          <path className="fx-draw" pathLength={100} d={`M${from.x} ${from.y} Q${mid.x} ${mid.y} ${target.x} ${target.y}`} fill="none" stroke="#f97316" strokeWidth={7} strokeLinecap="round" />
          <path className="fx-draw" pathLength={100} d={`M${from.x} ${from.y} Q${mid.x} ${mid.y} ${target.x} ${target.y}`} fill="none" stroke="#fde68a" strokeWidth={2.5} strokeLinecap="round" />
          {/* the target keeps burning for a moment: the burn */}
          <g transform={`translate(${target.x} ${target.y})`} className="fx-flames">
            {[-14, 0, 14].map((x, i) => (
              <path key={x} d={`M${x} 6 Q${x - 9} -10 ${x} -26 Q${x + 9} -10 ${x} 6 Z`} fill={i === 1 ? '#fde047' : '#f97316'} style={{ animationDelay: `${i * -0.12}s` }} />
            ))}
          </g>
        </g>
      );
    }

    case 'fire-phoenix': {
      const y = Math.min(...to.map((t) => t.y), from.y) - 10;
      return (
        <g>
          <g transform={`translate(0 ${y})`}>
            <g className="fx-sweep" style={vars({ '--x0': `${from.x - 60}px`, '--x1': '1120px', animationDuration: '1000ms' })}>
              <path d="M-140 0 Q-80 -14 -10 0 Q-80 14 -140 0 Z" fill="#f97316" opacity={0.5} />
              <path className="fx-phoenix__wing" d="M-10 0 Q-30 -60 -70 -66 Q-40 -30 -40 0 Z" fill="#fb923c" />
              <path d="M-40 0 Q-10 -18 30 -8 L48 -14 L40 0 L48 14 L30 8 Q-10 18 -40 0 Z" fill="#fdba74" />
              <circle cx={30} cy={-4} r={3} fill="#7c2d12" />
              <path className="fx-phoenix__wing fx-phoenix__wing--low" d="M-10 0 Q-30 50 -66 58 Q-40 26 -40 0 Z" fill="#ea580c" />
            </g>
          </g>
          {to.map((t, i) => (
            <Burst key={i} at={t} color="#f97316" delay={Math.max(0, ((t.x - from.x + 60) / (1180 - from.x)) * 1000)} big />
          ))}
        </g>
      );
    }

    case 'water-bubble':
      return (
        <g>
          <g transform={`translate(${from.x} ${from.y})`}>
            <g className="fx-fly" style={vars({ '--dx': `${dx}px`, '--dy': `${dy}px`, animationDuration: '480ms' })}>
              <g className="fx-wobble">
                <circle r={13} fill="#7dd3fc" opacity={0.35} stroke="#e0f2fe" strokeWidth={2} />
                <circle cx={-4} cy={-5} r={3.5} fill="#fff" opacity={0.85} />
              </g>
            </g>
          </g>
          <g transform={`translate(${target.x} ${target.y})`}>
            <circle className="fx-pop" r={14} fill="none" stroke="#bae6fd" strokeWidth={3} style={{ animationDelay: '460ms' }} />
          </g>
        </g>
      );

    case 'water-mist':
      return (
        <g transform={`translate(${from.x} ${from.y})`}>
          <ellipse className="fx-dome" rx={110} ry={130} fill="#bae6fd" stroke="#e0f2fe" strokeWidth={3} />
          <ellipse className="fx-dome fx-dome--late" rx={80} ry={100} fill="#e0f2fe" />
        </g>
      );

    case 'water-tide':
      return (
        <g transform={`translate(0 ${groundY})`}>
          <g className="fx-sweep fx-wave" style={vars({ '--x0': '120px', '--x1': '1000px', animationDuration: '1100ms' })}>
            <path d="M-120 0 Q-90 -120 0 -140 Q50 -150 70 -110 Q40 -120 30 -90 Q80 -60 120 0 Z" fill="#38bdf8" opacity={0.85} />
            <path d="M-60 0 Q-40 -80 10 -100 Q-10 -60 40 0 Z" fill="#e0f2fe" opacity={0.6} />
          </g>
        </g>
      );

    case 'poof':
      return (
        <g transform={`translate(${target.x} ${target.y})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} className="fx-puff" r={14} fill="#e5e7eb" style={vars({ '--a': `${a}deg` })} />
          ))}
        </g>
      );

    case 'coins':
      return (
        <g transform={`translate(${target.x} ${target.y})`} className="fx-coins">
          <text textAnchor="middle" className="fx-coins__text">
            {fx.label}
          </text>
        </g>
      );
  }
}

function Burst({ at, color, delay, big = false }: { at: Point; color: string; delay: number; big?: boolean }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle className="fx-burst" r={big ? 30 : 18} fill={color} style={{ animationDelay: `${delay}ms` }} />
      <circle className="fx-burst fx-burst--ring" r={big ? 36 : 22} fill="none" stroke="#fde68a" strokeWidth={3} style={{ animationDelay: `${delay}ms` }} />
    </g>
  );
}
