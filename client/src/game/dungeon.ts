/**
 * The weekly dungeon (round 3). Pure rules, no React.
 *
 * The wizard walks down floor after floor on their own (idle, like Tap Titans). Each floor has a wave of
 * enemies that rush in and block the path until the wizard's three equipped spells clear them.
 * Enemy HP grows by a fixed percentage per floor, so deeper floors take exponentially longer:
 * depth ends up measuring how strong the wizard's spells are, which only studying can raise.
 *
 * Like the study timer, progress is computed from timestamps, not ticks. The run keeps going while
 * the app is closed, and a refresh never loses or double-counts a floor. Whenever the wizard's power
 * changes (a spell levels up, the loadout changes), the run is first "settled" up to that moment,
 * so new power only speeds up the floors that come after it.
 */
import {
  AREA_AVG_TARGETS,
  BOSS_COIN_MULT,
  BOSS_EVERY,
  BOSS_HP_MULT,
  COINS_FLOOR_STEP,
  DUNGEON_WALK_SECONDS,
  ENEMIES_PER_FLOOR,
  ENEMY_BASE_HP,
  ENEMY_HP_GROWTH,
  LOADOUT_SLOTS,
  MANA_BASE_REGEN,
  MANA_FLOW_TO_REGEN,
  MANA_POOL_SPREAD_SECONDS,
  MAX_CONTROL,
  MAX_DUNGEON_FLOOR,
} from './config';
import { getUpgrade, SPELLS, type UpgradeDef } from './content';
import { statAt } from './progression';

// ---------------------------------------------------------------------------
// Weeks. A week runs Monday 00:00 to the next Monday 00:00, local time.
// ---------------------------------------------------------------------------

