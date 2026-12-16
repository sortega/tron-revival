// Lobby rules: pure functions over the room's shared state. No networking here.
// See design/networking.md ("Lobby").

import { t } from '../i18n';
import type { GameMode, LevelMode, LobbyState, PlayerSlot, SlotIndex, Spectator } from '../types/lobby';
import { aiPeerId, createEmptySlot, getSlotColor, getSlotColorName, minPlayers } from '../types/lobby';
import type { BotDifficulty, ControlScheme, GameConfig, GamePlayer, PlayerControl } from '../types/game';
import { SHARED_SCHEMES } from '../game/input/controlSchemes';
import { MAX_TOURNAMENT_USERS, isBot, userOf, validTournament } from '../tournament/tournamentLogic';
import type { TableReport, Tournament } from '../tournament/tournamentLogic';

/** Per-user state: what a user asks for. Writable only by that user. */
export interface Profile {
  name: string;
  /** Desired slot (0-3), -1 = any free slot, null = spectate (or step down). */
  want: number | null;
  /** Asks for a seat at the next round of the game in progress (design/spectators.md). */
  joinNext?: boolean;
  /** More players on this user's machine (design/networking.md, "Several players on one machine"). */
  guests?: Guest[];
  /** What this user's machine is: a phone is not the first choice to simulate a table. */
  caps?: { touch?: boolean };
  /** A tournament table's host: the rounds of its table (design/tournaments.md). */
  report?: TableReport;
}

/** Somebody else playing on a user's machine, with a seat of their own. */
export interface Guest {
  id: number;      // Unique among the guests of that user
  name: string;
  want: number;    // Desired slot (0-3), -1 = any free slot
}

/** A user brings at most this many players besides themself. */
export const MAX_GUESTS = 3;

export interface SlotEntry {
  userId?: string;       // Human seat
  guest?: number;        // The seat of that user's guest with this id (absent: the user's own)
  ai?: BotDifficulty;    // Bot seat
  name: string;
}

/** Room state: written only by the host. */
export interface SharedRoom {
  hostId: string;
  gameMode: GameMode;
  levelMode: LevelMode;
  slots: (SlotEntry | null)[];   // Always 4 entries
  phase: 'lobby' | 'game';
  gameId: number;
  /** Users waiting for a seat in the running game, in the order they asked. */
  queue?: string[];
  /** Admitted users without a seat, in order of arrival (at most MAX_WATCHERS). */
  watchers?: string[];
  /** The room is a tournament (design/tournaments.md): nobody sits in `slots`. */
  tournament?: Tournament;
}

/** Users without a seat a room admits: each one is a connection for every participant. */
export const MAX_WATCHERS = 6;

/** Users a room admits in all: 4 seats and the watchers, or a tournament's limit */
export function userLimit(room: SharedRoom): number {
  return room.tournament ? MAX_TOURNAMENT_USERS : 4 + MAX_WATCHERS;
}

export const SLOT_INDEXES: SlotIndex[] = [0, 1, 2, 3];
export const MAX_NAME_LENGTH = 24;

export function createSharedRoom(hostId: string): SharedRoom {
  return { hostId, gameMode: 'ffa', levelMode: 'cycle', slots: [null, null, null, null], phase: 'lobby', gameId: 0, queue: [], watchers: [] };
}

export function sanitizeName(name: unknown, fallback = 'Player'): string {
  const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '';
  return text || fallback;
}

function validWant(want: unknown): number | null {
  if (want === null || want === undefined) return null;
  return typeof want === 'number' && Number.isInteger(want) && want >= -1 && want <= 3 ? want : -1;
}

/** The guests of a profile, as far as they can be trusted (somebody else wrote them). */
export function guestsOf(profile: Profile | null | undefined): Guest[] {
  if (!profile || validWant(profile.want) === null || !Array.isArray(profile.guests)) return [];
  const guests: Guest[] = [];
  for (const raw of profile.guests as unknown[]) {
    if (guests.length >= MAX_GUESTS) break;
    const guest = raw as Partial<Guest> | null;
    if (!guest || typeof guest.id !== 'number' || !Number.isInteger(guest.id) || guest.id < 1) continue;
    if (guests.some(g => g.id === guest.id)) continue;
    guests.push({
      id: guest.id,
      name: sanitizeName(guest.name, `${sanitizeName(profile.name)} ${guests.length + 2}`),
      want: validWant(guest.want) ?? -1,
    });
  }
  return guests;
}

/** Only the host may change the room; the first writer becomes the host. */
export function isRoomWriteAllowed(prev: SharedRoom | null, next: SharedRoom | null, writerId: string): boolean {
  if (!next || !Array.isArray(next.slots) || next.slots.length !== 4) return false;
  if (!prev) return next.hostId === writerId;
  return prev.hostId === writerId && next.hostId === writerId;
}

