// Stadium Sparks — configuration: pitch, teams, rules, tuning.
// One place for every number the rest of the game reads, so a tune never
// means hunting through the physics or the AI.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;

// The pitch rectangle (the playing surface inside the stands).
export const PITCH = { x: 96, y: 96, w: 1088, h: 608 };
export const GOAL_MOUTH = 190; // height of the goal opening, centred on midline
export const GOAL_DEPTH = 34; // how far the net sticks out past the line
export const MATCH_SECONDS = 120; // a 2-minute match
export const PLAYERS_PER_TEAM = 5;

// Colours.
export const COLORS = {
  grassLight: '#3da244',
  grassDark: '#358f3c',
  line: 'rgba(255,255,255,0.92)',
  homeKit: '#e8442e', // Ember FC — red-orange
  homeTrim: '#ffd23e',
  awayKit: '#2e6fe8', // Azure FC — blue
  awayTrim: '#ffffff',
  ball: '#ffffff',
  ballPanel: '#1c1c1c',
  crowd: ['#f2c14e', '#e86a92', '#7ec8e3', '#ffffff', '#ff8c42', '#9b7ede'],
};

// The two teams. `attacksRight` says which goal a team shoots at.
export const TEAMS = {
  home: {
    name: 'Ember FC',
    short: 'EMB',
    kit: COLORS.homeKit,
    trim: COLORS.homeTrim,
    attacksRight: true,
  },
  away: {
    name: 'Azure FC',
    short: 'AZU',
    kit: COLORS.awayKit,
    trim: COLORS.awayTrim,
    attacksRight: false,
  },
};

// Formation slots as fractions of the pitch, measured from the team's own
// goal line (u) toward the opponent goal and across the pitch (v).
// [goalkeeper, left back, right back, midfielder, striker]
export const FORMATION = [
  { u: 0.04, v: 0.50, role: 'keeper' },
  { u: 0.28, v: 0.22, role: 'defender' },
  { u: 0.28, v: 0.78, role: 'defender' },
  { u: 0.52, v: 0.50, role: 'midfielder' },
  { u: 0.72, v: 0.50, role: 'striker' },
];

// Movement and ball tuning.
export const TUNING = {
  playerSpeed: 235,
  sprintSpeed: 325,
  sprintDrain: 32, // stamina per second while sprinting
  staminaRegen: 16, // stamina per second otherwise
  playerRadius: 15,
  ballRadius: 9,
  ballFriction: 0.92, // velocity kept per 1/60s step (rolling drag)
  ballStopSpeed: 12,
  dribbleDistance: 24, // ball sits this far ahead of its carrier
  passSpeed: 560,
  throughBallSpeed: 660, // a ball slipped into space ahead of a runner
  shootSpeed: 880,
  shotRise: 46, // visual height a shot climbs to (pixels)
  chipRise: 95, // a lobbed chip climbs high over the keeper
  curlRise: 62, // a curling shot climbs toward the top corner
  curlBend: 300, // lateral acceleration bending a curling shot (px/s^2)
  tackleRange: 26,
  tackleCooldown: 0.9, // seconds between steal attempts
  keeperSpeed: 250,
  keeperClaimRange: 130, // how far a keeper comes out to claim a cross
  aiReaction: 0.12, // seconds between AI decisions
  aiSprintDrain: 26, // stamina per second an AI player spends sprinting
  aiStaminaRegen: 12, // stamina per second an AI player recovers
  tiredThreshold: 30, // below this stamina a player slows down
  tiredMinFactor: 0.62, // speed left at zero stamina
};

// A tiny deterministic RNG (mulberry32) so screenshot scenes are repeatable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
