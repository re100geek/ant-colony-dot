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

// 화면 폭 전체에 이어지는 바깥 풍경(하늘·능선·언덕·풀)의 좌우 여백
export const SCENERY_PAD = 384;

function drawLandscape(ctx, world, x0, x1) {
  ctx.fillStyle = palette[23];
  ctx.fillRect(x0, 0, x1 - x0, SURFACE * TILE);
  for (let y = 36; y < SURFACE * TILE; y += 4) {
    for (let x = Math.floor(x0 / 8) * 8; x < x1; x += 8) drawSprite(ctx, 'sky', x, y, (x + y) % 16 < 8);
  }
  for (let i = Math.floor(x0 / 50); i < Math.ceil(x1 / 50); i++) {
    const a = noise(world.seed, i, 90), b = noise(world.seed, i, 91);
    drawSprite(ctx, 'cloud', i * 50 + Math.round(a * 34) - 8, 5 + Math.round(b * 15), i % 2 === 0, 1 + Math.round(a));
  }
  for (let i = Math.floor(x0 / 34); i < Math.ceil(x1 / 34); i++) {
    const a = noise(world.seed, i, 92);
    drawSprite(ctx, 'ridge', i * 34 + Math.round(a * 12) - 10, 28 + Math.round(a * 5), i % 2 === 0, 3 + Math.round(a));
  }
  for (let i = Math.floor(x0 / 40); i < Math.ceil(x1 / 40); i++) {
    const a = noise(world.seed, i, 93);
    drawSprite(ctx, 'hill', i * 40 + Math.round(a * 16) - 12, 37 + Math.round(a * 5), i % 2 === 0, 2 + Math.round(a));
  }
  ctx.fillStyle = palette[18];
  ctx.fillRect(x0, 52, x1 - x0, 4);
  for (let x = Math.floor(x0 / 8) * 8; x < x1; x += 8) {
    if (x >= (ENTRY - 1) * TILE && x <= (ENTRY + 1) * TILE) continue;
    const name = surfacePlants[Math.floor(noise(world.seed, x / 8, 8) * surfacePlants.length)];
    drawSprite(ctx, name, x, 56 - sprite(name).height, x % 2 === 0);
  }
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
    // 타일마다 결정적으로 점·모래알을 흔들어 놓아 8px 격자 반복감을 지운다
    const seed = world.seed;
    const spot = noise(seed, x * 5 + 1, y * 3 + 7);
    if (spot < 0.32) {
      const sx = Math.floor(noise(seed, x * 13 + 3, y * 11 + 5) * TILE);
      const sy = Math.floor(noise(seed, x * 7 + 9, y * 17 + 2) * TILE);
      ctx.fillStyle = palette[layer === 0 ? 4 : layer === 1 ? 6 : layer === 2 ? 8 : 13];
      ctx.fillRect(left + sx, top + sy, 1, 1);
    } else if (spot > 0.91) {
      const sx = Math.floor(noise(seed, x * 3 + 6, y * 19 + 4) * TILE);
      ctx.fillStyle = palette[layer === 0 ? 6 : layer === 1 ? 8 : layer === 2 ? 10 : 14];
      ctx.fillRect(left + sx, top + Math.floor(noise(seed, x, y * 23) * TILE), 1, 1);
    }
    if (y === SURFACE || layer > layerAt(world, x, y - 1)) {
      // 지층 경계: 딱 떨어진 계단 대신 성긴 점선과 흘러내린 점으로 이어 준다
      ctx.fillStyle = palette[2];
      for (let i = 0; i < TILE; i++) {
        if (noise(world.seed, x * TILE + i, y * 7 + 3) > 0.46) ctx.fillRect(left + i, top, 1, 1);
      }
      ctx.fillStyle = palette[layer === 0 ? 3 : layerAt(world, x, y - 1) === 1 ? 6 : 8];
      for (let i = 0; i < TILE; i++) {
        if (noise(world.seed, x * TILE + i, y * 5 + 11) > 0.84) ctx.fillRect(left + i, top + 2, 1, 1);
      }
    } else if (spot > 0.64 && spot < 0.69) {
      // 가끔 한 줄 지층선
      ctx.fillStyle = palette[layer === 0 ? 4 : layer === 1 ? 6 : 8];
      ctx.fillRect(left, top + 2 + Math.floor(noise(seed, x * 2, y) * 4), TILE, 1);
    }
    const detail = noise(world.seed, x, y);
    if (detail < 0.012) drawSprite(ctx, ['root', 'pebble', 'fossil'][Math.min(layer, 2)], left, top);
    else if (detail > 0.99) drawSprite(ctx, 'pebble', left, top, true);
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
function tilePattern(ctx, name, specks = 0, tints = []) {
  const tile = sprite(name);
  const size = 64;
  const surface = document.createElement('canvas');
  surface.width = size;
  surface.height = size;
  const g = surface.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < size; y += tile.height) {
    for (let x = 0; x < size; x += tile.width) g.drawImage(tile, x, y);
  }
  // 같은 8px 점이 격자처럼 반복되지 않도록 큰 타일에 결정적 난수로 알갱이를 섞는다
  let state = 0x9e3779b9;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < specks; i++) {
    g.fillStyle = tints[i % tints.length];
    g.fillRect(Math.floor(roll() * size), Math.floor(roll() * size), 1, 1);
  }
  return ctx.createPattern(surface, 'repeat');
}

