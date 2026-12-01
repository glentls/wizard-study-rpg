import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { EnemySprite, enemyCenterY, enemyTopY } from '../components/EnemySprite';
import { FX_MS, SpellFx, type Fx, type FxKind, type Point } from '../components/SpellFx';
import { upgradeIcon } from '../components/spellIcons';
import { Modal } from '../components/ui';
import { WIZARD_CENTER_Y, WIZARD_WAND_TIP, WizardSvg } from '../components/WizardSprite';
import { DEMO_SPEED, DUNGEON_WALK_SECONDS, LOADOUT_SLOTS } from '../game/config';
import { elementDef } from '../game/content';
import {
  ENEMY_NAMES,
  coinsThrough,
  equippableSpells,
  floorSeconds,
  isBossFloor,
  paceOn,
  themeFor,
  waveFor,
  weekEnd,
  weekStartOfId,
  type DungeonRecord,
} from '../game/dungeon';
import { span } from '../game/format';
import { playCoin } from '../game/sound';
import { dungeonPosition, dungeonUnlocked, settleDungeon, upgradeState, wizardPower, type GameState } from '../game/state';
import { useGame, useNow } from '../game/store';
import { PixelIcon, type IconName } from '../pixel/icons';
import { PixelBar, PixelButton, PixelPanel } from '../pixel/PixelUI';
import type { Nav } from './nav';
import './rooms.css';

/** Scene layout (viewBox 1000 x 800). */
const GROUND_Y = 660;
const WIZ_X = 190;
const WIZ_SCALE = 0.95;
const WAND: Point = { x: WIZ_X + WIZARD_WAND_TIP.x * WIZ_SCALE, y: GROUND_Y + WIZARD_WAND_TIP.y * WIZ_SCALE };
const WIZ_CENTER: Point = { x: WIZ_X, y: GROUND_Y + WIZARD_CENTER_Y * WIZ_SCALE };
/** Where enemies stand once they reach the wizard's ward (front first). */
const SLOT_X = [320, 435, 550, 665];
const BOSS_X = 400;
const SPAWN_X = 1110;
/** Enemies appear this far into the walk and reach the wizard when the walk ends. */
const APPEAR_AT = 0.35;
const PUSH_MS = 700;

type Summary = { kind: 'first' } | { kind: 'away'; from: number; to: number; coins: number; lastWeek?: DungeonRecord };

