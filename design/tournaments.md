# Tournaments

More than four people in one room: an organiser splits them into tables that play at the
same time, the tables change between stages, and a global ranking is shown between one
stage and the next. Decided with the owner on 2026-12-16.

Related: [networking.md](./networking.md) (rooms, the game stream),
[spectators.md](./spectators.md) (people without a seat), [teams.md](./teams.md).

## What it is

| | |
|---|---|
| Who organises | The host of the room. **TOURNAMENT is the third game mode** of the lobby, beside free-for-all and teams (2026-12-16; it was a switch of its own for a few hours) |
| Who plays | Everybody in the room who has not chosen to sit out, up to **12 users** |
| A stage | Everybody is split into **tables** of 2 to 4 that play at the same time, free-for-all, for **M minutes** (1 to 30, 5 by default) |
| End of a stage | When its time is up a table finishes the round in progress and stops. When every table has stopped, everybody sees the standings |
| Next | The organiser presses **NEXT STAGE** or **END TOURNAMENT**. There is no fixed number of stages: a short tournament or an open league |
| Ranking | A rating like TrueSkill, updated after every round from the order of the deaths at the table |
| Tables | Drawn at random for the first stage; by level afterwards |

Not in this version: teams, watching another table, a podium (the
last standings are the result), more than 12 users, and more than one extra player per
machine.

## Tables

- **Sizes**: `ceil(n / 4)` tables as even as possible — 5 → 3+2, 6 → 3+3, 7 → 4+3,
  8 → 4+4, 9 → 3+3+3, 10 → 4+3+3, 12 → 4+4+4. A table of 2 only happens with 5 (and with
  2 or 3 people, who make one table). A tournament needs at least 2 participants.
- **Participants** are players, not machines: a user, and the **one** extra player they
  may have on their machine (`userId#guest`). The two always sit at the same table, since
  one machine is in one game: the unit of the draw is the machine.
- **First stage**: machines in random order, dealt to the tables.
- **Later stages, by level** (Swiss style): machines sorted by rating (the better of its
  players), cut into tables from the top. If that would repeat a table of the previous
  stage exactly, neighbours across the cut are swapped once.
- **Who simulates a table**: one of its players, the **table host**. Preferred: a
  computer over a phone (`caps.touch` in the profile), then who has not failed as a table
  host before, then the organiser, then the lowest id.

## Bots

The organiser may add up to 8 bots (**+ BOT**, with the usual three levels) while no stage
is being played (2026-12-16). A bot is a participant like any other: it is drawn to a
table, it has a line in the standings (marked 🤖) and a rating, and the table host's
machine plays it. Its id is `ai:<n>`, its name `Bot <n>`.

- A table always has a human, who simulates it. After the draw, a table of bots only
  swaps one of them for a human of a table with two or more; if there are not enough
  humans for that, the bots of such a table do not play the stage.
- A table goes on while its host has somebody to play against, bots included.

## Names

A participant's name is theirs to change **until the first stage starts**: in the list of
participants their own name and that of their extra player are fields to type in. From
then on the names are those of the standings and stay as they are (the nickname field of
the settings is disabled too), until the tournament has ended.

## Rating

The Weng–Lin model with the Plackett–Luce likelihood (the one of OpenSkill; TrueSkill
itself belongs to Microsoft), written here in `src/tournament/rating.ts`: `mu` 25,
`sigma` 25/3 to begin with, `beta` = sigma/2, ties allowed.

- **A round is a match**: survivors first (tied if several), then the dead from the last
  to the first; those who die on the same tick tie. A round with fewer than two rated
  players is not counted.
- The standings are sorted by **`mu − 3·sigma`**, shown as **ELO**: `1000 + 10 × (mu −
  3·sigma)`, rounded. Everybody starts at 1000 and moves from there, as in chess, and
  nobody sees a negative number (at first it was shown from 0, and losing the first
  rounds gave a negative level; changed 2026-12-16). It is not the Elo formula: the name
  is the one people know. Then come rounds played, wins and ridiculous deaths.
