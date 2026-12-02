// End-to-end check of the game behind the main menu (design/screen-layout.md), in a
// headless Chrome: it covers the window at every size, it moves, the menu stays readable
// and usable, and it is there on the main menu only.
//
//   npm run test:e2e:menu
//   E2E_SHOTS=/some/dir npm run test:e2e:menu    (also saves screenshots)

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

/** Where the background canvas is, how see-through, and a checksum of its arena. */
const background = (page) => page.evaluate(() => {
  const root = document.querySelector('.menu-background');
  const canvas = root?.querySelector('canvas');
  if (!root || !canvas) return null;
  const r = canvas.getBoundingClientRect();
  const data = canvas.getContext('2d').getImageData(0, 0, 750, 600).data;
  let sum = 0;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum = (sum * 31 + data[i] + 3 * data[i + 1] + 7 * data[i + 2]) | 0;
    if (data[i] + data[i + 1] + data[i + 2] > 60) lit++;
  }
  // The arena is the left 750 of the canvas's 800 pixels
  const arenaRight = r.left + r.width * 750 / 800;
  return {
    covers: r.left <= 0.5 && r.top <= 0.5 && arenaRight >= window.innerWidth - 0.5 && r.bottom >= window.innerHeight - 0.5,
    centred: Math.abs((r.left + arenaRight) / 2 - window.innerWidth / 2) < 1 && Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2) < 1,
    opacity: Number(window.getComputedStyle(root).opacity),
    clicks: window.getComputedStyle(root).pointerEvents,
    hidden: root.getAttribute('aria-hidden'),
    sum, lit,
  };
});

