// From the frames of a table's game to the result of each round, on the machine that
// simulates the table. See design/tournaments.md.

/** What the tracker reads of a frame (a subset of the game's frame) */
export interface TrackedFrame {
  round: {
    phase: 'countdown' | 'playing' | 'waiting_ready';
    players: readonly { slotIndex: number; alive: boolean }[];
    roundWinner: number | 'draw' | null;
  };
  deaths?: readonly { slotIndex: number }[];
  ridiculousDeathSlots?: readonly number[];
  roundStarted?: boolean;
}

/**
 * A round as it travels: seats in groups from best to worst, groups separated by `|`,
 * `!` after a seat that died a ridiculous death. "2|01|3!".
 */
export function formatRound(groups: readonly (readonly number[])[], ridiculous: ReadonlySet<number> = new Set()): string {
  return groups.filter(g => g.length > 0)
    .map(g => [...g].sort((a, b) => a - b).map(seat => `${seat}${ridiculous.has(seat) ? '!' : ''}`).join(''))
    .join('|');
}

/** The reverse of `formatRound`; null if it is not a round of a table of `seats` seats */
export function parseRound(text: unknown, seats: number): { groups: number[][]; ridiculous: number[] } | null {
  if (typeof text !== 'string' || text.length > 16 || !/^[0-3]!?([0-3|]!?)*$/.test(text)) return null;
  const seen = new Set<number>();
  const ridiculous: number[] = [];
  const groups: number[][] = [];
  for (const part of text.split('|')) {
    const group: number[] = [];
    for (const match of part.matchAll(/([0-3])(!?)/g)) {
      const seat = Number(match[1]);
      if (seat >= seats || seen.has(seat)) return null;
      seen.add(seat);
      group.push(seat);
      if (match[2]) ridiculous.push(seat);
    }
    if (group.length === 0) return null;
    groups.push(group);
  }
  return seen.size >= 2 ? { groups, ridiculous } : null;
}

export class PlacementTracker {
  private deaths: number[][] = [];        // Who died, tick by tick
  private ridiculous = new Set<number>();
  private played = false;                 // The round in progress has been seen playing
  private reported = false;

  /** Feed every frame, in order. Returns the round that has just ended, if one has. */
  feed(frame: TrackedFrame): string | null {
    const { round } = frame;
    if (frame.roundStarted || round.phase === 'countdown') {
      this.deaths = [];
      this.ridiculous.clear();
      this.played = false;
      this.reported = false;
    }
    if (round.phase === 'playing') this.played = true;
    if (frame.deaths?.length) {
      const known = new Set(this.deaths.flat());
      const group = [...new Set(frame.deaths.map(d => d.slotIndex))].filter(slot => !known.has(slot));
      if (group.length > 0) this.deaths.push(group);
    }
    for (const slot of frame.ridiculousDeathSlots ?? []) this.ridiculous.add(slot);

    if (round.phase !== 'waiting_ready' || !this.played || this.reported || round.roundWinner === null) return null;
    this.reported = true;
    const playing = new Set(round.players.map(p => p.slotIndex));
    const survivors = round.players.filter(p => p.alive).map(p => p.slotIndex);
    const died = this.deaths.map(group => group.filter(slot => playing.has(slot)));
    // Dead with no death seen (it cannot be told when): with the first to die
    const known = new Set(died.flat());
    const unknown = round.players.filter(p => !p.alive && !known.has(p.slotIndex)).map(p => p.slotIndex);
    const groups = [survivors, ...died.reverse(), unknown].filter(g => g.length > 0);
    return groups.flat().length >= 2 ? formatRound(groups, this.ridiculous) : null;
  }
}
