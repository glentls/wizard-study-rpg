import { clock } from '../game/format';
import { levelFromXp } from '../game/progression';
import { playClick, playHover } from '../game/sound';
import { breakRemainingMs } from '../game/state';
import { useGame, useNow } from '../game/store';
import { PixelWizard } from '../pixel/characters';
import { PixelIcon } from '../pixel/icons';
import { PixelBadge, PixelBar, PixelIconButton } from '../pixel/PixelUI';

/**
 * Top bar shown on every screen except the study (focus) screen: level, gold, XP to invest,
 * the break timer when one is running, and the profile button.
 */
export function Hud({ onProfile }: { onProfile: () => void }) {
  const { state, dispatch } = useGame();
  const lvl = levelFromXp(state.xpTotal);
  const now = useNow(1000, state.breakEndsAt !== null);

  return (
    <header className="hud">
      <button
        type="button"
        className="hud__wizard"
        onPointerEnter={() => playHover()}
        onClick={() => {
          playClick();
          onProfile();
        }}
        aria-label={`Open profile for ${state.name ?? 'wizard'}`}
      >
        <span className="hud__avatar" aria-hidden="true">
          <PixelWizard scale={2} mode="idle" />
        </span>
        <span className="hud__who">
          <span className="hud__name">{state.name ?? 'Wizard'}</span>
          <span className="hud__level">
            <span className="hud__lv">Lv {lvl.level}</span>
            <PixelBar value={lvl.into} max={lvl.needed} variant="xp" segments={8} className="hud__bar" label={`Level ${lvl.level} progress: ${lvl.into} of ${lvl.needed} XP`} />
          </span>
        </span>
      </button>

      <div className="hud__right">
        {state.breakEndsAt !== null && (
          <span className="px-badge px-badge--parchment hud__break" title="Break time">
            <PixelIcon name="tea" scale={2} />
            <span className="px-badge__text">{clock(breakRemainingMs(state, now))}</span>
            <button
              type="button"
              className="chip__action"
              onPointerEnter={() => playHover()}
              onClick={() => {
                playClick();
                dispatch({ type: 'skipBreak' });
              }}
            >
              Skip
            </button>
          </span>
        )}
        <PixelBadge icon="coin" title="Gold" className="hud__chip hud__chip--gold">
          {state.gold}
          <span className="sr-only"> gold</span>
        </PixelBadge>
        <PixelBadge icon="xp" title="XP ready to invest in the Library" className="hud__chip hud__chip--xp">
          {state.xpUnspent}
          <span className="sr-only"> XP to invest</span>
        </PixelBadge>
        <PixelIconButton icon="gear" label="Profile, stats and settings" variant="wood" className="hud__gear" onClick={onProfile} />
      </div>
    </header>
  );
}
