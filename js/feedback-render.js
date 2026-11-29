import { WIDTH, HEIGHT, palette, center, clamp } from './config.js';

const glyphs={
  0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',
  4:'101101111001001',5:'111100111001111',6:'111100111101111',7:'111001010010010',
  8:'111101111101111',9:'111101111001111','+':'000010111010000','−':'000000111000000',
  '-':'000000111000000','.':'000000000000010','!':'010010010000010',
};
const cache=new Map();
document.fonts.ready.then(()=>cache.clear());
function bitmap(text,color) {
  const key=color+':'+text;
  if(cache.has(key))return cache.get(key);
  const simple=Array.from(text).every((ch)=>Object.hasOwn(glyphs,ch));
  const c=document.createElement('canvas');
  const font='9px Galmuri9';
  const g=c.getContext('2d');
  g.font=font;
  c.width=(simple?text.length*4-1:Math.ceil(g.measureText(text).width))+2;
  c.height=simple?7:12;
  g.imageSmoothingEnabled=false;
  g.fillStyle=palette[color];
  if(simple) {
    for(const [p,ch] of Array.from(text).entries())for(let i=0;i<15;i++)
      if(glyphs[ch][i]==='1')g.fillRect(1+p*4+i%3,1+Math.floor(i/3),1,1);
  } else {
    g.font=font;g.textBaseline='top';g.fillText(text,1,1);
  }
  const edge=document.createElement('canvas');edge.width=c.width;edge.height=c.height;
  const border=edge.getContext('2d');border.imageSmoothingEnabled=false;
  for(const [x,y] of [[-1,0],[0,-1],[1,0],[0,1]])border.drawImage(c,x,y);
  border.globalCompositeOperation='source-in';border.fillStyle=palette[0];border.fillRect(0,0,edge.width,edge.height);
  border.globalCompositeOperation='source-over';border.drawImage(c,0,0);
  if(cache.size>=96)cache.delete(cache.keys().next().value);
  cache.set(key,edge);return edge;
}
export function drawFloaters(ctx,state) {
  if(!state.settings.floaters)return;
  for(const item of state.floaters) {
    const age=state.fx.clock-item.at;
    if(age>=0.8&&Math.floor((age-0.8)/0.075)%2)continue;
    const artist=bitmap(item.text,item.color);
    if(!artist.width)continue;
    const [x,y]=center(item.tile);
    ctx.drawImage(artist,x-Math.floor(artist.width/2),y-7-Math.floor((age/item.life)*10));
  }
}

function ring(ctx,x,y,diameter) {
  const h=Math.floor(diameter/2);
  ctx.fillStyle=palette[0];ctx.fillRect(x-h,y-h,diameter,3);ctx.fillRect(x-h,y+h-2,diameter,3);
  ctx.fillRect(x-h,y-h,3,diameter);ctx.fillRect(x+h-2,y-h,3,diameter);
  ctx.fillStyle=palette[10];ctx.fillRect(x-h+1,y-h+1,diameter-2,1);ctx.fillRect(x-h+1,y+h-1,diameter-2,1);
  ctx.fillRect(x-h+1,y-h+1,1,diameter-2);ctx.fillRect(x+h-1,y-h+1,1,diameter-2);
}
function arrow(ctx,x,y,dx,dy) {
  ctx.fillStyle=palette[0];ctx.fillRect(x-4,y-4,9,9);
  ctx.fillStyle=palette[10];
  for(let depth=0;depth<4;depth++) {
    const span=depth*2+1;
    if(dx)ctx.fillRect(x+dx*(2-depth),y-depth,1,span);
    else ctx.fillRect(x-depth,y+dy*(2-depth),span,1);
  }
}
export function drawPings(ctx,state,camera,canvas) {
  for(const ping of state.fx.pings) {
    const t=state.fx.clock-ping.at;
    const [wx,wy]=center(ping.tile);
    const x=(wx-Math.round(camera.x))*camera.scale,y=(wy-Math.round(camera.y))*camera.scale;
    if(x<7||x>canvas.width-7||y<7||y>canvas.height-7) {
      const dx=x<7?-1:Number(x>canvas.width-7);
      const dy=y<7?-1:Number(y>canvas.height-7);
      arrow(ctx,clamp(x,7,canvas.width-7),clamp(y,7,canvas.height-7),dx,dy);
    } else ring(ctx,x,y,Math.round(8+(t%0.5)*12)*camera.scale);
  }
}

// 탭 지점 사각 픽셀 파동(2→6→10px, 3프레임)
export function drawRipples(ctx,state) {
  for(const item of state.fx.ripples??[]) {
    const t=state.fx.clock-item.at;
    const step=Math.min(2,Math.floor(t/0.15));
    const size=[2,6,10][step];
    const [x,y]=center(item.tile);
    const half=Math.floor(size/2);
    ctx.fillStyle=palette[0];
    ctx.fillRect(x-half,y-half,size,1);ctx.fillRect(x-half,y+half-1,size,1);
    ctx.fillRect(x-half,y-half,1,size);ctx.fillRect(x+half-1,y-half,1,size);
    ctx.fillStyle=palette[10];
    ctx.fillRect(x-half+1,y-half+1,size-2,1);
  }
}
// 드래그 확정: 지나간 타일 전체 1프레임 밝은 테두리
export function drawConfirm(ctx,state) {
  const confirm=state.fx.confirm;
  if(!confirm)return;
  const bright=Math.floor((state.fx.clock-confirm.at)/0.06)%2===0;
  for(const tile of confirm.tiles) {
    const [x,y]=center(tile);
    ctx.fillStyle=palette[bright?11:10];
    ctx.fillRect(x-4,y-4,8,1);ctx.fillRect(x-4,y+3,8,1);
    ctx.fillRect(x-4,y-4,1,8);ctx.fillRect(x+3,y-4,1,8);
  }
}
