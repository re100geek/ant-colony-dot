import { restoreRaid } from './raid.js';
import { GOODS, ROOMS, SIZE, OPEN } from './config.js';
import { RELICS } from './expansion.js';
import { DESTINATIONS, STANCES } from './jobs.js';
import { PADS } from './sector.js';
import { roomAt } from './world.js';

const finite=(x,lo=0,hi=1e12)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const int=(x,lo=0,hi=1e12)=>Number.isInteger(x)&&finite(x,lo,hi);
const yes=(value)=>value===true;
const sample=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const modes=['normal','idle','overtime'];

export function restoreRoomExtra(room) {
  const info=ROOMS[room.type];
  const flag=room.state==='blueprint' && room.type!=='queen';
  const out={id:room.id,x:room.x,y:room.y,type:room.type,level:room.level,stock:room.stock,
    mode:modes.includes(room.mode)&&room.type!=='queen'?room.mode:'normal',state:flag?'blueprint':'built'};
  if (finite(room.work,0,120)) out.work=room.work;
  if (int(room.damage,0,2)) out.damage=room.damage;
  if (finite(room.damagedUntil)) out.damagedUntil=room.damagedUntil;
  if (!flag) return out;
  out.delivered={timber:0,brick:0,tools:0};
  for (const key of Object.keys(out.delivered)) {
    if (int(room.delivered?.[key],0,info.cost[key]??0)) out.delivered[key]=room.delivered[key];
  }
  out.funded=yes(room.funded);
  if (finite(room.buildAt)) out.buildAt=room.buildAt;
  return out;
}

function restoreSector(state,data) {
  const saved=data.sector;
  if (!saved) return;
  const {sector}=state;
  sector.trade=yes(saved.trade);
  sector.nextTrade=finite(saved.nextTrade)?saved.nextTrade:state.time+20;
  for (const key of ['resin','hops']) {
    if (int(saved.stock?.[key],0,300)) sector.stock[key]=saved.stock[key];
    if (finite(saved.credit?.[key],0,1)) sector.credit[key]=saved.credit[key];
  }
  const ids=new Set();
  sector.rooms=sample(saved.rooms,3).filter((r)=>{
    if (!r || !ROOMS[r.type]?.sector || !int(r.id,1,PADS.length-1) || ids.has(r.id) || !int(r.level,1,5)) return false;
    ids.add(r.id); return true;
  }).map((r)=>({id:r.id,type:r.type,x:PADS[r.id][0],y:PADS[r.id][1],level:r.level,state:'built',
    work:finite(r.work,0,50)?r.work:0}));
}

function restoreRelics(state,data) {
  const ids=new Set();
  const used=new Set();
  state.relics=sample(data.relics,8).filter((r)=>{
    if (!r || !Object.hasOwn(RELICS,r.key) || !int(r.id,1) || ids.has(r.id)) return false;
    ids.add(r.id); return true;
  }).map((r)=>{
    let equipped=null;
    const e=r.equipped;
    if (e?.kind==='room' && !used.has(e.roomId) && state.world.rooms.some((room)=>room.id===e.roomId && room.level>=2)) {
      equipped={kind:'room',roomId:e.roomId}; used.add(e.roomId);
    }
    if (e?.kind==='expedition' && r.key==='compass' && [...used].filter((v)=>typeof v==='string').length<2) {
      equipped={kind:'expedition'}; used.add('e'+r.id);
    }
    return {id:r.id,key:r.key,equipped};
  });
  const pending=data.pendingRelic;
  if (pending && int(pending.id,1) && Object.hasOwn(RELICS,pending.key) && !ids.has(pending.id)) {
    state.pendingRelic={id:pending.id,key:pending.key,equipped:null};
    ids.add(pending.id);
  }
  state.relicSerial=Math.max(0,...ids);
}

function restorePaper(state,data) {
  const p=data.paper;
  if (!p || !int(p.issue) || !finite(p.nextAt)) {
    state.paper.nextAt=state.time+90; return;
  }
  const keys=['shortStory','steadyStory','growthStory','windStory','tradeStory','moldStory','raidStory','expeditionStory'];
  state.paper={...state.paper,issue:p.issue,nextAt:p.nextAt,open:yes(p.open),
    auto:['off','plain','edit'].includes(p.auto)?p.auto:'off',
    trust:int(p.trust,0,3)?p.trust:3,buff:['plain','edited'].includes(p.buff)?p.buff:null,
    published:int(p.published)?p.published:0,
    articles:sample(p.articles,3).filter((a)=>a&&keys.includes(a.key)).map((a)=>({
      key:a.key,good:Object.hasOwn(GOODS,a.good)?a.good:'seed',ants:int(a.ants,-1000,1000)?a.ants:0,
      rooms:int(a.rooms,-1000,1000)?a.rooms:0,era:int(a.era,1,4)?a.era:1,
    }))};
  if (p.prior && int(p.prior.ants) && int(p.prior.era,1,4) && int(p.prior.rooms)) state.paper.prior=p.prior;
}

