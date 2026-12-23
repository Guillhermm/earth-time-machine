import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NOTCH_CUTS, NOTCH_DEPTH, UNCUT, groundHeight, notchMask, notchTile, notched, readNotch, tileFor } from '../src/city/notch.js';
import { surfaceAt } from '../src/city/relief.js';
import { groundTiles } from '../src/city/cull.js';
import { coverOf } from '../src/city/rocks.js';
import { ROCK_VERTEX, TERRAIN_FRAGMENT, TERRAIN_VERTEX, TREE_VERTEX } from '../src/city/shaders.js';
import { compile } from './glsl.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = json('city.json');
const { width, depth, north, south, ground: { cols, rows } } = city;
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
});

const SIDE = NOTCH_CUTS + 1;
const eastward = Float32Array.from({ length: SIDE ** 2 }, (_, k) => k % SIDE);
const source = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('the caps of a square run east along its rows, and the shaders get each square by number', () => {
  const one = new Map([['3 4', { i: 3, j: 4, caps: eastward }]]);
  assert.equal(notched(one, 3.25, 4.75, 9), 2);
  const { mask, caps, wide } = notchMask(squares, cols, rows);
  assert.equal(wide, SIDE ** 2);
  [...squares.values()].forEach(({ i, j, caps: own }, n) => {
    assert.equal(mask[j * cols + i], n + 1);
    assert.deepEqual(caps.subarray(n * wide, (n + 1) * wide), own);
  });
  assert.equal(mask.filter(Boolean).length, squares.size);
});

