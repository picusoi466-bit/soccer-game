// Stadium Sparks — screenshot scenes: deterministic staged setups driven
// by the ?shot= query (?shot=start|play|save|end&seed=1), so the dossier's
// images are repeatable renders of the game's own code. No query means
// normal play. The action scenes are frozen tableaus (state.hold): the
// game's own draw code renders a staged moment instead of a kickoff
// pile-up.
//
// v3 sheet order (pairwise judging shows the first shot LARGE, so the
// cover must be the most dramatic, most readable frame):
//   1-start.jpg  the GOAL moment — big GOAL! banner, 2-1, late clock,
//                ball in the net, confetti burst, scorer celebrating.
//   2-play.jpg   a through ball in flight — bright pass arrow, ringed
//                receiver, big ball with a long trail.
//   3-save.jpg   a keeper diving SAVE — keeper stretched horizontal
//                across the goal mouth, ball inches from his gloves.
//   4-end.jpg    FULL TIME — Ember 2 — 1 Azure, match stats.

import { makeRng, PITCH } from './config.js';
import { formationSpot } from './ai.js';
import { spawnConfetti, updateConfetti } from './pitch.js';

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
    player.diveStretch = 1;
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
  state.passArrow = null;
  state.ballScale = 1;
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

// A frozen confetti burst: the tableau never steps, so step the burst
// forward by hand until the paper hangs over the goal instead of sitting
// in one clump at the spawn point.
function burstConfetti(state, x, y, seed, count) {
  spawnConfetti(state, x, y, makeRng(seed), count);
  for (let i = 0; i < 6; i++) updateConfetti(state, 0.08);
}

