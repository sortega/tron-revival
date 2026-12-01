import { describe, expect, it } from 'vitest';
import { TTL_SECONDS, allowedOrigin, handle } from '../worker/turn/src/handler';
import type { Env } from '../worker/turn/src/handler';

const TOKEN = 'secret-token-that-must-not-leak';
const env: Env = {
  TURN_KEY_ID: 'key123',
  TURN_KEY_API_TOKEN: TOKEN,
  ALLOWED_ORIGINS: 'https://sortega.github.io, http://localhost:3000',
};
const GAME = 'https://sortega.github.io';

const upstreamBody = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
      username: 'user', credential: 'pass',
    },
  ],
};

function fakeFetch(status = 201, body: unknown = upstreamBody) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { fn, calls };
}
const ask = (origin: string | null, method = 'GET', path = '/ice'): Request =>
  new Request(`https://turn.example.workers.dev${path}`, { method, headers: origin ? { Origin: origin } : {} });

describe('TURN credentials worker', () => {
  it('gives the game short-lived credentials from Cloudflare, and only it may read them', async () => {
    const { fn, calls } = fakeFetch();
    const response = await handle(ask(GAME), env, fn);
    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(GAME);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const json = await response.json() as typeof upstreamBody;
    expect(json.iceServers[1]).toMatchObject({ username: 'user', credential: 'pass' });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/key123/credentials/generate-ice-servers');
    expect(calls[0]!.init.method).toBe('POST');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ ttl: TTL_SECONDS });
    expect(TTL_SECONDS).toBe(14400);
  });

  it('leaves out the port browsers block', async () => {
    const json = await (await handle(ask(GAME), env, fakeFetch().fn)).json() as typeof upstreamBody;
    expect(json.iceServers.flatMap(s => s.urls)).toEqual([
      'stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp',
    ]);
  });

  it('refuses other origins, and requests without one, before asking Cloudflare', async () => {
    for (const origin of ['https://evil.example', 'https://sortega.github.io.evil.example', 'http://sortega.github.io', null]) {
      const { fn, calls } = fakeFetch();
      const response = await handle(ask(origin), env, fn);
      expect(response.status).toBe(403);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(calls).toHaveLength(0);
    }
    expect(allowedOrigin('http://localhost:3000', env)).toBe('http://localhost:3000');
    expect(allowedOrigin(GAME, { ALLOWED_ORIGINS: '' })).toBeNull();
  });

  it('answers the preflight, and nothing but GET /ice', async () => {
    const { fn, calls } = fakeFetch();
    const preflight = await handle(ask(GAME, 'OPTIONS'), env, fn);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(GAME);
    expect((await handle(ask(GAME, 'POST'), env, fn)).status).toBe(405);
    expect((await handle(ask(GAME, 'GET', '/'), env, fn)).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('says 502 when Cloudflare fails, so that the game carries on without a relay', async () => {
    for (const failing of [fakeFetch(401, { error: 'bad token' }).fn, (async () => { throw new Error('network'); }) as unknown as typeof fetch]) {
      const response = await handle(ask(GAME), env, failing);
      expect(response.status).toBe(502);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(GAME);
    }
  });

  it('never lets the token out', async () => {
    const responses = [
      await handle(ask(GAME), env, fakeFetch().fn),
      await handle(ask(GAME), env, fakeFetch(500, { error: `echo ${TOKEN}` }).fn),
      await handle(ask('https://evil.example'), env, fakeFetch().fn),
      await handle(ask(GAME, 'OPTIONS'), env, fakeFetch().fn),
    ];
    for (const response of responses) {
      expect(await response.text()).not.toContain(TOKEN);
      expect(JSON.stringify([...response.headers])).not.toContain(TOKEN);
    }
  });
});
