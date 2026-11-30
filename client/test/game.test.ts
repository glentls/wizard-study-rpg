import { describe, expect, it } from 'vitest';
import { BREAK_MINUTES, DEMO_SPEED, MAX_UPGRADE_LEVEL, SESSION_MAX_MINUTES, SESSION_MIN_MINUTES } from '../src/game/config';
import { getUpgrade, potionFor } from '../src/game/content';
import { isOffensive, validateName } from '../src/game/names';
import { levelFromXp, sessionRewards, upgradeCost } from '../src/game/progression';
import {
  breakRemainingMs,
  computeStats,
  createInitialState,
  detectClockJump,
  gameReducer,
  isSessionDue,
  serverClockCorrection,
  investBlock,
  maxInvestAmount,
  sessionProgress,
  upgradeState,
  type GameAction,
  type GameState,
} from '../src/game/state';
import { sanitizeState } from '../src/game/storage';

const T0 = new Date(2026, 10, 11, 9, 0, 0).getTime();
const MIN = 60_000;

function run(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state);
}

function fresh(): GameState {
  return run(createInitialState(T0), { type: 'setName', name: 'Merlin' });
}

const start = (minutes: number, now = T0): GameAction => ({ type: 'startSession', minutes, now, station: 'potion', id: `s-${now}` });

describe('first launch', () => {
  it('starts with no name, level 1 and nothing to spend', () => {
    const s = createInitialState(T0);
    expect(s.name).toBeNull();
    expect(levelFromXp(s.xpTotal).level).toBe(1);
    expect(s.xpUnspent).toBe(0);
    expect(s.gold).toBe(0);
  });

  it('stores a trimmed name and ignores blank names', () => {
    expect(run(createInitialState(T0), { type: 'setName', name: '  Luna  ' }).name).toBe('Luna');
    expect(run(createInitialState(T0), { type: 'setName', name: '   ' }).name).toBeNull();
  });
});

