// Tuning constants for EMBER CIRCUIT: every number that decides how the game feels lives here,
// so a car's character or a track's surface is one line to change, never a hunt through physics.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const RACE_LAPS = 3;
export const OPPONENT_COUNT = 7;
export const COUNTDOWN_SECONDS = 3;
export const STEP = 1 / 60;

// How far the camera sits back, and how much it pulls away as the car gets faster.
export const CAMERA_BASE_ZOOM = 0.92;
export const CAMERA_SPEED_ZOOM = 0.62;

// The four cars: each trades top speed against acceleration, grip and drift, so no car is
// simply best and each one plays differently through the same corners.
export const CARS = [
  {
    id: 'comet',
    name: 'COMET GT',
    blurb: 'Balanced all-rounder',
    color: '#e8443a',
    accent: '#ffd23e',
    topSpeed: 430,
    accel: 300,
    grip: 7.5,
    driftGrip: 1.4,
    steerRate: 2.9,
    shape: 'coupe',
  },
  {
    id: 'vortex',
    name: 'VORTEX R',
    blurb: 'Top speed, nervous tail',
    color: '#2f7fe0',
    accent: '#7fe3ff',
    topSpeed: 480,
    accel: 265,
    grip: 6.4,
    driftGrip: 1.1,
    steerRate: 2.6,
    shape: 'formula',
  },
  {
    id: 'badger',
    name: 'BADGER 4x4',
    blurb: 'Grips anything, slow top end',
    color: '#3fae5a',
    accent: '#e8f5c8',
    topSpeed: 395,
    accel: 330,
    grip: 9.5,
    driftGrip: 2.2,
    steerRate: 3.2,
    shape: 'boxy',
  },
  {
    id: 'ember',
    name: 'EMBER DRIFT',
    blurb: 'Slides on demand, boosts out',
    color: '#ff8c1a',
    accent: '#3a2a1a',
    topSpeed: 445,
    accel: 285,
    grip: 6.0,
    driftGrip: 0.8,
    steerRate: 3.1,
    shape: 'wide',
  },
];

// Physics shared by every car.
export const PHYSICS = {
  brakeForce: 620,
  reverseTopSpeed: 140,
  drag: 0.1,
  offTrackDrag: 1.6,
  offTrackTopSpeedFactor: 0.5,
  driftSteerBoost: 1.45,
  driftChargeRate: 0.9,
  driftMinCharge: 0.35,
  boostAccelFactor: 1.6,
  boostTopSpeedFactor: 1.15,
  wallScrapeSlowdown: 0.985,
  aiRubberBand: 0.09,
};

// The three tracks: name, surface, palette and the control points their centreline is drawn
// through. The geometry itself (splines, checkpoints, nearest point) lives in tracks.js.
export const TRACKS = [
  {
    id: 'ember-dusk',
    name: 'EMBER DUSK',
    blurb: 'Hairpin + S-curves at sunset',
    surface: 'asphalt',
    width: 132,
    grass: '#3d6b35',
    grassDark: '#33592d',
    asphalt: '#3a3f4a',
    asphaltLight: '#454b59',
    edge: '#e8e4d8',
    curbA: '#d8443a',
    curbB: '#f2ede0',
    sky: '#2b1e33',
  },
  {
    id: 'old-town',
    name: 'OLD TOWN SPRINT',
    blurb: 'Tight 90-degree street circuit',
    surface: 'street',
    width: 118,
    grass: '#5c5a52',
    grassDark: '#4c4a44',
    asphalt: '#41454f',
    asphaltLight: '#4b505c',
    edge: '#f2c94c',
    curbA: '#f2c94c',
    curbB: '#41454f',
    sky: '#1c2733',
  },
  {
    id: 'dust-bowl',
    name: 'DUST BOWL',
    blurb: 'Fast sweepers on loose dirt',
    surface: 'dirt',
    width: 150,
    grass: '#8a6b3f',
    grassDark: '#77592f',
    asphalt: '#6e5136',
    asphaltLight: '#7d5e40',
    edge: '#e8dcc0',
    curbA: '#e8dcc0',
    curbB: '#8a6b3f',
    sky: '#33241a',
  },
];
