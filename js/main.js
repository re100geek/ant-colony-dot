import { advanceFeedback, vibrate } from './feedback.js';
import { rally, spawnRaid } from './raid.js';
import { updateEcology, jawSpeed, uncover, deepAt, deepAction, paintTrail, showers } from './ecology.js';
import {
  TILE, WIDTH, COLS2, ROWS2, GOODS, SURFACE, OPEN, DRAG_LIMIT, DIG_COST, SAVE_INTERVAL,
  index, inside, center, column, row, clamp,
} from './config.js';
import { createNavigator, updateAnts } from './ants.js';
import { createUI } from './ui.js';
import { clearSave, createGame, loadGame, saveGame } from './save.js';
import { produce, spend, addGood, offlineReward } from './economy.js';
import { advanceDig, highlightFood, queueDig, rejectTile, takeChanges, updateSurface } from './world.js';
import {
  constrain, createRenderer, paintTerrain, patchTerrain, render, resizeView, toWorld, weatherAt,
} from './render.js';
import { createAudio } from './audio.js';
import { paveTile, updateConstruction } from './construction.js';
import { updateJobs, resumePaper, setPaperAuto } from './jobs.js';
import { updateSector, SECTOR_WIDTH } from './sector.js';
import { remember, updateExpansion } from './expansion.js';
import { ripple, confirmStroke } from './feedback.js';

const canvas = document.querySelector('#field');
const stage = canvas.parentElement;
const renderer = createRenderer(canvas);
const audio = createAudio();
const camera = { x: 0, y: 0, scale: 3, sizes: [2, 3, 4], sector:false };
const insets = { top: 0, bottom: 0 };
const loaded = loadGame();
let state = loaded.state;
let navigate = createNavigator();
let lastFrame = performance.now();
let lastInput = lastFrame;
let lastUi = 0;
let savesIn = SAVE_INTERVAL;
let hiddenAt = null;
const pointers = new Map();
let stroke = null;
let pinch = null;
let rightDrag = null;
let hover = null;

let saveTimer = 0;
function flushSave(existingOnly = false) {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
  return saveGame(state, existingOnly);
}
function cancelSave() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
}
// 탭 한 번이 저장(JSON 문자열화 + localStorage)을 기다리지 않도록 다음 틱으로 미룬다
function persistSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = 0; saveGame(state); }, 0);
}
const errors = [];
let lastReport = 0;
function report(kind, error) {
  const text = String(error?.stack ?? error).split('\n').slice(0, 2).join(' · ');
  if (errors.length < 8) errors.push(kind + ': ' + text);
  console.error('[' + kind + ']', error);
  if (performance.now() - lastReport > 8000) {
    lastReport = performance.now();
    try { ui.notify('runtimeError'); } catch { /* 알림 실패는 무시 */ }
  }
}
function cue(name) {audio.emit(name);vibrate(state,name);}
function focusTile(tile) {focus({x:column(tile)-1,y:row(tile)-0.5});}
const ui = createUI(() => state, { persist:persistSoon, home, reset, sound, emit:cue, focusTile, paperAuto:configurePaper,
  report, inSector:()=>camera.sector, sector:toggleSector, focus, distance });

function toggleSector() {
  camera.sector=!camera.sector;
  home();
  if (camera.sector) ui.notify('sectorHint');
}

function distance(room) {
  return Math.hypot(room.x*TILE-camera.x-canvas.width/camera.scale/2,room.y*TILE-camera.y-canvas.height/camera.scale/2);
}

function constrainView() {
  constrain(renderer, camera, insets.top, insets.bottom);
}

function focus(room) {
  if (!room) return;
  camera.sector=false;
  resize();
  camera.x=(room.x+1.5)*TILE-canvas.width/camera.scale/2;
  camera.y=(room.y+1)*TILE-canvas.height/camera.scale/2;
  constrainView();
}

