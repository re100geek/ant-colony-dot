import { DAY, ROOM_TYPES, HATCH_TIME } from './config.js';
import { capacity, storageLimit, upgradeCost, upgrade, reclaim, spend } from './economy.js';
import { addRoom, planRoom, removeRoom, roomAt } from './world.js';
import { weatherAt } from './render.js';
import { drawPanel, drawSprite, sprite } from './sprites.js';

const en = {
  menu: 'Menu', close: 'Close', build: 'Build', cancel: 'Cancel', home: 'Home', save: 'Save',
  seeds: 'Seeds', ants: 'Ants', eggs: 'Eggs', pause: 'Pause', resume: 'Resume', soundOff: 'Muted',
  soundOn: 'Sound on', reset: 'New game', resetAgain: 'Tap again', language: '한국어',
  clear: 'Clear', clouds: 'Cloudy', rain: 'Rain', buildLabel: 'Choose a room',
  upgrade: 'Upgrade · {n}', remove: 'Remove room', level: 'Lv. {n}', price: '{n} seeds',
  queen: 'Queen chamber', brood: 'Nursery', pantry: 'Food store', fungus: 'Mushroom farm',
  rest: 'Rest chamber', guard: 'Guard barracks',
  queenEffect: 'The queen lays eggs here. She has one chamber.',
  broodEffect: 'Speeds up hatching and larva growth.',
  pantryEffect: 'Ants bring food here. Each level stores 100 more seeds.',
  fungusEffect: 'Grows {n} seeds per minute.',
  restEffect: 'Ants gather here at night. Each level helps them walk faster.',
  guardEffect: 'Raises more soldier ants to chase away food thieves.',
  help: 'Drag across soil to dig. For rooms, excavate a 3 × 2 area and tap Build. Tap food to mark it. Pinch or drag with two fingers to move the camera. On desktop, pan with right-drag or arrow keys and zoom with the wheel.',
  chooseRoom: 'Choose a room first.', queenOnly: 'The colony already has its queen chamber.',
  needsTunnel: 'Dig a connected tunnel here first.', needsSpace: 'This room needs 3 × 2 clear tunnel tiles.',
  occupied: 'There is already a room here.', disconnected: 'Dig from the edge of an open tunnel.',
  poor: 'More seeds will arrive as the ants forage.', built: '{room} is ready.',
  placement: '{room} · Tap a 3 × 2 tunnel area.', here: 'Food marked for the workers.',
  saved: 'Colony saved.', saveUnavailable: 'Storage is unavailable. Your colony is open in this tab.',
  saveRecovered: 'The old save could not be read. A new colony is ready.', fresh: 'A new colony is ready.',
  offline: 'While you were away · Seeds +{n}', upgraded: 'Room upgraded.',
  maxLevel: 'This room is at level 5.', removed: 'Room removed. The tunnel is open.',
  resetPrompt: 'Tap again within 3 seconds to start a new colony.', soundUnavailable: 'Sound is unavailable.',
  milestoneAnts: 'The tunnels are getting busy.', milestoneRooms: 'The colony has grown.',
  scene: 'Colony cross-section', controls: 'Game controls', speed: 'Simulation speed',
};

