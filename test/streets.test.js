import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeLandmarks } from '../src/city/landmarks.js';
import { toWorld } from '../src/city/camera.js';
import { AHEAD, BACKLOG, KEEP, SHARE, createStreets } from '../src/city/streets.js';

const LIMIT = 1000;
const street = (x, more = {}) => ({ model: 'street', x, z: 0, from: -Infinity, to: Infinity, path: [[-10, 0], [10, 0]], items: [], ...more });
// The viewer at x, at ground level.
const at = (x) => [[x, 0, 0], 0];
// The distance from the middle of a street at which its margin is m.
const away = (m, limit = LIMIT) => limit + 10 + m;

const setup = (placed, more = {}) => {
  const made = [], added = [], dropped = [];
  let time = 0;
  const make = () => {
    const worker = { sent: [], stopped: false, postMessage: (data) => worker.sent.push(data), terminate: () => { worker.stopped = true; } };
    worker.answer = () => worker.onmessage({ data: { i: 0, parts: `${worker.sent.at(-1).placed[0].x} shaped` } });
    made.push(worker);
    return worker;
  };
  const streets = createStreets(placed, { limit: LIMIT, make, add: (one, parts) => added.push(parts), drop: (one) => dropped.push(one.x), now: () => time, ...more });
  const see = (x, year = 2026) => streets.follow([at(x)], year);
  const sent = () => made.flatMap((w) => w.sent.map((s) => s.placed[0].x));
  return { streets, made, added, dropped, see, sent, wait: (ms) => { time += ms; } };
};

test('a street is shaped only once the viewer is near enough, before it can be drawn', () => {
  const one = street(0);
  const { streets, made, added, see } = setup([one]);
  see(away(AHEAD + 1));
  assert.equal(made.length, 0);
  see(away(AHEAD - 1));
  assert.deepEqual(made[0].sent, [{ placed: [one], at: [0] }]);
  assert.equal(streets.pending(), 0);
  made[0].answer();
  assert.equal(streets.built(one), false);
  see(away(AHEAD - 1));
  assert.deepEqual(added, ['0 shaped']);
  assert.ok(streets.built(one));
});

test('a street is freed only well past where it was shaped, and shaped again on the way back', () => {
  const one = street(0);
  const { made, dropped, see, streets } = setup([one]);
  see(away(0));
  made[0].answer();
  see(away(0));
  [KEEP - 1, AHEAD + 1, KEEP - 1, 0].forEach((m) => see(away(m)));
  assert.deepEqual([dropped, made[0].sent.length], [[], 1]);
  see(away(KEEP + 1));
  assert.deepEqual(dropped, [0]);
  assert.equal(streets.built(one), false);
  see(away(0));
  assert.equal(made.flatMap((w) => w.sent).length, 2);
});

test('each worker shapes one street at a time, nearest first, and takes the next as soon as it answers', () => {
  const { made, sent, see } = setup([street(300), street(0), street(200), street(100)]);
  see(0);
  assert.deepEqual(sent(), [0, 100]);
  made[0].answer();
  assert.deepEqual(made[0].sent.map((s) => s.placed[0].x), [0, 200], 'without waiting for a frame');
  made[1].answer();
  assert.deepEqual(sent(), [0, 200, 100, 300]);
});

test('shaped streets go up while the frame has time for them, and one a frame when it has not', () => {
  const quick = setup([street(0), street(100)]);
  quick.see(0);
  quick.made.forEach((w) => w.answer());
  quick.see(0);
  assert.deepEqual(quick.added, ['0 shaped', '100 shaped']);
  let time = 0;
  const added = [];
  const slow = setup([street(0), street(100)], { add: (one) => { added.push(one.x); time += SHARE; }, now: () => time });
  slow.see(0);
  slow.made.forEach((w) => w.answer());
  slow.see(0);
  assert.deepEqual(added, [0]);
  slow.see(0);
  assert.deepEqual(added, [0, 100]);
});

test('the workers wait while the card is behind, but not for the street landed on', () => {
  const many = Array.from({ length: BACKLOG + 4 }, (_, k) => street(100 + k * 30));
  const { made, sent, see, streets } = setup(many, { workers: 1, add: () => false });
  see(0);
  for (let i = 0; i < BACKLOG; i++) made[0].answer();
  assert.equal(sent().length, BACKLOG);
  streets.follow([at(many.at(-1).x)], 2026);
  assert.equal(sent().at(-1), many.at(-1).x);
});

