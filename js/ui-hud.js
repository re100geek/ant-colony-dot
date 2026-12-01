// HUD 수치·계절·경보 바: 상태를 읽어 DOM만 갱신한다(상태 변경 없음)
import { nearestSoldiers, rally, summon } from './raid.js';
import { seasonRemaining, showers, yearAt, dayAt } from './ecology.js';
import { GOODS, ROOMS, nightAt } from './config.js';
import { answerEmergency } from './jobs.js';
import { setTrade } from './sector.js';

const byId=(id)=>document.getElementById(id);
const txt=(node,value)=>{if(node.textContent!==value)node.textContent=value;};

export function createHud(ctx) {
  const {t,good,getState,actions,open,choose,notify,decorateButton,icon,el,button,pair,language}=ctx;
  const mode=()=>ctx.mode?ctx.mode():null;
  let alertSignature='',sectorSignature='';

function syncButtons() {
  const s=getState();
  const {paused,sound,speed}=s.settings;
  decorateButton(byId('pause'),paused?'uiPlay':'uiPause',t(paused?'resume':'pause'),true);byId('pause').setAttribute('aria-pressed',paused);
  decorateButton(byId('sound'),sound?'uiSound':'uiMute',t(sound?'soundOn':'soundOff'),true);byId('sound').setAttribute('aria-pressed',sound);
  decorateButton(byId('build'),'uiBuild',t(mode()?'cancel':'build'));byId('build').classList.toggle('active',Boolean(mode()));
  byId('undo').disabled=!s.undo.length||actions.inSector();
  for(const item of document.querySelectorAll('[data-speed]')) item.setAttribute('aria-pressed',Number(item.dataset.speed)===speed);
}
function fillHud(s) {
  const [a,b,c]=[1,2,3].map((tier)=>s.ants.filter((ant)=>ant.tier===tier).length);
  // 투입재가 없어 멈춘 생산방 수 — 통계 버튼에 숫자로 띄워 화면에서 바로 알 수 있게
  const stalled=s.world.rooms.filter((r)=>ROOMS[r.type]?.recipe&&r.state!=='blueprint'&&r.stalled&&r.mode!=='idle').length;
  txt(byId('era'),t('era'+s.era));byId('era').dataset.era=s.era;
  const net=s.stats.net;
  hudChip(byId('net'),'resDrops',t('drops'),String(Math.floor(s.drops)),
    (net>=0?'+':'−')+Math.abs(net).toFixed(1)+t('perMinute'),net>=0?'positive':'negative');
  byId('net').title=t('drops');
  hudGoods(byId('materials'),[['resTimber',t('hudTimber'),s.stock.timber,undefined,'timber'],['resBrick',t('hudBrick'),s.stock.brick,undefined,'brick']]);
  hudGoods(byId('inhabitants'),[['resAnt',t('ants'),s.ants.length,[a,b,c].join('/')],
    ['resSeed',t('hudSeed'),s.stock.seed,undefined,'seed'],['resBread',t('hudBread'),s.stock.bread,undefined,'bread']]);
  const eggs=s.young.filter((y)=>y.age<60).length;
  byId('inhabitants').title=t('ants')+' '+s.ants.length+' · '+good('seed')+' '+s.stock.seed+
    ' · '+good('bread')+' '+s.stock.bread+' · '+t('eggs')+' '+eggs;
  for (const node of document.querySelectorAll('[data-panel]')) {
    const key=node.dataset.panel;
    node.disabled=['expedition','sector'].includes(key)&&s.era<2;
    node.dataset.new=String(key==='paper'&&s.paper.open);
    if(key==='stats')node.dataset.stalled=String(stalled);
    const extra=key==='paper'&&s.paper.open?' !':key==='expedition'&&s.expedition?.status==='travel'?
      ' '+Math.ceil(s.expedition.end-s.time):key==='stats'&&stalled?' '+stalled:'';
    decorateButton(node,{stats:'uiStats',paper:'uiPaper',expedition:'uiExped',sector:'uiSector'}[key],t(key)+extra,true,false);
    node.title=t(key)+extra;
  }
}
function flashDelta(chip,node,next) {
  const prev=chip.dataset.value;
  if(prev!==undefined&&prev!==next&&Number.isFinite(Number(prev))&&Number.isFinite(Number(next))) {
    if(Number(next)>Number(prev))chip.dataset.delta='up'; else if(Number(next)<Number(prev))chip.dataset.delta='down';
    clearTimeout(Number(chip.dataset.timer||0));
    chip.dataset.timer=String(setTimeout(()=>{delete chip.dataset.delta;},280));
  }
  chip.dataset.value=next;
  if(node&&node.textContent!==next)node.textContent=next;
}
function hudChip(parent,art,label,value,suffix,sign) {
  if(parent.dataset.art!==art) {
    parent.replaceChildren(icon(art,16,16,2),el('span',undefined,'hud-label'),el('b',undefined,'hud-value'),el('small',undefined,'hud-suffix'));
    parent.dataset.art=art;
  }
  txt(parent.querySelector('.hud-label'),label);
  flashDelta(parent,parent.querySelector('.hud-value'),value);
  txt(parent.querySelector('.hud-suffix'),suffix);
  parent.dataset.sign=sign;
}
function hudGoods(parent,values) {
  for(const [i,[art,label,value,sub,key]] of values.entries()) {
    let chip=parent.children[i];
    if(!chip||chip.dataset.art!==art) {
      chip=el('span',undefined,'hud-resource');
      chip.dataset.art=art;
      chip.append(icon(art,16,16,2),el('span',undefined,'hud-label'),el('b',undefined,'hud-value'));
      if(sub!==undefined)chip.append(el('small',undefined,'tier-counts'));
      parent.children[i]?.remove();
      parent.insertBefore(chip,parent.children[i]??null);
    }
    // 수치를 누르면 그 물품의 부족분·생산방 바로가기가 열린다
    if(key){chip.dataset.good=key;chip.setAttribute('role','button');chip.tabIndex=0;chip.title=getState().settings.language==='ko'?'부족분 보기':'Shortage details';}
    else {delete chip.dataset.good;chip.removeAttribute('role');chip.removeAttribute('tabindex');chip.removeAttribute('title');}
    txt(chip.querySelector('.hud-label'),label);
    flashDelta(chip,chip.querySelector('.hud-value'),String(value));
    if(sub!==undefined&&chip.lastElementChild?.classList.contains('tier-counts'))
      txt(chip.lastElementChild,' '+sub);
  }
}
function showSeason(s) {
  const node=byId('season');
  if(node.dataset.season!==s.season) {
    node.dataset.season=s.season;
    node.replaceChildren(icon(s.season,16,16,2),el('span'));
  }
  const text=[t('yearLabel',{n:yearAt(s.time)}),t(s.season),t('dayLabel',{n:dayAt(s.time)}),
    t(nightAt(s.time)?'nighttime':'daylight')].join(' · ');
  txt(node.lastElementChild,text);
  node.title=text+' · '+t('seasonTime',{n:seasonRemaining(s.time)});
  const reserve=byId('winter-stock');
  reserve.hidden=s.season!=='winter';
  if(!reserve.hidden)txt(reserve,t('winterStock',{n:s.foodDays.toFixed(1)}));
}
function alertPips(raid) {
  const wrap=el('span',undefined,'alert-hp');
  const total=6;
  const filled=Math.max(0,Math.min(total,Math.round(raid.hp/Math.max(1,raid.maxHp)*total)));
  for(let i=0;i<total;i++) {
    const pip=el('i');
    if(i<filled)pip.dataset.on='true';
    wrap.append(pip);
  }
  // 눈금만으로는 남은 체력이 안 읽혀 함께 숫자로 적는다
  wrap.append(el('small',Math.max(0,Math.round(raid.hp))+'/'+Math.round(raid.maxHp),'alert-hp-num'));
  return wrap;
}
function fillAlerts(s) {
  const event=s.world.emergency;
  const bar=byId('emergency'), out=byId('outpost'), sector=actions.inSector();
  bar.hidden=!event||sector;
  out.hidden=!sector;
  byId('quest').hidden=sector||!s.quest||Boolean(event)||s.paper.open;
  byId('flash').hidden=!(s.flashUntil>s.time);
  const raid=s.world.raid;
  const hasGuard=raid&&nearestSoldiers(s).length>0;
  // 체력도 서명에 넣어 침입자 HP 변화가 경보 바 눈금에 즉시 반영되게
  const code=String(language())+JSON.stringify(event&&[event.kind,event.roomId,event.resolveAt,raid?.kind,raid?.hp,raid?.maxHp,hasGuard,s.genes.acid]);
  if (code!==alertSignature) {
    alertSignature=code;bar.replaceChildren();
    if (raid) {
      bar.append(el('b',t(raid.kind==='aphid'?'aphid':'centipedeRaid')),alertPips(raid),
        pair('raidRally',()=>act(rally(s)),'raid-rally'));
      if(!hasGuard)bar.append(button(t('raidSupportShort')+' · 10',()=>act(summon(s)),'raid-support'));
    } else if (event) {
      const room=s.world.rooms.find((r)=>r.id===event.roomId);
      bar.append(el('b',t(event.kind,{room:room?t(room.type):''})),
        button(t('water')+' '+(s.genes.acid>=3?0:8),()=>act(answerEmergency(s,'pay')),'emergency-pay'),
        pair('squad',()=>act(answerEmergency(s,'squad')),'emergency-squad'));
    }
  }
  const signature=JSON.stringify([language(),s.sector.stock,s.sector.trade,sector]);
  if (signature!==sectorSignature) {
    sectorSignature=signature;
    out.replaceChildren(el('b',good('resin')+' '+s.sector.stock.resin+' · '+good('hops')+' '+s.sector.stock.hops),
      button(t('trade')+' · '+t(s.sector.trade?'on':'off'),()=>{setTrade(s);actions.persist();},'trade-toggle'),
      pair('main',()=>open('sector'),'return-main'));
  }
}

  return { fillHud, fillAlerts, syncButtons, showSeason };
}
