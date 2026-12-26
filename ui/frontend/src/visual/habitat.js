import {scene,whenVisible,random,tau,glow,bitmap,releaseCanvas,clamp} from './scene.js';

function valley(w,h,light,horizon,canvas,plan){
  const c=bitmap(canvas.width,canvas.height),rng=random(541903);
  c.scale(canvas.width/w,canvas.height/h);
  const Y=h*horizon,unit=Math.min(w/880,h/410);
  const pick=a=>a[Math.floor(rng()*a.length)];
  const grad=(a,b,...stops)=>{
    const g=c.createLinearGradient(0,a,0,b);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g;
  };
  function oval(x,y,rx,ry,col,a=0){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);c.fill();
  }
  function line(x,y,u,v,col,l=1){
    c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function leaf(x,y,len,angle,col){
    c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=col;
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-len*.36,-len*.54,0,-len);
    c.quadraticCurveTo(len*.32,-len*.36,0,0);c.fill();c.restore();
  }
  const sky=light?['#287acf','#65c6e4','#fff5c1','#ffbc76']:['#111735','#344880','#97668c','#ffbb83'];
  c.fillStyle=grad(0,Y*1.04,...sky);c.fillRect(0,0,w,h);
  const mx=w*.132,my=Y*.34,R=Math.min(Y*.144,w*.037);
  glow(c,mx,my,R*5.7,'#fdaf79',.44);glow(c,mx,my,R*2.5,'#ffe19a',.54);
  oval(mx,my,R,R,'#fff6cc');
  if(!light)for(let i=0;i<w*Y/700;i++){
    const x=w*rng(),y=Y*.65*rng(),s=.2+rng()**5*1.1;
    oval(x,y,s,s,'#fffad7aa');
    if(s>1){glow(c,x,y,6,'#ffeacc',.38);line(x-2,y,x+2,y,'#fff4bf',.5);line(x,y-3,x,y+3,'#fff4bf',.5)}
  }
  for(let i=0;i<23;i++){
    const x=rng()*w,y=Y*(.3+.44*rng()),r=Y*(.025+.075*rng());
    c.globalAlpha=.12+rng()*.16;
    const g=grad(y-r,y+r,'#ffddb7','#ffb98c00');
    for(let j=0;j<13;j++)oval(x+(rng()-.5)*r*8,y+rng()*r*.5,r*(1+rng()),r*rng()*.75,g);
  }
  c.globalAlpha=1;
  const ridge=(x,j)=>Y*(.67+.096*j+.086*Math.sin(x/w*13+j*2.2)+.068*Math.cos(x/w*22-j));
  for(let j=0;j<3;j++){
    const tone=['#74577d','#414974','#173d55'][j];
    c.fillStyle=grad(Y*.46,Y*1.17,tone,['#f5a992','#b4859b','#236266'][j]);
    c.beginPath();c.moveTo(0,Y*1.4);
    for(let x=0;x<w+6;x+=5)c.lineTo(x,ridge(x,j)-rng()*4);
    c.lineTo(w,Y*1.4);c.fill();
    if(j)for(let x=0;x<w;x+=3+rng()*4){
      const y=ridge(x,j)+6,s=(7+rng()**2*24)*(j===2?1:.6);
      c.fillStyle=tone+'bb';
      for(let k=0;k<3;k++){
        const b=y-s*k*.22;
        c.beginPath();c.moveTo(x-s*.19,b);c.lineTo(x,b-s*.65);c.lineTo(x+s*.2,b);c.fill();
      }
    }
  }
  // A lamplit hill town with spires and winding windows.
  for(let i=0;i<41;i++){
    const x=w*(.08+rng()*.46),y=Y*(.90+.085*rng()),s=(3+rng()*9)*Math.min(1,w/640);
    c.fillStyle='#283451';c.fillRect(x-s,y-s*1.7,s*2,s*1.75);
    c.beginPath();c.moveTo(x-s*1.25,y-s*1.6);c.lineTo(x,y-s*(i%7?2.7:4.7));c.lineTo(x+s*1.25,y-s*1.6);c.fill();
    for(let j=0;j<4;j++)if(rng()>.37){
      const u=x+s*(j%2-.6),v=y-s*(.58+Math.floor(j/2)*.75);
      glow(c,u,v,s*.6,'#ff9833',.55);c.fillStyle='#ffe797';c.fillRect(u,v,s*.24,s*.36);
    }
  }
  const fieldY=Y*.99;
  c.fillStyle=grad(fieldY,h,'#368370','#176956','#095244','#073335','#051e2e');
  c.beginPath();c.moveTo(0,h);c.lineTo(0,fieldY);
  c.bezierCurveTo(w*.27,fieldY-32,w*.48,fieldY+18,w*.68,fieldY);
  c.lineTo(w,fieldY-4);c.lineTo(w,h);c.fill();
  for(let i=0;i<170;i++){
    const y=fieldY+rng()*(h-fieldY),x=rng()*w;
    oval(x,y,14+rng()*69,1+rng()*10,pick(['#c0e8a10a','#021b2812','#f1ffb209','#0123301f']),-.07);
  }
  for(let i=0;i<w*h*.006;i++){
    const x=rng()*w,y=fieldY+rng()*(h-fieldY),r=1+rng()**2*6;
    leaf(x,y,r,(rng()-.45)*1.65,pick(['#64a56277','#6aba7d66','#418563','#124335','#0a392d']));
    if(i%21===0)oval(x,y-r,1.6,1.2,pick(['#ffd391','#ffac82','#c7bbff','#8cf6d0']));
  }
  const pond=plan.filter(it=>it.zone==='pond');
  const isSmall=w<680;
  const px=isSmall?(pond[0]?.cx??w*.84):w*.867;
  const py=isSmall?(pond[0]?.cy??h)-34:Math.max(Y*1.15,h*.678);
  const rw=isSmall?Math.min(86,w*.22):w*.171;
  const rh=isSmall?38:h-py+22;
  const lake=grad(py-rh*.23,py+rh,'#63d5d3','#167fa0','#094a74','#092743');
  if(!isSmall){
    const xx=w*.86,yy=py-rh*.17;
    for(let j=0;j<5;j++){
      const x=xx+(j-2)*rw*.42;
      for(let k=0;k<9;k++){
        const v=yy-rng()*(yy-Y*.94);
        oval(x+rng()*16,v,rw*(.17+rng()*.25),7+rng()*22,pick(['#163345','#1f4857','#285860','#123f48']));
      }
    }
    c.fillStyle=grad(Y*.915,yy,'#3895a4','#79dfde','#ceffef');
    c.fillRect(xx-rw*.26,Y*.92,rw*.48,yy-Y*.92+7);
    for(let j=0;j<31;j++){
      const x=xx+rw*(rng()-.54)*.47;
      line(x,Y*.92+1,x+(x-xx)*.32,yy+6,pick(['#60dedfaa','#ddfff486','#0f679943']),.6+rng()*3);
    }
    glow(c,xx,yy,rw*.62,'#99fff9',.38);
  }
  if(pond.length){
    oval(px,py+rh*.39,rw*1.04,rh*.69,'#709c65');
    oval(px,py+rh*.39,rw,rh*.66,lake);
    for(let i=0;i<96;i++){
      const dx=rng()*1.8-.9,dy=rng()*1.87-.935;
      if(dx*dx+dy*dy>.91)continue;
      const x=px+dx*rw,y=py+rh*(.39+dy*.64);
      oval(x,y,rw*(.01+rng()*.098),.4+rng()*.6,'#c6f9f952');
      if(i%8===0){
        oval(x,y,9,3,'#50a981');
        for(let k=-1;k<=1;k++)oval(x+k*2,y-3,1.7,3.5,'#ffb1c9',k*.65);
      }
    }
  }
  // Leaf canopy framing, never in front of the animals.
  for(const side of [-1,1]){
    const x0=side===-1?0:w;
    for(let i=0;i<190;i++){
      const x=x0-side*w*rng()*.117,y=rng()**2*Y*.47*(1-Math.abs(x-x0)/(w*.13));
      oval(x,y,4+rng()*16,3+rng()*10,pick(['#072735','#09353c','#0d4444','#143748']),-side*.5);
    }
    for(let i=0;i<44;i++){
      const x=x0-side*rng()*32,y=h-rng()*32;
      leaf(x,y,12+rng()*36,side*(rng()-.7)*1.7,pick(['#07212b','#18574a','#156445','#207a51']));
    }
  }
  for(let i=0;i<5;i++){
    const x=([.046,.214,.485,.774,.95][i])*w,y=Y*[.38,.19,.14,.21,.34][i];
    const r=Math.min(6,w*.007);
    line(x,0,x,y,'#17273c',1.3);glow(c,x,y,r*6.1,'#ff9f38',.5);
    oval(x,y,r*1.1,r*1.47,'#e98944');oval(x,y,r*.72,r*1.28,'#ffd975');
    oval(x,y,r*.34,r*1.22,'#fffee3');
    for(const d of [-1,1])oval(x,y+d*r*1.36,r*.72,r*.25,'#4a2932');
    line(x,y+r*1.5,x,y+r*2.7,'#ffa858',1.6);
  }
  for(const {zone,cx:x,cy,size,sc,el} of plan){
    if(zone!=='meadow')continue;
    const y=cy-el.querySelector('.lm-pill').offsetHeight-9;
    const r=Math.max(20,Math.min(size*sc*.51,69,w*.078));
    const hero=el.classList.contains('is-alpha');
    if(hero)glow(c,x,y-r*.6,r*1.8,'#ffcd62',.29);
    oval(x,y+6,r*1.15,r*.32,'#00191fc7');
    oval(x,y+2,r,r*.34,grad(y-7,y+r*.37,'#bd8654','#5c392c','#301e24'));
    oval(x,y-2,r,r*.26,grad(y-r*.31,y+r*.19,'#9fc65e','#57954a','#247149'));
    for(let j=0;j<44;j++){
      const t=rng()*tau,u=x+Math.sin(t)*r*.95,v=y+Math.cos(t)*r*.23;
      leaf(u,v,3+rng()*6,rng()-.5,pick(['#9acd5d','#56a644','#427749']));
      if(j%6===0)oval(u,v-4,1.6,1.6,hero?'#ffe181':'#fff7bf');
    }
  }
  return c.canvas;
}

