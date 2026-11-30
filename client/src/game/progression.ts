import {
  COMPLETION_GOLD,
  EARLY_END_REWARD_RATE,
  FOCUS_BONUS_RATE,
  GOLD_PER_MINUTES,
  MAX_UPGRADE_LEVEL,
  UPGRADE_COST_GROWTH,
  XP_PER_MINUTE,
  xpToNextLevel,
} from './config';
import type { UpgradeDef } from './content';

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP needed to finish the current level. */
  needed: number;
}

/** Wizard level comes from lifetime XP. Spending XP in the library never lowers it. */
export function levelFromXp(totalXp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level);
    level += 1;
  }
  return { level, into: remaining, needed: xpToNextLevel(level) };
}

export interface SessionRewards {
  minutes: number;
  baseXp: number;
  bonusXp: number;
  xp: number;
  gold: number;
  /** XP and gold lost to the early-end penalty (0 for completed sessions). */
  penaltyXp: number;
  penaltyGold: number;
}

/**
 * Rewards for a study session. Ending early still pays something for every full minute studied,
 * so real effort is never wiped out, but only half of it (EARLY_END_REWARD_RATE), and only
 * completed sessions get the focus bonus.
 */
export function sessionRewards(minutesStudied: number, completed: boolean): SessionRewards {
  const minutes = Math.max(0, Math.floor(minutesStudied));
  const baseXp = minutes * XP_PER_MINUTE;
  const baseGold = Math.floor(minutes / GOLD_PER_MINUTES);
  if (!completed) {
    const xp = Math.floor(baseXp * EARLY_END_REWARD_RATE);
    const gold = Math.floor(baseGold * EARLY_END_REWARD_RATE);
    return { minutes, baseXp, bonusXp: 0, xp, gold, penaltyXp: baseXp - xp, penaltyGold: baseGold - gold };
  }
  const bonusXp = Math.round(baseXp * FOCUS_BONUS_RATE);
  const gold = baseGold + (minutes > 0 ? COMPLETION_GOLD : 0);
  return { minutes, baseXp, bonusXp, xp: baseXp + bonusXp, gold, penaltyXp: 0, penaltyGold: 0 };
}

/** The most a session of this length could ever have paid, under any past or present rules. Used to repair saves. */
export function maxSessionRewards(minutes: number, completed: boolean): { xp: number; gold: number } {
  const m = Math.max(0, Math.floor(minutes));
  return {
    xp: m * XP_PER_MINUTE + (completed ? Math.round(m * XP_PER_MINUTE * FOCUS_BONUS_RATE) : 0),
    gold: Math.floor(m / GOLD_PER_MINUTES) + (completed && m > 0 ? COMPLETION_GOLD : 0),
  };
}

/** Total XP it costs to take an upgrade from level 0 to `level`, plus `progress` towards the next. */
export function investedIn(def: UpgradeDef, level: number, progress: number): number {
  let total = progress;
  for (let l = 0; l < level; l++) total += upgradeCost(def, l);
  return total;
}

/** XP needed to take an upgrade from `level` to `level + 1`. */
export function upgradeCost(def: UpgradeDef, level: number): number {
  return Math.round(def.baseCost * UPGRADE_COST_GROWTH ** level);
}

export function statAt(def: UpgradeDef, level: number): number {
  if (level <= 0) return 0;
  return def.stat.base + def.stat.perLevel * (level - 1);
}

/** Highest level an upgrade can reach (10 for spells and mana, 1 for one-off charms like the Ward). */
export function maxLevelOf(def: UpgradeDef): number {
  return def.maxLevel ?? MAX_UPGRADE_LEVEL;
}

export function isMaxed(def: UpgradeDef, level: number): boolean {
  return level >= maxLevelOf(def);
}
