// 7 rows (Mon..Sun) of hourly interaction counts. Nothing from a conversation enters the score.
export const rate = 24000;
export const groove = [0, .55, 1.55, 2, 2.55, 3.5];
const sum = a => a.reduce((s,n)=>s+n,0);
export function cleanCount(n){
  return typeof n==='number' || typeof n==='string' ? Math.min(1e12,Math.max(0,Math.round(Number.isFinite(+n)?+n:0))) : 0;
}
function normalizedRows(matrix){
  return Array.from({length:7},(_,d)=>Array.from({length:24},(_,h)=>
    Array.isArray(matrix?.[d])?cleanCount(matrix[d][h]):0));
}

// Chart, header and song share the same safe weekday ordering and fallback.
export function readWeek(data){
  const wdMatrix=normalizedRows(data.punchcard);
  const wdTotals=wdMatrix.map(sum);
  const hasPunch=wdTotals.some(Boolean);
  if(!hasPunch){
    for(const [key,day] of Object.entries(data.days||{})){
      const date=String(day?.date||key);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
      const stamp=new Date(date+'T12:00:00Z');
      if(!Number.isFinite(+stamp)||stamp.toISOString().slice(0,10)!==date)continue;
      wdTotals[(stamp.getUTCDay()+6)%7]+=cleanCount(day?.calls);
    }
  }
  const hours=key=>Array.from({length:24},(_,i)=>cleanCount(data.chronotype?.[key]?.[i]));
  const calls=hours('hourlyCalls');
  const baseCalls=sum(calls)?calls:calls.map((_,h)=>sum(wdMatrix.map(row=>row[h])));
  return {wdMatrix,wdTotals,hasPunch,baseCalls,baseFresh:hours('hourlyFresh')};
}
export function weekScore(matrix, piano=false, totals=[]){
  const rows=normalizedRows(matrix);
  const dailyOnly=!rows.some(r=>r.some(Boolean));
  const counts=rows.map((r,d)=>dailyOnly?cleanCount(totals[d]):sum(r)), total=sum(counts);
  if(!total)return null;
  const nights=dailyOnly?.5:sum(rows.map(row=>sum(row.slice(0,6))+sum(row.slice(19))))/total;
  const bpm=(piano?76:98)-2*Math.round(7*nights), beat=60/bpm;
  // Limit the influence of a single giant import. Values stay exact in the chart.
  function reference(values){
    const positive=values.filter(v=>v>0).sort((a,b)=>a-b);
    return positive.length?Math.min(positive.at(-1),positive[Math.floor((positive.length-1)*.86)]*3):1;
  }
  const max=reference(rows.flat()), busiest=reference(counts);
  const notes=[];
  // Brighter daytime register, darker night register. Percussion stays unpitched.
  const transpose=nights<.25?2:nights<.55?0:nights<.82?-2:-4;
  const add=(voice,at,pitch,gain,length,pan=0)=>notes.push({voice,at:at*beat,pitch:pitch?pitch+transpose:0,gain,length:length*beat,pan});
  // G major / E minor. Inversions keep the top line close across chord changes.
  const chords=[
    [36,52,55,59,62], [35,50,55,59,64], [40,50,55,59,64], [38,50,54,57,64],
    [33,48,52,55,59], [43,50,55,59,62], [38,48,52,57,62]
  ];
  const form=[[0,1,2,3],[0,5,4,3],[2,1,0,3],[4,1,0,6],[0,5,2,3],[2,3,0,1],[4,3,0,5]];
  const scale=[59,62,64,67,69,71,74,76,79,81,83];
  const hook=[[0,2,1,0,-1,0],[0,1,-1,0,1,2],[0,-1,0,2,1,0],[0,1,2,0,-1,-2]];
  const peaks=[];
  for(let d=0;d<7;d++){
    const row=rows[d], top=Math.max(...row), peak=row.indexOf(top);
    peaks.push(top?peak:-1);
    // A change of one count alters that day's voicing, response and syncopation.
    let key=2166136261;
    for(const v of dailyOnly?[counts[d]]:row){
      key=Math.imul(key^v,16777619)>>>0;
      key=Math.imul(key^Math.floor(v/4294967296),16777619)>>>0;
    }
    const strength=Math.round(64*Math.sqrt(Math.min(1,counts[d]/busiest)))/64;
    const local=reference(row);
    const response=key%4;
    for(let b=0;b<4;b++){
      const t=16*d+4*b, last=d===6&&b===3;
      const [root,...keys]=chords[form[d][b]];
      const band=row.slice(6*b,6*b+6);
      const energy=dailyOnly?strength:Math.sqrt(sum(band.map(v=>Math.min(max,v)))/(6*max));
      const loud=.55*strength+.45*energy;
      const quiet=dailyOnly?!counts[d]:!top||!sum(band);
      // A small recurring motif ties the four phrases of each day together.
      const phrase=hook[b%2===0?0:(response+b)%4];
      const rolled=piano||quiet;
      keys.forEach((p,i)=>{
        const delay=rolled?[0,.55,1,1.55][i]:i*.016;
        add('keys',t+delay,p,(.065+.043*loud)*(i===3?.72:1),last?6:3.95-delay,(i-1.5)*.26);
      });
      add('bass',t,root,(piano?.106:.155)*(.65+.35*loud),last?5:quiet?3.9:2.36);
      if(last){
        add('bell',t,79,.095,5,.15);
        add('keys',t+.025,67,.105,5,-.25);
      }
      if(!quiet&&!last){
        add('bass',t+2.55,root+(b%2?7:12),.078+.034*loud,1.23,.05);
        if(!piano)for(const i of [0,1,2])add('keys',t+2.55+i*.02,keys[i],.052*loud,1.3,.18);
      }
      if(!piano&&!quiet&&!last){
        const lift=(d===2||d>=4)&&d!==6;
        const drum=.52+.48*energy;
        add('kick',t,0,.30*drum,.75);
        if(energy>.22||lift)add('kick',t+(key%2?2:2.55),0,.22*drum,.65);
        if(lift&&b===3)add('kick',t+3.55,0,.14*drum,.44);
        for(const i of [1,3])add('rim',t+i+.025,0,.125*drum,.48,-.15);
        for(let i=0;i<8;i++){
          if(i%2===0&&energy<.34)continue;
          add('hat',t+i*.5+(i%2?.05:0),0,(i%2?.062:.029)*drum,.23,.25);
        }
      }
      for(let j=0;j<6;j++){
        const h=b*6+j, v=dailyOnly?counts[d]:row[h];
        if(!v)continue;
        const a=dailyOnly ? .35+.6*strength : Math.sqrt(Math.min(1,v/local)), accent=h===peak;
        const pick=((key>>>(j*4))&15)/16;
        if(!accent&&j!==0&&j!==3&&(a<.27+.48*pick || (j===4&&pick<.45)))continue;
        let index=Math.max(0,1+Math.round(5*a)+phrase[j]+(d===5?1:0));
        if(j===0||j===3){
          // Land strong beats on a nearby chord tone.
          const ref=scale[index];
          const near=keys.map(x=>x+12).sort((x,y)=>Math.abs(x-ref)-Math.abs(y-ref));
          index=scale.indexOf(near.find(x=>scale.includes(x))??ref);
        }
        const pitch=last?[74,71,69,67,67,67][j]:scale[Math.max(0,Math.min(10,index))];
        const pos=t+groove[j]+(j%2?.025*(pick-.5):0);
        const vel=(.041+.077*a)*(.7+.3*strength)*(accent?1.15:1);
        add(piano?'keys':'lead',pos,pitch,vel,j===5?.92:1.28,.12);
        if(accent||(!last&&a>.86&&j===2))add('bell',pos+.015,pitch+12,.036+.024*a,1.6,-.45);
      }
      if(quiet&&!last)add('keys',t+2.55,keys[(b+response)%4]+12,.054,1.88,.28);
      // A short reply to the day's peak still varies on days with only one event.
      if(counts[d]&&b===(dailyOnly?1:Math.floor(peak/6))){
        const reply=keys[(key>>>10)%4]+12;
        add('keys',t+1.03,reply,.057+.016*strength,.91,(key%17-8)/14);
      }
      if(b===3&&counts[d]&&!last){
        const answer=[67,71,74,76,79,81,83];
        add('bell',t+3.04,answer[key%7],.049,1.5,-.3);
      }
    }
  }
  return {notes,rows,counts,dailyOnly,beat,bpm,peaks,piano,duration:116*beat};
}

