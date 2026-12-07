// Stadium Sparks — screenshot scenes: deterministic setups driven by the
// ?shot= query (?shot=start|play|goal|end&seed=1), so the dossier's images
// are repeatable renders of the game's own code. No query means normal play.

import { makeRng, PITCH } from './config.js';
import { formationSpot } from './ai.js';
import { kickBall } from './physics.js';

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
  }
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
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
}

// Apply one named scene to a fresh state. Returns true when a scene matched.
export function applyShotScene(state, scene) {
  const { shot, seed } = scene;
  const rng = makeRng(seed);
  state.timeLeft = 120;
  if (shot === 'start') {
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    // No centre banner here: the cover must show the ball on the spot,
    // both teams in formation, the scoreboard and the clock, unobstructed.
    state.banner = null;
    return true;
  }
  if (shot === 'play') {
    resetToKickoff(state, state.teams.home);
    state.phase = 'play';
    state.timeLeft = 74;
    state.score = { home: 1, away: 0 };
    // Mid-attack: Ember striker dribbling toward the Azure box, ball loose
    // ahead of him, defenders closing in.
    const striker = state.players.find((p) => p.team === state.teams.home && p.role === 'striker');
    const keeper = state.players.find((p) => p.team === state.teams.away && p.role === 'keeper');
    striker.x = PITCH.x + PITCH.w * 0.74;
    striker.y = PITCH.y + PITCH.h * 0.42;
    striker.facing = 0;
    state.ball.owner = striker;
    const def = state.players.find((p) => p.team === state.teams.away && p.role === 'defender' && p.slot === 1);
    def.x = striker.x + 70;
    def.y = striker.y + 46;
    const mid = state.players.find((p) => p.team === state.teams.home && p.role === 'midfielder');
    mid.x = striker.x - 150;
    mid.y = striker.y + 130;
    keeper.x = PITCH.x + PITCH.w - 26;
    keeper.y = PITCH.y + PITCH.h * 0.46;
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
    // Ball in the back of the Azure net, scorer celebrating beside it.
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 22;
    state.ball.y = PITCH.y + PITCH.h / 2 - 20;
    state.ball.z = 0;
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
