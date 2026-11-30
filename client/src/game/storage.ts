/**
 * Local save. The meeting agreed: single player for now, no accounts and no cloud database,
 * so progress lives in this browser. Export/import gives players a manual backup in the
 * meantime, so clearing site data does not have to mean losing everything.
 */
import {
  BREAK_MINUTES,
  DEMO_SPEED,
  DUNGEON_HISTORY_WEEKS,
  LOADOUT_SLOTS,
  MAX_DUNGEON_FLOOR,
  SAVE_KEY,
  SESSION_DEFAULT_MINUTES,
  SESSION_MAX_MINUTES,
  SESSION_MIN_MINUTES,
} from './config';
import { ALL_UPGRADES, elementDef, getUpgrade, potionFor, WARD, type PotionId } from './content';
import { coinsThrough, createDungeonState, equippableSpells, isWeekId, weekStartOfId, type DungeonRecord, type DungeonRun, type DungeonState } from './dungeon';
import { validateName } from './names';
import { investedIn, levelFromXp, maxLevelOf, maxSessionRewards, upgradeCost } from './progression';
import { createInitialState, type ActiveSession, type GameState, type SessionRecord, type SessionResult } from './state';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
const int = (v: unknown, fallback: number): number => Math.floor(num(v, fallback));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clampMinutes = (v: unknown) => clamp(Math.round(num(v, SESSION_DEFAULT_MINUTES)), SESSION_MIN_MINUTES, SESSION_MAX_MINUTES);
/** Only real time (1) or demo speed are legal. Anything else is treated as demo, so it can't pad the stats. */
const legalSpeed = (v: unknown) => (v === 1 ? 1 : DEMO_SPEED);

/**
 * Repairs one session record so it can't claim more than the rules allow: length within the
 * slider range, rewards no higher than that length could ever pay, and the right potion.
 * A record that claims real time but finished faster than real time is marked as demo speed.
 */
function sanitizeRecord(r: unknown): SessionRecord | null {
  if (!isObj(r) || typeof r.id !== 'string' || typeof r.startedAt !== 'number' || typeof r.endedAt !== 'number') return null;
  if (!Number.isFinite(r.startedAt) || !Number.isFinite(r.endedAt) || r.endedAt < r.startedAt) return null;
  const plannedMinutes = clampMinutes(r.plannedMinutes);
  const minutes = clamp(int(r.minutes, 0), 0, plannedMinutes);
  const completed = r.completed === true && minutes === plannedMinutes;
  const realMinutes = (r.endedAt - r.startedAt) / 60_000;
  // Older saves have no speed field; a session that took far less real time than it claims ran at demo speed.
  const speed = r.speed === DEMO_SPEED || realMinutes < minutes * 0.9 - 0.5 ? DEMO_SPEED : 1;
  const cap = maxSessionRewards(minutes, completed);
  return {
    id: r.id,
    startedAt: r.startedAt,
    endedAt: r.endedAt,
    plannedMinutes,
    minutes,
    completed,
    xp: Math.min(int(r.xp, 0), cap.xp),
    bonusXp: completed ? Math.min(int(r.bonusXp, 0), cap.xp) : 0,
    gold: Math.min(int(r.gold, 0), cap.gold),
    potion: completed ? potionFor(plannedMinutes).id : null,
    speed,
  };
}

/** Drops duplicate records and records that overlap an earlier one. Two sessions can never run at the same time. */
function dropOverlaps(records: SessionRecord[]): SessionRecord[] {
  const seen = new Set<string>();
  const out: SessionRecord[] = [];
  let lastEnd = -Infinity;
  for (const r of [...records].sort((a, b) => a.startedAt - b.startedAt)) {
    if (seen.has(r.id) || r.startedAt < lastEnd) continue;
    seen.add(r.id);
    out.push(r);
    lastEnd = r.endedAt;
  }
  return out;
}

function sanitizeActiveSession(a: unknown): ActiveSession | null {
  if (!isObj(a) || typeof a.id !== 'string' || typeof a.startedAt !== 'number' || !Number.isFinite(a.startedAt)) return null;
  return {
    id: a.id,
    startedAt: a.startedAt,
    plannedMinutes: clampMinutes(a.plannedMinutes),
    speed: legalSpeed(a.speed),
    station: a.station === 'enchant' ? 'enchant' : 'potion',
    serverStartedAt: typeof a.serverStartedAt === 'number' && Number.isFinite(a.serverStartedAt) ? a.serverStartedAt : null,
  };
}

