import { describe, expect, it } from 'vitest';
import { MOOD_HOLD_TICKS, MoodKeeper, moodOf } from '../src/game/ai/mood';
import { HostSession } from '../src/game/session/HostSession';
import { createRng } from '../src/game/rng';
import { buildLocalConfig } from '../src/game/localSetup';
import { deserializeState, serializeState } from '../src/network/serialization';
import type { BotMood } from '../src/types/game';

describe('bot moods', () => {
  it('follow what the planner is after', () => {
    expect(moodOf(null, false)).toBe('calm');
    expect(moodOf('expand', false)).toBe('calm');
    expect(moodOf('seek', false)).toBe('hunt');
    expect(moodOf('deny', false)).toBe('hunt');
    expect(moodOf('flee', false)).toBe('flee');
    expect(moodOf('defuse', false)).toBe('flee');
    expect(moodOf('item', false)).toBe('want');
    // Panic comes first
    expect(moodOf('seek', true)).toBe('flee');
  });

  it('stay long enough to be read', () => {
    const keeper = new MoodKeeper();
    expect(keeper.update('hunt')).toBe('hunt');           // The first change is immediate
    expect(keeper.update('want')).toBe('hunt');
    for (let i = 0; i < MOOD_HOLD_TICKS - 2; i++) expect(keeper.update('calm')).toBe('hunt');
    expect(keeper.update('want')).toBe('want');           // Half a second later: what it is now
    keeper.reset();
    expect(keeper.update('calm')).toBe('calm');
    expect(keeper.update('flee')).toBe('flee');
  });

  it('show in the frames of a game of bots, only for bots alive in a round being played', () => {
    const config = buildLocalConfig({ slots: ['ai-hard', 'ai-hard', 'ai-normal', 'ai-easy'], gameMode: 'ffa', levelMode: 'blank' });
    const session = new HostSession(config, { startAtOnce: true, rng: createRng(7), now: () => 0 });
    const seen = new Set<BotMood>();
    let changes = 0;
    let last: (BotMood | undefined)[] = [];
    session.onFrame = (frame) => {
      const moods = frame.round.players.map(p => p.mood);
      for (const [i, p] of frame.round.players.entries()) {
        if (p.mood) seen.add(p.mood);
        if (!p.alive || frame.round.phase !== 'playing') expect(p.mood).toBeUndefined();
        if (p.mood !== last[i]) changes++;
      }
      last = moods;
    };
    const ticks = 70 * 60;
    for (let i = 0; i < ticks; i++) session.step(new Map());
    expect(seen.size).toBeGreaterThanOrEqual(2);
    expect(seen.has('calm')).toBe(false);                 // Calm is the absence of a mood
    // Four bots, each face for half a second at least
    expect(changes).toBeLessThan(4 * ticks / MOOD_HOLD_TICKS + 40);
  }, 60_000);

  it('reach the guests', () => {
    const config = buildLocalConfig({ slots: ['ai-hard', 'ai-hard', 'ai-normal', 'ai-easy'], gameMode: 'ffa', levelMode: 'blank' });
    const session = new HostSession(config, { startAtOnce: true, rng: createRng(7), now: () => 0 });
    let checked = 0;
    session.onFrame = (frame) => {
      if (!frame.round.players.some(p => p.mood)) return;
      const back = deserializeState(serializeState({ ...frame, tick: 1 }), config.players);
      expect(back.round.players.map(p => p.mood)).toEqual(frame.round.players.map(p => p.mood));
      checked++;
    };
    for (let i = 0; i < 70 * 20 && checked < 50; i++) session.step(new Map());
    expect(checked).toBeGreaterThan(0);
    // A frame without moods says nothing about them
    const calm = { ...session.getViewState(), soundEvents: [], newTrailSegments: [], tick: 1 };
    calm.round = { ...calm.round, players: calm.round.players.map(p => ({ ...p, mood: undefined })) };
    expect(deserializeState(serializeState(calm as never), config.players).round.players.every(p => p.mood === undefined)).toBe(true);
  }, 60_000);
});
