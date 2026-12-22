import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { COVERS, ballMesh, coverOf, drops, layRocks, offRock, stain, stainMap, strikes } from '../src/city/rocks.js';
import { plantPalms } from '../src/city/palms.js';
import { surfaceAt } from '../src/city/relief.js';
import { TERRAIN_FRAGMENT } from '../src/city/shaders.js';
import { compile } from './glsl.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const { west, east, north, south, width, depth, ground: { cols, rows } } = city;
const size = { cols, rows, width, depth };
const ground = Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10);
const shore = raw('shore.bin', Uint16Array);
const points = Array.from({ length: shore.length / 3 }, (_, i) => [(shore[i * 3] / 65535) * width, (shore[i * 3 + 1] / 65535) * depth, (shore[i * 3 + 2] / 65535) * Math.PI * 2]);
const nearest = (lon, lat) => {
  const [x, z] = [((lon - west) / (east - west)) * width, ((north - lat) / (north - south)) * depth];
  return Math.min(...points.map((p) => Math.hypot(p[0] - x, p[1] - z)));
};

test('headlands are rock and beaches are not', () => {
  assert.ok(nearest(-45.2932, -23.5744) < 60, 'west end of Tabatinga');
  assert.ok(nearest(-45.2771, -23.5806) < 120, 'east end of Tabatinga');
  assert.ok(nearest(-45.2836, -23.5722) > 300, 'Tabatinga beach');
  assert.ok(nearest(-45.4174, -23.634) > 300, 'Indaiá beach');
});

test('no rock stands in the mouth of the Rio Tabatinga', () => {
  assert.ok(nearest(-45.2775, -23.5788) > 30);
});

test('rock headings point at the water', () => {
  const at = (x, z) => ground[Math.min(rows - 1, Math.floor((z / depth) * rows)) * cols + Math.min(cols - 1, Math.floor((x / width) * cols))];
  const right = points.filter(([x, z, a]) => at(x + Math.cos(a) * 60, z + Math.sin(a) * 60) < at(x - Math.cos(a) * 60, z - Math.sin(a) * 60));
  assert.ok(right.length / points.length > 0.95, `${right.length} of ${points.length}`);
});

test('every rock is in the ball of its block, slabs first, and the stain covers the shore', () => {
  const { rocks, blocks, radius } = layRocks({ shore, ground, ...size });
  assert.equal(blocks.reduce((sum, b) => sum + b.count, 0), rocks.length / 8);
  assert.ok(rocks.every(Number.isFinite));
  blocks.forEach(({ first, slabs, count, x, z }) => {
    for (let i = first; i < first + count; i++) {
      assert.ok(Math.hypot(rocks[i * 8] - x, rocks[i * 8 + 2] - z) <= radius);
      assert.equal(rocks[i * 8 + 5] >= 1.8, i < first + slabs);
    }
  });
  const mask = stain({ shore, ...size });
  points.forEach(([x, z]) => assert.ok(mask[Math.floor((z / depth) * rows) * cols + Math.floor((x / width) * cols)] > 128));
});

const stretches = JSON.parse(readFileSync(new URL('rocky.json', folder)));
const covers = coverOf(stretches, shore, city);
const inBoxes = (rocks) => Array.from({ length: rocks.length / 8 }, (_, i) => rocks.subarray(i * 8, i * 8 + 8));

test('the Tabatinga headland is listed stretch by stretch, from the river mouth round to the Galhetas', () => {
  const listed = covers.flatMap((c, i) => (c ? [i] : []));
  assert.equal(listed.length, stretches.reduce((sum, s) => sum + (s.kind === 'belt' ? 0 : s.edge.length), 0), 'no point is in two stretches');
  listed.forEach((i) => assert.ok(Math.hypot(points[i][0] - ((-45.2785 - west) / (east - west)) * width, points[i][1] - ((north + 23.5845) / (north - south)) * depth) < 700));
  assert.deepEqual(new Set(stretches.map((s) => s.kind)), new Set(Object.keys(COVERS)));
});

