import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { STOPS, growthWeights, momentAt } from '../src/city/timeline.js';
import { EYE, LIMITS, eyeOf, flight, project, settle, toWorld, viewMatrix } from '../src/city/camera.js';
import { RELIEFS, shapeGround } from '../src/city/relief.js';
import { EVIDENCE, LEVELS } from '../src/evidence.js';
import { strings } from '../src/city/strings.js';

const root = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, root)));
const raw = (name, Type) => { const b = readFileSync(new URL(name, root)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const city = json('city.json');
const views = json('views.json');
const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);

test('stops run forward in time and blend into each other', () => {
  STOPS.slice(1).forEach((s, i) => assert.ok(s.year > STOPS[i].year));
  STOPS.forEach((s, i) => ['year', 'natural', 'sea', 'cool', 'wild', 'sand', 'ice', 'lava'].forEach((f) => near(momentAt(i)[f], s[f])));
  const ice = STOPS.findIndex((s) => s.id === 'iceAge');
  near(momentAt(ice + 0.5).sea, (STOPS[ice].sea + STOPS[ice + 1].sea) / 2);
  assert.deepEqual(momentAt(99), momentAt(STOPS.length - 1));
});

test('growth weights add up to one and land on the map years', () => {
  const { years } = city.growth;
  [-19000, 1975, 1982, 1999, 2010, 2017, 2026].forEach((y) => near(growthWeights(y, years).reduce((a, b) => a + b), 1));
  years.forEach((y, i) => near(growthWeights(y, years)[i], 1));
});

test('the target sits in the middle of the screen', () => {
  const view = { x: 9000, z: 8000, distance: 1500, yaw: 130, pitch: 30 };
  const p = project(viewMatrix(view, eyeOf(view, () => 0), 1.6, 700), [view.x, EYE, view.z]);
  near(p.x, 0, 1e-3);
  near(p.y, 0, 1e-3);
  near(p.w, view.distance, 0.1);
});

test('east is to the right when looking north', () => {
  const view = { x: 9000, z: 8000, distance: 1500, yaw: 0, pitch: 30 };
  assert.ok(project(viewMatrix(view, eyeOf(view, () => 0), 1.6, 700), [9200, 0, 8000]).x > 0);
});

test('the eye never goes under the ground', () => {
  const hill = (x, z) => (z > 8000 ? 400 : 0);
  assert.equal(eyeOf({ x: 9000, z: 8000, distance: 800, yaw: 0, pitch: 2 }, hill)[1], 400 + EYE);
});

test('a flight starts and ends where asked, by the short way round', () => {
  const [a, b] = [{ x: 0, z: 0, distance: 900, yaw: 350, pitch: 10 }, { x: 8000, z: 100, distance: 1200, yaw: 10, pitch: 30 }];
  const { at } = flight(a, b);
  Object.keys(a).forEach((k) => near(at(0)[k], a[k], 1e-6));
  ['x', 'z', 'distance', 'pitch'].forEach((k) => near(at(1)[k], b[k], 1e-6));
  near(settle(at(1), city).yaw, 10, 1e-6);
  near(settle(at(0.5), city).yaw, 0, 1e-6);
  assert.ok(at(0.5).distance > b.distance);
});

test('every place is inside the model and within the camera limits', () => {
  views.forEach((v) => {
    const at = toWorld(city, v);
    const { id, lon, lat, ...rest } = v;
    assert.deepEqual(settle({ ...rest, ...at }, city), { ...rest, ...at });
    assert.ok(v.distance >= LIMITS.near);
  });
});

test('both languages name every place and stop', () => {
  Object.values(strings).forEach((t) => {
    assert.deepEqual(Object.keys(t.names), views.map((v) => v.id));
    assert.deepEqual(Object.keys(t.stops), STOPS.map((s) => s.id));
    STOPS.forEach((s) => assert.ok(LEVELS[s.evidence] && t.tags[s.id]));
  });
  assert.deepEqual(Object.keys(strings.pt), Object.keys(strings.en));
});

test('data files match their description', () => {
  assert.equal(raw('ground.bin', Int16Array).length, city.ground.cols * city.ground.rows);
  assert.equal(raw('growth.bin', Uint8Array).length, city.growth.cols * city.growth.rows * (city.growth.years.length - 1));
  assert.equal(raw('buildings.bin', Uint16Array).length, city.buildings * 8);
  assert.equal(raw('roads.bin', Uint16Array).length, city.roads * 6);
  ['today.webp', 'before.webp', 'y1975.webp', 'y2000.webp'].forEach((f) => assert.ok(statSync(new URL(f, root)).size > 1e5));
});

test('roads opened after 2000 are dated', () => {
  const r = raw('roads.bin', Uint16Array);
  const opened = Array.from({ length: city.roads }, (_, i) => r[i * 6 + 5]);
  assert.deepEqual([...new Set(opened)].sort(), [0, 2010, 2022, 2023]);
  assert.ok(opened.filter((y) => !y).length > city.roads / 2);
});

test('the ground knows its landmarks', () => {
  const ground = raw('ground.bin', Int16Array);
  const at = (lon, lat) => {
    const p = toWorld(city, { lon, lat });
    return ground[Math.floor((p.z / city.depth) * city.ground.rows) * city.ground.cols + Math.floor((p.x / city.width) * city.ground.cols)] / 10;
  };
  assert.ok(at(-45.4014, -23.609) > 280, 'Morro Santo Antônio');
  assert.ok(at(-45.4113, -23.6217) > 0 && at(-45.4113, -23.6217) < 15, 'downtown');
  assert.ok(at(-45.36, -23.68) < -5, 'the bay');
});

test('the city only grows', () => {
  const b = raw('buildings.bin', Uint16Array);
  const born = Array.from({ length: city.buildings }, (_, i) => b[i * 8 + 6] % 4096);
  const standing = city.growth.years.map((y) => born.filter((v) => v <= y).length);
  standing.slice(1).forEach((n, i) => assert.ok(n > standing[i]));
  assert.equal(standing.at(-1), city.buildings);
});

test('a point close to the eye is drawn even on high ground', () => {
  const high = () => 900;
  const view = { x: 9000, z: 8000, distance: 14, yaw: 0, pitch: -4 };
  const eye = eyeOf(view, high);
  const m = viewMatrix(view, eye, 1.6, eye[1] - 900);
  const [x, y, z] = [eye[0], eye[1], eye[2] - 2];
  const depth = m[2] * x + m[6] * y + m[10] * z + m[14];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  assert.ok(depth > -w && depth < w);
});

test('invented ground is only used before today\'s relief, always as a hypothesis, and is the same every time', () => {
  const grid = { cols: 96, rows: 64, width: city.width, depth: city.depth };
  const used = STOPS.filter((s) => s.relief);
  used.forEach((s) => { assert.ok(s.year < -1e6); assert.equal(s.evidence, 'hypothesis'); });
  assert.deepEqual(used.map((s) => s.relief).sort(), Object.keys(RELIEFS).sort());
  Object.keys(RELIEFS).forEach((id) => {
    const ground = shapeGround(id, grid);
    assert.ok(ground.every((h) => h > -100 && h < 3000));
    assert.deepEqual(ground, shapeGround(id, grid));
  });
});

test('the young range leaves sea to the southeast and mountains over the bay', () => {
  assert.ok(RELIEFS.youngRange(32, 22.5) < 0);
  const bay = Array.from({ length: 40 }, (_, i) => RELIEFS.youngRange(17 + i / 10, 11));
  assert.ok(Math.max(...bay) > 100);
});

test('the shore has towers and the city behind it stays low', () => {
  const b = raw('buildings.bin', Uint16Array);
  const tall = Array.from({ length: city.buildings }, (_, i) => b[i * 8 + 5] / 100).sort((x, y) => x - y);
  assert.ok(tall.at(-1) > 40 && tall.filter((h) => h > 25).length > 100);
  assert.ok(tall[Math.floor(tall.length / 2)] < 8);
});

test('wind and waves are labeled at every time that shows them', () => {
  const named = (id, source) => EVIDENCE.city[id].some((c) => c.source?.[0].includes(source));
  ['chicxulub', 'iceAge', 'highSea', 'tupi', 'y1975', 'y2000', 'today'].forEach((id) => assert.ok(named(id, 'NCEP'), id));
  ['highSea', 'tupi', 'y1975', 'y2000', 'today'].forEach((id) => assert.ok(named(id, 'GMRT'), id));
});
