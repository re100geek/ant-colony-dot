import { blueprint, missing } from './construction.js';
import { synergy } from './expansion.js';
import { PADS, SECTOR_WIDTH, SECTOR_HEIGHT } from './sector.js';
import { guideBox } from './guides.js';
import { nightShade, showers } from './ecology.js';
import {
  WIDTH, HEIGHT, SURFACE, TILE, SIZE, OPEN, ENTRY, DAY, STRIDE, HATCH_TIME, palette,
  center, column, row, clamp,
} from './config.js';
import { noise, roomSpot } from './world.js';
import { drawSprite } from './sprites.js';

export function weatherAt(seed, time) {
  const phase = Math.floor(time / 72);
  if (!phase) return 'clear';
  return ['clouds', 'rain', 'clear'][Math.floor(noise(seed, phase, 52) * 3)];
}

// 화면 폭 전체에 이어지는 바깥 풍경(하늘·능선·언덕·풀)의 좌우 여백

export function drawRooms(ctx,state,visualTime) {
  const { world, time, young } = state;
  for (const room of world.rooms) {
    const [x, y] = center(roomSpot(room));
    if (blueprint(room)) {ctx.globalAlpha=0.35;drawSprite(ctx,room.type+'Mark',x-3,y-3);ctx.globalAlpha=1;continue;}
    // 방 표식은 2배로 그려 24×16 칸 안에서도 무엇인지 읽히게
    drawSprite(ctx,room.type+'Mark',x-7,y-5,false,2);
    if(room.flashUntil>state.time) {
      const left=room.x*TILE,top=room.y*TILE;
      ctx.fillStyle=palette[11];
      ctx.fillRect(left,top,24,1);ctx.fillRect(left,top+15,24,1);
      ctx.fillRect(left,top,1,16);ctx.fillRect(left+23,top,1,16);
      for(const [dx,dy] of [[-2,-2],[24,-2],[-2,16],[24,16]]) {
        ctx.fillStyle=palette[0];ctx.fillRect(left+dx,top+dy,3,3);
        ctx.fillStyle=palette[10];ctx.fillRect(left+dx+1,top+dy+1,1,1);
      }
    }
    const sy=synergy(world,room);
    if (sy.speed || sy.queen || sy.rest || state.relics.some((r)=>r.equipped?.roomId===room.id)) {
      ctx.fillStyle=palette[20];ctx.fillRect(x-4,y-5,2,1);
    }
    if (room.mode==='idle'||room.mode==='overtime') {
      ctx.fillStyle=palette[room.mode==='idle'?16:10];ctx.fillRect(x+6,y-5,2,1);
    }
    if (state.quest?.target===room.id && Math.floor(time*4)%2) {
      ctx.fillStyle=palette[11];ctx.fillRect(x-8,y-3,1,1);ctx.fillRect(x-6,y-5,1,1);
    }
    for (let i = 0; i < room.stock; i++) {
      const side = i < 4 ? -1 : 1;
      drawSprite(ctx, 'seed', x + side * (7 + (i % 2) * 2) - 2, y + 8 - Math.floor(i % 4 / 2) * 2, side > 0);
    }
    if (room.type === 'queen') {
      const phase = time % 25;
      const offset = phase > 20 ? Math.max(0, 4 - Math.abs(phase - 22.5) * 2) : 0;
      drawSprite(ctx, 'queen', x - 6 + offset, y + 1, phase > 22.5);
    }
  }
  const cradle = world.rooms.find((room) => room.type === 'nursery' && !blueprint(room)) ?? world.rooms[0];
  const [x, y] = center(roomSpot(cradle));
  for (const [i, item] of young.slice(0, 5).entries()) {
    const worm = item.age >= HATCH_TIME;
    const wiggle = worm ? Math.floor(time * 4 + i) % 2 : 0;
    drawSprite(ctx, worm ? 'larva' : 'egg', x - 11 + i * 4, y + 8 - (i % 2) * 4 + wiggle);
  }
}