// The eye stands south of the point looked at and looks north, toward smaller z.
const landing = (x, z = 0) => [[[[x, 0, z + 30], 0]], 2026, { x, z, yaw: 0 }];
const spot = (name, x, z) => street(x, { name, z, path: [[-5, 0], [5, 0]] });
const names = (made) => made[0].sent.map((s) => s.placed[0].name);
// Answers until the worker has nothing more asked of it.
const answerAll = (made, streets, args) => {
  for (let answered = 0; answered < made[0].sent.length; answered++) {
    made[0].answer();
    streets.follow(...args);
  }
};

test('the street landed on goes first, then those in view by distance, then the rest', () => {
  const placed = [spot('behind', 0, 80), spot('farAhead', 0, -200), spot('beside', 120, 0), spot('nearAhead', 10, -90), spot('landed', 0, 8)];
  const { made, streets } = setup(placed, { workers: 1 });
  streets.follow(...landing(0));
  answerAll(made, streets, landing(0));
  assert.deepEqual(names(made), ['landed', 'nearAhead', 'farAhead', 'behind', 'beside']);
});

test('the point looked at counts by the whole way of a street, not by its middle', () => {
  const long = street(300, { name: 'long', path: [[-300, 4], [300, 4]] });
  const { made, streets } = setup([spot('near', 0, -60), long], { workers: 1 });
  streets.follow(...landing(0));
  assert.deepEqual(names(made), ['long']);
});

test('a second jump while the first is served goes ahead of all that waited, and what is now far leaves the queue', () => {
  const placed = [spot('a1', 0, 0), spot('a2', 0, -40), spot('a3', 0, -80), spot('b1', 5000, 0), spot('b2', 5000, -40)];
  const { made, streets } = setup(placed, { workers: 1 });
  streets.follow(...landing(0));
  assert.deepEqual(names(made), ['a1']);
  streets.follow(...landing(5000));
  answerAll(made, streets, landing(5000));
  assert.deepEqual(names(made), ['a1', 'b1', 'b2']);
});

test('a flight shapes the streets where it lands first', () => {
  const [near, far] = [street(0), street(20000)];
  const { made, streets } = setup([near, far], { workers: 1 });
  streets.follow([at(0), at(20000)], 2026);
  assert.equal(made[0].sent[0].placed[0], far);
  assert.equal(streets.pending(), 2);
});

test('a street is not shaped in a year it does not stand in', () => {
  const { made, see, streets } = setup([street(0, { from: 2021 })]);
  see(0, 1975);
  assert.equal(made.length, 0);
  assert.equal(streets.pending(), 0);
  see(0, 2026);
  assert.equal(made.length, 1);
});

test('a near limit and the swap distance of houses bring the shaping distance in', () => {
  const { made, see } = setup([street(0, { near: 200 }), street(0, { items: [{ kind: 'shed', path: [[0, 0]] }] })]);
  see(away(AHEAD + 1, 600));
  assert.equal(made.length, 0);
  see(away(AHEAD - 1, 600));
  assert.deepEqual(made.map((w) => w.sent[0].placed[0].near), [undefined]);
  see(away(AHEAD - 1, 200));
  assert.equal(made.length, 2);
});

test('a street that fails twice keeps its plain shape, and the others go on', () => {
  mock.method(console, 'warn', () => {});
  const [bad, good] = [street(0), street(100)];
  const { made, added, see, streets } = setup([bad, good], { workers: 1 });
  see(0);
  made[0].onerror(new Error('cannot shape it'));
  assert.ok(made[0].stopped);
  see(0);
  made[1].onerror(new Error('again'));
  see(0);
  assert.equal(made[2].sent[0].placed[0], good);
  made[2].answer();
  see(0);
  see(0);
  assert.deepEqual([added, streets.built(bad), made.length, streets.pending(), streets.idle()], [['100 shaped'], false, 3, 0, true]);
  mock.restoreAll();
});

