// Gamepad mapping and assignment (no DOM dependencies). See design/gamepad.md.

import type { TronInput } from '../../types/game';

/** The part of a `Gamepad` that is read here (so that tests can fake one). */
export interface PadLike {
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export const STICK_DEAD_ZONE = 0.25;
export const STICK_FULL = 0.85;
const TRIGGER_THRESHOLD = 0.3;

// Button numbers of the `standard` mapping
const FACE = [0, 1, 2, 3];
const SHOULDER_LEFT = 4;
const SHOULDER_RIGHT = 5;
const TRIGGERS = [6, 7];
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;

/** Stick position in [-1, 1] to steer in [-1, 1]: dead zone, linear, full lock before the rim. */
export function stickSteer(x: number): number {
  const size = Math.abs(x);
  if (!(size > STICK_DEAD_ZONE)) return 0; // also NaN
  const steer = Math.min(1, (size - STICK_DEAD_ZONE) / (STICK_FULL - STICK_DEAD_ZONE));
  return x < 0 ? -steer : steer;
}

/** What a pad asks for right now. */
export function padInput(pad: PadLike): TronInput {
  const down = (i: number): boolean => pad.buttons[i]?.pressed === true;
  const stick = stickSteer(pad.axes[0] ?? 0);
  if (pad.mapping !== 'standard') {
    return { steer: stick, action: FACE.some(down) };
  }
  const left = down(DPAD_LEFT) || down(SHOULDER_LEFT);
  const right = down(DPAD_RIGHT) || down(SHOULDER_RIGHT);
  const steer = left !== right ? (left ? -1 : 1) : left ? 0 : stick;
  const action = FACE.some(down)
    || TRIGGERS.some(i => down(i) || (pad.buttons[i]?.value ?? 0) >= TRIGGER_THRESHOLD);
  return { steer, action };
}

/** The connected pads of `navigator.getGamepads()`, in the browser's order. */
export function connectedPads<T extends PadLike>(pads: readonly (T | null)[]): T[] {
  return pads.filter((p): p is T => p !== null && p.connected).sort((a, b) => a.index - b.index);
}

/**
 * The pads that drive the `humanIndex`-th of `humanCount` humans on this machine: all of
 * them for a lone human, the n-th for the n-th otherwise. `pads` as from `connectedPads`.
 */
export function padsOf<T extends PadLike>(humanIndex: number, humanCount: number, pads: readonly T[]): T[] {
  if (humanCount === 1) return [...pads];
  const pad = pads[humanIndex];
  return pad ? [pad] : [];
}

/** Several sources for one player: a digital-or-first steer that turns, any action. */
export function mergeInputs(inputs: readonly TronInput[]): TronInput {
  let steer = 0;
  let action = false;
  for (const input of inputs) {
    if (steer === 0) steer = input.steer;
    action ||= input.action;
  }
  return { steer, action };
}

/** How the pad of a human is called on screen: `pad 2`, or `pad` for a lone human; null without one. */
export function padLabel(humanIndex: number, humanCount: number, padCount: number): string | null {
  if (humanCount === 1) return padCount > 0 ? 'pad' : null;
  return humanIndex < padCount ? `pad ${humanIndex + 1}` : null;
}
