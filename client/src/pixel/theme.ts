import { P, shade } from './palette';
import { gridUrl, gridUrlScaled, type Grid } from './sprite';

/**
 * Pixel UI frames. Each frame is a 9x9 grid used as a CSS 9-slice (border-image, slice 3),
 * generated at startup and exposed as CSS custom properties, e.g. var(--frame-parchment).
 * CSS then uses: border-image: var(--frame-parchment) 3 fill / var(--px-b) stretch;
 *
 *   o outline, h highlight edge, m fill, l lowlight edge
 */
const FRAME: Grid = ['.ooooooo.', 'ohhhhhhlo', 'ohmmmmmlo', 'ohmmmmmlo', 'ohmmmmmlo', 'ohmmmmmlo', 'ohmmmmmlo', 'olllllllo', '.ooooooo.'];
/** Pressed: highlight and lowlight swapped, so the button looks pushed in. */
const FRAME_IN: Grid = ['.ooooooo.', 'olllllllo', 'olmmmmmho', 'olmmmmmho', 'olmmmmmho', 'olmmmmmho', 'olmmmmmho', 'ohhhhhhho', '.ooooooo.'];
/** Double border (ornate panels): outline, gold trim, then fill. */
const FRAME_ORNATE: Grid = ['.ooooooo.', 'oggggggdo', 'ogommmogd', 'ogmmmmmgd', 'ogmmmmmgd', 'ogmmmmmgd', 'ogommmogd', 'odgggggdo', '.ooooooo.'];

export const FRAME_SPECS = {
  parchment: { o: P.inkSoft, h: P.parchLight, m: P.parch, l: P.parch2 },
  paper: { o: P.parchEdge, h: P.parchLight, m: P.parchLight, l: P.parch },
  wood: { o: P.woodDark, h: P.woodPale, m: P.wood, l: P.woodDark },
  night: { o: P.black, h: P.night4, m: P.night2, l: P.night },
  stone: { o: P.outline, h: P.stoneLight, m: P.stone, l: P.stoneDark },
  gold: { o: P.outline, h: P.goldLight, m: P.gold, l: P.goldDark },
  purple: { o: P.outline, h: P.purplePale, m: P.purpleLight, l: P.purple },
  red: { o: P.outline, h: '#ff8a7a', m: P.red, l: P.redDark },
  green: { o: P.outline, h: '#b4f0a0', m: P.green, l: P.leafDark },
  slot: { o: P.woodDark, h: P.woodDark, m: shade(P.wood, 0.75), l: P.woodLight },
} as const;

export type FrameName = keyof typeof FRAME_SPECS;

const ORNATE = {
  'ornate-parchment': { o: P.ink, g: P.gold, d: P.goldDark, m: P.parch },
  'ornate-night': { o: P.black, g: P.gold, d: P.goldDark, m: P.night2 },
  'ornate-wood': { o: P.black, g: P.gold, d: P.goldDark, m: P.wood },
} as const;

/** Wand cursor (hotspot at the tip) and a sparkly pointer for hovering interactive things. */
const CURSOR: Grid = ['oo.......', 'oyo......', '.oyo.....', '..oww....', '...owwo..', '....owwo.', '.....owwo', '......owo', '.......o.'];
const CURSOR_HOT: Grid = ['s.o.s....', '.oyo.....', 'oyyyo....', '.oyoww...', '..ooowwo.', '....owwo.', '.....owwo', '......owo', '.......o.'];

let installed = false;

/** Generate every frame and cursor once and publish them as CSS variables on :root. */
export function installPixelTheme() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const root = document.documentElement.style;
  for (const [name, pal] of Object.entries(FRAME_SPECS)) {
    root.setProperty(`--frame-${name}`, `url(${gridUrl(FRAME, pal)})`);
    root.setProperty(`--frame-${name}-hover`, `url(${gridUrl(FRAME, { ...pal, m: shade(pal.m, 1.1), h: shade(pal.h, 1.08) })})`);
    root.setProperty(`--frame-${name}-in`, `url(${gridUrl(FRAME_IN, { ...pal, m: shade(pal.m, 0.92) })})`);
  }
  for (const [name, pal] of Object.entries(ORNATE)) root.setProperty(`--frame-${name}`, `url(${gridUrl(FRAME_ORNATE, pal)})`);

  const cpal = { o: P.outline, y: P.goldLight, w: P.woodLight, s: P.magic };
  root.setProperty('--cursor', `url(${gridUrlScaled(CURSOR, cpal, 3)}) 2 2, auto`);
  root.setProperty('--cursor-hot', `url(${gridUrlScaled(CURSOR_HOT, cpal, 3)}) 4 4, pointer`);
}
