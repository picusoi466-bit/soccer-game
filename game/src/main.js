// Stadium Sparks — bootstrap and game loop: builds the match state, reads
// input, steps physics and AI, and draws everything in order. The match
// state lives here; every other module only reads or moves it.

import {
  CANVAS_WIDTH, CANVAS_HEIGHT, PITCH, MATCH_SECONDS, TEAMS, FORMATION,
  TUNING, makeRng,
} from './config.js';
import { createInput, createKeyPresses } from './input.js';
import { createAudio } from './audio.js';
import { createCrowd, drawPitch, drawPlayer, drawBall } from './pitch.js';
import {
  stepBall, dribbleBall, kickBall, checkGoal, nearestPlayer,
  separatePlayers, movePlayer, tryPickup,
} from './physics.js';
import { stepAi, shootAtGoal, formationSpot } from './ai.js';
import { drawScoreboard, drawBanner, drawTitleScreen, drawFullTimeScreen } from './ui.js';
import { parseShotQuery, resetToKickoff, applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const pollKeyPresses = createKeyPresses(input);
const audio = createAudio();

function buildPlayers() {
  const players = [];
  for (const [key, team] of [['home', TEAMS.home], ['away', TEAMS.away]]) {
    FORMATION.forEach((slot, i) => {
      players.push({
        team, slot: i, role: slot.role, number: i + 1,
        x: 0, y: 0, facing: team.attacksRight ? 0 : Math.PI,
        speed: TUNING.playerSpeed, stamina: 100,
        target: null, lastTackle: -10,
      });
    });
  }
  return players;
}

function createMatch() {
  const state = {
    teams: TEAMS,
    players: buildPlayers(),
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null },
    score: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    timeLeft: MATCH_SECONDS,
    phase: 'title', // title | play | goal | fulltime
    phaseUntil: 0, // seconds left in the goal celebration
    banner: null, // { text, sub, until, color }
    goalBanner: null,
    controlled: null, // the human's player
    crowd: createCrowd(makeRng(20261207)),
    trail: [],
    aiClock: 0,
    lastStealAt: -10,
    audio,
    now: 0,
  };
  resetToKickoff(state, TEAMS.home);
  state.controlled = nearestPlayer(
    state.players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper'),
    state.ball.x, state.ball.y,
  );
  return state;
}

const state = createMatch();

// Debug handle for automated play-tests (read-only inspection in tests).
window.__sparks = state;

// --- Screenshot scenes -------------------------------------------------
const scene = parseShotQuery(window.location.search);
if (scene) applyShotScene(state, scene);

// --- Human actions -----------------------------------------------------

function switchControlled() {
  const candidates = state.players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper');
  const next = nearestPlayer(candidates, state.ball.x, state.ball.y);
  if (next) state.controlled = next;
}

function passBall() {
  const carrier = state.controlled;
  if (state.ball.owner !== carrier) return;
  const mates = state.players.filter((p) => p.team === TEAMS.home && p !== carrier);
  // Pass toward the mouse when it points at a teammate's side, else to the
  // best-placed teammate.
  let target = null;
  let bestD = Infinity;
  for (const mate of mates) {
    const d = Math.hypot(mate.x - input.mouseX, mate.y - input.mouseY);
    if (d < bestD) { bestD = d; target = mate; }
  }
  if (target && bestD < 260) {
    kickBall(state.ball, carrier.x, carrier.y, target.x, target.y, TUNING.passSpeed);
  } else {
    // Lead the furthest-forward teammate.
    const forward = [...mates].sort((a, b) => b.x - a.x)[0];
    const lead = { x: forward.x + 60, y: forward.y };
    kickBall(state.ball, carrier.x, carrier.y, lead.x, lead.y, TUNING.passSpeed);
  }
  state.ball.owner = null;
  audio.pass();
}

function shootBall() {
  const carrier = state.controlled;
  if (state.ball.owner !== carrier) return;
  const goalX = PITCH.x + PITCH.w;
  const goalY = PITCH.y + PITCH.h / 2 + (Math.random() < 0.5 ? -55 : 55);
  kickBall(state.ball, carrier.x, carrier.y, goalX, goalY, TUNING.shootSpeed, TUNING.shotRise);
  state.ball.owner = null;
  state.shots.home += 1;
  audio.kick(1);
}

function humanStep(dt) {
  const me = state.controlled;
  if (!me) return;
  // Movement.
  const sprinting = (input.sprint || input.keys.has('KeyL')) && me.stamina > 1;
  me.speed = sprinting ? TUNING.sprintSpeed : TUNING.playerSpeed;
  if (sprinting && (input.moveX !== 0 || input.moveY !== 0)) {
    me.stamina = Math.max(0, me.stamina - TUNING.sprintDrain * dt);
  } else {
    me.stamina = Math.min(100, me.stamina + TUNING.staminaRegen * dt);
  }
  movePlayer(me, input.moveX, input.moveY, dt);
  // Face the ball when standing still with it, else face movement.
  if (state.ball.owner === me && input.moveX === 0 && input.moveY === 0) {
    me.facing = 0; // toward the Azure goal
  }
  // Mouse click: pass toward the click; right-click shoots at the goal.
  if (input.mouseClicked) {
    input.mouseClicked = false;
    passBall();
  }
  if (input.mouseClickedRight) {
    input.mouseClickedRight = false;
    shootBall();
  }
  // Steal: sprint or run into the carrier to win the ball back — an active
  // challenge with a cooldown, so a standing player cannot re-steal the
  // ball the instant a tackle takes it.
  if (state.ball.owner !== null && state.ball.owner.team === TEAMS.away) {
    const carrier = state.ball.owner;
    const moving = input.moveX !== 0 || input.moveY !== 0;
    if (
      moving &&
      state.now - state.lastStealAt > 1.0 &&
      Math.hypot(me.x - carrier.x, me.y - carrier.y) < TUNING.tackleRange + TUNING.playerRadius
    ) {
      state.ball.owner = me;
      state.lastStealAt = state.now;
      audio.tackle();
    }
  }
}

