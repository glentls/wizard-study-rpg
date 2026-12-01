import type { ElementId, UpgradeDef } from '../game/content';
import type { IconName } from '../pixel/icons';

/** Pixel icons standing in for the emoji in content.ts (element and spell glyphs). */
const ELEMENT_ICONS: Record<ElementId, IconName> = {
  fire: 'fire',
  water: 'drop',
  earth: 'leaf',
  air: 'wind',
  lightning: 'bolt',
  shadow: 'portal',
};

const UPGRADE_ICONS: Record<string, IconName> = {
  'fire-ember': 'fire',
  'fire-lash': 'wand',
  'fire-phoenix': 'star',
  'water-bubble': 'drop',
  'water-mist': 'wind',
  'water-tide': 'drop',
  'mana-pool': 'potion',
  'mana-flow': 'sparkle',
  'mana-focus': 'star',
  'ward-immunity': 'shield',
};

export function elementIcon(id: ElementId): IconName {
  return ELEMENT_ICONS[id] ?? 'sparkle';
}

export function upgradeIcon(def: UpgradeDef): IconName {
  return UPGRADE_ICONS[def.id] ?? (def.element ? elementIcon(def.element) : 'sparkle');
}
