import type { ReactElement } from 'react';
import type { BossKind, EnemyKind } from '../game/dungeon';

/**
 * Dungeon enemies, drawn around (0, 0) at the feet. Regular enemies are about 80 units tall,
 * bosses about 190. Placeholder art in simple grouped shapes, like the wizard, so an artist can
 * swap each one for a drawn sprite (`<image href=...>`) without touching the game logic.
 */
export function EnemySprite({ kind }: { kind: EnemyKind | BossKind }) {
  return <g className={`enemy-art enemy-art--${kind}`}>{ART[kind]}</g>;
}

/** Where to aim spells and hang the HP bar, relative to the feet. */
export function enemyCenterY(kind: EnemyKind | BossKind): number {
  if (kind === 'bat' || kind === 'wisp') return -95;
  if (kind === 'golem' || kind === 'lich' || kind === 'drake') return -95;
  return -38;
}

export function enemyTopY(kind: EnemyKind | BossKind): number {
  if (kind === 'bat' || kind === 'wisp') return -135;
  if (kind === 'golem' || kind === 'lich' || kind === 'drake') return -200;
  return -90;
}

const Eyes = ({ y, gap = 9, r = 4, fill = '#1f1300' }: { y: number; gap?: number; r?: number; fill?: string }) => (
  <g className="enemy-art__eyes">
    <circle cx={-gap} cy={y} r={r} fill={fill} />
    <circle cx={gap} cy={y} r={r} fill={fill} />
  </g>
);

const Shadow = ({ rx = 34 }: { rx?: number }) => <ellipse cx={0} cy={2} rx={rx} ry={7} fill="rgba(0,0,0,0.35)" />;

