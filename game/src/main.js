// Main: the game loop, the match state machine, the human's controls and the
// penalty shootout. Wires config + input + audio + world + ai + render together.
import { PITCH, MATCH, PLAYER, BALL } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { makeWorld, resetKickoff, stepWorld, kickBall, pitchLeft, pitchRight, pitchTop, pitchBottom, goalTop, goalBottom } from './world.js';
import { aiTick, switchControl, startSlide, slideStealCheck } from './ai.js';
import { render, fitCanvas } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const audio = new SoundBank();
const world = makeWorld();
const params = new URLSearchParams(location.search);
const SPEED = Math.max(1, Math.min(20, Number(params.get('speed') || 1)));
const DEBUG = params.get('debug') === '1';
const SHOT = Number(params.get('shot') || 0);

let lastT = performance.now();
let elapsed = 0;
let shotReady = false;

function announce(text) { statusEl.textContent = text; }

function startMatch() {
  world.score.home = 0; world.score.away = 0;
  world.clock = MATCH.DURATION_S;
  world.shootout = null;
  world.shootoutWinner = null;
  resetKickoff(world, 'home');
  audio.whistle();
  announce('Kick off! Street Kings versus Purple Haze.');
}

function onGoal(scoringTeam) {
  world.score[scoringTeam]++;
  world.phase = 'goal';
  world.phaseT = 0;
  world.goalScorer = scoringTeam;
  world.goalZoom = 1;
  world.crowdExcite = 1;
  audio.whistle();
  audio.cheer(true);
  announce(`Goal! ${scoringTeam === 'home' ? 'Street Kings' : 'Purple Haze'} score. ${world.score.home} - ${world.score.away}.`);
}

function onSave(keeper) {
  audio.save();
  world.message = keeper.team === 'home' ? 'WHAT A SAVE by the Kings keeper!' : 'Purple Haze keeper denies it!';
  world.messageT = 1.6;
  world.crowdExcite = Math.max(world.crowdExcite, 0.6);
}

function onSteal(p) {
  audio.thud();
  world.message = p.team === 'home' ? 'Crunching slide tackle — ball loose!' : 'Purple Haze slide wins it back!';
  world.messageT = 1.2;
}

function humanControl(dt) {
  const p = world.controlled;
  if (!p) return;
  const mv = input.moveVector();
  const sprinting = input.sprint && p.stamina > 1 && (mv.x !== 0 || mv.y !== 0);
  const speed = p.slideT > 0 ? 0 : sprinting ? PLAYER.SPRINT : PLAYER.WALK;
  if (p.slideT <= 0) {
    p.vx += mv.x * PLAYER.ACCEL * dt;
    p.vy += mv.y * PLAYER.ACCEL * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > speed) { p.vx = (p.vx / sp) * speed; p.vy = (p.vy / sp) * speed; }
    if (mv.x === 0 && mv.y === 0) { p.vx *= Math.max(0, 1 - PLAYER.FRICTION * dt); p.vy *= Math.max(0, 1 - PLAYER.FRICTION * dt); }
  }
  if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.SPRINT_DRAIN * dt);
  else p.stamina = Math.min(PLAYER.STAMINA_MAX, p.stamina + PLAYER.STAMINA_REGEN * dt);

  // Slide tackle: S lunges toward where the player is running (or the ball).
  if (input.consumeSlide() && p.slideCd <= 0 && p.slideT <= 0) {
    const tx = mv.x !== 0 || mv.y !== 0 ? p.x + mv.x * 60 : world.ball.x;
    const ty = mv.x !== 0 || mv.y !== 0 ? p.y + mv.y * 60 : world.ball.y;
    startSlide(world, p, tx, ty, { onSlide: () => audio.thud() });
  }

  // A click with no ball is dropped, never queued: a stale click must not
  // fire a pass the moment the player later wins the ball.
  const click = input.consumeClick();
  if (!p.hasBall) return;
  if (click) {
    const m = toWorld(click.x, click.y);
    const mate = bestPassTarget(p, m);
    if (mate) {
      kickBall(world, p, mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25, BALL.PASS_SPEED, 0);
      audio.pass();
    } else {
      // No teammate that way: shoot at the mouse point instead.
      shootAt(p, m, 0.45);
    }
    return;
  }
  // Space: hold to charge a power shot, release to fire at the mouse (curl with A/D).
  if (input.spaceHeld) {
    world.powerCharge = Math.min(1, world.powerCharge + dt / 0.8);
  } else if (input.consumeSpaceRelease() && world.powerCharge > 0.03) {
    const m = toWorld(input.mouse.x, input.mouse.y);
    shootAt(p, m, world.powerCharge);
    world.powerCharge = 0;
  } else if (!input.spaceHeld) {
    world.powerCharge = 0;
  }
}

