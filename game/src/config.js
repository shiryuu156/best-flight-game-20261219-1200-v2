// One place for every number the game tunes by. The playfield is a fixed
// 1280x720 logical canvas; the renderer scales it to the window, so nothing
// below depends on the screen size. Distances are metres, speeds are m/s,
// angles are radians; the HUD converts to feet and knots for display.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step: the world advances in 60ths of a second. */
export const STEP = 1 / 60;

export const PLANE = {
  startX: 0,
  startZ: 0,
  startAlt: 95,
  startHeading: 0,
  startSpeed: 82,
  minSpeed: 34,
  maxSpeed: 132,
  accel: 26,
  drag: 0.22,
  climbRate: 0.62,
  bankMax: 0.62,
  bankRate: 2.4,
  pitchMax: 0.34,
  pitchRate: 1.9,
  turnRate: 0.42,
  stallSpeed: 46,
  sinkRate: 13,
  fuelMax: 100,
  fuelBurn: 0.34,
  fuelBurnThrottle: 0.42,
};

export const RING = {
  count: 8,
  firstZ: 420,
  spacing: 380,
  radius: 26,
  points: 100,
};

export const RUNWAY = {
  width: 26,
  length: 420,
  touchdownMaxSpeed: 80,
  rolloutDecel: 26,
  landingBonus: 200,
};

export const SCORE = {
  ringPoints: 100,
  timeParSeconds: 150,
  timeBonusPerSecond: 5,
};

export const PALETTE = {
  skyTop: '#274b8f',
  skyMid: '#7fa8d8',
  horizon: '#f7c873',
  sun: '#fff3c4',
  terrainLow: '#4f7d3c',
  terrainMid: '#6d8a45',
  terrainHigh: '#8a7a5c',
  terrainRock: '#7d7468',
  terrainSnow: '#e8ecf2',
  water: '#3f7fa8',
  runway: '#3a3f47',
  runwayLine: '#f2f2e8',
  ringNext: '#ffd34d',
  ringLater: '#57e6ff',
  ringPassed: '#8bff9e',
  planeBody: '#dfe6ee',
  planeAccent: '#e2574c',
  planeTrim: '#2c4a6e',
  hud: '#eef4ff',
  hudDim: '#b9c6da',
  hudPanel: 'rgba(10, 18, 34, 0.55)',
  warning: '#ff5a4d',
  good: '#7dff9e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** localStorage key for the best score (this browser only). */
export const BEST_KEY = 'skyline-courier.best';
