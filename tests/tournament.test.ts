import { describe, expect, it } from 'vitest';
import { TronGameState } from '../src/game/TronGameState';
import { FORCE_AFTER_TICKS, FORCE_ROUND_TICKS, READY_LOCK_TICKS } from '../src/game/constants';
import { inputs, makePlayers, skipCountdown } from './helpers';
import { createRng } from '../src/game/rng';
import { initialRating, ordinal, rate } from '../src/tournament/rating';
import { chooseHost, drawByLevel, drawRandom, tableSizes } from '../src/tournament/seating';
import type { SeatingUnit } from '../src/tournament/seating';
import { PlacementTracker, formatRound, parseRound } from '../src/tournament/placements';
import type { TrackedFrame } from '../src/tournament/placements';
import {
  acceptedRounds, closeStage, createTournament, endTournament, foldReports, participants, planTableRound,
  standingsOf, startStage, tableOfUser, validTournament, stageKey, addBot, removeBot, setBotLevel, canStartStage, namesLocked, botPid,
} from '../src/tournament/tournamentLogic';
import type { ParticipantProfile, Tournament } from '../src/tournament/tournamentLogic';

describe('rating', () => {
  it('matches the reference values of the model for two players', () => {
    const [winner, loser] = rate([[initialRating()], [initialRating()]]).flat();
    expect(winner!.mu).toBeCloseTo(27.63523138, 6);
    expect(loser!.mu).toBeCloseTo(22.36476862, 6);
    expect(winner!.sigma).toBeCloseTo(8.06550632, 6);
    expect(loser!.sigma).toBeCloseTo(8.06550632, 6);
  });

  it('orders four players by their places, and is surer of all of them', () => {
    const rated = rate([[initialRating()], [initialRating()], [initialRating()], [initialRating()]]).flat();
    expect(rated.map(r => r.mu)).toEqual([...rated.map(r => r.mu)].sort((a, b) => b - a));
    expect(rated[0]!.mu).toBeGreaterThan(25);
    expect(rated[3]!.mu).toBeLessThan(25);
    expect(rated.every(r => r.sigma < 25 / 3)).toBe(true);
    // Nothing is created: what the winners gain the losers lose
    expect(rated.reduce((sum, r) => sum + r.mu, 0)).toBeCloseTo(100, 6);
  });

  it('gives those who tie the same, between the places above and below', () => {
    const [first, a, b, last] = rate([[initialRating()], [initialRating(), initialRating()], [initialRating()]]).flat();
    expect(a!.mu).toBeCloseTo(b!.mu, 9);
    expect(first!.mu).toBeGreaterThan(a!.mu);
    expect(a!.mu).toBeGreaterThan(last!.mu);
  });

  it('rewards beating a stronger player more', () => {
    const strong = { mu: 32, sigma: 4 };
    const weak = { mu: 20, sigma: 4 };
    const upset = rate([[weak], [strong]])[0]![0]!.mu - weak.mu;
    const expected = rate([[strong], [weak]])[0]![0]!.mu - strong.mu;
    expect(upset).toBeGreaterThan(expected * 2);
  });

  it('leaves a match of one side alone', () => {
    expect(rate([[initialRating(), initialRating()]])).toEqual([[initialRating(), initialRating()]]);
    expect(ordinal(initialRating())).toBeCloseTo(0, 9);
  });
});

const unit = (userId: string, extra: Partial<SeatingUnit> = {}): SeatingUnit => ({ userId, pids: [userId], level: 0, ...extra });