const wantsNextRound = (profile: Profile | null | undefined): boolean =>
  !!profile && profile.joinNext === true && validWant(profile.want) !== null;

const sameList = (a: readonly unknown[] | undefined, b: readonly unknown[]): boolean =>
  JSON.stringify(a ?? []) === JSON.stringify(b);

/**
 * Seat users according to their profiles, and keep the queue and the list of admitted
 * watchers. `profiles` holds the users currently in the room. Returns the same object
 * if nothing changed.
 *
 * During a game the seats are left alone: they change only at a round start, through
 * `planNextRound` (design/spectators.md).
 */
export function reconcile(room: SharedRoom, profiles: Readonly<Record<string, Profile | null>>): SharedRoom {
  // In a tournament nobody sits here: the tables have the seats
  const slots = room.tournament ? [null, null, null, null] : room.slots.map(s => (s ? { ...s } : null));
  const inLobby = room.phase === 'lobby' && !room.tournament;
  // A user's own seat (their guests have seats of their own)
  const seatOf = (userId: string): number => slots.findIndex(s => s?.userId === userId && !s.guest);
  const wasSeated = new Set(room.slots.map(s => s?.userId).filter((id): id is string => !!id));

  // Waiting list: keep the order in which people asked
  const queue = (room.queue ?? []).filter(id => wantsNextRound(profiles[id]) && seatOf(id) < 0);
  for (const [userId, profile] of Object.entries(profiles)) {
    if (wantsNextRound(profile) && seatOf(userId) < 0 && !queue.includes(userId)) queue.push(userId);
  }

  if (inLobby) {
    // 1. Free seats: users who chose to spectate, and users who left
    slots.forEach((slot, i) => {
      if (!slot?.userId) return;
      const profile = profiles[slot.userId];
      if (!profile || validWant(profile.want) === null) slots[i] = null;
      // ...and guests their user took back
      else if (slot.guest && !guestsOf(profile).some(g => g.id === slot.guest)) slots[i] = null;
    });

    // Those who were waiting for a seat go first
    const order = [...queue, ...Object.keys(profiles).filter(id => !queue.includes(id))];
    for (const userId of order) {
      const profile = profiles[userId];
      if (!profile) continue;
      const want = validWant(profile.want);
      const name = sanitizeName(profile.name);
      let seat = seatOf(userId);

      // 2. Keep names current
      if (seat >= 0) slots[seat]!.name = name;
      if (want === null) continue;

      // 3. Move to a specific free seat
      if (seat >= 0 && want >= 0 && want !== seat && slots[want] === null) {
        slots[want] = slots[seat]!;
        slots[seat] = null;
        seat = want;
      }

      // 4. Seat newcomers
      if (seat < 0) {
        const target = want >= 0 && slots[want] === null ? want : slots.findIndex(s => s === null);
        if (target >= 0) slots[target] = { userId, name };
      }
    }

    // 5. Guests, once everybody's own seat is settled; only of users who have one
    for (const userId of order) {
      if (seatOf(userId) < 0) {
        slots.forEach((slot, i) => { if (slot?.userId === userId && slot.guest) slots[i] = null; });
        continue;
      }
      for (const guest of guestsOf(profiles[userId])) {
        let seat = slots.findIndex(s => s?.userId === userId && s.guest === guest.id);
        if (seat >= 0) slots[seat]!.name = guest.name;
        if (seat >= 0 && guest.want >= 0 && guest.want !== seat && slots[guest.want] === null) {
          slots[guest.want] = slots[seat]!;
          slots[seat] = null;
          seat = guest.want;
        }
        if (seat < 0) {
          const target = guest.want >= 0 && slots[guest.want] === null ? guest.want : slots.findIndex(s => s === null);
          if (target >= 0) slots[target] = { userId, guest: guest.id, name: guest.name };
        }
      }
    }
  }

  const stillQueued = queue.filter(id => seatOf(id) < 0);

  // Watchers: whoever was already here stays; newcomers only while there is room.
  // The host is always admitted.
  const known = new Set([...(room.watchers ?? []), ...wasSeated, room.hostId]);
  const unseated = (id: string): boolean => !!profiles[id] && seatOf(id) < 0;
  const watchers = (room.watchers ?? []).filter(unseated);
  for (const userId of Object.keys(profiles)) {
    if (!unseated(userId) || watchers.includes(userId)) continue;
    if (known.has(userId) || watchers.length < (room.tournament ? MAX_TOURNAMENT_USERS : MAX_WATCHERS)) watchers.push(userId);
  }

  if (JSON.stringify(slots) === JSON.stringify(room.slots) &&
      sameList(room.queue, stillQueued) && sameList(room.watchers, watchers)) return room;
  return { ...room, slots, queue: stillQueued, watchers };
}

