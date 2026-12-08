// Street Kings 3v3 — tuning constants. One job: every number the game balances on.
export const PITCH = {
  W: 960, H: 560,           // logical pitch size (canvas scales to fit)
  MARGIN: 46,               // pitch edge inside the canvas frame
  GOAL_W: 14,               // goal mouth depth drawn outside the line
  GOAL_H: 150,              // goal mouth height
  CENTER_R: 62,             // centre circle radius
  BOX_W: 120, BOX_H: 260,   // penalty-area box
  ARC_R: 70,                // penalty arc radius
};

export const MATCH = {
  DURATION_S: 90,           // 90-second arcade matches
  SHOOTOUT_ROUNDS: 5,       // best-of-5 kicks, then sudden death
  GOAL_PAUSE_S: 2.6,        // celebration freeze after a goal
  KICKOFF_PAUSE_S: 1.1,
};

export const TEAMS = {
  home: { name: 'STREET KINGS', short: 'SK', shirt: '#f7c948', shorts: '#151515', trim: '#151515', keeper: '#ff5a3c' },
  away: { name: 'PURPLE HAZE', short: 'PH', shirt: '#7b4dff', shorts: '#2b1a4d', trim: '#e8e4ff', keeper: '#19c37d' },
};

export const PLAYER = {
  RADIUS: 15,
  WALK: 235,                // px/s
  SPRINT: 330,
  ACCEL: 2600,
  FRICTION: 5.2,
  STAMINA_MAX: 100,
  SPRINT_DRAIN: 34,         // per second while sprinting
  STAMINA_REGEN: 16,
  SLIDE_SPEED: 520,
  SLIDE_TIME: 0.34,
  SLIDE_COOLDOWN: 1.4,
  STEAL_R: 26,
  KICKOFF_SPOTS: [          // [x, y] per outfield slot, home attacks right
    { x: 300, y: 280 },
    { x: 420, y: 160 },
    { x: 420, y: 400 },
  ],
};

export const BALL = {
  RADIUS: 8,
  FRICTION: 1.15,           // exponential damping per second
  MAX_SPEED: 980,
  DRIBBLE_R: 24,            // carrier keeps the ball this far ahead
  PASS_SPEED: 560,
  SHOT_SPEED: 760,
  POWER_SHOT_SPEED: 940,
  CURL: 260,                // lateral accel while a curled shot flies
  BOUNCE: 0.55,             // wall bounce factor
};

export const AI = {
  PRESS_DIST: 150,          // chase the carrier inside this range
  SHOOT_DIST: 250,          // AI shoots on sight inside this range
  PASS_CHANCE: 0.55,        // AI pass instead of dribble when pressed
  REACT_S: 0.18,            // decision tick
  KEEPER_REACT: 0.9,        // keeper dive speed factor
};

export const CROWD = {
  ROWS: 3,
  COLS: 34,
  WAVE_SPEED: 2.2,
};

export const COLORS = {
  grassA: '#3da33d',
  grassB: '#379637',
  line: 'rgba(255,255,255,0.92)',
  stand: '#232a38',
  standTop: '#2e3850',
  ball: '#f5f5f0',
  ballShadow: 'rgba(0,0,0,0.35)',
  hudBg: 'rgba(10,14,24,0.82)',
  hudText: '#ffffff',
  accent: '#f7c948',
};
