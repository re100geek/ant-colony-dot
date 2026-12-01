import { float, feedbackText, shake } from './feedback.js';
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

// 침입자 상태를 통째로 비운다 — 손실 처리에서 예외가 나도 경보가 영구히 남지 않게 순서를 지킨다
function clearRaid(state) {
  state.world.raid=null;
  if(state.world.emergency?.kind==='raid')state.world.emergency=null;
}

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
  return [...state.ants,...(raid.support??[])].filter((ant)=>ant.tier===2&&!(ant.injuredUntil>state.time))
    .sort((a,b)=>separation(a.next??a.tile,raid.tile)-separation(b.next??b.tile,raid.tile));
}

export function rally(state) {
  const raid=state.world.raid;
  if(!raid||!Number.isFinite(raid.tile))return 'noEmergency';
  const guards=nearestSoldiers(state).slice(0,2);
  raid.assigned=guards.map((ant)=>ant.id);
  for(const guard of guards) {guard.retryAt=0;guard.decisionAt=0;}
  if(!guards.length)return 'raidNoGuards';
  raid.targetAt=state.time;
  return 'raidRallied';
}

// 지원병은 반드시 뚫린 통로 위에 세운다(벽 속에 갇히면 지원이 무의미해진다)
function supportSpot(state,i) {
  const {world}=state;
  const tiles=[ENTRY-2,ENTRY-1,ENTRY,ENTRY+1,ENTRY+2]
    .map((x)=>index(Math.min(COLS-1,Math.max(0,x)),SURFACE-1))
    .filter((tile)=>world.tiles[tile]===OPEN);
  return tiles[i]??tiles[0]??index(ENTRY,SURFACE-1);
}

export function summon(state) {
  const raid=state.world.raid;
  if(!raid)return 'noEmergency';
  if(raid.support?.length)return 'raidSupportSent';
  if(!pay(state,{drops:10}))return 'materials';
  raid.support=[-1,-2].map((id,i)=>{
    const ant=createAnt(id,supportSpot(state,i),'soldier');
    ant.tier=2;return ant;
  });
  rally(state);
  return 'raidSupportSent';
}

export function strikeRaid(state,ant,emit) {
  const raid=state.world.raid;
  if(!raid||!Number.isFinite(raid.tile)||state.time<(ant.raidAttackAt??0)||ant.stunUntil>state.time)return;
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
  // 가위턱·산성 연구로 피해가 클수록 더 크게 흔들린다
  shake(state,damage>=2?2:1);
  emit('hit');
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

// 저장·구버전에서 온 침입자 상태를 매 틱 검사해, 잘못된 값이 루프를 멈추거나 교착을 만들지 않게 한다
export function sanitizeRaid(state) {
  const raid=state.world.raid;
  if(!raid)return null;
  const {world,time}=state;
  if(!Number.isFinite(raid.tile)||raid.tile<0||raid.tile>=SIZE||world.tiles[raid.tile]!==OPEN){clearRaid(state);return null;}
  if(!Number.isFinite(raid.hp))raid.hp=0;
  if(!Number.isFinite(raid.maxHp)||raid.maxHp<=0)raid.maxHp=hpFor(raid.kind);
  if(!Number.isFinite(raid.until))raid.until=time+lengthFor(raid.kind);
  if(!Array.isArray(raid.support))raid.support=[];
  raid.support=raid.support.filter((ant)=>ant&&Number.isFinite(ant.tile)&&world.tiles[ant.tile]===OPEN);
  const alive=new Set([...state.ants,...raid.support].map((ant)=>ant.id));
  raid.assigned=Array.isArray(raid.assigned)?raid.assigned.filter((id)=>alive.has(id)).slice(0,2):[];
  raid.targetAt=Number.isFinite(raid.targetAt)?raid.targetAt:0;
  if(time>raid.until+10){clearRaid(state);return null;} // 어떤 이유로든 끝나지 않은 경보는 닫는다
  return raid;
}

export function updateRaid(state,notify,emit) {
  const {world,time}=state;
  const raid=sanitizeRaid(state);
  if(!raid) {
    // 침입자 없이 경보만 남은 상태(구버전·손상 저장)는 닫는다 — 남아 있으면 다음 경보도 막는다
    if(state.world.emergency?.kind==='raid')state.world.emergency=null;
    return;
  }
  if(raid.hp<=0||time>=raid.until) {
    const won=raid.hp<=0;
    clearRaid(state); // 효과 처리에서 예외가 나도 경보·침입자는 이미 정리된 상태로 남는다
    try {
      if(won) {
        burst(world,raid.tile,time,'dust');state.drops+=5;
        shake(state,3);
        float(state,raid.tile,feedbackText(state,'fxVictory'),'cost');
        float(state,raid.tile,'+5','income');
        notify('raidWon');emit('coin');
      } else markRaidLoss(state);
    } catch(error) {
      console.error('raidEnd',error);
    }
    return;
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
