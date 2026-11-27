// One place for every number the game tunes by: the world, the trimotor, the
// mission and the dusk palette. Nothing here reads the network or the clock.
export const STEP = 1 / 60;
export const BEST_KEY = 'night-mail-best';

// --- The world: Lembah Barisan, a river valley between two ridges, 1934 ---
export const VALLEY_HALF = 340; // ridges crest near |x| = 340
export const COURSE_END = 5600; // metres of valley flown, runway at the far end
export const RUNWAY = { z0: 5200, z1: 5560, halfWidth: 14, centreX: 0 };

// --- The aeroplane: a 1930s trimotor mail plane, "Kancil" ---
export const PLANE = {
  maxSpeed: 62, // m/s at full throttle
  minFlySpeed: 17, // below this the wings stop flying and she sinks
  climbRate: 9, // m/s at full pitch up and full speed
  turnRate: 0.42, // rad/s of heading at full bank and full speed
  bankRate: 2.4, // how fast the bank answers the stick, per second
  pitchRate: 1.9,
  throttleRate: 0.55, // throttle travel per second
  fuelDrain: 1.6, // percent per second at full throttle
  ringFuel: 10, // percent a beacon ring gives back
  startFuel: 100,
  startSpeed: 34,
  startAlt: 78,
  crashDamage: 100,
  grazeDamage: 34,
  hardLandingDamage: 50,
};

// --- The mission: three legs, one sortie, dawn at 06:00 ---
// Beacon Hop: fly through every lit ring in order. Rings 1-5 cross the open
// valley, rings 6-8 thread the windy pass, then land on the valley strip.
export const RINGS = [
  { z: 700, x: -70, y: 92, r: 26, points: 100 },
  { z: 1300, x: 55, y: 108, r: 26, points: 100 },
  { z: 1900, x: -40, y: 76, r: 26, points: 100 },
  { z: 2500, x: 85, y: 112, r: 26, points: 100 },
  { z: 3100, x: -15, y: 88, r: 26, points: 100 },
  { z: 3700, x: 20, y: 96, r: 22, points: 150 },
  { z: 4100, x: -25, y: 118, r: 22, points: 150 },
  { z: 4500, x: 5, y: 84, r: 22, points: 150 },
];
export const LAND_POINTS = 500;
export const TIME_BONUS_MAX = 300;

// --- Dusk palette: one world, indigo sky to amber horizon, teal valley ---
export const PALETTE = {
  skyTop: '#141a33',
  skyMid: '#3a3160',
  skyLow: '#7a4a63',
  horizon: '#e8a04c',
  sunCore: '#ffd9a0',
  star: '#e8ecff',
  ridgeFar: '#4b3f6e',
  ridgeMid: '#3a2f56',
  ridgeNear: '#2c2344',
  snow: '#cfc8e6',
  valleyFloor: '#2c4a3f',
  valleyHigh: '#5b4a5e',
  river: '#e8a04c',
  riverDark: '#8a5a3a',
  runway: '#23232c',
  runwayLight: '#ffb347',
  ring: '#ffb347',
  ringPass: '#ff7a4c',
  planeCream: '#e8dcc0',
  planeRed: '#a63a2e',
  planeDark: '#2a2118',
  panel: '#171208',
  panelEdge: '#3a2c14',
  brass: '#ffb347',
  brassDim: '#8a6a3a',
  text: '#f2e8d5',
  textDim: '#b8a888',
  danger: '#ff5a3c',
  good: '#7ac74f',
};

// --- The instrument panel: layout in fractions of the canvas ---
export const PANEL = { heightFrac: 0.19, margin: 14 };
