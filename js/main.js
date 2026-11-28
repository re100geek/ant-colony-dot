import {
  TILE, WIDTH, SURFACE, OPEN, DRAG_LIMIT, DIG_COST, SAVE_INTERVAL,
  index, inside, center, clamp,
} from './config.js';
import { createNavigator, updateAnts } from './ants.js';
import { createUI } from './ui.js';
import { clearSave, createGame, loadGame, saveGame } from './save.js';
import { produce, spend, offlineReward } from './economy.js';
import { advanceDig, highlightFood, queueDig, rejectTile, takeChanges, updateSurface } from './world.js';
import {
  constrain, createRenderer, paintTerrain, patchTerrain, render, resizeView, toWorld, weatherAt,
} from './render.js';
import { createAudio } from './audio.js';

const canvas = document.querySelector('#field');
const stage = canvas.parentElement;
const renderer = createRenderer(canvas);
const audio = createAudio();
const camera = { x: 0, y: 0, scale: 3, sizes: [2, 3, 4] };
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

const persist = () => saveGame(state);
const ui = createUI(() => state, { persist, home, reset, sound });

function resize() {
  resizeView(renderer, camera, stage.clientWidth, stage.clientHeight);
}

function home() {
  camera.scale = camera.sizes[1];
  resize();
  camera.x = WIDTH / 2 - canvas.width / (2 * camera.scale);
  camera.y = SURFACE * 4 - canvas.height / camera.scale * 0.35;
  constrain(renderer, camera);
}

function reset() {
  if (!clearSave()) {
    ui.notify('saveUnavailable');
    return;
  }
  const { language } = state.settings;
  state = createGame();
  state.settings.language = language;
  navigate = createNavigator();
  audio.setEnabled(false);
  home();
  paintTerrain(renderer, state.world);
  ui.translate();
  ui.notify('fresh');
  persist();
}

async function sound() {
  const settings = state.settings;
  settings.sound = !settings.sound;
  if (!(await audio.setEnabled(settings.sound))) {
    settings.sound = false;
    ui.notify('soundUnavailable');
  }
  persist();
}

function currentTile(point) {
  const position = toWorld(renderer, camera, point);
  const x = Math.floor(position.x / TILE);
  const y = Math.floor(position.y / TILE);
  return inside(x, y) ? { x, y } : null;
}

function showReject(tile, reason) {
  rejectTile(state.world, tile, performance.now() / 1000);
  ui.notify(reason);
}

function excavate({ x, y }) {
  const tile = index(x, y);
  if (stroke.visited.has(tile)) return;
  stroke.visited.add(tile);
  const result = queueDig(state.world, tile, state.seeds);
  if (result === 'queued') {
    spend(state, DIG_COST);
    stroke.count++;
  } else if (result) {
    showReject(tile, result);
  }
}

function line(from, to) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = Math.abs(to.y - y);
  const stepX = Math.sign(to.x - x);
  const stepY = Math.sign(to.y - y);
  let sx = 0;
  let sy = 0;
  while (stroke.count < DRAG_LIMIT) {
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
  if (cell.y === SURFACE - 1 && !ui.isBuilding() &&
      highlightFood(state.world, tile, state.time)) {
    ui.notify('here');
    return;
  }
  const result = ui.onTile(tile);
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
  constrain(renderer, camera);
}

function pan(dx, dy) {
  camera.x += dx;
  camera.y += dy;
  constrain(renderer, camera);
}

const pointOf = (event) => ({ x: event.clientX, y: event.clientY });

function pointerDown(event) {
  if (event.button !== 0 && event.button !== 2) return;
  canvas.setPointerCapture(event.pointerId);
  const point = pointOf(event);
  if (event.button === 2) {
    rightDrag = { ...point, id: event.pointerId };
    return;
  }
  pointers.set(event.pointerId, point);
  if (pointers.size === 1) {
    stroke = { point, tile: currentTile(point), visited: new Set(), count: 0, moved: false };
  } else if (pointers.size === 2) {
    const { midpoint, distance } = pinchData();
    pinch = { distance, anchor: toWorld(renderer, camera, midpoint), scale: camera.scale };
    stroke = null;
  }
}

function pointerMove(event) {
  const point = pointOf(event);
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
  if (!pointers.size) stroke = null;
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
  updateAnts(state, dt, navigate, audio.emit);
  advanceDig(state.world, dt, state.time, audio.emit);
  updateSurface(state.world, state.time);
  produce(state, dt, ui.notify);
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

function frame(now) {
  // 첫 프레임의 rAF 타임스탬프가 performance.now()보다 살짝 앞설 수 있어 음수를 막는다
  const dt = Math.max(0, Math.min(0.05, (now - lastFrame) / 1000));
  lastFrame = now;
  if (!state.settings.paused && !document.hidden) {
    const speed = state.settings.speed;
    for (let tick = 0; tick < speed; tick++) simulate(dt);
  }
  savesIn -= dt;
  if (savesIn <= 0 && !document.hidden) {
    savesIn = SAVE_INTERVAL;
    saveGame(state, true);
  }
  const observing = now - lastInput > 22000 && !pointers.size && !rightDrag;
  if (observing && !state.settings.paused && !ui.isBuilding()) observe(dt);
  if (now >= lastUi) {
    ui.update(now, observing);
    audio.setRain(!document.hidden && !state.settings.paused && weatherAt(state.world.seed, state.time) === 'rain');
    lastUi = now + 90;
  }
  render(renderer, state, camera, now / 1000);
  requestAnimationFrame(frame);
}

function onVisibility() {
  if (document.hidden) {
    hiddenAt = Date.now();
    audio.setRain(false);
    saveGame(state, true);
    return;
  }
  if (hiddenAt !== null) {
    const reward = offlineReward(state, (Date.now() - hiddenAt) / 1000);
    hiddenAt = null;
    if (reward) ui.notify('offline', { n: reward }, 5000);
    persist();
  }
}

const observer = new ResizeObserver(() => {
  resize();
  if (performance.now() - lastInput < 1000) home();
});
observer.observe(stage);
resize();
home();
paintTerrain(renderer, state.world);
bindInput();
document.addEventListener('visibilitychange', onVisibility);
addEventListener('pagehide', () => {
  if (hiddenAt === null) saveGame(state, true);
});
if (loaded.message) ui.notify(loaded.message, {}, 5000);
if (loaded.reward) ui.notify('offline', { n: loaded.reward }, 5000);
persist();
if (new URLSearchParams(location.search).get('debug') === '1') {
  window.antColony = { snapshot: () => structuredClone(state), camera: () => ({ ...camera }) };
}
requestAnimationFrame(frame);
