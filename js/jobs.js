import { badge, float, feedbackPoint, feedbackText } from './feedback.js';
import { spawnRaid, updateRaid, summon } from './raid.js';
import { showers } from './ecology.js';
import { PAPER_PERIOD, EXPEDITION_TIME, SURFACE, ENTRY, ROOMS, index } from './config.js';
import { noise, roomSpot, burst } from './world.js';
import { addGood, pay, built } from './economy.js';

import { RELICS, winRelic, relicEffect, markRaidLoss } from './expansion.js';

export const DESTINATIONS = ['moss', 'shell', 'creek'];
export const STANCES = ['push', 'salvage'];
export const newPaper = () => ({ nextAt: PAPER_PERIOD, issue: 0, open: false, trust: 3, buff: null, auto: 'off', published: 0,
  articles: [], prior: { ants: 8, era: 1, rooms: 1 } });
export const paperPrice = (state) => state.era === 4 ? 10 : 12;

export function publishPaper(state, mode, quiet=false) {
  const paper = state.paper;
  if (!paper.open || !['plain', 'edited'].includes(mode)) return 'noIssue';
  if (mode === 'edited') {
    if (!paper.trust) return 'noTrust';
    if (!pay(state, { drops: paperPrice(state) }, {quiet})) return 'materials';
    paper.trust--;
  } else paper.trust = Math.min(3, paper.trust + 1);
  paper.buff = mode;
  paper.published = (paper.published ?? 0) + 1;
  paper.open = false;
  delete state.fx.badges.paper;
  return mode === 'edited' ? 'paperEdited' : 'paperPlain';
}

function writeIssue(state) {
  const paper = state.paper;
  paper.nextAt = state.time + PAPER_PERIOD;
  paper.issue++;
  paper.open = true;
  paper.buff = null;
  const { production, consumption } = state.stats;
  const short = Object.keys(consumption).sort((a,b) =>
    (consumption[b] - production[b]) - (consumption[a] - production[a]))[0];
  const rooms = state.world.rooms.filter(built).length;
  paper.articles = [
    consumption[short] > production[short] ? { key: 'shortStory', good: short } : { key: 'steadyStory' },
    { key: 'growthStory', ants: state.ants.length - paper.prior.ants, rooms: rooms - paper.prior.rooms, era: state.era },
    { key: state.lastEvent ?? 'windStory' },
  ];
  paper.prior = { ants: state.ants.length, rooms, era: state.era };
  state.lastEvent = null;
}

function finishIssue(state,{emit,notify,openPanel},skipped=0) {
  const {paper}=state;
  if(paper.auto==='off') {
    badge(state,'paper');
    float(state,feedbackPoint,feedbackText(state,'fxPaper'),'info');
    emit('paper');
    notify('paperArrived',{tile:feedbackPoint});
    openPanel('paper');
    if(skipped)notify('paperSkipped',{n:skipped});
    return;
  }
  const attempt=paper.auto==='edit';
  const edited=attempt&&publishPaper(state,'edited',true)==='paperEdited';
  if(!edited)publishPaper(state,'plain',true);
  badge(state,'paper',2);
  notify(edited?'paperAutoEdited':'paperAutoPlain');
  if(skipped)notify(attempt&&!edited?'paperSkippedFallback':'paperSkipped',{n:skipped});
  else if(attempt&&!edited)notify('paperAutoFallback');
}

export function updatePaper(state, services) {
  if(state.time+0.00001<state.paper.nextAt)return;
  writeIssue(state);
  finishIssue(state,services);
}

export function resumePaper(state,away,services) {
  if(!Number.isFinite(away)||away<=0)return;
  const remaining=state.paper.nextAt-state.time;
  if(away<remaining) {
    state.paper.nextAt-=away;
    return;
  }
  const skipped=Math.floor((away-remaining)/PAPER_PERIOD);
  writeIssue(state);
  finishIssue(state,services,skipped);
}

export function setPaperAuto(state, mode, services) {
  if(!['off','plain','edit'].includes(mode))return;
  state.paper.auto=mode;
  if(mode!=='off'&&state.paper.open)finishIssue(state,services);
}

export function startExpedition(state, destination, stance) {
  if (state.era < 2) return 'locked';
  if (state.expedition?.status === 'travel') return 'alreadyTravel';
  if (!DESTINATIONS.includes(destination) || !STANCES.includes(stance)) return 'chooseDestination';
  if (!pay(state, { tools: 2, drops: 15 })) return 'materials';
  state.expedition = { status: 'travel', destination, stance, start: state.time, end: state.time + EXPEDITION_TIME };
  return 'expeditionStarted';
}

