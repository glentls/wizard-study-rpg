import { describe, expect, it } from 'vitest';
import { BOSS_EVERY, DEMO_SPEED, LOADOUT_SLOTS } from '../src/game/config';
import { WARD } from '../src/game/content';
import {
  advance,
  coinsThrough,
  computePower,
  floorSeconds,
  isBossFloor,
  isWeekId,
  paceOn,
  waveFor,
  weekEnd,
  weekIdOf,
  weekStart,
} from '../src/game/dungeon';
import { createInitialState, dungeonPosition, dungeonUnlocked, gameReducer, upgradeState, wizardPower, type GameAction, type GameState } from '../src/game/state';
import { sanitizeState } from '../src/game/storage';

/** Monday 30 Nov 2026, 09:00 local time. */
const T0 = new Date(2026, 10, 30, 9, 0, 0).getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);

/** A named wizard with plenty of XP to spend (the reducer doesn't care where XP came from). */
function rich(xp = 5000): GameState {
  return { ...run(createInitialState(T0), { type: 'setName', name: 'Merlin' }), xpTotal: xp, xpUnspent: xp };
}

/** Learns the Ward plus the given spells (to level 1 unless a level is given). */
function wizard(spells: Record<string, number> = { 'fire-ember': 1 }, now = T0): GameState {
  let s = run(rich(), { type: 'invest', id: WARD.id, amount: 'max', now });
  for (const [id, level] of Object.entries(spells)) {
    for (let i = 0; i < level; i++) s = run(s, { type: 'invest', id, amount: 'max', now });
  }
  return s;
}

const enter = (now = T0): GameAction => ({ type: 'enterDungeon', now });

describe('weeks', () => {
  it('start on Monday 00:00 local time and end a week later', () => {
    const wed = new Date(2026, 11, 2, 15, 30).getTime();
    expect(new Date(weekStart(wed)).getDay()).toBe(1);
    expect(weekIdOf(wed)).toBe('2026-11-30');
    expect(weekEnd(wed)).toBe(new Date(2026, 11, 7).getTime());
    expect(weekIdOf(new Date(2026, 11, 6, 23, 59).getTime())).toBe('2026-11-30');
    expect(weekIdOf(new Date(2026, 11, 7, 0, 0).getTime())).toBe('2026-12-07');
  });

  it('recognises valid week ids only', () => {
    expect(isWeekId('2026-11-30')).toBe(true);
    expect(isWeekId('2026-12-01')).toBe(false); // a Tuesday
    expect(isWeekId('nope')).toBe(false);
  });
});

describe('unlocking the dungeon', () => {
  it('stays sealed until the Ward of Immunity is learned', () => {
    const s = run(rich(), { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 }, enter());
    expect(dungeonUnlocked(s)).toBe(false);
    expect(s.dungeon.run).toBeNull();
  });

  it('the Ward is a one-level charm costing one Pomodoro of XP', () => {
    const s = run(rich(30), { type: 'invest', id: WARD.id, amount: 'max', now: T0 });
    expect(upgradeState(s, WARD.id).level).toBe(1);
    expect(s.xpUnspent).toBe(0);
    expect(dungeonUnlocked(s)).toBe(true);
    const again = run({ ...s, xpUnspent: 100 }, { type: 'invest', id: WARD.id, amount: 'max', now: T0 });
    expect(again.xpUnspent).toBe(100); // can't go past level 1
  });

  it('the first visit starts the run now and equips the learned spells', () => {
    const s = run(wizard({ 'fire-ember': 1, 'water-bubble': 1 }), enter());
    expect(s.dungeon.run).toMatchObject({ weekId: '2026-11-30', startedAt: T0, floor: 1 });
    expect(s.dungeon.loadout.filter(Boolean).sort()).toEqual(['fire-ember', 'water-bubble']);
    expect(s.dungeon.loadout).toHaveLength(LOADOUT_SLOTS);
  });
});

describe('getting slower deeper down', () => {
  const p = computePower((id) => (id === 'fire-ember' ? 1 : 0), ['fire-ember', null, null]);

  it('every floor takes at least the walk, and deep floors take exponentially longer', () => {
    expect(floorSeconds(1, p)).toBeGreaterThan(6);
    const t20 = floorSeconds(21, p);
    const t40 = floorSeconds(41, p);
    const t60 = floorSeconds(61, p);
    expect(t40 / t20).toBeGreaterThan(3);
    expect(t60 / t40).toBeGreaterThan(t40 / t20); // the fight part dominates more and more
    expect(paceOn(81, p)).toBeLessThan(paceOn(11, p) / 100);
  });

  it('without an attack spell the wizard is stuck on floor 1 (but never dies)', () => {
    const none = computePower(() => 1, [null, null, null]);
    expect(floorSeconds(1, none)).toBe(Infinity);
    expect(advance({ floor: 1, progress: 0 }, 7 * DAY, none).floor).toBe(1);
  });

  it('boss floors come every 10 floors and waves are the same on every refresh', () => {
    expect(isBossFloor(BOSS_EVERY)).toBe(true);
    expect(waveFor('2026-11-30', 10)).toHaveLength(1);
    expect(waveFor('2026-11-30', 7)).toEqual(waveFor('2026-11-30', 7));
  });

  it('a week of idling gets a beginner deep, and studying gets you deeper', () => {
    const starter = advance({ floor: 1, progress: 0 }, (7 * DAY) / 1000, p).floor;
    const strong = computePower((id) => (id.startsWith('fire') || id.startsWith('mana') ? 10 : 0), ['fire-ember', 'fire-lash', 'fire-phoenix']);
    const deep = advance({ floor: 1, progress: 0 }, (7 * DAY) / 1000, strong).floor;
    expect(starter).toBeGreaterThan(50);
    expect(deep).toBeGreaterThan(starter + 20);
  });
});

