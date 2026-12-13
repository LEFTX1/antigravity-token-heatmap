// Growth & cinematic playback curves for the Compute World Tree.
// Core rule: slow down where rich 3D visual reference landmarks surround the tree
// (pets/pedestrian -> street/bridge/skyscrapers -> cloud deck -> space station orbit),
// and smoothly catapult across low-contrast voids (stratosphere & deep-space gaps).
// Both curves operate in log space via C1-smooth Fritsch-Carlson monotone cubics.
export const cloudApproach = 1500;
export const LY = 9.46073e15, AU = 1.4959787e11, UNIVERSE = 93e9 * LY;
export const anchors = [
  [1, 0.01],
  [45e3, 0.105],          // 双叶初生 (首批对话即可破土发芽，消除低位死区)
  [1.2e6, 0.32],          // 小猫 (32 cm)
  [4.5e6, 0.62],          // 小狗 (62 cm)
  [16e6, 1.75],           // 街景行人 (1.75 m)
  [34e6, 3.5],            // 公园商铺与路灯 (3.5 m)
  [70e6, 9.2],            // 二层洋房屋檐 (9.2 m)
  [140e6, 28],            // 社区街区 (28 m)
  [255e6, 103],           // 跨江斜拉桥塔 (103 m 实景地标)
  [375e6, 220],           // 摩天大楼群 (220 m)
  [495e6, 410],           // 城市最高地标塔尖 (407 m 实景塔顶)
  [615e6, 828],           // 群山环脊 (803 m) & 哈利法塔 (828 m)
  [735e6, 1800],          // 穿云入海 (实景 940–2080 m 积云层)
  [845e6, 4500],          // 云海之上 · 巡航客机现身 (4.5 km)
  [945e6, 10800],         // 民航航线 / 珠峰云顶 (10.8 km)
  [1.14e9, 80000],        // 平流层空窗极速弹射 -> 高层大气弧光 (80 km)
  [1.65e9, 408000],       // 空间站轨道 (408 km · 明显减速细品近地太空)
  [2.45e9, 12742000],     // 地球直径 (1.3 万km)
  [3.35e9, 450000000],    // 地月同框 (45 万km)
  [4.80e9, AU],           // 恒星系 (1 AU)
  [6.60e9, LY],           // 星际空间 (1 光年)
  [9.00e9, 1e5 * LY],     // 星系直径 (10 万光年)
  [11.8e9, 1e8 * LY],     // 星系团 (1 亿光年)
  [15.0e9, UNIVERSE],     // 可观测宇宙 (930 亿光年)
  [18.5e9, 2 * UNIVERSE], // 幻想尺度 · 多重宇宙 (18档里程碑全满)
  [42.0e9, 8 * UNIVERSE],
  [100e9, 32 * UNIVERSE],
];
const x = anchors.map((a) => Math.log(a[0])), y = anchors.map((a) => Math.log(a[1]));
// A monotone cubic and its inverse share the same segment and coefficients.
// This also avoids searching the entire token range once per frame.
function monotone(xs,ys,holdUntil){
  const last=xs.length-1;
  const secants=xs.slice(1).map((v,i)=>(ys[i+1]-ys[i])/(v-xs[i]));
  const slopes=xs.map((_,i)=>{
    if(!i)return secants[0];
    if(i===last)return secants[last-1];
    const h=xs[i]-xs[i-1],k=xs[i+1]-xs[i];
    return 3*(h+k)/((2*k+h)/secants[i-1]+(k+2*h)/secants[i]);
  });
  // Match incoming tangent at the catapult join so the steeper segment above
  // never pulls the preceding landmark phase forward prematurely.
  const join=holdUntil==null?-1:ys.indexOf(Math.log(holdUntil));
  if(join>0&&join<last)slopes[join]=Math.min(secants[join-1],secants[join]);
  const segment=(a,v)=>{
    let lo=0,hi=last;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(a[mid]<v)lo=mid;else hi=mid;
    }
    return lo;
  };
  function sample(i,u){
    const h=xs[i+1]-xs[i],w=1-u;
    return ys[i]+(ys[i+1]-ys[i])*u*u*(3-2*u)+h*u*w*(w*slopes[i]-u*slopes[i+1]);
  }
  return {
    segment,
    forward(v){
      if(v>=xs[last])return ys[last]+(v-xs[last])*slopes[last];
      const i=segment(xs,v);
      return sample(i,(v-xs[i])/(xs[i+1]-xs[i]));
    },
    inverse(v){
      if(v>=ys[last])return xs[last]+(v-ys[last])/slopes[last];
      const i=segment(ys,v);
      let l=0,r=1;
      for(let k=0;k<39;k++){
        const mid=(l+r)*.5;
        if(sample(i,mid)<v)l=mid;else r=mid;
      }
      return xs[i]+(xs[i+1]-xs[i])*(l+r)*.5;
    }
  };
}
const curve=monotone(x,y);

