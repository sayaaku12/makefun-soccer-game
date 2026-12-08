// World: the pitch, the ball, the players and every rule that moves them.
// Pure simulation — no drawing, no input. The sim ticks at a fixed dt.
import { PITCH, MATCH, PLAYER, BALL, TEAMS } from './config.js';

export function makePlayer(team, slot, isKeeper) {
  const spots = PLAYER.KICKOFF_SPOTS;
  const base = isKeeper
    ? { x: team === 'home' ? PITCH.MARGIN + 26 : PITCH.W + PITCH.MARGIN - 26, y: PITCH.H / 2 + PITCH.MARGIN }
    : { x: team === 'home' ? spots[slot].x + PITCH.MARGIN : PITCH.W + 2 * PITCH.MARGIN - spots[slot].x, y: spots[slot].y + PITCH.MARGIN };
  return {
    team, slot, isKeeper,
    x: base.x, y: base.y, vx: 0, vy: 0,
    homeX: base.x, homeY: base.y,
    stamina: PLAYER.STAMINA_MAX,
    slideT: 0, slideCd: 0, slideX: 0, slideY: 0,
    hasBall: false, kickCd: 0, facing: team === 'home' ? 0 : Math.PI,
    speed: 0,
  };
}

export function makeWorld() {
  const players = [];
  for (const team of ['home', 'away']) {
    players.push(makePlayer(team, 0, true));
    players.push(makePlayer(team, 1, false));
    players.push(makePlayer(team, 2, false));
  }
  return {
    players,
    ball: { x: PITCH.W / 2 + PITCH.MARGIN, y: PITCH.H / 2 + PITCH.MARGIN, vx: 0, vy: 0, curl: 0, lastTouch: null, speed: 0 },
    score: { home: 0, away: 0 },
    clock: MATCH.DURATION_S,
    phase: 'menu',           // menu | kickoff | play | goal | fulltime | shootout | shootoutEnd
    phaseT: 0,
    goalScorer: null,
    goalZoom: 0,             // 0..1 zoom pulse after a goal
    crowdExcite: 0,          // 0..1 crowd wave amplitude
    shootout: null,
    message: '',
    messageT: 0,
    controlled: null,        // the home outfield player the human drives
    powerCharge: 0,          // 0..1 while Space is held
    timeScale: 1,
  };
}

export const pitchLeft = () => PITCH.MARGIN;
export const pitchRight = () => PITCH.MARGIN + PITCH.W;
export const pitchTop = () => PITCH.MARGIN;
export const pitchBottom = () => PITCH.MARGIN + PITCH.H;
export const goalTop = () => PITCH.MARGIN + (PITCH.H - PITCH.GOAL_H) / 2;
export const goalBottom = () => PITCH.MARGIN + (PITCH.H + PITCH.GOAL_H) / 2;

export function resetKickoff(world, concedeTeam) {
  // concedeTeam: the team that just conceded restarts with the ball.
  const cx = PITCH.W / 2 + PITCH.MARGIN, cy = PITCH.H / 2 + PITCH.MARGIN;
  for (const p of world.players) {
    const spots = PLAYER.KICKOFF_SPOTS;
    if (p.isKeeper) {
      p.x = p.team === 'home' ? PITCH.MARGIN + 26 : PITCH.W + PITCH.MARGIN - 26;
      p.y = cy;
    } else {
      const s = spots[p.slot];
      p.x = p.team === 'home' ? s.x + PITCH.MARGIN : PITCH.W + 2 * PITCH.MARGIN - s.x;
      p.y = s.y + PITCH.MARGIN;
    }
    p.homeX = p.x; p.homeY = p.y;
    p.vx = 0; p.vy = 0; p.slideT = 0; p.slideCd = 0; p.hasBall = false; p.kickCd = 0;
    p.stamina = PLAYER.STAMINA_MAX;
  }
  world.ball.x = cx; world.ball.y = cy; world.ball.vx = 0; world.ball.vy = 0; world.ball.curl = 0;
  const taker = world.players.find((p) => p.team === concedeTeam && !p.isKeeper && p.slot === 1);
  taker.hasBall = true;
  world.ball.lastTouch = taker;
  world.controlled = world.players.find((p) => p.team === 'home' && !p.isKeeper && p.slot === 1);
  world.phase = 'kickoff';
  world.phaseT = 0;
}

export function clampToPitch(p, r) {
  p.x = Math.max(pitchLeft() + r, Math.min(pitchRight() - r, p.x));
  p.y = Math.max(pitchTop() + r, Math.min(pitchBottom() - r, p.y));
}

function movePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.speed = Math.hypot(p.vx, p.vy);
  if (p.speed > 8) p.facing = Math.atan2(p.vy, p.vx);
  clampToPitch(p, PLAYER.RADIUS);
}

