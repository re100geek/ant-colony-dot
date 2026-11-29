import { float, feedbackText } from './feedback.js';
import { COLS, ENTRY, OPEN, SURFACE, SIZE, index, column, row } from './config.js';
import { adjacent, burst } from './world.js';
import { createAnt } from './ants.js';
import { attack } from './ecology.js';
import { pay } from './economy.js';
import { markRaidLoss } from './expansion.js';

export const separation=(a,b)=>Math.abs(column(a)-column(b))+Math.abs(row(a)-row(b));
const bite=(raid)=>raid.kind==='centipede'?2:1;
const hpFor=(kind)=>kind==='centipede'?14:6;
const lengthFor=(kind)=>kind==='centipede'?90:60;

export function spawnRaid(state,kind,tile=index(ENTRY,SURFACE-1)) {
  const hp=hpFor(kind);
  const time=state.time;
  state.world.raid={kind,tile,hp,maxHp:hp,attackCd:time+3,stunUntil:0,lootAt:time+5,
    until:time+lengthFor(kind),targetAt:0,assigned:[],support:[]};
  state.world.emergency={kind:'raid',tile,health:hp,until:state.world.raid.until};
}

export function nearestSoldiers(state) {
  const raid=state.world.raid;
  if(!raid)return [];
  return [...state.ants,...raid.support].filter((ant)=>ant.tier===2&&!(ant.injuredUntil>state.time))
    .sort((a,b)=>separation(a.next??a.tile,raid.tile)-separation(b.next??b.tile,raid.tile));
}

export function rally(state) {
  const raid=state.world.raid;
  if(!raid)return 'noEmergency';
  const guards=nearestSoldiers(state).slice(0,2);
  if(!guards.length)return 'raidNoGuards';
  raid.targetAt=state.time;
  raid.assigned=guards.map((ant)=>ant.id);
  for(const guard of guards) {guard.retryAt=0;guard.decisionAt=0;}
  return 'raidRallied';
}

export function summon(state) {
  const raid=state.world.raid;
  if(!raid)return 'noEmergency';
  if(raid.support.length)return 'raidSupportSent';
  if(!pay(state,{drops:10}))return 'materials';
  raid.support=[-1,-2].map((id,i)=>{
    const ant=createAnt(id,index(ENTRY+(i?2:-2),SURFACE-1),'soldier');
    ant.tier=2;return ant;
  });
  rally(state);
  return 'raidSupportSent';
}

export function strikeRaid(state,ant,emit) {
  const raid=state.world.raid;
  if(!raid||state.time<(ant.raidAttackAt??0)||ant.stunUntil>state.time)return;
  ant.raidAttackAt=state.time+1.2;
  ant.chargeUntil=state.time+0.18;
  ant.chargeX=Math.sign(column(raid.tile)-column(ant.tile));
  ant.chargeY=Math.sign(row(raid.tile)-row(ant.tile));
  const damage=attack(state.genes.acid);
  raid.hp=Math.max(0,raid.hp-damage);
  raid.stunUntil=state.time+0.15;
  raid.damage=damage;raid.damageAt=state.time;
  if(state.world.emergency)state.world.emergency.health=raid.hp;
  float(state,raid.tile,'−'+damage,'cost');
  emit('combat');
}

function steal(state,raid) {
  let remaining=bite(raid);
  for(const food of state.world.foods) {
    const n=Math.min(food.amount,remaining);
    food.amount-=n;remaining-=n;
    if(!remaining)return;
  }
  for(const key of ['seed','bread']) {
    const n=Math.min(state.stock[key],remaining);
    state.stock[key]-=n;remaining-=n;
    if(!remaining)return;
  }
}

export function updateRaid(state,notify,emit) {
  const {world,time}=state;
  const raid=world.raid;
  if(!raid)return;
  if(raid.hp<=0||time>=raid.until) {
    if(raid.hp<=0) {
      burst(world,raid.tile,time,'dust');state.drops+=5;
      float(state,raid.tile,feedbackText(state,'fxVictory'),'cost');
      float(state,raid.tile,'+5','income');
      notify('raidWon');emit('coin');
    } else markRaidLoss(state);
    world.raid=null;world.emergency=null;return;
  }
  const guard=nearestSoldiers(state).find((a)=>separation(a.tile,raid.tile)<=1 && a.next===null);
  if(guard&&time>=raid.attackCd) {
    guard.stunUntil=time+0.6;
    raid.attackCd=time+3;
  }
  if(time>=raid.lootAt) {
    if(!guard)steal(state,raid);
    raid.lootAt=time+5;
  }
}
export function raidTargets(world,tile) {
  return [...adjacent(tile),tile].filter((id)=>world.tiles[id]===OPEN);
}

export function restoreRaid(state,data) {
  const saved=data.raid;
  const previous=state.world.emergency;
  state.world.raid=null;
  if(saved&&['aphid','centipede'].includes(saved.kind)&&Number.isInteger(saved.tile)&&saved.tile>=0&&saved.tile<SIZE&&
    state.world.tiles[saved.tile]===OPEN&&Number.isFinite(saved.hp)&&saved.hp>0&&Number.isFinite(saved.until)) {
    spawnRaid(state,saved.kind,saved.tile);
    const raid=state.world.raid;
    raid.hp=Math.min(raid.maxHp,saved.hp);
    raid.until=Math.max(state.time,saved.until);
    for(const key of ['attackCd','lootAt','targetAt'])if(Number.isFinite(saved[key])&&saved[key]>=0)raid[key]=saved[key];
    raid.assigned=Array.isArray(saved.assigned)?saved.assigned.filter(Number.isInteger).slice(0,2):[];
    if(saved.support?.length===2)raid.support=saved.support.map((a,i)=>{
      const tile=Number.isInteger(a?.tile)&&state.world.tiles[a.tile]===OPEN?a.tile:index(ENTRY+i,SURFACE-1);
      const ant=createAnt(-1-i,tile,'soldier');ant.tier=2;return ant;
    });
  } else if(previous?.kind==='raid')spawnRaid(state,'aphid',previous.tile);
}