/**
 * Accepts anything and returns a valid GameState, keeping whatever parts of the input are sound.
 *
 * Totals are cross-checked against the session history, so a hand-edited save can't hold more
 * XP or gold than its sessions earned, spells above the level cap, or a session longer than the
 * slider allows. (A determined player could still forge a consistent history. Only a server can
 * stop that, and it will have to once leaderboards exist.)
 */
export function sanitizeState(raw: unknown, now: number): GameState | null {
  if (!isObj(raw) || raw.version !== 1) return null;
  const base = createInitialState(now);
  const settings = isObj(raw.settings) ? raw.settings : {};

  const records = (Array.isArray(raw.sessions) ? raw.sessions : []).map(sanitizeRecord).filter((r): r is SessionRecord => r !== null);
  const sessions = dropOverlaps(records);
  const earnedXp = sessions.reduce((t, r) => t + r.xp, 0);
  const earnedGold = sessions.reduce((t, r) => t + r.gold, 0);
  const brewed: Partial<Record<PotionId, number>> = {};
  for (const r of sessions) if (r.potion) brewed[r.potion] = (brewed[r.potion] ?? 0) + 1;

  const xpTotal = Math.min(int(raw.xpTotal, 0), earnedXp);

  const potions: GameState['potions'] = {};
  if (isObj(raw.potions)) {
    for (const [id, n] of Object.entries(raw.potions)) {
      const max = brewed[id as PotionId];
      const count = max ? Math.min(int(n, 0), max) : 0;
      if (count > 0) potions[id as PotionId] = count;
    }
  }

  // Upgrades: known ids only, level within the cap, progress below the next level's cost.
  let upgrades: GameState['upgrades'] = {};
  const rawUpgrades = isObj(raw.upgrades) ? raw.upgrades : {};
  for (const def of ALL_UPGRADES) {
    const u = rawUpgrades[def.id];
    if (!isObj(u) || (def.element && !elementDef(def.element).available)) continue;
    const level = clamp(int(u.level, 0), 0, maxLevelOf(def));
    const progress = level >= maxLevelOf(def) ? 0 : clamp(int(u.progress, 0), 0, upgradeCost(def, level) - 1);
    if (level > 0 || progress > 0) upgrades[def.id] = { level, progress };
  }
  // A spell can't be learned before the one it requires (definitions are listed in unlock order).
  for (const def of ALL_UPGRADES) {
    if (def.requires && upgrades[def.id] && (upgrades[def.requires]?.level ?? 0) < 1) delete upgrades[def.id];
  }
  // Nobody can invest more XP than they ever earned. If the upgrades claim that, they were edited: undo them.
  let invested = Object.entries(upgrades).reduce((t, [id, u]) => t + investedIn(getUpgrade(id)!, u.level, u.progress), 0);
  if (invested > xpTotal) {
    upgrades = {};
    invested = 0;
  }

  const dungeon = sanitizeDungeon(raw.dungeon, (id) => upgrades[id]?.level ?? 0);

  // The pending result is always a session in the history, so rebuild it from that record.
  let pendingResult: SessionResult | null = null;
  const p = raw.pendingResult;
  if (isObj(p) && typeof p.id === 'string') {
    const record = sessions.find((r) => r.id === p.id);
    if (record) pendingResult = { ...record, levelBefore: levelFromXp(Math.max(0, xpTotal - record.xp)).level, levelAfter: levelFromXp(xpTotal).level };
  }
  const activeSession = pendingResult ? null : sanitizeActiveSession(raw.activeSession);

  const breakSpeed = raw.breakSpeed === undefined ? 1 : legalSpeed(raw.breakSpeed);
  const breakEndsAt = typeof raw.breakEndsAt === 'number' && Number.isFinite(raw.breakEndsAt) ? Math.min(raw.breakEndsAt, now + (BREAK_MINUTES * 60_000) / breakSpeed) : null;

  const nameCheck = typeof raw.name === 'string' ? validateName(raw.name) : null;
  // Gold comes from study sessions plus dungeon coins, and can't be more than both together.
  const gold = Math.min(int(raw.gold, 0), earnedGold + dungeon.coinsEarned);

  return {
    version: 1,
    name: nameCheck?.ok ? nameCheck.name : null,
    createdAt: num(raw.createdAt, now),
    xpTotal,
    xpUnspent: xpTotal - invested,
    gold,
    upgrades,
    potions,
    sessions,
    activeSession,
    pendingResult,
    breakEndsAt,
    breakSpeed,
    settings: {
      sound: typeof settings.sound === 'boolean' ? settings.sound : base.settings.sound,
      notifications: typeof settings.notifications === 'boolean' ? settings.notifications : false,
      demoSpeed: typeof settings.demoSpeed === 'boolean' ? settings.demoSpeed : false,
      lastSessionMinutes: clampMinutes(settings.lastSessionMinutes),
    },
    dungeon,
  };
}

