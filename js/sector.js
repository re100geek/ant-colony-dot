import { badge } from './feedback.js';
import { COLS2, ROWS2, TILE, ROOMS, TRADE_PERIOD, ENTRY, SURFACE, OPEN, index } from './config.js';
import { addGood, pay, productionFactor } from './economy.js';

import { adjacent, roomSpot } from './world.js';
import { tradeFactor } from './expansion.js';

export const PADS = [[8, 6], [3, 3], [14, 3], [8, 9]];
export const SECTOR_WIDTH = COLS2 * TILE;
export const SECTOR_HEIGHT = ROWS2 * TILE;
export function createSector() {
  return { rooms: [], stock: { resin: 0, hops: 0 }, trade: false, nextTrade: 0, transport: null, credit: {resin:0,hops:0} };
}

export function placeSector(state, type, x, y) {
  const { sector } = state;
  if (!ROOMS[type]?.sector) return { error: 'chooseRoom' };
  if (state.era < 2) return { error: 'locked' };
  const pad = PADS.findIndex(([a,b]) => x >= a && x < a + 3 && y >= b && y < b + 2);
  if (pad <= 0) return { error: 'sectorPad' };
  if (sector.rooms.some((r) => r.id === pad)) return { error: 'occupied' };
  if (!pay(state, ROOMS[type].cost)) return { error: 'materials' };
  const room = { id: pad, x: PADS[pad][0], y: PADS[pad][1], type, level: 1, state: 'built' };
  sector.rooms.push(room);
  return { room };
}

export function setTrade(state) {
  if (state.era < 2) return;
  state.sector.trade = !state.sector.trade;
  state.sector.nextTrade = state.time + TRADE_PERIOD;
}

function shipmentPath(world) {
  const start=index(ENTRY,SURFACE-1);
  const target=roomSpot(world.rooms.find((r)=>r.type==='store' && r.state!=='blueprint')??world.rooms[0]);
  const list=[start], from=new Map([[start,null]]);
  for (let i=0;i<list.length && !from.has(target);i++) for(const tile of adjacent(list[i])) {
    if (from.has(tile)||world.tiles[tile]!==OPEN) continue;
    from.set(tile,list[i]);list.push(tile);
  }
  if(!from.has(target))return [start];
  const path=[];
  for(let tile=target;tile!==null;tile=from.get(tile))path.push(tile);
  return path.reverse();
}

export function updateSector(state, dt) {
  const { sector } = state;
  const factor = productionFactor(state);
  for (const room of sector.rooms) {
    const { recipe } = ROOMS[room.type];
    room.work = (room.work ?? 0) + dt * room.level * factor;
    if (room.work < recipe.seconds) continue;
    room.work -= recipe.seconds;
    const good = Object.keys(recipe.output)[0];
    sector.stock[good] = Math.min(300, sector.stock[good] + recipe.output[good]);
  }
  if (!sector.trade || state.time + 0.00001 < sector.nextTrade) return;
  sector.nextTrade += TRADE_PERIOD;
  const moved = [];
  for (const key of ['resin', 'hops']) {
    const credit=sector.credit[key]+2*tradeFactor(state);
    const n=Math.min(sector.stock[key],Math.floor(credit));
    sector.credit[key]=credit%1;
    sector.stock[key] -= n;
    if (n) {
      addGood(state, key, n);
      moved.push(key);
    }
  }
  if (moved.length) {
    sector.transport = { at: state.time, key: moved[0], path:shipmentPath(state.world) };
    state.lastEvent = 'tradeStory';
    badge(state,'post');
  }
}
