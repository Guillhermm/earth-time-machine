import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { front } from '../src/city/detail.js';
import { placeLandmarks } from '../src/city/landmarks.js';
import { sow } from '../src/city/sward.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = read('city.json');
const world = ([lon, lat]) => {
  const { x, z } = toWorld(city, { lon, lat });
  return [x, z];
};
const streets = read('landmarks.json').filter((l) => l.model === 'street');
const items = streets.flatMap((l) => l.items.map((item, k) => ({ ...item, sown: l.sown, name: `${l.id} ${k}` })));
// A pylon's path gives the offset of its head after the point, and a tilt for every meter; a run of poles gives a lean of
// the head in meters.
const poles = items.filter((i) => i.kind === 'pylon' || i.kind === 'poles')
  .flatMap(({ kind, path, tall = 9.6, tilt = [0, 0] }) => path.map((p) => ({ foot: world(p), lean: kind === 'poles'
    ? (p[2]?.lean ?? [0, 0]).map((v) => v / 10) : [(p[2] ?? 0) / tall + tilt[0], (p[3] ?? 0) / tall + tilt[1]] })));
// A line is tied to the axis of the pole at its own height, which a leaning pole has carried away from its foot.
const atPole = ([x, z], y, near = 0.5) => poles.some(({ foot, lean }) => Math.hypot(foot[0] + lean[0] * (y ?? 0) - x, foot[1] + lean[1] * (y ?? 0) - z) < near);

// What a line may be tied to besides a pole: the walls of a building, no higher than they stand.
const buildings = items.flatMap(({ name, kind, path, half, deep = kind === 'flats' ? 9 : 6, tall, floors = 4 }) => {
  if (kind === 'shed') return [{ name, ring: path.map(world), tall }];
  // A roof of its own has a building under it: its ridge path, half the span to either side.
  if (kind === 'gable') {
    const F = front(...path.map(world));
    const ring = [[0, half], [F.long, half], [F.long, -half], [0, -half]].map(([s, out]) => [F.at(s, out, 0)[0], F.at(s, out, 0)[2]]);
    return [{ name, ring, tall }];
  }
  if ((kind !== 'villa' && kind !== 'flats') || path.length !== 2) return [];
  const F = front(...path.map(world));
  const ring = [[0, 0], [F.long, 0], [F.long, -deep], [0, -deep]].map(([s, out]) => [F.at(s, out, 0)[0], F.at(s, out, 0)[2]]);
  return [{ name, ring, tall: kind === 'flats' ? floors * 2.9 : tall ?? 5.6 }];
});
const offSegment = (x, z, [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const atHouse = ([x, z], y) => buildings.some(({ ring, tall }) => y <= tall + 0.3 && (ring.reduce((odd, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !odd : odd;
}, false) || ring.some((a, i) => offSegment(x, z, a, ring[(i + 1) % ring.length]) < 0.5)));

test('every run of wire on every street starts, turns and ends at a pole', () => {
  const bare = items.filter((i) => i.kind === 'wiring')
    .flatMap((i) => i.path.filter((p) => !atPole(world(p))).map((p) => `${i.name} ${p}`));
  assert.deepEqual(bare, []);
});

test('every line a street drops ends at a pole or on the wall of a building', () => {
  const loose = items.filter((i) => i.kind === 'cables').flatMap((i) => i.lines
    .flatMap(([from, up, to, down]) => [[from, up], [to, down]])
    .filter(([k, y]) => !atPole(world(i.path[k]), y, 0.16) && !atHouse(world(i.path[k]), y))
    .map(([k, y]) => `${i.name} point ${k} at ${y} m`));
  assert.deepEqual(loose, []);
});

const within = (x, z, ring) => ring.reduce((odd, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !odd : odd;
}, false) && ring.every((a, i) => offSegment(x, z, a, ring[(i + 1) % ring.length]) > 0.25);
const WALLS = ['limewall', 'blockwork', 'rendered', 'boards', 'stones'];
const walls = items.filter((i) => WALLS.includes(i.kind) && /Escola|Pereira|Apolinario|Benedito|Norte/.test(i.name)).map((i) => {
  const [a, b] = i.path.map(world);
  return { name: i.name, a, b, n: Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1) };
});

test('no wall about the school block runs through a house', () => {
  const houses = items.filter((i) => i.kind === 'villa').map((i) => buildings.find((b) => b.name === i.name)).filter(Boolean);
  const through = walls.flatMap(({ name, a, b, n }) => houses.flatMap((h) => {
    const inside = Array.from({ length: n + 1 }, (_, k) => k / n).filter((t) => within(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h.ring)).length;
    return inside > 5 ? [`${name} in ${h.name}`] : [];
  }));
  assert.deepEqual(through, []);
});

test('no pole stands inside a wall about the school block', () => {
  assert.deepEqual(walls.flatMap(({ name, a, b }) => poles.filter(({ foot: [x, z] }) => offSegment(x, z, a, b) < 0.2).map(() => name)), []);
});

// Whether a spot is under a wall or the skip, seen from above, between its two ends.
const under = (x, z, half, [[ax, az], [bx, bz]]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const long = Math.hypot(dx, dz);
  const along = ((x - ax) * dx + (z - az) * dz) / long;
  return along >= 0 && along <= long && Math.abs((x - ax) * dz - (z - az) * dx) / long < half;
};

test('no clump of a lawn or a strip of grass comes up through a wall, the skip or a house, whichever entry it belongs to', () => {
  const placed = placeLandmarks(read('landmarks.json'), city);
  const solid = items.filter((i) => ['limewall', 'rendered', 'blockwork', 'dumpster', 'louvers', 'porch'].includes(i.kind) && i.path.length === 2)
    .map((i) => ({ name: i.name, half: i.kind === 'dumpster' ? 0.5 : (i.thick ?? (i.kind === 'porch' ? 0.3 : i.kind === 'louvers' ? 0.1 : 0.2)) / 2, ends: i.path.map(world) }));
  const clumps = sow(placed.filter((l) => l.id?.startsWith('tabatinga'))).filter(({ name }) => /^(lawn|tuft)-/.test(name));
  assert.ok(clumps.length > 10000);
  const cells = new Map();
  solid.forEach((w) => {
    const [a, b] = w.ends;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= long; s += 0.5) {
      const key = [0, 1].map((k) => Math.floor(a[k] + ((b[k] - a[k]) * s) / long)).join(' ');
      cells.set(key, (cells.get(key) ?? new Set()).add(w));
    }
  });
  const caught = clumps.flatMap(({ row: [x, z] }) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((k) => [...(cells.get(`${Math.floor(x) + i} ${Math.floor(z) + k}`) ?? [])]))
    .filter(({ half, ends }) => under(x, z, half, ends)).slice(0, 1).map(({ name }) => name));
  assert.deepEqual([...new Set(caught)], []);
  const indoors = clumps.filter(({ row: [x, z] }) => buildings.some(({ ring }) => within(x, z, ring)));
  assert.equal(indoors.length, 0);
});
