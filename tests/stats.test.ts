import { describe, expect, it } from 'vitest';
import {
  countUrl, gameEvent, inputEvents, minutesBucket, outsideReferrer, peopleBucket, roundsBucket, statsMode,
} from '../src/util/stats';
import type { GameConfig, GamePlayer } from '../src/types/game';

const player = (slotIndex: number, extra: Partial<GamePlayer> = {}): GamePlayer =>
  ({ slotIndex: slotIndex as GamePlayer['slotIndex'], nickname: 'Secret Name', color: '#ff0000', control: { type: 'remote' }, ...extra });

describe('when counts are sent', () => {
  const live = { hostname: 'sortega.github.io', search: '' };

  it('only from the published site, by a person, who has not asked otherwise', () => {
    expect(statsMode(live)).toBe('send');
    expect(statsMode({ ...live, search: '?room=red-fork-wind' })).toBe('send');
    expect(statsMode({ ...live, hostname: 'localhost' })).toBe('off');
    expect(statsMode({ ...live, hostname: '127.0.0.1' })).toBe('off');
    expect(statsMode({ ...live, hostname: 'somebody.github.io' })).toBe('off');
    expect(statsMode({ ...live, webdriver: true })).toBe('off');
    expect(statsMode({ ...live, doNotTrack: '1' })).toBe('off');
    expect(statsMode({ ...live, globalPrivacyControl: true })).toBe('off');
    expect(statsMode({ ...live, search: '?stats=0' })).toBe('off');
  });

  it('debug keeps them for a test to read, on any host', () => {
    expect(statsMode({ hostname: 'localhost', search: '?stats=debug', webdriver: true })).toBe('debug');
    expect(statsMode({ ...live, search: '?stats=debug', doNotTrack: '1' })).toBe('debug');
  });
});

describe('what a count carries', () => {
  it('a visit: the path, the screen width, a referrer from elsewhere, and nothing else', () => {
    const url = new URL(countUrl('/', false, { referrer: 'https://example.org/page', screenWidth: 1440 }, 0.5));
    expect(url.origin + url.pathname).toBe('https://sortega.goatcounter.com/count');
    expect([...url.searchParams.keys()].sort()).toEqual(['p', 'r', 'rnd', 's']);
    expect(url.searchParams.get('p')).toBe('/');
    expect(url.searchParams.get('s')).toBe('1440');
    expect(url.searchParams.get('r')).toBe('https://example.org/page');
  });

  it('an event: its name and the event flag', () => {
    const url = new URL(countUrl('game/local/ffa/2h-1b', true, {}, 0.5));
    expect([...url.searchParams.keys()].sort()).toEqual(['e', 'p', 'rnd']);
    expect(url.searchParams.get('p')).toBe('game/local/ffa/2h-1b');
    expect(url.searchParams.get('e')).toBe('true');
  });

  it('tells a referrer only when it is another site, and without its query', () => {
    expect(outsideReferrer('https://news.example.com/item?id=1&room=x', 'sortega.github.io')).toBe('https://news.example.com/item');
    expect(outsideReferrer('https://sortega.github.io/tron-revival/?room=red-fork-wind', 'sortega.github.io')).toBeUndefined();
    expect(outsideReferrer('', 'sortega.github.io')).toBeUndefined();
    expect(outsideReferrer('not a url', 'sortega.github.io')).toBeUndefined();
  });
});

describe('the names of what is counted', () => {
  const config = (players: GamePlayer[], gameMode: GameConfig['gameMode'] = 'ffa'): GameConfig => ({ players, gameMode, levelMode: 'cycle' });

  it('a game: its kind, its mode, humans and bots, and no name of anybody', () => {
    const three = config([player(0, { control: { type: 'local', scheme: 'solo' } }), player(1), player(2, { bot: 'hard' })]);
    expect(gameEvent(three, 'local')).toBe('game/local/ffa/2h-1b');
    expect(gameEvent(config([player(0), player(1), player(2)], 'team'), 'network')).toBe('game/network/team/3h-0b');
    expect(gameEvent(three, 'tournament')).toBe('game/tournament/2h-1b');
    expect(gameEvent(config([player(0), player(1, { control: { type: 'ai', difficulty: 'easy' } })]), 'local')).toBe('game/local/ffa/1h-1b');
    expect(gameEvent(three, 'local')).not.toMatch(/secret/i);
  });

  it('numbers go in buckets', () => {
    expect([1, 2, 4, 5, 9, 10, 300].map(roundsBucket)).toEqual(['1', '2-4', '2-4', '5-9', '5-9', '10+', '10+']);
    expect([0, 59_000, 60_000, 299_000, 300_000, 899_000, 900_000].map(minutesBucket)).toEqual(['0', '0', '1-5', '1-5', '5-15', '5-15', '15+']);
    expect([2, 4, 5, 8, 9, 12].map(peopleBucket)).toEqual(['2-4', '2-4', '5-8', '5-8', '9-12', '9-12']);
  });

  it('what a machine plays with', () => {
    expect(inputEvents({ touch: false, touchMode: 'buttons', pads: 0, localPlayers: 2 })).toEqual(['device/desktop', 'input/keyboard']);
    expect(inputEvents({ touch: false, touchMode: 'buttons', pads: 1, localPlayers: 1 })).toEqual(['device/desktop', 'input/gamepad']);
    expect(inputEvents({ touch: false, touchMode: 'buttons', pads: 1, localPlayers: 2 })).toEqual(['device/desktop', 'input/gamepad', 'input/keyboard']);
    expect(inputEvents({ touch: true, touchMode: 'heading', pads: 0, localPlayers: 1 })).toEqual(['device/phone', 'input/touch-heading']);
    // Only watching: the device, and no input
    expect(inputEvents({ touch: true, touchMode: 'classic', pads: 0, localPlayers: 0 })).toEqual(['device/phone']);
  });
});
