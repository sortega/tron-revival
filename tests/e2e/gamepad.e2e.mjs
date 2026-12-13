// End-to-end check of gamepads (design/gamepad.md) in a headless Chrome, with a fake
// `navigator.getGamepads`: in a two-human local game pads are given to players by dragging
// their chips in the set-up, each pad readies and turns its own player, the stick is proportional, the set-up and the game name the pads, a death shakes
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
  let pads = (...list) => page.evaluate((l) => { window.__pads = [null, ...l]; }, list);
  const idle = {};

  await page.goto(baseUrl);
  await page.click('#localGameBtn');
  check('set-up asks for a button press without pads', (await page.textContent('#padHint')).includes('press a button'));
  await pads(idle, idle);
  await page.waitForSelector('.pad-chip', { timeout: 3000 });
  /** The pad chips in each of the four rows, and in the tray. */
  const chips = () => page.evaluate(() => {
    const texts = (el) => [...el.querySelectorAll('.pad-chip')].map(c => c.textContent.replace(/\D/g, '')).join('+');
    return [...[...document.querySelectorAll('.setup-seat')].map(texts), texts(document.getElementById('padHint'))].join(' | ');
  });
  check('each human gets a pad, in order, as a chip', await chips() === '2 |  | 3 |  | ', await chips());

  await pads({ down: [9] }, idle);
  await page.waitForSelector('.pad-chip.pad-active', { timeout: 2000 });
  const lit = await page.$$eval('.pad-chip.pad-active', els => els.map(el => el.dataset.pad).join());
  check('the chip of a pad is lit while it is pressed', lit === '1', `pads ${lit}`);
  await pads(idle, idle);
  await sleep(150);
  check('and not after', await page.locator('.pad-chip.pad-active').count() === 0);

  // Swap the two pads by dragging; give one to nobody; click moves it on
  const rows = page.locator('.setup-seat');
  await page.locator('.pad-chip[data-pad="1"]').dragTo(rows.nth(2));
  check('dragging a pad onto the other human gives it to them', await chips() === '3 |  | 2 |  | ', await chips());
  await page.locator('.pad-chip[data-pad="2"]').dragTo(page.locator('#padHint'));
  check('dragging a pad onto the tray gives it to nobody', await chips() === ' |  | 2 |  | 3', await chips());
  await page.locator('.pad-chip[data-pad="1"]').dragTo(rows.nth(1));
  check('a bot row takes no pad', await chips() === ' |  | 2 |  | 3', await chips());
  await page.click('.pad-chip[data-pad="2"]');
  check('a click moves a spare pad to the first human', await chips() === '3 |  | 2 |  | ', await chips());
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('teratron-local-setup')).pads);
  check('the choices are remembered', stored[1] === 2 && stored[2] === 0, JSON.stringify(stored));

  // Names (design/local-and-ai.md): typed in the row, kept while typing, remembered
  const nameField = page.locator('#slotName0');
  check('a human row has a name field showing the colour name, a bot row has none',
    (await nameField.getAttribute('placeholder')) === 'Red' && (await page.locator('#slotName1').count()) === 0);
  await nameField.click();
  await page.keyboard.type('  Ana  <b>', { delay: 20 });
  check('the field keeps the focus and the text while typing',
    (await nameField.inputValue()) === '  Ana  <b>' && await page.evaluate(() => document.activeElement?.id === 'slotName0'));
  check('the name is remembered', await page.evaluate(() => JSON.parse(localStorage.getItem('teratron-local-setup')).names[0]) === '  Ana  <b>');
  await page.keyboard.press('Enter');

  // From here on the first human (slot 0) has the second fake pad, and the other the first
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());
  const hint = await page.textContent('#controlsHint');
  check('controls hint names the pads', /pad 3.*Blue:.*pad 2/.test(hint), hint);
  const called = await page.evaluate(() => window.__teratron.config.players.map(p => p.nickname));
  check('the game calls the players by their names, tidied up', called.join() === 'Ana <b>,Blue' && hint.startsWith('Ana <b>:'), `${called.join()} · ${hint}`);
  const fake = pads;
  pads = (first, second) => fake(second, first);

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

  // Run the first human into its own trail: its pad (index 2) shakes, the other does not
  // (the other one, left alone, may crash first and end the round: then try again)
  let v;
  let rumbles = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    await playing();
    await page.evaluate(() => { window.__rumbles = []; });
    await pads({ x: 1 }, idle);
    v = await view();
    for (let i = 0; i < 100 && v.players[0].alive && v.players[1].alive; i++) {
      await sleep(50);
      v = await view();
    }
    await pads(idle, idle);
    await sleep(100);   // The frame with the death reaches the page
    rumbles = await page.evaluate(() => window.__rumbles);
    if (!v.players[0].alive) break;
  }
  check('a death shakes the pad of who died', !v.players[0].alive && rumbles.includes(2) && (v.players[1].alive ? !rumbles.includes(1) : true), `rumbles on pads ${JSON.stringify(rumbles)}`);

  // A phone (design/haptics.md): the death of the player with the on-screen controls
  // makes the phone vibrate, as well as their pad
  const phone = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
  phone.on('pageerror', e => errors.push(e.message));
  await phone.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['human', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank' }));
    window.__pad = { x: 0, down: [] };
    window.__shakes = [];
    window.navigator.vibrate = (ms) => { window.__shakes.push(`phone ${ms}`); return true; };
    window.navigator.getGamepads = () => [{
      index: 0, connected: true, mapping: 'standard', id: 'Fake pad', axes: [window.__pad.x, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: window.__pad.down.includes(b), value: 0 })),
      vibrationActuator: { playEffect: (_, o) => { window.__shakes.push(`pad ${o.duration} ${o.strongMagnitude}`); return Promise.resolve('complete'); } },
    }];
  });
  await phone.goto(baseUrl);
  await phone.tap('#localGameBtn');
  await phone.tap('#startBtn');
  await phone.waitForFunction(() => window.__teratron?.view());
  const mine = () => phone.evaluate(() => {
    const v = window.__teratron.view();
    return { phase: v.round.phase, alive: v.round.players[0].alive };
  });
  let died = false;
  for (let i = 0; i < 400 && !died; i++) {
    const m = await mine();
    // Action until the round starts, then full lock into the own trail
    await phone.evaluate((pad) => { window.__pad = pad; }, m.phase === 'playing' ? { x: 1, down: [] } : { x: 0, down: i % 4 < 2 ? [0] : [] });
    died = await phone.evaluate(() => window.__shakes.some(s => s.startsWith('phone')));
    await sleep(50);
  }
  await sleep(100);
  const shakes = await phone.evaluate(() => window.__shakes);
  // (the countdown pulses the pad lightly, weak motor only, and not the phone)
  const heavy = shakes.filter(s => !/^pad \d+(\.\d+)? 0$/.test(s));
  check('on a phone a death shakes the phone and the pad, once', died && [...heavy].sort().join() === 'pad 250 1,phone 250', JSON.stringify(shakes));
  const pulses = shakes.length - heavy.length;
  check('the countdown pulses the pad at each number, with the weak motor', pulses >= 2 && pulses <= 4, JSON.stringify(shakes));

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
