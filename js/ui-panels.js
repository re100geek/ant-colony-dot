import { yearAt } from './ecology.js';
import { GOODS, ROOMS, TIERS, clamp } from './config.js';
import { satisfaction, operation, upgradeCost, nextTier } from './economy.js';
import { RELICS, NEIGHBORS, synergy, dipAction, equipRelic, siloTarget } from './expansion.js';
import { DESTINATIONS, STANCES, paperPrice, publishPaper, startExpedition } from './jobs.js';
import { missing, blueprint } from './construction.js';
import { drawSprite, sprite } from './sprites.js';

export function el(tag, value, css) {
  const node=document.createElement(tag);
  if (value!==undefined) node.textContent=value;
  if (css) node.className=css;
  return node;
}
export function icon(key,w=20,h=16,scale=2,dark=false,outline=false) {
  const c=el('canvas'); c.width=w;c.height=h;c.setAttribute('aria-hidden','true');
  const ctx=c.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  const img=sprite(key,false,dark);
  const x=Math.round((w-img.width*scale)/2),y=Math.round((h-img.height*scale)/2);
  if(outline) {
    // 1px 먹선을 두르면 작은 도트도 버튼 배경에서 실루엣이 또렷해진다
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]])
      drawSprite(ctx,key,x+dx,y+dy,false,scale,true);
  }
  drawSprite(ctx,key,x,y,false,scale,dark);
  return c;
}
const buttonIcons={stats:'uiStats',paper:'uiPaper',expedition:'uiExped',sector:'uiSector',post:'uiTrade',
  stamps:'uiBuild',relics:'uiAward',album:'uiPaper',research:'uiResearch',timeline:'uiTimeline',achievements:'uiAward',
  trail:'uiTrail','reel-play':'uiPlay',close:'uiClose'};
export function decorateButton(node,art,text,compact=false,dark=false) {
  const size=compact?26:20;
  if(!node.querySelector('.button-label')) {
    const label=el('span',undefined,'button-label');
    node.replaceChildren(icon(art,size,size,compact?3:2,dark,compact),label);
    node.dataset.art=art;
  } else if(node.dataset.art!==art) {
    node.firstElementChild.replaceWith(icon(art,size,size,compact?3:2,dark,compact));
    node.dataset.art=art;
  }
  const label=node.querySelector('.button-label');
  if(label.textContent!==text)label.textContent=text;
  node.setAttribute('aria-label',text);
  if(compact)node.classList.add('icon-only');
  return node;
}
export function button(text, callback, key) {
  const type=key?.startsWith('build-')?key.slice(6):null;
  const art=Object.hasOwn(ROOMS,type)?type+'Mark':buttonIcons[key]??'uiAction';
  const node=decorateButton(el('button'),art,text);
  if (key) node.dataset.action=key;
  node.addEventListener('click',callback);
  return node;
}
export function inputs(recipe) { return Object.keys(recipe?.input ?? {}); }
export function producers(state,key) {
  return Object.entries(ROOMS).filter(([,r])=>r.recipe?.output[key]).sort(([,a],[,b])=>
    (a.era<=state.era ? 0 : 10000)+(a.cost.drops??0)-(b.era<=state.era ? 0 : 10000)-(b.cost.drops??0));
}
const fmt=(n)=>n.toFixed(1);
const signed=(n)=>(n>=0?'+':'−')+fmt(Math.abs(n));
const countRates=(recipe,part)=>Object.entries(recipe[part]).map(([key,n])=>[key,n*60/recipe.seconds]);
const block=(value)=>el('p',value,'block');
const bundle=(css='actions')=>el('div',undefined,css);
const fillProgress=(value,max,cls)=>{const p=el('progress',undefined,cls);p.max=max;p.value=value;return p;};

function statRow(api,key) {
  const {s,t,good,open}=api;
  const p=s.stats.production[key],c=s.stats.consumption[key];
  const row=el('div',undefined,'stat-row block');
  row.dataset.good=key;row.dataset.short=String(c>p+0.001);
  const name=c>p+0.001?button(good(key),()=>open('shortage',key),'shortage-'+key):el('span',good(key));
  const bars=bundle('bars');
  bars.append(fillProgress(p,Math.max(p,c,1)),fillProgress(c,Math.max(p,c,1),'use'));
  if(c>p+0.001)name.append(el('small',' !','warn'));
  row.append(icon(key,18,18,3,false,true),name,el('span',s.stock[key]),bars,el('small','+'+fmt(p)+' / −'+fmt(c),c>p+0.001?'warn':''));
  const recipe=producers(s,key).find(([,r])=>inputs(r.recipe).length);
  if (recipe) {
    const [type,info]=recipe;
    const n=s.world.rooms.filter((r)=>r.type===type&&!blueprint(r)).length;
    row.append(el('small',inputs(info.recipe).map(good).join(' + ')+' → '+good(key)+' ('+t(type)+' '+n+')','chain-line'));
  }
  return row;
}

