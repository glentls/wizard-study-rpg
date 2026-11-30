/**
 * Static game content: elements, spells, mana upgrades and potions.
 * The meeting asked for two playable elements to start with; the rest show as faded,
 * sealed scrolls so the library already hints at what is coming.
 */

export type ElementId = 'fire' | 'water' | 'earth' | 'air' | 'lightning' | 'shadow';

export interface ElementDef {
  id: ElementId;
  name: string;
  icon: string;
  color: string;
  available: boolean;
  blurb: string;
}

export const ELEMENTS: ElementDef[] = [
  { id: 'fire', name: 'Fire', icon: '🔥', color: '#ff8a3d', available: true, blurb: 'Fierce, bright and impatient. Fire hits hard and fast, and leaves foes burning.' },
  { id: 'water', name: 'Water', icon: '💧', color: '#4cc3ff', available: true, blurb: 'Calm, patient and relentless. Water slows foes, shields you and wears enemies down.' },
  { id: 'earth', name: 'Earth', icon: '🪨', color: '#b49a6a', available: false, blurb: 'Sealed for now.' },
  { id: 'air', name: 'Air', icon: '🌪️', color: '#c8f1ff', available: false, blurb: 'Sealed for now.' },
  { id: 'lightning', name: 'Lightning', icon: '⚡', color: '#ffe14d', available: false, blurb: 'Sealed for now.' },
  { id: 'shadow', name: 'Shadow', icon: '🌑', color: '#a78bfa', available: false, blurb: 'Sealed for now.' },
];

export type UpgradeKind = 'spell' | 'mana' | 'ward';

/** How a spell behaves in the dungeon. Only spells have one. */
export interface BattleDef {
  /** Seconds between casts. */
  cooldown: number;
  /** Mana per cast. */
  mana: number;
  /** One foe, every foe, or the wizard (shields). */
  target: 'single' | 'all' | 'self';
  /** Damage per cast as a multiple of the spell's Power. Burn adds damage over time, so it is above 1. */
  damageMult: number;
  /** Crowd control: share of the fight the wizard can keep walking (slows, knockback). */
  control?: number;
  /** For shields, control comes from the spell's stat instead: stat / this. */
  controlPerStat?: number;
}

export interface UpgradeDef {
  id: string;
  kind: UpgradeKind;
  /** Element for spells; undefined for mana upgrades. */
  element?: ElementId;
  name: string;
  icon: string;
  /** Flavour text: what the spell looks and feels like. */
  description: string;
  /** Its job in one or two words, so spells within an element feel different ("Quick strike", "Shield"). */
  role: string;
  /** What it does in the dungeon, in plain words. */
  effect: string;
  /** XP needed to reach level 1. Later levels cost more (see progression.ts). */
  baseCost: number;
  /** Upgrade that must be learned (level 1+) first. */
  requires?: string;
  /** Highest level. Defaults to MAX_UPGRADE_LEVEL; one-off charms like the Ward stop at 1. */
  maxLevel?: number;
  /** Dungeon behaviour (spells only). */
  battle?: BattleDef;
  /** The number that grows with each level, shown on the spell card. */
  stat: { label: string; base: number; perLevel: number; suffix?: string };
}

export const SPELLS: UpgradeDef[] = [
  // Fire
  {
    id: 'fire-ember', kind: 'spell', element: 'fire', name: 'Ember Spark', icon: '🔥', baseCost: 10,
    description: 'A flicker of flame flicked from the fingertips. Every fire wizard starts here.',
    role: 'Quick strike',
    effect: 'Flicks a spark at the nearest foe about once a second. Cheap on mana, so it never runs dry.',
    battle: { cooldown: 1, mana: 2, target: 'single', damageMult: 1 },
    stat: { label: 'Power', base: 10, perLevel: 3 },
  },
  {
    id: 'fire-lash', kind: 'spell', element: 'fire', name: 'Flame Lash', icon: '🪢', baseCost: 25, requires: 'fire-ember',
    description: 'A whip of living fire that leaves foes smouldering.',
    role: 'Burn',
    effect: 'Lashes the nearest foe and sets it burning, which doubles the damage over time. Casts every 3 seconds.',
    battle: { cooldown: 3, mana: 6, target: 'single', damageMult: 2 },
    stat: { label: 'Power', base: 22, perLevel: 5 },
  },
  {
    id: 'fire-phoenix', kind: 'spell', element: 'fire', name: 'Phoenix Flare', icon: '🐦‍🔥', baseCost: 50, requires: 'fire-lash',
    description: 'Summon a blazing phoenix that dives through everything in its path.',
    role: 'Area blast',
    effect: 'Dives through every foe at once. Superb on crowded floors, weaker against a lone boss, and hungry for mana.',
    battle: { cooldown: 7, mana: 18, target: 'all', damageMult: 1 },
    stat: { label: 'Power', base: 40, perLevel: 8 },
  },
  // Water
  {
    id: 'water-bubble', kind: 'spell', element: 'water', name: 'Bubble Shot', icon: '🫧', baseCost: 10,
    description: 'A pressurised bubble that pops with surprising force.',
    role: 'Quick strike',
    effect: 'A cheap bolt that also slows its target, so foes block your path a little less (+8% walking while fighting).',
    battle: { cooldown: 1.2, mana: 2, target: 'single', damageMult: 1, control: 0.08 },
    stat: { label: 'Power', base: 9, perLevel: 3 },
  },
  {
    id: 'water-mist', kind: 'spell', element: 'water', name: 'Mist Veil', icon: '🌫️', baseCost: 25, requires: 'water-bubble',
    description: 'Wrap yourself in a cool mist that turns attacks aside.',
    role: 'Shield',
    effect: 'A cool mist pushes foes back so you keep walking while you fight. It deals no damage, so pair it with a strike.',
    battle: { cooldown: 8, mana: 10, target: 'self', damageMult: 0, controlPerStat: 150 },
    stat: { label: 'Shield', base: 15, perLevel: 4 },
  },
  {
    id: 'water-tide', kind: 'spell', element: 'water', name: 'Tidal Surge', icon: '🌊', baseCost: 50, requires: 'water-mist',
    description: 'Call a towering wave down on the battlefield.',
    role: 'Area wave',
    effect: 'Crashes over every foe and knocks them back (+10% walking while fighting).',
    battle: { cooldown: 7, mana: 16, target: 'all', damageMult: 1, control: 0.1 },
    stat: { label: 'Power', base: 38, perLevel: 8 },
  },
];

