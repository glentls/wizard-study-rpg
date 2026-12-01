import type { CSSProperties } from 'react';
import { P } from './palette';
import { gridSize, gridUrl, type Grid, type Pal } from './sprite';

/**
 * Pixel icons that replace emoji across the UI. Each is a tiny grid + palette.
 * Use <PixelIcon name="coin" /> (scale = screen px per art px).
 */
const base: Pal = { o: P.outline, w: P.white };

export const ICONS = {
  coin: {
    grid: ['..oooo..', '.ollllo.', 'olggggdo', 'olgddgdo', 'olgddgdo', 'olggggdo', '.oddddo.', '..oooo..'],
    pal: { ...base, l: P.goldLight, g: P.gold, d: P.goldDark },
  },
  xp: {
    grid: ['....o....', '...olo...', '...olo...', 'oooolyooo', 'olllyyyyo', '.olyyyyo.', '.oyyoyyo.', 'oyyo.oyyo', 'ooo...ooo'],
    pal: { ...base, l: P.purplePale, y: P.purpleLight },
  },
  star: {
    grid: ['....o....', '...olo...', '...olo...', 'oooolyooo', 'olllyyyyo', '.olyyyyo.', '.oyyoyyo.', 'oyyo.oyyo', 'ooo...ooo'],
    pal: { ...base, l: P.goldLight, y: P.gold },
  },
  hourglass: {
    grid: ['ooooooo', 'owwwwwo', '.o...o.', '.osssso', '..oso..', '...o...', '..o.o..', '.o.s.o.', '.ossso.', 'owwwwwo', 'ooooooo'],
    pal: { ...base, w: P.woodLight, s: P.gold },
  },
  potion: {
    grid: ['..ooo..', '..oco..', '..oco..', '.oo.oo.', 'o.....o', 'ollllvo', 'olvvvvo', 'ovvvvdo', '.ooooo.'],
    pal: { ...base, c: P.woodPale, l: P.magicPink, v: P.purpleLight, d: P.purple },
  },
  flask: {
    grid: ['..ooo..', '..o.o..', '..o.o..', '.o...o.', 'o.....o', 'ogggggo', 'oglgggo', 'ogggddo', '.ooooo.'],
    pal: { ...base, g: P.green, l: P.waterLight, d: P.leafDark },
  },
  book: {
    grid: ['.oooooooo', 'orrrrrrro', 'orggrrrro', 'orrrrrrro', 'orrrrrrro', 'orrrrrrro', 'oppppppo.', 'oooooooo.'],
    pal: { ...base, r: P.purple, g: P.gold, p: P.parch },
  },
  scroll: {
    grid: ['.oooooo.', 'owwwwwwo', '.oppppo.', '.oplppo.', '.oppppo.', '.oplppo.', '.oppppo.', 'owwwwwwo', '.oooooo.'],
    pal: { ...base, w: P.woodLight, p: P.parch, l: P.inkSoft },
  },
  lock: {
    grid: ['..ooo..', '.o...o.', '.o...o.', 'ooooooo', 'oggggdo', 'oggoggo', 'oggogdo', 'oggggdo', 'ooooooo'],
    pal: { ...base, g: P.gold, d: P.goldDark },
  },
  back: {
    grid: ['...o....', '..oo....', '.owoooo.', 'owwwwwwo', '.owoooo.', '..oo....', '...o....'],
    pal: base,
  },
  close: {
    grid: ['oo...oo', 'owo.owo', '.owowo.', '..owo..', '.owowo.', 'owo.owo', 'oo...oo'],
    pal: base,
  },
  check: {
    grid: ['......oo', '.....owo', 'oo..owo.', 'owoowo..', '.owwo...', '..oo....'],
    pal: { ...base, w: P.green },
  },
  play: {
    grid: ['oo....', 'owoo..', 'owwwo.', 'owwwwo', 'owwwo.', 'owoo..', 'oo....'],
    pal: base,
  },
  gear: {
    grid: ['...oo...', '.oowwoo.', '.owwwwo.', 'owwoowwo', 'owwoowwo', '.owwwwo.', '.oowwoo.', '...oo...'],
    pal: { ...base, w: P.stoneLight },
  },
  sparkle: {
    grid: ['...o...', '...w...', '..owo..', 'ow.w.wo', '..owo..', '...w...', '...o...'],
    pal: { o: P.gold, w: P.goldLight },
  },
  heart: {
    grid: ['.oo.oo.', 'orrorro', 'orlrrro', 'orrrrro', '.orrro.', '..oro..', '...o...'],
    pal: { ...base, r: P.red, l: P.pink },
  },
  portal: {
    grid: ['..ooo..', '.ommmo.', 'ompppmo', 'omplpmo', 'ompppmo', 'ommmmmo', 'ooooooo'],
    pal: { ...base, m: P.stone, p: P.purpleLight, l: P.magic },
  },
  wand: {
    grid: ['.....so', '....sws', '....ws.', '...w...', '..w....', '.w.....', 'w......'],
    pal: { w: P.woodLight, s: P.gold, o: P.goldLight },
  },
  bolt: {
    grid: ['...ooo', '..oyo.', '.oyo..', 'oyyyyo', '..oyo.', '.oyo..', 'ooo...'],
    pal: { ...base, y: P.gold },
  },
  clock: {
    grid: ['..ooo..', '.owwwo.', 'owwowwo', 'owwooow', 'owwwwwo', '.owwwo.', '..ooo..'],
    pal: base,
  },
  fire: {
    grid: ['...o...', '..oro..', '.orrro.', '.orylro', 'oryyyro', 'orylyro', '.ooooo.'],
    pal: { ...base, r: P.red, y: P.gold, l: P.goldLight },
  },
  drop: {
    grid: ['...o...', '..obo..', '.obbbo.', 'oblbbbo', 'obbbbdo', '.obddo.', '..ooo..'],
    pal: { ...base, b: P.water, l: P.waterLight, d: P.waterDark },
  },
  leaf: {
    grid: ['....ooo', '..ooggo', '.ogggo.', 'oglggo.', 'oggdo..', '.odo...', 'o......'],
    pal: { ...base, g: P.leafLight, l: P.grassLight, d: P.leafDark },
  },
  wind: {
    grid: ['.ooo...', 'o...o..', '....o..', 'ooooo.o', '......o', 'oooooo.', '.......'],
    pal: { o: P.magic },
  },
  chart: {
    grid: ['o.......', 'o.....w.', 'o...w.w.', 'o.w.w.w.', 'o.w.w.w.', 'oooooooo'],
    pal: { o: P.outline, w: P.purpleLight },
  },
  user: {
    grid: ['..ooo..', '.owwwo.', '.owwwo.', '..ooo..', '.ohhho.', 'ohhhhho', 'ooooooo'],
    pal: { ...base, h: P.purpleLight },
  },
  /** Ward of Immunity: a gold-rimmed shield with a purple rune. */
  shield: {
    grid: ['ooooooooo', 'ogggggggo', 'oglvvvldo', 'oglvlvldo', 'oglvvvldo', '.oglvldo.', '.ogglddo.', '..oggdo..', '...ooo...'],
    pal: { ...base, g: P.gold, d: P.goldDark, l: P.purpleLight, v: P.purpleDark },
  },
  tea: {
    grid: ['.s.s...', '..s.s..', 'oooooo.', 'owwwwooo', 'owwwwo.o', 'owwwwooo', '.oooo..'],
    pal: { ...base, s: P.stoneLight },
  },
} satisfies Record<string, { grid: Grid; pal: Pal }>;

export type IconName = keyof typeof ICONS;

export function iconUrl(name: IconName): string {
  const i = ICONS[name];
  return gridUrl(i.grid, i.pal);
}

export function PixelIcon({
  name,
  scale = 3,
  className = '',
  style,
  title,
}: {
  name: IconName;
  scale?: number;
  className?: string;
  style?: CSSProperties;
  /** If set, the icon is announced; otherwise it is decorative. */
  title?: string;
}) {
  const i = ICONS[name];
  const { w, h } = gridSize(i.grid);
  return (
    <img
      src={gridUrl(i.grid, i.pal)}
      width={w * scale}
      height={h * scale}
      className={`px-icon ${className}`}
      style={style}
      alt={title ?? ''}
      aria-hidden={title ? undefined : true}
      draggable={false}
    />
  );
}