export function statsPanel(api) {
  const {s,t,good,content}=api;
  const stats=s.stats;
  const active=s.world.modules.filter((m)=>m.active).length;
  const rooms=s.world.rooms;
  const synergies=rooms.filter((r)=>!blueprint(r)).map((r)=>synergy(s.world,r).speed);
  const percent=Math.round(100*synergies.reduce((a,b)=>a+b,0)/Math.max(1,synergies.length));
  content.append(block(t('yearLabel',{n:yearAt(s.time)})+' · '+t('drops')+' '+signed(stats.net)+t('perMinute')+' · '+t('tax')+' +'+fmt(stats.tax)+' · '+
    t('upkeep')+' −'+fmt(stats.upkeep)+' · '+t('paved',{n:s.world.pavedCount})),
    block(t('siloSummary',{n:s.world.modules.length,m:active*100})+' · '+t('synergy')+' +'+percent+'%'),
    block(t('modeSummary',{n:rooms.filter((r)=>r.mode==='idle').length,m:rooms.filter((r)=>r.mode==='overtime').length})));
  if (s.paper.buff==='edited') content.append(block(t('paperEdited')));
  if (s.post.enabled) content.append(block(t('tradeIncome',{n:fmt(s.post.rate)})));
  const short=Object.keys(GOODS).flatMap((key)=>{
    const recipe=producers(s,key)[0]?.[1].recipe;
    const deficit=stats.consumption[key]-stats.production[key];
    return recipe && deficit>0.001 ? [good(key)+' +'+Math.ceil(deficit/(recipe.output[key]*60/recipe.seconds))] : [];
  });
  content.append(block(short.length?t('needProducer')+' · '+short.join(', '):t('balanced')));
  for (const key of Object.keys(GOODS)) content.append(statRow(api,key));
  content.append(block(stats.idle.length?t('idleRooms',{room:[...new Set(stats.idle)].map((r)=>t(r)).join(', ')}):t('noIdle')));
}

export function shortagePanel(api,key) {
  const {s,t,good,content,choose,actions,close,open}=api;
  const goRoom=(room)=>{close();actions.focus(room);open('room',room);};
  if (key==='drops') {
    // 유지비가 큰 방부터 보여 주어 휴업 대상을 바로 찾게 한다
    content.append(block(t('reduceUpkeep')));
    const heavy=[...s.world.rooms].filter((r)=>r.type!=='queen'&&r.mode!=='idle'&&ROOMS[r.type].upkeep>0)
      .sort((a,b)=>ROOMS[b.type].upkeep*(b.mode==='overtime'?1.2:1)-ROOMS[a.type].upkeep*(a.mode==='overtime'?1.2:1)).slice(0,3);
    if(!heavy.length) content.append(block(t('noIdle')));
    for(const room of heavy) {
      const b=button(t(room.type)+' · '+t('upkeep')+' '+fmt(ROOMS[room.type].upkeep*(room.mode==='overtime'?1.2:1))+t('perMinute'),
        ()=>goRoom(room),'upkeep-'+room.id);
      content.append(b);
    }
    return;
  }
  const deficit=s.stats.consumption[key]-s.stats.production[key];
  content.append(block(good(key)+' · '+(deficit>0.001?t('production')+' '+signed(-deficit)+t('perMinute'):t('enoughGood'))));
  const makers=s.world.rooms.filter((r)=>!blueprint(r)&&r.type!=='queen'&&ROOMS[r.type].recipe?.output[key])
    .sort((a,b)=>actions.distance(a)-actions.distance(b)).slice(0,2);
  for(const room of makers) {
    const b=button(t('findProducer')+' · '+t(room.type)+' '+t('level',{n:room.level}),()=>goRoom(room),'find-'+room.id);
    content.append(b);
  }
  const kind=producers(s,key)[0]?.[0];
  const build=button(t('buildProducer')+(kind?' · '+t(kind):''),()=>choose({kind:'place',type:kind}),'build-producer');
  build.disabled=!kind;
  content.append(build);
}

