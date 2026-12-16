// Usage statistics: a few counts sent to GoatCounter, and nothing that tells who anybody
// is. See design/usage-stats.md.

import type { GameConfig } from '../types/game';
import { botOf } from '../types/game';

const ENDPOINT = 'https://sortega.goatcounter.com/count';
/** The only place counts are sent from */
const PUBLISHED_HOST = 'sortega.github.io';

export type StatsMode = 'send' | 'debug' | 'off';
export type GameKind = 'local' | 'network' | 'tournament';

/** What the page lets be known about where it runs */
export interface StatsEnvironment {
  hostname: string;
  search: string;
  webdriver?: boolean;
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}

/** Whether counts are sent, kept for a test to read, or dropped */
export function statsMode(env: StatsEnvironment): StatsMode {
  const asked = new URLSearchParams(env.search).get('stats');
  if (asked === 'debug') return 'debug';
  if (asked === '0' || env.hostname !== PUBLISHED_HOST || env.webdriver) return 'off';
  if (env.doNotTrack === '1' || env.globalPrivacyControl) return 'off';
  return 'send';
}

/** The request that counts a visit (`event` false) or an event, with nothing else in it */
export function countUrl(path: string, event: boolean, extra: { referrer?: string; screenWidth?: number } = {}, rnd = Math.random()): string {
  const params = new URLSearchParams({ p: path });
  if (event) params.set('e', 'true');
  if (extra.referrer) params.set('r', extra.referrer);
  if (extra.screenWidth) params.set('s', String(Math.round(extra.screenWidth)));
  params.set('rnd', rnd.toString(36).slice(2, 8));
  return `${ENDPOINT}?${params}`;
}

/** A referrer worth telling: another site, without its query */
export function outsideReferrer(referrer: string, hostname: string): string | undefined {
  try {
    const url = new URL(referrer);
    return url.hostname && url.hostname !== hostname ? `${url.origin}${url.pathname}` : undefined;
  } catch {
    return undefined;
  }
}

export function roundsBucket(rounds: number): string {
  return rounds <= 1 ? '1' : rounds <= 4 ? '2-4' : rounds <= 9 ? '5-9' : '10+';
}

export function minutesBucket(ms: number): string {
  const minutes = ms / 60_000;
  return minutes < 1 ? '0' : minutes < 5 ? '1-5' : minutes < 15 ? '5-15' : '15+';
}

export function peopleBucket(people: number): string {
  return people <= 4 ? '2-4' : people <= 8 ? '5-8' : '9-12';
}

/** The name of a game that starts: its kind, its mode, how many humans and bots */
export function gameEvent(config: GameConfig, kind: GameKind): string {
  const bots = config.players.filter(p => botOf(p)).length;
  const size = `${config.players.length - bots}h-${bots}b`;
  return kind === 'tournament' ? `game/tournament/${size}` : `game/${kind}/${config.gameMode}/${size}`;
}

/** What the players of this machine play with */
export function inputEvents(machine: { touch: boolean; touchMode: string; pads: number; localPlayers: number }): string[] {
  const events = [`device/${machine.touch ? 'phone' : 'desktop'}`];
  if (machine.localPlayers === 0) return events;
  if (machine.pads > 0) events.push('input/gamepad');
  if (machine.touch) events.push(`input/touch-${machine.touchMode}`);
  else if (machine.pads < machine.localPlayers) events.push('input/keyboard');
  return events;
}

// --- In the page ---

const sent = new Set<string>();

function mode(): StatsMode {
  if (typeof window === 'undefined') return 'off';
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return statsMode({
    hostname: location.hostname, search: location.search, webdriver: nav.webdriver,
    doNotTrack: nav.doNotTrack, globalPrivacyControl: nav.globalPrivacyControl,
  });
}

function deliver(path: string, event: boolean, extra: { referrer?: string; screenWidth?: number } = {}): void {
  const how = mode();
  // Once per page load is enough: GoatCounter counts a name once per visit anyway
  if (how === 'off' || sent.has(path)) return;
  sent.add(path);
  if (how === 'debug') {
    const log = window as unknown as { __stats?: string[] };
    (log.__stats ??= []).push(path);
    return;
  }
  const url = countUrl(path, event, extra);
  try {
    if (navigator.sendBeacon?.(url)) return;
  } catch {
    // Refused: the image below
  }
  new Image().src = url;
}

/** Count something that happened. `name` never holds anything typed by anybody. */
export function track(name: string): void {
  deliver(name, true);
}

/** Count the visit: always the same page, whatever is in the address */
export function trackVisit(language: string): void {
  if (typeof window === 'undefined') return;
  deliver('/', false, { referrer: outsideReferrer(document.referrer, location.hostname), screenWidth: window.screen?.width });
  track(`lang/${language}`);
}
