import {surface,identity} from './planet_art.js';
import {scene,random,bitmap,releaseCanvas,glow,tau,clamp} from './scene.js';
import {clearStageHeight,syncStageGripState} from '../utils/stage_resize.js';
import {fmtNum,isModuleRevealed} from '../utils/format.js';
import {resolveSphereColor,summarizeSphereLegend} from './sphere_pile.js';

const types=['海洋星','条纹气态星','冰封星','熔岩星','环状巨行星','沙漠星'];
const palettes=[
  [0x071d48,0x0877ab,0x55dbd1,0x46855d,0xf6edbe],
  [0x452761,0xb06861,0xe8a876,0xffdfb0,0x8f4148],
  [0x182868,0x447ec7,0x8bd2eb,0xe2ffff,0x9baaff],
  [0x160e21,0x382032,0x7a3e36,0xff622e,0xffe68c],
  [0x2c245c,0x8264a3,0xe3a7be,0xf3d9a7,0xffefd5],
  [0x472836,0xb55a41,0xe49851,0xf7d390,0xb87a45]
];

export function planet(id){
  let seed=2166136261;
  for(const c of String(id)) seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const name='霜云暮海烬澄金绯青曜岚苍银远珀璃'[seed%16]+
    '岬湾屿环弦川潮砂鲸原羽穹石岫星舟'[seed>>>8&15]+' · '+seed.toString(36).toUpperCase().padStart(7,'0').slice(-5);
  const type=(seed>>>12)%types.length;
  return {seed,name,type,kind:types[type]};
}
function conversations(data){
  const byId=new Map();
  for(const arr of [data.convIndex,data.topConvs,data.liveSessions?.sessions,Object.values(data.convDetails||{})]){
    if(!Array.isArray(arr))continue;
    for(const it of arr){
      const id=String(it?.id||'');
      if(!/^[A-Za-z0-9_-]{6,64}$/.test(id)||byId.has(id))continue;
      byId.set(id,it);
    }
  }
  // Older indexes can omit conversations whose only usage was cache reads.
  if(byId.size<data.summary?.mainConvs){
    for(const day of Object.values(data.days||{})){
      for(const c of day?.topConvs||[]){
        const id=String(c?.id||'');
        if(Number(c.fresh)===0&&/^[A-Za-z0-9_-]{6,64}$/.test(id)&&!byId.has(id))byId.set(id,c);
      }
    }
  }
  return byId;
}
export function worldCount(data){return conversations(data).size}
export function worlds(data){
  return Array.from(conversations(data),([id,it])=>({...it,id,fresh:Math.max(0,Number(it.fresh)||0),...planet(id)})).sort((a,b)=>b.fresh-a.fresh||a.id.localeCompare(b.id));
}

function field(seed) {
  const rng=random(seed),values=new Float32Array(32768);
  for(let i=0;i<values.length;i++)values[i]=rng();
  const at=(x,y,z)=>values[(x&31)+((y&31)<<5)+((z&31)<<10)];
  const mix=(a,b,u)=>a+(b-a)*u*u*(3-2*u);
  return (x,y,z)=>{
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const plane=h=>mix(mix(at(i,j,h),at(i+1,j,h),x-i),mix(at(i,j+1,h),at(i+1,j+1,h),x-i),y-j);
    return mix(plane(k),plane(k+1),z-k);
  };
}

