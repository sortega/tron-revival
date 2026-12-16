// The state of a tournament and its transitions: pure functions, no networking.
// See design/tournaments.md.

import type { Rng } from '../game/rng';
import { t } from '../i18n';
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
  bot?: BotLevel;        // A bot, and how good
}

export type BotLevel = 'easy' | 'normal' | 'hard';
export interface TournamentBot { id: number; level: BotLevel }
export const MAX_TOURNAMENT_BOTS = 8;

/** A bot's participant id */
export const botPid = (id: number): string => `ai:${id}`;
export const isBot = (pid: string): boolean => pid.startsWith('ai:');

export interface TournamentTable {
  hostId: string;
  seats: string[];       // Participant ids in seat order
  rounds: string[];      // See `formatRound`
  done?: boolean;
}

export interface Tournament {
  /** Tells this tournament from the one before in the same room (stages count from 1 in each) */
  id: string;
  bots?: TournamentBot[];
  status: 'setup' | 'playing' | 'standings' | 'ended';
  stage: number;
  stageMs: number;
  players: Record<string, Standing>;
  tables: TournamentTable[];
}

/** What a table host publishes in its profile */
export interface TableReport {
  id: string;            // Of the tournament
  stage: number;
  table: number;
  rounds: string[];
  done?: boolean;
  failed?: boolean;      // Done because the host lost the game (a reload), not because it ended
}

/** What tells a stage from any other, of this tournament or of another */
export const stageKey = (tournament: Tournament): string => `${tournament.id}:${tournament.stage}`;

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
export const MAX_ROUNDS = 400;               // Of one table in one stage

export const userOf = (pid: string): string => pid.split('#')[0]!;

const newId = (random: () => number = Math.random): string => Math.floor(random() * 0x7fffffff).toString(36);

export function createTournament(stageMs = DEFAULT_STAGE_MS, id = newId()): Tournament {
  return { id, status: 'setup', stage: 0, stageMs: clampStage(stageMs), players: {}, tables: [] };
}

export function clampStage(ms: number): number {
  return Math.round(Math.min(MAX_STAGE_MS, Math.max(MIN_STAGE_MS, Number.isFinite(ms) ? ms : DEFAULT_STAGE_MS)));
}

/** The participants a user brings: themself and at most one more player on their machine */
export function participantsOf(userId: string, profile: ParticipantProfile | null | undefined): { pid: string; name: string }[] {
  if (!profile || profile.want === null) return [];
  // (somebody else wrote the profile: nothing in it is taken as it comes)
  const name = cleanName(profile.name, 'Player');
  const guest = Array.isArray(profile.guests) ? profile.guests[0] : undefined;
  const extra = guest && Number.isInteger(guest.id) && guest.id > 0;
  return [
    { pid: userId, name },
    ...(extra ? [{ pid: `${userId}#${guest.id}`, name: cleanName(guest.name, `${name} 2`) }] : []),
  ];
}

function cleanName(name: unknown, fallback: string): string {
  const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
  return text || fallback;
}

/** Everybody who would play a stage starting now, in a stable order */
export function participants(profiles: Readonly<Record<string, ParticipantProfile | null>>): { pid: string; name: string }[] {
  return Object.keys(profiles).sort().flatMap(userId => participantsOf(userId, profiles[userId]));
}

/** The names are their owners' to change until the first stage starts */
export function namesLocked(tournament: Tournament | null | undefined): boolean {
  return !!tournament && tournament.stage > 0 && tournament.status !== 'ended';
}

const BOT_LEVELS: BotLevel[] = ['easy', 'normal', 'hard'];

/** The organiser's bots: added, removed and tuned while no stage is played */
export function addBot(tournament: Tournament, level: BotLevel = 'normal'): Tournament {
  const bots = tournament.bots ?? [];
  if (tournament.status === 'playing' || bots.length >= MAX_TOURNAMENT_BOTS) return tournament;
  const id = Math.max(0, ...bots.map(b => b.id)) + 1;
  return { ...tournament, bots: [...bots, { id, level }] };
}

export function removeBot(tournament: Tournament, id: number): Tournament {
  if (tournament.status === 'playing' || !tournament.bots?.some(b => b.id === id)) return tournament;
  return { ...tournament, bots: tournament.bots.filter(b => b.id !== id) };
}

export function setBotLevel(tournament: Tournament, id: number, level: BotLevel): Tournament {
  if (tournament.status === 'playing' || !BOT_LEVELS.includes(level) || !tournament.bots?.some(b => b.id === id)) return tournament;
  return { ...tournament, bots: tournament.bots.map(b => (b.id === id ? { ...b, level } : b)) };
}

/** Whether a stage could start now: two to play, one of them a human */
export function canStartStage(tournament: Tournament, profiles: Readonly<Record<string, ParticipantProfile | null>>): boolean {
  const humans = participants(profiles).length;
  return humans >= 1 && humans + (tournament.bots?.length ?? 0) >= 2;
}