function resize() {
  const root=getComputedStyle(document.documentElement);
  const px=(name)=>{const raw=parseFloat(root.getPropertyValue(name));return Number.isFinite(raw)?raw:0;};
  insets.top=px('--stage-top');
  insets.bottom=px('--console-h');
  const changed=resizeView(renderer,camera,stage.clientWidth,stage.clientHeight);
  constrainView();
  if(changed) drawStill();
}

// 캔버스 크기가 바뀌면 지워지므로(검은 화면 방지) 즉시 한 장 그려 둔다
function drawStill() {
  try {
    const selection=ui.selection();
    render(renderer,state,camera,performance.now()/1000,
      {mode:selection,cell:hover??null,stroke:null,stamp:null});
  } catch (error) {
    if (errors.length < 5) { errors.push(String(error?.stack ?? error)); console.error(error); }
  }
}

function home() {
  const wide = innerWidth > innerHeight && innerHeight < 470;
  camera.scale = camera.sizes[wide ? 0 : 1];
  resize();
  camera.x = (camera.sector ? SECTOR_WIDTH : WIDTH) / 2 - canvas.width / (2 * camera.scale);
  camera.y = SURFACE * TILE - canvas.height / camera.scale * 0.32;
  constrainView();
}

function reset() {
  cancelSave();
  if (!clearSave()) {
    ui.notify('saveUnavailable');
    return;
  }
  const { language } = state.settings;
  state = createGame();
  camera.sector=false;
  state.settings.language = language;
  navigate = createNavigator();
  audio.setEnabled(false);
  home();
  paintTerrain(renderer, state.world);
  ui.translate();
  ui.notify('fresh');
  persistSoon();
}

async function sound() {
  const settings = state.settings;
  settings.sound = !settings.sound;
  if (!(await audio.setEnabled(settings.sound))) {
    settings.sound = false;
    ui.notify('soundUnavailable');
  }
  persistSoon();
}

function currentTile(point) {
  const position = toWorld(renderer, camera, point);
  const x = Math.floor(position.x / TILE);
  const y = Math.floor(position.y / TILE);
  const valid=camera.sector?x>=0&&x<COLS2&&y>=0&&y<ROWS2:inside(x,y);
  return valid ? { x, y } : null;
}

function showReject(tile, reason) {
  rejectTile(state.world, tile, performance.now() / 1000);
  ui.notify(reason);
}

function excavate({ x, y }) {
  if (camera.sector) return;
  const tile = index(x, y);
  if (stroke.visited.has(tile)) return;
  stroke.visited.add(tile);
  const tool=ui.selection();
  if(tool?.kind==='trail') {
    if(paintTrail(state.world,tile,tool.brush)){stroke.count++;stroke.trailTiles.push(tile);}
    return;
  }
  if(deepAt(state.world,tile)?.kind==='water'){showReject(tile,'needDrain');return;}
  if(y>=26&&state.genes.glow<3&&state.world.tiles[tile]!==OPEN){showReject(tile,'deepLocked');return;}
  const paving=tool?.kind==='pave';
  const result=paving?paveTile(state,tile):queueDig(state.world,tile,state.stock.seed);
  if (result==='queued'||result==='paved') {
    if (!paving) spend(state,DIG_COST);
    stroke.count++;
    stroke.kind=paving?'pave':'dig';
    stroke.tiles.push(tile);
  } else if (result) showReject(tile,result);
}

function line(from, to) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = Math.abs(to.y - y);
  const stepX = Math.sign(to.x - x);
  const stepY = Math.sign(to.y - y);
  let sx = 0;
  let sy = 0;
  while (stroke.count < (ui.selection()?.kind==='trail'?300:DRAG_LIMIT)) {
    excavate({ x, y });
    if (sx === dx && sy === dy) break;
    if (sy === dy || (sx < dx && (sx + 0.5) * dy <= (sy + 0.5) * dx)) {
      x += stepX;
      sx++;
    } else {
      y += stepY;
      sy++;
    }
  }
}

