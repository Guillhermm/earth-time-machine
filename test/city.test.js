import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { STOPS, growthWeights, momentAt } from '../src/city/timeline.js';
import { EYE, LIMITS, castRay, eyeOf, flight, levelHit, project, rayThrough, settle, toWorld, viewMatrix, zoomAbout } from '../src/city/camera.js';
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

const flat = () => 0;
const screenOf = (view, point, aspect = 1.6) => project(viewMatrix(view, eyeOf(view, flat), aspect, 700), [point.x, point.y ?? 0, point.z]);

test('the ray through a point of the screen lands where that point is drawn', () => {
  const view = { x: 9000, z: 8000, distance: 900, yaw: 70, pitch: 25 };
  [[0.3, -0.4], [-0.8, 0.1], [0, -0.9]].forEach(([sx, sy]) => {
    const hit = castRay(eyeOf(view, flat), rayThrough(view, 1.6, sx, sy), flat);
    near(hit.y, 0, 0.01);
    const p = screenOf(view, hit);
    near(p.x, sx, 1e-3);
    near(p.y, sy, 1e-3);
  });
  const level = { ...view, pitch: 8 };
  assert.equal(castRay(eyeOf(level, flat), rayThrough(level, 1.6, 0, 0.95), flat), null);
});

test('a ray stops on top of a hill, not under it', () => {
  const hill = (x) => Math.max(0, (x - 9000) * 0.5);
  const view = { x: 9200, z: 8000, distance: 600, yaw: 90, pitch: 20 };
  const hit = castRay(eyeOf(view, hill), rayThrough(view, 1.6, 0, 0), hill);
  near(hit.y, hill(hit.x), 0.05);
  assert.ok(hit.x > 9200 && hit.x < 9210);
});

test('dragging keeps the ground that was grabbed under the pointer', () => {
  let view = { x: 9000, z: 8000, distance: 400, yaw: 200, pitch: 35 };
  const grabbed = castRay(eyeOf(view, flat), rayThrough(view, 1.6, -0.2, -0.3), flat);
  [[0.1, -0.5], [0.4, 0.05], [-0.2, -0.3]].forEach(([sx, sy]) => {
    const to = levelHit(eyeOf(view, flat), rayThrough(view, 1.6, sx, sy), grabbed.y, 3200);
    view = { ...view, x: view.x + grabbed.x - to.x, z: view.z + grabbed.z - to.z };
    const p = screenOf(view, grabbed);
    near(p.x, sx, 1e-3);
    near(p.y, sy, 1e-3);
  });
  near(view.x, 9000, 1e-6);
  near(view.z, 8000, 1e-6);
});

test('a drag toward the horizon moves the view a bounded amount', () => {
  const view = { x: 9000, z: 8000, distance: 14, yaw: 0, pitch: -4 };
  const to = levelHit(eyeOf(view, flat), rayThrough(view, 1.6, 0, 0.5), 0, 400);
  assert.ok(Math.hypot(to.x - view.x, to.z - view.z) < 420);
});

test('zooming keeps the point under the pointer still', () => {
  const view = { x: 9000, z: 8000, distance: 1200, yaw: 40, pitch: 30 };
  const point = castRay(eyeOf(view, flat), rayThrough(view, 1.6, 0.5, -0.3), flat);
  [0.6, 1.4].forEach((factor) => {
    const next = { ...view, ...zoomAbout(view, point, factor) };
    near(next.distance, view.distance * factor, 1e-6);
    const p = screenOf(next, point);
    near(p.x, 0.5, 5e-3);
    near(p.y, -0.3, 5e-3);
  });
  assert.deepEqual(zoomAbout(view, null, 0.5), { distance: 600 });
});

test('at the closest distance the wheel walks on instead of stopping', () => {
  const view = { x: 9000, z: 8000, distance: LIMITS.near, yaw: 90, pitch: 5 };
  const ahead = zoomAbout(view, { x: 9200, z: 8000 }, 0.8);
  near(ahead.distance, LIMITS.near);
  assert.ok(ahead.x > view.x + 1 && Math.abs(ahead.z - view.z) < 1e-9);
  const back = zoomAbout(view, { x: 9200, z: 8000 }, 1.25);
  assert.ok(back.distance > view.distance && back.x < view.x);
  const far = { ...view, distance: LIMITS.far };
  near(zoomAbout(far, { x: 9200, z: 8000 }, 1.25).distance, LIMITS.far);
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

test('one-way roads are stored an odd number of centimeters wide, and only they paint a white middle line', async () => {
  const r = raw('roads.bin', Uint16Array);
  const wide = Array.from({ length: city.roads }, (_, i) => r[i * 6 + 4]);
  const oneWay = wide.filter((w) => w % 2);
  // The two-way roads keep whole meters.
  assert.ok(wide.every((w) => w % 100 < 4), 'whole meters, plus the marks');
  assert.ok(oneWay.length > 2000 && oneWay.length < city.roads / 5, `${oneWay.length}`);
  // The avenue along the Praia das Palmeiras is two one-way roads.
  const [x, z] = [((-45.4307 - city.west) / (city.east - city.west)) * 65535, ((city.north + 23.664) / (city.north - city.south)) * 65535];
  const near = Array.from({ length: city.roads }, (_, i) => i).filter((i) => Math.hypot((r[i * 6] - x) * city.width, (r[i * 6 + 1] - z) * city.depth) / 65535 < 60);
  assert.ok(near.length && near.every((i) => r[i * 6 + 4] % 2 === 1));
  const { ROAD_VERTEX, ROAD_FRAGMENT } = await import('../src/city/shaders.js');
  assert.match(ROAD_VERTEX, /float code = floor\(wideOpen\.x \* 65535\.0 \+ 0\.5\);\s+oneWay = mod\(code, 2\.0\)/);
  assert.match(ROAD_FRAGMENT, /oneWay > 0\.5 \? vec3\(0\.86, 0\.86, 0\.84\)/);
});

test('the rows on the Tabatinga headland are white, as the drone video of 2026 shows them', async () => {
  const { BUILDING_FRAGMENT } = await import('../src/city/shaders.js');
  const line = BUILDING_FRAGMENT.split('\n').find((l) => l.includes('if (trait.y > 1.5) wall ='));
  const colors = [...line.matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map((m) => m.slice(1).map(Number));
  colors.forEach((c) => assert.ok(Math.min(...c) > 0.8 && Math.max(...c) - Math.min(...c) < 0.08, c.join(' ')));
});

test('no shader builds an array with a constructor, which the Mali driver of Android phones refuses as having no precision', async () => {
  const shaders = [await import('../src/city/shaders.js'), await import('../src/planet/shaders.js')];
  shaders.forEach((all) => Object.entries(all).filter(([, v]) => typeof v === 'string').forEach(([name, text]) => {
    assert.doesNotMatch(text, /\b(float|int|uint|bool|[iub]?vec[234]|mat[234])\s*\[\s*\w*\s*\]\s*\(/, name);
  }));
});