describe('tables', () => {
  it('are as few and as even as can be', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => tableSizes(n).join('+')))
      .toEqual(['2', '3', '4', '3+2', '3+3', '4+3', '4+4', '3+3+3', '4+3+3', '4+4+3', '4+4+4']);
    expect(tableSizes(1)).toEqual([]);
  });

  it('seat everybody once in the first draw, differently with another seed', () => {
    const units = 'abcdefghi'.split('').map(id => unit(id));
    const tables = drawRandom(units, createRng(1), 'a');
    expect(tables.map(t => t.seats.length)).toEqual([3, 3, 3]);
    expect(tables.flatMap(t => t.seats).sort().join('')).toBe('abcdefghi');
    expect(tables.every(t => t.seats.includes(t.hostId))).toBe(true);
    expect(drawRandom(units, createRng(2), 'a').map(t => t.seats.join(''))).not.toEqual(tables.map(t => t.seats.join('')));
  });

  it('keep the two players of a machine together', () => {
    const units = [unit('a'), unit('b', { pids: ['b', 'b#1'] }), unit('c'), unit('d', { pids: ['d', 'd#1'] }), unit('e')];
    for (let seed = 1; seed <= 20; seed++) {
      const tables = drawRandom(units, createRng(seed), 'a');
      expect(tables.flatMap(t => t.seats)).toHaveLength(7);
      for (const user of ['b', 'd']) {
        const table = tables.find(t => t.seats.includes(user))!;
        expect(table.seats).toContain(`${user}#1`);
      }
      expect(tables.every(t => t.seats.length <= 4)).toBe(true);
    }
    // Three machines of two: sizes 3+3 are impossible, nobody is left out
    const pairs = ['a', 'b', 'c'].map(id => unit(id, { pids: [id, `${id}#1`] }));
    expect(drawRandom(pairs, createRng(1), 'a').map(t => t.seats.length).sort()).toEqual([2, 4]);
  });

  it('by level: the best together, and so on down', () => {
    const units = 'abcdefg'.split('').map((id, i) => unit(id, { level: 10 - i }));
    expect(drawByLevel(units, [], 'a').map(t => t.seats.join(''))).toEqual(['abcd', 'efg']);
  });

  it('by level: a table that would repeat swaps a neighbour with the next', () => {
    const units = 'abcdefgh'.split('').map((id, i) => unit(id, { level: 10 - i }));
    const tables = drawByLevel(units, [['a', 'b', 'c', 'd'], ['e', 'f', 'g', 'h']], 'a');
    expect(tables.map(t => t.seats.join(''))).toEqual(['abce', 'dfgh']);
    // One table only: nothing to swap with
    expect(drawByLevel(units.slice(0, 3), [['a', 'b', 'c']], 'a').map(t => t.seats.join(''))).toEqual(['abc']);
  });

  it('are simulated by a computer, by who has not failed, by the organiser', () => {
    expect(chooseHost([unit('a', { touch: true }), unit('b'), unit('c')], 'c')).toBe('c');
    expect(chooseHost([unit('a', { touch: true }), unit('b'), unit('c')], 'z')).toBe('b');
    expect(chooseHost([unit('a'), unit('b', { hostFails: 1 })], 'b')).toBe('a');
    expect(chooseHost([unit('b', { touch: true }), unit('a', { touch: true })], 'z')).toBe('a');
  });
});

describe('a round as it travels', () => {
  it('goes there and back', () => {
    const text = formatRound([[2], [1, 0], [3]], new Set([3]));
    expect(text).toBe('2|01|3!');
    expect(parseRound(text, 4)).toEqual({ groups: [[2], [0, 1], [3]], ridiculous: [3] });
  });

  it('is refused when it is not one', () => {
    for (const bad of ['', '2', '2|2', '0|4', '0||1', '0|1|', 'x', '0|1|2|3|0', 12, null, '0123456789012345678']) {
      expect(parseRound(bad, 4)).toBeNull();
    }
    expect(parseRound('0|2', 2)).toBeNull();      // Seat 2 at a table of two
    expect(parseRound('01', 2)).toEqual({ groups: [[0, 1]], ridiculous: [] });
  });
});

