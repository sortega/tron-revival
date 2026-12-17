# Projectile Collisions

How bullets, tracers and H-bombs decide what they hit. The weapons themselves are described
in [old-tron-design.md](./old-tron-design.md); this document covers the collision rules of
the rewrite, in `TronGameState.tickProjectiles`.

## Common rules

Every tick a projectile moves from its previous position to a new one. **Bullets and
bombs** are tested along the whole path they travel, in this order:

1. **Portals** teleport it.
2. **Solid pixels** (trails, scenery) on the path stop it: it explodes there.
3. **Players**: an alive player whose head is close enough to the path is hit. The owner is
   immune for the first 10 ticks so a shot does not hit its own shooter on the way out.
4. **Items**, then **other projectiles**.

**Tracers** do not work as in the original, where a tracer was a lit pixel that jumped: see
"Tracers stop at the first thing on their path" below.

The arena wraps around, and so does every one of these tests: the path is always the short
segment actually travelled. On the tick a projectile crosses an edge, the segment continues
past the edge and targets are compared at their position **and** at their wrapped-around
position. (A bug until Nov 2026: the segment was drawn from the old position to the
*wrapped* new one, across the whole arena, so a shot leaving through an edge hit anyone on
that row or column — typically its own shooter.)

| Projectile | Speed (px/tick) | Hits a player within | Effect on the player |
|------------|-----------------|----------------------|----------------------|
| Bullet (Glock) | 5 × speed factor | 6 px of the path | Explosion: kills everyone within 6 px, shield or not |
| Tracer (Rifle, Uzi, Shotgun, level guns) | 5–50 | 1 px on both axes of **its path** (the 3 × 3 pixels around the head) | Kills that player, shield or not |
| H-bomb | 2 | its body, see below | Blast: kills everyone within 50 px |

## Tracers stop at the first thing on their path

In the original (`PROCESS Traya`) a tracer is a point that jumps `speed` pixels per frame
and acts only on the pixel it lands on, so it flies over thin trails. The rewrite does
**not** follow it there: a tracer checks its whole path. (History: swept until Nov 2026;
landing points like the original for some weeks; swept again as an experiment from
16 November, because a rifle burst kept jumping over the trail right in front of the
shooter, who then crashed into a trail "that should have been destroyed"; **kept** on
2 December 2026 by the owner.)

Each tick, a tracer:

1. advances `speed` pixels (portals teleport it);
2. anywhere on that stretch: is stopped by a satellite, sets off a flying bomb, damages an
   item;