// Short reusable instrument samples, mixed once per request. Rendering yields between
// chunks so that no audio callbacks, workers or timers have to run while at rest.
const turn=2*Math.PI;
function sample(voice,pitch,seconds){
  const out=new Float32Array(Math.ceil(seconds*rate));
  let seed=928173,prev=0;
  const freq=440*2**((pitch-69)/12), step=freq*turn/rate;
  const sin=Math.sin,exp=Math.exp;
  for(let i=0;i<out.length;i++){
    const t=i/rate,x=i*step;
    let y;
    if(voice==='kick')y=sin(turn*(48*t+3.3*(1-exp(-39*t))))*exp(-10*t);
    else if(voice==='hat'||voice==='rim'){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=seed/2147483648-1;
      y=voice==='hat'?(noise-prev)*.54*exp(-39*t):
        (noise*.48+sin(1175*t)*.56*exp(-13*t)+.21*sin(2137*t))*exp(-19*t);
      prev=noise;
    }else if(voice==='bass')y=(sin(x+.18*sin(2*x)*exp(-4*t))+.16*sin(2*x)+.075*sin(3*x))*exp(-1.56*t);
    else if(voice==='bell')y=(sin(x)+.29*sin(2.006*x)*exp(-4*t)+.15*sin(3.08*x)*exp(-7*t))*exp(-2.45*t);
    else if(voice==='lead')y=(sin(x+.88*exp(-6*t)*sin(2*x))+.24*sin(2.002*x)+.16*sin(.998*x))*exp(-3.1*t);
    else y=(.62*sin(x)+.38*sin(1.0017*x)+.32*sin(2.001*x)*exp(-1.55*t)+.14*sin(3.004*x)*exp(-3*t)+.095*sin(4.009*x)*exp(-7*t))*exp(-1.55*t);
    out[i]=y*Math.min(1,t/(voice==='bass'?.018:voice==='keys'?.009:.003));
  }
  return out;
}

