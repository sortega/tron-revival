# The 2003 build of the original, decompiled

`old-tron/TRON.PRG` is the source of the original as it was in August 2001. The game that
was actually played, `old-tron/compiled/TRON.EXE`, is dated 27 February 2003 and is a later
version: 48 processes and functions against 38. Its source is lost, so the executable was
decompiled (17 December 2026). This document says how, what the 2003 game does that the
2001 source does not, and where the rewrite differs from it.

Related: [old-tron-design.md](./old-tron-design.md) (the 2001 source, described),
[research/gap-analysis.md](./research/gap-analysis.md) (2001 source against the rewrite).

## How

A DIV2 executable is a 602-byte loader plus the program's memory image compressed with
zlib: globals, the bytecode of a stack machine and the initial values of the locals.
`scripts/div2/decompile.py` turns the bytecode back into DIV source:

```
npm run decompile      # writes old-tron/TRON-2003.decompiled.prg
python3 scripts/div2/decompile.py --asm old-tron/compiled/TRON.EXE   # raw instructions
```

- The instruction set, what each instruction does and the code shapes of `IF`, `WHILE`,
  `FOR`, `FROM`, `REPEAT`, `LOOP` and `SWITCH` come from the compiler and interpreter of
  DIV Games Studio 2, which are open source (`divc.c`, `kernel.cpp`).
  `scripts/div2/builtins.json` has the language's predefined variables and functions (from
  its `ltobj.def`).
- An executable has no names. `scripts/div2/teratron-names.json` gives them by address,
  taken from the 2001 source wherever the code is the same. Its `invented` list has the
  names that are **not** the author's: those of code that only exists in 2003
  (`Guardaespaldas`, `Megaboom`, `MuerteRidicula`, `LanzaItem`, `EsperaAccion`, `Fiesta`,
  `Avion`…).
- How far to trust it: every instruction is used, the stack is empty at the end of every
  statement, every jump became a structure (no `GOTO` left), and the routines that did not
  change between 2001 and 2003 (`Puf`, `Chungo`, `R`, `Cerradura`, `Rafaga`, `Mano`…) come
  out as the 2001 source, statement by statement. The decompiled file is output: change
  the script or the names and regenerate.

Process names below are those of the decompiled file.

## What the 2003 game does that the 2001 source does not

### Things thought to be additions of the rewrite

They are in the original:

- **Satellites** (`Guardaespaldas`, automatic item 8, graph 109). See below.
- **The Slow weapon** (weapon 8, graph 124): while the button is held, every player *of
  another colour* gets `vel += 50`; 700 frames of it, shown as seconds, `lento.wav`. In the
  team game colours are the teams, so team-mates are spared.
