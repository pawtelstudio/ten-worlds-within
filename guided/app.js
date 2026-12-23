'use strict';

const canvas = document.querySelector('#scene');
const view = document.querySelector('#view');
const status = document.querySelector('#status');
const depth = document.querySelector('#depth');
const position = document.querySelector('#position');
const film = document.querySelector('#film');

document.querySelector('#loop').addEventListener('change', event => { film.loop = event.target.checked; });
document.querySelector('#compare').addEventListener('click', event => {
  const button = event.currentTarget;
  const showFilm = button.getAttribute('aria-pressed') !== 'true';
  const picture = document.querySelector('#comparison');
  picture.src = showFilm ? 'assets/process-film.webp' : 'assets/process-scene.webp';
  picture.alt = showFilm ? 'The boat sequence in the finished film, with its gesture layer' : 'The boat sequence rendered without the hand';
  document.querySelector('#caption').textContent = showFilm
    ? 'Original film frame, with the hand layer.' : 'Same camera frame, with the hand layer omitted.';
  button.textContent = showFilm ? 'Show the Explore frame' : 'Show the film frame';
  button.setAttribute('aria-pressed', showFilm);
});

const context = canvas.getContext('2d', {alpha:false});
const route = window.journey;
if (!context || !route || !window.createImageBitmap) {
  status.hidden = false;
  status.textContent = 'Explore is unavailable here. You can still watch the complete film.';
  view.closest('.viewer').querySelectorAll('button,input').forEach(element => { element.disabled = true; });
} else {
  startExplorer(route);
}

