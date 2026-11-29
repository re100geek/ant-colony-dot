import { float, feedbackText, feedbackPoint, badge } from './feedback.js';
import { SIZE, OPEN, SURFACE, DAY, ROOMS, row } from './config.js';
import { adjacent, noise, roomTiles } from './world.js';
import { pay } from './economy.js';
import { winRelic } from './expansion.js';
import { decodeTiles, encodeTiles } from './save.js';

export const SEASONS = ['spring','summer','autumn','winter'];
export const SEASON_LENGTH=3*DAY;
export const YEAR_LENGTH=4*SEASON_LENGTH;
export const seasonAt=(time)=>SEASONS[Math.floor(time/SEASON_LENGTH)%4];
export const yearAt=(time)=>Math.floor(time/YEAR_LENGTH)+1;
export const dayAt=(time)=>Math.floor(time/DAY)+1;
export const showers = (time) => seasonAt(time)==='summer' && time%90<20;
export const seasonRemaining = (time) => Math.ceil(SEASON_LENGTH-time%SEASON_LENGTH);
export const winterRate = (time) => seasonAt(time)==='winter'?1.15:1;
export const GENES = ['jar','jaw','glow','acid'];
export const GENE_COSTS = [3,6,10];
export const jarBonus = (level) => [0,0.15,0.30,0.50][level]??0;
export const jawSpeed = (level) => [1,1.30,1.60,2][level]??1;
export const nightShade = (level) => [1,0.75,0.50,0][level]??1;
export const attack = (level) => 1+0.5*(level??0);
export const pheromones = () => ({food:new Uint8Array(SIZE),guard:new Uint8Array(SIZE)});

export function initialEcology(state) {
  Object.assign(state,{ season:'spring',dna:0,genes:{jar:0,jaw:0,glow:0,acid:0},
    timeline:[],nextFrame:30,achievements:{},history:{},foodDays:0 });
  state.world.raid??=null;
  Object.assign(state.world,{pheromone:pheromones(),pheromoneAt:2,trails:{food:0,guard:0},deep:[],deepDug:0,deepSerial:0});
}

export function research(state, key, rank, emit) {
  if (!GENES.includes(key) || state.genes[key]+1!==rank || rank>3) return 'geneLocked';
  const cost=GENE_COSTS[rank-1];
  if (state.dna<cost) return 'needDna';
  state.dna-=cost;
  state.genes[key]=rank;
  if (key==='jar') state.world.jarLevel=rank;
  emit('hatch');
  return 'geneDone';
}

export function paintTrail(world, tile, mode) {
  if (world.tiles[tile]!==OPEN) return false;
  const keys=mode==='erase'?['food','guard']:[mode];
  for (const key of keys) {
    const trail=world.pheromone[key];
    if (!trail) return false;
    const next=mode==='erase'?0:12;
    if (!trail[tile] && next) world.trails[key]++;
    if (trail[tile] && !next) world.trails[key]--;
    trail[tile]=next;
  }
  return true;
}

export function clearTrails(world) {
  for (const key of ['food','guard']) { world.pheromone[key].fill(0); world.trails[key]=0; }
}

function fade(world,time) {
  if (time+0.000001<world.pheromoneAt) return;
  const ticks=Math.floor((time+0.000001-world.pheromoneAt)/2)+1;
  world.pheromoneAt+=ticks*2;
  if (!world.trails.food && !world.trails.guard) return;
  for (const key of ['food','guard']) {
    let count=0;
    const trail=world.pheromone[key];
    for (let tile=0;tile<trail.length;tile++) {
      trail[tile]=Math.max(0,trail[tile]-ticks);
      count+=Number(trail[tile]>0);
    }
    world.trails[key]=count;
  }
}

export const deepAt=(world,tile)=>world.deep.find((d)=>d.tile===tile||d.cells?.includes(tile));

