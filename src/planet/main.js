import { readAddress, writeAddress } from '../address.js';
import { approach } from '../city/timeline.js';
import { PLACES } from '../places.js';
import { createShell } from '../shell.js';
import { positionAt } from '../track.js';
import { FOCAL, NEAREST, degreesApart, flight, homeDistance, pick, project, settle } from './camera.js';
import { MAP_STEP, OLDEST_MAP, createPlanet, mapsAround } from './scene.js';
import { strings } from './strings.js';
import { STOPS, momentAt, toCityStop, toPlanetStop } from './timeline.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const IMPACT = { lon: -71.08, lat: 25.39 };
const ARRIVAL = 1.035;
const HOME = 'caraguatatuba';
const address = readAddress(location.search, navigator.language);
let { lang } = address;
$('status').textContent = strings[lang].loading;

const load = async (path) => {
  const reply = await fetch(`data/${path}`);
  if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
  return reply;
};
const json = (path) => load(path).then((r) => r.json());
const image = (path) => load(path).then((r) => r.blob()).then((b) => createImageBitmap(b));

const start = async () => {
  const [bounds, tracks, continents, world, region, ice] = await Promise.all([
    json('planet/region.json'), json('places.json'), json('planet/continents.json'), image('planet/world.webp'), image('planet/region.webp'), image('planet/ice.webp'),
  ]);
  const canvas = $('scene');
  const planet = createPlanet(canvas, { world, region, ice, bounds });
  if (!planet) throw new Error('no WebGL 2');

  const aspect = () => canvas.clientWidth / canvas.clientHeight;
  const arrivedAt = STOPS.findIndex((s) => s.id === toPlanetStop(address.time));
  let position = arrivedAt < 0 ? STOPS.length - 1 : arrivedAt;
  let goal = position;
  await Promise.all(Object.values(mapsAround(momentAt(position).age)).slice(0, 2).map(planet.load));

  const placeAt = (age) => positionAt(tracks[HOME], age);
  // What the globe keeps in front: the home city, or the place or continent the visitor searched for.
  const visiting = PLACES.find((p) => p.id === address.place && p.id !== HOME);
  let focus = visiting ? { place: visiting, track: tracks[visiting.id] } : Object.hasOwn(continents, address.continent ?? '') ? { track: continents[address.continent] } : null;
  // Before the oldest map nobody knows where the place was, so the view stays where the maps end.
  // From afar it takes in more of the globe, and up close it settles on the place.
  const gaze = (moment, distance) => {
    if (focus) return positionAt(focus.track, moment.age) ?? { lon: view.lon, lat: view.lat };
    const here = placeAt(Math.min(moment.age, OLDEST_MAP));
    const far = Math.min(1, (distance - 1) / (homeDistance(aspect()) - 1));
    return { lon: here.lon + moment.eastward * far, lat: here.lat * (1 - 0.5 * far) + moment.northward * far };
  };
  const opening = () => {
    const distance = homeDistance(aspect());
    return settle({ ...gaze(momentAt(position), distance), distance }, aspect());
  };
  let view = { lon: 0, lat: 0, distance: homeDistance(aspect()) };
  view = opening();
  let trip = null;
  let leaving = null;
  // Until the visitor turns the globe, it keeps the place in front while the continents move.
  let following = true;

  const fly = (to, seconds, then) => {
    if (still.matches) { view = to; trip = null; then?.(); } else trip = { at: flight(view, to), began: performance.now(), seconds, then };
  };
  const move = (change) => {
    if (leaving) return;
    trip = null;
    view = settle({ ...view, ...change }, aspect());
  };
  const travel = (to) => { if (leaving) return; goal = to; if (still.matches) position = to; mark(); };

  const cityLink = (extra) => writeAddress('city.html', { time: toCityStop(STOPS[Math.round(goal)].id), lang, from: 'planet', ...extra });
  const enter = (extra) => {
    if (leaving) return;
    leaving = cityLink(extra);
    position = goal = Math.round(goal);
    const here = placeAt(momentAt(position).age) ?? view;
    fly({ lon: here.lon, lat: here.lat, distance: ARRIVAL }, 2.6, () => { location.href = leaving; });
  };
  $('here').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    enter();
  });
  const home = () => { if (!leaving) { focus = null; following = true; fly(opening(), 1.4); mark(); } };
  const visit = (next, distance) => {
    if (leaving) return;
    focus = next;
    following = true;
    fly(settle({ ...gaze(momentAt(goal), distance), distance }, aspect()), 1.8);
    mark();
  };
  const pickUp = (item) => {
    if (item.id === HOME) enter();
    else if (item.kind === 'spot') enter({ spot: item.id });
    else if (item.kind === 'place') visit({ place: PLACES.find((p) => p.id === item.id), track: tracks[item.id] }, 2.2);
    else if (item.kind === 'continent') visit({ track: continents[item.id] }, 2.6);
    else if (item.on === 'city') enter({ time: item.id });
    else {
      travel(STOPS.findIndex((s) => s.id === item.id));
      focus = null;
      following = true;
      fly(settle({ ...gaze(momentAt(goal), homeDistance(aspect())), distance: homeDistance(aspect()) }, aspect()), 1.6);
      mark();
    }
  };
  // Coming back with the browser button shows this page as it was left, down by the ground.
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = null; trip = null; view = { ...view, distance: ARRIVAL }; fly(opening(), 2.2); } });

  const labels = Object.keys(continents).map((id) => ({ id, node: document.createElement('span') }));
  $('labels').prepend(...labels.map((l) => l.node));

  const shell = createShell({
    page: 'planet', lang, strings,
    stops: STOPS.map((s) => ({ id: s.id, evidence: s.evidence, years: s.age * 1e6 })),
    on: {
      time: travel,
      scrub: (to) => { if (!leaving) { position = goal = to; mark(); } },
      pick: pickUp,
      home,
      language: (next) => { lang = next; translate(); },
    },
  });

  const mark = () => {
    const index = Math.round(goal);
    shell.show(index);
    $('here').href = cityLink();
    const lost = focus?.place && !positionAt(focus.track, STOPS[index].age);
    const notice = lost ? strings[lang].unknown(focus.place.names[lang]) : '';
    if ($('notice').textContent !== notice) $('notice').textContent = notice;
    if (focus?.place) {
      $('visit').querySelector('b').textContent = focus.place.names[lang];
      $('visit').querySelector('small').textContent = strings[lang].flat;
    }
  };

  const translate = () => {
    const t = strings[lang];
    document.title = t.brand;
    $('here').setAttribute('aria-label', t.enter);
    canvas.setAttribute('aria-label', t.title);
    labels.forEach(({ id, node }) => { node.textContent = t.continents[id]; });
    mark();
  };

  // The globe sits in the middle of what search and timeline leave free, and slides to the center of the screen as the eye gets close.
  const middle = () => {
    const [top, bottom] = shell.free();
    return Math.min(0.5, 1 - (top + bottom) / canvas.clientHeight) * Math.min(1, Math.max(0, (view.distance - 1.1) / 1.2));
  };
  const toScreen = ({ x, y }) => [canvas.clientWidth / 2 + (x * canvas.clientHeight) / 2, canvas.clientHeight / 2 - ((y + middle()) * canvas.clientHeight) / 2];
  const under = (px, py) => pick(view, { x: (px - canvas.clientWidth / 2) / (canvas.clientHeight / 2), y: (canvas.clientHeight / 2 - py) / (canvas.clientHeight / 2) - middle() });

  const turnBy = (dx, dy) => {
    following = false;
    const degrees = (((view.distance - 1) / FOCAL / (canvas.clientHeight / 2)) * 180) / Math.PI;
    move({ lon: view.lon - (dx * degrees) / Math.max(0.3, Math.cos((view.lat * Math.PI) / 180)), lat: view.lat + dy * degrees });
  };
  const zoomBy = (factor, point) => {
    const here = placeAt(momentAt(position).age);
    const distance = 1 + (view.distance - 1) * factor;
    if (distance < NEAREST && factor < 1 && here && degreesApart(here, view) < 2) enter();
    else {
      const held = !following && point && under(...point);
      move({ distance });
      const now = held && under(...point);
      if (now) move({ lon: view.lon + held.lon - now.lon, lat: view.lat + held.lat - now.lat });
    }
  };

  const fingers = new Map();
  let drift = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); if (!fingers.size) drift = 0; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  canvas.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
  canvas.addEventListener('pointerup', (e) => {
    const clicked = fingers.size === 1 && drift < 6;
    fingers.delete(e.pointerId);
    const [at, here] = [under(e.clientX, e.clientY), placeAt(momentAt(position).age)];
    if (clicked && at && here && degreesApart(at, here) < 4) enter();
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drift += Math.hypot(dx, dy);
    if (other) {
      drift = 99;
      zoomBy(Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(e.clientX - other.x, e.clientY - other.y)));
    } else if (drift > 5) turnBy(dx, dy);
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.002), [e.clientX, e.clientY]); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => {
    const at = under(e.clientX, e.clientY);
    if (at && !leaving) { following = false; fly(settle({ ...at, distance: 1 + (view.distance - 1) * 0.45 }, aspect()), 1); }
  });
  const KEYS = { ArrowUp: [0, 60], ArrowDown: [0, -60], ArrowLeft: [60, 0], ArrowRight: [-60, 0] };
  canvas.addEventListener('keydown', (e) => {
    if (KEYS[e.key]) turnBy(...KEYS[e.key]);
    else if (e.key === '+' || e.key === '-') zoomBy(e.key === '+' ? 0.8 : 1.25);
    else return;
    e.preventDefault();
  });

  let last = performance.now();
  const frame = (now) => {
    const elapsed = now - last;
    last = now;
    planet.watchSpeed(elapsed);
    position = approach(position, goal, Math.min(0.1, elapsed / 1000));
    shell.follow(position);
    const moment = momentAt(position);
    const here = placeAt(moment.age);
    if (trip) {
      const t = (now - trip.began) / 1000 / trip.seconds;
      view = trip.at(t);
      if (t >= 1) { const { then } = trip; trip = null; then?.(); }
    } else if (following) {
      view = settle({ ...view, ...gaze(moment, view.distance) }, aspect());
    }
    const veil = Math.min(1, Math.max(0, (0.2 - (view.distance - 1)) / 0.16)) * (leaving || trip ? 1 : 0);
    planet.draw(view, moment, { middle: middle(), impactAt: IMPACT, time: still.matches ? 0 : now / 1000, veil: veil * veil });

    const put = (node, point) => {
      const p = point && veil < 0.3 && project(view, point);
      node.hidden = !p;
      if (p) { const [x, y] = toScreen(p); node.style.transform = `translate(${x}px, ${y}px)`; }
    };
    put($('here'), here);
    put($('visit'), focus?.place ? positionAt(focus.track, moment.age) : null);
    labels.forEach(({ id, node }) => put(node, view.distance > 1.6 && moment.age < OLDEST_MAP ? positionAt(continents[id], moment.age) : null));
    requestAnimationFrame(frame);
  };
  translate();
  if (address.from === 'city' && !still.matches) {
    const here = placeAt(momentAt(position).age);
    if (here) { view = { ...here, distance: ARRIVAL }; fly(opening(), 2.4); }
  }
  requestAnimationFrame(frame);
  $('status').textContent = '';

  // The rest of the maps arrive in the background, the stops first.
  const ages = new Set([...STOPS.flatMap((s) => Object.values(mapsAround(s.age)).slice(0, 2)), ...Array.from({ length: OLDEST_MAP / MAP_STEP + 1 }, (_, i) => i * MAP_STEP)]);
  const queue = [...ages];
  const fetchNext = async () => { while (queue.length) await planet.load(queue.shift()).catch(console.error); };
  await Promise.all([fetchNext(), fetchNext(), fetchNext(), fetchNext()]);
};

start().catch((error) => {
  console.error(error);
  $('status').textContent = strings[lang][error.message === 'no WebGL 2' ? 'failed' : 'broken'];
});
