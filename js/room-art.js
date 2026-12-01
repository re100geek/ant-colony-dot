import { TILE, ROOMS, palette } from './config.js';
import { noise } from './world.js';
import { drawSprite, sprite } from './sprites.js';

// 방 종류별 집기: [스프라이트, 왼쪽에서의 x, (선택) 위에서의 y]
// y를 적지 않으면 방 바닥(위에서 15px)에 앉힌다
const DECOR = {
  queen: [['decoThrone', 5], ['decoEggPile', 16]],
  burrow: [['decoBunk', 1], ['decoSacks', 14]],
  forager: [['decoWeaponRack', 2], ['decoSacks', 13]],
  artisan: [['decoWorkbench', 1], ['decoJar', 15]],
  nursery: [['decoCradle', 2], ['decoEggPile', 14]],
  store: [['decoCrates', 1], ['decoSacks', 14]],
  rest: [['decoBedLeaf', 1], ['decoPillow', 13]],
  mushroom: [['decoShelfMush', 1], ['decoSacks', 14]],
  claypit: [['decoLadder', 2], ['decoBarrel', 13]],
  woodpile: [['decoLogs', 1], ['decoCrates', 13]],
  flowerbed: [['decoPots', 1], ['decoJar', 15]],
  bakery: [['decoOven', 1], ['decoCrates', 14]],
  sawmill: [['decoSawTable', 1], ['decoLogs', 12, 9]],
  kiln: [['decoKiln', 1], ['decoBricks', 13]],
  brewery: [['decoBarrel', 2], ['decoJar', 10], ['decoJar', 16]],
  workshop: [['decoWorkbench', 1], ['decoAnvil', 14]],
  resin: [['decoResinTap', 2], ['decoBarrel', 13]],
  hopfield: [['decoPoles', 1], ['decoSacks', 14]],
};
// 연기·불티가 피어오르는 자리(방 안 좌표) — 생산 중인 방만 깜박인다
const VENT = {
  bakery: [6, 2], kiln: [6, 1], brewery: [5, 3], workshop: [6, 3], sawmill: [5, 2],
  mushroom: [5, 4], claypit: [3, 5], woodpile: [4, 5], flowerbed: [5, 5], hopfield: [5, 4],
  resin: [4, 3], nursery: [6, 5], queen: [11, 3],
};

function floorSpeck(ctx, room, left, top) {
  // 방마다 같은 자리에 알갱이가 남도록 방 id로 고정한다
  for (let i = 0; i < 12; i++) {
    const x = left + 2 + Math.floor(noise(room.id + 7, i, 31) * 20);
    const y = top + 10 + Math.floor(noise(room.id + 3, i, 47) * 5);
    ctx.fillStyle = palette[i % 3 === 0 ? 2 : i % 3 === 1 ? 6 : 3];
    ctx.fillRect(x, y, 1, 1);
  }
}

// 벽에 건 방 표찰 — 방 종류를 1x 아이콘 하나로 계속 알아볼 수 있게
function wallSign(ctx, room, left, top) {
  const art = sprite(room.type + 'Mark');
  const x = left + 2;
  const y = top + 3;
  ctx.fillStyle = palette[0];
  ctx.fillRect(x - 1, y - 1, art.width + 2, art.height + 2);
  ctx.fillStyle = palette[2];
  ctx.fillRect(x, y, art.width, art.height);
  drawSprite(ctx, room.type + 'Mark', x, y);
  // 표찰을 거는 못 하나 — 벽에 붙은 물건으로 읽히게
  ctx.fillStyle = palette[9];
  ctx.fillRect(x + (art.width >> 1), y - 2, 1, 1);
}

// 벽등은 모든 방에 하나 — 방이 '불 밝힌 굴'로 보이게 하는 최소한의 빛
function wallLamp(ctx, left, top, time) {
  drawSprite(ctx, 'decoLamp', left + 18, top + 3);
  if (Math.floor(time * 2) % 2) {
    ctx.fillStyle = palette[11];
    ctx.fillRect(left + 20, top + 5, 1, 1);
  }
}

