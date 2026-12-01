import { useRef, useState, type KeyboardEvent } from 'react';
import { NamePrompt } from '../components/NamePrompt';
import { Modal } from '../components/ui';
import { POTIONS } from '../game/content';
import { duration, hours } from '../game/format';
import { levelFromXp } from '../game/progression';
import { playClick, playHover, playPage } from '../game/sound';
import { themeFor, weekStartOfId } from '../game/dungeon';
import { computeStats, createInitialState, dungeonPosition, dungeonUnlocked } from '../game/state';
import { exportSave, readSaveFile } from '../game/storage';
import { useGame } from '../game/store';
import { PixelIcon, type IconName } from '../pixel/icons';
import { PixelWizard } from '../pixel/characters';
import { PixelBadge, PixelBar, PixelButton, PixelPanel } from '../pixel/PixelUI';
import { PotionSprite } from './profile/PotionSprite';
import type { Nav } from './nav';
import './profile.css';

type Tab = 'wizard' | 'stats' | 'potions' | 'journal' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName; color: string }[] = [
  { id: 'wizard', label: 'Wizard', icon: 'user', color: 'purple' },
  { id: 'stats', label: 'Stats', icon: 'chart', color: 'red' },
  { id: 'potions', label: 'Potions', icon: 'potion', color: 'green' },
  { id: 'journal', label: 'Journal', icon: 'scroll', color: 'blue' },
  { id: 'settings', label: 'Settings', icon: 'gear', color: 'gold' },
];

function rankFor(level: number) {
  if (level >= 20) return 'Archmage';
  if (level >= 12) return 'Sorcerer';
  if (level >= 7) return 'Adept';
  if (level >= 3) return 'Apprentice';
  return 'Novice';
}

