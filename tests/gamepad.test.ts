import { describe, expect, it } from 'vitest';
import { connectedPads, mergeInputs, padInput, padLabel, padsOf, stickSteer } from '../src/game/input/gamepad';
import type { PadLike } from '../src/game/input/gamepad';

/** A fake pad: stick position, pressed buttons, analog values of buttons. */
function pad(opts: { x?: number; down?: number[]; values?: Record<number, number>; mapping?: string; index?: number; connected?: boolean } = {}): PadLike {
  return {
    index: opts.index ?? 0,
    connected: opts.connected ?? true,
    mapping: opts.mapping ?? 'standard',
    axes: [opts.x ?? 0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: opts.down?.includes(i) ?? false,
      value: opts.values?.[i] ?? (opts.down?.includes(i) ? 1 : 0),
    })),
  };
}

describe('gamepad mapping', () => {
  it('has a dead zone, a linear range and full lock before the rim', () => {
    expect(stickSteer(0)).toBe(0);
    expect(stickSteer(0.2)).toBe(0);
    expect(stickSteer(-0.25)).toBe(0);
    expect(stickSteer(0.55)).toBeCloseTo(0.5);
    expect(stickSteer(-0.55)).toBeCloseTo(-0.5);
    expect(stickSteer(0.85)).toBe(1);
    expect(stickSteer(-1)).toBe(-1);
    expect(stickSteer(NaN)).toBe(0);
  });

  it('turns with the stick, the d-pad and the shoulders', () => {
    expect(padInput(pad({ x: -1 }))).toEqual({ steer: -1, action: false });
    expect(padInput(pad({ down: [14] })).steer).toBe(-1);
    expect(padInput(pad({ down: [15] })).steer).toBe(1);
    expect(padInput(pad({ down: [4] })).steer).toBe(-1);
    expect(padInput(pad({ down: [5] })).steer).toBe(1);
  });

  it('goes straight with both sides held, and digital wins over the stick', () => {
    expect(padInput(pad({ down: [14, 15], x: 1 })).steer).toBe(0);
    expect(padInput(pad({ down: [4, 15] })).steer).toBe(0);
    expect(padInput(pad({ down: [14], x: 1 })).steer).toBe(-1);
  });

  it('takes any face button or trigger as action, and nothing else', () => {
    for (const button of [0, 1, 2, 3, 6, 7]) expect(padInput(pad({ down: [button] })).action).toBe(true);
    for (const button of [4, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16]) expect(padInput(pad({ down: [button] })).action).toBe(false);
    expect(padInput(pad({ values: { 7: 0.4 } })).action).toBe(true);
    expect(padInput(pad({ values: { 7: 0.1 } })).action).toBe(false);
  });

  it('falls back to axis 0 and buttons 0-3 on a pad without the standard mapping', () => {
    expect(padInput(pad({ mapping: '', x: 1, down: [2] }))).toEqual({ steer: 1, action: true });
    expect(padInput(pad({ mapping: '', down: [14, 7] }))).toEqual({ steer: 0, action: false });
    expect(padInput({ index: 0, connected: true, mapping: '', axes: [], buttons: [] })).toEqual({ steer: 0, action: false });
  });
});

describe('gamepad assignment', () => {
  const a = pad({ index: 0 });
  const b = pad({ index: 2 });
  const gone = pad({ index: 1, connected: false });

  it('lists the connected pads in the browser order, skipping the gaps', () => {
    expect(connectedPads([b, null, gone, a])).toEqual([a, b]);
    expect(connectedPads([])).toEqual([]);
  });

  it('gives every pad to a lone human', () => {
    expect(padsOf(0, 1, [a, b])).toEqual([a, b]);
    expect(padLabel(0, 1, 2)).toBe('pad');
    expect(padLabel(0, 1, 0)).toBeNull();
  });

  it('gives the n-th pad to the n-th of several humans', () => {
    expect(padsOf(0, 3, [a, b])).toEqual([a]);
    expect(padsOf(1, 3, [a, b])).toEqual([b]);
    expect(padsOf(2, 3, [a, b])).toEqual([]);
    expect([0, 1, 2].map(i => padLabel(i, 3, 2))).toEqual(['pad 1', 'pad 2', null]);
  });

  it('merges sources: the first that turns steers, any action counts', () => {
    expect(mergeInputs([{ steer: 0, action: false }, { steer: 0.5, action: true }])).toEqual({ steer: 0.5, action: true });
    expect(mergeInputs([{ steer: -1, action: false }, { steer: 1, action: false }])).toEqual({ steer: -1, action: false });
    expect(mergeInputs([])).toEqual({ steer: 0, action: false });
  });
});
