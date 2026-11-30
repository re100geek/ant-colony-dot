import {
  WIDTH, HEIGHT, COLS, ROWS, SIZE, SURFACE, ENTRY, OPEN, TILE, palette, column, row,
} from './config.js';
import { noise, roomAt } from './world.js';
import { drawSprite, sprite } from './sprites.js';

const bands = [[8, 'topsoil'], [15, 'clayEarth'], [23, 'ochre'], [30, 'stone']];
const surfacePlants = ['grass', 'clover', 'grass', 'reed', 'flower'];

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