test('the ground read by the camera is cut only while the shaders cut it', () => {
  const flat = new Float32Array(16).fill(8);
  const one = new Map([['1 1', { i: 1, j: 1, caps: new Float32Array(SIDE ** 2) }]]);
  const read = (sea, measured = true) => groundHeight(one, flat, 4, 4, 1.5, 1.5, sea, measured);
  assert.equal(read(0), 0);
  assert.equal(read(0.4), 0.4);
  assert.equal(read(3), 8);
  assert.equal(read(-120), 8);
  assert.equal(read(0, false), 8);
  assert.match(source('../src/city/scene.js'), /const heightAt = [^\n]*groundHeight\(notches/);
  assert.match(ROCK_VERTEX, /surveyed < 0\.5 && texelFetch\(stony/);
});

test('cut squares agree on every point they share, and stay on the grid beside a square left whole', () => {
  const seen = new Map();
  squares.forEach(({ i, j, caps }) => caps.forEach((cap, n) => {
    const [a, b] = [n % SIDE, Math.floor(n / SIDE)];
    const id = `${i * NOTCH_CUTS + a} ${j * NOTCH_CUTS + b}`;
    if (seen.has(id)) assert.equal(cap, seen.get(id), `squares disagree at ${id}`);
    seen.set(id, cap);
    const around = (k, at) => (at === 0 ? [k - 1, k] : at === NOTCH_CUTS ? [k, k + 1] : [k]);
    if (around(i, a).every((x) => around(j, b).every((y) => squares.has(`${x} ${y}`)))) return;
    const h = surfaceAt(ground, cols, rows, i + a / NOTCH_CUTS, j + b / NOTCH_CUTS, 0);
    assert.ok(cap >= h - 0.051, `a crack of ${h - cap} m at ${id}`);
  }));
});

test('the full tiles near the headland are drawn cut, and the coarse ones plain', () => {
  const [{ i, j }] = squares.values();
  const [cellX, cellZ] = [width / cols, depth / rows];
  const tiles = groundTiles({ cols, rows, cellX, cellZ, least: 64, eye: [i * cellX, 100, j * cellZ], clearance: 100, peak: 1600, sees: () => true });
  const tile = tiles.find(([x, y, size]) => i >= x && i < x + size && j >= y && j < y + size);
  assert.equal(tile[2], 64);
  assert.equal(tileFor(...tile, 64, () => 'cut', 'plain'), 'cut');
  assert.equal(tileFor(tile[0], tile[1], 128, 64, () => 'cut', 'plain'), 'plain');
  assert.equal(tileFor(...tile, 64, () => null, 'plain'), 'plain');
  assert.match(source('../src/city/scene.js'), /tileFor\(x, y, size, TILE, cutTile, land\)/);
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

test('the shaders and the tool number the fine points alike', () => {
  const tool = readFileSync(new URL('../tools/build_rocky.py', import.meta.url), 'utf8');
  assert.match(tool, new RegExp(`CUTS, FLAT, STEEP, DEPTH = ${NOTCH_CUTS}, 5\\.0, 1\\.5, ${NOTCH_DEPTH}\\.0`));
  assert.match(TERRAIN_VERTEX, /float cap = surveyed > 0\.5 \? corner\.w/);
});

test('the shaders read the ground of the headland cut as the script does', () => {
  const { mask, caps } = notchMask(squares, cols, rows);
  const stubs = {
    surveyed: 1, span: [width, depth], cells: [cols, rows], ground: 'ground', stony: 'stony', caps: 'caps',
    textureLod: () => [8],
    texelFetch: (map, [x, y]) => (map === 'stony' ? [0, 0, mask[y * cols + x] / 255] : [caps[y * SIDE ** 2 + x]]),
    bankAt: () => [0, 0, 0],
  };
  const { heightAt } = compile(TREE_VERTEX, ['notched', 'heightAt'], stubs);
  let low = 0;
  squares.forEach(({ i, j }) => [[0.1, 0.2], [0.5, 0.5], [0.8, 0.9], [0.95, 0.3]].forEach(([u, v]) => {
    const want = notched(squares, i + u, j + v, 8);
    const got = heightAt([((i + u + 0.5) / cols) * width, ((j + v + 0.5) / rows) * depth]);
    assert.ok(Math.abs(got - want) < 1e-3, `${got} and ${want} in ${i} ${j}`);
    if (want < 1) low++;
  }));
  assert.ok(low > squares.size / 2);
});

test('trees listed one by one and trees by the river keep their height, and the forest of the headland draws back from the sea', () => {
  const { headlandTree } = compile(TREE_VERTEX, ['headlandTree'], {});
  const [gone, shrub, tree] = [-1, 1, 0];
  const at = (sea, river, { listed = 0, cut = 0, away = 300, green = 0 } = {}) => headlandTree(listed, cut, [sea, river, 0], away, green);
  [[2, 90], [8, 90], [90, 2]].forEach(([sea, river]) => assert.equal(at(sea, river, { listed: 1 }), tree));
  assert.equal(at(8, 90, { listed: 1, cut: 6 }), tree);
  assert.equal(at(40, 1), tree);
  assert.equal(at(2, 90), gone);
  assert.equal(at(8, 90), shrub);
  assert.equal(at(8, 90, { away: 900 }), tree);
  assert.equal(at(40, 90, { cut: 2 }), shrub);
  assert.equal(at(40, 90, { cut: 6 }), gone);
  assert.equal(at(40, 90, { cut: 6, green: 1 }), shrub);
  assert.match(TREE_VERTEX, /headlandTree\(set_ \? 1\.0 : 0\.0, cut, bankAt\(uv\), distance\(t\.p, HEADLAND\), overgrown\(t\.p\)\)/);
  assert.match(TREE_VERTEX, /t\.shrub = edge_;/);
});

test('no greenery is painted on the rock by the water, while it hangs from the top of the face and grows in patches', () => {
  const { faceGreen } = compile(TERRAIN_FRAGMENT, ['faceGreen'], {});
  [0, 0.5, 6].forEach((cliff) => [0, 1].forEach((patchy) => [0.3, 2].forEach((above) => assert.equal(faceGreen(cliff, patchy, above), 0))));
  assert.equal(faceGreen(0.5, 0, 8), 1);
  assert.equal(faceGreen(7, 1, 8), 1);
  assert.equal(faceGreen(7, 0, 8), 0);
});

test('the low shore is rock on the headland and not on the beach of the river mouth', () => {
  const { ledgeReach, HEADLAND } = compile(TERRAIN_FRAGMENT, ['offMouth', 'ledgeReach'], { distance: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) });
  const at = (lat) => ledgeReach([HEADLAND[0] - 100, ((north - lat) / (north - south)) * depth]);
  assert.equal(at(-23.5797), 0);
  assert.equal(at(-23.5801), 0);
  assert.equal(at(-23.585), 1);
  assert.match(TERRAIN_FRAGMENT, /ledge = ledgeReach\(spot\.xz\) \*/);
  // The boulders of that beach keep the gray of the rest of the coast, and no shrub of the headland grows there.
  assert.match(TERRAIN_FRAGMENT, /distance\(p\.xz, HEADLAND\)\) \* offMouth\(p\.xz\)/);
  assert.match(TREE_VERTEX, /offMouth\(t\.p\) > 0\.5 \? headlandTree\(/);
});