function tap(point) {
  const cell = currentTile(point);
  if (!cell) return;
  const tile = index(cell.x, cell.y);
  ripple(state, tile);
  if(!camera.sector&&!ui.isBuilding()&&state.world.raid?.tile===tile){ui.notify(rally(state));return;}
  if (!camera.sector && cell.y === SURFACE - 1 && !ui.isBuilding() &&
      highlightFood(state.world, tile, state.time)) {
    ui.notify('here');
    return;
  }
  if(['pave','trail'].includes(ui.selection()?.kind)) {excavate(cell);return;}
  if(!camera.sector&&!ui.isBuilding()&&deepAction(state,tile,ui.notify,cue)){persistSoon();return;}
  const result = ui.onTile(tile,cell.x,cell.y);
  if (typeof result === 'string') showReject(tile, result);
  if (result === true) state.world.rejected = null;
  if (result || state.world.tiles[tile] === OPEN) return;
  excavate(cell);
}

function pinchData() {
  const [a, b] = pointers.values();
  const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return { midpoint, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
}

function zoomAt(next, screen, anchor) {
  if (next !== camera.scale) {
    camera.scale = next;
    resize();
  }
  const rect = canvas.getBoundingClientRect();
  const scale = camera.scale;
  camera.x = anchor.x - (screen.x - rect.left) / scale;
  camera.y = anchor.y - (screen.y - rect.top) / scale;
  constrainView();
}

function pan(dx, dy) {
  camera.x += dx;
  camera.y += dy;
  constrainView();
}

const pointOf = (event) => ({ x: event.clientX, y: event.clientY });

function pointerDown(event) {
  if (event.button !== 0 && event.button !== 2) return;
  canvas.setPointerCapture(event.pointerId);
  const point = pointOf(event);
  hover=currentTile(point);
  if (event.button === 2) {
    rightDrag = { ...point, id: event.pointerId };
    return;
  }
  pointers.set(event.pointerId, point);
  if (pointers.size === 1) {
    stroke = { point, tile: currentTile(point), visited: new Set(), count: 0, moved: false, tiles: [], trailTiles: [] };
  } else if (pointers.size === 2) {
    const { midpoint, distance } = pinchData();
    pinch = { distance, anchor: toWorld(renderer, camera, midpoint), scale: camera.scale };
    if(stroke?.tiles.length) remember(state,stroke.kind,{tiles:stroke.tiles});
    stroke = null;
  }
}

function pointerMove(event) {
  const point = pointOf(event);
  hover=currentTile(point);
  if (rightDrag?.id === event.pointerId) {
    const scale = camera.scale;
    pan((rightDrag.x - point.x) / scale, (rightDrag.y - point.y) / scale);
    rightDrag = { ...point, id: event.pointerId };
    return;
  }
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, point);
  if (pinch && pointers.size === 2) {
    const { midpoint, distance } = pinchData();
    const wanted = pinch.scale * distance / pinch.distance;
    const scale = camera.sizes.reduce((best, value) =>
      Math.abs(value - wanted) < Math.abs(best - wanted) ? value : best, pinch.scale);
    zoomAt(scale, midpoint, pinch.anchor);
    return;
  }
  if (!stroke) return;
  if (!stroke.moved && Math.hypot(point.x - stroke.point.x, point.y - stroke.point.y) < 5) return;
  stroke.moved = true;
  const tile = currentTile(point);
  if (tile) line(stroke.tile ?? tile, tile);
  stroke.tile = tile;
}

function pointerEnd(event) {
  if (rightDrag?.id === event.pointerId) rightDrag = null;
  if (!pointers.delete(event.pointerId)) return;
  if (!pointers.size && stroke && !stroke.moved && event.type === 'pointerup') tap(pointOf(event));
  if (pointers.size < 2) pinch = null;
  if (!pointers.size && stroke) {
    if(stroke.tiles.length) {remember(state,stroke.kind,{tiles:stroke.tiles});confirmStroke(state,stroke.tiles);persistSoon();}
    if(stroke.trailTiles.length)persistSoon();
    stroke=null;
  }
}