test('a stretch that no longer fits the shore is refused', () => {
  const [first] = stretches;
  assert.throws(() => coverOf([{ ...first, edge: first.edge.slice(1) }], shore, city), /out of date/);
  assert.throws(() => coverOf([{ ...first, from: [-45.4, -23.6] }], shore, city), /no longer follows/);
  assert.throws(() => coverOf([{ ...first, kind: 'cliff' }], shore, city), /unknown cover/);
});

test('rocks off the headland are exactly those of the even belt', () => {
  const [plain, varied] = [{}, { covers }].map((more) => layRocks({ shore, ground, ...size, ...more }).rocks);
  const far = (r) => Math.hypot(r[0] - ((-45.2785 - west) / (east - west)) * width, r[2] - ((north + 23.5845) / (north - south)) * depth) > 900;
  const [a, b] = [plain, varied].map((rocks) => inBoxes(rocks).filter(far).map(String).sort());
  assert.ok(a.length > 20000);
  assert.deepEqual(b, a);
  // The headland keeps to the budget of the belt it replaces.
  assert.ok(varied.length <= plain.length, `${varied.length / 8} rocks against ${plain.length / 8}`);
});

test('the headland has sand without rock, forest nearly bare of it and boulders from fists to armchairs', () => {
  const only = (kind) => {
    const listed = covers.map((c) => (c?.kind === kind ? c : c && { ...c, slab: 0, big: 0, loose: 0 }));
    const none = covers.map((c) => c && { ...c, slab: 0, big: 0, loose: 0 });
    const without = new Set(inBoxes(layRocks({ shore, ground, ...size, covers: none }).rocks).map(String));
    const own = inBoxes(layRocks({ shore, ground, ...size, covers: listed }).rocks).filter((r) => !without.has(String(r)));
    return { own, each: own.length / covers.filter((c) => c?.kind === kind).length };
  };
  assert.equal(only('sand').own.length, 0);
  assert.ok(only('hidden').each < 1.2);
  const boulders = only('boulders');
  assert.ok(boulders.each > 4 * only('hidden').each, `${boulders.each}`);
  const halves = boulders.own.map((r) => r[6]).sort((a, b) => a - b);
  assert.ok(halves[0] < 0.4 && halves.at(-1) > 2, `${halves[0]} to ${halves.at(-1)}`);
});

test('the rocks of the headland stand at the drawn waterline, on the ground as it is drawn', () => {
  const near = covers.map((c) => c && { ...c, slab: 0, big: 0 });
  const bare = covers.map((c) => c && { ...c, slab: 0, big: 0, loose: 0 });
  const without = new Set(inBoxes(layRocks({ shore, ground, ...size, covers: bare }).rocks).map(String));
  const loose = inBoxes(layRocks({ shore, ground, ...size, covers: near }).rocks).filter((r) => !without.has(String(r)));
  assert.ok(loose.length > 700);
  loose.forEach(([x, y, z, , , up]) => {
    const floor = surfaceAt(ground, cols, rows, (x / width) * cols - 0.5, (z / depth) * rows - 0.5, 0);
    assert.ok(Math.abs(y - floor - up * 0.6) < 0.01, 'sunk or floating');
  });
});

test('the swell breaks on the headland only at the waterline where a rock stands', () => {
  const { rocks } = layRocks({ shore, ground, ...size, covers });
  const { list } = strikes({ shore, width, depth, covers, rocks });
  const stood = inBoxes(rocks);
  const hits = new Set(Array.from({ length: list.length / 4 }, (_, i) => `${list[i * 4].toFixed(1)} ${list[i * 4 + 1].toFixed(1)}`));
  let struck = 0;
  covers.forEach((c, n) => {
    if (!c || n % 2) return;
    const [x, z, a] = points[n];
    const [px, pz] = [x + Math.cos(a) * c.waterline, z + Math.sin(a) * c.waterline];
    if (!hits.has(`${Math.fround(px).toFixed(1)} ${Math.fround(pz).toFixed(1)}`)) return;
    struck += 1;
    assert.ok(stood.some((r) => Math.hypot(r[0] - px, r[2] - pz) - Math.max(r[4], r[6]) <= 2.01), `point ${n}`);
  });
  assert.ok(struck > 50, `${struck}`);
  // With no rock anywhere, none is left on the listed shore and the rest is as before.
  const listed = covers.filter((c, n) => c && n % 2 === 0).length;
  assert.equal(strikes({ shore, width, depth, covers }).list.length, strikes({ shore, width, depth }).list.length - listed * 4);
});

