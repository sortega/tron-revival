// InputManager - keyboard, touch and gamepad input for all human players on this machine

import type { SlotIndex } from '../../types/lobby';
import type { ControlScheme, TronInput } from '../../types/game';

import { CONTROL_SCHEMES } from './controlSchemes';
import { connectedPads, mergeInputs, padInput, padLabel, padsOf } from './gamepad';
import { TouchControls } from './TouchControls';

/** The connected gamepads, in the browser's order (design/gamepad.md). */
export function readPads(): Gamepad[] {
  try {
    return connectedPads(navigator.getGamepads?.() ?? []);
  } catch {
    return []; // Forbidden by a permissions policy
  }
}

/** True while action is held on any pad (for a user without a player here). */
export function anyPadAction(): boolean {
  return readPads().some(pad => padInput(pad).action);
}

// True when the primary input is touch (phones, tablets). Touch-screen laptops
// report a fine primary pointer and get the desktop layout.
export function isTouchDevice(): boolean {
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return 'ontouchstart' in window;
}

// Detect iOS (fullscreen API not supported)
export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export interface InputBinding {
  slot: SlotIndex;
  scheme: ControlScheme;
}

export class InputManager {
  private readonly bindings: InputBinding[];
  private readonly gameKeys = new Set<string>();
  private readonly pressed = new Set<string>();

  // Touch controls (drive one slot)
  private touchSlot: SlotIndex | null = null;
  private touch: TouchControls | null = null;
  private touchHeading: (() => number | null) | null = null;

  constructor(bindings: InputBinding[]) {
    this.bindings = bindings;
    for (const { scheme } of bindings) {
      const keys = CONTROL_SCHEMES[scheme];
      for (const code of [...keys.left, ...keys.right, ...keys.action]) this.gameKeys.add(code);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  /** Current input of every local human player. */
  getInputs(): Map<SlotIndex, TronInput> {
    const inputs = new Map<SlotIndex, TronInput>();
    const pads = readPads();
    this.bindings.forEach(({ slot, scheme }, i) => {
      const keys = CONTROL_SCHEMES[scheme];
      const left = keys.left.some(k => this.pressed.has(k));
      const right = keys.right.some(k => this.pressed.has(k));
      const sources: TronInput[] = [{
        steer: left === right ? 0 : left ? -1 : 1,
        action: keys.action.some(k => this.pressed.has(k)),
      }];
      if (slot === this.touchSlot && this.touch) {
        sources.push({ steer: this.touch.getSteer(this.touchHeading?.() ?? null), action: this.touch.getAction() });
      }
      for (const pad of padsOf(i, this.bindings.length, pads)) sources.push(padInput(pad));
      inputs.set(slot, mergeInputs(sources));
    });
    return inputs;
  }

  /** How the pad of a player is called on screen (`pad 2`), null if they have none now. */
  padLabel(slot: SlotIndex): string | null {
    const i = this.bindings.findIndex(b => b.slot === slot);
    return i < 0 ? null : padLabel(i, this.bindings.length, readPads().length);
  }

  /** Shake the pad of a player, where the pad and the browser can. */
  rumble(slot: SlotIndex, ms = 250): void {
    const i = this.bindings.findIndex(b => b.slot === slot);
    if (i < 0) return;
    for (const pad of padsOf(i, this.bindings.length, readPads())) {
      pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: 0.8, weakMagnitude: 0.5 })
        ?.catch(() => { /* No motor after all */ });
    }
  }

  /**
   * Attach on-screen steering and an action button to one player. `heading` returns the
   * player's current direction (null when there is nothing to steer).
   */
  initTouchControls(
    slot: SlotIndex,
    steerZone: HTMLElement,
    actionButton: HTMLElement,
    modeButton: HTMLElement | null,
    heading: () => number | null,
  ): void {
    this.touchSlot = slot;
    this.touchHeading = heading;
    this.touch = new TouchControls(steerZone, actionButton, modeButton);
  }

  /** What the on-screen action button does right now (see TouchControls.showAction). */
  showTouchAction(label: string, enabled: boolean): void {
    this.touch?.showAction(label, enabled);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.gameKeys.has(e.code)) return;
    // Don't steal keys while typing in a form field
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    this.pressed.add(e.code);
    e.preventDefault(); // Avoid scrolling etc.
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.pressed.delete(e.code);
  };

  // Keys released while the window is unfocused never produce keyup
  private handleBlur = (): void => {
    this.pressed.clear();
  };

  cleanup(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.touch?.cleanup();
    this.touch = null;
  }
}
