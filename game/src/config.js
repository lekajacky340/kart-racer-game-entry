// EMBERFALL GP — KART EDITION: the kart roster, race setup and palette.
// One kart each, one job each: name, colour, silhouette, mass, top speed,
// grip. Light karts launch fast and get knocked about; heavy karts hold
// their line. The numbers below are the whole balance sheet.
export const LAPS = 3;
export const KART_COUNT = 5;
export const TRACK_WIDTH = 96;
export const KERB_WIDTH = 14;
export const WORLD_W = 2600;
export const WORLD_H = 1500;
export const VIEW_W = 1280;
export const VIEW_H = 480;

// The five karts on the grid. The player is EMBER, index 0.
export const KARTS = [
  { name: 'EMBER', color: '#ff7a1a', dark: '#b34d00', shape: 'wedge', mass: 1.0, topSpeed: 430, accel: 440, grip: 1.0, player: true },
  { name: 'NOVA', color: '#19c8c8', dark: '#0a7a7a', shape: 'beetle', mass: 0.85, topSpeed: 415, accel: 480, grip: 0.95 },
  { name: 'BOULDER', color: '#9b6bff', dark: '#5e34b3', shape: 'pickup', mass: 1.25, topSpeed: 445, accel: 390, grip: 1.06 },
  { name: 'WISP', color: '#ffd21f', dark: '#b38f00', shape: 'teardrop', mass: 0.9, topSpeed: 425, accel: 460, grip: 1.0 },
  { name: 'COMET', color: '#37d67a', dark: '#1d8a46', shape: 'wedge', mass: 1.05, topSpeed: 435, accel: 430, grip: 0.98 },
];

// Item boxes sit at these progress fractions around the loop, two lanes each.
export const ITEM_BOX_FRACTIONS = [0.12, 0.28, 0.45, 0.62, 0.78, 0.92];
export const ITEM_BOX_RESPAWN = 6; // seconds

// Boost: Shift adds speed while the heat meter climbs; at 100 it locks.
export const BOOST_TOP_MULT = 1.55;
export const BOOST_HEAT_RATE = 42; // per second while boosting
export const BOOST_COOL_RATE = 30; // per second while not boosting
export const BOOST_LOCK_TIME = 2.5; // seconds of smoke and no boost

// Drafting: inside the cone behind a rival you go faster and see wind lines.
export const DRAFT_DIST = 150;
export const DRAFT_ANGLE = 0.55; // radians off the rival's heading
export const DRAFT_MULT = 1.08;

// Rubber band: the field never spreads out. Per second, a kart's top speed
// moves toward the leader's pace by this much per metre it trails.
export const RUBBER_PER_METRE = 0.12;
export const RUBBER_MAX = 26;

export const PALETTE = {
  skyTop: '#2b1a3e',
  skyBottom: '#7a3b2e',
  canyonFar: '#4a2c4d',
  canyonNear: '#33203a',
  grass: '#8a6d2f',
  grassDark: '#77591f',
  asphalt: '#2b2b33',
  asphaltEdge: '#e8e4da',
  kerbRed: '#d23b2e',
  kerbWhite: '#f2ede2',
  gridWhite: '#f2ede2',
  hudBg: 'rgba(12, 8, 20, 0.72)',
  hudText: '#ffe9b0',
  hudAccent: '#ff7a1a',
};
