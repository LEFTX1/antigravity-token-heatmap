import { coastline } from './coast.js';
import { emission, stratus } from './environment.js';
import {figMesh, hasFigMesh} from './fig_mesh.js';
import {clamp,random,tau} from './scene.js';

// Y-up. All streets, vehicles and buildings are in metres. Tree vertices use
// normalized coordinates so scrubbing changes a uniform, never the mesh.
function city(){
  const rng=random(71121), data=[];
  const mul=(a,b)=>a.map(x=>x*b), add=(a,b)=>a.map((x,i)=>x+b[i]);
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const unit=a=>mul(a,1/(Math.hypot(...a)||1));
  const color=n=>[n>>16,(n>>8)&255,n&255].map(x=>x/255);
  let kind=0, param=0;
  let smoothNormal;
  function tri(a,b,c,col) {
    const norm=unit(cross(add(b,mul(a,-1)),add(c,mul(a,-1))));
    for(const v of [a,b,c]) data.push(...v,...col,...(smoothNormal?smoothNormal(v):norm),kind,param);
  }
  function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
  function box(x,y,z,w,h,d,n) {
    const col=color(n),l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2,t=y+h;
    quad([l,t,f],[r,t,f],[r,t,b],[l,t,b],col);
    if(h<.03)return; // Lane markings only need a top face.
    quad([l,y,f],[r,y,f],[r,t,f],[l,t,f],col);
    quad([r,y,b],[l,y,b],[l,t,b],[r,t,b],col);
    quad([l,y,b],[l,y,f],[l,t,f],[l,t,b],col);
    quad([r,y,f],[r,y,b],[r,t,b],[r,t,f],col);
  }
  function branch(a,b,r,s,n,k=8){
    const axis=unit(add(b,mul(a,-1))),u=unit(cross(axis,[0,0,1])),v=cross(axis,u);
    const p=(a,r,i)=>add(a,add(mul(u,r*Math.cos(i*tau/k)),mul(v,r*Math.sin(i*tau/k))));
    for(let i=0;i<k;i++) quad(p(a,r,i),p(a,r,i+1),p(b,s,i+1),p(b,s,i),mul(color(n),.87+.19*rng()));
  }
  function rock(x,y,z,w,h,d,n,k=7){
    const pts=[[[x,y-h,z]]],col=color(n);
    if(kind===2)smoothNormal=v=>unit([(v[0]-x)/w,(v[1]-y)/h,(v[2]-z)/d]);
    for(let j=-1;j<2;j++) {
      const ring=[];
      for(let i=0;i<k;i++) {
        const a=(i+.42*j)*tau/k,r=(j?.75:1)*(.88+rng()*.2);
        ring.push([x+w*r*Math.cos(a),y+h*(j*.57+rng()*.21-.105),z+d*r*Math.sin(a)]);
      }
      pts.push(ring);
    }
    pts.push([[x,y+h,z]]);
    const p=(j,i)=>pts[j][i%pts[j].length];
    for(let j=0;j<4;j++) for(let i=0;i<k;i++) {
      const shade=mul(col,.68+j*.122+.12*rng());
      if(j) tri(p(j,i),p(j+1,i),p(j,i+1),shade);
      if(j<3) tri(p(j,i+1),p(j+1,i),p(j+1,i+1),shade);
    }
    smoothNormal=null;
  }
  box(0,-1,0,216,1,216,0x334461);
  // A pedestrian square, two-way avenues, zebra crossings, kerbs.
  const blocks=[];
  for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++){
    const x=i*40,z=j*40;
    blocks.push({x,z,start:data.length/11});
    box(x,0,z,30,.22,30,0x8296a5);
    box(x,.22,z,28,.1,28,0x536e7a);
    if(!i&&!j)continue;
    const dist=Math.hypot(i,j);
    for(const a of [-6.6,6.6])for(const b of [-6.6,6.6]){
      const h=3.4*Math.round(1+rng()*Math.min(22,dist**2*(dist<3.3?.86:1.45)));
      const w=8+rng()*4;
      const c=[0x335476,0x46668a,0x537991,0x6b748d,0x97828b,0x58719a][Math.floor(rng()*6)];
      kind=1;param=rng()*83;
      box(x+a,.32,z+b,w,h,w,c);
      kind=0;
      box(x+a,h+.33,z+b,w+.3,.45,w+.3,0x98a6b9);
      box(x+a,h+.78,z+b,w*.55,1.2,w*.46,0x4d5c77);
      if(h>38) {
        box(x+a,h+1,z+b,.32,6,.32,0x899baa);
        kind=5;box(x+a,h+7,z+b,.5,.58,.5,0xff624c);kind=0;
      }
    }
  }
  const blockEnd=data.length/11;
  for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++){
    for(let n=-3;n<=3;n++){
      box(i*40+n*4,.014,j*40+20,2,.01,.14,0xffd392);
      box(j*40+20,.014,i*40+n*4,.14,.01,2,0xffd392);
    }
  }
  for(const s of [-1,1]){
    kind=0;param=0;
    for(let i=-4;i<=4;i++){
      box(12,.025,s*20+i,2.1,.016,.45,0xfcefdc);
      box(s*20+i,.025,-12,.45,.016,2.1,0xfcefdc);
    }
    for(let i=-12;i<=12;i+=8) {
      for(const [x,z] of [[s*14,i],[i,s*14]]){
        box(x,.2,z,.11,4.4,.11,0x243951);
        kind=5;box(x,4.52,z,.5,.69,.5,0xffdf93);kind=0;
        box(x,5.21,z,.64,.13,.64,0x173450);
        if(i===4)continue;
        branch([x*.85,0,z*.85],[x*.85,2.7,z*.85],.17,.1,0x75473e,5);
        rock(x*.85,3,z*.85,1.45,1.92,1.45,0x27917a,5);
      }
    }
    for(let i=0;i<14;i++){
      kind=3;param=s*(i+1);
      const x=i*15-107,z=s*17.9;
      box(x,.1,z,4,.37,1.86,0x12253d);
      box(x,.42,z,4.2,.58,1.9,[0xffae42,0x4ebac9,0xff7751,0xe8eae8][i%4]);
      box(x-.1*s,1,z,2.45,.55,1.61,0x28425c);
      for(const t of [-1,1]) box(x+2.1*s,.65,z+t*.6,.12,.2,.46,0xffefae);
    }
    for(let i=0;i<5;i++){
      kind=4;param=s*(i+1);
      const x=i*5.2-10,z=s*(9.8+rng());
      box(x,.32,z,.31,.69,.29,0x1f2b52);
      box(x,1.01,z,.48,.58,.32,[0xffb735,0xceefff,0xec6183][i%3]);
      box(x,1.59,z,.28,.30,.3,0xffc09c);
    }
  }
  kind=0;
  branch([0,.3,0],[0,.55,0],8,8,0xdca973,48);
  branch([0,.54,0],[0,.67,0],7.6,7.6,0x154747,48);
  for(let i=0;i<48;i++) {
    const a=i*tau/48;
    tri([0,.68,0],[7.5*Math.sin(a),.68,7.5*Math.cos(a)],[7.5*Math.sin(a+tau/48),.68,7.5*Math.cos(a+tau/48)],color(0x247661));
  }
  // Street frontage, recessed shop windows, awnings and two public benches.
  for(const side of [-1,1]){
    for(let j=-2;j<=2;j++){
      const x=j*40;
      kind=0;
      box(x,.32,side*26,26,3.35,2,0x424e55);
      for(let k=-2;k<=2;k++){
        const shade=[0xb65c43,0x426f7a,0xe8aa60,0x426f7a,0x408977][k+2];
        kind=1;param=7.18+j;
        box(x+k*5,.62,side*25,4.58,2.46,.45,0x6597ac);
        kind=0;box(x+k*5,3.01,side*24.53,4.89,.37,1.35,shade);
        box(x+k*5,2.93,side*23.92,4.89,.12,.12,0xffdcad);
      }
    }
    kind=0;
    for(const dir of [-1,1]){
      const x=dir*2.68,z=side*5.27;
      for(const foot of [-.76,.76])box(x+foot,.68,z,.08,.88,.1,0x233446);
      for(let k=0;k<3;k++){
        box(x,1.06,z-side*k*.16,2.1,.064,.147,0xb9733e);
        box(x,1.17+k*.15,z+side*.082,2.1,.13,.05,0xac5f35);
      }
    }
  }
  const cityEnd=data.length/11;
  // Encode the neighbourhood in the tag, including roofs and road corners.
  for(let i=9;i<data.length;i+=11)data[i]+=20;
  kind=2;
  // Decode the Blender mesh once when the first WebGL canvas becomes visible.
  const packed=atob(figMesh),bytes=new Uint8Array(packed.length);
  for(let i=0;i<packed.length;i++)bytes[i]=packed.charCodeAt(i);
  const view=new DataView(bytes.buffer);
  const corners=4+13*view.getUint32(0,true);
  // Keep Blender's original index buffer so shared vertices only run the
  // wind and leaf shader once per vertex-cache entry.
  const treeIndices=new Uint32Array((bytes.length-corners)/2+112*6);
  for(let i=corners;i<bytes.length;i+=2)treeIndices[(i-corners)/2]=cityEnd+view.getUint16(i,true);
  for(let j=4;j<corners;j+=13){
    data.push(view.getInt16(j,true)/30000,view.getInt16(j+2,true)/30000,view.getInt16(j+4,true)/30000,
      bytes[j+9]/255,bytes[j+10]/255,bytes[j+11]/255,
      view.getInt8(j+6)/125,view.getInt8(j+7)/125,view.getInt8(j+8)/125,kind,bytes[j+12]/255);
  }
  kind=6;
  for(let i=0;i<112;i++){
    param=rng()*tau;
    const r=.16+rng()*.31;
    const x=r*Math.cos(param),y=.22+rng()*.73,z=r*Math.sin(param),col=color(0xffed80);
    tri([x-.003,y-.003,z],[x+.003,y-.003,z],[x,y+.005,z],col);
    tri([x,y-.003,z-.003],[x,y-.003,z+.003],[x,y+.005,z],col);
  }
  const treeEnd=data.length/11;
  for(let i=1;i<=112*6;i++)treeIndices[treeIndices.length-i]=treeEnd-i;
  // The first growth stage has a single slender stem and two open leaves.
  kind=7;
  branch([0,0,0],[0,.8,0],.024,.016,0x6c9239);
  for(const dir of [-1,1]){
    const y=dir===1?.79:.56;
    const a=[0,y,0],tip=[dir*.42,y+.21,dir*.12],mid=[dir*.22,y+.18,dir*.06];
    for(const v of [-1,1]){
      const edge=[dir*.19,y+.085,dir*.05+v*.14];
      tri(a,edge,mid,color(0x57d454));tri(mid,edge,tip,color(0xabea56));
    }
    branch(a,mid,.012,.006,0xb1ef87,5);
  }
  kind=13;
  rock(0,.701,0,.045,.037,.032,0xc88235,9);
  rock(0,.719,0,.042,.024,.032,0xf7c26d,9);
  const seedEnd=data.length/11;
  // The outer district uses simple buildings and a continuous ground plane.
  kind=8;
  quad([-48000,-.6,48000],[48000,-.6,48000],[48000,-.6,-48000],[-48000,-.6,-48000],color(0x607087));
  const groundEnd=data.length/11;
  // A broad meander, with three separated clusters on the far bank.
  const district=random(592);
  const channel=x=>-100-315*Math.cos(.0043*x);
  const towers=[[-554,-372,336,0],[628,-395,298,1],[782,-436,226,2],[-394,-735,216,2],[-804,-372,229,3]];
  const glass=[0x42617d,0x658397,0x38516c,0x89939c,0x456780];
  for(let i=-15;i<=15;i++) for(let j=-14;j<=12;j++){
    const x=i*102+(district()-.5)*34,z=j*102+(district()-.5)*28;
    const r=Math.hypot(x,z),shore=z-channel(x);
    if(r>1490||r<340||Math.abs(shore)<251)continue;
    if(x<0&&x>-940&&Math.abs(z-93-x*.268)<60)continue;
    if(towers.some(([u,v])=>Math.hypot(x-u,z-v)<89))continue;
    const core=Math.min(Math.hypot(x+645,z+502),Math.hypot(x-686,z+519),Math.hypot(x+200,z-997));
    const urban=Math.max(0,1-core/405);
    if(district()>(urban>.1?.88:shore<0?.48:.29))continue;
    const height=12+district()**2*(shore<0?77:29)+urban*(46+110*district());
    const width=36+district()*32, length=26+district()*34;
    param=district()*81;
    kind=1;
    box(x,-1,z,width,height,length,glass[(i*i+j*j)%5]);
    if(height>79){
      box(x,-1,z,width+13,11+height*.035,length+12,0x737d89);
      kind=12;box(x,10+height*.035,z,width+13,1.35,length+12,0xffda9e);
    }
    kind=0;
    box(x,height-1,z,width*.66,3+district()*5,length*.63,0x647080);
    if(height>120){
      kind=12;box(x,height-2,z,width+.1,1.55,length+.1,0xffdb9d);
    }
  }
  // Four landmarks with different profiles and lighting, no separate light objects.
  for(const [x,z,h,shape] of towers){
    param=shape===1?.285:.24;
    if(shape===3){
      kind=0;
      branch([x,-1,z],[x,h+70,z],14,2,0x7b9bac,9);
      for(const sign of [-1,1])branch([x+sign*42,-1,z],[x,h*.42,z],8,4,0x70879a,7);
      for(const level of [.41,.85]){
        const r=level<.5?36:23;
        kind=1;rock(x,h*level,z,r,r*.81,r,0x785479,12);
        kind=12;branch([x,h*level-3,z],[x,h*level+3,z],r,r,0xfca7b3,16);
      }
      kind=5;box(x,h+70,z,4,4,4,0xfe8667);
    }else if(shape===0){
      kind=1; box(x,0,z,66,h,56,0x426281);
      kind=12;
      for(const s of [-1,1])box(x+s*31,0,z+28,2.2,h,2,0xffc574);
      box(x,h-3,z,67,4,57,0xffdd98);
      kind=1;box(x,h,z,42,26,38,0x386376);
      kind=12;box(x,h+26,z,43,3,39,0xffd292);
      kind=0;box(x,h+29,z,3.2,42,3.2,0x708391);
      kind=5;box(x,h+71,z,3.7,4,3.7,0xff5c37);
    }else if(shape===1){
      for(let k=0;k<7;k++){
        const b=41-k*2.2;
        kind=1;branch([x,k*h/7,z],[x,(k+1)*h/7,z],b,b-2.2,0x416a8c,14);
        kind=12;branch([x,(k+1)*h/7-2,z],[x,(k+1)*h/7,z],b-2,b-2,0x70e0ff,14);
      }
      kind=12;branch([x,h,z],[x,h+13,z],25.6,23,0x88dcef,14);
    }else{
      for(let k=0;k<3;k++){
        kind=1;box(x+k*4,k*h/3,z,69-k*12,h/3,49-k*5,0x5e7081);
        kind=12;box(x+k*4,(k+1)*h/3-2,z,70-k*12,2,50-k*5,0xffd597);
      }
    }
  }
  // The main bridge follows the bend diagonally. Keep the other reach open.
  const pt=(t,y=20,offset=0)=>[-168-695*t+offset*.25,y,48-186*t-offset*.966];
  kind=0;
  branch(pt(.102,13),pt(1,13),13,13,0x678694,6);
  kind=12;
  for(const edge of [-10,10])branch(pt(.102,22,edge),pt(1,22,edge),1.55,1.55,0xffbe6d,5);
  for(const [v,t] of [[.102,0],[1,1.18]]){
    kind=0;
    branch(pt(v,13),pt(t,-10),13,13,0x678694,6);
    for(const offset of [0,.066]){
      const u=v+offset*(v===1?1:-1);
      branch(pt(u,-1),pt(u,v===u?15:6),4,4,0x82919c,6);
    }
    kind=12;
    for(const s of [-10,10])branch(pt(v,22,s),pt(t,0,s),1.55,1.55,0xffbe6d,5);
  }
  for(const v of [.27,.565]){
    kind=0;
    branch(pt(v,-2),pt(v,103),6,3.4,0xd2e4f4,6);
    kind=12;
    branch(pt(v,23,-4),pt(v,104,-3),1.75,1.75,0xfff2de,4);
    for(const sign of [-1,1])for(let k=1;k<=5;k++)
      branch(pt(v,101-k*6),pt(v+sign*k*.027,24),1.15,.9,0xffce98,4);
  }
  // Two ferries and clusters of shade trees on the promenade.
  for(const [x,z] of [[365,-146],[488,70]]){
    kind=0;box(x,0,z,41,4,11,0xd1d9e4);
    box(x,4,z,28,4,9,0x697e97);
    kind=12;box(x,5,z,29,1.8,9.4,0xffd09a);
    box(x,8,z,23,1.3,9,0xcceaff);
  }
  kind=0;
  // Silhouette-only LOD for distant vegetation. No hidden bottom faces.
  function copse(x,z,r,h,n){
    const col=color(n);
    const tip=[x+r*.17,h,z],edge=i=>[x+r*Math.cos(tau*i/5),h*.4,z+r*Math.sin(tau*i/5)];
    for(let i=0;i<5;i++){
      tri(edge(i),tip,edge(i+1),col);
      tri(edge(i),edge(i+1),[x,-.7,z],mul(col,.69));
    }
  }
  for(let j=0;j<64;j++){
    const a=tau*j/64,rad=109+district()*134;
    const x=rad*Math.cos(a),z=rad*Math.sin(a);
    for(let k=0;k<3;k++){
      const u=x+district()*31,v=z+district()*24;
      if(v-channel(u)<210||Math.abs(Math.hypot(u,v)-153-23*Math.sin(.03*u))<14)continue;
      const r=5+7*district();
      copse(u,v,r,r*(1.65+district()*.7),[0x234e40,0x3b734e,0x55783b][k]);
    }
  }
  for(let x=-920;x<=920;x+=14+district()*18){
    const r=4+district()*6;
    copse(x,channel(x)-215,r,r*2.07,0x285946);
  }
  const verge=random(881);
  for(let i=0;i<178;i++){
    const x=verge()*1950-975,z=verge()*1450-950;
    if(Math.abs(z-channel(x))<223||Math.hypot(x,z)<278)continue;
    const r=8+verge()*15;
    copse(x,z,r,r*1.54,0x376448);
  }
  const districtEnd=data.length/11;
  // A ring of ridged terrain. All ridges participate in the city's depth test.
  kind=11;
  const count=188;
  const radial=[1530,1960,2330,2880,3440,4230,5260,6450,7650,9250];
  const heights=[-20,65,116,206,154,326,445,301,601,803];
  const rough=Array.from({length:count},()=>district()-.5);
  let inner;
  radial.forEach((radius,j)=>{
    const ring=[];
    for(let i=0;i<count;i++){
      const a=tau*i/count;
      const ridge=.78+.30*Math.sin(5*a+j*.31)+.18*Math.sin(13*a+j*.32)+.10*Math.cos(31*a+j*.42)+rough[i]*.10+.11*district();
      const r=radius*(1+.061*Math.sin(8*a+j*.4)+.057*district());
      const x=Math.sin(a)*r,z=Math.cos(a)*r;
      const valley=clamp((Math.abs(z-channel(x))-230)/385,0,1);
      const peak=j?Math.max(10,heights[j]*ridge):heights[j];
      ring.push([x,j<6?peak*valley-23*(1-valley):peak,z]);
    }
    if(j)for(let i=0;i<count;i++){
      const k=(i+1)%count;
      param=j;
      quad(inner[i],ring[i],ring[k],inner[k],color(j<4?0x274a40:j<7?0x425750:0x647682));
    }
    inner=ring;
  });
  const terrainEnd=data.length/11;
  // Horizontal cloud layers in metres. They share the exact camera and depth
  // buffer of the city, branches, and roots. Draw far layers first.
  kind=9;
  const layers=[940,2080];
  for(const y of layers){
    param=y;
    quad([-90000,y,90000],[90000,y,90000],[90000,y,-90000],[-90000,y,-90000],color(0xffffff));
  }
  // Cumulus banks have real positions above the lower stratus decks. Their
  // soft lobes use camera-facing quads and are depth tested against the tree.
  const bankStart=data.length/11;
  kind=10;
  for(let j=0;j<115;j++){
    const angle=j*2.39996323,r=1250+Math.pow(district(),1.31)*27800;
    const x=r*Math.sin(angle),z=r*Math.cos(angle);
    const span=430+district()*1200+r*.033;
    const y=1430+district()*940;
    for(let i=0;i<8;i++){
      const cx=x+span*(district()-.5)*2,cz=z+span*(district()-.5)*2;
      const cy=y+span*(district()-.35)*.43;
      const width=span*(.5+district()*.68),rise=width*(.31+district()*.26);
      const center=[cx,cy,cz];
      const point=(u,v)=>data.push(...center,u,v,width,rise,0,0,kind,j);
      point(-1,-1);point(1,-1);point(1,1);
      point(1,1);point(-1,1);point(-1,-1);
    }
  }
  // Side by side on the 68 cm lawn. All dimensions below are in metres
  // above the turf. These stay fixed as the tree grows.
  const friendsStart=data.length/11;
  kind=14;
  const dark=0x211a2d,white=0xfff3dc,ginger=0xf49335,brown=0x904027;
  function actor(x,z,turn){
    const s=Math.sin(turn),c=Math.cos(turn);
    const at=([u,h,v])=>[x+u*c+v*s,h+.68,z+v*c-u*s];
    const limb=(a,b,r,e,col)=>branch(at(a),at(b),r,e,col,8);
    const oval=(a,h,b,w,l,d,n,k=9)=>{
      const col=color(n),p=(i,j)=>{
        const r=Math.sin(j*Math.PI/6),u=Math.cos(i*tau/k),v=Math.sin(i*tau/k);
        return at([a+w*r*u,h+l*Math.cos(j*Math.PI/6),b+d*r*v]);
      };
      const ctr=at([a,h,b]);
      smoothNormal=v=>unit(add(v,mul(ctr,-1)));
      for(let i=0;i<k;i++)for(let j=0;j<6;j++){
        if(j)tri(p(i,j),p(i+1,j),p(i,j+1),col);
        if(j<5)tri(p(i,j+1),p(i+1,j),p(i+1,j+1),col);
      }
      smoothNormal=null;
    };
    return {oval,limb};
  }
  for(const dog of [false,true]){
    param=dog?2:1;
    const {oval:o,limb:l}=actor(dog?.67:-.56,0,dog?-.64:.55);
    const fur=dog?0xffce83:ginger;
    if(!dog){
      // A sitting tabby with white socks and a curled, ringed tail.
      o(0,.108,-.034,.083,.11,.092,fur);
      o(0,.118,.024,.057,.089,.058,white);
      for(const s of [-1,1]){
        l([s*.036,.14,.038],[s*.038,.022,.069],.023,.018,fur);
        o(s*.039,.016,.071,.025,.016,.033,white);
        l([s*.055,.247,.008],[s*.083,.32,.012],.043,.003,ginger);
        l([s*.057,.26,.039],[s*.082,.313,.018],.021,.002,0xf47868);
      }
      o(0,.22,.02,.103,.083,.088,fur);
      for(const s of [-1,1]){
        o(s*.041,.223,.101,.013,.017,.01,dark);
        o(s*.04,.229,.111,.004,.005,.003,white,6);
        o(s*.022,.193,.1,.03,.021,.015,white);
        l([s*.09,.208,.059],[s*.064,.2,.085],.01,.003,brown);
      }
      for(let i=-1;i<=1;i++)l([i*.029,.288,.058],[i*.022,.25,.1],.009,.003,brown);
      o(0,.201,.116,.011,.008,.008,0x76352c);
      param=4;
      const tail=[[0,.06,-.063],[-.115,.035,-.08],[-.182,.065,-.075],[-.215,.13,-.06],[-.231,.16,-.048],[-.255,.17,-.03]];
      tail.slice(1).forEach((p,i)=>l(tail[i],p,.022,.022,[ginger,brown,ginger,brown,white][i]));
      o(-.255,.17,-.03,.022,.022,.022,white);
    }else{
      // A small retriever, with paws on the same ground line as the cat.
      o(0,.212,-.046,.143,.18,.179,fur);
      o(0,.236,.042,.102,.143,.112,white);
      for(const s of [-1,1]){
        o(s*.114,.101,-.06,.078,.102,.112,fur);
        l([s*.069,.25,.085],[s*.078,.038,.12],.043,.033,fur);
        o(s*.08,.031,.131,.047,.031,.063,white);
      }
      o(0,.36,.016,.136,.049,.13,0x06b7a2);
      o(0,.332,.149,.031,.033,.013,0xffac25);
      o(0,.472,.021,.162,.148,.147,fur,12);
      for(const s of [-1,1]){
        o(s*.151,.433,.016,.059,.119,.082,brown);
        o(s*.065,.486,.15,.019,.023,.015,dark);
        o(s*.06,.494,.165,.006,.006,.005,white,6);
      }
      o(0,.407,.15,.084,.06,.057,white);
      o(0,.428,.207,.035,.023,.019,dark);
      o(0,.379,.197,.023,.029,.011,0xff7379);
      param=5;
      l([.07,.17,-.135],[.197,.247,-.226],.04,.031,fur);
      l([.197,.247,-.226],[.22,.319,-.23],.031,.018,white);
    }
  }
  {
    param=3;
    const {oval:o,limb:l}=actor(1.49,0,-.85);
    const coat=0xf49729,jeans=0x284464,skin=0xffb684,hair=0x492a31;
    for(const s of [-1,1]){
      l([s*.091,.855,0],[s*.127,.09,-s*.039],.101,.069,jeans);
      o(s*.127,.072,.046-s*.039,.077,.071,.139,0x1b3048);
      o(s*.127,.033,.05-s*.039,.081,.032,.145,white);
      l([s*.193,1.255,0],[s*.24,1.01,.055],.085,.073,coat);
      l([s*.24,1.01,.055],[s*.16,.93,.148],.074,.059,coat);
      o(s*.16,.93,.15,.062,.057,.054,skin);
    }
    o(0,.836,0,.202,.12,.143,jeans);
    l([0,.816,0],[0,1.257,0],.222,.205,coat);
    o(0,1.258,0,.225,.126,.191,coat);
    o(0,1.329,-.03,.225,.095,.209,0xb64a27);
    l([0,1.3,0],[0,1.46,0],.077,.072,skin);
    o(0,1.515,.035,.147,.165,.142,skin,12);
    for(const s of [-1,1]){
      o(s*.136,1.5,.028,.029,.042,.022,skin);
      o(s*.056,1.504,.167,.011,.015,.008,dark);
      l([s*.051,1.303,.164],[s*.058,1.12,.197],.006,.006,white);
    }
    o(0,1.49,.177,.02,.019,.018,skin);
    o(0,1.554,-.048,.161,.151,.146,hair);
    o(0,1.606,.03,.158,.056,.149,hair);
    o(0,1.641,.014,.173,.109,.174,0x176f80,12);
    o(0,1.611,.156,.168,.022,.125,0x209e9f);
  }
  param=0;
  const garden=random(632);
  // One static mesh of grass blades and daisies, only visible near the ground.
  for(let i=0;i<225;i++){
    const a=garden()*tau,r=.155+garden()*2.42;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    if(Math.abs(z)<.27&&Math.abs(x)>.32||z>-.65&&Math.abs(x)<.34)continue;
    for(let j=0;j<3;j++){
      const v=.026+garden()*.055;
      tri([x-.008,.676,z],[x+(j-1)*.035,.68+v,z-.02],[x+.008,.676,z+.019],color([0x6aae4f,0x42803e,0xb1c858][j]));
    }
    if(i%9===0){
      for(let j=0;j<5;j++)tri([x,.739,z],[x+.029*Math.cos(j*1.256),.756,z+.03*Math.sin(j*1.256)],[x+.029*Math.cos((j+.7)*1.256),.757,z+.03*Math.sin((j+.7)*1.256)],color(i%2?0xffdfa4:0xfff7c6));
      rock(x,.74,z,.012,.011,.012,0xffb02a,4);
    }
  }
  for(let i=0;i<100;i++){
    const a=tau*garden(),r=1.95+garden()*1.8;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    if(z>0&&Math.abs(x)<2.8)continue;
    rock(x,.735,z,.2,.08+.14*garden(),.19,0x397934,5);
    if(i%2)rock(x,.871,z,.055,.06,.06,i%3?0xffda66:0xff8699,4);
  }
  const vertices=new Float32Array(data);
  data.length=0;
  return {vertices,treeIndices,friendsStart,cityEnd,treeEnd,blocks,blockEnd,seedEnd,groundEnd,districtEnd,terrainEnd,layers,bankStart};
}

