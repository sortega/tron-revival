// Local game setup screen: choose who plays in each slot, mode and level.
// See design/local-and-ai.md.

import { store } from '../util/storage';
import { t } from '../i18n';
import type { Screen, ScreenManager } from './ScreenManager';
import { getSlotColor } from '../types/lobby';
import { normalizeLevelMode } from '../game/levelMode';
import { bindLevelPicker, levelPickerHtml } from './levelPicker';
import { CONTROL_SCHEMES } from '../game/input/controlSchemes';
import { assignPads, padInput } from '../game/input/gamepad';
import { readPads } from '../game/input/InputManager';
import { escapeHtml } from '../util/html';
import { bindHowToPlay, howToPlayButton } from './HowToPlay';
import type { SlotIndex } from '../types/lobby';
import { SLOTS, SLOT_KINDS, assignSchemes, buildLocalConfig, canStartLocal, defaultLocalSetup, defaultName } from '../game/localSetup';
import { MAX_NAME_LENGTH } from '../network/roomLogic';
import type { LocalSetupState, LocalSlotKind } from '../game/localSetup';
import { createHostSession } from '../game/session/WorkerHostSession';

const STORAGE_KEY = 'teratron-local-setup';

function loadSetup(): LocalSetupState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalSetupState>;
      const valid = new Set(SLOT_KINDS.map(k => k.kind));
      if (Array.isArray(parsed.slots) && parsed.slots.length === 4 && parsed.slots.every(k => valid.has(k))) {
        return {
          slots: parsed.slots,
          gameMode: parsed.gameMode === 'team' ? 'team' : 'ffa',
          levelMode: normalizeLevelMode(parsed.levelMode),
          pads: loadPadChoices(parsed.pads),
          names: SLOTS.map(slot => (Array.isArray(parsed.names) && typeof parsed.names[slot] === 'string' ? parsed.names[slot] : '')),
        };
      }
    }
  } catch {
    // Corrupt storage: fall back to defaults
  }
  return defaultLocalSetup();
}

function loadPadChoices(raw: unknown): Record<number, SlotIndex | null> {
  const pads: Record<number, SlotIndex | null> = {};
  if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw)) {
      const pad = Number(key);
      if (!Number.isInteger(pad) || pad < 0) continue;
      if (value === null || SLOTS.includes(value as SlotIndex)) pads[pad] = value as SlotIndex | null;
    }
  }
  return pads;
}

export class LocalSetup implements Screen {
  private setup: LocalSetupState = loadSetup();
  // Gamepads on screen now (their indices); polled, because not every browser fires the
  // events reliably, and to light up the chip of a pad that is being pressed
  private padKey = '';
  private padTimer: ReturnType<typeof setInterval> | null = null;
  private draggingPad = false;

  constructor(private container: HTMLElement, private screenManager: ScreenManager) {}

