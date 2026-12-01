/**
 * The one shared pixel-art palette. Every sprite, voxel model and UI frame pulls from here,
 * so the whole game reads as one art style. Warm parchment/wood UI, cozy greens, arcane purples.
 */
export const P = {
  outline: '#1a1026',
  black: '#0c0814',
  white: '#fff8e7',

  ink: '#2b1d14',
  inkSoft: '#5a3a24',
  parch: '#f2e2b6',
  parchLight: '#fbf1d3',
  parch2: '#e0c68e',
  parchEdge: '#9c6b3a',

  wood: '#6b3f22',
  woodDark: '#40220f',
  woodLight: '#94603a',
  woodPale: '#b98552',

  gold: '#f5c451',
  goldDark: '#a8681c',
  goldLight: '#fff1a8',

  purple: '#6b3fa0',
  purpleDark: '#3b1f66',
  purpleLight: '#9d6fd6',
  purplePale: '#c9a8f0',

  night: '#120c24',
  night2: '#1e1538',
  night3: '#2e2252',
  night4: '#45367a',

  grass: '#5a9a3c',
  grassDark: '#3b6e2a',
  grassLight: '#8cc65a',
  leaf: '#3f8a3a',
  leafDark: '#2a5e2c',
  leafLight: '#7cbf4a',
  autumn: '#d98c2e',
  autumnDark: '#a85a1e',

  stone: '#8a8aa0',
  stoneDark: '#55556e',
  stoneLight: '#b4b4c6',
  rock: '#6e4a36',
  rockDark: '#3f2a22',
  dirt: '#c9a46a',

  water: '#4fb7c4',
  waterDark: '#2d7f95',
  waterLight: '#9be3e0',

  roof: '#a8443a',
  roofDark: '#6e2a26',
  roofBlue: '#3e4f9a',
  roofBlueDark: '#27306a',

  glow: '#ffd27a',
  magic: '#7ee8ff',
  magicPink: '#f09ad6',
  pink: '#e98ab0',
  red: '#c73b3b',
  redDark: '#7a1f24',
  green: '#5bc46a',
  blue: '#4a7bd8',
  skin: '#ffd9b8',
} as const;

export type PaletteKey = keyof typeof P;

function clamp(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Multiply a hex colour's brightness. f < 1 darkens, f > 1 lightens. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f);
  const g = clamp(((n >> 8) & 255) * f);
  const b = clamp((n & 255) * f);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Linear blend of two hex colours, t in 0..1. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => clamp(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
