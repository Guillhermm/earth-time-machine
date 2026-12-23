import { readAddress, writeAddress } from '../address.js';
import { startAnalytics } from '../analytics.js';
import { startOffline } from '../offline.js';
import { createLoading } from '../loading.js';
import { approach } from '../city/timeline.js';
import { graphicsName, watchContext } from '../context.js';
import { createPins, uncrowd } from '../pins.js';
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
const address = readAddress(location.search);
startAnalytics();
startOffline();
let { lang } = address;
const loading = createLoading({ node: $('status'), words: strings[lang], share: 0.85 });
fetch('data/sizes.json').then((r) => (r.ok ? r.json() : {})).then(loading.expect, () => {});

const read = (path) => loading.read(path, `data/${path}`);
const json = (path) => read(path).then((b) => JSON.parse(new TextDecoder().decode(b)));
const image = (path, options) => read(path).then((b) => createImageBitmap(new Blob([b], { type: 'image/webp' }), options));

const start = async () => {
  const [bounds, tracks, continents, world, region, ice, wind] = await Promise.all([
    json('planet/region.json'), json('places.json'), json('planet/continents.json'), image('planet/world.webp'), image('planet/region.webp'), image('planet/ice.webp'),
    image('planet/wind.webp', { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
  ]);
  const canvas = $('scene');
  const planet = createPlanet(canvas, { world, region, ice, wind, bounds });
  if (!planet) throw new Error('no WebGL 2');
  watchContext(canvas, { lost: () => loading.fail(strings[lang].broken, `WebGL context lost · ${graphicsName()}`) });

  const aspect = () => canvas.clientWidth / canvas.clientHeight;
  const arrivedAt = STOPS.findIndex((s) => s.id === toPlanetStop(address.time));
  let position = arrivedAt < 0 ? STOPS.length - 1 : arrivedAt;
  let goal = position;
  loading.building(0.5);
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
  const home = () => { if (!leaving) { focus = null; following = true; fly(opening(), 1.4); mark(); } };
  const visit = (next, distance) => {
    if (leaving) return;
    focus = next;
    following = true;
    fly(settle({ ...gaze(momentAt(goal), distance), distance }, aspect()), 1.8);
    mark();
  };
  const visitCity = (id) => visit({ place: PLACES.find((p) => p.id === id), track: tracks[id] }, 2.2);
  const pickUp = (item) => {
    if (item.id === HOME) enter();
    else if (item.kind === 'spot') enter({ spot: item.id });
    else if (item.kind === 'place') visitCity(item.id);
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
  // localStorage itself throws where the browser blocks it. createPins then starts from the default.
  const stored = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
  const pins = createPins(PLACES.map((p) => p.id), stored);
  const cityPin = (place) => {
    const enters = place.id === HOME;
    const node = document.createElement(enters ? 'a' : 'button');
    node.className = enters ? 'pin' : 'pin flat';
    node.hidden = true;
    const name = document.createElement('b');
    node.append(name);
    if (enters) { const badge = document.createElement('em'); badge.textContent = '3D'; node.append(badge); } else node.type = 'button';
    node.addEventListener('click', (e) => {
      if (enters && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
      e.preventDefault();
      if (enters) enter(); else visitCity(place.id);
    });
    return { place, node, name, enters };
  };
  const marks = PLACES.map(cityPin).sort((a, b) => b.enters - a.enters);
  $('labels').prepend(...labels.map((l) => l.node), ...marks.map((m) => m.node));
  // Names are measured once per language and size of text, so that no frame has to ask for layout.
  const measure = () => {
    const pen = document.createElement('canvas').getContext('2d');
    const { fontFamily, fontSize } = getComputedStyle($('visit'));
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const width = (text, size, weight) => { pen.font = `${weight} ${size}px ${fontFamily}`; return pen.measureText(text).width; };
    const size = parseFloat(fontSize);
    marks.forEach((m) => { m.width = width(m.name.textContent, size, 700) + rem * (m.enters ? 4 : 1.5); });
    labels.forEach((l) => { l.width = width(l.node.textContent, 0.8125 * rem, 400); });
    visitWidth = Math.max(width($('visit').querySelector('b').textContent, size, 700), width($('visit').querySelector('small').textContent, 0.75 * rem, 400)) + rem * 1.5;
    line = rem * 1.4;
  };
  let visitWidth = 0;
  let line = 0;
  addEventListener('resize', () => measure());
  document.fonts.ready.then(() => measure());

  const shell = createShell({
    page: 'planet', lang, strings, pins,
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
    marks.filter((m) => m.enters).forEach((m) => { m.node.href = cityLink(); });
    const lost = focus?.place && !positionAt(focus.track, STOPS[index].age);
    const notice = lost ? strings[lang].unknown(focus.place.names[lang]) : '';
    if ($('notice').textContent !== notice) $('notice').textContent = notice;
    if (focus?.place) {
      $('visit').querySelector('b').textContent = focus.place.names[lang];
      $('visit').querySelector('small').textContent = strings[lang].flat;
      measure();
    }
  };

  const translate = () => {
    const t = strings[lang];
    document.title = t.headline;
    marks.forEach(({ place, node, name, enters }) => { name.textContent = place.names[lang]; node.setAttribute('aria-label', enters ? t.enter : `${place.names[lang]}. ${t.flat}`); });
    canvas.setAttribute('aria-label', t.title);
    labels.forEach(({ id, node }) => { node.textContent = t.continents[id]; });
    measure();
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
    if (distance < NEAREST && factor < 1 && here && !focus && degreesApart(here, view) < 2) enter();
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
    if (clicked && at && here && pins.has(HOME) && degreesApart(at, here) < 4) enter();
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
  // Pins lie over the globe, and the wheel has to work on them too.
  [canvas, $('labels')].forEach((layer) => layer.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.002), [e.clientX, e.clientY]); }, { passive: false }));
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
  let drawn = '';
  const frame = (now) => {
    const elapsed = now - last;
    last = now;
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
    // Following the pins gives a new view object every frame, so what it holds is compared.
    const seenFrom = `${position} ${Object.values(view).join(' ')}`;
    planet.watchSpeed(elapsed, trip !== null || seenFrom !== drawn);
    drawn = seenFrom;
    const veil = Math.min(1, Math.max(0, (0.2 - (view.distance - 1)) / 0.16)) * (leaving || trip ? 1 : 0);
    planet.draw(view, moment, { middle: middle(), impactAt: IMPACT, time: still.matches ? 0 : now / 1000, veil: veil * veil });

    const put = (node, point) => {
      const p = point && veil < 0.3 && project(view, point);
      node.hidden = !p;
      if (!p) return null;
      const [x, y] = toScreen(p);
      node.style.transform = `translate(${x}px, ${y}px)`;
      return { x, y };
    };
    const visited = put($('visit'), focus?.place ? positionAt(focus.track, moment.age) : null);
    const seen = marks.map((m) => ({ m, at: put(m.node, pins.has(m.place.id) && focus?.place !== m.place ? positionAt(tracks[m.place.id], moment.age) : null) })).filter(({ at }) => at);
    const lands = labels.map((l) => ({ l, at: put(l.node, view.distance > 1.6 && moment.age < OLDEST_MAP ? positionAt(continents[l.id], moment.age) : null) })).filter(({ at }) => at);
    const fits = uncrowd([
      ...(visited ? [{ ...visited, width: visitWidth, height: line * 1.6 }] : []),
      ...seen.map(({ m, at }) => ({ ...at, width: m.width, height: line })),
      ...lands.map(({ l, at }) => ({ x: at.x - l.width / 2, y: at.y, width: l.width, height: line })),
    ], canvas.clientWidth).slice(visited ? 1 : 0);
    seen.forEach(({ m }, i) => m.node.classList.toggle('dot', !fits[i]));
    lands.forEach(({ l }, i) => { l.node.hidden = !fits[seen.length + i]; });
    requestAnimationFrame(frame);
  };
  translate();
  if (address.from === 'city' && !still.matches) {
    const here = placeAt(momentAt(position).age);
    if (here) { view = { ...here, distance: ARRIVAL }; fly(opening(), 2.4); }
  }
  requestAnimationFrame(frame);
  loading.done();

  // The rest of the maps arrive in the background, the stops first.
  const ages = new Set([...STOPS.flatMap((s) => Object.values(mapsAround(s.age)).slice(0, 2)), ...Array.from({ length: OLDEST_MAP / MAP_STEP + 1 }, (_, i) => i * MAP_STEP)]);
  const queue = [...ages];
  const fetchNext = async () => { while (queue.length) await planet.load(queue.shift()).catch(console.error); };
  await Promise.all([fetchNext(), fetchNext(), fetchNext(), fetchNext()]);
};

start().catch((error) => {
  console.error(error);
  loading.fail(strings[lang][error.message === 'no WebGL 2' ? 'failed' : 'broken'], `${error.message} · ${graphicsName()}`);
});