/**
 * Repairs the dungeon part of a save. Floors stay within the cap, coins can't exceed what the
 * recorded floors pay, and the loadout only holds learned spells. No run without the Ward.
 * (How deep a run got can't be fully checked offline; a leaderboard will need the server to.)
 */
function sanitizeDungeon(raw: unknown, levelOf: (id: string) => number): DungeonState {
  const base = createDungeonState();
  if (!isObj(raw)) return base;

  const learned = new Set(equippableSpells(levelOf).map((d) => d.id));
  const seen = new Set<string>();
  const rawLoadout = Array.isArray(raw.loadout) ? raw.loadout : [];
  const loadout = Array.from({ length: LOADOUT_SLOTS }, (_, i) => {
    const id = rawLoadout[i];
    if (typeof id !== 'string' || !learned.has(id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  });

  const weeks = new Set<string>();
  const history: DungeonRecord[] = [];
  for (const r of Array.isArray(raw.history) ? raw.history : []) {
    if (!isObj(r) || !isWeekId(r.weekId) || weeks.has(r.weekId)) continue;
    weeks.add(r.weekId);
    const depth = clamp(int(r.depth, 0), 0, MAX_DUNGEON_FLOOR - 1);
    history.push({ weekId: r.weekId, depth, coins: Math.min(int(r.coins, 0), coinsThrough(depth)), demo: r.demo === true });
  }
  history.sort((a, b) => (a.weekId < b.weekId ? -1 : 1));
  const trimmed = history.slice(-DUNGEON_HISTORY_WEEKS);

  let run: DungeonRun | null = null;
  const r = raw.run;
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (levelOf(WARD.id) >= 1 && isObj(r) && isWeekId(r.weekId) && !weeks.has(r.weekId) && finite(r.startedAt) && finite(r.checkpointAt)) {
    const floor = clamp(int(r.floor, 1), 1, MAX_DUNGEON_FLOOR);
    const startedAt = Math.max(r.startedAt, weekStartOfId(r.weekId));
    run = {
      weekId: r.weekId,
      startedAt,
      checkpointAt: Math.max(r.checkpointAt, startedAt),
      floor,
      progress: clamp(num(r.progress, 0), 0, 0.999999),
      coinsPaid: Math.min(int(r.coinsPaid, 0), coinsThrough(floor - 1)),
      demo: r.demo === true,
      seenFloor: clamp(int(r.seenFloor, 1), 1, floor),
    };
  }

  const coinsCap = trimmed.reduce((t, h) => t + h.coins, 0) + (run?.coinsPaid ?? 0);
  const realBest = Math.max(0, ...trimmed.filter((h) => !h.demo).map((h) => h.depth));
  return {
    run,
    loadout,
    history: trimmed,
    best: Math.max(realBest, clamp(int(raw.best, 0), 0, MAX_DUNGEON_FLOOR - 1)),
    coinsEarned: Math.min(int(raw.coinsEarned, 0), coinsCap),
  };
}

export function loadState(now: number): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState(now);
    const parsed = sanitizeState(JSON.parse(raw), now);
    if (parsed) return parsed;
    // Keep the unreadable save aside instead of silently destroying it.
    localStorage.setItem(`${SAVE_KEY}:corrupt:${now}`, raw);
  } catch {
    /* storage unavailable or JSON broken: fall through to a fresh game */
  }
  return createInitialState(now);
}

export function saveState(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* private mode or quota: the game keeps running in memory */
  }
}

export function exportSave(state: GameState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `wizard-study-save-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readSaveFile(file: File, now: number): Promise<GameState | null> {
  try {
    return sanitizeState(JSON.parse(await file.text()), now);
  } catch {
    return null;
  }
}