export function uncover(state,tile,notify) {
  const {world}=state;
  if (row(tile)<26) return;
  world.deepDug++;
  if (world.deepDug%40 || world.deep.length>=3 || world.deep.some((d)=>d.tile===tile)) return;
  const kind=['water','amber','centipede'][world.deepSerial++%3];
  const event={tile,kind};
  if (kind==='water') event.cells=[tile,...adjacent(tile).filter((id)=>row(id)>=26).slice(0,2)];
  world.deep.push(event);
  notify('deepFound',{kind});
}

export function deepAction(state,tile,notify,emit) {
  const event=deepAt(state.world,tile);
  if (!event) return false;
  if (event.kind==='water') {
    if (!pay(state,{brick:2})) {notify('needDrain');return true;}
    notify('drained');
  } else if (event.kind==='amber') {
    state.dna+=3;
    state.drops+=15;
    state.history.amber=true;
    emit('coin');
    notify('amberSaved');
  } else {
    if (!event.fightUntil) {event.fightUntil=state.time+6;notify('centipedeFight');emit('alert');}
    return true;
  }
  state.world.deep.splice(state.world.deep.indexOf(event),1);
  return true;
}

function updateDeep(state,notify,emit) {
  for (const event of [...state.world.deep]) {
    if (!event.fightUntil || state.time+0.000001<event.fightUntil) continue;
    const guards=state.ants.filter((a)=>a.tier===2 && !(a.injuredUntil>state.time)).length;
    if (guards>=2) {
      state.drops+=40;
      if (noise(state.world.seed,event.tile,903)<0.25) winRelic(state,'amber');
      notify('centipedeWin');emit('coin');
    } else {
      const bread=Math.min(6,state.stock.bread);
      state.stock.bread-=bread;state.stock.seed=Math.max(0,state.stock.seed-6+bread);
      notify('centipedeLoss');emit('alert');
    }
    state.world.deep.splice(state.world.deep.indexOf(event),1);
  }
}

export function ecologicalOutput(state,room) {
  if (room.type==='flowerbed' && state.season==='spring') return 1.5;
  if (room.type!=='mushroom') return 1;
  const wet=roomTiles(room.x,room.y).some((id)=>adjacent(id).some((tile)=>deepAt(state.world,tile)?.kind==='water'));
  return (showers(state.time)?1.2:1)*(wet?1.25:1);
}

const achievementTests = (s) => ({
  firstRoom:s.world.rooms.some((r)=>r.type!=='queen'&&r.state!=='blueprint'),
  ants10:s.ants.length>=10, ants30:s.ants.length>=30, ants60:s.ants.length>=60,
  agrarian:s.era>=2, industrial:s.era>=3, royal:s.era>=4, firstBlueprint:s.history.blueprint,
  firstRelic:s.relics.length>0, firstAbsorption:s.diplomacy.absorbed>0,
  firstWinter:s.history.winter, firstAmber:s.history.amber,
});
export const ACHIEVEMENTS=['firstRoom','ants10','ants30','ants60','agrarian','industrial','royal','firstBlueprint',
  'firstRelic','firstAbsorption','firstWinter','firstAmber'];

function captureTime(state) {
  state.timeline.push({at:state.time,tiles:encodeTiles(state.world.tiles),ants:state.ants.length,era:state.era,
    rooms:state.world.rooms.filter((r)=>r.state!=='blueprint').map(({x,y,type})=>({x,y,type}))});
  if(state.timeline.length>24) state.timeline.shift();
  state.nextFrame+=30;
}

