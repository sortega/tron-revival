# Bodyguards (satellites)

The *Bodyguard* item gives the player who picks it up a satellite. A player can collect
several. Satellites are in the original as last built (2003), not in its 2001 source; what
they did there is in [old-tron-2003.md](./old-tron-2003.md), and since December 2026 this
is it, but for the bouncing bullet.

Related: [projectiles.md](./projectiles.md), [local-and-ai.md](./local-and-ai.md) (bots).

## Behaviour

Since 17 December 2026 a satellite moves as in the 2003 build of the original
(`Guardaespaldas` in `old-tron/TRON-2003.decompiled.prg`): it reacts to what is near its
owner *now*. (Until then it planned against the future course of each shot, kept to a
50 px area and spared team-mates; the owner chose the original's.) Two things are not
the original's: somebody else's Glock bullet bounces back, and a satellite does not go
for its owner's team-mates.

| | |
|---|---|
| Orbit | 28 px from the owner, 4° per tick: a turn in 90 ticks (1.3 s), anticlockwise on screen |
| Range | 38 px around the owner |
| Speed | 8 px per tick |

Every satellite has its own orbit angle, 0 when it appears. Every `playing` tick, each
satellite in turn:

1. **Looks for a target**: the first it finds within 38 px **of its owner** (plain
   distance, the edges do not count) among: Glock bullets that are not the owner's;
   tracers that are not the owner's (level guns included); other players alive, **but
   not the owner's team-mates** (the original went for them too). H-bombs are not targets.
2. **With a target**, it goes to where the target is now and turns its orbit angle
   towards it. **Without**, it goes to its place on the orbit; if it is touching another
   satellite of the same owner (7 px) it takes the opposite angle, which is how two
   satellites end up facing each other. Three or more keep jostling.
3. **Moves**: if the place is nearer than 28 px it **jumps onto it**; otherwise it advances
   8 px towards it. On its orbit it is always near enough, so it turns rigidly with the
   owner; and a target within reach of the jump is hit at once.
4. A portal mouth teleports it (design/items-and-portals.md).
5. Advances its orbit angle by 4°.

**It outlives its owner**: a satellite lasts until the round ends, or an H-bomb. When the
owner dies it goes on orbiting, and killing, around the place of the death.

**Edges: the orbiting bug, on purpose.** A satellite knows nothing about the edges of the
arena. When its place lies beyond one (the owner is near an edge, or has just gone
through it), the place is the wrapped position on the other side, and the satellite
flies there **straight across the screen** instead of taking the short way through the
edge — a second and a half for the full width — and comes back the same way. The
decompiled 2003 build confirms it (`Guardaespaldas` advances with `xadvance` towards a
place taken modulo the arena, [old-tron-2003.md](./old-tron-2003.md)); it is kept as a
feature: while crossing, the satellite protects nobody and kills anybody on its way.
(The original only wraps so at the right and bottom edges; at the left and top ones its
satellite leaves the screen. Here all four behave the same.) Satellites freeze when the
round ends.

## Contact

- **Projectiles.** A satellite stops any shot that passes within 5 px of it — **its
  owner's too**, as in the original, except the owner's H-bombs — tested against the whole path the projectile travels in the tick, so fast
  tracers cannot jump over it, and against the stretch the satellite advances. Along a
  projectile's path whatever comes first counts: a satellite behind the victim does not
  save them.
  - A **tracer** (rifle, Uzi, shotgun pellet, level gun) disappears. The satellite is not
    harmed.
  - **Somebody else's Glock bullet bounces straight back** the way it came, from the
    point of contact, and from then on belongs to the satellite's owner: whoever it kills
    was killed by the owner. The satellite that bounced it lets it go. Fired from a distance by a
    player who keeps driving down the line of fire, it comes back and kills the shooter.
    (In the original the bullet exploded there; the bounce is the rewrite's and stays.)
  - **The owner's own Glock bullet explodes there** — a bounced one too, if it meets
    another satellite of the owner. So a satellite gets in the way of its owner's fire:
    the tracers and bullets that cross it on its way round are lost.
  - Somebody else's **H-bomb** explodes there. The owner's passes (it would kill the
    owner, 28 px away).
- **Players.** Anybody but the owner whose head comes within 5 px of a satellite (or of
  the stretch it advanced in the tick) dies, shield or not, **team-mate or not** — it
  does not go for team-mates, but one who gets in its way is run over — with death cause
  `bodyguard`.

## Overwhelming a satellite

A satellite cannot be damaged by gunfire: **only an H-bomb blast destroys it** (every
satellite within 50 px of the blast goes).

It only sees shots once they are within 38 px of the owner, and deals with one at a time,
so **volume of fire** beats it: `tests/bodyguards.test.ts` bounds how often a rifle burst
and shotgun blasts get through.

## Bots

Bots that avoid hazards (`normal`, `hard`) treat the whole range around an enemy with
satellites as deadly, instead of only the satellites themselves; around a team-mate with
satellites, the orbit.

## Validation

`tests/bodyguards.test.ts`:

- A satellite keeps 28 px from its owner and goes round in 90 ticks; two of them end up
  on opposite sides.
- A Glock bullet is bounced back and kills its shooter; the owner's own bullets explode
  on its satellite; rifle bursts and shotgun blasts
  get through no more and no less often than the bounds there.
- An enemy who comes within range is killed; one who stays outside is left alone. A
  team-mate inside the orbit is left alone; one on the orbit is run over.
- A satellite goes on after its owner dies, and kills there.
- An owner going through an edge sends its satellite across the screen.
- A satellite that touches a portal mouth comes out of the other.
