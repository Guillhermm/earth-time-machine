import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  assert.ok(near.every((c) => c.out < 0.75 && c.y < 6 && c.s > -0.1 && c.s < 20.1));
  assert.ok(near.some((c) => c.out > 0.6 && c.y > 5), 'the eave juts out');
  assert.ok(corners(ROADSIDE.shedfront({ path, high: 5.4, color: [0.7, 0.55, 0.3], light: true })).length < near.length / 5);
});

test('the mark on the painted front lies flat on it, inside its own length', () => {
  const mark = corners(ROADSIDE.emblem({ path: [[0, 0], [3, 0]] }));
  assert.ok(mark.length > 100);
  assert.ok(mark.every((c) => c.out > 0.129 && c.out < 0.133 && c.s > 0.5 && c.s < 2.5 && c.y > 0.5 && c.y < 2.7));
});

test('tags lie flat on the wall, within reach of a hand, and are left out from afar', () => {
  const tags = corners(ROADSIDE.scrawl({ path, out: 0.14, seed: 3 }));
  assert.ok(tags.length > 200);
  assert.ok(tags.every((c) => c.out > 0.139 && c.out < 0.145 && c.y > 0.1 && c.y < 2.4));
  assert.equal(ROADSIDE.scrawl({ path, light: true }).length, 0);
});