export function updateEcology(state,notify,emit) {
  const previous=state.season;
  state.season=seasonAt(state.time+0.000001);
  const need=state.ants.reduce((n,a)=>n+(a.tier===3?0.7:a.tier===2?0.72:0.6),0)*winterRate(state.time);
  state.foodDays=(state.stock.bread+state.stock.seed)/Math.max(1,need)/(DAY/60);
  if(previous==='winter'&&state.season==='spring') {
    state.dna+=2;state.history.winter=true;notify('winterPassed');
  }
  if(previous!==state.season) {
    if(state.season==='winter')float(state,feedbackPoint,feedbackText(state,'winter'),'info');
    notify('seasonChanged',{season:state.season,n:state.foodDays.toFixed(1),tile:feedbackPoint});
  }
  fade(state.world,state.time);
  updateDeep(state,notify,emit);
  if(state.time+0.000001>=state.nextFrame)captureTime(state);
  for (const [key,earned] of Object.entries(achievementTests(state))) {
    if (!earned||state.achievements[key]) continue;
    state.achievements[key]=true;
    if(key==='firstRoom')badge(state,'stamps');
    notify('achievementEarned',{title:key});
  }
}

const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const finite=(n,hi=1e12)=>Number.isFinite(n)&&n>=0&&n<=hi;
export function saveEcology(state) {
  const world=state.world;
  const trails=Object.fromEntries(['food','guard'].map((key)=>[key,Array.from(world.pheromone[key])
    .flatMap((n,tile)=>n?[[tile,n]]:[])]));
  return {dna:state.dna,genes:state.genes,timeline:state.timeline,achievements:state.achievements,
    history:state.history,nextFrame:state.nextFrame,deep:world.deep,deepDug:world.deepDug,
    deepSerial:world.deepSerial,pheromone:trails,pheromoneAt:world.pheromoneAt};
}

export function restoreEcology(state,data) {
  const {world}=state;
  state.season=seasonAt(state.time);
  if(integer(data.dna,0,1e9))state.dna=data.dna;
  for(const key of GENES) if(integer(data.genes?.[key],0,3))state.genes[key]=data.genes[key];
  world.jarLevel=state.genes.jar;
  for(const key of ACHIEVEMENTS) if(data.achievements?.[key]===true)state.achievements[key]=true;
  for(const key of ['blueprint','winter','amber']) if(data.history?.[key]===true)state.history[key]=true;
  if(integer(data.deepDug,0,1e9))world.deepDug=data.deepDug;
  if(integer(data.deepSerial,0,1e9))world.deepSerial=data.deepSerial;
  world.deep=Array.isArray(data.deep)?data.deep.slice(0,8).filter((d)=>d&&integer(d.tile,26*32,SIZE-1)&&
    ['water','amber','centipede'].includes(d.kind)&&world.tiles[d.tile]===OPEN).map((d)=>({tile:d.tile,kind:d.kind,
    cells:d.kind==='water'?[d.tile,...adjacent(d.tile).filter((i)=>row(i)>=26).slice(0,2)]:undefined,
    fightUntil:finite(d.fightUntil)?d.fightUntil:undefined})): [];
  if(Array.isArray(data.timeline))state.timeline=data.timeline.slice(-24).filter(validFrame);
  state.nextFrame=finite(data.nextFrame)&&data.nextFrame>state.time?data.nextFrame:(Math.floor(state.time/30)+1)*30;
  world.pheromoneAt=finite(data.pheromoneAt)&&data.pheromoneAt>state.time?data.pheromoneAt:state.time+2;
  for(const key of ['food','guard']) if(Array.isArray(data.pheromone?.[key])) {
    for(const item of data.pheromone[key].slice(0,SIZE)) {
      if(!Array.isArray(item)||!integer(item[0],0,SIZE-1)||!integer(item[1],1,15)||world.tiles[item[0]]!==OPEN)continue;
      world.pheromone[key][item[0]]=item[1];
    }
    world.trails[key]=world.pheromone[key].reduce((n,x)=>n+Number(x>0),0);
  }
}
function validFrame(frame) {
  if(!frame||!finite(frame.at)||!integer(frame.era,1,4)||!integer(frame.ants,0,SIZE*3)||!Array.isArray(frame.rooms)||
    frame.rooms.length>SIZE||!frame.rooms.every((r)=>r&&integer(r.x,0,29)&&integer(r.y,SURFACE,36)&&Object.hasOwn(ROOMS,r.type)))return false;
  try{decodeTiles(frame.tiles);return true;}catch{return false;}
}