/**
 * Seats for the next round of the game in progress: players who stepped down or said
 * goodbye (`departed`) leave, queued spectators take free seats or replace bots, and
 * bots fill in if the game would fall below its minimum. Returns `room.slots` itself
 * when nothing changes. Pure, so every client can preview it.
 */
export function planNextRound(
  room: SharedRoom,
  profiles: Readonly<Record<string, Profile | null>>,
  departed: ReadonlySet<string> = new Set()
): (SlotEntry | null)[] {
  const slots = room.slots.map(s => (s ? { ...s } : null));

  slots.forEach((slot, i) => {
    if (!slot?.userId) return;
    const profile = profiles[slot.userId];
    if (profile ? validWant(profile.want) === null : departed.has(slot.userId)) slots[i] = null;
    else if (profile && slot.guest) {
      const guest = guestsOf(profile).find(g => g.id === slot.guest);
      if (guest) slot.name = guest.name;
      else slots[i] = null;
    } else if (profile) slot.name = sanitizeName(profile.name);
    // Absent without a goodbye: the seat is kept for their return
  });

  for (const userId of room.queue ?? []) {
    const profile = profiles[userId];
    if (!wantsNextRound(profile) || slots.some(s => s?.userId === userId && !s.guest)) continue;
    let target = slots.findIndex(s => s === null);
    if (target < 0) target = slots.findIndex(s => !!s?.ai);   // Humans replace bots
    if (target < 0) break;                                      // Nobody displaces a human
    slots[target] = { userId, name: sanitizeName(profile!.name) };
  }

  const minimum = minPlayers(room.gameMode);
  for (let filled = slots.filter(Boolean).length; filled < minimum; filled++) {
    const free = slots.findIndex(s => s === null);
    slots[free] = { ai: 'normal', name: botName(room.gameMode, free as SlotIndex) };
  }

  return JSON.stringify(slots) === JSON.stringify(room.slots) ? room.slots : slots;
}

/** Who is around a game, as shown on the game screen. */
export interface Audience {
  /** Users in the room without a seat. */
  spectators: number;
  /** Names of those who take a seat / give theirs up at the next round. */
  joining: string[];
  leaving: string[];
  /** Names of those queued with no seat in sight. */
  waiting: string[];
  /** This user's own situation. */
  me: 'playing' | 'leaving' | 'joining' | 'waiting' | 'watching';
  /** 1-based position among those waiting (0 if not waiting). */
  queuePosition: number;
}

export function audienceOf(
  room: SharedRoom,
  profiles: Readonly<Record<string, Profile | null>>,
  selfId: string | null,
  departed: ReadonlySet<string> = new Set()
): Audience {
  const seated = new Set(room.slots.map(s => s?.userId).filter(Boolean));
  const next = room.phase === 'game' ? planNextRound(room, profiles, departed) : room.slots;
  const nextSeated = new Set(next.map(s => s?.userId).filter(Boolean));
  const nameOf = (userId: string): string => sanitizeName(profiles[userId]?.name);

  const joining = next.filter(s => s?.userId && !seated.has(s.userId)).map(s => s!.name);
  const leaving = room.slots.filter(s => s?.userId && !nextSeated.has(s.userId)).map(s => s!.name);
  const waitingIds = (room.queue ?? []).filter(id => wantsNextRound(profiles[id]) && !nextSeated.has(id) && !seated.has(id));

  let me: Audience['me'] = 'watching';
  if (selfId && seated.has(selfId)) me = nextSeated.has(selfId) ? 'playing' : 'leaving';
  else if (selfId && nextSeated.has(selfId)) me = 'joining';
  else if (selfId && wantsNextRound(profiles[selfId])) me = 'waiting';   // Also before the host has queued us

  return {
    spectators: Object.entries(profiles).filter(([userId, profile]) => profile && !seated.has(userId)).length,
    joining, leaving,
    waiting: waitingIds.map(nameOf),
    me,
    queuePosition: selfId ? waitingIds.indexOf(selfId) + 1 : 0,
  };
}

export function filledSlots(room: SharedRoom): number {
  return room.slots.filter(s => s !== null).length;
}

export function canStart(room: SharedRoom): boolean {
  const filled = filledSlots(room);
  return filled >= minPlayers(room.gameMode);
}

export function botName(mode: GameMode, slot: SlotIndex): string {
  return t('name.bot', { color: getSlotColorName(mode, slot) });
}

