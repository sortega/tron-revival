// Who sits at which table of a tournament stage. See design/tournaments.md.

import type { Rng } from '../game/rng';

export const MAX_TABLE = 4;

/** A machine: a user and the players on it, who always share a table */
export interface SeatingUnit {
  userId: string;
  pids: string[];        // Participant ids: the user's own, then their extra player's
  level: number;         // The better of their ratings (for the draw by level)
  touch?: boolean;       // A phone or a tablet: not the first choice to simulate a table
  hostFails?: number;    // Times a table died with this user as its host
}

export interface DrawnTable { hostId: string; seats: string[] }

/** Table sizes for `n` participants: as few tables as can be, as even as can be */
export function tableSizes(n: number): number[] {
  if (n < 2) return [];
  const tables = Math.ceil(n / MAX_TABLE);
  const base = Math.floor(n / tables);
  return Array.from({ length: tables }, (_, i) => base + (i < n % tables ? 1 : 0));
}

// Deal the units, in their order, to tables of the standard sizes; a machine with two
// players goes where both fit
function deal(units: readonly SeatingUnit[]): SeatingUnit[][] {
  const sizes = tableSizes(units.reduce((sum, u) => sum + u.pids.length, 0));
  const left = [...units];
  const tables: SeatingUnit[][] = [];
  for (const size of sizes) {
    const table: SeatingUnit[] = [];
    let room = size;
    for (let i = 0; i < left.length && room > 0;) {
      if (left[i]!.pids.length <= room) {
        room -= left[i]!.pids.length;
        table.push(...left.splice(i, 1));
      } else i++;
    }
    tables.push(table);
  }
  // Pairs that did not fit the sizes: wherever there is room, or a table of their own
  for (const unit of left) {
    const seated = (table: SeatingUnit[]): number => table.reduce((sum, u) => sum + u.pids.length, 0);
    const target = tables.filter(t => seated(t) + unit.pids.length <= MAX_TABLE).sort((a, b) => seated(a) - seated(b))[0];
    if (target) target.push(unit);
    else tables.push([unit]);
  }
  return tables.filter(t => t.length > 0);
}

/** Who simulates a table: a computer, somebody who has not failed at it, the organiser */
export function chooseHost(table: readonly SeatingUnit[], organiserId: string): string {
  return [...table].sort((a, b) =>
    Number(a.touch === true) - Number(b.touch === true) ||
    (a.hostFails ?? 0) - (b.hostFails ?? 0) ||
    Number(b.userId === organiserId) - Number(a.userId === organiserId) ||
    (a.userId < b.userId ? -1 : 1))[0]!.userId;
}

const toTables = (tables: SeatingUnit[][], organiserId: string): DrawnTable[] =>
  tables.map(table => ({ hostId: chooseHost(table, organiserId), seats: table.flatMap(u => u.pids) }));

/** The first stage: at random */
export function drawRandom(units: readonly SeatingUnit[], rng: Rng, organiserId: string): DrawnTable[] {
  const shuffled = [...units];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return toTables(deal(shuffled), organiserId);
}

const sameTable = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * Later stages: the best together, and so on down. A table that would repeat one of
 * `previous` exactly swaps a neighbour with the next table (the one before, for the last).
 */
export function drawByLevel(
  units: readonly SeatingUnit[], previous: readonly (readonly string[])[], organiserId: string,
): DrawnTable[] {
  const sorted = [...units].sort((a, b) => b.level - a.level || (a.userId < b.userId ? -1 : 1));
  const tables = deal(sorted);
  const repeats = (table: SeatingUnit[]): boolean => previous.some(p => sameTable(p, table.flatMap(u => u.pids)));
  for (let i = 0; i < tables.length && tables.length > 1; i++) {
    if (!repeats(tables[i]!)) continue;
    const upper = i < tables.length - 1 ? tables[i]! : tables[i - 1]!;
    const lower = i < tables.length - 1 ? tables[i + 1]! : tables[i]!;
    // The lowest of the upper table for the highest of the lower one with as many players
    const down = upper[upper.length - 1]!;
    const upIndex = lower.findIndex(u => u.pids.length === down.pids.length);
    if (upIndex < 0) continue;
    upper[upper.length - 1] = lower[upIndex]!;
    lower[upIndex] = down;
  }
  return toTables(tables, organiserId);
}
