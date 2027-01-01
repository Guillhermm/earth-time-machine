import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coverage, cutWalks, walkSets, walkShelf } from '../src/city/walks.js';
import { placeLandmarks } from '../src/city/landmarks.js';
import { streetscape } from '../src/city/street.js';
import { ROAD_FRAGMENT, TERRAIN_FRAGMENT, PAST } from '../src/city/shaders.js';
import { compile } from './glsl.js';

const data = (name) => readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
const city = JSON.parse(data('city.json'));
const file = data('roads.bin');
const roads = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const streets = placeLandmarks(JSON.parse(data('landmarks.json')), city).filter((one) => one.model === 'street');
const triangles = streets.flatMap((one) => coverage(Float32Array.from(streetscape(one).floor), one));
const { rows, pieces } = cutWalks(roads, city, triangles);

// Looked up by square meter, to ask what lies under a point.
const under = new Map();
for (let t = 0; t < triangles.length; t += 6) {
  const [ax, az, bx, bz, cx, cz] = triangles.slice(t, t + 6);
  for (let z = Math.floor(Math.min(az, bz, cz)); z <= Math.max(az, bz, cz); z++) {
    for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) (under.get(`${x} ${z}`) ?? under.set(`${x} ${z}`, []).get(`${x} ${z}`)).push([ax, az, bx, bz, cx, cz]);
  }
}
const covered = (x, z) => (under.get(`${Math.floor(x)} ${Math.floor(z)}`) ?? []).some(([ax, az, bx, bz, cx, cz]) => {
  const side = (px, pz, qx, qz) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  const [a, b, c] = [side(ax, az, bx, bz), side(bx, bz, cx, cz), side(cx, cz, ax, az)];
  return (a > 1e-6 && b > 1e-6 && c > 1e-6) || (a < -1e-6 && b < -1e-6 && c < -1e-6);
});

// How many points of a stretch of sidewalk, as wide as the map draws it, lie over modeled ground.
const over = (ax, az, bx, bz, wide) => {
  const long = Math.hypot(bx - ax, bz - az);
  const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
  const half = wide / 2 + 1.8;
  let found = 0;
  for (let s = 0.05; s < long; s += 0.25) {
    for (let v = -half + 0.05; v < half; v += 0.25) if (covered(ax + dx * s - dz * v, az + dz * s + dx * v)) found++;
  }
  return found;
};
const [sx, sz] = [city.width / 65535, city.depth / 65535];
const near = (x, z) => streets.some((one) => Math.hypot(x - one.x, z - one.z) < 250);

test('no sidewalk of the map lies over the ground a modeled street lays', () => {
  assert.ok(triangles.length > 600 && rows.length > 0 && pieces.length > 0);
  const cut = new Set(rows);
  let before = 0;
  for (let k = 0; k < roads.length; k += 6) {
    if (!near(roads[k] * sx, roads[k + 1] * sz)) continue;
    const stretch = [roads[k] * sx, roads[k + 1] * sz, roads[k + 2] * sx, roads[k + 3] * sz, roads[k + 4] / 100];
    if (cut.has(k / 6)) before += over(...stretch);
    else assert.equal(over(...stretch), 0, `the uncut row ${k / 6}`);
  }
  assert.ok(before > 1000, 'the rows that were cut did lie over it');
  for (let i = 0; i < pieces.length; i += 8) {
    const [ax, az, bx, bz, wide] = pieces.slice(i, i + 5);
    assert.equal(over(ax * city.width, az * city.depth, bx * city.width, bz * city.depth, wide * 655.35), 0, `piece ${i / 8}`);
  }
});