test('the paint of the rock varies by stretch and the sea is held off as before, except on sand', () => {
  const [plain, varied] = [{}, { covers }].map((more) => stain({ shore, ...size, ...more }));
  const both = stainMap({ shore, ...size, covers });
  const hold = both.filter((_, i) => i % 2);
  assert.deepEqual(both.filter((_, i) => i % 2 === 0), varied);
  // The middle of the longest sand, well away from the rock at either end.
  const cell = ([x, z]) => Math.floor((z / depth) * rows) * cols + Math.floor((x / width) * cols);
  assert.equal(covers[3350].kind, 'sand');
  assert.ok(plain[cell(points[3350])] > 200 && hold[cell(points[3350])] <= 0.25 * 255 + 1);
  // Under the forest the paint is faint and the hold is whole.
  assert.equal(covers[3452].kind, 'hidden');
  assert.ok(varied[cell(points[3452])] <= 0.5 * 255 && hold[cell(points[3452])] === plain[cell(points[3452])], `${varied[cell(points[3452])]}`);
});

test('no rock of the headland stands up the hill', () => {
  const bare = covers.map((c) => c && { ...c, slab: 0, big: 0, loose: -9 });
  const without = new Set(inBoxes(layRocks({ shore, ground, ...size, covers: bare }).rocks).map(String));
  const own = inBoxes(layRocks({ shore, ground, ...size, covers }).rocks).filter((r) => !without.has(String(r)));
  const floors = own.map(([x, , z]) => surfaceAt(ground, cols, rows, (x / width) * cols - 0.5, (z / depth) * rows - 0.5, 0));
  assert.ok(floors.length > 900 && Math.max(...floors) < 3, `${Math.max(...floors)}`);
});

// A made-up shore of points running south at x meters, the sea to the east, over ground 10 cells by 10.
const coast = (x, height, cover) => {
  const made = { cols: 10, rows: 10, width: 280, depth: 280 };
  const shoreAt = Uint16Array.from(Array.from({ length: 20 }, (_, i) => [(x / 280) * 65535, ((80 + i * 6) / 280) * 65535, 0]).flat());
  const flat = Float32Array.from({ length: 100 }, (_, i) => height(((i % 10) + 0.5) * 28));
  return inBoxes(layRocks({ shore: shoreAt, ground: flat, ...made, covers: Array(20).fill(cover) }).rocks);
};

test('rocks are set from the drawn waterline, not from the shore point', () => {
  const rocks = coast(100, () => 0, { kind: 'ledge', ...COVERS.ledge, waterline: 20 });
  const { inland, out } = COVERS.ledge;
  assert.ok(rocks.length > 100);
  rocks.forEach(([x]) => assert.ok(x > 120 - inland - 0.1 && x < 120 + out + 0.1, `${x}`));
});

test('where the ground climbs from the water a rock walks down to its foot, or is left out', () => {
  const slope = (x) => Math.max(0, (140 - x) * 0.5);
  const walked = coast(115, slope, { kind: 'ledge', ...COVERS.ledge, waterline: 0 });
  assert.ok(walked.length > 100);
  walked.forEach(([x]) => assert.ok(x > 133, `${x}`));
  assert.equal(coast(60, slope, { kind: 'ledge', ...COVERS.ledge, waterline: 0 }).length, 0);
});

