import assert from 'node:assert/strict';
import test from 'node:test';
import { DETAIL_ROLE, LEAF_CARD, LOOSE } from '../src/city/detail.js';
import { RIVERSIDE } from '../src/city/riverside.js';

const corners = (flat) => Array.from({ length: flat.length / 10 }, (_, i) => flat.slice(i * 10, i * 10 + 10));
const front = [[0, 0], [18, 0]];
const made = (kind, args) => corners(RIVERSIDE[kind](args));

test('every piece of the creek street is drawn in finite corners, and lighter from afar', () => {
  const all = { meadow: { path: front }, thicket: { path: [[0, 0]] }, palms: { path: [[0, 0]] }, flats: { path: front }, ruin: { path: front }, veranda: { path: front }, clutter: { path: front } };
  Object.entries(all).forEach(([kind, args]) => {
    const [near, far] = [made(kind, args), made(kind, { ...args, light: true })];
    assert.ok(near.flat().every(Number.isFinite), kind);
    assert.ok(far.length <= near.length, kind);
  });
});

test('the meadow is bent blades of unequal height that stay between its two distances', () => {
  const blades = made('meadow', { path: front, from: -2, to: 2, tall: 0.8 });
  assert.ok(blades.every((c) => Math.abs(c[2]) < 2.4 && c[1] < 1.2));
  assert.ok(new Set(blades.map((c) => c[1].toFixed(1))).size > 6);
});

test('the thicket stands on many thin trunks under a wide crown of leaves', () => {
  const tree = made('thicket', { path: [[0, 0]], up: 8, round: 4 });
  const wood = tree.filter((c) => c[9] < LEAF_CARD);
  const leaves = tree.filter((c) => c[9] >= LEAF_CARD && c[9] < LOOSE);
  assert.ok(wood.some((c) => c[1] < 0.1) && wood.every((c) => Math.hypot(c[0], c[2]) < 5.5));
  assert.ok(leaves.every((c) => c[1] > 2.4));
  assert.ok(leaves.filter((c) => Math.hypot(c[0], c[2]) < 2).length > leaves.length / 5, 'dense at the middle');
  assert.ok(Math.max(...leaves.map((c) => c[0])) - Math.min(...leaves.map((c) => c[0])) > 6);
});

test('the block of flats rises four floors to a parapet that leans out, with no side left blank', () => {
  const block = made('flats', { path: front, deep: 9 });
  const top = Math.max(...block.map((c) => c[1]));
  assert.ok(top > 11.6 && top < 14);
  assert.ok(Math.max(...block.filter((c) => c[1] > 12).map((c) => c[0])) > 18.3, 'the parapet juts past the ends');
  // Glass on each of the three sides away from the street, at every floor.
  const glass = block.filter((c) => c[9] === DETAIL_ROLE.glass);
  [(c) => c[0] < 0.4, (c) => c[0] > 17.6, (c) => c[2] > 8.6].forEach((side) => [1, 4, 7, 10].forEach((up) => assert.ok(glass.some((c) => side(c) && Math.abs(c[1] - up - 0.5) < 1.2), `floor at ${up}`)));
});

test('a clump of palms has trunks of unequal height, dense crowns and dead fronds hanging under them', () => {
  const clump = made('palms', { path: [[0, 0], [1, 0.5], [2, 0]], tall: 8 });
  const dry = clump.filter((c) => c[6] > c[7] * 1.15 && c[9] === 0);
  assert.ok(dry.length > 100 && dry.every((c) => c[1] > 2), 'brown fronds hang below the crowns');
  assert.ok(clump.some((c) => c[1] < 0.1) && Math.max(...clump.map((c) => c[1])) > 7);
});
