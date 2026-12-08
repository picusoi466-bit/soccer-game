// Stadium Sparks — AI coordinator: one decision tick per player, then
// movement, tackles and stamina. The brains live in three modules with one
// job each — tactics.js (shape, pressing, build-up), shooting.js (shots and
// through balls) and goalkeeping.js (keepers) — and this file only runs
// them, so the outline shows the structure at a glance.

import { TUNING } from './config.js';
import { movePlayer, tryTackle } from './physics.js';
import { formationSpot, decideOutfield } from './tactics.js';
import { decideKeeper } from './goalkeeping.js';

// Re-exported so the rest of the game keeps one import point for the AI's
// public names: formation spots, shots and keeper decisions.
export { formationSpot } from './tactics.js';
export { shootAtGoal, placedShot, curlShot, chipShot, playThroughBall, oneTwoPass, pickShot } from './shooting.js';
export { decideKeeper, distributeUpfield, claimCross, diveSave } from './goalkeeping.js';
export { decideOutfield } from './tactics.js';

// One AI decision for a single player. `controlled` is the human's player
// and is never driven here.
export function decidePlayer(player, state, now) {
  if (player.role === 'keeper') {
    decideKeeper(player, state, now);
    return;
  }
  decideOutfield(player, state, now);
}

// Run one AI tick for every non-human player, then let tackles happen.
// Stamina is real for AI players too: a sprinting presser tires, and a
// tired player slows down until they recover.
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
      if (d > 6) {
        const sprinting = player.speed >= TUNING.sprintSpeed - 1;
        if (sprinting) {
          player.stamina = Math.max(0, player.stamina - TUNING.aiSprintDrain * dt);
        } else {
          player.stamina = Math.min(100, player.stamina + TUNING.aiStaminaRegen * dt);
        }
        // Tired legs: below the threshold a player loses pace.
        const tired = player.stamina < TUNING.tiredThreshold
          ? TUNING.tiredMinFactor + (1 - TUNING.tiredMinFactor) * (player.stamina / TUNING.tiredThreshold)
          : 1;
        movePlayer(player, dx, dy, dt, player.speed * tired);
      }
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
