import { badge, float, feedbackText } from './feedback.js';
import { GOODS, ROOMS, OPEN, SIZE, column, row, clamp } from './config.js';
import { adjacent, roomTiles, roomAt, planRoom, removeRoom, addRoom, markTile, burst, noise } from './world.js';
import { addGood, pay, built, promote } from './economy.js';
import { placeRoom, fillBlueprint, refundBlueprint, blueprint } from './construction.js';

export const RELICS = {
  antenna: ['지치지 않는 더듬이','Endless antenna',{roomSpeed:0.5}],
  seal: ['황금 여왕 인장','Queen’s seal',{upkeepDown:0.3}],
  scribe: ['문장가 개미','Ant scribe',{paperBoost:0.5}],
  compass: ['윗숲 나침반','Forest compass',{expedition:0.25}],
  amber: ['호박 조각','Amber shard',{tax:0.06}],
  shell: ['나선 껍질','Spiral shell',{roomSpeed:0.25,upkeepDown:0.1}],
  dancer: ['축제 개미','Dancer',{paperBoost:0.25}],
  runner: ['빠른 일꾼','Runner',{roomSpeed:0.2,movement:0.2}],
  guard: ['문지기','Gatekeeper',{guard:1}],
};
export const NEIGHBORS = { red:['붉은개미굴','Red Nest',35], termite:['흰개미굴','Termite Mound',50],
  hornet:['장수말벌 진영','Hornet Court',20] };
export const newDiplomacy = () => ({ absorbed:0, neighbors:Object.entries(NEIGHBORS).map(([key,[,,favor]]) =>
  ({ key, favor, state:'neutral', stake:0, cooldownAt:0, absorbed:false, dealAt:0 })) });
const relation = (n) => n.absorbed ? 'absorbed' : n.favor >= 60 ? 'ally' : n.favor <= 10 ? 'rival' : 'neutral';
export const tradeFactor = (state) => state.diplomacy.neighbors.reduce((n,r) =>
  n + (r.state === 'ally' ? 0.1 : r.state === 'rival' ? -0.2 : 0), 1);
export const relicEffect = (state,key,roomId) => Math.min(1, state.relics.reduce((n,r) => {
  const e = RELICS[r.key][2];
  const matching = roomId === undefined ? Boolean(r.equipped) : r.equipped?.roomId === roomId;
  return n + (matching ? e[key] ?? 0 : 0);
},0));

export function winRelic(state, key) {
  const relic = { id: ++state.relicSerial, key, equipped:null };
  if (state.relics.length >= Math.min(8, 6 + state.diplomacy.absorbed)) state.pendingRelic = relic;
  else state.relics.push(relic);
  return relic;
}

// 원탭 장착: 슬롯이 차 있으면 쓰던 유물을 내리고 새 유물로 바꾼다(단계 축소)
export function swapRelic(state, relic, target) {
  if (!relic) return 'relicBusy';
  if (relic.equipped) return equipRelic(state, relic, target);
  if (target.kind === 'expedition' && !RELICS[relic.key][2].expedition) return 'relicBusy';
  const slots = target.kind === 'expedition' && relic.key === 'compass' ? 2 : 1;
  const current = state.relics.filter((r) => r.equipped?.kind === target.kind &&
    r.equipped.roomId === target.roomId);
  let swapped = false;
  while (current.length >= slots) {
    const out = current.shift();
    out.equipped = null;
    swapped = true;
  }
  relic.equipped = target;
  return swapped ? 'relicSwapped' : 'relicEquipped';
}

export function equipRelic(state, relic, target) {
  if (relic.equipped) {
    if (relic.equipped.kind !== target.kind || relic.equipped.roomId !== target.roomId) return 'relicBusy';
    relic.equipped = null;
    return 'relicRemoved';
  }
  const slots = target.kind === 'expedition' && relic.key === 'compass' ? 2 : 1;
  const current = state.relics.filter((r) => r.equipped?.kind === target.kind &&
    r.equipped.roomId === target.roomId);
  if (current.length >= slots || (target.kind === 'expedition' && !RELICS[relic.key][2].expedition)) return 'relicBusy';
  relic.equipped = target;
  return 'relicEquipped';
}

