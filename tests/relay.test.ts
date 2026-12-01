import { describe, expect, it } from 'vitest';
import { RELAY_KDF_ITERATIONS, isLockedRelay, lockId, lockRelay, unlockRelay } from '../src/network/relayVault';
import { parseIceServers } from '../src/network/ice';
import { CLOUDFLARE_TTL_SECONDS, cloudflareKeyOf, mintCloudflareIce } from '../src/network/cloudflareTurn';

const ICE = JSON.stringify([{ urls: ['turn:relay.example.com:3478', 'turns:relay.example.com:5349'], username: 'user', credential: 'pass' }]);
// Few rounds: these tests are about the format, not about making guesses slow
const FAST = 1000;

describe('the password-locked relay', () => {
  it('opens with the password and gives back the ICE servers', async () => {
    const lock = await lockRelay(ICE, 'correct horse battery staple', FAST);
    expect(isLockedRelay(lock)).toBe(true);
    expect(isLockedRelay(JSON.parse(JSON.stringify(lock)))).toBe(true);
    const plain = await unlockRelay(lock, 'correct horse battery staple');
    expect(plain).toBe(ICE);
    expect(parseIceServers(JSON.parse(plain!))).toEqual([
      { urls: ['turn:relay.example.com:3478', 'turns:relay.example.com:5349'], username: 'user', credential: 'pass' },
    ]);
  });

  it('does not open with another password, however close', async () => {
    const lock = await lockRelay(ICE, 'correct horse battery staple', FAST);
    for (const wrong of ['', 'correct horse battery stapl', 'Correct horse battery staple', 'correct horse battery staple ']) {
      expect(await unlockRelay(lock, wrong)).toBeNull();
    }
  });

  it('shows nothing of what it holds', async () => {
    const lock = await lockRelay(ICE, 'a password', FAST);
    const file = JSON.stringify(lock);
    for (const secret of ['relay.example.com', 'user', 'pass', 'turn:', 'a password']) expect(file).not.toContain(secret);
    expect(file).not.toContain(btoa('relay.example.com'));
  });

  it('is different every time, and tells one file from another', async () => {
    const a = await lockRelay(ICE, 'a password', FAST);
    const b = await lockRelay(ICE, 'a password', FAST);
    expect(a.data).not.toBe(b.data);
    expect(lockId(a)).not.toBe(lockId(b));
    expect(lockId(a)).toBe(lockId(JSON.parse(JSON.stringify(a))));
  });

  it('does not open a file that was tampered with', async () => {
    const lock = await lockRelay(ICE, 'a password', FAST);
    const flip = (text: string): string => (text[0] === 'A' ? 'B' : 'A') + text.slice(1);
    expect(await unlockRelay({ ...lock, data: flip(lock.data) }, 'a password')).toBeNull();
    expect(await unlockRelay({ ...lock, iv: flip(lock.iv) }, 'a password')).toBeNull();
    expect(await unlockRelay({ ...lock, salt: flip(lock.salt) }, 'a password')).toBeNull();
    expect(await unlockRelay({ ...lock, iterations: FAST + 1 }, 'a password')).toBeNull();
    expect(await unlockRelay({ ...lock, data: 'not base64 !!' }, 'a password')).toBeNull();
  });

  it('recognises a lock file, and nothing else', () => {
    const good = { v: 1, kdf: 'PBKDF2-SHA256', iterations: 600000, salt: 'a', iv: 'b', data: 'c' };
    expect(isLockedRelay(good)).toBe(true);
    for (const bad of [null, 'x', [], {}, { ...good, v: 2 }, { ...good, kdf: 'none' }, { ...good, iterations: 0 },
      { ...good, iterations: 1e12 }, { ...good, iterations: 1.5 }, { ...good, data: 5 }, { ...good, salt: undefined }]) {
      expect(isLockedRelay(bad)).toBe(false);
    }
  });

  it('makes a guess cost 600 000 rounds by default', async () => {
    expect(RELAY_KDF_ITERATIONS).toBe(600_000);
    const lock = await lockRelay(ICE, 'a password');
    expect(lock.iterations).toBe(600_000);
    expect(await unlockRelay(lock, 'a password')).toBe(ICE);
  });

  it('treats accented passwords the same however they were typed', async () => {
    const lock = await lockRelay(ICE, 'camión', FAST);            // ó as one character
    expect(await unlockRelay(lock, 'camión')).toBe(ICE);        // o + combining accent
  });
});

describe('Cloudflare credentials asked for by the browser', () => {
  const key = { keyId: '4a96257b387c5f7b5083c365a1919782', token: 'the-token' };
  const answer = {
    iceServers: [
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
    ],
  };
  function fakeFetch(status = 201, body: unknown = answer) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fn = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
    return { fn, calls };
  }

  it('recognises a key in an unlocked file, and static servers as not one', () => {
    expect(cloudflareKeyOf({ cloudflare: key })).toEqual(key);
    for (const other of [null, [], JSON.parse(ICE), { cloudflare: {} }, { cloudflare: { keyId: 'not hex', token: 't' } },
      { cloudflare: { keyId: key.keyId, token: '' } }, { cloudflare: { keyId: `${key.keyId}/../x`, token: 't' } }]) {
      expect(cloudflareKeyOf(other)).toBeNull();
    }
  });

  it('asks with the token for a day of credentials and passes on the usable servers', async () => {
    const { fn, calls } = fakeFetch();
    const minted = await mintCloudflareIce(key, fn);
    expect(calls[0]!.url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/4a96257b387c5f7b5083c365a1919782/credentials/generate-ice-servers');
    expect(calls[0]!.init.method).toBe('POST');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer the-token');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ ttl: CLOUDFLARE_TTL_SECONDS });
    expect(CLOUDFLARE_TTL_SECONDS).toBe(86400);
    // Without the port browsers block; and it is what the game's ICE set-up understands
    expect(minted.iceServers.flatMap(s => s.urls)).toEqual([
      'stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp',
    ]);
    expect(parseIceServers(minted)).toEqual([
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
    ]);
  });

  it('fails loudly when Cloudflare refuses the token', async () => {
    await expect(mintCloudflareIce(key, fakeFetch(401, { error: 'invalid bearer token' }).fn)).rejects.toThrow('401');
  });

  it('goes through the lock like anything else', async () => {
    const lock = await lockRelay(JSON.stringify({ cloudflare: key }), 'a password', FAST);
    expect(JSON.stringify(lock)).not.toContain('the-token');
    expect(cloudflareKeyOf(JSON.parse((await unlockRelay(lock, 'a password'))!))).toEqual(key);
  });
});
