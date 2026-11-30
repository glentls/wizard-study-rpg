/**
 * Every tunable number in the game lives here so balancing never means hunting through UI code.
 * Values follow the design meetings: sessions up to 2 hours, a skippable 10-minute break,
 * rewards (XP + gold) handed out only after studying so there is no decision-making up front.
 */

/** Study-time slider (minutes). Raised from 1.5 to 2 hours in the second iteration round. */
export const SESSION_MIN_MINUTES = 5;
export const SESSION_MAX_MINUTES = 120;
export const SESSION_STEP_MINUTES = 5;
export const SESSION_DEFAULT_MINUTES = 25;

/** The break offered after a session. It is always skippable, like a workout app's rest timer. */
export const BREAK_MINUTES = 10;

/** Rewards. XP is earned per minute studied; finishing the full session adds a focus bonus. */
export const XP_PER_MINUTE = 1;
export const FOCUS_BONUS_RATE = 0.2; // +20% XP for completing the session you planned
export const GOLD_PER_MINUTES = 2; // 1 gold per 2 minutes studied
export const COMPLETION_GOLD = 5;
/** Ending a session early keeps only this share of the XP and gold earned so far. */
export const EARLY_END_REWARD_RATE = 0.5;

/** How long "End session" must be held down, so a stray tap can't end a session by accident. */
export const HOLD_TO_END_MS = 1500;

/** Wizard names: length limits (see names.ts for the content filter). */
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 24;

/**
 * Clock guard. If the device clock moves further than real time did (measured with the
 * monotonic performance clock), the difference is a clock change, not study time.
 */
export const CLOCK_JUMP_TOLERANCE_MS = 30_000;
/** Allowed disagreement between the device clock and the server's clock for one session. */
export const SERVER_CLOCK_TOLERANCE_MS = 5_000;

/** Wizard level curve: XP needed to go from level L to L+1. */
export function xpToNextLevel(level: number): number {
  return 50 + 25 * (level - 1);
}

/** Every library upgrade (spells and mana) shares the same 10-level cap. */
export const MAX_UPGRADE_LEVEL = 10;
/** Cost of each upgrade level grows by this factor. */
export const UPGRADE_COST_GROWTH = 1.5;

/** Demo speed makes one minute pass in one second, so the whole loop can be shown in a pitch. */
export const DEMO_SPEED = 60;

export const SAVE_KEY = 'wizard-study:save:v1';

// ---------------------------------------------------------------------------
// Dungeon (round 3)
// ---------------------------------------------------------------------------

/** Spells the wizard can carry into the dungeon at once. */
export const LOADOUT_SLOTS = 3;
/** Seconds to walk a floor when nothing is in the way. Every floor takes at least this long. */
export const DUNGEON_WALK_SECONDS = 6;
/** Enemies on a normal floor. Every BOSS_EVERY-th floor is a single boss instead. */
export const ENEMIES_PER_FLOOR = 4;
export const BOSS_EVERY = 10;
/** A boss has this many times a normal enemy's HP (it is alone, so area spells hit it once). */
export const BOSS_HP_MULT = 6;
/** Enemy HP on floor 1, and how much it grows per floor. Growth is what makes deep floors exponentially slower. */
export const ENEMY_BASE_HP = 15;
export const ENEMY_HP_GROWTH = 1.09;
/** On a normal floor, area spells hit this many enemies on average (4 at first, fewer as they fall). */
export const AREA_AVG_TARGETS = 2.5;
/** Crowd control (slows, shields, knockback) lets the wizard keep walking while fighting. Capped. */
export const MAX_CONTROL = 0.6;
/** Mana per second every wizard has, before any Mana Scroll. */
export const MANA_BASE_REGEN = 4;
/** Mana Flow's "regen per turn" is converted to regen per second at this rate. */
export const MANA_FLOW_TO_REGEN = 0.5;
/** Mana Pool lets you overspend for a while: the pool counts as if spread over this many seconds of fighting. */
export const MANA_POOL_SPREAD_SECONDS = 60;
/** Coins for clearing a floor: 1 + one more every N floors. Boss floors pay BOSS_COIN_MULT times that. */
export const COINS_FLOOR_STEP = 20;
export const BOSS_COIN_MULT = 5;
/** Safety cap on floors (no real run gets near it; it bounds loops on corrupted saves). */
export const MAX_DUNGEON_FLOOR = 2000;
/** Past weekly runs kept in the save (about 10 years; each is tiny, and save repair needs them to check coins). */
export const DUNGEON_HISTORY_WEEKS = 520;
