import { PixelWizard, WIZARD_BASE, wizardUrl, type WizardFrame } from '../pixel/characters';
import { gridSize } from '../pixel/sprite';

export type WizardMode = 'idle' | 'work' | 'chill' | 'cheer' | 'walk' | 'cast';

/** Which pixel frame each mode shows. Casting raises the wand (the cheer pose). */
function frameFor(mode: WizardMode): WizardFrame {
  return mode === 'cheer' || mode === 'cast' ? 'cheer' : mode === 'work' ? 'work' : 'idle';
}

/**
 * Legacy name for the player's wizard. The art now lives in pixel/characters.tsx (the black cat
 * wizard); rooms draw it as a sprite-stack billboard, and DOM UIs can use this wrapper.
 */
export function WizardSprite({ mode, facing = 1, scale = 6 }: { mode: WizardMode; facing?: 1 | -1; scale?: number }) {
  const domMode = mode === 'walk' ? 'idle' : mode === 'cast' ? 'cheer' : mode;
  return <PixelWizard mode={domMode} facing={facing} scale={scale} />;
}

/** SVG units per art pixel for WizardSvg: the cat wizard stands about 180 units tall. */
const SVG_PX = 10;
const { w: ART_W, h: ART_H } = gridSize(WIZARD_BASE);
const SVG_W = ART_W * SVG_PX;
const SVG_H = ART_H * SVG_PX;

/** Where the wand tip sits in WizardSvg's casting pose, relative to the feet (facing right). */
export const WIZARD_WAND_TIP = { x: -SVG_W / 2 + 14.5 * SVG_PX, y: -SVG_H + 5.5 * SVG_PX } as const;
/** Vertical centre of the wizard's body in WizardSvg, relative to the feet. */
export const WIZARD_CENTER_Y = -SVG_H / 2;

/**
 * The same pixel cat wizard for SVG scenes (the dungeon), drawn around (0, 0) at the feet.
 * `warded` adds the golden Ward of Immunity shell that keeps the wizard safe in the dungeon.
 */
export function WizardSvg({ mode, facing = 1, warded = false }: { mode: WizardMode; facing?: 1 | -1; warded?: boolean }) {
  return (
    <g className={`wizard wizard--${mode}`}>
      {warded && <ellipse className="wizard__ward" cx={0} cy={WIZARD_CENTER_Y} rx={SVG_W / 2 + 18} ry={SVG_H / 2 + 22} />}
      <ellipse cx={0} cy={2} rx={52} ry={9} fill="rgba(0,0,0,0.35)" />
      <g className="wizard__body">
        <image
          href={wizardUrl(frameFor(mode), facing)}
          x={-SVG_W / 2}
          y={-SVG_H}
          width={SVG_W}
          height={SVG_H}
          preserveAspectRatio="none"
          style={{ imageRendering: 'pixelated' }}
        />
      </g>
    </g>
  );
}
