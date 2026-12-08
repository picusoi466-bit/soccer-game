// Stadium Sparks — pitch rendering: the grass, the marked lines, the goals,
// the stands and the crowd. Pure drawing; it reads the match state and the
// canvas context and changes nothing.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, COLORS, CANVAS_WIDTH, CANVAS_HEIGHT } from './config.js';

export function createCrowd(seedFn) {
  const dots = [];
  const rng = seedFn;
  // Tidy stands: spectators sit in neat rows inside the stand bands
  // (top, bottom, left, right), not scattered at random — at thumbnail
  // size a row reads as a crowd, a scatter reads as dirt.
  const rows = (x0, x1, y0, y1, stepX, stepY) => {
    for (let y = y0; y <= y1; y += stepY) {
      for (let x = x0; x <= x1; x += stepX) {
        dots.push({
          x: x + (rng() - 0.5) * 7,
          y: y + (rng() - 0.5) * 5,
          color: COLORS.crowd[Math.floor(rng() * COLORS.crowd.length)],
          r: 2.6 + rng() * 1.8,
          phase: rng() * Math.PI * 2,
          speed: 2 + rng() * 3,
        });
      }
    }
  };
  rows(24, CANVAS_WIDTH - 24, 16, 64, 22, 16); // top stand
  rows(24, CANVAS_WIDTH - 24, CANVAS_HEIGHT - 64, CANVAS_HEIGHT - 16, 22, 16); // bottom stand
  rows(16, 64, 110, CANVAS_HEIGHT - 110, 16, 22); // left stand
  rows(CANVAS_WIDTH - 64, CANVAS_WIDTH - 16, 110, CANVAS_HEIGHT - 110, 16, 22); // right stand
  return dots;
}

