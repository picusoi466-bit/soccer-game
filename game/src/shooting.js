// Stadium Sparks — shooting: every way a player can put the ball toward
// goal or into space. A shot is not one kick: a placed finish, a curling
// effort to the top corner, a chip over a keeper off his line, and the
// through ball that splits a defence for a runner.

import { PITCH, GOAL_MOUTH, TUNING } from './config.js';
import { kickBall } from './physics.js';

// The goal a team attacks: the far end from its own half.
export function goalCentre(team) {
  const gx = team.attacksRight ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

// A shot at goal: aim at a post with real error — some shots miss wide.
export function shootAtGoal(player, ball, goal) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const aimY = goal.y + side * (45 + Math.random() * 75);
  kickBall(ball, player.x, player.y, goal.x, aimY, TUNING.shootSpeed, TUNING.shotRise);
  ball.owner = null;
}

// placedShot: low, hard, into the far bottom corner — the reliable finish
// from inside the box.
export function placedShot(player, ball, goal) {
  const side = goal.y - player.y >= 0 ? 1 : -1;
  const aimY = goal.y + side * (GOAL_MOUTH / 2 - 18);
  kickBall(ball, player.x, player.y, goal.x, aimY, TUNING.shootSpeed, 12);
  ball.owner = null;
}

// curlShot: bends toward the top corner, climbing as it travels.
export function curlShot(player, ball, goal) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const aimY = goal.y + side * (GOAL_MOUTH / 2 - 24);
  const bend = side * TUNING.curlBend * (player.team.attacksRight ? 1 : -1);
  kickBall(ball, player.x, player.y, goal.x, aimY, TUNING.shootSpeed * 0.95, TUNING.curlRise, bend);
  ball.owner = null;
}

// chipShot: a slow lob over a keeper who has come off his line.
export function chipShot(player, ball, goal) {
  const aimY = goal.y + (Math.random() < 0.5 ? -30 : 30);
  kickBall(ball, player.x, player.y, goal.x, aimY, TUNING.shootSpeed * 0.68, TUNING.chipRise);
  ball.owner = null;
}

// playThroughBall: slip the ball into the space ahead of a runner, not at
// their feet — the pass that breaks a defensive line.
export function playThroughBall(carrier, ball, runner) {
  const dir = carrier.team.attacksRight ? 1 : -1;
  const leadX = runner.x + dir * 85;
  const leadY = runner.y;
  kickBall(ball, carrier.x, carrier.y, leadX, leadY, TUNING.throughBallSpeed, 6);
  ball.owner = null;
}

// oneTwoPass: a first-time return ball to the player who just passed to you
// — the wall pass that takes a presser out of the game.
export function oneTwoPass(carrier, ball, returnTo) {
  kickBall(ball, carrier.x, carrier.y, returnTo.x, returnTo.y, TUNING.passSpeed * 1.2, 0);
  ball.owner = null;
}

// Pick the shot that fits the moment: chip a keeper off his line, place it
// from close in, curl it from further out.
export function pickShot(player, ball, goal, keeperOffLine) {
  const dist = Math.hypot(goal.x - player.x, goal.y - player.y);
  if (keeperOffLine) return chipShot(player, ball, goal);
  if (dist < 190) return placedShot(player, ball, goal);
  if (Math.random() < 0.5) return curlShot(player, ball, goal);
  return shootAtGoal(player, ball, goal);
}
