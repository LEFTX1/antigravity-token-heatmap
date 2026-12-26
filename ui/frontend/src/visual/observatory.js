import { emission } from './environment.js';
import {ensureRelief} from '../bridge/lazy_assets.js';
import {surface,identity} from './planet_art.js';
import {scene,random,bitmap,releaseCanvas,glow,tau,clamp} from './scene.js';
import {clearStageHeight,syncStageGripState} from '../utils/stage_resize.js';
import {fmtNum,isModuleRevealed} from '../utils/format.js';
import {resolveSphereColor,summarizeSphereLegend} from './sphere_pile.js';

// 7-tier absolute astronomical taxonomy keyed strictly by per-conversation fresh tokens.
// Small chats never inflate into ringed gas giants; mega-campaigns earn rings & companion stars.
export const CELESTIAL_TIERS = [
  { tier: 0, min: 0,          label: '星尘微光',   short: '星尘',     color: '#94a3b8', shock: '#94a3b8' },
  { tier: 1, min: 80_000,     label: '小行星/彗星', short: '小行星',   color: '#7dd3fc', shock: '#7dd3fc' },
  { tier: 2, min: 300_000,    label: '矮行星',     short: '矮行星',   color: '#cbd5e1', shock: '#cbd5e1' },
  { tier: 3, min: 1_200_000,  label: '类地行星',   short: '类地行星', color: '#38bdf8', shock: '#38bdf8' },
  { tier: 4, min: 5_000_000,  label: '气态巨星',   short: '气态巨星', color: '#e8a876', shock: '#fbbf24' },
  { tier: 5, min: 20_000_000, label: '环状巨行星', short: '环状巨星', color: '#e3a7be', shock: '#fde68a' },
  { tier: 6, min: 50_000_000, label: '伴恒星',     short: '伴恒星',   color: '#ffb347', shock: '#fff3c4' },
];

export const GALAXY_ERAS = [
  {
    era: 0, roman: 'I', name: '原行星盘', scaleAu: '0.8 AU', minTotal: 0,
    dot: '#fb923c', nextHint: '单场 5M 凝聚气态巨星', nextMin: 5_000_000, nextLabel: '气态巨星轨 · 5M',
    camBoost: 1.06, starScale: 0.66, orbits: [0.46, 0.72],
  },
  {
    era: 1, roman: 'II', name: '初成行星系', scaleAu: '4.5 AU', minTotal: 8_000_000,
    dot: '#fde047', nextHint: '单场 20M 解锁环状巨星', nextMin: 20_000_000, nextLabel: '环状巨星轨 · 20M',
    camBoost: 1.02, starScale: 0.85, orbits: [0.46, 0.66, 0.86],
  },
  {
    era: 2, roman: 'III', name: '巨星帝国', scaleAu: '18 AU', minTotal: 60_000_000,
    dot: '#fbbf24', nextHint: '单场 50M 晋升伴恒星', nextMin: 50_000_000, nextLabel: '伴恒星轨 · 50M',
    camBoost: 1.0, starScale: 1.0, orbits: [0.46, 0.63, 0.80, 0.96],
  },
  {
    era: 3, roman: 'IV', name: '超巨星核', scaleAu: '64 AU', minTotal: 400_000_000,
    dot: '#7dd3fc', nextHint: '', nextMin: 0, nextLabel: '',
    camBoost: 1.0, starScale: 1.12, orbits: [0.46, 0.63, 0.80, 0.96],
  },
];

const types=['海洋星','条纹气态星','冰封星','熔岩星','环状巨行星','沙漠星','伴恒星'];
const palettes=[
  [0x071d48,0x0877ab,0x55dbd1,0x46855d,0xf6edbe],
  [0x452761,0xb06861,0xe8a876,0xffdfb0,0x8f4148],
  [0x182868,0x447ec7,0x8bd2eb,0xe2ffff,0x9baaff],
  [0x160e21,0x382032,0x7a3e36,0xff622e,0xffe68c],
  [0x2c245c,0x8264a3,0xe3a7be,0xf3d9a7,0xffefd5],
  [0x472836,0xb55a41,0xe49851,0xf7d390,0xb87a45],
  [0x280b18,0x9c3228,0xff9d42,0xffd670,0xfff8dc]
];
const terrestrialTypes = [0, 2, 3, 5];
const terrestrialSubNames = { 0: '海洋类地星', 2: '冰封类地星', 3: '熔岩类地星', 5: '沙漠类地星' };

export function classifyCelestialTier(fresh) {
  const f = Math.max(0, Number(fresh) || 0);
  for (let i = CELESTIAL_TIERS.length - 1; i >= 0; i--) {
    if (f >= CELESTIAL_TIERS[i].min) return CELESTIAL_TIERS[i];
  }
  return CELESTIAL_TIERS[0];
}

export function resolveGalaxyEra(totalFresh, peakFresh = 0) {
  const tot = Math.max(0, Number(totalFresh) || 0);
  const pk = Math.max(0, Number(peakFresh) || 0);
  if (tot >= 400_000_000) return GALAXY_ERAS[3];
  if (tot >= 60_000_000 || pk >= 20_000_000) return GALAXY_ERAS[2];
  if (tot >= 8_000_000 || pk >= 5_000_000) return GALAXY_ERAS[1];
  return GALAXY_ERAS[0];
}

// Absolute logarithmic mass-to-radius mapping (base CSS px at mid=1, zoom=1).
// Steep dynamic range: 177k asteroid (~10px) -> 1.4M terrestrial (~19px) -> 11M gas giant (~30px) -> 45M ringed (~40px) -> 107M companion star (~47px).
function absRadiusPx(fresh) {
  const f = Math.max(10_000, Number(fresh) || 0);
  const u = clamp((Math.log10(f) - 4.0) / 4.2, 0, 1.06);
  return 4.0 + 42.0 * Math.pow(u, 1.55);
}

export function planet(id, fresh = null){
  let seed=2166136261;
  for(const c of String(id)) seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const name='霜云暮海烬澄金绯青曜岚苍银远珀璃'[seed%16]+
    '岬湾屿环弦川潮砂鲸原羽穹石岫星舟'[seed>>>8&15]+' · '+seed.toString(36).toUpperCase().padStart(7,'0').slice(-5);

  if (fresh === null || fresh === undefined) {
    // Legacy 1-arg callers (e.g. live_stage3d thumbnails) stay safely within terrestrial worlds.
    const type = terrestrialTypes[(seed >>> 12) % terrestrialTypes.length];
    return { seed, name, type, tier: 3, isComet: false, kind: terrestrialSubNames[type], tierLabel: '类地行星' };
  }

  const meta = classifyCelestialTier(fresh);
  const tier = meta.tier;
  let type = 2;
  let kind = meta.label;
  let isComet = false;

  if (tier === 0) {
    type = 2;
    kind = '星尘微光';
  } else if (tier === 1) {
    isComet = ((seed >>> 11) & 1) === 1;
    type = isComet ? 2 : 5;
    kind = isComet ? '冰彗星' : '小行星';
  } else if (tier === 2) {
    type = ((seed >>> 12) & 1) === 1 ? 2 : 5;
    kind = ((seed >>> 12) & 1) === 1 ? '冰壳矮行星' : '陨坑矮行星';
  } else if (tier === 3) {
    type = terrestrialTypes[(seed >>> 12) % terrestrialTypes.length];
    kind = terrestrialSubNames[type];
  } else if (tier === 4) {
    type = 1;
    kind = '风暴气态巨星';
  } else if (tier === 5) {
    type = 4;
    kind = '环状超级巨星';
  } else {
    type = 6;
    kind = '炽热伴恒星';
  }
  return { seed, name, type, tier, isComet, kind, tierLabel: meta.label };
}