function effectText(t, effects) {
  return Object.entries(effects).map(([key,n])=>t(key)+' +'+Math.round(n*100)+'%').join(' · ');
}
export function relicPanel(api,target) {
  const {s,t,content,name,redo,act}=api;
  if (!s.relics.length) content.append(block(t('noRelics')));
  if (s.pendingRelic) content.append(block(t('relicFound',{relic:name(RELICS,s.pendingRelic.key)})));
  for (const r of s.relics) {
    const item=bundle('block');
    const matches=r.equipped?.kind===target?.kind && r.equipped?.roomId===target?.roomId && Boolean(r.equipped);
    item.append(el('h3',name(RELICS,r.key)),el('p',effectText(t,RELICS[r.key][2])));
    if (target && (target.kind!=='expedition'||r.key==='compass')) {
      item.append(button(t(matches?'unequip':r.equipped?'relicBusy':'equip'),()=>act(equipRelic(s,r,target),redo),'relic-'+r.key));
    } else if (r.equipped) item.append(el('p',t('relicBusy')));
    if (s.pendingRelic) item.append(button(t('replaceRelic'),()=>{
      s.relics[s.relics.indexOf(r)]=s.pendingRelic;s.pendingRelic=null;redo();
    }));
    content.append(item);
  }
}
export function diplomacyPanel(api) {
  const {s,t,content,name,act,redo}=api;
  for (const n of s.diplomacy.neighbors) {
    const item=bundle('block');item.dataset.neighbor=n.key;
    const label=name(NEIGHBORS,n.key);
    item.append(el('h3',label+' · '+t(n.state)),el('p',t('favor')+' '+n.favor+' · '+ '■'.repeat(n.stake/20)+'□'.repeat(5-n.stake/20)),
      fillProgress(n.favor,100,'relation'));
    // 다음 지분의 호감도 조건과 대기 시간을 먼저 보여 주어 헛탭을 줄인다
    const need=20+20*(n.stake/20);
    const actWait=Math.max(0,Math.ceil(n.cooldownAt-s.time));
    if(!n.absorbed&&n.favor<need) item.append(el('p',t('favorNeed',{n:need}),'block'));
    else if(!n.absorbed&&actWait>0) item.append(el('p',t('cooldownLeft',{n:actWait}),'block'));
    const controls=bundle();
    for (const [key,cost] of [['gift',10],['exchange',3],['contract',6],['stake',40*(1+n.stake/20)]]) {
      const b=button(t(key)+' '+cost,()=>act(dipAction(s,n,key),redo,{neighbor:label}),key);
      b.disabled=n.absorbed||actWait>0||(key==='stake'&&n.favor<need);
      controls.append(b);
    }
    item.append(controls);content.append(item);
  }
}

