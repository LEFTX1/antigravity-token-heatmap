import {skyPalette,disc} from './weather.js';
import {bitmap,releaseCanvas,glow,random,tau,clamp} from './scene.js';
import {LY,AU,UNIVERSE} from './growth.js';
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const rng=random(288);
const grid=Float32Array.from({length:65536},rng);
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y);
  const ix=i&255,jy=(j&255)<<8,ix1=(i+1)&255,jy1=((j+1)&255)<<8;
  const u=x-i,v=y-j,f=u*u*(3-2*u),g=v*v*(3-2*v);
  return (grid[jy+ix]*(1-f)+grid[jy+ix1]*f)*(1-g)+(grid[jy1+ix]*(1-f)+grid[jy1+ix1]*f)*g;
}
function fbm(x,y){
  let a=.52,n=0;
  for(let i=0;i<6;i++){
    n+=a*noise(x,y);const t=x*1.73+y*1.09;y=y*1.73-x*1.09;x=t;a*=.5;
  }
  return n;
}

// Precompute cloud relief, coastal lights, oceans and the day/night boundary.
// The same spherical map is used for the horizon and for the entire planet.
let globe,clouds,sky,moon,orbitDetail,skyBase,skyBaseKey='';
export function releaseAtmosphereCaches(){
  globe=releaseCanvas(globe);clouds=releaseCanvas(clouds);releaseCanvas(sky?.atlas);sky=null;
  moon=releaseCanvas(moon);orbitDetail=releaseCanvas(orbitDetail);
  highCloud=releaseCanvas(highCloud);spiral=releaseCanvas(spiral);
  amberSpiral=releaseCanvas(amberSpiral);web=releaseCanvas(web);
  skyBase=releaseCanvas(skyBase);skyBaseKey='';
  globeJob=cloudJob=null;
}
// Fixed directions on the celestial sphere. The bright and dark lanes follow a
// tilted great circle, with a winding gap between the dense star clouds.
function createStarDome(){
  const rng=random(8821),grain=random(877),points=[];
  const tint=['#b5d6ff','#d7eaff','#eef5ff','#fff8ef','#ffe1b9','#ffca9b'];
  const atlas=bitmap(128,128);
  // Leave transparent gutters so bilinear filtering never samples another star.
  for(let i=0;i<tint.length;i++){
    const x=16+(i%4)*32,y=16+Math.floor(i/4)*32;
    const g=atlas.createRadialGradient(x,y,0,x,y,15);
    for(const [r,a] of [[0,'ff'],[.13,'fa'],[.25,'aa'],[.38,'45'],[.64,'10'],[1,'00']])
      g.addColorStop(r,tint[i]+a);
    atlas.fillStyle=g;atlas.fillRect(x-16,y-16,32,32);
  }
  // A small bank of irregular dust clouds, generated once, not per frame.
  for(let k=0;k<2;k++){
    const im=atlas.createImageData(64,64);
    for(let j=0;j<64;j++)for(let i=0;i<64;i++){
      const u=(i-31.5)/30,v=(j-31.5)/30,idx=4*(j*64+i);
      const n=fbm(i*.115+17*k,j*.115)+.17*(grain()-.5);
      const weight=Math.max(0,1-u*u-v*v);
      im.data[idx]=k?200:135;im.data[idx+1]=k?182:174;im.data[idx+2]=k?173:224;
      im.data[idx+3]=255*weight*weight*clamp(4.25*n-1.44,0,1);
    }
    atlas.putImageData(im,k*64,64);
    atlas.fillStyle=k?'#ffedd7':'#e0edff';
    for(let i=0;i<220;i++){
      const x=grain()+grain()+grain()-1.5,y=grain()+grain()+grain()-1.5;
      const a=1-x*x-y*y;
      if(a<=0)continue;
      atlas.globalAlpha=a*.82;
      atlas.fillRect(k*64+32+x*28,96+y*28,.68,.68);
    }
    atlas.globalAlpha=1;
  }
  function add(x,y,z,size,alpha,col,phase){
    points.push(x,y,z,size,alpha,col,phase);
  }
  // The normal, tangent and binormal form an orthonormal basis for the band.
  function band(a,b,size,alpha,col){
    const l=Math.cos(b),x=Math.sin(a)*l,z=-Math.cos(a)*l,y=Math.sin(b);
    const v=y*Math.cos(.405)-z*Math.sin(.405),w=y*Math.sin(.405)+z*Math.cos(.405);
    add(x*Math.cos(.42)-v*Math.sin(.42),x*Math.sin(.42)+v*Math.cos(.42),w,size,alpha,col,rng()*tau);
  }
  const scatter=()=>rng()+rng()+rng()-1.5;
  for(let i=0;i<420;i++){
    const a=rng()*tau,side=i%2?1:-1;
    const rift=.014*Math.sin(a*11)+.007*Math.sin(a*31);
    const b=rift+side*(.055+.032*Math.sin(a*7)+.058*scatter());
    band(a,b,.09+rng()*.21,.032+.072*rng(),i%5?6:7);
  }
  for(let i=0;i<3300;i++){
    const a=tau*rng(),b=.017*Math.sin(11*a)+(i%2?1:-1)*(.024+Math.abs(scatter())*.16);
    band(a,b,2.85+rng()*1.95,.21+rng()*.40,1+Math.floor(rng()*4));
  }
  for(let i=0;i<4500;i++){
    const a=rng()*tau,y=2*rng()-1,l=Math.sqrt(1-y*y);
    const mag=Math.pow(rng(),5.8),color=Math.floor((rng()+rng())*3);
    add(l*Math.sin(a),y,-l*Math.cos(a),3.1+mag*6.6,.36+.64*Math.sqrt(mag),color,rng()*tau);
  }
  return {atlas:atlas.canvas,points:new Float32Array(points)};
}

function nightVisibility({day,dusk,cover}){
  return (1-day)*(1-dusk)*(1-cover);
}

export function starsVisible(alt,pitch,weather){
  return (alt>11220 || nightVisibility(weather)>.012) &&
    (alt>60000 || pitch<Math.atan(.5/1.02));
}

// Match the camera basis used by the tree. Translation has no parallax at infinity.
function projectStars(c,w,h,yaw,pitch,t,weather,thin,orbital){
  const night=nightVisibility(weather);
  const strength=Math.max(thin,night);
  if(strength<.012)return;
  const {points:p,atlas}=sky??=createStarDome();
  const sa=Math.sin(yaw),ca=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const focal=h*1.02,halfW=w*.5,halfH=h*.5;
  const pixel=clamp(h/560,.9,1.22);
  c.save();c.globalCompositeOperation='lighter';
  for(let i=0;i<p.length;i+=7){
    const y=p[i+1];
    if(y<=.008&&orbital===0)continue;
    const axis=-sa*p[i]-ca*p[i+2],depth=axis*cp-y*sp;
    if(depth<.15)continue;
    const up=cp*y+sp*axis;
    if(Math.abs(up)>.5*depth+.17)continue;
    const k=focal/depth,x=halfW+(ca*p[i]-sa*p[i+2])*k;
    const col=p[i+5],dust=col>=6;
    const size=dust?p[i+3]*k:p[i+3]*pixel;
    const r=size*.5;
    if(x< -r||x>w+r)continue;
    const py=halfH-up*k;
    if(py< -r||py>h+r)continue;
    const air=ramp(.008,.185,y);
    const fade=air+(1-air)*ramp(.45,.98,orbital);
    if(fade<.01)continue;
    const alpha=p[i+4]*strength*fade;
    if(dust){
      c.globalAlpha=alpha*fade;
      c.drawImage(atlas,(col-6)*64,64,64,64,x-r,py-r,size,size);
    }else{
      const phase=p[i+6];
      const twinkle=size>4.7?(1-thin)*(.055+.085*(1-air))*
        (Math.sin(t*(1.55+phase*.31)+phase)+.42*Math.sin(t*5.71-phase*3)):0;
      c.globalAlpha=Math.min(1,alpha*(1+twinkle));
      c.drawImage(atlas,(col%4)*32,col<4?0:32,32,32,x-r,py-r,size,size);
    }
  }
  c.restore();
}

