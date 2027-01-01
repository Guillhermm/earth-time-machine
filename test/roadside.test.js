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
  assert.ok(mark.every((c) => c.out > 0.129 && c.out < 0.133 && c.s > 0.5 && c.s < 2.5 && c.y > 0.5 && c.y < 2.7));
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
