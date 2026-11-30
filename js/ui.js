import { createEventFeed, eventNotice, feedbackSettings, installPressedButtons } from './ui-feedback.js';
import { rally, summon, nearestSoldiers } from './raid.js';
import { createReel, researchPanel, achievementsPanel, trailPanel } from './ui-ecology.js';
import { showers, yearAt } from './ecology.js';
import { GOODS, ROOMS, index } from './config.js';
import { upgradeCost } from './economy.js';
import { roomAt } from './world.js';
import { placeRoom, blueprint } from './construction.js';
import { placeSector } from './sector.js';
import { weatherAt } from './render.js';
import { RELICS, captureStamp, applyStamp, moveRoom, remember,
  undoLast, completeQuest } from './expansion.js';
import { strings } from './locale.js';
import { createHud } from './ui-hud.js';
import { createGoalBanner } from './ui-goal.js';
import { createOfflineCard } from './offline-card.js';
import { sheetRoom, sheetBuild, sheetTab, sheetAlbum, sheetStamps, sheetSilo } from './ui-sheets.js';
import { el, button, icon, diplomacyPanel, expeditionPanel, paperPanel, postPanel, relicPanel,
  decorateButton, roomDetails, roomTitle, statsPanel, shortagePanel } from './ui-panels.js';

const byId=(id)=>document.getElementById(id);
const txt=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const plans = { stats:statsPanel,paper:paperPanel,expedition:expeditionPanel,diplomacy:diplomacyPanel,
  post:postPanel,relics:relicPanel,shortage:shortagePanel,research:researchPanel,achievements:achievementsPanel,trail:trailPanel };

