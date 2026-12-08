// Stadium Sparks — tactics: shape, pressing and build-up play for the
// outfield players. Teammates hold their shape and make runs, opponents
// press in pairs, and a carrier who is pressed looks for a through ball or
// a one-two instead of dribbling into trouble.

import { PITCH, FORMATION, TUNING } from './config.js';
import { nearestPlayer, kickBall } from './physics.js';
import { goalCentre, pickShot, playThroughBall, oneTwoPass } from './shooting.js';
import { opponentGoalCentre } from './goalkeeping.js';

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

// Pick the best pass target: the teammate furthest upfield who is open
// (no opponent within 70px of the passing lane's end).
export function choosePassTarget(carrier, teammates, opponents) {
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

// Find a runner to slip a through ball to: a teammate ahead of the carrier
// with open grass in front of them and no opponent on their shoulder.
export function chooseThroughBallRunner(carrier, teammates, opponents) {
  const dir = carrier.team.attacksRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier || mate.role === 'keeper') continue;
    const ahead = (mate.x - carrier.x) * dir;
    if (ahead < 30) continue; // the runner must be upfield of the carrier
    let crowded = false;
    for (const opp of opponents) {
      if (Math.hypot(opp.x - mate.x, opp.y - mate.y) < 55) { crowded = true; break; }
    }
    if (crowded) continue;
    const spaceAhead = (opponentGoalCentre(carrier.team).x - mate.x) * dir;
    const score = ahead + spaceAhead * 0.4;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// One outfield AI decision. `controlled` is the human's player and is never
// driven here.
export function decideOutfield(player, state, now) {
  const { ball, players } = state;
  const team = player.team;
  const mates = players.filter((p) => p.team === team);
  const foes = players.filter((p) => p.team !== team);
  const goal = goalCentre(team);
  const distToGoal = Math.hypot(goal.x - player.x, goal.y - player.y);
  const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner !== null && ball.owner.team === team;

  // --- With the ball: shoot when close, slip a through ball or a one-two
  // when pressed, otherwise dribble upfield.
  if (hasBall) {
    const nearestFoe = nearestPlayer(foes, player.x, player.y);
    const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - player.x, nearestFoe.y - player.y) : 999;
    const keeper = foes.find((f) => f.role === 'keeper');
    const keeperOffLine = keeper
      ? Math.hypot(keeper.x - goal.x, keeper.y - goal.y) > 70
      : false;
    if (distToGoal < 240 && Math.random() < 0.25 && now - (player.lastShot || -10) > 2.0) {
      pickShot(player, ball, goal, keeperOffLine);
      player.lastShot = now;
      state.shots[player.team === state.teams.home ? 'home' : 'away'] += 1;
      state.shotInFlight = true;
      return;
    }
    if (foeDist < 70) {
      // A one-two: we just received the ball and the passer is still open.
      const last = state.lastPass;
      if (last && last.to === player && now - last.at < 1.5 && last.from) {
        oneTwoPass(player, ball, last.from);
        state.audio.pass();
        state.lastPass = { from: player, to: last.from, at: now };
        return;
      }
      // A through ball to a runner breaking the line.
      const runner = chooseThroughBallRunner(player, mates, foes);
      if (runner) {
        playThroughBall(player, ball, runner);
        state.audio.pass();
        state.lastPass = { from: player, to: runner, at: now };
        return;
      }
      const target = choosePassTarget(player, mates, foes);
      if (target) {
        const forward = (target.x - player.x) * (player.team.attacksRight ? 1 : -1);
        if (forward > -20) {
          kickBall(ball, player.x, player.y, target.x, target.y, TUNING.passSpeed);
          state.audio.pass();
          ball.owner = null;
          state.lastPass = { from: player, to: target, at: now };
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

  // --- They have the ball: the nearest two press at a sprint, the rest
  // drop to shape between the ball and our goal.
  const sorted = [...mates].filter((p) => p.role !== 'keeper')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const pressers = sorted.slice(0, 2);
  if (pressers.includes(player)) {
    player.target = { x: ball.x, y: ball.y };
    // A press is a burst, not a permanent sprint: a presser who has run
    // themselves empty drops to a jog until they recover, so the press
    // breathes and tired legs are visible instead of permanent.
    if (player.pressBurst === undefined) player.pressBurst = true;
    if (player.stamina < 25) player.pressBurst = false;
    else if (player.stamina > 60) player.pressBurst = true;
    player.speed = distToBall < 220 && player.pressBurst
      ? TUNING.sprintSpeed
      : TUNING.playerSpeed * 0.97;
  } else {
    const spot = formationSpot(team, player.slot, ball);
    const home = { x: team.attacksRight ? PITCH.x : PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 };
    player.target = {
      x: spot.x * 0.6 + home.x * 0.25 + ball.x * 0.15,
      y: spot.y * 0.7 + ball.y * 0.3,
    };
    player.speed = TUNING.playerSpeed * 0.85;
  }
}
