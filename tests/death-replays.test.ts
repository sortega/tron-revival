import { describe, expect, it } from 'vitest';
import { DeathReplays, REPLAY_SIZE, framesAt, wrapPieces } from '../src/game/deathReplays';
import type { ReplayPlayer } from '../src/game/deathReplays';

// Canvases that only take note of what is drawn on them
interface Note { id: number; draws: number[][] }
function recorder(): DeathReplays<Note> {
  let made = 0;
  return new DeathReplays<Note>(750, 600, () => {
    const image: Note = { id: made++, draws: [] };
    return { image, ctx: { drawImage: (_s, ...numbers) => { image.draws.push(numbers); } } };
  });
}
const player = (slotIndex: number, x: number, y: number, alive = true): ReplayPlayer => ({ slotIndex, x, y, alive });

describe('the pieces of a square on the arena', () => {
  it('is one piece away from the edges', () => {
    expect(wrapPieces(300, 100, 750)).toEqual([[250, 100, 0]]);
    expect(wrapPieces(50, 100, 750)).toEqual([[0, 100, 0]]);
  });

  it('continues on the other side across an edge', () => {
    expect(wrapPieces(20, 100, 750)).toEqual([[720, 30, 0], [0, 70, 30]]);
    expect(wrapPieces(740, 100, 750)).toEqual([[690, 60, 0], [0, 40, 60]]);
  });
});

describe('recording how players die', () => {
  it('keeps the last second and a half of somebody alive', () => {
    const replays = recorder();
    for (let now = 0; now <= 5000; now += 10) replays.record(null, [player(0, 100 + now / 10, 300)], true, now);
    expect(replays.replays()).toEqual([]);            // Nobody died
    replays.record(null, [player(0, 600, 300, false)], true, 5010);
    const [replay] = replays.replays();
    expect(replay!.slot).toBe(0);
    expect(replay!.frames).toHaveLength(30);
    expect(replay!.frames[0]!.at).toBe(5000 - 29 * 50);
  });

  it('follows the player, then stays where they died, and stops 0.7 s after', () => {
    const replays = recorder();
    for (let now = 0; now < 1000; now += 50) replays.record(null, [player(0, 100 + now / 10, 300)], true, now);
    // Dies at 1000 at x = 205; the state goes on saying so
    for (let now = 1000; now < 3000; now += 50) replays.record(null, [player(0, 205, 300, false)], true, now);
    const [replay] = replays.replays();
    expect(replay!.diedAt).toBe(1000);
    const frames = replay!.frames;
    expect(frames[frames.length - 1]!.at).toBe(1700);
    expect(frames).toHaveLength(20 + 15);
    // The source square of the first frame was centred on the player then, the last on the death
    expect(frames[0]!.canvas.image.draws[0]!.slice(0, 4)).toEqual([50, 250, REPLAY_SIZE, REPLAY_SIZE]);
    expect(frames[frames.length - 1]!.canvas.image.draws[0]!.slice(0, 4)).toEqual([155, 250, REPLAY_SIZE, REPLAY_SIZE]);
  });

  it('draws the four pieces of a square across a corner', () => {
    const replays = recorder();
    replays.record(null, [player(0, 10, 590)], true, 0);
    replays.record(null, [player(0, 10, 590, false)], true, 10);
    const draws = replays.replays()[0]!.frames[0]!.canvas.image.draws.map(d => d.slice(0, 8));
    expect(draws).toEqual([
      [710, 540, 40, 60, 0, 0, 40, 60], [710, 0, 40, 40, 0, 60, 40, 40],
      [0, 540, 60, 60, 40, 0, 60, 60], [0, 0, 60, 40, 40, 60, 60, 40],
    ]);
  });

  it('lists the dead in the order they died, and not the survivors', () => {
    const replays = recorder();
    const alive = [player(0, 100, 100), player(1, 200, 200), player(2, 300, 300)];
    replays.record(null, alive, true, 0);
    replays.record(null, [alive[0]!, alive[1]!, { ...alive[2]!, alive: false }], true, 100);
    replays.record(null, [{ ...alive[0]!, alive: false }, alive[1]!, { ...alive[2]!, alive: false }], true, 200);
    // Between rounds the survivor is not recorded any more
    replays.record(null, [{ ...alive[0]!, alive: false }, alive[1]!, { ...alive[2]!, alive: false }], false, 300);
    expect(replays.replays().map(r => r.slot)).toEqual([2, 0]);
  });

  it('starts again after a gap with nothing drawn (the tab was hidden)', () => {
    const replays = recorder();
    for (let now = 0; now < 1000; now += 50) replays.record(null, [player(0, 100, 100), player(1, 300, 300)], true, now);
    // Player 1 died before the gap and its replay is complete; then 40 s without a frame
    for (let now = 1000; now <= 1800; now += 50) replays.record(null, [player(0, 100, 100), player(1, 300, 300, false)], true, now);
    const complete = replays.replays()[0]!.frames.length;
    for (let now = 41_800; now < 42_000; now += 50) replays.record(null, [player(0, 100, 100), player(1, 300, 300, false)], true, now);
    replays.record(null, [player(0, 100, 100, false), player(1, 300, 300, false)], true, 42_000);
    const [first, second] = replays.replays();
    expect(first!.slot).toBe(1);
    expect(first!.frames).toHaveLength(complete);
    // Player 0's replay has only what was drawn after coming back
    expect(second!.slot).toBe(0);
    expect(second!.frames[0]!.at).toBe(41_800);
    expect(second!.frames[second!.frames.length - 1]!.at - second!.frames[0]!.at).toBeLessThan(1000);
  });

  it('has nothing of somebody first seen dead, nor after a new round', () => {
    const replays = recorder();
    replays.record(null, [player(0, 100, 100), player(1, 200, 200, false)], true, 0);
    replays.record(null, [player(0, 100, 100, false), player(1, 200, 200, false)], true, 100);
    expect(replays.replays().map(r => r.slot)).toEqual([0]);
    replays.reset();
    expect(replays.replays()).toEqual([]);
  });
});

