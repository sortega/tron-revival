// End-to-end check of the password-locked relay (design/networking.md, "The relay is off
// until somebody unlocks it"), in a headless Chrome: the lobby offers a published relay,
// a wrong password does nothing, the right one switches it on across the reload, and it
// can be switched off. Needs internet (the room's signaling), like network.e2e.mjs.
//
//   npm run test:e2e:relay

import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const steps = [];
let failed = false;
function check(name, ok, detail = '') {
  steps.push({ name, ok });
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed = true;
}

const server = await createServer({ server: { port: 0, strictPort: false, https: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}?menubg=0`;

// A lock file made with the game's own code
const { lockRelay } = await server.ssrLoadModule('/src/network/relayVault.ts');
const PASSWORD = 'four unrelated words here';
const ICE = [{ urls: ['turn:relay.example.com:3478?transport=udp'], username: 'someone', credential: 'something' }];
const lock = await lockRelay(JSON.stringify(ICE), PASSWORD);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const inLobby = (page) => page.waitForSelector('#startGameBtn', { timeout: 60000 });
const notice = (page) => page.textContent('#lobbyNotice');

try {
  // --- No relay published: the lobby is as it was ---
  const plain = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  // (the repository now publishes one: hide it from this page)
  await plain.route('**/relay.lock.json', route => route.fulfill({ status: 404, body: '' }));
  await plain.goto(baseUrl);
  await plain.click('#networkGameBtn');
  await plain.click('#createRoomBtn');
  await inLobby(plain);
  check('without a lock file the lobby offers nothing', (await plain.locator('#relayBox *').count()) === 0 && (await notice(plain)).includes('No TURN relay configured'), await notice(plain));
  await plain.close();

  // --- A relay is published ---
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/relay.lock.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(lock) }));
  await page.goto(baseUrl);
  await page.click('#networkGameBtn');
  await page.click('#createRoomBtn');
  await inLobby(page);
  await page.waitForSelector('#relayAsk', { timeout: 10000 });
  check('a published relay is off, and the lobby says so', (await notice(page)).includes('The relay is off'), await notice(page));
  const code = (await page.textContent('#roomCode')).trim();
  const file = JSON.stringify(lock);
  check('the published file shows nothing of the relay', !file.includes('relay.example.com') && !file.includes('something'));

  await page.click('#relayAsk');
  await page.fill('#relayPassword', 'not the password');
  await page.click('#relayOk');
  await page.waitForFunction(() => document.getElementById('relayError')?.textContent.includes('Wrong password'), null, { timeout: 20000 });
  check('a wrong password opens nothing', await page.evaluate(() => localStorage.getItem('teratron-relay')) === null);

  await page.fill('#relayPassword', PASSWORD);
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.press('#relayPassword', 'Enter')]);
  await inLobby(page);
  await page.waitForSelector('#relayOff', { timeout: 10000 });
  const text = await notice(page);
  check('the right password switches the relay on, in the same room', (await page.textContent('#roomCode')).trim() === code && !/relay is off|No TURN/.test(text), `${code} · "${text}"`);
  const used = await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('teratron-relay')).ice));
  check('the browser has the credentials of the relay', used[0].username === 'someone' && used[0].credential === 'something');

  // --- The locks are changed: what the browser had is forgotten ---
  const again = await lockRelay(JSON.stringify(ICE), 'another password entirely');
  await page.unroute('**/relay.lock.json');
  await page.route('**/relay.lock.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(again) }));
  await page.reload();
  await inLobby(page);
  await page.waitForSelector('#relayAsk', { timeout: 10000 });
  check('a new lock file asks for its password again', await page.evaluate(() => localStorage.getItem('teratron-relay')) === null);

  // --- On, then off ---
  await page.click('#relayAsk');
  await page.fill('#relayPassword', 'another password entirely');
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.click('#relayOk')]);
  await inLobby(page);
  await page.waitForSelector('#relayOff', { timeout: 10000 });
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.click('#relayOff')]);
  await inLobby(page);
  await page.waitForSelector('#relayAsk', { timeout: 10000 });
  check('turning it off forgets the credentials', await page.evaluate(() => localStorage.getItem('teratron-relay')) === null && (await notice(page)).includes('The relay is off'));

  // --- A Cloudflare key in the file: the browser asks Cloudflare for credentials itself ---
  const cf = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  cf.on('pageerror', e => errors.push(e.message));
  const keyLock = await lockRelay(JSON.stringify({ cloudflare: { keyId: '0123456789abcdef0123456789abcdef', token: 'made-up-token' } }), PASSWORD);
  await cf.route('**/relay.lock.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(keyLock) }));
  const asked = [];
  let cloudflareUp = true;
  await cf.route('https://rtc.live.cloudflare.com/**', (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'POST' } });
    }
    asked.push({ url: request.url(), auth: request.headers().authorization, body: request.postData() });
    if (!cloudflareUp) return route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"error":"invalid bearer token"}' });
    return route.fulfill({
      status: 201, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
      body: JSON.stringify({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp'], username: 'short', credential: 'lived' }] }),
    });
  });
  await cf.goto(baseUrl);
  await cf.click('#networkGameBtn');
  await cf.click('#createRoomBtn');
  await inLobby(cf);
  await cf.waitForSelector('#relayAsk', { timeout: 10000 });
  check('nothing is asked of Cloudflare while the relay is locked', asked.length === 0);
  await cf.click('#relayAsk');
  await cf.fill('#relayPassword', PASSWORD);
  await Promise.all([cf.waitForNavigation({ timeout: 30000 }), cf.click('#relayOk')]);
  await inLobby(cf);
  await cf.waitForSelector('#relayOff', { timeout: 10000 });
  const last = asked[asked.length - 1];
  check('unlocked, the browser asks Cloudflare for credentials with the token of the file',
    !!last && last.url.endsWith('/v1/turn/keys/0123456789abcdef0123456789abcdef/credentials/generate-ice-servers') &&
    last.auth === 'Bearer made-up-token' && JSON.parse(last.body).ttl === 86400, JSON.stringify(last));
  check('and joins the room with a relay', !/relay|TURN/i.test(await notice(cf)), `"${await notice(cf)}"`);

  // Cloudflare refuses (the key was revoked): the game goes on without a relay and says so
  cloudflareUp = false;
  await cf.reload();
  await inLobby(cf);
  await cf.waitForFunction(() => document.getElementById('lobbyNotice')?.textContent.includes('The relay did not answer'), null, { timeout: 15000 })
    .then(() => check('a relay that refuses is reported, and the lobby still works', true), () => check('a relay that refuses is reported, and the lobby still works', false));

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  check('completed without exceptions', false, String(err).split('\n')[0]);
  if (errors.length) console.log('page errors:', errors.slice(0, 5));
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${steps.filter(s => s.ok).length}/${steps.length} checks passed`);
process.exit(failed ? 1 : 0);
