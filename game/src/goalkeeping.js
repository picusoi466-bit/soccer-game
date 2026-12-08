// Stadium Sparks — goalkeeping: everything the keeper does. A keeper is
// not a statue on the line: he claims crosses, dives across goal to cut a
// shot out, and starts the attack with a distribution upfield.

import { PITCH, GOAL_MOUTH, TUNING } from './config.js';
import { kickBall, nearestPlayer } from './physics.js';

function ownGoalCentre(team) {
  const gx = team.attacksRight ? PITCH.x : PITCH.x + PITCH.w;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

function opponentGoalCentre(team) {
  const gx = team.attacksRight ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

// distributeUpfield: with the ball caught, start the attack. Roll it out
// short to an open defender when there is no press, or punt it long to the
// furthest-forward teammate when the box is crowded.
export function distributeUpfield(keeper, ball, mates, foes, state) {
  const forward = keeper.team.attacksRight ? 1 : -1;
  const nearestFoe = nearestPlayer(foes, keeper.x, keeper.y);
  const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - keeper.x, nearestFoe.y - keeper.y) : 999;
  if (foeDist > 130) {
    // Short roll-out to the most open defender.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      if (mate === keeper || mate.role === 'striker') continue;
      let blocked = false;
      for (const foe of foes) {
        if (Math.hypot(foe.x - mate.x, foe.y - mate.y) < 70) { blocked = true; break; }
      }
      const score = (mate.x - keeper.x) * forward - (blocked ? 500 : 0);
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (best) {
      kickBall(ball, keeper.x, keeper.y, best.x, best.y, TUNING.passSpeed, 4);
      ball.owner = null;
      state.audio.pass();
      return;
    }
  }
  const target = [...mates]
    .filter((m) => m !== keeper)
    .sort((a, b) => (b.x - a.x) * forward)[0]
    || mates.find((m) => m.role === 'defender');
  if (target) {
    kickBall(ball, keeper.x, keeper.y, target.x, target.y, 700, 18);
    ball.owner = null;
    state.audio.pass();
  }
}

// claimCross: a loose ball inside the keeper's box is his — come out and
// claim it before a striker does.
export function claimCross(keeper, ball) {
  keeper.target = { x: ball.x, y: ball.y };
  keeper.speed = TUNING.sprintSpeed;
}

// diveSave: a shot is flying at our goal — cut across to where it will
// cross the line, at full stretch.
export function diveSave(keeper, ball, own) {
  const gx = own.x + (keeper.team.attacksRight ? 14 : -14);
  const timeToLine = Math.abs((own.x - ball.x) / ball.vx);
  const crossY = ball.y + ball.vy * timeToLine;
  keeper.target = { x: gx, y: crossY };
  keeper.speed = TUNING.keeperSpeed * 1.5;
  keeper.diving = true; // full stretch across the goal
}

// One keeper decision per AI tick. Sets the keeper's target and speed.
export function decideKeeper(keeper, state, now) {
  const { ball, players } = state;
  const team = keeper.team;
  const mates = players.filter((p) => p.team === team);
  const foes = players.filter((p) => p.team !== team);
  const own = ownGoalCentre(team);
  const distToBall = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
  const hasBall = ball.owner === keeper;
  keeper.diving = false;

  if (hasBall) {
    distributeUpfield(keeper, ball, mates, foes, state);
    return;
  }

  const gx = own.x + (team.attacksRight ? 14 : -14);
  const gy = own.y + (ball.y - own.y) * 0.55;
  keeper.target = { x: gx, y: gy };
  keeper.speed = TUNING.keeperSpeed;

  // A loose ball in our box: come out and claim it.
  const inOurThird = team.attacksRight
    ? ball.x < PITCH.x + PITCH.w * 0.25
    : ball.x > PITCH.x + PITCH.w * 0.75;
  if (distToBall < TUNING.keeperClaimRange && ball.owner === null && inOurThird) {
    claimCross(keeper, ball);
    return;
  }

  // A carrier bearing down on our goal: step off the line to cut the
  // angle — and once they are close, challenge the ball itself.
  if (ball.owner !== null && ball.owner.team !== team && distToBall < 200) {
    if (distToBall < 110) {
      keeper.target = { x: ball.x, y: ball.y };
      keeper.speed = TUNING.playerSpeed * 1.05;
    } else {
      const t = 0.25;
      keeper.target = {
        x: gx + (ball.x - gx) * t,
        y: gy + (ball.y - gy) * t,
      };
      keeper.speed = TUNING.keeperSpeed;
    }
    return;
  }

  // A shot flying at our goal: dive across to where it will cross the line.
  if (ball.owner === null) {
    const towardUs = team.attacksRight ? ball.vx < -120 : ball.vx > 120;
    if (towardUs) {
      const timeToLine = Math.abs((own.x - ball.x) / ball.vx);
      const crossY = ball.y + ball.vy * timeToLine;
      if (Math.abs(crossY - own.y) < GOAL_MOUTH / 2 + 30 && timeToLine < 0.9) {
        diveSave(keeper, ball, own);
      }
    }
  }
}

export { ownGoalCentre, opponentGoalCentre };