function startExplorer(route) {
  const atlas = route.cumulative;
  const last = atlas.length - 1;
  const span = atlas[last];
  const bitmaps = new Map();
  const segments = new Map();
  const jobs = new Map();
  const requests = new Map();
  const pointers = new Map();
  const failed = new Set();
  let active = false;
  let desired = 0;
  let displayed = -1;
  let visual = -1;
  let guide;
  let guideStarted = false;
  let direction = 1;
  let queued = false;
  let labelTimer;
  let waitTimer;

  function frameAt(progress) {
    let a = 0;
    let b = last;
    while (a < b) {
      const m = (a + b) >>> 1;
      if (atlas[m] < progress) a = m + 1;
      else b = m;
    }
    return a === 0 || atlas[a] - progress < progress - atlas[a - 1] ? a : a - 1;
  }

  function cache(map, key, value, limit) {
    map.delete(key);
    map.set(key, value);
    while (map.size > limit) {
      const first = map.keys().next().value;
      const removed = map.get(first);
      map.delete(first);
      if (removed.close) removed.close();
    }
  }

  async function getSegment(group) {
    if (segments.has(group)) {
      const result = segments.get(group);
      cache(segments, group, result, 5);
      return result;
    }
    if (requests.has(group)) return requests.get(group);
    const task = (async () => {
      const url = 'assets/route/' + String(group).padStart(3, '0') + '.bin';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Frame group unavailable');
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 10) throw new Error('Frame group truncated');
      const view = new DataView(buffer);
      const count = view.getUint16(0, true);
      const floor = 2 + (count + 1) * 4;
      if (count < 1 || count > route.segmentSize || buffer.byteLength < floor) throw new Error('Invalid frame group');
      const offsets = Array.from({length:count + 1}, (_, i) => view.getUint32(2 + i * 4, true));
      if (offsets[0] !== 0 || offsets[count] + floor !== buffer.byteLength ||
          offsets.some((n, i) => i && n <= offsets[i - 1])) throw new Error('Invalid frame index');
      const result = {buffer, offsets, floor};
      cache(segments, group, result, 5);
      return result;
    })().finally(() => requests.delete(group));
    requests.set(group, task);
    return task;
  }

  function load(frame) {
    if (frame < 0 || frame > last || bitmaps.has(frame) || jobs.has(frame) || failed.has(frame) || jobs.size >= 7) return;
    const index = Math.floor(frame / route.segmentSize);
    if (requests.size >= 3 && !requests.has(index) && !segments.has(index)) return;
    const task = (async () => {
      const group = await getSegment(index);
      const i = frame % route.segmentSize;
      if (i + 1 >= group.offsets.length) throw new Error('Frame missing');
      const bytes = group.buffer.slice(group.floor + group.offsets[i], group.floor + group.offsets[i + 1]);
      const picture = await createImageBitmap(new Blob([bytes], {type:'image/webp'}));
      cache(bitmaps, frame, picture, 23);
    })().catch(() => {
      failed.add(frame);
      if (frame === frameAt(desired)) {
        status.textContent = 'This detail could not load. Move the control to retry, or watch the film.';
        status.hidden = false;
        view.setAttribute('aria-busy', 'false');
      }
    }).finally(() => {
      jobs.delete(frame);
      queue();
    });
    jobs.set(frame, task);
  }

  function warmGuide() {
    if (guideStarted) return;
    guideStarted = true;
    const image = new Image();
    image.onload = () => { guide = image; queue(); };
    image.src = 'assets/guide.webp';
  }

  function draw() {
    queued = false;
    const target = frameAt(desired);
    load(target);
    for (const shift of [direction, direction * 2, -direction, direction * 4, direction * 7]) load(target + shift);
    let shown = target;
    if (!bitmaps.has(shown) && displayed >= 0) {
      const step = Math.sign(target - displayed);
      for (let distance = 1; step && distance < Math.min(7, Math.abs(target - displayed)); distance++) {
        const candidate = target - step * distance;
        if (bitmaps.has(candidate)) { shown = candidate; break; }
      }
    }
    const ready = bitmaps.get(shown);
    if (ready && (shown !== visual || shown !== displayed)) {
      displayed = shown;
      visual = shown;
      context.drawImage(ready, 0, 0, canvas.width, canvas.height);
      canvas.dataset.frame = String(shown);
      canvas.dataset.visualFrame = String(shown);
      document.querySelector('#start').hidden = true;
    }
    if (!ready && guide && displayed !== target) {
      const tile = Math.min(150, Math.round(target / 12));
      const preview = tile * 12;
      if (preview !== visual) {
        const col = tile % 12, row = Math.floor(tile / 12);
        context.drawImage(guide, col * 135, row * 240, 135, 240, 0, 0, canvas.width, canvas.height);
        visual = preview;
        displayed = -1;
        delete canvas.dataset.frame;
        canvas.dataset.visualFrame = String(preview);
        document.querySelector('#start').hidden = true;
      }
    }
    if (displayed === target) {
      status.hidden = true;
      view.setAttribute('aria-busy', 'false');
    }
    if (active && displayed !== target && !waitTimer && !failed.has(target)) {
      waitTimer = window.setTimeout(() => {
        waitTimer = undefined;
        if (displayed === frameAt(desired) || failed.has(frameAt(desired))) return;
        status.textContent = 'Loading this detail…';
        status.hidden = false;
        view.setAttribute('aria-busy', 'true');
      }, 200);
    }
  }

  function queue() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(draw);
    }
  }

  function update(value) {
    const changed = Math.max(0, Math.min(value, span));
    if (changed !== desired) direction = Math.sign(changed - desired);
    desired = changed;
    active = true;
    warmGuide();
    failed.delete(frameAt(desired));
    depth.value = Math.round(desired / span * 1000);
    const chapter = route.chapters.findLastIndex(start => start <= frameAt(desired));
    document.querySelector('#hint').textContent = route.hints[chapter] || route.hints[0];
    const percent = Math.round(100 * desired / span);
    const label = desired >= span && !route.pilot ? 'Returned to the atlas'
      : percent === 0 ? 'Start of journey' : percent + '% along the journey';
    position.textContent = label;
    depth.setAttribute('aria-valuetext', label);
    window.clearTimeout(labelTimer);
    labelTimer = window.setTimeout(() => {
      document.querySelector('#announce').textContent = label;
    }, 220);
    queue();
  }

  depth.addEventListener('input', () => update(span * Number(depth.value) / 1000));
  document.querySelector('#less').addEventListener('click', () => update(desired - 0.62));
  document.querySelector('#more').addEventListener('click', () => update(desired + 0.62));
  document.querySelector('#reset').addEventListener('click', () => update(0));

  canvas.addEventListener('keydown', event => {
    const actions = {ArrowUp:0.62, ArrowRight:0.62, '+':0.62, '=':0.62,
      ArrowDown:-0.62, ArrowLeft:-0.62, '-':-0.62, PageUp:2.2, PageDown:-2.2};
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      update(event.key === 'Home' ? 0 : span);
    } else if (Object.hasOwn(actions, event.key)) {
      event.preventDefault();
      update(desired + actions[event.key]);
    }
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.clientHeight : 1;
    update(desired - Math.max(-180, Math.min(180, event.deltaY * scale)) * (event.ctrlKey ? 0.043 : 0.012));
  }, {passive:false});

  function distance() {
    const [a, b] = Array.from(pointers.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.addEventListener('pointerdown', event => {
    if (pointers.size >= 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const previous = pointers.get(event.pointerId);
    const separation = pointers.size === 2 ? distance() : 0;
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    if (pointers.size === 2) {
      if (separation >= 12) update(desired + 5.2 * Math.log(Math.max(12, distance()) / separation));
    } else {
      update(desired + (previous.y - event.clientY) * 0.045);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => { pointers.delete(event.pointerId); });
  }

  const preload = new IntersectionObserver(entries => {
    if (entries.some(item => item.isIntersecting)) {
      warmGuide();
      queue();
      preload.disconnect();
    }
  }, {rootMargin:'120px'});
  preload.observe(view);
}