export function dipAction(state, n, action) {
  if (state.era < 2 || n.absorbed) return 'locked';
  const step = n.stake / 20;
  if (action === 'stake' && (n.state === 'rival' || n.favor < 20 + 20 * step)) return 'favorLow';
  if (state.time < (action === 'stake' ? n.dealAt : n.cooldownAt)) return 'cooldown';
  const deals = { gift:[{drops:10},n.key === 'termite' ? 14 : 10,0,20],
    exchange:[{timber:3},4,14,30], contract:[{bread:6},12,25,90], stake:[{drops:40*(step+1)},2,0,60] };
  const [cost, favor, reward, duration] = deals[action];
  if (!pay(state,cost)) return 'materials';
  n.favor = Math.min(100,n.favor+favor);
  state.drops += reward;
  if (action === 'stake') {
    n.dealAt = state.time + duration;
    n.stake += 20;
    if (n.stake === 100) { n.absorbed = true; state.diplomacy.absorbed++; }
  } else n.cooldownAt = state.time + duration;
  if (action === 'contract' && noise(state.world.seed,Math.floor(state.time),251)<0.1) winRelic(state,'runner');
  n.state = relation(n);
  return n.absorbed ? 'absorbedNow' : 'dealDone';
}

export function markRaidLoss(state) {
  if (state.era<2) return;
  const hornet=state.diplomacy.neighbors.find((n)=>n.key==='hornet');
  if (hornet.absorbed) return;
  hornet.favor=Math.max(0,hornet.favor-10);
  hornet.state=relation(hornet);
  hornet.recoverAt=state.time+30;
}

export const newPost = () => ({ enabled:false, next:10, lastNotice:-60, credit:0, rate:0,
  rules:Object.fromEntries(Object.keys(GOODS).map((k) => [k,{ min:0,max:999,sell:false }])) });
export const productionPay = (state, cost) => Object.entries(cost).every(([k,n]) =>
  state.stock[k] - n >= (state.post.enabled ? state.post.rules[k].min : 0));

function sellSurplus(state, notify) {
  const post = state.post;
  if (state.time < post.next) return;
  post.next = state.time + 10;
  let total = 0;
  let sale;
  for (const [key,rule] of Object.entries(post.rules)) {
    const quantity = state.stock[key] - Math.max(rule.max,rule.min);
    if (!post.enabled || !rule.sell || quantity <= 0) continue;
    const reward = quantity * (GOODS[key].kind === 'consumer' ? 1.2 : 0.4);
    state.stock[key] -= quantity;
    total += reward;
    sale ??= { good:key,n:quantity };
  }
  if(sale){badge(state,'post');if(total>=1)float(state,null,'+'+Math.floor(total),'income');}
  post.rate = total * 6;
  post.credit += total;
  const payout = Math.floor(post.credit);
  post.credit -= payout;
  state.drops += payout;
  if (sale && state.time - post.lastNotice >= 60) {
    post.lastNotice = state.time;
    notify('surplusSold',{...sale,m:payout});
  }
}

const gap = (a,b) => Math.max(0,a.x-b.x-2,b.x-a.x-2) + Math.max(0,a.y-b.y-1,b.y-a.y-1);
export function synergy(world, room) {
  const neighbors=world.rooms.filter((r) => r !== room && built(r) && r.mode !== 'idle');
  const store=neighbors.some((r) => r.type==='store' && gap(room,r)===1);
  const rest=Boolean(ROOMS[room.type].tier) && neighbors.some((r) => r.type==='rest' && gap(room,r)<=2);
  const queen=Boolean(ROOMS[room.type].tier) && neighbors.some((r) => r.type==='queen' && gap(room,r)===1);
  const processing=(r) => Object.keys(ROOMS[r.type].recipe?.input ?? {}).length;
  const process=Boolean(processing(room)) && neighbors.some((r) => processing(r) && gap(room,r)===1);
  const beds=rest?Math.max(1,Math.floor(ROOMS[room.type].beds*room.level*0.1)):0;
  return { store,rest,beds,queen,process,speed:(store ? 0.10 : 0)+(process ? 0.05 : 0) };
}

export function siloTarget(world,tile) {
  return adjacent(tile).map((id)=>roomAt(world,id)).filter((r)=>r && built(r) && ROOMS[r.type].recipe)
    .sort((a,b)=>a.y-b.y || a.x-b.x)[0];
}
export function placeSilo(state,tile) {
  const {world}=state;
  if (row(tile)<7 || world.tiles[tile]!==OPEN || roomAt(world,tile) || world.modules.some((m)=>m.tile===tile)) return 'needsTunnel';
  const target=siloTarget(world,tile);
  if (!target || world.modules.some((m)=>siloTarget(world,m.tile)===target)) return 'siloSpace';
  if (!pay(state,{wood:4,brick:1,drops:20})) return 'materials';
  world.modules.push({id:tile,type:'silo',tile,level:1,work:0,active:false});
  return 'siloBuilt';
}
export function removeSilo(state,module) {
  state.world.modules.splice(state.world.modules.indexOf(module),1);
  addGood(state,'wood',2);
  state.drops+=10;
}

