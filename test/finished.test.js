import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkShapes, placeLandmarks } from '../src/city/landmarks.js';

// Triangles of each mesh of the streets that are finished, those not sown. A change made for another street must leave
// them as they are; one meant for them writes the new figures here.
const finished = JSON.parse(readFileSync(new URL('./finished-streets.json', import.meta.url)));
const read = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));

test('the finished streets are built as they were', () => {
  const list = read('landmarks.json');
  const placed = placeLandmarks(list, read('city.json'));
  const now = Object.fromEntries(placed.map((one, i) => [list[i].id, one]).filter(([id]) => id in finished).map(([id, one]) => [id,
    Object.fromEntries(Object.entries(landmarkShapes(one)).map(([name, meshes]) => [name, meshes.reduce((sum, { order }) => sum + order.length / 3, 0)]))]));
  assert.deepEqual(now, finished);
});
