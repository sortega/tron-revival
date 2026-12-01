// Encrypts the relay's ICE servers with a password, to be published with the game:
// writes public/relay.lock.json. See design/networking.md, "The relay is off until
// somebody unlocks it".
//
// A Cloudflare Realtime TURN key (the browser then asks Cloudflare for short-lived
// credentials with the key's token):
//
//   npm run relay:lock -- --cloudflare <key id>     (asks for the token, then the password twice)
//
// Static credentials of any other TURN server:
//
//   npm run relay:lock -- relay.json                (asks for the password twice)
//
// relay.json: an array of RTCIceServer objects, or { "iceServers": [...] }, as the TURN
// provider gives them. It is git-ignored: delete it afterwards.
//
// Without a terminal: CLOUDFLARE_TURN_TOKEN and RELAY_PASSWORD in the environment.

import { readFileSync, writeFileSync } from 'node:fs';
import { cloudflareKeyOf, mintCloudflareIce } from '../src/network/cloudflareTurn';
import { lockRelay, unlockRelay } from '../src/network/relayVault';

const OUTPUT = 'public/relay.lock.json';

/** Read a line from the terminal without showing it. */
function ask(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      reject(new Error('No terminal to ask on: set RELAY_PASSWORD (and CLOUDFLARE_TURN_TOKEN with --cloudflare)'));
      return;
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let text = '';
    const onData = (chunk: string): void => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(text);
          return;
        }
        if (ch === '\u0003') process.exit(130);          // Ctrl-C
        if (ch === '\u007f' || ch === '\b') text = text.slice(0, -1);
        else text += ch;
      }
    };
    stdin.on('data', onData);
  });
}

/** What to lock, as JSON, and what to call it. */
async function content(): Promise<{ json: string; what: string }> {
  const [first, second] = process.argv.slice(2);
  if (first === '--cloudflare') {
    const token = (process.env.CLOUDFLARE_TURN_TOKEN ?? '') || (await ask('API token of the TURN key: ')).trim();
    const key = cloudflareKeyOf({ cloudflare: { keyId: second ?? '', token } });
    if (!key) throw new Error('Usage: npm run relay:lock -- --cloudflare <key id>   (the id is 32 hex digits; the token is asked for)');
    // Try it before locking it away: a minute-long credential
    const minted = await mintCloudflareIce(key, fetch, 60);
    if (!minted.iceServers.some(s => s.urls.some(u => /^turns?:/.test(u)) && s.credential)) {
      throw new Error('Cloudflare answered without TURN credentials');
    }
    console.log('Cloudflare accepted the token.');
    return { json: JSON.stringify({ cloudflare: key }), what: `the token of Cloudflare TURN key ${key.keyId}` };
  }
  if (!first) throw new Error('Usage: npm run relay:lock -- --cloudflare <key id>   or   npm run relay:lock -- relay.json');
  const json: unknown = JSON.parse(readFileSync(first, 'utf8'));
  const list = Array.isArray(json) ? json : (json as { iceServers?: unknown }).iceServers;
  const servers = (Array.isArray(list) ? list : list ? [list] : []) as { urls?: unknown; username?: unknown; credential?: unknown }[];
  const turn = servers.filter(s => [s.urls].flat().some(u => typeof u === 'string' && /^turns?:/.test(u)));
  if (turn.length === 0) throw new Error(`${first} has no TURN server (an entry whose urls start with turn: or turns:)`);
  for (const s of turn) {
    if (typeof s.username !== 'string' || typeof s.credential !== 'string') {
      console.warn('Warning: a TURN server without username or credential');
    }
  }
  return { json: JSON.stringify(turn), what: `${turn.length} TURN server${turn.length > 1 ? 's' : ''} (delete ${first} now)` };
}

async function main(): Promise<void> {
  const { json, what } = await content();

  let password = process.env.RELAY_PASSWORD ?? '';
  if (!password) {
    password = await ask('Password for the relay: ');
    if (await ask('Again: ') !== password) throw new Error('The two passwords differ');
  }
  if (password.length < 16) {
    console.warn(`Warning: ${password.length} characters is short. The file is public and can be guessed offline: use a sentence of four or five unrelated words.`);
  }
  if (!password) throw new Error('No password');

  const lock = await lockRelay(json, password);
  if (await unlockRelay(lock, password) === null) throw new Error('Could not read back what was written');
  writeFileSync(OUTPUT, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`${OUTPUT}: locked ${what}. Commit and publish it.`);
}

main().catch((err) => {
  console.error(String(err instanceof Error ? err.message : err));
  process.exit(1);
});
