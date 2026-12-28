import { SWAP, reachOf, swapped } from './landmarks.js';

// A street is shaped this far before it can be drawn, and freed only this far past that. The room between the two is
// what lets a visitor walk back and forth without shaping anything twice.
export const AHEAD = 150;
export const KEEP = 500;
const IDLE = 5000;
// So many failures with no street shaped in between, and it is the workers that fail, not a street.
const HOPELESS = 6;
// Where a visitor lands, this near the point looked at, a street goes ahead of all others; then those in front, then the rest.
export const LANDING = 25;
const FRONT = 0.5;
// Milliseconds of a frame after which no other street is begun on the card.
export const SHARE = 3;
// So many shaped and not yet on the card, and the workers wait: their meshes are tens of megabytes.
export const BACKLOG = 4;

// The point of the street's ways nearest to the focus, and how far it is.
const nearest = ({ one, ways }, { x, z }) => {
  let best = { away: Infinity };
  ways.forEach((way) => way.forEach(([ax, az], i) => {
    const [bx, bz] = way[i + 1] ?? [ax, az];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - one.x - ax) * dx + (z - one.z - az) * dz) / (dx * dx + dz * dz || 1)));
    const [px, pz] = [one.x + ax + t * dx, one.z + az + t * dz];
    const away = Math.hypot(px - x, pz - z);
    if (away < best.away) best = { x: px, z: pz, away };
  }));
  return best;
};

const start = () => new Worker(new URL('./landmark-worker.js', import.meta.url), { type: 'module' });

// Holds the meshes of the modeled streets only around the viewer. follow() is called each frame and hands at most one
// shaped street to add, which puts some of it on the GPU and returns false until all of it is there. A street that fails twice in its worker, or cannot be added, is left
// out, and the map's houses and road stand in its place: shaping it on the page would stall a city already open.
export const createStreets = (placed, { limit, workers = 2, make = start, add, drop, whole = () => true, now = () => performance.now() }) => {
  const streets = new Map(placed.map((one) => [one, { one, reach: reachOf(one), draw: one.within ?? Math.min(one.near ?? Infinity, swapped(one) ? SWAP.far : limit), ways: [one.path, ...(one.items ?? []).map((item) => item.path)].filter((way) => way?.length), state: 'gone', parts: null, failed: 0 }]));
  let pool = [];
  let failures = 0;
  let busyAt = 0;
  let last = { eyes: [], year: 0 };
  let waiting = [];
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
    held.worker.onmessage = ({ data: { parts, floors, lawns } }) => {
      Object.assign(held.street, { state: 'shaped', parts, floors, lawns });
      failures = 0;
      held.street = null;
      // The next goes at once: waiting for a frame between two would be most of the time a street takes to arrive.
      feed();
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

  const rank = (street, focus, [ex, , ez]) => {
    const point = nearest(street, focus);
    if (point.away <= LANDING) return [0, point.away];
    const [dx, dz] = [point.x - ex, point.z - ez];
    const front = focus.yaw !== undefined && (dx * Math.sin((focus.yaw * Math.PI) / 180) - dz * Math.cos((focus.yaw * Math.PI) / 180)) > FRONT * Math.hypot(dx, dz);
    return [front ? 1 : 2, point.away];
  };
  const ordered = (list, focus, eye) => list.map((street) => Object.assign(street, { rank: rank(street, focus, eye) })).sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1]);
  const feed = () => {
    while (waiting.length && failures < HOPELESS) {
      const [next] = waiting;
      if (next.state === 'gone') {
        if (next.rank[0] > 0 && [...streets.values()].filter((s) => s.state === 'shaped').length >= BACKLOG) return;
        if (!send(next)) return;
      }
      waiting.shift();
    }
  };

  // eyes is a list of [eye, clearance]: where the viewer is and, during a flight, where it will land. focus is the point looked
  // at there and the compass heading of the gaze, by which the streets are put in order.
  const follow = (eyes, year, focus = { x: eyes.at(-1)[0][0], z: eyes.at(-1)[0][2] }) => {
    last = { eyes, year };
    streets.forEach((street) => {
      if (street.state === 'gone' || street.state === 'shaping' || margin(street, eyes) <= KEEP) return;
      // One shaped may be half way up to the card.
      if (street.state === 'built' || street.state === 'shaped') drop(street.one);
      Object.assign(street, { state: 'gone', parts: null, floors: null, lawns: null });
    });
    const all = [...streets.values()];
    const eye = eyes.at(-1)[0];
    const until = now() + SHARE;
    for (const ready of ordered(all.filter((s) => s.state === 'shaped'), focus, eye)) {
      try {
        if (add(ready.one, ready.parts, ready.floors, ready.lawns) === false) break;
        Object.assign(ready, { state: 'built', parts: null, floors: null, lawns: null });
      } catch (error) {
        console.warn('A street could not join, its plain shape stays:', error.message);
        drop(ready.one);
        Object.assign(ready, { state: 'broken', parts: null });
      }
      if (now() >= until) break;
    }
    // Made anew each frame, so that what is no longer near leaves it.
    waiting = ordered(all.filter((s) => s.state === 'gone' && stands(s, year) && margin(s, eyes) <= AHEAD), focus, eye);
    feed();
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
