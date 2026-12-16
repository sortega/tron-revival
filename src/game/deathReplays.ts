// How each player died, as a small moving picture recorded from what this machine drew.
// See design/death-replays.md.

/** Side of a replay, in arena pixels */
export const REPLAY_SIZE = 100;
const SAMPLE_MS = 50;                      // 20 frames a second
const BEFORE_MS = 1500;
const AFTER_MS = 700;
const HOLD_MS = 600;                       // On the last frame, before the loop starts again
const BEFORE_FRAMES = BEFORE_MS / SAMPLE_MS;
const GAP_MS = 500;                        // Longer than this without a frame: the recording starts again

/** As much of a canvas as the recorder needs (tests pass canvases that only take notes) */
export interface ReplayCanvas {
  drawImage(source: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}
/** A frame of a replay: something the recorder draws on and the renderer draws from */
export interface ReplayFrameCanvas<C> { image: C; ctx: ReplayCanvas }

export interface ReplayPlayer { slotIndex: number; x: number; y: number; alive: boolean }

interface Frame<C> { at: number; canvas: ReplayFrameCanvas<C> }
interface Recording<C> {
  frames: Frame<C>[];
  x: number;            // Centre of the picture, in arena pixels
  y: number;
  diedAt?: number;
  order?: number;       // 0 for the first to die
}

/** A finished (or still growing) replay */
export interface Replay<C> { slot: number; frames: readonly { at: number; canvas: ReplayFrameCanvas<C> }[]; diedAt: number }

/**
 * The stretches of a square of `size` centred on `centre`, on a ring of `extent` pixels:
 * [from, length, offset in the square], one or two of them.
 */
export function wrapPieces(centre: number, size: number, extent: number): [number, number, number][] {
  const start = (((Math.round(centre) - size / 2) % extent) + extent) % extent;
  const first = Math.min(size, extent - start);
  return first === size ? [[start, size, 0]] : [[start, first, 0], [0, size - first, first]];
}

export class DeathReplays<C> {
  private recordings = new Map<number, Recording<C>>();
  private spare: ReplayFrameCanvas<C>[] = [];
  private lastSample = -Infinity;
  private deaths = 0;
  private shownAt: number | null = null;   // When the replays were first played

  constructor(
    private readonly width: number, private readonly height: number,
    private readonly makeCanvas: (size: number) => ReplayFrameCanvas<C>,
  ) {}

  /** A new round: nothing of the last one is kept */
  reset(): void {
    for (const recording of this.recordings.values()) for (const frame of recording.frames) this.spare.push(frame.canvas);
    this.recordings.clear();
    this.lastSample = -Infinity;
    this.deaths = 0;
    this.shownAt = null;
  }

  /**
   * How long the replays have been playing, for `framesAt`: counted from the first time
   * it is asked. (The time of day would not do: the loop's length still grows while the
   * last death is being recorded, and a clock taken modulo a changing length jumps about.)
   */
  playhead(now: number): number {
    this.shownAt ??= now;
    return now - this.shownAt;
  }

  /**
   * Called with the arena just drawn on `source` (at one canvas pixel per arena pixel),
   * the players (positions in arena pixels) and the time in milliseconds.
   */
  record(source: unknown, players: readonly ReplayPlayer[], playing: boolean, now: number): void {
    for (const player of players) {
      let recording = this.recordings.get(player.slotIndex);
      if (player.alive) {
        if (!playing) continue;             // Survivors are not recorded between rounds
        if (!recording) this.recordings.set(player.slotIndex, recording = { frames: [], x: player.x, y: player.y });
        if (recording.diedAt === undefined) { recording.x = player.x; recording.y = player.y; }
      } else if (recording && recording.diedAt === undefined) {
        recording.diedAt = now;
        recording.order = this.deaths++;
        recording.x = player.x;
        recording.y = player.y;
      }
    }
    if (now - this.lastSample < SAMPLE_MS) return;
    // Nothing was drawn for a while (the tab was hidden): what was recorded before is
    // not the run-up to anything that happens now
    if (Number.isFinite(this.lastSample) && now - this.lastSample > GAP_MS) {
      for (const recording of this.recordings.values()) {
        if (recording.diedAt !== undefined && recording.diedAt <= this.lastSample) continue;
        for (const frame of recording.frames) this.spare.push(frame.canvas);
        recording.frames = [];
      }
    }
    this.lastSample = now;
    for (const recording of this.recordings.values()) {
      if (recording.diedAt === undefined) {
        if (!playing) continue;
        if (recording.frames.length >= BEFORE_FRAMES) this.spare.push(recording.frames.shift()!.canvas);
      } else if (now > recording.diedAt + AFTER_MS) continue;
      const canvas = this.spare.pop() ?? this.makeCanvas(REPLAY_SIZE);
      for (const [sx, w, dx] of wrapPieces(recording.x, REPLAY_SIZE, this.width)) {
        for (const [sy, h, dy] of wrapPieces(recording.y, REPLAY_SIZE, this.height)) {
          canvas.ctx.drawImage(source, sx, sy, w, h, dx, dy, w, h);
        }
      }
      recording.frames.push({ at: now, canvas });
    }
  }

  /** The replays of those who died, in the order they died */
  replays(): Replay<C>[] {
    return [...this.recordings.entries()]
      .filter(([, r]) => r.diedAt !== undefined && r.frames.length > 0)
      .sort(([, a], [, b]) => a.order! - b.order!)
      .map(([slot, r]) => ({ slot, frames: r.frames, diedAt: r.diedAt! }));
  }
}

/** How long a replay lasts, in milliseconds */
function lengthOf(replay: Replay<unknown>): number {
  return replay.frames[replay.frames.length - 1]!.at - replay.frames[0]!.at;
}

/**
 * The frame of each replay to show `now` milliseconds after they started playing
 * (`DeathReplays.playhead`): they loop together, each holding its last frame until the
 * longest has ended and a little more.
 */
export function framesAt<C>(replays: readonly Replay<C>[], now: number): C[] {
  if (replays.length === 0) return [];
  const period = Math.max(...replays.map(lengthOf)) + HOLD_MS;
  const elapsed = ((now % period) + period) % period;
  return replays.map((replay) => {
    const start = replay.frames[0]!.at;
    let shown = replay.frames[0]!;
    for (const frame of replay.frames) {
      if (frame.at - start > elapsed) break;
      shown = frame;
    }
    return shown.canvas.image;
  });
}
