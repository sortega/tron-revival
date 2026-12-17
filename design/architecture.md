# Teratron Web - Architecture

High-level architecture of the web revival of Teratron. Detailed designs:

- [old-tron-design.md](./old-tron-design.md) — the original game (the reference for gameplay)
- [old-tron-2003.md](./old-tron-2003.md) — the last build of the original, decompiled: what it adds to the 2001 source and where the rewrite differs
- [local-and-ai.md](./local-and-ai.md) — sessions, local play, AI players, automated validation
- [networking.md](./networking.md) — connectivity, rooms and lobby, netcode, resilience
- [level-hazards.md](./level-hazards.md) — per-level hazards: automatic doors, shell bursts, the dentist's hand
- [projectiles.md](./projectiles.md) — what bullets, tracers and bombs hit, and how
- [items-and-portals.md](./items-and-portals.md) — which items appear, how many and where; the portal's mouths
- [bodyguards.md](./bodyguards.md) — satellites: what they block, attack and how they wear out
- [teams.md](./teams.md) — team mode: scoring and how it is shown
- [spectators.md](./spectators.md) — watching a game, the join code on the game screen, joining from the next round
- [touch-controls.md](./touch-controls.md) — steering on phones
- [gamepad.md](./gamepad.md) — game controllers
- [haptics.md](./haptics.md) — pads and phones that shake
- [full-screen.md](./full-screen.md) — full screen on a desktop, and a screen that stays on
- [tournaments.md](./tournaments.md) — more than four people: tables, stages and a ranking
- [death-replays.md](./death-replays.md) — how each player died, between rounds
- [usage-stats.md](./usage-stats.md) — what the published game counts, and what it never sends
- [i18n.md](./i18n.md) — English and Spanish, and where the texts are
- [how-to-play.md](./how-to-play.md) — the card that explains the game to newcomers
- [screen-layout.md](./screen-layout.md) — menu, local set-up and lobby on a desktop and on a
  phone held either way
- [display-layer.md](./display-layer.md) — the display bitmap, kept apart from the collision
  bitmap: trail shade, head markers, levels with a background
- [sound.md](./sound.md) — the sounds and how they are played
- [bots-human.md](./bots-human.md), [bots-territory.md](./bots-territory.md) — the bots'
  human imperfections and their reading of the arena (detail of local-and-ai.md)
- [refactoring-proposal-effects-weapons.md](./refactoring-proposal-effects-weapons.md) — pending
  proposal to split weapons/effects out of the simulation class

## Principles

1. **Faithful gameplay**: mechanics follow the original (70 ticks/s, 750×600 arena, pixel
   collisions, same items and weapons).
2. **One simulation, many front ends**: the rules run identically in a local game, on a
   network host, and headless in tests.
3. **Static hosting only**: no game server. Multiplayer is peer-to-peer with host authority.
4. **Simplicity**: vanilla TypeScript + Canvas 2D, a handful of small dependencies.

## Technology

| Concern | Choice |
|---------|--------|
| Language / build | TypeScript (strict), Vite |
| Rendering | Canvas 2D: level + trail layers derived from a display bitmap, composited every frame |
| Multiplayer transport | Trystero (WebRTC data channels, Nostr signaling), optional TURN |
| Wire format | MessagePack with compact positional encodings |
| Gamepad input | Gamepad API, polled once per tick; pads add to the keys of the player they drive ([gamepad.md](./gamepad.md)) |
| Touch input | Own touch handling with selectable steering modes ([touch-controls.md](./touch-controls.md)); nipplejs only for the legacy stick |
| Tests | Vitest (headless simulation, bots, simulated network), Playwright-driven Chrome for e2e |

## Layers

```
screens/            MainMenu · LocalSetup · NetworkLobby          (DOM; styles in screens.css)
game/TronGame       game screen: layout, InputManager, TronRenderer, sound, Ticker
        │  GameSession interface
game/session/       HostSession (authoritative; local games + network host, runs bots)
                    GuestSession (prediction, dead reckoning, snapshots)
        │  HostTransport / GuestTransport
network/            RoomConnection (Trystero) · roomLogic (pure lobby rules)
                    serialization · ice (TURN config) · LaggedTransport (debug)
game/               TronGameState · TronPlayer · movement · PixelGrid · ItemLauncher
game/ai/            BotController
```

Rules of the layering:

- `game/` (except `TronGame`, `TronRenderer`, `SoundManager`, `Ticker`, `input/InputManager`)
  has no DOM, audio, timers or `Math.random()`; randomness comes from an injected seedable
  RNG. This is what makes headless, reproducible tests possible.
- The game screen only knows the `GameSession` interface.
- Network code never contains game rules; `roomLogic.ts` contains lobby rules without any
  networking, so it is unit-testable.

## Simulation

- Fixed timestep: `TICK_RATE = 70`. `Ticker` drives `session.step()` from
  `requestAnimationFrame` with an accumulator; a network host keeps ticking in a hidden tab
  through a Web Worker timer.