test('workers that only ever fail are given up, with nothing shaped on the page', () => {
  mock.method(console, 'warn', () => {});
  const { made, added, see, streets } = setup([0, 1, 2, 3, 4].map((k) => street(k * 100)), { workers: 1 });
  for (let i = 0; i < 20; i++) {
    see(0);
    const last = made.at(-1);
    if (!last.stopped) last.onerror(new Error('no module'));
  }
  assert.deepEqual([added, made.length, streets.pending(), streets.idle()], [[], 6, 0, true]);
  mock.restoreAll();
});

test('a worker that cannot start leaves the plain shapes, and nothing waits for the streets', () => {
  mock.method(console, 'warn', () => {});
  const { added, see, streets } = setup([street(0)], { make: () => { throw new Error('no workers'); } });
  see(0);
  see(0);
  assert.deepEqual([added, streets.pending()], [[], 0]);
  mock.restoreAll();
});

test('a street that cannot be put on the card is left out and not asked for again', () => {
  mock.method(console, 'warn', () => {});
  const one = street(0);
  const { made, see, streets } = setup([one], { add: () => { throw new Error('context lost'); } });
  see(0);
  made[0].answer();
  see(0);
  see(0);
  assert.deepEqual([streets.built(one), streets.pending(), made[0].sent.length], [false, 0, 1]);
  mock.restoreAll();
});

test('a street that goes up over several frames is built only once all of it is there, and dropped if left half way', () => {
  const one = street(0);
  let frames = 0;
  const { made, dropped, see, streets } = setup([one], { add: () => ++frames === 3 });
  see(0);
  made[0].answer();
  see(0);
  see(0);
  assert.equal(streets.built(one), false);
  see(0);
  assert.deepEqual([streets.built(one), frames], [true, 3]);
  see(away(KEEP + 1));
  see(0);
  made.at(-1).answer();
  frames = 0;
  see(0);
  see(away(KEEP + 1));
  assert.deepEqual(dropped, [0, 0]);
});

test('a listener is told once when a street has wholly arrived and once when it has gone', () => {
  const one = street(0);
  let faded = false;
  const told = [];
  const { made, see, streets } = setup([one], { whole: () => faded });
  streets.listen((street, there) => told.push([street.x, there]));
  see(0);
  made[0].answer();
  see(0);
  assert.deepEqual(told, []);
  faded = true;
  see(0);
  see(0);
  assert.deepEqual(told, [[0, true]]);
  see(away(KEEP + 1));
  see(away(KEEP + 1));
  assert.deepEqual(told, [[0, true], [0, false]]);
});

test('workers with nothing left to do are stopped, so that their memory goes', () => {
  const { made, see, wait } = setup([street(0)]);
  see(0);
  made[0].answer();
  see(0);
  wait(4000);
  see(0);
  assert.equal(made[0].stopped, false);
  wait(2000);
  see(0);
  assert.ok(made[0].stopped);
});

test('Rua Apolinario is shaped when the viewer comes near it and freed when far, not with the city', () => {
  const data = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));
  const city = data('city.json');
  const entries = placeLandmarks(data('landmarks.json'), city).filter((one) => one.id.startsWith('tabatingaApolinario'));
  assert.deepEqual(entries.map((one) => one.model), ['street', 'street']);
  assert.ok(entries.every((one) => !('late' in one)));
  const { streets, made, dropped } = setup(entries, { workers: 1 });
  const see = ({ x, z }) => streets.follow([[[x, 0, z], 0]], 2026);
  const there = toWorld(city, { lon: -45.2751, lat: -23.5769 });
  const off = toWorld(city, { lon: -45.4125, lat: -23.6203 });
  see(off);
  assert.equal(made.length, 0);
  for (let i = 0; i < 6; i++) {
    see(there);
    if (made[0].sent.length && !entries.every((one) => streets.built(one))) made[0].answer();
  }
  assert.ok(entries.every((one) => streets.built(one)));
  see(off);
  assert.equal(dropped.length, 2);
  assert.ok(!entries.some((one) => streets.built(one)));
});

test('the lawns a worker found are handed over with the street', () => {
  const given = [];
  const { made, see } = setup([street(0)], { add: (one, parts, floors, lawns) => given.push(lawns) });
  see(0);
  made[0].onmessage({ data: { i: 0, parts: {}, lawns: [[0, []]] } });
  see(0);
  assert.deepEqual(given, [[[0, []]]]);
});