export function drawPitch(ctx, state, timeMs) {
  const { x, y, w, h } = PITCH;
  const midX = x + w / 2;
  const midY = y + h / 2;

  // Surround: dark green apron, then the striped grass.
  ctx.fillStyle = '#1d5c26';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Stand bands: dark strips behind the crowd rows so the stands read
  // as stands, and the crowd never fights the grass.
  ctx.fillStyle = '#123a1b';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 80);
  ctx.fillRect(0, CANVAS_HEIGHT - 80, CANVAS_WIDTH, 80);
  ctx.fillRect(0, 80, 80, CANVAS_HEIGHT - 160);
  ctx.fillRect(CANVAS_WIDTH - 80, 80, 80, CANVAS_HEIGHT - 160);
  const stripeW = w / 14;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassLight : COLORS.grassDark;
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  }

  // Crowd ring: idle sway, a wave rolling through the stands on a
  // near-miss, and a full jump when a goal goes in.
  const celebrating = state.phase === 'goal' || state.phase === 'fulltime';
  const wave = state.crowdWave || 0;
  for (const dot of state.crowd) {
    let jump = Math.sin(timeMs / 700 + dot.phase) * 1.2;
    if (celebrating) jump = Math.abs(Math.sin(timeMs / 130 + dot.phase)) * 9;
    else if (wave > 0) {
      jump = Math.abs(Math.sin(dot.x * 0.02 - timeMs / 90)) * 10 * wave;
    }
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

  drawGoal(ctx, x, midY, 'left', state.netShake || 0, timeMs);
  drawGoal(ctx, x + w, midY, 'right', state.netShake || 0, timeMs);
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

function drawGoal(ctx, edgeX, midY, side, shake, timeMs) {
  const top = midY - GOAL_MOUTH / 2;
  const out = side === 'left' ? -GOAL_DEPTH : GOAL_DEPTH;
  // A goal shakes the net: the mesh ripples for a second after the ball
  // hits it.
  const wobble = shake > 0 ? Math.sin(timeMs / 45) * 4 * shake : 0;
  // Net: white mesh on a dark frame.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(edgeX, edgeX + out), top, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const gy = top + (GOAL_MOUTH / 5) * i;
    ctx.beginPath(); ctx.moveTo(edgeX, gy); ctx.lineTo(edgeX + out + wobble, gy); ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const gx = edgeX + (out / 3) * i + wobble * 0.5;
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

// A player: shadow, kit with a centre stripe, number, direction tick and
// a stamina pip when they are running on empty.
export function drawPlayer(ctx, player, isControlled, timeMs) {
  const { x, y } = player;
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 22 + Math.sin(timeMs / 160) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow: a soft ellipse on the grass under the player.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 6, 14, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (player.diving) {
    // A diving keeper stretches out full length toward the ball.
    // diveStretch (staged scenes only) makes the stretch read at a
    // glance: the keeper lies horizontal across the goal mouth.
    const stretch = player.diveStretch || 1;
    const halfLen = 24 * stretch;
    const halfWid = 11 * stretch;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(player.facing);
    ctx.fillStyle = player.team.kit;
    ctx.beginPath();
    ctx.ellipse(0, 0, halfLen, halfWid, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = player.team.trim;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(-halfLen, -3.5 * stretch, halfLen * 2, 7 * stretch);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = player.team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, halfLen, halfWid, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // Shirt number with a dark outline so it reads on any stripe colour.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeText(String(player.number), x, y + 0.5);
    ctx.fillText(String(player.number), x, y + 0.5);
    return;
  }
  // Kit body.
  ctx.fillStyle = player.team.kit;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();
  // Centre stripe down the shirt, in the trim colour.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = player.team.trim;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(x - 3.5, y - 16, 7, 32);
  ctx.restore();
  ctx.strokeStyle = player.team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = player.team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(player.facing) * 20, y + Math.sin(player.facing) * 20);
  ctx.stroke();
  // Shirt number, bold and readable at a glance — outlined so it reads
  // on the trim stripe as well as on the kit.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeText(String(player.number), x, y + 0.5);
  ctx.fillText(String(player.number), x, y + 0.5);
  // Stamina arc under the controlled player.
  if (isControlled && player.stamina < 99) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 23, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = player.stamina > 30 ? '#7CFC00' : '#ffcf3f';
    ctx.beginPath();
    ctx.arc(x, y, 23, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
  // A tired AI player shows it: a small emptying bar under their feet.
  if (!isControlled && player.stamina < 30) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, y + 20, 28, 5);
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(x - 14, y + 20, 28 * (player.stamina / 30), 5);
  }
}

// The ball: bigger and clearer, white with dark panels, a shadow that
// stays on the grass and shrinks as the ball climbs, and a bright trail
// at speed so it reads even when it flies. `scale` is 1 in real play;
// staged screenshot scenes pass 1.5 so the ball reads at thumbnail size.
export function drawBall(ctx, ball, trail, scale = 1) {
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.16 + 0.20 * (i / trail.length)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, (6 + 4 * (i / trail.length)) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground shadow: shrinks and fades as the ball rises off the grass.
  const heightFactor = Math.max(0.35, 1 - ball.z * 0.008);
  ctx.fillStyle = `rgba(0,0,0,${0.32 * heightFactor})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 5, 11 * heightFactor * scale, 5.5 * heightFactor * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - ball.z;
  const r = 11 * scale;
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ballPanel;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon panel + two spots: the ball reads as a ball, not a dot.
  ctx.fillStyle = COLORS.ballPanel;
  ctx.beginPath();
  ctx.arc(bx - 2.5 * scale, by - 1.5 * scale, 3.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 5 * scale, by + 5 * scale, 2.4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 4 * scale, by - 6 * scale, 2 * scale, 0, Math.PI * 2);
  ctx.fill();
}

// A staged pass, drawn over the pitch: a bright arrow from passer to
// receiver, with a pulsing ring on the receiver so the pass reads at a
// glance. Only set in screenshot scenes (state.passArrow).
export function drawPassArrow(ctx, arrow, timeMs) {
  if (!arrow) return;
  const { x1, y1, x2, y2 } = arrow;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = '#ffd23e';
  ctx.fillStyle = '#ffd23e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  // Arrowhead at the receiver.
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 22 * Math.cos(angle - 0.45), y2 - 22 * Math.sin(angle - 0.45));
  ctx.lineTo(x2 - 22 * Math.cos(angle + 0.45), y2 - 22 * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
  // Pulsing ring around the receiver.
  ctx.strokeStyle = 'rgba(255,210,62,0.95)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(x2, y2, 28 + Math.sin(timeMs / 200) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Confetti: coloured paper that bursts from the goal on a goal and flutters
// down over the pitch. Spawned with a seeded RNG for screenshot scenes so
// the burst is the same every run.
export function spawnConfetti(state, x, y, rng, count = 90) {
  const colors = ['#ffd23e', '#ff6b4a', '#ffffff', '#6db3ff', '#7CFC00', '#e86a92'];
  const next = rng || Math.random;
  for (let i = 0; i < count; i++) {
    const angle = next() * Math.PI * 2;
    const speed = 120 + next() * 320;
    state.confetti.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 140,
      rot: next() * Math.PI * 2,
      vr: (next() - 0.5) * 12,
      w: 5 + next() * 6,
      h: 3 + next() * 4,
      color: colors[Math.floor(next() * colors.length)],
      life: 2.2 + next() * 0.8,
    });
  }
}

export function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt; // paper flutters down
    c.vx *= 0.985;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < CANVAS_HEIGHT + 20);
}

export function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
}
