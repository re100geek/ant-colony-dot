import { SIZE, COLS, ROWS, SURFACE, OPEN, ROOM_TYPES, FOODS, OCCUPANCY, HATCH_TIME, GROW_TIME, row } from './config.js';
import { createWorld, roomTiles, adjacent } from './world.js';
import { createAnt, startingAnts } from './ants.js';
import { offlineReward, storageLimit } from './economy.js';

export const SAVE_KEY = 'antColonyDot.save.v1';
const VERSION = 1;
const finite = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;
const integer = (value, low, high) => Number.isInteger(value) && finite(value, low, high);

export function encodeTiles(tiles) {
  const runs = [];
  let count = 0;
  let value = tiles[0];
  for (const tile of tiles) {
    if (tile !== value) {
      runs.push(count, value);
      value = tile;
      count = 0;
    }
    count++;
  }
  runs.push(count, value);
  return runs;
}

export function decodeTiles(runs) {
  if (!Array.isArray(runs) || runs.length % 2 || runs.length > SIZE * 2) throw Error('tiles');
  const tiles = new Uint8Array(SIZE);
  let offset = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const [count, value] = [runs[i], runs[i + 1]];
    if (!integer(count, 1, SIZE - offset) || !integer(value, 0, 1)) throw Error('run');
    tiles.fill(value, offset, offset + count);
    offset += count;
  }
  if (offset !== SIZE) throw Error('length');
  return tiles;
}

export function createGame() {
  return {
    world: createWorld(), ants: startingAnts(), young: [], seeds: 160, time: 0,
    antSerial: 8, eggClock: 0, generation: 0, milestones: { ants: false, rooms: false },
    settings: { speed: 1, sound: false, language: 'en', paused: false },
  };
}

function checkedRooms(rooms, tiles) {
  if (!Array.isArray(rooms) || rooms[0]?.type !== 'queen' || rooms.length > SIZE / 6) throw Error('rooms');
  const occupied = new Set();
  for (const [i, room] of rooms.entries()) {
    if (!room || !Object.hasOwn(ROOM_TYPES, room.type) || (i && room.type === 'queen') ||
        !integer(room.x, 0, COLS - 3) || !integer(room.y, SURFACE, ROWS - 2) ||
        !integer(room.level, 1, 5) || !integer(room.stock, 0, 8)) throw Error('room');
    const spots = roomTiles(room.x, room.y);
    if (room.id !== spots[0]) throw Error('room id');
    for (const tile of spots) {
      if (tiles[tile] !== OPEN || occupied.has(tile)) throw Error('room tile');
      occupied.add(tile);
    }
  }
  return rooms;
}

function checkedAnts(ants, tiles) {
  if (!Array.isArray(ants) || !ants.length || ants.length > SIZE * OCCUPANCY) throw Error('ants');
  const ids = new Set();
  const spots = new Uint16Array(SIZE);
  return ants.map(({ id, role, tile, facing, cargo }) => {
    if (!integer(id, 0, 1e9) || ids.has(id) || !['worker', 'soldier'].includes(role) ||
        tiles[tile] !== OPEN || ++spots[tile] > OCCUPANCY) throw Error('ant');
    ids.add(id);
    const ant = createAnt(id, tile, role);
    if (cargo && FOODS.includes(cargo.kind) && integer(cargo.value, 1, 3)) ant.cargo = cargo;
    ant.facing = facing === -1 ? -1 : 1;
    return ant;
  });
}

function restoreSurface(state, data) {
  const { world } = state;
  if (Array.isArray(data.foods)) {
    const ids = new Set();
    world.foods = data.foods.slice(0, 12).filter((food) => {
      if (!food || !integer(food.id, 0, 1e9) || ids.has(food.id) ||
          !integer(food.tile, 0, SIZE - 1) || row(food.tile) !== SURFACE - 1 ||
          !FOODS.includes(food.kind) || !integer(food.amount, 1, 4) ||
          !finite(food.priority, 0, 1e12)) return false;
      ids.add(food.id);
      return true;
    });
  }
  world.foodSerial = Math.max(3, ...world.foods.map((food) => food.id + 1),
    integer(data.foodSerial, 3, 1e9) ? data.foodSerial : 3);
  world.nextFood = finite(data.nextFood, 0, 1e12) ? data.nextFood : state.time + 38;
  world.nextRaid = finite(data.nextRaid, 0, 1e12) ? data.nextRaid : state.time + 210;
  if (!Array.isArray(data.jobs)) return;
  const queued = new Set();
  for (const tile of data.jobs.slice(0, SIZE)) {
    if (!integer(tile, SURFACE * COLS, SIZE - 1) || world.tiles[tile] === OPEN || queued.has(tile)) continue;
    if (!adjacent(tile).some((id) => world.tiles[id] === OPEN || queued.has(id))) continue;
    world.jobs.push({ tile, elapsed: 0, workers: 0 });
    queued.add(tile);
  }
}

function restore(data) {
  if (data.version !== VERSION || !integer(data.seed, 0, 2147483647) ||
      !finite(data.time, 0, 1e12) || !finite(data.savedAt, 0, 1e15)) throw Error('version');
  const state = createGame();
  const world = createWorld(data.seed);
  world.tiles = decodeTiles(data.tiles);
  world.rooms = checkedRooms(data.rooms, world.tiles);
  state.world = world;
  state.time = data.time;
  state.ants = checkedAnts(data.ants, world.tiles);
  state.antSerial = Math.max(...state.ants.map((ant) => ant.id)) + 1;
  state.seeds = finite(data.seeds, 0, storageLimit(world)) ? data.seeds : 160;
  if (Array.isArray(data.young)) {
    state.young = data.young.slice(0, SIZE).filter((item) => finite(item?.age, 0, HATCH_TIME + GROW_TIME));
  }
  state.generation = finite(data.generation, 0, 60) ? data.generation : 0;
  state.eggClock = finite(data.eggClock, 0, 12) ? data.eggClock : 0;
  state.milestones = { ants: data.milestones?.ants === true, rooms: data.milestones?.rooms === true };
  const { speed, sound, language, paused } = data.settings ?? {};
  state.settings = {
    speed: [1, 2, 4].includes(speed) ? speed : 1, sound: sound === true,
    language: language === 'ko' ? 'ko' : 'en', paused: paused === true,
  };
  restoreSurface(state, data);
  return state;
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: createGame() };
    const data = JSON.parse(raw);
    const state = restore(data);
    const reward = offlineReward(state, (Date.now() - data.savedAt) / 1000);
    return { state, reward };
  } catch {
    return { state: createGame(), message: 'saveRecovered' };
  }
}

export function saveGame(state, existingOnly = false) {
  const { world } = state;
  const data = {
    version: VERSION, savedAt: Date.now(), seed: world.seed, tiles: encodeTiles(world.tiles),
    rooms: world.rooms, ants: state.ants.map(({ id, role, tile, facing, cargo }) => ({ id, role, tile, facing, cargo })),
    jobs: world.jobs.map((job) => job.tile), foods: world.foods, foodSerial: world.foodSerial,
    nextFood: world.nextFood, nextRaid: world.nextRaid, seeds: state.seeds, young: state.young,
    time: state.time, eggClock: state.eggClock, generation: state.generation,
    settings: state.settings, milestones: state.milestones,
  };
  try {
    if (existingOnly && localStorage.getItem(SAVE_KEY) === null) return false;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