export function drawAnts(ctx, state) {
  const overlap = new Map();
  const support=state.world.raid?.support??[];
  for (const ant of [...state.ants,...support]) {
    if(!Number.isFinite(ant.tile))continue;
    const [fromX, fromY] = center(ant.tile);
    const [nextX, nextY] = center(ant.next ?? ant.tile);
    const slot = overlap.get(ant.tile) ?? 0;
    overlap.set(ant.tile, slot + 1);
    const charge=ant.chargeUntil>state.time?(ant.chargeUntil-state.time>0.09?2:1):0;
    const x = fromX+Math.round((nextX-fromX)*ant.progress)+[[0,0],[1,-1],[-1,1],[2,0],[-2,0],[0,2]][slot%6][0]+charge*(ant.chargeX??0);
    const y = fromY+Math.round((nextY-fromY)*ant.progress)+[[0,0],[1,-1],[-1,1],[2,0],[-2,0],[0,2]][slot%6][1]+charge*(ant.chargeY??0);
    const pose = ((Math.floor(ant.walk / STRIDE) % 4) + 4) % 4;
    drawSprite(ctx, ant.role + pose, x - 4, y - (ant.role === 'worker' ? 3 : 4), ant.facing < 0);
    // 계급 표시: 병정은 머리 위 금색 눈금, 3계급은 두 칸
    if (ant.tier > 1) {
      ctx.fillStyle = palette[10];
      ctx.fillRect(x - 2, y - (ant.role === 'worker' ? 6 : 7), 4, 1);
      if (ant.tier > 2) ctx.fillRect(x - 1, y - (ant.role === 'worker' ? 8 : 9), 2, 1);
    }
    if (ant.supply) drawSprite(ctx,ant.supply.key,x+ant.facing*4-2,y-7);
    if (ant.cargo) drawSprite(ctx, ant.cargo.kind, x + ant.facing * 4 - 2, y - 6 + pose % 2);
  }
}

export function drawRaid(ctx,state) {
  const raid=state.world.raid;
  if(!raid||!Number.isFinite(raid.tile))return;
  const {time}=state;
  const [x,y]=center(raid.tile);
  const kind=raid.kind==='centipede'?'Centipede':'Aphid';
  const flashing=raid.stunUntil>time;
  const art='raid'+(flashing?'White':'')+kind;
  // 발밑 그림자와 1px 먹선 외곽으로 나무·개미 무리 속에서도 침입자가 구분되게
  ctx.fillStyle=palette[0];
  ctx.globalAlpha=.45;ctx.fillRect(x-6,y+4,12,2);ctx.globalAlpha=1;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) drawSprite(ctx,art,x-9+dx,y-15+dy,false,2,true);
  drawSprite(ctx,art,x-9,y-15,false,2);
  // 침입자 타일 모서리 표시 — 개미 무리에 묻혀도 위치가 보이게
  const left=column(raid.tile)*TILE, top=row(raid.tile)*TILE;
  if(Math.floor(time*4)%2) {
    ctx.fillStyle=palette[22];
    for(const [dx,dy,sx,sy] of [[-1,-1,1,1],[8,-1,-1,1],[-1,8,1,-1],[8,8,-1,-1]]) {
      ctx.fillRect(left+dx,top+dy,3,1);ctx.fillRect(left+dx+(sx<0?-2:0),top+dy,1,3);
    }
  }
  // 타격 순간: 픽셀 타격점을 둘러 4방향 흰 점이 튀어 전투가 보이게
  if(Number.isFinite(raid.damageAt)&&time-raid.damageAt<0.18) {
    ctx.fillStyle=palette[11];
    for(const [dx,dy] of [[-10,-16],[9,-17],[-11,-6],[10,-5]]) ctx.fillRect(x+dx,y+dy,1,1);
  }
}

export function drawActivity(ctx, state, visualTime) {
  const { world, time } = state;
  for (const food of world.foods) {
    const [x, y] = center(food.tile);
    drawSprite(ctx, food.kind, x - 2, y - 2);
    if (food.priority > time) drawSprite(ctx, 'flag', x - 2, y - 9 - Math.floor(time * 4) % 2);
  }
  if(world.raid&&Number.isFinite(world.raid.tile)) {
    // 침입자는 개미들 위에 따로 그린다(drawRaid) — 무리에 묻히지 않게
  }
  for (const job of world.jobs) {
    const [x, y] = center(job.tile);

    if (job.workers) drawSprite(ctx, 'dust', x - 3 + Math.floor(time * 29) % 6, y - Math.floor(time * 13) % 5);
  }
  for (const item of world.particles) {
    const [x, y] = center(item.tile);
    const age = time - item.time;
    for (const dx of [-12, -4, 8, 13]) drawSprite(ctx, item.kind, x + dx * age, y - 14 * age + 9 * age ** 2);
  }
}