const ko = {
  menu: '메뉴', close: '닫기', build: '방 짓기', cancel: '취소', home: '입구', save: '저장',
  seeds: '씨앗', ants: '개미', eggs: '알', pause: '일시정지', resume: '계속', soundOff: '무음',
  soundOn: '소리 켬', reset: '새 게임', resetAgain: '한 번 더', language: 'English',
  clear: '맑음', clouds: '흐림', rain: '비', buildLabel: '지을 방 선택',
  upgrade: '업그레이드 · {n}', remove: '방 철거', level: '레벨 {n}', price: '씨앗 {n}개',
  queen: '여왕의 방', brood: '보육실', pantry: '식량 창고', fungus: '버섯 농장', rest: '휴식실', guard: '병정 막사',
  queenEffect: '여왕이 이곳에서 알을 낳습니다. 여왕의 방은 한 개입니다.',
  broodEffect: '알이 더 빨리 부화하고 애벌레가 더 빨리 자랍니다.',
  pantryEffect: '개미가 먹이를 이곳에 가져옵니다. 레벨당 씨앗을 100개 더 저장합니다.',
  fungusEffect: '분당 씨앗 {n}개를 생산합니다.',
  restEffect: '밤에 개미들이 모입니다. 레벨을 올리면 개미가 더 빨리 걷습니다.',
  guardEffect: '먹이 도둑을 쫓아낼 병정개미가 더 많이 태어납니다.',
  help: '흙을 드래그하면 터널을 팝니다. 방 짓기는 3 × 2칸을 파고 선택하세요. 먹이를 누르면 위치를 표시합니다. 두 손가락으로 화면을 옮기거나 확대할 수 있습니다. PC에서는 오른쪽 드래그나 방향키, 마우스 휠을 사용하세요.',
  chooseRoom: '먼저 지을 방을 선택하세요.', queenOnly: '여왕의 방이 이미 있습니다.',
  needsTunnel: '먼저 연결된 터널을 파세요.', needsSpace: '빈 터널이 3 × 2칸 필요합니다.',
  occupied: '이곳에 이미 방이 있습니다.', disconnected: '열린 터널의 가장자리에서 파세요.',
  poor: '개미들이 먹이를 가져오면 씨앗이 늘어납니다.', built: '{room} 완성.',
  placement: '{room} · 3 × 2 터널 구역을 누르세요.', here: '개미에게 먹이 위치를 알렸습니다.',
  saved: '개미집을 저장했습니다.', saveUnavailable: '저장 공간을 사용할 수 없습니다. 이 탭에서 계속 플레이할 수 있습니다.',
  saveRecovered: '저장 파일을 읽을 수 없어 새 개미집을 열었습니다.', fresh: '새 개미집이 만들어졌습니다.',
  offline: '자리를 비운 동안 개미들이 일했어요 · 씨앗 +{n}', upgraded: '방을 업그레이드했습니다.',
  maxLevel: '이 방은 최대 레벨입니다.', removed: '방을 철거했습니다. 터널은 그대로 열려 있습니다.',
  resetPrompt: '3초 안에 한 번 더 누르면 새 개미집을 엽니다.', soundUnavailable: '소리를 재생할 수 없습니다.',
  milestoneAnts: '터널이 분주해졌습니다.', milestoneRooms: '군집이 자랐습니다.',
  scene: '개미집 단면', controls: '게임 조작', speed: '게임 속도',
};

const byId = (id) => document.getElementById(id);
const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };

function paintIcon(canvas, name, scale) {
  const img = sprite(name);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (canvas.dataset.icon) drawPanel(ctx, canvas.width, canvas.height);
  drawSprite(ctx, name, (canvas.width - img.width * scale) / 2,
    (canvas.height - img.height * scale) / 2, false, scale);
}

