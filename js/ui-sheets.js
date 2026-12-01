// 시트 안쪽 목록: 방·짓기·탭·앨범·도장·사일로 — api의 값만 써서 화면을 그린다
import { ROOMS } from './config.js';
import { RELICS, removeSilo, promoteAll, demolish, siloTarget, equipRelic, swapRelic } from './expansion.js';
import { blueprint, fillBlueprint } from './construction.js';
import { upgrade, upgradeCost, promote, nextTier } from './economy.js';
import { startFestival } from './jobs.js';
import { el, button, icon, roomDetails, decorateButton } from './ui-panels.js';

// 방 시트의 유물 줄: 누르면 바로 장착, 슬롯이 차 있으면 바로 교체된다(단계 축소)
function relicStrip(api, room) {
  const {s,t,name,act,redo,button}=api;
  if (!s.relics.length) return null;
  const box=el('div',undefined,'block relic-block');
  const row=el('div',undefined,'relic-row');
  const target={kind:'room',roomId:room.id};
  const equipped=s.relics.find((r)=>r.equipped?.kind==='room'&&r.equipped.roomId===room.id);
  for (const r of s.relics) {
    const on=equipped?.id===r.id;
    const effects=Object.entries(RELICS[r.key][2]).map(([k,n])=>
      t(k==='tax'?'taxBonus':k)+' +'+Math.round(n*100)+'%').join(' · ');
    const b=button(name(RELICS,r.key),()=>act(on?equipRelic(s,r,target):swapRelic(s,r,target),redo),'relic-'+r.id);
    decorateButton(b,'uiAward',name(RELICS,r.key));
    b.dataset.selected=String(on);
    b.append(el('small',effects));
    row.append(b);
  }
  box.append(el('p',t('relicHintEquip'),'relic-hint'),row);
  return box;
}

export function sheetRoom(api, room) {
  const {s,content,t,name,open,choose,act,close,redo:refresh,money,pair,line,button,good}=api;
  const controls=el('div',undefined,'actions');
  content.append(icon(room.type+'Mark',36,26,3));
  // 멈춘 방은 이유를 여기서 바로 보여 주고, 부족한 물품 화면으로 한 번에 넘긴다
  const recipe=ROOMS[room.type]?.recipe;
  if (recipe && !blueprint(room) && room.stalled && (room.mode??'normal')!=='idle') {
    const missing=Object.keys(recipe.input).filter((key)=>s.stock[key]<1);
    const box=el('div',undefined,'block warn-block');
    box.append(el('p',missing.length?t('roomStalled',{goods:missing.map((key)=>good(key)).join(', ')}):
      t('roomStalledShort'),'warn'));
    if (missing.length) box.append(pair('seeShortage',()=>open('shortage',missing[0]),'see-shortage'));
    content.append(box);
  }
  if (room.type!=='queen' && !blueprint(room)) {
    for (const key of ['normal','idle','overtime']) {
      const b=pair(key,()=>{room.mode=key;act(null,refresh);},'mode-'+key);
      b.dataset.selected=String((room.mode??'normal')===key);controls.append(b);
    }
    content.append(controls);
  }
  const strip=room.type!=='queen'&&!blueprint(room)&&room.level>=2?relicStrip(api,room):null;
  if (strip) content.append(strip);
  roomDetails(api,room);
  const commands=el('div',undefined,'actions');
  if (blueprint(room)) commands.append(pair('fill',()=>act(fillBlueprint(s,room),refresh),'fill'));
  else {
    commands.append(button(t('upgrade')+' · '+money(upgradeCost(room)),()=>act(upgrade(s,room),refresh),'upgrade'));
    if (nextTier(room)) commands.append(pair('promote',()=>act(promote(s,room),refresh),'promote'));
    if (room.type==='rest') commands.append(pair('festival',()=>act(startFestival(s)),'festival'));
    // 레벨 2부터 열리는 유물 슬롯은 위쪽 목록에서 바로 장착·교체한다
    if (room.level<2) commands.append(pair('relicSlot',()=>open('relics',{kind:'room',roomId:room.id}),'room-slot'));
  }
  if (room.type!=='queen') {
    commands.append(pair('move',()=>choose({kind:'move',room}),'move'),
      pair('remove',()=>{demolish(s,room);act('removed',close);},'remove'));
  }
  content.append(commands);
}

export function sheetBuild(api) {
  const {s,content,actions,t,choose,act,open,redo:refresh,money,pair,line,button}=api;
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

export function sheetTab(api, tab) {
  const {s,content,t,open,act,pair}=api;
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

export function sheetAlbum(api) {
  const {s,content,t,actions,open,pair,button}=api;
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

export function sheetStamps(api) {
  const {s,content,t,choose,pair,button}=api;
  content.append(pair('capture',()=>choose({kind:'capture'}),'capture'));
  for (const stamp of s.stamps) {
    const b=button((stamp.name?t(stamp.name):t('stampName',{n:stamp.id}))+' · '+stamp.w+'×'+stamp.h,
      ()=>choose({kind:'stamp',stamp}),'stamp-'+stamp.id);
    content.append(el('div',undefined,'block'));
    content.lastElementChild.append(b);
  }
}

export function sheetSilo(api, module) {
  const {s,content,t,act,close,pair,line}=api;
  const room=siloTarget(s.world,module.tile);
  content.append(icon('silo',28,24,2),line(room?t('siloDetail',{room:t(room.type)}):t('siloSpace')),
    line(t(module.active?'on':'off')),pair('remove',()=>{removeSilo(s,module);act('removed',close);},'remove-silo'));
}