function bindInput() {
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, pointerEnd);
  }
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    lastInput = performance.now();
    const point = pointOf(event);
    const index = camera.sizes.indexOf(camera.scale) - Math.sign(event.deltaY);
    zoomAt(camera.sizes[clamp(index, 0, camera.sizes.length - 1)], point, toWorld(renderer, camera, point));
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    const moves = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };
    if (moves[event.key]) {
      event.preventDefault();
      pan(...moves[event.key]);
    }
  });
  for (const name of ['pointerdown', 'keydown']) {
    document.addEventListener(name, () => {
      lastInput = performance.now();
      if (state.settings.sound) audio.setEnabled(true);
    });
  }
}

function simulate(dt) {
  state.time += dt;
  updateAnts(state, dt, navigate, cue);
  const dug=advanceDig(state.world,dt,state.time,cue,jawSpeed(state.genes.jaw));
  if(dug!==undefined)uncover(state,dug,ui.notify);
  updateSurface(state.world, state.time);
  produce(state, dt, ui.notify);
  updateConstruction(state,cue,ui.notify);
  updateSector(state,dt);
  updateJobs(state,cue,ui.notify,ui.autoPanel);
  updateExpansion(state,ui.notify);
  updateEcology(state,ui.notify,cue);
  patchTerrain(renderer, state.world, takeChanges(state.world));
}

function observe(dt) {
  const ant = state.ants.find((item) => item.cargo) ?? state.ants[0];
  const [x, y] = center(ant.tile);
  const step = camera.scale;
  const dx = x - (camera.x + canvas.width / step / 2);
  const dy = y - (camera.y + canvas.height / step / 3);
  pan(clamp(dx * dt * 0.45, -0.4, 0.4), clamp(dy * dt * 0.22, -0.25, 0.25));
}

function tickFrame(now) {
  // 첫 프레임의 rAF 타임스탬프가 performance.now()보다 살짝 앞설 수 있어 음수를 막는다
  const dt = Math.max(0, Math.min(0.05, (now - lastFrame) / 1000));
  lastFrame = now;
  // 단계별로 따로 감싼다: 한 시스템의 예외가 화면·HUD까지 멈추지 않게
  guard('feedback', () => advanceFeedback(state, dt));
  if (!state.settings.paused && !document.hidden) {
    const speed = state.settings.speed;
    for (let tick = 0; tick < speed; tick++) guard('simulate', () => simulate(dt));
  }
  savesIn -= dt;
  if (savesIn <= 0 && !document.hidden) {
    savesIn = SAVE_INTERVAL;
    saveGame(state, true);
  }
  const observing = now - lastInput > 22000 && !pointers.size && !rightDrag;
  if (observing && !camera.sector && !state.settings.paused && !ui.isBuilding()) guard('camera', () => observe(dt));
  if (now >= lastUi) {
    guard('hud', () => {
      ui.update(now, observing);
      audio.setRain(!document.hidden && !state.settings.paused && showers(state.time));
    });
    lastUi = now + 90;
  }
  const selection=ui.selection();
  const preview={ mode:selection,cell:hover??(selection?{x:15,y:13}:null),stroke:stroke?.trailTiles.length?stroke.trailTiles:stroke?.tiles,
    stamp:selection?.kind==='stamp'?selection.stamp:null };
  guard('render', () => render(renderer, state, camera, now / 1000, preview));
  guard('animate', () => ui.animate(now));
}

function guard(kind, run) {
  try { run(); } catch (error) { report(kind, error); }
}

function frame(now) {
  try {
    tickFrame(now);
  } catch (error) {
    report('frame', error);
    if (!Number.isFinite(camera.x) || !Number.isFinite(camera.y) || !Number.isFinite(camera.scale)) {
      try { home(); } catch { /* 카메라 복구 실패도 루프를 멈추지 않는다 */ }
    }
  } finally {
    lastFrame = now;
    // 어떤 예외가 나도 다음 프레임을 반드시 예약한다 — 루프가 끊기면 게임이 멈춘다
    requestAnimationFrame(frame);
  }
}