export function createRenderer(canvas) {
  const terrain = document.createElement('canvas');
  terrain.width = WIDTH;
  terrain.height = HEIGHT;
  const scenery = document.createElement('canvas');
  scenery.width = WIDTH + SCENERY_PAD * 2;
  scenery.height = 64;
  const backdrop = document.createElement('canvas');
  backdrop.width = WIDTH + SCENERY_PAD * 2;
  backdrop.height = 480;
  const ctx = canvas.getContext('2d', { alpha: false });
  const ground = terrain.getContext('2d', { alpha: true });
  ground.imageSmoothingEnabled = false;
  return {
    canvas, ctx, terrain, scenery, backdrop, ground,
    skyFill: tilePattern(ctx, 'sky', 8, ['#b1ae68', '#8b9a86']),
    rockFill: tilePattern(ctx, 'stone', 18, ['#695154', '#514044']),
    mossFill: tilePattern(ctx, 'mossTile', 22, ['#647444', '#839151']),
    soils: [[0, ['#714939', '#9d6749', '#5d3e32']], [1, ['#9d6749', '#c79062', '#86573e']],
      [2, ['#c79062', '#f3ce91', '#b37b54']], [3, ['#514044', '#695154', '#382d2c']]]
      .map(([i, tints]) => tilePattern(ctx, bands[i][1], 26, tints)),
  };
}

export function paintScenery(renderer, world) {
  const ctx = renderer.scenery.getContext('2d');
  ctx.clearRect(0, 0, renderer.scenery.width, renderer.scenery.height);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(SCENERY_PAD, 0);
  drawLandscape(ctx, world, -SCENERY_PAD, WIDTH + SCENERY_PAD);
  ctx.restore();
}

// 화면을 채우는 바깥 흙: 월드와 같은 물결 지층과 알갱이를 미리 그려 둔다(프레임마다 재계산하지 않는다)
function paintBackdrop(renderer, world) {
  const { backdrop } = renderer;
  const ctx = backdrop.getContext('2d');
  const top = SURFACE * TILE;
  const bottom = backdrop.height;
  ctx.clearRect(0, 0, backdrop.width, bottom);
  ctx.fillStyle = palette[23];
  ctx.fillRect(0, 0, backdrop.width, top);
  const fills = [palette[5], palette[7], palette[9], palette[14]];
  for (let px = 0; px < backdrop.width; px += 8) {
    const x = px - SCENERY_PAD;
    const ripple = Math.floor(noise(world.seed, Math.trunc(x / 32), 28) * 3) - 1;
    const edges = [top, (15 + ripple) * TILE, (23 + ripple) * TILE, (30 + ripple) * TILE, bottom];
    for (let i = 0; i < 4; i++) {
      const from = Math.max(top, edges[i]);
      const to = Math.min(bottom, edges[i + 1]);
      if (to <= from) continue;
      ctx.fillStyle = fills[i];
      ctx.fillRect(px, from, 8, to - from);
    }
  }
  let state = 0x85ebca6b;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const specks = Math.round(backdrop.width * (bottom - top) / 210);
  for (let i = 0; i < specks; i++) {
    const x = Math.floor(roll() * backdrop.width);
    const y = top + Math.floor(roll() * (bottom - top));
    const layer = y < 15 * TILE ? 0 : y < 23 * TILE ? 1 : y < 30 * TILE ? 2 : 3;
    const tints = [[palette[4], palette[6]], [palette[6], palette[8]], [palette[8], palette[10]], [palette[13], palette[15]]][layer];
    ctx.fillStyle = tints[roll() < 0.5 ? 0 : 1];
    ctx.fillRect(x, y, 1, 1);
  }
  // 드물게 돌·뿌리 조각을 박아 넣어 회색 노이즈가 아닌 '흙'으로 보이게
  for (let i = 0; i < Math.round(backdrop.width / 26); i++) {
    const x = Math.floor(roll() * backdrop.width);
    const y = top + Math.floor(roll() * (bottom - top));
    const layer = y < 15 * TILE ? 0 : y < 23 * TILE ? 1 : y < 30 * TILE ? 2 : 3;
    const art = layer < 1 ? (roll() < 0.5 ? 'root' : 'pebble') : (roll() < 0.4 ? 'pebble' : layer > 2 ? 'fossil' : 'root');
    ctx.globalAlpha = 0.55;
    drawSprite(ctx, art, x, y, roll() < 0.5);
    ctx.globalAlpha = 1;
  }
}