export async function synthesize(score,signal){
  let checkpoint=performance.now();
  const pause=async()=>{
    if(performance.now()-checkpoint>6){
      await new Promise(resolve=>setTimeout(resolve,0));
      checkpoint=performance.now();
    }
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  };
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const n=Math.ceil(score.duration*rate);
  const left=new Float32Array(n),right=new Float32Array(n),bank=new Map();
  for(const note of score.notes){
    const {voice,pitch,at,gain,length,pan}=note;
    const id=voice+pitch;
    if(!bank.has(id)){
      bank.set(id,sample(voice,pitch,({keys:3.5,bass:2.9,lead:1.32,bell:2.45,hat:.16,kick:.5,rim:.35})[voice]));
    }
    const wave=bank.get(id), start=Math.round(at*rate);
    const size=Math.min(wave.length,Math.round(length*rate),n-start);
    const gl=gain*Math.sqrt(1-pan),gr=gain*Math.sqrt(1+pan);
    for(let i=0;i<size;i++){
      const a=wave[i]*Math.min(1,(size-i)/1800);
      left[start+i]+=a*gl;
      right[start+i]+=a*gr;
    }
    await pause();
  }
  bank.clear();
  // Short room reflections plus a cross-channel dotted eighth delay.
  const lag=Math.round(score.beat*rate*.75);
  let peak=.01;
  for(let i=0;i<n;i++){
    if(i>lag){
      left[i]+=right[i-lag]*.128;
      right[i]+=left[i-lag]*.15;
    }
    if(i>1989){
      left[i]+=right[i-1207]*.089+left[i-1989]*.069;
      right[i]+=left[i-1543]*.08+right[i-1811]*.077;
    }
    const fade=Math.min(1,(n-i)/(rate*1.65));
    left[i]*=fade;right[i]*=fade;
    peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
    if(!(i%32768))await pause();
  }
  const gain=.82/peak;
  for(let i=0;i<n;i++){
    left[i]*=gain;right[i]*=gain;
    if(!(i%131072))await pause();
  }
  return [left,right];
}

export function waveFile([left,right]){
  const size=left.length*4,bytes=new ArrayBuffer(size+44),v=new DataView(bytes);
  const tag=(i,t)=>[...t].forEach((s,j)=>v.setUint8(i+j,s.charCodeAt(0)));
  tag(0,'RIFF');v.setUint32(4,size+36,true);tag(8,'WAVEfmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);
  v.setUint16(32,4,true);v.setUint16(34,16,true);
  tag(36,'data');v.setUint32(40,size,true);
  for(let i=0;i<left.length;i++){
    v.setInt16(44+4*i,Math.round(32767*left[i]),true);
    v.setInt16(46+4*i,Math.round(32767*right[i]),true);
  }
  return bytes;
}

