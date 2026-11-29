import { DAY, GOODS, ROOMS, SURFACE, index } from './config.js';
import { upgrade, upgradeCost, promote, nextTier } from './economy.js';
import { roomAt } from './world.js';
import { answerEmergency, startFestival } from './jobs.js';
import { placeRoom, blueprint, fillBlueprint } from './construction.js';
import { placeSector, setTrade } from './sector.js';
import { weatherAt } from './render.js';
import { RELICS, captureStamp, applyStamp, promoteAll, finishAll, moveRoom, demolish, remember,
  undoLast, placeSilo, removeSilo, siloTarget, completeQuest } from './expansion.js';
import { strings } from './locale.js';
import { el, button, icon, diplomacyPanel, expeditionPanel, paperPanel, postPanel, relicPanel,
  roomDetails, roomTitle, statsPanel, shortagePanel } from './ui-panels.js';

const byId=(id)=>document.getElementById(id);
const txt=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const plans = { stats:statsPanel,paper:paperPanel,expedition:expeditionPanel,diplomacy:diplomacyPanel,
  post:postPanel,relics:relicPanel,shortage:shortagePanel };

export function createUI(getState, actions) {
  const sheet=byId('sheet'),content=byId('sheet-content'),toast=byId('toast');
  const choice={destination:'moss',stance:'push'};
  let panel=null, target=null, mode=null, armed=0, expiry=0, nextStats=0, deferred=null;
  let alertSignature='',sectorSignature='';
  const language=()=>getState().settings.language==='ko'?0:1;
  const name=(table,key)=>table[key]?.[language()]??'';
  const good=(key)=>GOODS[key]?.[language()===0?'ko':'en']??'';
  const t=(key,data={})=>(strings[key]?.[language()]??key).replace(/\{(\w+)\}/g,(_,p)=>data[p]??'');
  const money=(price)=>Object.entries(price).filter(([,n])=>n>0).map(([key,n])=>
    (key==='drops'?t(key):good(key))+' '+n).join(' · ');
  const pair=(label,callback,key)=>button(t(label),callback,key);
  const line=(value)=>el('p',value,'block');

  function notify(key,data={},duration=2900) {
    const args={...data};
    if (Object.hasOwn(ROOMS,args.room)) args.room=t(args.room);
    if (Object.hasOwn(GOODS,args.good)) args.good=good(args.good);
    if (Object.hasOwn(RELICS,args.relic)) args.relic=name(RELICS,args.relic);
    txt(toast,t(key,args));
    toast.hidden=false;expiry=performance.now()+duration;
  }
  function act(key,callback,data) {
    if (key) notify(key,data);
    callback?.();
    actions.persist();
  }
  function close() {
    panel=null;target=null;sheet.hidden=true;armed=0;
    byId('menu').setAttribute('aria-expanded','false');
    byId('build').setAttribute('aria-expanded','false');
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
    if (plans[panel]) plans[panel](api,target);
    else if (panel==='room') showRoom(api,target);
    else if (panel==='build') showBuild(api);
    else if (panel==='menu') showMenu(api);
    else if (panel==='album') showAlbum(api);
    else if (panel==='stamps') showStamps(api);
    else if (panel==='silo') showSilo(api,target);
    txt(byId('sheet-title'),panel==='room'?roomTitle(api,target):t(panel==='paper'?'paperTitle':panel==='stamps'?'stamp':panel));
    sheet.scrollTop=scroll;
  }
  function open(key,item,automatic=false) {
    if (key==='sector') {
      if (getState().era<2) return notify('locked');
      close();mode=null;actions.sector();return;
    }
    if (automatic && getState().world.emergency) {deferred=key;return;}
    if (['expedition','diplomacy'].includes(key)&&getState().era<2) return notify('locked');
    if (!plans[key]&&!['room','build','menu','album','stamps','silo'].includes(key)) return;
    mode=null;panel=key;target=item;armed=0;
    sheet.hidden=false;sheet.dataset.kind=key;sheet.scrollTop=0;
    byId('menu').setAttribute('aria-expanded',String(key==='menu'));
    byId('build').setAttribute('aria-expanded',String(key==='build'));
    refresh();syncButtons();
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
    if (!actions.inSector()) content.append(pair('bulkFinish',()=>act('bulkFinished',refresh,finishAll(s)),'finish-all'));
    const rooms=el('div',undefined,'grid');
    for (const [type,info] of Object.entries(ROOMS)) {
      if (Boolean(info.sector)!==actions.inSector() || type==='queen') continue;
      const item=button(t(type),()=>choose({kind:'place',type}),'build-'+type);
      item.disabled=s.era<info.era;
      item.append(el('small',' '+(item.disabled?t('era'+info.era):money(info.cost))));
      rooms.append(item);
    }
    content.append(rooms);
    if (!actions.inSector()) content.append(pair('pave',()=>choose({kind:'pave'}),'pave'),pair('silo',()=>choose({kind:'silo'}),'silo'));
  }
  function showMenu({s}) {
    content.append(line(t('help')));
    const buttons=el('div',undefined,'grid');
    for (const key of ['stats','paper','expedition','sector','diplomacy','relics','album','stamps','post']) {
      const available=s.era>=2||!['expedition','sector','diplomacy'].includes(key);
      const label=key==='stamps'?'stamp':key==='diplomacy'&&!available?'diplomacyLocked':key;
      const b=pair(label,()=>open(key),key);b.disabled=!available;buttons.append(b);
    }
    buttons.append(pair('bulkPromote',()=>{
      const result=promoteAll(s);act(result.n||result.m?'bulkPromoted':'lowNeeds',null,result);
    },'promote-all'),pair('save',()=>notify(actions.persist()?'saved':'saveUnavailable'),'save'),
    pair('language',()=>{s.settings.language=s.settings.language==='ko'?'en':'ko'; translate();act(null,refresh);},'language'));
    const reset=pair('reset',()=>{
      if (armed>performance.now()) {close();mode=null;actions.reset();return;}
      armed=performance.now()+3000;txt(reset,t('resetAgain'));notify('resetPrompt');
    },'reset');
    buttons.append(reset);
    content.append(buttons);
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
    content.append(grid);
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
    txt(byId('pause'),t(paused?'resume':'pause'));byId('pause').setAttribute('aria-pressed',paused);
    txt(byId('sound'),t(sound?'soundOn':'soundOff'));byId('sound').setAttribute('aria-pressed',sound);
    txt(byId('build'),t(mode?'cancel':'build'));byId('build').classList.toggle('active',Boolean(mode));
    byId('undo').disabled=!s.undo.length||actions.inSector();
    for(const item of document.querySelectorAll('[data-speed]')) item.setAttribute('aria-pressed',Number(item.dataset.speed)===speed);
  }
  function fillHud(s) {
    const [a,b,c]=[1,2,3].map((tier)=>s.ants.filter((ant)=>ant.tier===tier).length);
    txt(byId('era'),t('era'+s.era));byId('era').dataset.era=s.era;
    const net=s.stats.net;
    txt(byId('net'),t('drops')+' '+Math.floor(s.drops)+' '+(net>=0?'+':'−')+Math.abs(net).toFixed(1)+t('perMinute'));
    byId('net').dataset.sign=net>=0?'positive':'negative';
    const compact=innerWidth<540;
    const timber=compact?t('hudTimber'):good('timber');
    const brick=compact?t('hudBrick'):good('brick');
    txt(byId('materials'),timber+' '+s.stock.timber+' · '+brick+' '+s.stock.brick);
    const seed=compact?t('hudSeed'):good('seed'),bread=compact?t('hudBread'):good('bread');
    const ants=t('ants')+' '+s.ants.length+'('+[a,b,c].join('·')+')';
    const eggs=s.young.filter((y)=>y.age<60).length;
    const resources=seed+s.stock.seed+' '+bread+s.stock.bread;
    txt(byId('inhabitants'),ants+' · '+resources+(compact?'':' · '+t('eggs')+' '+eggs));
    byId('inhabitants').title=good('seed')+' '+s.stock.seed+' · '+good('bread')+' '+s.stock.bread+' · '+t('eggs')+' '+eggs;
    for (const node of document.querySelectorAll('[data-panel]')) {
      const key=node.dataset.panel;
      node.disabled=['expedition','sector'].includes(key)&&s.era<2;
      node.dataset.new=String(key==='paper'&&s.paper.open);
      const extra=key==='paper'&&s.paper.open?' !':key==='expedition'&&s.expedition?.status==='travel'?
        ' '+Math.ceil(s.expedition.end-s.time):'';
      txt(node,t(key)+extra);
    }
  }
  function fillAlerts(s) {
    const event=s.world.emergency;
    const bar=byId('emergency'), out=byId('outpost'), sector=actions.inSector();
    bar.hidden=!event||sector;
    out.hidden=!sector;
    byId('quest').hidden=sector||!s.quest||Boolean(event)||s.paper.open;
    byId('flash').hidden=!(s.flashUntil>s.time);
    const code=String(language())+JSON.stringify(event&&[event.kind,event.roomId,event.resolveAt]);
    if (code!==alertSignature) {
      alertSignature=code;bar.replaceChildren();
      if (event) {
        const room=s.world.rooms.find((r)=>r.id===event.roomId);
        bar.append(el('b',t(event.kind,{room:room?t(room.type):''})),
          button(t(event.kind==='mold'?'water':'mobilize')+' '+(event.kind==='mold'?8:10),
            ()=>act(answerEmergency(s,'pay')),'emergency-pay'));
        if (event.kind==='mold') bar.append(pair('squad',()=>act(answerEmergency(s,'squad')),'emergency-squad'));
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

  function update(now,observing) {
    const s=getState();
    if (now>=expiry) toast.hidden=true;
    const reset=content.querySelector('[data-action="reset"]');
    if (reset&&armed&&now>=armed) {armed=0;txt(reset,t('reset'));}
    if (!s.world.emergency&&deferred) {const key=deferred;deferred=null;open(key);}
    document.querySelector('.shell').classList.toggle('observing',observing&&!panel&&!mode);
    fillHud(s);fillAlerts(s);syncButtons();
    txt(byId('weather'),t(weatherAt(s.world.seed,s.time)));
    txt(byId('clock'),String((6+Math.floor(s.time%DAY/DAY*24))%24).padStart(2,'0')+':00');
    const trip=byId('trip-count');
    if (trip&&s.expedition?.status==='travel') txt(trip,t('travelTime',{n:Math.ceil(s.expedition.end-s.time)}));
    if (panel==='stats' && now>=nextStats && !sheet.matches(':active')) {refresh();nextStats=now+500;}
  }
  function translate() {
    document.documentElement.lang=getState().settings.language;
    for(const node of document.querySelectorAll('[data-text]')) txt(node,t(node.dataset.text));
    syncButtons();
  }
  function bind() {
    byId('brand-ant').getContext('2d').drawImage(icon('worker0',28,24),0,0);
    byId('menu').onclick=()=>panel==='menu'?close():open('menu');
    byId('build').onclick=()=>mode?choose(null):panel==='build'?close():open('build');
    byId('close-sheet').onclick=close;
    byId('home').onclick=actions.home;
    byId('undo').onclick=()=>act(undoLast(getState()),close);
    byId('pause').onclick=()=>{const st=getState().settings;st.paused=!st.paused;syncButtons();actions.persist();};
    byId('sound').onclick=actions.sound;
    byId('net').onclick=()=>{if(getState().stats.net<0)open('shortage','drops');};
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
  bind();translate();
  return { notify,update,onTile,translate,closePanels:close,place,open,choose,selection:()=>mode,
    isBuilding:()=>Boolean(mode), autoPanel:(key)=>open(key,null,true) };
}
