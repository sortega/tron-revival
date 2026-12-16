// End-to-end check of the death replays between rounds (design/death-replays.md), in a
// headless Chrome: a local round is played, and the row under the scores has a moving
// picture for each player who died. Screenshots go to the directory given as argument.
//
//   npm run test:e2e:replays [-- <directory for screenshots>]

import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const steps = [];
let failed = false;
function check(name, ok, detail = '') {
  steps.push({ name, ok });
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed = true;
}
const shots = process.argv[2];

const server = await createServer({ server: { port: 0, strictPort: false, https: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}?menubg=0`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const counted = [];   // Requests to the usage counter

// Play a local round with a human who only readies up, until the table is shown
async function playRound(page, setup) {
  page.on('pageerror', e => errors.push(e.message));
  // Nothing of the tests is counted (design/usage-stats.md)
  await page.route('**goatcounter.com/**', (route) => { counted.push(route.request().url()); return route.abort(); });
  await page.addInitScript((stored) => {
    localStorage.setItem('teratron-local-setup', JSON.stringify(stored));
    // A real gamepad plugged into this computer would play the human
    window.navigator.getGamepads = () => [];
  }, setup);
  await page.goto(baseUrl);
  await page.click('#localGameBtn');
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());
  await sleep(1500);
  await page.keyboard.press('ArrowUp', { delay: 150 });
  await page.waitForFunction(() => window.__teratron.view().round.phase === 'playing', null, { timeout: 30000 });
  await page.waitForFunction(() => window.__teratron.view().round.phase === 'waiting_ready', null, { timeout: 240000 });
  await sleep(1500);   // The last death is recorded for 0.7 s more
  return page.evaluate(() => ({
    dead: window.__teratron.view().round.players.filter(p => !p.alive).map(p => p.slotIndex).sort(),
    replays: window.__teratron.replays(),
  }));
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const round = await playRound(page, { slots: ['human', 'ai-easy', 'ai-easy', 'ai-easy'], gameMode: 'ffa', levelMode: 'blank' });
  const slots = round.replays.map(r => r.slot).sort();
  check('one replay for each player who died, none for the survivor', round.dead.length >= 2 && JSON.stringify(slots) === JSON.stringify(round.dead), JSON.stringify(round));
  check('each has frames from before and after the death', round.replays.every(r => r.frames >= 15 && r.frames <= 45), JSON.stringify(round.replays));
  check('and shows the arena (trails), not a black square', round.replays.every(r => r.lit > 20), JSON.stringify(round.replays));
  if (shots) await page.screenshot({ path: `${shots}/replays-ffa.png` });

  // The next round starts without them
  await page.keyboard.press('ArrowUp', { delay: 150 });
  await page.waitForFunction(() => window.__teratron.view().round.phase !== 'waiting_ready', null, { timeout: 30000 });
  await sleep(300);
  check('a new round has none', (await page.evaluate(() => window.__teratron.replays())).length === 0);

  // Usage counts (design/usage-stats.md): none without being asked, and with
  // `?stats=debug` they are kept in the page instead of sent
  check('an ordinary run keeps no usage counts', await page.evaluate(() => window.__stats === undefined));
  const counting = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await counting.route('**goatcounter.com/**', (route) => { counted.push(route.request().url()); return route.abort(); });
  await counting.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['human', 'ai-easy', 'ai-easy', 'off'], gameMode: 'ffa', levelMode: 'blank' }));
    window.navigator.getGamepads = () => [];
  });
  await counting.goto(`${baseUrl}&stats=debug`);
  await counting.click('#localGameBtn');
  await counting.click('#startBtn');
  await counting.waitForFunction(() => window.__teratron?.view());
  await sleep(500);
  await counting.click('#backBtn');
  await counting.waitForSelector('#localGameBtn');
  const stats = await counting.evaluate(() => window.__stats ?? []);
  const expected = ['/', 'lang/en', 'game/local/ffa/1h-2b', 'device/desktop', 'input/keyboard', 'rounds/local/1', 'minutes/local/0'];
  check('with ?stats=debug a local game leaves its counts in the page', JSON.stringify(stats) === JSON.stringify(expected), JSON.stringify(stats));
  check('and no request went to the counter', counted.length === 0, counted.join(' '));

  if (shots) {
    const teams = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await playRound(teams, { slots: ['human', 'ai-easy', 'ai-easy', 'ai-easy'], gameMode: 'team', levelMode: 'blank' });
    await teams.screenshot({ path: `${shots}/replays-team.png` });
    const phone = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
    await phone.addInitScript(() => { localStorage.setItem('teratron-lang', 'es'); });
    await playRound(phone, { slots: ['ai-easy', 'ai-easy', 'ai-easy', 'human'], gameMode: 'ffa', levelMode: 'blank' }).catch(() => {});
    await phone.screenshot({ path: `${shots}/replays-phone.png` });
  }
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
