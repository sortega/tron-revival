// End-to-end check of the white flash of two bombs colliding (design/projectiles.md), in
// a headless Chrome: the arena goes completely white, then fades back; the side panel
// stays as it is.
//
//   npm run test:e2e:flash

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
// On the page's thread, with the session at hand, to set the blast off from here
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}?perf=1&worker=0`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['human', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank' }));
  });
  await page.goto(baseUrl);
  await page.click('#localGameBtn');
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());
  await page.keyboard.press('Space', { delay: 100 });
  await page.waitForFunction(() => window.__teratron.view().round.phase === 'playing', null, { timeout: 15000 });

  /** Pixels of the canvas: arena corners and middle of an edge, and the side panel. */
  const look = () => page.evaluate(() => {
    const canvas = document.querySelector('#gameCanvas canvas');
    const ctx = canvas.getContext('2d');
    const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
    const view = window.__teratron.view();
    return {
      arena: [at(3, 3), at(746, 3), at(3, 596), at(746, 596), at(375, 3)],
      panel: [at(760, 300), at(canvas.width - 10, 10), at(canvas.width - 40, 590)],
      flash: window.__teratron.session.game.serialize().whiteFlashFrames ?? 0,
      phase: view.round.phase,
    };
  });
  const white = (p) => p[0] === 255 && p[1] === 255 && p[2] === 255;
  const show = (l) => l.arena.map(p => p.join()).join(' · ');

  const before = await look();
  check('no flash before', before.flash === 0 && before.arena.every(p => !white(p)), show(before));

  // Two bombs meet, away from the players
  await page.evaluate(() => {
    const game = window.__teratron.session.game;
    const far = [[375, 300], [150, 150], [600, 450], [150, 450], [600, 150]].find(([x, y]) =>
      game.players.every(p => Math.hypot(p.getScreenX() - x, p.getScreenY() - y) > 160));
    game.megaBombImpact(...(far ?? [375, 300]));
  });
  await sleep(150);
  const solid = await look();
  check('the whole arena is white right after', solid.arena.every(white), show(solid));
  check('the side panel is not', solid.panel.every((p, i) => p.join() === before.panel[i].join()),
    solid.panel.map(p => p.join()).join(' · '));

  await sleep(2200);
  const fading = await look();
  const grey = (p) => p[0] > 40 && p[0] < 230;
  check('then it fades: the arena shows through', fading.flash > 0 && fading.arena.filter(grey).length >= 3, `${fading.flash} ticks left, ${show(fading)}`);

  await sleep(2600);
  const after = await look();
  check('and is gone after 4.4 s', after.flash === 0 && after.arena.filter(p => p[0] < 40).length >= 3, show(after));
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