describe('following a table', () => {
  const frame = (phase: TrackedFrame['round']['phase'], alive: boolean[], extra: Partial<TrackedFrame> = {}, roundWinner: number | 'draw' | null = null): TrackedFrame =>
    ({ round: { phase, players: alive.map((a, slotIndex) => ({ slotIndex, alive: a })), roundWinner }, ...extra });

  it('tells a round when it ends: the survivor, then the dead from the last to the first', () => {
    const tracker = new PlacementTracker();
    // Before the first round the table is shown with nobody having played
    expect(tracker.feed(frame('waiting_ready', [true, true, true, true]))).toBeNull();
    expect(tracker.feed(frame('countdown', [true, true, true, true], { roundStarted: true }))).toBeNull();
    expect(tracker.feed(frame('playing', [true, true, true, true]))).toBeNull();
    expect(tracker.feed(frame('playing', [true, true, true, false], { deaths: [{ slotIndex: 3 }], ridiculousDeathSlots: [3] }))).toBeNull();
    expect(tracker.feed(frame('playing', [false, false, true, false], { deaths: [{ slotIndex: 0 }, { slotIndex: 1 }] }))).toBeNull();
    expect(tracker.feed(frame('waiting_ready', [false, false, true, false], {}, 2))).toBe('2|01|3!');
    // Once
    expect(tracker.feed(frame('waiting_ready', [false, false, true, false], {}, 2))).toBeNull();
  });

  it('a draw: the last to die tie for the first place', () => {
    const tracker = new PlacementTracker();
    tracker.feed(frame('playing', [true, true, true], { roundStarted: true }));
    tracker.feed(frame('playing', [true, true, false], { deaths: [{ slotIndex: 2 }] }));
    expect(tracker.feed(frame('waiting_ready', [false, false, false], { deaths: [{ slotIndex: 0 }, { slotIndex: 1 }] }, 'draw'))).toBe('01|2');
  });

  it('counts only who played the round, and needs two of them', () => {
    const tracker = new PlacementTracker();
    // Seat 1 is away this round
    const players = [{ slotIndex: 0, alive: true }, { slotIndex: 2, alive: true }];
    tracker.feed({ round: { phase: 'playing', players, roundWinner: null }, roundStarted: true });
    expect(tracker.feed({ round: { phase: 'waiting_ready', players: [players[0]!, { slotIndex: 2, alive: false }], roundWinner: 0 }, deaths: [{ slotIndex: 2 }] })).toBe('0|2');
    // The next round forgets the last
    tracker.feed({ round: { phase: 'countdown', players, roundWinner: null }, roundStarted: true });
    tracker.feed({ round: { phase: 'playing', players: [players[0]!], roundWinner: null } });
    expect(tracker.feed({ round: { phase: 'waiting_ready', players: [players[0]!], roundWinner: 0 } })).toBeNull();
  });
});

const here = (names: string, extra: Record<string, Partial<ParticipantProfile>> = {}): Record<string, ParticipantProfile> =>
  Object.fromEntries(names.split('').map(id => [id, { name: id.toUpperCase(), want: -1, ...extra[id] }]));

