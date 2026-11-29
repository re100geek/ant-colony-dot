import { float, feedbackText } from './feedback.js';
import { OPEN, ROOMS, SIZE, row, SURFACE } from './config.js';
import { planRoom, addRoom, burst, roomSpot, markTile, roomTiles } from './world.js';
import { addGood, canPay, pay } from './economy.js';

export const materialCost = (room) => Object.entries(ROOMS[room.type].cost).filter(([key]) => key !== 'drops');
export const missing = (room) => materialCost(room).map(([key, n]) => [key, Math.max(0, n - (room.delivered?.[key] ?? 0))]);
export const blueprint = (room) => room.state === 'blueprint';

export function placeRoom(state, type, tile) {
  const info = ROOMS[type];
  if (!info || info.sector) return { error: 'chooseRoom' };
  if (state.era < info.era) return { error: 'locked' };
  const result = planRoom(state.world, type, tile);
  if (result.error) return result;
  const { room } = result;
  if (state.world.rooms.some((r)=>r.id===room.id)) {
    const used=new Set(state.world.rooms.map((r)=>r.id));
    room.id=Array.from({length:SIZE},(_,id)=>id).find((id)=>!used.has(id));
  }
  if (pay(state, info.cost)) {
    room.state = 'built';
    float(state,roomSpot(room),feedbackText(state,'fxBuilt'),'work');
    burst(state.world, roomSpot(room), state.time, 'dust');
  } else {
    room.state = 'blueprint';
    room.delivered = { timber: 0, brick: 0, tools: 0 };
  }
  addRoom(state.world, room);
  return result;
}

export function paveTile(state, tile) {
  const world = state.world;
  if (world.tiles[tile] !== OPEN || row(tile) < SURFACE) return 'needsTunnel';
  if (world.paved[tile]) return null;
  if (!pay(state, { brick: 1 })) return 'noBrick';
  world.paved[tile] = 1;
  world.pavedCount++;
  markTile(world, tile);
  return 'paved';
}

export function fillBlueprint(state, room) {
  const cost = Object.fromEntries(missing(room));
  cost.drops = room.funded ? 0 : ROOMS[room.type].cost.drops;
  if (!pay(state, cost)) return 'materials';
  for (const [key, value] of materialCost(room)) room.delivered[key] = value;
  room.funded = true;
  return 'materialsReady';
}

export function refundBlueprint(state, room) {
  for (const [key, n] of Object.entries(room.delivered ?? {})) addGood(state, key, n);
  if (room.funded) state.drops += ROOMS[room.type].cost.drops;
}

export function updateConstruction(state, emit, notify) {
  for (const room of state.world.rooms) {
    if (!blueprint(room) || missing(room).some(([,n]) => n)) continue;
    if (!room.funded && !pay(state, { drops: ROOMS[room.type].cost.drops })) continue;
    room.funded = true;
    room.buildAt ??= state.time;
    const stage = Math.min(2, Math.floor((state.time - room.buildAt + 0.001) / 0.67));
    if (room.buildStage !== stage) {
      room.buildStage = stage;
      burst(state.world, roomSpot(room), state.time, 'dust');
      emit('dig');
    }
    if (state.time - room.buildAt < 2) continue;
    room.state = 'built';
    room.flashUntil = state.time + 0.22;
    state.history.blueprint=true;
    float(state,roomSpot(room),feedbackText(state,'fxBuilt'),'work');
    emit('build');
    for (const tile of roomTiles(room.x, room.y)) markTile(state.world, tile);
    notify('constructionDone', { room: room.type, tile:roomSpot(room) });
  }
}

export function deliveryOrder(state, workers, ant) {
  if (!workers.has(ant.id)) return null;
  for (const room of state.world.rooms) {
    if (!blueprint(room)) continue;
    for (const [key, n] of missing(room)) {
      const reserved = state.ants.filter((other) => other.supply?.roomId === room.id && other.supply.key === key).length;
      if (n > reserved && canPay(state, { [key]: 1 })) return { room, key };
    }
  }
  return null;
}
