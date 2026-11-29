import { palette, TILE, SURFACE, COLS, column, row, OPEN } from './config.js';

const inks={dig:23,build:10,error:22,guard:22};
function outline(ctx,x,y,w,h,color,dotted) {
  ctx.fillStyle=palette[0];
  ctx.fillRect(x,y,w,1);ctx.fillRect(x,y+h-1,w,1);
  ctx.fillRect(x,y,1,h);ctx.fillRect(x+w-1,y,1,h);
  ctx.fillStyle=palette[color];
  if(dotted) {
    for(let a=2;a<w-2;a+=2){ctx.fillRect(x+a,y+1,1,1);ctx.fillRect(x+a,y+h-2,1,1);}
    for(let b=2;b<h-2;b+=2){ctx.fillRect(x+1,y+b,1,1);ctx.fillRect(x+w-2,y+b,1,1);}
    return;
  }
  ctx.fillRect(x+1,y+1,w-2,1);ctx.fillRect(x+1,y+h-2,w-2,1);
  ctx.fillRect(x+1,y+1,1,h-2);ctx.fillRect(x+w-2,y+1,1,h-2);
}
function corners(ctx,x,y,w,h,color) {
  for(const [a,b,dx,dy] of [[x-1,y-1,1,1],[x+w,y-1,-1,1],[x-1,y+h,1,-1],[x+w,y+h,-1,-1]]) {
    ctx.fillStyle=palette[0];ctx.fillRect(a-1,b-1,3,3);
    ctx.fillStyle=palette[color];ctx.fillRect(a+(dx<0?-2:0),b,3,1);ctx.fillRect(a,b+(dy<0?-2:0),1,3);
  }
}
export function guideBox(ctx,x,y,w,h,kind,time,{dotted=false,bracket=true,fill=false}={}) {
  const color=inks[kind]??10;
  const left=x*TILE,top=y*TILE,width=w*TILE,height=h*TILE;
  if(fill) {
    ctx.fillStyle=palette[color];ctx.globalAlpha=.25;
    ctx.fillRect(left+2,top+2,width-4,height-4);ctx.globalAlpha=1;
  }
  outline(ctx,left,top,width,height,color,dotted);
  if(bracket && time%0.4<0.24)corners(ctx,left,top,width,height,color);
}

export function drawGuides(ctx,state,preview,visualTime,sector=false) {
  const {world}=state;
  if(!sector)for(const [i,job] of world.jobs.entries()) guideBox(ctx,column(job.tile),row(job.tile),1,1,'dig',visualTime,
    {dotted:true,bracket:i===0&&!preview?.cell});
  if(preview?.stroke?.length)for(const tile of preview.stroke) {
    guideBox(ctx,column(tile),row(tile),1,1,preview.mode?.kind==='pave'?'build':'dig',visualTime,{dotted:true,bracket:false});
  }
  const cell=preview?.cell;
  if(cell&&(sector||cell.y>=SURFACE||preview.mode?.kind==='trail')) {
    const {x,y}=cell;
    const kind=preview.mode?.kind;
    const w=kind==='stamp'?preview.mode.stamp.w:['place','move'].includes(kind)?3:1;
    const h=kind==='stamp'?preview.mode.stamp.h:['place','move'].includes(kind)?2:1;
    const color=kind==='trail'&&preview.mode.brush==='guard'?'guard':kind&&kind!=='trail'?'build':'dig';
    const tile=y*COLS+x;
    if(kind||world.tiles[tile]!==OPEN||preview.stroke?.length)
      guideBox(ctx,x,y,w,h,color,visualTime,{fill:Boolean(kind)});
  }
  if(!sector&&world.rejected?.until>visualTime) {
    const {tile}=world.rejected;
    guideBox(ctx,column(tile),row(tile),1,1,'error',visualTime);
  }
}
