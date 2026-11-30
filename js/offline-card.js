// 재접속 보상 카드: 쌓인 양을 한눈에 보여 주고, '받기' 한 번에 숫자가 올라가는 손맛을 준다
import { el, icon } from './ui-panels.js';
import { claimOfflineBonus, offlineBonus } from './economy.js';

const byId = (id) => document.getElementById(id);

export function createOfflineCard({ t, good, getState, persist, cue, onHide }) {
  const node = byId('return');
  const title = byId('return-title');
  const away = byId('return-away');
  const list = byId('return-rows');
  const note = byId('return-note');
  const press = byId('return-claim');
  let data = null;
  let rows = [];
  let reveal = null;
  let claimed = false;
  let closeAt = 0;

  function duration(minutes) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return h ? t('offlineHours', { h, m }) : t('offlineMinutes', { m });
  }
  function row(art, label, value) {
    const item = el('li', undefined, 'return-row');
    item.append(icon(art, 20, 20, 2), el('span', label, 'return-label'), el('b', String(value), 'return-value'));
    return item;
  }

  function show(reward) {
    if (!reward || !Number.isFinite(reward.n)) return;
    data = reward;
    data.bonus = offlineBonus(reward);
    claimed = false;
    closeAt = 0;
    rows = [];
    list.replaceChildren();
    const entries = [['resDrops', t('drops'), reward.n], ['resSeed', good ? good('seed') : t('seeds'), reward.s ?? 0]];
    if (reward.m > 0) entries.push(['resin', good ? good('resin') : t('resin'), reward.m]);
    if (reward.e > 0) entries.push(['egg', t('eggs'), reward.e]);
    for (const [art, label, value] of entries) {
      const item = row(art, label, value);
      list.append(item);
      rows.push({ node: item.querySelector('.return-value'), value, done: true });
    }
    title.textContent = t('offlineTitle');
    away.textContent = duration(reward.minutes ?? 0);
    note.textContent = t('offlineBonusHint', { n: data.bonus });
    note.dataset.got = 'false';
    press.textContent = t('offlineClaim');
    press.disabled = false;
    node.hidden = false;
    node.dataset.phase = 'ready';
  }

  function claim() {
    if (!data) return;
    if (claimed) return hide();
    claimed = true;
    const bonus = claimOfflineBonus(getState(), data);
    try { persist?.(); } catch { /* 저장 실패는 카드 동작을 막지 않는다 */ }
    try { cue?.('coin'); } catch { /* 소리 실패 무시 */ }
    // 카드에 보너스 줄을 더하고, 모든 수치를 0에서 목표까지 굴린다
    const item = row('resDrops', t('offlineBonus'), bonus);
    list.append(item);
    rows.push({ node: item.querySelector('.return-value'), value: bonus, done: true });
    const now = performance.now();
    rows.forEach((row, i) => { row.delay = i * 80; row.dur = 520; row.at = now + row.delay; row.done = false;
      row.node.textContent = '0'; });
    reveal = { start: now, total: rows.length * 80 + 560 };
    note.textContent = t('offlineBonusGot', { n: bonus });
    note.dataset.got = 'true';
    press.textContent = t('close');
    node.dataset.phase = 'claim';
  }

  function hide() {
    if (node.hidden) return;
    node.hidden = true;
    data = null;
    reveal = null;
    closeAt = 0;
    try { onHide?.(); } catch { /* 닫힘 콜백 실패는 무시 */ }
  }

  function animate(now) {
    if (node.hidden) return;
    if (reveal) {
      for (const row of rows) {
        if (row.value === 0) { row.node.textContent = '0'; continue; }
        const local = Math.min(1, Math.max(0, (now - row.at) / row.dur));
        const eased = 1 - Math.pow(1 - local, 3);
        row.node.textContent = String(Math.round(row.value * eased));
        if (local >= 1 && !row.done) {
          row.done = true;
          row.node.parentElement.dataset.done = 'true';
        }
      }
      if (now - reveal.start > reveal.total) {
        reveal = null;
        closeAt = now + 5000;
      }
    } else if (closeAt && now > closeAt) hide();
  }

  press.addEventListener('click', claim);
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
  return { show, hide, animate, visible: () => !node.hidden };
}
