// Keep just the current raster. Encode only if an export is requested.
const encodings = new WeakMap();
function png(canvas) {
  if (!encodings.has(canvas)) {
    const job = new Promise((resolve,reject) => canvas.toBlob(blob =>
      blob ? resolve(blob) : reject(new Error('PNG 编码失败')), 'image/png'));
    encodings.set(canvas, job);
    job.catch(() => encodings.delete(canvas));
  }
  return encodings.get(canvas);
}

function asUrl(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function sendPNG(app, canvas, action, filename) {
  const image = png(canvas);
  if (action === 'copy' && navigator.clipboard?.write && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
      return '高清图片已复制';
    } catch { /* Embedded browsers may only permit host clipboard writes. */ }
  }
  const blob = await image;
  if (action === 'download') {
    if (app.getHostCapabilities?.()?.downloadFile) {
      const resource = {uri:'file:///'+filename, mimeType:blob.type, blob:(await asUrl(blob)).split(',')[1]};
      const result = await app.downloadFile({contents:[{type:'resource',resource}]});
      if (!result?.isError) return '已请求另存 PNG';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return '已请求下载，若被拦截可保存到图片目录';
  }
  const result = await app.callServerTool({
    name: action === 'copy' ? 'copy_poster_clipboard' : 'save_poster_png',
    arguments:{data_url:await asUrl(blob)}
  });
  if (!result || result.isError) throw new Error(result?.content?.[0]?.text || '导出失败');
  return action === 'copy' ? '高清图片已复制' : '已保存至 ' + (result.structuredContent?.savedPath || '图片目录');
}

export function bindPosterPreview(state, data, app, generate, close) {
  const root = document.getElementById('poster-backdrop');
  const find = selector => root.querySelector(selector);
  const stage = find('.poster-stage');
  const message = find('.ps-message');
  let canvas = state.posterCanvas, mode = state.posterEdition==='detail' && state.posterLayout === 'portrait' ? 'width' : 'fit', scale = 1, fit, width, drag, busy = false;
  // Downsample the overview at the actual display density. CSS-only 7:1
  // minification otherwise drops fine glyph strokes on software compositors.
  const mini = document.createElement('canvas');
  mini.className = 'ps-overview';
  mini.setAttribute('aria-label','全图预览');
  let lastSource;
  function paintOverview() {
    const factor = scale * (window.devicePixelRatio || 1);
    const small = factor < .58;
    if (small) {
      const w = Math.round(canvas.width*factor), h = Math.round(canvas.height*factor);
      if (canvas !== lastSource || mini.width!==w || mini.height!==h) {
        mini.width = w; mini.height = h;
        const ctx = mini.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // Halve in stages to preserve fine strokes in the overview. Always
        // export from the untouched full-size canvas.
        let src=canvas;
        while(src.width>2*w && w>0 && h>0){
          const tmp=document.createElement('canvas');
          tmp.width=Math.ceil(src.width/2);tmp.height=Math.ceil(src.height/2);
          const layer=tmp.getContext('2d');
          layer.imageSmoothingQuality='high';
          layer.drawImage(src,0,0,tmp.width,tmp.height);
          if(src!==canvas)src.width=src.height=1;
          src=tmp;
        }
        ctx.drawImage(src,0,0,w,h);
        if(src!==canvas)src.width=src.height=1;
        lastSource = canvas;
      }
      mini.style.width=canvas.style.width;
      mini.style.height=canvas.style.height;
    }
    canvas.style.display = small ? 'none' : 'block';
    mini.style.display = small ? 'block' : 'none';
  }
  function redraw(next, ax = stage.clientWidth/2, ay = stage.clientHeight/2) {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w<30 || h<30) return;
    const u = (stage.scrollLeft + ax - Math.max(12,(w-canvas.width*scale)/2))/scale;
    const v = (stage.scrollTop + ay - Math.max(12,(h-canvas.height*scale)/2))/scale;
    width = Math.min(2,(w-26)/canvas.width);
    fit = Math.min(1,width,(h-26)/canvas.height);
    mode = next;
    scale = next === 'fit' ? fit : next === 'width' ? width : Math.max(fit,Math.min(2,Number(next)));
    canvas.style.width = canvas.width * scale + 'px';
    canvas.style.height = canvas.height * scale + 'px';
    paintOverview();
    if (next === 'fit' || next === 'width') stage.scrollTo(0,0);
    else stage.scrollTo(u*scale+12-ax,v*scale+12-ay);
    stage.classList.toggle('ps-pan',scale > fit+.0001);
    find('#ps-percent').textContent = Math.round(scale*100)+'%';
    root.querySelectorAll('[data-zoom]').forEach(btn => {
      const z = btn.dataset.zoom;
      btn.disabled = (z === 'out' && scale <= fit) || (z === 'in' && scale >= 2);
      btn.setAttribute('aria-pressed', String(z === String(mode)));
    });
  }
  function mount() {
    canvas = state.posterCanvas;
    canvas.setAttribute('aria-label','高清海报预览');
    stage.replaceChildren(canvas,mini);
    lastSource = null;
    find('#ps-dims').textContent = canvas.width+' × '+canvas.height;
    const phone=state.posterEdition!=='detail';
    find('[data-poster-privacy]').closest('.ps-field').hidden=phone;
    const choices = {edition:phone?'phone':'detail',layout:state.posterLayout,theme:state.posterTheme,privacy:state.posterPrivacy?'mask':'show'};
    for (const [key,value] of Object.entries(choices)) {
      const attr = 'data-poster-'+key;
      root.querySelectorAll('['+attr+']').forEach(b => b.setAttribute('aria-pressed',String(b.getAttribute(attr)===value)));
    }
    find('#btn-poster-annual').setAttribute('aria-pressed',String(state.posterAnnual));
    message.classList.remove('ps-error');
    message.textContent = phone ? (state.posterLayout==='portrait'?'9∶16 竖屏':'16∶9 横屏')+' · 不含对话标题' : state.posterPrivacy ? '分享版 · 已隐藏对话标题' : '含真实对话标题，请留意分享范围';
    redraw(mode);
  }
  async function send(action) {
    if (busy) return;
    busy = true;
    const source = canvas;
    const buttons = root.querySelectorAll('.ps-settings button');
    buttons.forEach(b=>b.disabled=true);
    message.classList.remove('ps-error');
    message.textContent = '正在导出高清 PNG…';
    try {
      message.textContent = await sendPNG(app,source,action,'antigravity-'+state.posterLayout+'-'+(data.today||'poster')+'.png');
    } catch (error) {
      message.classList.add('ps-error');
      message.textContent = error.message || String(error);
    } finally {
      buttons.forEach(b=>b.disabled=false);
      busy = false;
    }
  }
  root.onclick = async e => {
    if (e.target === root) return close();
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'btn-modal-close') return close();
    if (btn.id === 'ps-expand') {
      const expanded=root.classList.toggle('ps-expanded');
      btn.textContent=expanded?'返回':'大图';
      btn.setAttribute('aria-pressed',String(expanded));
      redraw('fit');
      return;
    }
    const {zoom,posterLayout,posterTheme,posterPrivacy,posterEdition} = btn.dataset;
    if (zoom) return redraw(zoom==='in'?scale*1.4:zoom==='out'?scale/1.4:zoom);
    if (busy) return;
    if (btn.closest('.ps-export')) return send(btn.id.slice(11));
    const change = posterEdition ? {posterEdition} : posterLayout ? {posterLayout} : posterTheme ? {posterTheme}
      : posterPrivacy ? {posterPrivacy:posterPrivacy==='mask'} : {posterAnnual:!state.posterAnnual};
    if (Object.entries(change).every(([k,v])=>state[k]===v)) return;
    try {
      busy = true;
      const next = await generate(data,{state:{...state,...change}});
      if (!root.isConnected) return;
      Object.assign(state,change,{posterCanvas:next});
      if (posterLayout||posterEdition) mode = state.posterEdition==='detail' && state.posterLayout === 'portrait' ? 'width' : 'fit';
      mount();
    } catch (error) {
      message.classList.add('ps-error');
      message.textContent = '生成失败，已保留原图 · '+error.message;
    } finally {
      busy = false;
    }
  };
  stage.ondblclick = () => redraw(scale>fit+.0001?'fit':width>fit+.0001?'width':'1');
  stage.onpointerdown = e => {
    if (e.button || e.pointerType==='touch' || scale<=fit) return;
    stage.setPointerCapture(e.pointerId);
    drag = [e.clientX+stage.scrollLeft,e.clientY+stage.scrollTop];
  };
  stage.onpointermove = e => { if (drag) stage.scrollTo(drag[0]-e.clientX,drag[1]-e.clientY); };
  stage.onlostpointercapture = stage.onpointercancel = () => { drag = null; };
  stage.addEventListener('wheel',e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    redraw(scale*(e.deltaY>0?1/1.15:1.15),e.clientX-rect.left,e.clientY-rect.top);
  },{passive:false});
  stage.onkeydown = e => {
    const value = {'0':'fit','1':'1','+':scale*1.4,'=':scale*1.4,'-':scale/1.4}[e.key];
    if (value && !e.ctrlKey && !e.metaKey) { e.preventDefault(); redraw(value); }
  };
  mount();
  const observer = new ResizeObserver(()=>redraw(mode));
  observer.observe(stage);
  stage.focus({preventScroll:true});
  return {dispose:()=>observer.disconnect(),copy:()=>send('copy')};
}
