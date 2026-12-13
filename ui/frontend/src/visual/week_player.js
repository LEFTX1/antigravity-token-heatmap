import {uiIcon} from './icons.js';
import {weekScore,groove,rate,synthesize,waveFile} from './week_score.js';

const days=['周一','周二','周三','周四','周五','周六','周日'];
const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
const pausedIcon=uiIcon('play',17),playingIcon=uiIcon('pause',17);

export function bindWeekPlayer(scope,matrix,totals,follow){
  const deck=scope.querySelector('.rhythm-week-deck');
  if(!deck)return null;
  const el=document.createElement('div');
  el.className='week-song';
  deck.appendChild(el);
  let score=weekScore(matrix,false,totals);
  if(!score){
    el.innerHTML='<span class="ws-empty">每周旋律 · 有作息记录后即可生成</span>';
    return null;
  }
  const daily=score.dailyOnly;
  const max=Math.max(...(daily?score.counts:score.rows.flat()));
  const ribbons=score.rows.map((row,d)=>{
    const values=daily?[score.counts[d]]:row;
    const bars=values.map((v,i)=>{
      const h=1.8+Math.sqrt(v/max)*31;
      return '<rect x="'+(i*4+1)+'" y="'+(18-h/2)+'" width="'+(daily?93:2.7)+'" height="'+h+'" rx="1.3"/>';
    }).join('');
    return '<svg viewBox="0 0 96 36" preserveAspectRatio="none" aria-hidden="true">'+bars+'</svg>';
  }).join('');
  el.innerHTML=`
    <button type="button" class="ws-play" aria-label="播放每周旋律">${pausedIcon}</button>
    <div class="ws-title"><b>每周旋律</b><span class="ws-meta"></span></div>
    <div class="ws-track">
      <div class="ws-bars">${ribbons}</div>
      <div class="ws-bars ws-passed" aria-hidden="true">${ribbons}</div>
      <i></i><input class="ws-seek" type="range" min="0" step="0.05" value="0" aria-label="每周旋律进度"/>
    </div>
    <span class="ws-time"></span>
    <div class="ws-style" role="group" aria-label="编曲风格">
      <button type="button" aria-pressed="true">Lo-fi</button>
      <button type="button" aria-pressed="false">钢琴</button>
    </div>
    <button type="button" class="ws-save" aria-label="下载本地生成的 WAV 音乐" title="下载立体声 WAV">${uiIcon('download',14)} WAV</button>
    <small role="status"></small>`;
  const get=s=>el.querySelector(s);
  const play=get('.ws-play'),save=get('.ws-save'),seek=get('.ws-seek'),track=get('.ws-track');
  const clock=get('.ws-time'),meta=get('.ws-meta'),status=get('small');
  const buttons=[...el.querySelectorAll('.ws-style button')];
  let ctx=null,source=null,pcm=null,job=null,position=0,origin=0,timer=0,disposed=false,tracking=true;
  let slot=-1,expiry=0;
  function update(force=false){
    if(disposed)return;
    if(source)position=Math.min(score.duration,ctx.currentTime-origin);
    const pulse=position/score.beat,day=Math.min(6,Math.floor(pulse/16));
    const k=groove.reduce((s,p,i)=>pulse%4>=p?i:s,0);
    const hour=pulse>=112?23:Math.floor((pulse%16)/4)*6+k;
    const label=pulse>=112?'尾奏':days[day]+(daily?'':' '+String(hour).padStart(2,'0')+' 时');
    if(force)seek.max=score.duration;
    seek.value=position;
    track.style.setProperty('--pos',Math.min(100,100*pulse/112)+'%');
    clock.textContent=time(position)+' / '+time(score.duration);
    if(force||slot!==day*24+hour||pulse>=112){
      slot=day*24+hour;
      meta.textContent=(position>0?label:daily?'按星期总量':'本地生成')+' · '+score.bpm+' BPM';
      seek.setAttribute('aria-valuetext',label+' '+time(position));
      if(source&&tracking&&!daily)follow(day,hour);
    }
  }
  function controls(){
    play.innerHTML=source?playingIcon:job?'…':pausedIcon;
    play.setAttribute('aria-label',source?'暂停每周旋律':job?'取消生成':position?'继续播放每周旋律':'播放每周旋律');
    play.setAttribute('aria-busy',String(!!job));
    save.disabled=!!job;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(score.piano))));
  }
  function stop(reset=false){
    clearInterval(timer);
    job?.abort();job=null;
    if(source){
      if(!reset)position=Math.min(score.duration,ctx.currentTime-origin);
      source.onended=null;source.stop();source.disconnect();source=null;
    }
    if(ctx){ctx.close().catch(()=>{});ctx=null}
    if(reset)position=0;
    if(!disposed){
      follow(-1,-1);controls();update(true);
    }
    clearTimeout(expiry);
    if(pcm&&!disposed)expiry=setTimeout(()=>{pcm=null},60000);
  }
  function start(){
    if(source){source.onended=null;source.stop();source.disconnect()}
    if(position>=score.duration-.02)position=0;
    source=ctx.createBufferSource();
    const buffer=ctx.createBuffer(2,pcm[0].length,rate);
    pcm.forEach((c,i)=>buffer.copyToChannel(c,i));
    source.buffer=buffer;
    source.connect(ctx.destination);
    source.onended=()=>stop(true);
    origin=ctx.currentTime-position;
    source.start(0,position);
    clearInterval(timer);clearTimeout(expiry);
    timer=setInterval(()=>{if(visible)update()},100);
    controls();update(true);
  }
  async function run(download){
    if(job||disposed)return;
    const task=new AbortController();
    job=task;status.textContent='';clearTimeout(expiry);
    controls();
    try{
      if(!download){
        ctx=new AudioContext();
        await ctx.resume();
        if(task.signal.aborted)return;
      }
      const generated=pcm||await synthesize(score,task.signal);
      if(task.signal.aborted||disposed)return;
      pcm=generated;
      job=null;
      if(download){
        const url=URL.createObjectURL(new Blob([waveFile(pcm)],{type:'audio/wav'}));
        const a=document.createElement('a');
        a.href=url;
        a.download='每周旋律-'+(score.piano?'钢琴':'LoFi')+'-'+score.bpm+'bpm.wav';
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),10000);
        if(!source)expiry=setTimeout(()=>{pcm=null},60000);
        controls();
      }else{
        tracking=true;start();
      }
    }catch(error){
      if(disposed||task.signal.aborted)return;
      stop();
      status.textContent=download?'导出失败，请重试':'当前窗口无法播放，可尝试下载 WAV';
    }
  }
  play.onclick=()=>source||job?stop():run(false);
  save.onclick=()=>run(true);
  buttons.forEach((b,i)=>b.onclick=()=>{
    if(i===Number(score.piano))return;
    stop(true);pcm=null;status.textContent='';
    score=weekScore(matrix,!!i,totals);controls();update(true);
  });
  seek.oninput=()=>{
    position=Number(seek.value);tracking=true;
    if(source){
      // Seek on the existing native audio buffer without allocating another song.
      const buffer=source.buffer;
      source.onended=null;source.stop();source.disconnect();
      source=ctx.createBufferSource();source.buffer=buffer;
      source.connect(ctx.destination);source.onended=()=>stop(true);
      origin=ctx.currentTime-position;source.start(0,position);
    }
    controls();update(true);
  };
  let visible=true;
  const visibility=new IntersectionObserver(entries=>{
    visible=entries.at(-1).isIntersecting;
    if(visible&&source)update(true);
  });
  visibility.observe(scope);
  const card=scope.querySelector('[data-mod-id="sec-hourly"]');
  const collapse=new MutationObserver(()=>{
    if(card.classList.contains('is-collapsed')&&(source||job))stop();
  });
  collapse.observe(card,{attributes:true,attributeFilter:['class']});
  const hide=()=>{if(document.hidden&&(source||job))stop()};
  document.addEventListener('visibilitychange',hide);
  controls();update(true);
  return {
    detach(){if(tracking&&source){tracking=false;follow(-1,-1)}},
    dispose(){
      disposed=true;visibility.disconnect();collapse.disconnect();document.removeEventListener('visibilitychange',hide);
      stop(true);pcm=null;
    }
  };
}
