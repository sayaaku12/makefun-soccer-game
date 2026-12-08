// Render: everything drawn on the canvas — pitch, crowd, players, HUD, screens.
// One job: turn a world state into a picture. No game logic lives here.
import { PITCH, TEAMS, PLAYER, BALL, COLORS, CROWD } from './config.js';
import { pitchLeft, pitchRight, pitchTop, pitchBottom, goalTop, goalBottom } from './world.js';

const VIEW_W = 1280, VIEW_H = 720;
const SCALE = VIEW_W / (PITCH.W + PITCH.MARGIN * 2);

export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx, t) {
  const x0 = pitchLeft(), y0 = pitchTop(), w = PITCH.W, h = PITCH.H;
  // Mow stripes.
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
    ctx.fillRect(x0 + (i * w) / 8, y0, w / 8, h);
  }
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, w, h);
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(x0 + w / 2, y0); ctx.lineTo(x0 + w / 2, y0 + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(x0 + w / 2, y0 + h / 2, PITCH.CENTER_R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = COLORS.line;
  ctx.beginPath(); ctx.arc(x0 + w / 2, y0 + h / 2, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes + arcs, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x0 : x0 + w - PITCH.BOX_W;
    ctx.strokeRect(bx, y0 + (h - PITCH.BOX_H) / 2, PITCH.BOX_W, PITCH.BOX_H);
    ctx.beginPath();
    ctx.arc(side === 0 ? x0 + PITCH.BOX_W : x0 + w - PITCH.BOX_W, y0 + h / 2, PITCH.ARC_R,
      side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath(); ctx.arc(side === 0 ? x0 + 84 : x0 + w - 84, y0 + h / 2, 4, 0, Math.PI * 2); ctx.fill();
    // Corner arcs.
    for (const cy of [y0, y0 + h]) {
      ctx.beginPath(); ctx.arc(side === 0 ? x0 : x0 + w, cy, 12, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI); ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const gt = goalTop(), gb = goalBottom();
  for (const side of [0, 1]) {
    const gx = side === 0 ? pitchLeft() - PITCH.GOAL_W : pitchRight();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, gt, PITCH.GOAL_W, gb - gt);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, gt, PITCH.GOAL_W, gb - gt);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let y = gt + 12; y < gb; y += 12) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + PITCH.GOAL_W, y); ctx.stroke(); }
    for (let x = gx + 5; x < gx + PITCH.GOAL_W; x += 5) { ctx.beginPath(); ctx.moveTo(x, gt); ctx.lineTo(x, gb); ctx.stroke(); }
  }
}

function drawCrowd(ctx, t, excite) {
  // Stands above and below the pitch: rows of dots that wave when excited.
  const wave = 1 + excite * 2;
  const palette = ['#f7c948', '#ff5a3c', '#7b4dff', '#19c37d', '#e8e4ff', '#ffd166', '#4db2ff'];
  for (const row of [0, 1, 2]) {
    for (let i = 0; i < CROWD.COLS; i++) {
      const ph = i * 0.7 + row * 1.9;
      const bounce = Math.abs(Math.sin(t * CROWD.WAVE_SPEED * wave + ph)) * (3 + excite * 9);
      const x = 40 + i * ((VIEW_W - 80) / (CROWD.COLS - 1));
      const topY = 12 + row * 11 - bounce;
      const botY = VIEW_H - 12 - row * 11 + bounce;
      ctx.fillStyle = palette[(i + row * 3) % palette.length];
      ctx.beginPath(); ctx.arc(x, topY, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, botY, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawPlayer(ctx, p, isControlled, t) {
  const team = TEAMS[p.team];
  const shirt = p.isKeeper ? team.keeper : team.shirt;
  const bob = p.speed > 20 ? Math.sin(t * 18 + p.slot * 2) * 2 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER.RADIUS - 2, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Slide dust.
  if (p.slideT > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(p.x - Math.cos(p.facing) * 10, p.y - Math.sin(p.facing) * 10, 12, 0, Math.PI * 2); ctx.fill();
  }
  // Body: kit circle with trim ring, number, direction tick.
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  if (p.slideT > 0) ctx.rotate(p.facing);
  ctx.fillStyle = shirt;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER.RADIUS, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = p.isKeeper ? '#fff' : team.shorts;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.isKeeper ? 'GK' : String(p.slot + 1), 0, 0.5);
  ctx.restore();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.RADIUS + 7, t * 2, t * 2 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - PLAYER.RADIUS - 14); ctx.lineTo(p.x - 6, p.y - PLAYER.RADIUS - 24); ctx.lineTo(p.x + 6, p.y - PLAYER.RADIUS - 24); ctx.closePath(); ctx.fill();
  }
  // Stamina bar under the controlled player.
  if (isControlled) {
    const w = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, p.x - w / 2, p.y + PLAYER.RADIUS + 8, w, 5, 2.5); ctx.fill();
    ctx.fillStyle = p.stamina > 30 ? '#7CFC66' : '#ff5a3c';
    rr(ctx, p.x - w / 2, p.y + PLAYER.RADIUS + 8, w * (p.stamina / 100), 5, 2.5); ctx.fill();
  }
}

