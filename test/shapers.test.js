import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeLandmarks, shapersFor } from '../src/city/shapers.js';

const workers = () => {
  const made = [];
  const make = () => {
    const one = { sent: null, stopped: false, postMessage: (data) => { one.sent = data; }, terminate: () => { one.stopped = true; } };
    made.push(one);
    return one;
  };
  return { made, make };
};
const placed = ['a', 'b', 'c', 'd', 'e'];
const shape = (one) => `${one} here`;

test('a device short of memory shapes with one worker', () => {
  assert.deepEqual([shapersFor(), shapersFor(8), shapersFor(4), shapersFor(2), shapersFor(8, true)], [2, 2, 1, 1, 1]);
});

test('each worker shapes its share and stops when it is done', async () => {
  const { made, make } = workers();
  const shaped = shapeLandmarks(placed, { make, shape });
  assert.deepEqual(made.map((one) => one.sent.at), [[0, 2, 4], [1, 3]]);
  made.forEach((one) => one.sent.at.forEach((i) => one.onmessage({ data: { i, parts: `${placed[i]} there` } })));
  assert.deepEqual(await Promise.all(shaped), placed.map((one) => `${one} there`));
  assert.ok(made.every((one) => one.stopped));
});

test('when one of the workers fails, both stop and the page shapes what neither had sent', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { made, make } = workers();
  const shaped = shapeLandmarks(placed, { make, shape });
  made[1].onmessage({ data: { i: 1, parts: 'b there' } });
  made[0].onerror(new Error('out of memory'));
  made[1].onmessage({ data: { i: 3, parts: 'late' } });
  assert.deepEqual(await Promise.all(shaped), ['a here', 'b there', 'c here', 'd here', 'e here']);
  assert.ok(made.every((one) => one.stopped));
});

test('when the second worker cannot start, the first stops and the page shapes everything', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { made, make } = workers();
  const shaped = shapeLandmarks(placed, { make: () => { if (made.length) throw new Error('no more'); return make(); }, shape });
  assert.deepEqual(await Promise.all(shaped), placed.map(shape));
  assert.ok(made[0].stopped);
});

test('a landmark marked late is shaped after the rest of its share', () => {
  const { made, make } = workers();
  shapeLandmarks([{ late: true }, {}, {}, {}, {}], { make, shape });
  assert.deepEqual(made.map((one) => one.sent.at), [[2, 4, 0], [1, 3]]);
});
