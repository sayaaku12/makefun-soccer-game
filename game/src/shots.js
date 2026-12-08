// Shots: deterministic staged scenes for the screenshots (?shot=1..4).
// Each one sets the world to a readable moment and freezes it there.
// The game itself never reads these — only the URL param does.
import { PITCH, MATCH } from './config.js';
import { pitchLeft, pitchRight, pitchTop, pitchBottom } from './world.js';

export function applyShot(world, n, audio) {
  const cx = PITCH.W / 2 + PITCH.MARGIN, cy = PITCH.H / 2 + PITCH.MARGIN;
  const home = world.players.filter((p) => p.team === 'home');
  const away = world.players.filter((p) => p.team === 'away');
  const set = (p, x, y, facing = 0) => { p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.facing = facing; p.hasBall = false; };
  world.goalZoom = 0;
  world.crowdExcite = 0;
  world.messageT = 0;
  world.powerCharge = 0;

  if (n === 1) {
    // Kickoff: both teams in formation, ball on the spot, clock full.
    world.phase = 'kickoff';
    world.clock = MATCH.DURATION_S;
    world.score.home = 0; world.score.away = 0;
    set(home[0], pitchLeft() + 26, cy);
    set(home[1], cx - 90, cy - 110, 0);
    set(home[2], cx - 90, cy + 110, 0);
    set(away[0], pitchRight() - 26, cy, Math.PI);
    set(away[1], cx + 120, cy - 110, Math.PI);
    set(away[2], cx + 120, cy + 110, Math.PI);
    world.ball.x = cx; world.ball.y = cy; world.ball.vx = 0; world.ball.vy = 0;
    home[1].hasBall = true;
    world.controlled = home[1];
    world.message = 'KICK OFF — STREET KINGS vs PURPLE HAZE';
    world.messageT = 99;
  } else if (n === 2) {
    // Mid-match action: ball loose and rolling, players converging, 1-0, clock running.
    world.phase = 'play';
    world.clock = 47;
    world.score.home = 1; world.score.away = 0;
    set(home[0], pitchLeft() + 40, cy + 60);
    set(home[1], cx - 60, cy - 40, 0.3);
    set(home[2], cx + 140, cy + 90, -0.4);
    set(away[0], pitchRight() - 40, cy - 30, Math.PI);
    set(away[1], cx + 30, cy - 60, Math.PI + 0.4);
    set(away[2], cx + 220, cy + 40, Math.PI);
    world.ball.x = cx + 40; world.ball.y = cy - 10;
    world.ball.vx = 420; world.ball.vy = -120; world.ball.speed = 437;
    world.controlled = home[1];
    world.crowdExcite = 0.4;
  } else if (n === 3) {
    // Goal celebration: ball in the net, GOAL banner, crowd roaring.
    world.phase = 'goal';
    world.clock = 23;
    world.score.home = 2; world.score.away = 1;
    world.goalScorer = 'home';
    world.goalZoom = 1;
    world.crowdExcite = 1;
    set(home[0], pitchLeft() + 60, cy);
    set(home[1], pitchRight() - 180, cy - 70, 0);
    set(home[2], pitchRight() - 240, cy + 80, 0.2);
    set(away[0], pitchRight() - 8, cy + 40, Math.PI);
    set(away[1], pitchRight() - 260, cy - 60, Math.PI);
    set(away[2], pitchRight() - 320, cy + 120, Math.PI);
    world.ball.x = pitchRight() + 6; world.ball.y = cy + 12;
    world.ball.vx = 0; world.ball.vy = 0; world.ball.speed = 0;
    world.controlled = home[1];
  } else if (n === 4) {
    // Full time: result screen over the final scoreline.
    world.phase = 'fulltime';
    world.clock = 0;
    world.score.home = 2; world.score.away = 1;
    set(home[0], pitchLeft() + 26, cy);
    set(home[1], cx - 90, cy - 110, 0);
    set(home[2], cx - 90, cy + 110, 0);
    set(away[0], pitchRight() - 26, cy, Math.PI);
    set(away[1], cx + 120, cy - 110, Math.PI);
    set(away[2], cx + 120, cy + 110, Math.PI);
    world.ball.x = cx; world.ball.y = cy; world.ball.vx = 0; world.ball.vy = 0;
    world.controlled = home[1];
  }
  world.phaseT = 0;
}