export function createUI(getState, actions) {
  const buildPanel = byId('build-panel');
  const roomSheet = byId('room-sheet');
  const menuPanel = byId('menu-panel');
  const build = byId('build');
  const toast = byId('toast');
  const reset = byId('reset');
  const options = byId('room-options');
  const speedButtons = [...document.querySelectorAll('[data-speed]')];
  let armed = 0;
  let expiry = 0;
  let building = null;
  let selection = null;

  function t(key, data = {}) {
    const table = getState().settings.language === 'ko' ? ko : en;
    return table[key].replace(/\{(\w+)\}/g, (_, name) => data[name] ?? '');
  }

  function notify(key, data, duration = 2600) {
    setText(toast, t(key, data));
    toast.hidden = false;
    expiry = performance.now() + duration;
  }

  function syncBuild() {
    build.classList.toggle('active', Boolean(building));
    build.setAttribute('aria-expanded', String(!buildPanel.hidden));
    setText(build, t(building ? 'cancel' : 'build'));
  }

  function closePanels() {
    buildPanel.hidden = roomSheet.hidden = menuPanel.hidden = true;
    byId('menu').setAttribute('aria-expanded', 'false');
    selection = building = null;
    armed = 0;
    syncBuild();
  }

  function buildOptions() {
    options.replaceChildren();
    for (const [type, info] of Object.entries(ROOM_TYPES)) {
      const button = document.createElement('button');
      const detail = document.createElement('span');
      button.textContent = t(type);
      detail.textContent = info.cost ? t('price', { n: info.cost }) : t('queenOnly');
      button.append(detail);
      button.addEventListener('click', () => {
        if (type === 'queen') return notify('queenOnly');
        buildPanel.hidden = true;
        building = type;
        syncBuild();
        notify('placement', { room: t(type) }, 4800);
      });
      options.append(button);
    }
  }

  function translate() {
    const { language } = getState().settings;
    document.documentElement.lang = language;
    for (const node of document.querySelectorAll('[data-text]')) setText(node, t(node.dataset.text));
    byId('field').setAttribute('aria-label', t('scene'));
    document.querySelector('.controls').setAttribute('aria-label', t('controls'));
    document.querySelector('.speeds').setAttribute('aria-label', t('speed'));
    setText(byId('language'), t('language'));
    buildOptions();
    syncBuild();
  }

  function showRoom(room) {
    selection = room;
    roomSheet.hidden = false;
    setText(byId('room-name'), t(room.type) + ' · ' + t('level', { n: room.level }));
    setText(byId('room-description'), t(room.type + 'Effect', { n: room.level }));
    setText(byId('upgrade'), t(room.level === 5 ? 'maxLevel' : 'upgrade', { n: upgradeCost(room) }));
    byId('upgrade').disabled = room.level >= 5;
    byId('remove').hidden = room.type === 'queen';
  }

  function onTile(tile) {
    const state = getState();
    if (building) {
      const { error, room } = planRoom(state.world, building, tile);
      if (error || !spend(state, ROOM_TYPES[building].cost)) return error || 'poor';
      addRoom(state.world, room);
      closePanels();
      showRoom(room);
      notify('built', { room: t(room.type) });
      actions.persist();
      return true;
    }
    const room = roomAt(state.world, tile);
    if (room) {
      closePanels();
      showRoom(room);
      return true;
    }
    return false;
  }

  function update(time, observing) {
    const state = getState();
    if (!toast.hidden && time >= expiry) toast.hidden = true;
    if (armed && time >= armed) armed = 0;
    document.querySelector('.shell').classList.toggle('observing', observing && !selection && !building
      && menuPanel.hidden && buildPanel.hidden);
    setText(reset, t(armed ? 'resetAgain' : 'reset'));
    const { speed, sound, paused } = state.settings;
    for (const button of speedButtons) {
      const pressed = String(Number(button.dataset.speed) === speed);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
    setText(byId('pause'), t(paused ? 'resume' : 'pause'));
    setText(byId('sound'), t(sound ? 'soundOn' : 'soundOff'));
    for (const [id, pressed] of [['pause', paused], ['sound', sound]]) {
      if (byId(id).getAttribute('aria-pressed') !== String(pressed)) byId(id).setAttribute('aria-pressed', pressed);
    }
    setText(byId('seeds'), String(state.seeds));
    byId('seeds').title = String(storageLimit(state.world));
    setText(byId('population'), String(state.ants.length));
    byId('population').title = String(capacity(state.world));
    setText(byId('eggs'), String(state.young.filter((item) => item.age < HATCH_TIME).length));
    setText(byId('weather'), t(weatherAt(state.world.seed, state.time)));
    const hour = (6 + Math.floor(state.time % DAY / DAY * 24)) % 24;
    setText(byId('clock'), String(hour).padStart(2, '0') + ':00');
  }

  build.addEventListener('click', () => {
    const opening = buildPanel.hidden && !building;
    closePanels();
    buildPanel.hidden = !opening;
    syncBuild();
  });
  byId('menu').addEventListener('click', () => {
    const opening = menuPanel.hidden;
    closePanels();
    menuPanel.hidden = !opening;
    byId('menu').setAttribute('aria-expanded', String(opening));
  });
  for (const id of ['close-menu', 'close-sheet', 'close-build']) byId(id).addEventListener('click', closePanels);
  byId('home').addEventListener('click', actions.home);
  byId('save').addEventListener('click', () => notify(actions.persist() ? 'saved' : 'saveUnavailable'));
  byId('language').addEventListener('click', () => {
    const { settings } = getState();
    settings.language = settings.language === 'ko' ? 'en' : 'ko';
    toast.hidden = true;
    translate();
    actions.persist();
  });
  reset.addEventListener('click', () => {
    if (armed > performance.now()) {
      closePanels();
      actions.reset();
      return;
    }
    armed = performance.now() + 3000;
    setText(reset, t('resetAgain'));
    notify('resetPrompt', {}, 3000);
  });
  for (const button of speedButtons) button.addEventListener('click', () => {
    getState().settings.speed = Number(button.dataset.speed);
    actions.persist();
  });
  byId('pause').addEventListener('click', () => {
    const { settings } = getState();
    settings.paused = !settings.paused;
    actions.persist();
  });
  byId('sound').addEventListener('click', actions.sound);
  byId('upgrade').addEventListener('click', () => {
    if (!selection) return;
    notify(upgrade(getState(), selection));
    showRoom(selection);
    actions.persist();
  });
  byId('remove').addEventListener('click', () => {
    const state = getState();
    if (!selection || selection.type === 'queen') return;
    removeRoom(state.world, selection);
    reclaim(state, selection);
    closePanels();
    notify('removed');
    actions.persist();
  });

  paintIcon(byId('brand-ant'), 'worker0', 2);
  for (const canvas of document.querySelectorAll('[data-icon]')) paintIcon(canvas, canvas.dataset.icon, 2);
  translate();
  return { notify, update, onTile, translate, closePanels, isBuilding: () => Boolean(building) };
}