describe('study session', () => {
  it('clamps the slider to 5..120 minutes (max two hours)', () => {
    expect(SESSION_MAX_MINUTES).toBe(120);
    expect(run(fresh(), start(500)).activeSession!.plannedMinutes).toBe(SESSION_MAX_MINUTES);
    expect(run(fresh(), start(1)).activeSession!.plannedMinutes).toBe(SESSION_MIN_MINUTES);
  });

  it('only allows one session at a time', () => {
    const s = run(fresh(), start(25), start(60, T0 + 1000));
    expect(s.activeSession!.plannedMinutes).toBe(25);
  });

  it('does not complete before time is up', () => {
    const s = run(fresh(), start(25), { type: 'completeSession', now: T0 + 24 * MIN });
    expect(s.activeSession).not.toBeNull();
    expect(s.pendingResult).toBeNull();
  });

  it('completes with full rewards, focus bonus and a potion', () => {
    const s = run(fresh(), start(60), { type: 'completeSession', now: T0 + 60 * MIN });
    expect(s.activeSession).toBeNull();
    const r = s.pendingResult!;
    expect(r.completed).toBe(true);
    expect(r.minutes).toBe(60);
    expect(r.xp).toBe(72); // 60 + 20% focus bonus
    expect(r.bonusXp).toBe(12);
    expect(r.gold).toBe(35); // 60/2 + 5 completion gold
    expect(r.potion).toBe('clarity');
    expect(s.xpUnspent).toBe(72);
    expect(s.xpTotal).toBe(72);
    expect(s.gold).toBe(35);
    expect(s.potions.clarity).toBe(1);
    expect(r.levelBefore).toBe(1);
    expect(r.levelAfter).toBe(2);
  });

  it('credits the session at its scheduled end even if the app was closed for hours', () => {
    const s = run(fresh(), start(25), { type: 'completeSession', now: T0 + 6 * 60 * MIN });
    expect(s.pendingResult!.minutes).toBe(25);
    expect(s.sessions[0]!.endedAt).toBe(T0 + 25 * MIN);
  });

  it('allows a full two-hour session', () => {
    const s = run(fresh(), start(120), { type: 'completeSession', now: T0 + 120 * MIN });
    expect(s.pendingResult).toMatchObject({ minutes: 120, xp: 144, gold: 65, completed: true });
  });

  it('ending early halves the XP and gold for full minutes, with no bonus or potion', () => {
    const s = run(fresh(), start(45), { type: 'endSessionEarly', now: T0 + 20.7 * MIN });
    const r = s.pendingResult!;
    expect(r.completed).toBe(false);
    expect(r.minutes).toBe(20);
    expect(r.xp).toBe(10); // half of 20
    expect(r.bonusXp).toBe(0);
    expect(r.gold).toBe(5); // half of 20/2
    expect(r.potion).toBeNull();
    expect(s.potions).toEqual({});
  });

  it('rounds the halved rewards down', () => {
    expect(sessionRewards(7, false)).toMatchObject({ xp: 3, gold: 1, penaltyXp: 4, penaltyGold: 2 });
    expect(sessionRewards(25, true)).toMatchObject({ penaltyXp: 0, penaltyGold: 0 });
  });

  it('holding "end" after the time is already up still pays in full', () => {
    const s = run(fresh(), start(25), { type: 'endSessionEarly', now: T0 + 25 * MIN + 500 });
    expect(s.pendingResult).toMatchObject({ completed: true, xp: 30 });
  });

  it('ending under a minute earns nothing and offers no break', () => {
    let s = run(fresh(), start(25), { type: 'endSessionEarly', now: T0 + 30_000 });
    expect(s.pendingResult!.xp).toBe(0);
    s = run(s, { type: 'acknowledgeResult', takeBreak: true, now: T0 + MIN });
    expect(s.breakEndsAt).toBeNull();
  });

  it('reports sand progress from 0 to 1', () => {
    const s = run(fresh(), start(30)).activeSession!;
    expect(sessionProgress(s, T0)).toBe(0);
    expect(sessionProgress(s, T0 + 15 * MIN)).toBeCloseTo(0.5);
    expect(sessionProgress(s, T0 + 99 * MIN)).toBe(1);
  });

  it('demo speed makes one minute pass per second', () => {
    let s = run(fresh(), { type: 'updateSettings', settings: { demoSpeed: true } }, start(25));
    expect(s.activeSession!.speed).toBe(60);
    s = run(s, { type: 'completeSession', now: T0 + 25_000 });
    expect(s.pendingResult!.minutes).toBe(25);
    expect(s.pendingResult!.speed).toBe(DEMO_SPEED);
  });

  it('remembers the last chosen duration for the slider', () => {
    expect(run(fresh(), start(40)).settings.lastSessionMinutes).toBe(40);
  });
});

describe('break', () => {
  const done = () => run(fresh(), start(25), { type: 'completeSession', now: T0 + 25 * MIN });

  it(`starts a ${BREAK_MINUTES}-minute break when chosen`, () => {
    const s = run(done(), { type: 'acknowledgeResult', takeBreak: true, now: T0 + 26 * MIN });
    expect(s.pendingResult).toBeNull();
    expect(s.breakEndsAt).toBe(T0 + 26 * MIN + BREAK_MINUTES * MIN);
  });

  it('shows break time in break minutes, even at demo speed', () => {
    const demo = run(fresh(), { type: 'updateSettings', settings: { demoSpeed: true } }, start(25), { type: 'completeSession', now: T0 + 25_000 });
    const s = run(demo, { type: 'acknowledgeResult', takeBreak: true, now: T0 + 30_000 });
    expect(breakRemainingMs(s, T0 + 30_000)).toBe(BREAK_MINUTES * MIN);
    expect(breakRemainingMs(s, T0 + 35_000)).toBe(5 * MIN);
  });

  it('can be skipped up front or mid-way', () => {
    expect(run(done(), { type: 'acknowledgeResult', takeBreak: false, now: T0 }).breakEndsAt).toBeNull();
    const s = run(done(), { type: 'acknowledgeResult', takeBreak: true, now: T0 }, { type: 'skipBreak' });
    expect(s.breakEndsAt).toBeNull();
  });

  it('is cancelled by starting the next session', () => {
    const s = run(done(), { type: 'acknowledgeResult', takeBreak: true, now: T0 + 26 * MIN }, start(25, T0 + 27 * MIN));
    expect(s.breakEndsAt).toBeNull();
    expect(s.activeSession).not.toBeNull();
  });

  it('cannot start a new session until the result has been seen', () => {
    const s = run(done(), start(25, T0 + 26 * MIN));
    expect(s.activeSession).toBeNull();
  });
});

