// InputManager - keyboard, touch and gamepad input for all human players on this machine

import type { SlotIndex } from '../../types/lobby';
import type { ControlScheme, TronInput } from '../../types/game';

import { CONTROL_SCHEMES } from './controlSchemes';
import { assignPads, connectedPads, mergeInputs, padInput, padLabel } from './gamepad';
import type { PadChoices } from './gamepad';
import { TouchControls } from './TouchControls';
import { RumbleMix } from '../haptics';
import type { RumbleEffect } from '../haptics';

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
  // What each pad's motors play, by pad index, and when to tell the pad again
  private mixes = new Map<number, RumbleMix>();
  private mixTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private touch: TouchControls | null = null;
  private touchHeading: (() => number | null) | null = null;

  /** `padChoices`: pads given by hand to a player or to nobody (design/gamepad.md). */
  constructor(bindings: InputBinding[], private readonly padChoices: PadChoices = {}) {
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
    const pads = this.padsBySlot();
    for (const { slot, scheme } of this.bindings) {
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
      for (const pad of pads.get(slot) ?? []) sources.push(padInput(pad));
      inputs.set(slot, mergeInputs(sources));
    }
    return inputs;
  }

  // The connected pads of each player here
  private padsBySlot(): Map<SlotIndex, Gamepad[]> {
    const pads = readPads();
    const bySlot = assignPads(this.bindings.map(b => b.slot), pads.map(p => p.index), this.padChoices);
    const result = new Map<SlotIndex, Gamepad[]>();
    for (const [slot, indices] of bySlot) {
      result.set(slot as SlotIndex, pads.filter(p => indices.includes(p.index)));
    }
    return result;
  }

  /** How the pads of a player are called on screen (`pad 2`), null if they have none now. */
  padLabel(slot: SlotIndex): string | null {
    const pads = this.padsBySlot().get(slot) ?? [];
    return padLabel(pads.map(p => p.index), this.bindings.length === 1);
  }

  /**
   * Shake what the player holds (design/haptics.md): their pads at `strength` (0 to 1),
   * and the phone for `phoneMs` if the on-screen controls are theirs. Where the device
   * and the browser can.
   */
  rumble(slot: SlotIndex, effect: RumbleEffect): void {
    for (const pad of this.padsBySlot().get(slot) ?? []) {
      let mix = this.mixes.get(pad.index);
      if (!mix) this.mixes.set(pad.index, mix = new RumbleMix());
      mix.add(performance.now(), effect);
      this.playMix(pad.index);
    }
    if (effect.phoneMs && slot === this.touchSlot && this.touch) {
      try {
        navigator.vibrate?.(Math.round(effect.phoneMs));
      } catch {
        // Not allowed here
      }
    }
  }

  // Tell a pad what its two motors play now, and again when the first of them is due to change
  private playMix(index: number): void {
    clearTimeout(this.mixTimers.get(index));
    this.mixTimers.delete(index);
    const now = this.mixes.get(index)?.current(performance.now());
    const pad = navigator.getGamepads?.()[index];
    if (!now || !pad) return;
    pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.round(now.ms), strongMagnitude: now.strong, weakMagnitude: now.weak })
      ?.catch(() => { /* No motor after all */ });
    this.mixTimers.set(index, setTimeout(() => this.playMix(index), now.ms));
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
    for (const timer of this.mixTimers.values()) clearTimeout(timer);
    this.mixTimers.clear();
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.touch?.cleanup();
    this.touch = null;
  }
}