function conversations(data){
  const byId=new Map();
  for(const arr of [data.convIndex,data.topConvs,data.liveSessions?.sessions,Object.values(data.convDetails||{})]){
    if(!Array.isArray(arr))continue;
    for(const it of arr){
      const id=String(it?.id||'');
      if(!/^[A-Za-z0-9_-]{6,64}$/.test(id))continue;
      const prev=byId.get(id);
      if(!prev){
        byId.set(id,it);
      }else if(Number(it.subConvsCount||0)>Number(prev.subConvsCount||0)){
        byId.set(id,{...prev,subConvsCount:Number(it.subConvsCount)});
      }
    }
  }
  for(const tp of data.swarm?.topParents||[]){
    const id=String(tp?.id||''),cnt=Number(tp?.children||0);
    const prev=byId.get(id);
    if(prev&&cnt>Number(prev.subConvsCount||0))byId.set(id,{...prev,subConvsCount:cnt});
  }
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
  return Array.from(conversations(data),([id,it])=>{
    const fresh=Math.max(0,Number(it.fresh)||0);
    return {...it,id,fresh,...planet(id,fresh)};
  }).sort((a,b)=>b.fresh-a.fresh||a.id.localeCompare(b.id));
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
    im.data[l]=3+m*(35+u*156);im.data[l+1]=7+m*(155-u*74);im.data[l+2]=18+m*(211);
    for(let k=0;k<3;k++)im.data[l+k]*=1-dust;
    im.data[l+3]=255;
  }
  layer.putImageData(im,0,0);c.drawImage(layer.canvas,0,0,w,h);releaseCanvas(layer);
  c.globalCompositeOperation='lighter';
  const sky=emission();
  if(sky.naturalWidth){
    const sw=sky.width*.57,sh=Math.min(sky.height,sw*h/w);
    c.save();c.globalAlpha=quiet?.53:.36;
    c.drawImage(sky,sky.width*.15,(sky.height-sh)*.5,sw,sh,0,0,w,h);
    c.restore();
  }
  for(let i=0;i<w*h/(quiet?280:70);i++){
    const x=rng()*w,y=(i%2?rng():.74-.47*x/w+(rng()+rng()+rng()-1.5)*.19)*h;
    const a=rng()**(quiet?13:7),sz=.32+a*1.04;
    c.fillStyle=i%6===0?'#ffca93':'#b5dafa';c.globalAlpha=.18+.68*a;c.fillRect(x,y,sz,sz);
    if(a>.95)glow(c,x,y,5,'#76bfff',.46);
    if(a>.995){c.fillRect(x-4,y,9,.45);c.fillRect(x,y-4,.45,9)}
  }
  return c.canvas;
}

function nightSky(w,h,eraIdx=2){
  const sky=bitmap(w,h),rng=random(1582+eraIdx*71);
  const g=sky.createRadialGradient(.46*w,.48*h,0,w*.5,h*.5,w*.64);
  if (eraIdx === 0) {
    // Era I: warm dusty nursery molecular cloud backdrop
    g.addColorStop(0,'#17111a');g.addColorStop(.48,'#0a0e1a');g.addColorStop(1,'#02050c');
  } else if (eraIdx === 3) {
    // Era IV: deep luminous blue-indigo galactic core backdrop
    g.addColorStop(0,'#0e1f3d');g.addColorStop(.5,'#060f22');g.addColorStop(1,'#02040b');
  } else {
    g.addColorStop(0,'#0b1829');g.addColorStop(.53,'#060e1d');g.addColorStop(1,'#02050d');
  }
  sky.fillStyle=g;sky.fillRect(0,0,w,h);
  const tones=eraIdx===0?['#ffd6ad','#ffe9c7','#a8c8f0','#e7b698','#f5f0e8']:['#c2e6ff','#fce6bd','#638fc9','#adcaff','#f1fbff'];
  const starDiv=eraIdx===0?620:eraIdx===3?380:480;
  for(let i=0;i<w*h/starDiv;i++){
    const x=w*rng(),y=h*rng(),t=rng()**8;
    const r=.32+.89*t,col=tones[i%5];
    sky.globalAlpha=.13+.63*t;
    sky.fillStyle=col;sky.beginPath();sky.arc(x,y,r,0,tau);sky.fill();
    if(t>.81)glow(sky,x,y,r*5,col,.22);
  }
  return sky.canvas;
}