- Who plays more rounds sees their sigma fall sooner, and tables play different numbers
  of rounds in the same minutes: this is why the rounds played are shown. Accepted.
- Somebody who leaves keeps their line (greyed); somebody who arrives starts at 1000 from
  the next stage.

## How it works on the network

One room, as today: everybody is connected to everybody (Trystero's mesh). A table is
**not** a room of its own. It was tried on paper: every Trystero room keeps its own peer
connections, so a room per table would open a second set of WebRTC connections between
the same people at every stage, with its own signalling and its own way to fail. Instead:

- The **table host** runs the simulation (`createHostSession`, as a room's host does) and
  sends the stream to the users of its table only; they send their inputs to it. The
  messages are the room's own `s`, `i` and `sync`, targeted. `RoomConnection` routes by
  **game host**: the host of the user's table during a stage, the room's host otherwise.
- The **room state** stays written by the organiser alone and gains `tournament`:

```ts
interface Tournament {
  id: string;                          // Another for every tournament of the room
  bots?: { id: number; level: 'easy' | 'normal' | 'hard' }[];
  status: 'setup' | 'playing' | 'standings' | 'ended';
  stage: number;                       // 0 before the first
  stageMs: number;                     // Length of a stage
  players: Record<string, Standing>;   // By participant id; committed when a stage ends
  tables: TournamentTable[];           // Of the stage in progress, or of the last one
}
interface Standing { name: string; mu: number; sigma: number; rounds: number; wins: number; mr: number; hostFails?: number; bot?: 'easy' | 'normal' | 'hard' }
interface TournamentTable {
  hostId: string;
  seats: string[];       // Participant ids in seat order (seat = colour)
  rounds: string[];      // One per round played, see below
  done?: boolean;
}
```

- A **round** travels as a short string: seat numbers in groups from best to worst,
  groups separated by `|`, a `!` after a seat that died a ridiculous death —
  `"2|01|3!"`: seat 2 survived, 0 and 1 died together, 3 died first and ridiculously.
- The **table host reports** in its own profile (per-user state, which only it can
  write): `report: { id, stage, table, rounds, done?, failed? }`. The organiser copies the
  rounds of a valid report (right tournament, right stage, right table, from that table's
  host, well-formed) into the
  room state, so they outlive the reporter. Every client computes the **live standings**
  from `players` and the rounds so far with the same pure function (`standingsOf`).
- **Stage clock**: the room state carries only the length. Each table host counts from
  the moment its game starts: every table plays the same time and no two clocks are
  compared. At the deadline the host tells its simulation not to start another round
  (`holdNextRound`); when the round in progress ends it reports `done`. The others at
  the table see "stage over" and return to the room's screen a few seconds later.
- A stage ends when every table is done; the organiser's client then commits the
  ratings (`players`), and `status` becomes `standings`.
- While `tournament` is set nobody is seated in the room's four seats; the user limit is
  12 (`userLimit`) instead of 4 seats + 6.

### Seats during a stage

The seats of a table are fixed by the draw. Before each round the table host drops the
seats of users who are not in the room at that moment (`planTableRound`), so that
somebody who vanished does not hold up the ready-up; they get their seat back if they
return. No fill-in bots are added; the table's own bots always play.

### Telling stages apart

Stages are numbered from 1 in every tournament, and a room can hold one tournament after
another. What a client remembers about a stage (the table it left, the stage that was on
when it arrived) and what a table host reports are therefore tied to the tournament's
`id` as well as to the stage number (`stageKey`): without it, the first stage of a second
tournament was taken for the first stage of the first — nobody sat down, and the old
rounds of a host were counted again (found in the audit of 2026-12-17). A table records at
most 400 rounds in a stage.

### When things go wrong

| What | Then |
|------|------|
| A table host leaves, reloads or vanishes for 10 s | The table is over: the rounds reported count, its players wait for the next stage. That host is passed over next time (`hostFails`: counted when it vanishes, and when it comes back without the game and says so with `failed`) |
| A player leaves | The table goes on without them; fewer than 2 players left **for 10 s** ends the table (a reload is shorter). They are not in the next draw |
| A player reloads | They come back to their table through the snapshot, as in any game (asked for twice if the table host is not reachable at once). If a round started without them meanwhile, they watch it and play the next |
| Somebody arrives during a stage | They wait, and are in the next draw |
| The organiser presses END STAGE NOW | Tables not done are closed as they are |
| The organiser leaves | The room closes, as always. Everybody is back at the menu |

## Screens

- **Lobby, organiser**: the game mode is FFA, TEAMS or TOURNAMENT. With TOURNAMENT the four
  seats give way to the list of participants (with "sit out" for oneself, the names to
  type, + BOT), the minutes per stage, and START. Another mode: the room is as before.
- **During a stage**: the game screen of the table, with the time left in the header, no
  join code, no "watch"/"play" buttons and no "back to lobby". Leaving asks first when
  this machine is the table host ("the table ends for everybody").
- **Not at a table** (sitting out, arrived late, table over): the room's screen with the
  tables in progress (who, rounds played) and the live standings.
- **Between stages**: the standings — position, name, ELO, rounds, wins, DD (MR in Spanish) — and for
  the organiser NEXT STAGE and END TOURNAMENT. Ended: the same table, titled as final,
  and the organiser can start a new one.

## Code

- `src/tournament/rating.ts` — the model. `seating.ts` — table sizes, the two draws, the
  table host. `placements.ts` — `PlacementTracker`: from a game's frames to round
  strings. `tournamentLogic.ts` — the state above, its transitions (`startStage`,
  `foldReports`, `closeStage`, `endTournament`), the bots (`addBot`, `removeBot`,
  `setBotLevel`), `canStartStage`, `namesLocked`, validation, `standingsOf`,
  `planTableRound`.
- Simulation: `TronGameState.holdNextRound`, reachable through the host session
  (`holdNextRound()`, a `hold` message to the worker); `observer` among the options of
  `createHostSession`, for the tracker.
- `roomLogic.ts`: `SharedRoom.tournament`, `Profile.caps` and `report`, `userLimit`,
  `buildTableConfig` (the game of a table as one of its users sees it).
- `RoomConnection`: the organiser's actions (`setTournament`, `setStageMs`, `startStage`,
  `endStage`, `endTournament`, `addTournamentBot`, `removeTournamentBot`,
  `setTournamentBotLevel`), `canStartStage`, the routing by game host (`gameHostId`), the fold of the
  reports with the 10 s grace for an absent table host, `getTableSeat` (a user's table,
  whether it is done, whether to ask for a snapshot), `publishReport`, `endTableGame`.
  The protocol version is `teratron/v5`.
- `NetworkLobby`: `checkTable` / `enterTable` (the table host's tracker, clock and report;
  the guests' session), and the views of `tournamentViews.ts`. `TronGame` takes `stage`
  (the clock and "stage over"), `confirmLeave` and `onEnded`.
- Stages of seconds for tests: `?stageSeconds=<n>` on the organiser's page. Test hook:
  `window.__teratronTournament()`.

## Validation

- Unit: rating against hand-worked values, order-independence of ties, and that winners
  climb; table sizes for 2 to 12; draws (machines kept together, no repeated table);
  the tracker with simultaneous deaths, draws, ridiculous deaths; reports refused when
  they come from the wrong user, stage or table, or are malformed; folding twice changes
  nothing; `holdNextRound` with everybody ready.
- Browser (`npm run test:e2e:tournament`: `tests/e2e/tournament.e2e.mjs`, 5 Chromes, tables
  of 3 and 2, stages of 20 s with `?stageSeconds=`): the tables form, play and stop; everybody shows the
  same standings; the second stage is drawn by level; a guest reloads; a table host
  leaves.
- By hand, with phones, before it is published.
