// Capture the 4 staged screenshots from shots.json into screenshots/.
// Serves game/ on a scratch port, loads each ?shot= URL in headless Chromium,
// waits for window.__shotReady, and saves a 1280x720 JPEG (quality 85).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const gameRoot = join(root, 'game');
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots;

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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

mkdirSync(join(root, 'screenshots'), { recursive: true });
for (const shot of shots) {
  const url = `http://localhost:${port}/?shot=${shot.url.split('shot=')[1]}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 10000 });
  await page.waitForTimeout(400);
  const out = join(root, 'screenshots', shot.file);
  await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
  const size = statSync(out).size;
  console.log(`${shot.file}: ${size} bytes ${size <= 262144 ? 'OK' : 'OVER 256 KiB!'}`);
}
await browser.close();
server.close();
if (errors.length > 0) {
  console.error('ERRORS during capture:');
  for (const e of errors) console.error('  ' + e);
  process.exitCode = 1;
} else {
  console.log('No page/console/request errors.');
}
