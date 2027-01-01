import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIVERSIDE } from '../src/city/riverside.js';
import { ROADSIDE } from '../src/city/roadside.js';

// A wall walked along x, so that how far a corner stands in front of it is minus its z.
const path = [[0, 0], [20, 0]];
const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => ({ s: mesh[i * 10], y: mesh[i * 10 + 1], out: -mesh[i * 10 + 2] }));

test('the green block has two stacks of balconies standing out above the ground floor, and nothing else does', () => {
  const out = corners(ROADSIDE.tenement({ path, floors: 4 })).filter((c) => c.out > 0.5);
  assert.ok(out.length > 100);
  assert.ok(out.every((c) => c.y > 2.5), 'none at the ground');
  const stacks = out.filter((c) => !(c.s > 4 && c.s < 8) && !(c.s > 13 && c.s < 17));
  assert.deepEqual(stacks, []);
});

test('a shed front stays close to its wall and under its eave, and is far lighter from afar', () => {
  const near = corners(ROADSIDE.shedfront({ path, high: 5.4, color: [0.7, 0.55, 0.3] }));
  assert.ok(near.every((c) => c.out < 0.75 && c.y < 6 && c.s > -0.6 && c.s < 20.6));
  assert.ok(near.some((c) => c.out > 0.6 && c.y > 5), 'the eave juts out');
  assert.ok(corners(ROADSIDE.shedfront({ path, high: 5.4, color: [0.7, 0.55, 0.3], light: true })).length < near.length / 5);
});

test('the mark on the painted front lies flat on it, inside its own length', () => {
  const mark = corners(ROADSIDE.emblem({ path: [[0, 0], [3, 0]] }));
  assert.ok(mark.length > 100);
  assert.ok(mark.every((c) => c.out > 0.129 && c.out < 0.131 && c.s > 0.5 && c.s < 2.5 && c.y > 0.5 && c.y < 2.7));
});

test('tags lie flat on the wall, within reach of a hand, and are left out from afar', () => {
  const tags = corners(ROADSIDE.scrawl({ path, out: 0.14, seed: 3 }));
  assert.ok(tags.length > 200);
  assert.ok(tags.every((c) => c.out > 0.139 && c.out < 0.147 && c.y > 0.1 && c.y < 2.4));
  assert.equal(ROADSIDE.scrawl({ path, light: true }).length, 0);
});

test('where the whitewash fell the bricks lie just proud of the wall and under the tags, many of them', () => {
  const bare = corners(ROADSIDE.spalls({ path, seed: 2 }));
  assert.ok(bare.length > 600);
  assert.ok(bare.every((c) => c.out > 0.125 && c.out < 0.131 && c.s > -0.3 && c.s < 20.3));
  assert.ok(corners(ROADSIDE.spalls({ path, seed: 2, light: true })).length < bare.length / 4);
});

test('a clump of palms asked for one dead frond carries less of the dry color than by default', () => {
  const dry = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => i).filter((i) => mesh[i * 10 + 6] > mesh[i * 10 + 7]).length;
  const clump = { path: [[0, 0]], tall: 8, seed: 3 };
  // Four fronds fewer, of 24 leaflets of one triangle each at the least.
  assert.ok(dry(RIVERSIDE.palms(clump)) - dry(RIVERSIDE.palms({ ...clump, dead: 1 })) > 4 * 24 * 3);
});

// Whether a triangle lying between the two distances out from the wall covers the point (s, y).
const covered = (mesh, [near, far], s, y) => Array.from({ length: mesh.length / 30 }, (_, i) => corners(mesh.slice(i * 30, i * 30 + 30)))
  .filter((t) => t.every((c) => c.out > near && c.out < far))
  .some((t) => {
    const side = (a, b) => (b.s - a.s) * (y - a.y) - (b.y - a.y) * (s - a.s);
    const d = [side(t[0], t[1]), side(t[1], t[2]), side(t[2], t[0])];
    return d.every((v) => v > 1e-9) || d.every((v) => v < -1e-9);
  });

test('no run of rain hangs before a window of the green block', () => {
  const mesh = ROADSIDE.tenement({ path, floors: 4 });
  const windows = [0.05, 0.14, 0.4, 0.53, 0.84, 0.93].flatMap((k) => [0, 1, 2, 3].map((f) => [20 * k, f * 2.85]));
  const hung = windows.flatMap(([s, base]) => [-0.35, -0.15, 0.05, 0.25, 0.4].flatMap((ds) => [1.2, 1.6, 2.1].filter((dy) => covered(mesh, [0.0035, 0.0075], s + ds, base + dy))));
  assert.equal(hung.length, 0);
  assert.ok(Array.from({ length: 200 }, (_, i) => i * 0.1).some((s) => covered(mesh, [0.0035, 0.0075], s, 11.3)), 'the runs are still there under the eave');
});

test('the warehouse windows stand clear of the runs by 3 mm or more, and no run crosses one', () => {
  const mesh = ROADSIDE.shedfront({ path, high: 5.4, color: [0.7, 0.55, 0.3] });
  const panes = corners(mesh).filter((c) => Math.abs(c.out - 0.126) < 1e-4 && c.y > 3.8 && c.y < 4.6);
  assert.ok(panes.length >= 6);
  const first = panes.slice(0, 6);
  const [s0, s1] = [Math.min(...first.map((c) => c.s)), Math.max(...first.map((c) => c.s))];
  assert.ok([0.2, 0.4, 0.6, 0.8].every((k) => !covered(mesh, [0.1145, 0.1225], s0 + (s1 - s0) * k, 4.2)));
});

test('a weathered wall keeps everything flat against it, under its top, and shows nothing from afar', () => {
  const marks = corners(ROADSIDE.weathered({ path, out: 0.118, top: 2.5, seed: 4 }));
  assert.ok(marks.length > 900);
  assert.ok(marks.every((c) => c.out > 0.117 && c.out < 0.125 && c.y < 3 && c.s > -0.4 && c.s < 20.4));
  assert.equal(ROADSIDE.weathered({ path, light: true }).length, 0);
});

test('a window put on a wall has its glass behind frame, bars and sill, and drops its bars from afar', () => {
  const near = corners(ROADSIDE.casement({ path: [[0, 0], [1.1, 0]] }));
  assert.ok(near.every((c) => c.out > 0.11 && c.out < 0.23 && c.s > -0.13 && c.s < 1.23 && c.y > 0.9 && c.y < 2.3));
  assert.ok(Math.max(...near.map((c) => c.out)) > 0.2, 'the sill stands out');
  assert.ok(corners(ROADSIDE.casement({ path: [[0, 0], [1.1, 0]], light: true })).length < near.length / 2);
});
