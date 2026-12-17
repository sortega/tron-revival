// ItemLauncher - Handles item spawning during gameplay

import type { GameItem, ItemCategory, ItemDefinition } from '../types/game';
import { AUTOMATIC_ITEMS, WEAPON_ITEMS, ITEM_SPAWN_MARGIN } from '../types/game';
import { PLAY_WIDTH, PLAY_HEIGHT } from './constants';
import type { Rng } from './rng';

// Numbers of the 2003 build of the original (design/items-and-portals.md)
const INITIAL_ITEM_COUNT = 6;    // plus one per player
const MIN_FIRST_INTERVAL = 100;  // ticks until the first item after those
const MAX_FIRST_INTERVAL = 400;
const MIN_SPAWN_INTERVAL = 200;  // ticks between items from then on
const MAX_SPAWN_INTERVAL = 800;
const SWAP_PERCENT = 24;         // Automatic items that are Swap before the even draw
const MYSTERY_ONE_IN = 7;        // Items disguised as a mystery
/** Weapons by weight (of 121): the original's table, with one more chance for the first. */
export const WEAPON_WEIGHTS: Readonly<Record<string, number>> = {
  glock: 21, rifle: 15, uzi: 20, bomb: 20, lock_borders: 10, shotgun: 15, turbo: 10, slow: 10,
};
const ITEM_HP = 40;              // Items can be shot down

export class ItemLauncher {
  private nextItemId = 0;
  private spawnTimer = 0;
  private nextSpawnInterval = 0;

  constructor(private readonly rng: Rng = Math.random) {}

  // Called at round start - spawns initial batch
  spawnInitialItems(
    items: GameItem[],
    getPlayerPositions: () => { x: number; y: number }[]
  ): void {
    const count = INITIAL_ITEM_COUNT + getPlayerPositions().length;
    for (let i = 0; i < count; i++) {
      const item = this.createItem(getPlayerPositions);
      if (item) {
        items.push(item);
      }
    }
    this.resetSpawnTimer(MIN_FIRST_INTERVAL, MAX_FIRST_INTERVAL);
  }

  // Called each frame during playing phase. As in the original, items keep appearing
  // (one every 200-800 ticks) however many are already lying around.
  tick(
    items: GameItem[],
    getPlayerPositions: () => { x: number; y: number }[]
  ): void {
    this.spawnTimer++;

    if (this.spawnTimer >= this.nextSpawnInterval) {
      const item = this.createItem(getPlayerPositions);
      if (item) {
        items.push(item);
      }
      this.resetSpawnTimer();
    }
  }

  // Reset for new round
  reset(): void {
    this.nextItemId = 0;
    this.spawnTimer = 0;
    this.nextSpawnInterval = 0;
  }

  private resetSpawnTimer(min = MIN_SPAWN_INTERVAL, max = MAX_SPAWN_INTERVAL): void {
    this.spawnTimer = 0;
    this.nextSpawnInterval = min + Math.floor(this.rng() * (max - min + 1));
  }

  /** Which item comes next (design/items-and-portals.md). */
  private drawDefinition(): ItemDefinition | undefined {
    if (this.rng() < 0.5) {
      if (this.rng() * 100 < SWAP_PERCENT) return AUTOMATIC_ITEMS.find(d => d.sprite === 'random_item');
      return AUTOMATIC_ITEMS[Math.floor(this.rng() * AUTOMATIC_ITEMS.length)];
    }
    const total = WEAPON_ITEMS.reduce((sum, d) => sum + (WEAPON_WEIGHTS[d.sprite] ?? 0), 0);
    let roll = this.rng() * total;
    for (const def of WEAPON_ITEMS) {
      roll -= WEAPON_WEIGHTS[def.sprite] ?? 0;
      if (roll < 0) return def;
    }
    return WEAPON_ITEMS[0];
  }

  private createItem(
    getPlayerPositions: () => { x: number; y: number }[]
  ): GameItem | null {
    const itemDef = this.drawDefinition();
    if (!itemDef) return null;
    const category: ItemCategory = itemDef.category;

    // Find valid position
    const position = this.findValidPosition(getPlayerPositions());
    if (!position) return null;

    // One in 7 is a mystery item (shows random_item sprite, triangular collision)
    const mystery = this.rng() * MYSTERY_ONE_IN < 1;

    return {
      id: this.nextItemId++,
      sprite: itemDef.sprite,
      category,
      x: position.x,
      y: position.y,
      active: true,
      hp: ITEM_HP,
      ...(mystery && { mystery }),
    };
  }

  private findValidPosition(
    playerPositions: { x: number; y: number }[]
  ): { x: number; y: number } | null {
    const margin = 20;
    const maxAttempts = 50;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const x = margin + this.rng() * (PLAY_WIDTH - 2 * margin);
      const y = margin + this.rng() * (PLAY_HEIGHT - 2 * margin);

      let tooClose = false;
      for (const pos of playerPositions) {
        const dist = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
        if (dist < ITEM_SPAWN_MARGIN) {
          tooClose = true;
          break;
        }
      }

      if (!tooClose) {
        return { x: Math.floor(x), y: Math.floor(y) };
      }
    }
    return null;
  }
}