describe('the run over time', () => {
  it('keeps going while the app is closed (computed from timestamps)', () => {
    const s = run(wizard(), enter());
    const later = run(s, { type: 'settleDungeon', now: T0 + HOUR });
    expect(later.dungeon.run!.floor).toBeGreaterThan(20);
  });

  it('settling in many small steps lands in the same place as one big step', () => {
    const s = run(wizard({ 'fire-ember': 3, 'fire-lash': 2 }), enter());
    const once = run(s, { type: 'settleDungeon', now: T0 + 2 * DAY });
    let steps = s;
    for (let t = T0; t <= T0 + 2 * DAY; t += 7 * MIN) steps = run(steps, { type: 'settleDungeon', now: t });
    steps = run(steps, { type: 'settleDungeon', now: T0 + 2 * DAY });
    expect(steps.dungeon.run!.floor).toBe(once.dungeon.run!.floor);
    expect(steps.dungeon.run!.progress).toBeCloseTo(once.dungeon.run!.progress, 6);
    expect(steps.gold).toBe(once.gold);
  });

  it('pays coins for cleared floors exactly once', () => {
    const s = run(wizard(), enter(), { type: 'settleDungeon', now: T0 + HOUR });
    const floor = s.dungeon.run!.floor;
    expect(s.gold).toBe(coinsThrough(floor - 1));
    expect(s.dungeon.coinsEarned).toBe(s.gold);
    const again = run(s, { type: 'settleDungeon', now: T0 + HOUR }, { type: 'seeDungeon', now: T0 + HOUR });
    expect(again.gold).toBe(s.gold);
  });

  it('a spell levelled mid-week only speeds up the floors after it', () => {
    const base = run(wizard(), enter());
    const t1 = T0 + DAY;
    const t2 = T0 + 2 * DAY;
    const never = run(base, { type: 'settleDungeon', now: t2 }).dungeon.run!.floor;
    const midweek = run(base, { type: 'invest', id: 'fire-ember', amount: 'max', now: t1 }, { type: 'settleDungeon', now: t2 }).dungeon.run!.floor;
    const early = run(base, { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 }, { type: 'settleDungeon', now: t2 }).dungeon.run!.floor;
    expect(midweek).toBeGreaterThan(never);
    expect(early).toBeGreaterThanOrEqual(midweek);
    // The time before the level-up was settled at the old power.
    const atT1 = run(base, { type: 'settleDungeon', now: t1 }).dungeon.run!.floor;
    const investedAtT1 = run(base, { type: 'invest', id: 'fire-ember', amount: 'max', now: t1 });
    expect(investedAtT1.dungeon.run!.floor).toBe(atT1);
  });

  it('a new week closes last week out at Sunday midnight and starts fresh from Monday 00:00', () => {
    const s = run(wizard(), enter());
    const nextWed = T0 + 9 * DAY;
    const lastWeekDepth = run(s, { type: 'settleDungeon', now: weekEnd(T0) - 1 }).dungeon.run!.floor - 1;
    const n = run(s, { type: 'settleDungeon', now: nextWed });
    expect(n.dungeon.history).toHaveLength(1);
    expect(n.dungeon.history[0]).toMatchObject({ weekId: '2026-11-30', demo: false });
    expect(n.dungeon.history[0]!.depth).toBeGreaterThanOrEqual(lastWeekDepth);
    expect(n.dungeon.best).toBe(n.dungeon.history[0]!.depth);
    expect(n.dungeon.run).toMatchObject({ weekId: '2026-12-07', startedAt: weekStart(nextWed) });
    expect(n.dungeon.run!.floor).toBeGreaterThan(1);
    expect(n.gold).toBe(n.dungeon.history[0]!.coins + n.dungeon.run!.coinsPaid);
  });

  it('ignores the clock going backwards', () => {
    const s = run(wizard(), enter(), { type: 'settleDungeon', now: T0 + HOUR });
    expect(run(s, { type: 'settleDungeon', now: T0 + MIN })).toEqual(s);
    expect(run(s, { type: 'settleDungeon', now: T0 - 30 * DAY })).toEqual(s);
  });

  it('demo speed runs dungeon time 60x faster, and the run no longer counts as a best', () => {
    const s = run(wizard(), enter(), { type: 'updateSettings', settings: { demoSpeed: true }, now: T0 });
    expect(s.dungeon.run!.demo).toBe(true);
    const fast = dungeonPosition(s, T0 + MIN)!.floor;
    const slow = dungeonPosition(run(wizard(), enter()), T0 + DEMO_SPEED * MIN)!.floor;
    expect(fast).toBe(slow);
    const next = run(s, { type: 'settleDungeon', now: T0 + 8 * DAY });
    expect(next.dungeon.history[0]!.demo).toBe(true);
    expect(next.dungeon.best).toBe(0);
  });
});

