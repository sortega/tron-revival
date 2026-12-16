// The state of a tournament and its transitions: pure functions, no networking.
// See design/tournaments.md.

import type { Rng } from '../game/rng';
import { initialRating, ordinal, rate } from './rating';
import type { Rating } from './rating';
import { drawByLevel, drawRandom } from './seating';
import type { SeatingUnit } from './seating';
import { parseRound } from './placements';

export interface Standing extends Rating {
  name: string;
  rounds: number;
  wins: number;
  mr: number;            // Ridiculous deaths
  hostFails?: number;    // Tables that died with this participant's machine as host
}

export interface TournamentTable {
  hostId: string;
  seats: string[];       // Participant ids in seat order
  rounds: string[];      // See `formatRound`
  done?: boolean;
}

export interface Tournament {
  status: 'setup' | 'playing' | 'standings' | 'ended';
  stage: number;
  stageMs: number;
  players: Record<string, Standing>;
  tables: TournamentTable[];
}

/** What a table host publishes in its profile */
export interface TableReport { stage: number; table: number; rounds: string[]; done?: boolean }

/** What the logic needs of a user's profile */
export interface ParticipantProfile {
  name: string;
  want: number | null;                       // null: sitting out
  guests?: { id: number; name: string }[];
  caps?: { touch?: boolean };
  report?: TableReport;
}

/** Users a tournament room admits */
export const MAX_TOURNAMENT_USERS = 12;
export const MIN_STAGE_MS = 5_000;           // Tests play stages of seconds
export const MAX_STAGE_MS = 30 * 60_000;
export const DEFAULT_STAGE_MS = 5 * 60_000;
const MAX_ROUNDS = 400;                      // Of one table in one stage

export const userOf = (pid: string): string => pid.split('#')[0]!;

export function createTournament(stageMs = DEFAULT_STAGE_MS): Tournament {
  return { status: 'setup', stage: 0, stageMs: clampStage(stageMs), players: {}, tables: [] };
}

export function clampStage(ms: number): number {
  return Math.round(Math.min(MAX_STAGE_MS, Math.max(MIN_STAGE_MS, Number.isFinite(ms) ? ms : DEFAULT_STAGE_MS)));
}

/** The participants a user brings: themself and at most one more player on their machine */
export function participantsOf(userId: string, profile: ParticipantProfile | null | undefined): { pid: string; name: string }[] {
  if (!profile || profile.want === null) return [];
  const guest = profile.guests?.[0];
  return [
    { pid: userId, name: profile.name },
    ...(guest ? [{ pid: `${userId}#${guest.id}`, name: guest.name }] : []),
  ];
}

/** Everybody who would play a stage starting now, in a stable order */
export function participants(profiles: Readonly<Record<string, ParticipantProfile | null>>): { pid: string; name: string }[] {
  return Object.keys(profiles).sort().flatMap(userId => participantsOf(userId, profiles[userId]));
}

/** Start the next stage with whoever is here. Unchanged if there are fewer than two. */
export function startStage(
  tournament: Tournament, profiles: Readonly<Record<string, ParticipantProfile | null>>, organiserId: string, rng: Rng,
): Tournament {
  if (tournament.status === 'playing') return tournament;
  const players: Record<string, Standing> = { ...tournament.players };
  const units: SeatingUnit[] = [];
  for (const userId of Object.keys(profiles).sort()) {
    const mine = participantsOf(userId, profiles[userId]);
    if (mine.length === 0) continue;
    for (const { pid, name } of mine) {
      players[pid] = { ...(players[pid] ?? { ...initialRating(), rounds: 0, wins: 0, mr: 0 }), name };
    }
    units.push({
      userId,
      pids: mine.map(p => p.pid),
      level: Math.max(...mine.map(p => ordinal(players[p.pid]!))),
      touch: profiles[userId]?.caps?.touch === true,
      hostFails: players[userId]?.hostFails ?? 0,
    });
  }
  if (units.reduce((sum, u) => sum + u.pids.length, 0) < 2) return tournament;
  const first = tournament.stage === 0 || tournament.status === 'ended';
  const drawn = first ? drawRandom(units, rng, organiserId)
    : drawByLevel(units, tournament.tables.map(t => t.seats), organiserId);
  return {
    status: 'playing',
    stage: first ? 1 : tournament.stage + 1,
    stageMs: tournament.stageMs,
    // A new tournament after an ended one starts everybody again
    players: tournament.status === 'ended'
      ? Object.fromEntries(Object.entries(players).filter(([pid]) => units.some(u => u.pids.includes(pid)))
        .map(([pid, p]) => [pid, { ...initialRating(), rounds: 0, wins: 0, mr: 0, name: p.name }]))
      : players,
    tables: drawn.map(t => ({ hostId: t.hostId, seats: t.seats, rounds: [] })),
  };
}

/** The rounds of a report, if it is that table's host reporting that table of this stage */
export function acceptedRounds(tournament: Tournament, tableIndex: number, reporterId: string, report: unknown): string[] | null {
  const table = tournament.tables[tableIndex];
  const r = report as Partial<TableReport> | null | undefined;
  if (!table || !r || typeof r !== 'object' || table.hostId !== reporterId) return null;
  if (r.stage !== tournament.stage || r.table !== tableIndex || !Array.isArray(r.rounds) || r.rounds.length > MAX_ROUNDS) return null;
  if (!r.rounds.every(round => parseRound(round, table.seats.length) !== null)) return null;
  return r.rounds as string[];
}

