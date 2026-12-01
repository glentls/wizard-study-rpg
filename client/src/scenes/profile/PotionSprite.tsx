import { P, shade } from '../../pixel/palette';
import { gridSize, gridUrl, type Grid } from '../../pixel/sprite';

/** 12x14 potion bottle. c = cork, o = outline, g = glass, l = liquid, d = liquid shade, h = highlight. */
const POTION: Grid = [
  '....cccc....',
  '....cccc....',
  '...oooooo...',
  '....oggo....',
  '....oggo....',
  '...oggggo...',
  '..ogllllgo..',
  '.oglhlllldo.',
  '.olhllllldo.',
  '.ollllllldo.',
  '.ollllllddo.',
  '..olllldddo.',
  '...oddddo...',
  '....oooo....',
];

export function PotionSprite({ color, empty, scale = 4 }: { color: string; empty?: boolean; scale?: number }) {
  const liquid = empty ? P.night3 : color;
  const pal = {
    c: empty ? P.stoneDark : P.woodLight,
    o: P.outline,
    g: empty ? P.night4 : P.waterLight,
    l: liquid,
    d: shade(liquid, 0.7),
    h: empty ? P.night4 : P.white,
  };
  const { w, h } = gridSize(POTION);
  return <img className="px-pixelated" src={gridUrl(POTION, pal)} width={w * scale} height={h * scale} alt="" aria-hidden="true" draggable={false} />;
}