const ART: Record<EnemyKind | BossKind, ReactElement> = {
  slime: (
    <>
      <Shadow />
      <path d="M-34 0 Q-38 -52 0 -60 Q38 -52 34 0 Z" fill="#4ade80" stroke="#166534" strokeWidth={3} />
      <ellipse cx={-12} cy={-42} rx={8} ry={5} fill="#fff" opacity={0.5} />
      <Eyes y={-28} />
      <path d="M-8 -14 Q0 -8 8 -14" stroke="#166534" strokeWidth={3} fill="none" strokeLinecap="round" />
    </>
  ),
  bat: (
    <>
      <Shadow rx={20} />
      <g transform="translate(0 -95)">
        <g className="enemy-art__hover">
        <path className="enemy-art__wing" d="M-10 0 Q-40 -26 -62 -6 Q-48 -6 -44 6 Q-30 -2 -22 10 Z" fill="#4c1d95" />
        <path className="enemy-art__wing enemy-art__wing--r" d="M10 0 Q40 -26 62 -6 Q48 -6 44 6 Q30 -2 22 10 Z" fill="#4c1d95" />
        <circle r={20} fill="#6d28d9" />
        <path d="M-12 -16 L-8 -30 L-2 -18 M12 -16 L8 -30 L2 -18" fill="#6d28d9" />
        <Eyes y={-3} gap={7} r={3.5} fill="#fde047" />
        <path d="M-5 9 l2 5 2 -5 M3 9 l2 5 2 -5" fill="#fff" />
        </g>
      </g>
    </>
  ),
  skeleton: (
    <>
      <Shadow rx={26} />
      <path d="M-10 0 L-6 -34 M10 0 L6 -34" stroke="#e7e5e4" strokeWidth={6} strokeLinecap="round" />
      <rect x={-14} y={-62} width={28} height={30} rx={6} fill="none" stroke="#e7e5e4" strokeWidth={4} />
      <path d="M-14 -52 H14 M-14 -43 H14" stroke="#e7e5e4" strokeWidth={3} />
      <path d="M-14 -58 L-30 -36 M14 -58 L32 -40" stroke="#e7e5e4" strokeWidth={5} strokeLinecap="round" />
      <path d="M32 -40 L44 -70" stroke="#a8a29e" strokeWidth={4} strokeLinecap="round" />
      <circle cy={-78} r={17} fill="#f5f5f4" />
      <rect x={-8} y={-66} width={16} height={8} rx={2} fill="#f5f5f4" />
      <Eyes y={-80} gap={7} r={4.5} fill="#1c1917" />
    </>
  ),
  imp: (
    <>
      <Shadow rx={26} />
      <path className="enemy-art__tail" d="M-14 -16 Q-46 -10 -40 -40 l-6 -2 l10 -8 l2 12" fill="none" stroke="#b91c1c" strokeWidth={4} />
      <path d="M-20 0 Q-24 -40 0 -46 Q24 -40 20 0 Z" fill="#dc2626" />
      <circle cy={-58} r={18} fill="#ef4444" />
      <path d="M-14 -70 L-20 -90 L-6 -74 M14 -70 L20 -90 L6 -74" fill="#fef3c7" />
      <Eyes y={-60} gap={7} r={3.5} fill="#fde047" />
      <path d="M-7 -49 Q0 -44 7 -49" stroke="#7f1d1d" strokeWidth={2.5} fill="none" />
    </>
  ),
  mushroom: (
    <>
      <Shadow rx={28} />
      <rect x={-14} y={-40} width={28} height={40} rx={10} fill="#fef3c7" />
      <Eyes y={-22} gap={6} r={3.5} />
      <path d="M-44 -40 Q-40 -86 0 -88 Q40 -86 44 -40 Z" fill="#a855f7" />
      <circle cx={-18} cy={-62} r={7} fill="#f5f3ff" />
      <circle cx={14} cy={-72} r={6} fill="#f5f3ff" />
      <circle cx={26} cy={-52} r={5} fill="#f5f3ff" />
    </>
  ),
  wisp: (
    <>
      <Shadow rx={18} />
      <g transform="translate(0 -95)">
        <g className="enemy-art__hover">
        <circle r={34} fill="#67e8f9" opacity={0.2} />
        <path d="M0 -40 Q22 -16 20 6 Q18 24 0 26 Q-18 24 -20 6 Q-22 -16 0 -40 Z" fill="#a5f3fc" />
        <path d="M0 -18 Q10 -4 9 8 Q8 16 0 17 Q-8 16 -9 8 Q-10 -4 0 -18 Z" fill="#ecfeff" />
        <Eyes y={4} gap={6} r={3} fill="#164e63" />
        </g>
      </g>
    </>
  ),
  golem: (
    <>
      <Shadow rx={80} />
      <rect x={-52} y={-60} width={34} height={60} rx={8} fill="#57534e" />
      <rect x={18} y={-60} width={34} height={60} rx={8} fill="#57534e" />
      <rect x={-70} y={-150} width={140} height={100} rx={18} fill="#78716c" stroke="#44403c" strokeWidth={4} />
      <rect x={-104} y={-146} width={38} height={92} rx={14} fill="#57534e" />
      <rect x={66} y={-146} width={38} height={92} rx={14} fill="#57534e" />
      <rect x={-34} y={-194} width={68} height={48} rx={12} fill="#a8a29e" stroke="#44403c" strokeWidth={4} />
      <Eyes y={-172} gap={14} r={6} fill="#fbbf24" />
      <path d="M-40 -120 L-10 -100 L20 -128 L44 -96" stroke="#fbbf24" strokeWidth={3} fill="none" opacity={0.7} />
    </>
  ),
  lich: (
    <>
      <Shadow rx={60} />
      <path d="M-50 0 Q-40 -110 -24 -150 L24 -150 Q40 -110 50 0 Q0 10 -50 0 Z" fill="#1e1b4b" />
      <path d="M-50 0 Q0 10 50 0 L48 -10 Q0 0 -48 -10 Z" fill="#6366f1" />
      <path d="M40 -120 L76 -40 M76 -40 L80 -200" stroke="#a5b4fc" strokeWidth={5} strokeLinecap="round" />
      <circle cx={80} cy={-206} r={12} fill="#c4b5fd" className="enemy-art__orb" />
      <circle cy={-168} r={24} fill="#e0e7ff" />
      <path d="M-24 -186 L-18 -208 L-8 -192 L0 -212 L8 -192 L18 -208 L24 -186 Z" fill="#facc15" />
      <Eyes y={-170} gap={9} r={5} fill="#22d3ee" />
    </>
  ),
  drake: (
    <>
      <Shadow rx={84} />
      <path className="enemy-art__wing" d="M-10 -110 Q-60 -200 -120 -170 Q-90 -150 -96 -120 Q-60 -130 -40 -96 Z" fill="#9a3412" />
      <path d="M-70 -10 Q-80 -90 -20 -110 Q50 -120 70 -70 Q80 -20 40 0 Z" fill="#ea580c" stroke="#7c2d12" strokeWidth={4} />
      <path d="M-70 -30 Q-110 -20 -130 -50" stroke="#ea580c" strokeWidth={14} strokeLinecap="round" fill="none" />
      <path d="M40 -90 Q80 -150 110 -140 Q130 -120 110 -100 Q90 -90 60 -70 Z" fill="#f97316" stroke="#7c2d12" strokeWidth={4} />
      <path d="M96 -146 L90 -170 L106 -150" fill="#fde68a" />
      <circle cx={104} cy={-128} r={5} fill="#fde047" />
      <path d="M-30 -2 V-30 M20 -2 V-30" stroke="#7c2d12" strokeWidth={12} strokeLinecap="round" />
    </>
  ),
};