// A small transparent swath adds high-frequency cloud structure near the limb.
// Reuse it at every camera angle instead of generating a huge Earth texture.
function makeSwath(){
  const w=720,h=164,c=bitmap(w,h),rng=random(1167);
  c.lineCap='round';
  for(let i=0;i<3400;i++){
    const x=rng()*w,y=rng()*h;
    const drift=10*Math.sin(x*.017+y*.041)+5*Math.cos(x*.038-y*.07);
    const dx=3+rng()*21;
    c.lineWidth=.36+rng()*1.5;
    c.strokeStyle='rgba(232,249,255,'+(.025+.33*rng()**3)+')';
    c.beginPath();c.moveTo(x,y+drift);
    c.quadraticCurveTo(x+dx*.6,y+drift-1,x+dx,y+drift+dx*.024);c.stroke();
  }
  return c.canvas;
}
function* planetRows(n,lunar=false){
  const c=bitmap(n,n),im=c.createImageData(n,n),d=im.data;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    if(!i&&j%8===0)yield;
    const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1,z2=1-x*x-y*y;
    if(z2<=0)continue;
    const z=Math.sqrt(z2),u=x+z*.25,v=y+z*.71;
    const l=clamp(-x*.91-y*.34+.21*z,0,1),rim=(1-z)**3;
    const k=(j*n+i)*4;
    if(lunar){
      const q=(90+fbm(u*6,v*6)*181+noise(u*81,v*81)*25)*(.09+Math.sqrt(l));
      d.set([q,q*1.01,q*1.1,255],k);continue;
    }
    const land=fbm(u*5.8+14,v*6.2+7);
    const cloud=fbm(u*20+land*3,v*32+land*7+Math.cos(u*14)*.45);
    const mist=ramp(.43,.77,cloud);
    const coast=ramp(.51,.57,land);
    const light=.038+Math.sqrt(l)*.93;
    const specular=76*Math.max(0,-.58*x-.21*y+.785*z)**62*(1-coast)*(1-mist);
    const city=(1-l)**6*coast*(1-mist)*ramp(.65,.97,noise(u*271,v*295))*noise(u*63,v*66);
    const white=205*mist*light;
    d[k]=(7+coast*79)*light+white+rim*54+city*450+specular;
    d[k+1]=(68+coast*57)*light+white+rim*134+city*245+specular;
    d[k+2]=(151-coast*75)*light+white+rim*220+city*100+14+specular;
    d[k+3]=255;
  }
  c.putImageData(im,0,0);return c.canvas;
}
let globeJob;
export function warmEarth(deadline){
  if(globe)return;
  globeJob??=planetRows(768);
  do{
    const row=globeJob.next();
    if(row.done){globe=row.value;globeJob=null;return}
  }while(performance.now()<deadline);
}
function planetMap(n,lunar){
  const job=planetRows(n,lunar);
  let step;do{step=job.next()}while(!step.done);
  return step.value;
}
// Generate a few rows of cloud texture per visible frame before first use.
let cloudJob;
export function warmClouds(deadline){
  if(clouds)return;
  cloudJob??=cloudField();
  do{
    const row=cloudJob.next();
    if(row.done){clouds=row.value;cloudJob=null;return}
  }while(performance.now()<deadline);
}
function* cloudField(){
  const w=900,h=240,c=bitmap(w,h),im=c.createImageData(w,h);
  const field=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(x===0&&!(y%8))yield;
    const u=x/w,v=y/h;
    field[y*w+x]=fbm(u*10+3,v*3)+.22*Math.cos(u*15)+v*.85;
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    if(i===0&&!(j%8))yield;
    const k=j*w+i,v=field[k],slope=v-field[Math.max(0,j-4)*w+Math.max(0,i-3)];
    const lit=clamp(.97-j/h*.8+slope*2.9+noise(i*.04,j*.05)*.16,0,1);
    const d=im.data,o=4*k;
    d[o]=60+lit*204;d[o+1]=95+lit*152;d[o+2]=150+lit*92;
    d[o+3]=255*ramp(.78,.94,v)*ramp(0,36,j)*ramp(0,28,h-j);
  }
  c.putImageData(im,0,0);return c.canvas;
}
let highCloud;
function cirrus(){
  const c=bitmap(800,112),r=random(249);
  for(let i=0;i<17;i++){
    const x=r()*800,y=20+r()*85;
    for(let j=0;j<39;j++){
      c.fillStyle='rgba(242,247,255,'+(.013+r()*.051)+')';
      c.beginPath();c.ellipse(x+(r()-.5)*131,y+(r()-.5)*17,16+r()*66,.4+r()*2.1,-.13+r()*.09,0,tau);c.fill()
    }
  }
  return c.canvas;
}
function sunset(c,x,y,r){
  c.save();c.globalCompositeOperation='lighter';
  glow(c,x,y,r*7,'#ff7121',.46);glow(c,x,y,r*2.7,'#ffb844',.9);glow(c,x,y,r,'#ffffef');
  c.translate(x,y);c.scale(1,.022);glow(c,0,0,r*12,'#ffd696',.86);c.restore();
}
function station(c,x,y,t){
  c.save();c.translate(x,y);c.rotate(-.27+.06*Math.cos(t*.35));
  c.fillStyle='#eaf6ff';c.fillRect(-40,-1,80,2);c.fillRect(-5,-10,10,20);
  c.fillStyle='#8bafcc';c.fillRect(-13,-4,26,8);
  for(const u of [-38,-26,18,30])for(const v of [-22,3]){
    c.fillStyle='#c67933';c.fillRect(u,v,8,19);
    c.fillStyle='#ffd689';c.fillRect(u,v,1,19);
    for(let i=0;i<5;i++)c.fillRect(u,v+i*4,8,.6);
  }
  c.strokeStyle='#78a6d1';c.lineWidth=.85;
  for(let i=-33;i<32;i+=6){c.beginPath();c.moveTo(i,-2);c.lineTo(i+3,2);c.lineTo(i+6,-2);c.stroke()}
  c.fillStyle='#d9e7ee';c.fillRect(-2,-17,4,12);
  c.fillStyle='#8faac4';c.fillRect(-8,6,16,4);
  glow(c,-5,-5,8,'#ffffff');c.restore();
}
function jet(c,x,y,t,heading=-.06,scale=1){
  c.save();c.translate(x,y);c.rotate(heading);if(scale!==1)c.scale(scale,scale);
  const g=c.createLinearGradient(-156,0,-10,0);
  g.addColorStop(0,'#fff0');g.addColorStop(1,'#fff9');
  c.fillStyle=g;for(const v of [-4,4])c.fillRect(-156,v,143,1.5);
  c.fillStyle='#f9fafc';c.beginPath();
  for(const [a,b] of [[24,0],[17,-3],[4,-3],[-9,-18],[-14,-18],[-7,-3],[-18,-2],[-23,-8],[-26,-8],[-23,0],[-26,8],[-23,8],[-18,2],[-7,3],[-14,18],[-9,18],[4,3],[17,3]])c.lineTo(a,b);
  c.fill();
  c.fillStyle='#3872ac';c.fillRect(15,-2,4,1.6);
  for(const s of [-1,1]){
    c.fillStyle='#abc8df';c.fillRect(-5,s*9-1.25,7,2.5);
    c.fillStyle='#839ab4';c.fillRect(-14,s*1.8-.45,26,.9);
  }
  glow(c,-11,17,4,'#ff6644',.65+.35*Math.sin(t*5));c.restore();
}
// ── Altitude-Stratified Sky Reference Landmarks (zero offscreen VRAM) ────────
function skyPoint(w,h,yaw,angle,offAz,el){
  const az=yaw-offAz,cel=Math.cos(el),sel=Math.sin(el);
  return projectSkyDir(w,h,yaw,angle,-Math.sin(az)*cel,sel,-Math.cos(az)*cel);
}
function drawBirdFlock(c,x,y,t,day,dusk,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  c.strokeStyle=day>.45?'#1e293b':dusk>.3?'#3b231e':'#cbd5e1';
  c.lineWidth=1.45;c.lineCap='round';
  const offsets=[[0,0],[-14,-6],[-26,-11],[-13,8],[-28,14],[-41,4]];
  for(let i=0;i<offsets.length;i++){
    const [ox,oy]=offsets[i];
    const flap=Math.sin(t*6.8+i*1.15)*4.2;
    const sz=6.2-(i%3)*.8;
    c.beginPath();
    c.moveTo(ox-sz,oy+flap);
    c.quadraticCurveTo(ox-sz*.45,oy-2.8-flap*.25,ox,oy);
    c.quadraticCurveTo(ox+sz*.45,oy-2.8-flap*.25,ox+sz,oy+flap);
    c.stroke();
  }
  c.restore();
}
function drawKite(c,x,y,t,day,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  const sway=Math.sin(t*1.9)*.18;
  c.rotate(-.22+sway);
  // Flowing ribbon tail
  c.strokeStyle=day>.4?'rgba(254,240,138,0.75)':'rgba(253,224,71,0.58)';
  c.lineWidth=1.1;
  c.beginPath();c.moveTo(0,11);
  for(let i=1;i<=6;i++){
    const ty=11+i*5.5,tx=Math.sin(t*5.4-i*.95)*3.4*(i/3);
    c.lineTo(tx,ty);
  }
  c.stroke();
  for(let i=2;i<=5;i+=2){
    const ty=11+i*5.5,tx=Math.sin(t*5.4-i*.95)*3.4*(i/3);
    c.fillStyle=i===2?'#fb7185':'#38bdf8';
    c.fillRect(tx-2.2,ty-1,4.4,2);
  }
  // Diamond kite body (coral-red & sky-cyan)
  c.fillStyle='#f97316';
  c.beginPath();c.moveTo(0,-12);c.lineTo(8.5,-1);c.lineTo(0,11);c.closePath();c.fill();
  c.fillStyle='#38bdf8';
  c.beginPath();c.moveTo(0,-12);c.lineTo(-8.5,-1);c.lineTo(0,11);c.closePath();c.fill();
  c.strokeStyle='rgba(255,255,255,0.72)';c.lineWidth=.7;
  c.beginPath();c.moveTo(0,-12);c.lineTo(0,11);c.moveTo(-8.5,-1);c.lineTo(8.5,-1);c.stroke();
  c.restore();
}
function drawHotAirBalloon(c,x,y,t,idx,day,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  const palettes=[
    ['#e05a47','#fef3c7','#991b1b'],
    ['#f59e0b','#38bdf8','#b45309'],
    ['#818cf8','#fda4af','#3730a3'],
  ];
  const [p1,p2,p3]=palettes[idx%3];
  const lit=.58+.42*day;
  const nightGlow=(1-day)*.36;
  const burn=Math.max(nightGlow,Math.pow(Math.max(0,Math.sin(t*1.15+idx*2.35)),7));
  // Envelope silhouette
  c.beginPath();
  c.moveTo(0,-16);
  c.bezierCurveTo(14,-16,16,-2,9,7);
  c.lineTo(3.6,13);c.lineTo(-3.6,13);
  c.lineTo(-9,7);
  c.bezierCurveTo(-16,-2,-14,-16,0,-16);
  c.closePath();
  c.fillStyle=p1;c.fill();
  // Vertical gore stripe + sunlit/burner highlight
  c.save();c.clip();
  c.fillStyle=p2;
  c.beginPath();c.ellipse(0,-2,5.6,17,0,0,tau);c.fill();
  c.fillStyle=p3;c.globalAlpha*=.32;
  c.fillRect(4,-16,14,30);
  if(burn>.08){
    c.globalAlpha=burn*(.62+.34*(1-day));
    glow(c,0,8,18,'#ffae42',1);
  }
  c.restore();
  // Soft night shadow (kept gentle so illuminated balloons pop beautifully against night sky)
  if(lit<.95){
    c.fillStyle=`rgba(8,15,32,${((1-lit)*.34*(1-burn*.75)).toFixed(3)})`;
    c.beginPath();c.ellipse(0,-2,13.5,14.5,0,0,tau);c.fill();
  }
  // Suspension cables & basket
  c.strokeStyle='rgba(203,213,225,0.68)';c.lineWidth=.75;
  c.beginPath();c.moveTo(-3,13);c.lineTo(-2.4,19);c.moveTo(3,13);c.lineTo(2.4,19);c.stroke();
  c.fillStyle='#92623a';c.fillRect(-3.4,19,6.8,4.6);
  if(burn>.1){
    glow(c,0,14.5,8,'#ffbf47',burn*.92);
  }
  c.restore();
}
function drawAirship(c,x,y,t,day,dir=1,scale=1){
  c.save();c.translate(x,y);c.scale(dir*scale,scale);
  // Tail fins
  c.fillStyle=day>.4?'#64748b':'#3b5370';
  c.beginPath();c.moveTo(-22,0);c.lineTo(-30,-9.5);c.lineTo(-15,-5);c.closePath();c.fill();
  c.beginPath();c.moveTo(-22,0);c.lineTo(-30,9.5);c.lineTo(-15,5);c.closePath();c.fill();
  // Gondola cabin
  c.fillStyle='#334155';c.beginPath();c.roundRect(-5,8.5,14,4.4,2);c.fill();
  c.fillStyle=day>.4?'#bae6fd':'#fde68a';
  c.fillRect(-3,10,3,1.6);c.fillRect(1.5,10,3,1.6);c.fillRect(6,10,2,1.6);
  // Hull envelope with metallic shading
  const g=c.createLinearGradient(0,-10,0,10);
  if(day>.4){
    g.addColorStop(0,'#ffffff');g.addColorStop(.52,'#cbd5e1');g.addColorStop(1,'#64748b');
  }else{
    g.addColorStop(0,'#94a3b8');g.addColorStop(.52,'#475569');g.addColorStop(1,'#1e293b');
  }
  c.fillStyle=g;
  c.beginPath();c.ellipse(0,0,28,9.6,0,0,tau);c.fill();
  // Sleek cyan accent stripe
  c.strokeStyle=day>.4?'#0284c7':'#38bdf8';c.lineWidth=1.6;
  c.beginPath();c.moveTo(-23,1.2);c.quadraticCurveTo(0,2.8,24,1);c.stroke();
  // Aviation tail strobe
  const blink=.35+.65*Math.pow(Math.max(0,Math.sin(t*4.2)),4);
  glow(c,-28,0,4.5,'#ff5544',blink);
  c.restore();
}
function drawWeatherBalloon(c,x,y,t,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  // Sunlit translucent zero-pressure research balloon
  const g=c.createRadialGradient(-3.5,-5,1,0,-2,12);
  g.addColorStop(0,'#ffffff');g.addColorStop(.55,'rgba(224,242,254,0.88)');g.addColorStop(1,'rgba(125,211,252,0.28)');
  c.fillStyle=g;
  c.beginPath();
  c.moveTo(0,-12);c.bezierCurveTo(11,-12,12,-1,6,7);c.lineTo(1.8,13);c.lineTo(-1.8,13);c.lineTo(-6,7);c.bezierCurveTo(-12,-1,-11,-12,0,-12);
  c.closePath();c.fill();
  c.strokeStyle='rgba(255,255,255,0.72)';c.lineWidth=.75;c.stroke();
  // Long thin tether + silver radiosonde payload + strobe
  c.strokeStyle='rgba(203,213,225,0.52)';c.lineWidth=.65;
  c.beginPath();c.moveTo(0,13);c.lineTo(Math.sin(t*1.4)*1.5,31);c.stroke();
  const px=Math.sin(t*1.4)*1.5;
  c.fillStyle='#e2e8f0';c.fillRect(px-2.4,31,4.8,3.6);
  const pulse=Math.pow(Math.max(0,Math.sin(t*3.2)),8);
  if(pulse>.08)glow(c,px,33,7,'#7dd3fc',pulse*.95);
  c.restore();
}
function drawRocketArc(c,w,h,launchY,t,alpha){
  const u=(t*.07+.42)%1;
  const fade=ramp(0,.10,u)*ramp(0,.18,1-u)*alpha;
  if(fade<.02)return;
  const x0=w*.14,y0=clamp(launchY,h*.48,h*.84);
  const cx=w*.22,cy=Math.max(36,y0-h*.30);
  const x1=w*.38,y1=Math.max(24,y0-h*.52);
  const pt=s=>{const k=1-s;return [k*k*x0+2*k*s*cx+s*s*x1,k*k*y0+2*k*s*cy+s*s*y1]};
  const [hx,hy]=pt(u);
  const [tx,ty]=pt(Math.max(0,u-.38));
  c.save();c.globalAlpha*=fade;
  const g=c.createLinearGradient(tx,ty,hx,hy);
  g.addColorStop(0,'rgba(255,235,190,0)');
  g.addColorStop(.55,'rgba(255,220,165,0.52)');
  g.addColorStop(1,'rgba(255,250,230,0.98)');
  c.strokeStyle=g;c.lineWidth=2.3;c.lineCap='round';
  c.beginPath();
  for(let i=0;i<=16;i++){
    const s=Math.max(0,u-.38)+(Math.min(u,.38)*i/16);
    const [px,py]=pt(s);
    if(!i)c.moveTo(px,py);else c.lineTo(px,py);
  }
  c.stroke();
  c.globalCompositeOperation='lighter';
  glow(c,hx,hy,13,'#ffae42',.95);
  glow(c,hx,hy,5,'#ffffff',1);
  c.restore();
}
function drawAurora(c,w,h,t,alpha){
  if(alpha<.02)return;
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=alpha;
  // Softly tapered organic northern-lights ribbons (pinched to zero at ends -> zero hard vertical seams)
  const bands=[
    {y:.20,x0:.02,x1:.72,col:'#34d399',amp:24,sp:.42,ph:0},
    {y:.26,x0:.24,x1:.96,col:'#38bdf8',amp:20,sp:.34,ph:2.1},
    {y:.17,x0:.42,x1:.98,col:'#a855f7',amp:18,sp:.29,ph:4.0},
  ];
  for(const b of bands){
    const x0=w*b.x0,x1=w*b.x1,midX=(x0+x1)*.5;
    const baseY=h*b.y,wave1=Math.sin(t*b.sp+b.ph)*b.amp,wave2=Math.cos(t*b.sp*.8+b.ph)*b.amp;
    // Horizontal soft fade gradient prevents any visible endpoint seam
    const hg=c.createLinearGradient(x0,baseY,x1,baseY);
    hg.addColorStop(0,b.col+'00');
    hg.addColorStop(.22,b.col+'24');
    hg.addColorStop(.52,b.col+'38');
    hg.addColorStop(.80,b.col+'20');
    hg.addColorStop(1,b.col+'00');
    c.fillStyle=hg;
    c.beginPath();
    c.moveTo(x0,baseY);
    c.bezierCurveTo(x0+(midX-x0)*.7,baseY-h*.09+wave1,midX+(x1-midX)*.3,baseY-h*.07+wave2,x1,baseY-h*.02);
    c.bezierCurveTo(midX+(x1-midX)*.3,baseY+h*.06+wave2,x0+(midX-x0)*.7,baseY+h*.04+wave1,x0,baseY);
    c.closePath();
    c.fill();
    // Bright shimmering crest filament along the curtain spine
    c.strokeStyle=hg;c.lineWidth=2.6;
    c.beginPath();
    c.moveTo(x0,baseY);
    c.bezierCurveTo(x0+(midX-x0)*.7,baseY-h*.02+wave1,midX+(x1-midX)*.3,baseY-h*.01+wave2,x1,baseY-h*.02);
    c.stroke();
  }
  c.restore();
}
function drawMeteors(c,w,h,t,alpha){
  if(alpha<.04)return;
  const period=4.8,idx=Math.floor(t/period),local=(t%period)/.62;
  if(local>1)return;
  const seed=random(9103+idx*73);
  const sx=w*(.15+seed()*.72),sy=h*(.06+seed()*.26);
  const dir=seed()>.5?1:-1,len=w*(.09+seed()*.08);
  const ex=sx+dir*len*local,ey=sy+len*.44*local;
  const tx=sx+dir*len*Math.max(0,local-.45),ty=sy+len*.44*Math.max(0,local-.45);
  const fade=Math.sin(local*Math.PI)*alpha;
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=fade;
  const g=c.createLinearGradient(tx,ty,ex,ey);
  g.addColorStop(0,'rgba(224,242,254,0)');g.addColorStop(1,'rgba(255,255,255,0.95)');
  c.strokeStyle=g;c.lineWidth=1.5;c.lineCap='round';
  c.beginPath();c.moveTo(tx,ty);c.lineTo(ex,ey);c.stroke();
  glow(c,ex,ey,4.5,'#e0f2fe',.9);
  c.restore();
}
function drawOrbitalSatellites(c,w,h,t,alt,alpha){
  if(alpha<.02)return;
  c.save();c.globalAlpha*=alpha;
  // 1. Mini solar-winged LEO satellites gliding along curved arcs
  for(let i=0;i<3;i++){
    const u=(t*(.032+i*.011)+i*.37)%1;
    const sx=w*(.08+u*.84),sy=h*(.14+i*.11)+Math.sin(u*Math.PI)*-h*.06;
    const edge=ramp(0,.12,u)*ramp(0,.12,1-u);
    c.save();c.globalAlpha*=edge;c.translate(sx,sy);c.rotate(-.18+i*.12);
    c.fillStyle='#38bdf8';c.fillRect(-10,-1.4,7,2.8);c.fillRect(3,-1.4,7,2.8);
    c.fillStyle='#fde68a';c.fillRect(-2.4,-2.2,4.8,4.4);
    glow(c,0,0,5,'#fff7cc',.45+.35*Math.sin(t*3+i));
    c.restore();
  }
  // 2. Subtle high-altitude satellite constellation train (5 spaced pearls)
  const tu=(t*.045+.15)%1;
  const tFade=ramp(0,.15,tu)*ramp(0,.15,1-tu)*.68;
  if(tFade>.05){
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=tFade;
    for(let k=0;k<5;k++){
      const s=tu-k*.024;if(s<0||s>1)continue;
      const px=w*(.12+s*.76),py=h*(.26-.12*Math.sin(s*Math.PI));
      glow(c,px,py,3.2,'#bae6fd',.85);
      c.fillStyle='#ffffff';c.beginPath();c.arc(px,py,1.1,0,tau);c.fill();
    }
    c.restore();
  }
  // 3. Space Telescope at higher orbital layer (450 km - 35,000 km)
  const scopeAlpha=ramp(450000,1400000,alt)*(1-ramp(12000000,35000000,alt));
  if(scopeAlpha>.03){
    const tx=w*(.21+.03*Math.sin(t*.19)),ty=h*(.31+.02*Math.cos(t*.23));
    c.save();c.globalAlpha*=scopeAlpha;c.translate(tx,ty);c.rotate(.22+.05*Math.sin(t*.3));
    // Layered silver diamond sunshield
    c.fillStyle='#94a3b8';c.beginPath();c.moveTo(-22,5);c.lineTo(0,11);c.lineTo(22,5);c.lineTo(0,1);c.closePath();c.fill();
    c.fillStyle='#e2e8f0';c.beginPath();c.moveTo(-20,3);c.lineTo(0,8.5);c.lineTo(20,3);c.lineTo(0,-1);c.closePath();c.fill();
    // Golden hexagonal primary mirror
    c.fillStyle='#f59e0b';c.beginPath();
    for(let i=0;i<6;i++){const a=i*tau/6;const rx=Math.cos(a)*7.2,ry=-6+Math.sin(a)*6.8;if(!i)c.moveTo(rx,ry);else c.lineTo(rx,ry)}
    c.closePath();c.fill();
    c.strokeStyle='#fef08a';c.lineWidth=.9;c.stroke();
    glow(c,0,-6,8,'#fde68a',.45+.3*Math.sin(t*2.4));
    c.restore();
  }
  c.restore();
}
// Project a distant sky direction onto the exact WebGL camera plane (matching weather.js disc & arboretum.js).
function projectSkyDir(w,h,yaw,pitch,dx,dy,dz){
  const sa=Math.sin(yaw),ca=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const axis=-sa*dx-ca*dz,depth=axis*cp-dy*sp;
  if(depth<0.04)return null;
  return {
    x:w*.5+h*1.02*(ca*dx-sa*dz)/depth,
    y:h*(.5-1.02*(cp*dy+sp*axis)/depth),
    depth,
  };
}
// Beyond the Moon the reference object at the roots changes continuously.
// Textures are baked once. The same seeded galaxy appears inside the larger scales.
let spiral,web,amberSpiral;
function galaxyTexture(warm=false){
  const c=bitmap(640,640),rng=random(warm?341:142);c.translate(320,320);
  c.globalCompositeOperation='lighter';
  glow(c,0,0,298,'#394ea1',.31);
  for(let i=0;i<22400;i++){
    const r=9+Math.pow(rng(),1.3)*280;
    const a=(warm?i%2*Math.PI:i%4*1.571)+Math.log1p(r*.012)*(warm?-3.8:3.75)+(rng()+rng()+rng()-1.5)*.54;
    const x=r*Math.cos(a),y=r*Math.sin(a);
    const v=1-r/300,sz=.65+rng()**3*2.8;
    c.fillStyle=r<75?'#ffbd71':warm?(i%7?'#df965f':'#74bcfc'):i%7?'#7695ed':'#ff8ab5';
    c.globalAlpha=v*.68;c.fillRect(x,y,sz,sz);
    if(i%11===0)glow(c,x,y,sz*7,'#5a65ef',.35);
  }
  c.globalAlpha=1;glow(c,0,0,124,'#f97552');glow(c,0,0,59,'#fff5c1');glow(c,0,0,24,'#ffffff');
  return c.canvas;
}
function webTexture(){
  const c=bitmap(1050,600),rng=random(611);
  c.globalCompositeOperation='lighter';
  const nodes=Array.from({length:97},()=>[rng()*1050,rng()*600]);
  for(const [i,[x,y]] of nodes.entries()){
    const radius=2+18*rng()**3;
    glow(c,x,y,radius*2,'#3062ff',.68);glow(c,x,y,radius*.9,'#9cccff');
    for(let j=0;j<i;j++){
      const [u,v]=nodes[j];if(Math.hypot(u-x,v-y)>124)continue;
      const arc=(rng()-.5)*31;
      for(let k=0;k<182;k++){
        const a=rng(),q=Math.sin(a*Math.PI),off=(rng()+rng()-1)*12*q;
        c.fillStyle=k%5?'#4b91ee':'#fde2ac';c.globalAlpha=.14+.4*rng();
        c.fillRect(lerp(x,u,a)+off,lerp(y,v,a)+q*arc+(rng()-.5)*off*2,1.2,1.2);
      }
    }
    c.globalAlpha=1;
  }
  return c.canvas;
}
function lerp(a,b,t){return a+(b-a)*t}
function cosmos(c,w,h,x,y,m,t,yaw){
  const log=Math.log10(m);
  const solar=ramp(8.8,Math.log10(AU),log),stars=ramp(12,Math.log10(LY),log);
  const disc=ramp(16,Math.log10(LY)+5,log),cluster=ramp(21,23.97,log);
  const net=ramp(24,Math.log10(UNIVERSE),log),multi=ramp(1,2,m/UNIVERSE);
  c.save();c.globalCompositeOperation='lighter';
  if(solar&&disc<1){
    c.save();c.globalAlpha=solar*(1-disc);
    glow(c,x,y,h*.26,'#ff7627',.74);glow(c,x,y,h*.103,'#ffc147');glow(c,x,y,h*.056,'#ffffff');
    c.globalAlpha=solar*(1-stars);
    for(let i=0;i<7;i++){
      const a=i*2.41+.09*t/(i*.4+1)+yaw,rx=(.11+i*.054)*w,ry=rx*.165;
      c.save();c.translate(x,y);c.rotate(-.102);
      c.beginPath();c.ellipse(0,0,rx,ry,0,0,tau);c.strokeStyle='#a4d9fd69';c.stroke();
      const r=(i===4?16:4+i)*h/420;
      c.translate(rx*Math.cos(a),ry*Math.sin(a));
      const g=c.createRadialGradient(-.44*r,-.42*r,.1,0,0,r);
      g.addColorStop(0,'#fff8d3');g.addColorStop(.55,['#a4b5da','#ee9752','#4cbfff','#bd5937','#efb779','#ffdb98','#559ddc'][i]);g.addColorStop(1,'#150e28');
      c.fillStyle=g;c.beginPath();c.arc(0,0,r,0,tau);c.fill();
      if(i===4||i===1){
        c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip();
        for(let j=-4;j<5;j++){
          c.strokeStyle=j%2?'#ad62275c':'#fff0c78c';c.lineWidth=r*.1;
          c.beginPath();c.moveTo(-r,r*j/5);c.quadraticCurveTo(0,r*(j/5+.22),r,r*j/5);c.stroke()
        }c.restore();
      }
      if(i===5){c.beginPath();c.ellipse(0,0,r*1.8,r*.36,-.32,0,tau);c.lineWidth=3;c.strokeStyle='#ffdda7b5';c.stroke()}
      c.restore();
    }
    c.restore();
  }
  if(stars){
    c.save();c.globalAlpha=stars*(1-net)*.45;
    glow(c,w*.18,h*.64,h*.58,'#18609d',.42);
    glow(c,w*.77,h*.27,h*.53,'#8f3869',.46);c.restore();
    spiral??=galaxyTexture();
    const galaxy=(cx,cy,r,a,tilt,phase)=>{
      c.save();c.translate(cx,cy);c.rotate(a);c.scale(1,tilt);c.rotate(phase);
      const image=cx<x&&r<h*.3?(amberSpiral??=galaxyTexture(true)):spiral;
      c.drawImage(image,-r,-r,2*r,2*r);c.restore();
    };
    const rng=random(517);
    c.globalAlpha=stars*(1-net);
    for(let i=0;i<32;i++){
      const cx=(rng()+.04*Math.sin(t*.08+i))*w,cy=rng()*h,r=(.015+.11*rng()**4)*h;
      if(i<6){glow(c,cx,cy,r*2,i%2?'#ff825a':'#4793ff');glow(c,cx,cy,r*.6,'#fff5e7')}
      const angle=rng()*3,tilt=.19+.63*rng();
      if(cluster&&Math.abs(cx-x)>h*.27){
        c.globalAlpha=cluster*(1-net*.56)*(.51+.48*(i%5)/4);
        galaxy(cx,cy,r,angle,tilt,t*.051+i*.61)
      }
    }
    c.globalAlpha=stars*(1-net*.78);
    galaxy(x,y,h*(.13+.61*disc-.51*cluster),-.15,.265+.07*Math.cos(yaw),t*.059+yaw);
    if(disc>0){
      c.globalAlpha=disc*(1-cluster*.88);
      galaxy(w*.805,h*.356,h*.227,.41,.51,-t*.06);
      galaxy(w*.18,h*.592,h*.16,-.65,.46,t*.085);
    }
    if(net){
      web??=webTexture();c.globalAlpha=net*(1-.83*multi);c.drawImage(web,0,0,w,h);
      const seed=random(149);
      const worlds=Math.min(24,5+Math.floor(3*Math.log2(Math.max(1,m/UNIVERSE))));
      for(let i=0;i<=worlds;i++){
        const radius=i===0?h*(.18-.074*multi):h*(.032+seed()**2*.13);
        const px=i===0?x:(i%2?.21:.79)*w+(seed()-.5)*w*.29;
        const py=i===0?y:h*(.22+.69*seed()+Math.sin(t*.22+i)*.024);
        c.globalAlpha=net*(i?multi:1);
        const col=['#82ecff','#ff8fd9','#c6a5ff','#fbb070'][i%4];
        const g=c.createRadialGradient(px,py,0,px,py,radius);
        g.addColorStop(0,col+'16');g.addColorStop(.74,col+'33');g.addColorStop(.959,col+'90');g.addColorStop(1,'#ffffff');
        c.fillStyle=g;c.beginPath();c.arc(px,py,radius,0,tau);c.fill();
        galaxy(px,py,radius*.88,i*1.58,.42,t*.12+i);
      }
    }
  }
  c.restore();
}

