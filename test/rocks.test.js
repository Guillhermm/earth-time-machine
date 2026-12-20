import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ballMesh, drops, layRocks, stain, strikes } from '../src/city/rocks.js';
import { plantPalms } from '../src/city/palms.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const { west, east, north, south, width, depth, ground: { cols, rows } } = JSON.parse(readFileSync(new URL('city.json', folder)));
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
  const styled = Array.from({ length: b.length / 8 }, (_, i) => b.subarray(i * 8, i * 8 + 8)).filter((r) => r[6] >= 4096 && r[6] < 3 * 4096);
  const crest = styled.filter((r) => Math.floor(r[6] / 4096) === 1);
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
