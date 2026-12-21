import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AFLOAT, KINDS, readBeach, thingMeshes } from '../src/city/beach.js';
import { surfaceAt } from '../src/city/relief.js';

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

test('every boat floats, keeps its real size and has a lighter make for the distance', () => {
  const [near, far] = [thingMeshes(), thingMeshes(false)];
  const span = (points, axis, loose = false) => {
    const held = Array.from({ length: points.length / 10 }, (_, i) => i * 10).filter((i) => loose || points[i + 9] % 1 === 0).map((i) => points[i + axis]);
    return [held.reduce((a, b) => Math.min(a, b)), held.reduce((a, b) => Math.max(a, b))];
  };
  const longest = { motorboat: 8, yacht: 18, fishing: 10, cruiser: 11, sailboat: 10.5, inflatable: 6.5, buoy: 0.6 };
  KINDS.slice(AFLOAT).forEach((name) => {
    const [[x0, x1], [y0, y1]] = [span(near[name], 0), span(near[name], 1)];
    assert.ok(x1 - x0 < longest[name] && x1 - x0 > longest[name] * 0.7, `${name} ${x1 - x0}`);
    assert.ok(y0 < -0.05 && y0 > -1.1 && y1 > 0.3, name);
    assert.equal(far[name].length % 30, 0);
    if (name !== 'buoy') assert.ok(far[name].length < near[name].length * 0.4, name);
  });
});

test('each moored boat is tied to a buoy that stays with the sea', () => {
  const near = thingMeshes();
  KINDS.slice(AFLOAT, -1).forEach((name) => {
    const free = Array.from({ length: near[name].length / 10 }, (_, i) => near[name].subarray(i * 10, i * 10 + 10)).filter((c) => c[9] % 1 > 0);
    assert.ok(free.length > 0, name);
    assert.ok(free.every((c) => c[9] < 0.91), name);
    assert.ok(free.some((c) => Math.abs(c[9] - 0.9) < 1e-6 && Math.abs(c[1]) < 0.4), name);
  });
});

test('the surface people stand on is the one that is drawn', () => {
  const ground = [2, -6, 4, 8];
  const at = (u, v) => surfaceAt(ground, 2, 2, u, v, 0);
  assert.equal(at(0, 0), 2);
  // Halfway to a corner under the sea, the ground drawn is at 1 m, not at -2.
  assert.equal(at(0.5, 0), 1);
  // On the diagonal both triangles agree, and past it the far corner counts.
  assert.ok(Math.abs(at(0.5, 0.5) - 2) < 1e-9);
  assert.ok(Math.abs(at(0.9, 0.9) - (8 + (4 - 8) * 0.1 + (0 - 8) * 0.1)) < 1e-9);
});

test('nobody is on the beach halfway up a hill', () => {
  const bytes = readFileSync(new URL('ground.bin', folder));
  const ground = Float32Array.from(new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)), (v) => v / 10);
  const { cols, rows: lines } = city.ground;
  KINDS.slice(0, AFLOAT).forEach((name, kind) => placesOf(kind).forEach(([x, z]) => {
    assert.ok(surfaceAt(ground, cols, lines, (x / city.width) * cols - 0.5, (z / city.depth) * lines - 0.5, 0) < 5.2, name);
  }));
});

test('umbrellas stand in blocks of one cloth before kiosks, and each table takes the cloth of an umbrella beside it, half a meter being the step of the file', () => {
  const cloth = (row) => Math.floor(row[2] * 16);
  const umbrellas = placesOf(0);
  const tables = placesOf(1);
  assert.ok(umbrellas.length < 1000, `${umbrellas.length}`);
  tables.forEach((t) => {
    const near = umbrellas.filter((u) => Math.hypot(u[0] - t[0], u[1] - t[1]) < 2);
    assert.ok(near.some((u) => cloth(u) === cloth(t)), `${t[0]} ${t[1]}`);
  });
  const lonLat = ([x, z]) => [city.west + (x / city.width) * (city.east - city.west), city.north - (z / city.depth) * (city.north - city.south)];
  const tabatinga = tables.filter((t) => { const [lon, lat] = lonLat(t); return lon > -45.2905 && lon < -45.26 && lat > -23.585 && lat < -23.556; });
  assert.ok(tabatinga.length > 4, 'the kiosk by the boat ramp');
  tabatinga.forEach((t) => {
    const [lon, lat] = lonLat(t);
    assert.ok(Math.hypot((lon + 45.2766) * 102000, (lat + 23.5757) * 111000) < 120, 'no other kiosk on the sand of Tabatinga');
    assert.equal(cloth(t), 4, 'blue, as in the video');
  });
});

test('an umbrella has ribs and a valance up close, and a lighter make for the distance', () => {
  const [near, far] = [thingMeshes().umbrella, thingMeshes(false).umbrella];
  const top = (points) => Array.from({ length: points.length / 10 }, (_, i) => points[i * 10 + 1]).reduce((a, b) => Math.max(a, b));
  const reach = (points) => Array.from({ length: points.length / 10 }, (_, i) => Math.hypot(points[i * 10], points[i * 10 + 2])).reduce((a, b) => Math.max(a, b));
  assert.ok(Math.abs(top(near) - 2.29) < 0.05 && Math.abs(reach(near) - 1.0) < 0.02);
  assert.ok(far.length < near.length / 4);
  assert.ok(Math.abs(reach(far) - 1.0) < 0.02);
});
