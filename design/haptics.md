# Haptics

Gamepads and phones shake when something hits the player holding them. Part of idea F1 in
[research/ideas.md](./research/ideas.md).

Related: [gamepad.md](./gamepad.md), [touch-controls.md](./touch-controls.md),
[projectiles.md](./projectiles.md) (the bomb).

## What shakes

Only for players **steered on this machine**, each on their own device:

- **Gamepads**: the pads that drive the player (`vibrationActuator`, `dual-rumble`; nothing
  on pads or browsers without it).
- **The phone**: for the player the on-screen controls drive (`navigator.vibrate`).
  Android only: iOS Safari has no Vibration API, so nothing happens there. A phone cannot
  vary the strength, so strength becomes length.

## When

| Event | Who feels it | Gamepad | Phone |
|-------|--------------|---------|-------|
| **Death** | The player who died | 250 ms at full strength | 250 ms |
| **A bomb goes off nearby** | Every living player within reach of the blast | 400 ms, strength by distance | 60–200 ms by distance |

**Reach of a bomb.** The blast kills within 50 px (100 px when two bombs collide). It is
felt within 4 times that: **200 px** (400 px for the double blast, more than half of the
750 × 600 arena), measured the short way round the edges, like the blast itself.

```
reach    = 200 × (1 for a bomb, 2 for two bombs colliding)
strength = 1 − 0.7 × distance / reach        (1 at the centre, 0.3 at the edge of the reach)
```

Gamepad: strong motor at `strength`, weak motor at `0.6 × strength`. Phone:
`60 + 140 × strength` ms.

A player the blast kills gets the death shake and not this one. Dead players feel nothing.
The Glock's small explosions do not shake anything.

There is no setting to turn it off: phones follow their own vibration setting, and pads
are held on purpose.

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
- `InputManager.rumble(slot, ms, strength)` — the pads of the slot, and the phone if the
  slot is the touch player.
- `TronGame.draw` — asks the watcher on every display frame; deaths as before.

## Validation

- Unit tests (`tests/haptics.test.ts`): strength at the centre, at the edge, beyond, and
  across the arena edge; the double blast reaches twice as far; small explosions are
  ignored; the watcher reports each blast once and forgets between rounds.
- Browser test (`tests/e2e/gamepad.e2e.mjs`): a death shakes the pad of who died and not
  the other's (fake `vibrationActuator`); on a phone layout a death also calls a fake
  `navigator.vibrate` for 250 ms.
- By hand: the bomb, on a real pad and on an Android phone.