export function space(w,h,quiet=false){
  const c=bitmap(w,h),rng=random(317),noise=field(917);
  const nw=Math.ceil(w/2),nh=Math.ceil(h/2),layer=bitmap(nw,nh),im=layer.createImageData(nw,nh);
  for(let j=0;j<nh;j++)for(let i=0;i<nw;i++){
    const u=i/nw,v=j/nh;
    let f=0;
    for(let k=0;k<6;k++){
      const s=5*(1<<k);f+=noise(u*s*2,v*s,1.5)*(.52/(1<<k));
    }
    const a=v-.74+u*.47+.58*(f-.49);
    const m=Math.exp(-a*a*16)*Math.pow(f,2.8);
    const dust=Math.exp(-a*a*180)*Math.max(0,.54-f)*3;
    const l=(j*nw+i)*4;
    im.data[l]=3+m*(35+u*156);im.data[l+1]=7+m*(155-u*74);im.data[l+2]=18+m*211;
    for(let k=0;k<3;k++)im.data[l+k]*=1-dust;
    im.data[l+3]=255;
  }
  layer.putImageData(im,0,0);c.drawImage(layer.canvas,0,0,w,h);releaseCanvas(layer);
  c.globalCompositeOperation='lighter';
  for(let i=0;i<w*h/(quiet?280:70);i++){
    const x=rng()*w,y=(i%2?rng():.74-.47*x/w+(rng()+rng()+rng()-1.5)*.19)*h;
    const a=rng()**(quiet?13:7),sz=.32+a*1.04;
    c.fillStyle=i%6===0?'#ffca93':'#b5dafa';c.globalAlpha=.18+.68*a;c.fillRect(x,y,sz,sz);
    if(a>.95)glow(c,x,y,5,'#76bfff',.46);
    if(a>.995){c.fillRect(x-4,y,9,.45);c.fillRect(x,y-4,.45,9)}
  }
  return c.canvas;
}
export function disk(c,img,p,x,y,r){
  c.save();c.translate(x,y);c.rotate(((identity(p.id)>>>19)%49-24)*.029);
  const ring=a=>{
    if(p.type!==4)return;
    for(let i=0;i<11;i++){
      if(i===6)continue;
      const t=r*(1.18+i*(.045+.018*((p.seed>>>6)%14)/14));
      c.beginPath();c.ellipse(0,0,t,t*(.16+(p.seed%19)*.011),0,a,a+Math.PI);
      c.lineWidth=Math.max(.45,r*.051);c.strokeStyle=i%4?'#ecd3ac99':'#b6bac790';c.stroke();
    }
  };
  ring(Math.PI);c.drawImage(img,-r,-r,r*2,r*2);
  const limb=c.createLinearGradient(-r,-r,r,r);
  limb.addColorStop(0,'#f5fcffed');limb.addColorStop(.52,'#96daff4c');limb.addColorStop(1,'#86c7ff00');
  c.strokeStyle=limb;c.lineWidth=Math.max(.55,r*.018);
  c.beginPath();c.arc(0,0,r*.987,0,tau);c.stroke();
  ring(0);
  c.restore();
}

// Bake rings and axial tilt only once per texture resolution.
function sprite(p,size){
  const scale=p.type===4?2:1;
  const dim=size*scale;
  const layer=bitmap(dim,dim);
  const texture=surface(p,size);
  disk(layer,texture,p,dim/2,dim/2,size/2);
  releaseCanvas(texture);
  return {image:layer.canvas,scale};
}

