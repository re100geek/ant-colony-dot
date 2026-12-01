import { float, feedbackText, detectShortage } from './feedback.js';
import { roomSpot } from './world.js';
import { jarBonus, winterRate, ecologicalOutput } from './ecology.js';
import { EGG_TIME, OFFLINE_CAP, OFFLINE_BONUS, GOODS, TIERS, ERAS, ROOMS, clamp } from './config.js';

import { relicEffect, synergy, siloFactor, productionPay, tradeFactor } from './expansion.js';

export const built = (room) => room.state !== 'blueprint';
export const totalLevel = (world, type) => world.rooms.reduce((n, r) => n + (r.type === type && built(r) ? r.level : 0), 0);
export const emptyStock = () => Object.fromEntries(Object.keys(GOODS).map((key) => [key, 0]));
export const storageLimit = (world) => Math.floor((300+200*totalLevel(world,'store'))*(1+jarBonus(world.jarLevel)));
export const growthRate = (world) => 1 + 0.15 * world.rooms.reduce((n,r)=>n+(r.type==='nursery'&&built(r)&&r.mode!=='idle'?r.level:0),0);
export const eggInterval = () => EGG_TIME;
export const upgradeCost = (room) => ({ timber: 3 * room.level, brick: 2 * room.level, drops: 20 * room.level ** 2 });
export const nextTier = (room) => ['burrow', 'forager', 'artisan'][ROOMS[room.type]?.tier] ?? null;
export const tierCounts = (state) => [1, 2, 3].map((tier) => state.ants.filter((ant) => ant.tier === tier).length);
export const capacityFor = (world, tier) => (tier === 1 ? 10 : 0) + world.rooms.reduce((n, r) =>
  n + (built(r) && ROOMS[r.type]?.tier === tier ? ROOMS[r.type].beds * r.level + synergy(world,r).beds : 0), 0);
export const capacity = (world) => [1, 2, 3].reduce((n, tier) => n + capacityFor(world, tier), 0);
export const canPay = (state, cost) => Object.entries(cost).every(([key,n]) => (key === 'drops' ? state.drops : state.stock[key]) >= n);

export function pay(state, cost, {quiet=false}={}) {
  if (!canPay(state, cost)) return false;
  for (const [key, n] of Object.entries(cost)) {
    if (key === 'drops') {state.drops-=n;if(n>0&&!quiet)float(state,null,'−'+n,'cost');}
    else state.stock[key] -= n;
  }
  return true;
}

export function addGood(state, key, quantity) {
  if (!Object.hasOwn(GOODS, key) || !Number.isFinite(quantity)) return 0;
  const before = state.stock[key];
  const next = before + Math.trunc(quantity);
  state.stock[key] = clamp(next, 0, storageLimit(state.world));
  if (next > state.stock[key] && !state.overflowShown) state.overflow = true;
  return state.stock[key] - before;
}

export const addSeeds = (state, n) => addGood(state, 'seed', n);
export const spend = (state, n) => pay(state, { seed: n });
export const newSatisfaction = () => Object.fromEntries(Object.entries(TIERS).map(([tier, info]) =>
  [tier, Object.fromEntries(Object.keys({ ...info.required, ...info.bonus }).map((key) => [key, 0]))]));

export function satisfaction(state, tier, kind = 'required') {
  const keys = Object.keys(TIERS[tier][kind]);
  return keys.reduce((n, key) => n + state.satisfaction[tier][key], 0) / keys.length;
}

export function upgrade(state, room) {
  if (!built(room)) return 'blueprint';
  if (room.level >= 5) return 'maxLevel';
  if (!pay(state, upgradeCost(room))) return 'materials';
  room.level++;
  room.flashUntil = state.time + 0.22;
  return 'upgraded';
}

export function promote(state, room) {
  const target = nextTier(room);
  if (!target || !built(room)) return 'upgradeUnavailable';
  if (state.era < ROOMS[target].era) return 'locked';
  if (satisfaction(state, ROOMS[room.type].tier) < 0.7) return 'lowNeeds';
  const cost = Object.fromEntries(Object.entries(ROOMS[target].cost).map(([key, n]) => [key, Math.ceil(n * 0.6)]));
  cost.drops += 30;
  if (!pay(state, cost)) return 'materials';
  room.type = target;
  room.flashUntil = state.time + 0.24;
  float(state,roomSpot(room),feedbackText(state,'fxPromoted'),'work');
  for (const ant of state.ants) {
    if (ant.home !== room.id) continue;
    ant.tier = ROOMS[target].tier;
    ant.role = ant.tier === 2 ? 'soldier' : 'worker';
  }
  return 'promoted';
}

