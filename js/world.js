import { seasonAt, showers } from './ecology.js';
import {
  COLS, ROWS, SURFACE, ENTRY, SIZE, OPEN, EARTH, DIG_TIME, DIG_COST, ROOM_TYPES,
  FOODS, index, column, row, inside,
} from './config.js';

export function noise(seed, x, y) {
  let n = Math.imul(x ^ seed, 374761393) + Math.imul(y, 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const neighbors = Array.from({ length: SIZE }, (_, id) => {
  const x = column(id);
  const y = row(id);
  return [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]]
    .filter(([a, b]) => inside(a, b)).map(([a, b]) => index(a, b));
});

export function adjacent(id) {
  return neighbors[id] ?? [];
}

export function roomTiles(x, y) {
  return [index(x, y), index(x + 1, y), index(x + 2, y),
    index(x, y + 1), index(x + 1, y + 1), index(x + 2, y + 1)];
}

export function createWorld(seed = Math.floor(Math.random() * 2147483647)) {
  const tiles = new Uint8Array(SIZE);
  tiles.fill(OPEN, index(0, SURFACE - 1), index(0, SURFACE));
  for (let y = SURFACE; y <= 10; y++) tiles[index(ENTRY, y)] = OPEN;
  const rooms = [{ id: index(15, 11), x: 15, y: 11, type: 'queen', level: 1, stock: 0 }];
  for (const tile of roomTiles(15, 11)) tiles[tile] = OPEN;
  return {
    seed, tiles, paved: new Uint8Array(SIZE), pavedCount: 0, modules: [], rooms, jobs: [], particles: [], rejected: null, revision: 0, changes: [],
    foods: [14, 16, 18].map((x, id) => ({
      id, tile: index(x, SURFACE - 1), kind: FOODS[id], amount: 2, priority: 0,
    })),
    nextFood: 38, foodSerial: 3, emergency: null, nextEmergency: 140, hadMold: false,
  };
}

export function roomAt(world, tile) {
  const x = column(tile);
  const y = row(tile);
  return world.rooms.find((room) => x >= room.x && x < room.x + 3 && y >= room.y && y < room.y + 2);
}

export function roomSpot(room) {
  return index(room.x + 1, room.y);
}

export function queueDig(world, tile, seeds) {
  if (row(tile) < SURFACE || tile >= SIZE || tile < 0 || world.tiles[tile] === OPEN) return null;
  if (world.jobs.some((job) => job.tile === tile)) return null;
  if (!adjacent(tile).some((id) => world.tiles[id] === OPEN || world.jobs.some((job) => job.tile === id))) {
    return 'disconnected';
  }
  if (seeds < DIG_COST) return 'poor';
  world.jobs.push({ tile, elapsed: 0, workers: 0 });
  return 'queued';
}

export function markTile(world, tile) {
  world.changes.push(tile, ...adjacent(tile));
}

export function rejectTile(world, tile, time) {
  world.rejected = { tile, until: time + 0.8 };
}

export function advanceDig(world, dt, time, emit, speed=1) {
  const job = world.jobs[0];
  if (!job || !job.workers) return;
  job.elapsed += dt * speed * (job.workers === 2 ? 1.35 : 1);
  if (job.elapsed < DIG_TIME) return;
  world.tiles[job.tile] = OPEN;
  world.jobs.shift();
  world.revision++;
  markTile(world, job.tile);
  burst(world, job.tile, time, 'dust');
  emit('dig');
  return job.tile;
}

export function burst(world, tile, time, kind) {
  world.particles.push({ tile, time, kind });
}

export function highlightFood(world, tile, time) {
  const food = world.foods.find((item) => item.tile === tile && item.amount > 0);
  if (food) food.priority = time + 16;
  return Boolean(food);
}

export function updateSurface(world, time) {
  world.particles = world.particles.filter((item) => time - item.time < 0.55);
  world.foods = world.foods.filter((food) => food.amount > 0);
  if (time < world.nextFood || seasonAt(time)==='winter' || showers(time)) return;
  const id = world.foodSerial++;
  const season=seasonAt(time);
  const bonus=season==='spring'||season==='autumn';
  world.nextFood=time+(30+noise(world.seed,id,40)*60)/(bonus?1.5:1);
  const x = 8 + Math.floor(noise(world.seed, id, 41) * 17);
  const tile = index(x, SURFACE - 1);
  if (world.foods.length < 12 && !world.foods.some((food) => food.tile === tile)) {
    world.foods.push({ id, tile, kind: bonus ? (id%2?'seed':season==='spring'?'nectar':'leaf') : FOODS[id % FOODS.length], amount: 3 + id % 2, priority: 0 });
  }
}

export function planRoom(world, type, tile) {
  if (!Object.hasOwn(ROOM_TYPES, type)) return { error: 'chooseRoom' };
  if (type === 'queen') return { error: 'queenOnly' };
  if (world.tiles[tile] === EARTH || row(tile) < SURFACE) return { error: 'needsTunnel' };
  if (roomAt(world, tile)) return { error: 'occupied' };
  const x = column(tile);
  const y = row(tile);
  for (const [dx, dy] of [[0, 0], [-1, 0], [-2, 0], [0, -1], [-1, -1], [-2, -1]]) {
    const left = x + dx;
    const top = y + dy;
    if (top < SURFACE || !inside(left, top) || !inside(left + 2, top + 1)) continue;
    const tiles = roomTiles(left, top);
    if (tiles.every((id) => world.tiles[id] === OPEN && !roomAt(world, id) && !world.modules.some((m)=>m.tile===id))) {
      return { room: { id: tiles[0], x: left, y: top, type, level: 1, stock: 0 } };
    }
  }
  return { error: 'needsSpace' };
}

export function addRoom(world, room) {
  world.rooms.push(room);
  for (const tile of roomTiles(room.x, room.y)) markTile(world, tile);
}

export function removeRoom(world, room) {
  if (room.type === 'queen') return;
  world.rooms.splice(world.rooms.indexOf(room), 1);
  for (const tile of roomTiles(room.x, room.y)) markTile(world, tile);
}

export function takeChanges(world) {
  return world.changes.splice(0);
}