// Tileable, mipmapped relief texture. One upload per context.
let reliefPixels,reliefJob;
function* buildRelief(){
  const rng=random(5377),n=384,data=new Uint8Array(n*n*2);
  const height=new Float32Array(n*n);
  for(let k=4;k<=256;k*=2){
    const weight=Math.pow(4/k,.66);
    const v=new Float32Array(k*k);
    for(let i=0;i<v.length;i++)v[i]=rng();
    const f=x=>x*x*(3-2*x);
    for(let j=0;j<n;j++){
      if(!(j%48))yield;
      const y=j*k/n,b=Math.floor(y),t=f(y-b),m=b*k,q=(b+1)%k*k;
      for(let i=0;i<n;i++){
        const x=i*k/n,a=Math.floor(x),s=f(x-a),p=(a+1)%k;
        height[j*n+i]+=((v[m+a]*(1-s)+v[m+p]*s)*(1-t)+(v[q+a]*(1-s)+v[q+p]*s)*t)*.23*weight;
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    if(!x&&!(y%48))yield;
    const i=y*n+x,h=height[i],s=h-height[(y+n-3)%n*n+(x+n-3)%n];
    data[2*i]=clamp(128+(h-.287)*1120,0,255);
    data[2*i+1]=clamp(128+s*3040,0,255);
  }
  reliefPixels=data;
}
function prepareRelief(){
  if(reliefPixels)return;
  reliefJob??=buildRelief();
  if(reliefJob.next().done)reliefJob=null;
}
function cloudTexture(gl){
  while(!reliefPixels)prepareRelief();
  const n=384;
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,n,n,0,gl.RG,gl.UNSIGNED_BYTE,reliefPixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  reliefPixels=null;
  return tex;
}

// Four tileable material channels baked once per plugin page. Mipmaps
// integrate distant windows into a stable glow as the camera moves.
let materialPixels;
function materials(gl) {
  const n=256;
  if(!materialPixels){
    const rng=random(15739), pixels=new Uint8Array(n*n*4);
    const bark=Float32Array.from({length:n},()=>rng());
    const windows=Float32Array.from({length:32*16},()=>rng());
    const noise=Float32Array.from({length:64*64},()=>rng());
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const offset=((y<<8)+x)*4;
      const grain=noise[(y>>2)*64+(x>>2)];
      const tuft=noise[(y>>4)*64+(x>>4)];
      const ripple=Math.sin(x*.92+y*.36+tuft*14)+Math.sin(x*.28-y*1.57+grain*3);
      pixels[offset]=clamp(82*grain+72*tuft+106*rng()+ripple*32,0,255);
      const warp=(x+3*Math.sin(y*.073+Math.sin(x*.17)*2)+1.4*Math.sin(x*.37-y*.14)+256)|0;
      pixels[offset+1]=clamp(52*bark[(warp>>2)&63]+125*bark[warp&255]+69*rng(),0,255);
      const pane=windows[(y>>4)*32+(x>>3)], strip=windows[(y>>4)*32+(x>>5)];
      const frame=(x&7)===0||(y&15)<3;
      pixels[offset+2]=frame?0:(pane+.46*strip>1.045?Math.floor(135+115*strip):pane> .46?18:0);
      pixels[offset+3]=frame?20:Math.floor(60+95*pane+40*strip+37*(y%16)/16);
    }
    materialPixels=pixels;
  }
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,materialPixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  materialPixels=null;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  return tex;
}

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 tint;
layout(location=2) in vec3 normal;
layout(location=3) in vec2 meshTag;
uniform vec3 eye,side,up,look;
uniform float time,height,aspect,nearZ,optics;
uniform bool limbPass;
uniform vec3 breeze;
out vec3 vColor,world;
out vec3 norm,localPos;
flat out vec2 info;
out float depth;
void main(){
  if(limbPass){
    vec2 clip=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    gl_Position=vec4(clip,0.,1.);
    world=look+(clip.x*aspect*side+clip.y*up)/(2.04*optics);
    return;
  }
  vec3 p=pos,shading=normal;
  vec2 tag=meshTag;
  if(tag.x>=20.){
    tag.x-=20.;
    p.y-=35.*smoothstep(2650.,8200.,eye.y);
  }
  if(tag.x==2. || tag.x==6. || tag.x==7.){
    float size=height*(1.-.18*smoothstep(90.,650.,height));
    if(tag.x==2.||tag.x==6.){
      // Open a narrow sapling into a broad, tiered mature tree.
      float maturity=smoothstep(.6,3.4,height);
      p.xz*=mix(.59,1.,maturity);
      p.y-=.075*(1.-maturity)*sin(p.y*3.14159);
    }
    float juvenile=smoothstep(.58,1.50,height);
    if(tag.x==7.){
      size*=1.-juvenile;
      p.xz*=vec2(1.02,1.14);
      p.y*=1.-.06*juvenile;
    }else{
      size*=juvenile*mix(.63,1.,smoothstep(1.,4.,height));
      p.y*=mix(.94,1.,juvenile);
      if(juvenile==0.)p.y=0.;
      if(pos.y<.15)size*=mix(1.,.65,smoothstep(4000000.,100000000.,height));
    }
    if(tag.x==6.) p+=vec3(.032*cos(time+tag.y),.047*sin(time*1.27+tag.y*7.),.03*sin(time+tag.y));
    // The shared bend field keeps forks welded. Only the leaf tips carry Flex.
    float travel=dot(pos.xz,breeze.xy);
    float flex=smoothstep(.08,.99,pos.y);
    float gust=(.71+.29*sin(.73*time-3.6*travel))*breeze.z;
    float slow=sin(time*1.36-1.45*pos.y)+.38*sin(2.24*time-3.5*travel);
    float twig=sin(3.3*time-9.*travel+pos.y*5.);
    float radius=min(1.,length(pos.xz)*3.);
    float bend=gust*(.026*slow*pos.y*pos.y+.008*twig*radius*flex);
    p.xz+=breeze.xy*bend+vec2(-breeze.y,breeze.x)*.007*sin(1.81*time-5.*pos.z)*flex*gust;
    p.y+=gust*(.008*radius*twig*flex-.021*slow*travel*pos.y);
    if(tag.x==2.&&tag.y>0. || tag.x==7.&&tint.g>tint.r){
      float weight=tag.x==7.?smoothstep(.02,.4,abs(pos.x)):tag.y;
      float flutter=sin(time*8.5+dot(pos,vec3(25.,21.,-19.)))+.47*sin(12.*time+pos.z*29.);
      float tip=weight*gust*flutter;
      p.y+=tip*(tag.x==7.?.027:.006);
      p.xz+=.0036*tip*breeze.xy;
      shading+=vec3(breeze.x,.32,breeze.y)*tip*.33;
    }
    p*=vec3(size,height,size);
    p.y+=.68-1.3*smoothstep(75.,205.,height)*(1.-smoothstep(.0,.09,pos.y));
  }
  if(tag.x==14.){
    if(tag.y==4.)p.z+=.03*sin(2.*time)*smoothstep(.56,.8,-p.x);
    if(tag.y==5.)p.x+=.048*sin(5.*time)*smoothstep(.85,.986,p.y);
    p.x+=sign(p.x)*smoothstep(2.,12.,height)*(tag.y>0.?1.65:0.);
    p.y-=1.81*smoothstep(16.,20.,height);
  }
  if(tag.x==13.)p.y-=.08*smoothstep(0.,.12,height);
  // Wrap the centre of each actor, keeping all vertices together.
  if(tag.x==3.){
    float centre=(abs(tag.y)-1.)*15.-107.;
    p.x+=mod(centre+time*sign(tag.y)*8.+106.,212.)-106.-centre;
  }
  if(tag.x==4.){
    float centre=(abs(tag.y)-1.)*5.2-10.;
    p.x+=mod(centre+time*sign(tag.y)*1.4+13.,26.)-13.-centre;
    p.y+=abs(sin(time*5.+centre))*.055;
  }
  if(tag.x==10.){
    p+=side*tint.x*tint.z+up*tint.y*normal.x;
    p.x+=sin(time*.014+tag.y)*610.;
  }
  vec3 d=p-eye;
  depth=dot(d,look);
  gl_Position=vec4(2.04*optics*dot(d,side)/aspect,2.04*optics*dot(d,up),depth-2.*nearZ,depth);
  vColor=tint;world=p;norm=shading;localPos=pos;info=tag;
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 vColor,world;
in vec3 norm,localPos;
flat in vec2 info;
in float depth;
out vec4 result;
uniform float time,day,height,cityFade,epoch,season;
uniform vec3 eye,sunDir,horizon;
uniform float overcast;
uniform sampler2D relief,materials;
uniform bool limbPass;
// Local tangent frame in metres. A fixed radius keeps the view continuous
// from the first glimpse above the clouds all the way to orbital distances.
uniform float earthMix,skyGain;
uniform sampler2D starlight,cloudField,landMask;
uniform bool useCloud;
void drawLimb(){
  vec3 ray=normalize(world);
  // Longitude wraps. Clamp the latitude, and use ray derivatives to avoid
  // a mip seam as atan crosses the negative axis.
  vec2 skyUV=vec2(.5+atan(ray.x,-ray.z)*.15915494,.5-asin(clamp(ray.y,-1.,1.))*.31830989);
  float lod=max(0.,log2(max(length(dFdx(ray)),length(dFdy(ray)))*490.));
  vec3 dust=textureLod(starlight,skyUV,lod).rgb*skyGain*mix(smoothstep(-.07,.11,ray.y),1.,smoothstep(10000.,17000.,height));
  const float R=6371000.;
  vec3 offset=eye/R;
  vec3 origin=offset+vec3(0.,1.,0.);
  float b=dot(origin,ray);
  float c=max(0.,dot(offset,offset)+2.*offset.y);
  float tangent=sqrt(c);
  float edge=(-b-tangent)*max(1.,tangent);
  float feather=max(.00001,fwidth(edge));
  float sky=max(0.,-edge);
  float dawn=pow(clamp(dot(ray,sunDir),0.,1.),10.)*day;
  float orbit=smoothstep(.003,.045,offset.y);
  vec3 air=mix(vec3(.095,.158,.265),vec3(.53,.72,.92),day);
  air=mix(air,mix(vec3(.018,.17,.39),vec3(.13,.50,.93),day),orbit);
  vec3 haze=air*exp(-sky*mix(5.,22.,orbit))+vec3(.10,.33,.46)*exp(-sky*63.)*orbit;
  haze+=vec3(.98,.48,.14)*dawn*exp(-sky*20.);
  if(edge < -feather||earthMix==0.){
    float a=earthMix*exp(-sky*mix(10.,6.5,orbit));
    float skyOpacity=max(dust.r,max(dust.g,dust.b));
    result=vec4(haze*a+dust*(1.-a),a+skyOpacity*(1.-a));return;
  }
  // Rationalized near intersection avoids cancellation close to the ground.
  vec3 impact=cross(origin,ray);
  float dist=c/max(.000001,-b+sqrt(max(0.,1.-dot(impact,impact))));
  vec3 P=normalize(origin+ray*dist);
  // The tree's local up vector goes through SW China. Longitudes run
  // east along X. Sample the whole sphere, including the far horizon.
  float north=P.y*.422618-P.z*.906308;
  float lon=atan(P.x,P.y*.906308+P.z*.422618);
  vec2 uv=vec2(.785+lon*.15915494,.5-asin(clamp(north,-1.,1.))*.31830989);
  float lodGeo=clamp(log2(max(length(dFdx(P)),length(dFdy(P)))*326.),0.,8.);
  float land=textureLod(landMask,uv,lodGeo).r;
  vec2 macro=texture(relief,uv*vec2(9.,5.)).rg;
  vec2 tiny=texture(relief,uv*vec2(61.,30.)).rg;
  float rock=.6*macro.g+.4*tiny.r;
  vec2 skyFlow=uv*vec2(4.,2.)+vec2(-time*.00011,0.);
  skyFlow.x+=.066*sin(15.*north)+.016*sin(39.*north);
  skyFlow+=.04*(macro-.5);
  float weather=useCloud?texture(cloudField,skyFlow).r:macro.r;
  float detail=useCloud?texture(cloudField,skyFlow*vec2(2.,3.)).r:tiny.g;
  float cloud=smoothstep(.14,.76,weather*.71+.29*detail)*.77+.11*detail;
  float nearby=1.-smoothstep(.018,.135,dist);
  vec2 terrain=P.xz*(R/84000.)+vec2(.457,.686);
  vec2 hills=texture(relief,terrain*.77).rg;
  vec2 valleys=texture(relief,terrain*5.4+.15*hills).rg;
  vec2 crags=texture(relief,terrain*23.+.025*valleys).rg;
  vec2 flow=terrain*.49+.009*hills+vec2(.00014*time,.31);
  float cumulus=useCloud?texture(cloudField,flow).r:hills.g;
  float tuft=useCloud?texture(cloudField,flow*5.7+.006*valleys).r:valleys.r;
  float cover=smoothstep(.175,.65,.61*cumulus+.26*tuft+.13*crags.r+.14*overcast);
  cloud=mix(cloud,cover*(.64+.28*valleys.g),nearby);
  rock=mix(rock,.44*hills.r+.31*valleys.r+.25*crags.g,nearby);
  float shadow=cloud*.5;
  float edgeAir=exp(-edge*12.);
  vec3 keyDir=normalize(mix(vec3(-.87,.24,-.54),sunDir,day*.81));
  float light=dot(P,keyDir);
  float lit=mix(smoothstep(-.12,.13,light),day,nearby);
  float desert=smoothstep(.27,.57,macro.r+.16*sin(3.*lon))*(1.-smoothstep(.38,.61,abs(north)));
  vec3 ground=mix(vec3(.076,.29,.22),vec3(.62,.44,.24),desert)*(.66+.63*rock);
  vec3 foothills=mix(vec3(.045,.107,.13),vec3(.26,.435,.315),smoothstep(.27,.69,rock));
  ground=mix(ground,foothills*(.67+.7*valleys.g),nearby);
  vec3 water=mix(vec3(.01,.055,.172),vec3(.018,.226,.43),.34+.46*macro.r);
  float snow=smoothstep(.83,1.01,abs(north)+.09*tiny.r);
  vec3 albedo=mix(mix(water,ground,land),vec3(.87,.93,1.),snow);
  float spec=pow(max(dot(reflect(ray,P),keyDir),0.),68.);
  vec3 earth=albedo*(.52+.7*max(0.,light))*(1.-shadow*.45);
  earth+=vec3(.89,.75,.58)*spec*(1.-land)*.67;
  earth=mix(earth,vec3(.88,.955,1.),cloud*(.82+.27*tiny.g));
  earth=mix(vec3(.007,.018,.054)+earth*vec3(.09,.15,.26),earth,lit);
  earth+=vec3(.10,.14,.21)*cloud*nearby*(1.-lit);
  float coast=textureLod(landMask,uv,4.).r;
  float city=smoothstep(.66,.95,tiny.r)*smoothstep(.61,.93,tiny.g)*land;
  city*=clamp(.21+2.8*(1.-coast),0.,1.)*(1.-lit)*(1.-snow);
  float towns=smoothstep(.63,.82,valleys.g)*smoothstep(.55,.81,crags.r);
  city=mix(city,.68*towns*land*(1.-lit),nearby);
  earth+=vec3(1.,.61,.23)*city*(1.-cloud);
  earth+=vec3(.21,.085,.031)*exp(-abs(light)*18.)*(.43+cloud);
  float fog=1.-exp(-dist*88.);
  earth=mix(earth,air*.91,max(edgeAir*.82,fog*(1.-orbit)));
  earth+=orbit*(vec3(.05,.30,.42)*exp(-edge*62.)+vec3(.19,.42,.43)*exp(-abs(edge)*219.));
  earth+=vec3(.81,.39,.11)*dawn*edgeAir;
  result=vec4(mix(haze,earth,smoothstep(-feather,feather,edge))*earthMix,earthMix);
}

void main(){
  if(limbPass){drawLimb();return;}
  vec3 sun=normalize(mix(sunDir,vec3(-.74,.83,.33),smoothstep(17000.,76000.,height)));
  vec3 cloudLight=mix(vec3(.17,.25,.45),vec3(1.),day);
  if(info.x==10.){
    vec2 uv=vColor.xy;
    float dist=length(uv);
    if(dist>1.13||depth<800.){result=vec4(0.);return;}
    vec2 n=texture(relief,uv*.31+vec2(info.y*.52,.012*time)).rg;
    float edge=dist+.27*(n.r-.5);
    float a=(1.-smoothstep(.40,1.,edge))*smoothstep(800.,3500.,depth)
      *smoothstep(900.,2400.,height)*(1.-smoothstep(19000.,41000.,height))*.48;
    a*=mix(.32,.66,smoothstep(2400.,5800.,height))*(1.-earthMix)*(1.-smoothstep(.72,.995,dist));
    a*=mix(.22,1.,smoothstep(1400.,4200.,length(world.xz)));
    if(a<.003){result=vec4(0.);return;}
    float lit=clamp(.57+.43*uv.y-.23*uv.x+.48*(n.g-.5)+.11*n.r,0.,1.);
    vec3 cloud=mix(vec3(.29,.41,.69),vec3(1.,.995,.97),lit);
    cloud=mix(cloud,vec3(.67,.81,.95),smoothstep(12000.,31000.,depth)*.62);
    result=vec4(cloud*cloudLight*a,a);return;
  }
  if(info.x==9.){
    float y=info.y;
    vec2 uv=(world.xz+vec2(time*(13.+.003*y),-time*8.))/(3500.+y*1.42)+vec2(y*.0031,y*.0013);
    vec2 noise=texture(relief,uv).rg;
    vec2 micro=texture(relief,uv*3.8+vec2(.15,.47)).rg;
    float d=noise.r*.74+micro.r*.26;
    if(useCloud)d=mix(d,.29+.69*texture(cloudField,uv*.29).r,.53);
    float light=.79*noise.g+.34*micro.g-.084;
    float coverage=smoothstep(.48,.82,d);
    float high=smoothstep(900.,3300.,height);
    // Open drifting cloud windows around the trunk & downtown skyline so buildings, bridge and river remain clearly glimpsed below
    float cityWindow=mix(.20,1.,smoothstep(550.,3400.,length(world.xz)));
    float deckWeight=y<1500.?.68:.84;
    float alpha=coverage*mix(.28,.56,high)*deckWeight*cityWindow*(1.-earthMix);
    alpha*=smoothstep(.035,.22,abs(eye.y-y)/depth);
    alpha*=smoothstep(25.,240.,abs(eye.y-y))*(1.-smoothstep(23000.,62000.,depth));
    alpha*=1.-smoothstep(42000.,84000.,max(abs(world.x),abs(world.z)));
    alpha*=smoothstep(800.,1300.,height)*(1.-smoothstep(14500.,45000.,height));
    if(alpha<.004){result=vec4(0.);return;}
    vec3 col=mix(vec3(.46,.59,.78),vec3(1.,.98,.94),clamp(.28*d+.94*light,0.,1.));
    col=mix(col,vec3(.72,.84,.96),smoothstep(4200.,26000.,depth)*.58);
    if(eye.y<y)alpha*=.074;
    result=vec4(col*cloudLight*alpha,alpha);return;
  }
  vec3 N=normalize(norm);
  float lambert=max(dot(N,sun),0.);
  float night=1.-day;
  vec3 ambient=mix(vec3(.14,.21,.34),vec3(.53,.60,.69),day);
  vec3 direct=mix(vec3(.27,.39,.62),vec3(1.02,.87,.67),day)*(1.-.54*overcast);
  vec3 c=vColor*(ambient+direct*lambert);
  if(info.x==11.){
    vec2 reliefUV=world.xz*.0009+world.y*.00038;
    float crag=texture(materials,reliefUV).r;
    crag=.71*crag+.29*texture(materials,reliefUV*3.2).r;
    N=normalize(N+vec3(0.,.68,0.));lambert=max(0.,dot(N,sun));
    float rock=smoothstep(.52,.84,N.y);
    vec3 terrain=mix(vec3(.3,.32,.36),vColor,rock);
    float snow=smoothstep(1020.,1420.,world.y+crag*170.)*smoothstep(.35,.85,N.y);
    terrain=mix(terrain,vec3(.91,.96,1.),snow);
    c=terrain*(ambient*.75+direct*lambert*.82)*(.64+.64*crag);
    float air=smoothstep(850.,8500.,depth);
    c=mix(c,horizon,.22+air*.63+overcast*.07);
    // Grass and foothills meet at a shared shoreline, even from above.
    float bottom=1.-smoothstep(0.,87.,world.y);
    c=mix(c,vec3(.155,.303,.197)*(ambient+direct*.7)*(.78+.44*crag),bottom*.87);
    float fade=cityFade*(1.-smoothstep(10500.,24000.,depth));
    result=vec4(c*fade,fade);return;
  }
  if(info.x==12.)c=vColor*mix(1.05,.84,day);
  if(info.x==1. && N.y<.5){
    float sideX=abs(N.x)>.5?world.z:world.x;
    float style=fract(info.y*77.3);
    vec2 uv=vec2(sideX/(style>.70?3.8:2.65),world.y/3.45);
    vec2 pane=texture(materials,uv/vec2(32.,16.)+info.y,.74).ba;
    vec3 view=normalize(eye-world);
    float rim=1.-abs(dot(view,N));
    float glass=pane.y;
    vec3 reflection=mix(vec3(.097,.17,.29),vec3(.59,.81,1.),day);
    c=mix(c,reflection*glass*(.81+lambert*.52+rim*rim),.29+style*.29);
    vec3 lamp=mix(vec3(1.,.56,.23),vec3(.65,.83,1.),step(.73,style));
    c+=lamp*pane.x*(.48+.25*style)*(.035+.965*night);
    // Filter facade bands towards the horizon to avoid subpixel flicker.
    float band=world.y/(9.+style*7.);
    float lod=1.-smoothstep(.28,.85,fwidth(band));
    float floorLight=1.-smoothstep(.09,.24,abs(fract(band)-.5));
    c+=lamp*floorLight*lod*(.047*day+.145*night)*(.4+.6*glass);
    c*=1.-.14*day*(1.-floorLight)*lod;
    float edge=1.-smoothstep(.0,.075,abs(fract(uv.x*.19)-.5));
    c+=lamp*(.12*night*edge)*step(.78,style);
    float sheen=smoothstep(.07,.91,world.y/270.+.29*rim);
    c+=vec3(.26,.22,.15)*lambert*day*glass;
    c+=day*sheen*vec3(.085,.15,.21)*(.5+glass);
    c=mix(c,vec3(.86,.65,.39),.13*(1.-day)*sheen*lambert);
    c*=.7+.3*smoothstep(0.,24.,world.y);
    c+=vec3(.12,.08,.035)*night*(1.-smoothstep(0.,33.,world.y));
  }
  if(info.x==14.)c=vColor*(mix(vec3(.54,.55,.66),vec3(.72,.74,.77),day)+.32*day*lambert+.14*N.y+.09*N.z);
  if(info.x==13.)c+=vec3(.23,.12,.025);
  if(info.x==0. && norm.y>.95 && world.y<.71){
    float size=clamp(height,.18,96.);
    float shadow=length((world.xz+sun.xz*.16*size)*vec2(.8,1.));
    float shade=1.-smoothstep(.08*size,.32*size,shadow);
    c*=1.-shade*(.23+.22*day)*(1.-.6*overcast);
    if(world.y>.65&&world.y<.70){
      c*=.67+.33*smoothstep(.05*size,.16*size,length(world.xz));
      if(depth<15.){
        vec2 cellXY=floor(world.xz*32.);
        float fleck=fract(sin(dot(cellXY,vec2(19.17,35.1)))*2134.29);
        float blades=sin(world.x*67.+world.z*97.)*sin(world.z*138.);
        float localDetail=1.-smoothstep(1.,7.,depth);
        c*=1.+localDetail*(.12*(fleck-.5)+.06*blades);
        c+=localDetail*vec3(.10,.09,.0)*(1.-smoothstep(.03,1.4,length(world.xz)));
        if(height<20.){
          vec2 p=world.xz;
          p.x-=sign(p.x)*1.65*smoothstep(2.,12.,height);
          float s=min(length((p+vec2(.56,0.))*vec2(4.8,6.)),min(length((p-vec2(.67,0.))*vec2(3.,3.7)),length((p-vec2(1.49,0.))*vec2(2.3,4.))));
          c*=.45+.55*smoothstep(.08,1.,s);
        }
        float bed=length(world.xz)+.016*(fleck-.5);
        c=mix(c,vec3(.25,.14,.068)*(.7+fleck*.44),1.-smoothstep(.08,.115,bed));
      }
    }
  }
  if(info.x==2.||info.x==6.||info.x==7.){
    float cosmic=smoothstep(3.8,5.5,log(max(1.,height))/log(10.));
    float deep=smoothstep(6.,8.,log(max(1.,height))/log(10.));
    float y=(world.y-.68)/max(.01,height);
    if(info.x==6.)c=mix(vec3(1.,.89,.37),vec3(.42,1.,.99),cosmic)*(1.1+.38*sin(time*2.+info.y));
    else if(vColor.g>vColor.r){
      vec3 jade=mix(vec3(.02,.29,.44),vec3(.16,.96,.81),smoothstep(.4,1.,y));
      jade=mix(jade,mix(vec3(.22,.12,.61),vec3(.35,.93,1.),y*y),deep);
      jade=mix(jade,mix(vec3(.19,.05,.46),vec3(.95,.62,1.),y*y),smoothstep(12.,20.,epoch));
      jade=mix(jade,mix(vec3(.05,.14,.38),vec3(.43,1.,.88),y*y),smoothstep(21.,25.,epoch));
      jade=mix(jade,mix(vec3(.38,.065,.33),vec3(1.,.82,.43),y*y),smoothstep(26.,27.26,epoch));
      vec3 eyeDir=normalize(eye-world);
      float edge=clamp(1.-abs(dot(N,eyeDir)),0.,1.);
      float sparkle=edge*edge*(.7+.3*sin(time*.9+y*17.));
      vec3 mantle=jade*(.53+lambert*.30+.12*N.y)*(.52+vColor.g*.75)+vColor.r*.08;
      // Object-space leaf grain follows growth, sway and camera orbits.
      vec2 uv=localPos.xy+localPos.z*vec2(.57,.83)+.002*sin(localPos.yz*117.);
      float leaf=texture(materials,uv*1.79+localPos.zx*.25).r;
      float clump=texture(materials,(localPos.zy+localPos.x*vec2(-.62,.89))*.84).r;
      float canopy=smoothstep(.32,.98,y);
      float shade=(.35+.65*canopy)*(.77+.26*N.y);
      vec3 sky=mix(vec3(.10,.34,.45),vec3(.37,.54,.47),day);
      vec3 sunlit=mix(vec3(.42,.91,.88),vec3(1.14,1.02,.68),day);
      float light=.25+.91*lambert;
      // Break up the smooth outer contours using the same mip-filtered leaf atlas.
      float tuft=smoothstep(.24,.72,leaf+.34*(clump-.5));
      // The folded leaf blades now define the silhouette directly.
      vec3 foliage=vColor*(sky+sunlit*light*shade*.79);
      foliage+=mix(vec3(.016,.088,.095),vec3(.027,.07,.015),day)*(.4+shade);
      foliage+=night*vec3(.018,.097,.14)*max(0.,N.y);
      foliage*=.70+.13*tuft+.25*leaf+.29*clump;
      foliage+=vec3(.11,.15,.017)*day*pow(max(0.,dot(-eyeDir,sun)),3.)*canopy;
      foliage+=vec3(.14,.155,.055)*day*canopy*tuft*max(N.y,0.);
      foliage*=.78+.22*smoothstep(.17,.82,y);
      if(info.x==2.){
        float litLeaf=dot(foliage,vec3(.26,.59,.15));
        if(season==2.)foliage=mix(foliage,vec3(1.52,.54+.41*tuft,.115)*litLeaf,.84);
        if(season==0.)foliage=mix(foliage,vec3(1.56,.93,1.22)*litLeaf,.88*smoothstep(.54,.75,clump)*canopy);
        if(season==3.)foliage*=vec3(.92,.91,1.06);
      }
      foliage+=vec3(.65,.83,.32)*smoothstep(.68,.94,leaf)*lambert*.36;
      foliage+=edge*edge*sunlit*(.04+.18*lambert)*(.56+leaf);
      // Dappled occlusion and rim light in the crown's local coordinates.
      float backlight=pow(max(dot(eyeDir,-sun),0.),3.);
      foliage*=mix(.69,1.07,smoothstep(.12,.69,leaf*.5+clump*.5));
      foliage+=vec3(.11,.26,.12)*edge*edge*(.26+backlight)*canopy;
      float fiber=texture(materials,uv*6.6+clump*.036).r;
      foliage*=.86+.28*fiber;
      foliage+=vec3(.33,.34,.09)*smoothstep(.68,.94,fiber)*edge*canopy;
      foliage-=.65*max(foliage-.80,vec3(0.));
      c=mix(foliage,mantle*(.72+.39*leaf+.19*clump)+sparkle*vec3(.13,.29,.32),cosmic);
    }else{
      vec2 uv=vec2(localPos.x+.68*localPos.z,localPos.y);
      float bark=texture(materials,uv*vec2(3.15,.42)).g;
      float grooves=texture(materials,uv*vec2(8.23,1.17)).g;
      c=vColor*(ambient*.75+direct*lambert*.81+vec3(.35,.22,.14)*night);
      c*=.18+1.12*bark+.62*grooves;
      c+=vec3(.11,.061,.025)*night*(1.-smoothstep(.02,.34,y));
      if(cosmic>0.){
        float vein=sin(dot(world.xz,vec2(178.,96.))/height+sin(23.*y)+time*.52);
        float shine=smoothstep(.68,.98,vein)*(.55+.45*sin(time*1.8-y*23.));
        vec3 amber=mix(vec3(.25,.65,1.),vec3(1.,.63,.28),smoothstep(17.,26.,epoch));
        c=mix(c,vec3(.24,.14,.29)+amber*(.24+shine+.32*lambert),cosmic);
      }
    }
    float mist=smoothstep(1150.,3800.,height)*(1.-smoothstep(17000.,54000.,height));
    float alpha=mix(1.,smoothstep(-.02,.13,y),mist*.34);
    float layer=1.-smoothstep(1760.,2940.,world.y+120.*sin(world.x*.006+world.z*.004));
    c=mix(c,cloudLight*vec3(.75,.83,.94),layer*mist*.46);
    if(info.x==7.)c+=vec3(.10,.21,.025);
    result=vec4(c*alpha,alpha);return;
  }
  if(info.x==5.||info.x==6.) c=vColor*(1.2+.3*sin(time*2.+info.y));
  if(info.x==8.){
    float x=world.x,z=world.z;
    float signedBank=z+100.+315.*cos(x*.0043);
    float river=abs(signedBank);
    float noise=texture(materials,world.xz*.0015).r;
    float dist=length(world.xz);
    vec2 q=abs(fract(world.xz/102.+.5)-.5);
    float road=smoothstep(.43,.46,max(q.x,q.y));
    float quay=abs(river-206.);
    float promenade=1.-smoothstep(3.,8.,quay);
    float shade=1.-smoothstep(.19,.47,length(q));
    vec3 suburb=mix(vec3(.20,.31,.28),vec3(.5,.53,.51),noise);
    vec3 grass=mix(vec3(.11,.235,.18),vec3(.23,.36,.22),noise);
    float park=1.-smoothstep(195.,360.,dist);
    float trail=abs(dist-153.-23.*sin(.03*x));
    float lane=1.-smoothstep(1.6,4.2,trail);
    float greenbelt=smoothstep(700.,1560.,dist+190.*noise);
    greenbelt=max(greenbelt,smoothstep(220.,750.,z)*.81);
    park=max(park,greenbelt);
    float lamps=pow(max(0.,cos(34.*atan(z,x+.001))),5.)*exp(-.14*trail);
    c=mix(mix(suburb,vec3(.15,.20,.24),road*.64)*(1.-.37*shade),grass,park)*(ambient+direct*.75);
    c+=vec3(.82,.56,.27)*(.42*day*lane+night*(.26*road*(1.-park)*noise+.18*lane+.85*lamps));
    if(river<232.){
      float rim=1.-smoothstep(180.,232.,river);
      c=mix(c,grass*(ambient+direct*.55),rim);
      c=mix(c,vec3(.72,.62,.46)*(.29+.64*day),promenade*(1.-greenbelt));
      float bank=1.-smoothstep(1.5,6.,abs(river-184.));
      float path=1.-smoothstep(1.,9.,abs(river-200.));
      c+=vec3(.98,.65,.32)*(bank+path*.49)*(.23+.66*night)*(1.-smoothstep(940.,1590.,dist));
      if(river<178.){
        float u=(signedBank+178.)/356.;
        vec2 ripple=texture(materials,world.xz*vec2(.0016,.010)+time*.003).rg;
        float rays=texture(materials,vec2(x*.0012+.025*ripple.x,.07+.07*ripple.y)).g;
        vec3 water=mix(vec3(.016,.063,.13),vec3(.074,.33,.46),day);
        c=mix(horizon,water,.41+u*.44)*(.86+.18*ripple.y);
        vec3 tint=mix(vec3(1.,.49,.16),vec3(.15,.68,.99),smoothstep(0.,350.,x));
        float refl=.34*rays*rays*(1.-smoothstep(.0,.71,u))+.38*exp(-.058*(178.-river));
        // Project the two dominant towers onto the water along the eye ray.
        vec2 ray=world.xz-eye.xz;
        vec2 base=x<0.?vec2(-554.,-372.):vec2(628.,-395.);
        float t=dot(base-eye.xz,ray)/max(1.,dot(ray,ray));
        float lateral=length(eye.xz+t*ray-base)+49.*(ripple.x-.5);
        float glint=(1.-smoothstep(10.,69.,lateral))*smoothstep(1.,1.1,t)*(1.-smoothstep(235.,380.,eye.y*(t-1.)));
        c*=1.-.34*day*glint;
        c+=night*tint*(refl*(.27+1.35*ripple.x*ripple.x)+glint*(.055+.77*ripple.y*ripple.y));
        float ripples=texture(materials,world.xz*vec2(.00092,.024)+time*.002).r;
        c+=day*vec3(.7,.84,1.)*(.014+.12*ripple.x*ripple.y);
        c+=vec3(.63,.83,.94)*smoothstep(.59,.91,ripples)*(.035+.14*day);
        c+=night*tint*glint*.37*ripples;
      }
    }
  }
  if(info.x==8.){
    float size=clamp(height,1.,850.);
    float r=length(world.xz+sun.xz*.13*size*day);
    c*=.48+.52*smoothstep(.045*size,.32*size,r);
  }
  float reach=clamp(max(height*.0026,eye.y*.003),2.,32.);
  float distanceFromTree=max(0.,depth-.93*height);
  float fog=smoothstep(25.,1650.*reach,distanceFromTree)*(.32+overcast*.25);
  c=mix(c,horizon,fog);
  float alpha=cityFade*(1.-smoothstep(1500.*reach,3100.*reach,depth));
  if(info.x==8.)alpha*=1.-smoothstep(1700.*reach,3000.*reach,length(world.xz));
  result=vec4(c*alpha,alpha);
}`;
export function arboretum(canvas,light) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl || !hasFigMesh())return;
  canvas.dataset.gl='1';
  const pg=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(pg,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(pg);
  if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);gl.enable(gl.DEPTH_TEST);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  // The GPU owns the vertex data once uploaded. Retain just draw ranges and bounds.
  const mesh=city();
  const vertexCount=mesh.vertices.length/11,indexCount=mesh.treeIndices.length;
  gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
  [3,3,3,2].forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,i*12)});
  const indices=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.treeIndices,gl.STATIC_DRAW);
  mesh.vertices=mesh.treeIndices=null;
  const atlas=materials(gl);
  gl.uniform1i(gl.getUniformLocation(pg,'materials'),1);
  let relief,skyTex,cloudTex,landTex;
  const skyImg=emission(),cloudImg=stratus();
  function upload(unit,img,mono){
    if(!(img.naturalWidth??img.width))return null;
    const tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,mono?gl.R8:gl.RGBA8,mono?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    if(!mono)gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);return tex;
  }
  gl.uniform1i(gl.getUniformLocation(pg,'starlight'),2);
  gl.uniform1i(gl.getUniformLocation(pg,'cloudField'),3);
  gl.uniform1i(gl.getUniformLocation(pg,'landMask'),4);
  const loc=Object.fromEntries('eye side up look time aspect height day sunDir horizon overcast nearZ cityFade epoch season breeze optics limbPass earthMix skyGain useCloud'.split(' ').map(k=>[k,gl.getUniformLocation(pg,k)]));
  return {

    warmClouds(){if(!relief)prepareRelief()},
    evict(){
      if(landTex){gl.deleteTexture(landTex);landTex=null}
      if(skyTex){gl.deleteTexture(skyTex);skyTex=null}
      if(cloudTex){gl.deleteTexture(cloudTex);cloudTex=null}
      reliefJob=reliefPixels=null;
      if(relief){gl.deleteTexture(relief);relief=null}

    },
    draw(cam,time,height,epoch,weather) {
      const {yaw:a,pitch:p,dist:d,x,y,z}=cam;
      const sa=Math.sin(a),ca=Math.cos(a),sp=Math.sin(p),cp=Math.cos(p);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(loc.side,ca,0,-sa);
      gl.uniform3f(loc.up,-sa*sp,cp,-ca*sp);
      gl.uniform3f(loc.look,-sa*cp,-sp,-ca*cp);
      gl.uniform3f(loc.eye,x+d*cp*sa,y+d*sp,z+d*cp*ca);
      gl.uniform1f(loc.epoch,epoch);gl.uniform1f(loc.time,time);gl.uniform1f(loc.height,height);
      gl.uniform1f(loc.optics,cam.optics||1);
      gl.uniform1f(loc.nearZ,Math.max(.004,Math.min(d*.004,14.)));
      gl.uniform1f(loc.aspect,canvas.width/canvas.height);
      const angle=Number.isFinite(weather.windDir)?weather.windDir*Math.PI/180:.785;
      const speed=Number.isFinite(weather.windKmh)?weather.windKmh:12;
      gl.uniform3f(loc.breeze,-Math.sin(angle),Math.cos(angle),Math.min(1.9,Math.sqrt(Math.max(0,speed)/12)));
      gl.uniform1f(loc.day,weather.day);
      gl.uniform1f(loc.season,weather.season);
      gl.uniform3fv(loc.sunDir,weather.dir);
      gl.uniform3fv(loc.horizon,weather.horizon);
      gl.uniform1f(loc.overcast,weather.cover);
      const {cityEnd,treeEnd,seedEnd,groundEnd,districtEnd,terrainEnd,layers}=mesh;
      // Keep streets, buildings and bridges while the eye is below both
      // cloud decks. Height of the tree alone does not determine visibility.
      const eyeAltitude=y+d*sp;
      const q=clamp((eyeAltitude-2600)/5000,0,1);
      const cityFade=1-q*q*(3-2*q);
      gl.uniform1f(loc.cityFade,cityFade);
      gl.uniform1f(loc.earthMix,cam.earthMix);
      const night=(1-weather.day)*(1-weather.dusk)*(1-weather.cover);
      const gain=Math.max(night*.24,.48*clamp((eyeAltitude-19000)/60000,0,1));
      if(gain>.01)skyTex??=upload(2,skyImg,false);
      if(height>800)cloudTex??=upload(3,cloudImg,true);
      gl.uniform1i(loc.useCloud,cloudTex?1:0);
      gl.uniform1f(loc.skyGain,skyTex?gain:0);
      if(cam.earthMix>0||(skyTex&&gain>.01)){
        if(cam.earthMix>0){
          relief??=cloudTexture(gl);
          if(!landTex){
            const mask=coastline();
            landTex=upload(4,mask,true);mask.width=mask.height=1;
          }
        }
        gl.uniform1i(loc.limbPass,1);
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        gl.uniform1i(loc.limbPass,0);
      }
      // Opaque foreground first so the depth buffer rejects hidden city fragments.
      if(height<1.5)gl.drawArrays(gl.TRIANGLES,treeEnd,seedEnd-treeEnd);
      if(height>.58)gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_INT,0);
      if(height<20&&d<65)gl.drawArrays(gl.TRIANGLES,mesh.friendsStart,vertexCount-mesh.friendsStart);
      if(cityFade>0){
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.CULL_FACE);

        {
        // Reject whole blocks behind the camera or outside the horizontal frustum.
        // Batch consecutive visible blocks into the same draw call.
        const {blocks,blockEnd}=mesh;
        gl.drawArrays(gl.TRIANGLES,blockEnd,cityEnd-blockEnd);
        const half=.5*canvas.width/canvas.height;
        const pad=22*Math.sqrt(1+half*half);
        let first=0;
        for(const b of blocks){
          const dx=b.x-x,dz=b.z-z;
          const far=d-cp*(dx*sa+dz*ca)+sp*(y-(sp>0?0:90));
          if(far>=-22&&Math.abs(dx*ca-dz*sa)<=far*half+pad){
            if(first===null)first=b.start;
          }else if(first!==null){
            gl.drawArrays(gl.TRIANGLES,first,b.start-first);first=null;
          }
        }
        first??=blockEnd;
        if(blockEnd>first)gl.drawArrays(gl.TRIANGLES,first,blockEnd-first);
        }
        gl.drawArrays(gl.TRIANGLES,groundEnd,districtEnd-groundEnd);
        gl.drawArrays(gl.TRIANGLES,seedEnd,groundEnd-seedEnd);
        gl.disable(gl.CULL_FACE);
        gl.drawArrays(gl.TRIANGLES,districtEnd,terrainEnd-districtEnd);
        gl.disable(gl.BLEND);
      }
      if(height>800&&eyeAltitude<5000&&cam.earthMix<1){
        relief??=cloudTexture(gl);
        const eyeY=y+d*sp;
        const first=eyeY<(layers[0]+layers[1])*.5?1:0;
        gl.depthMask(false);gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES,terrainEnd+6*first,6);
        gl.drawArrays(gl.TRIANGLES,terrainEnd+6*(1-first),6);
        const {bankStart}=mesh;
        gl.drawArrays(gl.TRIANGLES,bankStart,mesh.friendsStart-bankStart);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
    },
    dispose(){if(landTex)gl.deleteTexture(landTex);if(skyTex)gl.deleteTexture(skyTex);if(cloudTex)gl.deleteTexture(cloudTex);gl.deleteTexture(atlas);if(relief)gl.deleteTexture(relief);gl.deleteBuffer(buffer);gl.deleteBuffer(indices);gl.deleteProgram(pg)}
  };
}