export function assignHomes(state) {
  const occupied = new Map();
  const homes = state.world.rooms.filter((r) => built(r) && ROOMS[r.type].tier);
  for (const ant of state.ants) {
    if (homes.some((r) => r.id === ant.home && ROOMS[r.type].tier === ant.tier)) {
      occupied.set(ant.home, (occupied.get(ant.home) ?? 0) + 1);
      continue;
    }
    ant.home = null;
  }
  for (const ant of state.ants) {
    if (ant.home !== null) continue;
    const room = homes.find((r) => ROOMS[r.type].tier === ant.tier &&
      (occupied.get(r.id) ?? 0) < ROOMS[r.type].beds * r.level + synergy(state.world,r).beds);
    if (!room) continue;
    ant.home = room.id;
    occupied.set(room.id, (occupied.get(room.id) ?? 0) + 1);
  }
}

export function productionFactor(state) {
  return 1 + 0.04 * state.diplomacy.absorbed + (state.paper.buff === 'edited' ? 0.2 * (1 + relicEffect(state,'paperBoost')) : 0);
}

export function operation(state, room) {
  const recipe = ROOMS[room.type].recipe;
  if (!recipe || !built(room) || room.mode==='idle' || !productionPay(state, recipe.input)) return 0;
  return room.damage >= 2 ? 0 : room.damagedUntil > state.time ? 0.5 : 1;
}

function processRooms(state, dt, production, consumption, idle) {
  for (const module of state.world.modules) module.active=false;
  for (const room of state.world.rooms) {
    const recipe = ROOMS[room.type].recipe;
    if (!recipe || !built(room)) continue;
    const work = operation(state, room);
    // 방 위 상태 배지가 쓸 값: 투입재가 없거나 멈춘 생산방을 화면에서 바로 알린다
    room.stalled = !work;
    const silo = siloFactor(state,room,dt,consumption,Boolean(work));
    const multiplier = (productionFactor(state) + synergy(state.world,room).speed +
      relicEffect(state,'roomSpeed',room.id) + silo) * (room.mode==='overtime' ? 1.5 : 1);
    const factor = work * room.level * multiplier;
    const eco=ecologicalOutput(state,room);
    const rate = 60 / recipe.seconds;
    for (const [key, n] of Object.entries(recipe.input)) consumption[key] += room.mode==='idle' ? 0 : n * rate * room.level * multiplier;
    for (const [key, n] of Object.entries(recipe.output)) production[key] += n * rate * factor * eco;
    if (!factor) idle.push(room.type);
    room.work = (room.work ?? 0) + dt * factor * eco;
    // 작업량이 무한대/NaN으로 오염되면 while이 영원히 돌아 화면이 멈춘다 — 한 번에 처리할 양을 제한한다
    let batches=0;
    while (room.work >= recipe.seconds && batches++ < 32 && productionPay(state,recipe.input) && pay(state, recipe.input)) {
      room.work -= recipe.seconds;
      for (const [key,n] of Object.entries(recipe.output)) {
        const made=addGood(state,key,n);
        if(made>0)float(state,roomSpot(room),'+'+made,'income');
      }
    }
    if(!Number.isFinite(room.work)||room.work>recipe.seconds*32)room.work=0;
  }
}

function consume(state, dt, counts, consumption) {
  const alpha = 1 - Math.exp(-dt / 15);
  for (const [tier, info] of Object.entries(TIERS)) {
    const population = counts[tier - 1];
    for (const [key, rate] of Object.entries({ ...info.required, ...info.bonus })) {
      const id = tier + ':' + key;
      const demand = population * rate * winterRate(state.time);
      consumption[key] += demand;
      const balance = (state.demand[id] ?? 0) + demand * dt / 60;
      let served = state.stock[key] > 0;
      if (balance >= 1 && served && population) served = pay(state, { [key]: Math.floor(balance) });
      state.demand[id] = balance % 1;
      state.satisfaction[tier][key] += (Number(served) - state.satisfaction[tier][key]) * alpha;
    }
  }
}

