// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Pip the turkey runs from left to right through three stages — Farmyard, Barn, Kitchen —
// and escapes when the distance goal is reached. The farmer chases from behind: stumbles
// and being spotted let him close in, clean running and corn let Pip pull away.

export const FIELD = { width: 1280, height: 720, groundY: 620, horizonY: 380 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres to the woods. Crossing it ends the run with an escape. */
export const ESCAPE_DISTANCE = 1500;

/** Stage boundaries, in metres of distance run. */
export const STAGES = [
  { name: 'Farmyard', from: 0, to: 500 },
  { name: 'Barn', from: 500, to: 1000 },
  { name: 'Kitchen', from: 1000, to: ESCAPE_DISTANCE },
];

export const TURKEY = {
  x: 300,
  width: 64,
  height: 56,
  /** Pixels per second the world scrolls at the base run. */
  baseSpeed: 300,
  sprintSpeed: 420,
  slowSpeed: 190,
  /** Upward speed when a jump starts, and how hard gravity pulls back down. */
  jumpSpeed: 880,
  gravity: 1350,
  /** A jump pressed shortly before landing still counts; holding jump jumps a little higher. */
  coyoteTime: 0.12,
  jumpCut: 1.6,
  /** Seconds of flashing safety after a stumble. */
  invulnerable: 1.6,
  /** How many metres one pixel of scroll is worth. */
  metresPerPixel: 0.055,
};

export const LIVES = 3;

export const FARMER = {
  /** Gap in pixels between the farmer and the turkey when the run starts. */
  startGap: 210,
  /** The farmer catches Pip when the gap closes to this. */
  catchGap: 52,
  /** The widest the gap ever grows: the farmer never falls that far behind. */
  maxGap: 340,
  /** Pixels the gap closes when Pip stumbles into something. */
  stumbleCost: 68,
  /** Pixels the gap closes when the farmer spots Pip out in the open. */
  spottedCost: 26,
  /** Pixels of gap Pip regains per second of clean running. */
  recoverRate: 9,
  /** Pixels of gap Pip regains per corn cob eaten. */
  cornReward: 6,
  /** How long the farmer searches a haystack before giving up, in seconds. */
  searchTime: 2.4,
  /** How long the "spotted" alarm lasts, in seconds. */
  alarmTime: 1.2,
};

/** Obstacle kinds. Fences, hay bales and puddles are jumped; the oven and the falling knife
 * live in the kitchen; the rolling pin rolls at Pip; the hanging pan swings in the barn. */
export const KIND_FENCE = 0;
export const KIND_HAYBALE = 1;
export const KIND_PUDDLE = 2;
export const KIND_OVEN = 3;
export const KIND_KNIFE = 4;
export const KIND_PIN = 5;
export const KIND_PAN = 6;

export const OBSTACLE = {
  /** Seconds between spawns at stage 1, shrinking as the stages get harder. */
  interval: [0.95, 0.8, 0.66],
  intervalJitter: 0.45,
  /** Points for clearing an obstacle without touching it. */
  clearPoints: 5,
  sizes: {
    [KIND_FENCE]: { width: 26, height: 74 },
    [KIND_HAYBALE]: { width: 74, height: 58 },
    [KIND_PUDDLE]: { width: 96, height: 16 },
    [KIND_OVEN]: { width: 96, height: 120 },
    [KIND_KNIFE]: { width: 34, height: 78 },
    [KIND_PIN]: { width: 84, height: 22 },
    [KIND_PAN]: { width: 56, height: 36 },
  },
};

/** Pickup kinds: corn is common, pumpkin is worth more, the golden feather is rare. */
export const KIND_CORN = 0;
export const KIND_PUMPKIN = 1;
export const KIND_FEATHER = 2;

export const PICKUP = {
  interval: 1.15,
  intervalJitter: 0.9,
  points: { [KIND_CORN]: 10, [KIND_PUMPKIN]: 25, [KIND_FEATHER]: 50 },
  /** How high above the ground (or in the air, for a jump reward) a pickup floats. */
  heights: { [KIND_CORN]: 0, [KIND_PUMPKIN]: 0, [KIND_FEATHER]: 130 },
};

/** Hiding spots: haystacks in the farmyard and barn, a flour sack in the kitchen.
 * Ducking inside one while the farmer is searching makes him give up and fall back. */
export const HIDE = {
  interval: 4.2,
  intervalJitter: 2.2,
  width: 96,
  height: 92,
};

/** How far apart, in pixels, two obstacles must be: a full jump carries Pip about 330 px,
 * so anything closer lands him on the second obstacle before he can jump again. */
export const MIN_OBSTACLE_GAP = 460;

/** How many obstacles, pickups and hiding spots can exist at once; pools are allocated once. */
export const POOL_SIZE = 48;

export const PALETTE = {
  backdrop: '#241408',
  skyTop: '#f7b267',
  skyMid: '#f4845f',
  skyLow: '#e85d3d',
  sun: '#ffd97a',
  cloud: '#ffe8c2',
  hillsFar: '#a8542e',
  hillsNear: '#7c3f21',
  barnRed: '#8f2d1e',
  barnRoof: '#5e1f14',
  kitchenWall: '#c98f4e',
  kitchenFloor: '#8a5a2b',
  ground: '#6b4423',
  grass: '#c98a2e',
  leaves: ['#d2691e', '#e8a33c', '#b5442a'],
  fence: '#7a4a26',
  turkeyBody: '#8a5230',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#b5442a'],
  turkeyHead: '#e8e0d0',
  turkeyWattle: '#e5534b',
  turkeyLeg: '#e8a33c',
  farmerHat: '#5e3a1a',
  farmerShirt: '#3e6b8e',
  farmerOveralls: '#2e4a6b',
  farmerSkin: '#e8b98a',
  ovenBody: '#4a4a52',
  ovenDoor: '#2e2e36',
  ovenFire: '#ff9a3d',
  knifeBlade: '#d7dce3',
  knifeHandle: '#3a2a1a',
  pinWood: '#c98f4e',
  panMetal: '#5a5a64',
  corn: '#f2c94c',
  pumpkin: '#e8722a',
  feather: '#ffd94d',
  hay: '#e8c25a',
  panel: '#2b1a0c',
  panelEdge: '#e8a33c',
  text: '#fff3dd',
  muted: '#e8c9a0',
  danger: '#ff5a3c',
  good: '#9ed66b',
  hudBack: 'rgba(43, 26, 12, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
