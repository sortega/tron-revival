import { describe, expect, it } from 'vitest';
import { itemEntries } from '../src/game/howToPlay';
import { AUTOMATIC_ITEMS, WEAPON_ITEMS } from '../src/types/game';

describe('how to play: the items', () => {
  it('has a short line for every item the game can spawn', () => {
    const sprites = [...AUTOMATIC_ITEMS, ...WEAPON_ITEMS].map(i => i.sprite);
    expect(new Set(sprites).size).toBe(sprites.length);
    const entries = [...itemEntries().automatic, ...itemEntries().weapons];
    expect(entries.map(e => e.sprite)).toEqual(sprites);
    for (const { line } of entries) {
      expect(line.length).toBeGreaterThan(10);
      expect(line.length).toBeLessThan(90);
    }
  });

  it('lists them in the two groups, with how long they last or how many shots they have', () => {
    const { automatic, weapons } = itemEntries();
    expect(automatic).toHaveLength(AUTOMATIC_ITEMS.length);
    expect(weapons).toHaveLength(WEAPON_ITEMS.length);
    const amount = (sprite: string): string => [...automatic, ...weapons].find(e => e.sprite === sprite)!.amount;
    expect(amount('shield')).toBe('30 s');
    expect(amount('reverse')).toBe('10 s');
    expect(amount('eraser')).toBe('');
    expect(amount('glock')).toBe('20 shots');
    expect(amount('bomb')).toBe('1 use');
    expect(amount('uzi')).toBe('10 s');
    expect(automatic.filter(e => /mystery/i.test(e.name + e.line)).map(e => e.name)).toEqual(['Swap or mystery']);
    expect([...automatic, ...weapons].every(e => e.line !== '' && e.name !== '')).toBe(true);
  });
});