export function income(state, counts = tierCounts(state)) {
  const overtime=state.world.rooms.filter((r)=>ROOMS[r.type].tier&&r.mode==='overtime').length;
  const happiness = (1+relicEffect(state,'paperBoost')) * (state.paper.buff === 'edited' ? 0.12 : state.paper.buff === 'plain' ? 0.08 : 0) +
    totalLevel(state.world, 'rest') * 0.05 - 0.05*overtime;
  const festival = state.festivalUntil > state.time ? 0.15 : 0;
  const tax = counts.reduce((n, count, i) => {
    const tier = i + 1;
    return n + count * TIERS[tier].tax * (0.5 + 0.5 * satisfaction(state, tier)) *
      (1 + 0.15 * clamp(satisfaction(state, tier, 'bonus') + happiness, 0, 1) + festival);
  }, 0) * (1 + relicEffect(state,'tax') + 0.03 * state.diplomacy.absorbed);
  const upkeep = [...state.world.rooms, ...state.sector.rooms].reduce((n, room) =>
    n + (built(room) && room.mode!=='idle' ? ROOMS[room.type].upkeep *
      (room.mode==='overtime' ? 1.2 : 1) * (1-relicEffect(state,'upkeepDown',room.id)) : 0),
    (state.sector.trade ? 1.2 : 0) + state.world.modules.filter((m)=>m.active).length*0.2);
  return { tax, upkeep, net: tax - upkeep };
}

export function produce(state, dt, notify) {
  state.generation += dt;
  let generations=0;
  while (state.generation >= 60 && generations++ < 60) {
    state.generation -= 60;
    addSeeds(state, 1);
  }
  if(state.generation>=60||!Number.isFinite(state.generation))state.generation=0;
  state.economyClock += dt;
  if (state.economyClock >= 0.5) {
    const step = state.economyClock;
    state.economyClock = 0;
    const production = emptyStock();
    const consumption = emptyStock();
    const idle = [];
    const counts = tierCounts(state);
    processRooms(state, step, production, consumption, idle);
    if (state.sector.trade) for(const key of ['resin','hops']) {
      const roomType=key==='resin'?'resin':'hopfield';
      production[key]=Math.min(6*tradeFactor(state),1.2*totalLevel(state.sector,roomType)*productionFactor(state));
    }
    consume(state, step, counts, consumption);
    detectShortage(state,production,consumption);
    state.stats = { production, consumption, idle, ...income(state, counts) };
    state.drops = Math.max(0, state.drops + state.stats.net * step / 60);
    assignHomes(state);
  }
  if (state.era < 4 && state.ants.length >= ERAS[state.era + 1]) {
    state.era++;
    if (state.era===2) {
      addGood(state,'tools',2);
      notify('eraTools');
    } else notify('eraUp',{n:state.era});
  }
  if (state.overflow) {
    state.overflow = false;
    state.overflowShown = true;
    notify('overflow');
  }
}

// 재접속 카드가 '얼마나 쌓였는지' 한눈에 보여 줄 수 있게 항목별 수치를 함께 돌려준다
export function offlineReward(state, seconds) {
  const minutes = Math.min(OFFLINE_CAP, Math.max(0, seconds)) / 60;
  if (minutes < 1) return null;
  const drops = Math.floor(Math.max(0, income(state).net) * minutes);
  state.drops += drops;
  const seeds = Math.floor(minutes * (1 + totalLevel(state.world, 'mushroom') * 2));
  addSeeds(state, seeds);
  let resin = 0;
  for (const key of ['resin', 'hops']) {
    const level = totalLevel(state.sector, key === 'resin' ? 'resin' : 'hopfield');
    const made = state.sector.stock[key] + Math.floor(minutes * level * 1.2 * productionFactor(state));
    const moved = state.sector.trade ? Math.min(made, Math.floor(Math.floor(minutes * 3) * 2 * tradeFactor(state))) : 0;
    const accepted = addGood(state, key, moved);
    if (key === 'resin') resin = accepted;
    state.sector.stock[key] = Math.min(300, made - moved);
  }
  let eggs = 0;
  for(const tier of [1,2,3]) {
    if(satisfaction(state,tier)<0.6) continue;
    const slots=capacityFor(state.world,tier)-state.ants.filter((a)=>a.tier===tier).length-state.young.filter((a)=>a.tier===tier).length;
    const count=Math.min(slots,Math.floor(minutes*60/EGG_TIME));
    for(let i=0;i<count;i++) state.young.push({tier,age:Math.min(179,minutes*60-(i+1)*EGG_TIME)});
    eggs += count;
  }
  return { n: drops, m: resin, s: seeds, e: eggs, minutes: Math.floor(minutes) };
}

// 카드에서 '받기'를 누를 때만 주는 체감 보너스 — 쌓인 양에 비례하고 최소 1
export const offlineBonus = (reward) => Math.max(1,
  Math.floor((reward?.n ?? 0) * OFFLINE_BONUS) + Math.floor((reward?.minutes ?? 0) / 30));

export function claimOfflineBonus(state, reward) {
  const bonus = offlineBonus(reward);
  state.drops = Math.max(0, state.drops + bonus);
  return bonus;
}