describe('a tournament', () => {
  it('lists who would play: not who sits out, and one extra player per machine', () => {
    const profiles = here('abc', { b: { want: null }, c: { guests: [{ id: 1, name: 'C2' }, { id: 2, name: 'C3' }] } });
    expect(participants(profiles)).toEqual([{ pid: 'a', name: 'A' }, { pid: 'c', name: 'C' }, { pid: 'c#1', name: 'C2' }]);
  });

  it('needs two to start', () => {
    const t = createTournament();
    expect(startStage(t, here('a'), 'a', createRng(1))).toBe(t);
    expect(startStage(t, here('ab', { b: { want: null } }), 'a', createRng(1))).toBe(t);
  });

  const playing = (names = 'abcde'): Tournament => startStage(createTournament(60_000), here(names), 'a', createRng(3));

  it('starts a stage: tables drawn, everybody with a line at 0', () => {
    const t = playing();
    expect(t.status).toBe('playing');
    expect(t.stage).toBe(1);
    expect(t.tables.map(x => x.seats.length)).toEqual([3, 2]);
    expect(Object.keys(t.players).sort().join('')).toBe('abcde');
    expect(standingsOf(t).every(row => row.rating === 1000 && row.place === 1)).toBe(true);
    expect(tableOfUser(t, t.tables[1]!.seats[0]!)).toBe(1);
    expect(tableOfUser(t, 'z')).toBe(-1);
  });

  it('takes the rounds a table host reports, and only from it', () => {
    const t = playing();
    const [first] = t.tables;
    const host = first!.hostId;
    const other = first!.seats.find(pid => pid !== host)!;
    const report = { id: t.id, stage: 1, table: 0, rounds: ['0|1|2', '2|01'] };
    expect(acceptedRounds(t, 0, host, report)).toEqual(report.rounds);
    expect(acceptedRounds(t, 0, other, report)).toBeNull();                              // Not the host
    expect(acceptedRounds(t, 0, host, { ...report, stage: 2 })).toBeNull();              // Another stage
    expect(acceptedRounds(t, 0, host, { ...report, id: 'other' })).toBeNull();           // Another tournament
    expect(acceptedRounds(t, 0, host, { ...report, table: 1 })).toBeNull();              // Another table
    expect(acceptedRounds(t, 0, host, { ...report, rounds: ['0|1|3'] })).toBeNull();     // No seat 3 at a table of 3
    expect(acceptedRounds(t, 0, host, { ...report, rounds: 'x' })).toBeNull();
    expect(acceptedRounds(t, 0, host, null)).toBeNull();

    const folded = foldReports(t, here('abcde', { [host]: { report }, [other]: { report: { ...report, rounds: ['1|0|2'] } } }));
    expect(folded.tables[0]!.rounds).toEqual(report.rounds);
    expect(folded.status).toBe('playing');
    // Folding again changes nothing, and rounds are never taken back
    expect(foldReports(folded, here('abcde', { [host]: { report } }))).toBe(folded);
    expect(foldReports(folded, here('abcde', { [host]: { report: { ...report, rounds: ['0|1|2'] } } }))).toBe(folded);
  });

  it('shows live standings, and commits them when every table is done', () => {
    const t = playing();
    const reports = (done: boolean): Record<string, Partial<ParticipantProfile>> => Object.fromEntries(t.tables.map((table, i) =>
      [table.hostId, { report: { id: t.id, stage: 1, table: i, rounds: [table.seats.length === 3 ? '0|1|2' : '0|1'], ...(done && { done: true }) } }]));
    const live = foldReports(t, here('abcde', reports(false)));
    expect(live.status).toBe('playing');
    expect(Object.values(live.players).every(p => p.rounds === 0)).toBe(true);           // Not committed yet
    const rows = standingsOf(live);
    expect(rows[0]!.wins).toBe(1);
    expect(rows[0]!.rating).toBeGreaterThan(1000);
    // Who lost is below where they started, and far from a negative number
    expect(rows[rows.length - 1]!.rating).toBeLessThan(1000);
    expect(rows[rows.length - 1]!.rating).toBeGreaterThan(900);
    expect(rows.every(row => row.rounds === 1)).toBe(true);
    // The winners of each table are at the top
    expect(rows.slice(0, 2).map(r => r.pid).sort()).toEqual(t.tables.map(x => x.seats[0]!).sort());

    const done = foldReports(live, here('abcde', reports(true)));
    expect(done.status).toBe('standings');
    expect(standingsOf(done).map(r => [r.pid, r.rating])).toEqual(rows.map(r => [r.pid, r.rating]));
    expect(Object.values(done.players).every(p => p.rounds === 1)).toBe(true);
  });

  it('closes the table of a host who is gone, and passes over that host next time', () => {
    const t = playing();
    const gone = t.tables[0]!.hostId;
    const after = foldReports(t, here('abcde'), new Set([gone]));
    expect(after.tables[0]!.done).toBe(true);
    expect(after.tables[1]!.done).toBeUndefined();
    expect(after.players[gone]!.hostFails).toBe(1);
    expect(closeStage(after).status).toBe('standings');
  });

  it('draws the next stage by level, with newcomers and without who left', () => {
    let t = playing('abcdefg');
    const reports = Object.fromEntries(t.tables.map((table, i) =>
      [table.hostId, { report: { id: t.id, stage: 1, table: i, rounds: [table.seats.map((_, s) => s).join('|')], done: true } }]));
    t = foldReports(t, here('abcdefg', reports));
    expect(t.status).toBe('standings');
    const order = standingsOf(t).map(r => r.pid);
    // "g" leaves, "h" arrives
    const leaver = order[6]!;
    const stay = order.filter(pid => pid !== leaver).join('') + 'h';
    const next = startStage(t, here(stay), 'a', createRng(9));
    expect(next.stage).toBe(2);
    expect(next.tables.flatMap(x => x.seats)).not.toContain(leaver);
    expect(next.players[leaver]!.rounds).toBe(1);                 // Keeps their line
    expect(next.players.h!.rounds).toBe(0);
    // The two winners of the first stage now meet
    expect(next.tables[0]!.seats).toEqual(expect.arrayContaining(order.slice(0, 2)));
    expect(next.tables.every(table => table.rounds.length === 0 && !table.done)).toBe(true);
  });

  it('does not take the reports of the tournament before for those of a new one', () => {
    // One table, the same host and the same stage number in both tournaments
    const first = startStage(createTournament(60_000), here('ab'), 'a', createRng(1));
    const old = { id: first.id, stage: 1, table: 0, rounds: ['0|1', '0|1', '0|1'], done: true };
    const ended = endTournament(foldReports(first, here('ab', { [first.tables[0]!.hostId]: { report: old } })));
    expect(ended.status).toBe('ended');
    const again = startStage(ended, here('ab'), 'a', createRng(2));
    expect(again.stage).toBe(1);
    expect(again.id).not.toBe(first.id);
    expect(stageKey(again)).not.toBe(stageKey(first));
    // The host's old report is still in its profile when the new stage starts
    const host = again.tables[0]!.hostId;
    expect(foldReports(again, here('ab', { [host]: { report: old } }))).toBe(again);
    // Nor after switching the tournament off and on
    const fresh = startStage(createTournament(60_000), here('ab'), 'a', createRng(1));
    expect(fresh.id).not.toBe(first.id);
    expect(acceptedRounds(fresh, 0, fresh.tables[0]!.hostId, old)).toBeNull();
  });

  it('counts a table host who came back without the game as one who failed', () => {
    const t = startStage(createTournament(60_000), here('abcde'), 'a', createRng(3));
    const host = t.tables[0]!.hostId;
    const lost = { id: t.id, stage: 1, table: 0, rounds: [], done: true, failed: true };
    const after = foldReports(t, here('abcde', { [host]: { report: lost } }));
    expect(after.tables[0]!.done).toBe(true);
    expect(after.players[host]!.hostFails).toBe(1);
    // A table that just ended is not a failure
    const other = t.tables[1]!.hostId;
    const ended = foldReports(t, here('abcde', { [other]: { report: { id: t.id, stage: 1, table: 1, rounds: ['0|1'], done: true } } }));
    expect(ended.players[other]!.hostFails).toBeUndefined();
  });

  it('does not trust what a profile says of its players', () => {
    const odd = { name: 7, want: -1, guests: [{ id: 'x', name: 3 }] } as unknown as ParticipantProfile;
    expect(participants({ a: odd })).toEqual([{ pid: 'a', name: 'Player' }]);
    const spaced = { name: '  Ana   la   ' + 'x'.repeat(40), want: -1, guests: [{ id: 2, name: '' }] } as ParticipantProfile;
    const [ana, extra] = participants({ a: spaced });
    expect(ana!.name).toHaveLength(24);
    expect(ana!.name.startsWith('Ana la x')).toBe(true);
    expect(extra).toEqual({ pid: 'a#2', name: `${ana!.name} 2` });
    expect(participants({ a: { name: 'A', want: -1, guests: 'no' as unknown as [] } })).toEqual([{ pid: 'a', name: 'A' }]);
  });

  it('ends, and a new one starts everybody again', () => {
    let t = closeStage(playing());
    t = endTournament(t);
    expect(t.status).toBe('ended');
    const again = startStage(t, here('abc'), 'a', createRng(1));
    expect(again.stage).toBe(1);
    expect(Object.keys(again.players).sort().join('')).toBe('abc');
    expect(Object.values(again.players).every(p => p.rounds === 0 && p.mu === 25)).toBe(true);
  });

  it('lets names change until the first stage starts, and not after', () => {
    const setup = createTournament(60_000);
    expect(namesLocked(setup)).toBe(false);
    let t = startStage(setup, here('abc', { a: { name: 'Ana' } }), 'a', createRng(1));
    expect(t.players.a!.name).toBe('Ana');
    expect(namesLocked(t)).toBe(true);
    t = closeStage(t);
    const next = startStage(t, here('abcd', { a: { name: 'Another' }, d: { name: 'Dani' } }), 'a', createRng(1));
    expect(next.players.a!.name).toBe('Ana');             // Kept
    expect(next.players.d!.name).toBe('Dani');            // A newcomer brings theirs
    // After it has ended the names are free again
    expect(namesLocked(endTournament(closeStage(next)))).toBe(false);
    const again = startStage(endTournament(closeStage(next)), here('ab', { a: { name: 'Another' } }), 'a', createRng(1));
    expect(again.players.a!.name).toBe('Another');
  });

  it('has bots: added and tuned by the organiser, drawn and rated like anybody', () => {
    let t = addBot(addBot(createTournament(60_000)), 'hard');
    expect(t.bots).toEqual([{ id: 1, level: 'normal' }, { id: 2, level: 'hard' }]);
    t = setBotLevel(t, 1, 'easy');
    expect(removeBot(t, 2).bots).toEqual([{ id: 1, level: 'easy' }]);
    for (let i = 0; i < 20; i++) t = addBot(t);
    expect(t.bots).toHaveLength(8);
    t = { ...t, bots: t.bots!.slice(0, 2) };

    // One human and a bot are enough; bots alone are not
    expect(canStartStage(t, here('a'))).toBe(true);
    expect(canStartStage(t, {})).toBe(false);
    expect(canStartStage(createTournament(), here('a'))).toBe(false);

    const playing = startStage(t, here('abc'), 'a', createRng(2));
    expect(playing.tables.map(x => x.seats.length)).toEqual([3, 2]);
    expect(playing.tables.flatMap(x => x.seats)).toEqual(expect.arrayContaining([botPid(1), botPid(2)]));
    expect(playing.players[botPid(2)]).toMatchObject({ name: 'Bot 2', bot: 'hard', rounds: 0 });
    // A human simulates every table
    expect(playing.tables.every(x => !x.hostId.startsWith('ai:') && x.seats.includes(x.hostId))).toBe(true);
    // No more changes while it is played
    expect(addBot(playing)).toBe(playing);
    expect(removeBot(playing, 1)).toBe(playing);
    // A bot plays every round, whoever is in the room
    expect(planTableRound({ hostId: 'a', seats: ['a', botPid(1), 'b'], rounds: [] }, new Set(['a']))).toEqual([0, 1]);
    // And is rated: it won the only round of its table
    const table = playing.tables.findIndex(x => x.seats.includes(botPid(1)));
    const seat = playing.tables[table]!.seats.indexOf(botPid(1));
    const others = playing.tables[table]!.seats.map((_, i) => i).filter(i => i !== seat).join('');
    const done = closeStage(foldReports(playing, here('abc', { [playing.tables[table]!.hostId]: { report: { id: playing.id, stage: 1, table, rounds: [`${seat}|${others}`] } } })));
    expect(standingsOf(done)[0]).toMatchObject({ pid: botPid(1), wins: 1, bot: 'easy' });
  });

  it('never leaves a table to the bots alone', () => {
    // By level the three humans would be together and the four bots at a table of their own
    const units: SeatingUnit[] = [
      ...'abc'.split('').map((id, i) => unit(id, { level: 10 - i })),
      ...[1, 2, 3, 4].map(n => unit(`ai:${n}`, { level: 0, bot: true })),
    ];
    const tables = drawByLevel(units, [], 'a');
    expect(tables.flatMap(x => x.seats)).toHaveLength(7);
    for (const table of tables) {
      expect(table.seats.some(pid => !pid.startsWith('ai:'))).toBe(true);
      expect(table.hostId.startsWith('ai:')).toBe(false);
    }
    // More tables than humans: the bots left over sit the stage out
    const crowd = [unit('a'), ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => unit(`ai:${n}`, { bot: true }))];
    const few = drawByLevel(crowd, [], 'a');
    expect(few).toHaveLength(1);
    expect(few[0]!.hostId).toBe('a');
  });

  it('plans a round without the seats of who is not there', () => {
    const table = { hostId: 'a', seats: ['a', 'b', 'b#1', 'c'], rounds: [] };
    expect(planTableRound(table, new Set(['a', 'b', 'c']))).toEqual([0, 1, 2, 3]);
    expect(planTableRound(table, new Set(['a', 'c']))).toEqual([0, 3]);
  });

  it('does not trust a tournament that is not one', () => {
    expect(validTournament(playing())).not.toBeNull();
    expect(validTournament({ ...playing(), status: 'x' })).toBeNull();
    expect(validTournament({ ...playing(), tables: [{ hostId: 'a', seats: [], rounds: [] }] })).toBeNull();
    expect(validTournament(null)).toBeNull();
  });
});

describe('a table whose time is up', () => {
  it('plays no more rounds, whoever is ready and however long action is held', () => {
    const players = makePlayers(2);
    players[0]!.control = { type: 'local', scheme: 'arrows' };
    const game = new TronGameState(players, 'ffa', 'blank', createRng(1));
    skipCountdown(game);
    game.holdNextRound = true;                       // Mid-round: the round goes on
    game.tick(inputs({}, {}));
    expect(game.phase).toBe('playing');
    game.players[1]!.kill();
    game.tick(inputs({}, {}));
    expect(game.phase).toBe('waiting_ready');
    for (let i = 0; i < READY_LOCK_TICKS; i++) game.tick(inputs({}, {}));
    game.tick(inputs({ action: true }, { action: true }));
    expect(game.playersReady.size).toBe(2);
    for (let i = 0; i < FORCE_AFTER_TICKS + FORCE_ROUND_TICKS + 10; i++) game.tick(inputs({ action: true }, {}));
    expect(game.phase).toBe('waiting_ready');
    expect(game.currentRound).toBe(1);
    // ...and no forced round is announced
    expect(game.serialize().match.forcing).toBeUndefined();
  });
});