try {
  const sizes = [['desktop', { width: 1280, height: 800 }, false], ['phone upright', { width: 390, height: 844 }, true], ['phone on its side', { width: 844, height: 390 }, true]];
  for (const [name, viewport, touch] of sizes) {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(baseUrl);
    await page.waitForSelector('.menu-background-on', { timeout: 15000 });
    await sleep(6500);   // Bots ready up, the countdown, a couple of seconds of driving
    const a = await background(page);
    await sleep(700);
    const b = await background(page);
    check(`${name}: the arena covers the window, centred`, a.covers && a.centred, JSON.stringify({ covers: a.covers, centred: a.centred }));
    check(`${name}: a game is going on`, a.lit > 5000 && a.sum !== b.sum, `${a.lit} lit pixels`);
    check(`${name}: dimmed, out of the way of clicks and of screen readers`, a.opacity > 0.3 && a.opacity < 0.6 && a.clicks === 'none' && a.hidden === 'true', `opacity ${a.opacity}`);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth &&
      [...document.querySelectorAll('.menu-title, #localGameBtn, #networkGameBtn')].every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight;
      }));
    check(`${name}: the menu still fits`, fits);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/menu-${name.replace(/ /g, '-')}.png` });

    // --- How to play (design/how-to-play.md) ---
    await (touch ? page.tap('.howto-open') : page.click('.howto-open'));
    await page.waitForSelector('.howto-panel');
    await page.waitForFunction(() => [...document.querySelectorAll('.howto-icon[data-sprite]')].every(el => el.style.backgroundImage), null, { timeout: 10000 });
    const card = await page.evaluate(() => {
      const panel = document.querySelector('.howto-panel').getBoundingClientRect();
      const body = document.querySelector('.howto-body');
      return {
        items: document.querySelectorAll('.howto-items .howto-item').length,
        mysteries: [...document.querySelectorAll('.howto-item-name')].filter(el => /mystery/i.test(el.textContent)).length,
        portal: document.querySelector('.howto-portal .howto-icon[data-sprite="portal_01"]')?.getBoundingClientRect().width,
        icons: [...document.querySelectorAll('.howto-icon[data-sprite]')].filter(el => el.getBoundingClientRect().width === 40).length,
        inside: panel.left >= 0 && panel.right <= window.innerWidth && panel.top >= 0 && panel.bottom <= window.innerHeight,
        noSideScroll: body.scrollWidth <= body.clientWidth && document.documentElement.scrollWidth <= window.innerWidth,
        scrolls: body.scrollHeight > body.clientHeight,
        closeInView: document.getElementById('howtoClose').getBoundingClientRect().top >= 0,
        menuStillThere: !!document.getElementById('localGameBtn'),
      };
    });
    check(`${name}: HOW TO PLAY opens a card with every item and its icon, over the menu`,
      card.items === 16 && card.icons === 17 && card.menuStillThere, JSON.stringify(card));
    check(`${name}: the mystery is told once, with Swap, and the portal is drawn`, card.mysteries === 1 && card.portal === 40, JSON.stringify(card));
    check(`${name}: the card fits the window and scrolls inside itself`, card.inside && card.noSideScroll && card.closeInView && (card.scrolls || viewport.height > 780), JSON.stringify(card));
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/howto-${name.replace(/ /g, '-')}.png` });
    if (touch) await page.tap('#howtoClose'); else await page.keyboard.press('Escape');
    check(`${name}: ${touch ? '✕' : 'Escape'} closes it`, (await page.locator('.howto-overlay').count()) === 0);

    // --- Languages (design/i18n.md): the menu and the card in Spanish, within the screen ---
    await page.selectOption('#langSelect', 'es');
    await page.waitForFunction(() => document.documentElement.lang === 'es');
    const spanish = await page.evaluate(() => ({
      local: document.getElementById('localGameBtn').textContent.trim(),
      options: [...document.getElementById('langSelect').options].map(o => o.textContent.trim()).join(),
      chosen: document.getElementById('langSelect').value,
      stored: localStorage.getItem('teratron-lang'),
      fits: document.documentElement.scrollWidth <= window.innerWidth &&
        [...document.querySelectorAll('.menu-title, #localGameBtn, #networkGameBtn, #langSelect')].every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight;
        }),
    }));
    check(`${name}: the language menu turns the main menu to Spanish, and it still fits`,
      spanish.local === 'JUGAR EN LOCAL' && spanish.options === '🇺🇸 English,🇪🇸 Español' && spanish.chosen === 'es' && spanish.stored === 'es' && spanish.fits, JSON.stringify(spanish));
    await (touch ? page.tap('.howto-open') : page.click('.howto-open'));
    await page.waitForSelector('.howto-panel');
    const carta = await page.evaluate(() => {
      const body = document.querySelector('.howto-body');
      return { title: document.getElementById('howtoTitle').textContent, shield: body.textContent.includes('Escudo'),
        noSideScroll: body.scrollWidth <= body.clientWidth };
    });
    check(`${name}: the card is in Spanish too`, carta.title === 'CÓMO SE JUEGA' && carta.shield && carta.noSideScroll, JSON.stringify(carta));
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/es-howto-${name.replace(/ /g, '-')}.png` });
    if (touch) await page.tap('#howtoClose'); else await page.keyboard.press('Escape');
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/es-menu-${name.replace(/ /g, '-')}.png` });
    await page.reload();
    await page.waitForSelector('#localGameBtn');
    check(`${name}: the choice survives a reload`, (await page.textContent('#localGameBtn')).trim() === 'JUGAR EN LOCAL');
    await page.selectOption('#langSelect', 'en');
    check(`${name}: and back to English`, (await page.textContent('#localGameBtn')).trim() === 'LOCAL GAME' &&
      await page.evaluate(() => document.documentElement.lang === 'en' && localStorage.getItem('teratron-lang') === 'en'));

    if (name === 'desktop') {
      await page.click('#networkGameBtn');
      check('the submenu opens over it', await page.isVisible('#createRoomBtn'));
      await page.click('#localGameBtn');
      await page.waitForSelector('#startBtn');
      check('gone on the local set-up', (await background(page)) === null);
      await page.click('.howto-open');
      await page.waitForSelector('.howto-panel');
      await page.mouse.click(5, 5);   // Outside the card
      check('the local set-up has the card too, and a click outside closes it',
        (await page.locator('.howto-overlay').count()) === 0 && await page.isVisible('#startBtn'));
      await page.click('#backBtn');
      await page.waitForSelector('.menu-background-on', { timeout: 15000 });
      check('back with the main menu', (await background(page)) !== null);
      const one = await page.evaluate(() => document.querySelectorAll('.menu-background').length);
      check('only one of it', one === 1, String(one));
    }
    await context.close();
  }

  // Not for those who asked for less motion, nor with ?menubg=0
  const calm = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await calm.goto(baseUrl);
  await calm.waitForSelector('#localGameBtn');
  await sleep(500);
  check('no game behind the menu with reduced motion', (await background(calm)) === null);
  const off = await browser.newPage();
  await off.goto(`${baseUrl}?menubg=0`);
  await off.waitForSelector('#localGameBtn');
  await sleep(500);
  check('nor with ?menubg=0', (await background(off)) === null);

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
