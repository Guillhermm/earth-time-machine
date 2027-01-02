import test from 'node:test';
import assert from 'node:assert/strict';
import { GATES } from '../src/city/gates.js';
import { ROADSIDE } from '../src/city/roadside.js';
import { streetscape } from '../src/city/street.js';

const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => mesh.slice(i * 10, i * 10 + 10));
// Along x from the origin, so that x runs along the front, minus z out of it and y up.
const path = [[0, 0], [10, 0]];
const built = (item) => streetscape({ items: [item] });

test('a poured walk stays under the height of a walk and between its two sides, jointed and cracked', () => {
  const floor = corners(built({ kind: 'poured', path, wide: 2.1, color: [0.56, 0.55, 0.51], seed: 3 }).floor);
  assert.ok(floor.every((c) => c[1] > 0.1 && c[1] <= 0.15 && Math.abs(c[4]) > 0.9));
  assert.ok(floor.every((c) => c[0] > -0.01 && c[0] < 10.01 && Math.abs(c[2]) < 2.11));
  assert.ok(new Set(floor.map((c) => c[6].toFixed(3))).size > 5);
});

test('a works gate has framed leaves of ribbed sheet, rusted at the foot and on wheels over a rail', () => {
  const mesh = corners(GATES.steelgate({ path, high: 2.9, color: [0.2, 0.34, 0.55] }));
  assert.ok(Math.max(...mesh.map((c) => c[1])) < 3.05);
  assert.ok(mesh.some((c) => c[1] < 0.5 && c[6] > c[8] * 1.3), 'no rust');
  assert.ok(mesh.some((c) => c[8] > c[6] * 1.5 && c[1] > 1.5), 'no paint');
  assert.ok(mesh.length > GATES.steelgate({ path, high: 2.9, light: true }).length * 2);
});

test('a roll-up shutter is laid in narrow slats under its box', () => {
  const mesh = corners(GATES.rollup({ path: [[0, 0], [2.4, 0]], high: 4.6 }));
  const levels = new Set(mesh.filter((c) => c[1] > 1 && c[1] < 4).map((c) => c[1].toFixed(3)));
  assert.ok(levels.size > 60, `${levels.size}`);
  assert.ok(mesh.some((c) => c[1] > 4.9 && -c[2] > 0.25), 'no box');
});

test('a mast is thin, guyed to the ground and as tall as asked', () => {
  const mesh = corners(ROADSIDE.mast({ path: [[0, 0]], tall: 20 }));
  const top = mesh.filter((c) => c[1] > 20.1);
  assert.ok(top.length && top.every((c) => Math.hypot(c[0], c[2]) < 0.05));
  assert.ok(mesh.some((c) => c[1] < 0.05 && Math.hypot(c[0], c[2]) > 3), 'no guy reaches out');
});

test('an awning on posts braces nothing from the wall, and one hung from its wall does', () => {
  const low = (posts) => corners(built({ kind: 'awning', path, out: 4, tall: 3, rise: 0.5, color: [0.5, 0.3, 0.2], posts }).body)
    .filter((c) => c[1] > 1.7 && c[1] < 2.1 && Math.abs(c[2]) < 0.3);
  // Posts run through that band too, but only at their four meter stations.
  assert.ok(low(true).every((c) => [0.1, 3.37, 6.63, 9.9].some((s) => Math.abs(c[0] - s) < 0.15) || c[0] % 3 < 0.2));
  assert.ok(low(false).length > 0);
});

test('a pole can lean from its foot and carry a band of paint round it', () => {
  const pole = (more) => corners(built({ kind: 'pylon', path: [[0, 0]], tall: 8, wood: true, transformer: false, ...more }).body);
  const top = (mesh) => { const high = mesh.filter((c) => c[1] > 7.5); return high.reduce((sum, c) => sum + c[0], 0) / high.length; };
  assert.ok(top(pole({ tilt: [0.05, 0] })) - top(pole({})) > 0.3);
  assert.ok(pole({ sleeve: [0.84, 0.66, 0.1] }).some((c) => c[1] < 2.2 && c[6] > 0.65 && c[8] < c[6] * 0.55), 'no faded yellow');
});

test('with a trim the block of flats has three stacks of balconies and a band of the trim at each floor', () => {
  const trim = [0.83, 0.75, 0.56];
  const mesh = corners(ROADSIDE.tenement({ path: [[0, 0], [20, 0]], floors: 4, color: [0.44, 0.27, 0.2], trim }));
  const cream = mesh.filter((c) => Math.abs(c[6] - trim[0]) < 1e-6 && Math.abs(c[7] - trim[1]) < 1e-6);
  assert.ok([0.31, 2.85 + 0.3, 5.7 + 0.3, 8.55 + 0.3].every((y) => cream.some((c) => Math.abs(c[1] - y) < 0.02)));
  const out = mesh.filter((c) => -c[2] > 0.6 && c[1] > 3);
  const stacks = [0.08, 0.41, 0.74].filter((k) => out.some((c) => Math.abs(c[0] - (20 * k + 1.7)) < 2));
  assert.equal(stacks.length, 3);
});

const triangles = (mesh) => Array.from({ length: mesh.length / 3 }, (_, i) => mesh.slice(3 * i, 3 * i + 3));
const covers = (three, s, y) => {
  const xs = three.map((c) => c[0]), ys = three.map((c) => c[1]);
  return Math.min(...xs) < s && Math.max(...xs) > s && Math.min(...ys) < y + 0.02 && Math.max(...ys) > y - 0.02;
};

test('the courses of brick and the cream bands stop at the windows and doors of the flats', () => {
  const [color, trim, story, L] = [[0.44, 0.27, 0.2], [0.83, 0.75, 0.56], 2.85, 20];
  const mesh = triangles(corners(ROADSIDE.tenement({ path: [[0, 0], [L, 0]], floors: 6, color, trim })));
  const toned = (tone) => mesh.filter((t) => t.every((c) => tone.every((v, k) => Math.abs(c[6 + k] - v) < 1e-6)));
  const courses = toned(color.map((v) => v * 1.45));
  assert.ok(courses.length > 100);
  for (let f = 0; f < 6; f++) {
    for (const k of [0.035, 0.31, 0.37, 0.64, 0.7, 0.965]) {
      for (let y = 1.04; y < 2.34; y += 0.02) assert.ok(!courses.some((t) => covers(t, L * k, f * story + y)), `course over window ${k} floor ${f}`);
    }
    for (const k of [0.08, 0.41, 0.74]) assert.ok(!toned(trim).some((t) => covers(t, L * k + 1.7, f * story + 0.2)), `band over door ${k} floor ${f}`);
  }
});

test('the far shape of the flats is as tall as the near one', () => {
  const top = (light) => Math.max(...corners(ROADSIDE.tenement({ path: [[0, 0], [20, 0]], floors: 6, trim: [0.83, 0.75, 0.56], light })).map((c) => c[1]));
  assert.ok(top(false) - top(true) < 0.05);
});

test('the slats of a roll-up shutter reach its box at any height', () => {
  for (const high of [3.9, 4.9, 4.6]) {
    for (const light of [false, true]) {
      const mesh = corners(GATES.rollup({ path: [[0, 0], [3, 0]], high, light }));
      assert.ok(mesh.some((c) => Math.abs(c[0] - 0.05) < 1e-6 && Math.abs(c[1] - high) < 1e-6), `${high} ${light}`);
    }
  }
});
