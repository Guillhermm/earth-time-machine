import { createScene } from './scene.js';
import { readAddress, writeAddress } from '../address.js';
import { startAnalytics } from '../analytics.js';
import { startOffline } from '../offline.js';
import { createLoading } from '../loading.js';
import { STOPS, approach, momentAt, picturesAlong, picturesFor } from './timeline.js';
import { createQueue } from './warmup.js';
import { openingLight } from './budget.js';
import { LIMITS, castRay, eyeOf, flight, levelHit, project, rayThrough, settle, toWorld, zoomAbout } from './camera.js';
import { graphicsName, takesEtc, watchContext } from '../context.js';
import { strings } from './strings.js';
import { toPlanetStop } from '../planet/timeline.js';
import { createShell, round } from '../shell.js';

const $ = (id) => document.getElementById(id);
const ROOT = 'data/city/caraguatatuba/';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const address = readAddress(location.search);
startAnalytics();
startOffline();
let { lang } = address;
const loading = createLoading({ node: $('status'), words: strings[lang] });
fetch('data/sizes.json').then((r) => (r.ok ? r.json() : {})).then(loading.expect, () => {});

graphicsName();
// Devices short of memory or of GPU power lose the WebGL context while the city opens. Under 4 GB, or after such a loss, the
// page opens in a light mode: the large pictures at half their size, no antialiasing, and the lowest resolution from the first
// frame. A second loss before opening goes one step lower.
const LIGHT = 'earth-time-machine-light';
const { light, lean } = openingLight({
  stored: Number(sessionStorage.getItem(LIGHT)) || 0, memory: navigator.deviceMemory, touches: navigator.maxTouchPoints,
  coarse: matchMedia('(pointer: coarse)').matches, width: screen.width, height: screen.height,
});
// The last frame that set up a piece of the street, or the opening itself.
let opened = false, warmedAt = -Infinity;
// Where the opening was when the context went, for the small print: downloading, building at some share, the first frames.
let stage = 'download';
const building = (part) => { stage = `build ${Math.round(part * 100)}%`; loading.building(part); };
const read = (name) => loading.read(`city/caraguatatuba/${name}`, ROOT + name);
const bytes = (name) => read(name).then((b) => b.buffer);
const json = (name) => read(name).then((b) => JSON.parse(new TextDecoder().decode(b)));
// Once the city is open, a file is fetched outside the loading bar.
const later = (name) => fetch(ROOT + name).then((reply) => {
  if (!reply.ok) throw new Error(`${name}: ${reply.status}`);
  return reply.arrayBuffer();
}).then((buffer) => new Uint8Array(buffer));
const image = async (name, halve = false, from = read) => {
  const full = await createImageBitmap(new Blob([await from(name)], { type: 'image/webp' }));
  if (!halve) return full;
  const half = await createImageBitmap(full, { resizeWidth: Math.round(full.width / 2), resizeHeight: Math.round(full.height / 2), resizeQuality: 'high' });
  full.close();
  return half;
};
// A picture of the ground. Where memory is saved and the GPU takes ETC2 as it is, the whole picture in an eighth of the memory;
// otherwise WebP, at half size in the light mode.
const compact = lean && takesEtc();
const picture = (name, from = read) => (compact
  ? from(`${name}.ktx`).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  : image(`${name}.webp`, light > 0 && (name === 'today' || name === 'before'), from));
// The pictures of past grounds go up while the cover is on: once the city runs, an upload stalls a few frames and the pace
// would take that for a slow GPU and lower the resolution for good. Where memory is saved, only those the opening time draws
// are taken, and the others when the timeline heads for them.
const arrivedAt = STOPS.findIndex((s) => s.id === address.time);
const opensAt = arrivedAt < 0 ? STOPS.length - 1 : arrivedAt;
const firstPictures = lean ? picturesFor(momentAt(opensAt)) : ['before', 'y1975', 'y2000'];
const past = (name) => (firstPictures.includes(name) ? picture(name) : null);