function handleKeyPresses() {
  for (const code of pollKeyPresses()) {
    if (state.phase === 'title') {
      if (code === 'Enter' || code === 'Space') startMatch();
      continue;
    }
    if (state.phase === 'fulltime') {
      if (code === 'KeyR' || code === 'Enter') restartMatch();
      continue;
    }
    if (code === 'KeyQ' || code === 'Tab') switchControlled();
    if (code === 'KeyJ' || code === 'Space') passBall();
    if (code === 'KeyK') shootBall();
  }
  if (input.mouseDown && state.phase === 'title') startMatch();
}

function startMatch() {
  audio.unlock();
  audio.kickoffWhistle();
  audio.startMatchBed();
  state.phase = 'play';
  state.banner = { text: 'KICK-OFF', sub: 'Ember FC vs Azure FC', until: 2.0, color: '#ffffff' };
}

function restartMatch() {
  const fresh = createMatch();
  Object.assign(state, fresh);
  state.phase = 'play';
  audio.kickoffWhistle();
  audio.startMatchBed();
  state.banner = { text: 'KICK-OFF', sub: 'Ember FC vs Azure FC', until: 2.0, color: '#ffffff' };
}

function onGoal(scorerTeam) {
  if (scorerTeam === 'home') state.score.home += 1;
  else state.score.away += 1;
  state.phase = 'goal';
  state.phaseUntil = 3.0;
  const scorer = scorerTeam === 'home' ? TEAMS.home : TEAMS.away;
  state.goalBanner = {
    text: 'GOAL!',
    sub: `${scorer.name} score — ${state.score.home} : ${state.score.away}`,
    color: '#ffd23e',
  };
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.concededTeam = scorerTeam === 'home' ? TEAMS.away : TEAMS.home;
  audio.goalCheer();
}

function kickoffAfterGoal(concededTeam) {
  resetToKickoff(state, concededTeam);
  state.phase = 'play';
  state.goalBanner = null;
  state.controlled = nearestPlayer(
    state.players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper'),
    state.ball.x, state.ball.y,
  );
  audio.kickoffWhistle();
}

// --- The loop ----------------------------------------------------------

let lastTime = performance.now();

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  state.now += dt;

  handleKeyPresses();

  if (state.phase === 'play') {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'fulltime';
      state.ball.owner = null;
      audio.fullTimeWhistle();
      audio.stopMatchBed();
    } else {
      humanStep(dt);
      stepAi(state, dt, state.now);
      separatePlayers(state.players, state.ball);
      // Ball: dribble with its carrier, or roll free and be collected.
      if (state.ball.owner) dribbleBall(state.ball, state.ball.owner);
      else {
        stepBall(state.ball, dt);
        tryPickup(state.ball, state.players);
      }
      // Keep the human on the nearest outfield player to the ball.
      if (state.ball.owner === null || state.ball.owner.team === TEAMS.away) {
        const near = nearestPlayer(
          state.players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper'),
          state.ball.x, state.ball.y,
        );
        if (near && Math.hypot(near.x - state.controlled.x, near.y - state.controlled.y) > 260) {
          state.controlled = near;
        }
      } else if (state.ball.owner.team === TEAMS.home) {
        state.controlled = state.ball.owner;
      }
      // Ball trail for the speed read.
      state.trail.push({ x: state.ball.x, y: state.ball.y - state.ball.z });
      if (state.trail.length > 10) state.trail.shift();
      // Goal?
      const scorer = checkGoal(state.ball);
      if (scorer) onGoal(scorer);
    }
  } else if (state.phase === 'goal') {
    state.phaseUntil -= dt;
    stepBall(state.ball, dt);
    if (state.phaseUntil <= 0) {
      kickoffAfterGoal(state.concededTeam || TEAMS.home);
    }
  }

  if (state.banner) {
    state.banner.until -= dt;
    if (state.banner.until <= 0) state.banner = null;
  }

  // --- Draw ------------------------------------------------------------
  drawPitch(ctx, state, nowMs);
  for (const player of state.players) {
    drawPlayer(ctx, player, player === state.controlled, nowMs);
  }
  drawBall(ctx, state.ball, state.trail);
  drawScoreboard(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner.text, state.banner.sub, state.banner.color);
  if (state.phase === 'goal' && state.goalBanner) {
    drawBanner(ctx, state.goalBanner.text, state.goalBanner.sub, state.goalBanner.color);
  }
  if (state.phase === 'title') drawTitleScreen(ctx, state);
  if (state.phase === 'fulltime') drawFullTimeScreen(ctx, state);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
