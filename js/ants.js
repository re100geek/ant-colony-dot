import {
  SIZE, OPEN, SURFACE, STEP, STRIDE, OCCUPANCY, HATCH_TIME, GROW_TIME, index, row, column, nightAt,
} from './config.js';
import { adjacent, noise, roomSpot, burst } from './world.js';
import { addSeeds, capacity, eggInterval, growthRate, totalLevel } from './economy.js';

export function createAnt(id, tile, role = 'worker') {
  return { id, role, tile, next: null, progress: 0, facing: 1, walk: 0, state: 'IDLE',
    cargo: null, foodId: null, retries: 0, retryAt: 0, decisionAt: 0 };
}

export function startingAnts() {
  return [[15, 6], [16, 6], [17, 6], [16, 7], [16, 9], [15, 11], [17, 11], [15, 12]]
    .map(([x, y], id) => createAnt(id, index(x, y)));
}

export function createNavigator() {
  const fields = new Map();
  let revision = -1;
  return (world, target) => {
    if (revision !== world.revision) {
      fields.clear();
      revision = world.revision;
    }
    if (fields.has(target)) return fields.get(target);
    if (fields.size >= 64) fields.delete(fields.keys().next().value);
    const distance = new Int16Array(SIZE).fill(-1);
    const queue = new Uint16Array(SIZE);
    let head = 0;
    let tail = 1;
    queue[0] = target;
    distance[target] = 0;
    while (head < tail) {
      const from = queue[head++];
      for (const tile of adjacent(from)) {
        if (world.tiles[tile] !== OPEN || distance[tile] >= 0) continue;
        distance[tile] = distance[from] + 1;
        queue[tail++] = tile;
      }
    }
    fields.set(target, distance);
    return distance;
  };
}

function closest(world, from, tiles, navigate, counts) {
  let best = null;
  let bestDistance = Infinity;
  for (const tile of tiles) {
    const distance = navigate(world, tile)[from];
    const score = distance + (counts[tile] >= OCCUPANCY ? 8 : 0);
    if (distance >= 0 && score < bestDistance) {
      best = tile;
      bestDistance = score;
    }
  }
  return best;
}

function onRoute(state, ant, target, mode, context) {
  ant.state = mode;
  if (ant.tile === target) {
    ant.retries = 0;
    return true;
  }
  if (state.time < ant.retryAt) return false;
  const distance = context.navigate(state.world, target);
  const next = adjacent(ant.tile).find((id) =>
    distance[id] >= 0 && distance[id] < distance[ant.tile] && context.counts[id] < OCCUPANCY);
  if (next === undefined) {
    if (distance[ant.tile] < 0) {
      ant.retries++;
      ant.retryAt = state.time + 3;
      if (ant.retries >= 3) {
        ant.foodId = null;
        ant.decisionAt = state.time + 2;
        ant.state = 'WANDER';
        ant.retries = 0;
      }
    }
    return false;
  }
  context.counts[next]++;
  ant.next = next;
  if (column(next) !== column(ant.tile)) ant.facing = Math.sign(column(next) - column(ant.tile));
  return false;
}

function advanceMotion(state, ant, dt, context) {
  if (ant.next === null) return false;
  const restLevel = totalLevel(state.world, 'rest');
  ant.progress += dt * (1 + Math.min(0.22, restLevel * 0.035)) / STEP;
  ant.walk += dt;
  if (ant.progress >= 1) {
    context.counts[ant.tile]--;
    ant.tile = ant.next;
    ant.next = null;
    ant.progress = 0;
    if (ant.id === 0 && state.time % (STRIDE * 4) < STRIDE) context.emit('step');
  }
  return true;
}

function foodTarget(state, ant, context) {
  const { world, time, ants } = state;
  let best = null;
  let score = Infinity;
  for (const food of world.foods) {
    if (food.amount <= 0) continue;
    const distance = context.navigate(world, food.tile)[ant.tile];
    if (distance < 0) continue;
    const assigned = ants.filter((other) => other !== ant && other.foodId === food.id).length;
    if (assigned >= food.amount && ant.foodId !== food.id) continue;
    const rank = distance + assigned * 4 - (food.priority > time ? 24 : 0)
      - (food.id === ant.foodId ? 0.5 : 0);
    if (rank < score) {
      best = food;
      score = rank;
    }
  }
  return best;
}

function forage(state, ant, context) {
  const { world } = state;
  if (ant.cargo) {
    const stores = world.rooms.filter((room) => room.type === 'pantry');
    const target = closest(world, ant.tile,
      (stores.length ? stores : [world.rooms[0]]).map(roomSpot), context.navigate, context.counts);
    if (target === null) return false;
    const mode = row(ant.tile) < SURFACE ? 'CARRY' : 'RETURN';
    if (onRoute(state, ant, target, mode, context)) {
      addSeeds(state, ant.cargo.value);
      const room = world.rooms.find((item) => roomSpot(item) === target);
      room.stock = Math.min(8, room.stock + 1);
      ant.cargo = null;
      ant.state = 'DEPOSIT';
      ant.decisionAt = state.time + 0.24;
      context.emit('food');
    }
    return true;
  }
  const food = foodTarget(state, ant, context);
  if (!food) {
    ant.foodId = null;
    return false;
  }
  ant.foodId = food.id;
  if (onRoute(state, ant, food.tile, 'SEEK_FOOD', context)) {
    food.amount--;
    ant.cargo = { kind: food.kind, value: food.kind === 'sugar' ? 3 : food.kind === 'leaf' ? 2 : 1 };
    ant.foodId = null;
    ant.state = 'CARRY';
  }
  return true;
}