// Era-aware central star renderer:
//   0 = Protostar embryo (warm amber + delicate bipolar jets)
//   1 = Young yellow-white main-sequence star (crisp, calm)
//   2 = High-energy golden giant (full solar prominences)
//   3 = Blue-white supergiant galactic core (dual cyan-gold corona + flares)
function bakeCentralStar(eraIdx){
  const baked=bitmap(768,768);
  const c=baked,x=384,y=384,r=eraIdx===0?34:eraIdx===1?42:eraIdx===2?48:54;
  c.save();c.translate(x,y);c.scale(r,r);
  c.globalCompositeOperation='lighter';

  if (eraIdx === 0) {
    // Delicate bipolar protostellar jets perpendicular to disk plane
    for (const dir of [-1, 1]) {
      const jet = c.createLinearGradient(0, dir * 0.9, 0, dir * 6.8);
      jet.addColorStop(0, 'rgba(255,186,112,0.52)');
      jet.addColorStop(0.35, 'rgba(138,205,255,0.22)');
      jet.addColorStop(1, 'rgba(120,185,255,0)');
      c.fillStyle = jet;
      c.beginPath();
      c.moveTo(-0.18, dir * 0.85);
      c.lineTo(0.18, dir * 0.85);
      c.lineTo(0.62, dir * 6.8);
      c.lineTo(-0.62, dir * 6.8);
      c.closePath();
      c.fill();
    }
    const halo=c.createRadialGradient(0,0,.7,0,0,7.2);
    for(const [d,v] of [[0,'#ff9b4ad8'],[.12,'#e86f2d68'],[.36,'#b9491c28'],[.72,'#6e2c140e'],[1,'#3a120800']])halo.addColorStop(d,v);
    c.fillStyle=halo;c.fillRect(-7.5,-7.5,15,15);
  } else if (eraIdx === 1) {
    const halo=c.createRadialGradient(0,0,.85,0,0,7.2);
    for(const [d,v] of [[0,'#ffe19ce0'],[.08,'#ffbd5970'],[.28,'#ff983b24'],[.65,'#c967220a'],[1,'#8a411000']])halo.addColorStop(d,v);
    c.fillStyle=halo;c.fillRect(-7.5,-7.5,15,15);
    const rng=random(914);
    for(let i=0;i<110;i++){
      const a=rng()*tau,rr=1.06+rng()**3*.65;
      c.strokeStyle='rgba(255,214,132,'+(.05+rng()*.11)+')';
      c.lineWidth=.016+rng()*.02;c.beginPath();c.moveTo(Math.cos(a),Math.sin(a));
      c.quadraticCurveTo(Math.cos(a+.08)*rr,Math.sin(a+.08)*rr,Math.cos(a+.16),Math.sin(a+.16));c.stroke();
    }
  } else if (eraIdx === 2) {
    const halo=c.createRadialGradient(0,0,.92,0,0,8);
    for(const [d,v] of [[0,'#ffb557f7'],[.04,'#ff812b9f'],[.14,'#ff792844'],[.34,'#ff6b2021'],[.67,'#dc51210a'],[1,'#ac451000']])halo.addColorStop(d,v);
    c.fillStyle=halo;c.fillRect(-8,-8,16,16);
    const rng=random(915);
    for(let i=0;i<420;i++){
      const a=rng()*tau,rr=1.09+rng()**4*1.7;
      c.strokeStyle='rgba(255,174,73,'+(.06+rng()*.17)+')';
      c.lineWidth=.018+rng()*.026;c.beginPath();c.moveTo(Math.cos(a),Math.sin(a));
      c.quadraticCurveTo(Math.cos(a+.1)*rr,Math.sin(a+.1)*rr,Math.cos(a+.21),Math.sin(a+.21));c.stroke();
    }
  } else {
    // Era IV: radiant blue-white supergiant galactic core with diffraction rays
    const halo=c.createRadialGradient(0,0,.85,0,0,7.2);
    for(const [d,v] of [[0,'#e8f8ffff'],[.06,'#7dd3fcc4'],[.18,'#38bdf858'],[.38,'#6366f124'],[.7,'#3b82f60c'],[1,'#1e3a8a00']])halo.addColorStop(d,v);
    c.fillStyle=halo;c.fillRect(-7.5,-7.5,15,15);
    for (const rot of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const len = rot === 0 || rot === Math.PI / 2 ? 5.8 : 3.4;
      const gRay = c.createLinearGradient(-len, 0, len, 0);
      gRay.addColorStop(0, 'rgba(125,211,252,0)');
      gRay.addColorStop(0.45, 'rgba(224,242,254,0.38)');
      gRay.addColorStop(0.5, 'rgba(255,255,255,0.72)');
      gRay.addColorStop(0.55, 'rgba(224,242,254,0.38)');
      gRay.addColorStop(1, 'rgba(125,211,252,0)');
      c.save();c.rotate(rot);c.fillStyle=gRay;c.fillRect(-len, -0.055, len*2, 0.11);c.restore();
    }
    const rng=random(919);
    for(let i=0;i<360;i++){
      const a=rng()*tau,rr=1.1+rng()**3.6*1.9;
      c.strokeStyle=i%3?'rgba(125,211,252,'+(.07+rng()*.18)+')':'rgba(253,230,138,'+(.06+rng()*.14)+')';
      c.lineWidth=.018+rng()*.026;c.beginPath();c.moveTo(Math.cos(a),Math.sin(a));
      c.quadraticCurveTo(Math.cos(a+.11)*rr,Math.sin(a+.11)*rr,Math.cos(a+.22),Math.sin(a+.22));c.stroke();
    }
  }

  c.globalCompositeOperation='source-over';
  const diskGrad=c.createRadialGradient(-.17,-.14,0,0,0,1);
  if (eraIdx === 0) {
    diskGrad.addColorStop(0,'#fff3d6');diskGrad.addColorStop(.55,'#ffb86b');diskGrad.addColorStop(.88,'#d95c26');diskGrad.addColorStop(1,'#ff944d');
  } else if (eraIdx === 3) {
    diskGrad.addColorStop(0,'#ffffff');diskGrad.addColorStop(.58,'#e0f6ff');diskGrad.addColorStop(.88,'#7dd3fc');diskGrad.addColorStop(1,'#bae6fd');
  } else {
    diskGrad.addColorStop(0,'#fffff5');diskGrad.addColorStop(.69,'#fff6c3');diskGrad.addColorStop(.94,'#ffcb6d');diskGrad.addColorStop(1,'#ffedbe');
  }
  c.fillStyle=diskGrad;c.beginPath();c.arc(0,0,1,0,tau);c.fill();c.clip();
  const rng2=random(925+eraIdx);
  for(let j=0;j<360;j++){
    c.fillStyle=eraIdx===3?(j%2?'#38bdf838':'#ffffff70'):eraIdx===0?(j%2?'#9a2e1040':'#ffd89c55'):(j%2?'#ff9c2530':'#fffcdb68');
    c.fillRect(rng2()*2-1,rng2()*2-1,.022+rng2()*.081,.024+rng2()*.046);
  }
  c.restore();
  return baked.canvas;
}

// Bake an offscreen disk texture for Era I (protoplanetary dust disk), Era II (Kuiper belt), or Era IV (spiral nebula arms).
function bakeEraDisk(eraIdx) {
  if (eraIdx === 2) return null;
  const dim = 768, half = 384, unit = 320;
  const b = bitmap(dim, dim);
  b.translate(half, half);
  const rng = random(4201 + eraIdx * 37);

  if (eraIdx === 0) {
    // Era I: lush translucent warm-amber / deep-indigo protoplanetary dust disk + planetesimal pebbles
    const bands = [
      [0.24, 0.44, 'rgba(251,146,60,0.13)'],
      [0.42, 0.64, 'rgba(245,158,11,0.095)'],
      [0.62, 0.85, 'rgba(96,165,250,0.085)'],
      [0.82, 1.02, 'rgba(148,163,184,0.05)'],
    ];
    for (const [r0, r1, col] of bands) {
      b.beginPath();
      b.arc(0, 0, unit * (r0 + r1) * 0.5, 0, tau);
      b.lineWidth = unit * (r1 - r0);
      b.strokeStyle = col;
      b.stroke();
    }
    // Concentric dust striations + orbiting micro-pebbles (gives young systems museum-grade texture)
    for (let i = 0; i < 42; i++) {
      const rr = unit * (0.22 + rng() * 0.78);
      const a0 = rng() * tau, span = 0.45 + rng() * 2.1;
      b.beginPath();
      b.arc(0, 0, rr, a0, a0 + span);
      b.lineWidth = 0.7 + rng() * 1.8;
      b.strokeStyle = i % 3 === 0 ? 'rgba(253,186,116,0.16)' : 'rgba(147,197,253,0.12)';
      b.stroke();
    }
    for (let i = 0; i < 520; i++) {
      const rr = unit * (0.20 + Math.pow(rng(), 0.78) * 0.84);
      const a = rng() * tau;
      const sz = 0.5 + Math.pow(rng(), 3) * 1.8;
      b.fillStyle = i % 4 === 0 ? '#fed7aa' : i % 3 === 0 ? '#bae6fd' : '#cbd5e1';
      b.globalAlpha = 0.14 + rng() * 0.46;
      b.beginPath();
      b.arc(Math.cos(a) * rr, Math.sin(a) * rr, sz, 0, tau);
      b.fill();
    }
    b.globalAlpha = 1;
  } else if (eraIdx === 1) {
    // Era II: faint cleared inner dust + crisp outer Kuiper asteroid ring
    for (let i = 0; i < 360; i++) {
      const rr = unit * (0.78 + rng() * 0.24);
      const a = rng() * tau;
      const sz = 0.55 + Math.pow(rng(), 3) * 1.5;
      b.fillStyle = i % 3 === 0 ? '#bae6fd' : '#94a3b8';
      b.globalAlpha = 0.12 + rng() * 0.36;
      b.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, sz, sz);
    }
    b.globalAlpha = 1;
  } else if (eraIdx === 3) {
    // Era IV: subtle luminous two-arm galactic spiral mist
    b.globalCompositeOperation = 'lighter';
    for (let arm = 0; arm < 2; arm++) {
      const baseAngle = arm * Math.PI;
      for (let i = 0; i < 95; i++) {
        const t = i / 94;
        const rr = unit * (0.18 + t * 0.92);
        const a = baseAngle + t * 2.65 + (rng() - 0.5) * 0.28;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        const rad = 16 + t * 34;
        const col = i % 3 === 0 ? '#6366f1' : '#38bdf8';
        glow(b, px, py, rad, col, 0.032 * (1 - t * 0.55));
      }
    }
  }
  return b.canvas;
}

