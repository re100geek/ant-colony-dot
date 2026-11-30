import { createEventFeed, eventNotice, feedbackSettings, installPressedButtons } from './ui-feedback.js';
import { rally, summon, nearestSoldiers } from './raid.js';
import { createReel, researchPanel, achievementsPanel, trailPanel } from './ui-ecology.js';
import { seasonRemaining, showers, yearAt, dayAt } from './ecology.js';
import { DAY, GOODS, ROOMS, SURFACE, index, nightAt } from './config.js';
import { upgrade, upgradeCost, promote, nextTier } from './economy.js';
import { roomAt } from './world.js';
import { answerEmergency, startFestival } from './jobs.js';
import { placeRoom, blueprint, fillBlueprint } from './construction.js';
import { placeSector, setTrade } from './sector.js';
import { weatherAt } from './render.js';
import { RELICS, captureStamp, applyStamp, promoteAll, finishAll, moveRoom, demolish, remember,
  undoLast, placeSilo, removeSilo, siloTarget, completeQuest } from './expansion.js';
import { strings } from './locale.js';
import { ONBOARD_STEPS, onboardVisible } from './onboarding.js';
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
    const api={ s,t,good,name,content,choice,open,choose,act,close,actions,redo:refresh };
    content.replaceChildren();
    if(panel==='stats')statsSignature=statsKey(s);
    if(panel==='paper')paperSignature=paperKey(s);
    if(panel==='diplomacy')dipSignature=dipKey(s);
    if (plans[panel]) plans[panel](api,target);
    else if (panel==='room') showRoom(api,target);
    else if (panel==='build') showBuild(api);
    else if (panel==='menu') showMenu(api);
    else if (panel==='manage'||panel==='toolsMenu') showTab(api,panel);
    else if (panel==='timeline') reel.show(api);
    else if (panel==='album') showAlbum(api);
    else if (panel==='stamps') showStamps(api);
    else if (panel==='silo') showSilo(api,target);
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

  function showRoom(api,room) {
    const {s}=api;
    const controls=el('div',undefined,'actions');
    content.append(icon(room.type+'Mark',36,26,3));
    if (room.type!=='queen' && !blueprint(room)) {
      for (const key of ['normal','idle','overtime']) {
        const b=pair(key,()=>{room.mode=key;act(null,refresh);},'mode-'+key);
        b.dataset.selected=String((room.mode??'normal')===key);controls.append(b);
      }
      content.append(controls);
    }
    roomDetails(api,room);
    const commands=el('div',undefined,'actions');
    if (blueprint(room)) commands.append(pair('fill',()=>act(fillBlueprint(s,room),refresh),'fill'));
    else {
      commands.append(button(t('upgrade')+' · '+money(upgradeCost(room)),()=>act(upgrade(s,room),refresh),'upgrade'));
      if (nextTier(room)) commands.append(pair('promote',()=>act(promote(s,room),refresh),'promote'));
      if (room.type==='rest') commands.append(pair('festival',()=>act(startFestival(s)),'festival'));
      if (room.level>=2) commands.append(pair('relicSlot',()=>open('relics',{kind:'room',roomId:room.id}),'room-slot'));
      const relic=s.relics.find((r)=>r.equipped?.kind==='room' && r.equipped.roomId===room.id);
      if (relic) content.append(line(t('relics')+' · '+name(RELICS,relic.key)));
    }
    if (room.type!=='queen') {
      commands.append(pair('move',()=>choose({kind:'move',room}),'move'),
        pair('remove',()=>{demolish(s,room);act('removed',close);},'remove'));
    }
    content.append(commands);
  }
  function showBuild({s}) {
    if(!actions.inSector()) {
      const tools=el('div',undefined,'grid build-tools');
      tools.append(pair('stamps',()=>open('stamps'),'stamps'),pair('trail',()=>open('trail'),'trail'),
        pair('pave',()=>choose({kind:'pave'}),'pave'),pair('silo',()=>choose({kind:'silo'}),'silo'));
      tools.firstElementChild.querySelector('span').textContent=t('stamp');
      content.append(tools,line(t('trailCount',{n:s.world.trails.food,m:s.world.trails.guard})),
        pair('bulkFinish',()=>act('bulkFinished',refresh,finishAll(s)),'finish-all'));
    }
    const rooms=el('div',undefined,'grid');
    for (const [type,info] of Object.entries(ROOMS)) {
      if (Boolean(info.sector)!==actions.inSector() || type==='queen') continue;
      const item=button(t(type),()=>choose({kind:'place',type}),'build-'+type);
      item.disabled=s.era<info.era;
      item.append(el('small',' '+(item.disabled?t('era'+info.era):money(info.cost))));
      rooms.append(item);
    }
    content.append(rooms);

  }
  function showTab({s},tab) {
    const buttons=el('div',undefined,'grid');
    const choices=tab==='manage'?['stats','paper','diplomacy','expedition','post','album']:
      ['research','relics','timeline','achievements'];
    for(const key of choices) {
      const available=s.era>=2||!['expedition','diplomacy'].includes(key);
      const item=pair(key==='diplomacy'&&!available?'diplomacyLocked':key,()=>open(key),key);
      item.disabled=!available;buttons.append(item);
    }
    if(tab==='manage')buttons.append(pair('bulkPromote',()=>{
      const result=promoteAll(s);act(result.n||result.m?'bulkPromoted':'lowNeeds',null,result);
    },'promote-all'));
    content.append(buttons);
  }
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
  function showAlbum({s}) {
    const grid=el('div',undefined,'album');
    for (let i=0;i<6;i++) {
      const photo=s.snapshots.at(-(i+1));
      const b=button('',()=>{
        const room=s.world.rooms.find((r)=>r.id===photo.roomId);
        if (room) {actions.focus(room);open('room',room);}
      });
      b.disabled=!photo;
      if (photo) b.append(icon(photo.roomType+'Mark',32,24,3),
        el('span',t(photo.roomType)+' · '+t('level',{n:photo.level})),
        el('small',t('minutesAgo',{n:Math.floor((s.time-photo.time)/60)})));
      else b.textContent=t('empty');
      grid.append(b);
    }
    content.append(grid,pair('timeline',()=>open('timeline'),'timeline'));
  }
  function showStamps({s}) {
    content.append(pair('capture',()=>choose({kind:'capture'}),'capture'));
    for (const stamp of s.stamps) {
      const b=button((stamp.name?t(stamp.name):t('stampName',{n:stamp.id}))+' · '+stamp.w+'×'+stamp.h,
        ()=>choose({kind:'stamp',stamp}),'stamp-'+stamp.id);
      content.append(el('div',undefined,'block'));
      content.lastElementChild.append(b);
    }
  }
  function showSilo({s},module) {
    const room=siloTarget(s.world,module.tile);
    content.append(icon('silo',28,24,2),line(room?t('siloDetail',{room:t(room.type)}):t('siloSpace')),
      line(t(module.active?'on':'off')),pair('remove',()=>{removeSilo(s,module);act('removed',close);},'remove-silo'));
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

  function syncButtons() {
    const s=getState();
    const {paused,sound,speed}=s.settings;
    decorateButton(byId('pause'),paused?'uiPlay':'uiPause',t(paused?'resume':'pause'),true);byId('pause').setAttribute('aria-pressed',paused);
    decorateButton(byId('sound'),sound?'uiSound':'uiMute',t(sound?'soundOn':'soundOff'),true);byId('sound').setAttribute('aria-pressed',sound);
    decorateButton(byId('build'),'uiBuild',t(mode?'cancel':'build'));byId('build').classList.toggle('active',Boolean(mode));
    byId('undo').disabled=!s.undo.length||actions.inSector();
    for(const item of document.querySelectorAll('[data-speed]')) item.setAttribute('aria-pressed',Number(item.dataset.speed)===speed);
  }
  function fillHud(s) {
    const [a,b,c]=[1,2,3].map((tier)=>s.ants.filter((ant)=>ant.tier===tier).length);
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
      const extra=key==='paper'&&s.paper.open?' !':key==='expedition'&&s.expedition?.status==='travel'?
        ' '+Math.ceil(s.expedition.end-s.time):'';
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

  // 첫 3분 목표 배너: 단계 하나에 원탭 행동 하나만 둔다
  function fillGoal(s) {
    const node=byId('goal');
    const show=onboardVisible(s);
    node.hidden=!show;
    if(!show){goalSignature='';return;}
    const o=s.onboard;
    if(o.step===3&&panel==='stats')o.statsOpened=true;
    const celebrating=o.celebrateUntil>s.time&&o.step>0&&!o.done;
    const step=Math.min(ONBOARD_STEPS.length-1,celebrating?o.step-1:o.step);
    const signature=[language(),step,celebrating,o.step,mode?.kind??''].join(':');
    if(signature===goalSignature)return;
    goalSignature=signature;
    const key=ONBOARD_STEPS[step];
    const runs={0:()=>notify('onbDigHint'),1:()=>choose({kind:'place',type:'mushroom'}),
      2:()=>choose({kind:'place',type:'store'}),3:()=>open('stats')};
    const count=el('span',t('onbCount',{i:step+1,n:ONBOARD_STEPS.length}),'goal-step');
    const text=el('b',t(celebrating?'onbDone':key));
    const act=button(t(celebrating?'onbDone':key+'Act'),runs[step],'goal-'+key);
    act.disabled=Boolean(celebrating);    const close=button('',()=>{o.closed=true;actions.persist();node.hidden=true;},'goal-close');
    decorateButton(close,'uiClose',t('onbClose'),true);
    close.classList.add('goal-close');
    node.dataset.step=String(step);
    node.dataset.done=String(Boolean(celebrating));
    node.replaceChildren(count,text,act,close);
  }

  const paperKey=(s)=>[s.paper.issue,s.paper.open,s.paper.auto,s.paper.trust,s.era].join(':');
  // 외교 패널은 호감도·지분·대기 시간이 바뀌면 다시 그려 버튼 잠금이 낡지 않게 한다
  const dipKey=(s)=>JSON.stringify(s.diplomacy.neighbors.map((n)=>[n.favor,n.stake,n.state,
    Math.ceil(Math.max(0,(n.stake>=100?n.dealAt:n.cooldownAt)-s.time))]));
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
    fillHud(s);fillAlerts(s);fillGoal(s);syncButtons();showSeason(s);syncQuick();feed(s,t,actions.focusTile);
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
  return { notify,update,animate:reel.animate,onTile,translate,closePanels:close,place,open:(key)=>open(key,null,false,true),choose,selection:()=>mode,
    isBuilding:()=>Boolean(mode), autoPanel:(key)=>open(key,null,true) };
}