/** Profile: an open pixel spellbook. Left page = the wizard, right page = the selected tab. */
export function ProfileScene({ nav }: { nav: Nav }) {
  const { state, dispatch, toast } = useGame();
  const [tab, setTab] = useState<Tab>('wizard');
  const [flip, setFlip] = useState(0);
  const [cheer, setCheer] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lvl = levelFromXp(state.xpTotal);
  const stats = computeStats(state, Date.now());
  const maxDay = Math.max(30, ...stats.last7Days.map((d) => d.minutes));
  const recent = [...state.sessions].reverse().slice(0, 8);
  const potionTotal = POTIONS.reduce((n, p) => n + (state.potions[p.id] ?? 0), 0);

  const selectTab = (t: Tab) => {
    if (t === tab) return;
    playPage();
    setTab(t);
    setFlip((f) => f + 1);
  };

  const onTabKey = (e: KeyboardEvent, i: number) => {
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TABS.length - 1;
    if (j < 0) return;
    e.preventDefault();
    const next = TABS[j];
    if (next) selectTab(next.id);
    tabRefs.current[j]?.focus();
  };

  const toggleNotifications = async (on: boolean) => {
    if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const res = await Notification.requestPermission().catch(() => 'denied' as const);
      if (res !== 'granted') {
        toast('Notifications are blocked in this browser.');
        return;
      }
    }
    if (on && typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      toast('Notifications are blocked in this browser.');
      return;
    }
    dispatch({ type: 'updateSettings', settings: { notifications: on } });
  };

  const importSave = async (file: File | undefined) => {
    if (!file) return;
    const next = await readSaveFile(file, Date.now());
    if (!next) {
      toast("That file isn't a Wizard Study save.");
      return;
    }
    dispatch({ type: 'replace', state: next });
    toast('Save loaded.');
  };

  const statItems: { label: string; value: string; icon: IconName }[] = [
    { label: 'Time studied', value: stats.totalMinutes < 60 ? duration(stats.totalMinutes) : hours(stats.totalMinutes), icon: 'hourglass' },
    { label: 'Sessions completed', value: String(stats.sessionsCompleted), icon: 'check' },
    { label: 'Day streak', value: String(stats.streakDays), icon: 'fire' },
    { label: 'Longest session', value: stats.longestSession ? duration(stats.longestSession) : '-', icon: 'star' },
    { label: 'Spells learned', value: String(stats.spellsLearned), icon: 'book' },
    { label: 'Gold', value: String(state.gold), icon: 'coin' },
  ];

  const demoNote = stats.demoSessions > 0 && (
    <p className="pf-note">
      {stats.demoSessions} demo-speed {stats.demoSessions === 1 ? 'session is' : 'sessions are'} left out of these stats, since they weren't real study time.
    </p>
  );

  const weekChart = (
    <div className="pf-chart" role="img" aria-label={`Minutes studied per day: ${stats.last7Days.map((d) => `${d.label} ${d.minutes}`).join(', ')}`}>
      {stats.last7Days.map((d, i) => (
        <div
          key={d.key}
          className={`pf-chart__col${hoverDay === d.key ? ' is-hot' : ''}`}
          onPointerEnter={() => setHoverDay(d.key)}
          onPointerLeave={() => setHoverDay(null)}
        >
          <span className="pf-chart__tip">{d.minutes > 0 ? duration(d.minutes) : '0m'}</span>
          <div className="pf-chart__well">
            <div className="pf-chart__bar" style={{ height: `${Math.max(d.minutes ? 6 : 0, (d.minutes / maxDay) * 100)}%`, animationDelay: `${i * 60}ms` }} />
          </div>
          <span className="pf-chart__label">{d.label}</span>
        </div>
      ))}
    </div>
  );

  const portrait = (
    <div className="pf-left">
      <div className="pf-portrait" onPointerEnter={() => setCheer(true)} onPointerLeave={() => setCheer(false)}>
        <PixelWizard mode={cheer ? 'cheer' : 'idle'} scale={7} />
      </div>
      <h1 className="pf-name">{state.name}</h1>
      <p className="pf-rank">
        <PixelIcon name="wand" scale={2} /> {rankFor(lvl.level)} - Level {lvl.level}
      </p>
      <PixelBar value={lvl.into} max={lvl.needed} variant="xp" segments={10} label={`Level ${lvl.level} progress`} />
      <p className="pf-small">
        {lvl.needed - lvl.into} XP to level {lvl.level + 1}
      </p>
      <div className="pf-badges">
        <PixelBadge icon="coin" variant="wood" title="Gold">
          {state.gold}
        </PixelBadge>
        <PixelBadge icon="xp" variant="wood" title="Total XP">
          {state.xpTotal} XP
        </PixelBadge>
        <PixelBadge icon="fire" variant="wood" title="Day streak">
          {stats.streakDays}d
        </PixelBadge>
      </div>
      <PixelButton variant="parchment" size="sm" icon="scroll" onClick={() => setRenaming(true)}>
        Change name
      </PixelButton>
    </div>
  );

  let page;
  if (tab === 'wizard') {
    page = (
      <>
        <h2 className="pf-h">Wizard's Record</h2>
        <p>
          Level {lvl.level} wizard - {state.xpTotal} XP earned in total.
        </p>
        <div className="pf-slots pf-slots--3">
          {statItems.slice(0, 3).map((s) => (
            <StatSlot key={s.label} {...s} />
          ))}
        </div>
        <h3 className="pf-sub">This week</h3>
        {weekChart}
      </>
    );
  } else if (tab === 'stats') {
    page = (
      <>
        <h2 className="pf-h">Stats</h2>
        <section className="pf-slots" aria-label="Your stats">
          {statItems.map((s) => (
            <StatSlot key={s.label} {...s} />
          ))}
        </section>
        {demoNote}
        <h3 className="pf-sub">Last 7 days</h3>
        {weekChart}
      </>
    );
  } else if (tab === 'potions') {
    page = (
      <>
        <h2 className="pf-h">Potion collection</h2>
        <p className="pf-small">{potionTotal} brewed in total. Hover a slot for details.</p>
        <ul className="pf-inv">
          {POTIONS.map((p) => {
            const n = state.potions[p.id] ?? 0;
            const req = p.minMinutes ? `${duration(p.minMinutes)}+ session` : 'Any session';
            return (
              <li key={p.id} className={`pf-inv__slot${n ? '' : ' is-empty'}`} tabIndex={0} aria-label={`${p.name}: ${n} owned. ${req}`} onPointerEnter={() => playHover()}>
                <PotionSprite color={p.color} empty={!n} />
                {n > 0 && <span className="pf-inv__count">x{n}</span>}
                <span className="pf-inv__tip" aria-hidden="true">
                  <strong>{p.name}</strong>
                  <span>Owned: {n}</span>
                  <span>{req}</span>
                </span>
                <span className="pf-inv__name" aria-hidden="true">
                  {p.name}
                </span>
              </li>
            );
          })}
        </ul>
      </>
    );
  } else if (tab === 'journal') {
    page = (
      <>
        <h2 className="pf-h">Journal</h2>
        {dungeonUnlocked(state) && <DungeonRecord />}
        {dungeonUnlocked(state) && <h3 className="pf-sub">Study sessions</h3>}
        {recent.length === 0 ? (
          <p className="pf-lined">No sessions yet. Head to the Laboratory to start your first one.</p>
        ) : (
          <ul className="pf-journal">
            {recent.map((s) => (
              <li key={s.id} className="pf-journal__row">
                <span>{new Date(s.endedAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                <span>
                  {duration(s.minutes)}
                  {!s.completed && <em> (ended early)</em>}
                  {s.speed !== 1 && <em> (demo)</em>}
                </span>
                <span className="pf-journal__xp">
                  <PixelIcon name="xp" scale={2} /> +{s.xp} XP
                </span>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  } else {
    page = (
      <>
        <h2 className="pf-h">Settings</h2>
        <Toggle label="Sound effects" icon="bolt" checked={state.settings.sound} onChange={(v) => dispatch({ type: 'updateSettings', settings: { sound: v } })} />
        <Toggle
          label="Notify me when a session or break ends"
          icon="clock"
          hint="Only shows when this tab is in the background."
          checked={state.settings.notifications}
          onChange={(v) => void toggleNotifications(v)}
        />
        <Toggle
          label="Demo speed"
          icon="hourglass"
          hint="One minute passes every second, so you can show the whole loop quickly. Applies to the next session or break. Demo sessions don't count towards your study stats."
          checked={state.settings.demoSpeed}
          onChange={(v) => dispatch({ type: 'updateSettings', settings: { demoSpeed: v }, now: Date.now() })}
        />
        <h3 className="pf-sub">Your save</h3>
        <p className="pf-small">Progress is saved in this browser only. Download a backup to keep it safe or move it to another device.</p>
        <div className="pf-row">
          <PixelButton variant="wood" size="sm" icon="scroll" onClick={() => exportSave(state)}>
            Download save
          </PixelButton>
          <PixelButton variant="wood" size="sm" icon="book" onClick={() => fileRef.current?.click()}>
            Load save
          </PixelButton>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importSave(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          <PixelButton variant="red" size="sm" icon="close" onClick={() => setConfirmReset(true)}>
            Reset progress
          </PixelButton>
        </div>
      </>
    );
  }

  return (
    <div className="pf-desk">
      <div className="pf-top">
        <PixelButton variant="wood" icon="back" onClick={nav.back}>
          Back
        </PixelButton>
      </div>

      <div className="pf-book">
        <div className="pf-tabs" role="tablist" aria-label="Spellbook sections">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`pf-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="pf-panel"
              tabIndex={tab === t.id ? 0 : -1}
              className={`pf-tab pf-tab--${t.color}${tab === t.id ? ' is-active' : ''}`}
              onPointerEnter={() => playHover()}
              onClick={() => {
                playClick();
                selectTab(t.id);
              }}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              <PixelIcon name={t.icon} scale={2} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="pf-spread">
          <PixelPanel variant="paper" className="pf-page pf-page--left">
            {portrait}
          </PixelPanel>
          <div className="pf-spine" aria-hidden="true" />
          <PixelPanel variant="paper" className="pf-page pf-page--right">
            <div key={flip} id="pf-panel" role="tabpanel" aria-labelledby={`pf-tab-${tab}`} className={`pf-right${flip ? ' pf-flip' : ''}`}>
              {page}
            </div>
          </PixelPanel>
        </div>
      </div>

      {renaming && (
        <NamePrompt
          initial={state.name ?? ''}
          title="Change your wizard name"
          onClose={() => setRenaming(false)}
          onSubmit={(name) => {
            dispatch({ type: 'setName', name });
            setRenaming(false);
            toast('Name updated.');
          }}
        />
      )}

      {confirmReset && (
        <Modal title="Reset all progress?" onClose={() => setConfirmReset(false)}>
          <p>This deletes your level, XP, gold, spells, potions and history from this browser. It can't be undone unless you downloaded a save.</p>
          <div className="modal__actions">
            <PixelButton variant="parchment" onClick={() => setConfirmReset(false)} autoFocus>
              Cancel
            </PixelButton>
            <PixelButton
              variant="red"
              onClick={() => {
                dispatch({ type: 'replace', state: createInitialState(Date.now()) });
                setConfirmReset(false);
                nav.go('title');
              }}
            >
              Reset everything
            </PixelButton>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatSlot({ label, value, icon }: { label: string; value: string; icon: IconName }) {
  return (
    <div className="pf-stat">
      <span className="pf-stat__icon">
        <PixelIcon name={icon} scale={3} />
      </span>
      <span className="pf-stat__value">{value}</span>
      <span className="pf-stat__label">{label}</span>
    </div>
  );
}

function Toggle({ label, hint, icon, checked, onChange }: { label: string; hint?: string; icon: IconName; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="pf-toggle" onPointerEnter={() => playHover()}>
      <PixelIcon name={icon} scale={2} />
      <span className="pf-toggle__text">
        <span>{label}</span>
        {hint && <span className="pf-small">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="pf-toggle__input"
        checked={checked}
        onChange={(e) => {
          playClick();
          onChange(e.target.checked);
        }}
      />
      <span className="pf-switch" aria-hidden="true">
        <span className="pf-switch__knob" />
      </span>
    </label>
  );
}

/** Weekly dungeon results, written into the journal: this week's floor, the deepest real week, and past weeks. */
function DungeonRecord() {
  const { state } = useGame();
  const run = dungeonPosition(state, Date.now());
  const past = [...state.dungeon.history].reverse().slice(0, 6);
  const fmtWeek = (id: string) => new Date(weekStartOfId(id)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <>
      <h3 className="pf-sub">Dungeon</h3>
      <div className="pf-row">
        <PixelBadge variant="parchment" icon="portal">
          This week: {run ? `floor ${run.floor} · ${themeFor(run.weekId).name}` : 'not started'}
        </PixelBadge>
        <PixelBadge variant="parchment" icon="star">
          Deepest: {state.dungeon.best} floors
        </PixelBadge>
        <PixelBadge variant="parchment" icon="coin">
          {state.dungeon.coinsEarned} coins earned
        </PixelBadge>
      </div>
      {past.length > 0 && (
        <ul className="pf-journal">
          {past.map((w) => (
            <li key={w.weekId} className="pf-journal__row">
              <span>Week of {fmtWeek(w.weekId)}</span>
              <span>
                {themeFor(w.weekId).name}
                {w.demo && <em> (demo)</em>}
              </span>
              <span className="pf-journal__xp">
                {w.depth} floors · <PixelIcon name="coin" scale={2} /> {w.coins}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
