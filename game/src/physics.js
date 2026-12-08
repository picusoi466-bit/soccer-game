// Stadium Sparks — physics: players, the ball, collisions, tackles and
// goals. No drawing here; it moves numbers and reports what happened.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, TUNING } from './config.js';

export function clampToPitch(player) {
  const r = TUNING.playerRadius;
  player.x = Math.max(PITCH.x + r, Math.min(PITCH.x + PITCH.w - r, player.x));
  player.y = Math.max(PITCH.y + r, Math.min(PITCH.y + PITCH.h - r, player.y));
}

export function movePlayer(player, dx, dy, dt, speedOverride) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const speed = speedOverride !== undefined ? speedOverride : player.speed;
  player.x += (dx / len) * speed * dt;
  player.y += (dy / len) * speed * dt;
  player.facing = Math.atan2(dy, dx);
  clampToPitch(player);
}

// Push two overlapping players apart so the pack never stacks. The ball
// carrier holds their ground: a challenger bounces off them instead of
// bulldozing them across the pitch.
export function separatePlayers(players, ball) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.playerRadius * 2 - 2;
      if (d > 0.001 && d < min) {
        const push = min - d;
        const nx = dx / d;
        const ny = dy / d;
        const aIsCarrier = ball && ball.owner === a;
        const bIsCarrier = ball && ball.owner === b;
        if (aIsCarrier && !bIsCarrier) {
          b.x += nx * push;
          b.y += ny * push;
        } else if (bIsCarrier && !aIsCarrier) {
          a.x -= nx * push;
          a.y -= ny * push;
        } else {
          const half = push / 2;
          a.x -= nx * half;
          a.y -= ny * half;
          b.x += nx * half;
          b.y += ny * half;
        }
        clampToPitch(a);
        clampToPitch(b);
      }
    }
  }
}

// The ball rolls, slows, bounces off the touchlines and goal frames, and
// climbs/falls on a shot (z is visual height only).
export function stepBall(ball, dt) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const sub = dt / steps;
  for (let s = 0; s < steps; s++) {
    ball.x += ball.vx * sub;
    ball.y += ball.vy * sub;
    const drag = Math.pow(TUNING.ballFriction, sub * 60);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) < TUNING.ballStopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Height: a shot rises then gravity brings it back to the grass.
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * sub;
      ball.vz -= 260 * sub;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 60) ball.vz = -ball.vz * 0.35;
        else ball.vz = 0;
      }
    }
    // Curl: a bending shot drifts sideways while it travels, fading fast.
    if ((ball.curveX || ball.curveY) && Math.hypot(ball.vx, ball.vy) > 150) {
      ball.vx += ball.curveX * sub;
      ball.vy += ball.curveY * sub;
      const fade = Math.pow(0.5, sub / 0.45);
      ball.curveX *= fade;
      ball.curveY *= fade;
    }
    bounceOffWalls(ball);
  }
}

function bounceOffWalls(ball) {
  const { x, y, w, h } = PITCH;
  const midY = y + h / 2;
  const r = TUNING.ballRadius;
  const inMouth = Math.abs(ball.y - midY) < GOAL_MOUTH / 2;
  // Left / right lines: bounce unless the ball is inside the goal mouth,
  // where it may enter the net.
  if (ball.x < x + r && !inMouth) {
    ball.x = x + r;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > x + w - r && !inMouth) {
    ball.x = x + w - r;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  // Inside the net: stop at the back of the goal.
  const backLeft = x - GOAL_DEPTH + r;
  const backRight = x + w + GOAL_DEPTH - r;
  if (inMouth) {
    if (ball.x < backLeft) { ball.x = backLeft; ball.vx = Math.abs(ball.vx) * 0.3; }
    if (ball.x > backRight) { ball.x = backRight; ball.vx = -Math.abs(ball.vx) * 0.3; }
  }
  // Top / bottom touchlines always bounce.
  if (ball.y < y + r) { ball.y = y + r; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > y + h - r) { ball.y = y + h - r; ball.vy = -Math.abs(ball.vy) * 0.55; }
}

// Has the ball fully crossed a goal line inside the mouth? Returns
// 'home' when the home team scored (ball in the away goal, on the right),
// 'away' when the away team scored, else null.
export function checkGoal(ball) {
  const { x, y, w, h } = PITCH;
  const midY = y + h / 2;
  if (Math.abs(ball.y - midY) >= GOAL_MOUTH / 2) return null;
  if (ball.x <= x - 2) return 'away';
  if (ball.x >= x + w + 2) return 'home';
  return null;
}

export function nearestPlayer(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// The carrier dribbles: the ball sits just ahead of them and follows.
export function dribbleBall(ball, carrier) {
  const fx = Math.cos(carrier.facing);
  const fy = Math.sin(carrier.facing);
  ball.x = carrier.x + fx * TUNING.dribbleDistance;
  ball.y = carrier.y + fy * TUNING.dribbleDistance;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = 0;
  ball.vy = 0;
}

export function kickBall(ball, fromX, fromY, toX, toY, speed, rise = 0, curve = 0) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = rise;
  ball.owner = null;
  ball.kickX = fromX;
  ball.kickY = fromY;
  // Curve bends the ball sideways to its line of travel (a curling shot).
  ball.curveX = (-dy / d) * curve;
  ball.curveY = (dx / d) * curve;
}

// A loose ball is collected by the nearest player who runs onto it. The
// ball must have travelled a little from where it was kicked, so a pass is
// never instantly re-caught by its own passer. Keepers claim a wider area.
export function tryPickup(ball, players) {
  if (ball.owner !== null) return null;
  if (ball.kickX !== undefined) {
    const travelled = Math.hypot(ball.x - ball.kickX, ball.y - ball.kickY);
    if (travelled < 40) return null;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const reach = p.role === 'keeper' ? 42 : 28;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < reach && d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    ball.owner = best;
    ball.kickX = undefined;
    ball.kickY = undefined;
  }
  return best;
}

// A defender close to the carrier can win the ball; returns true on a steal.
// A tackle is a gamble, not a guarantee: a failed challenge leaves the
// defender beaten and briefly unable to try again, so attacks can develop.
export function tryTackle(defender, ball, now) {
  if (ball.owner !== null && ball.owner.team !== defender.team) {
    const carrier = ball.owner;
    // A goalkeeper dives: longer reach and a surer challenge than a tackle.
    const reach = defender.role === 'keeper' ? TUNING.tackleRange + 30 : TUNING.tackleRange;
    const odds = defender.role === 'keeper' ? 0.8 : 0.55;
    const d = Math.hypot(defender.x - carrier.x, defender.y - carrier.y);
    if (d < reach + TUNING.playerRadius && now - defender.lastTackle > TUNING.tackleCooldown) {
      defender.lastTackle = now;
      if (Math.random() < odds) {
        ball.owner = defender;
        return true;
      }
      // Beaten: knocked a step back from the carrier.
      const dx = defender.x - carrier.x;
      const dy = defender.y - carrier.y;
      const len = Math.hypot(dx, dy) || 1;
      defender.x += (dx / len) * 26;
      defender.y += (dy / len) * 26;
      clampToPitch(defender);
    }
  }
  return false;
}
