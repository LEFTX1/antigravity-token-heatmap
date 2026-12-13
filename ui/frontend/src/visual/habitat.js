import {scene,random,tau,glow,bitmap,releaseCanvas,clamp} from './scene.js';

function valley(w,h,light,horizon){
  const c=bitmap(w,h),rng=random(815);
  const gradient=(y,z,...colors)=>{
    const g=c.createLinearGradient(0,y,0,z);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
  };
  c.fillStyle=light?gradient(0,h*.7,'#58abe3','#ffedb2'):gradient(0,h*.7,'#121638','#425397','#ed9394','#f8bf86');
  c.fillRect(0,0,w,h);
  if(!light)for(let i=0;i<220;i++){
    c.fillStyle='#fff4cc88';c.fillRect(rng()*w,rng()*h*.35,rng()*1.9,1.3);
  }
  const sun=w*(w<500?.31:.14);
  const sunY=h*horizon*.42;
  glow(c,sun,sunY,96,'#ffe0ae',.82);
  c.fillStyle='#fff5cd';c.beginPath();c.arc(sun,sunY,21,0,tau);c.fill();
  // Layered cloud ribbons follow the horizon. Rasterize only on a layout change.
  for(let i=0;i<9;i++){
    const x=(i*.417%1)*w,y=h*horizon*(.23+.16*(i%4));
    c.fillStyle=light?'#fffbee35':'#ffddce13';c.beginPath();
    c.moveTo(x-99,y);c.bezierCurveTo(x-21,y-7,x-42,y-19,x+5,y-10);
    c.quadraticCurveTo(x+34,y-6,x+85,y+1);c.fill();
  }
  c.save();c.scale(1,horizon/.54);
  function fir(x,y,r,col){
    c.fillStyle=col;
    for(let j=0;j<3;j++){
      const a=r*(.125+j*.042),b=y-r+j*r*.22;
      c.beginPath();c.moveTo(x,b);c.lineTo(x-a,b+r*.51);c.lineTo(x+a,b+r*.51);c.fill();
    }
  }
  for(let j=0;j<4;j++){
    const col=(light?['#8fc2bc','#569b9d','#277c79','#125d57']:['#716791','#484e78','#263e62','#142f45'])[j];
    for(let i=-2;i<w+5;i+=3){
      const y=h*(.39+j*.081+(.1-.015*j)*Math.sin(i/w*9+j*3.03)+.025*Math.cos(i/w*31)+.02*rng());
      c.fillStyle=col;c.fillRect(i,y,4,h-y);
      if(j>0&&rng()>.6)fir(i,y+6,(10+25*rng())*j*.63,col);
    }
  }
  c.restore();
  c.fillStyle=gradient(h*horizon,h,...(light?['#66af73','#187958']:['#287671','#0a3b47','#072437']));
  c.beginPath();c.moveTo(0,h*horizon);c.quadraticCurveTo(w*.29,h*(horizon-.05),w*.6,h*(horizon+.06));c.lineTo(w,h*horizon);c.lineTo(w,h);c.lineTo(0,h);c.fill();
  // A winding footpath with a shaded edge separates the two meadow terraces.
  c.save();c.beginPath();c.moveTo(.38*w,h*horizon);
  c.bezierCurveTo(.64*w,h*.53,.38*w,h*.64,.14*w,h*.72);
  c.bezierCurveTo(-.11*w,h*.81,.29*w,h*.88,.4*w,h);
  c.lineTo(.57*w,h);c.bezierCurveTo(.32*w,h*.85,.01*w,h*.8,.17*w,h*.73);
  c.bezierCurveTo(.48*w,h*.63,.61*w,h*.54,.38*w,h*horizon);
  c.fillStyle=light?'#d4be7877':'#94bd9940';c.fill();c.restore();
  for(let i=0;i<610;i++){
    const x=w*rng(),y=h*(horizon+.07+rng()*(.93-horizon));
    const bloom=i%12===0;
    c.fillStyle=bloom?(i%5?'#ffeeb3b0':'#fab8c8b0'):'#81dca54a';
    c.beginPath();c.ellipse(x,y,bloom?2.3:1,1+2*rng(),rng()-.5,0,tau);c.fill();
  }
  c.fillStyle=gradient(h*.59,h,'#82b6cc','#297da4','#103264');
  c.beginPath();c.ellipse(w*.94,h*.818,w*.236,h*.208,-.045,0,tau);c.fill();
  c.lineWidth=2;c.strokeStyle='#9fe2e299';c.stroke();
  for(let i=0;i<45;i++){
    c.fillStyle='#cff9eb5a';c.fillRect(w*(.786+.22*rng()),h*(.69+.25*rng()),3+rng()*24,.85);
  }
  for(let i=0;i<18;i++){
    const x=w*(.76+.21*rng()),y=h*(.74+.19*rng()),r=3+6*rng();
    c.fillStyle=i%2?'#3cac9299':'#4b9c7399';c.beginPath();c.ellipse(x,y,r,r*.38,0,.5,tau);c.fill();
    if(i%4===0){c.fillStyle='#ffd3eb';c.beginPath();c.ellipse(x,y-3,3,2.3,-.5,0,tau);c.fill()}
  }
  for(let i=0;i<33;i++)fir(rng()*w,h+12,16+20*rng(),light?'#124c48':'#071e2b');
  return c.canvas;
}

