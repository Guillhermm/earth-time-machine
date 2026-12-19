import * as journey from './journey.js';
import { ageBetween, clamp, mix, secondsInOneDay, smooth } from './scale.js';
import { positionAt } from './track.js';
import { describeAge, describePosition, describeSpeed } from './format.js';
import { loadLanguage, saveLanguage, strings } from './strings.js';
import { blend, createLandscape, withMoment } from './eras.js';
import { PLACES, choosePlace } from './places.js';
import { createRenderer, projectPoint } from './renderer.js';
import { drawSilhouettes } from './silhouettes.js';
import { createSound } from './sound.js';
import { createCore } from './core.js';
import { renderCard } from './card.js';

const $ = (selector) => document.querySelector(selector);
const TRAVEL_SECONDS = 5;
const READ_SECONDS = 11;
const OUR_SPECIES = 0.3;
const CHICXULUB = { lon: -71.08, lat: 25.39 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const readJson = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
};

const toast = (() => {
  let timer = 0;
  return (text) => {
    $('#toast').textContent = text;
    $('#toast').classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => $('#toast').classList.remove('on'), 3200);
  };
})();

const start = async () => {
  let lang = loadLanguage();
  let t = strings[lang];
  const fail = (error) => { console.error(error); toast(t.failed); };

  const renderer = createRenderer($('#scene'), fail);
  if (!renderer) {
    $('#card').append(Object.assign(document.createElement('p'), { textContent: t.unsupported }));
    $('#core').hidden = true;
    return;
  }
  const folder = `data/places/${choosePlace(location.search)}`;
  const [place, track, eras, ...texts] = await Promise.all(
    ['place', 'track', 'landscape', ...Object.keys(strings)].map((name) => readJson(`${folder}/${name}.json`)),
  );
  const copies = Object.fromEntries(Object.keys(strings).map((key, i) => [key, texts[i]]));
  const stopById = (id) => place.stops.find((stop) => stop.id === id);
  const notches = place.destinations.map((id) => stopById(id).age);
  const sceneAt = createLandscape(eras);
  const brush = $('#silhouettes').getContext('2d');
  const sound = createSound();

  let state = journey.HOME;
  let live = {};
  let soundOn = false;
  let orbit = 0;
  let peeking = false;
  let rush = 0;
  let pulledAt = 0;
  let leg = null;
  let stop = null;
  let reading = 0;
  let waiting = false;
  let onTimeUp = null;
  let hovering = false;
  const moment = { index: null, from: 0, to: 0, progress: 1 };

  const setMoment = (index) => {
    Object.assign(moment, { from: moment.to, to: index ?? 0, progress: 0, index });
    reading = 0;
    waiting = false;
  };

  const go = (next) => {
    const changed = next.phase !== state.phase;
    state = next;
    if (changed) show();
  };

  const beginLeg = () => {
    const target = journey.nextStop(state.age, place.stops);
    leg = { from: state.age, to: target?.age ?? 0, target, progress: 0 };
  };

  const setOff = () => {
    peeking = false;
    setMoment(null);
    beginLeg();
    go(journey.depart(state));
  };

  const land = () => go(journey.land(state));

  const skipHome = () => { if (leg.target) leg = { from: state.age, to: 0, target: null, progress: 0 }; };

  // Buttons for a card that moves on by itself unless the visitor asks it to wait.
  const timed = (run, primary = true) => {
    if (calm.matches) return [{ label: t.next, primary, run }];
    onTimeUp = run;
    const hold = () => { waiting = !waiting; show(); };
    return [{ label: t.next, primary, drains: true, run }, { label: t.hold, pressed: waiting, run: hold }];
  };

  const witness = () => ({ label: t.witness, primary: true, run: () => { setMoment(0); show(); } });

  const momentContent = ({ moments }) => {
    const [title, text, level] = moments[moment.index];
    const last = moment.index === moments.length - 1;
    const onward = () => { setMoment(moment.index + 1); show(); };
    return { title, text, level, actions: last ? [{ label: t.depart, primary: true, run: setOff }] : timed(onward) };
  };

  const contentFor = {
    home: () => ({ title: t.homeTitle, text: t.homeText }),
    pulling: () => ({ title: '', text: t.releasing }),
    orbit: () => {
      const known = positionAt(track, state.age);
      return {
        title: known ? t.orbitHere.replace('{place}', place.name) : t.orbitUnknown,
        text: known ? t.orbitTextKnown : t.orbitTextUnknown,
        level: known ? 'model' : 'hypothesis',
        actions: [{ label: t.land, primary: true, run: land }],
      };
    },
    landed: () => {
      const copy = copies[lang][stop.id];
      if (moment.index !== null) return momentContent(copy);
      return { ...copy, actions: [...(copy.moments ? [witness()] : []), { label: t.depart, primary: !copy.moments, run: setOff }] };
    },
    returning: () => ({ speed: true, actions: [{ label: t.skip, run: skipHome }] }),
    paused: () => {
      const copy = copies[lang][stop.id];
      if (moment.index !== null) return momentContent(copy);
      const { title, text, how } = copy;
      return { title, text, how, level: stop.evidence, actions: [...(copy.moments ? [witness()] : []), ...timed(setOff, !copy.moments)] };
    },
    back: () => {
      const seconds = secondsInOneDay(OUR_SPECIES, state.start);
      const figure = (n, digits = 0) => n.toLocaleString(lang, { maximumFractionDigits: digits });
      const first = seconds < 90 ? t.humans.seconds.replace('{n}', figure(seconds)) : t.humans.minutes.replace('{n}', figure(seconds / 60));
      const span = state.start >= 1000 ? t.spanBillion.replace('{n}', figure(state.start / 1000, 1)) : t.spanMillion.replace('{n}', figure(state.start));
      return { title: t.backTitle, text: t.backText.replace('{first}', first).replace('{span}', span), actions: [{ label: t.again, primary: true, run: () => go(journey.reset(state)) }], credits: t.credits };
    },
  };

  const core = createCore({
    notches,
    stops: place.stops,
    destinationOf: (age) => place.stops.find((s) => s.age === age).id,
    onPull: (age) => { pulledAt = performance.now(); go(journey.pull(state, age)); },
    onRelease: (destination) => {
      stop = destination ? place.stops.find((s) => s.age === destination) : null;
      go(journey.release(state, destination));
    },
    onRefuse: () => toast(t.leverLocked),
  });

  const updateFigures = () => {
    const { figure, unit } = describeAge(state.age, t, lang);
    if (live.figure.textContent !== figure) live.figure.textContent = figure;
    if (live.unit.textContent !== unit) live.unit.textContent = unit;
    core.showAge(state.age, `${figure} ${unit}`);
  };

  const show = () => {
    document.body.dataset.phase = state.phase;
    core.setMode(journey.canPull(state) ? 'lever' : 'true');
    $('#scale-note').textContent = journey.canPull(state) ? t.notToScale : t.toScale;
    onTimeUp = null;
    live = renderCard($('#card'), contentFor[state.phase](), t);
    updateFigures();
  };

  const applyLanguage = () => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
    document.title = `${t.title}: ${place.name}`;
    $('#wordmark').textContent = t.title;
    $('#place').textContent = place.name;
    $('#language').textContent = lang === 'pt' ? 'English' : 'Português';
    $('#language').lang = lang === 'pt' ? 'en' : 'pt-BR';
    $('#sound').textContent = soundOn ? t.soundOn : t.soundOff;
    $('#sound').setAttribute('aria-label', t.sound);
    $('#places').setAttribute('aria-label', t.places);
    $('#city-link').textContent = t.city;
    core.setStrings(t);
    show();
  };

  $('#language').addEventListener('click', () => {
    lang = lang === 'pt' ? 'en' : 'pt';
    t = strings[lang];
    saveLanguage(lang);
    applyLanguage();
  });
  $('#sound').addEventListener('click', async () => {
    soundOn = !soundOn;
    $('#sound').setAttribute('aria-pressed', soundOn);
    $('#sound').textContent = soundOn ? t.soundOn : t.soundOff;
    await sound.toggle(soundOn);
  });
  $('#porthole').addEventListener('click', () => { peeking = !peeking; });
  // The second half of a double click would land on the card that just replaced this one.
  $('#card').addEventListener('click', (event) => {
    if (event.detail < 2) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
  $('#card').addEventListener('pointerenter', (event) => { hovering = event.pointerType === 'mouse'; });
  $('#card').addEventListener('pointerleave', () => { hovering = false; });
  addEventListener('keydown', (event) => { if (event.key === 'Escape') peeking = false; });

  const travel = (dt) => {
    if (state.phase === 'returning') {
      leg.progress = Math.min(1, leg.progress + dt / (calm.matches ? 1 : TRAVEL_SECONDS));
      const before = state.age;
      const age = ageBetween(leg.from, leg.to, leg.progress);
      state = journey.advance(state, leg.progress >= 1 ? leg.to : age);
      if (live.speed && dt > 0) live.speed.textContent = describeSpeed(Math.max(0, before - state.age) / dt, t, lang);
      if (leg.progress >= 1) {
        stop = leg.target;
        reading = 0;
        waiting = false;
        go(stop ? journey.pause(state) : journey.arriveHome(state));
      }
    } else if (onTimeUp) {
      if (!waiting && !hovering && !peeking && !$('#card details')?.open) reading += dt / READ_SECONDS;
      if (live.drain) live.drain.style.transform = `scaleX(${1 - clamp(reading)})`;
      if (reading >= 1) onTimeUp();
    }
  };

  const nearestDestination = () => {
    const position = Number($('#knob').getAttribute('aria-valuenow')) / 100;
    const i = Math.round(position * notches.length);
    return i ? t.destinations[place.destinations[i - 1]] : t.today;
  };

  let last = performance.now();
  let clock = 0;
  const frame = (now) => {
    const elapsed = now - last;
    const dt = Math.min(0.1, elapsed / 1000);
    last = now;
    clock += calm.matches ? 0 : dt;
    renderer.watchSpeed(elapsed);
    renderer.resize();

    travel(dt);
    moment.progress = Math.min(1, moment.progress + dt / 2.2);
    const base = sceneAt(state.age);
    const scene = blend(withMoment(base, moment.from), withMoment(base, moment.to), smooth(moment.progress));

    const pulling = state.phase === 'pulling';
    const wanted = calm.matches ? 0 : pulling ? (now - pulledAt < 160 ? 1 : 0.25) : state.phase === 'returning' ? Math.min(1, Math.sin(Math.PI * leg.progress) * 2.2) : 0;
    rush = mix(rush, wanted, 1 - Math.exp(-dt * 7));
    const aloft = state.phase === 'orbit' || peeking ? 1 : 0;
    orbit = calm.matches ? aloft : clamp(orbit + Math.sign(aloft - orbit) * Math.min(Math.abs(aloft - orbit), dt / 1.5));
    const space = smooth(orbit);

    const [width, height] = [innerWidth, innerHeight];
    const portrait = width < height;
    const horizon = portrait ? 0.08 : -0.04;
    const coreWidth = $('#core').offsetWidth;
    const small = { x: width - coreWidth - (portrait ? 52 : 92), y: portrait ? 60 : 84, radius: portrait ? 36 : 56 };
    const short = !portrait && height < 544;
    const big = short
      ? { x: width * 0.74, y: height * 0.5, radius: Math.min(height * 0.37, width * 0.17) }
      : portrait
      ? { x: (width - coreWidth) / 2, y: height * 0.34, radius: Math.min(width - coreWidth, height * 0.5) * 0.44 }
      : { x: width * 0.6, y: height * 0.5, radius: Math.min(height * 0.42, width * 0.26) };
    const disc = Object.fromEntries(Object.keys(small).map((key) => [key, mix(small[key], big[key], space)]));

    const here = positionAt(track, state.age);
    const view = here ? { lon: here.lon - 14, lat: here.lat * 0.7 } : { lon: clock * 4, lat: 8 };
    if (space < 1) renderer.drawLandscape(portrait ? { ...scene, relief: scene.relief * 0.72, sun: [0.05, scene.sun[1], scene.sun[2] * 0.75] } : scene, { time: clock, rush, horizon });
    const inPast = state.phase !== 'home' && state.phase !== 'back';
    if (inPast || space > 0) {
      renderer.drawGlobe(scene, { time: clock, age: state.age, view, ...disc, space, glow: stop?.id === 'chicxulub' && moment.index !== null ? 1 : 0, impact: CHICXULUB });
    }

    const ratio = Math.min(devicePixelRatio || 1, 2);
    const paper = brush.canvas;
    if (paper.width !== Math.round(width * ratio) || paper.height !== Math.round(height * ratio)) {
      Object.assign(paper, { width: Math.round(width * ratio), height: Math.round(height * ratio) });
    }
    paper.style.opacity = 1 - clamp(space * 3);
    brush.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawSilhouettes(brush, scene, { width, height, horizon, time: clock, rush });

    const porthole = $('#porthole');
    porthole.hidden = !['landed', 'returning', 'paused'].includes(state.phase);
    porthole.setAttribute('aria-label', peeking ? t.ground : t.globe);
    porthole.title = peeking ? t.ground : t.globe;
    Object.assign(porthole.style, { left: `${disc.x - disc.radius}px`, top: `${disc.y - disc.radius}px`, width: `${disc.radius * 2}px`, height: `${disc.radius * 2}px` });

    const spot = here && inPast ? projectPoint(view, here) : null;
    const marker = $('#marker');
    marker.hidden = !spot;
    if (spot) {
      marker.style.transform = `translate(${disc.x + spot.x * disc.radius}px, ${disc.y - spot.y * disc.radius}px)`;
      marker.classList.toggle('small', space < 0.8);
      marker.firstElementChild.textContent = describePosition(here);
    }

    updateFigures();
    if (pulling && live.title) {
      const name = nearestDestination();
      if (live.title.textContent !== name) live.title.textContent = name;
    }
    sound.update(scene, { time: clock, rush, space });
    requestAnimationFrame(frame);
  };

  $('#places').append(...PLACES.filter(({ id }) => id !== place.id).map(({ id, name }) =>
    Object.assign(document.createElement('a'), { href: `?place=${id}`, textContent: name })),
    Object.assign(document.createElement('a'), { id: 'city-link', href: 'city.html' }));
  applyLanguage();
  renderer.loadAges([0, ...notches.flatMap((age) => [Math.min(age, 540), Math.min(age + 5, 540)])])
    .then(renderer.loadAll)
    .catch(fail);
  requestAnimationFrame(frame);
};

start().catch((error) => {
  console.error(error);
  toast(strings[loadLanguage()].failed);
});
