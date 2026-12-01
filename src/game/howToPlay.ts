// What the "how to play" card says about each item (no DOM dependencies).
// See design/how-to-play.md.

import { AUTOMATIC_ITEMS, WEAPON_ITEMS } from '../types/game';
import type { ItemDefinition } from '../types/game';
import { TICK_RATE } from './constants';

/** One line per item, by sprite name, for somebody who has never seen it. */
export const ITEM_LINES: Record<string, string> = {
  // Round: they work by themselves
  crossing: 'You can cross your own trail. Other trails still kill.',
  shield: 'Nothing stops you: drive through trails and walls.',
  eraser: 'Wipes every trail off the arena, and unlocks the borders.',
  random_item: 'Everybody swaps places. Or it is another item in disguise: take it to find out.',
  bodyguard_item: 'A satellite orbits you: it stops shots and kills whoever comes close.',
  reverse: 'Your left and right are swapped. Avoid it.',
  automatic_slow: 'You drive slower.',
  automatic_turbo: 'You drive faster.',
  // Square: weapons
  glock: 'Each shot blows a hole in whatever it hits, and kills who is beside it.',
  rifle: 'Bursts for as long as you hold action. Cuts through trails.',
  bomb: 'One missile, a huge blast. Do not fire it at a wall in front of you.',
  lock_borders: 'The edges of the arena become deadly walls, until somebody erases them.',
  shotgun: 'A wide spray at short range.',
  uzi: 'Sprays for as long as you hold action. Short range.',
  turbo: 'Hold action to drive faster.',
  slow: 'Hold action to slow everybody else down.',
};

/** The mystery item is drawn like Swap, so the card tells both under that one icon. */
export const MYSTERY_SPRITE = 'random_item';

export interface ItemEntry {
  name: string;
  sprite: string;
  line: string;
  /** "30 s", "20 shots", or empty for an item that acts at once. */
  amount: string;
}

function amountOf(item: ItemDefinition): string {
  if (item.ammo !== undefined) return item.ammo === 1 ? '1 use' : `${item.ammo} shots`;
  if (item.duration) return `${Math.round(item.duration / TICK_RATE)} s`;
  return '';
}

const entry = (item: ItemDefinition): ItemEntry => ({
  name: item.sprite === MYSTERY_SPRITE ? `${item.name} or mystery` : item.name, sprite: item.sprite, line: ITEM_LINES[item.sprite] ?? '', amount: amountOf(item),
});

/** Every item of the game, as the card lists it. */
export function itemEntries(): { automatic: ItemEntry[]; weapons: ItemEntry[] } {
  return { automatic: AUTOMATIC_ITEMS.map(entry), weapons: WEAPON_ITEMS.map(entry) };
}
