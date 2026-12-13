// End-to-end check of full screen and the screen wake lock (design/full-screen.md), in a
// headless Chrome with a recording stand-in for the Wake Lock API.
//
//   npm run test:e2e:screen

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

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['ai-easy', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank' }));
    window.__locks = { asked: 0, held: 0 };
    Object.defineProperty(window.navigator, 'wakeLock', { configurable: true, value: {
      request: async () => {
        window.__locks.asked++;
        window.__locks.held++;
        return { release: async () => { window.__locks.held--; } };
      },
    } });
  });
  const locks = () => page.evaluate(() => ({ ...window.__locks }));
  const picture = () => page.evaluate(() => {
    const r = document.querySelector('#gameCanvas canvas').getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), win: [window.innerWidth, window.innerHeight],
      full: document.fullscreenElement?.id ?? null, label: document.getElementById('fullscreenBtn')?.textContent.trim() };
  });

  await page.goto(`${baseUrl}?menubg=0`);
  await sleep(300);
  check('no lock on the menu', (await locks()).asked === 0, JSON.stringify(await locks()));
  await page.click('#localGameBtn');
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());
  await sleep(200);
  let l = await locks();
  check('the screen is kept on when the game starts', l.asked === 1 && l.held === 1, JSON.stringify(l));

  // The tab is hidden (the browser drops the lock) and comes back
  await page.evaluate(() => {
    const set = (state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new window.Event('visibilitychange'));
    };
    set('hidden');
    window.__locks.held = 0;
    set('visible');
  });
  await sleep(200);
  l = await locks();
  check('asked for again when the tab comes back', l.asked === 2 && l.held === 1, JSON.stringify(l));

  // --- Full screen ---
  const before = await picture();
  check('a FULL SCREEN button, the picture within its limits', before.label === '⛶ FULL SCREEN' && before.h <= before.win[1] * 0.85 + 5 && before.full === null, JSON.stringify(before));
  await page.click('#fullscreenBtn');
  await page.waitForFunction(() => document.fullscreenElement, null, { timeout: 5000 });
  await sleep(300);
  const full = await picture();
  check('the picture alone is in full screen', full.full === 'gameCanvas' && full.label === '⛶ EXIT FULL SCREEN', JSON.stringify(full));
  check('it fills the screen (4:3, centred)', (full.h === full.win[1] || full.w === full.win[0]) && full.h > before.h &&
    Math.abs(full.w / full.h - 4 / 3) < 0.01 && Math.abs(full.top - (full.win[1] - full.h) / 2) <= 1, JSON.stringify(full));
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.fullscreenElement);
  await sleep(300);
  const after = await picture();
  check('back to its size on leaving full screen', after.w === before.w && after.h === before.h && after.label === '⛶ FULL SCREEN', JSON.stringify(after));

  // The F key does the same, in and out; Shift+F (the FPS counter) and Ctrl+F do not
  await page.keyboard.press('Shift+KeyF');
  await page.keyboard.press('Control+KeyF');
  await sleep(300);
  const untouched = await page.evaluate(() => !document.fullscreenElement);
  await page.keyboard.press('Shift+KeyF');
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => document.fullscreenElement?.id === 'gameCanvas', null, { timeout: 5000 }).catch(() => {});
  const byKey = await page.evaluate(() => document.fullscreenElement?.id ?? null);
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 }).catch(() => {});
  check('the F key enters and leaves full screen, alone', untouched && byKey === 'gameCanvas' && await page.evaluate(() => !document.fullscreenElement), `${untouched} ${byKey}`);

  // Leaving the game from full screen
  await page.click('#fullscreenBtn');
  await page.waitForFunction(() => document.fullscreenElement);
  await page.evaluate(() => document.getElementById('backBtn').click());
  await page.waitForSelector('#localGameBtn');
  await sleep(300);
  l = await locks();
  check('back on the menu: no full screen, the lock released', await page.evaluate(() => !document.fullscreenElement) && l.held === 0 && l.asked === 2, JSON.stringify(l));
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
