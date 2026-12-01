import { useEffect, useRef, useState } from 'react';
import { elementDef, getUpgrade } from '../game/content';
import { maxLevelOf, statAt, upgradeCost } from '../game/progression';
import { playInvest } from '../game/sound';
import { investBlock, maxInvestAmount, upgradeState } from '../game/state';
import { useGame } from '../game/store';
import { PixelIcon } from '../pixel/icons';
import { PixelBadge, PixelBar, PixelButton } from '../pixel/PixelUI';
import { upgradeIcon } from './spellIcons';

/**
 * The zoomed-in view of one spell (or mana upgrade): name, level, XP bar and two buttons.
 * "Invest 1" adds a single XP. "Invest max" adds everything you have, or just enough to reach
 * the next level. After a level up the bar empties, so you can keep pressing to spend a big pile.
 */
export function SpellCard({ id, onBack, closing }: { id: string; onBack: () => void; closing: boolean }) {
  const { state, dispatch } = useGame();
  const def = getUpgrade(id)!;
  const cur = upgradeState(state, id);
  const block = investBlock(state, id);
  const maxLevel = maxLevelOf(def);
  const maxed = cur.level >= maxLevel;
  const cost = maxed ? 0 : upgradeCost(def, cur.level);
  const maxAmount = maxInvestAmount(state, id);
  const color = def.element ? elementDef(def.element).color : '#60a5fa';
  const requiresName = def.requires ? getUpgrade(def.requires)?.name : undefined;

  const [flash, setFlash] = useState(0);
  const prevLevel = useRef(cur.level);
  useEffect(() => {
    if (cur.level > prevLevel.current) setFlash((f) => f + 1);
    prevLevel.current = cur.level;
  }, [cur.level]);

  const invest = (amount: number | 'max') => {
    const toNext = cost - cur.progress;
    const spend = amount === 'max' ? maxAmount : Math.min(amount, toNext, state.xpUnspent);
    if (state.settings.sound) playInvest(spend >= toNext);
    dispatch({ type: 'invest', id, amount, now: Date.now() });
  };

  const fmtStat = (lvl: number) => `${statAt(def, lvl)}${def.stat.suffix ?? ''}`;

  let hint: string | null = null;
  if (block === 'requires') hint = `Learn ${requiresName} first to unlock this.`;
  else if (block === 'no-xp') hint = 'No XP left. Study in the Laboratory to earn more.';
  else if (block === 'maxed') hint = def.kind === 'ward' ? 'Learned! The portal on the island is open.' : 'Mastered! This one is at its highest level.';

  return (
    <section className={`rm-card rm-page${closing ? ' rm-card--closing' : ''}`} style={{ ['--el' as string]: color }} aria-labelledby="spell-card-title">
      <PixelButton variant="parchment" size="sm" icon="back" className="rm-card__back" onClick={onBack}>
        Back to scroll
      </PixelButton>

      <div className="rm-card__hero">
        <span className="rm-card__icon" key={flash} data-flash={flash > 0 || undefined} aria-hidden="true">
          <PixelIcon name={upgradeIcon(def)} scale={6} />
        </span>
        {flash > 0 && (
          <p className="rm-card__levelup" key={`l${flash}`} role="status">
            Level {cur.level}!
          </p>
        )}
      </div>

      <h3 id="spell-card-title" className="rm-card__name">
        {def.name}
      </h3>
      <p className="rm-card__role">
        <span className="rm-chip">{def.role}</span>
        {def.element && <span className="rm-muted"> {elementDef(def.element).name} spell</span>}
        {def.kind === 'mana' && <span className="rm-muted"> Mana scroll</span>}
        {def.kind === 'ward' && <span className="rm-muted"> Warding charm</span>}
      </p>
      <p className="rm-card__desc">{def.description}</p>
      <div className="rm-card__effect">
        <p className="rm-card__effect-title">
          <PixelIcon name="wand" scale={2} /> In the dungeon
        </p>
        <p className="rm-card__effect-text">{def.effect}</p>
        {def.battle && (
          <p className="rm-card__battle">
            <PixelBadge variant="parchment" icon="clock">every {def.battle.cooldown} s</PixelBadge>
            <PixelBadge variant="parchment" icon="potion">{def.battle.mana} mana</PixelBadge>
            <PixelBadge variant="parchment" icon={def.battle.target === 'self' ? 'shield' : 'wand'}>
              {def.battle.target === 'all' ? 'all foes' : def.battle.target === 'self' ? 'you' : 'one foe'}
            </PixelBadge>
          </p>
        )}
      </div>

      <div className="rm-card__level">
        <PixelBadge variant="wood" icon="star">
          {cur.level === 0 ? 'Not learned yet' : `Level ${cur.level}`} / {maxLevel}
        </PixelBadge>
      </div>

      {!maxed && (
        <>
          <PixelBar value={cur.progress} max={cost} variant="element" segments={Math.min(10, cost)} className="rm-card__bar" label={`${cur.progress} of ${cost} XP towards level ${cur.level + 1}`} />
          <p className="rm-card__xp">
            {cur.progress} / {cost} XP to {cur.level === 0 ? 'learn' : `level ${cur.level + 1}`}
          </p>
        </>
      )}

      <p className="rm-card__stat">
        {def.stat.label}: <strong>{cur.level > 0 ? fmtStat(cur.level) : '—'}</strong>
        {!maxed && (
          <>
            {' '}
            <span aria-hidden="true">→</span> <strong className="rm-up-stat">{fmtStat(cur.level + 1)}</strong>
          </>
        )}
      </p>

      <p className="rm-card__wallet">
        <PixelBadge icon="xp">{state.xpUnspent} XP to invest</PixelBadge>
      </p>

      <div className="rm-card__actions">
        <PixelButton variant="wood" sfx={false} disabled={block !== null} onClick={() => invest(1)}>
          Invest 1
        </PixelButton>
        <PixelButton variant="gold" icon="sparkle" sfx={false} disabled={block !== null} onClick={() => invest('max')}>
          Invest max{maxAmount > 0 ? ` (+${maxAmount})` : ''}
        </PixelButton>
      </div>
      {hint && (
        <p className="rm-card__hint">
          <PixelIcon name={block === 'maxed' ? 'check' : block === 'no-xp' ? 'xp' : 'lock'} scale={2} /> {hint}
        </p>
      )}
    </section>
  );
}