export const MANA_UPGRADES: UpgradeDef[] = [
  {
    id: 'mana-pool', kind: 'mana', name: 'Mana Pool', icon: '🔮', baseCost: 15,
    description: 'Deepen your well of mana so you can cast more before resting.',
    role: 'Capacity',
    effect: 'A deeper pool lets a mana-hungry loadout overspend for longer before its spells slow down.',
    stat: { label: 'Max mana', base: 100, perLevel: 10 },
  },
  {
    id: 'mana-flow', kind: 'mana', name: 'Mana Flow', icon: '💫', baseCost: 15,
    description: 'Mana returns to you faster between casts.',
    role: 'Regeneration',
    effect: 'Mana comes back faster, so your three spells can keep casting at full speed.',
    stat: { label: 'Regen per turn', base: 5, perLevel: 1 },
  },
  {
    id: 'mana-focus', kind: 'mana', name: 'Arcane Focus', icon: '🧿', baseCost: 30, requires: 'mana-pool',
    description: 'Channel mana more efficiently, making every spell cheaper.',
    role: 'Efficiency',
    effect: 'Every spell you cast costs less mana.',
    stat: { label: 'Spell cost', base: -3, perLevel: -2, suffix: '%' },
  },
];

/**
 * The Ward of Immunity: a one-off charm that keeps the wizard from falling in the dungeon.
 * Learning it is what opens the portal, so every player studies a little before exploring.
 */
export const WARD: UpgradeDef = {
  id: 'ward-immunity', kind: 'ward', name: 'Ward of Immunity', icon: '🛡️', baseCost: 30, maxLevel: 1,
  description: 'An old warding charm. Nothing in the dungeon can truly harm you while it holds.',
  role: 'Opens the portal',
  effect: 'Your wizard can never fall in the dungeon: foes can only slow you down. Learning it opens the portal on the island.',
  stat: { label: 'Protection', base: 100, perLevel: 0, suffix: '%' },
};

export const ALL_UPGRADES: UpgradeDef[] = [...SPELLS, ...MANA_UPGRADES, WARD];

const UPGRADE_INDEX = new Map(ALL_UPGRADES.map((u) => [u.id, u]));

export function getUpgrade(id: string): UpgradeDef | undefined {
  return UPGRADE_INDEX.get(id);
}

export function spellsFor(element: ElementId): UpgradeDef[] {
  return SPELLS.filter((s) => s.element === element);
}

export function elementDef(id: ElementId): ElementDef {
  return ELEMENTS.find((e) => e.id === id)!;
}

/** Potions brewed at the end of a completed session. Longer sessions brew rarer potions. */
export type PotionId = 'minor' | 'focus' | 'clarity' | 'grand';

export interface PotionDef {
  id: PotionId;
  name: string;
  color: string;
  minMinutes: number;
}

export const POTIONS: PotionDef[] = [
  { id: 'minor', name: 'Minor Focus Draught', color: '#7dd3fc', minMinutes: 0 },
  { id: 'focus', name: 'Focus Elixir', color: '#86efac', minMinutes: 25 },
  { id: 'clarity', name: 'Elixir of Clarity', color: '#c4b5fd', minMinutes: 60 },
  { id: 'grand', name: 'Grand Elixir of Wisdom', color: '#fcd34d', minMinutes: 90 },
];

export function potionFor(minutes: number): PotionDef {
  let best = POTIONS[0]!;
  for (const p of POTIONS) if (minutes >= p.minMinutes) best = p;
  return best;
}

export function potionDef(id: PotionId): PotionDef {
  return POTIONS.find((p) => p.id === id)!;
}