function paperModeControls({s,t,actions,redo}) {
  const modes=el('div',undefined,'paper-modes');
  modes.setAttribute('role','group');
  modes.setAttribute('aria-label',t('paperAutoSetting'));
  for(const [mode,key] of [['off','paperModeOff'],['plain','paperModePlain'],['edit','paperModeEdit']]) {
    const pick=button(t(key),()=>{
      actions.paperAuto(mode);
      redo();
    },'paper-auto-'+mode);
    pick.setAttribute('aria-pressed',String(s.paper.auto===mode));
    const cell=el('div',undefined,'paper-mode');
    const detail=el('small',t(key+'Help',{n:paperPrice(s)}));
    detail.id='paper-help-'+mode;
    pick.setAttribute('aria-describedby',detail.id);
    cell.append(pick,detail);
    modes.append(cell);
  }
  return modes;
}
export function paperPanel(api) {
  const {s,t,content,act,good,close}=api;
  content.append(paperModeControls(api));
  if (!s.paper.issue) {content.append(block(t('noIssue')));return;}
  if (!s.paper.open)content.append(block(t(s.paper.buff==='edited'?'paperPublishedEdit':'paperPublishedPlain')));
  // 발행 선택을 기사보다 위에 둔다 — 작은 가로 화면에서 스크롤 없이 바로 고를 수 있게
  if (s.paper.open) {
    const picks=bundle('actions');
    for (const [mode,key] of [['plain','paperPublish'],['edited','paperEdit']]) {
      picks.append(button(t(key)+(mode==='edited'?' · '+paperPrice(s):''),()=>{
        const result=publishPaper(s,mode);
        act(result,result.startsWith('paper')?close:undefined);
      },mode));
    }
    content.append(picks,block(t('trust',{n:s.paper.trust})));
  }
  content.append(icon('paperIcon',36,26,2),block(t('yearLabel',{n:yearAt(s.time)})));
  for (const a of s.paper.articles) content.append(block(t(a.key,{good:good(a.good),n:a.ants,m:a.rooms,era:t('era'+(a.era??s.era))})));
  if (!s.paper.open)return;
}
export function expeditionPanel(api) {
  const {s,t,content,redo,act,open,choice,good,name,close}=api;
  const trip=s.expedition;
  if (trip?.status==='travel') {
    const p=block(t('travelTime',{n:Math.ceil(trip.end-s.time)}));p.id='trip-count';content.append(p);return;
  }
  if (trip?.status==='done') {
    const r=trip.result;
    content.append(block(t(r.key,{...r,good:good(r.good),relic:name(RELICS,r.relic)})),
      button(t('close'),()=>{s.expedition=null;act(null,close);},'close-result'));return;
  }
  content.append(block(t('chooseDestination')+' · '+good('tools')+' 2 · '+t('drops')+' 15'));
  for (const [key,options] of [['destination',DESTINATIONS],['stance',STANCES]]) {
    const row=bundle();
    for (const option of options) {
      const b=button(t(option),()=>{choice[key]=option;redo();},option);
      b.dataset.selected=String(choice[key]===option);row.append(b);
    }
    content.append(row);
  }
  content.append(button(t('depart'),()=>act(startExpedition(s,choice.destination,choice.stance),redo),'depart'),
    button(t('relicSlot'),()=>open('relics',{kind:'expedition'}),'expedition-slot'));
}
export function postPanel(api) {
  const {s,t,content,good,redo,act}=api;
  content.append(button(t('postOn')+' · '+t(s.post.enabled?'on':'off'),()=>{s.post.enabled=!s.post.enabled;act(null,redo);},'post-toggle'));
  for (const [key,r] of Object.entries(s.post.rules)) {
    const item=bundle('block post-row');item.dataset.good=key;
    const title=bundle();title.append(icon(key),el('strong',good(key)+' '+s.stock[key]));item.append(title);
    item.append(button(t('sell')+' '+t(r.sell?'on':'off'),()=>{r.sell=!r.sell;act(null,redo);},'sell'));
    const controls=bundle();
    for (const [field,step] of [['min',5],['max',25]]) {
      const change=(d)=>{r[field]=clamp(r[field]+d*step,0,999);act(null,redo);};
      controls.append(el('span',t(field)+' '+r[field]),button('−',()=>change(-1),field+'-down'),
        button('+',()=>change(1),field+'-up'));
    }
    item.append(controls);content.append(item);
  }
}

export function roomDetails(api,room) {
  const {s,t,content,good,choose}=api;
  if (blueprint(room)) {
    content.append(block(t('blueprint')+' · '+missing(room).map(([k,n])=>good(k)+' '+n).join(' · ')));
    return;
  }
  const info=ROOMS[room.type];
  if (['queen','nursery','store','rest'].includes(room.type)) content.append(block(t(room.type+'Info')));
  if (info.tier) content.append(block(t('need')+' '+Math.round(satisfaction(s,info.tier)*100)+'% · '+
    t('bonus')+' '+Math.round(satisfaction(s,info.tier,'bonus')*100)+'% · '+Object.keys(TIERS[info.tier].required).map(good).join(' / ')));
  if (room.damage && operation(s,room)<1) content.append(block(t('damage',{n:Math.round(operation(s,room)*100)})));
  const sy=synergy(s.world,room);
  const matches=[['store','storeSyn'],['rest','restBeds'],['process','processSyn'],['queen','queenSyn']]
    .filter(([key])=>sy[key]).map(([,label])=>t(label,{n:sy.beds}));
  content.append(block(matches.join(' · ')||t('noSynergy')));
  const recipe=info.recipe;
  if (!recipe) return;
  const rate=(part,sign)=>countRates(recipe,part).map(([k,n])=>good(k)+' '+sign+fmt(n*room.level)).join(' + ');
  content.append(block(t('chain')+' · '+(inputs(recipe).length?rate('input','−')+' → ':'')+rate('output','+')));
  for (const [key,base] of countRates(recipe,'input')) {
    const available=s.stats.production[key],need=base*room.level;
    content.append(block(good(key)+' · '+t('ratio',{n:fmt(available),m:fmt(need),v:(available/need).toFixed(2)})+
      (available<need?' · '+signed(available-need)+t('perMinute'):'')));
    const type=producers(s,key)[0]?.[0];
    if (type && available<need) content.append(button(t('buildProducer')+' · '+t(type),()=>choose({kind:'place',type}),'chain-'+key));
  }
}

export function roomTitle(api,room) {
  return api.t(room.type)+' · '+api.t('level',{n:room.level});
}
