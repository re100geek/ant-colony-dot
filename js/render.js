import { drawFloaters, drawPings, drawRipples, drawConfirm } from './feedback-render.js';
import { drawGuides, guideBox } from './guides.js';
import { nightShade, showers } from './ecology.js';
import { PADS, SECTOR_WIDTH, SECTOR_HEIGHT } from './sector.js';
import { blueprint, missing } from './construction.js';
import { synergy } from './expansion.js';
import {
  WIDTH, HEIGHT, COLS, ROWS, TILE, SIZE, SURFACE, ENTRY, OPEN, STRIDE, DAY, HATCH_TIME,
  palette, ROOM_TYPES, index, row, column, center, clamp,
} from './config.js';
import { noise, roomAt, roomSpot } from './world.js';
import { drawSprite, sprite } from './sprites.js';

const bands = [[8, 'topsoil'], [15, 'clayEarth'], [23, 'ochre'], [30, 'stone']];
const surfacePlants = ['grass', 'clover', 'grass', 'reed', 'flower'];

export function weatherAt(seed, time) {
  const phase = Math.floor(time / 72);
  if (!phase) return 'clear';
  return ['clouds', 'rain', 'clear'][Math.floor(noise(seed, phase, 52) * 3)];
}

function drawLandscape(ctx, world) {
  ctx.fillStyle = palette[23];
  ctx.fillRect(0, 0, WIDTH, SURFACE * TILE);
  for (let y = 36; y < SURFACE * TILE; y += 4) {
    for (let x = 0; x < WIDTH; x += 8) drawSprite(ctx, 'sky', x, y, (x + y) % 16 < 8);
  }
  for (const [x, y, scale] of [[7, 11, 1], [52, 17, 2], [104, 8, 1], [150, 14, 1], [207, 8, 2]]) {
    drawSprite(ctx, 'cloud', x, y, false, scale);
  }
  for (const [x, y, scale] of [[-20, 31, 4], [26, 36, 3], [61, 31, 4], [106, 36, 3],
    [140, 27, 5], [192, 34, 4], [231, 36, 3]]) {
    drawSprite(ctx, 'ridge', x, y, x % 2 === 0, scale);
  }
  for (const [x, y, scale] of [[-9, 39, 3], [27, 42, 2], [47, 38, 4], [91, 44, 2],
    [114, 37, 4], [167, 42, 3], [207, 39, 4]]) {
    drawSprite(ctx, 'hill', x, y, x % 2 === 0, scale);
  }
  ctx.fillStyle = palette[18];
  ctx.fillRect(0, 52, WIDTH, 4);
  for (let x = 0; x < COLS; x++) {
    if (x >= ENTRY - 1 && x <= ENTRY + 1) continue;
    const name = surfacePlants[Math.floor(noise(world.seed, x, 8) * surfacePlants.length)];
    drawSprite(ctx, name, x * TILE, 56 - sprite(name).height, x % 2 === 0);
  }
  drawSprite(ctx, 'mound', ENTRY * TILE - 3, 51);
}

function layerAt(world, x, y) {
  const ripple = Math.floor(noise(world.seed, Math.floor(x / 4), 28) * 3) - 1;
  let layer = 0;
  while (layer < 3 && y >= bands[layer + 1][0] + ripple) layer++;
  return layer;
}

