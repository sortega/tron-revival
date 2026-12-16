# Death replays

Between rounds, under the scores, a small moving picture per player who died shows how it
happened. Idea and decisions: 2026-12-14.

Related: [teams.md](./teams.md) and [spectators.md](./spectators.md) (the screen between
rounds), [display-layer.md](./display-layer.md) (what the picture is made of).

## What is shown

- One **square of 100 × 100 arena pixels** per player who died in the round, in a row
  under the "press action" line, **in the order they died**, left to right: the row tells
  the round. Survivors have none. The spectators' lines go under the row.
- The **border has the player's colour** (the team's in team mode).
- A **ridiculous death** ("dumb death" in the English texts) has `DUMB DEATH` (`MUERTE RIDÍCULA`) written in red up the
  left side of its square. Its border is the player's like the others.
- Each shows about **1.5 s before the death and 0.7 s after**. The camera follows the
  player until they die and then stays where they died, so the crash or the blast is seen
  to the end. Near an edge of the arena the picture continues on the other side, as the
  arena does.
- They all play **in a loop, together**, each holding its last frame until the longest
  has ended and 0.6 s more. The loop starts from the beginning when the scores appear.
  (At first it followed the clock, and since the last death is still being recorded for
  0.7 s then, the loop's length kept changing and the pictures jumped about for a moment:
  fixed 2026-12-16.)
- The table moves up 70 px when there is a row, to make room (95 px in team mode, whose
  table starts lower, so that the spectators' lines still fit under the row).

## How it is recorded

Locally and best-effort, with nothing in the simulation or on the wire: every machine
records **what it has just drawn**. Host, guests and spectators each have their own
recording, of their own picture (a guest's includes its prediction).

- After the arena is drawn and before the side panel, the veil and the texts, the
  renderer hands its canvas to `DeathReplays` (`src/game/deathReplays.ts`).
- Every 50 ms (20 frames a second) it copies, for each living player, the square around
  their head into a ring of the last 30 frames. A player who dies keeps their ring, and
  14 more frames are added with the camera still.
- Memory: at most 4 players × 44 frames × 100 × 100 pixels, under 8 MB. The frames are
  small canvases, reused.
- A new round (the trails are cleared) forgets everything.

What "best-effort" means:

- **Nothing is drawn while the tab is hidden**, so nothing is recorded: the replay of a
  death that happened meanwhile is short or missing. After more than half a second
  without a frame, what was recorded of the living is dropped and recording starts again
  (otherwise a replay would hold a frame for as long as the tab was away).
- **When time is sped up** (only bots are left) the replay is as fast as the game was.
- Somebody who starts watching in the middle of a round has no replay of those who had
  already died.
- A replay shows this machine's picture: on a guest, a death may look a few pixels
  different from the host's.

## Not done

- No replay for the winner, no slow motion, no enlarging a square, no mark for who did it
  (the table says it).
- A fixed camera from the start would need the whole arena kept for every frame (50 MB).
- Recording the state and drawing it again would allow all of that; it is much more work.

## Validation

- Unit tests (`tests/death-replays.test.ts`, with canvases that only take notes): the
  ring keeps the last 1.5 s; the camera stops at the death and recording stops 0.7 s
  after; the pieces of a square across an edge or a corner; the order is that of the
  deaths; survivors and a new round leave nothing; which frame is shown when, and the
  common loop.
- Browser check (`tests/e2e/replays.e2e.mjs`): after a local round, the row has one
  square per dead player, with pixels of the arena in it, and it is gone in the next
  round.
- By eye: screenshots on the desktop and the phone layouts, free-for-all and teams.
