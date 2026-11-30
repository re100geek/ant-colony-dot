export const palette = [
  '#211b19', '#30241f', '#47312a', '#5d3e32', '#714939', '#86573e',
  '#9d6749', '#b37b54', '#c79062', '#dba86e', '#f3ce91', '#f9e2b3',
  '#382d2c', '#514044', '#695154', '#846b64', '#9d8680', '#573838',
  '#4d5837', '#647444', '#839151', '#b1ae68', '#d27a64', '#a0b59a',
];

export const TILE = 8;
export const COLS = 32;
export const ROWS = 38;
export const SURFACE = 7;
export const ENTRY = 16;
export const SIZE = COLS * ROWS;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const OPEN = 1;
export const EARTH = 0;
export const DAY = 144;
export const STEP = 0.35;
export const STRIDE = 0.12;
export const OCCUPANCY = 3;
export const DIG_COST = 2;
export const DIG_TIME = 0.9;
export const DRAG_LIMIT = 12;
export const EGG_TIME = 12;
export const HATCH_TIME = 60;
export const GROW_TIME = 120;
export const OFFLINE_CAP = 8 * 3600;
export const OFFLINE_BONUS = 0.15;
export const SAVE_INTERVAL = 5;
export const FOODS = ['seed', 'leaf', 'sugar', 'nectar'];
export const index = (x, y) => y * COLS + x;
export const column = (id) => id % COLS;
export const row = (id) => Math.floor(id / COLS);
export const inside = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
export const center = (id) => [column(id) * TILE + TILE / 2, row(id) * TILE + TILE / 2];
export const nightAt = (time) => time % DAY >= 104;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export { GOODS, TIERS, ERAS, ROOMS, ROOMS as ROOM_TYPES } from './data.js';
export const COLS2 = 20;
export const ROWS2 = 12;
export const PAPER_PERIOD = 90;
export const TRADE_PERIOD = 20;
export const EXPEDITION_TIME = 60;
export const PAVED_BOOST = 1.35;
