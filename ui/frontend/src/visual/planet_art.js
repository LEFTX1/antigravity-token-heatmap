import {relief} from './relief.js';
import {clamp,bitmap,random,tau} from './scene.js';
// Five-stop gradients paired with two distinct relief tiles. Additional features
// are synthesised on the sphere for each ID, including its obliquity and storms.
const pigments=[
 '021b47 055d9b 17c5dc 56a068 ffe98d','041642 1956bc 74a8f2 487852 d4ecaa','011935 116073 39d0af 889246 ffe6ac',
 '161040 4346ac 87c4ff 9544ac ffd3ef','14142b 2d637b 50afca c2793d f1b57c','101027 163a58 5583ad 9faec5 fbfff4',
 '2b133a 8f4656 e19644 f8d394 ffedd7','271738 503c7e 9963ab eca1ab fff5c2','190f21 884331 c58464 d8b594 f9f1d7',
 '061835 0f4381 348aad 8ccfd2 fdeeb6','1b113d 353873 538cca ccb7f0 ffecf9','281333 9e304c df6072 e8c5ac ffe9af',
 '081737 164083 56a3cf c0ebfb f9fffc','102c40 1b776b 44bbb9 a0f4d5 e9ffff','191238 554993 9a8fdc ecbef1 fffdf7',
 '13172e 394c7e 82a1ca e6e2da fef6da','180e38 153d96 547ee9 63efe6 fff5e2','231236 603679 9383ac cab8d6 e1f8ff',
 '0b0a18 261526 753433 fe7022 fff585','140d29 3f1e53 ac3070 fa559e fff5c0','081f29 12383b 148677 47ffb0 e6ffda',
 '060f24 102b4a 3058ba 47bfff e7fcff','1b1226 462537 a14422 ff3d17 ffb31f','12112e 362548 8b5acb db88ff ffeafa',
 '231544 6f4f9c e3b7a6 fbe2ac fffff1','170e2a 18346d 4f76a1 8fdddd eaf6ff','26172f 7b4652 b97864 f5d99d fff7dc',
 '12202c 205055 459c95 74e8bf f8efc5','291b40 772d78 ad69b0 ff9fc2 ffe5fc','371333 a33348 f68158 ebc594 fffbea',
 '2b1023 803638 ca7346 f1bb71 f7ecac','210e30 663552 c07666 eaa894 fdd0bd','162134 343d59 776358 b99278 f2e2b0',
 '301027 6c2019 bc4329 ed8252 fff0b7','101936 2d4d60 727b75 bea473 fde5af','20102e 492750 b05764 f49240 fde68d',
 '280b18 7a1d32 d94a38 ff9d42 fff6c8','1b0d30 562472 a94bb8 ff87b8 fff0d8','2c1208 872e12 e66d1f ffc44d fffff0',
 '101b3a 275096 58a4f0 b8e6ff ffffff','240c28 6e2058 cb4b6b ffa45c fff5c8','1f1308 6b3914 c97926 ffd366 fffff2'
].map(row=>row.split(' ').map(s=>[0,2,4].map(i=>parseInt(s.slice(i,i+2),16))));
function sample(offset,x,y){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  const j=offset+32*(v&31),k=offset+32*((v+1)&31),l=u&31,r=(u+1)&31;
  return ((relief[j+l]*(1-a)+relief[j+r]*a)*(1-b)+(relief[k+l]*(1-a)+relief[k+r]*a)*b)/255;
}
export function identity(id){
  let h=0x97122411;
  for(const c of id)h=Math.imul(h^c.charCodeAt(0),0x5bd1e995);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
export function surface(p,n,unlit=false){
  const c=bitmap(n,n),im=c.createImageData(n,n),d=im.data;
  const art=identity(p.id),rng=random(art);
  const safeType=clamp(Number(p.type)||0,0,6);
  const pal=pigments[safeType*6+art%6],a=(art>>>6&127)*1024,b=(art>>>13&127)*1024;
  const phi=rng()*tau,cs=Math.cos(phi),sn=Math.sin(phi),freq=10+rng()*18;
  const band=9+Math.floor(rng()*30),gas=safeType===1||safeType===4,starBody=safeType===6;
  const isDwarf=p.tier===2;
  const sx=rng()-.55,sy=rng()*.89-.45,storm=.11+rng()*.27;
  const edge=.37+rng()*.19,ice=rng()*.28,crack=11+rng()*38,warp=1.3+rng()*4;
  const tint=[.86+rng()*.32,.86+rng()*.32,.86+rng()*.32];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)*2/n-1,y=1-(j+.5)*2/n,r2=x*x+y*y;
    if(r2>1)continue;
    const z=Math.sqrt(1-r2),u=x*cs+z*sn,v=z*cs-x*sn;
    const q=sample(a,16+u*freq,16+y*freq+v*4);
    const fine=sample(b,(v+u)*36+q*warp,y*44-q*3);
    const local=sample(b,31*x+q*3,32*y+fine*3);
    const h=q*.58+fine*.26+local*.16;
    let t=(h-.45)*5.2+1.75,emit=0,cloud=0;
    if(starBody){
      // Self-luminous companion star with rich convective plasma granulation (no clipped white blowout)
      const swirl=Math.sin((y*9+q*5.4)+Math.cos(u*8+fine*4.1));
      const cells=Math.pow(clamp(local*.62+fine*.38,0,1),1.35);
      const flare=Math.max(0,1-Math.abs(h-.52)*10.5);
      t=clamp(.75+cells*2.15+swirl*.52+flare*1.25,0,3.999);
      emit=clamp(.54+.32*z+flare*.28+.18*cells,0,1.02);
    }else if(gas){
      const s=Math.hypot(x-sx,(y-sy)*1.92)/storm;
      const swell=Math.max(0,1-s*.64);
      const lat=y*band+q*warp+swell*swell*6;
      t=1.85+Math.sin(lat)*.94+.38*Math.sin(lat*3.1+fine*1.3)+.33*Math.sin(y*133+warp*q)+local*.6;
      if(s<1)t=1.55+1.55*Math.sin(s*8+fine)+.86*local;
    }else if(isDwarf){
      // Crisp airless cratered dwarf moon / rocky world
      const crater=Math.abs(Math.sin(u*17+local*4)*Math.cos(y*19-fine*3.5));
      t=clamp(.6+h*2.55+(crater<.14?-.65:crater<.22?.45:0),0,3.999);
    }else if(safeType===0){
      t=h<edge?.15+1.92*h/edge:2.61+(h-edge)*3.8;
      cloud=clamp((local*.76+fine*.24-.53)*3.2,0,.87);
      if(Math.abs(y)>1-ice+.19*(q-.5))cloud=.87;
    }else if(safeType===3){
      const fissure=Math.abs(h-edge);
      emit=Math.max(0,1-crack*fissure);
      t=Math.max(h*2.25,emit*4.4);
    }else if(safeType===2){
      t+=.65*Math.sin((y+u*.23+h*.27)*band)+.5;
    }else t+=.56*Math.cos(23*h+v*3);
    t=clamp(t,0,3.999);
    const idx=t|0,shade=-.76*x+.46*y+.37*z;
    // Half-vector highlight over open sea, emissive coastlines on the dark side.
    const sea=!isDwarf&&safeType===0&&h<edge;
    const glint=sea&&!unlit?(1-cloud)*Math.pow(Math.max(0,-.456*x+.274*y+.846*z),64):0;
    const lights=!unlit&&!isDwarf&&safeType===0&&!sea&&shade<0&&h-edge<.056&&fine>.62?(fine-.62)*2.85:0;
    const frost=!isDwarf&&safeType===2?Math.max(0,1-50*Math.abs(local-.48))*Math.max(0,shade):0;
    // Small-scale albedo, cloud shadow and a continuous twilight terminator.
    const micro=n>96 ? sample(b,73*x+local*2,79*y+q*2)-.5 : 0;
    const diffuse=Math.max(0,shade+(gas?.04:.17)*micro);
    const light=starBody
      ? emit
      : unlit
        ? (.7+.36*z)*(1+.24*micro)
        : .085+Math.pow(diffuse,.68)*(1+(gas?.07:.21)*micro);
    const rim=unlit||isDwarf?0:starBody?(1-z)**1.8*.65:(1-z)**2.6*(.4+Math.max(shade,0));
    for(let m=0;m<3;m++){
      const col=pal[idx][m]+(pal[idx+1][m]-pal[idx][m])*(t-idx);
      const baseLit=(col*tint[m]*(1-cloud)+245*cloud)*Math.max(light,emit*.99);
      const atmo=isDwarf?0:Math.max(0,shade)*Math.pow(1-z,4)*[29,55,83][m];
      d[(j*n+i)*4+m]=baseLit+pal[3][m]*rim+[2,4,10][m]+atmo+glint*188+lights*[255,156,83][m]+frost*[64,120,145][m];
    }
    d[(j*n+i)*4+3]=Math.min(255,255*(1-r2)*n/3);
  }
  c.putImageData(im,0,0);return c.canvas;
}