export function drawWeather(ctx, state, view) {
  const { time, world } = state;
  const day = time % DAY;
  const weather = showers(time)?'rain':weatherAt(world.seed,time)==='clouds'?'clouds':'clear';
  const darkness = clamp(Math.min((day - 86) / 18, (DAY - day) / 12), 0, 1);
  const shade = Math.max(darkness * 0.45 * nightShade(state.genes.glow), weather === 'clear' ? 0 : 0.12);
  if (shade) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = shade;
    ctx.fillStyle = palette[0];
    ctx.fillRect(view.x, view.y, view.w, view.h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  if (darkness * nightShade(state.genes.glow) > 0.45) drawSprite(ctx, 'lamp', ENTRY * TILE + 1, SURFACE * TILE);
  if (weather !== 'rain') return;
  for (let i = 0; i < 36; i++) {
    const x = Math.floor(view.x + noise(world.seed, i, 102) * view.w);
    const y = Math.floor(noise(world.seed, i, 103) * 51 + time * (24 + i % 8)) % 51;
    drawSprite(ctx, 'rain', x, y);
  }
}

function dotted(ctx,x,y,w,h) {
  ctx.fillStyle=palette[10];
  for(let i=0;i<w;i+=3){ctx.fillRect(x+i,y,1,1);ctx.fillRect(x+i,y+h-1,1,1);}
  for(let i=0;i<h;i+=3){ctx.fillRect(x,y+i,1,1);ctx.fillRect(x+w-1,y+i,1,1);}
}

export function drawExtras(ctx,state,preview) {
  for (const m of state.world.modules) {
    const [x,y]=center(m.tile);
    drawSprite(ctx,'silo',x-4,y-4);
    if(m.active) {
      ctx.fillStyle=palette[16];ctx.fillRect(x+Math.floor(state.time*5)%3,y-5,2,1);
    }
  }
  for (const [i,n] of state.diplomacy.neighbors.entries()) {
    const x=149+i*9,y=50;
    drawSprite(ctx,'tinyFlag',x,y);
    ctx.fillStyle=palette[{neutral:16,ally:20,rival:22,absorbed:10}[n.state]];
    ctx.fillRect(x,y,2,2);
  }
  const transport=state.sector.transport;
  if(transport) {
    const progress=(state.time-transport.at)/0.3;
    const i=Math.floor(progress);
    if(i<transport.path.length) {
      const [x,y]=center(transport.path[i]);
      const [tx,ty]=center(transport.path[i+1]??transport.path[i]);
      const a=progress-i;
      const px=x+Math.round((tx-x)*a),py=y+Math.round((ty-y)*a);
      drawSprite(ctx,'worker'+Math.floor(state.time*8)%4,px-4,py-3,tx<x);
      drawSprite(ctx,transport.key,px+(tx<x?-7:2),py-6);
    }
  }
  const event=state.world.emergency;
  if(event?.kind==='mold') {
    const [x,y]=center(event.tile);
    ctx.fillStyle=palette[22];ctx.fillRect(x-2,y-7,2,2);
  }

}

export function renderSector(ctx,state,moss) {
  ctx.fillStyle=moss;ctx.fillRect(-WIDTH,-HEIGHT,WIDTH*3,HEIGHT*3);
  for(let y=0;y<SECTOR_HEIGHT;y+=TILE)for(let x=0;x<SECTOR_WIDTH;x+=TILE) {
    if (noise(state.world.seed,x,y+15)<0.035) drawSprite(ctx,'root',x,y);
  }
  for(const [i,[x,y]] of PADS.entries()) {
    ctx.fillStyle=palette[2];ctx.fillRect(x*TILE,y*TILE,24,16);
    dotted(ctx,x*TILE,y*TILE,24,16);
    const type=i===0?'store':state.sector.rooms.find((r)=>r.id===i)?.type;
    if(type)drawSprite(ctx,type+'Mark',x*TILE+8,y*TILE+5);
  }
}

export function drawEcology(ctx,state,view) {
  const {world,time,season}=state;
  for(const key of ['food','guard']) {
    if(!world.trails[key])continue;
    const trail=world.pheromone[key];
    ctx.fillStyle=palette[key==='food'?20:22];
    for(let tile=0;tile<SIZE;tile++) {
      if(!trail[tile]||world.tiles[tile]!==OPEN)continue;
      const [x,y]=center(tile);
      ctx.globalAlpha=0.35+0.55*trail[tile]/15;
      ctx.fillRect(x-2,y+(key==='food'?1:2),1,1);
      ctx.fillRect(x,y+(key==='food'?1:2),1,1);
    }
    ctx.globalAlpha=1;
  }
  if(season==='autumn'||season==='winter')for(let i=0;i<35;i++) {
    const x=Math.floor(view.x+noise(world.seed,i,804)*view.w);
    const y=season==='winter'?52+Math.floor(noise(world.seed,i,805)*5):32+Math.floor((time*3+i*29)%23);
    drawSprite(ctx,season==='winter'?'snowDot': i%2?'fallLeaf':'fallLeaf2',x,y);
  }
  if(state.genes.glow<3) {
    ctx.fillStyle=palette[0];ctx.globalAlpha=.55;ctx.fillRect(view.x,32*TILE,view.w,HEIGHT-32*TILE);ctx.globalAlpha=1;
  }
  for(const event of world.deep) {
    const concealed=state.genes.glow<3&&row(event.tile)>=32;
    for(const tile of event.cells??[event.tile]) {
      const [x,y]=center(tile);
      const frame=Math.floor(time*4)%2;
      const art=concealed?'deepOutline':event.kind+frame;
      // 물웅덩이(여러 칸)는 타일 크기로, 호박·지네 둥지(한 칸)는 2배로 그려 발견물이 묻히지 않게
      if(concealed||event.cells) drawSprite(ctx,art,x-3,y-3);
      else drawSprite(ctx,art,x-6,y-6,false,2);
    }
    if(event.kind==='centipede'&&!concealed) {
      const [x,y]=center(event.tile);
      const left=event.fightUntil?Math.max(0,event.fightUntil-time):0;
      // 6초 전투의 남은 시간을 6칸 눈금으로 — 진행 중임을 화면에서 바로 알 수 있게
      const lit=event.fightUntil?Math.ceil(left):0;
      for(let i=0;i<6;i++) {
        ctx.fillStyle=palette[i<lit?10:2];
        ctx.fillRect(x-9+i*3,y-13,2,2);
      }
      if(event.fightUntil&&Math.floor(time*3)%2) {
        ctx.fillStyle=palette[22];
        ctx.fillRect(x-9,y-13,1,1);ctx.fillRect(x+8,y-13,1,1);
      }
    }
  }
}

export function blueprintGuides(ctx,state,visualTime) {
  for(const room of state.world.rooms) {
    if(!blueprint(room))continue;
    guideBox(ctx,room.x,room.y,3,2,'build',visualTime,{dotted:true});
    const [x,y]=center(roomSpot(room));
    const count=missing(room).reduce((n,[,amount])=>n+amount,0);
    for(let i=0;i<count;i++) {
      ctx.fillStyle=palette[0];ctx.fillRect(x-10+i*3,y+5,3,3);
      ctx.fillStyle=palette[10];ctx.fillRect(x-9+i*3,y+6,1,1);
    }
  }
}

export function raidHUD(ctx,state,camera) {
  const raid=state.world.raid;
  if(!raid||!Number.isFinite(raid.tile))return;
  const [wx,wy]=center(raid.tile);
  const s=Math.max(2,camera.scale);
  const w=7*s,h=2*s+1;
  const x=(wx-Math.round(camera.x))*camera.scale;
  // 입구(지표)처럼 화면 위쪽에 붙은 침입자는 체력 바를 머리 위가 아니라 발밑에 그린다(HUD에 가려지지 않게)
  const yOff=row(raid.tile)>8?-22:6;
  const y=(wy+yOff-Math.round(camera.y))*camera.scale;
  const ratio=clamp(raid.hp/raid.maxHp,0,1);
  ctx.fillStyle=palette[0];ctx.fillRect(x-Math.round(w/2)-1,y-1,w+2,h+2);
  ctx.fillStyle=palette[3];ctx.fillRect(x-Math.round(w/2),y,w,h);
  ctx.fillStyle=ratio>0.5?palette[22]:ratio>0.25?palette[6]:palette[17];
  ctx.fillRect(x-Math.round(w/2),y,Math.max(1,Math.round(w*ratio)),h);
  // 칸 구분선을 1px 남겨 남은 체력이 눈금처럼 읽히게
  ctx.fillStyle=palette[0];
  for(let i=1;i<4;i++)ctx.fillRect(x-Math.round(w/2)+Math.round(w*i/4),y,1,h);
}