function drawBall(ctx, b, t) {
  ctx.fillStyle = COLORS.ballShadow;
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 9, 9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  // Motion trail when it flies.
  if (b.speed > 350) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const nx = b.vx / sp, ny = b.vy / sp;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x - nx * 26, b.y - ny * 26); ctx.lineTo(b.x - nx * 6, b.y - ny * 6); ctx.stroke();
  }
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath(); ctx.arc(b.x, b.y, BALL.RADIUS, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(b.x - 2, b.y - 1, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 3.5, b.y + 2.5, 1.6, 0, Math.PI * 2); ctx.fill();
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawHUD(ctx, world) {
  const w = 430, h = 56, x = (VIEW_W - w) / 2, y = 8;
  ctx.fillStyle = COLORS.hudBg;
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  ctx.fillStyle = COLORS.hudText;
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.home.short, x + 118, y + 21);
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS.away.short, x + w - 118, y + 21);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score.home}  -  ${world.score.away}`, x + w / 2, y + 22);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(world.phase === 'shootout' ? 'PENALTIES' : clockText(world.clock), x + w / 2, y + 45);
  // Power meter while charging a shot.
  if (world.powerCharge > 0) {
    const bw = 220, bx = (VIEW_W - bw) / 2, by = VIEW_H - 96;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    rr(ctx, bx - 8, by - 8, bw + 16, 26, 8); ctx.fill();
    ctx.fillStyle = '#333';
    rr(ctx, bx, by, bw, 10, 5); ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#7CFC66'); grad.addColorStop(0.7, '#f7c948'); grad.addColorStop(1, '#ff5a3c');
    ctx.fillStyle = grad;
    rr(ctx, bx, by, bw * world.powerCharge, 10, 5); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER SHOT — release SPACE to shoot, hold A/D to curl', VIEW_W / 2, by + 22);
  }
}

function drawBanner(ctx, title, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, VIEW_H / 2 - 92, VIEW_W, 150);
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 8);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(sub, VIEW_W / 2, VIEW_H / 2 + 38);
  ctx.restore();
}

function drawMenu(ctx, world) {
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('STREET KINGS 3v3', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Fast arcade street soccer — 90 seconds, winner takes the street', VIEW_W / 2, 240);
  ctx.font = '20px system-ui, sans-serif';
  const lines = [
    'WASD / Arrows — move    •    Click — pass to a teammate (aim with the mouse)',
    'Hold SPACE — charge a power shot, release to shoot, hold A / D to curl it',
    'SHIFT — sprint (drains stamina)    •    S — slide tackle',
    'Drawn at full time? A penalty shootout decides it.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 320 + i * 34));
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('CLICK or press ENTER to kick off', VIEW_W / 2, 520);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('STREET KINGS (yellow) vs PURPLE HAZE (purple)  •  3v3  •  first to the final whistle wins', VIEW_W / 2, 566);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8,12,20,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const { home, away } = world.score;
  let result;
  if (world.shootoutWinner) {
    result = world.shootoutWinner === 'home'
      ? `STREET KINGS WIN ON PENALTIES ${world.shootout.home}-${world.shootout.away}`
      : `PURPLE HAZE WIN ON PENALTIES ${world.shootout.home}-${world.shootout.away}`;
  } else {
    result = home > away ? 'STREET KINGS WIN!' : home < away ? 'PURPLE HAZE WIN' : 'DRAW — PENALTIES DECIDE IT';
  }
  ctx.fillStyle = home >= away ? COLORS.accent : '#c9b8ff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(result, VIEW_W / 2, 268);
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.short}  ${home} - ${away}  ${TEAMS.away.short}`, VIEW_W / 2, 360);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('90-second street match  •  goals, power shots, slide tackles, keeper dives', VIEW_W / 2, 430);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW_W / 2, 500);
}

function drawShootout(ctx, world) {
  const s = world.shootout;
  if (!s) return;
  ctx.fillStyle = 'rgba(8,12,20,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('PENALTY SHOOTOUT', VIEW_W / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.short} ${s.home}  -  ${s.away} ${TEAMS.away.short}`, VIEW_W / 2, 210);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(s.prompt, VIEW_W / 2, 260);
  // Kick dots: taken (filled) vs left.
  for (let i = 0; i < MATCH_SHOOTOUT_DOTS; i++) {
    const x = VIEW_W / 2 - 120 + i * 60;
    ctx.fillStyle = i < s.homeTaken ? '#f7c948' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x, 300, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i < s.awayTaken ? '#7b4dff' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x, 330, 10, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('You shoot for STREET KINGS — aim with the mouse, click to strike. You keep for them too: move with A / D.', VIEW_W / 2, 380);
  ctx.fillText(s.status, VIEW_W / 2, 412);
}
const MATCH_SHOOTOUT_DOTS = 5;

export function render(canvas, world, t) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Goal zoom pulse: scale about the centre briefly after a goal.
  const zoom = 1 + world.goalZoom * 0.07;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
  ctx.fillStyle = COLORS.stand;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawCrowd(ctx, t, world.crowdExcite);
  drawPitch(ctx, t);
  drawGoals(ctx);
  for (const p of world.players) drawPlayer(ctx, p, p === world.controlled && world.phase === 'play', t);
  drawBall(ctx, world.ball, t);
  ctx.restore();
  drawHUD(ctx, world);
  if (world.phase === 'menu') drawMenu(ctx, world);
  if (world.phase === 'goal') {
    const scorer = world.goalScorer === 'home' ? TEAMS.home.name : TEAMS.away.name;
    drawBanner(ctx, 'GOAL!', `${scorer} score — ${world.score.home} : ${world.score.away}`, world.goalScorer === 'home' ? COLORS.accent : '#c9b8ff');
  }
  if (world.phase === 'fulltime' || world.phase === 'shootoutEnd') drawFullTime(ctx, world);
  if (world.phase === 'shootout') drawShootout(ctx, world);
  if (world.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, world.messageT * 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(world.message, VIEW_W / 2, 130);
    ctx.restore();
  }
  // Controls hint during play.
  if (world.phase === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Click pass  •  SPACE power shot  •  SHIFT sprint  •  S slide tackle', 16, VIEW_H - 72);
    ctx.textAlign = 'right';
    ctx.fillText('R — restart match', VIEW_W - 16, VIEW_H - 72);
  }
}