test('a cut sidewalk ends square in a short ramp into the soil, and leaves no loose slab', () => {
  // A road running east across a square of modeled ground, and a second one far away.
  const flat = { width: 655.35, depth: 655.35 };
  const rows = Uint16Array.from([1000, 1000, 21000, 1000, 700, 1990, 1000, 30000, 21000, 30000, 700, 1990]);
  const square = [99, 5, 101, 5, 101, 15, 99, 5, 101, 15, 99, 15];
  const cut = cutWalks(rows, flat, square);
  assert.deepEqual(cut.rows, [0]);
  const laid = Array.from({ length: cut.pieces.length / 8 }, (_, i) => [...cut.pieces.slice(i * 8, i * 8 + 8)]).map(([ax, , bx, , , , a, b]) => [ax * 655.35, bx * 655.35, a, b]);
  assert.deepEqual(laid.map(([, , a, b]) => [a, b]), [[0, 0], [0, 1], [1, 0], [0, 0]], 'a road that leads nowhere else keeps its own ends');
  assert.ok(Math.abs(laid[1][1] - 98.7) < 0.01 && Math.abs(laid[1][1] - laid[1][0] - 0.7) < 0.01 && Math.abs(laid[2][0] - 101.3) < 0.01);
  // Ground that leaves only a stub past it: nothing of the stub is drawn.
  const short = Uint16Array.from([1000, 1000, 1400, 1000, 700, 1990]);
  assert.equal(cutWalks(short, flat, [11, 5, 12, 5, 12, 15]).pieces.length, 0);
});

test('only the rows near the ground are cut, and none with no ground at all', () => {
  assert.ok(rows.length < 200);
  assert.deepEqual(cutWalks(roads, city, []), { rows: [], pieces: new Float32Array() });
});

test('each year gets the cut of the streets standing in it, once the worker has made it', () => {
  const laid = [{ from: 2016, to: Infinity, triangles: [1] }, { from: 2021.15, to: Infinity, triangles: [2] }, { from: 2021.15, to: Infinity, triangles: [3] }];
  const sets = walkSets(laid);
  assert.deepEqual(sets.map(([, ground]) => [...ground]), [[1], [1, 2, 3]]);
  const uploaded = [];
  const shelf = walkShelf(laid, (cut) => { uploaded.push(cut); return `held ${cut}`; });
  assert.equal(shelf.in(2026), null, 'not made yet');
  sets.forEach(([key, ground]) => shelf.add(key, ground.join()));
  assert.deepEqual([2000, 2018, 2026, 2018].map(shelf.in), [null, 'held 1', 'held 1,2,3', 'held 1']);
  assert.deepEqual(uploaded, ['1', '1,2,3']);
});

test('the sidewalk worker answers each set with its own cut', async () => {
  const posted = [];
  globalThis.postMessage = (message) => posted.push(message);
  globalThis.onmessage = null;
  await import('../src/city/walk-worker.js');
  const laid = [{ from: 2016, to: Infinity, triangles }];
  globalThis.onmessage({ data: { roads: roads.slice(), size: city, laid } });
  delete globalThis.onmessage;
  delete globalThis.postMessage;
  assert.deepEqual(posted.filter(({ done }) => !done).map(({ key, rows: cut, pieces: drawn }) => [key, cut, drawn]), [['2016 Infinity', rows, pieces]]);
});

test('the lots the ground shader paves and leaves green do not end along ruled lines', () => {
  const line = TERRAIN_FRAGMENT.match(/vec2 torn = [^\n]*;/)[0];
  const noise = (p) => { const v = Math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453; return v - Math.floor(v); };
  const { run } = compile(TERRAIN_FRAGMENT, [], { noise });
  // How far east a lot's edge at x = 60 m is found, at places along it.
  const edge = Array.from({ length: 40 }, (_, k) => {
    for (let x = 57; x < 63; x += 0.05) if (run(line, { spot: [x, 0, k * 0.5] }, ['torn']).torn[0] >= 60) return x;
    return 63;
  });
  assert.ok(Math.max(...edge) - Math.min(...edge) > 0.8, `${Math.min(...edge)} to ${Math.max(...edge)}`);
  assert.match(TERRAIN_FRAGMENT, /floor\(torn \/ 6\.0\)/);
});

