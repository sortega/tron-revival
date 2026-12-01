// End-to-end check of changing level in one frame (design/architecture.md, "Levels"), in
// a headless Chrome: with the files of the second level held back, the picture of the
// round that ended stays until all of the new level is there, although its round has
// started.
//
//   npm run test:e2e:levels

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
const DELAY = { 'blueprint.png': 1200, 'blueprint-bg.png': 2200 };

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('teratron-local-setup', JSON.stringify({ slots: ['ai-easy', 'ai-easy', 'off', 'off'], gameMode: 'ffa', levelMode: 'blank,blueprint' }));
  });
  // The second level arrives late, and its background later still
  const served = [];
  await page.route('**/levels/blueprint*.png', async (route) => {
    const file = route.request().url().split('/').pop().split('?')[0];
    await sleep(DELAY[file] ?? 0);
    served.push(file);
    await route.continue();
  });
  await page.goto(baseUrl);
  await page.click('#localGameBtn');
  await page.click('#startBtn');
  await page.waitForFunction(() => window.__teratron?.view());

  /** The state that would be drawn, and a checksum of what is on the canvas. */
  const sample = () => page.evaluate(() => {
    const { round, match } = window.__teratron.view();
    const canvas = document.querySelector('#gameCanvas canvas');
    const data = canvas.getContext('2d').getImageData(0, 0, 750, 600).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum = (sum * 31 + data[i] + 3 * data[i + 1] + 7 * data[i + 2]) | 0;
    // The blueprint's background is blue all over; the blank level is black
    const p = (canvas.width * 300 + 375) * 4;
    return { level: match.currentLevelIndex, phase: round.phase, countdown: round.countdown, sum, mid: [data[p], data[p + 1], data[p + 2]], t: performance.now() };
  });

  const first = await sample();
  // The bots play the first round; as watchers we speed it up
  await page.keyboard.down('Space');
  let s = first;
  const seen = [];
  for (let i = 0; i < 4000 && s.level === first.level; i++) {
    await sleep(40);
    s = await sample();
  }
  await page.keyboard.up('Space');
  check('the level changes after the first round', s.level !== first.level, `level ${first.level} → ${s.level}`);
  const changedAt = s.t;
  for (let i = 0; i < 80; i++) {
    seen.push(s);
    await sleep(40);
    s = await sample();
  }
  seen.push(s);

  const held = seen.filter(x => x.t - changedAt < 1900);
  const pictures = new Set(held.map(x => x.sum));
  const countdowns = new Set(held.map(x => x.countdown.toFixed(1)));
  check('the round of the new level runs meanwhile', held.every(x => x.phase === 'countdown') && countdowns.size > 3, `${countdowns.size} countdown values`);
  check('the picture holds while the files of the level are on their way', pictures.size === 1, `${pictures.size} different pictures in ${held.length} samples`);
  const after = seen[seen.length - 1];
  check('then the level is drawn, with its background', after.sum !== held[0].sum && after.mid[2] > 30, `middle pixel rgb(${after.mid.join()})`);
  check('both files were waited for', served.includes('blueprint.png') && served.includes('blueprint-bg.png'), served.join());
  // No picture between the held one and one with the background in it
  const next = seen.find(x => x.sum !== held[0].sum);
  check('the first new picture already has the background', next && next.mid[2] > 30, next ? `rgb(${next.mid.join()}) after ${(next.t - changedAt).toFixed(0)} ms` : 'none');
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