/**
 * The organiser's step while a stage is played: take the rounds the table hosts report,
 * close the tables that are done or whose host is `gone`, and end the stage when every
 * table is closed. Returns the same object if nothing changed.
 */
export function foldReports(
  tournament: Tournament, profiles: Readonly<Record<string, ParticipantProfile | null>>, gone: ReadonlySet<string> = new Set(),
): Tournament {
  if (tournament.status !== 'playing') return tournament;
  let changed = false;
  let players = tournament.players;
  const tables = tournament.tables.map((table, index): TournamentTable => {
    if (table.done) return table;
    const report = profiles[table.hostId]?.report;
    const rounds = acceptedRounds(tournament, index, table.hostId, report);
    // Rounds are only ever added
    const next = rounds && rounds.length > table.rounds.length ? rounds : table.rounds;
    const failed = gone.has(table.hostId);
    const done = failed || (rounds !== null && report?.done === true);
    if (next === table.rounds && !done) return table;
    changed = true;
    if (failed) {
      const host = players[table.hostId];
      if (host) players = { ...players, [table.hostId]: { ...host, hostFails: (host.hostFails ?? 0) + 1 } };
    }
    return { ...table, rounds: next, ...(done && { done: true }) };
  });
  if (!changed) return tournament;
  const folded = { ...tournament, players, tables };
  return tables.every(t => t.done) ? commitStage(folded) : folded;
}

/** The organiser ends the stage as it is */
export function closeStage(tournament: Tournament): Tournament {
  return tournament.status === 'playing' ? commitStage(tournament) : tournament;
}

export function endTournament(tournament: Tournament): Tournament {
  return tournament.status === 'standings' || tournament.status === 'setup' ? { ...tournament, status: 'ended' } : tournament;
}

// The standings of every participant with the rounds of `tables` counted in
function applyRounds(players: Readonly<Record<string, Standing>>, tables: readonly TournamentTable[]): Record<string, Standing> {
  const result: Record<string, Standing> = { ...players };
  for (const table of tables) {
    for (const text of table.rounds) {
      const round = parseRound(text, table.seats.length);
      if (!round) continue;
      const pidOf = (seat: number): string => table.seats[seat]!;
      if (!round.groups.flat().every(seat => result[pidOf(seat)])) continue;
      const rated = rate(round.groups.map(group => group.map(seat => result[pidOf(seat)]!)));
      round.groups.forEach((group, place) => group.forEach((seat, i) => {
        const before = result[pidOf(seat)]!;
        result[pidOf(seat)] = {
          ...before, ...rated[place]![i]!,
          rounds: before.rounds + 1,
          wins: before.wins + (place === 0 && group.length === 1 ? 1 : 0),
          mr: before.mr + (round.ridiculous.includes(seat) ? 1 : 0),
        };
      }));
    }
  }
  return result;
}

function commitStage(tournament: Tournament): Tournament {
  return {
    ...tournament,
    status: 'standings',
    players: applyRounds(tournament.players, tournament.tables),
    tables: tournament.tables.map(t => ({ ...t, done: true })),
  };
}

export interface StandingRow extends Standing { pid: string; rating: number; place: number }

/** What is shown as somebody's rating: everybody starts at 0 */
export const shownRating = (rating: Rating): number => Math.round(ordinal(rating) * 10);

/** The table of the tournament as of now, the rounds of the stage in progress included */
export function standingsOf(tournament: Tournament): StandingRow[] {
  const players = tournament.status === 'playing' ? applyRounds(tournament.players, tournament.tables) : tournament.players;
  const rows = Object.entries(players)
    .map(([pid, p]) => ({ ...p, pid, rating: shownRating(p), place: 0 }))
    .sort((a, b) => ordinal(b) - ordinal(a) || b.wins - a.wins || a.mr - b.mr || (a.name < b.name ? -1 : 1));
  rows.forEach((row, i) => { row.place = i > 0 && rows[i - 1]!.rating === row.rating ? rows[i - 1]!.place : i + 1; });
  return rows;
}

/** The table a user plays at in the stage in progress (-1: none) */
export function tableOfUser(tournament: Tournament | null | undefined, userId: string): number {
  if (!tournament || tournament.status !== 'playing') return -1;
  return tournament.tables.findIndex(t => t.seats.some(pid => userOf(pid) === userId));
}

/** The seats of a table that play the next round: those whose user is here */
export function planTableRound(table: TournamentTable, present: ReadonlySet<string>): number[] {
  return table.seats.map((pid, seat) => (present.has(userOf(pid)) ? seat : -1)).filter(seat => seat >= 0);
}

/** A tournament somebody else wrote, as far as it can be trusted; null if unusable */
export function validTournament(value: unknown): Tournament | null {
  const t = value as Partial<Tournament> | null | undefined;
  if (!t || typeof t !== 'object' || !['setup', 'playing', 'standings', 'ended'].includes(t.status as string)) return null;
  if (typeof t.stage !== 'number' || typeof t.stageMs !== 'number' || !t.players || typeof t.players !== 'object' || !Array.isArray(t.tables)) return null;
  for (const table of t.tables) {
    if (!table || typeof table.hostId !== 'string' || !Array.isArray(table.seats) || !Array.isArray(table.rounds)) return null;
    if (table.seats.length < 1 || table.seats.length > 4 || !table.seats.every(s => typeof s === 'string')) return null;
  }
  return t as Tournament;
}
