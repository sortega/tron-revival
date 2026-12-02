// GuestSession - mirrors a game simulated by a remote host, with client-side
// prediction of the players of this machine and dead reckoning of the others.
// See design/networking.md.

import { t } from '../../i18n';
import type { SlotIndex } from '../../types/lobby';
import type { GamePlayer, RosterEntry, TrailSegment, TronGameStateData, TronInput, TronPlayerState } from '../../types/game';
import { decodeSnapshot, deserializeState, eventsOf, rosterIdentities } from '../../network/serialization';
import { PixelGrid } from '../PixelGrid';
import type { SmoothLinesData } from '../display/SmoothLines';
import type { PlayerIdentity } from '../../network/serialization';
import { ByteRate } from './GameSession';
import type { GameSession, GuestTransport, NetworkStats, ViewState } from './GameSession';
import { predictPlayer } from './prediction';
import { localScheme } from '../../network/roomLogic';
import { perfEnd, perfStart } from '../perf';

/** Remote players are never extrapolated further than this (≈ 170 ms). */
export const MAX_EXTRAPOLATION_TICKS = 12;
/** Safety valve: with this many unacknowledged inputs the link is effectively dead. */
const MAX_PENDING_INPUTS = 140;

export interface GuestSessionOptions {
  /** Millisecond clock (injectable for tests). */
  now?: () => number;
  /** Predict the local player (default true). */
  predict?: boolean;
  /** Extrapolate remote players (default true). */
  extrapolate?: boolean;
  /**
   * Joining a game in progress: hold incoming frames until `loadSnapshot` is
   * called (or `skipSnapshot`, if none could be obtained).
   */
  awaitSnapshot?: boolean;
  /**
   * This user's id. When given, the session takes its slot from the roster in the
   * game stream (owner === selfId), so it follows seat changes at round starts.
   */
  selfId?: string;
}

/** A watcher never extrapolates further than this between two messages. */
const MAX_SPECTATOR_LEAD = 4;

interface PendingInput extends TronInput {
  seq: number;
}

export class GuestSession implements GameSession {
  onFrame: ((frame: TronGameStateData) => void) | null = null;
  onEnded: ((reason: string) => void) | null = null;
  private lastStateAt: number | null = null;  // When the last state from the host arrived
  onSnapshot: ((arena: PixelGrid, smoothLines?: SmoothLinesData) => void) | null = null;
  onRoster: ((players: GamePlayer[]) => void) | null = null;
  readonly runsInBackground = false;

  private readonly transport: GuestTransport;
  // The seats played on this machine, in seat order (design/networking.md, "Several
  // players on one machine"); empty when watching
  private mySlots: SlotIndex[];
  private players: readonly PlayerIdentity[];
  private readonly selfId: string | null;
  private rosterKey: string;
  // Watching: ticks stepped since the last state, and ticks between the last two states
  private ticksSinceState = 0;
  private streamInterval = 1;
  private lastTick = -1;
  private readonly now: () => number;
  private readonly predict: boolean;
  private readonly extrapolate: boolean;

  private latest: TronGameStateData | null = null;
  private seq = 0;
  // Inputs the host has not acknowledged yet, per seat of this machine
  private pending = new Map<SlotIndex, PendingInput[]>();
  private view: ViewState | null = null;   // Cached; rebuilt when inputs or state change

  // Frames received while waiting for a snapshot (null = not waiting)
  private held: Uint8Array[] | null = null;
  private minTick = -1;

  private readonly bytesIn = new ByteRate();
  private lagSamples: number[] = [];
  private lagMs = 0;

  constructor(
    transport: GuestTransport, mySlot: SlotIndex | readonly SlotIndex[] | null,
    players: readonly PlayerIdentity[], options: GuestSessionOptions = {}
  ) {
    this.transport = transport;
    this.mySlots = mySlot === null ? [] : typeof mySlot === 'number' ? [mySlot] : [...mySlot].sort((a, b) => a - b);
    this.players = players;
    this.now = options.now ?? (() => performance.now());
    this.predict = options.predict ?? true;
    this.extrapolate = options.extrapolate ?? true;
    this.selfId = options.selfId ?? null;
    this.rosterKey = this.keyOf(players);
    if (options.awaitSnapshot) this.held = [];

    transport.onState = (data) => this.handleState(data);
    transport.onHostDisconnected = () => this.onEnded?.(t('game.hostDisconnected'));
  }

