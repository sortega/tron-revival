// What the "how to play" card says about each item (no DOM dependencies).
// See design/how-to-play.md. The names and lines are in src/locales (item.*), by sprite.

import { t } from '../i18n';
import type { MessageKey } from '../i18n';
import { AUTOMATIC_ITEMS, WEAPON_ITEMS } from '../types/game';
import type { ItemDefinition } from '../types/game';
import { TICK_RATE } from './constants';

/** The mystery item is drawn like Swap, so the card tells both under that one icon. */
export const MYSTERY_SPRITE = 'random_item';

/** The name of an item in the current language. */
export function itemName(sprite: string): string {
  return t(`item.${sprite}` as MessageKey);
}

export interface ItemEntry {
  name: string;
  sprite: string;
  line: string;
  /** "30 s", "20 shots", or empty for an item that acts at once. */
  amount: string;
}

function amountOf(item: ItemDefinition): string {
  if (item.ammo !== undefined) return item.ammo === 1 ? t('item.amount.oneUse') : t('item.amount.shots', { n: item.ammo });
  if (item.duration) return t('item.amount.seconds', { n: Math.round(item.duration / TICK_RATE) });
  return '';
}

const entry = (item: ItemDefinition): ItemEntry => ({
  name: itemName(item.sprite), sprite: item.sprite, line: t(`item.${item.sprite}.line` as MessageKey), amount: amountOf(item),
});

/** Every item of the game, as the card lists it. */
export function itemEntries(): { automatic: ItemEntry[]; weapons: ItemEntry[] } {
  return { automatic: AUTOMATIC_ITEMS.map(entry), weapons: WEAPON_ITEMS.map(entry) };
}
