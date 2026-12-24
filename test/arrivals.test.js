import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { arrivals } from '../src/city/arrivals.js';
import { streetSwap } from '../src/city/landmarks.js';
import { shapeLandmarks } from '../src/city/shapers.js';

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc');

const workers = () => {
  const made = [];
  const make = () => {
    const one = { postMessage: (data) => { one.sent = data; }, terminate: () => {} };
    made.push(one);
    return one;
  };
  return { made, make };
};
const house = (more) => ({ model: 'street', x: 0, z: 0, items: [{ kind: 'yard', path: [[0, 0, 4]] }], ...more });
const settled = () => new Promise((done) => setImmediate(done));

test('nothing holds a landmark\'s arrays once they are uploaded', async () => {
  const { made, make } = workers();
  const placed = [{}, { late: true }];
  const shaped = shapeLandmarks(placed, { workers: 1, make });
  const joined = [];
  const landing = arrivals(placed, shaped, (one, meshes) => meshes.body.length, (size) => joined.push(size));
  const held = [];
  made[0].sent.at.forEach((i) => {
    const parts = { body: new Float32Array(1000 * (i + 1)) };
    held.push(new WeakRef(parts.body));
    made[0].onmessage({ data: { i, parts } });
  });
  await landing.now(0);
  await landing.behind();
  await settled();
  collect();
  assert.deepEqual(joined, [1000, 2000]);
  assert.deepEqual(held.map((ref) => ref.deref()), [undefined, undefined]);
  // The page keeps all of these for as long as it runs.
  assert.ok(shaped && landing && made);
});

test('a late street hides the plain blocks only once all of it has arrived', async () => {
  const placed = [house({ late: true }), house({ late: true })];
  const sent = [];
  const shaped = placed.map(() => new Promise((done) => sent.push(done)));
  const joined = [];
  const landing = arrivals(placed, shaped, (one) => one, (one) => joined.push(one));
  const swap = streetSwap(placed, landing.has);
  const behind = landing.behind();
  sent[0]({});
  await settled();
  assert.deepEqual([joined.length, swap([0, 2, 0], 2).shown.size], [0, 0]);
  sent[1]({});
  await behind;
  const now = swap([0, 2, 0], 2);
  assert.deepEqual([joined.length, now.shown.size, now.changed], [2, 2, true]);
});

test('when a worker fails, a late street is not shaped on the page and its plain blocks stay', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { made, make } = workers();
  const placed = [house(), house({ late: true })];
  const here = [];
  const shaped = shapeLandmarks(placed, { make, shape: (one) => { here.push(one); return {}; } });
  const joined = [];
  const landing = arrivals(placed, shaped, (one) => one, (one) => joined.push(one));
  made[0].onerror(new Error('out of memory'));
  await landing.now(0);
  await landing.behind();
  assert.deepEqual([here, joined], [[placed[0]], [placed[0]]]);
  assert.deepEqual([...streetSwap(placed, landing.has)([0, 2, 0], 2).shown], [placed[0]]);
});

test('a late street that cannot be uploaded leaves its plain blocks', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const placed = [house({ late: true })];
  const landing = arrivals(placed, [Promise.resolve({})], () => { throw new Error('context lost'); }, () => assert.fail('joined'));
  await landing.behind();
  assert.ok(!landing.has(placed[0]));
});