export function atmosphere(c,w,h,alt,rootX,rootY,yaw,t,weather,flat,pitch){
  const log=Math.log10(Math.max(1,alt));
  const thin=ramp(4.05,4.88,log),orbital=ramp(4.06,4.86,log);
  const deep=ramp(5.6,7.93,log),haze=ramp(2.06,3.15,log);
  const angle=flat?0:pitch;
  // Exact unclamped 3D horizon screen Y (matches arboretum.js projection y = h*(0.5 - 1.02*tan(pitch))).
  const rawHorizonY=flat?h*.5:h*(.5-1.02*Math.tan(angle));
  const horizon=clamp(rawHorizonY/Math.max(1,h),0,1.6);
  const paintSkyDome=(dst)=>{
    const pal=skyPalette(weather);
    const [zR,zG,zB]=pal[0],[mR,mG,mB]=pal[1],[hR,hG,hB]=pal[2];
    const spaceMix=orbital;
    // 1. Base fill: deep earth/cloud abyss below horizon (or pure space dark when orbital)
    if(spaceMix>=.98){
      dst.fillStyle='#020510';dst.fillRect(0,0,w,h);
    }else{
      const gTopR=Math.round(hR*(.62+.22*weather.day)),gTopG=Math.round(hG*(.64+.20*weather.day)),gTopB=Math.round(hB*(.68+.18*weather.day));
      const gMidR=Math.round(hR*(.28+.24*weather.day)),gMidG=Math.round(hG*(.31+.24*weather.day)),gMidB=Math.round(hB*(.38+.22*weather.day));
      const gBotR=Math.round(7+weather.day*46),gBotG=Math.round(14+weather.day*64),gBotB=Math.round(30+weather.day*86);
      const gy0=clamp(rawHorizonY,0,h);
      const groundG=dst.createLinearGradient(0,gy0,0,h);
      groundG.addColorStop(0,`rgb(${hR},${hG},${hB})`);
      groundG.addColorStop(.062,`rgb(${gTopR},${gTopG},${gTopB})`);
      groundG.addColorStop(.14,`rgb(${gMidR},${gMidG},${gMidB})`);
      groundG.addColorStop(.52,`rgb(${Math.round((gMidR+gBotR)*.5)},${Math.round((gMidG+gBotG)*.5)},${Math.round((gMidB+gBotB)*.5)})`);
      groundG.addColorStop(1,`rgb(${gBotR},${gBotG},${gBotB})`);
      dst.fillStyle=groundG;dst.fillRect(0,0,w,h);
    }
    // 2. Sky Hemisphere ONLY strictly above rawHorizonY (never bleeds into ground/clouds!)
    if(spaceMix>0&&spaceMix<.98){
      dst.save();dst.globalAlpha=spaceMix;dst.fillStyle='#020510';dst.fillRect(0,0,w,h);dst.restore();
    }
    const skyBottom=spaceMix>=.98?0:Math.min(h,rawHorizonY);
    if(skyBottom>0){
      dst.save();
      dst.beginPath();dst.rect(0,0,w,skyBottom);dst.clip();
      const night=nightVisibility(weather);
      const skyTop=rawHorizonY-h*(.95-.46*night);
      const skyG=dst.createLinearGradient(0,skyTop,0,rawHorizonY);
      skyG.addColorStop(0,`rgb(${zR},${zG},${zB})`);
      skyG.addColorStop(.56+.10*night,`rgb(${mR},${mG},${mB})`);
      skyG.addColorStop(1,`rgb(${hR},${hG},${hB})`);
      dst.fillStyle=skyG;dst.fillRect(0,0,w,skyBottom);
      if(thin<1&&alt>2500){
        dst.globalAlpha=ramp(2500,16000,alt)*weather.day*(1-thin);
        const air=dst.createLinearGradient(0,skyTop,0,rawHorizonY);
        air.addColorStop(0,'#062d71');air.addColorStop(.52,'#1975bf');air.addColorStop(1,'#93e4ff');
        dst.fillStyle=air;dst.fillRect(0,0,w,skyBottom);dst.globalAlpha=1;
      }
      if(spaceMix>0){
        dst.globalAlpha=spaceMix;
        dst.fillStyle='#020510';
        dst.fillRect(0,0,w,skyBottom);
      }
      dst.restore();
    }
    // Blend the same horizon colour into the haze above and below the skyline.
    if(spaceMix<.92&&rawHorizonY>-48&&rawHorizonY<h+48){
      const bandAlpha=(1-spaceMix)*(1-thin*.35);
      const bandTop=rawHorizonY-h*.09,bandBot=rawHorizonY+h*.13;
      const hzG=dst.createLinearGradient(0,bandTop,0,bandBot);
      const glowR=Math.min(255,Math.round(hR*1.10+12)),glowG=Math.min(255,Math.round(hG*1.12+16)),glowB=Math.min(255,Math.round(hB*1.12+22));
      hzG.addColorStop(0,`rgba(${glowR},${glowG},${glowB},0)`);
      hzG.addColorStop(.38,`rgba(${glowR},${glowG},${glowB},${(.18*bandAlpha).toFixed(3)})`);
      hzG.addColorStop(.48,`rgba(${glowR},${glowG},${glowB},${(.28*bandAlpha).toFixed(3)})`);
      hzG.addColorStop(.62,`rgba(${Math.round(hR*.68)},${Math.round(hG*.72)},${Math.round(hB*.78)},${(.22*bandAlpha).toFixed(3)})`);
      hzG.addColorStop(1,`rgba(${Math.round(hR*.35)},${Math.round(hG*.38)},${Math.round(hB*.45)},0)`);
      dst.fillStyle=hzG;
      dst.fillRect(0,bandTop,w,bandBot-bandTop);
    }
  };
  // These gradients only vary with height. Stretch one vertical strip across the viewport.
  const canCacheDome=orbital<1;
  if(canCacheDome){
    const bw=1,bh=c.canvas.height;
    const domeKey=[bw,bh,w,h,alt,angle,weather.effect,weather.day,weather.dusk,weather.cover,weather.storm].join('|');
    if(!skyBase||skyBase.canvas.width!==bw||skyBase.canvas.height!==bh){
      releaseCanvas(skyBase);
      skyBase=bitmap(bw,bh);
      skyBaseKey='';
    }
    if(domeKey!==skyBaseKey){
      skyBase.setTransform(bw/w,0,0,bh/h,0,0);
      paintSkyDome(skyBase);
      skyBaseKey=domeKey;
    }
    c.drawImage(skyBase.canvas,0,0,w,h);
  }else{
    if(skyBase){skyBase=releaseCanvas(skyBase);skyBaseKey='';}
    paintSkyDome(c);
  }
  // Only the gradient and horizon are cached. Never quantize the camera angles.
  const skyBottom=lerp(clamp(rawHorizonY,0,h),h,ramp(.45,.98,orbital));
  if(skyBottom>0){
    c.save();
    if(skyBottom<h){
      c.beginPath();c.rect(0,0,w,skyBottom);c.clip();
    }
    projectStars(c,w,h,yaw,angle,t,weather,thin,orbital);
    if(orbital<1){
      c.globalAlpha=1-orbital;
      disc(c,w,h,yaw,angle,weather);
      if(alt<2800&&horizon>.12){
        c.globalAlpha*=.17+.24*weather.cover+.2*weather.dusk;
        highCloud??=cirrus();
        const left=-w*(.14+.14*Math.sin(yaw+t*.006));
        c.drawImage(highCloud,left,rawHorizonY-h*.86,w*1.28,h*.82);
      }
    }
    c.restore();
  }
  if(orbital<1){
    c.save();c.globalAlpha=1-orbital;
    if(flat&&alt>850){
      c.globalAlpha=ramp(850,2050,alt)*haze*(1-orbital);
      if(!clouds)warmClouds(Infinity);
      for(let i=0;i<3;i++){
        const x=-w*(.18+.15*Math.sin(.063*t+yaw+i*2));
        c.drawImage(clouds,x,h*(.26+i*.13),w*1.42,h*.63);
      }
    }
    const horizonY=rawHorizonY;
    // True skyline clearance strictly above distant mountain ridges / cloud horizon so nothing ever grazes ground
    const skyMargin=alt<1500?clamp(h*.035*(1-ramp(450,1500,alt)),10,22):14;
    const skyClipY=horizonY-skyMargin;
    if(skyClipY>14){
      c.save();
      c.beginPath();c.rect(0,0,w,Math.max(0,skyClipY));c.clip();
      // 1. Neighborhood birds & kite (4m -> 340m) — strictly above skyline
      if(alt>=4&&alt<340){
        const bVis=ramp(4,12,alt)*(1-ramp(150,340,alt))*(.62+.38*weather.day);
        if(bVis>.02){
          const bu=(t*.052+.36)%1;
          const boff=-.68+bu*1.36;
          const bel=clamp(.115-.045*ramp(10,220,alt)+Math.sin(t*.6)*.008,.05,.15);
          const bp=skyPoint(w,h,yaw,angle,boff,bel);
          if(bp&&bp.y<skyClipY-10&&bp.y>6&&bp.x>-80&&bp.x<w+80){
            c.save();
            c.globalAlpha=(1-orbital)*bVis*ramp(0,.12,bu)*ramp(0,.12,1-bu)*ramp(0,26,skyClipY-bp.y-10);
            drawBirdFlock(c,bp.x,bp.y,t,weather.day,weather.dusk,1.0);
            c.restore();
          }
        }
        const kVis=ramp(10,22,alt)*(1-ramp(85,170,alt))*(.72+.28*weather.day);
        if(kVis>.02){
          const koff=.34+Math.sin(t*.42)*.025;
          const kel=clamp(.12-.05*ramp(15,120,alt)+Math.cos(t*.55)*.008,.055,.155);
          const kp=skyPoint(w,h,yaw,angle,koff,kel);
          if(kp&&kp.y<skyClipY-26&&kp.y>8&&kp.x>-40&&kp.x<w+40){
            c.save();
            c.globalAlpha=(1-orbital)*kVis*ramp(0,26,skyClipY-kp.y-26);
            drawKite(c,kp.x,kp.y,t,weather.day,1.0);
            c.restore();
          }
        }
      }
      // 2. Hot-air balloons & sightseeing airship (55m -> 2,300m) — strictly above skyline
      if(alt>=55&&alt<2300){
        const blVis=ramp(55,130,alt)*(1-ramp(750,1650,alt));
        if(blVis>.02){
          const specs=[
            {off:-.28,el:.125,sp:.009,sc:1.08,ph:0},
            {off:.34,el:.155,sp:-.007,sc:.92,ph:1.9},
            {off:.56,el:.105,sp:.006,sc:.72,ph:3.7},
          ];
          for(let i=0;i<specs.length;i++){
            const sp=specs[i];
            const off=sp.off+Math.sin(t*sp.sp*6+sp.ph)*.06;
            const el=clamp(sp.el-.038*ramp(120,1200,alt)+Math.sin(t*.38+sp.ph)*.006,.055,.19);
            const p=skyPoint(w,h,yaw,angle,off,el);
            const pad=24*sp.sc;
            if(p&&p.y<skyClipY-pad&&p.y>14&&p.x>-40&&p.x<w+40){
              c.save();
              c.globalAlpha=(1-orbital)*blVis*ramp(0,32,skyClipY-p.y-pad);
              drawHotAirBalloon(c,p.x,p.y,t,i,weather.day,sp.sc);
              c.restore();
            }
          }
        }
        const shVis=ramp(160,300,alt)*(1-ramp(1200,2300,alt));
        if(shVis>.02){
          const su=(t*.014+.62)%1;
          const soff=.78-su*1.56;
          const sel=clamp(.14-.045*ramp(240,1600,alt),.06,.17);
          const sp=skyPoint(w,h,yaw,angle,soff,sel);
          if(sp&&sp.y<skyClipY-16&&sp.y>12&&sp.x>-60&&sp.x<w+60){
            c.save();
            c.globalAlpha=(1-orbital)*shVis*ramp(0,.1,su)*ramp(0,.1,1-su)*ramp(0,30,skyClipY-sp.y-16);
            drawAirship(c,sp.x,sp.y,t,weather.day,-1,1.0);
            c.restore();
          }
        }
      }
      // 3. Cloud-sea & stratosphere: primary jet, distant cross-route jet, weather balloon
      if(alt>2800){
        const u=(t*.036+.64)%1;
        const off=-.84+u*1.68,offNext=off+.03;
        const el=Math.max(.10,.20-.08*thin);
        const p0=skyPoint(w,h,yaw,angle,off,el);
        const p1=skyPoint(w,h,yaw,angle,offNext,el);
        if(p0&&p0.y<skyClipY-18&&p0.y>8&&p0.x>-180&&p0.x<w+180){
          const dirX=p1?p1.x-p0.x:1,dirY=p1?p1.y-p0.y:0;
          const heading=Math.hypot(dirX,dirY)>.2?Math.atan2(dirY,dirX):-.03;
          const edgeFade=ramp(0,.09,u)*ramp(0,.09,1-u);
          c.save();
          c.globalAlpha=(1-orbital)*ramp(2800,6400,alt)*(1-ramp(22000,45000,alt))*ramp(0,36,skyClipY-p0.y-18)*edgeFade;
          jet(c,p0.x,p0.y,t,heading,1);
          c.restore();
        }
        // Distant high-altitude crossing jet for layered sky depth
        const j2Vis=ramp(3800,6800,alt)*(1-ramp(26000,52000,alt));
        if(j2Vis>.02){
          const u2=(t*.024+.28)%1;
          const o2=.78-u2*1.56,o2n=o2-.03;
          const el2=Math.max(.09,.15-.05*thin);
          const q0=skyPoint(w,h,yaw,angle,o2,el2);
          const q1=skyPoint(w,h,yaw,angle,o2n,el2+.006);
          if(q0&&q0.y<skyClipY-14&&q0.y>10&&q0.x>-120&&q0.x<w+120){
            const dx=q1?q1.x-q0.x:-1,dy=q1?q1.y-q0.y:0;
            const hd=Math.hypot(dx,dy)>.2?Math.atan2(dy,dx):Math.PI;
            c.save();
            c.globalAlpha=(1-orbital)*j2Vis*.78*ramp(0,.1,u2)*ramp(0,.1,1-u2)*ramp(0,30,skyClipY-q0.y-14);
            jet(c,q0.x,q0.y,t+1.7,hd,.56);
            c.restore();
          }
        }
        // Stratospheric weather balloon bridging clouds -> near space (5.2km -> 68km)
        const wbVis=ramp(5200,9000,alt)*(1-ramp(42000,68000,alt));
        if(wbVis>.02){
          const woff=-.32+Math.sin(t*.07)*.05;
          const wel=clamp(.185-.06*ramp(8000,48000,alt)+Math.cos(t*.28)*.006,.095,.20);
          const wp=skyPoint(w,h,yaw,angle,woff,wel);
          const wScale=.92+.28*ramp(6000,26000,alt);
          const wPad=36*wScale;
          if(wp&&wp.y<skyClipY-wPad&&wp.y>14&&wp.x>-36&&wp.x<w+36){
            c.save();
            c.globalAlpha=(1-orbital)*wbVis*ramp(0,32,skyClipY-wp.y-wPad);
            drawWeatherBalloon(c,wp.x,wp.y,t,wScale);
            c.restore();
          }
        }
      }
      c.restore();
    }
    // 5. Night/stratosphere shooting stars — strictly clipped above horizon!
    const mAlpha=Math.max(ramp(32000,75000,alt),(1-weather.day)*(1-weather.cover)*ramp(500,3000,alt)*.45)*(1-orbital);
    if(mAlpha>.04&&skyClipY>40){
      c.save();c.beginPath();c.rect(0,0,w,skyClipY);c.clip();
      drawMeteors(c,w,h,t,mAlpha);
      c.restore();
    }
    c.restore();
  }
  // High-altitude aurora curtains (45km -> 1,600km)
  if(alt>45000&&alt<2200000){
    const aAlpha=ramp(45000,110000,alt)*(1-ramp(650000,2200000,alt))*.85;
    drawAurora(c,w,h,t,aAlpha);
  }
  if(orbital>0&&alt<AU){
    if(!globe)warmEarth(Infinity);
    const r=h*(.097+Math.pow(1-ramp(4.2,7.95,log),2.15)*4.4);
    const x=rootX,top=rootY-h*(.17*(1-deep))-.053*ramp(6,8,log)*h;
    const y=top+r;
    const earthAlpha=orbital*(1-ramp(8.8,Math.log10(AU),log));
    c.save();c.globalAlpha=earthAlpha;
    const thickness=h*(.25-.18*deep);
    const g=c.createRadialGradient(x,y,Math.max(1,r-2),x,y,r+thickness);
    for(const [u,col] of [[0,'#fff'],[.035,'#baf6ff'],[.11,'#27a6ff'],[.31,'#0674e6aa'],[.68,'#1447b435'],[1,'#00216800']])g.addColorStop(u,col);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.drawImage(globe,x-r,top,2*r,2*r);
    if(r>h*.55){
      orbitDetail??=makeSwath();
      c.save();c.beginPath();c.arc(x,y,r,0,tau);c.clip();
      c.globalAlpha*=ramp(.55,1.45,r/h);
      c.drawImage(orbitDetail,x-w*.57,top,w*1.14,h*.58);
      const haze=c.createLinearGradient(0,top,0,top+h*.2);
      haze.addColorStop(0,'#7fdfffab');haze.addColorStop(.28,'#3b9aff45');haze.addColorStop(1,'#194b9900');
      c.fillStyle=haze;c.fillRect(0,top,w,h*.2);
      c.restore();
    }
    c.strokeStyle='#b9f7ff';c.lineWidth=1.3;c.beginPath();c.arc(x,y,r,0,tau);c.stroke();
    c.save();c.translate(x,rootY);c.scale(1,.26);
    glow(c,0,0,h*(.145-.065*deep),'#031536',orbital*.73);
    c.restore();
    const sunriseX=x-Math.min(r*.72,w*.27);
    sunset(c,sunriseX,y-Math.sqrt(Math.max(0,r*r-(x-sunriseX)**2)),h*(.029-.016*deep));
    // Orbital rocket launch plume arching off Earth's blue limb (18km -> 280km)
    if(alt>18000&&alt<280000){
      const rAlpha=ramp(18000,40000,alt)*(1-ramp(150000,280000,alt));
      drawRocketArc(c,w,h,top+h*.06,t,rAlpha);
    }
    if(alt>120000&&alt<35000000){
      const satAlpha=ramp(120000,280000,alt)*(1-ramp(15000000,35000000,alt));
      drawOrbitalSatellites(c,w,h,t,alt,satAlpha);
    }
    if(alt>205000&&alt<10000000){
      c.globalAlpha=ramp(205000,380000,alt)*(1-ramp(2500000,10000000,alt));
      station(c,w*(.8+.04*Math.sin(t*.24)),h*.39,t);
    }
    if(alt>60000&&alt<15000000){
      drawMeteors(c,w,h,t+2.1,earthAlpha*.75);
    }
    if(deep>0){
      c.globalAlpha=deep*earthAlpha;
      moon??=planetMap(149,true);
      const mx=w*(.79+.026*Math.cos(yaw*.61)),my=h*(.36+.061*Math.sin(t*.12)),mr=Math.min(w*.064,h*.061);
      glow(c,mx,my,mr*2,'#92bbff',.24);
      c.drawImage(moon,mx-mr,my-mr,mr*2,mr*2);
      c.strokeStyle='#9ddfff45';c.beginPath();c.ellipse(x,y,w*.39,h*.09,-.19,0,tau);c.stroke();
    }
    c.restore();
  }
  if(alt>6e8)cosmos(c,w,h,rootX,rootY,alt,t,yaw);
}