// 방 위쪽(흙·터널)에 뜨는 상태 표식: 멈춘 생산방을 통계를 열지 않아도 알 수 있게
function stateBadge(ctx, room, left, top, time) {
  if (room.mode !== 'idle' && !room.stalled && room.mode !== 'overtime') return;
  const idle = room.mode === 'idle';
  const more = room.mode === 'overtime';
  const back = idle ? 16 : more ? 10 : 22;
  const glyph = idle ? [[1, 0], [1, 1], [3, 1], [0, 3], [1, 3], [2, 3], [3, 3]]
    : more ? [[0, 0], [1, 1], [2, 2], [1, 2], [0, 2]]
      : [[2, 0], [2, 1], [2, 2], [2, 4]];
  // 0.5초마다 깜박여 시선을 끈다(플로팅 텍스트 설정과 무관한 상태 표시)
  if (room.stalled && Math.floor(time * 2) % 2) return;
  const x = left + 15;
  const y = top - 9;
  ctx.fillStyle = palette[0];
  ctx.fillRect(x, y, 9, 9);
  ctx.fillStyle = palette[back];
  ctx.fillRect(x + 1, y + 1, 7, 7);
  ctx.fillStyle = palette[idle ? 11 : 0];
  for (const [dx, dy] of glyph) ctx.fillRect(x + 2 + dx, y + 1 + dy, 1, 1);
  // 방을 가리키는 1px 꼬리
  ctx.fillStyle = palette[0];
  ctx.fillRect(x + 4, y + 9, 1, 2);
}

// 방 레벨: 천장 들보에 박은 금장 못으로 표시한다(레벨 1~5, 바닥을 가리지 않음)
function levelPips(ctx, room, left, top) {
  const n = Math.min(5, room.level);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = palette[10];
    ctx.fillRect(left + 3 + i * 4, top + 1, 2, 1);
  }
}

function vent(ctx, room, left, top, time) {
  const spot = VENT[room.type];
  if (!spot || room.stalled || room.mode === 'idle' || !ROOMS[room.type].recipe) return;
  const frame = Math.floor(time * 3) % 3;
  ctx.fillStyle = palette[frame === 2 ? 16 : 11];
  ctx.fillRect(left + spot[0], top + spot[1] - frame, 1, 1);
  if (frame === 2) ctx.fillRect(left + spot[0] + 1, top + spot[1] - 1, 1, 1);
}

// 방 하나의 실내: 벽·바닥을 깔고 집기를 앉힌 뒤 상태를 표시한다
export function drawRoomInterior(ctx, room, time) {
  const left = room.x * TILE;
  const top = room.y * TILE;
  // 흙벽(3)보다 밝은 마루와 널 천장으로 '지은 방'임을 드러낸다
  ctx.fillStyle = palette[3];
  ctx.fillRect(left, top, 24, 16);
  ctx.fillStyle = palette[6];
  ctx.fillRect(left + 1, top + 10, 22, 5);
  ctx.fillStyle = palette[5];
  for (let x = 3; x < 22; x += 5) ctx.fillRect(left + x, top + 10, 1, 4);
  ctx.fillStyle = palette[8];
  ctx.fillRect(left + 1, top + 9, 22, 1);
  // 널 천장 두 줄 — 들보와 함께 방의 윤곽을 만든다
  ctx.fillStyle = palette[5];
  ctx.fillRect(left + 1, top + 1, 22, 2);
  ctx.fillStyle = palette[3];
  for (let x = 5; x < 22; x += 6) ctx.fillRect(left + x, top + 1, 1, 2);
  // 천장·좌우 1px 먹선: 이웃한 방이 한 구멍으로 붙어 보이지 않게
  ctx.fillStyle = palette[0];
  ctx.fillRect(left, top, 24, 1);
  ctx.fillRect(left, top, 1, 16);
  ctx.fillRect(left + 23, top, 1, 16);
  ctx.fillRect(left + 1, top + 15, 22, 1);
  floorSpeck(ctx, room, left, top);
  wallSign(ctx, room, left, top);
  wallLamp(ctx, left, top, time);
  for (const [name, dx, dy] of DECOR[room.type] ?? []) {
    const art = sprite(name);
    const y = dy === undefined ? top + 15 - art.height : top + dy;
    ctx.fillStyle = palette[0];
    ctx.fillRect(left + dx, y + art.height, art.width, 1);
    drawSprite(ctx, name, left + dx, y);
  }
  vent(ctx, room, left, top, time);
  levelPips(ctx, room, left, top);
  stateBadge(ctx, room, left, top, time);
}
