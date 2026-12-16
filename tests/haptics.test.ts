import { describe, expect, it } from 'vitest';
import { BlastWatcher, RumbleMix, blastStrength } from '../src/game/haptics';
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

  it('reaches across the edges of the arena, the short way round', () => {
    expect(blastStrength(740, 300, bomb(10, 300))).toBeCloseTo(1 - 0.7 * 20 / 200);
    expect(blastStrength(300, 590, bomb(300, 20))).toBeCloseTo(1 - 0.7 * 30 / 200);
    // Across a corner: 30 px one way and 40 the other, 50 px away
    expect(blastStrength(735, 580, bomb(15, 20))).toBeCloseTo(1 - 0.7 * 50 / 200);
    // 190 px across the edge is felt; the same pair is 560 px apart the long way
    expect(blastStrength(655, 300, bomb(95, 300))).toBeGreaterThan(0);
  });

  it('reaches twice as far when two bombs collide', () => {
    expect(blastStrength(600, 300, bomb(300, 300, 4))).toBeCloseTo(1 - 0.7 * 300 / 400);
    expect(blastStrength(600, 300, bomb(300, 300))).toBe(0);
    // More than half the arena: still the short way round
    expect(blastStrength(700, 300, bomb(50, 300, 4))).toBeCloseTo(1 - 0.7 * 100 / 400);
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

describe('mixing what a pad plays', () => {
  it('plays an effect on its motor for its time, then nothing', () => {
    const mix = new RumbleMix();
    expect(mix.current(0)).toBeNull();
    mix.add(0, { ms: 100, strong: 0, weak: 0.5 });
    expect(mix.current(0)).toEqual({ ms: 100, strong: 0, weak: 0.5 });
    expect(mix.current(40)).toEqual({ ms: 60, strong: 0, weak: 0.5 });
    expect(mix.current(100)).toBeNull();
  });

  it('a buzz does not cut a thud short: both play, then what is left of the longer', () => {
    const mix = new RumbleMix();
    mix.add(0, { ms: 400, strong: 0.8, weak: 0.48 });   // A blast
    mix.add(50, { ms: 100, strong: 0, weak: 0.5 });      // The Uzi: its buzz is the stronger
    expect(mix.current(50)).toEqual({ ms: 100, strong: 0.8, weak: 0.5 });
    expect(mix.current(150)).toEqual({ ms: 250, strong: 0.8, weak: 0 });
    expect(mix.current(400)).toBeNull();
  });

  it('an effect as strong as what plays does not cut it short', () => {
    const mix = new RumbleMix();
    mix.add(0, { ms: 400, strong: 1, weak: 0.6 });       // A blast at its centre
    mix.add(10, { ms: 250, strong: 1, weak: 0.6 });      // ...that kills: the death shake
    expect(mix.current(10)).toEqual({ ms: 390, strong: 1, weak: 0.6 });
    // And a longer one of the same strength lengthens it
    mix.add(300, { ms: 400, strong: 1, weak: 0 });
    expect(mix.current(300)).toEqual({ ms: 100, strong: 1, weak: 0.6 });
    expect(mix.current(400)).toEqual({ ms: 300, strong: 1, weak: 0 });
  });

  it('a weaker effect does not replace a stronger one that is still playing', () => {
    const mix = new RumbleMix();
    mix.add(0, { ms: 250, strong: 1, weak: 0.6 });       // Death
    mix.add(100, { ms: 100, strong: 0.5, weak: 0 });     // A shot passing near
    expect(mix.current(100)).toEqual({ ms: 150, strong: 1, weak: 0.6 });
    // Once it is over, the weaker one plays
    mix.add(300, { ms: 100, strong: 0.5, weak: 0 });
    expect(mix.current(300)).toEqual({ ms: 100, strong: 0.5, weak: 0 });
  });
});
