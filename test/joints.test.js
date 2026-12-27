import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jointsOf } from '../src/city/joints.js';
import { ROAD_VERTEX } from '../src/city/shaders.js';

// A square of 65535 m, so that a number of roads.bin is a meter.
const size = { width: 65535, depth: 65535 };
const rows = (...list) => Uint16Array.from(list.flatMap(([ax, az, bx, bz, wide = 7, year = 0]) => [ax, az, bx, bz, wide * 100, year]));
const join = (...list) => jointsOf([{ table: rows(...list), stride: 6, unit: 1 }], size)[0];
// The two corners at one end of a stretch, as the vertex shader places them.
const corners = (joints, table, row, end, wide = table[row * 6 + 4] / 100) => [-0.5, 0.5].map((side) => [0, 1].map((axis) => table[row * 6 + 2 * end + axis] + joints[row * 4 + 2 * end + axis] * side * wide))
  .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
const same = (p, q, slack = 1e-3) => p.every((corner, i) => Math.hypot(corner[0] - q[i][0], corner[1] - q[i][1]) < slack);

test('two stretches that bend share both corners, whichever way each one runs', () => {
  for (const second of [[1100, 1000, 1180, 1060], [1180, 1060, 1100, 1000]]) {
    const table = rows([1000, 1000, 1100, 1000], second);
    const joints = join([1000, 1000, 1100, 1000], second);
    const end = second[0] === 1100 ? 0 : 1;
    assert.ok(same(corners(joints, table, 0, 1), corners(joints, table, 1, end)), `${second}`);
    // The edge stays half the width from each middle line: the bend neither pinches nor swells.
    corners(joints, table, 0, 1).forEach(([, z]) => assert.ok(Math.abs(Math.abs(z - 1000) - 3.5) < 1e-3, `${z}`));
    // The other ends stay square.
    assert.ok(same(corners(joints, table, 0, 0), [[1000, 996.5], [1000, 1003.5]]));
  }
});

test('a sidewalk, wider than its road, meets in the same way', () => {
  const list = [[1000, 1000, 1100, 1000], [1100, 1000, 1150, 1090]];
  const [table, joints] = [rows(...list), join(...list)];
  assert.ok(same(corners(joints, table, 0, 1, 10.6), corners(joints, table, 1, 0, 10.6)));
});

test('a side street meets a road that goes straight on without bending it', () => {
  const list = [[1000, 1000, 1100, 1000], [1100, 1000, 1200, 1000], [1100, 1000, 1100, 1100]];
  const [table, joints] = [rows(...list), join(...list)];
  assert.ok(same(corners(joints, table, 0, 1), [[1100, 996.5], [1100, 1003.5]]));
  assert.ok(same(corners(joints, table, 1, 0), [[1100, 996.5], [1100, 1003.5]]));
  assert.ok(same(corners(joints, table, 2, 0), [[1096.5, 1000], [1103.5, 1000]]));
});

test('a turn back on itself keeps square ends, and so does a sharp turn into a stretch too short for its slant', () => {
  const hairpin = [[1000, 1000, 1100, 1000], [1100, 1000, 1010, 1020]];
  assert.ok(same(corners(join(...hairpin), rows(...hairpin), 0, 1), [[1100, 996.5], [1100, 1003.5]]));
  const short = [[1000, 1000, 1100, 1000], [1100, 1000, 1104, 1003]];
  assert.ok(same(corners(join(...short), rows(...short), 0, 1), [[1100, 996.5], [1100, 1003.5]]) === false, 'long enough');
  const sharp = [[1000, 1000, 1100, 1000], [1100, 1000, 1099, 1003]];
  assert.ok(same(corners(join(...sharp), rows(...sharp), 0, 1), [[1100, 996.5], [1100, 1003.5]]));
});

test('a long stretch bending into a short one keeps its width from end to end', () => {
  const list = [[1000, 1000, 1100, 1000], [1100, 1000, 1101, 1001]];
  const [table, joints] = [rows(...list), join(...list)];
  assert.ok(same(corners(joints, table, 0, 1), corners(joints, table, 1, 0)), 'closed');
  corners(joints, table, 0, 1).forEach(([, z]) => assert.ok(Math.abs(Math.abs(z - 1000) - 3.5) < 1e-3, `${z}`));
});

