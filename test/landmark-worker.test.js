import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkShapes, placeLandmarks } from '../src/city/landmarks.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));

test('the landmark worker sends back the meshes the page would make, each landmark by its place in the list', async () => {
  const sent = [];
  globalThis.postMessage = (data, transfer) => sent.push({ data, transfer });
  globalThis.onmessage = null;
  await import('../src/city/landmark-worker.js');
  const placed = placeLandmarks(read('landmarks.json'), read('city.json')).slice(0, 6);
  globalThis.onmessage({ data: { placed: structuredClone(placed) } });
  assert.deepEqual(sent.map(({ data }) => data.i), placed.map((_, i) => i));
  sent.length = 0;
  globalThis.onmessage({ data: { placed: structuredClone([placed[1], placed[3]]), at: [1, 3] } });
  assert.deepEqual(sent.map(({ data }) => data.i), [1, 3], 'a share of the list answers by the places in the whole of it');
  sent.length = 0;
  globalThis.onmessage({ data: { placed: structuredClone(placed) } });
  sent.forEach(({ data: { i, parts }, transfer }) => {
    assert.deepEqual(parts, landmarkShapes(placed[i]));
    assert.ok(Object.values(parts).flat().every(({ points, order }) => points instanceof Float32Array && order instanceof Uint16Array), 'already shared');
    assert.deepEqual(transfer, Object.values(parts).flat().flatMap(({ points, order }) => [points.buffer, order.buffer]), 'handed over, not copied');
  });
});