/** View model used by the lobby screen. */
export function toLobbyState(
  roomId: string, room: SharedRoom, profiles: Readonly<Record<string, Profile | null>>
): LobbyState {
  const slots = SLOT_INDEXES.map((i): PlayerSlot => {
    const entry = room.slots[i];
    if (!entry) return createEmptySlot(i);
    return {
      slotIndex: i,
      peerId: entry.ai ? aiPeerId(i) : entry.userId ?? null,
      nickname: entry.name,
      isHost: entry.userId === room.hostId && !entry.guest,
      ...(entry.ai && { ai: entry.ai }),
      ...(entry.guest && { guest: entry.guest, hostName: sanitizeName(profiles[entry.userId ?? '']?.name) }),
    };
  }) as LobbyState['slots'];

  const seated = new Set(room.slots.map(s => s?.userId).filter(Boolean));
  const spectators = Object.entries(profiles)
    .filter(([userId, profile]) => profile && !seated.has(userId))
    .map(([userId, profile]): Spectator => ({
      peerId: userId,
      nickname: sanitizeName(profile!.name),
      ...((room.queue ?? []).includes(userId) && { queued: true }),
    }));

  return {
    roomId,
    hostPeerId: room.hostId,
    gameMode: room.gameMode,
    levelMode: room.levelMode,
    slots,
    chatMessages: [],
    spectators,
  };
}

/** Game configuration as seen by one participant. */
export function buildGameConfig(room: SharedRoom, selfId: string): GameConfig {
  const isHost = room.hostId === selfId;
  // Several seats on this machine share the keyboard, in the order of the seats
  const mine = SLOT_INDEXES.filter(i => room.slots[i]?.userId === selfId);
  const players: GamePlayer[] = [];
  for (const i of SLOT_INDEXES) {
    const entry = room.slots[i];
    if (!entry) continue;
    let control: PlayerControl = { type: 'remote' };
    if (entry.userId === selfId) control = { type: 'local', scheme: localScheme(mine.indexOf(i), mine.length) };
    // Bots are simulated by the host; for guests they are just remote players
    else if (entry.ai && isHost) control = { type: 'ai', difficulty: entry.ai };
    players.push({
      slotIndex: i, nickname: entry.name, color: getSlotColor(room.gameMode, i), control,
      owner: entry.userId ?? 'ai',
      ...(entry.guest && { guest: entry.guest }),
      ...(entry.ai && { bot: entry.ai }),
    });
  }
  return { players, gameMode: room.gameMode, levelMode: room.levelMode };
}

/**
 * Game configuration of a table of the tournament's stage in progress, as seen by one
 * user. `seats`: the seats that play (all of them by default). Null if there is no such
 * table.
 */
export function buildTableConfig(room: SharedRoom, tableIndex: number, selfId: string, seats?: readonly number[]): GameConfig | null {
  const tournament = validTournament(room.tournament);
  const table = tournament?.tables[tableIndex];
  if (!tournament || !table) return null;
  const mine = table.seats.map((pid, seat) => (userOf(pid) === selfId ? seat : -1)).filter(seat => seat >= 0);
  const players: GamePlayer[] = [];
  table.seats.forEach((pid, seat) => {
    if (seat > 3 || (seats && !seats.includes(seat))) return;
    if (isBot(pid)) {
      // Played by the machine that simulates the table; just another player for the rest
      const level = tournament.bots?.find(b => `ai:${b.id}` === pid)?.level ?? tournament.players[pid]?.bot ?? 'normal';
      players.push({
        slotIndex: seat as SlotIndex,
        nickname: sanitizeName(tournament.players[pid]?.name, 'Bot'),
        color: getSlotColor('ffa', seat as SlotIndex),
        control: table.hostId === selfId ? { type: 'ai', difficulty: level } : { type: 'remote' },
        owner: 'ai',
        bot: level,
      });
      return;
    }
    const owner = userOf(pid);
    const guest = Number(pid.split('#')[1]);
    players.push({
      slotIndex: seat as SlotIndex,
      nickname: sanitizeName(tournament.players[pid]?.name),
      color: getSlotColor('ffa', seat as SlotIndex),
      control: owner === selfId ? { type: 'local', scheme: localScheme(mine.indexOf(seat), mine.length) } : { type: 'remote' },
      owner,
      ...(guest > 0 && { guest }),
    });
  });
  return { players, gameMode: 'ffa', levelMode: room.levelMode };
}

/** The keys of the `index`-th of `count` players on one machine. */
export function localScheme(index: number, count: number): ControlScheme {
  return count <= 1 ? 'solo' : SHARED_SCHEMES[index] ?? 'numpad';
}

/** A user's own seat (not those of their guests). */
export function slotOfUser(room: SharedRoom, userId: string): SlotIndex | null {
  const index = room.slots.findIndex(s => s?.userId === userId && !s.guest);
  return index >= 0 ? (index as SlotIndex) : null;
}

/** Every seat played on a user's machine: their own and their guests'. */
export function slotsOfUser(room: SharedRoom, userId: string): SlotIndex[] {
  return SLOT_INDEXES.filter(i => room.slots[i]?.userId === userId);
}
