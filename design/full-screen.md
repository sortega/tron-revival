# Full screen, and a screen that stays on

Two things about the game screen that have nothing to do with the rules.

Related: [touch-controls.md](./touch-controls.md) (the phone's game screen),
[gamepad.md](./gamepad.md).

## Full screen on a desktop

The header of the desktop game screen has a **⛶ FULL SCREEN** button, beside SOUND. (The
phone's game screen has had its ⛶ button from the start; it puts the whole page in full
screen, or on iOS explains "Add to Home Screen".)

- It puts **the game picture alone** in full screen: the canvas grows to the largest 4:3
  that fits the screen, centred on black, without the border, the header or the keys
  hint. Outside full screen the picture keeps its limits (90 % of the width, 85 % of the
  height of the window).
- **Escape** leaves it — the browser's own key, and its own reminder when entering. The
  button reads **⛶ EXIT FULL SCREEN** while it is on (seen when full screen came from
  elsewhere and for consistency; in full screen the button itself is not visible).
- What the header and the line under the picture offer is out of reach meanwhile: sound,
  back to the lobby or the menu, the join code and its QR, a spectator's "play next
  round". Everything needed to play is in the picture (ready is the action key).
- A tournament table's clock ([tournaments.md](./tournaments.md)) is part of the picture's
  element, so it is seen in full screen too.
- Leaving the game screen leaves full screen, since the picture is gone.
- **The F key** does what the button does, in and out (2026-12-13), as in video players.
  No control scheme uses F (they take the arrows, Space, W A D, I J L and the numeric
  pad), and it is ignored while typing in a field, with Ctrl, Cmd or Alt (the browser's
  find) and when held down. The button's tooltip names it. F used to show the FPS
  counter, a debugging aid: that is now **Shift+F**. F11 remains the browser's own full
  screen, which the game does not notice (it shows the whole page).
- The button is not there in a browser without the Fullscreen API.

## The screen stays on

While the game screen is shown — playing or watching, desktop or phone — the game holds
a **screen wake lock**, so that the display does not dim, lock or start the screensaver.
Keys reset the computer's idle timer by themselves; a **gamepad does not**, and neither
does watching, nor a phone lying on the table between rounds.

- The browser drops the lock when the tab is hidden; it is asked for again when the tab
  comes back.
- It is released on leaving the game screen: menus and the lobby do not keep the screen
  on.
- Where there is no Wake Lock API (old browsers, a page not served over HTTPS) or the
  system refuses (battery saver), nothing happens and nothing is said.

## Implementation

- `src/util/screen.ts` — `fullscreenSupported()`, `fullscreenElement()`,
  `toggleFullscreen(el)` (with the prefixed variants), and `keepScreenAwake()`, which
  returns the function that stops it.
- `TronGame` — the button and its label, the wake lock for the life of the screen.
- `TronRenderer` — the desktop canvas sizes itself to the whole window when its
  container is the full-screen element (on `resize` and `fullscreenchange`).

## Validation

`tests/e2e/screen.e2e.mjs` (`npm run test:e2e:screen`), headless Chrome: the lock is
asked for when a game starts, again after the tab was hidden, and released on going back
to the menu; the button puts the picture in full screen, filling the height of the
window, and it shrinks back on leaving. On real hardware (in `TODO.md`): that a pad-only
game outlasts the screensaver delay.