  render(): void {
    const { setup } = this;
    const schemes = assignSchemes(setup.slots);
    const canStart = canStartLocal(setup);

    // Gamepads (design/gamepad.md): a chip per pad, in the row of the human it drives
    const pads = readPads();
    this.padKey = pads.map(p => p.index).join();
    const humans = SLOTS.filter(slot => setup.slots[slot] === 'human');
    const padsBySlot = assignPads(humans, pads.map(p => p.index), setup.pads);
    const chip = (index: number): string => {
      const id = pads.find(p => p.index === index)?.id ?? '';
      return `<span class="pad-chip" draggable="true" data-pad="${index}" title="${escapeHtml(id)}">🎮 ${index + 1}</span>`;
    };
    const used = new Set([...padsBySlot.values()].flat());
    const spare = pads.map(p => p.index).filter(index => !used.has(index));
    const padHint = t(pads.length === 0 ? 'local.padsNone' : spare.length > 0 ? 'local.padsSpare' : 'local.padsDrag');

    const rows = SLOTS.map(slot => {
      const kind = setup.slots[slot]!;
      const color = getSlotColor(setup.gameMode, slot);
      const scheme = schemes.get(slot);
      const chips = (padsBySlot.get(slot) ?? []).map(chip).join('');
      const detail = kind === 'human' && scheme ? `${CONTROL_SCHEMES[scheme].label} ${chips}` : '';
      return `
        <div class="ui-seat setup-seat ${kind === 'human' ? 'setup-seat-human' : ''}" ${kind === 'human' ? `data-pad-drop="${slot}"` : ''}>
          <div class="ui-seat-dot" style="background: ${color};
                      box-shadow: ${kind === 'off' ? 'none' : `0 0 8px ${color}`}; opacity: ${kind === 'off' ? 0.3 : 1};"></div>
          <select id="slotKind${slot}" class="ui-select">
            ${SLOT_KINDS.map(k => `<option value="${k.kind}" ${k.kind === kind ? 'selected' : ''}>${t(k.label)}</option>`).join('')}
          </select>
          ${kind === 'human' ? `<input id="slotName${slot}" class="ui-input setup-name" type="text" maxlength="${MAX_NAME_LENGTH}"
            value="${escapeHtml(setup.names?.[slot] ?? '')}" placeholder="${escapeHtml(defaultName(setup.gameMode, slot))}" aria-label="${t('local.name')}"
            autocapitalize="words" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done" />` : ''}
          <div class="setup-seat-detail">${detail}</div>
        </div>`;
    }).join('');

    // Layout: screens.css and design/screen-layout.md (one column; two on a phone on its side)
    this.container.innerHTML = `
      <div class="ui-screen setup-screen">
        <div class="setup-head">
          <h1 class="ui-title setup-title">${t('local.title')}</h1>
          ${howToPlayButton()}
        </div>
        <div class="ui-panel setup-panel">
          <div class="setup-col">
            <h3 class="ui-heading">${t('setup.players')}</h3>
            ${rows}
            <div id="padHint" class="setup-pads" data-pad-drop="none">${padHint} ${spare.map(chip).join('')}</div>
          </div>
          <div class="setup-col">
            <div class="ui-field setup-mode">
              <label class="ui-label">${t('setup.gameMode')}</label>
              <div class="ui-row">
                <button id="ffaBtn" class="ui-toggle" aria-pressed="${setup.gameMode === 'ffa'}">${t('setup.ffa')}</button>
                <button id="teamBtn" class="ui-toggle" aria-pressed="${setup.gameMode === 'team'}">${t('setup.teams')}</button>
              </div>
            </div>
            <div class="ui-field">
              <label class="ui-label">${t('setup.level')}</label>
              ${levelPickerHtml(setup.levelMode, true)}
            </div>
            <div class="setup-start ui-sticky">
              <button id="startBtn" class="ui-start" ${canStart ? '' : 'disabled'}>
                ${t('setup.start')}
                ${canStart ? '' : `<small>(${t(setup.gameMode === 'team' ? 'local.needsThree' : 'local.needsTwo')})</small>`}
              </button>
            </div>
            <button id="backBtn" class="ui-btn ui-btn-red ui-btn-wide">${t('common.back')}</button>
          </div>
        </div>
      </div>
    `;

    for (const slot of SLOTS) {
      document.getElementById(`slotKind${slot}`)?.addEventListener('change', (e) => {
        setup.slots[slot] = (e.target as HTMLSelectElement).value as LocalSlotKind;
        this.update();
      });
    }
    // Names are saved as they are typed, without drawing again (the field keeps the focus)
    for (const slot of SLOTS) {
      const field = document.getElementById(`slotName${slot}`) as HTMLInputElement | null;
      field?.addEventListener('input', () => {
        const names = SLOTS.map(i => setup.names?.[i] ?? '');
        names[slot] = field.value;
        setup.names = names;
        store(STORAGE_KEY, JSON.stringify(setup));
      });
      field?.addEventListener('keydown', (e) => { if (e.key === 'Enter') field.blur(); });
    }
    document.getElementById('ffaBtn')?.addEventListener('click', () => { setup.gameMode = 'ffa'; this.update(); });
    document.getElementById('teamBtn')?.addEventListener('click', () => { setup.gameMode = 'team'; this.update(); });
    bindLevelPicker(() => setup.levelMode, (mode) => {
      setup.levelMode = mode;
      this.update();
    });
    document.getElementById('startBtn')?.addEventListener('click', () => {
      if (!canStartLocal(setup)) return;
      const config = buildLocalConfig(setup);
      this.screenManager.showGame(config, createHostSession(config));
    });
    document.getElementById('backBtn')?.addEventListener('click', () => this.screenManager.showMainMenu());
    bindHowToPlay(this.container);

    this.bindPads(humans, padsBySlot);

    this.padTimer ??= setInterval(() => this.pollPads(), 33);
  }

  // Drag a pad's chip onto a human or onto the tray (nobody); a click moves it on to the
  // next place, for touch screens
  private bindPads(humans: SlotIndex[], padsBySlot: Map<number, number[]>): void {
    const screen = this.container.querySelector<HTMLElement>('.setup-screen');
    const give = (pad: number, slot: SlotIndex | null): void => {
      this.setup.pads = { ...this.setup.pads, [pad]: slot };
      this.draggingPad = false;
      this.update();
    };
    for (const el of this.container.querySelectorAll<HTMLElement>('.pad-chip')) {
      const pad = Number(el.dataset.pad);
      el.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', String(pad));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        this.draggingPad = true;
        screen?.classList.add('pad-dragging');
      });
      el.addEventListener('dragend', () => {
        this.draggingPad = false;
        screen?.classList.remove('pad-dragging');
      });
      el.addEventListener('click', () => {
        const places: (SlotIndex | null)[] = [...humans, null];
        const now = humans.find(slot => padsBySlot.get(slot)?.includes(pad)) ?? null;
        give(pad, places[(places.indexOf(now) + 1) % places.length]!);
      });
    }
    for (const el of this.container.querySelectorAll<HTMLElement>('[data-pad-drop]')) {
      el.addEventListener('dragover', (e) => {
        if (!this.draggingPad) return;
        e.preventDefault();
        el.classList.add('pad-over');
      });
      el.addEventListener('dragleave', () => el.classList.remove('pad-over'));
      el.addEventListener('drop', (e) => {
        if (!this.draggingPad) return;
        e.preventDefault();
        const pad = Number(e.dataTransfer?.getData('text/plain'));
        const target = el.dataset.padDrop;
        if (Number.isInteger(pad)) give(pad, target === 'none' ? null : Number(target) as SlotIndex);
      });
    }
  }

  // Pads came or went: draw again (not while a list is open, a name is being typed or a
  // chip is dragged, which that would break). Otherwise light the chips of the pads being pressed
  private pollPads(): void {
    const pads = readPads();
    if (pads.map(p => p.index).join() !== this.padKey) {
      if (!this.draggingPad && !['SELECT', 'INPUT'].includes(document.activeElement?.tagName ?? '')) this.render();
      return;
    }
    for (const pad of pads) {
      const input = padInput(pad);
      const active = input.steer !== 0 || input.action || pad.buttons.some(b => b.pressed);
      this.container.querySelector(`.pad-chip[data-pad="${pad.index}"]`)?.classList.toggle('pad-active', active);
    }
  }

  private update(): void {
    store(STORAGE_KEY, JSON.stringify(this.setup));
    this.render();
  }

  cleanup(): void {
    if (this.padTimer !== null) clearInterval(this.padTimer);
    this.padTimer = null;
  }
}
