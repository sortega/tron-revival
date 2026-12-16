// The "how to play" card: a dialog over whatever screen opened it.
// See design/how-to-play.md.

import { t } from '../i18n';
import { itemEntries } from '../game/howToPlay';
import type { ItemEntry } from '../game/howToPlay';
import { CONTROL_SCHEMES, SHARED_SCHEMES } from '../game/input/controlSchemes';
import { SPRITE_HASH } from '../game/spriteHash';
import { escapeHtml } from '../util/html';

const ATLAS = `${import.meta.env.BASE_URL}assets/sprites/items.${SPRITE_HASH}`;
const ICON_SCALE = 2;   // Items are 20 px; the portal (40 px) is shown at its own size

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

const icon = (sprite: string, scale = ICON_SCALE): string =>
  `<span class="howto-icon" data-sprite="${sprite}" data-scale="${scale}"></span>`;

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
  const shared = SHARED_SCHEMES.map((scheme, i) =>
    `<li>${t('howto.sharedPlayer', { n: i + 1, keys: escapeHtml(CONTROL_SCHEMES[scheme].label) })}</li>`).join('');
  // howto.* texts are ours and may contain <b>; values put into them are escaped here
  return `
    <div class="howto-panel ui-panel" role="dialog" aria-modal="true" aria-labelledby="howtoTitle">
      <div class="howto-head">
        <h2 id="howtoTitle" class="ui-title howto-title">${t('howto.title')}</h2>
        <button id="howtoClose" class="ui-btn ui-btn-sm ui-btn-red" aria-label="${t('howto.close')}">✕</button>
      </div>
      <div class="howto-body">
        <h3 class="ui-heading">${t('howto.game')}</h3>
        <ul class="howto-list">
          <li>${t('howto.game1')}</li>
          <li>${t('howto.game2')}</li>
          <li>${t('howto.game3')}</li>
          <li>${t('howto.game4')}</li>
        </ul>

        <h3 class="ui-heading">${t('howto.controls')}</h3>
        <p class="howto-text">${t('howto.controlsIntro')}</p>
        <ul class="howto-list">
          <li>${t('howto.keyboard', { keys: escapeHtml(CONTROL_SCHEMES.solo.label) })}</li>
          <li>${t('howto.shared')}
            <ul class="howto-list howto-keys">${shared}</ul></li>
          <li>${t('howto.phone')}</li>
          <li>${t('howto.gamepad')}</li>
        </ul>

        <h3 class="ui-heading">${t('howto.items')}</h3>
        <p class="howto-text">${t('howto.itemsRound')}</p>
        <ul class="howto-items">${automatic.map(itemRow).join('')}</ul>
        <p class="howto-text">${t('howto.itemsSquare')}</p>
        <ul class="howto-items">${weapons.map(itemRow).join('')}</ul>

        <h3 class="ui-heading">${t('howto.arena')}</h3>
        <div class="howto-item howto-portal">
          ${icon('portal_01', 1)}
          <div>
            <div class="howto-item-name">${t('howto.portals')}</div>
            <div class="howto-item-line">${t('howto.portalsLine')}</div>
          </div>
        </div>
        <ul class="howto-list">
          <li>${t('howto.hazards')}</li>
        </ul>

        <h3 class="ui-heading">${t('howto.rounds')}</h3>
        <ul class="howto-list">
          <li>${t('howto.rounds1')}</li>
          <li>${t('howto.rounds2')}</li>
          <li>${t('howto.rounds3')}</li>
        </ul>
      </div>
    </div>`;
}

let closeOpenCard: (() => void) | null = null;

/** Close the card if it is open (the screen under it is going away). */
export function closeHowToPlay(): void {
  closeOpenCard?.();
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
    if (closeOpenCard === close) closeOpenCard = null;
  };
  closeOpenCard = close;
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
      const scale = Number(el.dataset.scale) || ICON_SCALE;
      el.style.width = `${frame.w * scale}px`;
      el.style.height = `${frame.h * scale}px`;
      el.style.backgroundImage = `url(${ATLAS}.png)`;
      el.style.backgroundSize = `${atlas.size.w * scale}px ${atlas.size.h * scale}px`;
      el.style.backgroundPosition = `-${frame.x * scale}px -${frame.y * scale}px`;
    }
  });
}

/** Markup of the button that opens the card (wire it with `bindHowToPlay`). */
export function howToPlayButton(extraClass = ''): string {
  return `<button class="ui-btn ui-btn-sm ui-btn-teal howto-open ${extraClass}" type="button">${t('howto.button')}</button>`;
}

/** Make every HOW TO PLAY button inside `root` open the card. */
export function bindHowToPlay(root: ParentNode = document): void {
  for (const button of root.querySelectorAll<HTMLElement>('.howto-open')) {
    button.addEventListener('click', showHowToPlay);
  }
}