describe('library: investing XP', () => {
  const withXp = (xp: number): GameState => ({ ...fresh(), xpTotal: xp, xpUnspent: xp });
  const ember = getUpgrade('fire-ember')!;

  it('"Invest 1" adds one XP to the bar', () => {
    const s = run(withXp(5), { type: 'invest', id: 'fire-ember', amount: 1, now: T0 });
    expect(upgradeState(s, 'fire-ember')).toEqual({ level: 0, progress: 1 });
    expect(s.xpUnspent).toBe(4);
  });

  it('"Invest max" fills exactly to the next level, then the bar resets to empty', () => {
    const cost0 = upgradeCost(ember, 0);
    const s = run(withXp(100), { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    expect(upgradeState(s, 'fire-ember')).toEqual({ level: 1, progress: 0 });
    expect(s.xpUnspent).toBe(100 - cost0);
  });

  it('"Invest max" uses all remaining XP when it is not enough to level', () => {
    const s = run(withXp(4), { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    expect(upgradeState(s, 'fire-ember')).toEqual({ level: 0, progress: 4 });
    expect(s.xpUnspent).toBe(0);
  });

  it('pressing max repeatedly levels up one level at a time', () => {
    let s = withXp(1000);
    for (let i = 0; i < 3; i++) s = run(s, { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    expect(upgradeState(s, 'fire-ember').level).toBe(3);
    expect(s.xpUnspent).toBe(1000 - upgradeCost(ember, 0) - upgradeCost(ember, 1) - upgradeCost(ember, 2));
  });

  it('spending XP never lowers the wizard level', () => {
    const before = levelFromXp(withXp(500).xpTotal).level;
    const s = run(withXp(500), { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    expect(levelFromXp(s.xpTotal).level).toBe(before);
  });

  it('locks later spells until the previous one is learned', () => {
    let s = withXp(500);
    expect(investBlock(s, 'fire-lash')).toBe('requires');
    expect(run(s, { type: 'invest', id: 'fire-lash', amount: 'max', now: T0 })).toBe(s);
    s = run(s, { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    expect(investBlock(s, 'fire-lash')).toBeNull();
  });

  it('cannot invest in sealed elements or unknown ids', () => {
    expect(investBlock(withXp(50), 'nope')).toBe('unknown');
    expect(investBlock(withXp(50), 'fire-ember')).toBeNull();
    expect(investBlock(withXp(50), 'water-bubble')).toBeNull();
  });

  it('cannot invest without XP', () => {
    expect(investBlock(fresh(), 'fire-ember')).toBe('no-xp');
    expect(maxInvestAmount(fresh(), 'fire-ember')).toBe(0);
  });

  it('stops at the max level', () => {
    let s = withXp(1_000_000);
    for (let i = 0; i < 20; i++) s = run(s, { type: 'invest', id: 'mana-pool', amount: 'max', now: T0 });
    expect(upgradeState(s, 'mana-pool').level).toBe(10);
    expect(investBlock(s, 'mana-pool')).toBe('maxed');
  });

  it('works for mana scrolls too', () => {
    const s = run(withXp(100), { type: 'invest', id: 'mana-pool', amount: 'max', now: T0 });
    expect(upgradeState(s, 'mana-pool').level).toBe(1);
  });
});

describe('progression numbers', () => {
  it('levels up the wizard on a rising curve', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, into: 0, needed: 50 });
    expect(levelFromXp(50).level).toBe(2);
    expect(levelFromXp(124).level).toBe(2);
    expect(levelFromXp(125).level).toBe(3);
  });

  it('gives a 90-minute session 108 XP and 50 gold', () => {
    expect(sessionRewards(90, true)).toMatchObject({ xp: 108, gold: 50 });
  });

  it('brews rarer potions for longer sessions', () => {
    expect(potionFor(10).id).toBe('minor');
    expect(potionFor(25).id).toBe('focus');
    expect(potionFor(60).id).toBe('clarity');
    expect(potionFor(90).id).toBe('grand');
  });
});

describe('stats', () => {
  it('totals time, completed sessions and the day streak', () => {
    const day = 24 * 60 * MIN;
    let s = fresh();
    for (const offset of [-2 * day, -day, 0]) {
      s = run(s, start(30, T0 + offset), { type: 'completeSession', now: T0 + offset + 30 * MIN }, { type: 'acknowledgeResult', takeBreak: false, now: T0 + offset + 31 * MIN });
    }
    const stats = computeStats(s, T0 + 60 * MIN);
    expect(stats.totalMinutes).toBe(90);
    expect(stats.sessionsCompleted).toBe(3);
    expect(stats.streakDays).toBe(3);
    expect(stats.last7Days).toHaveLength(7);
    expect(stats.last7Days[6]!.minutes).toBe(30);
  });
});

describe('save file', () => {
  it('round-trips through JSON', () => {
    const s = run(fresh(), start(25), { type: 'completeSession', now: T0 + 25 * MIN });
    expect(sanitizeState(JSON.parse(JSON.stringify(s)), T0)).toEqual(s);
  });

  it('rejects junk and repairs bad fields', () => {
    expect(sanitizeState(null, T0)).toBeNull();
    expect(sanitizeState({ version: 2 }, T0)).toBeNull();
    const repaired = sanitizeState({ version: 1, name: 'Xander', xpTotal: -5, gold: 'lots' }, T0)!;
    expect(repaired.name).toBe('Xander');
    expect(repaired.xpTotal).toBe(0);
    expect(repaired.gold).toBe(0);
    expect(repaired.settings.sound).toBe(true);
  });

  it('keeps a running session across a reload', () => {
    const s = run(fresh(), start(25));
    const loaded = sanitizeState(JSON.parse(JSON.stringify(s)), T0 + 5 * MIN)!;
    expect(loaded.activeSession).toEqual(s.activeSession);
  });

  it('keeps legitimately invested spells', () => {
    let s = fresh();
    s = run(s, start(120), { type: 'completeSession', now: T0 + 120 * MIN }, { type: 'acknowledgeResult', takeBreak: false, now: T0 + 121 * MIN });
    for (let i = 0; i < 3; i++) s = run(s, { type: 'invest', id: 'fire-ember', amount: 'max', now: T0 });
    s = run(s, { type: 'invest', id: 'fire-lash', amount: 3, now: T0 });
    expect(sanitizeState(JSON.parse(JSON.stringify(s)), T0 + 200 * MIN)).toEqual(s);
  });
});

describe('stress test: hand-edited saves', () => {
  const legit = () => run(fresh(), start(60), { type: 'completeSession', now: T0 + 60 * MIN }, { type: 'acknowledgeResult', takeBreak: false, now: T0 + 61 * MIN });
  const edit = (patch: (raw: any) => void) => {
    const raw = JSON.parse(JSON.stringify(legit()));
    patch(raw);
    return sanitizeState(raw, T0 + 120 * MIN)!;
  };

  it('cannot push a spell above the level cap', () => {
    const s = edit((raw) => (raw.upgrades = { 'fire-ember': { level: 99, progress: 0 } }));
    expect(upgradeState(s, 'fire-ember').level).toBeLessThanOrEqual(MAX_UPGRADE_LEVEL);
  });

  it('undoes spell levels that cost more XP than was ever earned', () => {
    const s = edit((raw) => (raw.upgrades = { 'fire-ember': { level: 10, progress: 0 }, 'water-tide': { level: 4, progress: 0 } }));
    expect(s.upgrades).toEqual({});
    expect(s.xpUnspent).toBe(s.xpTotal);
  });

  it('drops spells learned out of order, unknown ids and sealed elements', () => {
    const s = edit((raw) => (raw.upgrades = { 'fire-lash': { level: 1, progress: 0 }, 'earth-quake': { level: 1, progress: 0 }, hack: { level: 5, progress: 0 } }));
    expect(s.upgrades).toEqual({});
  });

  it('clamps progress below the cost of the next level', () => {
    const s = edit((raw) => (raw.upgrades = { 'fire-ember': { level: 0, progress: 500 } }));
    expect(upgradeState(s, 'fire-ember').progress).toBe(upgradeCost(getUpgrade('fire-ember')!, 0) - 1);
  });

  it('cannot inflate XP, gold or potions beyond what the session history earned', () => {
    const s = edit((raw) => {
      raw.xpTotal = 1_000_000;
      raw.xpUnspent = 1_000_000;
      raw.gold = 99_999;
      raw.potions = { grand: 50, clarity: 9 };
    });
    expect(s.xpTotal).toBe(72);
    expect(s.xpUnspent).toBe(72);
    expect(s.gold).toBe(35);
    expect(s.potions).toEqual({ clarity: 1 });
  });

  it('cannot make a running session longer than two hours', () => {
    const s = run(fresh(), start(60));
    const raw = JSON.parse(JSON.stringify(s));
    raw.activeSession.plannedMinutes = 600;
    raw.activeSession.speed = 0.01;
    const loaded = sanitizeState(raw, T0)!;
    expect(loaded.activeSession!.plannedMinutes).toBe(SESSION_MAX_MINUTES);
    expect(loaded.activeSession!.speed).toBe(DEMO_SPEED); // an illegal speed is treated as demo, so it never counts as real study
  });

  it('caps a forged session record to the slider range and the reward formula', () => {
    const s = edit((raw) => {
      raw.sessions[0].plannedMinutes = 600;
      raw.sessions[0].minutes = 600;
      raw.sessions[0].xp = 99_999;
      raw.sessions[0].gold = 99_999;
      raw.xpTotal = 99_999;
      raw.gold = 99_999;
    });
    expect(s.sessions[0]!.minutes).toBe(SESSION_MAX_MINUTES);
    expect(s.sessions[0]!.xp).toBe(144);
    expect(s.xpTotal).toBe(144);
    expect(s.gold).toBe(65);
  });

  it('marks a "real-time" record that finished faster than real time as demo speed', () => {
    const s = edit((raw) => (raw.sessions[0].endedAt = raw.sessions[0].startedAt + 60_000));
    expect(s.sessions[0]!.speed).toBe(DEMO_SPEED);
    expect(computeStats(s, T0 + 120 * MIN).totalMinutes).toBe(0);
  });

  it('drops duplicated and overlapping session records', () => {
    const s = edit((raw) => {
      raw.sessions.push({ ...raw.sessions[0] });
      raw.sessions.push({ ...raw.sessions[0], id: 'copy', startedAt: raw.sessions[0].startedAt + MIN });
      raw.xpTotal = 72 * 3;
    });
    expect(s.sessions).toHaveLength(1);
    expect(s.xpTotal).toBe(72);
  });

  it('clears an offensive name so the player is asked again', () => {
    expect(edit((raw) => (raw.name = 'sh1thead')).name).toBeNull();
  });
});

describe('stress test: changing the device clock', () => {
  it('detects a wall-clock jump that the monotonic clock did not see', () => {
    expect(detectClockJump({ wall: T0, mono: 1000 }, { wall: T0 + 250, mono: 1250 })).toBe(0);
    expect(detectClockJump({ wall: T0, mono: 1000 }, { wall: T0 + 90 * MIN + 250, mono: 1250 })).toBe(90 * MIN);
    expect(detectClockJump({ wall: T0, mono: 1000 }, { wall: T0 - 30 * MIN, mono: 1250 })).toBe(-30 * MIN - 250);
  });

  it('moving the clock forward with the app open does not finish the session', () => {
    let s = run(fresh(), start(90));
    const id = s.activeSession!.id;
    // 1 minute of real study, then the clock is moved 90 minutes ahead.
    const jumpAt = T0 + MIN;
    const after = jumpAt + 90 * MIN;
    const jump = detectClockJump({ wall: jumpAt, mono: MIN }, { wall: after, mono: MIN + 250 });
    s = run(s, { type: 'shiftSessionClock', id, ms: jump }, { type: 'completeSession', now: after });
    expect(s.pendingResult).toBeNull();
    expect(isSessionDue(s.activeSession!, after)).toBe(false);
    expect(sessionProgress(s.activeSession!, after)).toBeCloseTo(1 / 90, 2);
  });

  it('the server clock catches a clock moved forward while the app was closed', () => {
    let s = run(fresh(), start(90));
    const id = s.activeSession!.id;
    s = run(s, { type: 'anchorSession', id, serverStartedAt: 5_000_000 });
    // Device says 90 minutes passed; the server says only 2 did.
    const localNow = T0 + 90 * MIN;
    const serverNow = 5_000_000 + 2 * MIN;
    const fix = serverClockCorrection(s.activeSession!, localNow, serverNow);
    expect(fix).toBe(88 * MIN);
    s = run(s, { type: 'shiftSessionClock', id, ms: fix }, { type: 'completeSession', now: localNow });
    expect(s.pendingResult).toBeNull();
  });

  it('the server clock gives back real time the device guard removed (a sleeping laptop)', () => {
    let s = run(fresh(), start(30));
    const id = s.activeSession!.id;
    s = run(s, { type: 'anchorSession', id, serverStartedAt: 5_000_000 }, { type: 'shiftSessionClock', id, ms: 20 * MIN });
    const fix = serverClockCorrection(s.activeSession!, T0 + 30 * MIN, 5_000_000 + 30 * MIN);
    expect(fix).toBe(-20 * MIN);
    s = run(s, { type: 'shiftSessionClock', id, ms: fix }, { type: 'completeSession', now: T0 + 30 * MIN });
    expect(s.pendingResult!.completed).toBe(true);
  });

  it('ignores small disagreements and unanchored sessions', () => {
    const s = run(fresh(), start(30));
    expect(serverClockCorrection(s.activeSession!, T0 + MIN, 0)).toBe(0); // no anchor
    const anchored = run(s, { type: 'anchorSession', id: s.activeSession!.id, serverStartedAt: 1000 });
    expect(serverClockCorrection(anchored.activeSession!, T0 + MIN, 1000 + MIN + 2000)).toBe(0);
  });

  it('anchors a session only once, and only the matching one', () => {
    let s = run(fresh(), start(30));
    s = run(s, { type: 'anchorSession', id: 'other', serverStartedAt: 1 });
    expect(s.activeSession!.serverStartedAt).toBeNull();
    s = run(s, { type: 'anchorSession', id: s.activeSession!.id, serverStartedAt: 1 }, { type: 'anchorSession', id: s.activeSession!.id, serverStartedAt: 2 });
    expect(s.activeSession!.serverStartedAt).toBe(1);
  });
});

describe('stress test: demo speed and stats', () => {
  it('demo-speed sessions earn rewards but are left out of study stats', () => {
    let s = run(fresh(), start(30), { type: 'completeSession', now: T0 + 30 * MIN }, { type: 'acknowledgeResult', takeBreak: false, now: T0 + 31 * MIN });
    s = run(s, { type: 'updateSettings', settings: { demoSpeed: true } }, start(90, T0 + 40 * MIN), { type: 'completeSession', now: T0 + 40 * MIN + 90_000 });
    expect(s.pendingResult!.xp).toBe(108);
    const stats = computeStats(s, T0 + 60 * MIN);
    expect(stats.totalMinutes).toBe(30);
    expect(stats.sessionsCompleted).toBe(1);
    expect(stats.longestSession).toBe(30);
    expect(stats.demoSessions).toBe(1);
  });
});

describe('wizard names', () => {
  it('accepts ordinary names, including ones that contain blocked words inside them', () => {
    for (const name of ['Merlin', 'Luna Lovelace', "D'Artagnan", 'Cassandra', 'Hancock', 'Grape Mage', 'Analyst_9', 'Sussex', 'Nazir', 'Zoë', '小明']) {
      expect(validateName(name)).toEqual({ ok: true, name });
    }
  });

  it('rejects offensive names, including disguised spellings', () => {
    for (const name of ['fuck', 'FuCkFace', 'f.u.c.k', 'fuuuuck', 'sh1t', 'b!tch', 'fück', 'ass', 'a s s', 'Big Dick', 'Nazi Mage', 'nazi', 'k y s', 'dickhead']) {
      expect(isOffensive(name), name).toBe(true);
      expect(validateName(name).ok, name).toBe(false);
    }
  });

  it('enforces length and allowed characters', () => {
    expect(validateName('a').ok).toBe(false);
    expect(validateName('x'.repeat(25)).ok).toBe(false);
    expect(validateName('<script>').ok).toBe(false);
    expect(validateName('-dash').ok).toBe(false);
    expect(validateName('  Many   spaces  ')).toEqual({ ok: true, name: 'Many spaces' });
  });

  it('the reducer refuses a blocked name', () => {
    const s = run(fresh(), { type: 'setName', name: 'shithead' });
    expect(s.name).toBe('Merlin');
  });
});
