// Striker Valley — tuning and layout constants. One place holds every number the
// rest of the game reads, so balancing the match means editing this file only.
export const STEP = 1 / 60;

/** Logical pitch, in canvas pixels (canvas is 1280 x 720). */
export const PITCH = { x: 70, y: 118, w: 1140, h: 520 };
export const GOAL = { halfHeight: 72, depth: 26, crossbar: 46 };
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 7;

/** Match length in seconds (a ?duration=N query param can shorten it for a quick game). */
export const MATCH_SECONDS = 120;
/** Seconds the clock shows after a goal before the next kickoff. */
export const GOAL_PAUSE = 2.6;
/** Seconds of kickoff countdown before play resumes. */
export const KICKOFF_PAUSE = 1.0;

export const TEAMS = [
  { name: 'Harbor Gulls', short: 'GUL', color: '#2f7fe0', dark: '#1c4f96', trim: '#ffffff', kit: '#2f7fe0' },
  { name: 'Ember Foxes', short: 'FOX', color: '#e04a2f', dark: '#8f2a18', trim: '#ffd23f', kit: '#e04a2f' },
];

/** Formation spots, as fractions of the pitch (x from each team's own goal). */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.50 },
  { role: 'DF', x: 0.28, y: 0.26 },
  { role: 'DF', x: 0.28, y: 0.74 },
  { role: 'FW', x: 0.58, y: 0.32 },
  { role: 'FW', x: 0.58, y: 0.68 },
];

export const SPEEDS = {
  walk: 175,        // base running speed, px/s
  sprint: 245,      // sprinting speed, px/s
  ai: 168,          // AI outfield speed, px/s
  gk: 200,          // goalkeeper dive speed, px/s
  ballFriction: 0.55, // ball ground friction, 1/s
  ballAirDrag: 0.12,
  gravity: 900,     // ball vertical pull, px/s^2
  pass: 560,        // pass speed, px/s
  shoot: 820,       // shot speed, px/s
  dribble: 26,      // ball offset ahead of its carrier, px
};

export const STAMINA = {
  max: 100,
  sprintDrain: 20,  // per second while sprinting
  regen: 12,        // per second while not sprinting
  tiredBelow: 25,   // under this, speed drops and sprinting stops
  tiredFactor: 0.82,
};

export const TACKLE = {
  radius: 20,       // how close a defender must be to challenge the carrier
  holdTime: 0.32,   // seconds of contact before the ball is won
  cooldown: 0.9,    // seconds after a tackle before the same player can win it again
};

export const AI = {
  pressRadius: 240, // opponents inside this of the ball press the carrier
  shootRange: 330,  // AI shoots inside this of the goal
  passRange: 420,   // AI looks for a pass inside this
  reactEvery: 0.25, // seconds between AI decisions
};
