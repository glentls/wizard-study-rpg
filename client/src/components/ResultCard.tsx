import { BREAK_MINUTES, EARLY_END_REWARD_RATE } from '../game/config';
import { potionDef } from '../game/content';
import { duration } from '../game/format';
import type { SessionResult } from '../game/state';
import { PixelWizard } from '../pixel/characters';
import { PixelIcon } from '../pixel/icons';
import { PixelButton, PixelPanel } from '../pixel/PixelUI';
import { Modal } from './ui';

/** Shown after a session: time studied, XP and gold earned, any level up, then the break choice. */
export function ResultCard({ result, xpUnspent, onBreak, onSkip }: { result: SessionResult; xpUnspent: number; onBreak: () => void; onSkip: () => void }) {
  const potion = result.potion ? potionDef(result.potion) : null;
  const leveled = result.levelAfter > result.levelBefore;
  const nothing = result.minutes === 0;
  const halved = !result.completed && !nothing;
  const pct = Math.round(EARLY_END_REWARD_RATE * 100);

  return (
    <Modal className="result-card" labelledBy="result-title">
      <div className="result-card__wizard" aria-hidden="true">
        <PixelWizard mode={nothing ? 'idle' : 'cheer'} scale={5} />
      </div>
      <p className="result-card__kicker">{result.completed ? 'Session complete' : 'Session ended early'}</p>
      <h2 id="result-title" className="result-card__time">
        {nothing ? 'Less than a minute' : duration(result.minutes)}
      </h2>
      {potion && (
        <p className="result-card__potion">
          <PixelIcon name="potion" scale={3} className="result-card__potion-icon" style={{ filter: `drop-shadow(0 0 6px ${potion.color})` }} /> You brewed a <strong>{potion.name}</strong>
        </p>
      )}

      {nothing ? (
        <p className="note">Study for at least one minute to earn XP and gold.</p>
      ) : (
        <ul className="rewards">
          <PixelPanel as="li" variant="paper" className="reward reward--xp">
            <span className="reward__icon" aria-hidden="true">
              <PixelIcon name="xp" scale={4} />
            </span>
            <span className="reward__value">+{result.xp} XP</span>
            {result.bonusXp > 0 && <span className="reward__note">includes +{result.bonusXp} focus bonus</span>}
            {halved && <span className="reward__note reward__note--penalty">{pct}% kept for ending early</span>}
          </PixelPanel>
          <PixelPanel as="li" variant="paper" className="reward reward--gold">
            <span className="reward__icon" aria-hidden="true">
              <PixelIcon name="coin" scale={4} />
            </span>
            <span className="reward__value">+{result.gold} gold</span>
            {halved && <span className="reward__note reward__note--penalty">{pct}% kept for ending early</span>}
          </PixelPanel>
        </ul>
      )}

      {leveled && (
        <p className="level-up" role="status">
          <PixelIcon name="star" scale={3} /> Level up! You are now level {result.levelAfter}
        </p>
      )}
      {halved && <p className="note">Ending early halves your rewards. Finish the full session to keep everything, brew a potion and earn the focus bonus.</p>}
      {xpUnspent > 0 && <p className="note">You have {xpUnspent} XP to invest in spells at the Library.</p>}

      <div className="modal__actions modal__actions--stack">
        {nothing ? (
          <PixelButton variant="gold" icon="back" block onClick={onSkip} autoFocus>
            Back to the lab
          </PixelButton>
        ) : (
          <>
            <PixelButton variant="gold" size="lg" icon="tea" block onClick={onBreak} autoFocus>
              Take a {BREAK_MINUTES}-minute break
            </PixelButton>
            <PixelButton variant="parchment" block onClick={onSkip}>
              Skip break
            </PixelButton>
          </>
        )}
      </div>
    </Modal>
  );
}
