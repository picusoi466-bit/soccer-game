// Stadium Sparks — bootstrap and game loop: builds the match state, reads
// input, steps physics and AI, and draws everything in order. The match
// state lives here; every other module only reads or moves it.

import {
  CANVAS_WIDTH, CANVAS_HEIGHT, PITCH, GOAL_MOUTH, MATCH_SECONDS, TEAMS, FORMATION,
  TUNING, makeRng,
} from './config.js';
import { createInput, createKeyPresses } from './input.js';
import { createAudio } from './audio.js';
import { createCrowd, drawPitch, drawPlayer, drawBall, drawPassArrow, spawnConfetti, updateConfetti, drawConfetti } from './pitch.js';
import {
  stepBall, dribbleBall, kickBall, checkGoal, nearestPlayer,
  separatePlayers, movePlayer, tryPickup,
} from './physics.js';
import { stepAi } from './ai.js';
import { placedShot, curlShot, chipShot, playThroughBall, oneTwoPass } from './shooting.js';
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
    lastPass: null, // { from, to, at } — the last pass, for one-two returns
    shotInFlight: false, // a shot is travelling (for the near-miss wave)
    shake: 0, // screen shake, in pixels, decaying after a goal
    crowdWave: 0, // 0..1: the stands ripple after a near-miss
    netShake: 0, // 0..1: the net ripples after a goal
    confetti: [],
    hold: false, // a frozen screenshot tableau: draw, but do not step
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
if (scene) {
  applyShotScene(state, scene);
  // Staged scenes are the dossier's photographs: hide the controls hint
  // so the bottom of the frame is clean grass, not a line of tiny text.
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
}

// --- Human actions -----------------------------------------------------

function switchControlled() {
  const candidates = state.players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper');
  const next = nearestPlayer(candidates, state.ball.x, state.ball.y);
  if (next) state.controlled = next;
}

function passBall() {
  const carrier = state.controlled;
  if (state.ball.owner !== carrier) return;
  // A one-two: we just received the ball and the passer is still open —
  // return it first-time and take their marker out of the game.
  const last = state.lastPass;
  if (last && last.to === carrier && state.now - last.at < 1.5 && last.from) {
    oneTwoPass(carrier, state.ball, last.from);
    state.lastPass = { from: carrier, to: last.from, at: state.now };
    audio.pass();
    return;
  }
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
    // A through ball when the target is breaking forward into space.
    const forward = (target.x - carrier.x) * (TEAMS.home.attacksRight ? 1 : -1);
    if (forward > 40) {
      playThroughBall(carrier, state.ball, target);
    } else {
      kickBall(state.ball, carrier.x, carrier.y, target.x, target.y, TUNING.passSpeed);
      state.ball.owner = null;
    }
    state.lastPass = { from: carrier, to: target, at: state.now };
  } else {
    // Lead the furthest-forward teammate with a through ball.
    const forward = [...mates].sort((a, b) => b.x - a.x)[0];
    playThroughBall(carrier, state.ball, forward);
    state.lastPass = { from: carrier, to: forward, at: state.now };
  }
  audio.pass();
}

function shootBall() {
  const carrier = state.controlled;
  if (state.ball.owner !== carrier) return;
  const goal = { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 };
  const dist = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
  const keeper = state.players.find((p) => p.team === TEAMS.away && p.role === 'keeper');
  const keeperOffLine = keeper ? Math.hypot(keeper.x - goal.x, keeper.y - goal.y) > 70 : false;
  // Shot variety by situation: chip a keeper off his line, place it from
  // close in, curl it from distance.
  if (keeperOffLine) chipShot(carrier, state.ball, goal);
  else if (dist < 190) placedShot(carrier, state.ball, goal);
  else if (Math.random() < 0.5) curlShot(carrier, state.ball, goal);
  else placedShot(carrier, state.ball, goal);
  state.shots.home += 1;
  state.shotInFlight = true;
  audio.kick(1);
}

function humanStep(dt) {
  const me = state.controlled;
  if (!me) return;
  // Movement. Tired legs lose pace, sprinting or not.
  const tired = me.stamina < TUNING.tiredThreshold
    ? TUNING.tiredMinFactor + (1 - TUNING.tiredMinFactor) * (me.stamina / TUNING.tiredThreshold)
    : 1;
  const sprinting = (input.sprint || input.keys.has('KeyL')) && me.stamina > 1;
  me.speed = (sprinting ? TUNING.sprintSpeed : TUNING.playerSpeed) * tired;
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
  // Feel: the screen shakes, the net ripples, confetti bursts over the goal.
  state.shake = 9;
  state.netShake = 1;
  const mouthX = scorerTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfetti(state, mouthX, PITCH.y + PITCH.h / 2, Math.random, 110);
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

  // Feel decays every frame, even between phases.
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  if (state.crowdWave > 0) state.crowdWave = Math.max(0, state.crowdWave - dt * 0.55);
  if (state.netShake > 0) state.netShake = Math.max(0, state.netShake - dt * 0.8);
  if (!state.hold) updateConfetti(state, dt);

  // A frozen screenshot tableau: draw the staged scene, step nothing.
  if (state.hold) {
    drawFrame(nowMs);
    requestAnimationFrame(frame);
    return;
  }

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
      // A shot that whistles past the post: the crowd ripples in a wave.
      if (state.shotInFlight) {
        const nearLine = state.ball.x < PITCH.x + 60 || state.ball.x > PITCH.x + PITCH.w - 60;
        const outsideMouth = Math.abs(state.ball.y - (PITCH.y + PITCH.h / 2)) > GOAL_MOUTH / 2;
        if (nearLine && outsideMouth) {
          state.crowdWave = 1;
          state.shotInFlight = false;
        } else if (state.ball.owner !== null || Math.hypot(state.ball.vx, state.ball.vy) < 120) {
          state.shotInFlight = false;
        }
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

  drawFrame(nowMs);

  requestAnimationFrame(frame);
}

// --- Draw --------------------------------------------------------------
function drawFrame(nowMs) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawPitch(ctx, state, nowMs);
  // The staged pass arrow is a pitch marking: under the players, so the
  // passer and receiver stay crisp on top of it.
  drawPassArrow(ctx, state.passArrow, nowMs);
  for (const player of state.players) {
    drawPlayer(ctx, player, player === state.controlled, nowMs);
  }
  drawBall(ctx, state.ball, state.trail, state.ballScale || 1);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner.text, state.banner.sub, state.banner.color);
  if (state.phase === 'goal' && state.goalBanner) {
    drawBanner(ctx, state.goalBanner.text, state.goalBanner.sub, state.goalBanner.color);
  }
  if (state.phase === 'title') drawTitleScreen(ctx, state);
  if (state.phase === 'fulltime') drawFullTimeScreen(ctx, state);
  ctx.restore();
}

requestAnimationFrame(frame);
