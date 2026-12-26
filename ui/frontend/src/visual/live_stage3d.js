import { planet, disk } from './observatory.js';
import { surface, identity } from './planet_art.js';
import { scene, bitmap, releaseCanvas, random, glow, tau } from './scene.js';

// The identity of a session stays the same across the atlas, instrument
// header and queue. Do not allocate an animation loop per thumbnail.
export function paintSessionIcons(scope){
  for(const el of scope.closest('#sec-live')?.querySelectorAll('canvas[data-world-mini]')||[]){
    if(el.dataset.painted)continue;
    const id=el.dataset.worldMini,p={...planet(id),id};
    const img=surface(p,76),c=el.getContext('2d');
    disk(c,img,p,48,48,p.type===4?29:37);
    releaseCanvas(img);el.dataset.painted='1';
  }
}
// Use a fixed mass scale across sessions and zoom ranges. Saturation keeps
// the orbit legible for long conversations without letting it clip the disk.
function growth(tokens){
  const mass=Math.max(0,Number(tokens)||0);
  return Math.sqrt(mass/(mass+3900000));
}
function stage(a,b,x){
  const k=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return k*k*(3-2*k);
}

// Retain only a scalar snapshot of the last live endpoint across poll renders.
// Historical seeks and replays must never overwrite the live mass.
let latest=null;
export function bindLiveHoloBackdrop(stageEl,{lens='cum',isRunning=false}={}){
  const canvas=stageEl?.querySelector('[data-live-holo]');
  if(!canvas)return;
  const c=canvas.getContext('2d');
  const id=canvas.dataset.planetId||'first-flight',body={...planet(id),id};
  const accent=lens==='ctx'?'#57ceff':'#69f5ce';
  const tint=['#51e2ff','#ffce95','#aff6ff','#ff9568','#ffcfaa','#ffc082'][body.type];
  const tilt=((identity(id)>>>19)%49-24)*.029;
  const ringed=body.type===4;
  const flatten=.16+(body.seed%19)*.011;
  const rand=random(body.seed);
  const dust=Array.from({length:112},()=>({
    a:rand()*tau,r:rand(),speed:rand()*.8+.24,z:(rand()-.5)*.27,size:.23+rand()**3*1.12
  }));
  let plate,world,ember,px,py,orbit;
  let mass=0,source=0,target=0,elapsed=1,t=latest?.id===id?latest.phase:0;
  const clear=()=>{
    plate=releaseCanvas(plate);world=releaseCanvas(world);ember=releaseCanvas(ember);
  };
  function bake(w,h){
    clear();
    const b=bitmap(canvas.width,canvas.height),rng=random(body.seed);
    b.scale(canvas.width/w,canvas.height/h);
    px=w*.5;py=h*.51;
    orbit=Math.min(w*.449,h*.46);
    glow(b,px,py,orbit*1.96,'#126bba',.51);
    for(let i=0;i<w*h/214;i++){
      const x=w*rng(),y=h*rng(),size=.22+rng()**8*.96;
      b.globalAlpha=.38+.62*rng();
      b.fillStyle=i%5?'#bddeff':'#fff0af';
      b.beginPath();b.arc(x,y,size,0,tau);b.fill();
      if(size>.97)glow(b,x,y,5,'#64bcff',.78);
    }
    b.globalAlpha=1;b.save();b.translate(px,py);
    for(let i=0;i<80;i++){
      b.rotate(tau/80);
      b.fillStyle=i%10?'#94caff46':'#bfe6ffcc';
      b.fillRect(orbit*1.042,-.5,i%10?1.8:4.2,1);
    }
    for(let j=0;j<3;j++){
      b.beginPath();b.ellipse(0,0,orbit*(1.32+.21*j),orbit*(.62+.08*j),-.34,0,tau);
      b.lineWidth=.7;b.strokeStyle=['#88e7ff50','#87bfff28','#87bfff15'][j];b.stroke();
    }
    b.restore();
    const n=Math.max(164,Math.round(orbit*(ringed?2.38:3.25)));
    world=surface(body,n);
    ember=surface({...body,type:3,id:id+'-core'},Math.min(160,n));
    plate=b.canvas;
  }
  function formation(radius,k,front){
    const heat=1-stage(.07,.63,k),disc=stage(.38,.89,k);
    const reach=radius*(1.38+.42*disc);
    const dustiness=1-stage(.36,.9,k);
    c.save();c.rotate(tilt);
    if(ringed&&disc>0){
      // Split the rings at their nodes, so half passes behind the planet.
      const a=front?0:Math.PI;
      c.globalAlpha=disc*(front?.97:.76);
      for(let i=0;i<21;i++){
        if(i===12||i===18)continue;
        const x=radius*(1.12+(.22+.42*disc)*(i+1)/21);
        c.beginPath();c.ellipse(0,0,x,x*flatten,0,a,a+Math.PI);
        c.lineWidth=Math.max(.45,radius*(i===8?.054:.032));
        c.strokeStyle=['#ecd3aca3','#fff0cebd','#9888879c','#bfad99a8','#f6d394c9'][i%5];c.stroke();
      }
    }
    if(dustiness>.01){
      for(const d of dust){
        const a=d.a+t*d.speed+k*4.7;
        const depth=Math.sin(a);
        if((depth>0)!==front)continue;
        const span=(1-k)*orbit*.64;
        const path=reach*.86+span*d.r;
        const x=path*Math.cos(a),y=path*(depth*flatten+d.z*dustiness);
        if(front&&Math.hypot(x,y)<radius*.92&&d.r<.81)continue;
        c.globalAlpha=dustiness*(.46+d.r*.51);
        c.fillStyle=d.size>.76?'#fff0b5':heat>.2?'#ffab59':tint;
        c.beginPath();c.arc(x,y,d.size*Math.min(1,orbit/65),0,tau);c.fill();
      }
    }
    c.restore();
  }
  function moons(k,front){
    for(let i=0;i<2;i++){
      const born=stage(i?.72:.43,i?.91:.67,k);
      if(!born)continue;
      const a=t*(i?-.59:.86)+k*3.9+i*3.4+body.seed%7;
      if((Math.sin(a)>0)!==front)continue;
      c.save();c.rotate(-.34);
      const x=orbit*(1.32+.21*i)*Math.cos(a),y=orbit*(.62+.08*i)*Math.sin(a);
      const rad=born*Math.max(1.65,orbit*(i?.031:.052));
      glow(c,x,y,rad*2.6,tint,.39*born);
      const shade=c.createRadialGradient(x-rad*.47,y-rad*.49,0,x,y,rad);
      shade.addColorStop(0,'#fffde9');shade.addColorStop(.51,i?'#efb777':'#9fc4ea');shade.addColorStop(1,'#122442');
      c.fillStyle=shade;c.beginPath();c.arc(x,y,rad,0,tau);c.fill();
      c.restore();
    }
  }
  // A visible arrival even when the extra radius is less than one pixel.
  function absorb(radius,progress,delta){
    const count=Math.min(26,6+Math.floor(3*Math.log10(1+delta)));
    c.save();c.globalCompositeOperation='lighter';c.lineCap='round';
    for(let i=0;i<count;i++){
      const d=dust[i],f=(progress-.27*d.r)/.71;
      if(f<0||f>1)continue;
      const a=d.a+f*.72;
      const length=orbit*(.42+.25*d.speed);
      const dist=radius+length*(1-f);
      const x=Math.cos(a)*dist,y=Math.sin(a)*dist;
      c.globalAlpha=Math.sin(f*Math.PI)*.86;
      c.beginPath();c.moveTo(Math.cos(a-.082)*(dist+length*.14),Math.sin(a-.082)*(dist+length*.14));
      c.lineTo(x,y);c.strokeStyle=i%2?tint:accent;c.lineWidth=.8;c.stroke();
      glow(c,x,y,4,tint,.9);
      c.fillStyle='#fffbdf';c.beginPath();c.arc(x,y,1.1,0,tau);c.fill();
    }
    c.globalAlpha=.68*stage(.48,.75,progress)*(1-stage(.75,1,progress));
    c.strokeStyle=tint;c.lineWidth=1.8;
    c.beginPath();c.arc(0,0,radius,0,tau);c.stroke();
    c.restore();
  }
  const {redraw,on}=scene(canvas,(w,h,dt,reduce)=>{
    if(!plate||plate.width!==canvas.width||plate.height!==canvas.height)bake(w,h);
    if(!reduce)t+=dt*(isRunning?.83:.52);
    elapsed=reduce?1:Math.min(1,elapsed+dt/.84);
    mass=source+(target-source)*stage(0,1,elapsed);
    if(latest?.id===id)latest.phase=t;
    const k=growth(mass),heat=1-stage(.065,.63,k);
    const r=orbit*(.081+(ringed?.493:.707)*k);
    c.clearRect(0,0,w,h);c.drawImage(plate,0,0,w,h);
    c.save();c.translate(px,py);
    glow(c,0,0,r*2.26,tint,.14+.33*k);
    if(heat>0)glow(c,0,0,r*2.7,'#ff8c2a',heat*.83);
    moons(k,false);formation(r,k,false);
    c.save();c.rotate(tilt);
    c.drawImage(world,-r,-r,2*r,2*r);
    if(heat>0){
      c.globalAlpha=heat;c.drawImage(ember,-r,-r,2*r,2*r);
      const sun=c.createRadialGradient(-r*.29,-r*.34,0,0,0,r);
      sun.addColorStop(0,'#ffffe4');sun.addColorStop(.36,'#ffc35b');sun.addColorStop(.77,'#ff7020b3');sun.addColorStop(1,'#fa350131');
      c.globalAlpha=heat*(1-.73*stage(0,.4,k));
      c.fillStyle=sun;c.beginPath();c.arc(0,0,r*.988,0,tau);c.fill();
      c.globalAlpha=1;
    }
    const limb=c.createLinearGradient(-r,-r,r,r);
    limb.addColorStop(0,'#fffdfa');limb.addColorStop(.46,heat>.44?'#ffb665':tint+'99');limb.addColorStop(1,'#5276c600');
    c.strokeStyle=limb;c.lineWidth=Math.max(.65,r*.022);
    c.beginPath();c.arc(0,0,r*.989,0,tau);c.stroke();
    c.restore();
    formation(r,k,true);moons(k,true);
    if(elapsed<1)absorb(r,elapsed,target-source);
    const f=Number(canvas.dataset.position??1);
    const signal=canvas.dataset.surge==='1'?'#ff9176':accent;
    const start=.63*Math.PI,a=start+f*Math.PI*1.74;
    c.lineCap='round';
    for(const [end,width,col] of [[start+Math.PI*1.74,2,'#6996c241'],[a,3,signal+'27'],[a,1.15,signal+'d9']]){
      c.beginPath();c.arc(0,0,orbit,start,end);c.strokeStyle=col;c.lineWidth=width;c.stroke();
    }
    const x=orbit*Math.cos(a),y=orbit*Math.sin(a);
    glow(c,x,y,10+Math.sin(t*4)*2,signal,.95);
    c.fillStyle='#f4ffff';c.beginPath();c.arc(x,y,2.5,0,tau);c.fill();c.restore();
    return !reduce&&(elapsed<1||'ambient');
  },clear,60,24,clear);
  on(canvas,'orbit-seek',e=>{
    const {tokens,live}=e.detail;
    if(live){
      const from=latest?.id===id?latest.mass:tokens;
      if(from!==tokens||target!==tokens){
        source=from<tokens?from:tokens;
        target=tokens;elapsed=source===target?1:0;
      }
      latest={id,mass:tokens,phase:t};
    }else{
      source=target=tokens;elapsed=1;
    }
    redraw();
  });
}

