import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { arrivals } from '../src/city/arrivals.js';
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
const settled = () => new Promise((done) => setImmediate(done));

test('nothing holds a landmark\'s arrays once they are uploaded', async () => {
  const { made, make } = workers();
  const placed = [{}, {}];
  const shaped = shapeLandmarks(placed, { workers: 1, make });
  const joined = [];
  const take = arrivals(placed, shaped, (one, meshes) => joined.push(meshes.body.length));
  const held = [];
  made[0].sent.at.forEach((i) => {
    const parts = { body: new Float32Array(1000 * (i + 1)) };
    held.push(new WeakRef(parts.body));
    made[0].onmessage({ data: { i, parts } });
  });
  await take(0);
  await take(1);
  await settled();
  collect();
  assert.deepEqual(joined, [1000, 2000]);
  assert.deepEqual(held.map((ref) => ref.deref()), [undefined, undefined]);
  // The page keeps all of these for as long as it runs.
  assert.ok(shaped && take && made);
});