function diggersFor(state, context) {
  const job = state.world.jobs[0];
  if (!job) return new Set();
  const spots = adjacent(job.tile).filter((id) => state.world.tiles[id] === OPEN && row(id) >= SURFACE - 1);
  job.workers = 0;
  const reach = (ant) => Math.min(...spots.map((tile) => {
    const distance = context.navigate(state.world, tile)[ant.next ?? ant.tile];
    return distance < 0 ? Infinity : distance;
  }));
  const candidates = state.ants.filter((ant) => !ant.cargo && ant.role === 'worker')
    .map((ant) => ({ ant, distance: reach(ant) }))
    .filter(({ distance }) => Number.isFinite(distance))
    .sort((a, b) => a.distance - b.distance);
  return new Set(candidates.slice(0, 2).map(({ ant }) => ant.id));
}

function dig(state, ant, context) {
  if (!context.diggers.has(ant.id)) return false;
  const { world } = state;
  const job = world.jobs[0];
  const spots = adjacent(job.tile).filter((id) => world.tiles[id] === OPEN);
  const target = closest(world, ant.tile, spots, context.navigate, context.counts);
  ant.foodId = null;
  if (target === null) return false;
  if (onRoute(state, ant, target, 'DIG', context)) {
    job.workers++;
    ant.walk += context.dt * 1.8;
    if (column(job.tile) !== column(ant.tile)) ant.facing = Math.sign(column(job.tile) - column(ant.tile));
  }
  return true;
}

function rest(state, ant, context) {
  if (!nightAt(state.time) || ant.cargo) return false;
  const rooms = state.world.rooms.filter((room) => room.type === 'rest');
  if (!rooms.length) return false;
  const room = rooms[ant.id % rooms.length];
  const spot = index(room.x + ant.id % 3, room.y + Math.floor(ant.id / 3) % 2);
  ant.foodId = null;
  onRoute(state, ant, spot, 'REST', context);
  return true;
}

function wander(state, ant, context) {
  if (state.time < ant.decisionAt) return;
  const { world, time } = state;
  const home = world.rooms[ant.id % world.rooms.length];
  const phase = Math.floor(time / 4 + ant.id / 8);
  const target = index(home.x + (ant.id + phase) % 3, home.y + phase % 2);
  if (onRoute(state, ant, target, 'WANDER', context)) ant.decisionAt = time + 0.6;
}

function defend(state, ant, context) {
  const raid = state.world.raid;
  if (!raid || ant.role !== 'soldier') return false;
  if (onRoute(state, ant, raid.tile, 'GUARD', context)) {
    raid.health -= context.dt * (1 + totalLevel(state.world, 'guard'));
  }
  return true;
}

function updateRaid(state) {
  const { world, time } = state;
  if (time >= world.nextRaid) {
    world.nextRaid = time + 200 + noise(world.seed, Math.floor(time), 24) * 80;
    world.raid = { tile: index(16, SURFACE - 1), health: 4, until: time + 18 };
  }
  const raid = world.raid;
  if (!raid) return;
  if (raid.health <= 0) {
    burst(world, raid.tile, time, 'hatch');
    world.raid = null;
  } else if (time >= raid.until) {
    const food = world.foods.find((item) => item.amount > 1);
    if (food) food.amount--;
    world.raid = null;
  }
}

function grow(state, dt, counts, emit) {
  const { world } = state;
  const limit = capacity(world);
  state.eggClock += dt;
  const interval = eggInterval(world);
  if (state.eggClock >= interval) {
    state.eggClock = interval;
    if (state.young.length + state.ants.length < limit) {
      state.eggClock = 0;
      state.young.push({ age: 0 });
    }
  }
  const home = world.rooms.find((room) => room.type === 'brood') ?? world.rooms[0];
  for (let i = state.young.length - 1; i >= 0; i--) {
    const young = state.young[i];
    const previous = young.age;
    young.age = Math.min(HATCH_TIME + GROW_TIME, young.age + dt * growthRate(world));
    if (previous < HATCH_TIME && young.age >= HATCH_TIME) {
      burst(world, roomSpot(home), state.time, 'hatch');
      emit('hatch');
    }
    if (young.age < HATCH_TIME + GROW_TIME || state.ants.length >= limit) continue;
    const tile = [home.y, home.y + 1].flatMap((y) => [0, 1, 2].map((x) => index(home.x + x, y)))
      .find((id) => counts[id] < OCCUPANCY);
    if (tile === undefined) continue;
    const id = state.antSerial++;
    const chance = Math.min(0.6, 0.12 + totalLevel(world, 'guard') * 0.09);
    const role = noise(world.seed, id, 33) < chance ? 'soldier' : 'worker';
    state.ants.push(createAnt(id, tile, role));
    counts[tile]++;
    state.young.splice(i, 1);
    burst(world, tile, state.time, 'hatch');
  }
}

export function updateAnts(state, dt, navigate, emit) {
  const counts = new Uint16Array(SIZE);
  for (const ant of state.ants) {
    counts[ant.tile]++;
    if (ant.next !== null) counts[ant.next]++;
  }
  const context = { counts, navigate, emit, dt };
  context.diggers = diggersFor(state, context);
  updateRaid(state);
  for (const ant of state.ants) {
    if (advanceMotion(state, ant, dt, context) || state.time < ant.decisionAt) continue;
    if (dig(state, ant, context) || defend(state, ant, context) || rest(state, ant, context)) continue;
    if (ant.role === 'worker' && forage(state, ant, context)) continue;
    wander(state, ant, context);
  }
  grow(state, dt, counts, emit);
}