function restoreSocial(state,data) {
  state.diplomacy.neighbors=state.diplomacy.neighbors.map((n)=>{
    const r=sample(data.diplomacy?.neighbors,3).find((v)=>v?.key===n.key);
    if (!r || !finite(r.favor,0,100) || !int(r.stake,0,100) || r.stake%20) return n;
    const absorbed=r.stake===100;
    return {...n,favor:r.favor,stake:r.stake,absorbed,state:absorbed?'absorbed':r.favor>=60?'ally':r.favor<=10?'rival':'neutral',
      cooldownAt:finite(r.cooldownAt)?r.cooldownAt:0,dealAt:finite(r.dealAt)?r.dealAt:0,
      recoverAt:finite(r.recoverAt)?r.recoverAt:0};
  });
  state.diplomacy.absorbed=state.diplomacy.neighbors.filter((n)=>n.absorbed).length;
  const post=data.post;
  if (!post) return;
  state.post.enabled=yes(post.enabled);
  for (const key of Object.keys(GOODS)) {
    const r=post.rules?.[key];
    if (r && int(r.min,0,999) && int(r.max,0,999)) state.post.rules[key]={min:r.min,max:r.max,sell:yes(r.sell)};
  }
  if (finite(post.credit,0,1)) state.post.credit=post.credit;
  if (finite(post.next)) state.post.next=post.next;
}

function restoreEvents(state,data) {
  const event=data.emergency;
  if (event && ['mold','raid'].includes(event.kind) && int(event.tile,0,SIZE-1) &&
      finite(event.until) && finite(event.health,-100,100)) {
    state.world.emergency={kind:event.kind,tile:event.tile,until:event.until,health:event.health,
      roomId:int(event.roomId,0,SIZE-1)?event.roomId:undefined,
      resolveAt:finite(event.resolveAt)?event.resolveAt:undefined,squad:sample(event.squad,2).filter((id)=>int(id))};
  }
  state.world.hadMold=yes(data.hadMold);
  const q=data.quest;
  if (q && ['find','snapshot'].includes(q.kind)&&int(q.target,0,SIZE-1)&&finite(q.until)&&
      int(q.reward,8,16)&&int(q.serial,1)) state.quest={...q};
  const trip=data.expedition;
  if (trip && DESTINATIONS.includes(trip.destination)&&STANCES.includes(trip.stance)&&finite(trip.start)&&finite(trip.end)) {
    const result=trip.result;
    if (trip.status==='travel') state.expedition={...trip,result:undefined};
    if (trip.status==='done' && result && ['injury','relicFound','expeditionGoods'].includes(result.key)) {
      state.expedition={...trip,result:{key:result.key,relic:Object.hasOwn(RELICS,result.relic)?result.relic:'amber',
        good:Object.hasOwn(GOODS,result.good)?result.good:'seed',n:int(result.n,0,100)?result.n:0}};
    }
  }
}

function restoreLayouts(state,data) {
  state.world.modules=sample(data.modules,SIZE).filter((m,i,all)=>m?.type==='silo'&&int(m.tile,0,SIZE-1)&&
    state.world.tiles[m.tile]===OPEN&&!roomAt(state.world,m.tile)&&all.findIndex((other)=>other?.tile===m.tile)===i)
    .map((m)=>({id:m.tile,type:'silo',tile:m.tile,level:1,work:finite(m.work,0,20)?m.work:0,active:false}));
  state.snapshots=sample(data.snapshots,6).filter((s)=>s&&Object.hasOwn(ROOMS,s.roomType)&&int(s.roomId,0,SIZE-1)&&
    finite(s.time)&&int(s.level,1,5)&&int(s.id,1));
  const stamps=sample(data.stamps,3).filter((s)=>s&&int(s.id,1)&&int(s.w,3,9)&&int(s.h,2,4)&&Array.isArray(s.cells))
    .map((s)=>({id:s.id,w:s.w,h:s.h,name:['stampHousing','stampProduction','stampStorage'].includes(s.name)?s.name:undefined,
      cells:sample(s.cells,4).filter((c)=>c&&int(c.dx,0,s.w-3)&&int(c.dy,0,s.h-2)&&
        Object.hasOwn(ROOMS,c.type)&&c.type!=='queen'&&!ROOMS[c.type].sector)})).filter((s)=>s.cells.length);
  if (stamps.length) state.stamps=stamps;
}

export function restoreExtras(state,data) {
  state.era=int(data.era,1,4)?data.era:1;
  const o=data.onboard;
  if (o && typeof o==='object') state.onboard={step:int(o.step,0,4)?o.step:0,dug:int(o.dug,0,6)?o.dug:0,
    closed:yes(o.closed),done:yes(o.done),statsOpened:yes(o.statsOpened),celebrateUntil:0};
  for (const key of ['deliveries','hint','questSerial','questsDone','trips']) if (int(data[key])) state[key]=data[key];
  for (const key of ['festivalUntil','questNextAt']) if (finite(data[key])) state[key]=data[key];
  for (const [tier,needs] of Object.entries(state.satisfaction)) for (const key of Object.keys(needs)) {
    const value=data.satisfaction?.[tier]?.[key];
    if (finite(value,0,1)) needs[key]=value;
    const credit=data.demand?.[tier+':'+key];
    if (finite(credit,0,1)) state.demand[tier+':'+key]=credit;
  }
  restoreSector(state,data); restoreRelics(state,data); restorePaper(state,data);
  restoreSocial(state,data); restoreEvents(state,data); restoreRaid(state,data); restoreLayouts(state,data);
}
export function saveExtras(state) {
  const keys=['era','paper','sector','relics','pendingRelic','expedition','diplomacy','quest','questNextAt','questSerial',
    'snapshots','stamps','post','satisfaction','demand','deliveries','festivalUntil','hint','onboard',
    'questsDone','trips'];
  return {...Object.fromEntries(keys.map((k)=>[k,state[k]])),modules:state.world.modules,
    emergency:state.world.emergency,raid:state.world.raid,hadMold:state.world.hadMold};
}
