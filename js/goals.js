// 3분 온보딩 뒤에도 이어지는 '다음 목표' 사슬 — 모든 단계는 실제 게임 상태로만 완료된다
const built = (state, type) =>
  state.world.rooms.some((room) => room.type === type && room.state !== 'blueprint');
const earned = (state) => Object.keys(state.achievements ?? {}).length;

export const GOAL_CHAIN = [
  { key:'goalBakery', era:1, type:'place', arg:'bakery', done:(s)=>built(s,'bakery') },
  { key:'goalKiln', era:1, type:'place', arg:'kiln', done:(s)=>built(s,'kiln') },
  { key:'goalRest', era:1, type:'place', arg:'rest', done:(s)=>built(s,'rest') },
  { key:'goalAnts', era:1, type:'panel', arg:'stats', need:18, value:(s)=>s.ants.length,
    done:(s)=>s.ants.length>=18 },
  { key:'goalQuest', era:1, type:'quest', done:(s)=>(s.questsDone??0)>=1 },
  { key:'goalPaper', era:1, type:'panel', arg:'paper', done:(s)=>(s.paper?.published??0)>=1 },
  { key:'goalAch', era:1, type:'panel', arg:'achievements', need:3, value:(s)=>earned(s),
    done:(s)=>earned(s)>=3 },
  { key:'goalNursery', era:1, type:'place', arg:'nursery', done:(s)=>built(s,'nursery') },
  { key:'goalRelic', era:2, type:'panel', arg:'relics', done:(s)=>s.relics.some((r)=>Boolean(r.equipped)) },
  { key:'goalFlowerbed', era:2, type:'place', arg:'flowerbed', done:(s)=>built(s,'flowerbed') },
  { key:'goalTrip', era:2, type:'panel', arg:'expedition', done:(s)=>(s.trips??0)>=1 },
];

// 진행 중인 의뢰는 시간이 걸리므로 사슬보다 먼저 보여 준다(온보딩 중에는 방해하지 않는다)
export function activeQuestGoal(state) {
  if (!state.quest) return null;
  return { key:'goalNow', type:'questNow', quest:state.quest };
}

export function currentGoal(state) {
  const onboarding = Boolean(state.onboard) && !state.onboard.closed && !state.onboard.done &&
    state.time < 180;
  if (onboarding) return null;
  const quest = activeQuestGoal(state);
  if (quest) return quest;
  return GOAL_CHAIN.find((goal) => goal.era <= state.era && !goal.done(state)) ?? null;
}

export function goalProgress(state, goal) {
  if (!goal?.need) return '';
  const value = Math.max(0, Math.round(goal.value ? goal.value(state) : 0));
  return Math.min(value, goal.need) + '/' + goal.need;
}

export function goalActionLabel(goal) {
  if (!goal) return '';
  return { place:'goalPlace', panel:'goalOpen', quest:'goalGo', questNow:'goalGo' }[goal.type] ?? 'goalCheck';
}