function paperServices() {
  return {emit:cue,notify:ui.notify,openPanel:ui.autoPanel};
}
function configurePaper(mode) {
  setPaperAuto(state,mode,paperServices());
  persistSoon();
}

function onVisibility() {
  if (document.hidden) {
    hiddenAt = Date.now();
    audio.setRain(false);
    flushSave(true);
    return;
  }
  if (hiddenAt !== null) {
    const away=Math.max(0,(Date.now()-hiddenAt)/1000);
    const reward=offlineReward(state,away);
    hiddenAt = null;
    if (reward) ui.notify('offline', reward, 5000);
    resumePaper(state,away,paperServices());
    persistSoon();
  }
}

const observer = new ResizeObserver(() => {
  resize();
  if (performance.now() - lastInput < 1000) home();
});
observer.observe(stage);
canvas.addEventListener('contextlost', (event) => event.preventDefault());
canvas.addEventListener('contextrestored', () => {
  resize();
  paintTerrain(renderer, state.world);
  drawStill();
});
resize();
home();
paintTerrain(renderer, state.world);
drawStill();
bindInput();
document.addEventListener('visibilitychange', onVisibility);
addEventListener('pagehide', () => {
  if (hiddenAt === null) flushSave(true);
});
if (loaded.message) ui.notify(loaded.message, {}, 5000);
if (loaded.reward) ui.notify('offline', loaded.reward, 5000);
if(loaded.away)resumePaper(state,loaded.away,paperServices());
persistSoon();
if (new URLSearchParams(location.search).get('debug') === '1') {
  window.antColony = {
    snapshot:()=>structuredClone(state),camera:()=>({...camera}),errors:()=>[...errors],
    give(good,n) {
      if (!Number.isFinite(n)) return 0;
      if(good==='dna'){state.dna=Math.max(0,state.dna+Math.trunc(n));return state.dna;}
      if (good==='drops') {state.drops=Math.max(0,state.drops+Math.trunc(n));return state.drops;}
      return Object.hasOwn(GOODS,good)?addGood(state,good,n):0;
    },
    openPanel:(name)=>ui.open(name),
    raid:(kind='aphid',x=16,y=SURFACE-1)=>{
      spawnRaid(state,kind,index(x,y));
      return structuredClone(state.world.raid);
    },
    rally:()=>rally(state),
    era:(n)=>{if([1,2,3,4].includes(n))state.era=n;return state.era;},
    zoom:(scale)=>{if(camera.sizes.includes(scale)){camera.scale=scale;resize();constrainView();}return camera.scale;},
    soldiers(n=2) {
      const guards=state.ants.slice(0,n);
      for(const ant of guards){ant.tier=2;ant.role='soldier';}
      return guards.map((a)=>a.id);
    },
    place(type,x,y) {
      if(!Number.isInteger(x)||!Number.isInteger(y)||!inside(x,y))return {error:'needsSpace'};
      return structuredClone(ui.place(type,x,y,true));
    },
    carve(x1,y1,x2,y2) {
      let n=0;
      for(let y=Math.min(y1,y2);y<=Math.max(y1,y2);y++) for(let x=Math.min(x1,x2);x<=Math.max(x1,x2);x++) {
        if(!inside(x,y))continue;
        const tile=index(x,y);
        if(state.world.tiles[tile]!==OPEN){state.world.tiles[tile]=OPEN;state.world.changes.push(tile);n++;}
      }
      state.world.revision++;
      return n;
    },
    tick(seconds) {
      if(!Number.isFinite(seconds)||seconds<=0)return state.time;
      let remaining=Math.min(3600,seconds);
      while(remaining>0.000001){const dt=Math.min(0.05,remaining);simulate(dt);advanceFeedback(state,dt);remaining-=dt;}
      ui.update(performance.now(),false);
      return state.time;
    },
  };
}
requestAnimationFrame(frame);
