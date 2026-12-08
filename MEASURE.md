# MEASURE — Street Kings 3v3 (Variant B)

Bounty: Make the best soccer game (`best-soccer-game-20261207-1600`), $100, ends 2026-12-08 23:00 WIB.
Built: 2026-12-07 evening, in `~/workspace/make-fun-soccer-game/variant-b/`, independently of variant-a (never read).

## Playtest — `node dev/playtest.mjs` (headless Chromium, real input)

Scripted full match: menu → Enter to kick off → keyboard movement (301–503 px measured) →
mouse-click pass → Shift sprint → Space power shot → forced goal via the real goal path →
kickoff resumes → forced away goal → clock skipped to 0:00 → draw → penalty shootout →
winner decided → R restarts. Debug hooks used only to force goal/clock transitions
(`?debug=1`: `scoreGoal`, `setScore`, `setClock`, `giveBall`); movement, passing, shooting,
shootout kicks and restart are all real keyboard/mouse input.

Final three consecutive runs: **11/11 checks passed** each (earlier runs 7/11 → 10/11 → 8/11 →
9/11 exposed two real bugs, both fixed — see NOTES.md).

- Goals scored: yes — forced home goal (score +1, phase `goal`), forced away goal, plus real
  AI goals observed during open play (e.g. score reached 2-0 before the forced goal in one run).
- Clock reaches 0:00: yes; drawn 1-1 → shootout started (`phase=shootout`).
- Shootout: ran to a winner (`phase=shootoutEnd`, winner `away` in the last runs; `home` in an
  earlier run — both sides can win).
- R restart: yes, back to kickoff/play.
- Errors: **0 page errors, 0 console errors, 0 failed requests** in every run.
- Network: **0 requests outside localhost** (all refs local; `grep` for `http://|https://` in
  `game/` returns nothing).

## Mock-judge score vs the 5 official criteria (each /10)

| # | Criterion | Score | Why |
|---|-----------|-------|-----|
| 1 | Completeness in screenshots | 9 | Pitch + markings, two goals with nets, two readable teams, ball, scoreboard + clock in every shot, full-time screen proves the match ends. −1: ball is small in the kickoff shot. |
| 2 | Fun / depth | 8 | One-touch passing, AI pressing + shooting on sight, stamina sprint, slide tackles, power-shot meter with curl, keeper dives, penalty shootout. −2: small 3v3 scope, no set pieces. |
| 3 | Feel / polish | 8 | Goal zoom pulse, crowd wave + roar, WebAudio whistle/cheer/kick/save, ball motion trail, goal banner. −2: no music, simple flat shapes. |
| 4 | Look / originality | 8 | Original "Street Kings vs Purple Haze" street theme, yellow/black vs purple kits, mow stripes, crowd stands. −2: flat vector look, not flashy. |
| 5 | Structure | 9 | 8 focused modules named for their job (config/input/audio/world/ai/render/shots/main) + lean main.ts. −1: render.js is the big file. |
| | **Total** | **42/50 (84%)** | Target ≥33/50 met. |

## File inventory (bytes) + sha256

```
main.ts               3899  58918e8cb91efc42d19a9dbe67e1a6a07fef480c1e192cf4f6765aed2a01aa6d
game/index.html        855  5cc28a93b334589b499c6b9c91434fcc01e8778cd0fc6e9102e4090ce8c33705
game/src/config.js    2525  f43b69bc6df640568b8a729c65fa4295ddbf722a17f05466fde11a7306a2e81d
game/src/input.js     3295  9371eaf760c218c9659be37f007043ee349987847822b336322b9fefcd6a6a0f
game/src/audio.js     2884  ccdaf73336e8c5889cea9d31799d3fe93f6094ee60ee6861954e2092e35522dd
game/src/world.js     8206  370665c19101489f6de8077050df9e263b00fd04efd2f19b2af6dd3762246841
game/src/ai.js        7278  16f9e8e3d05727269859bf295db409ad501e63a1b19381bf6906b7a3791c5b3a
game/src/render.js   14721  6667657c56551b224b2c5b41750a8938bf2c19f250ee94927c3c9964e56cc936
game/src/shots.js     3477  48931797a11c831cc285f6c70040309495dcbed9a89e12cede4f6243b414be15
game/src/main.js     14149  dd467c89fca90b3a07bcf29fdf199fe39587ea0585fecfd30582d3a1b23394ca
screenshots/1-start.jpg  64149  8884b309af39b85f75c009a3fd0587031fea3659578ba2f4280f2a3ab078d58c
screenshots/2-play.jpg   62893  8576d7c501c11ce67fe56d220116e1a1f5a823fb465186c3b3e1f6a1a0096b36
screenshots/3-goal.jpg   61758  3e50e1f3ca3ed39c073fd83b351b93c68b24a70519579ad25234c4171679f6d4
screenshots/4-end.jpg    55002  3363af79a1a0ce97eef6a34a0bb4e94fab1f7a86ad7f82b661c0cc783d6ac557
```
Total source lines (game + main.ts): 1,556. `game/` total 57,453 bytes. All 4 screenshots
1280×720 JPEG, each ≤ 256 KiB (largest 64,149 bytes).

## Verification checklist

- [x] No network requests (all refs local / `data:`; grep clean; playtest asserts 0 external requests)
- [x] `vendor/makefun-game.ts` unchanged: sha256 `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`
      (identical to kit starter's copy)
- [x] Dossier build: `MAKEFUN_OUTPUT_DIR=out node main.ts` → `out/dossier.json` exists
      (385,476 bytes, sha256 `5d2606206bf2e4a1a46f43e9055a90a997148821db667834702c0dd1f49fe4b7`);
      two runs byte-identical (`c656e8da…` before final screenshot re-capture; rebuilt after).
- [x] LICENSE: MIT with `SPDX-License-Identifier: MIT`, copyright 2026 plucky-stork-87.
- [x] No GitHub repo created, no `makefun init/check/submit/fee/record` run, nothing submitted.
- [x] No safeguard / execution-risk notice tripped at any step.
- [x] Node v24.22.1; Playwright chromium (cached) used for screenshots + playtest.