/** What happened since the player last looked: drives the "while you were away" card. */
function summarize(before: GameState, after: GameState): Summary | null {
  const b = before.dungeon.run;
  const a = after.dungeon.run;
  if (!a) return null;
  if (!b) return { kind: 'first' };
  const newWeek = b.weekId !== a.weekId;
  const from = newWeek ? 1 : b.seenFloor;
  if (!newWeek && a.floor - from < 2) return null;
  const history = after.dungeon.history;
  return { kind: 'away', from, to: a.floor, coins: after.gold - before.gold, lastWeek: newWeek ? history[history.length - 1] : undefined };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Phones in portrait get a tighter camera on the fight, since the full room would be tiny. */
function useNarrow(): boolean {
  const query = '(max-width: 520px)';
  const [narrow, setNarrow] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/**
 * The weekly dungeon. The wizard walks on their own; enemies rush in and block the way until the
 * three equipped spells clear them. Everything shown is derived from the run's timestamps
 * (see game/dungeon.ts), so this screen only *draws* progress: watching doesn't change it.
 */
export function DungeonScene({ nav }: { nav: Nav }) {
  const { state, dispatch } = useGame();
  const unlocked = dungeonUnlocked(state);
  const now = useNow(100, unlocked);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [picker, setPicker] = useState<number | null>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const [pushedUntil, setPushedUntil] = useState(0);
  const fxId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const narrow = useNarrow();

  // Step through the portal: start the first run or catch up on the current one, and say what happened.
  const entered = useRef(false);
  useEffect(() => {
    if (!unlocked || entered.current) return;
    entered.current = true;
    const t = Date.now();
    setSummary(summarize(state, settleDungeon(state, t, true)));
    dispatch({ type: 'enterDungeon', now: t });
    // Runs once, on arrival (state is read as it was when the player stepped through).
  }, [unlocked]);

  // While watching: pay coins for cleared floors and remember how far the player has seen.
  useEffect(() => {
    if (!unlocked) return;
    const tick = () => dispatch({ type: 'seeDungeon', now: Date.now() });
    const t = setInterval(tick, 2000);
    return () => {
      clearInterval(t);
      tick();
    };
  }, [unlocked, dispatch]);

  useEffect(() => {
    const set = timers.current;
    return () => set.forEach(clearTimeout);
  }, []);

  const addFx = useCallback((f: Omit<Fx, 'id'>) => {
    const id = ++fxId.current;
    setFx((list) => [...list.slice(-40), { ...f, id }]);
    const t = setTimeout(() => {
      timers.current.delete(t);
      setFx((list) => list.filter((x) => x.id !== id));
    }, FX_MS[f.kind]);
    timers.current.add(t);
  }, []);

  // ---------------------------------------------------------------- derive the picture from the run
  const run = dungeonPosition(state, now);
  const power = wizardPower(state);
  const rate = state.settings.demoSpeed ? DEMO_SPEED : 1;
  const floor = run?.floor ?? 1;
  const weekId = run?.weekId ?? '';
  const wave = run ? waveFor(weekId, floor) : [];
  const theme = themeFor(weekId || '2026-11-30');
  const W = DUNGEON_WALK_SECONDS;
  const T = floorSeconds(floor, power);
  const elapsed = Number.isFinite(T) ? (run?.progress ?? 0) * T : W;
  const walking = elapsed < W;
  const approach = clamp01((elapsed - APPEAR_AT * W) / ((1 - APPEAR_AT) * W));
  const visible = elapsed >= APPEAR_AT * W;
  const phi = Number.isFinite(T) && T > W ? clamp01((elapsed - W) / (T - W)) : 0;
  const n = wave.length;
  const dead = Math.min(n, Math.floor(phi * n + 1e-9));
  const frontHp = clamp01(1 - (phi * n - dead));
  const pushed = now < pushedUntil;
  const front = wave[dead];

  const enemies = wave.map((e, i) => {
    const rank = i - dead;
    const slot = e.boss ? BOSS_X : SLOT_X[Math.max(0, rank)]!;
    const x = slot + (SPAWN_X - slot) * (1 - approach) + (pushed && approach >= 1 ? 40 : 0);
    return { e, i, x, alive: i >= dead && visible, hp: i === dead ? frontHp : 1 };
  });
  const targets: Point[] = enemies.filter((m) => m.alive && m.x < 1000).map((m) => ({ x: m.x, y: GROUND_Y + enemyCenterY(m.e.kind) * m.e.scale }));

  // The cast loop reads the latest picture through a ref, so it never restarts.
  const live = useRef({ targets, contact: false, slots: power.slots, throttle: power.throttle });
  live.current = { targets, contact: !walking && targets.length > 0, slots: power.slots, throttle: power.throttle };

  useEffect(() => {
    const start = performance.now();
    const next = Array.from({ length: LOADOUT_SLOTS }, (_, i) => start + 300 + i * 350);
    const t = setInterval(() => {
      const { targets: tg, contact, slots, throttle } = live.current;
      const at = performance.now();
      slots.forEach((s, i) => {
        if (!s?.def.battle) return;
        const b = s.def.battle;
        if (b.target === 'self' ? !contact : tg.length === 0) return;
        if (at < next[i]!) return;
        next[i] = at + (b.cooldown / Math.max(0.05, throttle)) * 1000 * (0.92 + Math.random() * 0.16);
        const kind = s.def.id as FxKind;
        if (kind === 'water-mist' || kind === 'water-tide') setPushedUntil(Date.now() + PUSH_MS);
        addFx({ kind, from: kind === 'water-mist' ? WIZ_CENTER : WAND, to: b.target === 'all' ? tg : [tg[0]!] });
      });
    }, 100);
    return () => clearInterval(t);
  }, [addFx]);

  // Enemies falling, and coins when a floor is cleared.
  const prev = useRef({ floor, dead });
  const lastCoinSound = useRef(0);
  useEffect(() => {
    const p = prev.current;
    prev.current = { floor, dead };
    if (floor > p.floor) {
      const coins = coinsThrough(floor - 1) - coinsThrough(p.floor - 1);
      addFx({ kind: 'coins', from: WAND, to: [{ x: WIZ_X + 140, y: GROUND_Y - 230 }], label: `+${coins} coins` });
      if (state.settings.sound && Date.now() - lastCoinSound.current > 700) {
        lastCoinSound.current = Date.now();
        playCoin();
      }
    } else if (floor === p.floor && dead > p.dead) {
      for (let i = p.dead; i < dead; i++) {
        const e = wave[i];
        if (e) addFx({ kind: 'poof', from: WAND, to: [{ x: e.boss ? BOSS_X : SLOT_X[0]!, y: GROUND_Y + enemyCenterY(e.kind) * e.scale }] });
      }
    }
  }, [floor, dead, wave, addFx, state.settings.sound]);

  // ---------------------------------------------------------------- not open yet
  if (!unlocked || !run) {
    return (
      <div className="room dungeon rm-room">
        <div className="rm-top">
          <PixelButton variant="wood" size="sm" icon="back" onClick={(e) => nav.go('island', e.currentTarget)}>
            Island
          </PixelButton>
        </div>
        <PixelPanel variant="night" as="p" className="rm-hint">
          <PixelIcon name={unlocked ? 'portal' : 'lock'} scale={2} />
          {unlocked ? 'The portal is opening…' : 'Learn the Ward of Immunity in the Library to enter the dungeon.'}
        </PixelPanel>
      </div>
    );
  }

  const best = Math.max(state.dungeon.best, run.demo ? 0 : run.floor - 1);
  const pace = paceOn(floor, power);
  /** Log scale, so 10%, 1% and 0.1% all look different: full at walking speed, empty at 0.1%. */
  const paceBar = pace > 0 ? clamp01(1 + Math.log10(pace) / 3) : 0;
  const floorLeftMs = Number.isFinite(T) ? (((1 - run.progress) * T) / rate) * 1000 : Infinity;
  const weekLabel = new Date(weekStartOfId(run.weekId)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const learned = equippableSpells((id) => upgradeState(state, id).level);
  const noAttack = power.dpsBoss <= 0;

  return (
    <div className="room dungeon rm-room" style={{ ['--accent' as string]: theme.accent, background: theme.wall[1] }}>
      <svg className="room__svg dungeon__svg" viewBox={narrow ? '60 300 870 480' : '0 0 1000 800'} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${theme.name}, floor ${floor}. Your wizard fights ${n} ${n === 1 ? 'enemy' : 'enemies'}.`}>
        <defs>
          <linearGradient id="dgWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={theme.wall[0]} />
            <stop offset="1" stopColor={theme.wall[1]} />
          </linearGradient>
          <linearGradient id="dgFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={theme.floor} />
            <stop offset="1" stopColor="#0b0710" />
          </linearGradient>
          <radialGradient id="dgTorch">
            <stop offset="0" stopColor={theme.accent} stopOpacity="0.55" />
            <stop offset="1" stopColor={theme.accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Wider than the view box, so wide screens see more corridor instead of an edge. */}
        <rect x={-1000} width={3000} height={800} fill="url(#dgWall)" />
        <rect x={-1000} y={GROUND_Y - 30} width={3000} height={170} fill="url(#dgFloor)" />

        {/* The corridor scrolls past while the wizard walks, and stops when enemies block the way. */}
        <g className={`corridor${walking ? ' corridor--moving' : ''}`}>
          {Array.from({ length: 18 }, (_, i) => {
            const x = (i - 4) * 250;
            return (
              <g key={i}>
                <rect x={x + 60} y={120} width={70} height={GROUND_Y - 150} fill="#000" opacity={0.28} />
                <rect x={x + 54} y={110} width={82} height={24} rx={4} fill="#000" opacity={0.3} />
                <circle cx={x + 95} cy={300} r={70} fill="url(#dgTorch)" className="flicker" />
                <rect x={x + 90} y={300} width={10} height={30} fill="#3f2a1d" />
                <ellipse cx={x + 95} cy={292} rx={8} ry={14} fill={theme.accent} className="flicker" />
                <path d={`M${x} ${GROUND_Y - 30} L${x - 60} 800`} stroke="#000" strokeOpacity={0.25} strokeWidth={3} />
              </g>
            );
          })}
        </g>

        {/* enemies */}
        {enemies.map(
          (m) =>
            m.alive && (
              <g key={`${floor}-${m.i}`} className={`enemy${approach >= 1 ? ' enemy--pressing' : ' enemy--rushing'}`} style={{ transform: `translate(${m.x}px, ${GROUND_Y}px)` }}>
                <g transform={`scale(${m.e.scale * -1} ${m.e.scale})`} style={{ filter: m.e.hue ? `hue-rotate(${m.e.hue}deg)` : undefined }}>
                  <EnemySprite kind={m.e.kind} />
                </g>
                {approach >= 1 && (
                  <g transform={`translate(0 ${enemyTopY(m.e.kind) * m.e.scale - 14})`}>
                    <rect x={m.e.boss ? -80 : -34} y={-5} width={m.e.boss ? 160 : 68} height={10} rx={5} fill="rgba(0,0,0,0.6)" />
                    <rect x={m.e.boss ? -80 : -34} y={-5} width={(m.e.boss ? 160 : 68) * m.hp} height={10} rx={5} fill={m.e.boss ? '#f43f5e' : '#ef4444'} />
                    {m.i === dead && (
                      <text y={-12} textAnchor="middle" className="enemy__level">
                        Lv {m.e.level}
                      </text>
                    )}
                  </g>
                )}
              </g>
            ),
        )}

        {/* the wizard, always behind the Ward of Immunity */}
        <g transform={`translate(${WIZ_X} ${GROUND_Y}) scale(${WIZ_SCALE})`}>
          <WizardSvg mode={walking || noAttack ? 'walk' : 'cast'} warded />
        </g>

        {fx.map((f) => (
          <SpellFx key={f.id} fx={f} groundY={GROUND_Y} />
        ))}
      </svg>

      {/* ---------- UI ---------- */}
      <div className="rm-top dungeon__top">
        <PixelButton variant="wood" size="sm" icon="back" onClick={(e) => nav.go('island', e.currentTarget)}>
          Island
        </PixelButton>
      </div>

      <PixelPanel variant="ornate-night" as="section" className="dungeon-panel px-panel--shadow" aria-label="Dungeon progress">
        <p className="dungeon-panel__theme">
          {theme.name} <span className="muted">· week of {weekLabel}</span>
        </p>
        <p className="dungeon-panel__floor" key={floor}>
          Floor {floor}
          {isBossFloor(floor) && <span className="boss-chip">Boss</span>}
        </p>
        <p className="dungeon-panel__line">
          {front ? `${ENEMY_NAMES[front.kind]} · Lv ${floor}` : `Enemies Lv ${floor}`}
          <span className="muted"> · this floor {Number.isFinite(floorLeftMs) ? `~${span(floorLeftMs)}` : '—'}</span>
        </p>
        <div className="dungeon-panel__pace">
          <span>Pace</span>
          <PixelBar value={paceBar} max={1} variant="green" segments={10} className="dungeon-panel__bar" label={`Pace ${Math.round(pace * 100)}% of walking speed`} />
          <strong>{pace >= 0.995 ? '100%' : pace >= 0.1 ? `${Math.round(pace * 100)}%` : pace >= 0.001 ? `${(pace * 100).toFixed(1)}%` : '<0.1%'}</strong>
        </div>
        <p className="dungeon-panel__line muted small">
          Best {best} · resets in {span(weekEnd(weekStartOfId(run.weekId)) - now)}
          {run.demo && ' · demo run'}
        </p>
      </PixelPanel>

      <section className="loadout" aria-label="Spell loadout">
        <div className="loadout__slots">
          {power.slots.map((s, i) => (
            <button
              key={i}
              type="button"
              className={`loadout__slot${s ? '' : ' loadout__slot--empty'}`}
              style={s?.def.element ? { ['--el' as string]: elementDef(s.def.element).color } : undefined}
              onClick={() => setPicker(i)}
              aria-label={s ? `Slot ${i + 1}: ${s.def.name}, level ${s.level}. Change spell` : `Slot ${i + 1}: empty. Choose a spell`}
            >
              <span className="loadout__icon" aria-hidden="true">
                {s ? <PixelIcon name={upgradeIcon(s.def)} scale={3} /> : '+'}
              </span>
              <span className="loadout__name">{s ? s.def.name : 'Empty'}</span>
              {s && <span className="loadout__lvl">Lv {s.level}</span>}
            </button>
          ))}
        </div>
        <PixelPanel variant="night" as="p" className="loadout__stats">
          {noAttack ? (
            learned.length === 0 ? (
              <>
                No attack spell yet.{' '}
                <button type="button" className="link-btn" onClick={(e) => nav.go('library', e.currentTarget)}>
                  Learn one in the Library
                </button>
              </>
            ) : (
              'Equip an attack spell, or your wizard can’t get past this wave.'
            )
          ) : (
            <>
              <span title="Damage per second on a normal floor">
                <PixelIcon name="wand" scale={2} /> {Math.round(power.dpsCrowd)}/s
              </span>
              <span title="Mana your spells need per second, and how much you regain" className={power.throttle < 1 ? 'warn' : ''}>
                <PixelIcon name="potion" scale={2} /> {power.manaNeed.toFixed(1)} / {power.manaSupply.toFixed(1)}
              </span>
              {power.control > 0 && (
                <span title="Share of each fight you keep walking">
                  <PixelIcon name="wind" scale={2} /> {Math.round(power.control * 100)}%
                </span>
              )}
            </>
          )}
        </PixelPanel>
        {power.throttle < 1 && !noAttack && (
          <p className="loadout__warn">Not enough mana: spells cast at {Math.round(power.throttle * 100)}% speed. Mana Scrolls fix this.</p>
        )}
      </section>

      {picker !== null && (
        <LoadoutPicker
          slot={picker}
          state={state}
          onPick={(id) => {
            const slots = [...state.dungeon.loadout];
            const other = id ? slots.indexOf(id) : -1;
            if (other >= 0) slots[other] = slots[picker] ?? null; // already equipped elsewhere: swap
            slots[picker] = id;
            dispatch({ type: 'setLoadout', slots, now: Date.now() });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}

      {summary?.kind === 'first' && (
        <Modal title="The Weekly Dungeon" onClose={() => setSummary(null)} className="dungeon-intro">
          <p>Your Ward of Immunity holds, so nothing down here can hurt you. Monsters can only <strong>slow you down</strong>.</p>
          <ul className="dungeon-intro__list">
            <IntroItem icon="user">
              Your wizard walks deeper <strong>on their own, all week</strong>, even while the app is closed.
            </IntroItem>
            <IntroItem icon="wand">
              Every floor, enemies rush in. Your <strong>3 equipped spells</strong> clear them. Swap spells any time.
            </IntroItem>
            <IntroItem icon="clock">
              Each floor's enemies are tougher, so you'll go <strong>slower and slower</strong> the deeper you get.
            </IntroItem>
            <IntroItem icon="book">Study to level up your spells, and you'll be faster from that moment on.</IntroItem>
            <IntroItem icon="coin">
              Cleared floors pay coins. The dungeon <strong>resets every Monday</strong>.
            </IntroItem>
          </ul>
          <div className="modal__actions">
            <PixelButton variant="gold" icon="portal" onClick={() => setSummary(null)}>
              Begin the descent
            </PixelButton>
          </div>
        </Modal>
      )}

      {summary?.kind === 'away' && (
        <Modal title={summary.lastWeek ? 'A new dungeon opens' : 'While you were away'} onClose={() => setSummary(null)} className="dungeon-intro">
          {summary.lastWeek && (
            <p>
              Last week your wizard reached <strong>floor {summary.lastWeek.depth + 1}</strong>. This week: <strong>{theme.name}</strong>.
            </p>
          )}
          <p>
            {state.name ?? 'Your wizard'} fought from floor {summary.from} to <strong>floor {summary.to}</strong>
            {summary.coins > 0 && (
              <>
                {' '}
                and earned <strong>{summary.coins} coins</strong>
              </>
            )}
            .
          </p>
          <div className="modal__actions">
            <PixelButton variant="gold" icon="play" onClick={() => setSummary(null)}>
              Watch the fight
            </PixelButton>
          </div>
        </Modal>
      )}
    </div>
  );
}

function LoadoutPicker({ slot, state, onPick, onClose }: { slot: number; state: GameState; onPick: (id: string | null) => void; onClose: () => void }) {
  const learned = equippableSpells((id) => upgradeState(state, id).level);
  const current = state.dungeon.loadout[slot] ?? null;
  return (
    <Modal title={`Slot ${slot + 1}`} onClose={onClose} className="picker">
      {learned.length === 0 ? (
        <p>You haven't learned any spells yet. Study in the Laboratory, then learn one in the Library.</p>
      ) : (
        <ul className="picker__list">
          {learned.map((d) => {
            const s = wizardPower(state, [d.id]).slots[0]!;
            const b = d.battle!;
            const equippedAt = state.dungeon.loadout.indexOf(d.id);
            return (
              <li key={d.id}>
                <button
                  type="button"
                  className={`picker__item${d.id === current ? ' picker__item--current' : ''}`}
                  style={d.element ? { ['--el' as string]: elementDef(d.element).color } : undefined}
                  onClick={() => onPick(d.id)}
                >
                  <span className="picker__icon rm-slot" aria-hidden="true">
                    <PixelIcon name={upgradeIcon(d)} scale={3} />
                  </span>
                  <span className="picker__body">
                    <span className="picker__name">
                      {d.name} <span className="rm-muted">Lv {s.level}</span> <span className="rm-chip">{d.role}</span>
                    </span>
                    <span className="picker__sub">
                      {b.target === 'self' ? 'Shield' : `${Math.round(s.power * b.damageMult)} dmg ${b.target === 'all' ? 'to all' : ''}`} · every {b.cooldown}s · {b.mana} mana
                      {equippedAt >= 0 && equippedAt !== slot && ` · in slot ${equippedAt + 1} (swap)`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="modal__actions">
        {current && (
          <PixelButton variant="red" size="sm" icon="close" onClick={() => onPick(null)}>
            Empty this slot
          </PixelButton>
        )}
        <PixelButton variant="parchment" size="sm" onClick={onClose}>
          Close
        </PixelButton>
      </div>
    </Modal>
  );
}

function IntroItem({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li>
      <PixelIcon name={icon} scale={2} />
      <span>{children}</span>
    </li>
  );
}