function bestPassTarget(p, mouse) {
  const dx = mouse.x - p.x, dy = mouse.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 10) return null;
  const nx = dx / d, ny = dy / d;
  let best = null, bestScore = 0.35;
  for (const q of world.players) {
    if (q === p || q.team !== p.team || q.isKeeper) continue;
    const qdx = q.x - p.x, qdy = q.y - p.y;
    const qd = Math.hypot(qdx, qdy);
    if (qd < 20 || qd > 560) continue;
    const align = (qdx * nx + qdy * ny) / qd;
    const score = align - qd / 1400;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

function shootAt(p, target, power) {
  // Aim at the mouse point, clamped to the attacking goal mouth when it is near it.
  const gx = pitchRight();
  let tx = target.x, ty = target.y;
  if (tx > gx - 140) { tx = gx; ty = Math.max(goalTop() + 16, Math.min(goalBottom() - 16, ty)); }
  const curl = input.curlDir * BALL.CURL * power;
  const speed = BALL.SHOT_SPEED + power * (BALL.POWER_SHOT_SPEED - BALL.SHOT_SPEED);
  kickBall(world, p, tx, ty, speed, curl);
  audio.kick(power);
  world.crowdExcite = Math.max(world.crowdExcite, 0.35);
}

function toWorld(cssX, cssY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (cssX / r.width) * 1280,
    y: (cssY / r.height) * 720,
  };
}

// ---- Penalty shootout -------------------------------------------------------
function startShootout() {
  world.phase = 'shootout';
  world.phaseT = 0;
  world.shootout = {
    home: 0, away: 0, homeTaken: 0, awayTaken: 0,
    turn: 'home', sub: 'aim', t: 0,
    prompt: 'Your kick — aim with the mouse, click to strike!',
    status: 'Best of 5. Sudden death if level.',
    kicker: null, keeper: null,
  };
  placeShootoutKick('home');
  announce('Full time, level. A penalty shootout decides it.');
}

function placeShootoutKick(turn) {
  const s = world.shootout;
  const spotX = turn === 'home' ? pitchRight() - 84 : pitchLeft() + 84;
  const cy = (goalTop() + goalBottom()) / 2;
  for (const p of world.players) {
    p.vx = 0; p.vy = 0; p.hasBall = false; p.slideT = 0;
    if (p.isKeeper) {
      p.x = turn === 'home' ? pitchRight() - 24 : pitchLeft() + 24;
      p.y = cy;
    } else if (p.team === turn) {
      p.x = spotX; p.y = cy;
    } else {
      p.x = turn === 'home' ? pitchLeft() + 200 : pitchRight() - 200;
      p.y = cy + (p.slot === 1 ? -140 : 140);
    }
  }
  const kicker = world.players.find((p) => p.team === turn && !p.isKeeper && p.slot === 1);
  const keeper = world.players.find((p) => p.isKeeper && p.team !== turn);
  kicker.hasBall = true;
  world.ball.x = spotX; world.ball.y = cy; world.ball.vx = 0; world.ball.vy = 0; world.ball.curl = 0;
  world.ball.lastTouch = kicker;
  world.controlled = turn === 'home' ? kicker : keeper;
  s.kicker = kicker; s.keeper = keeper; s.sub = 'aim'; s.t = 0;
  s.prompt = turn === 'home'
    ? 'Your kick — aim with the mouse, click to strike!'
    : 'You are the keeper — move with A / D along the line!';
}

