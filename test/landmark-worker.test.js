import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkShapes, placeLandmarks } from '../src/city/landmarks.js';
import { cardsLast } from '../src/city/cull.js';
import { isLeafCard } from '../src/city/detail.js';
import { coverage } from '../src/city/walks.js';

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
  const street = placeLandmarks(read('landmarks.json'), read('city.json')).find((one) => one.model === 'street' && landmarkShapes(one).floor);
  const all = [...placed, street];
  globalThis.onmessage({ data: { placed: structuredClone(all) } });
  sent.forEach(({ data: { i, parts, floors }, transfer }) => {
    const made = Object.entries(landmarkShapes(all[i])).map(([name, list]) => [name, list.map((mesh) => cardsLast(mesh, 10, isLeafCard))]);
    assert.deepEqual(parts, Object.fromEntries(made), 'the leaf cards already last');
    const ground = all[i].model === 'street' ? (parts.floor ?? []).map((mesh) => Float64Array.from(coverage(mesh, all[i]))) : [];
    assert.deepEqual(floors, ground);
    assert.ok(Object.values(parts).flat().every(({ points, order }) => points instanceof Float32Array && order instanceof Uint16Array), 'already shared');
    assert.deepEqual(transfer, [...Object.values(parts).flat().flatMap(({ points, order }) => [points.buffer, order.buffer]), ...floors.map(({ buffer }) => buffer)], 'handed over, not copied');
  });
  assert.ok(sent.at(-1).data.floors.length, 'a street sends the ground it lays');
});
