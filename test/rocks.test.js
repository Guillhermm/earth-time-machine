import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COVERS, ballMesh, coverOf, drops, layRocks, stain, strikes } from '../src/city/rocks.js';
import { plantPalms } from '../src/city/palms.js';
import { surfaceAt } from '../src/city/relief.js';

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
  assert.equal(listed.length, stretches.reduce((sum, s) => sum + s.edge.length, 0), 'no point is in two stretches');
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

test('no swell breaks on the sand, and the ground there is not painted as rock', () => {
  const sand = covers.flatMap((c, i) => (c?.kind === 'sand' && i % 2 === 0 ? [i] : []));
  const [all, some] = [{}, { covers }].map((more) => strikes({ shore, width, depth, ...more }).list.length / 4);
  assert.equal(all - some, sand.length);
  const [plain, varied] = [{}, { covers }].map((more) => stain({ shore, ...size, ...more }));
  // The middle of the longest sand, well away from the rock at either end.
  const [x, z] = points[3350];
  const at = Math.floor((z / depth) * rows) * cols + Math.floor((x / width) * cols);
  assert.equal(covers[3350].kind, 'sand');
  assert.ok(plain[at] > 200 && varied[at] <= 0.25 * 255 + 1, `${plain[at]} ${varied[at]}`);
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
  const [, full, x, z] = shaders.match(/smoothstep\(750\.0, ([\d.]+), distance\(p\.xz, vec2\(([\d.]+), ([\d.]+)\)/).map(Number);
  covers.forEach((c, i) => c && assert.ok(Math.hypot(points[i][0] - x, points[i][1] - z) <= full, `point ${i}`));
  assert.ok(Math.hypot(((-45.2932 - west) / (east - west)) * width - x, ((north + 23.5744) / (north - south)) * depth - z) > 750);
});
