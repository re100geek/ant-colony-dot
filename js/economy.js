import { OFFLINE_CAP, EGG_TIME, ROOM_TYPES } from './config.js';

export const totalLevel = (world, type) => world.rooms
  .reduce((sum, room) => sum + (room.type === type ? room.level : 0), 0);
export const capacity = (world) => 6 + world.rooms.reduce((sum, room) => sum + room.level * 4, 0);
export const storageLimit = (world) => 240 + 100 * totalLevel(world, 'pantry');
export const upgradeCost = (room) => room.level ** 2 * 40;
export const eggInterval = (world) => Math.max(5, EGG_TIME / (1 + 0.08 *
  (totalLevel(world, 'pantry') + totalLevel(world, 'brood'))));
export const growthRate = (world) => 1 + 0.18 * totalLevel(world, 'brood');

export function addSeeds(state, quantity) {
  state.seeds = Math.min(storageLimit(state.world), state.seeds + quantity);
}

export function spend(state, quantity) {
  if (state.seeds < quantity) return false;
  state.seeds -= quantity;
  return true;
}

export function upgrade(state, room) {
  if (room.level >= 5) return 'maxLevel';
  if (!spend(state, upgradeCost(room))) return 'poor';
  room.level++;
  return 'upgraded';
}

export function reclaim(state, room) {
  const price = ROOM_TYPES[room.type].cost;
  addSeeds(state, Math.floor(price / 2));
}

export function produce(state, dt, notify) {
  state.generation += dt;
  while (state.generation >= 60) {
    state.generation -= 60;
    addSeeds(state, 1 + totalLevel(state.world, 'fungus'));
  }
  if (state.ants.length >= 20 && !state.milestones.ants) {
    state.milestones.ants = true;
    notify('milestoneAnts');
  }
  if (state.world.rooms.length >= 5 && !state.milestones.rooms) {
    state.milestones.rooms = true;
    notify('milestoneRooms');
  }
}

export function offlineReward(state, seconds) {
  const elapsed = Math.min(OFFLINE_CAP, Math.max(0, seconds));
  if (elapsed < 60) return 0;
  const before = state.seeds;
  const workers = state.ants.filter((ant) => ant.role === 'worker').length;
  addSeeds(state, Math.floor(elapsed * (1 + totalLevel(state.world, 'fungus') + workers) / 60));
  const slots = Math.max(0, capacity(state.world) - state.ants.length - state.young.length);
  const count = Math.min(slots, Math.floor(elapsed / eggInterval(state.world)));
  for (let i = 0; i < count; i++) state.young.push({ age: Math.min(179, i * EGG_TIME) });
  return state.seeds - before;
}
