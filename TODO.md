# Teratron Revival — Backlog

What is left to do. Finished work is not listed here once it is described in `design/`
(and it is all in the git history); a ticked item is one that is done but written down
nowhere else. Design docs are updated *before* the code for each feature (see AGENTS.md).

Legend: `[ ]` todo · `[x]` done, not documented elsewhere · **bold** = needs the owner or
a real device

---

## Needs a real device or the owner

- [ ] Tournaments (design/tournaments.md): a real one with phones before relying on it — 6 or more
  people, a phone as a table host, somebody on mobile data, a table host that locks its screen.
  Only tried with 5 headless Chromes on one computer.
- [ ] **Check the published TURN relay** (`design/networking.md`, "Setting it up"; the
      locked relay is published, `public/relay.lock.json`): unlock it in the lobby and try
      `?relay=1` in two tabs and a phone on mobile data
- [ ] **Switch Pages to GitHub Actions** (repository settings): the Deploy workflow is
      there (`npm run deploy`), but Pages still reads the `gh-pages` branch, so publishing
      is `npm run deploy:branch` for now
- [x] **Verify across networks** (phone on mobile data ↔ laptop on Wi-Fi)
- [ ] **Touch controls on a real phone**: pick a winner among BUTTONS, POINT and STICK,
      tune it, remove the losers (and nipplejs with the old stick)
- [ ] **Display on the iPhone**: tune the opacities in `display/settings.ts` and the
      twinkle in `TronRenderer.drawPlayerHead`
- [x] **Menu, local set-up and lobby on the iPhone** (`design/screen-layout.md`; checked
      only in headless Chrome at phone sizes): both orientations in Safari — nothing cut
      off beside the notch or under the tool bars, no zoom when a field gets the focus,
      the keyboard stays open while chat messages arrive and after SEND, the chat field
      stays above the keyboard, the sticky START button sits right above Safari's bottom
      bar, the small QR code scans (a tap enlarges it)
- [ ] **Performance on real phones** (list at the end of `design/research/performance.md`):
      low-end Android hosting 3 hard bots on Portals, a firefight, iOS Safari, a 120 Hz
      screen, heat. If bot spikes show inside the worker: cap the bot plans per tick
- [ ] **Play against the bots**: wall-hugging endgames and no chasing from behind may feel
      different since the territory map; `easy` is weaker than before the human-like layer
      (78 % against 69 % dead within 20 s when left alone) — lower its strength?
- [x] **Laptop vs phone: both players died at the first instant of round 1.** Not
      reproduced with two headless browsers. Deaths are logged to the console
      (`[game] X died: <cause> at x,y`); need to know which device hosted, which browser,
      and whether it was the dev server or the deployed build

## Gameplay

