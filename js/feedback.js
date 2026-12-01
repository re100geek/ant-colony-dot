import { ENTRY, SURFACE, index } from './config.js';
import { strings } from './locale.js';

const defaultTile=index(ENTRY,11);
const color={income:21,cost:22,work:10,info:23};
const priorities={raid:4,mold:4,season:3,era:3,paper:2,quest:1,expedition:1,construction:1};
const vibration={build:12,upgrade:20,alert:[30,40,30],combat:8};

export function setupFeedback(state) {
  state.floaters=[];
  state.fx={clock:0,queue:[],active:null,pings:[],badges:{},shortages:[],serial:0};
}
export function feedbackText(state,key) {
  return strings[key]?.[state.settings.language==='ko'?0:1]??key;
}
export function float(state,tile,text,tone='info') {
  if(!state.settings.floaters)return;
  state.floaters.push({tile:tile??defaultTile,text,color:color[tone],at:state.fx.clock,life:1.1});
  if(state.floaters.length>10)state.floaters.shift();
}
export function badge(state,key,seconds=0) {
  if(state.settings.events)state.fx.badges[key]=seconds?state.fx.clock+seconds:true;
}
export function eventBanner(state,kind,text,tile=null,duration=4) {
  if(!state.settings.events)return;
  const fx=state.fx;
  fx.queue.push({id:++fx.serial,kind,text,tile,duration,priority:priorities[kind]??1});
  if(fx.queue.length>12)fx.queue.splice(fx.queue.findIndex((e)=>e.priority===Math.min(...fx.queue.map((q)=>q.priority))),1);
}
export function advanceFeedback(state,dt) {
  const fx=state.fx;
  fx.clock+=dt;
  for(const [key,expiry] of Object.entries(fx.badges))if(typeof expiry==='number'&&expiry<=fx.clock)delete fx.badges[key];
  state.floaters=state.floaters.filter((item)=>fx.clock-item.at<item.life);
  fx.pings=fx.pings.filter((ping)=>fx.clock-ping.at<1.5);
  if(fx.ripples)fx.ripples=fx.ripples.filter((r)=>fx.clock-r.at<0.45);
  if(fx.confirm&&fx.clock-fx.confirm.at>0.22)fx.confirm=null;
  if(!state.settings.events){fx.active=null;fx.queue.length=0;fx.pings.length=0;return;}
  if(fx.active?.until<=fx.clock)fx.active=null;
  const higher=fx.queue.some((e)=>e.priority>(fx.active?.priority??0));
  if(!fx.queue.length||(!higher&&fx.active))return;
  if(fx.active)fx.queue.push({...fx.active});
  fx.queue.sort((a,b)=>b.priority-a.priority||a.id-b.id);
  fx.active=fx.queue.shift();
  fx.active.until=fx.clock+fx.active.duration;
  if(fx.active.tile!==null)fx.pings=[{tile:fx.active.tile,at:fx.clock}];
}
// 타격·격퇴 순간 화면을 1~3px 흔든다(정수 픽셀만) — 손맛의 가장 큰 축
// 시간은 fx.clock을 쓴다(속도 배수와 무관하게 실제 화면 시간)
export function shake(state, power = 1) {
  const fx = state.fx;
  if (!fx) return;
  if (fx.shakeAt !== undefined && fx.clock - fx.shakeAt < 0.18) {
    fx.shakePower = Math.max(fx.shakePower ?? 1, power);
    return;
  }
  fx.shakeAt = fx.clock;
  fx.shakePower = power;
}

export function shakeOffset(state) {
  const fx = state.fx;
  if (!fx || !Number.isFinite(fx.shakeAt)) return { x: 0, y: 0 };
  const left = 0.18 - (fx.clock - fx.shakeAt);
  if (left <= 0) return { x: 0, y: 0 };
  const step = Math.floor((0.18 - left) * 60);
  const power = Math.min(3, Math.max(1, Math.round((fx.shakePower ?? 1) * (left / 0.18) + 0.4)));
  return { x: (step % 2 ? 1 : -1) * power, y: (step % 4 < 2 ? -1 : 1) * (power > 1 ? 1 : 0) };
}

export function vibrate(state,cue) {
  if(!state.settings.vibration||!vibration[cue]||document.hidden||
     typeof navigator.vibrate!=='function'||navigator.userActivation?.hasBeenActive===false)return;
  try {navigator.vibrate(vibration[cue]);} catch { /* 지원하지 않는 진동 요청은 조용히 넘긴다 */ }
}
export function detectShortage(state,production,consumption) {
  const short=Object.keys(consumption).filter((key)=>consumption[key]>production[key]+0.001);
  if(short.some((key)=>!state.fx.shortages.includes(key)))badge(state,'stats');
  state.fx.shortages=short;
}

export const feedbackPoint=index(ENTRY,SURFACE-1);

// 입력 피드백: 탭 지점 사각 픽셀 파동
export function ripple(state,tile){
  if(!state.fx.ripples)state.fx.ripples=[];
  state.fx.ripples.push({tile,at:state.fx.clock});
  if(state.fx.ripples.length>8)state.fx.ripples.shift();
}
// 드래그 확정 플래시
export function confirmStroke(state,tiles){
  if(!state.fx.confirm)state.fx.confirm=null;
  if(tiles?.length)state.fx.confirm={tiles:[...tiles],at:state.fx.clock};
}
// 방 완공·승급 테두리 플래시
export function flashRoom(room,time){
  if(room)room.flashUntil=time+0.18;
}
