import { planet, disk } from './observatory.js';
import { surface } from './planet_art.js';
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
export function bindLiveHoloBackdrop(stageEl,{lens='cum',isRunning=false}={}){
  const canvas=stageEl?.querySelector('[data-live-holo]');
  if(!canvas)return;
  const c=canvas.getContext('2d');
  const id=canvas.dataset.planetId||'first-flight',body={...planet(id),id};
  const accent=lens==='ctx'?'#55ceff':'#74ebdb';
  let plate,t=0,px,py,r;
  const clear=()=>{plate=releaseCanvas(plate)};
  function bake(w,h){
    clear();
    const b=bitmap(canvas.width,canvas.height),rng=random(body.seed);
    b.scale(canvas.width/w,canvas.height/h);
    const g=b.createLinearGradient(0,0,w,h);
    g.addColorStop(0,'#07162b');g.addColorStop(.46,'#0a1627');g.addColorStop(1,'#07111d');
    b.fillStyle=g;b.fillRect(0,0,w,h);
    const narrow=w<660;
    r=(narrow?35:Math.min(h*.405,w*.076,90))*(body.type===4?.84:1);
    px=narrow?49:Math.min(w*.119,133);py=narrow?55:h*.53;
    glow(b,px,py,r*2.46,'#116aa4',.55);
    glow(b,px,py,r*1.44,accent,.29);
    for(let i=0;i<w*h/401;i++){
      const x=w*rng(),y=h*rng(),size=.3+rng()**7*.95;
      b.globalAlpha=x<px*1.8?.84:.23;
      b.fillStyle=i%5?'#bddeff':'#fff0af';
      b.beginPath();b.arc(x,y,size,0,tau);b.fill();
      if(size>1.05)glow(b,x,y,6,'#65caff',.57);
    }
    b.globalAlpha=1;
    for(let j=0;j<3;j++){
      b.beginPath();b.ellipse(px,py,r*(1.37+j*.42),r*(.94+j*.24),-.44,0,tau);
      b.lineWidth=.8;b.strokeStyle=j===0?'#91d8ff73':'#91d8ff35';b.stroke();
    }
    const img=surface(body,Math.max(160,Math.round(r*3.45)));
    disk(b,img,body,px,py,r);releaseCanvas(img);
    plate=b.canvas;
  }
  scene(canvas,(w,h,dt,reduce)=>{
    if(!plate||plate.width!==canvas.width||plate.height!==canvas.height)bake(w,h);
    if(!reduce)t+=dt*(isRunning?.53:.26);
    c.drawImage(plate,0,0,w,h);
    c.save();c.translate(px,py);c.rotate(-.44);
    const a=t+2.3;
    c.beginPath();c.ellipse(0,0,r*1.37,r*.94,0,a-.45,a);c.strokeStyle=accent+'92';c.lineWidth=1.2;c.stroke();
    const x=r*1.37*Math.cos(a),y=r*.94*Math.sin(a);
    glow(c,x,y,10,accent,.73);c.fillStyle='#e1ffff';c.beginPath();c.arc(x,y,2.4,0,tau);c.fill();c.restore();
    return !reduce&&'ambient';
  },clear,30,20,clear);
}