test('a stretch that is not drawn bends nothing', () => {
  const list = [[1000, 1000, 1100, 1000], [1100, 1000, 1180, 1060, 7, 65535]];
  assert.ok(same(corners(join(...list), rows(...list), 0, 1), [[1100, 996.5], [1100, 1003.5]]));
});

test('a piece of a cut sidewalk joins the road it goes on into', () => {
  const kept = rows([1100, 1000, 1180, 1060]);
  const pieces = Float32Array.from([1000, 1000, 1100, 1000, 700, 0, 0, 0].map((v, i) => (i < 6 ? v / 65535 : v)));
  const [road, piece] = jointsOf([{ table: kept, stride: 6, unit: 1 }, { table: pieces, stride: 8, unit: 65535 }], size);
  const end = [-0.5, 0.5].map((side) => [1100 + piece[2] * side * 7, 1000 + piece[3] * side * 7]).sort((p, q) => p[0] - q[0]);
  assert.ok(same(end, corners(road, kept, 0, 0), 0.01));
});

test('on the streets of the city, every bend of two stretches of one width is closed', () => {
  const file = readFileSync(new URL('../data/city/caraguatatuba/roads.bin', import.meta.url));
  const city = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/city.json', import.meta.url)));
  const table = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const joints = jointsOf([{ table, stride: 6, unit: 1 }], city)[0];
  const nodes = new Map();
  for (let row = 0; row < table.length / 6; row++) {
    [0, 1].forEach((end) => {
      const id = `${table[row * 6 + 2 * end]} ${table[row * 6 + 2 * end + 1]}`;
      (nodes.get(id) ?? nodes.set(id, []).get(id)).push([row, end]);
    });
  }
  const meters = [city.width / 65535, city.depth / 65535];
  const at = ([row, end], side) => [0, 1].map((axis) => table[row * 6 + 2 * end + axis] * meters[axis] + joints[row * 4 + 2 * end + axis] * side * (table[row * 6 + 4] / 100));
  // How wide each stretch is drawn, across its own line, at each end.
  for (let row = 0; row < table.length / 6; row++) {
    const d = [0, 1].map((axis) => (table[row * 6 + 2 + axis] - table[row * 6 + axis]) * meters[axis]);
    const long = Math.hypot(...d);
    if (!long) continue;
    [0, 1].forEach((end) => {
      const across = (joints[row * 4 + 2 * end + 1] * d[0] - joints[row * 4 + 2 * end] * d[1]) / long;
      assert.ok(Math.abs(across - 1) < 0.02, `row ${row} end ${end}: ${across}`);
    });
  }
  let bends = 0, open = 0, sharp = 0;
  nodes.forEach((here) => {
    if (here.length !== 2 || table[here[0][0] * 6 + 4] !== table[here[1][0] * 6 + 4]) return;
    const [u, v] = here.map(([row, end]) => {
      const d = [0, 1].map((axis) => (table[row * 6 + 2 * (1 - end) + axis] - table[row * 6 + 2 * end + axis]) * meters[axis]);
      return d.map((c) => c / Math.hypot(...d));
    });
    const turn = Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1])))) * (180 / Math.PI);
    if (!(turn > 2 && turn < 133)) return;
    bends++;
    // Past a right angle a short stretch may keep its square ends.
    if (turn > 90) return void sharp++;
    const [a, b] = here.map((one) => [at(one, -0.5), at(one, 0.5)]);
    const gap = Math.min(Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) + Math.hypot(a[1][0] - b[1][0], a[1][1] - b[1][1]), Math.hypot(a[0][0] - b[1][0], a[0][1] - b[1][1]) + Math.hypot(a[1][0] - b[0][0], a[1][1] - b[0][1]));
    if (gap > 0.05) open++;
  });
  assert.ok(bends > 5000, `${bends}`);
  assert.equal(open, 0);
  assert.ok(sharp < bends / 50, `${sharp} of ${bends}`);
});

test('the road shader places its corners by the joint', () => {
  assert.match(ROAD_VERTEX, /layout\(location = 4\) in vec4 joint;/);
  assert.match(ROAD_VERTEX, /mix\(a, b, corner\.x\) \+ mix\(joint\.xy, joint\.zw, corner\.x\) \* corner\.z \* wide;/);
});