function fillSurroundings(renderer,camera,scale) {
  const {ctx,canvas}=renderer;
  const vx=Math.round(camera.x),vy=Math.round(camera.y);
  const width=canvas.width/scale,height=canvas.height/scale;
  const bottom=vy+height;
  const levels=[SURFACE*TILE,15*TILE,23*TILE,30*TILE];
  // 하늘
  if(vy<levels[0]) {
    ctx.fillStyle=renderer.skyFill;
    ctx.fillRect(vx,vy,width,Math.min(bottom,levels[0])-vy);
  }
  // 지층
  for(let i=0;i<levels.length;i++) {
    const top=Math.max(vy,levels[i]);
    const end=Math.min(bottom,levels[i+1]??bottom);
    if(end<=top)continue;
    ctx.fillStyle=renderer.soils[i];
    ctx.fillRect(vx,top,width,end-top);
  }
}

// 월드 좌우 바깥은 살짝 가라앉혀 시선이 군락에 머물게(모든 배경을 그린 뒤에 올린다)
function drawEdgeShade(renderer,camera,scale) {
  const {ctx,canvas}=renderer;
  const vx=Math.round(camera.x),vy=Math.round(camera.y);
  const width=canvas.width/scale,height=canvas.height/scale;
  const shade=(x0,x1,flip)=>{
    const g=ctx.createLinearGradient(x0,0,x1,0);
    g.addColorStop(flip?1:0,'rgba(33,27,25,.13)');
    g.addColorStop(flip?0:1,'rgba(33,27,25,0)');
    ctx.fillStyle=g;
    ctx.fillRect(Math.min(x0,x1),vy,Math.abs(x1-x0),height);
  };
  if(vx<0) shade(0,Math.max(vx,-44),false);
  if(vx+width>WIDTH) shade(WIDTH,Math.min(vx+width,WIDTH+44),true);
}
export function paintTerrain(renderer, world) {
  renderer.ground.clearRect(0, 0, WIDTH, HEIGHT);
  for (let id = SURFACE * COLS; id < COLS * ROWS; id++) drawTile(renderer.ground, world, id);
  drawSprite(renderer.ground, 'mound', ENTRY * TILE - 3, 51);
  paintScenery(renderer, world);
  paintBackdrop(renderer, world);
}

export function patchTerrain(renderer, world, changes) {
  for (const id of new Set(changes)) drawTile(renderer.ground, world, id);
}

export function resizeView(renderer, camera, width, height) {
  camera.sizes = width >= 300 && height >= 214 ? [2, 3, 4] : [1, 2, 3];
  if (!camera.sizes.includes(camera.scale)) camera.scale = camera.sizes[1];
  const step = camera.scale;
  const cw = Math.max(step, Math.ceil(Math.max(1, width) / step) * step);
  const ch = Math.max(step, Math.ceil(Math.max(1, height) / step) * step);
  const changed = renderer.canvas.width !== cw || renderer.canvas.height !== ch;
  if (changed) {
    renderer.canvas.width = cw;
    renderer.canvas.height = ch;
  }
  renderer.ctx.imageSmoothingEnabled = false;
  return changed;
}

export function constrain(renderer, camera, insetTop = 0, insetBottom = 0) {
  const scale = camera.scale;
  const width = renderer.canvas.width / scale;
  const height = renderer.canvas.height / scale;
  const w=camera.sector?SECTOR_WIDTH:WIDTH,h=camera.sector?SECTOR_HEIGHT:HEIGHT;
  camera.x = width >= w ? (w - width) / 2 : clamp(camera.x, 0, w - width);
  // HUD·콘솔이 덮는 영역을 뺀 '보이는 띠' 안에 월드를 앉힌다
  const bandTop = clamp(insetTop / scale, 0, height);
  const bandBottom = Math.max(bandTop, height - insetBottom / scale);
  const band = bandBottom - bandTop;
  camera.y = band >= h ? -(bandTop + (band - h) / 2) : clamp(camera.y, -bandTop, h - bandBottom);
  if (!Number.isFinite(camera.x)) camera.x = 0;
  if (!Number.isFinite(camera.y)) camera.y = 0;
  if (!Number.isFinite(camera.scale) || camera.scale <= 0) camera.scale = 2;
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

function drawAnts(ctx, state) {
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

function drawRaid(ctx,state) {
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

function drawActivity(ctx, state, visualTime) {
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

function drawWeather(ctx, state, view) {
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

function drawEcology(ctx,state,view) {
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
  ctx.drawImage(renderer.backdrop, -SCENERY_PAD, 0);
  ctx.drawImage(renderer.scenery, -SCENERY_PAD, 0);
  ctx.drawImage(terrain, 0, 0);
  drawEdgeShade(renderer,camera,scale);
  const view={x:Math.round(camera.x),y:Math.round(camera.y),w:canvas.width/scale,h:canvas.height/scale};
  drawEcology(ctx,state,view);
  drawRooms(ctx,state,visualTime);
  drawActivity(ctx, state, visualTime);
  drawExtras(ctx,state,preview);
  drawAnts(ctx, state);
  drawRaid(ctx, state);
  drawWeather(ctx,state,view);
  blueprintGuides(ctx,state,visualTime);
  drawGuides(ctx,state,preview,visualTime);
  drawRipples(ctx,state);
  drawConfirm(ctx,state);
  drawFloaters(ctx,state);
  ctx.restore();
  raidHUD(ctx,state,camera);
  drawPings(ctx,state,camera,canvas);
}