function resolveShootoutKick(scored) {
  const s = world.shootout;
  if (s.turn === 'home') { s.homeTaken++; if (scored) s.home++; }
  else { s.awayTaken++; if (scored) s.away++; }
  s.status = scored
    ? (s.turn === 'home' ? 'GOAL! Kings convert.' : 'Purple Haze score their penalty.')
    : (s.turn === 'home' ? 'SAVED or WIDE — no goal.' : 'SAVED! The Kings keeper holds!');
  if (scored) audio.cheer(true); else audio.save();
  s.sub = 'resolve'; s.t = 0;
}

function shootoutDecided() {
  const s = world.shootout;
  const homeLeft = 5 - s.homeTaken, awayLeft = 5 - s.awayTaken;
  if (s.homeTaken >= 5 && s.awayTaken >= 5) {
    if (s.home !== s.away) return s.home > s.away ? 'home' : 'away';
    return null; // sudden death continues
  }
  if (s.home > s.away + awayLeft) return 'home';
  if (s.away > s.home + homeLeft) return 'away';
  if (s.homeTaken >= 5 && s.awayTaken >= 5) return null;
  return null;
}

function shootoutTick(dt) {
  const s = world.shootout;
  s.t += dt;
  if (s.sub === 'aim') {
    if (s.turn === 'home') {
      const click = input.consumeClick();
      if (click) {
        const m = toWorld(click.x, click.y);
        const gx = pitchRight();
        const ty = Math.max(goalTop() + 10, Math.min(goalBottom() - 10, m.y));
        kickBall(world, s.kicker, gx, ty, 820, (Math.random() - 0.5) * 60);
        audio.kick(0.8);
        s.sub = 'flight'; s.t = 0;
        // AI keeper dives at a corner with some error.
        const diveY = Math.random() < 0.72 ? ty + (Math.random() - 0.5) * 60 : (Math.random() < 0.5 ? goalTop() + 30 : goalBottom() - 30);
        s.keeperDiveY = diveY;
      }
    } else {
      // Player is the keeper: A/D slide along the line.
      const mv = input.moveVector();
      const k = s.keeper;
      k.y += mv.x * 0 + (input.keys.has('a') ? -260 : 0) * dt + (input.keys.has('d') ? 260 : 0) * dt;
      k.y = Math.max(goalTop() + 12, Math.min(goalBottom() - 12, k.y));
      if (s.t > 1.1) {
        // AI striker fires at a corner.
        const corner = Math.random() < 0.5 ? goalTop() + 22 : goalBottom() - 22;
        kickBall(world, s.kicker, pitchLeft(), corner, 800, (Math.random() - 0.5) * 60);
        audio.kick(0.8);
        s.sub = 'flight'; s.t = 0;
      }
    }
    return;
  }
  if (s.sub === 'flight') {
    // AI keeper dive toward its chosen spot.
    if (s.turn === 'home' && s.keeperDiveY !== undefined) {
      const k = s.keeper;
      const dy = s.keeperDiveY - k.y;
      k.y += Math.sign(dy) * Math.min(Math.abs(dy), 420 * dt);
    }
    // Ball crossing the line decides it; a smothered ball is a save.
    const b = world.ball;
    const goalX = s.turn === 'home' ? pitchRight() : pitchLeft();
    const crossed = s.turn === 'home' ? b.x > goalX + 2 : b.x < goalX - 2;
    const inMouth = b.y > goalTop() && b.y < goalBottom();
    const keeper = s.keeper;
    const smothered = Math.hypot(b.x - keeper.x, b.y - keeper.y) < PLAYER.RADIUS + BALL.RADIUS + 4;
    if (crossed && inMouth) { resolveShootoutKick(true); return; }
    if (smothered || b.speed < 60 || s.t > 1.6) { resolveShootoutKick(false); return; }
    return;
  }
  if (s.sub === 'resolve' && s.t > 1.3) {
    const winner = shootoutDecided();
    if (winner) {
      world.shootoutWinner = winner;
      world.phase = 'shootoutEnd';
      world.phaseT = 0;
      audio.whistle(true);
      announce(winner === 'home' ? 'Street Kings win the shootout!' : 'Purple Haze win the shootout.');
      return;
    }
    s.turn = s.turn === 'home' ? 'away' : 'home';
    placeShootoutKick(s.turn);
  }
}

