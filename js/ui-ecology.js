import { palette, COLS, ROWS, ROOMS } from './config.js';
import { ACHIEVEMENTS, GENES, GENE_COSTS, research, clearTrails, yearAt } from './ecology.js';
import { decodeTiles } from './save.js';
import { el, button, icon } from './ui-panels.js';

export function researchPanel({s,t,content,act,redo,actions}) {
  content.append(el('p',t('dnaCount',{n:s.dna}),'block count'));
  const grid=el('div',undefined,'research-tree');
  for(const key of GENES) {
    const column=el('div',undefined,'gene-column');
    column.append(el('h3',t(key)));
    for(let level=1;level<=3;level++) {
      const done=s.genes[key]>=level;
      const available=!done&&s.genes[key]+1===level&&s.dna>=GENE_COSTS[level-1];
      const node=button(t('geneCost',{n:GENE_COSTS[level-1]}),
        ()=>act(research(s,key,level,actions.emit),redo),'gene-'+key+'-'+level);
      node.dataset.rank=done?'done':available?'available':'locked';node.disabled=done;
      node.title=t(key+'Info');column.append(node);
    }
    column.append(el('small',t(key+'Info')));
    grid.append(column);
  }
  content.append(grid);
}

export function achievementsPanel({s,t,content}) {
  const grid=el('div',undefined,'grid');
  for(const key of ACHIEVEMENTS) {
    const item=el('div',undefined,'achievement block');
    item.dataset.earned=String(Boolean(s.achievements[key]));
    item.append(icon(s.achievements[key]?'uiCheck':'uiLock',16,16,2),el('span',t(key)));
    grid.append(item);
  }
  content.append(grid);
}

export function trailPanel({s,t,content,choose,act,redo}) {
  content.append(el('p',t('trailCount',{n:s.world.trails.food,m:s.world.trails.guard}),'block'));
  const row=el('div',undefined,'grid');
  for(const key of ['food','guard','erase']) {
    row.append(button(t('trail-'+key),()=>choose({kind:'trail',brush:key}),'trail-'+key));
  }
  row.append(button(t('trailClear'),()=>{clearTrails(s.world);act('trailCleared',redo);},'trail-clear'));
  content.append(row);
}

export function createReel() {
  let play=false,index=0,step=0,canvas=null,metadata,counter,bar,toggle,scrub,getState,t;
  let cached=null,lastFrame=null;
  function draw() {
    if(!canvas?.isConnected)return;
    const frames=getState().timeline;
    const frame=frames[index];
    if(frame===lastFrame && cached===canvas)return;
    lastFrame=frame;cached=canvas;
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.fillStyle=palette[2];ctx.fillRect(0,0,COLS,ROWS);
    if(!frame)return;
    const tiles=decodeTiles(frame.tiles);
    const ambient=Math.min(8,Math.floor(frame.ants/10)+3);
    for(let tile=0;tile<tiles.length;tile++) {
      ctx.fillStyle=palette[tiles[tile]?ambient:rowSoil(Math.floor(tile/COLS))];
      ctx.fillRect(tile%COLS,Math.floor(tile/COLS),1,1);
    }
    for(const r of frame.rooms) {
      ctx.fillStyle=palette[9+Object.keys(ROOMS).indexOf(r.type)%8];
      ctx.fillRect(r.x,r.y,3,2);
      // 방 테두리 1px — 지형색 위에서도 방이 뭉개지지 않게
      ctx.fillStyle=palette[0];
      ctx.fillRect(r.x,r.y,3,1);ctx.fillRect(r.x,r.y+1,1,1);
    }
    metadata.textContent=t('reelFrame',{n:frame.ants,era:t('era'+frame.era)});
    if(counter)counter.textContent=t('reelCounter',{i:index+1,n:frames.length,day:Math.floor(frame.at/144)+1});
    bar.max=Math.max(1,frames.length-1);bar.value=index;
    if(scrub)scrub.value=index;
  }
  const rowSoil=(row)=>row<7?23:row<15?5:row<25?6:14;
  function show(api) {
    const { s,content }=api;
    t=api.t;getState=()=>s;
    play=false;index=0;cached=null;lastFrame=null;
    metadata=el('p',t('reelEmpty'),'reel-meta');
    counter=el('p','','reel-count');
    canvas=el('canvas',undefined,'colony-reel');canvas.width=COLS;canvas.height=ROWS;
    canvas.setAttribute('aria-label',t('timeline'));
    bar=el('progress');bar.value=0;bar.hidden=true;
    const side=el('div',undefined,'reel-side');
    side.append(counter,metadata,el('p',t('reelRange',{n:yearAt(s.timeline[0]?.at??0)}),'reel-note'));
    const stage=el('div',undefined,'reel-stage');
    stage.append(canvas,side);
    toggle=button(t('reelPlay'),()=>{play=!play;toggle.setAttribute('aria-pressed',play);
      toggle.querySelector('.button-label').textContent=t(play?'reelPause':'reelPlay');step=0;draw();},'reel-play');
    toggle.disabled=!s.timeline.length;
    scrub=el('input',undefined,'reel-seek');scrub.type='range';
    scrub.min=0;scrub.max=Math.max(0,s.timeline.length-1);scrub.value=0;
    scrub.setAttribute('aria-label',t('reelSeek'));
    scrub.oninput=()=>{index=Number(scrub.value);draw();};
    // 재생·스크럽을 한 줄에 두어 844×390 시트에서도 스크롤 없이 보이게
    const controls=el('div',undefined,'reel-controls');
    controls.append(toggle,scrub);
    content.append(stage,controls,bar);
    if(s.timeline.length<5)content.append(el('p',t('reelShort'),'block'));
    draw();
  }
  function animate(now) {
    if(!play||!canvas?.isConnected||now-step<1000/6)return;
    step=now;
    index=(index+1)%Math.max(1,getState().timeline.length);
    draw();
  }
  return {show,animate};
}