- [ ] **Fidelity to the 2003 build** (`design/old-tron-2003.md`, table "The rewrite against
      the 2003 game"). Adopted on 17 December: item odds, 6 + players items, mysteries,
      satellites (but for the bouncing bullet), portals. Candidates left for the owner:
      satellites destroyed within 70 px of a blast (D7), doors that stop shots (D8), the
      colour gag's odds and length (D11)
- [ ] **Play the new satellites and item mix**: only checked in unit tests. Swap is now a
      third of the automatic items; a satellite kills whoever comes within 38 px at once
      (a team-mate only if in its way) and stops its owner's own shots; portals can sit 45 px from a starting corner
- [x] Items can spawn hidden under a closed door (faithful, but maybe not fun). It's fine. It's also a bonus for the shield item.
- [ ] **Satellites crossing the screen** kill whatever is on their way and turn round
      mid-arena (`design/bodyguards.md`, "the orbiting bug, on purpose"): keep, make the
      crossing harmless, or take the short way through the edge
- [ ] Match length setting
- [ ] Keep scores across "back to lobby" (optional setting)
- [ ] **Gamepads with real pads** (`design/gamepad.md`; checked with fake pads in headless
      Chrome): feel of the dead zone (0.25) and of the stick curve, rumble, dragging
      the pad chips in the local set-up, a PlayStation
      and a Switch pad, Safari and Firefox
- [ ] **Haptics on real devices** (`design/haptics.md`; the bomb shake is only unit-tested):
      a bomb going off near a real pad and near an Android phone — reach (200 px),
      strength and length
- [ ] **Full screen and the screen staying on** (`design/full-screen.md`; checked in headless
      Chrome with a stand-in wake lock): that a pad-only game and a spectator outlast the
      screensaver delay on a desktop, and a phone its auto-lock; full screen on Safari.
- [ ] Gamepads in the menus: start a local game, pick levels and ready up in the lobby
      without touching the keyboard

## Bots

Design: `design/local-and-ai.md`, `design/bots-territory.md`, `design/bots-human.md`.

- [ ] Dodge projectiles and bomb blast areas (enemy heads are hazards in the rollouts;
      shots in flight are not). `hard` now knows which bomb is coming for it
      (`bombThreat`) but only acts on it with a gun in hand: unarmed, or once the bomb
      is too near to shoot, it does nothing (30 of 168 die in the staged attack of
      `HUMAN_REPORT=bombs`)
- [x] `normal` keeps the old bomb rule: it fires at a bomb, or through one, from as near
      as 75 px (`defusesBombs` is hard-only so far)
- [ ] Shooting items an enemy gets to first (`deniesItems`, hard): no gain in 1280 rounds,
      and it fails more often than it works (68 items destroyed, 111 taken all the same).
      Keep it, make it choosier (only weapons and shields? only when the enemy is weak
      without it?) or drop it. The Uzi and the H-bomb are not used for it
- [ ] Endgame: a real space-filling planner (finish a side chamber before sealing it;
      handle wedges between non-parallel passes) instead of the wall-hugging bonus
- [ ] Mid-game: tell which side of a cut is bigger beyond 400 cells without paying for
      large flood fills on every candidate
- [ ] Risk map: enemy lines of fire and satellites per cell (for goal choice); today they
      are only in the rollouts
- [ ] The room a bot counts at the end of its own path ignores its Shield / Crossing (the
      map's reach does not)
- [ ] Tight places: `normal` threads gaps half as often as before the human-like layer,
      `hard` does not, and both spend more time squeezed; look at replays before tuning
- [x] Late perception of trail pixels (bots see every new trail pixel at once, on the
      territory map too)
- [ ] Human-like bots build their own map on the first tick of a round (2–3 ms once):
      build it during the countdown instead
- [ ] Under colour blindness a bot still knows who is who among the *others* (which
      bike holds which weapon); only finding its own bike is modelled
- [ ] Watch a Swap under colour blindness in a real game: `easy` is lost for 1–3.6 s
      (a quarter of them die within 3 s); too much, or just right?
- [ ] Bots that know they see late could also *lead* their shots at enemies (they lead
      the ones at H-bombs); today the aim error only ever hurts
- [ ] Setting in the local set-up screen for the human-like strength (now only `?human=`)

## Networking

Design: `design/networking.md`.

- [ ] Host migration, so that a host reload or drop does not end the game in progress
- [ ] Smooth the 1-tick corrections under heavy jitter (they snap)
- [ ] Guest-side jitter buffer for remote entities if real-world jitter looks bad
- [ ] Unreliable / unordered channel for state (needs transport support) to avoid
      head-of-line blocking on lossy links
- [ ] Optional alternative signaling (MQTT / own relay) if Nostr relays are blocked somewhere
- [ ] Uzi tracers are still 45 KB/s per firing player on the wire
- [ ] `clearedLines` frame events are no longer emitted by anything: remove them from the
      protocol and the renderer
- [ ] A worker that dies in the middle of a game loses the smooth lines; the worker
      fallback path and a worker failing mid-game are untested

## Display

Design: `design/display-layer.md`.

- [ ] Remove what the derivation no longer needs (several bands, 2× layers) and the
      `lightBackground` flag, which no level uses since Paper was removed
- [ ] Lock-border pixels in a rejoin snapshot are taken for trails (same colour as the player)
- [ ] Smooth lines of two colours running side by side can over-saturate slightly
- [ ] If tablets / ≥ 3 device px per logical px matter: a 2× `bold` with a two-step fringe
- [ ] When the scenario changes, items and players are replaced first rather than at the same time

## Code and tooling

- [ ] The game screen is not part of the phone layout pass: its results / round summary
      and menus were not checked at phone sizes in both orientations
- [ ] Lobby on a phone: the players panel is still rebuilt on every room change (a tap
      that straddles one is lost); a share button using `navigator.share` next to the
      copy buttons; chat is a scroll away from the seats when upright
- [ ] Split `TronGameState` into systems (weapons, bodyguards, portals)
- [ ] Extract the game's HTML / CSS out of `TronGame`
- [ ] Run `npm run test:e2e` in CI (needs Chrome and outbound WebSocket / UDP)
- [ ] Load the networking code on demand (it is about half of the bundle)
- [ ] Remaining `npm audit` findings are dev-only: `free-tex-packer-core` (sprite build
      script) and `node-turn` (local TURN server of the e2e test)

## Spectators

Design: `design/spectators.md`. Merged from `research/spectators`; not yet tried on real
devices.

- [ ] **Try it with real phones**: joining by QR from somebody's screen, asking to play,
      stepping down; what a spectator costs a phone that hosts (CPU, battery) was not
      measured
- [ ] Bandwidth, if it matters again (`design/networking.md`, "Considered and not done"):
      a state every second tick; players as differences; tracers from a seed if swept
      tracers are dropped. The stream to a player is 6–11 KB/s in a normal game, measured
      in Node only (`npm run bench:net`), not in real browsers since the new format
- [ ] Team mode with seat changes is unit-tested only
- [ ] Trystero's `scale` plug-in or `maxUsers` if rooms with many phones prove unstable

## Ideas not yet decided

- [ ] `design/research/ideas.md` and `gap-analysis.md`: proposals ranked by value for
      effort; nothing in them is approved. Pick what to specify next.

## Tournaments (design/tournaments.md), not in the first version

- [ ] Watching another table while yours has finished
- [ ] A table host that reloads gets its table back (today the table ends)
- [ ] More than 12 users, after measuring the mesh on phones
- [ ] A podium for the end; teams
- [ ] Tables of different sizes rate differently per round (the winner of a table of 2 gains more
      than the winner of a table of 3): look at it after real tournaments
