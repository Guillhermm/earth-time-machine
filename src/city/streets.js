import { SWAP, reachOf, swapped } from './landmarks.js';

// A street is shaped this far before it can be drawn, and freed only this far past that. The room between the two is
// what lets a visitor walk back and forth without shaping anything twice.
export const AHEAD = 150;
export const KEEP = 500;
const IDLE = 5000;
// So many failures with no street shaped in between, and it is the workers that fail, not a street.
const HOPELESS = 6;

const start = () => new Worker(new URL('./landmark-worker.js', import.meta.url), { type: 'module' });

// Holds the meshes of the modeled streets only around the viewer. follow() is called each frame and hands at most one
// shaped street to add, which puts some of it on the GPU and returns false until all of it is there. A street that fails twice in its worker, or cannot be added, is left
// out, and the map's houses and road stand in its place: shaping it on the page would stall a city already open.
export const createStreets = (placed, { limit, workers = 2, make = start, add, drop, whole = () => true, now = () => performance.now() }) => {
  const streets = new Map(placed.map((one) => [one, { one, reach: reachOf(one), draw: Math.min(one.near ?? Infinity, swapped(one) ? SWAP.far : limit), state: 'gone', parts: null, failed: 0 }]));
  let pool = [];
  let failures = 0;
  let busyAt = 0;
  let last = { eyes: [], year: 0 };
  const listeners = [];
  const there = new Set();
  // The one place that says a street has arrived, wholly in view, or has gone.
  const announce = () => streets.forEach(({ one, state }) => {
    const is = state === 'built' && whole(one);
    if (is === there.has(one)) return;
    there[is ? 'add' : 'delete'](one);
    listeners.forEach((told) => told(one, is));
  });

  const gap = ({ one, reach }, [[x, , z], clearance]) => Math.hypot(one.x - x, one.z - z, clearance) - reach;
  const stands = ({ one }, year) => year >= one.from && year < one.to;
  const margin = (street, eyes) => Math.min(...eyes.map((eye) => gap(street, eye))) - street.draw;

  const stop = (held) => {
    held.worker.terminate();
    pool = pool.filter((other) => other !== held);
    if (held.street) held.street.state = 'gone';
  };
  const failed = (held, error) => {
    console.warn('Street worker failed:', error.message);
    failures += 1;
    const { street } = held;
    stop(held);
    if (street && ++street.failed > 1) street.state = 'broken';
    if (failures >= HOPELESS) [...pool].forEach(stop);
  };
  const hire = () => {
    const held = { worker: make(), street: null };
    held.worker.onmessage = ({ data: { parts, floors } }) => {
      Object.assign(held.street, { state: 'shaped', parts, floors });
      failures = 0;
      held.street = null;
    };
    held.worker.onerror = (error) => failed(held, error);
    pool.push(held);
    return held;
  };
  const send = (street) => {
    try {
      const held = pool.find((other) => !other.street) ?? (pool.length < workers ? hire() : null);
      if (!held) return false;
      held.street = street;
      street.state = 'shaping';
      held.worker.postMessage({ placed: [street.one], at: [0] });
      return true;
    } catch (error) {
      console.warn('Street worker could not start:', error.message);
      failures = HOPELESS;
      return false;
    }
  };

  // eyes is a list of [eye, clearance]: where the viewer is and, during a flight, where it will land, which comes first.
  const follow = (eyes, year) => {
    last = { eyes, year };
    streets.forEach((street) => {
      if (street.state === 'gone' || street.state === 'shaping' || margin(street, eyes) <= KEEP) return;
      // One shaped may be half way up to the card.
      if (street.state === 'built' || street.state === 'shaped') drop(street.one);
      Object.assign(street, { state: 'gone', parts: null, floors: null });
    });
    const all = [...streets.values()];
    const ready = all.filter((s) => s.state === 'shaped').sort((a, b) => margin(a, eyes) - margin(b, eyes))[0];
    if (ready) {
      try {
        if (add(ready.one, ready.parts, ready.floors) !== false) Object.assign(ready, { state: 'built', parts: null, floors: null });
      } catch (error) {
        console.warn('A street could not join, its plain shape stays:', error.message);
        drop(ready.one);
        Object.assign(ready, { state: 'broken', parts: null });
      }
    }
    const there = eyes.at(-1);
    const queue = all.filter((s) => s.state === 'gone' && stands(s, year) && margin(s, eyes) <= AHEAD)
      .sort((a, b) => gap(a, there) - gap(b, there));
    if (failures < HOPELESS) queue.every(send);
    if (all.some((s) => s.state === 'shaping')) busyAt = now();
    else if (pool.length && now() - busyAt > IDLE) [...pool].forEach(stop);
    announce();
  };

  // Streets within their drawing distance, by more, that are still on the way.
  const wanted = (more) => [...streets.values()].filter((s) => s.state === 'shaping' || s.state === 'shaped'
    || (s.state === 'gone' && failures < HOPELESS && stands(s, last.year) && last.eyes.length > 0 && margin(s, last.eyes) <= more)).length;
  return {
    follow,
    // told(one, there) is called as each street arrives (there true) or goes (false).
    listen: (told) => listeners.push(told),
    built: (one) => streets.get(one)?.state === 'built',
    // Those the last view followed would draw and does not have yet.
    pending: () => [...streets.values()].filter((s) => (s.state === 'gone' ? failures < HOPELESS : s.state === 'shaping' || s.state === 'shaped') && stands(s, last.year) && margin(s, last.eyes) <= 0).length,
    idle: () => wanted(AHEAD) === 0,
  };
};
