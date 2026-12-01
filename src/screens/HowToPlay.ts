// The "how to play" card: a dialog over whatever screen opened it.
// See design/how-to-play.md.

import { MYSTERY_LINE, MYSTERY_SPRITE, itemEntries } from '../game/howToPlay';
import type { ItemEntry } from '../game/howToPlay';
import { CONTROL_SCHEMES, SHARED_SCHEMES } from '../game/input/controlSchemes';
import { SPRITE_HASH } from '../game/spriteHash';
import { escapeHtml } from '../util/html';

const ATLAS = `${import.meta.env.BASE_URL}assets/sprites/items.${SPRITE_HASH}`;
const ICON_SCALE = 2;

type Frames = Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
let frames: Promise<{ frames: Frames; size: { w: number; h: number } } | null> | null = null;

// Where each sprite is in the sheet (loaded once)
function loadFrames(): NonNullable<typeof frames> {
  frames ??= fetch(`${ATLAS}.json`)
    .then(r => (r.ok ? r.json() as Promise<{ frames: Frames; meta: { size: { w: number; h: number } } }> : null))
    .then(json => (json ? { frames: json.frames, size: json.meta.size } : null))
    .catch(() => null);
  return frames;
}

const icon = (sprite: string): string => `<span class="howto-icon" data-sprite="${sprite}"></span>`;

function itemRow(item: ItemEntry): string {
  return `
    <li class="howto-item">
      ${icon(item.sprite)}
      <div>
        <div class="howto-item-name">${escapeHtml(item.name)}${item.amount ? ` <span class="howto-amount">${escapeHtml(item.amount)}</span>` : ''}</div>
        <div class="howto-item-line">${escapeHtml(item.line)}</div>
      </div>
    </li>`;
}

function cardHtml(): string {
  const { automatic, weapons } = itemEntries();
  const solo = CONTROL_SCHEMES.solo;
  const shared = SHARED_SCHEMES.map((scheme, i) =>
    `<li>Player ${i + 1}: <b>${escapeHtml(CONTROL_SCHEMES[scheme].label)}</b></li>`).join('');
  return `
    <div class="howto-panel ui-panel" role="dialog" aria-modal="true" aria-labelledby="howtoTitle">
      <div class="howto-head">
        <h2 id="howtoTitle" class="ui-title howto-title">HOW TO PLAY</h2>
        <button id="howtoClose" class="ui-btn ui-btn-sm ui-btn-red" aria-label="Close">✕</button>
      </div>
      <div class="howto-body">
        <h3 class="ui-heading">The game</h3>
        <ul class="howto-list">
          <li>You never stop, and you leave a <b>trail</b> behind you.</li>
          <li>Touch any trail or wall — your own trail too — and you are out.</li>
          <li>The <b>last one standing</b> wins the round.</li>
          <li>The edges are open: leave on one side, come back on the other.</li>
        </ul>

        <h3 class="ui-heading">Controls</h3>
        <p class="howto-text">Three things only: <b>turn left</b>, <b>turn right</b> and <b>action</b>.
          Action fires the weapon you hold and, between rounds, says you are ready.</p>
        <ul class="howto-list">
          <li><b>Keyboard</b>, one player: ${escapeHtml(solo.label)}.</li>
          <li><b>Several at one keyboard</b> (left right · action):
            <ul class="howto-list howto-keys">${shared}</ul></li>
          <li><b>Phone</b>: the ◀ ▶ buttons on the left and ACTION on the right.</li>
          <li><b>Gamepad</b>: stick or d-pad to turn, any button for action.</li>
        </ul>

        <h3 class="ui-heading">Items</h3>
        <p class="howto-text"><b>Round</b> items work by themselves the moment you drive over them.</p>
        <ul class="howto-items">${automatic.map(itemRow).join('')}</ul>
        <p class="howto-text"><b>Square</b> items are weapons: you keep one until it runs out, and fire it with action.
          Picking up another replaces it.</p>
        <ul class="howto-items">${weapons.map(itemRow).join('')}</ul>
        <ul class="howto-items">
          <li class="howto-item">
            ${icon(MYSTERY_SPRITE)}
            <div>
              <div class="howto-item-name">Mystery</div>
              <div class="howto-item-line">${escapeHtml(MYSTERY_LINE)}</div>
            </div>
          </li>
        </ul>

        <h3 class="ui-heading">The arena</h3>
        <ul class="howto-list">
          <li><b>Portals</b> come in pairs: drive into one, come out of the other.</li>
          <li>Some levels have dangers of their own: doors that close, guns, a hand.</li>
        </ul>

        <h3 class="ui-heading">Rounds</h3>
        <ul class="howto-list">
          <li>After a round everybody presses <b>action</b> to start the next one.</li>
          <li>In teams, every member still standing scores for the team.</li>
        </ul>
      </div>
    </div>`;
}

/** Open the card over the current screen. Does nothing if it is open already. */
export function showHowToPlay(): void {
  if (document.querySelector('.howto-overlay')) return;
  const overlay = document.createElement('div');
  overlay.className = 'howto-overlay';
  overlay.innerHTML = cardHtml();
  document.body.appendChild(overlay);
  const opener = document.activeElement as HTMLElement | null;

  const close = (): void => {
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    opener?.focus?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  };
  document.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector<HTMLElement>('#howtoClose')?.addEventListener('click', close);
  overlay.querySelector<HTMLElement>('#howtoClose')?.focus();

  // The icons, once the sprite sheet's map is here
  void loadFrames().then((atlas) => {
    if (!atlas) return;
    for (const el of overlay.querySelectorAll<HTMLElement>('.howto-icon[data-sprite]')) {
      const frame = atlas.frames[el.dataset.sprite ?? '']?.frame;
      if (!frame) continue;
      el.style.width = `${frame.w * ICON_SCALE}px`;
      el.style.height = `${frame.h * ICON_SCALE}px`;
      el.style.backgroundImage = `url(${ATLAS}.png)`;
      el.style.backgroundSize = `${atlas.size.w * ICON_SCALE}px ${atlas.size.h * ICON_SCALE}px`;
      el.style.backgroundPosition = `-${frame.x * ICON_SCALE}px -${frame.y * ICON_SCALE}px`;
    }
  });
}

/** Markup of the button that opens the card (wire it with `bindHowToPlay`). */
export function howToPlayButton(extraClass = ''): string {
  return `<button class="ui-btn ui-btn-sm ui-btn-teal howto-open ${extraClass}" type="button">? HOW TO PLAY</button>`;
}

/** Make every HOW TO PLAY button inside `root` open the card. */
export function bindHowToPlay(root: ParentNode = document): void {
  for (const button of root.querySelectorAll<HTMLElement>('.howto-open')) {
    button.addEventListener('click', showHowToPlay);
  }
}
