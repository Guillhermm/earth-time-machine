import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NOTCH_CUTS, NOTCH_DEPTH, UNCUT, notchMask, notchTile, notched, readNotch } from '../src/city/notch.js';
import { surfaceAt } from '../src/city/relief.js';
import { coverOf } from '../src/city/rocks.js';
import { TERRAIN_VERTEX } from '../src/city/shaders.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = json('city.json');
const { width, depth, ground: { cols, rows } } = city;
const ground = Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10);
const shore = raw('shore.bin', Uint16Array);
const squares = readNotch(raw('notch.bin', Uint16Array));

test('seaward of the waterline of the Tabatinga headland the drawn ground does not stand out of the sea', () => {
  let [before, after] = [0, 0];
  coverOf(json('rocky.json'), shore, city).forEach((cover, n) => {
    if (!cover || cover.kind === 'sand' || cover.kind === 'ledge') return;
    const [x, z, a] = [(shore[n * 3] / 65535) * width, (shore[n * 3 + 1] / 65535) * depth, (shore[n * 3 + 2] / 65535) * Math.PI * 2];
    for (let out = cover.waterline + 2; out < cover.waterline + 20; out += 2) {
      const [across, down] = [((x + Math.cos(a) * out) / width) * cols - 0.5, ((z + Math.sin(a) * out) / depth) * rows - 0.5];
      const h = surfaceAt(ground, cols, rows, across, down, 0);
      before = Math.max(before, h);
      after = Math.max(after, notched(squares, across, down, h));
    }
  });
  assert.ok(before > 5, `the grid alone stands only ${before} m high`);
  assert.ok(after <= 0.5, `${after} m`);
});

test('the cut leaves the rest of the ground, what is under the sea, and never takes more than its depth', () => {
  const [{ i, j }] = squares.values();
  const low = new Map([['3 4', { i: 3, j: 4, caps: new Float32Array((NOTCH_CUTS + 1) ** 2) }]]);
  assert.equal(notched(low, 3.5, 4.5, 6), 0);
  assert.equal(notched(low, 3.5, 4.5, 25), 25 - NOTCH_DEPTH);
  assert.equal(notched(low, 3.5, 4.5, -2), -2);
  assert.equal(notched(low, 3.5, 4.5, 7, 12), 7);
  assert.equal(notched(low, 5.5, 4.5, 6), 6);
  assert.equal(notchMask(squares, cols, rows)[j * cols + i], 255);
});

// Two squares to a side, with the grid faces and then the four sides of the skirt, as tileMesh lays them.
const plain = (() => {
  const n = 2, points = [], faces = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) points.push(x, y, 0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * 3 + x; faces.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  [...[0, 1].map((i) => [i, 0, i + 1, 0]), ...[0, 1].map((i) => [i, n, i + 1, n]), ...[0, 1].map((i) => [0, i, 0, i + 1]), ...[0, 1].map((i) => [n, i, n, i + 1])].forEach(([ax, ay, bx, by]) => {
    const s = points.length / 3;
    points.push(ax, ay, 0, bx, by, 0, ax, ay, 1, bx, by, 1);
    faces.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
  });
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
})();

test('a cut square is drawn finer, and no part of its plain self is left, its skirt included', () => {
  const corner = new Map([['11 20', { i: 11, j: 20, caps: new Float32Array((NOTCH_CUTS + 1) ** 2) }]]);
  const { points, faces } = notchTile(plain, corner, 10, 20, 2);
  for (let k = 0; k < faces.length; k += 3) {
    const at = [0, 1, 2].map((v) => [...points.subarray(faces[k + v] * 4, faces[k + v] * 4 + 4)]);
    const [x, y] = [0, 1].map((axis) => (at[0][axis] + at[1][axis] + at[2][axis]) / 3);
    if (x >= 1 && y <= 1) assert.ok(at.every((p) => p[3] === 0), 'a plain face over the cut square');
    else assert.ok(at.every((p) => p[3] === UNCUT));
  }
  // Three squares keep two faces each, the fine one has 2 to a cell, and 8 lengths of skirt have 2.
  assert.equal(faces.length / 3, 6 + 2 * NOTCH_CUTS ** 2 + 6 * 2 + 2 * 2 * NOTCH_CUTS);
  assert.equal(notchTile(plain, corner, 30, 20, 2), null);
});

test('the shaders, the tool and the script cut by the same rule', () => {
  const tool = readFileSync(new URL('../tools/build_rocky.py', import.meta.url), 'utf8');
  assert.match(tool, new RegExp(`CUTS, FLAT, STEEP, DEPTH = ${NOTCH_CUTS}, 5\\.0, 1\\.5, ${NOTCH_DEPTH}\\.0`));
  assert.match(TERRAIN_VERTEX, /1\.5 \* max\(bankAt\(p \/ span\)\.x - 5\.0, 0\.0\)\), h - 10\.0\)/);
});
