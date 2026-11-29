// End-to-end check of gamepads (design/gamepad.md) in a headless Chrome, with a fake
// `navigator.getGamepads`: in a two-human local game each pad readies and turns its own
// player, the stick is proportional, the set-up and the game name the pads, a death shakes
// the pad.
//
//   npm run test:e2e:gamepad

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
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const diff = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['human', 'off', 'human', 'off'], gameMode: 'ffa', levelMode: 'blank' }));
    // Fake pads: `__pads[i] = { x, down: [buttons] }`, or null for an empty place
    window.__pads = [];
    window.__rumbles = [];
    window.navigator.getGamepads = () => window.__pads.map((p, index) => p && {
      index, connected: true, mapping: 'standard', id: `Fake pad ${index}`, axes: [p.x ?? 0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: (p.down ?? []).includes(b), value: (p.down ?? []).includes(b) ? 1 : 0 })),
      vibrationActuator: { playEffect: () => { window.__rumbles.push(index); return Promise.resolve('complete'); } },
    });
  });
  /** Set the pads; the first is at index 1, as when a pad was unplugged before. */
  const pads = (...list) => page.evaluate((l) => { window.__pads = [null, ...l]; }, list);
  const idle = {};

  await page.goto(baseUrl);
  await page.click('#localGameBtn');
  check('set-up asks for a button press without pads', (await page.textContent('#padHint')).includes('press a button'));
  await pads(idle, idle);
  await page.waitForFunction(() => document.getElementById('padHint')?.textContent.includes('2 connected'), null, { timeout: 3000 });
  const details = await page.$$eval('.setup-seat-detail', els => els.map(el => el.textContent));
  check('set-up names the pad of each human', details[0].includes('or pad 1') && details[2].includes('or pad 2') && !details[1].includes('pad'), JSON.stringify(details));

  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());
  const hint = await page.textContent('#controlsHint');
  check('controls hint names the pads', hint.includes('pad 1') && hint.includes('pad 2'), hint);

  const view = () => page.evaluate(() => {
    const v = window.__teratron.view();
    return {
      phase: v.round.phase,
      players: v.round.players.map(p => ({ alive: p.alive, direction: p.direction })),
      ready: v.match.playersReady,
    };
  });
  /** Wait until both players can be steered, readying up with the pads if needed. */
  async function playing() {
    for (let i = 0; i < 600; i++) {
      const v = await view();
      if (v.phase === 'playing' && v.players.every(p => p.alive)) return v;
      if (v.phase === 'waiting_ready' && v.ready.length < 2) {
        await pads({ down: [0] }, { down: [7] });
        await sleep(100);
        await pads(idle, idle);
      }
      await sleep(40);
    }
    throw new Error('players never became steerable');
  }
  /** Hold the pads for 0.3 s from the start of a round; how far each player turned. */
  async function turn(first, second) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const before = await playing();
      await pads(first, second);
      await sleep(300);
      const after = await view();
      await pads(idle, idle);
      await sleep(80); // Let the release reach the view before the next measurement
      // Somebody died meanwhile: try again in the next round
      if (after.phase === 'playing' && after.players.every(p => p.alive)) {
        return before.players.map((p, i) => diff(p.direction, after.players[i].direction));
      }
    }
    throw new Error('no clean measurement');
  }
  const show = (t) => `${t.map(d => d.toFixed(0)).join('° / ')}° in 0.3 s`;

  await playing();
  check('a face button and a trigger ready up, each for its own player', true);

  let t = await turn({ x: 1 }, idle);
  check('full stick on pad 1 turns the first human right at full rate, and not the second', t[0] > 60 && t[0] < 110 && t[1] === 0, show(t));
  t = await turn({ x: -0.55 }, idle);
  check('half stick turns left at half rate', t[0] < -25 && t[0] > -60 && t[1] === 0, show(t));
  t = await turn({ x: 0.2 }, idle);
  check('the dead zone goes straight', t[0] === 0 && t[1] === 0, show(t));
  t = await turn(idle, { down: [14] });
  check('d-pad left on pad 2 turns the second human left', t[0] === 0 && t[1] < -60 && t[1] > -110, show(t));
  t = await turn(idle, { down: [5] });
  check('right shoulder turns right', t[0] === 0 && t[1] > 60 && t[1] < 110, show(t));

  // Run the first human into its own trail: its pad (index 1) shakes, the other does not
  await playing();
  await page.evaluate(() => { window.__rumbles = []; });
  await pads({ x: 1 }, idle);
  let v = await view();
  for (let i = 0; i < 100 && v.players[0].alive && v.players[1].alive; i++) {
    await sleep(50);
    v = await view();
  }
  await pads(idle, idle);
  const rumbles = await page.evaluate(() => window.__rumbles);
  check('a death shakes the pad of who died', !v.players[0].alive && rumbles.includes(1) && (v.players[1].alive ? !rumbles.includes(2) : true), `rumbles on pads ${JSON.stringify(rumbles)}`);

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