describe('loadout', () => {
  it('only holds learned spells, each once', () => {
    const s = run(wizard({ 'fire-ember': 1 }), enter(), {
      type: 'setLoadout',
      slots: ['fire-ember', 'fire-ember', 'fire-phoenix'],
      now: T0,
    });
    expect(s.dungeon.loadout).toEqual(['fire-ember', null, null]);
  });

  it('three hungry spells outrun base mana, and Mana Scrolls fix it', () => {
    const fire = { 'fire-ember': 5, 'fire-lash': 5, 'fire-phoenix': 5 };
    const s = run(wizard(fire), enter(), { type: 'setLoadout', slots: ['fire-ember', 'fire-lash', 'fire-phoenix'], now: T0 });
    expect(wizardPower(s).throttle).toBeLessThan(1);
    const flowing = run(s, ...Array.from({ length: 4 }, (): GameAction => ({ type: 'invest', id: 'mana-flow', amount: 'max', now: T0 })));
    expect(wizardPower(flowing).throttle).toBe(1);
    expect(wizardPower(flowing).dpsCrowd).toBeGreaterThan(wizardPower(s).dpsCrowd);
  });

  it('Mist Veil deals no damage but lets the wizard walk through part of each fight', () => {
    const s = run(wizard({ 'water-bubble': 1, 'water-mist': 1 }), enter(), { type: 'setLoadout', slots: ['water-bubble', 'water-mist', null], now: T0 });
    const p = wizardPower(s);
    const noMist = wizardPower(s, ['water-bubble', null, null]);
    expect(p.control).toBeGreaterThan(noMist.control);
    expect(floorSeconds(30, p)).toBeLessThan(floorSeconds(30, noMist));
  });
});

describe('save repair for the dungeon', () => {
  /** Save repair checks XP against real sessions, so this wizard earns theirs with a 2-hour session. */
  const saved = () => {
    const studyStart = T0 - 3 * HOUR;
    let s = run(createInitialState(studyStart), { type: 'setName', name: 'Merlin' });
    s = run(
      s,
      { type: 'startSession', minutes: 120, now: studyStart, station: 'potion', id: 's1' },
      { type: 'completeSession', now: studyStart + 120 * MIN },
      { type: 'acknowledgeResult', takeBreak: false, now: studyStart + 120 * MIN },
      { type: 'invest', id: WARD.id, amount: 'max', now: T0 },
      { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 },
      enter(),
      { type: 'settleDungeon', now: T0 + HOUR },
    );
    return JSON.parse(JSON.stringify(s));
  };

  it('keeps a sound dungeon save as it is', () => {
    const raw = saved();
    const s = sanitizeState(raw, T0 + HOUR)!;
    expect(s.dungeon).toEqual(raw.dungeon);
    expect(s.gold).toBe(raw.gold);
  });

  it('caps gold at study gold plus coins the recorded floors could pay', () => {
    const raw = saved();
    raw.gold = 999_999;
    raw.dungeon.coinsEarned = 999_999;
    raw.dungeon.run.coinsPaid = 999_999;
    const s = sanitizeState(raw, T0 + HOUR)!;
    expect(s.dungeon.run!.coinsPaid).toBe(coinsThrough(s.dungeon.run!.floor - 1));
    expect(s.gold).toBe(65 + s.dungeon.run!.coinsPaid); // 65 gold from the 2-hour session
  });

  it('drops the run without the Ward and cleans a bad loadout', () => {
    const raw = saved();
    delete raw.upgrades[WARD.id];
    raw.dungeon.loadout = ['fire-phoenix', 42, 'fire-ember'];
    const s = sanitizeState(raw, T0 + HOUR)!;
    expect(s.dungeon.run).toBeNull();
    expect(s.dungeon.loadout).toEqual([null, null, 'fire-ember']);
  });

  it('gives old saves (before the dungeon) an empty dungeon', () => {
    const raw = saved();
    delete raw.dungeon;
    const s = sanitizeState(raw, T0)!;
    expect(s.dungeon.run).toBeNull();
    expect(s.dungeon.loadout).toEqual([null, null, null]);
    expect(s.gold).toBe(65); // dungeon coins without a dungeon record are dropped; study gold stays
  });
});