// A street by the beach, with walls, rocks and surf beside the houses and trees: drawing it draws with every program.
const WARMUP = { lon: -45.27593, lat: -23.57711, distance: 12, yaw: 192, pitch: 2 };
const start = async () => {
  const [city, views, landmarks, ground, growth, buildings, roads, shore, rocky, notch, streams, bridges, beach, walls, garden, banks, today, before, y1975, y2000, lawn, drape] = await Promise.all([
    json('city.json'), json('views.json'), Promise.all(['landmarks.json', 'gates.json', 'pools.json', 'courts.json'].map(json)).then((lists) => lists.flat()),
    bytes('ground.bin'), bytes('growth.bin'), bytes('buildings.bin'), bytes('roads.bin'), bytes('shore.bin'), json('rocky.json'), bytes('notch.bin'), bytes('streams.bin'), bytes('bridges.bin'), bytes('beach.bin'), bytes('walls.bin'), bytes('palms.bin'), image('water.webp', lean), picture('today'), past('before'), past('y1975'), past('y2000'), image('lawn.webp'), bytes('drape.bin'),
  ]);
  // Watched from before the scene is built: a phone that runs out of graphics memory loses the context while textures load.
  watchContext($('scene'), {
    lost: () => {
      // The warm-up is still part of the opening: a context lost in it is tried again lighter too.
      if ((!opened || performance.now() - warmedAt < 5000) && light < 2) { sessionStorage.setItem(LIGHT, String(light + 1)); location.reload(); return; }
      loading.fail(strings[lang].broken, `WebGL context lost at ${opened ? 'run' : stage}${light ? ` (light ${light})` : ''} · ${graphicsName()}`);
    },
  });
  const scene = await createScene($('scene'), {
    city, growth: new Uint8Array(growth), buildings: new Uint16Array(buildings), roads: new Uint16Array(roads), drape: new Uint16Array(drape), shore: new Uint16Array(shore), rocky, notch: new Uint16Array(notch), streams: new Uint16Array(streams), bridges: new Uint16Array(bridges), beach: new Uint16Array(beach), walls: new Uint16Array(walls), garden: new Uint16Array(garden), landmarks, banks, today, before, y1975, y2000, lawn,
    ground: Float32Array.from(new Int16Array(ground), (v) => v / 10), light,
  }, building);
  // The pictures are on the GPU now; their decoded copies would only take memory.
  [banks, today, before, y1975, y2000, lawn].forEach((bitmap) => bitmap?.close?.());
  if (!scene) throw new Error('no WebGL 2');

  const canvas = $('scene');
  const spots = views.map((v) => ({ ...v, ...toWorld(city, v) }));
  const landing = spots.find((s) => s.id === address.spot) ?? spots[0];
  let view = settle(landing, city);
  let trip = null;
  let position = opensAt;
  // Pictures of past grounds on the GPU, and those on their way. The timeline waits at its place until the ones the way
  // ahead needs are there.
  const ready = new Set(['today', ...firstPictures]);
  const coming = new Set();
  // Frames to keep from the pace: putting a late picture on the GPU stalls one or two, which say nothing of how fast it draws.
  let unjudged = 0;
  const want = (names) => {
    const missing = names.filter((name) => !ready.has(name));
    missing.filter((name) => !coming.has(name)).forEach((name) => {
      coming.add(name);
      picture(name, later).then((source) => {
        scene.picture(name, source);
        unjudged = 2;
        source.close?.();
        ready.add(name);
        coming.delete(name);
      }, (error) => {
        console.warn(`Could not load the ground of ${name}:`, error.message);
        setTimeout(() => coming.delete(name), 5000);
      });
    });
    return missing.length === 0;
  };
  let goal = position;
  let camera = null;
  const low = () => view.distance < 120;

  const fly = (to) => {
    const end = settle(to, city);
    if (still.matches) { view = end; trip = null; }
    else trip = { ...flight(view, end), began: performance.now() };
    mark();
  };
  const move = (change) => { trip = null; view = settle({ ...view, ...change }, city); mark(); };
  const travel = (to) => { goal = to; if (still.matches && want(picturesAlong(position, to))) position = to; mark(); };

  const labels = spots.slice(1).map((spot) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'place';
    node.addEventListener('click', () => fly(spot));
    return { spot, node };
  });
  $('labels').replaceChildren(...labels.map((l) => l.node));

  const leave = (extra) => { location.href = writeAddress('./', { time: toPlanetStop(STOPS[Math.round(goal)].id), lang, from: 'city', ...extra }); };
  const pickUp = (item) => {
    const at = STOPS.findIndex((s) => s.id === item.id);
    if (item.kind === 'spot') fly(spots.find((s) => s.id === item.id));
    else if (item.id === 'caraguatatuba') fly(spots[0]);
    else if (item.kind === 'moment' && at >= 0) travel(at);
    else leave(item.kind === 'moment' ? { time: item.id } : { [item.kind]: item.id });
  };
  const level = round('ground', () => fly(low() ? { ...view, distance: 1400, pitch: 28 } : { ...view, distance: 14, pitch: -4 }), { id: 'level' });
  const shell = createShell({
    page: 'city', lang, strings, extra: level, crumb: strings[lang].title,
    stops: STOPS.map((s) => ({ id: s.id, evidence: s.evidence, year: s.year, years: 2026 - s.year })),
    on: {
      time: travel,
      scrub: (to) => { goal = to; if (want(picturesAlong(position, to))) position = to; mark(); },
      pick: pickUp,
      home: () => leave(),
      language: (next) => { lang = next; translate(); },
    },
  });

  const mark = () => {
    shell.show(Math.round(goal));
    const name = low() ? strings[lang].above : strings[lang].below;
    if (level.getAttribute('aria-label') === name) return;
    shell.label(level, name);
    level.querySelector('use').setAttribute('href', `icons.svg#${low() ? 'above' : 'ground'}`);
  };

  const translate = () => {
    const t = strings[lang];
    document.title = `${t.title} · ${t.brand}`;
    canvas.setAttribute('aria-label', t.title);
    labels.forEach(({ spot, node }) => { node.textContent = t.names[spot.id]; });
    mark();
  };

  const eyeNow = () => {
    const sea = momentAt(position).sea;
    return eyeOf(view, (x, z) => scene.heightAt(x, z, sea));
  };
  const rayAt = (px, py) => rayThrough(view, canvas.clientWidth / canvas.clientHeight, (px / canvas.clientWidth) * 2 - 1, 1 - (py / canvas.clientHeight) * 2);
  const groundUnder = (px, py) => {
    const sea = momentAt(position).sea;
    return castRay(eyeNow(), rayAt(px, py), (x, z) => scene.heightAt(x, z, sea));
  };

  const turnBy = (dx, dy) => move({ yaw: view.yaw + dx * 0.25, pitch: view.pitch + dy * 0.2 });
  // Used only where the pointer is on the sky, with no ground to hold on to.
  const panBy = (dx, dy) => {
    const a = (view.yaw * Math.PI) / 180;
    const k = (Math.max(view.distance, 60) * 0.9) / canvas.clientHeight;
    const [side, ahead] = [-dx * k, dy * k * Math.min(3, 1 / Math.max(0.33, Math.sin((Math.max(view.pitch, 0) * Math.PI) / 180)))];
    move({ x: view.x + Math.cos(a) * side + Math.sin(a) * ahead, z: view.z + Math.sin(a) * side - Math.cos(a) * ahead });
  };
  const zoomAt = (factor, px, py) => move(zoomAbout(view, px === undefined ? null : groundUnder(px, py), factor));
  const reach = () => Math.max(view.distance * 8, 400);

  // The main button turns the view around the point looked at; the wheel button, the right one and Shift pan. A pan holds the ground where it began, and that spot stays under the pointer.
  const fingers = new Map();
  let pair = null;
  const hold = (id, x, y, pan) => fingers.set(id, { x, y, pan, anchor: pan ? groundUnder(x, y) : null });
  const middle = () => { const [a, b] = [...fingers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  const regrip = () => {
    fingers.forEach((f, id) => hold(id, f.x, f.y, f.pan));
    pair = fingers.size === 2 ? groundUnder(...middle()) : null;
  };
  const grab = (anchor, px, py) => {
    const to = levelHit(eyeNow(), rayAt(px, py), anchor.y, reach());
    move({ x: view.x + anchor.x - to.x, z: view.z + anchor.z - to.z });
  };
  const lift = (e) => { if (fingers.delete(e.pointerId)) regrip(); };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    // The pointer can be gone already by the time this runs, and then there is nothing to capture.
    try { canvas.setPointerCapture(e.pointerId); } catch { /* keep the drag without capture */ }
    if (e.button === 1) e.preventDefault();
    hold(e.pointerId, e.clientX, e.clientY, e.button === 1 || e.button === 2 || e.shiftKey || e.ctrlKey);
    if (fingers.size > 1) regrip();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => canvas.addEventListener(type, lift));
  // Two fingers pinch to zoom, twist to turn, and move together to pan.
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, { ...was, x: e.clientX, y: e.clientY });
    if (other) {
      const [a, b] = [Math.atan2(was.y - other.y, was.x - other.x), Math.atan2(e.clientY - other.y, e.clientX - other.x)];
      const twist = ((((b - a) * 180) / Math.PI + 540) % 360) - 180;
      const pinch = Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(e.clientX - other.x, e.clientY - other.y));
      move({ ...zoomAbout(view, pair, pinch), yaw: view.yaw - twist });
      if (pair) grab(pair, ...middle());
    } else if (!was.pan) turnBy(dx, dy);
    else if (was.anchor) grab(was.anchor, e.clientX, e.clientY);
    else panBy(dx, dy);
  });
  window.addEventListener('blur', () => fingers.clear());
  // Names lie over the scene, and the wheel has to work on them too.
  [canvas, $('labels')].forEach((layer) => layer.addEventListener('wheel', (e) => {
    e.preventDefault();
    // A pinch on a trackpad arrives as small wheel steps with ctrl held; a mouse in line mode counts lines.
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 4 : 1);
    zoomAt(Math.exp(Math.max(-120, Math.min(120, delta)) * 0.0018), e.clientX, e.clientY);
  }, { passive: false }));
  canvas.addEventListener('dblclick', (e) => {
    const to = groundUnder(e.clientX, e.clientY);
    if (to) fly({ ...view, x: to.x, z: to.z, distance: low() ? view.distance : Math.max(400, view.distance * 0.4) });
  });
  const KEYS = { ArrowUp: [0, 60], ArrowDown: [0, -60], ArrowLeft: [60, 0], ArrowRight: [-60, 0], w: [0, 60], s: [0, -60], a: [60, 0], d: [-60, 0] };
  canvas.addEventListener('keydown', (e) => {
    if (KEYS[e.key]) panBy(...KEYS[e.key]);
    else if (e.key === 'q' || e.key === 'e') turnBy(e.key === 'q' ? -30 : 30, 0);
    else if (e.key === '+' || e.key === '-') zoomAt(e.key === '+' ? 0.8 : 1.25);
    else return;
    e.preventDefault();
  });

  // The city opens from too high for sun maps. A street is set up for them a program at a time while nothing else is going on, so
  // the first descent does not wait on the driver. warmed marks a frame that did some of that and so says nothing of the pace.
  const street = settle({ ...landing, ...WARMUP, ...toWorld(city, WARMUP) }, city);
  let cold = true, warmed = false, shadowed = false, seen = '';
  const queue = createQueue();
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'keyup', 'blur'].forEach((type) => addEventListener(type, (event) => queue.input(event, performance.now()), { passive: true }));
  let last = performance.now();
  let [drawnView, drawnPosition] = [view, position];
  const frame = (now) => {
    // A slow picture at rest goes to the GPU one frame at a time, so that a movement does not wait behind a queue of them.
    const idle = trip === null && view === drawnView && position === drawnPosition && position === goal;
    if (idle && !scene.ready()) return requestAnimationFrame(frame);
    const gap = now - last;
    const step = Math.min(0.1, gap / 1000);
    last = now;
    if (trip) {
      const t = (now - trip.began) / 1000 / trip.seconds;
      view = settle(trip.at(t), city);
      if (t >= 1) { trip = null; mark(); }
    }
    if (position !== goal && want(picturesAlong(position, goal))) position = approach(position, goal, step);
    shell.follow(position);
    if (unjudged) unjudged -= 1;
    else if (!warmed) scene.watchSpeed(gap, trip !== null || view !== drawnView || position !== drawnPosition);
    [drawnView, drawnPosition] = [view, position];
    const moment = momentAt(position);
    const time = still.matches ? 0 : now / 1000;
    const at = JSON.stringify(view);
    if (at !== seen) { seen = at; queue.stir(now); }
    const calm = queue.ready(now, gap);
    warmed = cold && !trip && !shadowed && calm;
    // Today's houses and trees on the ground of the time shown: the times with neither sand, ice nor lava cast these shadows.
    if (warmed) warmedAt = now;
    if (warmed) queue.ran();
    if (warmed) cold = scene.warm(street, { ...momentAt(STOPS.length - 1), from: moment.from, to: moment.to, blend: moment.blend }, time);
    ({ camera, sunny: shadowed } = scene.draw(view, moment, time));
    scene.follow(view, moment, trip && settle(trip.at(1), city));
    labels.forEach(({ spot, node }) => {
      const p = view.distance > 2500 && project(camera, [spot.x, scene.heightAt(spot.x, spot.z, moment.sea) + 60, spot.z]);
      const seen = p && Math.abs(p.y) < 1 && p.x > -1 && ((p.x + 1) / 2) * canvas.clientWidth < canvas.clientWidth;
      node.hidden = !seen;
      if (seen) node.style.transform = `translate(${((p.x + 1) / 2) * canvas.clientWidth}px, ${((1 - p.y) / 2) * canvas.clientHeight}px) translate(-50%, -100%)`;
    });
    requestAnimationFrame(frame);
  };
  translate();
  if (address.from === 'planet' && !still.matches) {
    const end = view;
    view = settle({ ...view, distance: LIMITS.far, pitch: LIMITS.steep }, city);
    trip = { ...flight(view, end), seconds: 3.2, began: performance.now() };
  }
  // The driver sets up each kind of draw the first time it sees it, a stall of a tenth of a second or more. Drawing a few views
  // along the way while the cover is still up moves those stalls out of the flight.
  const moment = momentAt(position);
  stage = 'first frames';
  await scene.arrive(trip ? settle(trip.at(1), city) : view, moment);
  scene.prime(street, { ...momentAt(STOPS.length - 1), from: moment.from, to: moment.to, blend: moment.blend });
  (trip ? [0, 0.4, 0.75, 1].map((t) => settle(trip.at(t), city)) : [view]).forEach((v) => ({ sunny: shadowed } = scene.draw(v, moment, 0)));
  scene.calibrate(trip ? settle(trip.at(0.75), city) : view, moment);
  if (trip) trip.began = performance.now();
  requestAnimationFrame(frame);
  loading.done();
  opened = true;
  warmedAt = performance.now();
  scene.prepare(STOPS.toReversed().map(({ relief }) => relief).filter(Boolean));
};

start().catch((error) => {
  console.error(error);
  loading.fail(strings[lang][error.message === 'no WebGL 2' ? 'failed' : 'broken'], `${error.message} · ${graphicsName()}`);
});
