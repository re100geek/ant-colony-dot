import { button, el, icon } from './ui-panels.js';
import { eventBanner, float, feedbackPoint } from './feedback.js';

const banners={mold:'mold',raidEvent:'raid',seasonChanged:'season',eraUp:'era',eraTools:'era',paperArrived:'paper',
  paperAutoPlain:'paper',paperAutoEdited:'paper',
  questFind:'quest',questPhoto:'quest',expeditionGoods:'expedition',relicFound:'expedition',injury:'expedition',
  constructionDone:'construction'};
const arts={mold:'uiAward',raid:'raidAphid',season:'winter',era:'uiAward',paper:'quickPaper',quest:'uiExped',
  expedition:'uiExped',construction:'uiBuild'};

export function eventNotice(state,key,data,t) {
  const group=banners[key];
  if(!group||(group==='quest'&&data.tile===undefined))return false;
  const tile=data.tile??(['era','expedition'].includes(group)?feedbackPoint:null);
  let text=t(key,data);
  if(group==='season')text=t(data.season==='winter'?'winterArrived':'seasonArrived',{season:t(data.season),n:data.n});
  if(group==='era')float(state,tile,t('era'+state.era),'info');
  eventBanner(state,group,text,tile,key.startsWith('paperAuto')?2:4);
  return state.settings.events||key.startsWith('paperAuto');
}
export function feedbackSettings(s,t,persist,refresh) {
  return ['vibration','floaters','events'].map((key)=>{
    const node=button(t(key),()=>{
      s.settings[key]=!s.settings[key];
      if(key==='floaters'&&!s.settings[key])s.floaters.length=0;
      if(key==='events'&&!s.settings[key])s.fx.badges={};
      persist();refresh();
    },'setting-'+key);
    node.setAttribute('aria-pressed',String(s.settings[key]));
    node.dataset.switch='true';
    return node;
  });
}

export function createEventFeed(node) {
  let signature='';
  return (state,t,focus)=> {
    const event=state.fx.active;
    node.hidden=!event||!state.settings.events;
    if(!event||!state.settings.events)return;
    const key=event.id+':'+event.until;
    if(signature===key)return;
    signature=key;
    node.dataset.event=event.kind;
    node.replaceChildren(icon(arts[event.kind],20,18,2),el('span',event.text));
    if(event.tile!==null)node.append(button(t('fxMove'),()=>focus(event.tile),'event-move'));
  };
}
export function installPressedButtons() {
  const timers=new WeakMap();
  document.addEventListener('click',(e)=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    clearTimeout(timers.get(button));
    button.dataset.pressed='true';
    timers.set(button,setTimeout(()=>{delete button.dataset.pressed;},60));
  },true);
}