function phaseMask(){
  const s=192,c=bitmap(s,s),im=c.createImageData(s,s);
  for(let i=0;i<s*s;i++){
    const x=(i%s+.5)*2/s-1,y=(Math.floor(i/s)+.5)*2/s-1,l=1-x*x-y*y;
    if(l<0)continue;
    const z=Math.sqrt(l),a=.94*x+.36*z,rim=(1-z)**2.3;
    const sun=Math.max(0,a),shade=clamp(.48-a*1.86,0,1);
    const alpha=clamp(.88*shade+.2*(1-sun)+rim*.44,.001,.96);
    const edge=rim*(.09+.85*sun);
    im.data.set([3+edge*250/alpha,8+edge*224/alpha,20+edge*202/alpha,255*alpha*clamp(l*78,0,1)],i*4);
  }
  c.putImageData(im,0,0);return c.canvas;
}

// Bespoke procedural renderer for Tier 1 minor bodies (jagged rocky asteroids & icy comets with ion tails).
function drawMinorBody(c, p, x, y, r, tailAngle = -0.5, clock = 0) {
  const rng = random(identity(p.id) ^ 0x51a7);
  c.save();
  c.translate(x, y);

  if (p.isComet) {
    // Luminous twin comet tail pointing radially away from the central star
    const tailLen = clamp(r * 5.2, 24, 68);
    c.save();
    c.rotate(tailAngle);
    c.globalCompositeOperation = 'lighter';
    // Narrow straight cyan ion tail
    const ion = c.createLinearGradient(0, 0, tailLen, 0);
    ion.addColorStop(0, 'rgba(186,246,255,0.82)');
    ion.addColorStop(0.28, 'rgba(56,189,248,0.42)');
    ion.addColorStop(1, 'rgba(56,189,248,0)');
    c.fillStyle = ion;
    c.beginPath();
    c.moveTo(0, -r * 0.42);
    c.lineTo(tailLen, -r * 0.12);
    c.lineTo(tailLen, r * 0.12);
    c.lineTo(0, r * 0.42);
    c.closePath();
    c.fill();
    // Broader slightly curved dusty white-amber tail
    const dust = c.createLinearGradient(0, 0, tailLen * 0.76, r * 0.8);
    dust.addColorStop(0, 'rgba(255,244,214,0.45)');
    dust.addColorStop(0.45, 'rgba(186,230,253,0.16)');
    dust.addColorStop(1, 'rgba(148,163,184,0)');
    c.fillStyle = dust;
    c.beginPath();
    c.moveTo(0, -r * 0.35);
    c.quadraticCurveTo(tailLen * 0.38, r * 0.25, tailLen * 0.78, r * 0.95);
    c.lineTo(tailLen * 0.72, -r * 0.05);
    c.closePath();
    c.fill();
    // Coma glow
    glow(c, 0, 0, r * 2.4, '#7dd3fc', 0.48);
    c.restore();

    // Crisp icy nucleus
    const nuc = c.createRadialGradient(-r * 0.22, -r * 0.22, 0, 0, 0, r * 0.78);
    nuc.addColorStop(0, '#ffffff');
    nuc.addColorStop(0.55, '#bae6fd');
    nuc.addColorStop(1, '#38bdf8');
    c.fillStyle = nuc;
    c.beginPath();
    c.arc(0, 0, Math.max(2.6, r * 0.72), 0, tau);
    c.fill();
  } else {
    // Irregular jagged rocky asteroid with craters & sunlit limb (never a smooth planet sphere!)
    const spin = ((p.seed & 255) / 255) * tau + clock * 0.22;
    const verts = 13;
    const pts = [];
    for (let i = 0; i < verts; i++) {
      const a = (i / verts) * tau;
      const jag = 0.68 + rng() * 0.42;
      const stretchX = i % 2 === 0 ? 1.14 : 0.92;
      pts.push([Math.cos(a) * r * jag * stretchX, Math.sin(a) * r * jag * 0.84]);
    }
    c.rotate(spin);
    c.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
    c.closePath();

    // Directional rock shading toward central star
    const sunDir = tailAngle + Math.PI - spin;
    const gx = Math.cos(sunDir) * r * 0.6, gy = Math.sin(sunDir) * r * 0.6;
    const rg = c.createRadialGradient(gx, gy, r * 0.1, 0, 0, r * 1.15);
    rg.addColorStop(0, '#e7ded2');
    rg.addColorStop(0.52, '#8b8178');
    rg.addColorStop(1, '#26242a');
    c.fillStyle = rg;
    c.fill();
    c.lineWidth = 0.75;
    c.strokeStyle = 'rgba(226,232,240,0.34)';
    c.stroke();

    // Subtle micro-craters
    c.clip();
    for (let k = 0; k < 3; k++) {
      const cx0 = (rng() - 0.5) * r * 0.9, cy0 = (rng() - 0.5) * r * 0.7;
      const cr = Math.max(1.1, r * (0.14 + rng() * 0.16));
      c.fillStyle = 'rgba(15,23,42,0.42)';
      c.beginPath();
      c.arc(cx0, cy0, cr, 0, tau);
      c.fill();
    }
  }
  c.restore();
}

