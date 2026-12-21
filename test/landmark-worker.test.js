import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkMesh, placeLandmarks } from '../src/city/landmarks.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));

test('the landmark worker sends back the meshes the page would make, each landmark by its place in the list', async () => {
  const sent = [];
  globalThis.postMessage = (data, transfer) => sent.push({ data, transfer });
  globalThis.onmessage = null;
  await import('../src/city/landmark-worker.js');
  const placed = placeLandmarks(read('landmarks.json'), read('city.json')).slice(0, 6);
  globalThis.onmessage({ data: { placed: structuredClone(placed) } });
  assert.deepEqual(sent.map(({ data }) => data.i), placed.map((_, i) => i));
  sent.forEach(({ data: { i, parts }, transfer }) => {
    assert.deepEqual(parts, landmarkMesh(placed[i]));
    assert.deepEqual(transfer, Object.values(parts).map((points) => points.buffer), 'handed over, not copied');
  });
});
