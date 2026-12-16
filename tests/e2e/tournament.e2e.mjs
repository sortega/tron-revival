// End-to-end check of a tournament (design/tournaments.md) with five real (headless)
// Chromes talking through the public signaling relays: tables of 3 and 2, two stages of
// a few seconds, a guest that reloads and a table host that leaves; then one person with
// two bots.
//
//   npm run test:e2e:tournament [-- <directory for screenshots>]
//
// Requires Google Chrome and internet access.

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
const STAGE_SECONDS = 20;

const server = await createServer({ server: { port: 0, strictPort: false, https: false, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const baseUrl = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function newPlayer(name) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.addInitScript((nickname) => {
    localStorage.setItem('teratron-nickname', nickname);
    // A real gamepad plugged into this computer would play for everybody
    window.navigator.getGamepads = () => [];
  }, name);
  return page;
}

const info = (page) => page.evaluate(() => window.__teratronTournament?.() ?? null);
const phase = (page) => page.evaluate(() => (document.getElementById('gameCanvas') ? window.__teratron?.view()?.round.phase ?? 'game' : 'room'));
const standings = (page) => page.evaluate(() => [...document.querySelectorAll('#standingsTable tbody tr')]
  .map(tr => `${tr.dataset.pid.slice(0, 6)}:${[...tr.children].map(td => td.textContent.trim()).filter((_, i) => i !== 1).join('/')}`).join(' '));

// Everybody plays badly on purpose so that rounds are short: all but the first of each
// table turn left for ever (into their own trail); everybody says "ready" all the time
let driving = true;
async function drive(pages, turners) {
  while (driving) {
    for (const page of pages) {
      if (page.isClosed()) continue;
      try {
        const where = await phase(page);
        if (where === 'room') continue;
        if (turners.has(page)) await page.keyboard.down('ArrowLeft');
        if (where === 'waiting_ready') await page.keyboard.press('Space', { delay: 60 });
      } catch { /* The page is reloading or gone */ }
    }
    await sleep(150);
  }
}

try {
  const names = ['Ana', 'Blas', 'Carla', 'Dani', 'Eva'];
  const host = await newPlayer(names[0]);
  await host.goto(`${baseUrl}?stageSeconds=${STAGE_SECONDS}`);
  await host.click('#networkGameBtn');
  await host.click('#createRoomBtn');
  await host.waitForSelector('#startGameBtn', { timeout: 30000 });
  const code = (await host.textContent('#roomCode')).trim();

  await host.click('#tournamentBtn');
  await host.waitForSelector('#stageStartBtn', { timeout: 10000 });
  check('the organiser turns the room into a tournament', (await host.textContent('#stageLength option:checked')).includes(`${STAGE_SECONDS} s`),
    await host.textContent('#stageLength option:checked'));

  const guests = [];
  for (const name of names.slice(1)) {
    const page = await newPlayer(name);
    await page.goto(`${baseUrl}?room=${code}`);
    guests.push(page);
  }
  const pages = [host, ...guests];
  await host.waitForFunction(() => document.querySelectorAll('#playersPanel [data-pid]').length === 5, null, { timeout: 90000 });
  check('five people are in, more than a room seats', true, (await host.textContent('#playersPanel h3')).trim());
  for (const page of guests) await page.waitForSelector('#playersPanel [data-pid]', { timeout: 30000 });
  // Names are typed in the list until the first stage starts
  await guests[0].fill('#tourMyName', 'Blasillo');
  await guests[0].press('#tourMyName', 'Enter');
  await host.waitForFunction(() => document.getElementById('playersPanel').textContent.includes('Blasillo'), null, { timeout: 15000 })
    .then(() => check('a participant renames themself in the list', true), () => check('a participant renames themself in the list', false));
  check('a guest sees the tournament and waits for the organiser',
    (await guests[0].locator('#stageStartBtn').count()) === 0 && (await guests[0].locator('#playersPanel [data-pid]').count()) === 5);
  if (shots) await host.screenshot({ path: `${shots}/tournament-setup.png` });

  // --- First stage ---
  await host.click('#stageStartBtn');
  for (const page of pages) await page.waitForSelector('#gameCanvas', { timeout: 30000 });
  const first = (await info(host)).tournament;
  check('the first stage has tables of 3 and 2', first.status === 'playing' && first.stage === 1 &&
    first.tables.map(t => t.seats.length).join('+') === '3+2', first.tables.map(t => t.seats.length).join('+'));
  const ids = await Promise.all(pages.map(async page => (await info(page)).self));
  const pageOf = (userId) => pages[ids.indexOf(userId)];
  const seats = await Promise.all(pages.map(async page => (await info(page)).seat));
  check('everybody is at their table, one of each table simulating it',
    seats.every(Boolean) && seats.filter(s => s.host).length === 2, JSON.stringify(seats.map(s => s && [s.index, s.host])));
  check('the game screen shows the time left', /⏱ 0:\d\d/.test(await host.textContent('#stageClock')), await host.textContent('#stageClock'));

  // The first seat of each table goes straight; the others turn into their own trail
  const turners = new Set(first.tables.flatMap(t => t.seats.slice(1)).map(pageOf));
  const driver = drive(pages, turners);

  await host.waitForFunction(() => window.__teratronTournament().tournament.tables.some(t => t.rounds.length > 0), null, { timeout: 60000 });
  check('rounds are reported while the stage is played', true, JSON.stringify((await info(host)).tournament.tables.map(t => t.rounds)));
  if (shots) await host.screenshot({ path: `${shots}/tournament-table.png` });

  await host.waitForFunction(() => window.__teratronTournament().tournament.status === 'standings', null, { timeout: (STAGE_SECONDS + 60) * 1000 });
  for (const page of pages) await page.waitForSelector('#standingsTable', { timeout: 20000 });
  const after = (await info(host)).tournament;
  check('when the time is up the tables stop and the stage ends', after.tables.every(t => t.done && t.rounds.length >= 1),
    JSON.stringify(after.tables.map(t => t.rounds.length)));
  await sleep(1500);
  const tables = await Promise.all(pages.map(standings));
  check('everybody sees the same standings', tables.every(text => text === tables[0]) && tables[0].split(' ').length === 5, tables[0]);
  const rows = Object.entries(after.players).map(([pid, p]) => ({ pid, ...p })).sort((a, b) => (b.mu - 3 * b.sigma) - (a.mu - 3 * a.sigma));
  check('those who went straight are ahead of those who turned into their trail',
    rows.slice(0, 2).every(r => first.tables.some(t => t.seats[0] === r.pid)) && rows.every(r => r.rounds >= 1),
    rows.map(r => `${r.name} ${Math.round((r.mu - 3 * r.sigma) * 10)} (${r.rounds}r ${r.wins}w ${r.mr}mr)`).join(', '));
  check('names cannot be changed any more', (await guests[0].locator('#tourMyName').count()) === 0 &&
    await guests[0].isDisabled('#nicknameInput') && rows.some(r => r.name === 'Blasillo'));
  if (shots) await host.screenshot({ path: `${shots}/tournament-standings.png` });
  if (shots) await guests[0].screenshot({ path: `${shots}/tournament-standings-guest.png` });

  // --- Second stage: by level; a guest reloads, a table host leaves ---
  await host.click('#stageStartBtn');
  for (const page of pages) await page.waitForSelector('#gameCanvas', { timeout: 30000 });
  const second = (await info(host)).tournament;
  check('the second stage seats the two leaders together', second.stage === 2 &&
    rows.slice(0, 2).every(r => second.tables[0].seats.includes(r.pid)), JSON.stringify(second.tables.map(t => t.seats.map(s => s.slice(0, 6)))));

  const organiserTable = second.tables.findIndex(t => t.seats.includes(ids[0]));
  const other = second.tables[1 - organiserTable];
  // Somebody who is not simulating a table reloads, and is back at it
  const reloaderId = second.tables.flatMap(t => t.seats).find(id => id !== ids[0] && !second.tables.some(t => t.hostId === id));
  const reloader = pageOf(reloaderId);
  await sleep(3000);
  await reloader.reload();
  await reloader.waitForFunction(() => !!document.getElementById('gameCanvas') && !!window.__teratron?.view(), null, { timeout: 40000 })
    .then(() => check('a player who reloads is back at their table', true), () => check('a player who reloads is back at their table', false));

  // The host of the table the organiser is not at closes the tab
  const leaver = other.hostId !== ids[0] ? pageOf(other.hostId) : null;
  if (leaver && leaver !== reloader) {
    await leaver.close();
    await host.waitForFunction((index) => window.__teratronTournament().tournament.tables[index]?.done === true ||
      window.__teratronTournament().tournament.status !== 'playing', 1 - organiserTable, { timeout: 40000 })
      .then(() => check('a table whose host leaves is closed', true), () => check('a table whose host leaves is closed', false));
  }
  await host.waitForFunction(() => window.__teratronTournament().tournament.status === 'standings', null, { timeout: (STAGE_SECONDS + 60) * 1000 });
  const end = (await info(host)).tournament;
  check('the second stage ends too, and the ratings carry on', end.stage === 2 &&
    Object.values(end.players).some(p => p.rounds > (after.players[Object.keys(end.players).find(k => end.players[k] === p)]?.rounds ?? 0)),
    Object.values(end.players).map(p => `${p.name} ${p.rounds}r${p.hostFails ? ' failed' : ''}`).join(', '));
  if (leaver && leaver !== reloader) check('the host who left is marked', end.players[other.hostId]?.hostFails === 1);

  await host.waitForSelector('#tournamentEndBtn', { timeout: 20000 });
  await host.click('#tournamentEndBtn');
  await host.waitForFunction(() => document.getElementById('standingsTitle')?.textContent.includes('Final'), null, { timeout: 10000 });
  check('the organiser ends the tournament: final standings', true, (await host.textContent('#standingsTitle')).trim());
  if (shots) await host.screenshot({ path: `${shots}/tournament-final.png` });

  // A new tournament in the same room: its first stage has the number of the old one's
  // first, and nobody may take it for a stage they have already played and left
  const still = pages.filter(page => !page.isClosed());
  await host.click('#stageStartBtn');
  let entered = 0;
  for (const page of still) {
    await page.waitForSelector('#gameCanvas', { timeout: 30000 }).then(() => { entered++; }, () => {});
  }
  const renewed = (await info(host)).tournament;
  check('a new tournament starts, and everybody sits at a table again', entered === still.length && renewed.stage === 1 &&
    renewed.status === 'playing' && renewed.tables.every(t => t.rounds.length === 0 && !t.done) &&
    Object.values(renewed.players).every(p => p.rounds === 0), `${entered}/${still.length} at a table, stage ${renewed.stage}`);

  driving = false;
  await driver;
  for (const page of pages) if (!page.isClosed()) await page.context().close();

  // --- One person and two bots ---
  const solo = await newPlayer('Solo');
  await solo.goto(`${baseUrl}?stageSeconds=12`);
  await solo.click('#networkGameBtn');
  await solo.click('#createRoomBtn');
  await solo.waitForSelector('#startGameBtn', { timeout: 30000 });
  await solo.click('#tournamentBtn');
  await solo.waitForSelector('#stageStartBtn');
  check('one person cannot start a tournament alone', await solo.isDisabled('#stageStartBtn'));
  await solo.click('#addTourBotBtn');
  await solo.click('#addTourBotBtn');
  await solo.waitForFunction(() => document.querySelectorAll('#playersPanel [data-pid^="ai:"]').length === 2);
  await solo.selectOption('.tour-bot-level[data-bot="2"]', 'hard');
  if (shots) await solo.screenshot({ path: `${shots}/tournament-bots.png` });
  check('with bots they can', !(await solo.isDisabled('#stageStartBtn')));
  await solo.click('#stageStartBtn');
  await solo.waitForSelector('#gameCanvas', { timeout: 30000 });
  driving = true;
  const soloDriver = drive([solo], new Set());
  await solo.waitForFunction(() => window.__teratronTournament().tournament.status === 'standings', null, { timeout: 90000 });
  driving = false;
  await soloDriver;
  await solo.waitForSelector('#standingsTable', { timeout: 20000 });
  const bots = (await info(solo)).tournament;
  check('the bots play at the table and are in the standings', bots.tables.length === 1 && bots.tables[0].seats.length === 3 &&
    bots.tables[0].rounds.length >= 1 && Object.values(bots.players).filter(p => p.bot && p.rounds >= 1).length === 2,
    Object.values(bots.players).map(p => `${p.name}${p.bot ? ` (${p.bot})` : ''} ${p.rounds}r ${p.wins}w`).join(', '));
  if (shots) await solo.screenshot({ path: `${shots}/tournament-bots-standings.png` });

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  driving = false;
  check('completed without exceptions', false, String(err).split('\n')[0]);
  if (errors.length) console.log('page errors:', errors.slice(0, 5));
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${steps.filter(s => s.ok).length}/${steps.length} checks passed`);
process.exit(failed ? 1 : 0);
