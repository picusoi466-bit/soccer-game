// Stadium Sparks — screenshot scenes: deterministic staged setups driven
// by the ?shot= query (?shot=start|play|goal|end&seed=1), so the dossier's
// images are repeatable renders of the game's own code. No query means
// normal play. The action scenes are frozen tableaus (state.hold): the
// game's own draw code renders a staged moment — a shot in flight, a
// through ball — instead of a kickoff pile-up.

import { makeRng, PITCH } from './config.js';
import { formationSpot } from './ai.js';
import { spawnConfetti } from './pitch.js';

export function parseShotQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '1') || 1;
  return { shot, seed };
}

// Place every player on their formation spot, ball at centre.
export function resetToKickoff(state, teamToKickOff) {
  const { players, ball } = state;
  for (const player of players) {
    const spot = formationSpot(player.team, player.slot, { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 });
    player.x = spot.x;
    player.y = spot.y;
    player.facing = player.team.attacksRight ? 0 : Math.PI;
    player.stamina = 100;
    player.target = null;
    player.speed = 235;
    player.diving = false;
  }
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.curveX = 0;
  ball.curveY = 0;
  const kicker = players.find((p) => p.team === teamToKickOff && p.role === 'striker');
  if (kicker) {
    // A real kickoff: the taker stands on the centre spot, ball at their
    // feet — never stranded upfield with a free run at goal.
    kicker.x = PITCH.x + PITCH.w / 2 - 24;
    kicker.y = PITCH.y + PITCH.h / 2;
    kicker.facing = teamToKickOff.attacksRight ? 0 : Math.PI;
    ball.owner = kicker;
  }
  state.trail = [];
  state.confetti = [];
  state.shake = 0;
  state.crowdWave = 0;
  state.netShake = 0;
  state.hold = false;
  state.lastPass = null;
  state.shotInFlight = false;
}

function placePlayer(state, teamKey, slot, x, y, facing = 0) {
  const player = state.players.find((p) => p.team === state.teams[teamKey] && p.slot === slot);
  if (!player) return null;
  player.x = x;
  player.y = y;
  player.facing = facing;
  return player;
}