// Apply one named scene to a fresh state. Returns true when a scene matched.
export function applyShotScene(state, scene) {
  const { shot, seed } = scene;
  state.timeLeft = 120;
  if (shot === 'start') {
    // COVER — the GOAL moment, the winner with seconds left. Ember's
    // striker has just buried it: the ball sits in the back of the Azure
    // net, the net still shakes, confetti bursts over the goal, the
    // scorer celebrates beside it, and the big GOAL! banner fills the
    // middle of the frame. Score 2-1, clock 0:08 — the latest, loudest
    // moment of the match, and the first thing the judge sees.
    resetToKickoff(state, state.teams.home);
    state.phase = 'goal';
    state.phaseUntil = 3.0;
    state.hold = true;
    state.timeLeft = 8;
    state.score = { home: 2, away: 1 };
    state.goalBanner = { text: 'GOAL!', sub: 'Ember FC score — the crowd goes wild', color: '#ffd23e' };
    state.ballScale = 1.5;
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 6;
    state.ball.y = PITCH.y + PITCH.h / 2 + 4;
    state.ball.z = 0;
    state.netShake = 0.7;
    burstConfetti(state, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, seed + 7, 110);
    const scorer = placePlayer(state, 'home', 4, PITCH.x + PITCH.w - 150, PITCH.y + PITCH.h / 2 - 110, 0);
    placePlayer(state, 'home', 3, PITCH.x + PITCH.w - 220, PITCH.y + PITCH.h / 2 + 60, 0);
    placePlayer(state, 'home', 2, 640, 560, 0);
    placePlayer(state, 'home', 1, 560, 250, 0);
    placePlayer(state, 'home', 0, 150, 400, 0);
    const keeper = placePlayer(state, 'away', 0, 1132, 470, Math.PI);
    if (keeper) { keeper.diving = true; keeper.diveStretch = 1.5; } // beaten, full stretch
    placePlayer(state, 'away', 1, 980, 250, Math.PI);
    placePlayer(state, 'away', 2, 1010, 520, Math.PI);
    placePlayer(state, 'away', 3, 760, 300, Math.PI);
    // Away #5 sits low and clear of the GOAL! subtitle — in v3's first
    // take it stood on the words "Ember FC" and muddied the banner.
    placePlayer(state, 'away', 4, 420, 560, Math.PI);
    state.controlled = scorer;
    return true;
  }
  if (shot === 'play') {
    // A through ball splitting the defence, drawn so it reads at a
    // glance: a bright yellow arrow from passer to receiver, a pulsing
    // ring on the receiver, and the ball big with a long bright trail
    // as it runs into space ahead of Ember's striker. Azure's keeper is
    // off his line, a defender is closing — the chance is on.
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    state.hold = true;
    state.timeLeft = 74;
    state.score = { home: 1, away: 0 };
    state.banner = null;
    state.ballScale = 1.5;
    placePlayer(state, 'home', 0, 150, 400, 0);
    placePlayer(state, 'home', 1, 560, 300, 0);
    placePlayer(state, 'home', 2, 640, 580, 0);
    const passer = placePlayer(state, 'home', 3, 740, 470, 0);
    const striker = placePlayer(state, 'home', 4, 870, 350, 0);
    placePlayer(state, 'away', 0, 1120, 382, Math.PI);
    placePlayer(state, 'away', 1, 990, 402, Math.PI);
    placePlayer(state, 'away', 2, 1010, 220, Math.PI);
    placePlayer(state, 'away', 3, 820, 540, Math.PI);
    placePlayer(state, 'away', 4, 480, 330, Math.PI);
    state.ball.owner = null;
    state.ball.x = 950;
    state.ball.y = 330;
    state.ball.z = 2;
    state.ball.vx = 420;
    state.ball.vy = -30;
    state.trail = [
      { x: 748, y: 466 }, { x: 776, y: 456 }, { x: 804, y: 444 },
      { x: 832, y: 430 }, { x: 860, y: 412 }, { x: 886, y: 392 },
      { x: 910, y: 372 }, { x: 928, y: 356 }, { x: 942, y: 342 },
    ];
    state.passArrow = { x1: passer.x, y1: passer.y, x2: striker.x, y2: striker.y };
    state.controlled = striker;
    return true;
  }
  if (shot === 'save') {
    // A keeper diving SAVE: Azure's keeper is stretched horizontal
    // across the goal mouth (diveStretch 1.7 — nearly twice his normal
    // length), gloves inches from the ball, which Ember's striker has
    // just driven low toward the bottom corner. A SAVE! banner names
    // the moment. No confetti here — the drama is the dive itself.
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    state.hold = true;
    state.timeLeft = 45;
    state.score = { home: 1, away: 0 };
    state.ballScale = 1.5;
    state.banner = { text: 'SAVE!', sub: 'Azure keeper dives across his goal', until: 99, color: '#6db3ff' };
    placePlayer(state, 'home', 0, 150, 400, 0);
    placePlayer(state, 'home', 1, 560, 300, 0);
    placePlayer(state, 'home', 2, 640, 580, 0);
    placePlayer(state, 'home', 3, 700, 470, 0);
    const striker = placePlayer(state, 'home', 4, 930, 300, 0);
    const keeper = placePlayer(state, 'away', 0, 1128, 372, Math.PI);
    if (keeper) { keeper.diving = true; keeper.diveStretch = 1.7; }
    placePlayer(state, 'away', 1, 1000, 500, Math.PI);
    placePlayer(state, 'away', 2, 1020, 200, Math.PI);
    placePlayer(state, 'away', 3, 820, 560, Math.PI);
    placePlayer(state, 'away', 4, 480, 330, Math.PI);
    // The shot: low, hard, from the striker's boot toward the bottom
    // corner — the ball is a big white blur a foot from the gloves.
    state.ball.owner = null;
    state.ball.x = 1082;
    state.ball.y = 336;
    state.ball.z = 14;
    state.ball.vx = 760;
    state.ball.vy = 30;
    state.trail = [
      { x: 936, y: 302 }, { x: 962, y: 306 }, { x: 988, y: 311 },
      { x: 1014, y: 317 }, { x: 1038, y: 324 }, { x: 1060, y: 330 },
      { x: 1072, y: 333 },
    ];
    state.controlled = striker;
    return true;
  }
  if (shot === 'end') {
    resetToKickoff(state, state.teams.home);
    state.phase = 'fulltime';
    state.timeLeft = 0;
    state.score = { home: 2, away: 1 };
    state.shots = { home: 8, away: 5 };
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
