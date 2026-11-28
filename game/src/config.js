// Tuning for Rimfall Isle: one floating island, one rule that eats it.
// Everything here is plain data so the other modules stay about behaviour.

export const TILE = 26;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// World grid in tiles. The island floats inside this box; outside the grid is air.
export const WORLD_W = 140;
export const WORLD_H = 100;
export const ISLE = { cx: 70, cy: 46, rx: 45, ryTop: 12, depth: 26 };

export const BLOCK = {
  AIR: 0,
  TURF: 1,
  SOIL: 2,
  STONE: 3,
  ORE: 4,
  TRUNK: 5,
  SUNSTONE: 6,
  LEAF: 7,
  SAND: 8,
  HEART: 9,
};

export const BLOCK_INFO = {
  [BLOCK.TURF]: { name: 'Turf', color: '#4d9b4f', shade: '#3a7a3d', light: '#7ac466' },
  [BLOCK.SOIL]: { name: 'Soil', color: '#8a5c3c', shade: '#6b452d', light: '#a9744e' },
  [BLOCK.STONE]: { name: 'Stone', color: '#6b7185', shade: '#525868', light: '#8b92a6' },
  [BLOCK.ORE]: { name: 'Ember ore', color: '#7a6a6a', shade: '#5d5050', light: '#d9913a' },
  [BLOCK.TRUNK]: { name: 'Bark', color: '#6d4b33', shade: '#543825', light: '#8a6447' },
  [BLOCK.SUNSTONE]: { name: 'Sunstone', color: '#ffd35c', shade: '#c99a2c', light: '#fff3bd' },
  [BLOCK.LEAF]: { name: 'Canopy', color: '#2f7a55', shade: '#225c40', light: '#469a6d' },
  [BLOCK.SAND]: { name: 'Sand', color: '#d6b77c', shade: '#a98a54', light: '#eed8a4' },
  [BLOCK.HEART]: { name: 'Heart-stone', color: '#d94f9a', shade: '#9c2f6c', light: '#ff8fc4' },
};

export const TIMING = {
  crumbleEvery: 20, // seconds between rim breaks
  crumbleWarmup: 22, // first break is a touch later so the start feels calm
  seedRoot: 2.4, // seed becomes turf after this
  seedGrow: 1.7, // then pushes a new block this often
  seedMax: 5, // blocks a single seed can grow
  sandTick: 0.085, // falling sand step
};

export const PHYS = {
  gravity: 58,
  moveSpeed: 8.4,
  accel: 70,
  jump: 16.4,
  maxFall: 44,
  width: 0.72,
  height: 1.7,
  reach: 5.4,
};

export const START_INVENTORY = { [BLOCK.STONE]: 18, [BLOCK.TURF]: 10, [BLOCK.SAND]: 6, seed: 6 };

// Hotbar: three block kinds plus seeds. Slot 0 is selected at spawn.
export const HOTBAR = [
  { kind: 'block', id: BLOCK.STONE, key: '1' },
  { kind: 'block', id: BLOCK.TURF, key: '2' },
  { kind: 'block', id: BLOCK.SAND, key: '3' },
    { kind: 'seed', id: 10, key: '4' },
];

export const GOAL_SUNSTONES = 6;

export const SKY = {
  top: '#0e1530',
  mid: '#26345e',
  low: '#6b6288',
  horizon: '#c98a83',
  cloud: 'rgba(226, 214, 236, 0.14)',
  star: 'rgba(235, 240, 255, 0.75)',
};