/** Start the next stage with whoever is here. Unchanged if there are fewer than two. */
export function startStage(
  tournament: Tournament, profiles: Readonly<Record<string, ParticipantProfile | null>>, organiserId: string, rng: Rng,
): Tournament {
  if (tournament.status === 'playing') return tournament;
  const players: Record<string, Standing> = { ...tournament.players };
  const units: SeatingUnit[] = [];
  const locked = namesLocked(tournament);
  if (!canStartStage(tournament, profiles)) return tournament;
  for (const userId of Object.keys(profiles).sort()) {
    const mine = participantsOf(userId, profiles[userId]);
    if (mine.length === 0) continue;
    for (const { pid, name } of mine) {
      const known = players[pid];
      players[pid] = known ? { ...known, name: locked ? known.name : name } : { ...initialRating(), rounds: 0, wins: 0, mr: 0, name };
    }
    units.push({
      userId,
      pids: mine.map(p => p.pid),
      level: Math.max(...mine.map(p => ordinal(players[p.pid]!))),
      touch: profiles[userId]?.caps?.touch === true,
      hostFails: players[userId]?.hostFails ?? 0,
    });
  }
  for (const bot of tournament.bots ?? []) {
    const pid = botPid(bot.id);
    players[pid] = { ...(players[pid] ?? { ...initialRating(), rounds: 0, wins: 0, mr: 0 }), name: t('tournament.bot', { n: bot.id }), bot: bot.level };
    units.push({ userId: pid, pids: [pid], level: ordinal(players[pid]), bot: true });
  }
  const first = tournament.stage === 0 || tournament.status === 'ended';
  const drawn = first ? drawRandom(units, rng, organiserId)
    : drawByLevel(units, tournament.tables.map(t => t.seats), organiserId);
  return {
    // A new tournament after an ended one is another tournament
    id: tournament.status === 'ended' ? newId(rng) : tournament.id,
    status: 'playing',
    stage: first ? 1 : tournament.stage + 1,
    stageMs: tournament.stageMs,
    ...(tournament.bots && { bots: tournament.bots }),
    // A new tournament after an ended one starts everybody again
    players: tournament.status === 'ended'
      ? Object.fromEntries(Object.entries(players).filter(([pid]) => units.some(u => u.pids.includes(pid)))
        .map(([pid, p]) => [pid, { ...initialRating(), rounds: 0, wins: 0, mr: 0, name: p.name, ...(p.bot && { bot: p.bot }) }]))
      : players,
    tables: drawn.map(t => ({ hostId: t.hostId, seats: t.seats, rounds: [] })),
  };
}

/** The rounds of a report, if it is that table's host reporting that table of this stage */
export function acceptedRounds(tournament: Tournament, tableIndex: number, reporterId: string, report: unknown): string[] | null {
  const table = tournament.tables[tableIndex];
  const r = report as Partial<TableReport> | null | undefined;
  if (!table || !r || typeof r !== 'object' || table.hostId !== reporterId) return null;
  if (r.id !== tournament.id || r.stage !== tournament.stage || r.table !== tableIndex || !Array.isArray(r.rounds) || r.rounds.length > MAX_ROUNDS) return null;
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
    const done = gone.has(table.hostId) || (rounds !== null && report?.done === true);
    // The host vanished, or came back without the game (a reload)
    const failed = gone.has(table.hostId) || (rounds !== null && report?.done === true && report.failed === true);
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

/** Where everybody starts in the standings */
export const INITIAL_ELO = 1000;

/** What is shown as somebody's rating, as "ELO": everybody starts at 1000 */
export const shownRating = (rating: Rating): number => INITIAL_ELO + Math.round(ordinal(rating) * 10);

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

/** The seats of a table that play the next round: the bots, and those whose user is here */
export function planTableRound(table: TournamentTable, present: ReadonlySet<string>): number[] {
  return table.seats.map((pid, seat) => (isBot(pid) || present.has(userOf(pid)) ? seat : -1)).filter(seat => seat >= 0);
}

/** A tournament somebody else wrote, as far as it can be trusted; null if unusable */
export function validTournament(value: unknown): Tournament | null {
  const t = value as Partial<Tournament> | null | undefined;
  if (!t || typeof t !== 'object' || !['setup', 'playing', 'standings', 'ended'].includes(t.status as string)) return null;
  if (typeof t.id !== 'string' || typeof t.stage !== 'number' || typeof t.stageMs !== 'number' || !t.players || typeof t.players !== 'object' || !Array.isArray(t.tables)) return null;
  for (const table of t.tables) {
    if (!table || typeof table.hostId !== 'string' || !Array.isArray(table.seats) || !Array.isArray(table.rounds)) return null;
    if (table.seats.length < 1 || table.seats.length > 4 || !table.seats.every(s => typeof s === 'string')) return null;
  }
  return t as Tournament;
}
