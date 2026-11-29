import { float } from './feedback.js';
import { strikeRaid, separation, raidTargets } from './raid.js';
import {
  SIZE, OPEN, SURFACE, STEP, PAVED_BOOST, STRIDE, OCCUPANCY, HATCH_TIME, GROW_TIME, index, row, column, nightAt,
} from './config.js';
import { adjacent, noise, roomSpot, burst } from './world.js';
import { addSeeds, addGood, pay, capacityFor, satisfaction, eggInterval, growthRate, totalLevel, built } from './economy.js';

import { blueprint, deliveryOrder, missing } from './construction.js';
import { relicEffect, synergy } from './expansion.js';

export function createAnt(id, tile, role = 'worker') {
  return { id, role, tier: 1, home: null, tile, next: null, progress: 0, facing: 1, walk: 0, state: 'IDLE',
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
  const choices=adjacent(ant.tile).filter((id)=>distance[id]>=0&&distance[id]<distance[ant.tile]&&context.counts[id]<OCCUPANCY);
  const food=state.world.pheromone.food;
  const next=(ant.tier===1&&state.world.trails.food&&['SEEK_FOOD','CARRY','RETURN'].includes(mode))?
    choices.sort((a,b)=>(distance[a]-0.6*food[a]/15)-(distance[b]-0.6*food[b]/15))[0]:choices[0];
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
  const paved = state.world.paved[ant.tile] ? PAVED_BOOST : 1;
  const movement = ant.home === null ? 0 : relicEffect(state,'movement',ant.home);
  ant.progress += dt * paved * (1 + movement + Math.min(0.22, restLevel * 0.035)) / STEP;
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
    const stores = world.rooms.filter((room) => room.type === 'store' && built(room) && room.mode !== 'idle');
    const target = closest(world, ant.tile,
      (stores.length ? stores : [world.rooms[0]]).map(roomSpot), context.navigate, context.counts);
    if (target === null) return false;
    const mode = row(ant.tile) < SURFACE ? 'CARRY' : 'RETURN';
    if (onRoute(state, ant, target, mode, context)) {
      const supplies=addSeeds(state,ant.cargo.value);
      if(supplies>0)float(state,target,'+'+supplies,'income');
      if (ant.cargo.kind === 'nectar') addGood(state,'nectar',1);
      if (ant.cargo.kind === 'leaf') addGood(state, 'wood', 1);
      if (++state.deliveries % 3 === 0) addGood(state, 'timber', 1);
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
  const rooms = state.world.rooms.filter((room) => room.type === 'rest' && built(room) && room.mode !== 'idle');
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
  const rooms = world.rooms.filter(built);
  const home = rooms.find((r)=>r.id===ant.home) ?? rooms[ant.id % rooms.length];
  const phase = Math.floor(time / 4 + ant.id / 8);
  const target = index(home.x + (ant.id + phase) % 3, home.y + phase % 2);
  if (onRoute(state, ant, target, 'WANDER', context)) ant.decisionAt = time + 0.6;
}

function defend(state, ant, context) {
  const event=state.world.emergency;
  if(!event||ant.tier!==2)return false;
  if(event.kind==='mold') {
    if(!event.squad?.includes(ant.id))return false;
    onRoute(state,ant,event.tile,'GUARD',context);return true;
  }
  const raid=state.world.raid;
  if(!raid||!Number.isFinite(raid.tile)||raid.hp<=0||(raid.assigned.length&&!raid.assigned.includes(ant.id)))return false;
  if(separation(ant.tile,raid.tile)<=1) {
    ant.state='ATTACK';
    const dx=column(raid.tile)-column(ant.tile);
    if(dx)ant.facing=Math.sign(dx);
    strikeRaid(state,ant,context.emit);
  } else {
    const target=closest(state.world,ant.tile,raidTargets(state.world,raid.tile),context.navigate,context.counts);
    if(target!==null)onRoute(state,ant,target,'GUARD',context);
  }
  return true;
}

function patrol(state,ant,context) {
  const {world}=state;
  if(ant.tier!==2||!world.trails.guard||world.emergency)return false;
  if(!context.patrol) context.patrol=Array.from(world.pheromone.guard.entries()).filter(([,n])=>n>0)
    .sort((a,b)=>b[1]-a[1]).slice(0,8).map(([tile])=>tile);
  const target=context.patrol[(ant.id+Math.floor(state.time/4))%context.patrol.length];
  if(target===undefined||context.navigate(world,target)[ant.tile]<0)return false;
  onRoute(state,ant,target,'PATROL',context);return true;
}

function build(state, ant, context) {
  const { world } = state;
  if (ant.supply) {
    const { roomId, key } = ant.supply;
    const room = world.rooms.find((r) => r.id === roomId && blueprint(r));
    if (!room || !missing(room).some(([k,n]) => k===key && n)) {
      addGood(state,key,1);
      ant.supply=null;
      return false;
    }
    if (onRoute(state,ant,roomSpot(room),'BUILD',context)) {
      room.delivered[key]++;
      ant.supply=null;
    }
    return true;
  }
  const order=deliveryOrder(state,context.builders,ant);
  if (!order || ant.cargo) return false;
  const storage=world.rooms.find((r)=>r.type==='store' && built(r)) ?? world.rooms[0];
  ant.foodId=null;
  if (onRoute(state,ant,roomSpot(storage),'SUPPLY',context) && pay(state,{[order.key]:1})) {
    ant.supply={roomId:order.room.id,key:order.key};
  }
  return true;
}

function grow(state, dt, counts, emit) {
  const { world } = state;
  const viable = [1,2,3].find((tier) => {
    const eligible = world.rooms.filter((r) => r.type === ['burrow','forager','artisan'][tier-1] && built(r) && r.mode!=='idle');
    const beds = (tier===1 ? 10 : 0) + eligible.reduce((n,r)=>n + (tier===1 ? 4 : 3)*r.level +
      synergy(world,r).beds,0);
    return beds > state.ants.filter((a)=>a.tier===tier).length + state.young.filter((a)=>a.tier===tier).length &&
      satisfaction(state,tier)>=0.6;
  });
  state.eggClock += dt;
  if (state.eggClock >= eggInterval() && viable) {
    state.eggClock = 0;
    state.young.push({ age: 0, tier: viable });
  }
  const home = world.rooms.find((room) => room.type === 'nursery' && built(room) && room.mode!=='idle') ?? world.rooms[0];
  for (let i = state.young.length - 1; i >= 0; i--) {
    const young = state.young[i];
    const previous = young.age;
    const residence=world.rooms.find((r)=>r.type===['burrow','forager','artisan'][young.tier-1] && built(r) && r.mode!=='idle');
    const modifier=residence ? (synergy(world,residence).queen?0.10:0) - (residence.mode==='overtime'?0.10:0) : 0;
    young.age += dt * growthRate(world)*(1+modifier);
    if (previous < HATCH_TIME && young.age >= HATCH_TIME) {
      burst(world, roomSpot(home), state.time, 'hatch');
      emit('hatch');
    }
    if (young.age < HATCH_TIME + GROW_TIME || state.ants.filter((a)=>a.tier===young.tier).length >= capacityFor(world,young.tier)+2) continue;
    const tile=roomTilesFor(home).find((id)=>counts[id]<OCCUPANCY);
    if (tile===undefined) continue;
    const ant=createAnt(state.antSerial++,tile,young.tier===2?'soldier':'worker');
    ant.tier=young.tier;
    state.ants.push(ant);
    counts[tile]++;
    state.young.splice(i,1);
  }
}

const roomTilesFor = (room) => [room.y,room.y+1].flatMap((y)=>[0,1,2].map((x)=>index(room.x+x,y)));

export function updateAnts(state, dt, navigate, emit) {
  const population=state.world.raid?.support.length?[...state.ants,...state.world.raid.support]:state.ants;
  const counts = new Uint16Array(SIZE);
  for (const ant of population) {
    counts[ant.tile]++;
    if (ant.next !== null) counts[ant.next]++;
  }
  const context = { counts, navigate, emit, dt };
  context.diggers = diggersFor(state, context);
  const building = state.world.rooms.some((r)=>blueprint(r) && missing(r).some(([key,n])=>n && state.stock[key]));
  const carriers = state.ants.filter((a)=>a.supply);
  const candidates = building ? state.ants.filter((a)=>a.tier===1 && !a.cargo && !a.supply) : [];
  context.builders = new Set([...carriers,...candidates.slice(0,Math.max(0,2-carriers.length))].map((a)=>a.id));
  for (const ant of population) {
    if (advanceMotion(state, ant, dt, context) || state.time < ant.decisionAt) continue;
    if (ant.stunUntil>state.time) {ant.state='STUN';continue;}
    if (ant.injuredUntil > state.time) { ant.state='REST'; continue; }
    if (build(state,ant,context) || defend(state,ant,context)) continue;
    if (patrol(state,ant,context)) continue;
    if (!context.diggers.has(ant.id) && ant.tier!==2 && (state.season!=='winter'||ant.cargo) &&
        (ant.cargo || !nightAt(state.time) || !state.world.rooms.some((r)=>r.type==='rest' && built(r))) &&
        forage(state,ant,context)) continue;
    if (dig(state, ant, context) || rest(state, ant, context)) continue;
    wander(state, ant, context);
  }
  grow(state, dt, counts, emit);
}