// Apply one named scene to a fresh state. Returns true when a scene matched.
export function applyShotScene(state, scene) {
  const { shot, seed } = scene;
  state.timeLeft = 120;
  if (shot === 'start') {
    // COVER: a shot in flight, not a kickoff. Ember's striker has just
    // struck it from the edge of the box; the ball climbs toward the top
    // corner while the Azure keeper dives across his goal. Both teams are
    // spread and readable, the ball is big and clear with its shadow on
    // the grass below it.
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    state.hold = true;
    state.banner = null;
    state.score = { home: 0, away: 0 };
    placePlayer(state, 'home', 0, 150, 400, 0);
    placePlayer(state, 'home', 1, 560, 560, 0);
    placePlayer(state, 'home', 2, 640, 250, 0);
    placePlayer(state, 'home', 3, 800, 290, 0);
    const striker = placePlayer(state, 'home', 4, 905, 430, 0);
    const keeper = placePlayer(state, 'away', 0, 1132, 348, Math.PI);
    if (keeper) keeper.diving = true; // full stretch across the goal
    placePlayer(state, 'away', 1, 980, 250, Math.PI);
    placePlayer(state, 'away', 2, 1050, 480, Math.PI);
    placePlayer(state, 'away', 3, 760, 520, Math.PI);
    placePlayer(state, 'away', 4, 500, 300, Math.PI);
    // The shot itself: rising, with a trail behind it.
    state.ball.owner = null;
    state.ball.x = 1010;
    state.ball.y = 372;
    state.ball.z = 36;
    state.ball.vx = 700;
    state.ball.vy = -40;
    state.ball.vz = 60;
    state.trail = [
      { x: 872, y: 402 }, { x: 892, y: 398 }, { x: 912, y: 394 },
      { x: 932, y: 390 }, { x: 952, y: 386 }, { x: 972, y: 381 },
      { x: 990, y: 377 }, { x: 1002, y: 374 },
    ];
    state.controlled = striker;
    return true;
  }
  if (shot === 'play') {
    // A through ball splitting the defence: the ball is loose in space
    // ahead of Ember's striker, who is running onto it, with an Azure
    // defender closing and the keeper off his line.
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    state.hold = true;
    state.timeLeft = 74;
    state.score = { home: 1, away: 0 };
    placePlayer(state, 'home', 0, 150, 400, 0);
    placePlayer(state, 'home', 1, 560, 300, 0);
    placePlayer(state, 'home', 2, 640, 580, 0);
    placePlayer(state, 'home', 3, 740, 470, 0);
    const striker = placePlayer(state, 'home', 4, 870, 350, 0);
    placePlayer(state, 'away', 0, 1120, 382, Math.PI);
    placePlayer(state, 'away', 1, 990, 402, Math.PI);
    placePlayer(state, 'away', 2, 1010, 220, Math.PI);
    placePlayer(state, 'away', 3, 820, 540, Math.PI);
    placePlayer(state, 'away', 4, 480, 330, Math.PI);
    state.ball.owner = null;
    state.ball.x = 940;
    state.ball.y = 330;
    state.ball.z = 2;
    state.ball.vx = 420;
    state.ball.vy = -30;
    state.trail = [
      { x: 806, y: 362 }, { x: 832, y: 356 }, { x: 858, y: 350 },
      { x: 884, y: 344 }, { x: 908, y: 338 }, { x: 928, y: 333 },
    ];
    state.controlled = striker;
    state.banner = null;
    return true;
  }
  if (shot === 'goal') {
    resetToKickoff(state, state.teams.home);
    state.phase = 'goal';
    state.phaseUntil = 3.0;
    state.timeLeft = 58;
    state.score = { home: 2, away: 1 };
    state.goalBanner = { text: 'GOAL!', sub: 'Ember FC score — the crowd goes wild', color: '#ffd23e' };
    // Ball in the back of the Azure net, scorer celebrating beside it,
    // confetti bursting over the goal and the net still shaking.
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 22;
    state.ball.y = PITCH.y + PITCH.h / 2 - 20;
    state.ball.z = 0;
    state.netShake = 0.7;
    spawnConfetti(state, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, makeRng(seed + 7), 110);
    const scorer = state.players.find((p) => p.team === state.teams.home && p.role === 'striker');
    scorer.x = PITCH.x + PITCH.w - 130;
    scorer.y = PITCH.y + PITCH.h / 2 - 90;
    const mate = state.players.find((p) => p.team === state.teams.home && p.role === 'midfielder');
    mate.x = scorer.x - 60;
    mate.y = scorer.y + 90;
    return true;
  }
  if (shot === 'end') {
    resetToKickoff(state, state.teams.home);
    state.phase = 'fulltime';
    state.timeLeft = 0;
    state.score = { home: 2, away: 1 };
    state.shots = { home: 7, away: 5 };
    // Spread the middle of the pitch: no kickoff pile-up behind the
    // full-time overlay, and the ball rests loose upfield.
    state.ball.owner = null;
    state.ball.x = 760;
    state.ball.y = 300;
    placePlayer(state, 'home', 4, 720, 250, 0);
    placePlayer(state, 'home', 3, 700, 480, 0);
    placePlayer(state, 'away', 4, 560, 540, Math.PI);
    placePlayer(state, 'away', 3, 580, 320, Math.PI);
    return true;
  }
  return false;
}

// A little deterministic jitter so the play scene never looks staged.
export function jitterPlayers(players, rng, amount) {
  for (const p of players) {
    p.x += (rng() - 0.5) * amount;
    p.y += (rng() - 0.5) * amount;
  }
}
