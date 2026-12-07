// Stadium Sparks — AI: teammates hold shape and make runs, opponents press
// and shoot, goalkeepers guard their line. Every player gets a target each
// decision tick; movement and the ball are the physics module's job.

import { PITCH, FORMATION, GOAL_MOUTH, TUNING } from './config.js';
import { movePlayer, nearestPlayer, kickBall, tryTackle } from './physics.js';

// Where a formation slot sits on the pitch for a team attacking `dir`
// (+1 attacks right, -1 attacks left). The whole shape slides toward the
// ball so the team stays compact without chasing it.
export function formationSpot(team, slotIndex, ball) {
  const slot = FORMATION[slotIndex];
  const dir = team.attacksRight ? 1 : -1;
  const homeX = team.attacksRight ? PITCH.x : PITCH.x + PITCH.w;
  const slide = ((ball.x - (PITCH.x + PITCH.w / 2)) / PITCH.w) * 0.22;
  const u = slot.u + slide * dir;
  const x = homeX + dir * u * PITCH.w;
  const y = PITCH.y + slot.v * PITCH.h;
  return { x, y, role: slot.role };
}

function goalCentre(team) {
  const gx = team.attacksRight ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

function opponentGoalCentre(team) {
  const gx = team.attacksRight ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

function ownGoalCentre(team) {
  const gx = team.attacksRight ? PITCH.x : PITCH.x + PITCH.w;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

// Pick the best pass target: the teammate furthest upfield who is open
// (no opponent within 70px of the passing lane's end).
function choosePassTarget(carrier, teammates, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier) continue;
    const forward = (mate.x - carrier.x) * (carrier.team.attacksRight ? 1 : -1);
    let blocked = false;
    for (const opp of opponents) {
      if (Math.hypot(opp.x - mate.x, opp.y - mate.y) < 70) { blocked = true; break; }
    }
    const score = forward - (blocked ? 400 : 0) - Math.hypot(mate.x - carrier.x, mate.y - carrier.y) * 0.15;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// One AI decision for a single player. `controlled` is the human's player
// and is never driven here.
export function decidePlayer(player, state, now) {
  const { ball, players } = state;
  const team = player.team;
  const mates = players.filter((p) => p.team === team);
  const foes = players.filter((p) => p.team !== team);
  const goal = opponentGoalCentre(team);
  const distToGoal = Math.hypot(goal.x - player.x, goal.y - player.y);
  const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner !== null && ball.owner.team === team;

  // --- Goalkeeper: stay on the line, shuffle with the ball, rush a close ball.
  if (player.role === 'keeper') {
    // Caught it: punt it long upfield to the furthest-forward teammate,
    // so the team gets out of its own half instead of losing it at the back.
    if (hasBall) {
      const forward = team.attacksRight ? 1 : -1;
      const target = [...mates]
        .filter((m) => m !== player)
        .sort((a, b) => (b.x - a.x) * forward)[0]
        || mates.find((m) => m.role === 'defender');
      if (target) {
        kickBall(ball, player.x, player.y, target.x, target.y, 700, 18);
        ball.owner = null;
        state.audio.pass();
      }
      return;
    }
    const own = ownGoalCentre(team);
    const gx = own.x + (team.attacksRight ? 14 : -14);
    const gy = own.y + (ball.y - own.y) * 0.55;
    player.target = { x: gx, y: gy };
    player.speed = TUNING.keeperSpeed;
    // A loose ball close by: come out and claim it.
    if (distToBall < 90 && ball.owner === null) {
      player.target = { x: ball.x, y: ball.y };
      player.speed = TUNING.playerSpeed;
      return;
    }
    // A carrier bearing down on our goal: step off the line to cut the
    // angle — and once they are close, challenge the ball itself, or they
    // will simply walk it past us into the net.
    if (ball.owner !== null && ball.owner.team !== team && distToBall < 200) {
      if (distToBall < 110) {
        player.target = { x: ball.x, y: ball.y };
        player.speed = TUNING.playerSpeed * 1.05;
      } else {
        const t = 0.25;
        player.target = {
          x: gx + (ball.x - gx) * t,
          y: gy + (ball.y - gy) * t,
        };
        player.speed = TUNING.keeperSpeed;
      }
      return;
    }
    // A shot flying at our goal: cut across to where it will cross the line.
    if (ball.owner === null) {
      const towardUs = team.attacksRight ? ball.vx < -120 : ball.vx > 120;
      if (towardUs) {
        const timeToLine = Math.abs((own.x - ball.x) / ball.vx);
        const crossY = ball.y + ball.vy * timeToLine;
        if (Math.abs(crossY - own.y) < GOAL_MOUTH / 2 + 30 && timeToLine < 0.9) {
          player.target = { x: gx, y: crossY };
          player.speed = TUNING.keeperSpeed * 1.5; // a dive across the goal
        }
      }
    }
    return;
  }

  // --- With the ball: dribble upfield, pass when pressed, shoot when close.
  if (hasBall) {
    const nearestFoe = nearestPlayer(foes, player.x, player.y);
    const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - player.x, nearestFoe.y - player.y) : 999;
    if (distToGoal < 240 && Math.random() < 0.25 && now - (player.lastShot || -10) > 2.0) {
      shootAtGoal(player, ball, goal);
      player.lastShot = now;
      state.shots[player.team === state.teams.home ? 'home' : 'away'] += 1;
      return;
    }
    if (foeDist < 55) {
      const target = choosePassTarget(player, mates, foes);
      // Only pass when a teammate is upfield of the carrier; otherwise the
      // pass just hands the attack back, so keep dribbling or shoot instead.
      if (target) {
        const forward = (target.x - player.x) * (player.team.attacksRight ? 1 : -1);
        if (forward > -20) {
          kickBall(ball, player.x, player.y, target.x, target.y, TUNING.passSpeed);
          state.audio.pass();
          ball.owner = null;
          return;
        }
      }
    }
    // Dribble toward the opponent goal, veering away from the nearest foe.
    let dx = goal.x - player.x;
    let dy = goal.y - player.y;
    if (nearestFoe && foeDist < 120) {
      dx += (player.x - nearestFoe.x) * 0.6;
      dy += (player.y - nearestFoe.y) * 0.6;
    }
    player.target = { x: player.x + dx, y: player.y + dy };
    player.speed = TUNING.playerSpeed;
    return;
  }

  // --- Our team has the ball: support — one makes a run, the rest hold shape.
  if (teamHasBall) {
    const carrier = ball.owner;
    const spot = formationSpot(team, player.slot, ball);
    const isRunner = player.role === 'striker' || (player.role === 'midfielder' && Math.abs(carrier.y - player.y) > 120);
    if (isRunner) {
      player.target = { x: goal.x - (team.attacksRight ? 90 : -90), y: PITCH.y + PITCH.h / 2 + (player.slot % 2 === 0 ? -90 : 90) };
    } else {
      player.target = spot;
    }
    player.speed = TUNING.playerSpeed * 0.85;
    return;
  }

  // --- They have the ball: the nearest two press, the rest drop to shape.
  const sorted = [...mates].filter((p) => p.role !== 'keeper')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const pressers = sorted.slice(0, 2);
  if (pressers.includes(player)) {
    player.target = { x: ball.x, y: ball.y };
    player.speed = TUNING.playerSpeed * 0.97; // a presser just off the dribble pace
  } else {
    const spot = formationSpot(team, player.slot, ball);
    // Drop between the ball and our goal.
    const own = ownGoalCentre(team);
    player.target = {
      x: spot.x * 0.6 + own.x * 0.25 + ball.x * 0.15,
      y: spot.y * 0.7 + ball.y * 0.3,
    };
    player.speed = TUNING.playerSpeed * 0.85;
  }
}

// A shot at goal: aim at a post with real error — some shots miss wide.
export function shootAtGoal(player, ball, goal) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const aimY = goal.y + side * (45 + Math.random() * 75);
  kickBall(ball, player.x, player.y, goal.x, aimY, TUNING.shootSpeed, TUNING.shotRise);
  ball.owner = null;
}

// Run one AI tick for every non-human player, then let tackles happen.
export function stepAi(state, dt, now) {
  if (state.aiClock === undefined) state.aiClock = 0;
  state.aiClock += dt;
  const decide = state.aiClock >= TUNING.aiReaction;
  if (decide) state.aiClock = 0;
  for (const player of state.players) {
    if (player === state.controlled) continue;
    if (decide) decidePlayer(player, state, now);
    if (player.target) {
      const dx = player.target.x - player.x;
      const dy = player.target.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) movePlayer(player, dx, dy, dt);
    }
  }
  // Tackles: any AI defender (or the human) close to the carrier can steal.
  for (const player of state.players) {
    if (tryTackle(player, state.ball, now)) {
      state.audio.tackle();
      state.lastStealAt = now;
    }
  }
}