export function bindLanguageZoo(root){
  const stage=root.querySelector('[data-zoo-stage]');
  if(!stage)return;
  const sec=stage.closest('#sec-lang-dna')||stage.parentElement||stage;
  whenVisible(stage,()=>initLanguageZoo(stage),sec);
}

function initLanguageZoo(stage){
  const canvas=stage.querySelector('canvas');
  if(!canvas)return;
  const c=canvas.getContext('2d');
  const animals=Array.from(stage.querySelectorAll('[data-zoo-animal]'),el=>({
    el,zone:el.dataset.zooZone,sprite:el.querySelector('.lm-flip'),size:+el.dataset.zooSz
  }));
  const light=document.documentElement.dataset.theme==='light';
  let time=0,bg,plan=[],horizon=.54;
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
    const baseScale=Math.min(1.06,Math.max(.74,w/780));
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
    const autoH=Math.max(Math.min(natural.needed,computeViewportBudget()),Math.min(natural.needed,packAt(compact?.71:.82,true).needed+22));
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
          const halfW=minWidth*.5;
          const rawX=start+(minWidth+gap)*.5;
          const x=clamp(rawX,halfW+5,Math.max(halfW+5,w-halfW-5));
          start+=minWidth+gap;
          a.el.querySelector('.lm-pill').style.maxWidth='';
          a.el.style.setProperty('--lm-scale',scale.toFixed(4));
          a.el.style.left=x+'px';a.el.style.top=(y-6)+'px';
          a.el.style.zIndex=String(Math.round(y));
          a.el.style.transform='translate(-50%,-100%)';
          const safeRange=Math.max(0,Math.min(gap/2-3,x-halfW-4,w-halfW-4-x));
          const air=a.zone==='sky',dive=a.zone==='pond';
          const foot=air?0:(a.el.dataset.species==='python'?2:7);
          const step=air?Math.sin(result.length*3.75)*9:Math.sin(result.length*2.1)*Math.min(8,pad*.32+3);
          const y1=y-6-Math.max(0,step)-Math.max(0,(row.height-a.size*scale-48)*.16);
          a.el.style.top=y1+'px';
          result.push({...a,cx:x,cy:y1,range:safeRange,sc:scale,foot,dive});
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
    const resized=!bg||bg.width!==canvas.width||bg.height!==canvas.height;
    if(resized){releaseCanvas(bg);plan=place(w,h);bg=valley(w,h,light,horizon,canvas,plan)}
    const moving=!reduce;
    if(moving)time+=dt;
    c.drawImage(bg,0,0,w,h);
    const spImg=getSpark();
    if(w>=680&&groups[2].length){
      const y=Math.max(h*horizon * 1.15,h*.678);
      const a=h*horizon*.92,b=y-(h-y+22)*.18;
      for(let j=0;j<19;j++){
        const t=(time*1.63+j*.631)%1,x=w*(.86+.036*Math.cos(14.5*j)),v=a+(b-a)*t;
        c.fillStyle='#d1ffff75';c.fillRect(x,v,1.2,Math.max(1,(b-v)*.22));
        c.beginPath();c.ellipse(x,b+5-6*t,2+j%4,1+t*2,0,0,tau);c.fill();
      }
    }
    for(let i=0;i<39;i++){
      const x=(i*157.3+Math.cos(i+time*.4)*14+w)%w,y=h*(.615+.32*Math.sin(i*1.456+time*.34));
      const r=1.4+i%4;c.globalAlpha=.4+.39*Math.sin(i*97+time*1.42);c.drawImage(spImg,x-r,y-r,r*2,r*2);
    }
    c.globalAlpha=1;
    plan.forEach(({el,zone,sprite,range,cx,cy,size,sc,foot},i)=>{
      const selected=el===held||el===focused;
      const kind=el.dataset.species,p=time*(.49+i%4*.08)+i*2.72;
      const air=zone==='sky',pond=zone==='pond',snake=kind==='python',hop=kind==='lua';
      const x=air?Math.sin(p)*Math.min(26,range*.84):pond?Math.sin(p)*Math.min(17,range*.7):Math.sin(p*1.6)*Math.min(5,range*.35);
      const hopPhase=Math.max(0,Math.sin(p*4.2))**4;
      const y=air?Math.cos(p*2.9)*7:pond?Math.sin(p*4)*3:hop?-hopPhase*size*sc*.21:0;
      const angle=snake?Math.sin(p*2.7)*5:air?Math.sin(p*3.2)*9:pond?Math.sin(p*3)*6:Math.sin(p*3.4)*2.2;
      const lift=selected?-5:0;
      sprite.style.transform='translate3d('+x.toFixed(2)+'px,'+(y+lift+(air?0:foot*sc)).toFixed(2)+'px,0) rotate('+angle.toFixed(2)+'deg) scaleY('+(1+.026*Math.sin(p*5)).toFixed(4)+')';
      if(pond){
        for(let k=0;k<2;k++){
          const f=(time*.65+k*.5)%1;
          c.beginPath();c.ellipse(cx+x,cy-30,(size*sc*.31+14)*(.6+f),3+5*f,0,0,tau);
          c.globalAlpha=1-f;c.lineWidth=1.3;c.strokeStyle='#afffffb8';c.stroke();
        }
        c.globalAlpha=1;
      }
      if(selected){
        const y0=cy-27-size*sc*.4;
        glow(c,cx+x,y0,size*sc*.78,'#ffda73',.3);
        for(let j=0;j<6;j++){
          const f=(j/6+time*.39)%1;
          glow(c,cx+x+size*sc*.48*Math.cos(j*2.4+time),y0+size*sc*(.5-f),5,'#fff1a8',Math.sin(f*Math.PI));
        }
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
    // Isolate articulated parts on the live SVG only. Keep the illustrated
    // exports deterministic and the species/label hit targets stationary.
    const svg=el.querySelector('svg');
    const parts=Array.from(svg.children).filter(node=>node.tagName!=='defs');
    const mark=(indexes,key)=>{for(const i of indexes)parts[i]?.classList.add(key)};
    const k=el.dataset.species;
    if(k==='python'){mark([4],'flick');mark([8,9,10],'blink')}
    if(k==='js'){mark([10],'tail');mark([7,8],'blink')}
    if(k==='rust'){mark([0],'claw-l');mark([1],'claw-r');mark([4,5,6,7],'blink')}
    if(k==='css')mark([0,1,2,3,6,7],'flutter');
    if(k==='markdown')mark([2,3,4,5,6,7],'blink');
    if(k==='shell'){mark([2],'tail');mark([0],'spout')}
    if(k==='json')mark([0],'tail');
    if(k==='csharp')mark([0],'feelers');
    if(k==='lua')mark([1,2],'feelers');
    if(k==='kotlin')mark([0,1,2,3],'feelers');
    if(k==='html')mark([0,2,3],'soar');
    el.style.setProperty('--phase',(-Number(el.dataset.zooIdx)*.417)+'s');
    on(el,'pointerenter',()=>held=el);
    on(el,'pointerleave',()=>{if(held===el)held=null});
    on(el,'focus',()=>{if(el.matches(':focus-visible'))focused=el});
    on(el,'blur',()=>{if(focused===el)focused=null});
  }

}
