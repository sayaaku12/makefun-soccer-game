// Headless playtest: drives the real game in Chromium and asserts it plays.
// 1. Loads the menu, starts with Enter, moves/passes/shoots with real input.
// 2. Forces goals via the ?debug=1 hook to exercise goal -> kickoff.
// 3. Skips the clock to full time, checks the result screen, then (drawn)
//    runs the penalty shootout to a winner.
// Fails (exit 1) on any page/console/request error or failed assertion.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameRoot = join(here, '..', 'game');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };

const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const path = join(gameRoot, url === '/' ? 'index.html' : url);
  if (!path.startsWith(gameRoot) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
  res.end(readFileSync(path));
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
const requests = [];
page.on('request', (r) => requests.push(r.url()));

await page.goto(`http://localhost:${port}/?debug=1&speed=4`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game, null, { timeout: 10000 });

let st = await page.evaluate(() => window.__debug.state());
check('menu shows at boot', st.phase === 'menu', `phase=${st.phase}`);

// Start the match with Enter, then drive with real keys.
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
st = await page.evaluate(() => window.__debug.state());
check('match starts (kickoff/play)', st.phase === 'kickoff' || st.phase === 'play', `phase=${st.phase}`);

// Move the controlled player with a real key hold; measure it before control can switch.
const before = await page.evaluate(() => {
  const p = window.__game.world.controlled;
  return { x: p.x, y: p.y };
});
await page.keyboard.down('d');
await page.waitForTimeout(700);
await page.keyboard.up('d');
const after = await page.evaluate(() => {
  const p = window.__game.world.controlled;
  return { x: p.x, y: p.y };
});
check('player moves with keyboard', Math.hypot(after.x - before.x, after.y - before.y) > 30,
  `moved ${Math.round(Math.hypot(after.x - before.x, after.y - before.y))}px`);
await page.mouse.click(700, 360);

// Charge and release a power shot with Space (ball given to the controlled player first).
await page.waitForFunction(() => window.__debug.state().phase === 'play', null, { timeout: 8000 });
await page.evaluate(() => window.__debug.giveBall());
await page.keyboard.down(' ');
await page.waitForTimeout(600);
await page.keyboard.up(' ');
await page.waitForTimeout(400);
const shotFired = await page.evaluate(() => window.__game.world.ball.speed > 50 || window.__game.world.ball.vx !== 0);
check('power shot fires on Space release', shotFired);

// Force a home goal through the real goal path, watch kickoff resume.
// Wait until the match is actually in open play first (a real goal may be
// celebrating when this step runs).
await page.waitForFunction(() => window.__debug.state().phase === 'play', null, { timeout: 8000 });
const beforeGoal = await page.evaluate(() => window.__debug.state().score.home);
await page.evaluate(() => window.__debug.scoreGoal('home'));
await page.waitForTimeout(300);
st = await page.evaluate(() => window.__debug.state());
check('goal shows (phase=goal, score +1)', st.phase === 'goal' && st.score.home === beforeGoal + 1, JSON.stringify(st.score));
await page.waitForTimeout(3500);
st = await page.evaluate(() => window.__debug.state());
check('kickoff resumes after goal', st.phase === 'kickoff' || st.phase === 'play', `phase=${st.phase}`);

// Force an away goal so the match is drawn, level the score, then run the clock out.
await page.waitForFunction(() => window.__debug.state().phase === 'play', null, { timeout: 8000 });
await page.evaluate(() => window.__debug.scoreGoal('away'));
await page.waitForTimeout(3500);
await page.evaluate(() => window.__debug.setScore(1, 1));
await page.evaluate(() => window.__debug.skipToFullTime());
await page.waitForTimeout(1500);
st = await page.evaluate(() => window.__debug.state());
check('drawn at full time -> shootout', st.phase === 'shootout', `phase=${st.phase} score=${JSON.stringify(st.score)}`);

// Play the shootout: click to shoot for home, then hold keys as keeper.
// Loop generously: each kick passes through aim/flight/resolve sub-states,
// and a slow iteration must not burn the whole budget on one kick.
let winner = null;
for (let i = 0; i < 40 && !winner; i++) {
  st = await page.evaluate(() => window.__debug.state());
  if (st.phase === 'shootoutEnd') { winner = st.shootout?.winner ?? await page.evaluate(() => window.__game.world.shootoutWinner); break; }
  if (st.phase !== 'shootout') break;
  const turn = st.shootout.turn;
  const sub = st.shootout.sub;
  if (turn === 'home' && sub === 'aim') {
    await page.mouse.click(1100, 300 + (i % 3) * 60);
    await page.waitForTimeout(2200);
  } else if (turn === 'away' && sub === 'aim') {
    await page.keyboard.down(i % 2 === 0 ? 'a' : 'd');
    await page.waitForTimeout(1400);
    await page.keyboard.up(i % 2 === 0 ? 'a' : 'd');
    await page.waitForTimeout(1600);
  } else {
    await page.waitForTimeout(400);
  }
}
st = await page.evaluate(() => window.__debug.state());
winner = await page.evaluate(() => window.__game.world.shootoutWinner);
check('shootout reaches a winner', st.phase === 'shootoutEnd' && !!winner, `phase=${st.phase} winner=${winner}`);

// Restart with R.
await page.keyboard.press('r');
await page.waitForTimeout(800);
st = await page.evaluate(() => window.__debug.state());
check('R restarts the match', st.phase === 'kickoff' || st.phase === 'play', `phase=${st.phase}`);

check('no page/console/request errors', errors.length === 0, errors.join(' | '));
const external = requests.filter((u) => !u.startsWith(`http://localhost:${port}`));
check('no network requests outside localhost', external.length === 0, external.join(', '));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length > 0) process.exitCode = 1;
