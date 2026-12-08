// AI: pressing, support runs, shooting on sight, keeper dives. One job: decide
// where every non-human player runs and when the AI kicks the ball.
import { PITCH, PLAYER, BALL, AI } from './config.js';
import { pitchLeft, pitchRight, pitchTop, pitchBottom, goalTop, goalBottom, clampToPitch, kickBall } from './world.js';

function steer(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const want = Math.min(speed, (d / 0.12) * 2);
  const ax = (dx / d) * PLAYER.ACCEL * dt;
  const ay = (dy / d) * PLAYER.ACCEL * dt;
  p.vx += ax; p.vy += ay;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > want) { p.vx = (p.vx / sp) * want; p.vy = (p.vy / sp) * want; }
}

function nearestTeammate(p, players) {
  let best = null, bestD = Infinity;
  for (const q of players) {
    if (q === p || q.team !== p.team || q.isKeeper) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

function goalTarget(team) {
  // The goal this team attacks.
  const gx = team === 'home' ? pitchRight() : pitchLeft();
  return { x: gx, y: (goalTop() + goalBottom()) / 2 };
}

function aiKick(world, p, events) {
  const b = world.ball;
  const target = goalTarget(p.team);
  const distGoal = Math.hypot(target.x - b.x, target.y - b.y);
  const mate = nearestTeammate(p, world.players);
  const carrier = world.players.find((q) => q.hasBall && q.team !== p.team);
  const pressed = carrier && Math.hypot(carrier.x - p.x, carrier.y - p.y) < 90;
  if (distGoal < AI.SHOOT_DIST) {
    // Shoot on sight, aiming at a corner with a little error.
    const corner = Math.random() < 0.5 ? goalTop() + 18 : goalBottom() - 18;
    kickBall(world, p, target.x, corner, BALL.SHOT_SPEED * (0.9 + Math.random() * 0.2), (Math.random() - 0.5) * 120);
    events.onKick?.(p, 0.6);
    return;
  }
  if (mate && (pressed || Math.random() < AI.PASS_CHANCE)) {
    // One-touch pass: lead the teammate slightly.
    const lead = 0.25;
    kickBall(world, p, mate.x + mate.vx * lead, mate.y + mate.vy * lead, BALL.PASS_SPEED, 0);
    events.onPass?.(p);
    return;
  }
  // Dribble toward goal, veering away from the nearest defender.
  const opp = world.players.filter((q) => q.team !== p.team && !q.isKeeper)
    .sort((a, q) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(q.x - p.x, q.y - p.y))[0];
  let tx = target.x, ty = target.y;
  if (opp && Math.hypot(opp.x - p.x, opp.y - p.y) < 70) ty += (p.y < opp.y ? -90 : 90);
  p.facing = Math.atan2(ty - p.y, tx - p.x);
}

function keeperThink(world, k, dt) {
  const b = world.ball;
  const ownGoalX = k.team === 'home' ? pitchLeft() + 20 : pitchRight() - 20;
  const cy = (goalTop() + goalBottom()) / 2;
  if (b.speed > 300 && ((k.team === 'home' && b.vx < 0) || (k.team === 'away' && b.vx > 0))) {
    // A shot is incoming: dive across the line to meet it.
    const t = Math.abs((ownGoalX - b.x) / (b.vx || 1));
    const meetY = b.y + b.vy * t * AI.KEEPER_REACT;
    steer(k, ownGoalX, Math.max(goalTop() + 14, Math.min(goalBottom() - 14, meetY)), PLAYER.SPRINT, dt);
  } else {
    // Track the ball laterally, staying on the goal line.
    const ty = cy + (b.y - cy) * 0.35;
    steer(k, ownGoalX, ty, PLAYER.WALK, dt);
  }
}

export function aiTick(world, dt, events) {
  const b = world.ball;
  const carrier = world.players.find((p) => p.hasBall);
  for (const p of world.players) {
    if (p === world.controlled) continue; // the human drives this one
    if (p.isKeeper) { keeperThink(world, p, dt); continue; }
    if (p.slideT > 0) continue;

    if (carrier === p) {
      // AI with the ball: think, then act.
      p.aiT = (p.aiT ?? 0) - dt;
      if (p.aiT <= 0) {
        p.aiT = AI.REACT_S + Math.random() * 0.12;
        aiKick(world, p, events);
      }
      if (p.hasBall) {
        const t = goalTarget(p.team);
        steer(p, t.x, t.y + (Math.random() - 0.5) * 40, PLAYER.WALK * 1.05, dt);
      }
      continue;
    }

    if (carrier && carrier.team !== p.team) {
      // Press: closest AI chases the carrier, the other cuts the passing lane.
      const mates = world.players.filter((q) => q.team === p.team && !q.isKeeper && q !== p);
      const closest = mates.every((q) => Math.hypot(q.x - carrier.x, q.y - carrier.y) >= Math.hypot(p.x - carrier.x, p.y - carrier.y));
      if (closest) {
        steer(p, carrier.x, carrier.y, PLAYER.SPRINT * 0.96, dt);
        // Slide tackle when right on top of the carrier.
        if (Math.hypot(carrier.x - p.x, carrier.y - p.y) < 34 && p.slideCd <= 0 && Math.random() < 0.3) {
          startSlide(world, p, carrier.x, carrier.y, events);
        }
      } else {
        const mate = nearestTeammate(carrier, world.players.filter((q) => q.team === carrier.team && !q.isKeeper));
        if (mate) steer(p, (carrier.x + mate.x) / 2, (carrier.y + mate.y) / 2, PLAYER.WALK, dt);
        else steer(p, p.homeX, p.homeY, PLAYER.WALK, dt);
      }
      continue;
    }

    if (carrier && carrier.team === p.team) {
      // Support run: spread out, offer a passing lane, drift goal-side.
      const t = goalTarget(p.team);
      const laneX = carrier.x + (t.x - carrier.x) * 0.35;
      const laneY = p.slot === 1 ? carrier.y - 130 : carrier.y + 130;
      steer(p, Math.max(pitchLeft() + 30, Math.min(pitchRight() - 30, laneX)),
        Math.max(pitchTop() + 30, Math.min(pitchBottom() - 30, laneY)), PLAYER.WALK, dt);
      continue;
    }

    // Loose ball: nearest AI chases it.
    const mates = world.players.filter((q) => q.team === p.team && !q.isKeeper);
    const closest = mates.every((q) => Math.hypot(q.x - b.x, q.y - b.y) >= Math.hypot(p.x - b.x, p.y - b.y));
    if (closest) steer(p, b.x, b.y, PLAYER.SPRINT * 0.94, dt);
    else steer(p, p.homeX, p.homeY, PLAYER.WALK, dt);
  }
}

export function startSlide(world, p, tx, ty, events) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  p.slideX = dx / d; p.slideY = dy / d;
  p.slideT = PLAYER.SLIDE_TIME;
  p.slideCd = PLAYER.SLIDE_COOLDOWN;
  events.onSlide?.(p);
}

export function slideStealCheck(world, events) {
  // A sliding player who reaches the ball knocks it loose.
  for (const p of world.players) {
    if (p.slideT <= 0) continue;
    const b = world.ball;
    const carrier = world.players.find((q) => q.hasBall);
    if (!carrier || carrier.team === p.team) continue;
    if (Math.hypot(b.x - p.x, b.y - p.y) < PLAYER.STEAL_R + BALL.RADIUS) {
      carrier.hasBall = false;
      const dx = b.x - p.x, dy = b.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      b.vx = (dx / d) * 320; b.vy = (dy / d) * 320;
      b.speed = 320;
      events.onSteal?.(p);
    }
  }
}

export function switchControl(world) {
  // Human controls the home outfielder nearest the ball (or the carrier).
  const carrier = world.players.find((p) => p.hasBall && p.team === 'home');
  if (carrier && !carrier.isKeeper) { world.controlled = carrier; return; }
  const b = world.ball;
  let best = null, bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.isKeeper) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  world.controlled = best;
}