- `TronGameState.tick(inputs)` advances one tick; `serialize()` returns the frame: the state
  to draw plus **one-shot events** (new trail pixels, cleared pixels, sounds, deaths, round
  start…). Events must be applied exactly once, in order — the session's `onFrame` callback
  guarantees that for hosts and guests alike.
- Collision map: `PixelGrid`, a typed array of palette indices (plus coarse 8 px occupancy
  used by bots). The pristine level is kept separately and restored at round start and by
  the Eraser item; weapons damage the live grid, and the renderer shows the damage.
- Movement rules shared between host and guest prediction live in `movement.ts`.
- Round flow: `countdown` → `playing` → `waiting_ready` (everyone presses action to toggle
  "ready"; the next round starts when all are). In network games the players can change at
  that point ([spectators.md](./spectators.md)). Action presses are ignored for the first
  `READY_LOCK_TICKS` (18 ticks, a quarter of a second; it was 1 s until 2026-12-13) of
  `waiting_ready`, so a shot fired as the round
  ends is not taken as "ready". A button held through the lock must be released and
  pressed again.
- **Forcing the next round** (2026-12-13), for when somebody does not ready up. It is not
  advertised anywhere. A player on the machine that runs the game — any human of a local
  game, the host's own players in a network game — **keeps action pressed** between
  rounds (a press that began after the ready lock). Nothing of this happens in the first
  `FORCE_AFTER_TICKS` (5 s) of the score screen, so that nobody is rushed: a button
  already down then starts counting at that moment. After `FORCE_SHOW_TICKS` (0.5 s) of
  counting the holder counts as ready whatever the press toggled, and the line under the table reads
  "Forcing new round in Ns" for everybody, guests and spectators too, N counting down the
  whole seconds left; at `FORCE_ROUND_TICKS` (5 s) the next round starts as if everybody
  were ready, with the same change of players. Letting go before that calls it off, and
  the holder stays ready. A guest's held button does nothing more than its press did.
  The seconds left travel in the match state (`forcing`), so the display needs no clock.
  The line it replaces says "Press ACTION when ready" (`¿Otra? Pulsa ACCIÓN`), and the
  forcing line is worded after it: `Forzando otra ronda en N s`.

## Rendering

What is drawn is not the collision map. `ArenaDisplay` (`src/game/display/`) keeps a
**display bitmap** — colour and kind (trail / level) per cell — fed by the same one-shot
events, and derives from it two off-screen layers, level and trails, including any shade
around them (a pure function of the neighbouring cells, so erasing leaves no ghosts).
`TronRenderer` composites background, level layer and trail layer with portals, items,
projectiles, explosions, bodyguards, heads, the sidebar and overlays each display frame.
Provisional (predicted) trail pixels are drawn on top every frame without being stored.
A level may have a display-only background image. Variants, costs and the reasoning are in
[display-layer.md](./display-layer.md).

The sidebar is a third off-screen canvas, redrawn only when what it shows changes (about
once a second, for the timers). Measurements and the renderer alternatives that were tried
(WebGL, `ImageData`) are in [research/performance.md](./research/performance.md).

The sidebar has one panel per slot, showing the player's active effect and weapon with the
time or ammunition left. The numbers are white with a black edge so that they read on
every panel colour. A player who dies **loses the weapon and effects** (in the
simulation, not just on screen) and the panel goes most of the way to the grey panel of a slot
nobody plays in ([teams.md](./teams.md), "Display"). In team mode the panels use the team colours ([teams.md](./teams.md)).

A **bot** has a small robot head between its effect and its weapon (and on top of the
"Muerte ridícula" sign, which replaces the rest of the panel), one face per
difficulty: green eyes and a smile (easy), yellow eyes and a grille (normal), red slanted
eyes, teeth and horns (hard). The three 24 px sprites (`bot_easy`, `bot_normal`,
`bot_hard`) are drawn by `scripts/make-bot-icons.mjs` in the manner of the item icons.
While it drives, the face also shows the bot's mood — hunting, fleeing, wanting an item
([local-and-ai.md](./local-and-ai.md), "Moods").
Every machine must know the difficulty, so `GamePlayer.bot` carries it (`control` says
`ai` only on the machine that runs the bot) and the roster of the game stream has it as an
optional fifth field ([spectators.md](./spectators.md)).

Every death goes off with a small **explosion** where the player was (the original's
`Puf()`): the same animation as a bullet impact, but it clears and kills nothing, and it
plays to the end even when the death ended the round.

The round summary lists, under each dead player's name, how they died and **who did it**.
Every death is a one-shot event `{slotIndex, cause, x, y, by?}`; `by` is the slot of the
player responsible, which can be the victim:

| Cause | `by` | Shown as |
|-------|------|----------|
| `tracer` | whoever fired it (`-1` for a level gun) | *shot by Ana* · *shot by their own bullet* · *shot by the level* |
| `bullet` | whoever fired the Glock bullet — after bouncing off a satellite, the satellite's owner | *blown up by Ana* · *blown up by their own bullet* |
| `bomb` | whoever launched the H-bomb, also when someone else set it off (none when two bombs collide) | *bombed by Ana* · *bombed by their own bomb* |
| `bodyguard` | the satellite's owner | *killed by Ana's satellite* |
| `trail` | the owner of the trail, in free-for-all (team-mates share a colour) | *crashed into Ana's trail* |
| `crossing` | the other player | *head-on collision with Ana* |
| `own-trail`, `level`, `door` | — | *crashed into their own trail*, … |

**What the Shield does.** It takes its player through trails, scenery and closed doors
(`design/level-hazards.md`), and that is all. It does not stop tracers, bullets, bombs or
satellites, and it does not go through the head of another player: two heads that come
to be on the same pixel, or that cross on diagonals, both die (`crossing`, by the other),
shielded or not. (The pixel a head is on is not in the collision grid yet, so without this
rule heads would pass through each other and die on the trail behind, which a Shield
ignores.) In the original the Shield meant complete invincibility but for doors.

### Levels

A level is one 750×600 PNG: it is drawn as the background, and every pixel of it that is
not pure black is an obstacle of that colour. The obstacle grid is **decoded from the
file** (`src/game/png.ts`, a small decoder using `DecompressionStream`), not read back
from a canvas: browsers may alter canvas read-backs (Safari adds noise as a fingerprinting
protection), and a single off-black pixel is a wall. Reading from a canvas remains only as
a fallback when the file cannot be decoded. With `?perf=1` the readout shows how many
pixels the canvas read-back would have got wrong on this device. `tests/png.test.ts`
checks the decoder against `pngjs` on every level.

**Changing level in one frame.** A level needs its files (the PNG, decoded for the
obstacles; a display background and the door sprites for some), and the round on it
starts before they are there. The game screen therefore **holds the last picture** — the
table of the round that ended — while the level of the state it would draw is not the one
that is loaded, and the renderer swaps in everything of the new level at once, when all
of it is ready: players, items, walls and background appear together, never the new
round on the old level or a level without its background. Before the first level there is
no picture to hold: `Loading…`. Once a level is in, the files of the next one in the
rotation are fetched ahead, so that the hold is normally too short to see. If a level
cannot be loaded the game is drawn without it rather than frozen.

**No invisible walls.** The original maps carried fringes of nearly-black pixels around
their walls (anti-aliasing and shadows: 27 000 pixels on Warzone, 11 500 on Portals, a
few thousand on four others), solid but impossible to see. `npm run levels:clean`
(`scripts/clean-levels.mjs`) turns into pure black every pixel whose brightest channel is
below 32 and that touches free space, directly or through other such pixels; dark pixels
shut inside a wall stay, so that walls get no pin-holes. The level images in the
repository are the cleaned ones (the five palette images were written back as palette
PNGs with ImageMagick, checked pixel for pixel); a test keeps them clean.

## Multiplayer in one paragraph

The host simulates; guests send sequence-numbered inputs and receive a compact state every
tick. Guests predict their own player by replaying unacknowledged inputs on top of the
latest host state, and extrapolate the others, so steering is immediate at any latency.
Rooms use Trystero's synchronised state; identities are stable per tab, so reloads rejoin.
See [networking.md](./networking.md).

## Testing strategy

| Level | What | Where |
|-------|------|-------|
| Rules | Scripted situations, seeded fuzz on real levels, determinism | `tests/rules.test.ts` |
| Bots | Seeded bot-vs-bot matches with quality thresholds | `tests/bots.test.ts`, `npm run sim` |
| Netcode | Host+guest over a simulated link (latency, jitter, drift) | `tests/netcode.test.ts` |
| Lobby | Seat reconciliation, authority, game config, queue and next-round seating | `tests/room.test.ts` |
| Spectators | Reduced stream, seats changing hands at a round start | `tests/spectators.test.ts`, `tests/e2e/spectators.e2e.mjs` |
| End to end | Headless Chromes, up to five at once, through real signaling (and TURN): eleven suites, each also runnable alone (`npm run test:e2e:<name>`). The two long bot suites, `test:e2e:bots` and `test:e2e:speedup`, are not part of the chain | `npm run test:e2e` |

## Deployment

`npm run build` produces static files (`dist/`). They are published to GitHub Pages by
the **Deploy** workflow (`.github/workflows/deploy.yml`), run by hand: `npm run deploy`
starts it for `main` as pushed (`gh workflow run`), or Actions → Deploy → Run workflow.
No secret is involved in a deploy: the relay's credentials are published encrypted with
a password (`public/relay.lock.json`, made with `npm run relay:lock`; networking.md, "The
relay is off until somebody unlocks it").
`npm run deploy:branch` is the old way (build here, push to the `gh-pages` branch), for a
repository whose Pages still read that branch.
