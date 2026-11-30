// ?debug=1 에서만 붙는 검증용 API — 게임 상태를 읽고 같은 경로로 조작한다
import { GOODS, DIG_COST, index, inside } from './config.js';
import { addGood, upgrade } from './economy.js';

export function installDebug(api) {
  const state = api.getState;
  window.antColony = {
    snapshot: () => structuredClone(state()),
    camera: () => ({ ...api.camera }),
    errors: () => [...api.errors],
    give(good, n) {
      const s = state();
      if (!Number.isFinite(n)) return 0;
      if (good === 'dna') { s.dna = Math.max(0, s.dna + Math.trunc(n)); return s.dna; }
      if (good === 'drops') { s.drops = Math.max(0, s.drops + Math.trunc(n)); return s.drops; }
      return Object.hasOwn(GOODS, good) ? addGood(s, good, n) : 0;
    },
    openPanel: (name) => api.open(name),
    mode: () => api.mode?.() ?? null,
    look(x, y) {
      if (!inside(x, y)) return null;
      api.focusTile(index(x, y));
      return { x: api.camera.x, y: api.camera.y, scale: api.camera.scale };
    },
    raid: (kind = 'aphid', x = 16, y = 6) => {
      api.spawnRaid(kind, index(x, y));
      return structuredClone(state().world.raid);
    },
    rally: () => api.rally(),
    era(n) { const s = state(); if ([1, 2, 3, 4].includes(n)) s.era = n; return s.era; },
    zoom(scale) {
      if (!api.camera.sizes.includes(scale)) return api.camera.scale;
      api.camera.scale = scale;
      api.resize();
      return api.camera.scale;
    },
    soldiers(n = 2) {
      const guards = state().ants.slice(0, n);
      for (const ant of guards) { ant.tier = 2; ant.role = 'soldier'; }
      return guards.map((ant) => ant.id);
    },
    // 방 목록·레벨업: 유물 슬롯처럼 방 레벨에 달린 기능을 검증할 때 쓴다
    rooms() {
      return state().world.rooms.map(({ id, type, level, x, y }) => ({ id, type, level, x, y }));
    },
    levelUp(id) {
      const room = state().world.rooms.find((item) => item.id === id);
      return room ? upgrade(state(), room) : 'noRoom';
    },
    place(type, x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || !inside(x, y)) return { error: 'needsSpace' };
      return structuredClone(api.place(type, x, y));
    },
    carve(x1, y1, x2, y2) {
      const s = state();
      let n = 0;
      for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
          if (!inside(x, y)) continue;
          const tile = index(x, y);
          if (s.world.tiles[tile] !== 1) { s.world.tiles[tile] = 1; s.world.changes.push(tile); n++; }
        }
      }
      s.world.revision++;
      return n;
    },
    // 실제 파기와 같은 규칙(연결·씨앗 비용·심층 잠금)으로 큐에 넣는다 — 검증용
    dig(x1, y1, x2, y2) {
      const s = state();
      let n = 0;
      for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
          if (!inside(x, y)) continue;
          const tile = index(x, y);
          if (y >= 26 && s.genes.glow < 3 && s.world.tiles[tile] !== 1) continue;
          if (api.queue(tile) === 'queued') { api.spend(DIG_COST); n++; }
        }
      }
      return n;
    },
    tick(seconds) {
      const s = state();
      if (!Number.isFinite(seconds) || seconds <= 0) return s.time;
      let remaining = Math.min(3600, seconds);
      while (remaining > 0.000001) {
        const dt = Math.min(0.05, remaining);
        api.simulate(dt);
        api.feedback(dt);
        remaining -= dt;
      }
      api.updateUi();
      return s.time;
    },
  };
  return window.antColony;
}