export function bindBattlePileCanvas(scope,data,{state,selectedId,colorMode,onSelectConv,onOpenConv,playDrop,onDropPlayed}={}){
  const canvas=scope?.querySelector('[data-battle-pile]');
  if(!canvas)return;
  const c=canvas.getContext('2d',{alpha:false}),stage=canvas.parentNode,items=worlds(data);
  const q=s=>scope.querySelector(s),revealed=isModuleRevealed(state,'sec-eng-convs');
  const select=q('.star-select'),caption=q('.star-caption'),legend=q('[data-bp-legend]');
  const index=new Map(items.map((p,i)=>{
    p.rank=i+1;
    p.search=(p.name+' '+(revealed?p.title||'':'')).toLowerCase();
    return [p.id,p];
  }));
  const cache=new Map();
  let active=index.get(selectedId),focus=null,hover=null,start=null,clock=0,zoom=1,dx=0,dy=0,back,points=[],birth=playDrop?0:2;
  let tilt=.52,yaw=0,detail,detailKey,previousInfo=null;
  function info(p){
    const next=p||null;
    if(previousInfo===next)return;
    previousInfo=next;
    caption.hidden=!next;
    caption.textContent=next?'↓ 曲线   ·   '+[next.name,next.kind,fmtNum(next.fresh)+' Token',revealed?next.title:''].filter(Boolean).join('   /   '):'';
  }
  // The picker is paginated independently of the full, uncapped catalogue.
  const search=q('.star-find'),pager=q('.star-pager'),pageSize=512;
  let matches=items,page=0,far=null,view=null;
  function options(){
    const pages=Math.max(1,Math.ceil(matches.length/pageSize));
    page=clamp(page,0,pages-1);
    const node=document.createDocumentFragment();
    node.append(new Option(matches===items?'全部星体 · '+items.length:'匹配星体 · '+matches.length,''));
    for(const p of matches.slice(page*pageSize,(page+1)*pageSize)){
      const title=revealed?'  '+String(p.title||'').slice(0,48):'';
      node.append(new Option('#'+p.rank+'  '+p.name+'   '+fmtNum(p.fresh)+title,p.id));
    }
    select.replaceChildren(node);
    select.value=active?.id||'';
    if(select.selectedIndex<0)select.selectedIndex=0;
    pager.hidden=pages===1;
    pager.querySelector('span').textContent=(page+1)+' / '+pages;
    q('[data-star-prev]').disabled=page===0;
    q('[data-star-next]').disabled=page===pages-1;
    search.disabled=select.disabled=!items.length;
  }
  function locate(p){
    if(p&&![...select.options].some(o=>o.value===p.id)){
      search.value='';matches=items;page=Math.floor((p.rank-1)/pageSize);options();
    }
    select.value=p?.id||'';
  }
  if(active)page=Math.floor((active.rank-1)/pageSize);
  options();
  let timeline, replay=false, running=false, elapsed=0, shown=0, layer, painted=0, camera;
  const duration=clamp(4+Math.sqrt(items.length)*.68,5,30);
  const panel=q('.star-history'), trigger=q('[data-birth-pile]'), seek=q('[data-birth-seek]');
  const toggle=q('[data-birth-toggle]'), date=q('[data-birth-date]'), count=q('[data-birth-count]');
  trigger.disabled=!items.length;
  seek.max=items.length;
  function setRunning(value){
    running=value;
    toggle.textContent=running?'暂停':elapsed>=duration?'再播':'继续';
  }
  function setPosition(n){
    shown=n;
    hover=null;
    date.textContent=n?timeline[n-1].day||'日期未知':'初始星空';
    count.textContent=n+' / '+items.length;
    seek.value=n;
    seek.setAttribute('aria-valuetext',date.textContent+'，已点亮 '+count.textContent+' 颗');
  }
  function exitReplay(){
    if(!replay)return;
    replay=running=false;
    [dx,dy,yaw,zoom,tilt,focus,clock]=camera;
    camera=null;
    trigger.setAttribute('aria-pressed','false');
    panel.hidden=true;
    hover=null;
    releaseCanvas(layer);layer=null;
    releaseCanvas(far);far=null;
    info(active);redraw();
  }
  function beginReplay(){
    if(replay)return exitReplay();
    if(!timeline){
      timeline=items.slice();
      for(const p of timeline){
        const d=p.firstDate;
        p.day=/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:'';
      }
      timeline.sort((a,b)=>{
        const x=a.day||'~',y=b.day||'~';
        return x===y?(a.id<b.id?-1:1):x<y?-1:1;
      });
      timeline.forEach((p,i)=>p.order=i+1);
    }
    camera=[dx,dy,yaw,zoom,tilt,focus,clock];
    far=releaseCanvas(far);
    reset(); zoom=.83; birth=2; replay=true; elapsed=0;
    panel.hidden=false;trigger.setAttribute('aria-pressed','true');
    info(null);setPosition(0);setRunning(true);redraw();
  }
  function updateLegend(){
    releaseCanvas(far);releaseCanvas(layer);far=layer=null;
    const counts=types.map(()=>0);
    items.forEach((p,i)=>{
      counts[p.type]++;
      p.col=colorMode==='cosmic'?'#'+palettes[p.type][2].toString(16).padStart(6,'0'):resolveSphereColor(p,i,'dark',colorMode);
    });
    const groups=colorMode==='cosmic'?types.map((label,i)=>({label,count:counts[i],color:'#'+palettes[i][2].toString(16).padStart(6,'0')})):
      summarizeSphereLegend(items,'dark',colorMode);
    legend.replaceChildren();
    for(const g of groups.filter(g=>g.count)){
      const span=document.createElement('span'),dot=document.createElement('i');
      span.className='bp-stat';dot.className='bp-dot';dot.style.background=g.color;
      span.append(dot,g.label+' '+g.count);legend.append(span);
    }
  }
  updateLegend();
  const peak=Math.max(1,items[0]?.fresh||0);
  // Only comparable, high-consumption conversations get full globes in the
  // overview. Other conversations remain selectable, including after zooming.
  const nearCount=items.slice(0,7).filter(p=>p.fresh>=peak*.058).length;
  canvas.dataset.globes=String(nearCount);
  canvas.dataset.stars=String(items.length-nearCount);
  const farItems=items.slice(nearCount),grid=new Map(),cell=.06;
  const density=clamp(Math.sqrt(430/Math.max(1,farItems.length)),.24,1);
  const starColors=['#cddfff','#fff2cc','#bafffa','#adc4ff','#ffe0ca','#e5daff'];
  let flares;
  const makeFlares=()=>starColors.map(col=>{
    const g=bitmap(32,32);
    glow(g,16,16,16,col,.25);glow(g,16,16,7,col,.89);
    g.fillStyle=col;g.fillRect(14,14,4,4);g.globalAlpha=.43;
    g.fillRect(15.5,3,1,26);g.fillRect(3,15.5,26,1);return g.canvas;
  });
  let glints;
  function indexSky(){
    if(glints)return;
    farItems.forEach(p=>{
      const rng=random(identity(p.id)),a=rng()*tau;
      const r=Math.sqrt(.038+1.57*rng());
      p.u=r*Math.cos(a);p.v=r*Math.sin(a);
      p.spark=(.19+.81*rng()**3)*(.54+.46*density);
      p.radius=(.00094+.0025*p.spark)*(.7+.3*density);
      p.phase=rng()*tau;p.rate=.77+rng()*1.94;p.tint=Math.floor(rng()*6);
      const key=Math.floor(p.u/cell)*1000+Math.floor(p.v/cell);
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(p);
    });
    glints=farItems.filter(p=>p.spark>.37).sort((a,b)=>b.spark-a.spark).slice(0,78);
  }
  const STAR_DIM=768,STAR_HALF=384,STAR_UNIT=288;
  function paintStar(layer,p){
      const x=STAR_UNIT*p.u,y=STAR_UNIT*p.v,r=p.radius*STAR_UNIT;
      layer.fillStyle=colorMode==='cosmic'?starColors[p.tint]:p.col;
      layer.globalAlpha=.22+.7*p.spark;
      layer.beginPath();layer.ellipse(x,y,r,r*1.65,0,0,tau);layer.fill();
  }
  function stars(){
    const sheet=bitmap(STAR_DIM,STAR_DIM);
    sheet.translate(STAR_HALF,STAR_HALF);
    for(const p of farItems)paintStar(sheet,p);
    return sheet.canvas;
  }
  // Append only newly arrived stars. Reuse the same bitmap on backward seeks.
  function historyStars(){
    if(!layer){
      layer=bitmap(STAR_DIM,STAR_DIM);layer.translate(STAR_HALF,STAR_HALF);painted=0;
    }else if(shown<painted){
      layer.clearRect(-STAR_HALF,-STAR_HALF,STAR_DIM,STAR_DIM);painted=0;
    }
    for(;painted<shown;painted++){
      const p=timeline[painted];
      if(p.rank>nearCount)paintStar(layer,p);
    }
    return layer.canvas;
  }
  function twinkle(w,h,reduceMotion){
    if(reduceMotion)return;
    const {cx,cy,rad,cs,sn}=view;
    for(const p of glints){
      if(replay&&p.order>shown)continue;
      const u=cs*p.u-sn*p.v,v=(cs*p.v+sn*p.u)*tilt;
      const x=cx+rad*(.994*u+.108*v),y=cy+rad*(.994*v-.108*u);
      if(x<0||y<0||x>w||y>h)continue;
      const pulse=.5+.5*Math.sin(clock*p.rate+p.phase);
      const a=p.spark*(.15+pulse*pulse*.85);
      const r=(2.5+a*6)*Math.min(1.5,zoom);
      c.globalAlpha=a;
      c.drawImage(flares[p.tint],x-r,y-r,r*2,r*2);
    }
    c.globalAlpha=1;
  }
  function project(p){
    const {cx,cy,rad,cs,sn}=view;
    const x=cs*p.u-sn*p.v,y=(cs*p.v+sn*p.u)*tilt;
    return {p,x:cx+rad*(.994*x+.108*y),y:cy+rad*(.994*y-.108*x),r:Math.max(3,p.radius*rad),i:p.rank-1};
  }

  function closeUp(w,h){
    return w<620?{x:w*.5,y:h*.49,r:Math.min(h*.226,w*.235)}:{x:w*.2,y:h*.47,r:Math.min(h*.224,w*.104)};
  }
  let closeUpLayer,composite,savedKey='';
  function draw(w,h,dt,reduce){
    if(replay){
      if(running){
        elapsed=Math.min(duration,elapsed+dt);
        const n=Math.min(items.length,Math.ceil(elapsed*items.length/duration));
        if(shown!==n)setPosition(n);
        if(elapsed===duration)setRunning(false);
      }
      clock=reduce?0:elapsed;
    }else if(!reduce){clock+=dt;birth+=dt}else birth=2;
    flares??=makeFlares();
    indexSky();
    const bw=Math.max(320,Math.round(w*.5)),bh=Math.max(180,Math.round(h*.5));
    if(!back||back.width!==bw||back.height!==bh){releaseCanvas(back);back=space(bw,bh,true)}
    const topSafe=w<=760?80:46,botSafe=42;
    const availH=Math.max(120,h-topSafe-botSafe);
    const cx=w*.5+dx,cy=topSafe+availH*.5+dy;
    const maxUnitY=(availH*.46)/Math.max(.26,tilt);
    const unit=Math.min(w*.45,maxUnitY,h*.84)*zoom;
    const open=1-Math.pow(1-clamp(birth/1.55,0,1),3);
    const mid=Math.min(w,h)/440;
    points=[];
    const spin=yaw;
    view={cx,cy,rad:unit*open,cs:Math.cos(spin),sn:Math.sin(spin)};
    const bgKey=[w,h,Math.round(cx),Math.round(cy),Math.round(unit*2),Math.round(tilt*200),Math.round(yaw*200),colorMode,replay?shown:-1,Math.round(open*60)].join('/');
    if(bgKey!==savedKey||!composite||composite.canvas.width!==w||composite.canvas.height!==h){
      if(!composite||composite.canvas.width!==w||composite.canvas.height!==h){
        releaseCanvas(composite);composite=bitmap(w,h);
      }
      composite.drawImage(back,0,0,w,h);
      composite.save();composite.translate(cx,cy);composite.rotate(-.108);
      composite.strokeStyle='#a1c8fb29';composite.lineWidth=.75;
      for(const a of [.49,.66,.82,.97]){
        composite.beginPath();composite.ellipse(0,0,a*unit,a*unit*tilt,0,0,tau);composite.stroke();
      }
      composite.restore();
      const sun=mid*zoom*18;
      composite.save();composite.globalCompositeOperation='lighter';
      glow(composite,cx,cy,sun*6,'#ff741b',.55);glow(composite,cx,cy,sun*2.3,'#ffb531');
      composite.save();composite.translate(cx,cy);composite.scale(1,.035);glow(composite,0,0,sun*9,'#ff9e5c',.66);composite.restore();
      glow(composite,cx,cy,sun*1.23,'#ffffdc');composite.restore();
      composite.fillStyle='#fff9e7';composite.beginPath();composite.arc(cx,cy,sun*.81,0,tau);composite.fill();
      if(farItems.length&&open>.01){
        if(replay)far=historyStars();else far??=stars();
        composite.save();composite.translate(cx,cy);composite.rotate(-.108);
        const scale=unit*open/STAR_UNIT;
        composite.scale(scale,scale*tilt);composite.rotate(spin);
        composite.drawImage(far,-STAR_HALF,-STAR_HALF);
        composite.restore();
      }
      savedKey=bgKey;
    }
    c.drawImage(composite.canvas,0,0);
    if(farItems.length&&open>.01){
      twinkle(w,h,reduce);
      for(const p of new Set([active,hover]))if(p?.rank>nearCount&&(!replay||p.order<=shown))points.push(project(p));
    }
    for(let i=0;i<nearCount;i++){
      const p=items[i],a=[.49,.66,.58,.82,.91,.72,.97][i];
      if(replay&&p.order>shown)continue;
      const angle=[3.31,.245,1.67,5.17,2.38,4.14,5.94][i]+yaw+.031*clock+.062*Math.sin(.3*clock+i);
      const z=Math.sin(angle)*a,x=Math.cos(angle)*a,y=z*tilt;
      const rad=unit*open;
      const sx=cx+(x*.994+y*.108)*rad,sy=cy+(y*.994-x*.108)*rad;
      const power=Math.sqrt(p.fresh/peak);
      const age=elapsed-(p.order-1)*duration/items.length;
      const growth=replay&&running&&!reduce?1-.88*Math.pow(1-clamp(age/.42,0,1),3):1;
      const r=clamp(mid*(14+24*power)*zoom*(1+.12*z),6,100)*growth;
      if(sx+r<0||sx-r>w||sy+r<0||sy-r>h)continue;
      points.push({x:sx,y:sy,r,p,i,z});
    }
    if(replay&&shown&&elapsed<duration){
      // Bounded nova trails keep even large imports cheap and legible.
      for(let j=shown-1;j>=Math.max(0,shown-8);j--){
        const age=(elapsed-j*duration/items.length)/.74;
        if(age>=1||reduce||!running){if(j===shown-1&&shown<items.length){
          const p=timeline[j],it=p.rank>nearCount?project(p):points.find(pt=>pt.p===p);
          if(it)glow(c,it.x,it.y,it.r+12,'#73f9ff',.72);
        }break}
        const p=timeline[j],it=p.rank>nearCount?project(p):points.find(pt=>pt.p===p);
        if(!it)continue;
        const {x,y,r}=it;
        c.globalAlpha=(1-age)**2;
        glow(c,x,y,r+18,'#76deff',.84);
        c.drawImage(flares[p.tint??0],x-17,y-17,34,34);
        c.beginPath();c.arc(x,y,r+3+age*28,0,tau);c.strokeStyle='#8feaff';c.lineWidth=1.1;c.stroke();
      }
      c.globalAlpha=1;
    }
    points.sort((a,b)=>b.i-a.i);
    const labels=[];
    for(const {p,r,x,y,i} of points){
      const lit=(!replay&&p===active)||p===hover, col=p.col;
      if(i>=nearCount||r<10){
        c.drawImage(flares[p.tint??0],x-9,y-9,18,18);
        if(lit){
          c.strokeStyle='#9bffda';c.lineWidth=1.1;
          c.beginPath();c.arc(x,y,7,0,tau);c.stroke();
          labels.unshift({p,x,y:y+17,lit});
        }
        continue;
      }
      const size=r<48?96:144;
      const key=p.id+':'+size;
      if(!cache.has(key)){
        if(cache.size>=10){const old=cache.keys().next().value;releaseCanvas(cache.get(old)?.image);cache.delete(old)}
        cache.set(key,sprite(p,size));
      }
      if(lit)glow(c,x,y,r*1.68,col,.32);
      const {image,scale}=cache.get(key),radius=r*scale;
      c.drawImage(image,x-radius,y-radius,radius*2,radius*2);
      if(lit||colorMode!=='cosmic'){
        c.beginPath();c.arc(x,y,r+3,0,tau);c.lineWidth=lit?1.8:1.3;c.strokeStyle=lit?'#9bffda':col;c.stroke();
      }
      if(i<5||lit)labels.unshift({p,x,y:y+r+9,lit});
    }
    const portrait=closeUp(w,h);
    const occupied=focus?[{x:portrait.x,y:portrait.y+portrait.r*1.24,a:80}]:[];
    c.font='600 11px system-ui';c.textAlign='center';c.textBaseline='middle';
    for(const {p,x,y} of labels.sort((a,b)=>Number(b.lit)-Number(a.lit))){
      const kind=p===hover?'fullLabel':'shortLabel';
      if(!p[kind]){
        const text=(p===hover?p.name:p.name.split(' · ')[0])+'  '+fmtNum(p.fresh);
        p[kind]={text,a:c.measureText(text).width/2+7};
      }
      const {text,a}=p[kind];
      if(focus&&(w<620||Math.hypot(x-portrait.x,y-portrait.y)<portrait.r+a))continue;
      if(y>h-(replay?82:42)||y<54||x<a||x>w-a||occupied.some(b=>Math.abs(b.x-x)<a+b.a&&Math.abs(b.y-y)<21))continue;
      occupied.push({x,y,a});c.fillStyle='#03091cce';c.beginPath();c.roundRect(x-a,y-9,a*2,18,6);c.fill();
      c.fillStyle='#e0edff';c.fillText(text,x,y);
    }
    if(focus){
      const k=focus.id;
      if(k!==detailKey){releaseCanvas(detail);detailKey=k;detail=surface(focus,224)}
      const {x,y,r}=portrait;
      if(w<620){
        c.fillStyle='#03061794';c.fillRect(0,0,w,h);
      }
      if(closeUpLayer?.image!==detail){
        releaseCanvas(closeUpLayer?.canvas);
        const l=bitmap(448,448);
        glow(l,224,224,224,'#020617',1);glow(l,224,224,148,'#3872a8',.7);
        disk(l,detail,focus,224,224,100);
        closeUpLayer={image:detail,canvas:l.canvas};
      }
      const half=r*2.24;
      c.drawImage(closeUpLayer.canvas,x-half,y-half,2*half,2*half);
      const phase=clock*.86;
      const satX=x+Math.cos(phase)*r*1.23,satY=y+Math.sin(phase)*r*.36;
      if(Math.sin(phase)>0||Math.abs(Math.cos(phase))>.82){
        glow(c,satX,satY,9,'#a5e4ff',.5);
        c.fillStyle='#e1efff';c.beginPath();c.arc(satX,satY,2.5,0,tau);c.fill();
      }
      c.fillStyle='#050e21dd';c.beginPath();c.roundRect(x-66,y+r*1.24-12,132,24,10);c.fill();
      c.fillStyle='white';c.font='bold 13px system-ui';c.fillText(focus.name,x,y+r*1.24);
    }else if(detail||closeUpLayer){
      detail=releaseCanvas(detail);
      releaseCanvas(closeUpLayer?.canvas);
      closeUpLayer=null;detailKey='';
    }
    if(!replay)info(active);
    if(hover && hover!==active){
      const item=points.find(it=>it.p===hover);
      if(item){
        c.font='600 11px system-ui';
        const line=[hover.name,hover.kind,revealed?hover.title:''].filter(Boolean).join(' / ');
        const width=Math.min(w-22,Math.ceil(c.measureText(line).width)+20);
        const x=clamp(item.x,11+width/2,w-11-width/2);
        const y=clamp(item.y-item.r-24,90,h-75);
        c.fillStyle='#05102aed';c.beginPath();c.roundRect(x-width/2,y-13,width,26,8);c.fill();
        c.fillStyle='#fff';c.fillText(line,x,y,width-14);
      }
    }
    return replay?running:!reduce&&(birth<1.55||'ambient');
  }
  function evictObs(){
    for(const v of cache.values())releaseCanvas(v?.image);
    cache.clear();
    if(flares)for(const flare of flares)releaseCanvas(flare);
    flares=null;
    releaseCanvas(layer);releaseCanvas(far);releaseCanvas(back);
    releaseCanvas(detail);releaseCanvas(composite);
    releaseCanvas(closeUpLayer?.canvas);
    layer=far=back=detail=composite=closeUpLayer=null;
    detailKey='';savedKey='';
  }
  const {on,redraw}=scene(canvas,draw,evictObs,60,30,evictObs);
  on(trigger,'click',beginReplay);
  on(q('[data-birth-exit]'),'click',exitReplay);
  on(toggle,'click',()=>{
    if(!running&&elapsed>=duration){elapsed=0;setPosition(0)}
    setRunning(!running);redraw();
  });
  on(seek,'pointerdown',()=>{setRunning(false);redraw()});
  on(seek,'input',()=>{
    setPosition(seek.valueAsNumber);
    elapsed=duration*shown/items.length;
    setRunning(false);redraw();
  });
  on(search,'input',()=>{
    const word=search.value.trim().toLowerCase();
    matches=!word?items:/^#\d+$/.test(word)?[items[Number(word.slice(1))-1]].filter(Boolean):items.filter(p=>p.search.includes(word));
    page=0;options();
  });
  on(search,'keydown',e=>{
    if(e.key==='Enter'&&matches.length)selectPlanet(matches[page*pageSize],true);
  });
  on(q('[data-star-prev]'),'click',()=>{page--;options()});
  on(q('[data-star-next]'),'click',()=>{page++;options()});
  if(playDrop)onDropPlayed?.();
  function selectPlanet(p,notify=false){
    exitReplay();active=focus=p;hover=null;locate(p);info(active);
    if(p&&notify)onSelectConv?.(p.id);
    redraw();
  }
  function hit(e){
    const b=canvas.getBoundingClientRect();
    const x=e.clientX-b.left,y=e.clientY-b.top;
    const portrait=closeUp(b.width,b.height);
    if(focus&&Math.hypot(x-portrait.x,y-portrait.y)<portrait.r)return focus;
    let best=Infinity,p;
    for(const it of points){
      if(replay&&it.p.order>shown)continue;
      const d=Math.hypot(x-it.x,y-it.y)/Math.max(it.r+2,7);
      if(d<=1&&d<best){best=d;p=it.p}
    }
    if(!p&&view?.rad>1){
      const {cx,cy,rad,cs,sn}=view;
      const a=((x-cx)*.994-(y-cy)*.108)/rad,b=((x-cx)*.108+(y-cy)*.994)/(rad*tilt);
      const u=Math.floor((a*cs+b*sn)/cell),v=Math.floor((b*cs-a*sn)/cell);
      for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
        const nearby=grid.get(i*1000+j);
        if(!nearby)continue;
        for(const star of nearby){
          if(replay&&star.order>shown)continue;
          const pos=project(star),distance=Math.hypot(x-pos.x,y-pos.y);
          if(distance<Math.max(pos.r+2,6)&&distance<best){best=distance;p=star}
        }
      }
    }
    return p;
  }
  on(caption,'click',()=>{
    if(!active)return;
    document.querySelector('#sec-live .live-stage')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  on(select,'change',()=>selectPlanet(index.get(select.value),true));
  on(canvas,'pointerdown',e=>{
    start={x:e.clientX,y:e.clientY,yaw,tilt,dx,dy,drag:false};
    canvas.setPointerCapture(e.pointerId);
  });
  on(canvas,'pointermove',e=>{
    if(start){
      const x=e.clientX-start.x,y=e.clientY-start.y;
      if(Math.hypot(x,y)>4)start.drag=true;
      if(start.drag){
        if(zoom>1||e.shiftKey){dx=start.dx+x;dy=start.dy+y}
        else{yaw=start.yaw+x*.006;tilt=clamp(start.tilt+y*.002,.18,.98)}
      }
    }else hover=hit(e);
    canvas.style.cursor=hover?'pointer':'grab';redraw();
  });
  on(canvas,'pointerleave',()=>{hover=null;redraw()});
  on(canvas,'pointerup',e=>{if(start&&!start.drag){const p=hit(e);if(!replay||p)selectPlanet(p,true)}start=null});
  on(canvas,'pointercancel',()=>start=null);
  on(canvas,'dblclick',e=>{const p=hit(e);if(p)onOpenConv?.(p.id,revealed)});
  function reset(){dx=dy=yaw=0;zoom=1;tilt=.52;focus=null;redraw()}
  scope.querySelectorAll('[data-zoom-pile]').forEach(btn=>on(btn,'click',()=>{
    zoom=clamp(zoom*(btn.dataset.zoomPile==='in'?1.28:1/1.28),.62,5);redraw();
  }));
  on(q('[data-replay-pile]'),'click',()=>{exitReplay();active=null;info(null);reset()});
  const expand=q('[data-expand-pile]');
  on(expand,'click',()=>{
    clearStageHeight('battle-pile');
    delete stage.dataset.customHeight;
    stage.style.height='';
    stage.classList.remove('has-custom-height');
    syncStageGripState(stage);
    state.battleExpanded=!state.battleExpanded;
    stage.classList.toggle('is-theater',state.battleExpanded);
    expand.setAttribute('aria-pressed',String(state.battleExpanded));
    expand.querySelector('span').textContent=state.battleExpanded?'紧凑':'巨幕';
  });
  return {
    has(id){return index.has(id)},
    setSelectedId(id,{pulse=false}={}){
      if(pulse||active?.id!==id)selectPlanet(index.get(id));
    },
    setColorMode(mode){colorMode=mode;updateLegend();redraw()}
  };
}
