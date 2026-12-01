// 화면 왼쪽 위 '다음 목표' 바: 첫 3분은 온보딩 4단계, 그 뒤로는 목표 사슬을 한 단계씩 보여 준다
import { GOAL_CHAIN, currentGoal, goalProgress, goalActionLabel } from './goals.js';
import { ONBOARD_STEPS, onboardVisible } from './onboarding.js';

const byId = (id) => document.getElementById(id);

export function createGoalBanner(ctx) {
  const { t, getState, actions, open, choose, notify, decorateButton, button, el } = ctx;
  const panel = () => (ctx.panel ? ctx.panel() : null);
  const mode = () => (ctx.mode ? ctx.mode() : null);
  const language = ctx.language;
  let signature = '';
  let snoozeUntil = 0;         // 배너를 접으면 3분 뒤에 다시 보여 준다(안내가 영영 사라지지 않게)
  let shownKey = null;         // 직전에 보여 준 사슬 목표
  let celebrate = null;        // {goal, until}

  const runs = {
    0: () => notify('onbDigHint'),
    1: () => choose({ kind: 'place', type: 'mushroom' }),
    2: () => choose({ kind: 'place', type: 'store' }),
    3: () => open('stats'),
  };

  function runFor(step, goal) {
    if (step !== null) return runs[step];
    if (goal.type === 'place') return () => choose({ kind: 'place', type: goal.arg });
    if (goal.type === 'panel') return () => open(goal.arg);
    if (goal.type === 'quest') return () => goQuest(null);
    if (goal.type === 'questNow') return () => goQuest(goal);
    return () => open('stats');
  }

  // 사슬 목표의 행동 버튼은 여는 패널과 같은 아이콘을 쓴다(무엇이 열릴지 미리 보이게)
  const panelArt = { stats:'uiStats', paper:'uiPaper', expedition:'uiExped', relics:'uiAward',
    achievements:'uiAward', sector:'uiSector' };
  function artFor(step, goal) {
    if (step !== null) return 'uiAction';
    if (!goal) return 'uiAction';
    return goal.type === 'place' ? 'uiBuild' : (panelArt[goal.arg] ?? 'uiAction');
  }

  function frame(step, text, progress, celebrating, goal) {
    const node = byId('goal');
    const chip = el('span', progress || t('goalTag'), 'goal-step');
    const label = el('b', celebrating ? t('onbDone') : text);
    const caption = celebrating ? t('onbDone')
      : step !== null ? t(ONBOARD_STEPS[step] + 'Act') : t(goalActionLabel(goal));
    const act = button(caption, () => {}, 'goal-act');
    decorateButton(act, artFor(step, goal), caption);
    if (celebrating) act.disabled = true;
    else act.addEventListener('click', runFor(step, goal));
    const close = button('', () => {
      if (step !== null) { getState().onboard.closed = true; actions.persist(); }
      else snoozeUntil = getState().time + 180;
      node.hidden = true;
    }, 'goal-close');
    decorateButton(close, 'uiClose', t('onbClose'), true);
    close.classList.add('goal-close');
    node.dataset.step = step !== null ? String(step) : '';
    node.dataset.chain = String(step === null);
    node.dataset.done = String(Boolean(celebrating));
    node.replaceChildren(chip, label, act, close);
  }

  function goQuest(goal) {
    const s = getState();
    const quest = s.quest ?? goal?.quest;
    const room = s.world.rooms.find((r) => r.id === quest?.target);
    if (!room) return notify('goalQuestSoon');
    actions.focus(room);
    notify(quest.kind === 'find' ? 'questFind' : 'questPhoto', { room: room.type });
  }

  function fill(s) {
    const node = byId('goal');
    // 통계 시트를 열면 온보딩 4단계는 열린 것만으로 완료된다
    if (s.onboard.step === 3 && panel() === 'stats') s.onboard.statsOpened = true;
    // 재접속 카드가 떠 있는 동안은 목표 바를 겹치지 않게 숨긴다
    if (ctx.blocked && ctx.blocked()) { node.hidden = true; signature = ''; return; }
    if (onboardVisible(s)) {
      const o = s.onboard;
      const celebrating = o.celebrateUntil > s.time && o.step > 0 && !o.done;
      const step = Math.min(ONBOARD_STEPS.length - 1, celebrating ? o.step - 1 : o.step);
      const key = [language(), 'onb', step, celebrating, o.step, mode()?.kind ?? ''].join(':');
      node.hidden = false;
      if (key !== signature) {
        signature = key;
        frame(step, t(ONBOARD_STEPS[step]), t('onbCount', { i: step + 1, n: ONBOARD_STEPS.length }),
          celebrating, null);
      }
      return;
    }
    if (s.time < snoozeUntil) { node.hidden = true; return; }
    const goal = currentGoal(s);
    if (!goal) { node.hidden = true; signature = ''; return; }
    // 목표를 끝내고 다음으로 넘어갈 때 잠깐 완료 표시를 남긴다
    const previous = GOAL_CHAIN.find((item) => item.key === shownKey);
    if (!celebrate && previous && previous.key !== goal.key && previous.done(s)) {
      celebrate = { goal: previous, until: s.time + 1.3 };
    }
    if (celebrate && celebrate.until > s.time) {
      const key = 'done:' + celebrate.goal.key;
      node.hidden = false;
      if (key !== signature) { signature = key; frame(null, '', '', true, goal); }
      return;
    }
    if (celebrate) celebrate = null;
    shownKey = goal.key;
    const room = goal.type === 'questNow' ? s.world.rooms.find((r) => r.id === s.quest?.target) : null;
    const text = goal.type === 'questNow'
      ? t(s.quest?.kind === 'find' ? 'questFind' : 'questPhoto', { room: room ? t(room.type) : '' })
      : t(goal.key);
    const progress = goal.type === 'questNow' ? t('goalNow') : goalProgress(s, goal);
    const key = [language(), goal.key, progress, mode()?.kind ?? '', s.quest?.target ?? ''].join(':');
    node.hidden = false;
    if (key !== signature) {
      signature = key;
      frame(null, text, progress, false, goal);
    }
  }

  // 세로 화면에서 배너가 두 줄로 늘어나면 알림·이벤트 피드가 그 아래로 내려가게 높이를 알려 준다
  function syncHeight() {
    const node = byId('goal');
    const field = node.closest('.field');
    if (!field) return;
    const h = node.hidden ? 0 : node.offsetHeight + 6;
    if (Number(field.dataset.goalH) === h) return;
    field.dataset.goalH = String(h);
    if (h) field.style.setProperty('--goal-h', h + 'px');
    else field.style.removeProperty('--goal-h');
  }

  return { fill: (s) => { fill(s); syncHeight(); } };
}