// Before the ground was graded, the grid crossed sea level in steps, up to 20 m off the mapped coast.
test('the mapped waterline of the headland runs on low ground', () => {
  const unclamped = (x, z) => surfaceAt(ground, cols, rows, (x / width) * cols - 0.5, (z / depth) * rows - 0.5, -100);
  const rocky = covers.flatMap((c, n) => (c && c.kind !== 'sand' && n > 3321 - 200 * (n < 3311) ? [[n, c.waterline]] : []));
  const low = rocky.filter(([n, waterline]) => {
    const [x, z, a] = points[n];
    const h = unclamped(x + Math.cos(a) * waterline, z + Math.sin(a) * waterline);
    return h > -3 && h < 8;
  });
  assert.ok(rocky.length > 150 && low.length > 0.95 * rocky.length, `${low.length} of ${rocky.length}`);
});

test('the grading leaves the hill standing down to the shore of the headland', () => {
  const [cw, cd] = [width / cols, depth / rows];
  const beside = covers.flatMap((c, n) => {
    if (!c || c.kind === 'sand') return [];
    const [x, z, a] = points[n];
    const at = (out) => surfaceAt(ground, cols, rows, (x + Math.cos(a) * (c.waterline + out)) / cw - 0.5, (z + Math.sin(a) * (c.waterline + out)) / cd - 0.5, -100);
    return [at(-30)];
  });
  const tall = beside.filter((h) => h > 12).length;
  assert.ok(tall > 0.25 * beside.length, `${tall} of ${beside.length}`);
});

// The shader text is run here: by the grid alone the waterline of the headland was a staircase.
test('the map draws the waterline of the headland, a little way up the slope, and nowhere else', () => {
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const gpu = compile(TERRAIN_FRAGMENT, ['shoreGround'], { surveyed: 1, span: [width, depth], stony: 0, textureLod: () => [1, 1], distance });
  const at = (p, coarse, mapped) => gpu.shoreGround([p[0] / width, p[1] / depth], coarse, [mapped, 99, 0], 0)[0];
  const [on, off] = [gpu.HEADLAND, [gpu.HEADLAND[0] - 3000, gpu.HEADLAND[1]]];
  assert.ok(at(on, 3, -5) < 0 && at(off, 3, -5) === 3, 'water where the map says so, on ground a few meters high');
  assert.ok(at(on, 20, -5) === 20, 'the sea does not climb the hill');
  assert.ok(at(on, -2, 5) > 0, 'land where the map says so');
});

test('no palm of the beach stands on the rock of the headland', () => {
  const none = new Uint16Array(0);
  const cleared = offRock({ shore, width, depth, covers });
  const { palms } = plantPalms({ ground, ...size, buildings: none, roads: none, shore, cleared });
  assert.ok(cleared.length > 150);
  for (let i = 0; i < palms.length; i += 4) assert.ok(cleared.every((c) => Math.hypot(palms[i] - c.x, palms[i + 1] - c.z) > 45));
});

