// What a player feels of the game (no DOM dependencies). See design/haptics.md.

import type { Explosion } from '../types/game';
import { PLAY_HEIGHT, PLAY_WIDTH } from './constants';

const BOMB_SCALE = 2;          // `Explosion.scale` of a bomb; two bombs colliding have twice that
const BLAST_REACH = 200;       // Pixels within which a single bomb is felt: 4 times its radius
const EDGE_STRENGTH = 0.3;     // Strength at the edge of the reach

// The light events the simulation tells, per player (`feels` of a frame)
export const FEEL_PICKUP = 0;
export const FEEL_UZI = 1;
export const FEEL_GLOCK = 2;
export const FEEL_SHOTGUN = 3;
export const FEEL_NEAR = 4;
/** A shot this close to a player (pixels) is felt */
export const NEAR_SHOT_REACH = 30;
/** The Uzi is told every this many ticks while it fires */
export const UZI_FEEL_TICKS = 5;

/** What a pad plays: milliseconds, and the strength of each motor (0 to 1) */
export interface RumbleEffect { ms: number; strong: number; weak: number; phoneMs?: number }

export const DEATH_EFFECT: RumbleEffect = { ms: 250, strong: 1, weak: 0.6, phoneMs: 250 };
export const COUNTDOWN_EFFECT: RumbleEffect = { ms: 120, strong: 0, weak: 1 };
export const FEEL_EFFECTS: readonly RumbleEffect[] = [
  { ms: 150, strong: 0, weak: 1 },     // FEEL_PICKUP
  { ms: 120, strong: 0, weak: 1 },     // FEEL_UZI
  { ms: 130, strong: 0.9, weak: 0 },   // FEEL_GLOCK
  { ms: 220, strong: 1, weak: 0 },     // FEEL_SHOTGUN
  { ms: 140, strong: 0.8, weak: 0 },   // FEEL_NEAR
];

/** What a bomb felt at `strength` plays */
export function blastEffect(strength: number): RumbleEffect {
  return { ms: 400, strong: strength, weak: 0.6 * strength, phoneMs: 60 + 140 * strength };
}

/**
 * The two motors of one pad over time. A pad plays one effect at a time and a new one
 * replaces it, so effects are mixed here: each motor keeps what it plays unless the
 * newcomer is at least as strong, or the old one is over.
 */
export class RumbleMix {
  private strong = { level: 0, until: 0 };
  private weak = { level: 0, until: 0 };

  add(now: number, effect: RumbleEffect): void {
    for (const [motor, level] of [[this.strong, effect.strong], [this.weak, effect.weak]] as const) {
      if (level > 0 && (now >= motor.until || level >= motor.level)) {
        // (as strong as what plays: whichever lasts longer)
        motor.until = level === motor.level && now < motor.until ? Math.max(motor.until, now + effect.ms) : now + effect.ms;
        motor.level = level;
      }
    }
  }

  /** What the pad should play from `now`, until the first of its motors is due to change; null for nothing */
  current(now: number): { ms: number; strong: number; weak: number } | null {
    const left = (motor: { level: number; until: number }): number => (motor.level > 0 ? motor.until - now : 0);
    const strongLeft = left(this.strong);
    const weakLeft = left(this.weak);
    const strong = strongLeft > 1 ? this.strong.level : 0;
    const weak = weakLeft > 1 ? this.weak.level : 0;
    if (strong === 0 && weak === 0) return null;
    const ms = strong > 0 && weak > 0 ? Math.min(strongLeft, weakLeft) : Math.max(strongLeft, weakLeft);
    return { ms, strong, weak };
  }
}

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
