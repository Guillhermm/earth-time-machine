import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = read('city.json');
const file = readFileSync(new URL('streams.bin', folder));
const rows = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const creekStreet = read('landmarks.json').filter((l) => l.id?.startsWith('tabatingaPonte'));

// The water bends round each corner of the mapped line, from the middle of one stretch to the middle of the next, so the
// creek is followed along that curve. Only by the street, or every spot would be held against the whole city.
const by = toWorld(city, { lon: -45.2752, lat: -23.5755 });
const point = (i, k) => [(rows[i + k] / 65535) * city.width, (rows[i + k + 1] / 65535) * city.depth];
const course = [];
for (let i = 6; i < rows.length; i += 6) {
  const [a, corner, b] = [point(i - 6, 0), point(i, 0), point(i, 2)];
  if (rows[i - 4] !== rows[i] || rows[i - 3] !== rows[i + 1] || Math.hypot(corner[0] - by.x, corner[1] - by.z) > 400) continue;
  for (let n = 0; n < 32; n++) {
    const u = n / 32;
    const at = [0, 1].map((j) => (1 - u) ** 2 * ((a[j] + corner[j]) / 2) + 2 * u * (1 - u) * corner[j] + u * u * ((b[j] + corner[j]) / 2));
    course.push([...at, rows[i + 4] / 200]);
  }
}

// Meters of dry bank left between a spot and the water, which wanders a few decimeters past its mapped width.
const dry = ([lon, lat]) => {
  const { x, z } = toWorld(city, { lon, lat });
  return course.reduce((best, [cx, cz, half]) => Math.min(best, Math.hypot(x - cx, z - cz) - half), Infinity);
};
const BANK = 0.7;

// These stand high over the water, or only say where trees are kept away.
const OVERHEAD = ['crowns', 'cables', 'wiring', 'clearing'];
const CLOSED = ['ground', 'shed', 'gable', 'rubble', 'foot'];
// Points a quarter of a meter or so apart along the piece, since a side can cross the water between two corners.
const along = ({ kind, path }) => (path.length < 2 ? path : path.slice(0, CLOSED.includes(kind) ? path.length : -1).flatMap((a, i) => {
  const b = path[(i + 1) % path.length];
  return Array.from({ length: 41 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 40, a[1] + ((b[1] - a[1]) * k) / 40]);
}));

test('nothing of the creek street lies over the water or on the foot of its banks', () => {
  assert.equal(creekStreet.length, 4);
  assert.ok(course.length > 100);
  const items = creekStreet.flatMap((l) => l.items.map((item, k) => ({ ...item, name: `${l.id} ${k} ${item.kind}` })))
    .filter((item) => item.path && !OVERHEAD.includes(item.kind));
  const nearest = items.map((item) => [item.name, Math.min(...along(item).map(dry))]);
  assert.ok(nearest.some(([, d]) => d < 1.5), 'the street does come to the water');
  assert.deepEqual(nearest.filter(([, d]) => d < BANK).map(([name, d]) => `${name} ${d.toFixed(2)}`), []);
});

test('every run of wire on the creek street starts, turns and ends at a pole', () => {
  const items = creekStreet.flatMap((l) => l.items);
  const poles = items.filter((i) => i.kind === 'pylon').map((i) => toWorld(city, { lon: i.path[0][0], lat: i.path[0][1] }));
  const bare = items.filter((i) => i.kind === 'wiring').flatMap((i) => i.path).filter(([lon, lat]) => {
    const at = toWorld(city, { lon, lat });
    return !poles.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.5);
  });
  assert.deepEqual(bare, []);
});
