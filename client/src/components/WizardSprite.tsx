import { PixelWizard } from '../pixel/characters';

export type WizardMode = 'idle' | 'work' | 'chill' | 'cheer';

/**
 * Legacy name for the player's wizard. The art now lives in pixel/characters.tsx (the black cat
 * wizard); rooms draw it as a sprite-stack billboard, and DOM UIs can use this wrapper.
 */
export function WizardSprite({ mode, facing = 1, scale = 6 }: { mode: WizardMode; facing?: 1 | -1; scale?: number }) {
  return <PixelWizard mode={mode} facing={facing} scale={scale} />;
}
