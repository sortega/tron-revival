# Usage statistics

Whether anybody plays, how, and how often network play fails: the game counts a few
things with [GoatCounter](https://www.goatcounter.com) (the owner's site
`sortega.goatcounter.com`; no cookies, nothing stored in the browser). Decided 2026-12-16.

## What is never sent

Room codes, names, chat, user ids, anything typed. The visit is reported as `/` whatever
the address of the page (a `?room=…` is not part of it). The referrer is sent only when it
is another site.

## When nothing is sent

- Anywhere but the published site (`sortega.github.io`): development, tests, forks.
- In a browser driven by a program (`navigator.webdriver`): the test suites are silent.
- With `?stats=0` in the address: the way to opt out.

The browser's Do Not Track and Global Privacy Control settings are **not** looked at
(they were for a few hours; dropped by the owner on 2026-12-16). They are about following
a person from site to site, which these counts do not do: no cookie, no identifier.
Do Not Track is being retired by the browsers, GoatCounter's own script ignores it, and
heeding it hid a particular kind of visitor (every Brave user) from the numbers. What a
request cannot avoid carrying is the visitor's IP address and browser string, which
GoatCounter uses to tell sessions apart and says it does not store.

`?stats=debug` sends nothing either and keeps the events in `window.__stats`, on any host:
it is how they are tested and looked at.

## How

No script of GoatCounter runs in the page. `src/util/stats.ts` sends each count itself as
one request to `https://sortega.goatcounter.com/count` — `navigator.sendBeacon`, or an
image when that is refused, as GoatCounter's own script does — with `p` (the path, or the
name of the event), `e=true` for an event, `r` (referrer) and `s` (screen width) for the
visit, and `rnd`. A request that fails is forgotten. GoatCounter counts an event once per
visitor session, so a name tells "how many people did this", not "how many times".

## What is counted

An event is only a name, so what would be its properties is in the name, and numbers go in
buckets.

| Group | Names | When |
|-------|-------|------|
| Visit | the page view `/`; `lang/en`, `lang/es` | The page loads |
| Games | `game/local/<mode>/<h>h-<b>b` and `game/network/<mode>/<h>h-<b>b` (mode `ffa` or `team`, humans and bots: `game/local/ffa/2h-1b`); `game/tournament/<h>h-<b>b` for a table; `join/network` | A game starts. A network game is counted by the machine that simulates it; the others send `join/network` |
| Tournament | `tournament/stage/<players>` (people and bots) with `2-4`, `5-8` or `9-12` | The organiser starts a stage |
| Length | `rounds/<kind>/<n>` with `1`, `2-4`, `5-9`, `10+`; `minutes/<kind>/<n>` with `0`, `1-5`, `5-15`, `15+` (kind `local`, `network`, `tournament`) | The game screen is left |
| Devices | `device/phone` or `device/desktop`; `input/keyboard`, `input/gamepad`, `input/touch-buttons`, `input/touch-heading`, `input/touch-classic` | A game starts, for the players of this machine |
| Network | `net/room-created`, `net/joined`; `net/path/direct`, `net/path/relay` (the first connection of a room); `net/relay/failed`; `net/closed/<why>` with `host-closed`, `unreachable`, `no-network`, `no-identity`, `full`, `host-left`; `net/table-host-lost` | As they happen |

## Code

- `src/util/stats.ts`: `track(name)`, `trackVisit()`, `statsMode()` (send, debug or off),
  and the pure `gameEvent`, `roundsBucket`, `minutesBucket`, `countUrl`.
- Called from `main.ts` (visit), `ScreenManager.showGame` (games, devices; with what the
  screen was told in `GameScreenOptions.stats`), `TronGame.cleanup` (length),
  `RoomConnection` (room created, joined, closed, table host lost) and `NetworkLobby` (path, relay, stage).

## Validation

- `tests/stats.test.ts`: the names and buckets; the request built for a visit and for an
  event; nothing but the path, the flags and the screen width is in it; when it is off.
- `tests/e2e/replays.e2e.mjs` (it already plays local games): with `?stats=debug` a local
  game leaves its events in `window.__stats`; without it nothing is recorded; no request
  goes to GoatCounter either way.
- By hand after publishing: a visit and a game seen in the GoatCounter dashboard.
