import { describe, expect, it } from 'vitest';
import { BlastWatcher, blastStrength } from '../src/game/haptics';
import type { Explosion } from '../src/types/game';

const bomb = (x: number, y: number, scale = 2): Explosion => ({ id: 0, x, y, frame: 0, scale });
const glock = (x: number, y: number): Explosion => ({ id: 0, x, y, frame: 0 });

describe('feeling a bomb', () => {
  it('is strongest at the centre, weak at the edge of the reach, nothing beyond', () => {
    expect(blastStrength(300, 300, bomb(300, 300))).toBe(1);
    expect(blastStrength(400, 300, bomb(300, 300))).toBeCloseTo(0.65);
    expect(blastStrength(499, 300, bomb(300, 300))).toBeCloseTo(0.3, 1);
    expect(blastStrength(500, 300, bomb(300, 300))).toBe(0);
    expect(blastStrength(300, 520, bomb(300, 300))).toBe(0);
  });

  it('reaches across the edges of the arena', () => {
    expect(blastStrength(740, 300, bomb(10, 300))).toBeCloseTo(1 - 0.7 * 20 / 200);
    expect(blastStrength(300, 590, bomb(300, 20))).toBeCloseTo(1 - 0.7 * 30 / 200);
  });

  it('reaches twice as far when two bombs collide', () => {
    expect(blastStrength(600, 300, bomb(300, 300, 4))).toBeCloseTo(1 - 0.7 * 300 / 400);
    expect(blastStrength(600, 300, bomb(300, 300))).toBe(0);
  });

  it('ignores the small explosions', () => {
    expect(blastStrength(300, 300, glock(300, 300))).toBe(0);
  });
});

describe('noticing a blast', () => {
  it('reports each bomb explosion once, while it lasts', () => {
    const watcher = new BlastWatcher();
    expect(watcher.update([])).toEqual([]);
    expect(watcher.update([glock(1, 1), bomb(10, 20)])).toEqual([bomb(10, 20)]);
    expect(watcher.update([{ ...bomb(10, 20), frame: 5 }, bomb(30, 40)])).toEqual([bomb(30, 40)]);
    expect(watcher.update([{ ...bomb(30, 40), frame: 9 }])).toEqual([]);
  });

  it('forgets between rounds: a bomb at the same place counts again', () => {
    const watcher = new BlastWatcher();
    watcher.update([bomb(10, 20)]);
    watcher.update([]);
    expect(watcher.update([bomb(10, 20)])).toHaveLength(1);
  });
});