export function weekStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** "2026-11-30": the date of the week's Monday. Sorts in time order as a string. */
export function weekIdOf(ts: number): string {
  const d = new Date(weekStart(ts));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function weekStartOfId(id: string): number {
  const [y, m, d] = id.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getTime();
}

/** When the week that contains `ts` ends (handles daylight-saving weeks, which aren't 7×24 h). */
export function weekEnd(ts: number): number {
  const d = new Date(weekStart(ts));
  d.setDate(d.getDate() + 7);
  return d.getTime();
}

export function isWeekId(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && weekIdOf(weekStartOfId(v)) === v;
}

// ---------------------------------------------------------------------------
// Seeded randomness, so a week's dungeon is the same on every refresh and every device.
// ---------------------------------------------------------------------------

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Themes and enemies
// ---------------------------------------------------------------------------

export type EnemyKind = 'slime' | 'bat' | 'skeleton' | 'imp' | 'mushroom' | 'wisp';
export type BossKind = 'golem' | 'lich' | 'drake';

export const ENEMY_NAMES: Record<EnemyKind | BossKind, string> = {
  slime: 'Slime',
  bat: 'Cave Bat',
  skeleton: 'Skeleton',
  imp: 'Imp',
  mushroom: 'Sporeling',
  wisp: 'Wisp',
  golem: 'Stone Golem',
  lich: 'Hollow Lich',
  drake: 'Cinder Drake',
};

export interface DungeonTheme {
  id: string;
  name: string;
  /** Wall gradient (top, bottom), floor colour, torch / accent colour. */
  wall: [string, string];
  floor: string;
  accent: string;
  /** Regular enemies that live here (picked at random per enemy). */
  enemies: EnemyKind[];
  boss: BossKind;
}

/** A new theme every week is what makes the weekly refresh visible. */
export const THEMES: DungeonTheme[] = [
  { id: 'catacombs', name: 'Mossy Catacombs', wall: ['#16251c', '#2b3b2a'], floor: '#3a3a2c', accent: '#86efac', enemies: ['slime', 'skeleton', 'mushroom', 'bat'], boss: 'golem' },
  { id: 'crystal', name: 'Crystal Caverns', wall: ['#0c1d33', '#1d3a5c'], floor: '#24344d', accent: '#67e8f9', enemies: ['bat', 'wisp', 'slime', 'imp'], boss: 'golem' },
  { id: 'ember', name: 'Ember Depths', wall: ['#2a0d0a', '#4a1a12'], floor: '#3b2018', accent: '#fb923c', enemies: ['imp', 'bat', 'skeleton', 'wisp'], boss: 'drake' },
  { id: 'crypt', name: 'Sunken Crypt', wall: ['#0f1a2a', '#22304a'], floor: '#28313d', accent: '#93c5fd', enemies: ['skeleton', 'wisp', 'slime', 'mushroom'], boss: 'lich' },
  { id: 'amethyst', name: 'Amethyst Halls', wall: ['#1e0f33', '#38205c'], floor: '#2f2440', accent: '#d8b4fe', enemies: ['imp', 'mushroom', 'wisp', 'bat'], boss: 'lich' },
];

export function themeFor(weekId: string): DungeonTheme {
  return THEMES[hash(`theme:${weekId}`) % THEMES.length]!;
}

export function isBossFloor(floor: number): boolean {
  return floor % BOSS_EVERY === 0;
}

/** HP of one regular enemy on this floor. Enemy level = floor number. */
export function enemyHp(floor: number): number {
  return ENEMY_BASE_HP * ENEMY_HP_GROWTH ** (floor - 1);
}

/** Total HP the wizard has to chew through to clear this floor. */
export function waveHp(floor: number): number {
  return isBossFloor(floor) ? enemyHp(floor) * BOSS_HP_MULT : enemyHp(floor) * ENEMIES_PER_FLOOR;
}

export interface Enemy {
  kind: EnemyKind | BossKind;
  boss: boolean;
  level: number;
  maxHp: number;
  /** Small random size and hue changes so a wave doesn't look like clones. */
  scale: number;
  hue: number;
}

/** The (seeded, so always the same) wave on a floor of this week's dungeon. */
export function waveFor(weekId: string, floor: number): Enemy[] {
  const theme = themeFor(weekId);
  const r = rng(hash(`wave:${weekId}:${floor}`));
  if (isBossFloor(floor)) {
    return [{ kind: theme.boss, boss: true, level: floor, maxHp: waveHp(floor), scale: 1, hue: Math.round(r() * 40 - 20) }];
  }
  return Array.from({ length: ENEMIES_PER_FLOOR }, () => ({
    kind: theme.enemies[Math.floor(r() * theme.enemies.length)]!,
    boss: false,
    level: floor,
    maxHp: enemyHp(floor),
    scale: 0.85 + r() * 0.3,
    hue: Math.round(r() * 60 - 30),
  }));
}

// ---------------------------------------------------------------------------
// Wizard power: what the three equipped spells add up to
// ---------------------------------------------------------------------------

export interface SlotStats {
  def: UpgradeDef;
  level: number;
  power: number;
  /** Damage per second against one target, after the mana throttle. */
  dps: number;
  manaPerSecond: number;
}

export interface WizardPower {
  slots: (SlotStats | null)[];
  /** Effective damage per second on a normal floor (area spells hit several foes) and against a lone boss. */
  dpsCrowd: number;
  dpsBoss: number;
  /** Share of each fight the wizard keeps walking (0 to MAX_CONTROL). */
  control: number;
  manaNeed: number;
  manaSupply: number;
  /** 1 when mana keeps up with the loadout; lower means every spell casts that much slower. */
  throttle: number;
}

/** Spells that can go in a loadout slot (learned spells only). */
export function equippableSpells(levelOf: (id: string) => number): UpgradeDef[] {
  return SPELLS.filter((s) => s.battle && levelOf(s.id) > 0);
}

/**
 * Turns spell levels plus the chosen loadout into combat numbers.
 * Mana: the loadout needs mana per second; the wizard supplies base regen + Mana Flow + a share of
 * Mana Pool. If the need is higher, all spells cast proportionally slower ("throttle").
 */
export function computePower(levelOf: (id: string) => number, loadout: (string | null)[]): WizardPower {
  const focus = statAt(getUpgrade('mana-focus')!, levelOf('mana-focus')); // e.g. -7 (%)
  const costMult = Math.max(0.1, 1 + focus / 100);
  const manaSupply =
    MANA_BASE_REGEN + statAt(getUpgrade('mana-flow')!, levelOf('mana-flow')) * MANA_FLOW_TO_REGEN + statAt(getUpgrade('mana-pool')!, levelOf('mana-pool')) / MANA_POOL_SPREAD_SECONDS;

  const picked = loadout.slice(0, LOADOUT_SLOTS).map((id) => {
    const def = id ? getUpgrade(id) : undefined;
    const level = def ? levelOf(def.id) : 0;
    return def?.battle && level > 0 ? { def, level } : null;
  });
  const manaNeed = picked.reduce((t, p) => t + (p ? (p.def.battle!.mana * costMult) / p.def.battle!.cooldown : 0), 0);
  const throttle = manaNeed > manaSupply ? manaSupply / manaNeed : 1;

  let dpsCrowd = 0;
  let dpsBoss = 0;
  let control = 0;
  const slots = picked.map((p): SlotStats | null => {
    if (!p) return null;
    const b = p.def.battle!;
    const power = statAt(p.def, p.level);
    const dps = b.target === 'self' ? 0 : ((power * b.damageMult) / b.cooldown) * throttle;
    dpsCrowd += b.target === 'all' ? dps * AREA_AVG_TARGETS : dps;
    dpsBoss += dps;
    control += b.controlPerStat ? power / b.controlPerStat : (b.control ?? 0);
    return { def: p.def, level: p.level, power, dps, manaPerSecond: (b.mana * costMult) / b.cooldown };
  });

  for (let i = slots.length; i < LOADOUT_SLOTS; i++) slots.push(null);
  return { slots, dpsCrowd, dpsBoss, control: Math.min(MAX_CONTROL, control), manaNeed, manaSupply, throttle };
}

/** Seconds (at normal speed) it takes to clear a floor: the walk, plus the fight minus whatever control lets you walk through. */
export function floorSeconds(floor: number, p: WizardPower): number {
  const dps = isBossFloor(floor) ? p.dpsBoss : p.dpsCrowd;
  if (dps <= 0) return Infinity;
  return DUNGEON_WALK_SECONDS + (1 - p.control) * (waveHp(floor) / dps);
}

/** How fast the wizard is moving on this floor, as a share of walking speed (1 = nothing slows them down). */
export function paceOn(floor: number, p: WizardPower): number {
  return DUNGEON_WALK_SECONDS / floorSeconds(floor, p);
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export interface DungeonPos {
  /** The floor being fought (1-based). Floors cleared = floor - 1. */
  floor: number;
  /** Share of the current floor done, 0 to <1. Kept as a share so a power change keeps your place. */
  progress: number;
}

/** Moves the wizard forward by `seconds` of dungeon time at a fixed power. */
export function advance(pos: DungeonPos, seconds: number, p: WizardPower): DungeonPos {
  let { floor, progress } = pos;
  let left = Math.max(0, seconds);
  while (left > 0 && floor < MAX_DUNGEON_FLOOR) {
    const t = floorSeconds(floor, p);
    if (!Number.isFinite(t)) break; // no attack spell: the wizard can't get past this wave
    const rest = (1 - progress) * t;
    if (left >= rest) {
      left -= rest;
      floor += 1;
      progress = 0;
    } else {
      progress += left / t;
      left = 0;
    }
  }
  return { floor, progress: Math.min(progress, 0.999999) };
}

// ---------------------------------------------------------------------------
// Coins
// ---------------------------------------------------------------------------

/** Coins for clearing one floor. Deeper floors pay a little more; boss floors pay a lot more. */
export function coinsForFloor(floor: number): number {
  const base = 1 + Math.floor(floor / COINS_FLOOR_STEP);
  return isBossFloor(floor) ? base * BOSS_COIN_MULT : base;
}

/** Coins for clearing floors 1..n. */
export function coinsThrough(floorsCleared: number): number {
  let total = 0;
  for (let f = 1; f <= Math.min(floorsCleared, MAX_DUNGEON_FLOOR); f++) total += coinsForFloor(f);
  return total;
}

// ---------------------------------------------------------------------------
// Saved state
// ---------------------------------------------------------------------------

export interface DungeonRun {
  weekId: string;
  /** When this week's run began (Monday 00:00, or the moment the portal was first opened). */
  startedAt: number;
  /** Progress below is correct as of this moment. */
  checkpointAt: number;
  floor: number;
  progress: number;
  /** Coins already added to the wallet for this run. */
  coinsPaid: number;
  /** Ran at demo speed at some point. Demo runs don't count for personal bests. */
  demo: boolean;
  /** Where the player last saw the wizard, for the "while you were away" summary. */
  seenFloor: number;
}

export interface DungeonRecord {
  weekId: string;
  /** Floors cleared that week. */
  depth: number;
  coins: number;
  demo: boolean;
}

export interface DungeonState {
  run: DungeonRun | null;
  /** Spell ids in the three slots (null = empty). Kept between weeks. */
  loadout: (string | null)[];
  /** Finished weeks, oldest first. */
  history: DungeonRecord[];
  /** Deepest floor ever cleared in a real (non-demo) week. */
  best: number;
  /** All coins the dungeon has paid out, so save repair can tell them apart from study gold. */
  coinsEarned: number;
}

export function createDungeonState(): DungeonState {
  return { run: null, loadout: Array.from({ length: LOADOUT_SLOTS }, () => null), history: [], best: 0, coinsEarned: 0 };
}

export function newRun(weekId: string, at: number, demo: boolean, seenFloor = 1): DungeonRun {
  return { weekId, startedAt: at, checkpointAt: at, floor: 1, progress: 0, coinsPaid: 0, demo, seenFloor };
}