export function createUI(getState, actions) {
  const sheet=byId('sheet'),content=byId('sheet-content'),toast=byId('toast');
  const reel=createReel();
  const feed=createEventFeed(byId('event-feed'));
  const choice={destination:'moss',stance:'push'};
  let panel=null, target=null, mode=null, armed=0, expiry=0, nextStats=0, deferred=null;
  const panelStack=[];
  let leavingHistory=false, quick=null;
  const quickArt={paper:'quickPaper',post:'quickTrade',album:'quickCamera',stamps:'quickStamp',stats:'quickStats'};
  let alertSignature='',sectorSignature='',lastSheetGesture=0,statsSignature='',paperSignature='',goalSignature='',dipSignature='',nextDip=0;
  const language=()=>getState().settings.language==='ko'?0:1;
  const name=(table,key)=>table[key]?.[language()]??'';
  const good=(key)=>GOODS[key]?.[language()===0?'ko':'en']??'';
  const t=(key,data={})=>(strings[key]?.[language()]??key).replace(/\{(\w+)\}/g,(_,p)=>data[p]??'');
  const money=(price)=>Object.entries(price).filter(([,n])=>n>0).map(([key,n])=>
    (key==='drops'?t(key):good(key))+' '+n).join(' · ');
  const pair=(label,callback,key)=>button(t(label),callback,key);
  const line=(value)=>el('p',value,'block');

  const ERROR_KEYS=new Set(['needsSpace','occupied','disconnected','needsTunnel','chooseRoom','queenOnly',
    'materials','poor','locked','lowNeeds','noBrick','alreadyTravel','noTrust','festivalNeeds',
    'chooseDestination','needSoldiers','noEmergency']);
  function notify(key,data={},duration=2900) {
    const args={...data};
    if(ERROR_KEYS.has(key)) {
      toast.classList.remove('shake');
      void toast.offsetWidth;
      toast.classList.add('shake');
      setTimeout(()=>toast.classList.remove('shake'),420);
    }
    if (Object.hasOwn(ROOMS,args.room)) args.room=t(args.room);
    if (Object.hasOwn(GOODS,args.good)) args.good=good(args.good);
    if (Object.hasOwn(RELICS,args.relic)) args.relic=name(RELICS,args.relic);
    if(args.title)args.title=t(args.title);
    if(args.kind)args.kind=t(args.kind==='water'?'groundwater':args.kind);
    if(eventNotice(getState(),key,args,t))return;
    txt(toast,t(key,args));
    toast.hidden=false;expiry=performance.now()+duration;
  }
  function act(key,callback,data) {
    if (key) notify(key,data);
    if (['built','bulkFinished','siloBuilt'].includes(key))actions.emit('build');
    if (['upgraded','promoted','bulkPromoted'].includes(key))actions.emit('upgrade');
    if (['dealDone','absorbedNow','surplusSold'].includes(key))actions.emit('coin');
    // 버튼 핸들러의 예외가 버튼을 죽은 채로 두지 않게 감싼다
    try { callback?.(); } catch (error) { actions.report?.('action', error); }
    try { actions.persist(); } catch (error) { actions.report?.('save', error); }
  }
  function armHistory() {
    if(!leavingHistory&&!history.state?.colonyPanel)history.pushState({colonyPanel:true},'');
  }
  function close(fromBrowser=false) {
    panel=null;target=null;quick=null;panelStack.length=0;sheet.hidden=true;armed=0;
    byId('menu').setAttribute('aria-expanded','false');
    for(const id of ['build','manage','tools-menu'])byId(id).setAttribute('aria-expanded','false');
    syncQuick();
    if(!fromBrowser&&history.state?.colonyPanel&&!leavingHistory) {
      leavingHistory=true;
      history.back();
    }
  }
  function panelBack(fromBrowser=false) {
    const parent=panelStack.pop();
    if(!parent){close(fromBrowser);return;}
    quick=parent.quick;
    show(parent.panel,parent.item);
    if(fromBrowser)armHistory();
  }
  function changedHistory() {
    if(leavingHistory) {
      leavingHistory=false;
      if(panel)armHistory();
      return;
    }
    if(panel)panelBack(true);
  }
  function choose(selection) {
    close();
    mode=selection;
    if (selection) notify(selection.type?'placement':'tip',{room:selection.type});
    syncButtons();
  }
  function refresh() {
    if (!panel) return;
    const scroll=sheet.scrollTop;
    const s=getState();
    const api={ s,t,good,name,content,choice,open,choose,act,close,actions,redo:refresh,
      money,line,pair,button,icon,notify };
    content.replaceChildren();
    if(panel==='stats')statsSignature=statsKey(s);
    if(panel==='paper')paperSignature=paperKey(s);
    if(panel==='diplomacy')dipSignature=dipKey(s);
    if (plans[panel]) plans[panel](api,target);
    else if (panel==='room') sheetRoom(api,target);
    else if (panel==='build') sheetBuild(api);
    else if (panel==='menu') showMenu(api);
    else if (panel==='manage'||panel==='toolsMenu') sheetTab(api,panel);
    else if (panel==='timeline') reel.show(api);
    else if (panel==='album') sheetAlbum(api);
    else if (panel==='stamps') sheetStamps(api);
    else if (panel==='silo') sheetSilo(api,target);
    txt(byId('sheet-title'),panel==='room'?roomTitle(api,target):t(panel==='paper'?'paperTitle':panel==='stamps'?'stamp':panel));
    sheet.scrollTop=scroll;
  }
  function open(key,item,automatic=false,root=false) {
    if (key==='sector') {
      if (getState().era<2) return notify('locked');
      close();mode=null;actions.sector();return;
    }
    if (automatic && getState().world.emergency) {deferred=key;return;}
    if (['expedition','diplomacy'].includes(key)&&getState().era<2) return notify('locked');
    if (key==='silo'&&!item) return;
    if (key==='room'&&!item) return;
    if (key==='shortage'&&!item) item='drops';
    if (!plans[key]&&!['room','build','menu','manage','toolsMenu','timeline','album','stamps','silo'].includes(key)) return;
    if(root||automatic){panelStack.length=0;quick=null;}
    else if(panel&&panel!==key)panelStack.push({panel,item:target,quick});
    show(key,item,!automatic);
    armHistory();
  }
  function show(key,item,read=true) {
    mode=null;panel=key;target=item;armed=0;
    if(read) {
      if(key!=='paper'||!getState().paper.open)delete getState().fx.badges[key];
    }
    sheet.hidden=false;sheet.dataset.kind=key;sheet.scrollTop=0;lastSheetGesture=performance.now();
    byId('menu').setAttribute('aria-expanded',String(key==='menu'));
    for(const [id,value] of [['build','build'],['manage','manage'],['tools-menu','toolsMenu']])
      byId(id).setAttribute('aria-expanded',String(key===value));
    refresh();syncButtons();syncQuick();
  }
  function syncQuick() {
    for(const item of document.querySelectorAll('[data-quick]')) {
      const key=item.dataset.quick;
      decorateButton(item,quickArt[key],t(key==='stamps'?'stamp':key),true,false);
      item.setAttribute('aria-pressed',String(quick===key));
      item.dataset.unread=String(Boolean(getState().settings.events&&(getState().fx.badges[key]||(key==='paper'&&getState().paper.open))));
    }
  }
  function quickOpen(key) {
    if(quick===key){close();return;}
    quick=key;panelStack.length=0;show(key);armHistory();
  }

  // 메뉴는 되돌리기 어려운 '새 게임' 확인 상태(armed)를 쓰므로 ui.js에 둔다
  function showMenu({s}) {
    content.append(line(t('help')));
    const buttons=el('div',undefined,'grid');
    buttons.append(pair('save',()=>notify(actions.persist()?'saved':'saveUnavailable'),'save'),
      pair('language',()=>{s.settings.language=s.settings.language==='ko'?'en':'ko'; translate();act(null,refresh);},'language'));
    const reset=pair('reset',()=>{
      if (armed>performance.now()) {close();mode=null;actions.reset();return;}
      armed=performance.now()+3000;decorateButton(reset,'uiAction',t('resetAgain'));notify('resetPrompt');
    },'reset');
    buttons.append(reset,...feedbackSettings(s,t,actions.persist,refresh));
    content.append(buttons,line(t('shortcuts')));
    const links=el('div',undefined,'grid');
    for(const key of ['stats','paper','diplomacy','relics','album','stamps','post','research','timeline','achievements']) {
      const item=pair(key==='stamps'?'stamp':key,()=>open(key),key);
      item.disabled=key==='diplomacy'&&s.era<2;links.append(item);
    }
    content.append(links);
  }

  function place(type,x,y,debug=false) {
    const s=getState();
    const result=ROOMS[type]?.sector ? placeSector(s,type,x,y) : placeRoom(s,type,index(x,y));
    if (result.room&&!ROOMS[type].sector) remember(s,'place',{room:result.room});
    if (result.room&&!debug) {
      act(blueprint(result.room)?'blueprintPlaced':'built',null,{room:type});
      mode=null;syncButtons();
      if (!ROOMS[type].sector) open('room',result.room);
    }
    return result;
  }
  function onTile(tile,x,y) {
    const s=getState();
    if (mode?.kind==='place') return place(mode.type,x,y).error??true;
    if (actions.inSector()) return true;
    if (mode?.kind==='move') {
      const result=moveRoom(s,mode.room,tile);
      if (result!=='roomMoved') return result;
      const room=mode.room;act(result,()=>open('room',room));return true;
    }
    if (mode?.kind==='capture') {act(captureStamp(s,tile),()=>{mode=null;open('stamps');});return true;}
    if (mode?.kind==='stamp') {
      const n=applyStamp(s,mode.stamp,tile);
      act(n.m?'stampPartial':'stampPlaced',()=>{mode=null;syncButtons();},n);return true;
    }
    if (mode?.kind==='silo') {
      const result=placeSilo(s,tile);
      if (result!=='siloBuilt') return result;
      act(result,()=>{mode=null;open('silo',s.world.modules.at(-1));});return true;
    }
    const module=s.world.modules.find((m)=>m.tile===tile);
    if (module) {open('silo',module);return true;}
    const room=roomAt(s.world,tile);
    if (!room) return false;
    completeQuest(s,room,notify,actions.emit);
    open('room',room);return true;
  }


  const paperKey=(s)=>[s.paper.issue,s.paper.open,s.paper.auto,s.paper.trust,s.era].join(':');
  // 외교 패널은 호감도·지분·대기 시간이 바뀌면 다시 그려 버튼 잠금이 낡지 않게 한다
  const dipKey=(s)=>JSON.stringify(s.diplomacy.neighbors.map((n)=>[n.favor,n.stake,n.state,
    Math.ceil(Math.max(0,(n.stake>=100?n.dealAt:n.cooldownAt)-s.time))]));
  const hud=createHud({ t,good,getState,actions,open,choose,notify,decorateButton,icon,el,button,pair,
    language,mode:()=>mode,panel:()=>panel });
  const { fillHud, fillAlerts, syncButtons, showSeason }=hud;
  const goal=createGoalBanner({ t,getState,actions,open,choose,notify,decorateButton,button,el,language,
    mode:()=>mode,panel:()=>panel,blocked:()=>card.visible() });
  // 재접속 카드가 떠 있으면 신문 같은 자동 패널은 카드를 닫은 뒤에 연다
  let deferredAuto=null;
  const card=createOfflineCard({ t,good,getState,persist:()=>actions.persist(),cue:actions.emit,
    // 카드를 닫은 직후에 다른 시트가 툭 튀어나오지 않게 잠깐 뒤에 연다
    onHide:()=>{const key=deferredAuto;deferredAuto=null;
      if(key)setTimeout(()=>{if(!panel&&!mode)open(key,null,true);},1200);} });
  function statsKey(s) {
    return JSON.stringify([yearAt(s.time),s.stats,s.stock,s.world.pavedCount,s.paper.buff,s.post.rate]);
  }
  function update(now,observing) {
    const s=getState();
    if (now>=expiry) toast.hidden=true;
    const reset=content.querySelector('[data-action="reset"]');
    if (reset&&armed&&now>=armed) {armed=0;decorateButton(reset,'uiAction',t('reset'));}
    if (!s.world.emergency&&deferred) {const key=deferred;deferred=null;if(key!=='paper'||s.paper.open)open(key);}
    document.querySelector('.shell').classList.toggle('observing',observing&&!panel&&!mode);
    fillHud(s);fillAlerts(s);goal.fill(s);syncButtons();showSeason(s);syncQuick();feed(s,t,actions.focusTile);
    txt(byId('weather'),t(showers(s.time)?'rain':weatherAt(s.world.seed,s.time)==='clouds'?'clouds':'clear'));
    byId('clock').hidden=true;
    const trip=byId('trip-count');
    if (trip&&s.expedition?.status==='travel') txt(trip,t('travelTime',{n:Math.ceil(s.expedition.end-s.time)}));
    if(panel==='paper'&&paperSignature!==paperKey(s))refresh();
    if (panel==='stats' && now>=nextStats && now-lastSheetGesture>550 && !sheet.matches(':active')) {if(statsSignature!==statsKey(s))refresh();nextStats=now+500;}
    if (panel==='diplomacy' && now>=nextDip && now-lastSheetGesture>550 && !sheet.matches(':active')) {if(dipSignature!==dipKey(s))refresh();nextDip=now+500;}
  }
  function translate() {
    document.documentElement.lang=getState().settings.language;
    const arts={menu:'uiMenu',home:'uiSector',quest:'uiAward','close-sheet':'uiClose',
      undo:'uiUndo',build:'uiBuild',manage:'uiManage','tools-menu':'uiTools'};
    for(const node of document.querySelectorAll('[data-text]')) {
      decorateButton(node,arts[node.id]??'uiAction',t(node.dataset.text),['close-sheet','undo','home'].includes(node.id));
    }
    syncButtons();syncQuick();
  }
  function bind() {
    byId('brand-ant').getContext('2d').drawImage(icon('worker0',28,24),0,0);
    byId('menu').onclick=()=>panel==='menu'?close():open('menu',null,false,true);
    byId('build').onclick=()=>mode?choose(null):panel==='build'?close():open('build',null,false,true);
    byId('manage').onclick=()=>panel==='manage'?close():open('manage',null,false,true);
    byId('tools-menu').onclick=()=>panel==='toolsMenu'?close():open('toolsMenu',null,false,true);
    sheet.addEventListener('pointerdown',()=>{lastSheetGesture=performance.now();},true);
    sheet.addEventListener('wheel',()=>{lastSheetGesture=performance.now();},{passive:true});
    byId('close-sheet').onclick=()=>panelBack();
    window.addEventListener('popstate',changedHistory);
    for(const item of document.querySelectorAll('[data-quick]'))item.onclick=()=>quickOpen(item.dataset.quick);
    byId('home').onclick=actions.home;
    byId('undo').onclick=()=>act(undoLast(getState()),close);
    byId('pause').onclick=()=>{const st=getState().settings;st.paused=!st.paused;syncButtons();actions.persist();};
    byId('sound').onclick=actions.sound;
    byId('net').onclick=()=>{if(getState().stats.net<0)open('shortage','drops');};
    for(const group of ['materials','inhabitants']) {
      const node=byId(group);
      const pick=(event)=>{const chip=event.target.closest('.hud-resource');const key=chip?.dataset.good;if(key)open('shortage',key);};
      node.addEventListener('click',pick);
      node.addEventListener('keydown',(event)=>{if(event.key==='Enter'||event.key===' ')pick(event);});
    }
    // 메뉴·탭에서 연 하위 패널은 닫으면 상위 패널로 돌아간다(스택)
    for(const item of document.querySelectorAll('[data-panel]')) item.onclick=()=>open(item.dataset.panel);
    for(const item of document.querySelectorAll('[data-speed]')) item.onclick=()=>{
      getState().settings.speed=Number(item.dataset.speed);syncButtons();actions.persist();
    };
    byId('quest').onclick=()=>{
      const s=getState();
      const room=s.world.rooms.find((r)=>r.id===s.quest?.target);
      if (room) notify(s.quest.kind==='find'?'questFind':'questPhoto',{room:room.type});
    };
  }
  bind();installPressedButtons();translate();syncQuick();
  return { notify,update,animate:(now)=>{reel.animate(now);card.animate(now);},onTile,translate,closePanels:close,place,
    open:(key)=>open(key,null,false,true),choose,selection:()=>mode,
    isBuilding:()=>Boolean(mode), offline:(reward)=>card.show(reward),
    autoPanel:(key)=>{if(card.visible()){deferredAuto=key;return;}open(key,null,true);} };
}