export function siloFactor(state,room,dt,consumption,active) {
  const module=state.world.modules.find((m)=>siloTarget(state.world,m.tile)===room);
  if (!module) return 0;
  const key=Object.keys(ROOMS[room.type].recipe.input)[0] ?? 'seed';
  module.active=active && productionPay(state,{[key]:1});
  if (!module.active) return 0;
  consumption[key]+=3;
  module.work+=dt;
  if (module.work>=20) { pay(state,{[key]:1}); module.work-=20; }
  return 1;
}

export const defaultStamps = () => [
  {id:1,name:'stampHousing',w:3,h:4,cells:[{dx:0,dy:0,type:'burrow'},{dx:0,dy:2,type:'burrow'}]},
  {id:2,name:'stampProduction',w:6,h:2,cells:[{dx:0,dy:0,type:'mushroom'},{dx:3,dy:0,type:'bakery'}]},
  {id:3,name:'stampStorage',w:9,h:2,cells:[{dx:0,dy:0,type:'store'},{dx:3,dy:0,type:'mushroom'},{dx:6,dy:0,type:'claypit'}]},
];
export function captureStamp(state,tile) {
  const base=roomAt(state.world,tile);
  if (!base || !built(base)) return 'chooseRoom';
  const layouts=[];
  for(let oy=0;oy<=2;oy++)for(let ox=0;ox<=3;ox++) {
    const x=base.x-ox,y=base.y-oy;
    layouts.push(state.world.rooms.filter((r)=>built(r) && r.type!=='queen' && r.x>=x && r.x<=x+3 &&
      r.y>=y && r.y<=y+2).map((r)=>({dx:r.x-x,dy:r.y-y,type:r.type})));
  }
  const cells=layouts.sort((a,b)=>b.length-a.length)[0];
  if (!cells.length) return 'chooseRoom';
  const id=Math.max(0,...state.stamps.map((s)=>s.id))+1;
  if (state.stamps.length===3) state.stamps.shift();
  state.stamps.push({id,w:6,h:4,cells});
  badge(state,'stamps');
  return 'stampSaved';
}
export function applyStamp(state,stamp,tile) {
  const items=[];
  for (const {dx,dy,type} of stamp.cells) {
    const x=column(tile)+dx;
    const y=row(tile)+dy;
    if (x>29 || y>36) continue;
    const origin=y*32+x;
    if (!roomTiles(x,y).every((id)=>state.world.tiles[id]===OPEN && !roomAt(state.world,id) &&
        !state.world.modules.some((m)=>m.tile===id))) continue;
    const result=placeRoom(state,type,origin);
    if (result.room) items.push(result.room);
  }
  for (const room of items) remember(state,'place',{room,refund:built(room)});
  return {n:items.length,m:stamp.cells.length-items.length};
}
export function promoteAll(state) {
  let n=0,m=0;
  for (const room of state.world.rooms) {
    const result=promote(state,room);
    if (result==='promoted') n++;
    if (result==='materials') m++;
  }
  return {n,m};
}
export function finishAll(state) {
  let n=0,m=0;
  for (const room of state.world.rooms.filter(blueprint)) {
    if (fillBlueprint(state,room)!=='materialsReady') {m++; continue;}
    room.state='built';
    state.history.blueprint=true;
    float(state,room.id,feedbackText(state,'fxBuilt'),'work');
    burst(state.world,room.id,state.time,'dust');
    n++;
  }
  return {n,m};
}

