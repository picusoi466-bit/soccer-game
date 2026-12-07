// Stadium Sparks — pitch rendering: the grass, the marked lines, the goals,
// the stands and the crowd. Pure drawing; it reads the match state and the
// canvas context and changes nothing.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, COLORS, CANVAS_WIDTH, CANVAS_HEIGHT } from './config.js';

export function createCrowd(seedFn) {
  const dots = [];
  const rng = seedFn;
  // A ring of spectators around the pitch, outside the touchlines.
  for (let i = 0; i < 420; i++) {
    const side = Math.floor(rng() * 4);
    let x;
    let y;
    if (side === 0) { x = 14 + rng() * (CANVAS_WIDTH - 28); y = 10 + rng() * 62; }
    else if (side === 1) { x = 14 + rng() * (CANVAS_WIDTH - 28); y = CANVAS_HEIGHT - 72 + rng() * 62; }
    else if (side === 2) { x = 10 + rng() * 62; y = 90 + rng() * (CANVAS_HEIGHT - 180); }
    else { x = CANVAS_WIDTH - 72 + rng() * 62; y = 90 + rng() * (CANVAS_HEIGHT - 180); }
    dots.push({
      x, y,
      color: COLORS.crowd[Math.floor(rng() * COLORS.crowd.length)],
      r: 2.4 + rng() * 2.2,
      phase: rng() * Math.PI * 2,
      speed: 2 + rng() * 3,
    });
  }
  return dots;
}

export function drawPitch(ctx, state, timeMs) {
  const { x, y, w, h } = PITCH;
  const midX = x + w / 2;
  const midY = y + h / 2;

  // Surround: dark green apron, then the striped grass.
  ctx.fillStyle = '#1d5c26';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const stripeW = w / 14;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassLight : COLORS.grassDark;
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  }

  // Crowd ring.
  const celebrating = state.phase === 'goal' || state.phase === 'fulltime';
  for (const dot of state.crowd) {
    const jump = celebrating ? Math.abs(Math.sin(timeMs / 130 + dot.phase)) * 9 : Math.sin(timeMs / 700 + dot.phase) * 1.2;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Touchlines and halfway line.
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(midX, y);
  ctx.lineTo(midX, y + h);
  ctx.stroke();

  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(midX, midY, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.line;
  ctx.beginPath();
  ctx.arc(midX, midY, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  drawBox(ctx, x, midY, 150, 300, 'left');
  drawBox(ctx, x, midY, 58, 168, 'left');
  drawBox(ctx, x + w, midY, 150, 300, 'right');
  drawBox(ctx, x + w, midY, 58, 168, 'right');
  drawPenaltyArc(ctx, x + 108, midY, 'left');
  drawPenaltyArc(ctx, x + w - 108, midY, 'right');
  ctx.beginPath();
  ctx.arc(x + 108, midY, 5, 0, Math.PI * 2);
  ctx.arc(x + w - 108, midY, 5, 0, Math.PI * 2);
  ctx.fill();

  // Corner arcs.
  for (const [cx, cy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  drawGoal(ctx, x, midY, 'left');
  drawGoal(ctx, x + w, midY, 'right');
}

function drawBox(ctx, edgeX, midY, depth, height, side) {
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 3;
  const left = side === 'left' ? edgeX : edgeX - depth;
  ctx.strokeRect(left, midY - height / 2, depth, height);
}

function drawPenaltyArc(ctx, spotX, midY, side) {
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (side === 'left') ctx.arc(spotX, midY, 72, -Math.PI / 3.2, Math.PI / 3.2);
  else ctx.arc(spotX, midY, 72, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2);
  ctx.stroke();
}

function drawGoal(ctx, edgeX, midY, side) {
  const top = midY - GOAL_MOUTH / 2;
  const out = side === 'left' ? -GOAL_DEPTH : GOAL_DEPTH;
  // Net: white mesh on a dark frame.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(edgeX, edgeX + out), top, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const gy = top + (GOAL_MOUTH / 5) * i;
    ctx.beginPath(); ctx.moveTo(edgeX, gy); ctx.lineTo(edgeX + out, gy); ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const gx = edgeX + (out / 3) * i;
    ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, top + GOAL_MOUTH); ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(edgeX, top);
  ctx.lineTo(edgeX + out, top);
  ctx.lineTo(edgeX + out, top + GOAL_MOUTH);
  ctx.lineTo(edgeX, top + GOAL_MOUTH);
  ctx.stroke();
}

// A player: kit circle, trim ring, number, direction tick and stamina ring.
export function drawPlayer(ctx, player, isControlled, timeMs) {
  const { x, y } = player;
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 21 + Math.sin(timeMs / 160) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Kit.
  ctx.fillStyle = player.team.kit;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = player.team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = player.team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(player.facing) * 19, y + Math.sin(player.facing) * 19);
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y + 0.5);
  // Stamina arc under the controlled player.
  if (isControlled && player.stamina < 99) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = player.stamina > 30 ? '#7CFC00' : '#ffcf3f';
    ctx.beginPath();
    ctx.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
}

// The ball: white with dark panels, a shadow that stays on the grass while
// the ball itself rises on a shot, and a faint trail at speed.
export function drawBall(ctx, ball, trail) {
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.05 + 0.10 * (i / trail.length)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5 + 3 * (i / trail.length), 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground shadow (stays put while the ball rises).
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 4, 9 - ball.z * 0.06, 4.5 - ball.z * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ballPanel;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.ballPanel;
  ctx.beginPath();
  ctx.arc(bx - 2, by - 1, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 4, by + 4, 2, 0, Math.PI * 2);
  ctx.fill();
}