function drawTile(ctx, world, id) {
  const x = column(id);
  const y = row(id);
  if (y < SURFACE) return;
  const left = x * TILE;
  const top = y * TILE;
  const open = world.tiles[id] === OPEN;
  const layer = layerAt(world, x, y);
  if (!open) {
    drawSprite(ctx, bands[layer][1], left, top, x % 2 === y % 2);
    if (y === SURFACE || layer > layerAt(world, x, y - 1)) {
      // 지층 경계: 딱 떨어진 계단 대신 점선과 흘러내린 점으로 이어 준다
      ctx.fillStyle = palette[2];
      for (let i = 0; i < TILE; i++) {
        if (noise(world.seed, x * TILE + i, y * 7 + 3) > 0.35) ctx.fillRect(left + i, top, 1, 1);
      }
      ctx.fillStyle = palette[layer === 0 ? 3 : layerAt(world, x, y - 1) === 1 ? 6 : 8];
      for (let i = 0; i < TILE; i++) {
        if (noise(world.seed, x * TILE + i, y * 5 + 11) > 0.78) ctx.fillRect(left + i, top + 2, 1, 1);
      }
    }
    const detail = noise(world.seed, x, y);
    if (detail < 0.02) drawSprite(ctx, ['root', 'pebble', 'fossil'][Math.min(layer, 2)], left, top);
    else if (detail > 0.985) drawSprite(ctx, 'pebble', left, top, true);
    return;
  }
  drawSprite(ctx, 'tunnel', left, top, x % 2 === y % 2);
  const room = roomAt(world, id);
  // 벽은 1px 그늘, 바닥은 1px 빛으로 굴착된 공간처럼 보이게
  const openAt = (id) => id >= 0 && id < SIZE && world.tiles[id] === OPEN;
  ctx.fillStyle = palette[1];
  if (!openAt(id - COLS)) ctx.fillRect(left, top, TILE, 1);
  if (!openAt(id - 1)) ctx.fillRect(left, top + 1, 1, TILE - 1);
  if (!openAt(id + 1)) ctx.fillRect(left + TILE - 1, top + 1, 1, TILE - 1);
  ctx.fillStyle = palette[4];
  if (!openAt(id + COLS)) ctx.fillRect(left, top + TILE - 1, TILE, 1);
  if (room && y === room.y + 1) drawSprite(ctx, 'edge', left, top + 7);
  if (world.paved?.[id]) drawSprite(ctx,'pavement',left,top);
}

// 월드 밖 여백을 같은 재질로 이어 그려 화면에 검은 띠가 남지 않게 한다
function tilePattern(ctx, name) {
  const tile = sprite(name);
  const swatch = document.createElement('canvas');
  swatch.width = tile.width;
  swatch.height = tile.height;
  const g = swatch.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(tile, 0, 0);
  return ctx.createPattern(swatch, 'repeat');
}

export function createRenderer(canvas) {
  const terrain = document.createElement('canvas');
  terrain.width = WIDTH;
  terrain.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  const ground = terrain.getContext('2d', { alpha: false });
  ground.imageSmoothingEnabled = false;
  return {
    canvas, ctx, terrain, ground,
    skyFill: tilePattern(ctx, 'sky'),
    rockFill: tilePattern(ctx, 'stone'),
    mossFill: tilePattern(ctx, 'mossTile'),
    soils:bands.map(([,name])=>tilePattern(ctx,name)),
  };
}

function fillSurroundings(renderer,camera,scale) {
  const {ctx,canvas}=renderer;
  const vx=Math.round(camera.x),vy=Math.round(camera.y);
  const width=canvas.width/scale,height=canvas.height/scale;
  if(camera.wide) {
    ctx.fillStyle=renderer.skyFill;ctx.fillRect(vx,vy,width,height);
    const levels=[SURFACE,15,23,30];
    for(let i=0;i<levels.length;i++) {
      const y=levels[i]*TILE;
      ctx.fillStyle=renderer.soils[i];
      ctx.fillRect(vx,y,width,(levels[i+1]??Math.max(ROWS,Math.ceil((vy+height)/TILE)))*TILE-y);
    }
    return;
  }
  if(vy<0) {
    ctx.fillStyle=renderer.skyFill;ctx.fillRect(vx,vy,width,-vy);
  }
  if(vy+height>HEIGHT) {
    ctx.fillStyle=renderer.rockFill;ctx.fillRect(vx,HEIGHT,width,vy+height-HEIGHT);
  }
}
export function paintTerrain(renderer, world) {
  drawLandscape(renderer.ground, world);
  for (let id = SURFACE * COLS; id < COLS * ROWS; id++) drawTile(renderer.ground, world, id);
}

export function patchTerrain(renderer, world, changes) {
  for (const id of new Set(changes)) drawTile(renderer.ground, world, id);
}