export function disk(c,img,p,x,y,r,unlit=false,opts={}){
  if (p?.tier === 1) {
    drawMinorBody(c, p, x, y, r, opts.tailAngle ?? -0.5, opts.clock ?? 0);
    return;
  }
  const ringOpen = opts.ringOpen ?? 1;
  const hasRing = p.type === 4;
  c.save();c.translate(x,y);c.rotate(((identity(p.id)>>>19)%49-24)*.029);

  const ring=a=>{
    if(!hasRing || ringOpen <= 0.02)return;
    for(let i=0;i<10;i++){
      if(i===5)continue; // Cassini division
      const baseT = 1.17 + i * (0.041 + 0.014 * ((p.seed >>> 6) % 14) / 14);
      const t = r * (1 + (baseT - 1) * ringOpen);
      c.beginPath();c.ellipse(0,0,t,t*(.16+(p.seed%19)*.011),0,a,a+Math.PI);
      c.lineWidth=Math.max(.45,r*.044);
      c.strokeStyle=i%4?'#ecd3ac94':'#b6bac786';
      c.stroke();
    }
  };

  if (p.type === 6) {
    // True companion star: blazing plasma corona + solar flare prominence loops (no planetary ring!)
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(c, 0, 0, r * 2.25, '#ff9d42', 0.44);
    glow(c, 0, 0, r * 1.48, '#fff2b2', 0.40);
    const frng = random(p.seed ^ 0x6f1a);
    for (let f = 0; f < 44; f++) {
      const a0 = frng() * tau, reach = r * (1.07 + Math.pow(frng(), 2.6) * 0.44);
      c.strokeStyle = f % 2 ? 'rgba(255,214,122,0.34)' : 'rgba(255,148,77,0.28)';
      c.lineWidth = Math.max(0.5, r * 0.026);
      c.beginPath();
      c.moveTo(Math.cos(a0) * r * 0.96, Math.sin(a0) * r * 0.96);
      c.quadraticCurveTo(Math.cos(a0 + 0.14) * reach, Math.sin(a0 + 0.14) * reach, Math.cos(a0 + 0.28) * r * 0.96, Math.sin(a0 + 0.28) * r * 0.96);
      c.stroke();
    }
    c.restore();
  }

  ring(Math.PI);
  c.drawImage(img,-r,-r,r*2,r*2);

  if(!unlit && p.tier !== 2){
    const limb=c.createLinearGradient(-r,-r,r,r);
    if (p.type === 6) {
      limb.addColorStop(0,'#fffce6ff');limb.addColorStop(.52,'#ffb85ca8');limb.addColorStop(1,'#ff7a2e22');
    } else {
      limb.addColorStop(0,'#f5fcffed');limb.addColorStop(.52,'#96daff4c');limb.addColorStop(1,'#86c7ff00');
    }
    c.strokeStyle=limb;c.lineWidth=Math.max(.55,r*.018);
    c.beginPath();c.arc(0,0,r*.987,0,tau);c.stroke();
  }
  ring(0);
  c.restore();
}

// Bake rings and axial tilt only once per texture resolution (Tier 2..6 spherical bodies).
function sprite(p,size,ringOpen=1){
  const scale=(p.type===4||p.type===6)?2.1:1;
  const dim=Math.round(size*scale);
  const layer=bitmap(dim,dim);
  const texture=surface(p,size,p.type===6?false:true);
  disk(layer,texture,p,dim/2,dim/2,size/2,p.type!==6,{ringOpen});
  releaseCanvas(texture);
  return {image:layer.canvas,scale};
}

// Draw real orbiting subagent moons (back pass before planet, front pass after planet).
function drawSubagentMoons(c, p, x, y, r, clock, frontPass) {
  const subs = Math.min(6, Math.max(0, Number(p.subConvsCount) || 0));
  if (!subs) return;
  const baseTilt = ((identity(p.id) >>> 15) % 21 - 10) * 0.032;
  c.save();
  c.translate(x, y);
  c.rotate(baseTilt);
  for (let m = 0; m < subs; m++) {
    const orbitR = r * ((p.type === 4 || p.type === 6 ? 1.56 : 1.32) + m * 0.20);
    const flat = 0.28 + (m % 3) * 0.08;
    const speed = 0.65 + (m % 4) * 0.24;
    const phase = ((p.seed >>> (m * 3)) & 31) * 0.21 + clock * speed;
    const sn = Math.sin(phase);
    const isFront = sn >= 0;
    if (isFront !== frontPass) continue;

    // Hair-thin orbital arc for the outermost 2 moons
    if (frontPass && m < 2) {
      c.beginPath();
      c.ellipse(0, 0, orbitR, orbitR * flat, 0, 0, tau);
      c.lineWidth = 0.55;
      c.strokeStyle = 'rgba(125,211,252,0.18)';
      c.stroke();
    }
    const mx = Math.cos(phase) * orbitR;
    const my = sn * orbitR * flat;
    const mr = clamp(r * 0.095, 1.5, 3.2);
    glow(c, mx, my, mr * 3.2, '#7dd3fc', 0.42);
    c.fillStyle = '#e0f2fe';
    c.beginPath();
    c.arc(mx, my, mr, 0, tau);
    c.fill();
  }
  c.restore();
}