function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function stepBall(world, dt) {
  const b = world.ball;
  // Curl: lateral acceleration while a curled shot is flying.
  if (b.curl !== 0 && b.speed > 200) {
    const sp = Math.hypot(b.vx, b.vy);
    const nx = -b.vy / sp, ny = b.vx / sp;
    b.vx += nx * b.curl * dt;
    b.vy += ny * b.curl * dt;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.exp(-BALL.FRICTION * dt);
  b.vx *= damp; b.vy *= damp;
  b.speed = Math.hypot(b.vx, b.vy);
  if (b.speed < 4) { b.vx = 0; b.vy = 0; b.curl = 0; b.speed = 0; }

  // Walls: bounce off top/bottom; goals live on the left/right lines.
  if (b.y < pitchTop() + BALL.RADIUS) { b.y = pitchTop() + BALL.RADIUS; b.vy = Math.abs(b.vy) * BALL.BOUNCE; b.curl = 0; }
  if (b.y > pitchBottom() - BALL.RADIUS) { b.y = pitchBottom() - BALL.RADIUS; b.vy = -Math.abs(b.vy) * BALL.BOUNCE; b.curl = 0; }
  if (b.x < pitchLeft() + BALL.RADIUS && !(b.y > goalTop() && b.y < goalBottom())) {
    b.x = pitchLeft() + BALL.RADIUS; b.vx = Math.abs(b.vx) * BALL.BOUNCE; b.curl = 0;
  }
  if (b.x > pitchRight() - BALL.RADIUS && !(b.y > goalTop() && b.y < goalBottom())) {
    b.x = pitchRight() - BALL.RADIUS; b.vx = -Math.abs(b.vx) * BALL.BOUNCE; b.curl = 0;
  }
}

function carrierDribble(world, dt) {
  const carrier = world.players.find((p) => p.hasBall);
  if (!carrier) return;
  const b = world.ball;
  const fx = Math.cos(carrier.facing), fy = Math.sin(carrier.facing);
  const tx = carrier.x + fx * BALL.DRIBBLE_R;
  const ty = carrier.y + fy * BALL.DRIBBLE_R;
  // Ball glued ahead of the carrier, with a little lag so it reads as a dribble.
  b.x += (tx - b.x) * Math.min(1, 18 * dt);
  b.y += (ty - b.y) * Math.min(1, 18 * dt);
  b.vx = carrier.vx; b.vy = carrier.vy;
  b.speed = Math.hypot(b.vx, b.vy);
}

export function tryPickup(world) {
  const b = world.ball;
  if (world.players.some((p) => p.hasBall)) return;
  if (b.speed > 420) return; // a rocket cannot be trapped
  let best = null, bestD = 30;
  for (const p of world.players) {
    if (p.slideT > 0) continue; // sliding players do not trap the ball
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    best.hasBall = true;
    b.lastTouch = best;
    b.vx = 0; b.vy = 0; b.curl = 0; b.speed = 0;
  }
}

export function kickBall(world, player, tx, ty, speed, curl = 0) {
  const b = world.ball;
  player.hasBall = false;
  player.kickCd = 0.25;
  const dx = tx - b.x, dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  b.vx = (dx / len) * speed;
  b.vy = (dy / len) * speed;
  b.curl = curl;
  b.lastTouch = player;
  b.speed = speed;
}

/** Returns 'home' | 'away' | null: which goal was just scored in. */
export function checkGoal(world) {
  const b = world.ball;
  if (b.y > goalTop() && b.y < goalBottom()) {
    if (b.x < pitchLeft() - 4) return 'away'; // ball in the left goal: away concedes, home scores
    if (b.x > pitchRight() + 4) return 'home';
  }
  return null;
}

export function keeperSaveCheck(world) {
  // A keeper within reach of a fast ball smothers it instead of conceding.
  const b = world.ball;
  if (b.speed < 380) return null;
  for (const k of world.players.filter((p) => p.isKeeper)) {
    const d = Math.hypot(b.x - k.x, b.y - k.y);
    if (d < PLAYER.RADIUS + BALL.RADIUS + 14) {
      b.vx = -b.vx * 0.25; b.vy = -b.vy * 0.25 + (Math.random() - 0.5) * 160;
      b.curl = 0; b.speed = Math.hypot(b.vx, b.vy);
      return k;
    }
  }
  return null;
}

export function stepWorld(world, dt, events) {
  for (const p of world.players) {
    if (p.slideT > 0) {
      p.slideT -= dt;
      p.vx = p.slideX * PLAYER.SLIDE_SPEED;
      p.vy = p.slideY * PLAYER.SLIDE_SPEED;
    }
    if (p.slideCd > 0) p.slideCd -= dt;
    if (p.kickCd > 0) p.kickCd -= dt;
    movePlayer(p, dt);
  }
  separatePlayers(world.players);
  carrierDribble(world, dt);
  stepBall(world, dt);
  tryPickup(world);
  const saver = keeperSaveCheck(world);
  if (saver && events) events.onSave?.(saver);
  const scored = checkGoal(world);
  if (scored && events) events.onGoal?.(scored);
}
