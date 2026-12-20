import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AFLOAT, KINDS, readBeach, thingMeshes } from '../src/city/beach.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const file = readFileSync(new URL('beach.bin', folder));
const rows = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const kinds = readBeach(rows, city.width, city.depth);
const placesOf = (kind) => Array.from({ length: kinds[kind].list.length / 4 }, (_, i) => kinds[kind].list.subarray(i * 4, i * 4 + 4));

test('every thing on the beach has a shape made of whole triangles', () => {
  const shapes = thingMeshes();
  assert.deepEqual(Object.keys(shapes), KINDS);
  Object.entries(shapes).forEach(([name, points]) => {
    assert.equal(points.length % 30, 0, name);
    assert.ok(points.length / 10 < 65536, name);
    assert.ok(points.every(Number.isFinite), name);
  });
});

test('nothing is lost between the file and the squares it is drawn in', () => {
  assert.equal(rows.length, city.beach * 4);
  assert.equal(kinds.reduce((sum, { list }) => sum + list.length / 4, 0), city.beach);
  kinds.forEach(({ blocks, list }) => assert.equal(blocks.reduce((sum, { count }) => sum + count, 0), list.length / 4));
});

test('the boats moored at the east of Tabatinga are there', () => {
  const at = (lon, lat) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
  const [[x0, z0], [x1, z1]] = [at(-45.2825, -23.5725), at(-45.2765, -23.5815)];
  const moored = KINDS.slice(AFLOAT).flatMap((_, i) => placesOf(AFLOAT + i)).filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1);
  assert.ok(moored.length > 20, `${moored.length}`);
});

test('umbrellas do not touch', () => {
  const all = placesOf(0);
  const squares = new Map();
  all.forEach(([x, z]) => {
    const [i, j] = [Math.floor(x / 5), Math.floor(z / 5)];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) (squares.get(`${i + a} ${j + b}`) ?? []).forEach((p) => assert.ok(Math.hypot(p[0] - x, p[1] - z) > 2.2));
    const id = `${i} ${j}`;
    squares.set(id, [...(squares.get(id) ?? []), [x, z]]);
  });
});