test('the scene draws the cut copy and the pieces in the sidewalk pass, near the eye only, and the roads as they were', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  const code = scene.slice(scene.indexOf('if (moment.natural < 1) {'), scene.indexOf("lap('roads');"));
  const road = { array: 'roads', held: 'all', count: 6 };
  const drawn = [];
  let [walk, array] = [0, null];
  const given = {
    moment: { natural: 0, year: 2026 }, clearance: 2, eye: [0, 2, 0], road,
    strips: { array: 'strips', held: 'all', count: 24 }, highway: ['highway'],
    roadCells: { blocks: [{ ball: [10, 0, 10, 40], run: 'near' }, { ball: [3000, 0, 0, 40], run: 'far' }] },
    roadJoints: 'joints', source: { PAST }, programs: {}, use: () => (name) => name, blend: (paint) => paint(), shown: () => true,
    runsOf: (blocks, keep) => blocks.filter(keep).map((block) => block.run),
    walksIn: (year) => (year >= 2021 ? { held: 'cut', pieces: { array: 'pieces', count: 6, many: 3 } } : null),
    gl: { uniform1f: (name, value) => { if (name === 'walk') walk = value; }, bindVertexArray: (bound) => { array = bound; } },
    inRuns: (shape, runs) => drawn.push([walk, array, shape.held, ...runs]),
    scatter: (count, times) => drawn.push([walk, array, times]),
  };
  const draw = (changes) => {
    drawn.length = 0;
    const all = { ...given, ...changes };
    new Function(...Object.keys(all), `let at; ${code}`)(...Object.values(all));
    return drawn;
  };
  // The highway goes whole in each pass, its asphalt on the face cut into strips; its sidewalk and the past's earth do not.
  assert.deepEqual(draw({}), [
    [1, 'roads', 'cut', 'near'], [1, 'roads', 'cut', 'highway'], [1, 'pieces', 3],
    [0, 'roads', 'all', 'near', 'far'], [0, 'strips', 'all', 'highway'],
  ]);
  // In the past the earth goes under first (lay).
  assert.deepEqual(draw({ moment: { natural: 0, year: 2000 } }), [
    [0, 'roads', 'all', 'near', 'far'], [0, 'roads', 'all', 'highway'],
    [1, 'roads', 'all', 'near'], [1, 'roads', 'all', 'highway'],
    [0, 'roads', 'all', 'near', 'far'], [0, 'strips', 'all', 'highway'],
  ]);
});

test('earth tints only the ends that go under, never a sidewalk that was not cut', () => {
  const [, amount] = /vec3\(0\.38, 0\.30, 0\.20\).*?, (smoothstep\(0\.2, 0\.75, low.*)\);\n/.exec(ROAD_FRAGMENT);
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tint = (low, grain, across = 4) => new Function('low', 'noise', 'smoothstep', 'spot', 'lane', 'step', 'abs', `return ${amount}`)(low, () => grain, smoothstep, {}, { y: across, z: 7 }, (edge, x) => Number(x >= edge), Math.abs);
  [0, 0.5, 1].forEach((grain) => assert.equal(tint(0, grain), 0));
  assert.ok(tint(1, 0) > 0.9 && tint(1, 0, -4) > 0.9);
  assert.equal(tint(1, 1, 3), 0, 'none on the asphalt beside it');
});

test('a cut made again frees the one on the GPU and is uploaded anew', () => {
  const laid = [{ from: 2016, to: Infinity, triangles: [1] }];
  const freed = [];
  const shelf = walkShelf(laid, (cut) => `held ${cut}`, (held) => freed.push(held));
  shelf.add('2016 Infinity', 'first');
  shelf.add('2016 Infinity', 'first again');
  assert.deepEqual([shelf.in(2026), freed], ['held first again', []]);
  shelf.add('2016 Infinity', 'second');
  assert.deepEqual([shelf.in(2026), freed], ['held second', ['held first again']]);
});