function finishExpedition(state, openPanel, notify) {
  const trip = state.expedition;
  if (trip?.status !== 'travel' || state.time + 0.00001 < trip.end) return;
  const roll = noise(state.world.seed, Math.floor(trip.start * 100), 751);
  const risk = 0.15 + (trip.stance === 'push' ? 0.10 : 0) - (trip.destination === 'creek' ? 0.08 : 0);
  const relic = 0.25 + (state.diplomacy.neighbors.some((n)=>n.state==='ally') ? 0.05 : 0) + (trip.stance === 'salvage' ? 0.15 : 0) + (trip.destination === 'shell' ? 0.10 : 0) -
    (trip.destination === 'moss' ? 0.08 : 0);
  trip.status = 'done';
  state.trips = (state.trips ?? 0) + 1;
  state.dna+=2;
  if (roll < risk) {
    const ant = state.ants.find((a) => a.tier === 1) ?? state.ants[0];
    ant.injuredUntil = state.time + 30;
    trip.result = { key: 'injury' };
  } else if (roll < risk + relic) {
    const keys=Object.keys(RELICS);
    const key=keys[Math.floor(noise(state.world.seed,Math.floor(trip.end*100),752)*keys.length)];
    winRelic(state,key);
    float(state,feedbackPoint,feedbackText(state,'fxRelic'),'income');
    trip.result={key:'relicFound', relic:key};
  } else {
    const goods = ['timber', 'brick', 'mead'];
    const good = goods[Math.floor(noise(state.world.seed, Math.floor(trip.end * 100), 753) * goods.length)];
    const n = Math.round((3 + Math.floor(noise(state.world.seed, Math.floor(trip.start * 100), 754) * 4)) *
      (trip.stance === 'push' ? 1.4 : 1) * (1+relicEffect(state,'expedition')));
    const accepted = addGood(state, good, n);
    trip.result = { key: 'expeditionGoods', good, n: accepted };
  }
  state.lastEvent = 'expeditionStory';
  notify(trip.result.key, trip.result);
  openPanel('expedition');
}

export function startFestival(state) {
  if (state.stock.mead < 2) return 'festivalNeeds';
  if (state.festivalUntil > state.time) return 'festivalActive';
  pay(state, { mead: 2 });
  state.festivalUntil = state.time + (state.era === 4 ? 135 : 90);
  return 'festivalStarted';
}

export function answerEmergency(state, mode) {
  const event = state.world.emergency;
  if (!event) return 'noEmergency';
  if(event.kind==='raid')return summon(state);
  if (mode === 'squad') {
    if (event.kind !== 'mold' || event.resolveAt) return 'noEmergency';
    const squad = state.ants.filter((ant) => ant.tier === 2 && !(ant.injuredUntil > state.time)).slice(0,2);
    if (squad.length < 2) return 'needSoldiers';
    event.squad = squad.map((ant) => ant.id);
    event.resolveAt = state.time + 6;
    return 'squadSent';
  }
  if (state.genes.acid<3 && !relicEffect(state,'guard') && !pay(state, { drops: event.kind === 'mold' ? 8 : 10 })) return 'materials';
  state.world.emergency = null;
  return 'emergencyDone';
}

function beginEmergency(state, emit, notify) {
  const { world, time } = state;
  if (world.emergency || time < world.nextEmergency) return;
  const roll = noise(world.seed, Math.floor(time), 84);
  world.nextEmergency = time + 130 + noise(world.seed, Math.floor(time), 88) * 60;
  const processors = world.rooms.filter((r) => built(r) && ['bakery', 'sawmill', 'kiln', 'brewery', 'workshop'].includes(r.type));
  if (state.era >= 2 && processors.length && (roll < 0.55*(showers(time)?1.5:1) || !world.hadMold)) {
    const room = processors[Math.floor(roll * processors.length)];
    world.hadMold = true;
    world.emergency = { kind: 'mold', roomId: room.id, tile: roomSpot(room), health: 4, until: time + 45 };
  } else {
    spawnRaid(state,state.era>=2 && roll>=0.72?'centipede':'aphid');
  }
  state.lastEvent = world.emergency.kind === 'mold' ? 'moldStory' : 'raidStory';
  const event=world.emergency;
  const room=world.rooms.find((r)=>r.id===event.roomId);
  if(room)notify('mold',{room:room.type,tile:event.tile});
  else notify('raidEvent',{kind:world.raid.kind==='aphid'?'aphid':'centipedeRaid',tile:event.tile});
  emit('alert');
}

function updateEmergency(state, emit, notify) {
  beginEmergency(state,emit,notify);
  const { world, time } = state;
  const event = world.emergency;
  if (!event) return;
  if(event.kind==='raid'){updateRaid(state,notify,emit);return;}
  if (event.health <= 0 || (event.resolveAt && time >= event.resolveAt)) {
    burst(world, event.tile, time, 'hatch');
    world.emergency = null;
    return;
  }
  if (time < event.until || event.resolveAt) return;
  if (event.kind === 'mold') {
    const room = world.rooms.find((r) => r.id === event.roomId);
    if (room) {
      room.damage = Math.min(2, (room.damage ?? 0) + 1);
      room.damagedUntil = time + 120;
    }
  }
  world.emergency = null;
}

export function updateJobs(state, emit, notify, openPanel) {
  updateEmergency(state, emit, notify);
  updatePaper(state,{emit,notify,openPanel});
  finishExpedition(state, openPanel, notify);
  // 목표 배너가 안내 중이면 예전 소개 토스트를 겹쳐 띄우지 않는다
  const messages = ['introBlueprint', 'introStats', 'introPaper'];
  const guiding = state.onboard && !state.onboard.done && !state.onboard.closed;
  if (!guiding && state.hint < messages.length && state.time >= [5, 35, 65][state.hint]) {
    notify(messages[state.hint++]);
  } else if (guiding) state.hint = messages.length;
}
