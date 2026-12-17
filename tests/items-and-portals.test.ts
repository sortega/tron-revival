import { describe, expect, it } from 'vitest';
import { ItemLauncher, WEAPON_WEIGHTS } from '../src/game/ItemLauncher';
import { createRng } from '../src/game/rng';
import { AUTOMATIC_ITEMS, PORTAL_OUTER_RADIUS } from '../src/types/game';
import type { GameItem } from '../src/types/game';
import { inputs, makeGame, place, skipCountdown } from './helpers';

// design/items-and-portals.md

describe('items on the field', () => {
  it('a round starts with 6 items plus one per player', () => {
    for (const players of [2, 3, 4]) {
      expect(makeGame(players).items.length).toBe(6 + players);
    }
  });

  it('appear in the shares of the original', () => {
    const launcher = new ItemLauncher(createRng(7));
    const items: GameItem[] = [];
    const nobody = (): { x: number; y: number }[] => [];
    while (items.length < 40_000) launcher.spawnInitialItems(items, nobody);
    const n = items.length;
    const share = (test: (i: GameItem) => boolean): number => items.filter(test).length / n;

    expect(share(i => i.category === 'automatic')).toBeCloseTo(0.5, 1);
    expect(share(i => i.mystery === true)).toBeCloseTo(1 / 7, 1);
    // Swap: 24 % outright plus its even share of the rest
    const automatic = share(i => i.category === 'automatic');
    expect(share(i => i.sprite === 'random_item') / automatic).toBeCloseTo(0.24 + 0.76 / AUTOMATIC_ITEMS.length, 1);
    expect(share(i => i.sprite === 'shield') / automatic).toBeCloseTo(0.76 / AUTOMATIC_ITEMS.length, 1);
    const weapons = 1 - automatic;
    for (const [sprite, weight] of Object.entries(WEAPON_WEIGHTS)) {
      expect(share(i => i.category === 'weapon' && i.sprite === sprite) / weapons, sprite).toBeCloseTo(weight / 121, 1);
    }
  });

  it('the first later item comes within 100-400 ticks', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const launcher = new ItemLauncher(createRng(seed));
      const items: GameItem[] = [];
      launcher.spawnInitialItems(items, () => []);
      const before = items.length;
      let ticks = 0;
      while (items.length === before) {
        launcher.tick(items, () => []);
        ticks++;
      }
      expect(ticks).toBeGreaterThanOrEqual(100);
      expect(ticks).toBeLessThanOrEqual(400);
    }
  });
});

describe('portals', () => {
  it('no mouth is near a starting corner or an edge, however many play', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const g = makeGame(2 + (seed % 3), seed);
      expect(g.portals.length).toBe(1);
      const p = g.portals[0]!;
      for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]] as const) {
        expect(x).toBeGreaterThanOrEqual(20);
        expect(x).toBeLessThanOrEqual(730);
        expect(y).toBeGreaterThanOrEqual(20);
        expect(y).toBeLessThanOrEqual(580);
        for (const cx of [50, 700]) for (const cy of [50, 550]) {
          expect(Math.abs(cx - x) <= 40 && Math.abs(cy - y) <= 40, `seed ${seed}: ${x},${y}`).toBe(false);
        }
      }
    }
  });

  it('a player comes out 16 px from the other mouth, the way it was going', () => {
    const g = makeGame(2);
    skipCountdown(g);
    g.items.length = 0;
    g.portals.length = 0;
    g.portals.push({ id: 1, x1: 300, y1: 300, x2: 500, y2: 150, animFrame: 0 });
    place(g, 0, 270, 300, 0);
    place(g, 1, 100, 500, 0);
    const me = g.players[0]!;
    for (let i = 0; i < 40 && me.getScreenX() < 400; i++) g.tick(inputs({}, {}));
    expect(PORTAL_OUTER_RADIUS).toBe(16);
    expect(me.getScreenY()).toBe(150);
    expect(me.getScreenX() - 500).toBeGreaterThanOrEqual(16);
    expect(me.getScreenX() - 500).toBeLessThanOrEqual(17);
  });
});
