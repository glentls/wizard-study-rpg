import { P } from './palette';
import { flipX, gridCanvas, gridSize, gridUrl, remap, type Grid, type Pal } from './sprite';

/**
 * The player's wizard: a little black cat in a purple pointed hat and robe (see the moodboard).
 * 16 x 18 art pixels. Frames are derived from the base grid so edits stay in one place.
 *   h/H hat, b hat band, s hat star, o outline fur, k fur, e eyes, p nose, r/R robe, t wand tip, w wand
 */
export const WIZARD_BASE: Grid = [
  '........hH......',
  '.......hhH......',
  '......hhhH......',
  '......hhhhH.....',
  '.....hhshhH.....',
  '.....hhhhhhH....',
  '..HhbbbbbbbbhH..',
  '.HhhhhhhhhhhhhH.',
  '...okkkkkkkko...',
  '..okkeekkeekko..',
  '..okkeokkeokko..',
  '..okkkkpkkkkko..',
  '...okkkkkkkko...',
  '...rrRrrrrRrr..t',
  '..rrrRrbbrRrrrw.',
  '..rrrRrrrrRrrw..',
  '..rrRrrrrrrRr...',
  '...oo......oo...',
];

export const WIZARD_PAL: Pal = {
  h: P.purple,
  H: P.purpleDark,
  b: P.gold,
  s: P.goldLight,
  o: P.black,
  k: '#2a2140',
  e: '#ffd84a',
  p: P.pink,
  r: P.purpleLight,
  R: P.purple,
  t: P.goldLight,
  w: P.woodLight,
};

export type WizardFrame = 'idle' | 'blink' | 'cheer' | 'work' | 'sleep';

const FRAMES: Record<WizardFrame, Grid> = {
  idle: WIZARD_BASE,
  blink: remap(WIZARD_BASE, 'e', 'k', [9, 10]),
  sleep: remap(remap(WIZARD_BASE, 'e', 'k', [9, 9]), 'e', 'o', [10, 10]),
  // Arms up: the wand rises above the head.
  cheer: WIZARD_BASE.map((row, y) =>
    y === 5 ? '.....hhhhhhH..t.' : y === 6 ? '..HhbbbbbbbbhHw.' : y === 7 ? '.HhhhhhhhhhhhhwH' : y === 13 ? '...rrRrrrrRrr...' : y === 14 ? '..rrrRrbbrRrrr..' : y === 15 ? '..rrrRrrrrRrrr..' : row,
  ),
  // Wand held forward low, as if stirring.
  work: WIZARD_BASE.map((row, y) => (y === 13 ? '...rrRrrrrRrr...' : y === 14 ? '..rrrRrbbrRrrrww' : y === 15 ? '..rrrRrrrrRrr..t' : row)),
};

export function wizardGrid(frame: WizardFrame = 'idle', facing: 1 | -1 = 1): Grid {
  const g = FRAMES[frame];
  return facing === 1 ? g : flipX(g);
}

/** Canvas for SpriteStackScene billboards. */
export function wizardCanvas(frame: WizardFrame = 'idle', facing: 1 | -1 = 1): HTMLCanvasElement {
  return gridCanvas(wizardGrid(frame, facing), WIZARD_PAL);
}

export function wizardUrl(frame: WizardFrame = 'idle', facing: 1 | -1 = 1): string {
  return gridUrl(wizardGrid(frame, facing), WIZARD_PAL);
}

/**
 * DOM wizard. `mode` drives a CSS animation (see pixel.css: .px-wizard--*), and a periodic blink.
 */
export function PixelWizard({
  mode = 'idle',
  scale = 6,
  facing = 1,
  className = '',
}: {
  mode?: 'idle' | 'work' | 'chill' | 'cheer' | 'sleep';
  scale?: number;
  facing?: 1 | -1;
  className?: string;
}) {
  const frame: WizardFrame = mode === 'cheer' ? 'cheer' : mode === 'work' ? 'work' : mode === 'sleep' ? 'sleep' : 'idle';
  const { w, h } = gridSize(WIZARD_BASE);
  return (
    <span className={`px-wizard px-wizard--${mode} ${className}`} style={{ width: w * scale, height: h * scale }} aria-hidden="true">
      <img src={wizardUrl(frame, facing)} width={w * scale} height={h * scale} alt="" draggable={false} />
      {frame === 'idle' && <img className="px-wizard__blink" src={wizardUrl('blink', facing)} width={w * scale} height={h * scale} alt="" draggable={false} />}
    </span>
  );
}
