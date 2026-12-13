# Haptics

Gamepads and phones shake when something hits the player holding them. Part of idea F1 in
[research/ideas.md](./research/ideas.md).

Related: [gamepad.md](./gamepad.md), [touch-controls.md](./touch-controls.md),
[projectiles.md](./projectiles.md) (the bomb).

## What shakes

Only for players **steered on this machine**, each on their own device:

- **Gamepads**: the pads that drive the player (`vibrationActuator`, `dual-rumble`; nothing
  on pads or browsers without it). A pad has two motors, a **strong** one (a thud) and a
  **weak** one (a buzz), and events differ in which they use (2026-12-13).
- **The phone**: for the player the on-screen controls drive (`navigator.vibrate`).
  Android only: iOS Safari has no Vibration API, so nothing happens there. A phone cannot
  vary the strength, so strength becomes length.

## When

| Event | Who feels it | Gamepad: strong / weak motor | Phone |
|-------|--------------|---------|-------|
| **Death** | The player who died | 1 / 0.6 for 250 ms | 250 ms |
| **A bomb goes off nearby** | Every living player within reach of the blast | `strength` / `0.6 × strength` for 400 ms | 60–200 ms by distance |
| **Picking up an item** | Who picked it up | – / 1 for 150 ms | – |
| **Firing the Uzi** | Who fires | – / 1, for as long as it fires | – |
| **Firing the Glock** | Who fires | 0.9 / – for 130 ms | – |
| **Firing the shotgun** | Who fires | 1 / – for 220 ms | – |
| **A shot passes near** | A living player within 30 px of somebody else's bullet or tracer (a team-mate's too), once per shot | 0.8 / – for 140 ms | – |
| **Countdown** | Every player of this machine, at each number | – / 1 for 120 ms | – |

The motors are weights on a spindle and need time to get going: on a DualShock 4 the
first figures (weak motor at 0.5–0.6 for 70–100 ms, strong at 0.5–0.6 for 90–100 ms)
were not felt, or barely. Hence full strength on the weak motor and longer pulses.

The light events (the last six, 2026-12-13) are for pads only: a phone cannot tell a buzz
from a thud, and it would shake all the time.

**Reach of a bomb.** The blast kills within 50 px (100 px when two bombs collide). It is
felt within **4 times that: 200 px** (400 px for the double blast, more than half of the
750 × 600 arena), measured the short way round the edges, like the blast itself: a bomb
by the left edge is felt by a player by the right one.

```
reach    = 200 × (1 for a bomb, 2 for two bombs colliding)
strength = 1 − 0.7 × distance / reach        (1 at the centre, 0.3 at the edge of the reach)
```

Phone: `60 + 140 × strength` ms.

**Two things at once.** A pad plays one effect at a time and a new one replaces it, so
the game mixes: each motor keeps what it is playing unless the newcomer is at least as
strong (or the old one is over), and the pad is told again when the shorter of the two
ends. The Uzi's buzz therefore does not cut a blast's thud short.

A player the blast kills gets the death shake and not this one. Dead players feel nothing.
The Glock's small explosions do not shake anything.

There is no setting to turn it off: phones follow their own vibration setting, and pads
are held on purpose.

## How the light events are noticed

The simulation tells them, as it tells deaths: a frame carries `feels`, a flat list of
`[slot, kind, …]` (`FEEL_PICKUP`, `FEEL_UZI`, `FEEL_GLOCK`, `FEEL_SHOTGUN`, `FEEL_NEAR`),
for human players only, at most one of a kind per player and frame; it travels in the
game stream when there is any. A guest cannot work them out from what it sees: shots
arrive without their owner. The Uzi, which fires on every tick, is told every 5th tick
(its 120 ms buzz covers the gap). A shot is "near" once per shot and player.

The countdown needs nothing: the game screen pulses when the number shown changes.

## How a blast is noticed

Without a new event in the simulation or on the wire: a bomb blast is an `Explosion` with
`scale ≥ 2` (the Glock's have none), and the explosions of a round reach every machine
(`round.explosions`, 39 ticks each). The game screen remembers the bomb explosions it has
seen by position; one that was not there in the previous display frame has just gone off.
A new round starts with none.

A network guest feels the blast when the frame with the explosion arrives, at its
(predicted) own position.

## Implementation

- `src/game/haptics.ts` — no DOM: `blastStrength(player, explosion)` and `BlastWatcher`
  (the new bomb explosions of a frame).
- `src/game/haptics.ts` also has `FEEL_EFFECTS` (what each kind plays) and `RumbleMix`
  (the two motors of a pad over time).
- `InputManager.rumble(slot, { ms, strong, weak, phoneMs })` — the pads of the slot, and
  the phone if the slot is the touch player and `phoneMs` is given.
- `TronGame.draw` — asks the watcher on every display frame; deaths as before.

## Validation

- Unit tests (`tests/haptics.test.ts`): strength at the centre, at the edge, beyond, and
  across the arena edge; the double blast reaches twice as far; small explosions are
  ignored; the watcher reports each blast once and forgets between rounds; the mix keeps a stronger
  effect and gives the motor back when it ends. `tests/rules.test.ts`: picking up, firing
  and a shot passing near are told once, to the right player, and not for bots.
- Browser test (`tests/e2e/gamepad.e2e.mjs`): a death shakes the pad of who died and not
  the other's (fake `vibrationActuator`); on a phone layout a death also calls a fake
  `navigator.vibrate` for 250 ms.
- By hand: the bomb, on a real pad and on an Android phone.