export function resizeView(renderer, camera, width, height) {
  camera.sizes = width >= 300 && height >= 214 ? [2, 3, 4] : [1, 2, 3];
  if (!camera.sizes.includes(camera.scale)) camera.scale = camera.sizes[1];
  const step = camera.scale;
  // 가로가 월드보다 넓으면 월드 폭에 딱 맞춘다(양옆은 페이지 배경으로 액자처럼)
  renderer.canvas.width = camera.wide ? Math.ceil(width/step)*step : Math.max(step, Math.min(Math.floor(width / step), camera.sector ? SECTOR_WIDTH : WIDTH) * step);
  renderer.canvas.height = camera.wide ? Math.ceil(height/step)*step : Math.max(step,Math.floor(height/step)*step);
  renderer.ctx.imageSmoothingEnabled = false;
  constrain(renderer, camera);
}

export function constrain(renderer, camera) {
  const scale = camera.scale;
  const width = renderer.canvas.width / scale;
  const height = renderer.canvas.height / scale;
  const w=camera.sector?SECTOR_WIDTH:WIDTH,h=camera.sector?SECTOR_HEIGHT:HEIGHT;
  camera.x = width >= w ? (w - width) / 2 : clamp(camera.x, 0, w - width);
  camera.y = height >= h ? (h - height) / 2 : clamp(camera.y, 0, h - height);
}

export function toWorld(renderer, camera, point) {
  const rect = renderer.canvas.getBoundingClientRect();
  const scale = camera.scale;
  return {
    x: (point.x - rect.left) / scale + Math.round(camera.x),
    y: (point.y - rect.top) / scale + Math.round(camera.y),
  };
}