// tools/build_rocky.py repeats in Python what these decide, so `edge` in rocky.json is only as good as they are unchanged.
test('rocky.json is in step with what tools/build_rocky.py copies and reads', () => {
  const sha = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
  const shaders = readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8');
  const pieces = {
    shoreGround: shaders.match(/^float shoreGround\([\s\S]*?^}/m)[0],
    bankAt: shaders.match(/^vec3 bankAt\(.*$/m)[0],
    mask: [stain, stainMap, COVERS.sand.stain, COVERS.sand.reach].join('\n'),
    ...Object.fromEntries(['shore.bin', 'ground.bin', 'water.webp'].map((name) => [name, readFileSync(new URL(name, folder))])),
  };
  assert.deepEqual(Object.fromEntries(Object.entries(pieces).map(([name, piece]) => [name, sha(piece)])), {
    shoreGround: '75eda80142f94a33',
    bankAt: 'a7366cae7f548a9e',
    mask: '3990548c61a90579',
    'shore.bin': 'b040c8759cd35b7e',
    'ground.bin': '806802df2e3ef15e',
    'water.webp': 'a7ca7af61153982d',
  }, 'run tools/build_rocky.py (change it first if the shader or the mask did), then update this pin');
  const edges = stretches.flatMap((s) => s.edge);
  assert.ok(new Set(edges).size > 8 && edges.filter(Boolean).length > edges.length / 2, 'edge is nearly all one value: run tools/build_rocky.py');
});

test('palms keep off the rocks', () => {
  const none = new Uint16Array(0);
  const { palms } = plantPalms({ ground, ...size, buildings: none, roads: none, shore });
  const some = points.filter((_, i) => i % 40 === 0);
  for (let i = 0; i < palms.length; i += 4) some.forEach((p) => assert.ok(Math.hypot(palms[i] - p[0], palms[i + 1] - p[1]) > 29));
});

test('the ball is closed and round', () => {
  assert.equal(ballMesh(2).length, 20 * 16 * 9);
  const b = ballMesh(1);
  for (let i = 0; i < b.length; i += 3) assert.ok(Math.abs(Math.hypot(b[i], b[i + 1], b[i + 2]) - 1) < 1e-6);
});

test('the rows on the Tabatinga headland stand on the hill, not on top of themselves', () => {
  const b = raw('buildings.bin', Uint16Array);
  const styled = Array.from({ length: b.length / 8 }, (_, i) => b.subarray(i * 8, i * 8 + 8)).filter((r) => Math.floor(r[6] / 4096) === 1);
  const crest = styled;
  assert.equal(crest.length, 32);
  styled.forEach((r) => assert.equal(r[6] % 4096, 2003));
  const heights = crest.map((r) => ground[Math.floor((r[1] / 65535) * rows) * cols + Math.floor((r[0] / 65535) * cols)]);
  assert.ok(Math.max(...heights) < 34 && Math.max(...heights) > 22, `${Math.max(...heights)}`);
});

test('the swell hits all along the rock, and nowhere else', () => {
  const { list, blocks, radius } = strikes({ shore, ...size });
  assert.equal(blocks.reduce((sum, b) => sum + b.count, 0), list.length / 4);
  assert.ok(Math.abs(list.length / 4 - points.length / 2) <= 1);
  blocks.forEach(({ first, count, x, z }) => {
    for (let i = first; i < first + count; i++) assert.ok(Math.hypot(list[i * 4] - x, list[i * 4 + 1] - z) <= radius);
  });
  const mesh = drops(5);
  assert.equal(mesh.length, 5 * 18);
  assert.equal(new Set(mesh.filter((_, i) => i % 3 === 2)).size, 5);
});

test('the warm tone of the rock covers the whole listed headland and nothing of the next beach', () => {
  const shaders = readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8');
  const [, full] = shaders.match(/smoothstep\(750\.0, ([\d.]+), distance\(p\.xz, HEADLAND\)/).map(Number);
  const [, x, z] = shaders.match(/const vec2 HEADLAND = vec2\(([\d.]+), ([\d.]+)\);/).map(Number);
  covers.forEach((c, i) => c && assert.ok(Math.hypot(points[i][0] - x, points[i][1] - z) <= full, `point ${i}`));
  assert.ok(Math.hypot(((-45.2932 - west) / (east - west)) * width - x, ((north + 23.5744) / (north - south)) * depth - z) > 750);
});

test('the south beach of the river mouth keeps the rocks of the even belt, big boulders included', () => {
  const city = JSON.parse(readFileSync(new URL('city.json', folder)));
  const bytes = readFileSync(new URL('shore.bin', folder));
  const shore = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const covers = coverOf(stretches, shore, city);
  const [x, z] = [((-45.2773 - city.west) / (city.east - city.west)) * city.width, ((city.north + 23.58) / (city.north - city.south)) * city.depth];
  const near = [];
  for (let n = 0; n < shore.length / 3; n++) if (Math.hypot((shore[n * 3] / 65535) * city.width - x, (shore[n * 3 + 1] / 65535) * city.depth - z) < 20) near.push(n);
  assert.ok(near.length > 4);
  near.forEach((n) => assert.equal(covers[n], undefined, `point ${n}`));
});