export function tokensToMeters(raw) {
  const t = Number(raw);
  if (!(t > 0 && Number.isFinite(t))) return 0;
  if(t<=1)return t*.01;
  const v=Math.log(t);
  const i=curve.segment(x,v);
  if(t===anchors[i+1][0])return anchors[i+1][1];
  return Math.exp(curve.forward(v));
}

export function tokensAtHeight(m){
  if(!(m>0))return 0;
  if(m<=.01)return 1;
  const i=curve.segment(y,Math.log(m));
  if(m===anchors[i+1][1])return anchors[i+1][0];
  const n=Math.round(Math.exp(curve.inverse(Math.log(m))));
  return n+(tokensToMeters(n)<m?1:0);
}

export function formatAltitude(m) {
  if (!m) return '0 m';
  if (m < 0.1) return (100 * m).toFixed(1) + ' cm';
  if (m < 1) return Math.round(100 * m) + ' cm';
  if (m < 3.5) return m.toFixed(2) + ' m';
  if (m < 10) return m.toFixed(1) + ' m';
  if (m < 1000) return Math.round(m).toLocaleString() + ' m';
  const km = m / 1000;
  if (km < 100) return km.toFixed(1) + ' km';
  if (km < 1e4) return Math.round(km).toLocaleString() + ' km';
  if (m < AU) return (km / 1e4).toLocaleString('zh-CN', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' 万km';
  if (m < 0.1 * LY) return (m / AU).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' AU';
  if (m < 1e4 * LY) return (m / LY).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' 光年';
  if (m < 1e8 * LY) return (m / LY / 1e4).toFixed(2) + ' 万光年';
  if (m < 2 * UNIVERSE) return (m / LY / 1e8).toFixed(1) + ' 亿光年';
  return (m / UNIVERSE).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' 倍宇宙直径';
}

// Screen time follows visual reference density so playback & scrubber both feel
// smooth through street/city/cloud landmarks, rocket across the empty stratosphere
// (10.8 km -> 80 km), brake dramatically into Space Station orbit (80 -> 408 km),
// and give the multiverse finale a proper 1.8 s bloom.
const bands = [
  [0.01, 0.0],
  [0.105, 1.1],
  [0.32, 2.7],
  [0.62, 4.5],
  [1.75, 6.8],
  [3.5, 8.4],
  [9.2, 10.3],
  [28, 12.4],
  [103, 14.9],
  [220, 16.4],
  [410, 17.7],
  [828, 19.2],
  [1800, 20.9],
  [4500, 22.8],
  [10800, 24.0],
  [80000, 25.3],
  [408000, 28.3],
  [12742000, 31.1],
  [450000000, 33.3],
  [AU, 35.8],
  [LY, 38.1],
  [1e5 * LY, 40.7],
  [1e8 * LY, 42.8],
  [UNIVERSE, 45.2],
  [2 * UNIVERSE, 47.0],
  [32 * UNIVERSE, 49.2],
];
const travel=monotone(bands.map(b=>b[1]),bands.map(b=>Math.log(b[0])),10800);
export const pace=m=>travel.inverse(Math.log(Math.max(.01,m||0)));
export const unpace=q=>Math.exp(travel.forward(Math.max(0,q)));