function drawRooms(ctx,state,visualTime) {
  const { world, time, young } = state;
  for (const room of world.rooms) {
    const [x, y] = center(roomSpot(room));
    if (blueprint(room)) ctx.globalAlpha=0.35;
    drawSprite(ctx,room.type+'Mark',x-3,y-3);
    ctx.globalAlpha=1;
    if(blueprint(room))continue;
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

function drawAnts(ctx, state) {
  const overlap = new Map();
  const support=state.world.raid?.support??[];
  for (const ant of [...state.ants,...support]) {
    const [fromX, fromY] = center(ant.tile);
    const [nextX, nextY] = center(ant.next ?? ant.tile);
    const slot = overlap.get(ant.tile) ?? 0;
    overlap.set(ant.tile, slot + 1);
    const charge=ant.chargeUntil>state.time?(ant.chargeUntil-state.time>0.09?2:1):0;
    const x = fromX+Math.round((nextX-fromX)*ant.progress)+[0,1,-1][slot%3]+charge*(ant.chargeX??0);
    const y = fromY+Math.round((nextY-fromY)*ant.progress)+[0,-1,1][slot%3]+charge*(ant.chargeY??0);
    const pose = ((Math.floor(ant.walk / STRIDE) % 4) + 4) % 4;
    drawSprite(ctx, ant.role + pose, x - 4, y - (ant.role === 'worker' ? 3 : 4), ant.facing < 0);
    if (ant.supply) drawSprite(ctx,ant.supply.key,x+ant.facing*4-2,y-7);
    if (ant.cargo) drawSprite(ctx, ant.cargo.kind, x + ant.facing * 4 - 2, y - 6 + pose % 2);
  }
}

function drawActivity(ctx, state, visualTime) {
  const { world, time } = state;
  for (const food of world.foods) {
    const [x, y] = center(food.tile);
    drawSprite(ctx, food.kind, x - 2, y - 2);
    if (food.priority > time) drawSprite(ctx, 'flag', x - 2, y - 9 - Math.floor(time * 4) % 2);
  }
  if(world.raid) {
    const raid=world.raid;
    const [x,y]=center(raid.tile);
    const kind=raid.kind==='centipede'?'Centipede':'Aphid';
    const flashing=raid.stunUntil>time;
    drawSprite(ctx,'raid'+(flashing?'White':'')+kind,x-(raid.kind==='centipede'?5:4),y-8);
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

function drawWeather(ctx, state) {
  const { time, world } = state;
  const day = time % DAY;
  const weather = showers(time)?'rain':weatherAt(world.seed,time)==='clouds'?'clouds':'clear';
  const darkness = clamp(Math.min((day - 86) / 18, (DAY - day) / 12), 0, 1);
  const shade = Math.max(darkness * 0.45 * nightShade(state.genes.glow), weather === 'clear' ? 0 : 0.12);
  if (shade) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = shade;
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  if (darkness * nightShade(state.genes.glow) > 0.45) drawSprite(ctx, 'lamp', ENTRY * TILE + 1, SURFACE * TILE);
  if (weather !== 'rain') return;
  for (let i = 0; i < 36; i++) {
    const x = Math.floor(noise(world.seed, i, 102) * WIDTH);
    const y = Math.floor(noise(world.seed, i, 103) * 51 + time * (24 + i % 8)) % 51;
    drawSprite(ctx, 'rain', x, y);
  }
}

function dotted(ctx,x,y,w,h) {
  ctx.fillStyle=palette[10];
  for(let i=0;i<w;i+=3){ctx.fillRect(x+i,y,1,1);ctx.fillRect(x+i,y+h-1,1,1);}
  for(let i=0;i<h;i+=3){ctx.fillRect(x,y+i,1,1);ctx.fillRect(x+w-1,y+i,1,1);}
}

function drawExtras(ctx,state,preview) {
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

function renderSector(ctx,state,moss) {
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

function drawEcology(ctx,state) {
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
    const x=Math.floor(noise(world.seed,i,804)*WIDTH);
    const y=season==='winter'?52+Math.floor(noise(world.seed,i,805)*5):32+Math.floor((time*3+i*29)%23);
    drawSprite(ctx,season==='winter'?'snowDot': i%2?'fallLeaf':'fallLeaf2',x,y);
  }
  if(state.genes.glow<3) {
    ctx.fillStyle=palette[0];ctx.globalAlpha=.55;ctx.fillRect(0,32*TILE,WIDTH,HEIGHT-32*TILE);ctx.globalAlpha=1;
  }
  for(const event of world.deep) {
    const concealed=state.genes.glow<3&&row(event.tile)>=32;
    for(const tile of event.cells??[event.tile]) {
      const [x,y]=center(tile);
      const frame=Math.floor(time*4)%2;
      const art=concealed?'deepOutline':event.kind+frame;
      drawSprite(ctx,art,x-3,y-3);
    }
  }
}

function blueprintGuides(ctx,state,visualTime) {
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

function raidHUD(ctx,state,camera) {
  const raid=state.world.raid;
  if(!raid)return;
  const [wx,wy]=center(raid.tile);
  const x=(wx-Math.round(camera.x))*camera.scale;
  const y=(wy-10-Math.round(camera.y))*camera.scale;
  const ratio=raid.hp/raid.maxHp;
  ctx.fillStyle=palette[0];ctx.fillRect(x-7,y,14,4);
  ctx.fillStyle=palette[3];ctx.fillRect(x-6,y+1,12,2);
  ctx.fillStyle=palette[22];ctx.fillRect(x-6,y+1,Math.max(1,Math.round(12*ratio)),2);

}

export function render(renderer, state, camera, visualTime, preview) {
  const { canvas, ctx, terrain } = renderer;
  ctx.fillStyle = palette[1];
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = camera.scale;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, -Math.round(camera.x) * scale, -Math.round(camera.y) * scale);
  if(camera.sector) {renderSector(ctx,state,renderer.mossFill);drawGuides(ctx,state,preview,visualTime,true);
    drawRipples(ctx,state);drawConfirm(ctx,state);ctx.restore();return;}
  fillSurroundings(renderer, camera, scale);
  ctx.drawImage(terrain, 0, 0);
  drawEcology(ctx,state);
  drawRooms(ctx,state,visualTime);
  drawActivity(ctx, state, visualTime);
  drawExtras(ctx,state,preview);
  drawAnts(ctx, state);
  drawWeather(ctx,state);
  blueprintGuides(ctx,state,visualTime);
  drawGuides(ctx,state,preview,visualTime);
  drawRipples(ctx,state);
  drawConfirm(ctx,state);
  drawFloaters(ctx,state);
  ctx.restore();
  raidHUD(ctx,state,camera);
  drawPings(ctx,state,camera,canvas);
}
