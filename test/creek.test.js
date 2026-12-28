import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { front } from '../src/city/detail.js';
import { RIVERSIDE, meadowSpots } from '../src/city/riverside.js';
import { STREAM_FRAGMENT } from '../src/city/shaders.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = read('city.json');
const file = readFileSync(new URL('streams.bin', folder));
const rows = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const landmarks = read('landmarks.json');
const creekStreet = landmarks.filter((l) => l.id?.startsWith('tabatingaPonte'));
// The next street meets the creek with its trees only.
const nextTrunks = landmarks.filter((l) => l.id?.startsWith('tabatingaSoares'))
  .flatMap((l) => l.items?.map((item, k) => ({ ...item, name: `${l.id} ${k} ${item.kind}` })).filter((item) => item.kind === 'crowns') ?? []);

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gate = STREAM_FRAGMENT.slice(STREAM_FRAGMENT.lastIndexOf('void main()')).match(/float close = ([^;]+);/)[1];
const run = new Function('float', 'smoothstep', 'lavish', 'sandy', 'atMouth', 'reach', 't', 'moment', 'sized', `return ${gate};`);
const creek = ({ lavish = 1, sandy = 0, atMouth = 0, reach = 1.3, t = 20, past = 0, dug = 0 } = {}) => run(Number, smoothstep, lavish, sandy, atMouth, reach, t, { z: past }, { z: dug });

test('only a narrow stream seen from near, outside the light modes, is drawn as a sunk creek', () => {
  assert.equal(creek(), 1);
  assert.equal(creek({ reach: 2.6 }), 1);
  assert.equal(creek({ reach: 3.6 }), 0, 'a wider river keeps its strip');
  assert.equal(creek({ lavish: 0 }), 0, 'light modes pay nothing');
  assert.equal(creek({ sandy: 1 }), 0, 'a stream across the beach keeps its sand');
  assert.equal(creek({ atMouth: 1 }), 0);
  assert.equal(creek({ t: 220 }), 0);
  assert.equal(creek({ past: 30 }), 0, 'under a sea of the past');
  assert.equal(creek({ dug: 1 }), 0, 'a canal, drain or ditch keeps its strip');
});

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

const flat = ([lon, lat]) => { const { x, z } = toWorld(city, { lon, lat }); return [x, z]; };
// Meters of dry bank left between a spot and the water, which wanders a few decimeters past its mapped width.
const dryAt = ([x, z]) => course.reduce((best, [cx, cz, half]) => Math.min(best, Math.hypot(x - cx, z - cz) - half), Infinity);
const dry = (spot) => dryAt(flat(spot));
const BANK = 0.7;

// These stand high over the water, or only say where trees are kept away.
const OVERHEAD = ['cables', 'wiring', 'clearing'];
// Sown or built over a width of their own, so held to the water by what is made of them.
const SPREAD = ['meadow', 'grass', 'clutter'];
const CLOSED = ['ground', 'shed', 'gable', 'rubble', 'foot'];
// Points a quarter of a meter or so apart along the piece, since a side can cross the water between two corners.
// A trunk stands at each point of a row of crowns, and nothing between them.
const along = ({ kind, path }) => (path.length < 2 || kind === 'crowns' ? path : path.slice(0, CLOSED.includes(kind) ? path.length : -1).flatMap((a, i) => {
  const b = path[(i + 1) % path.length];
  return Array.from({ length: 41 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 40, a[1] + ((b[1] - a[1]) * k) / 40]);
}));

test('nothing of the creek street lies over the water or on the foot of its banks', () => {
  assert.equal(creekStreet.length, 4);
  assert.ok(course.length > 100);
  const items = creekStreet.flatMap((l) => l.items.map((item, k) => ({ ...item, name: `${l.id} ${k} ${item.kind}` })))
    .filter((item) => item.path && !OVERHEAD.includes(item.kind) && !SPREAD.includes(item.kind));
  const nearest = items.map((item) => [item.name, Math.min(...along(item).map(dry))]);
  assert.ok(nearest.some(([, d]) => d < 1.5), 'the street does come to the water');
  assert.deepEqual(nearest.filter(([, d]) => d < BANK).map(([name, d]) => `${name} ${d.toFixed(2)}`), []);
});

// A clump of grass reaches some three decimeters from its foot.
const CLUMP = 0.3;
// Where the blades of a strip of grass stand, out to its far edge.
const swath = ({ path: [a, b], from = 0, to = 0.6 }) => {
  const F = front(flat(a), flat(b));
  return Array.from({ length: 101 }, (_, i) => [from, (from + to) / 2, to].map((out) => { const [x, , z] = F.at((F.long * i) / 100, out, 0); return [x, z]; })).flat();
};
const sown = {
  meadow: (item) => meadowSpots({ ...item, path: item.path.map(flat) }).map(({ at }) => dryAt(at) - CLUMP),
  grass: (item) => swath(item).map((at) => dryAt(at) - CLUMP),
  clutter: (item) => {
    const mesh = RIVERSIDE.clutter({ ...item, path: item.path.map(flat) });
    return Array.from({ length: mesh.length / 10 }, (_, i) => dryAt([mesh[i * 10], mesh[i * 10 + 2]]));
  },
};

test('no trunk of the next street stands in the creek', () => {
  const nearest = nextTrunks.map((item) => [item.name, Math.min(...item.path.map(dry))]);
  assert.ok(nearest.some(([, d]) => d < 1.5), 'the street does come to the water');
  assert.deepEqual(nearest.filter(([, d]) => d < BANK).map(([name, d]) => `${name} ${d.toFixed(2)}`), []);
});

test('no meadow, strip of grass or thing lying about reaches into the creek', () => {
  const wet = creekStreet.flatMap((l) => l.items.flatMap((item, k) => (SPREAD.includes(item.kind)
    ? [[`${l.id} ${k} ${item.kind}`, sown[item.kind](item).filter((d) => d < 0).length]] : [])));
  assert.ok(wet.length > 20);
  assert.deepEqual(wet.filter(([, n]) => n), []);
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
