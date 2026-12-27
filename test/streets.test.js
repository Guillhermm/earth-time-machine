import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AHEAD, KEEP, createStreets } from '../src/city/streets.js';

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
  return { streets, made, added, dropped, see, wait: (ms) => { time += ms; } };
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

test('one street goes to the page per frame, nearest first, and each worker shapes one at a time', () => {
  const { made, added, see } = setup([street(300), street(0), street(100)]);
  see(0);
  assert.deepEqual(made.map((w) => w.sent.map((s) => s.placed[0].x)), [[0], [100]]);
  made.forEach((w) => w.answer());
  see(0);
  assert.deepEqual(added, ['0 shaped']);
  see(0);
  assert.deepEqual(added, ['0 shaped', '100 shaped']);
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
