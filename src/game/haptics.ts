// What a player feels of a bomb (no DOM dependencies). See design/haptics.md.

import type { Explosion } from '../types/game';
import { PLAY_HEIGHT, PLAY_WIDTH } from './constants';

const BOMB_SCALE = 2;          // `Explosion.scale` of a bomb; two bombs colliding have twice that
const BLAST_REACH = 200;       // Pixels within which a single bomb is felt
const EDGE_STRENGTH = 0.3;     // Strength at the edge of the reach

/** True for the explosion of a bomb (the Glock's are smaller). */
export function isBlast(explosion: Explosion): boolean {
  return (explosion.scale ?? 0) >= BOMB_SCALE;
}

// Shortest signed distance on a ring
function wrapDelta(d: number, size: number): number {
  return ((d % size) + size * 1.5) % size - size / 2;
}

/**
 * How strongly a player at a screen pixel feels a bomb's explosion: 1 at the centre,
 * 0.3 at the edge of its reach, 0 beyond.
 */
export function blastStrength(px: number, py: number, explosion: Explosion): number {
  if (!isBlast(explosion)) return 0;
  const reach = BLAST_REACH * (explosion.scale! / BOMB_SCALE);
  const distance = Math.hypot(wrapDelta(px - explosion.x, PLAY_WIDTH), wrapDelta(py - explosion.y, PLAY_HEIGHT));
  if (distance >= reach) return 0;
  return 1 - (1 - EDGE_STRENGTH) * distance / reach;
}

/** Tells the bomb explosions that have just appeared from those seen in the last frame. */
export class BlastWatcher {
  private seen = new Set<string>();

  /** The blasts among `explosions` that were not there on the previous call. */
  update(explosions: readonly Explosion[]): Explosion[] {
    const now = new Set<string>();
    const fresh: Explosion[] = [];
    for (const explosion of explosions) {
      if (!isBlast(explosion)) continue;
      const key = `${explosion.x},${explosion.y}`;
      if (!this.seen.has(key) && !now.has(key)) fresh.push(explosion);
      now.add(key);
    }
    this.seen = now;
    return fresh;
  }
}
