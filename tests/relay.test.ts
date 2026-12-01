import { describe, expect, it } from 'vitest';
import { RELAY_KDF_ITERATIONS, isLockedRelay, lockId, lockRelay, unlockRelay } from '../src/network/relayVault';
import { parseIceServers } from '../src/network/ice';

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