export function remember(state,kind,data) {
  state.undo.push({kind,data,at:state.time});
  if (state.undo.length>5) state.undo.shift();
}
export function moveRoom(state, room, tile, record=true) {
  if (room.type==='queen') return 'queenOnly';
  const plan=planRoom(state.world,room.type,tile);
  if (plan.error) return plan.error;
  const origin={x:room.x,y:room.y};
  for (const id of roomTiles(room.x,room.y)) markTile(state.world,id);
  room.x=plan.room.x;
  room.y=plan.room.y;
  for (const id of roomTiles(room.x,room.y)) markTile(state.world,id);
  if (record) remember(state,'move',{room,origin});
  return 'roomMoved';
}
export function demolish(state,room) {
  const refund=blueprint(room) ? {...room.delivered,drops:room.funded ? ROOMS[room.type].cost.drops : 0} :
    Object.fromEntries(Object.entries(ROOMS[room.type].cost).map(([k,n])=>[k,Math.floor(n/2)]));
  if (blueprint(room)) refundBlueprint(state,room);
  else for (const [key,n] of Object.entries(refund)) {
    if (key==='drops') state.drops+=n;
    else addGood(state,key,n);
  }
  removeRoom(state.world,room);
  remember(state,'remove',{room,refund});
}
function undoDig(state,tiles) {
  const {world}=state;
  const set=new Set(tiles);
  if (tiles.some((id)=>roomAt(world,id) || world.paved[id] || world.modules.some((m)=>m.tile===id))) return false;
  if (state.ants.some((a)=>set.has(a.tile) || set.has(a.next))) return false;
  const seen=new Set([6*32+16]), queue=[6*32+16];
  for (let i=0;i<queue.length;i++) for (const id of adjacent(queue[i])) {
    if (world.tiles[id]!==OPEN || set.has(id) || seen.has(id)) continue;
    seen.add(id); queue.push(id);
  }
  if (world.tiles.some((value,id)=>value===OPEN && !seen.has(id) && !set.has(id))) return false;
  for (const id of tiles) { world.tiles[id]=0; markTile(world,id); }
  world.jobs=world.jobs.filter((j)=>!set.has(j.tile));
  world.revision++;
  addGood(state,'seed',tiles.length*2);
  return true;
}
export function undoLast(state) {
  const entry=state.undo.at(-1);
  if (!entry) return 'noUndo';
  const {kind,data}=entry;
  const {world}=state;
  if (kind==='dig' && !undoDig(state,data.tiles)) return 'undoBlocked';
  if (kind==='pave') for (const id of data.tiles) {
    world.paved[id]=0; world.pavedCount--; markTile(world,id); addGood(state,'brick',1);
  }
  if (kind==='place') {
    if (blueprint(data.room) || data.room.delivered) refundBlueprint(state,data.room);
    else for (const [key,n] of Object.entries(ROOMS[data.room.type].cost)) {
      if (key==='drops') state.drops+=n; else addGood(state,key,n);
    }
    removeRoom(world,data.room);
  }
  if (kind==='remove') {
    if (roomTiles(data.room.x,data.room.y).some((id)=>world.tiles[id]!==OPEN||roomAt(world,id)||world.modules.some((m)=>m.tile===id)) || !pay(state,data.refund)) return 'undoBlocked';
    addRoom(world,data.room);
  }
  if (kind==='move') {
    const {room,origin}=data;
    if (roomTiles(origin.x,origin.y).some((id)=>world.tiles[id]!==OPEN || (roomAt(world,id) && roomAt(world,id)!==room) || world.modules.some((m)=>m.tile===id))) return 'undoBlocked';
    for (const id of roomTiles(room.x,room.y)) markTile(world,id);
    Object.assign(room,origin);
    for (const id of roomTiles(room.x,room.y)) markTile(world,id);
  }
  state.undo.pop();
  return 'undone';
}

export function completeQuest(state,room,notify,emit) {
  const quest=state.quest;
  if (!quest || room?.id!==quest.target || state.time>=quest.until) return;
  state.drops+=quest.reward;
  state.dna++;
  if (noise(state.world.seed,quest.serial,831)<0.3) winRelic(state,quest.serial%2 ? 'antenna':'dancer');
  if (quest.kind==='snapshot') {
    state.snapshots.push({id:quest.serial,roomId:room.id,roomType:room.type,level:room.level,time:state.time});
    state.snapshots=state.snapshots.slice(-6);
    state.flashUntil=state.time+0.09;
    badge(state,'album');
    emit('hatch');
  }
  state.questsDone=(state.questsDone??0)+1;
  notify(quest.kind==='snapshot'?'photoDone':'findDone',{n:quest.reward});
  state.quest=null;
}
export function updateExpansion(state,notify) {
  sellSurplus(state,notify);
  for (const n of state.diplomacy.neighbors) {
    if (n.state==='rival' && state.time>=(n.recoverAt ?? 0)) {
      n.favor++; n.state=relation(n); n.recoverAt=state.time+30;
    }
  }
  if (state.quest && (state.time>=state.quest.until || !state.world.rooms.some((r)=>r.id===state.quest.target))) state.quest=null;
  if (state.quest || state.time<state.questNextAt) return;
  const serial=++state.questSerial;
  const rooms=state.world.rooms.filter(built);
  const room=rooms[Math.floor(noise(state.world.seed,serial,830)*rooms.length)];
  state.quest={kind:serial%2?'find':'snapshot',target:room.id,until:state.time+120,
    reward:8+Math.floor(noise(state.world.seed,serial,832)*9),serial};
  state.questNextAt=state.time+60+noise(state.world.seed,serial,833)*50;
  if (!state.world.emergency && !state.paper.open) notify(state.quest.kind==='find'?'questFind':'questPhoto',{room:room.type,tile:room.id});
}