  step(localInputs: ReadonlyMap<SlotIndex, TronInput>): void {
    if (this.held) return; // Not in sync yet
    if (this.mySlots.length === 0) {
      // Watching: nothing to send; the view runs ahead of the last message
      // (the first tick after a message shows that message as it is)
      const lead = Math.min(this.ticksSinceState + 1, this.streamInterval - 1, MAX_SPECTATOR_LEAD);
      if (lead !== this.ticksSinceState) {
        this.ticksSinceState = lead;
        if (lead > 0) this.view = null;
      }
      return;
    }
    // One message per seat and tick; with several seats each says which
    const seq = ++this.seq;
    const t = this.now();
    const several = this.mySlots.length > 1;
    for (const slot of this.mySlots) {
      const input = localInputs.get(slot) ?? { steer: 0, action: false };
      this.transport.sendInput({ steer: input.steer, action: input.action, seq, t, ...(several && { slot }) });
      const pending = this.pendingOf(slot);
      pending.push({ steer: input.steer, action: input.action, seq });
      if (pending.length > MAX_PENDING_INPUTS) pending.shift();
    }
    this.view = null;
  }

  /** Start from a snapshot of a game in progress, then apply the frames that followed it. */
  loadSnapshot(data: Uint8Array): void {
    const snapshot = decodeSnapshot(data);
    if (!snapshot) {
      this.skipSnapshot();
      return;
    }
    const held = this.held ?? [];
    this.held = null;
    this.onSnapshot?.(PixelGrid.fromRuns(snapshot.palette, snapshot.runs), snapshot.smoothLines);
    this.handleState(snapshot.state);
    // Continue the host's input numbering so stale acks cannot confuse prediction
    for (const slot of this.mySlots) {
      const ack = this.latest?.acks?.[slot];
      if (ack !== undefined) this.seq = Math.max(this.seq, ack);
    }
    this.pending.clear();
    this.minTick = snapshot.tick;
    for (const frame of held) this.handleState(frame);
  }

  /** Give up waiting for a snapshot: show the game without the arena so far. */
  skipSnapshot(): void {
    const held = this.held ?? [];
    this.held = null;
    for (const frame of held) this.handleState(frame);
  }

  /** The (first) slot this machine plays in the round in progress, or null when watching. */
  getMySlot(): SlotIndex | null {
    return this.mySlots[0] ?? null;
  }

  /** Every slot this machine plays in the round in progress. */
  getMySlots(): readonly SlotIndex[] {
    return this.mySlots;
  }

  private pendingOf(slot: SlotIndex): PendingInput[] {
    let pending = this.pending.get(slot);
    if (!pending) this.pending.set(slot, pending = []);
    return pending;
  }

  private keyOf(players: readonly PlayerIdentity[]): string {
    return JSON.stringify([this.mySlots, players.map(p => [p.slotIndex, p.nickname, p.color])]);
  }

  // The stream says who plays: follow it (design/spectators.md)
  private applyRoster(roster: readonly RosterEntry[]): void {
    const identities = rosterIdentities(roster);
    this.players = identities;
    if (this.selfId !== null) {
      const mine = identities.filter(p => p.owner === this.selfId).map(p => p.slotIndex).sort((a, b) => a - b);
      if (mine.join() !== this.mySlots.join()) {
        this.mySlots = mine;
        this.pending.clear();
        this.lagSamples = [];
      }
    }
    const key = this.keyOf(identities);
    if (key === this.rosterKey) return;
    this.rosterKey = key;
    this.onRoster?.(identities.map((p): GamePlayer => ({
      slotIndex: p.slotIndex, nickname: p.nickname, color: p.color, owner: p.owner,
      ...(p.bot && { bot: p.bot }),
      control: this.mySlots.includes(p.slotIndex)
        ? { type: 'local', scheme: localScheme(this.mySlots.indexOf(p.slotIndex), this.mySlots.length) }
        : { type: 'remote' },
    })));
  }

