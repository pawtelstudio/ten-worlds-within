'use strict';

const $ = selector => document.querySelector(selector);
const canvas = $('#scene');
const ctx = canvas.getContext('2d', {alpha:false});
const layout = window.spatialLayout;
const apertures = window.spatialApertures;
const viewport = $('#view');
const viewer = $('#viewer');
const status = $('#status');
const statusMessage = message => {
  status.textContent = message;
  status.hidden = !message;
};
$('#loop').addEventListener('change', event => { $('#film').loop = event.target.checked; });

if (!ctx || !layout) {
  statusMessage('True Explore needs Canvas. The original film is available below.');
  viewer.querySelectorAll('button').forEach(button => { button.disabled = true; });
} else {
  start();
}

function start() {
  const ratio = layout.ratio;
  const midpoint = {x:.5, y:ratio/2};
  const W = canvas.width;
  const memoryLimit = 72 * 1024 * 1024;
  const pointers = new Map();
  const images = new Map();
  const loading = new Map();
  const errors = new Map();
  const history = [];
  const passport = createPassport();
  const hint = document.getElementById('hint');
  let memory = 0;
  let state = initial(0);
  let queued = false;
  let interacted = false;
  let lastShown = -1;
  let revision = 0;

  function initial(scene) {
    return {scene, x:.5, y:ratio/2, z:1};
  }

  function folder(scene) {
    return 'plates/' + String(scene + 1).padStart(2, '0') + '/';
  }

  function load(path) {
    if (images.has(path)) {
      const entry = images.get(path);
      images.delete(path);
      images.set(path, entry);
      return entry.bitmap;
    }
    if (loading.has(path) || loading.size >= 7) return null;
    const failed = errors.get(path);
    if (failed && performance.now()-failed < 1500) return null;
    errors.delete(path);
    const task = new Image();
    task.decoding = 'async';
    task.onload = async () => {
      try {
        const bitmap = typeof createImageBitmap === 'function' ? await createImageBitmap(task) : task;
        const size = bitmap.width * bitmap.height * 4;
        images.set(path, {bitmap,size});
        memory += size;
        while (memory > memoryLimit && images.size > 1) {
          const key = images.keys().next().value;
          const entry = images.get(key);
          images.delete(key);
          if (entry.bitmap.close) entry.bitmap.close();
          memory -= entry.size;
        }
      } catch {
        errors.set(path, performance.now());
      } finally {
        loading.delete(path);
        queue();
      }
    };
    task.onerror = () => {
      loading.delete(path);
      errors.set(path, performance.now());
      queue();
    };
    loading.set(path, task);
    task.src = path;
    return null;
  }

  function constrain(s) {
    const rx = .5 / s.z;
    const ry = ratio * rx;
    s.x = Math.min(1-rx, Math.max(rx, s.x));
    s.y = Math.min(ratio-ry, Math.max(ry, s.y));
  }

  function scaledInto(s, model) {
    return {
      scene:(s.scene+1)%layout.scenes.length, z:s.z/model.scale,
      x:model.landing[0]+(s.x-model.anchor[0])*model.scale,
      y:model.landing[1]+(s.y-model.anchor[1])*model.scale
    };
  }

  function scaledOut(s, previous) {
    const model = layout.scenes[previous.scene];
    return {
      scene:previous.scene, z:s.z*model.scale,
      x:model.anchor[0]+(s.x-model.landing[0])/model.scale,
      y:model.anchor[1]+(s.y-model.landing[1])/model.scale
    };
  }

  function centralEnough(s, model, tight) {
    const dx = Math.abs((s.x-model.anchor[0])*model.scale);
    const dy = Math.abs((s.y-model.anchor[1])*model.scale);
    const margin = tight ? .92 : 1;
    return dx <= model.zone[0]*margin && dy <= model.zone[1]*margin;
  }

  function entered() {
    const model = layout.scenes[state.scene];
    $('#back').disabled = history.length === 0;
    canvas.setAttribute('aria-label', model.label + '. Use plus and minus to zoom and arrow keys to pan.');
    $('#position').textContent = model.label;
  }

  function sharedArea(scene,left,top,right,bottom) {
    // All cells touched by the crop must be inside contiguous matching material.
    const rows = apertures?.rows[scene];
    if (!rows || left < 0 || top < 0 || right > 1 || bottom > ratio) return false;
    const pitch = apertures.cell;
    const x0 = Math.floor(left/pitch), y0 = Math.floor(top/pitch);
    const x1 = Math.min(rows[0].length-1,Math.floor(right/pitch));
    const y1 = Math.min(rows.length-1,Math.floor(bottom/pitch));
    for (let y=y0; y<=y1; y++) {
      for (let x=x0; x<=x1; x++) if (rows[y]?.[x] !== '1') return false;
    }
    return true;
  }

  function canEnter(current, model, next) {
    if (next.z < model.transfer*1.04) return false;
    const half = .5 / next.z, tall = half*ratio;
    const left=next.x-half, top=next.y-tall, right=next.x+half, bottom=next.y+tall;
    if (left < 0 || top < 0 || right > 1 || bottom > ratio) return false;
    return centralEnough(current,model,false) || sharedArea(current.scene,left,top,right,bottom);
  }

  function checkEntrance() {
    const model = layout.scenes[state.scene];
    const next = scaledInto(state,model);
    delete canvas.dataset.loadingWorld;
    if (!canEnter(state,model,next)) return;
    if (!drawWorld(next,true)) {
      canvas.dataset.loadingWorld = String(next.scene+1);
      return;
    }
    history.push({...state});
    state = next;
    // A validated, loaded forward crossing is the sole source of stamps.
    passport.record(model.label);
    entered();
  }

  function checkExit(oldZoom, material, screen) {
    if (history.length) {
      const previous = history.at(-1);
      const model = layout.scenes[previous.scene];
      const limit = model.transfer;
      if (oldZoom >= limit && state.z < limit) {
        const x = material.x-(screen.x-midpoint.x)/limit;
        const y = material.y-(screen.y-midpoint.y)/limit;
        if (Math.abs(x-model.landing[0]) <= model.zone[0] &&
            Math.abs(y-model.landing[1]) <= model.zone[1]) {
          state = scaledOut(state, history.pop());
          entered();
        }
      }
    }
  }

  function worldPoint(p) {
    return {
      x: state.x + (p.x-midpoint.x)/state.z,
      y: state.y + (p.y-midpoint.y)/state.z
    };
  }

  function zoom(factor, from, to = from) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    interacted = true;
    const model = layout.scenes[state.scene];
    const p = worldPoint(from);
    const old = state.z;
    const near = Math.hypot((p.x-model.anchor[0]),(p.y-model.anchor[1]))
      < Math.min(.13, .023 + 1.8/state.z);
    const aim = scaledInto({...state,x:p.x,y:p.y},model);
    const onSharedDetail = sharedArea(state.scene,aim.x,aim.y,aim.x,aim.y);
    // When the point is in the aperture, leave room for the visible crop to
    // fit all the way inside it. Panning is still possible at the ceiling.
    const cap = near || onSharedDetail ? Math.max(8.5,old,model.scale*8) : Math.max(8.5,old);
    const n = Math.min(cap, Math.max(1, old * factor));
    state.x = p.x - (to.x-midpoint.x)/n;
    state.y = p.y - (to.y-midpoint.y)/n;
    state.z = n;
    constrain(state);
    if (n < old) checkExit(old,p,to);
    queue();
  }

  function pan(dx,dy) {
    interacted = true;
    const model = layout.scenes[state.scene];
    const assist = state.z > model.scale*.65 && centralEnough(state,model,state.scene===8) ? .88 : 1;
    state.x -= dx/state.z*assist;
    state.y -= dy/state.z*assist;
    constrain(state);
    queue();
  }

  function drawWorld(s, prewarm = false) {
    const name = folder(s.scene);
    const base = load(name+'base.webp');
    if (!base) return false;
    const scale = W*s.z;
    const left = s.x - .5/s.z;
    const top = s.y - ratio*.5/s.z;
    const right = left + 1/s.z;
    const bottom = top + ratio/s.z;
    let levelsDrawn = 0;
    let tilesReady = true;
    if (!prewarm) {
      ctx.setTransform(scale,0,0,scale,-left*scale,-top*scale);
      ctx.drawImage(base,0,0,1,ratio);
    }

    if (s.z >= 1.63) {
      const tw = layout.tile / layout.width;
      const cols = Math.ceil(layout.width/layout.tile);
      const rows = Math.ceil(layout.height/layout.tile);
      const x0 = Math.max(0, Math.floor(left/tw));
      const y0 = Math.max(0, Math.floor(top/tw));
      const x1 = Math.min(cols-1, Math.floor(right/tw));
      const y1 = Math.min(rows-1, Math.floor(bottom/tw));

      for (let y=y0; y<=y1; y++) {
        for (let x=x0; x<=x1; x++) {
          const image = load(name+`t-${x}-${y}.webp`);
          if (!image) {
            tilesReady = false;
            continue;
          }
          if (prewarm) continue;
          const rx = x*layout.tile, ry = y*layout.tile;
          const gutterX = x ? 3 : 0, gutterY = y ? 3 : 0;
          const sx=(rx-gutterX)/layout.width, sy=(ry-gutterY)/layout.width;
          const clipW=Math.min(layout.width-rx, layout.tile)/layout.width;
          const clipH=Math.min(layout.height-ry, layout.tile)/layout.width;
          ctx.save();
          ctx.beginPath();
          // A subpixel overdraw hides sampling hairlines as both tiles share the 3px gutter.
          ctx.rect(rx/layout.width,ry/layout.width,clipW+.45/scale,clipH+.45/scale);
          ctx.clip();
          ctx.drawImage(image,sx,sy,image.width/layout.width,image.height/layout.width);
          ctx.restore();
          levelsDrawn++;
        }
      }
    }

    const model = layout.scenes[s.scene];
    for (let j=0; j<model.patches.length; j++) {
      const level=model.patches[j];
      if (s.z < level*.75) break;
      const a=model.anchor[0]-.5/level, b=model.anchor[1]-ratio*.5/level;
      if (right < a || left > a+1/level || bottom < b || top > b+ratio/level) continue;
      const image=load(name+`p-${j}.webp`);
      if (image && !prewarm) {
        ctx.drawImage(image,a,b,1/level,ratio/level);
        levelsDrawn++;
      }
    }
    if (!prewarm) {
      ctx.resetTransform();
      canvas.dataset.detail = String(levelsDrawn);
    }
    return !prewarm || tilesReady;
  }

  function draw() {
    queued = false;
    if (passport.open) return;
    // Rerun on drag, wheel (including a clamped wheel), or image decode.
    // Always use the current camera, never a delayed copy of an earlier gesture.
    checkEntrance();
    if (!drawWorld(state)) {
      if (errors.has(folder(state.scene)+'base.webp')) statusMessage('This image could not load. Use Reset to try again.');
      else if (interacted) statusMessage('Loading this view…');
      return;
    }
    if (lastShown !== state.scene) {
      lastShown = state.scene;
      viewport.dataset.ready = 'true';
      $('#start').hidden = true;
    }
    statusMessage('');
    const model=layout.scenes[state.scene];
    const clue = visibleClue(state,model,scaledInto(state,model),layout);
    if (hint.textContent !== clue) hint.textContent = clue;
    const near=centralEnough(state,model,state.scene===8);
    if (state.z > model.scale*.22 && near) {
      const child=scaledInto(state,model);
      child.z=Math.max(1.7,child.z);
      constrain(child);
      drawWorld(child,true);
    }
    canvas.dataset.world = String(state.scene+1);
    canvas.dataset.zoom = String(state.z);
    canvas.dataset.x = String(state.x);
    canvas.dataset.y = String(state.y);
    canvas.dataset.entries = String(history.length);
    canvas.dataset.imageBytes = String(memory);
    canvas.dataset.revision = String(++revision);
  }

  function queue() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(draw);
    }
  }

  passport.dialog.addEventListener('close',queue);
  passport.button.addEventListener('click',()=>pointers.clear());

  function pointer(event) {
    const rect=canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.width};
  }

  function pair() {
    const [a,b]=pointers.values();
    return {mid:{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5}, span:Math.hypot(a.x-b.x,a.y-b.y)};
  }

  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    let delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?viewport.clientHeight:1);
    delta=Math.max(-260,Math.min(260,delta));
    if (event.shiftKey || (!event.ctrlKey && Math.abs(event.deltaX)>Math.abs(delta))) {
      const rect=canvas.getBoundingClientRect();
      pan(-event.deltaX/rect.width,-delta/rect.width);
      return;
    }
    zoom(Math.exp(-delta*(event.ctrlKey?.009:.0045)),pointer(event));
  },{passive:false});

  canvas.addEventListener('pointerdown', event => {
    if (pointers.size >= 2 || (event.pointerType==='mouse' && event.button!==0)) return;
    pointers.set(event.pointerId,pointer(event));
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const prior=pointers.get(event.pointerId);
    const before=pointers.size===2?pair():null;
    const next=pointer(event);
    pointers.set(event.pointerId,next);
    if (!before) {
      pan(next.x-prior.x,next.y-prior.y);
      return;
    }
    const after=pair();
    if (before.span>.025) zoom(Math.pow(Math.max(.025,after.span)/before.span,1.08),before.mid,after.mid);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event => pointers.delete(event.pointerId));
  }

  function reset() {
    history.length=0;
    errors.clear();
    state=initial(0);
    entered();
    queue();
  }
  $('#reset').addEventListener('click',reset);
  $('#back').addEventListener('click',() => {
    if (!history.length) return;
    const saved=history.pop();
    const model=layout.scenes[saved.scene];
    state={...saved,z:Math.min(saved.z,model.scale*1.35)};
    constrain(state);
    entered();
    queue();
  });
  $('#more').addEventListener('click',() => zoom(1.42,midpoint));
  $('#less').addEventListener('click',() => zoom(1/1.42,midpoint));
  canvas.addEventListener('keydown',event => {
    const keys={ArrowLeft:[.11,0],ArrowRight:[-.11,0],ArrowUp:[0,.11],ArrowDown:[0,-.11]};
    if (Object.hasOwn(keys,event.key)) pan(...keys[event.key]);
    else if (event.key==='+' || event.key==='=') zoom(1.42,midpoint);
    else if (event.key==='-') zoom(1/1.42,midpoint);
    else if (event.key==='Home') reset();
    else return;
    event.preventDefault();
  });

  function fullUI() {
    const enabled=document.fullscreenElement===viewer || viewer.classList.contains('immersive');
    $('#full').setAttribute('aria-pressed',String(enabled));
    $('#full').textContent=enabled?'Exit full screen':'Full screen';
  }
  $('#full').addEventListener('click',async () => {
    if (document.fullscreenElement===viewer) await document.exitFullscreen();
    else if (viewer.classList.contains('immersive')) viewer.classList.remove('immersive');
    else {
      try {
        if (!viewer.requestFullscreen) throw new Error('No fullscreen API');
        await viewer.requestFullscreen();
      } catch {
        viewer.classList.add('immersive');
      }
    }
    fullUI();
  });
  document.addEventListener('fullscreenchange',fullUI);
  document.addEventListener('keydown',event => {
    if (event.key==='Escape' && !passport.open && viewer.classList.contains('immersive')) {
      viewer.classList.remove('immersive');
      fullUI();
      $('#full').focus();
    }
  });

  const inView=new IntersectionObserver(entries => {
    if (entries.some(entry=>entry.isIntersecting)) {
      queue();
      inView.disconnect();
    }
  },{rootMargin:'180px'});
  inView.observe(viewer);
}