export function bindLanguageZoo(root){
  const stage=root.querySelector('[data-zoo-stage]');
  if(!stage)return;
  const canvas=stage.querySelector('canvas'),c=canvas.getContext('2d');
  const animals=Array.from(stage.querySelectorAll('[data-zoo-animal]'),el=>({
    el,zone:el.dataset.zooZone,sprite:el.querySelector('.lm-flip'),size:+el.dataset.zooSz
  }));
  const light=document.documentElement.dataset.theme==='light';
  let time=0,bg,plan=[],hoverX=0,horizon=.54;
  // Keep each label in its own cell, including while the animal moves.
  // Compact panels share the last row between shore and meadow.
  const groups=['sky','meadow','pond'].map(zone=>animals.filter(a=>a.zone===zone));
  function computeViewportBudget(){
    const vh=window.innerHeight||720;
    const card=stage.closest('#sec-lang-dna');
    const navH=document.querySelector('.cockpit-nav')?.getBoundingClientRect().height||46;
    let overhead=156;
    if(card){
      const ch=card.getBoundingClientRect().height;
      const sh=stage.getBoundingClientRect().height;
      if(ch>sh&&sh>0)overhead=Math.max(104,Math.min(360,Math.round(ch-sh)));
    }
    return Math.round(clamp(vh-navH-overhead-26,185,560));
  }
  function place(w,h){
    const result=[],compact=w<680;
    const [sky,land,water]=groups;
    const baseScale=Math.min(1,Math.max(.7,w/790));
    // Pack variable width cells, then assign each row the tallest animal's height.
    // Guarantees complete, unclipped display across both auto viewport-fit and user-resized heights.
    const pillWidths=new Map(animals.map(a=>[a,Math.ceil(a.el.querySelector('.lm-pill')?.offsetWidth||0)]));
    function packAt(sc,tight=false){
      const pScale=clamp(sc<.85?.74+(sc-.28)*.44:1+(sc-1)*.18,.72,1.14);
      function pack(group,left,span,flying=false){
        const width=w*span,rows=[];
        for(const a of group){
          const size=a.size*sc;
          const estPill=Math.ceil((pillWidths.get(a)||64)*(pScale/Math.max(.5,parseFloat(stage.style.getPropertyValue('--zoo-pill-scale'))||1)));
          const baseMin=tight?Math.round(44*Math.min(1,sc)+36):Math.round(54*Math.min(1,sc)+48);
          const minWidth=Math.min(width,Math.max(baseMin,size+(tight?10:14),estPill+6));
          let row=rows.at(-1);
          if(!row||row.used+minWidth>width){
            row={items:[],used:0,height:0};rows.push(row);
          }
          row.items.push({a,size,minWidth});
          row.used+=minWidth;
          const padH=flying?Math.round(42*pScale+(tight?6:12)):Math.round(36*pScale+(tight?6:12));
          row.height=Math.max(row.height,size+padH);
        }
        return {rows,left:w*left,width,height:rows.reduce((s,row)=>s+row.height,0)};
      }
      const birds=pack(sky,compact?.015:.19,compact?.97:.79,true);
      const meadow=pack(compact?[...land,...water]:land,.015,compact||!water.length?.97:.705);
      const pond=pack(compact?[]:water,.73,.26);
      const top=Math.max(Math.round((tight?48:76)*Math.min(1.15,sc)+(tight?14:28)),birds.height);
      const body=Math.max(Math.round((tight?96:156)*Math.min(1.15,sc)+(tight?22:42)),meadow.height,pond.height);
      const needed=Math.ceil(top+body+10);
      return {birds,meadow,pond,top,needed,pScale};
    }

    const customH=Number(stage.dataset.customHeight)||0;
    const natural=packAt(baseScale,false);
    const autoH=Math.min(natural.needed,computeViewportBudget());
    const targetH=customH>0?customH:autoH;
    if(!customH&&Math.abs((parseFloat(stage.style.height)||0)-targetH)>=2){
      stage.style.height=targetH+'px';
    }

    let scale=baseScale;
    let lay=natural;
    if(Math.abs(targetH-natural.needed)>=4){
      const ratio=targetH/Math.max(1,natural.needed);
      const tight=ratio<.84;
      scale=clamp(baseScale*Math.pow(ratio,.86),.36,1.52);
      lay=packAt(scale,tight);
      for(let pass=0;pass<4&&lay.needed>targetH&&scale>.28;pass++){
        scale=Math.max(.28,scale*Math.min(.93,(targetH/Math.max(1,lay.needed))*.96));
        lay=packAt(scale,true);
      }
    }

    const {birds,meadow,pond}=lay;
    const usableBot=Math.max(120,targetH-10);
    const naturalSkyRatio=clamp((lay.top+Math.min(40,lay.top*.32))/Math.max(1,lay.needed),.28,.58);
    const skyAlloc=Math.min(
      Math.max(birds.height+4,Math.round(usableBot*naturalSkyRatio)),
      Math.max(birds.height+4,usableBot-Math.max(meadow.height,pond.height))
    );
    horizon=clamp((skyAlloc+Math.min(34,skyAlloc*.26))/Math.max(1,targetH),.26,.76);
    const pillScale=clamp(scale<.85?.76+(scale-.28)*.42:1+(scale-1)*.18,.74,1.14);
    stage.style.setProperty('--zoo-pill-scale',pillScale.toFixed(3));

    function placeRows(group,y0,available){
      const extra=Math.max(0,available-group.height);
      const pad=extra/Math.max(1,group.rows.length);
      let y=y0;
      for(const row of group.rows){
        y+=row.height+pad;
        const gap=Math.max(0,(group.width-row.used)/Math.max(1,row.items.length));
        let start=group.left;
        for(const {a,minWidth} of row.items){
          const halfW=Math.max(minWidth*.5,a.el.offsetWidth*.5||46);
          const rawX=start+(minWidth+gap)*.5;
          const x=clamp(rawX,halfW+5,Math.max(halfW+5,w-halfW-5));
          start+=minWidth+gap;
          a.el.querySelector('.lm-pill').style.maxWidth='';
          a.el.style.setProperty('--lm-scale',scale.toFixed(4));
          a.el.style.left=x+'px';a.el.style.top=(y-6)+'px';
          a.el.style.zIndex=String(Math.round(y));
          a.el.style.transform='translate(-50%,-100%)';
          const safeRange=Math.max(0,Math.min(gap/2-3,x-halfW-4,w-halfW-4-x));
          result.push({...a,cx:x,cy:y-6,range:safeRange});
        }
      }
    }
    placeRows(birds,0,skyAlloc);
    placeRows(meadow,skyAlloc,Math.max(meadow.height,usableBot-skyAlloc));
    placeRows(pond,Math.max(skyAlloc,usableBot-pond.height),pond.height);
    return result;
  }
  let spark=null;
  function getSpark(){
    if(!spark){spark=bitmap(16,16);glow(spark,8,8,8,'#fff8a1')}
    return spark.canvas;
  }
  function tick(w,h,dt,reduce){
    const resized=!bg||bg.width!==w||bg.height!==h;
    if(resized){releaseCanvas(bg);plan=place(w,h);bg=valley(w,h,light,horizon)}
    const moving=!reduce;
    if(moving)time+=dt;
    c.drawImage(bg,0,0,w,h);
    const spImg=getSpark();
    for(let i=0;i<65;i++){
      const x=(i*157.3+Math.cos(i+time*.4)*14+w)%w,y=h*(.615+.32*Math.sin(i*1.456+time*.34));
      const r=2+i%5;c.globalAlpha=.4+.39*Math.sin(i*97+time*1.42);c.drawImage(spImg,x-r,y-r,r*2,r*2);
    }
    c.globalAlpha=1;
    plan.forEach(({el,zone,sprite,range,cx,cy},i)=>{
      if(!resized&&(!moving||el===held||el===focused))return;
      const p=time*(.42+i%4*.08)+i*2.72,sky=zone==='sky',pond=zone==='pond';
      const x=Math.sin(p)*range*.92+hoverX*3,y=sky?Math.cos(p*3)*9:pond?Math.sin(p*4)*3:-Math.abs(Math.sin(p*5))*3;
      el.style.transform='translate(-50%,-100%) translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
      sprite.style.transform='rotate('+(Math.sin(p*4)*(sky?11:4)).toFixed(2)+'deg) scaleY('+(1+.045*Math.sin(6*p)).toFixed(4)+')';
      if(pond){
        const u=cx+x,v=cy-38;
        c.beginPath();c.ellipse(u,v,30+Math.sin(p*3)*6,5,0,0,tau);c.strokeStyle='#bceef787';c.stroke();
      }
    });
    return moving&&'ambient';
  }
  const evictZoo=()=>{bg=releaseCanvas(bg);spark=releaseCanvas(spark)};
  let held=null,focused=null;
  const {on,redraw}=scene(canvas,tick,evictZoo,30,20,evictZoo);
  const relayout=()=>{bg=releaseCanvas(bg);redraw()};
  on(stage,'stage-resized',relayout);
  let winRaf=0;
  on(window,'resize',()=>{
    if(Number(stage.dataset.customHeight)||winRaf)return;
    winRaf=requestAnimationFrame(()=>{winRaf=0;relayout()});
  },{passive:true});
  for(const {el} of animals){
    on(el,'pointerenter',()=>held=el);
    on(el,'pointerleave',()=>{if(held===el)held=null});
    on(el,'focus',()=>{if(el.matches(':focus-visible'))focused=el});
    on(el,'blur',()=>{if(focused===el)focused=null});
  }
  on(stage,'pointermove',e=>{hoverX=(e.clientX-stage.getBoundingClientRect().left)/stage.clientWidth-.5});
}
