import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkMesh, placeLandmarks } from '../src/city/landmarks.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const raw = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); };
const city = json('city.json');
const gates = placeLandmarks(json('gates.json'), city);
const table = raw('walls.bin');
const walls = Array.from({ length: table.length / 8 }, (_, i) => {
  const [ax, az, bx, bz, kind, from, tall, owner] = table.subarray(i * 8, i * 8 + 8);
  const at = (x, z) => [(x / 65535) * city.width, (z / 65535) * city.depth];
  return { a: at(ax, az), b: at(bx, bz), kind, from, tall, owner };
});
const away = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};

test('walls come in short stretches, with no community older than 1975', () => {
  assert.equal(walls.length, city.walls);
  walls.forEach(({ a, b, kind, from, tall }) => {
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 8);
    assert.ok(kind === 0 || kind === 1);
    assert.ok(from > 1975 && tall >= 200 && tall <= 300);
  });
});

test('no wall closes a gate', () => {
  gates.forEach(({ id, model, x, z }) => {
    const room = model === 'gatehouse' ? 9 : 3.6;
    walls.forEach(({ a, b }) => assert.ok(away([x, z], a, b) > room, id));
  });
});

test('Costa Verde has its gatehouse on the highway, missing in 1975 and there in 2000', () => {
  const [spot] = placeLandmarks([{ lon: -45.27965, lat: -23.56666 }], city);
  const main = gates.find(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < 40);
  assert.equal(main.model, 'gatehouse');
  assert.ok(main.from > 1975 && main.from <= 2000);
  assert.ok(Math.sin(main.turn) < -0.8, 'it looks north, at the highway');
});

test('a gate is made of whole triangles', () => {
  ['gatehouse', 'gate'].forEach((model) => {
    const { body } = landmarkMesh({ model });
    assert.equal(body.length % 30, 0);
    assert.ok(body.every(Number.isFinite));
  });
});

test('buildings inside a community are marked, so they get no shops', () => {
  const b = raw('buildings.bin');
  const inside = Array.from({ length: city.buildings }, (_, i) => b[i * 8 + 6]).filter((v) => Math.floor(v / 4096) === 3);
  assert.ok(inside.length > 1500 && inside.length < city.buildings / 10, `${inside.length}`);
});

test('Costa Verde has no houses in 1975 and has some in 2000', () => {
  const b = raw('buildings.bin');
  const [middle] = placeLandmarks([{ lon: -45.2814, lat: -23.5675 }], city);
  const near = Array.from({ length: city.buildings }, (_, i) => b.subarray(i * 8, i * 8 + 8))
    .filter((r) => r[6] >= 3 * 4096 && Math.hypot((r[0] / 65535) * city.width - middle.x, (r[1] / 65535) * city.depth - middle.z) < 150)
    .map((r) => r[6] % 4096);
  assert.ok(near.length > 10);
  assert.ok(near.every((year) => year >= 1980));
  assert.ok(near.some((year) => year <= 2000));
});