describe('playing the replays', () => {
  it('loops them together, each holding its last frame', () => {
    const replays = recorder();
    // Slot 0 lives 200 ms, slot 1 lives 400 ms (canvases 0.. in the order they were made)
    for (let now = 0; now <= 1200; now += 50) {
      replays.record(null, [player(0, 100, 100, now < 200), player(1, 300, 300, now < 400)], true, now);
    }
    const [first, second] = replays.replays();
    expect([first!.slot, second!.slot]).toEqual([0, 1]);
    const lengths = [first!, second!].map(r => r.frames[r.frames.length - 1]!.at - r.frames[0]!.at);
    expect(lengths).toEqual([900, 1100]);             // 200 + 700 and 400 + 700
    const ids = (now: number): number[] => framesAt([first!, second!], now).map(c => c.id);
    const at = (replay: typeof first, ms: number): number => replay!.frames.filter(f => f.at - replay!.frames[0]!.at <= ms).pop()!.canvas.image.id;
    expect(ids(0)).toEqual([at(first, 0), at(second, 0)]);
    expect(ids(500)).toEqual([at(first, 500), at(second, 500)]);
    // The shorter one waits on its last frame
    expect(ids(1000)).toEqual([at(first, 900), at(second, 1000)]);
    expect(ids(1650)).toEqual([at(first, 900), at(second, 1100)]);
    // The period is the longest and 0.6 s: then from the start again
    expect(ids(1700)).toEqual(ids(0));
    expect(framesAt([], 100)).toEqual([]);
  });

  it('starts from the beginning when first shown, and does not jump while the last death is still recorded', () => {
    const replays = recorder();
    for (let now = 100_000; now < 101_000; now += 50) replays.record(null, [player(0, 100, 100), player(1, 300, 300)], true, now);
    replays.record(null, [player(0, 100, 100, false), player(1, 300, 300)], true, 101_000);
    // The scores appear at once; the recording goes on for 0.7 s more
    const shown: number[] = [];
    for (let now = 101_000; now <= 101_700; now += 50) {
      replays.record(null, [player(0, 100, 100, false), player(1, 300, 300)], false, now);
      const [replay] = replays.replays();
      const image = framesAt([replay!], replays.playhead(now))[0]!;
      shown.push(replay!.frames.findIndex(f => f.canvas.image === image));
    }
    // From the first frame on, one after another
    expect(shown[0]).toBe(0);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
    expect(shown[shown.length - 1]! - shown[0]!).toBeLessThanOrEqual(14);
    // A new round starts the clock again
    replays.reset();
    expect(replays.playhead(500_000)).toBe(0);
  });
});
