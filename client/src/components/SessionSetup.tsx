import { useState } from 'react';
import { BREAK_MINUTES, EARLY_END_REWARD_RATE, SESSION_MAX_MINUTES, SESSION_MIN_MINUTES, SESSION_STEP_MINUTES } from '../game/config';
import { potionFor } from '../game/content';
import { duration } from '../game/format';
import { sessionRewards } from '../game/progression';
import { PixelIcon } from '../pixel/icons';
import { PixelButton, PixelPanel } from '../pixel/PixelUI';
import { Modal } from './ui';

/**
 * The "Start session" pop-up: one slider for study time (up to 2 hours) and a start button.
 * No spell choices here on purpose. You study first and decide what to level up afterwards.
 */
export function SessionSetup({ initial, demo, onStart, onClose }: { initial: number; demo: boolean; onStart: (minutes: number) => void; onClose: () => void }) {
  const [minutes, setMinutes] = useState(initial);
  const reward = sessionRewards(minutes, true);
  const potion = potionFor(minutes);

  return (
    <Modal title="How long will you study?" onClose={onClose} className="session-setup">
      <PixelPanel variant="night" className="session-setup__display">
        <PixelIcon name="hourglass" scale={4} className="session-setup__glass" />
        <output className="session-setup__time" htmlFor="study-time" aria-live="polite">
          {duration(minutes)}
        </output>
      </PixelPanel>
      <input
        id="study-time"
        className="slider"
        type="range"
        min={SESSION_MIN_MINUTES}
        max={SESSION_MAX_MINUTES}
        step={SESSION_STEP_MINUTES}
        value={minutes}
        onChange={(e) => setMinutes(Number(e.target.value))}
        aria-label="Study time in minutes"
        style={{ ['--fill' as string]: `${((minutes - SESSION_MIN_MINUTES) / (SESSION_MAX_MINUTES - SESSION_MIN_MINUTES)) * 100}%` }}
      />
      <div className="slider__ticks" aria-hidden="true">
        <span>{SESSION_MIN_MINUTES} min</span>
        <span>1 h</span>
        <span>2 h</span>
      </div>

      <PixelPanel as="ul" variant="paper" className="session-setup__info">
        <li>
          <PixelIcon name="xp" scale={2} /> Up to <strong>{reward.xp} XP</strong> and <strong>{reward.gold} gold</strong>
        </li>
        <li>
          <PixelIcon name="potion" scale={2} /> Brews a <strong>{potion.name}</strong> when you finish
        </li>
        <li>
          <PixelIcon name="tea" scale={2} /> A {BREAK_MINUTES}-minute break follows. You can skip it.
        </li>
        <li>
          <PixelIcon name="hourglass" scale={2} /> Ending early keeps only {Math.round(EARLY_END_REWARD_RATE * 100)}% of what you've earned
        </li>
      </PixelPanel>
      {demo && <p className="note">Demo speed is on: one minute passes every second.</p>}

      <div className="modal__actions">
        <PixelButton variant="parchment" onClick={onClose}>
          Not yet
        </PixelButton>
        <PixelButton variant="gold" size="lg" icon="play" onClick={() => onStart(minutes)} autoFocus>
          Start
        </PixelButton>
      </div>
    </Modal>
  );
}
