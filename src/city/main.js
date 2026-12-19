import { createScene } from './scene.js';
import { readAddress, writeAddress } from '../address.js';
import { STOPS, approach, momentAt } from './timeline.js';
import { LIMITS, eyeOf, flight, gaze, project, settle, toWorld } from './camera.js';
import { strings } from './strings.js';

const $ = (id) => document.getElementById(id);
const ROOT = 'data/city/caraguatatuba/';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const address = readAddress(location.search, navigator.language);
let { lang } = address;
$('status').textContent = strings[lang].loading;

const load = async (name) => {
  const reply = await fetch(ROOT + name);
  if (!reply.ok) throw new Error(`${name}: ${reply.status}`);
  return reply;
};
const bytes = (name) => load(name).then((r) => r.arrayBuffer());
const image = (name) => load(name).then((r) => r.blob()).then((b) => createImageBitmap(b));

const start = async () => {
  const [city, views, ground, growth, buildings, roads, today, before] = await Promise.all([
    load('city.json').then((r) => r.json()), load('views.json').then((r) => r.json()),
    bytes('ground.bin'), bytes('growth.bin'), bytes('buildings.bin'), bytes('roads.bin'), image('today.webp'), image('before.webp'),
  ]);
  const scene = createScene($('city'), {
    city, growth: new Uint8Array(growth), buildings: new Uint16Array(buildings), roads: new Uint16Array(roads), today, before,
    ground: Float32Array.from(new Int16Array(ground), (v) => v / 10),
  });
  if (!scene) throw new Error('no WebGL 2');

  const canvas = $('city');
  const spots = views.map((v) => ({ ...v, ...toWorld(city, v) }));
  let view = settle(spots[0], city);
  let place = 'all';
  let trip = null;
  const arrivedAt = STOPS.findIndex((s) => s.id === address.time);
  let position = arrivedAt < 0 ? STOPS.length - 1 : arrivedAt;
  let goal = position;
  let camera = null;
  const low = () => view.distance < 120;

  const fly = (to, id = null) => {
    place = id;
    const end = settle(to, city);
    if (still.matches) { view = end; trip = null; }
    else trip = { ...flight(view, end), began: performance.now() };
    mark();
  };
  const move = (change) => { trip = null; place = null; view = settle({ ...view, ...change }, city); mark(); };
  const travel = (to) => { goal = to; if (still.matches) position = to; mark(); };

  const buttons = (host, items, act) => host.replaceChildren(...items.map(([id, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = id;
    b.textContent = text;
    b.addEventListener('click', () => act(id));
    return b;
  }));
  const labels = spots.slice(1).map((s) => ({ spot: s, node: document.createElement('span') }));
  $('labels').replaceChildren(...labels.map((l) => l.node));

  const mark = () => {
    const t = strings[lang];
    const stop = STOPS[Math.round(goal)];
    const [, headline, text] = t.stops[stop.id];
    const show = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    show($('evidence'), `${t.stops[stop.id][0]} · ${t.evidence[stop.evidence]}`);
    show($('headline'), headline);
    show($('text'), text);
    show($('level'), low() ? t.above : t.below);
    [...$('places').children].forEach((b) => b.setAttribute('aria-current', b.dataset.id === place));
    [...$('stops').children].forEach((b) => b.setAttribute('aria-current', b.dataset.id === stop.id));
    $('slider').setAttribute('aria-valuetext', t.stops[stop.id][0]);
    $('planet-link').href = writeAddress('./', { time: stop.id, lang, from: 'city' });
  };

  const translate = () => {
    const t = strings[lang];
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
    document.title = `${t.title} · ${t.brand}`;
    [['brand', t.brand], ['title', t.title], ['planet-link', t.planet], ['journey', t.journey], ['language', t.other], ['help', t.help], ['credits', t.credits]].forEach(([id, text]) => { $(id).textContent = text; });
    $('places').setAttribute('aria-label', t.places);
    $('slider').setAttribute('aria-label', t.time);
    canvas.setAttribute('aria-label', t.title);
    buttons($('places'), spots.map((s) => [s.id, t.names[s.id]]), (id) => fly(spots.find((s) => s.id === id), id));
    buttons($('stops'), STOPS.map((s) => [s.id, t.stops[s.id][0]]), (id) => travel(STOPS.findIndex((s) => s.id === id)));
    labels.forEach(({ spot, node }) => { node.textContent = t.names[spot.id]; });
    mark();
  };

  $('language').addEventListener('click', () => { lang = lang === 'pt' ? 'en' : 'pt'; translate(); });
  $('slider').max = STOPS.length - 1;
  $('slider').addEventListener('input', (e) => { position = goal = Number(e.target.value); mark(); });
  $('slider').addEventListener('change', () => travel(Math.round(goal)));
  $('level').addEventListener('click', () => fly(low() ? { ...view, distance: 1400, pitch: 28 } : { ...view, distance: 14, pitch: -4 }));

  // Where a ray from the eye through a point of the screen meets the ground.
  const groundUnder = (px, py) => {
    const aspect = canvas.clientWidth / canvas.clientHeight;
    const sea = momentAt(position).sea;
    const eye = eyeOf(view, (x, z) => scene.heightAt(x, z, sea));
    const f = gaze(view);
    const a = (view.yaw * Math.PI) / 180;
    const r = [Math.cos(a), 0, Math.sin(a)];
    const u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]];
    const tall = Math.tan((48 * (aspect < 1 ? 1.25 : 1) * Math.PI) / 360);
    const [sx, sy] = [((px / canvas.clientWidth) * 2 - 1) * tall * aspect, (1 - (py / canvas.clientHeight) * 2) * tall];
    const d = f.map((v, i) => v + r[i] * sx + u[i] * sy);
    for (let s = 2; s < 40000; s *= 1.015) {
      const [x, y, z] = eye.map((v, i) => v + d[i] * s);
      if (y <= scene.heightAt(x, z, sea)) return { x, z };
    }
    return null;
  };

  const turnBy = (dx, dy) => move({ yaw: view.yaw + dx * 0.25, pitch: view.pitch + dy * 0.2 });
  const panBy = (dx, dy) => {
    const a = (view.yaw * Math.PI) / 180;
    const k = (Math.max(view.distance, 60) * 0.9) / canvas.clientHeight;
    const [side, ahead] = [-dx * k, dy * k * Math.min(3, 1 / Math.max(0.33, Math.sin((Math.max(view.pitch, 0) * Math.PI) / 180)))];
    move({ x: view.x + Math.cos(a) * side + Math.sin(a) * ahead, z: view.z + Math.sin(a) * side - Math.cos(a) * ahead });
  };

  const fingers = new Map();
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.shiftKey || e.ctrlKey }); });
  ['pointerup', 'pointercancel'].forEach((type) => canvas.addEventListener(type, (e) => fingers.delete(e.pointerId)));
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
      move({ distance: view.distance * pinch, yaw: view.yaw - twist, pitch: view.pitch + dy * 0.1 });
    } else if (was.turn || low()) turnBy(was.turn ? dx : -dx * 0.6, was.turn ? dy : -dy * 0.6);
    else panBy(dx, dy);
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); move({ distance: view.distance * Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0018) }); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => {
    const to = groundUnder(e.clientX, e.clientY);
    if (to) fly({ ...view, ...to, distance: low() ? view.distance : Math.max(400, view.distance * 0.4) });
  });
  const KEYS = { ArrowUp: [0, 60], ArrowDown: [0, -60], ArrowLeft: [60, 0], ArrowRight: [-60, 0], w: [0, 60], s: [0, -60], a: [60, 0], d: [-60, 0] };
  canvas.addEventListener('keydown', (e) => {
    if (KEYS[e.key]) panBy(...KEYS[e.key]);
    else if (e.key === 'q' || e.key === 'e') turnBy(e.key === 'q' ? -30 : 30, 0);
    else if (e.key === '+' || e.key === '-') move({ distance: view.distance * (e.key === '+' ? 0.8 : 1.25) });
    else return;
    e.preventDefault();
  });

  let last = performance.now();
  const frame = (now) => {
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (trip) {
      const t = (now - trip.began) / 1000 / trip.seconds;
      view = settle(trip.at(t), city);
      if (t >= 1) { trip = null; mark(); }
    }
    position = approach(position, goal, step);
    if (document.activeElement !== $('slider') || position !== goal) $('slider').value = position;
    const moment = momentAt(position);
    ({ camera } = scene.draw(view, moment, still.matches ? 0 : now / 1000));
    labels.forEach(({ spot, node }) => {
      const p = view.distance > 2500 && project(camera, [spot.x, scene.heightAt(spot.x, spot.z, moment.sea) + 60, spot.z]);
      const seen = p && Math.abs(p.y) < 1 && p.x > -1 && ((p.x + 1) / 2) * canvas.clientWidth < canvas.clientWidth - (canvas.clientWidth > 768 ? 240 : 0);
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
  requestAnimationFrame(frame);
  $('status').textContent = '';
  // Each invented ground takes a moment to shape, so they are made one at a time once the city is on screen.
  for (const { relief } of STOPS.toReversed()) {
    if (relief) {
      await new Promise((done) => setTimeout(done, 400));
      scene.prepare(relief);
    }
  }
};

start().catch((error) => {
  console.error(error);
  $('status').textContent = strings[lang].failed;
});