export function bindBattlePileCanvas(scope,data,{state,selectedId,colorMode='cosmic',onSelectConv,onOpenConv,playDrop,onDropPlayed}={}){

  const canvas=scope?.querySelector('[data-battle-pile]');
  if(!canvas)return;
  const c=canvas.getContext('2d',{alpha:false}),stage=canvas.parentNode,items=worlds(data);
  const starredSet = new Set(Object.keys(state?.starredConvs || data?.prefs?.starredConvs || {}));
  const totalFreshAll = Number(data?.summary?.totalFresh || 0) || items.reduce((s, p) => s + p.fresh, 0);
  const peakAll = items[0]?.fresh || 0;
  const era = resolveGalaxyEra(totalFreshAll, peakAll);

  const showAllTopLabels = Boolean(state?.starLabels);
  if (state?.appRef) {
    ensureRelief(state.appRef).then((ok) => {
      if (ok && canvas.isConnected) {
        cache.forEach((v) => releaseCanvas(v?.image));
        cache.clear();
        detailKey = '';
        redraw?.();
      }
    });
  }
  const q=s=>scope.querySelector(s),revealed=isModuleRevealed(state,'sec-eng-convs');
  const select=q('.star-select'),caption=q('.star-caption'),legend=q('[data-bp-legend]');
  const index=new Map(items.map((p,i)=>{
    p.rank=i+1;
    p.search=(p.name+' '+p.kind+' '+(revealed?p.title||'':'')).toLowerCase();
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
    const subTag=next&&Number(next.subConvsCount||0)>0?`${next.subConvsCount} 颗子代理卫星`:'';
    caption.textContent=next?(next===active?'↗ 透视':'预览')+'   ·   '+[next.name,next.kind,fmtNum(next.fresh)+' Token',subTag,revealed?next.title:''].filter(Boolean).join('   /   '):'';
  }
  const search=q('.star-find'),pager=q('.star-pager'),pageSize=512;
  let matches=items,page=0,far=null,view=null;
  function options(){
    const pages=Math.max(1,Math.ceil(matches.length/pageSize));
    page=clamp(page,0,pages-1);
    const node=document.createDocumentFragment();
    node.append(new Option(matches===items?'全部星体 · '+items.length:'匹配星体 · '+matches.length,''));
    for(const p of matches.slice(page*pageSize,(page+1)*pageSize)){
      const title=revealed?'  '+String(p.title||'').slice(0,48):'';
      node.append(new Option('#'+p.rank+'  '+p.name+' ['+p.kind+']  '+fmtNum(p.fresh)+title,p.id));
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
    date.textContent=n?timeline[n-1].day||'日期未知':'初始星盘';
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
    reset(); zoom=.86; birth=2; replay=true; elapsed=0;
    panel.hidden=false;trigger.setAttribute('aria-pressed','true');
    info(null);setPosition(0);setRunning(true);redraw();
  }

  function updateLegend(){
    releaseCanvas(far);releaseCanvas(layer);far=layer=null;
    const tierCounts = CELESTIAL_TIERS.map(() => 0);
    items.forEach((p,i)=>{
      tierCounts[p.tier ?? 0]++;
      p.col = colorMode==='cosmic'
        ? (CELESTIAL_TIERS[p.tier ?? 0]?.color || '#7dd3fc')
        : resolveSphereColor(p,i,'dark',colorMode);
    });
    const groups = colorMode==='cosmic'
      ? CELESTIAL_TIERS.slice().reverse().map((t)=>({label:t.label,count:tierCounts[t.tier],color:t.color}))
      : summarizeSphereLegend(items,'dark',colorMode);
    legend.replaceChildren();
    for(const g of groups.filter(g=>g.count)){
      const span=document.createElement('span'),dot=document.createElement('i');
      span.className='bp-stat';dot.className='bp-dot';dot.style.background=g.color;
      span.append(dot,g.label+' '+g.count);legend.append(span);
    }
  }
  updateLegend();

  const peak=Math.max(1,items[0]?.fresh||0);
  // Only bodies >= 80k (Tier 1+) render as sculpted orbital bodies; tiny <80k chats stay sparkling dust.
  // For small accounts (<=16 convs), display up to 8 bodies >= 80k cleanly on their orbits.
  const maxOrbital = items.length <= 16 ? 8 : 7;
  const nearCount = items.slice(0, maxOrbital).filter(p =>
    p.fresh >= CELESTIAL_TIERS[1].min && (items.length <= 16 || p.fresh >= peak * 0.045)
  ).length;
  canvas.dataset.globes=String(nearCount);
  canvas.dataset.stars=String(items.length-nearCount);
  canvas.dataset.era=String(era.era+1);
  canvas.dataset.maxTier=String(items[0]?.tier ?? 0);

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
      // In Era I protoplanetary disk, keep dust motes concentrated inside the disk plane!
      const r = era.era === 0 ? Math.sqrt(0.08 + 0.92 * rng()) : Math.sqrt(.038+1.57*rng());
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

  let shadow,solar,eraDisk,closeUpLayer,composite,savedKey='';
  // Evenly separated radial & angular orbital slots so 7 giant worlds never collide on screen
  const orbitSlots = [.47,.62,.74,.84,.93,.56,.79,.97];
  const baseAngles = [3.18,0.18,1.42,5.32,2.24,4.28,0.88,3.82];
  // Keplerian proto-dust grains orbiting inside Era I protoplanetary disk (<0.05ms/frame)
  const protoGrains = era.era === 0 ? (() => {
    const grng = random(7703);
    return Array.from({ length: 28 }, (_, idx) => {
      const rr = 0.24 + grng() * 0.72;
      return {
        rr,
        a0: grng() * tau,
        omega: 0.055 / Math.pow(rr, 1.15),
        sz: 0.8 + grng() * 1.4,
        col: idx % 3 === 0 ? '#fdba74' : idx % 2 === 0 ? '#bae6fd' : '#e2e8f0',
      };
    });
  })() : null;

  function drawEraBadge(w, h) {
    const padX = 10, bh = 24;
    const text = `纪元 ${era.roman} · ${era.name} · ${era.scaleAu}${era.nextHint && w >= 520 ? '   |   ' + era.nextHint : ''}`;
    c.save();
    c.font = '600 11px system-ui';
    const tw = c.measureText(text).width;
    const bw = tw + padX * 2 + 14;
    const bx = w - bw - 12;
    const by = h - (replay ? 86 : 12) - bh;
    if (bx > 140 && by > 48) {
      c.fillStyle = 'rgba(4,12,24,0.78)';
      c.strokeStyle = 'rgba(148,189,228,0.22)';
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(bx, by, bw, bh, 999);
      c.fill();
      c.stroke();
      c.fillStyle = era.dot;
      c.beginPath();
      c.arc(bx + 12, by + bh / 2, 3.2, 0, tau);
      c.fill();
      c.fillStyle = '#dbeafe';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(text, bx + 20, by + bh / 2 + 0.5);
    }
    c.restore();
  }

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
    const bw=Math.max(320,Math.round(w*1.48)),bh=Math.max(180,Math.round(h*1.48));
    if(!back||back.width!==bw||back.height!==bh){releaseCanvas(back);back=nightSky(bw,bh,era.era)}
    const topSafe=w<=760?80:46,botSafe=42;
    const availH=Math.max(120,h-topSafe-botSafe);
    const cx=w*.5+dx,cy=topSafe+availH*.5+dy;
    const maxUnitY=(availH*.46)/Math.max(.26,tilt);
    const effZoom=zoom*era.camBoost;
    const unit=Math.min(w*.45,maxUnitY,h*.84)*effZoom;
    const open=1-Math.pow(1-clamp(birth/1.55,0,1),3);
    const mid=Math.min(w,h)/(w<460?570:440);
    points=[];
    const spin=yaw;
    const diskSpin = era.era === 0 || era.era === 3 ? spin + (reduce ? 0 : clock * 0.018) : spin;
    view={cx,cy,rad:unit*open,cs:Math.cos(spin),sn:Math.sin(spin)};

    const bgKey=[w,h,Math.round(cx),Math.round(cy),Math.round(unit*2),Math.round(tilt*200),Math.round(yaw*200),colorMode,replay?shown:-1,Math.round(open*60),era.era].join('/');
    if(bgKey!==savedKey||!composite||composite.canvas.width!==canvas.width||composite.canvas.height!==canvas.height){
      if(!composite||composite.canvas.width!==canvas.width||composite.canvas.height!==canvas.height){
        releaseCanvas(composite);composite=bitmap(canvas.width,canvas.height);
        composite.scale(canvas.width/w,canvas.height/h);
      }
      composite.drawImage(back,0,0,w,h);

      // Era-specific protoplanetary dust disk / Kuiper belt / spiral nebula mist
      if (eraDisk === undefined) eraDisk = bakeEraDisk(era.era);
      if (eraDisk && open > .02) {
        composite.save();
        composite.translate(cx, cy);
        composite.rotate(-.108);
        const dScale = (unit * open) / 320;
        composite.scale(dScale, dScale * tilt);
        composite.rotate(diskSpin);
        composite.drawImage(eraDisk, -384, -384);
        composite.restore();
      }

      // Orbital guide ellipses (plus subtle dashed frontier orbit in Era I/II)
      composite.save();composite.translate(cx,cy);composite.rotate(-.108);
      composite.strokeStyle=era.era===0?'rgba(251,191,132,0.22)':'#99bde43d';
      composite.lineWidth=.72;
      for(const a of era.orbits){
        composite.beginPath();composite.ellipse(0,0,a*unit,a*unit*tilt,0,0,tau);composite.stroke();
      }
      if (era.era <= 1) {
        const outerA = 0.96;
        composite.setLineDash([4, 6]);
        composite.strokeStyle = 'rgba(148,189,228,0.22)';
        composite.lineWidth = 0.78;
        composite.beginPath();
        composite.ellipse(0, 0, outerA * unit, outerA * unit * tilt, 0, 0, tau);
        composite.stroke();
        composite.setLineDash([]);
      }
      composite.restore();

      if(!solar){
        solar = bakeCentralStar(era.era);
      }
      const haloRadius=mid*effZoom*144*era.starScale;
      composite.drawImage(solar,cx-haloRadius,cy-haloRadius,haloRadius*2,haloRadius*2);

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
    c.drawImage(composite.canvas,0,0,w,h);

    // Live Keplerian proto-dust grains drifting inside Era I accretion disk
    if (protoGrains && open > 0.1) {
      const rad = unit * open;
      c.save();
      for (const g of protoGrains) {
        const ang = g.a0 + yaw + (reduce ? 0 : clock * g.omega);
        const gx = Math.cos(ang) * g.rr, gy = Math.sin(ang) * g.rr * tilt;
        const sx = cx + (gx * .994 + gy * .108) * rad;
        const sy = cy + (gy * .994 - gx * .108) * rad;
        c.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(clock * 1.4 + g.a0));
        c.fillStyle = g.col;
        c.beginPath();
        c.arc(sx, sy, g.sz, 0, tau);
        c.fill();
      }
      c.restore();
    }

    if(farItems.length&&open>.01){
      twinkle(w,h,reduce);
      for(const p of new Set([active,hover]))if(p?.rank>nearCount&&(!replay||p.order<=shown))points.push(project(p));
    }

    // Subtle rotation of Era I protoplanetary dust ring shimmer when animating
    const promotions = [];
    for(let i=0;i<nearCount;i++){
      const p=items[i],a=orbitSlots[i % orbitSlots.length];
      if(replay&&p.order>shown)continue;
      const angle=baseAngles[i % baseAngles.length]+yaw+.031*clock+.062*Math.sin(.3*clock+i);
      const z=Math.sin(angle)*a,x=Math.cos(angle)*a,y=z*tilt;
      const rad=unit*open;
      const sx=cx+(x*.994+y*.108)*rad,sy=cy+(y*.994-x*.108)*rad;

      // Absolute mass radius (honest across small and epic accounts!)
      const baseR = absRadiusPx(p.fresh);
      const age = replay ? (elapsed - (p.order - 1) * duration / items.length) : (birth - 0.15 - i * 0.06);
      const isPromoting = (replay && running && !reduce && age >= 0 && age < 1.15)
        || (!replay && !reduce && birth < 1.55 && age >= 0 && age < 0.95);
      const growth = isPromoting
        ? 0.12 + 0.88 * (1 - Math.pow(1 - clamp(age / 0.48, 0, 1), 3))
        : 1;
      const ringOpen = isPromoting && (p.type === 4 || p.type === 6)
        ? 1 - Math.pow(1 - clamp((age - 0.18) / 0.65, 0, 1), 3)
        : 1;

      // Scale planet size strictly by mid * zoom (NOT era.camBoost), preserving true cross-account physical scale!
      const r = clamp(mid * baseR * zoom * (1 + .10 * z), 5.5, 96) * growth;
      if(sx+r*2<0||sx-r*2>w||sy+r*2<0||sy-r*2>h)continue;
      points.push({x:sx,y:sy,r,p,i,z,ringOpen,age,isPromoting});

      if (replay && running && !reduce && p.tier >= 3 && age >= 0.05 && age < 1.05) {
        promotions.push({ x: sx, y: sy, r, p, age });
      }
    }

    // Accretion nova trails & promotion shockwaves during birth replay
    if(replay&&shown&&elapsed<duration){
      for(let j=shown-1;j>=Math.max(0,shown-8);j--){
        const age=(elapsed-j*duration/items.length)/.74;
        if(age>=1||reduce||!running){if(j===shown-1&&shown<items.length){
          const p=timeline[j],it=p.rank>nearCount?project(p):points.find(pt=>pt.p===p);
          if(it)glow(c,it.x,it.y,it.r+12,'#73f9ff',.72);
        }break}
        const p=timeline[j],it=p.rank>nearCount?project(p):points.find(pt=>pt.p===p);
        if(!it)continue;
        const {x,y,r}=it;
        const shockCol = CELESTIAL_TIERS[p.tier ?? 0]?.shock || '#8feaff';
        c.globalAlpha=(1-age)**2;
        glow(c,x,y,r+18,shockCol,.84);
        c.drawImage(flares[p.tint??0],x-17,y-17,34,34);
        c.beginPath();c.arc(x,y,r+3+age*32,0,tau);c.strokeStyle=shockCol;c.lineWidth=p.tier>=5?1.7:1.1;c.stroke();
        if (p.tier >= 5) {
          c.beginPath();c.arc(x,y,r+10+age*48,0,tau);c.strokeStyle=shockCol;c.lineWidth=0.9;c.stroke();
        }
      }
      c.globalAlpha=1;
    }

    points.sort((a,b)=>(a.z??-2)-(b.z??-2));
    const labels=[];
    for(const pt of points){
      const {p,r,x,y,i,ringOpen=1}=pt;
      const lit=(!replay&&p===active)||p===hover, col=p.col;
      if(i>=nearCount){
        c.drawImage(flares[p.tint??0],x-9,y-9,18,18);
        if(lit){
          c.strokeStyle='#9bffda';c.lineWidth=1.1;
          c.beginPath();c.arc(x,y,7,0,tau);c.stroke();
          labels.unshift({p,x,y,r:7,lit});
        }
        continue;
      }

      const azimuth = Math.atan2(cy - y, cx - x);
      // Subagent orbiting moons — back half pass
      drawSubagentMoons(c, p, x, y, r, clock, false);

      if (p.tier === 1) {
        // Tier 1: jagged rocky asteroid or icy comet with tail pointing away from star
        if (lit) glow(c, x, y, r * 2.1, col, 0.36);
        drawMinorBody(c, p, x, y, r, azimuth + Math.PI, clock);
      } else {
        // Tier 2..6: spherical worlds, gas giants, ringed supergiants, and glowing companion stars
        const size=r<26?128:r<46?160:r<70?224:352;
        const ringStep = ringOpen < 0.99 ? Math.round(ringOpen * 12) : 12;
        const key=p.id+':'+size+':'+ringStep;
        if(!cache.has(key)){
          if(cache.size>=18){const old=cache.keys().next().value;releaseCanvas(cache.get(old)?.image);cache.delete(old)}
          cache.set(key,sprite(p,size,ringStep/12));
        }
        if(lit)glow(c,x,y,r*1.68,col,.32);
        const {image,scale}=cache.get(key),radius=r*scale;
        shadow??=phaseMask();
        c.save();c.translate(x,y);
        if (p.tier >= 3) {
          const glowStr = p.tier === 6 ? .36 : p.tier >= 4 ? .28 : .18;
          glow(c,Math.cos(azimuth)*r*.33,Math.sin(azimuth)*r*.33,r*1.31,col,glowStr);
        }
        c.drawImage(image,-radius,-radius,radius*2,radius*2);
        // Companion stars (Tier 6) are self-luminous — never apply dark phase shadow mask!
        if (p.type !== 6) {
          c.rotate(azimuth);c.drawImage(shadow,-r,-r,r*2,r*2);
          if (p.tier >= 3) {
            c.beginPath();c.arc(0,0,r*.99,-1.18,1.18);c.lineWidth=Math.max(.7,r*.024);
            c.strokeStyle=p.tier>=4?'#fff4d6b8':'#dff4ff88';c.stroke();
          }
        }
        c.restore();
      }

      // Subagent orbiting moons — front half pass
      drawSubagentMoons(c, p, x, y, r, clock, true);

      if(starredSet.has(p.id)){
        c.beginPath();c.arc(x,y,r+5.5,0,tau);c.lineWidth=1.8;c.strokeStyle='#fbbf24';c.stroke();
      }
      if(lit||colorMode!=='cosmic'){
        c.beginPath();c.arc(x,y,r+3,0,tau);c.lineWidth=lit?1.8:1.3;c.strokeStyle=lit?'#9bffda':col;c.stroke();
      }
      if(i<(showAllTopLabels?10:5)||lit||starredSet.has(p.id))labels.unshift({p,x,y,r,lit});
    }

    // Transient promotion tier callouts during birth replay
    for (const pr of promotions) {
      const k = clamp((pr.age - 0.05) / 1.0, 0, 1);
      const alpha = k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75;
      const meta = CELESTIAL_TIERS[pr.p.tier];
      if (!meta || alpha <= 0.02) continue;
      c.save();
      c.globalAlpha = alpha;
      c.font = '700 11px system-ui';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const txt = `✦ ${meta.short}`;
      const tw = c.measureText(txt).width + 12;
      const py = pr.y - pr.r - 16 - k * 14;
      c.fillStyle = 'rgba(6,16,32,0.86)';
      c.beginPath();
      c.roundRect(pr.x - tw / 2, py - 9, tw, 18, 9);
      c.fill();
      c.fillStyle = meta.shock;
      c.fillText(txt, pr.x, py);
      c.restore();
    }

    const portrait=closeUp(w,h);
    const occupied=focus?[{x:portrait.x,y:portrait.y+portrait.r*1.24,a:92}]:[];
    c.font='600 11px system-ui';c.textAlign='center';c.textBaseline='middle';
    const blockers=points.filter(v=>v.i<nearCount).map(v=>({x:v.x,y:v.y,r:v.r*((v.p.type===4||v.p.type===6)?1.34:1)}));
    blockers.push({x:cx,y:cy,r:mid*effZoom*1.55*18*era.starScale});
    if(focus)blockers.push(portrait);
    for(const {p,x,y,r,lit} of labels.sort((a,b)=>Number(b.lit)-Number(a.lit))){
      if(focus&&w<620)continue;
      if(!p.shortLabel){
        const text=p.name.split(' · ')[0]+'  '+fmtNum(p.fresh);
        p.shortLabel={text,a:c.measureText(text).width/2+6};
      }
      const {text,a}=p.shortLabel;
      const gap=r*((p.type===4||p.type===6)?1.35:1)+15;
      const places=[[x,y+gap],[x,y-gap],[x+gap+a,y],[x-gap-a,y]];
      if(lit||w<460){
        for(const side of [1,-1])places.push([clamp(x,a+5,w-a-5),y+side*(gap+22)]);
      }
      for(const [xx,yy] of places){
        if(yy>h-(replay?82:42)||yy<topSafe+7||xx<a+4||xx>w-a-4)continue;
        if(occupied.some(b=>Math.abs(b.x-xx)<a+b.a+3&&Math.abs(b.y-yy)<23))continue;
        if(blockers.some(b=>Math.hypot(Math.max(0,Math.abs(b.x-xx)-a),Math.max(0,Math.abs(b.y-yy)-10))<b.r+2))continue;
        occupied.push({x:xx,y:yy,a});
        c.fillStyle=lit?'#0d302ff0':'#030915ad';c.beginPath();c.roundRect(xx-a,yy-10,a*2,20,6);c.fill();
        c.fillStyle=lit?'#a6ffdc':'#e0edff';c.fillText(text,xx,yy);break;
      }
    }

    drawEraBadge(w, h);

    if(focus){
      const k=focus.id;
      const {x,y,r}=portrait;
      if(w<620){
        c.fillStyle='#03061794';c.fillRect(0,0,w,h);
      }
      if (focus.tier === 1) {
        glow(c, x, y, r * 1.9, '#020617', 0.95);
        glow(c, x, y, r * 1.25, focus.isComet ? '#38bdf8' : '#94a3b8', 0.38);
        drawMinorBody(c, focus, x, y, r * 0.62, -0.42, clock);
      } else {
        if(k!==detailKey){releaseCanvas(detail);detailKey=k;detail=surface(focus,448)}
        if(closeUpLayer?.image!==detail){
          releaseCanvas(closeUpLayer?.canvas);
          const l=bitmap(896,896);l.scale(2,2);
          glow(l,224,224,224,'#020617',1);
          glow(l,224,224,148,focus.type===6?'#ff9d42':'#3872a8',.7);
          disk(l,detail,focus,224,224,100);
          closeUpLayer={image:detail,canvas:l.canvas};
        }
        const half=r*2.24;
        c.drawImage(closeUpLayer.canvas,x-half,y-half,2*half,2*half);
      }
      // Authentic subagent moons orbiting the portrait
      const portraitSubs = Math.min(6, Math.max(0, Number(focus.subConvsCount) || 0));
      for (let m = 0; m < portraitSubs; m++) {
        const phase = clock * (0.72 + m * 0.16) + m * (tau / Math.max(1, portraitSubs));
        const satX = x + Math.cos(phase) * r * (1.18 + m * 0.11);
        const satY = y + Math.sin(phase) * r * (0.32 + m * 0.04);
        if (Math.sin(phase) > 0 || Math.abs(Math.cos(phase)) > .82) {
          glow(c, satX, satY, 9, '#7dd3fc', .55);
          c.fillStyle = '#e0f2fe';
          c.beginPath();
          c.arc(satX, satY, 2.7, 0, tau);
          c.fill();
        }
      }
      const badgeTxt = `${focus.name.split(' · ')[0]} · ${focus.kind}`;
      c.font='bold 12px system-ui';
      const bw = Math.max(132, c.measureText(badgeTxt).width + 24);
      c.fillStyle='#050e21dd';c.beginPath();c.roundRect(x-bw/2,y+r*1.24-12,bw,24,10);c.fill();
      c.fillStyle='white';c.fillText(badgeTxt,x,y+r*1.24);
    }else if(detail||closeUpLayer){
      detail=releaseCanvas(detail);
      releaseCanvas(closeUpLayer?.canvas);
      closeUpLayer=null;detailKey='';
    }
    if(!replay)info(hover||active);
    return replay?running:!reduce&&(birth<1.55||'ambient');
  }
  function evictObs(){
    for(const v of cache.values())releaseCanvas(v?.image);
    cache.clear();
    if(flares)for(const flare of flares)releaseCanvas(flare);
    flares=null;
    releaseCanvas(layer);releaseCanvas(far);releaseCanvas(back);
    solar=releaseCanvas(solar);eraDisk=releaseCanvas(eraDisk);shadow=releaseCanvas(shadow);releaseCanvas(detail);releaseCanvas(composite);
    releaseCanvas(closeUpLayer?.canvas);
    layer=far=back=detail=composite=closeUpLayer=null;
    eraDisk=undefined;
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
      const d=Math.hypot(x-it.x,y-it.y)/Math.max(it.r+3,8);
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
    const target=active||hover;
    if(target)onOpenConv?.(target.id,revealed);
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