- **Ridiculous deaths** (`M.R.` column in the results, `panico.wav`, graph 305 in the dead
  player's panel). See below.
- **The colour gag** (`Fiesta`), set off by Cambiazo. See below.
- **The mega explosion of two H-bombs** (`Megaboom`, `holoca~1.wav`) **and its white
  flash**: `fade(200,200,200,100)`, then back with `fade(100,100,100,7)`.
- **Ready-up between rounds** (`EsperaAccion`): "Pulse Accion. ESC para parar". Every
  player presses their own action key (player 4 may click) and gets a mark at the bottom
  (graphs 400–403, or 404/405 for the teams); the next round starts when all have, and not
  before 100 frames. ESC goes back to the menu. The "¿Otra? (y/n)" of 2001 is gone.
- **Round H-bomb blast**: the erased area is a disc of radius 60 (the 2001 source erased a
  120 px square).
- **A Shield takes you through a closed door**: `Banda` sets `vivo = escudo > 0`.

### Items

`LanzaItem` replaces the two copies of the 2001 `switch`:

- **6 + number of players** items at the start (was 6); then one every 200–800 frames,
  the first after 100–400, with no limit (as before).
- Automatic or weapon: **50 / 50**. Nothing else: the 10 % "no item / mystery class" is gone.
- Automatic: 24 % of the time Cambiazo (`rand(1,100) < 25`), otherwise one of the 8 at
  random. So **Cambiazo is 33.5 %** and each of the others 9.5 %.
- Weapon: weights in a table (`PesosArma` 20, 15, 20, 20, 10, 15, 10, 10; the draw is
  `rand(0,120)` against the running totals, which gives the first one more chance):

  | Glock | Rifle | Uzi | H-bomb | Lock borders | Shotgun | Turbo | Slow |
  |---|---|---|---|---|---|---|---|
  | 21 | 15 | 20 | 20 | 10 | 15 | 10 | 10 |

  of 121. (In the 2001 source the H-bomb was the most common weapon, 20 % against 16 %.)
- **Mystery items are a disguise**: one item in 7 is drawn as graph 125, whatever it is,
  and works as what it is. (2001: a class of its own, and half of them did nothing.)
- `cogidos[player]` counts the items each player picks up. Nothing reads it.

### Players

- Colours and starting places are tables now (`Colores`, `Salidas`), same values.
- **Two heads that meet both die** (`otro.vivo = 0`); in 2001 only the one that noticed.
- Touching a tracer kills (the tracer is a process with a graph now, so the `collision`
  of 2001 finally works).
- The pixel under a dead head is no longer erased.
- **Ridiculous death**: the flag `ridiculo` of the player is set when
  - the head runs into a pixel of **its own colour** (in the team game, a team-mate's
    trail too: same colour), also in the diagonal test (`Ondia`) if any of the pixels in
    the box is of its colour;
  - it is killed by **its own tracer** or by the **blast of its own H-bomb**.

  Not by its own Glock bullet: `Disparo` compares the victim with `father`, which is the
  `Weapon` process and never a player — a bug; the bomb compares with the owner. On dying
  with the flag: `panico.wav`, graph 305 at the player's panel, `ridiculas[num]++`.

### Satellites (`Guardaespaldas`)

One process per item picked up; it lives **until the round ends**, also after its owner
dies. Coordinates in thousandths of a pixel (`resolution = 1000`). Constants: orbit radius
28 px, orbit speed 4° per frame (**a turn in 90 frames, 1.3 s**), range 38 px, speed
8 px per frame. Every frame:

1. Target, the first found of: a Glock bullet of another owner within 38 px **of the
   owner**; a tracer of another owner within 38 px; **any other player** within 38 px
   (team-mates included). Distances do not wrap.
2. With a target: go to **where the target is now** (not clamped to any area) and point
   the orbit angle at it. Without: the place on the orbit; and if it touches another
   satellite of the same owner, take the opposite angle (two satellites end up opposite
   each other).
3. If the place to go is nearer than 28 px, jump onto it; otherwise advance 8 px towards
   it — **in a straight line that knows nothing of the edges**: places are taken modulo
   the arena and `xadvance` flies across the screen. (This is the "orbiting bug" that
   [bodyguards.md](./bodyguards.md) keeps on purpose, now confirmed.)
4. Touching an H-bomb: the satellite dies. Any player it touches, except its owner, dies
   (shield or not, team-mate or not).

What a satellite does to shots is in the shots' own code: a **tracer** that touches any
satellite — its owner's too — disappears; a **Glock bullet** that touches one explodes
there (it does not bounce); an **H-bomb** explodes, and its blast destroys the satellites
within 70 px (a box, wrapping). Portals teleport satellites.

### Shots

- **Glock bullet** (`Disparo`): five steps of 1 px per frame, testing at every step
  (2001: one jump of 5 px). It stops at players, items, **doors** and satellites, or when
  one of its 10 control points is on a lit pixel.
- **Tracer** (`Traya`): as in 2001 it acts where it lands; it now also stops at a **door**
  or a satellite.
- **H-bomb** (`BombaH`): stops at players, items, doors and satellites. The blast is
  centred on control point 21 of the sprite; erases a disc of 60; kills players within
  50 px on both axes and destroys items and satellites within 70 px on both axes (boxes,
  wrapping, as in 2001).
- **Two H-bombs that touch** (`Megaboom`, radius 120 at the midpoint): 21 explosions, the
  white flash, a disc of 120 erased, players and items within 120 px gone (plain distance,
  no wrap, never ridiculous). **Bug: if any satellite exists the game hangs** — the loop
  over satellites never asks for the next one.
- `LX` / `LY` are right for negative numbers now.

### Cambiazo

- 1 time in 40 it starts **`Fiesta`**: for 700 frames (10 s) the six player colours (four
  plus the two team colours) are all set to **one same** random colour, a new one every
  frame — nobody can tell the trails apart — while two planes (graphs 40 and 41) cross the screen; then the palette is restored. After that,
  1 time in the number of players, nothing else happens.
- The swap is the 2001 rotation of places among the living, done **several times**:
  `FOR (k=0; k<rand(1,npl-1); k++)`, with the limit drawn again at every turn.

### Levels and portals

- **9 levels**, 200–208; 208 is the same picture as 200 (the blank one), so the blank
  level comes up twice per cycle. Graph 209 is in the file and never used.
- Portals choose their own place, anywhere not within 40 px (on both axes) of the four
  starting corners. A player comes out **16 px** from the other mouth (was 15). H-bombs
  are teleported too (with the flush sound), and satellites.
- The Shield and Cruces timers only run while the round is on. The hand and the doors
  stay drawn when the round ends.

### The rest

- `set_fps(70,3)`: up to 3 frames skipped (was 5).
- Menu: keys 1–6 read with `key()`, Enter is 1.
- Results: columns "Pts" and "M.R."; for the teams, the sums of both.
- `DistToro` (distance around the edges) is there, wrong (`y2*600` for `y2+j*600`) and
  never called.

## The rewrite against the 2003 game

What the rewrite did differently when the executable was decompiled. "Chosen" means a
design document says the difference is on purpose; "Adopted" that the rewrite now does
as the original (the *Rewrite* column then says what it did before):
[items-and-portals.md](./items-and-portals.md), [bodyguards.md](./bodyguards.md). The
candidates left are for the owner to decide.

| # | 2003 original | Rewrite | |
|---|---------------|---------|---|
| D1 | Items: 50/50; Cambiazo a third of the automatic ones; weapons 21:15:20:20:10:15:10:10 | 40 % automatic / 60 % weapon, uniform inside each (`ItemLauncher.ts`) | **Adopted** 17 Dec 2026 |
| D2 | 6 + players items at the start | 6 | **Adopted** 17 Dec 2026 |
| D3 | 1 item in 7 disguised as mystery | 1 in 10 | **Adopted** 17 Dec 2026 |
| D4 | Satellite: orbit 28 px, a turn in 1.3 s, range 38 px, 8 px/frame | 30 px, 2 s, 50 px, 10 px/tick (`TronGameState`) | **Adopted** 17 Dec 2026 |
| D5 | Satellite goes for bullets, then tracers, then players, where they are **now**; kills team-mates; outlives its owner | Plans against the projectile's future course, spares team-mates, goes with its owner ([bodyguards.md](./bodyguards.md)) | **Adopted** 17 Dec 2026, except that it does not go for team-mates (it still kills one in its way) |
| D6 | A Glock bullet explodes on a satellite; the owner's own tracers die on it | The bullet bounces back; own shots pass | Bounce: chosen, it stays. Own shots stopping at one's own satellite: **adopted** (17 Dec 2026) |
| D7 | Satellites die in a single blast within 70 px (box) | 50 px | Candidate |
| D8 | Doors stop bullets, tracers and bombs | Shots ignore doors ([level-hazards.md](./level-hazards.md)) | Candidate |
| D9 | Mega explosion: one radius, 120, for everything, no wrap | Radii doubled: 120 / 100 / 140, wrapping | Chosen |
| D10 | Single blast: players and items by boxes (50 and 70 on each axis) | Discs | Chosen |
| D11 | The colour gag: 1 Cambiazo in 40, 10 s, two planes | 1 in 10, 4 s (`COLOR_BLINDNESS_DURATION`) | Candidate |
| D12 | Cambiazo: 1 to players−1 rotations | Random permutation | Chosen (gap analysis G6) |
| D13 | Portal exit 16 px; portals keep 40 px from the corners | 18 px (`PORTAL_OUTER_RADIUS`); 80 px | **Adopted** 17 Dec 2026 |
| D14 | Ridiculous: own colour, own tracer, own bomb; **not** own bullet (a bug) | Own bullet too | Chosen (the bug is not worth keeping) |
| D15 | Results: presses count at once, but the round does not start before 100 frames (1.4 s) | Presses right after the round are ignored instead (`readyLockTicks`), and a ready-up can be undone | Chosen (same purpose) |
| D16 | 9 levels: the blank one twice per cycle | 8 | Leave |

Already the same, and now known to be the original's doing rather than the rewrite's: the
Slow weapon sparing team-mates, a Shield through closed doors, both heads dying when they
meet, the ready-up, the round blast of 60, the white flash.
