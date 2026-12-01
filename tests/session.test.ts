import { describe, expect, it } from 'vitest';
import { HostSession } from '../src/game/session/HostSession';
import { createRng } from '../src/game/rng';
import { FFA_COLORS } from '../src/types/lobby';
import type { SlotIndex } from '../src/types/lobby';
import type { GameConfig, TronGameStateData } from '../src/types/game';
import { buildLocalConfig, canStartLocal, assignSchemes } from '../src/game/localSetup';

function localConfig(): GameConfig {
  return {
    players: [
      { slotIndex: 0, nickname: 'Human', color: FFA_COLORS[0], control: { type: 'local', scheme: 'solo' } },
      { slotIndex: 1, nickname: 'Bot', color: FFA_COLORS[1], control: { type: 'ai', difficulty: 'normal' } },
    ],
    gameMode: 'ffa',
    levelMode: 'blank',
  };
}

describe('HostSession (local game)', () => {
  it('delivers every frame once, starting with the initial frame', () => {
    const session = new HostSession(localConfig(), { startAtOnce: true, rng: createRng(1), now: () => 0 });
    const frames: TronGameStateData[] = [];
    session.onFrame = f => frames.push(f);
    expect(session.getViewState().round.phase).toBe('countdown');
    for (let i = 0; i < 10; i++) session.step(new Map());
    expect(frames.length).toBe(11);
    expect(frames[0]!.roundStarted).toBe(true);
    expect(frames.slice(1).some(f => f.roundStarted)).toBe(false);
    expect(session.getNetworkStats()).toBeNull();
    expect(session.runsInBackground).toBe(false);
  });

  it('waits for the human to press action before the first round, on the same level and round', () => {
    const session = new HostSession(localConfig(), { rng: createRng(1), now: () => 0 });
    const view = () => session.getViewState();
    expect(view().round.phase).toBe('waiting_ready');
    expect(view().round.roundWinner).toBeNull();
    const level = view().match.currentLevelIndex;
    const idle = new Map([[0 as SlotIndex, { steer: 0, action: false }]]);
    for (let i = 0; i < 300; i++) session.step(idle);
    expect(view().round.phase).toBe('waiting_ready');
    expect(view().match.playersReady).toEqual([1]); // The bot readied up by itself
    // No ready lock: the first press counts
    session.step(new Map([[0 as SlotIndex, { steer: 0, action: true }]]));
    expect(view().round.phase).toBe('countdown');
    expect(view().match.currentRound).toBe(1);
    expect(view().match.currentLevelIndex).toBe(level);
    expect(view().match.playersReady).toEqual([]);
    for (let i = 0; i < 70 * 5 && view().round.phase === 'countdown'; i++) session.step(idle);
    expect(view().round.phase).toBe('playing');
  });

  it('starts by itself when only bots play', () => {
    const config = buildLocalConfig({ slots: ['ai-easy', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank' });
    const session = new HostSession(config, { rng: createRng(4), now: () => 0 });
    expect(session.getViewState().round.phase).toBe('waiting_ready');
    for (let i = 0; i < 70 * 6 && session.getViewState().round.phase !== 'playing'; i++) session.step(new Map());
    expect(session.getViewState().round.phase).toBe('playing');
  });

  it('applies local input and lets bots drive their own slots', () => {
    const session = new HostSession(localConfig(), { startAtOnce: true, rng: createRng(2), now: () => 0 });
    const left = new Map<SlotIndex, { steer: number; action: boolean }>([[0, { steer: -1, action: false }]]);
    // Input for the bot slot must be ignored
    left.set(1, { steer: 1, action: true });
    let playingTicks = 0;
    while (playingTicks < 40) {
      const wasPlaying = session.game.phase === 'playing';
      session.step(left);
      if (wasPlaying) playingTicks++;
    }
    const [human, bot] = session.game.players;
    // 40 ticks of full left lock from 45°
    expect(human!.direction).toBeCloseTo((45 - 40 * 4 + 720) % 360, 5);
    expect(bot!.alive).toBe(true);
    expect(bot!.lastAction).toBe(false);
  });

  it('bots ready up so an all-bot game keeps going', () => {
    const config = localConfig();
    config.players[0]!.control = { type: 'ai', difficulty: 'easy' };
    const session = new HostSession(config, { startAtOnce: true, rng: createRng(3), now: () => 0 });
    for (let i = 0; i < 70 * 240 && session.game.currentRound < 3; i++) session.step(new Map());
    expect(session.game.currentRound).toBeGreaterThanOrEqual(3);
  }, 60_000);
});

describe('local setup', () => {
  it('assigns solo keys to a lone human and distinct schemes otherwise', () => {
    expect([...assignSchemes(['human', 'ai-easy', 'off', 'off'])]).toEqual([[0, 'solo']]);
    expect([...assignSchemes(['human', 'off', 'human', 'human'])]).toEqual([[0, 'arrows'], [2, 'wasd'], [3, 'ijkl']]);
  });

  it('validates player counts per mode', () => {
    expect(canStartLocal({ slots: ['human', 'off', 'off', 'off'], gameMode: 'ffa', levelMode: 'cycle' })).toBe(false);
    expect(canStartLocal({ slots: ['human', 'ai-hard', 'off', 'off'], gameMode: 'ffa', levelMode: 'cycle' })).toBe(true);
    expect(canStartLocal({ slots: ['human', 'ai-hard', 'ai-easy', 'off'], gameMode: 'team', levelMode: 'cycle' })).toBe(false);
  });

  it('calls humans by the name they gave, and by the colour of the slot otherwise', () => {
    const names = ['  Ana   María  ', '', 'x'.repeat(40), 'Bot name ignored'];
    const config = buildLocalConfig({ slots: ['human', 'human', 'human', 'ai-easy'], gameMode: 'ffa', levelMode: 'blank', names });
    expect(config.players.map(p => p.nickname)).toEqual(['Ana María', 'Green', 'x'.repeat(24), 'Yellow Bot']);
    const blank = buildLocalConfig({ slots: ['human', 'ai-easy', 'human', 'human'], gameMode: 'team', levelMode: 'blank', names: ['   ', 'Zoe', 'Zoe', 'Zoe'] });
    expect(blank.players.map(p => p.nickname)).toEqual(['Purple 1', 'Brown 1 Bot', 'Zoe', 'Zoe']);
    // A set-up saved before there were names
    expect(buildLocalConfig({ slots: ['human', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank' }).players[0]!.nickname).toBe('Red');
  });

  it('builds a game config', () => {
    const config = buildLocalConfig({ slots: ['human', 'off', 'ai-hard', 'off'], gameMode: 'ffa', levelMode: 'bus' });
    expect(config.players.map(p => p.slotIndex)).toEqual([0, 2]);
    expect(config.players[0]!.control).toEqual({ type: 'local', scheme: 'solo' });
    expect(config.players[1]!.control).toEqual({ type: 'ai', difficulty: 'hard' });
    expect(config.levelMode).toBe('bus');
  });
});

// design/local-and-ai.md, "Speeding up when only bots are left"
describe('speeding up', () => {
  it('speeds up while asked to once only bots are alive, and not after the round ends', () => {
    const config = localConfig();
    config.players.push({ slotIndex: 2, nickname: 'Bot 2', color: FFA_COLORS[2], control: { type: 'ai', difficulty: 'normal' } });
    const session = new HostSession(config, { startAtOnce: true, rng: createRng(5), now: () => 0 });
    // The human circles into its own trail
    const circling = new Map<SlotIndex, { steer: number; action: boolean }>([[0, { steer: -1, action: false }]]);
    const speedUp = (): string | undefined => session.getViewState().round.speedUp;
    while (session.game.players[0]!.alive || session.game.phase !== 'playing') {
      session.step(circling);
      expect(speedUp()).toBeUndefined();
    }
    expect(session.game.players.filter(p => p.alive).length).toBe(2);

    // Not within the first second (the tick of the death was its first), even if held
    session.setSpeedUp(true);
    for (let i = 0; i < 69; i++) {
      session.step(circling);
      expect(speedUp()).toBeUndefined();
      expect(session.timeScale).toBe(1);
    }
    session.setSpeedUp(false);
    session.step(circling);
    expect(speedUp()).toBe('offered');
    expect(session.timeScale).toBe(1);

    // Ten times faster while held, and no longer
    session.setSpeedUp(true);
    expect(session.timeScale).toBe(10);
    session.step(circling);
    expect(speedUp()).toBe('on');
    session.setSpeedUp(false);
    expect(session.timeScale).toBe(1);
    session.step(circling);
    expect(speedUp()).toBe('offered');

    session.setSpeedUp(true);
    for (let i = 0; i < 70 * 600 && session.game.phase === 'playing'; i++) session.step(circling);
    expect(session.game.phase).toBe('waiting_ready');
    expect(session.timeScale).toBe(1);
    expect(speedUp()).toBeUndefined();
  }, 60_000);

  it('never offers to speed up while a human is alive', () => {
    const session = new HostSession(localConfig(), { startAtOnce: true, rng: createRng(6), now: () => 0 });
    for (let i = 0; i < 70 * 20; i++) {
      // Wavy steering keeps the human alive for a while
      session.step(new Map([[0 as SlotIndex, { steer: i % 90 < 30 ? 1 : i % 90 < 60 ? -1 : 0, action: false }]]));
      const { round } = session.getViewState();
      if (round.players[0]!.alive || round.phase !== 'playing') expect(round.speedUp).toBeUndefined();
    }
  });
});
