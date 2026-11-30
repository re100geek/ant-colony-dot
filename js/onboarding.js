// 첫 3분 '다음 할 일' 배너: 단계는 실제 게임 상태로만 넘어간다
export const ONBOARD_LIMIT = 180;
export const ONBOARD_STEPS = ['onbDig', 'onbMushroom', 'onbStore', 'onbStats'];
export const newOnboard = () => ({ step: 0, dug: 0, closed: false, done: false, statsOpened: false, celebrateUntil: 0 });

export function onboardVisible(state) {
  const o = state.onboard;
  return Boolean(o) && !o.closed && !o.done && state.time < ONBOARD_LIMIT;
}

// 파기가 끝난 칸을 센다(연결 여부는 queueDig가 이미 검사한다)
export function noteDug(state) {
  const o = state.onboard;
  if (!o || o.done || o.closed || o.step !== 0) return;
  o.dug = Math.min(6, (o.dug ?? 0) + 1);
}

export function updateOnboard(state) {
  const o = state.onboard;
  if (!onboardVisible(state)) return '';
  const built = (type) => state.world.rooms.some((room) => room.type === type && room.state !== 'blueprint');
  let done = false;
  if (o.step === 0) done = (o.dug ?? 0) >= 6;
  else if (o.step === 1) done = built('mushroom');
  else if (o.step === 2) done = built('store');
  else if (o.step === 3) done = Boolean(o.statsOpened);
  if (!done) return '';
  // 완료한 단계는 1.2초 동안 체크로 남겨 두고 다음 단계로 넘어간다
  o.celebrateUntil = state.time + 1.2;
  o.step += 1;
  if (o.step >= ONBOARD_STEPS.length) { o.done = true; return 'onbDone'; }
  return 'onbNext';
}