  private handleState(data: Uint8Array): void {
    if (this.held) {
      // Keep only a bounded backlog while waiting
      if (this.held.length < 2000) this.held.push(data);
      return;
    }
    let t0 = perfStart();
    const state = deserializeState(data, this.players, this.latest);
    perfEnd('decode', t0);
    // Already in the snapshot, or already seen
    if (state.tick !== undefined && (state.tick <= this.minTick || state.tick <= this.lastTick)) return;
    if (state.roster) this.applyRoster(state.roster);
    if (state.tick !== undefined) {
      if (this.lastTick >= 0) this.streamInterval = Math.max(1, state.tick - this.lastTick);
      this.lastTick = state.tick;
    }
    this.ticksSinceState = -1;
    // Reduced stream: first the events of the ticks this message skipped, in order
    if (state.earlier) {
      for (const events of state.earlier) {
        if (events.tick !== undefined && events.tick <= this.minTick) continue;
        this.onFrame?.({ ...state, ...eventsOf(events), earlier: undefined, roster: undefined });
      }
      state.earlier = undefined;
    }
    const now = this.now();
    this.lastStateAt = now;
    this.bytesIn.add(data.length, now);
    this.latest = state;
    this.view = null;

    for (const slot of this.mySlots) {
      const ack = state.acks?.[slot];
      if (ack === undefined) continue;
      const pending = this.pendingOf(slot);
      let drop = 0;
      while (drop < pending.length && pending[drop]!.seq <= ack) drop++;
      if (drop > 0) pending.splice(0, drop);
    }
    const first = this.mySlots[0];
    if (first !== undefined) {
      const pong = state.pongs?.[first];
      if (pong !== undefined) {
        // One-way lag ≈ RTT / 2; median of a rolling window for stability
        this.lagSamples.push(Math.max(0, (now - pong) / 2));
        if (this.lagSamples.length > 20) this.lagSamples.shift();
        const sorted = [...this.lagSamples].sort((a, b) => a - b);
        this.lagMs = Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0);
      }
    }

    t0 = perfStart();
    this.onFrame?.(state);
    perfEnd('events', t0);
  }

  getViewState(): ViewState | null {
    if (!this.latest) return null;
    if (!this.view) {
      const t0 = perfStart();
      this.view = this.buildView(this.latest);
      perfEnd('predict', t0);
    }
    return this.view;
  }

  /** Predicted state of the local player (after all unacknowledged inputs). */
  getPredictedPlayer(): TronPlayerState | null {
    const view = this.getViewState();
    return view?.round.players.find(p => p.slotIndex === this.mySlots[0]) ?? null;
  }

  /** Inputs in flight (of the seat that has most, with several). */
  getPendingCount(): number {
    let most = 0;
    for (const slot of this.mySlots) most = Math.max(most, this.pending.get(slot)?.length ?? 0);
    return most;
  }

  // Latest host state, with the local player moved forward by the inputs the host
  // has not processed yet, and the other players extrapolated by the same amount
  private buildView(state: TronGameStateData): ViewState {
    const { round, match } = state;
    // Others are shown as far ahead as our own inputs in flight; a watcher, as far as
    // time has passed since the last (reduced-rate) message
    const lead = this.mySlots.length === 0 ? Math.max(0, this.ticksSinceState) : Math.min(this.getPendingCount(), MAX_EXTRAPOLATION_TICKS);
    if (round.phase !== 'playing' || lead === 0 || (!this.predict && !this.extrapolate)) {
      return { round, match };
    }

    const overlayTrails: { color: string; segments: TrailSegment[] }[] = [];

    const players = round.players.map(player => {
      if (!player.alive) return player;
      let inputs: readonly TronInput[] | null = null;
      if (this.mySlots.includes(player.slotIndex)) {
        if (this.predict) inputs = this.pending.get(player.slotIndex) ?? [];
      } else if (this.extrapolate) {
        // Dead reckoning: assume the player keeps doing what it was doing
        inputs = new Array<TronInput>(lead).fill({ steer: player.steer, action: player.action });
      }
      if (!inputs) return player;
      const predicted = predictPlayer(player, inputs, round.portals);
      if (predicted.trail.length > 0) overlayTrails.push({ color: player.color, segments: predicted.trail });
      return predicted.state;
    });

    return { round: { ...round, players }, match, overlayTrails };
  }

  setLevelObstacles(): void {
    // Guests don't simulate collisions
  }

  getNetworkStats(): NetworkStats {
    return {
      lagMs: this.lagMs,
      bytesIn: this.bytesIn.perSecond(this.now()),
      bytesOut: 0,
      predictedTicks: this.getPendingCount(),
      silentMs: this.lastStateAt === null ? 0 : this.now() - this.lastStateAt,
    };
  }

  destroy(): void {
    this.transport.close();
  }
}
