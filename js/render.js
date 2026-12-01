import { drawFloaters, drawPings, drawRipples, drawConfirm } from './feedback-render.js';
import { shakeOffset } from './feedback.js';
import { drawGuides } from './guides.js';
import { WIDTH, HEIGHT, SURFACE, TILE, clamp, palette } from './config.js';
import { SCENERY_PAD, createRenderer, paintTerrain, patchTerrain } from './render-terrain.js';
import {
  renderSector, drawEcology, drawRooms, drawActivity, drawExtras, drawAnts, drawRaid,
  drawWeather, blueprintGuides, raidHUD, weatherAt,
} from './render-world.js';

export { SCENERY_PAD, createRenderer, paintTerrain, patchTerrain };
export { weatherAt };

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

export function render(renderer, state, camera, visualTime, preview) {
  const { canvas, ctx, terrain } = renderer;
  ctx.fillStyle = palette[1];
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = camera.scale;
  // 타격 순간에는 월드만 정수 픽셀만큼 흔들어 타격감을 준다(HUD는 고정)
  const tremble = shakeOffset(state);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, (-Math.round(camera.x) + tremble.x) * scale, (-Math.round(camera.y) + tremble.y) * scale);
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
  raidHUD(ctx,state,tremble.x||tremble.y?{...camera,x:camera.x-tremble.x,y:camera.y-tremble.y}:camera);
  drawPings(ctx,state,camera,canvas);
}