// ---- Frame loop -------------------------------------------------------------
function tick(now) {
  const rawDt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const dt = rawDt * SPEED;
  elapsed += rawDt;

  // Decay effects every frame.
  world.goalZoom = Math.max(0, world.goalZoom - rawDt * 0.7);
  world.crowdExcite = Math.max(0, world.crowdExcite - rawDt * 0.25);
  if (world.messageT > 0) world.messageT -= rawDt;

  if (world.phase === 'menu') {
    if (input.mouse.clicked || input.consumeKey('Enter')) {
      input.mouse.clicked = false;
      startMatch();
    }
  } else if (world.phase === 'kickoff') {
    world.phaseT += dt;
    if (world.phaseT > MATCH.KICKOFF_PAUSE_S) { world.phase = 'play'; world.phaseT = 0; }
  } else if (world.phase === 'play') {
    world.clock -= dt;
    if (world.clock <= 0) {
      world.clock = 0;
      if (world.score.home === world.score.away) startShootout();
      else {
        world.phase = 'fulltime'; world.phaseT = 0;
        audio.whistle(true);
        announce(`Full time: Street Kings ${world.score.home}, Purple Haze ${world.score.away}.`);
      }
    } else {
      humanControl(dt);
      aiTick(world, dt, { onKick: (p, pw) => audio.kick(pw), onPass: () => audio.pass(), onSlide: () => audio.thud() });
      stepWorld(world, dt, { onGoal, onSave });
      slideStealCheck(world, { onSteal });
      switchControl(world);
    }
  } else if (world.phase === 'goal') {
    world.phaseT += dt;
    stepWorld(world, dt, {}); // ball settles in the net
    if (world.phaseT > MATCH.GOAL_PAUSE_S) {
      const conceder = world.goalScorer === 'home' ? 'away' : 'home';
      resetKickoff(world, conceder);
    }
  } else if (world.phase === 'shootout') {
    shootoutTick(dt);
    stepWorld(world, dt, { onSave: () => {} });
  } else if (world.phase === 'fulltime' || world.phase === 'shootoutEnd') {
    if (input.consumeKey('r')) startMatch();
  }

  render(canvas, world, elapsed);
  if (SHOT > 0 && !shotReady) {
    shotReady = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(tick);
}

function boot() {
  fitCanvas(canvas);
  window.addEventListener('resize', () => fitCanvas(canvas));
  if (SHOT >= 1 && SHOT <= 4) {
    applyShot(world, SHOT, audio);
  } else {
    resetKickoff(world, 'home');
    world.phase = 'menu';
  }
  window.__game = { world, input, audio, startMatch, startShootout };
  if (DEBUG) {
    window.__debug = {
      scoreGoal: (team) => { if (world.phase === 'play') onGoal(team); },
      setClock: (s) => { world.clock = s; },
      setScore: (h, a) => { world.score.home = h; world.score.away = a; },
      giveBall: () => { // put the ball at the controlled player's feet (playtest setup)
        const p = world.controlled;
        if (!p || world.phase !== 'play') return false;
        for (const q of world.players) q.hasBall = false;
        p.hasBall = true;
        world.ball.x = p.x; world.ball.y = p.y;
        world.ball.vx = 0; world.ball.vy = 0; world.ball.speed = 0;
        return true;
      },
      skipToFullTime: () => { world.clock = 0.01; },
      state: () => ({ phase: world.phase, score: { ...world.score }, clock: world.clock, shootout: world.shootout ? { ...world.shootout, kicker: undefined, keeper: undefined } : null }),
    };
  }
  requestAnimationFrame(tick);
}

boot();