3. stops at the **first** solid pixel or head on it — a head counts within the 3 × 3
   pixels around the path (not its owner's in the first 10 ticks) — kills that head, and
   is *spent* there; it is also spent when its lifetime is over;
4. a spent tracer stays lit where it is for one more tick and then goes, **erasing the
   3 × 3 pixels around it**.

What follows from it:

- **Nothing is jumped over.** The first trail or wall in the way takes the fire, and gets
  the hole.
- **A rifle burst always opens the first wall it meets**: its five tracers hit the same
  spot, so one burst makes one 3 px hole per wall, and the next burst goes through it to
  the next wall.
- **The Uzi eats the nearest surface**, not what is behind it: with a thin wall 5 px ahead
  it took 73 px of a block behind the wall in four ticks, through the holes it had made,
  where landing-point tracers took more than 150.
- **Guns are deadlier per tracer** than in the original. A model of a stationary head (not
  the simulation), from when both were compared:

  | | Swept (now) | Landing points (the original) |
  |---|---|---|
  | Shotgun blast kills at 60 / 100 / 200 px | 100 / 100 / 74 % | 77 / 55 / 18 % |
  | Uzi, one tick, head at 15 / 25 / 45 px | 99 / 81 / 19 % | 25 / 16 / 9 % |

## Weapon match-ups

The firearms keep the original's rock-paper-scissors, which follows from four numbers
taken from `PROCESS Weapon` / `Traya` / `Disparo`:

| Weapon | Shots | Speed (px/tick) | Reach | Hits a player within |
|--------|-------|-----------------|-------|----------------------|
| Glock | 1 bullet per press, 20 | 5 | until it hits something | 6 px (explosion) |
| Rifle (AK-47) | bursts of 5 tracers, dead straight, 200 (11 s) | 5 | 600 px | 3 × 3 px of its path |
| Shotgun | 30 pellets per press, ±5°, 20 blasts | 10–30 | 100–300 px | 3 × 3 px of its path |
| Uzi | 20 tracers per tick while held, ±30°, 10 s | 10–50 for 1 tick | 10–50 px | 3 × 3 px of its path |

- **Uzi beats Glock**: its cloud of tracers sets off incoming bullets (below). It loses to
  the shotgun and the rifle, which kill from far outside its 50 px.
- **Shotgun beats Glock** the same way, and is outranged by the rifle.
- **Rifle** has the longest reach but must pass within a pixel of the target; a Glock
  bullet only has to pass within 6 px, so the Glock is the easier one to aim.

### The rifle's line of fire

Held down, the rifle fires a burst of 5 tracers on consecutive ticks, **every 20 ticks**,
for about 11 s (200 rounds), as in the original. Each tracer does 5 px per tick and kills
whatever head is within a pixel of its path. Players crossing an established line of fire
— **measured when tracers killed only where they landed**; with swept tracers the
right-angle figure stays within the 20–45 % that `tests/projectiles.test.ts` bounds, the
others were not measured again:

| Crossing | Killed |
|----------|--------|
| At a right angle | 30 % |
| At 20° (spends longer near the line) | 55 % |
| At a right angle with Turbo | 19 % |

Other cadences were measured and not taken (right angle / 20° / Turbo / how long 200
rounds last): every 15 ticks 41 / 78 / 25 %, 8.6 s; every 15 ticks with a shot every other
tick 66 / 84 / 24 %, 8.6 s; every 12 ticks with a shot every other tick 86 / 96 / 32 %,
6.9 s. Swept and firing every 15 ticks (until Nov 2026): 83 %.

## Bullets against tracers

A Glock bullet that crosses a tracer — rifle, Uzi, shotgun pellet or level gun — **explodes
there**, like on any obstacle: tracer fire shoots bullets down. The tracer flies on. In the
original a bullet explodes on any lit pixel it touches, and a tracer is one; here the
bullet's path is tested against the whole jump of the tracer, which is more reliable than
the original and is what keeps Uzi and shotgun fire a defence against the Glock.

- The test is between the two paths travelled in the tick (closer than 3 px), not between
  end positions, so fast Uzi tracers cannot jump over a bullet. Along the bullet's path the
  first thing met counts: a player, a satellite or a tracer.
- Tracers of the bullet's own shooter do not set it off.
- Tracers do not collide with each other (a shotgun spread would destroy itself), and two
  bullets that meet destroy each other in one explosion.

An H-bomb is as touchy as in the original: **a single tracer or bullet that crosses its
body sets it off**, where it is and with its normal blast — so shooting a bomb down is
only safe from a distance. The shot is used up. As everywhere else, the test is the shot's
whole path in the tick against the bomb's 12 × 18 body, and the first thing on the path
counts. (In the original a bullet, being a sprite, did not interact with a bomb; here it
sets it off like a tracer.)

## H-bomb

The bomb is drawn as a 12 × 18 px missile and collides as one: a box 18 px long and 12 px
wide, centred on its position and oriented along its heading. (The original tested the
sprite's pixels against the players' and 20 control points on its outline against the
background.)

- **Solid pixels**: the bomb explodes as soon as its **nose** touches one — the 12 px wide
  band from its previous centre to 9 px ahead of its new centre is tested.
- **Players**: the bomb explodes when an alive player's head is inside the box grown by
  2 px on every side (the head is not a point). This covers a bomb passing just in front of
  a player, who then drives into its side or tail.
- **Items**: within 15 px of the path, as for any projectile.
- **Other bombs**: box against box; two bombs make a mega explosion.

### Blast

The blast is centred on the pixel or player that was hit, and it is **round** (the 2001
source used squares; the 2003 build erases a disc of 60 too, and keeps boxes for players
and items, [old-tron-2003.md](./old-tron-2003.md)):

| | Radius |
|---|---|
| Trails and scenery erased | 60 px |
| Players killed (shield or not), satellites destroyed | 50 px |
| Items destroyed | 70 px |

Distances wrap around the arena edges. Two bombs that collide make one blast with all three
radii doubled. The erased disc reaches guests and the renderer as a stack of horizontal
strips in `clearedAreas`.

### Two bombs: the white flash

When two bombs collide (the double blast) the **whole game area goes white**: completely
white for 0.4 s (28 ticks), then the arena comes back as the white fades away over 4 s
(280 ticks, linear). The original (2003 build) flashes too — a `fade` to white and back, with 21 explosions
and its own sound — though shorter; it is the game's way of saying that something out of
the ordinary went off.

- It covers the 750 × 600 arena and everything in it (trails, heads, items, the level),
  and **not the side panel**.
- It is drawn under the countdown and under the table between rounds, which stay readable
  if the blast ended the round; it goes on fading during that wait, and a new round
  starts without it.
- The simulation counts it down (`whiteFlashFrames` in the state, 308 at the collision),
  so every machine shows the same instant of it, and somebody who joins or whose tab was
  hidden sees what is left of it.
- A single bomb does not flash, however it is set off. Pads and phones shake for both
  ([haptics.md](./haptics.md)).

Cleared lines and areas are one-shot events for the renderer and for guests. They are only
emitted when at least one pixel was actually erased, so shots through empty space cost
neither drawing nor bandwidth (an Uzi used to send 20 no-op lines per tick).

## Validation

`tests/projectiles.test.ts`:

- A bullet, a rifle tracer and a bomb fired towards an edge cross it without hitting the
  shooter or a bystander; a bullet still hits a player waiting just across the edge.
- Random bomb fly-bys: the bomb never survives a tick in which a player's head is inside
  its body.
- A bomb flown at a wall explodes when its nose reaches the wall, not its centre.
- Two bombs fired at each other collide half-way with the doubled blast and start the
  flash: fully white for 28 ticks, fading for 280, gone after 308 and at the next round; a
  single bomb does not flash. `tests/e2e/flash.e2e.mjs`: in the browser the arena is pure
  white right after, partly white later, and the side panel never is.
- The blast erases a disc: pixels 57 px away diagonally go, pixels in the corners of the
  old square stay; an item 64 px away is destroyed, one 78 px away is not.
- A bullet fired into Uzi fire from 8 directions and 3 distances never reaches the Uzi's
  owner; one meeting a rifle tracer head-on explodes half-way; a shooter's own tracers do
  not set off their bullet.
- The rifle's line of fire kills between 20 % and 45 % of right-angle crossings and 200
  rounds last 785 ticks; a tracer
  kills a head 1 px beside its path and misses one 2 px beside it.
- A rifle burst leaves a 3 px hole in a thin wall at any of five distances and flies on;
  Uzi fire leaves a wall 5 px ahead alone and eats what lies in its cone.
- Match-ups: Uzi reach ≤ 55 px < shotgun ≤ 310 px < rifle; shotgun fire stops a bullet
  from 8 directions; a shot passing 4 px beside a player kills with the Glock and misses
  with the rifle.
- A single fast tracer whose path crosses a bomb sets it off; one passing beside it does
  nothing; rifle fire sets off an oncoming bomb in mid-flight, far from the shooter.
- The blast erases a disc: pixels 57 px away diagonally go, pixels in the corners of the
  old square stay; an item 64 px away is destroyed, one 78 px away is not.
- A bullet fired into Uzi fire from 8 directions and 3 distances never reaches the Uzi's
  owner; one meeting a rifle tracer head-on explodes half-way; a shooter's own tracers do
  not set off their bullet.
- Rifle fire sets off an oncoming bomb in mid-flight, far from the shooter; a single tracer through
  its body takes exactly 10 points and disappears.
