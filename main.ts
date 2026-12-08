// Street Kings 3v3 — entrypoint (Node 22, standard library only).
// Hands the game in: copies game/ and screenshots/ beside this file into
// /output (or MAKEFUN_OUTPUT_DIR) and writes /output/dossier.json with the
// vendored make.fun library's buildDossier.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(scanRefusals(out).map((l) => `  ${l}`).join('\n'));
  process.exitCode = 1;
}

// ---- refusal scan: every cap the dossier would refuse, one line each ----
// buildDossier stops at its first refusal; this walks the same trees and
// lists all of them so a local run shows the whole picture at once.
function scanRefusals(dir) {
  const found = [];
  const walk = (root, rel = '') => {
    let entries = 0;
    let bytes = 0;
    const stack = [rel];
    while (stack.length > 0) {
      const cur = stack.pop();
      let listing;
      try {
        listing = readdirSync(join(root, cur), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${cur === '' ? root : join(root, cur)} cannot be read`);
        continue;
      }
      for (const e of listing) {
        const path = cur === '' ? e.name : `${cur}/${e.name}`;
        entries++;
        if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: ${path} is over 1000 bytes`);
        const st = lstatSync(join(root, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) bytes += st.size;
        else found.push(`dossier: ${path} is a symbolic link or special file`);
      }
    }
    return { entries, bytes };
  };

  const game = walk(join(dir, 'game'));
  if (game.entries > 993) found.push(`dossier cap: game/ has ${game.entries} entries (max 993)`);
  if (game.bytes > 50331648) found.push(`dossier cap: game/ is ${game.bytes} bytes (max 50331648)`);
  if (!existsSync(join(dir, 'game', 'index.html'))) found.push('dossier: game/index.html is missing');

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name} has an invalid name`);
    }
  }
  if (found.length === 0) found.push('dossier: (no further refusal found by the scan)');
  return found;
}
