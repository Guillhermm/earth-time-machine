import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FENCES } from '../src/city/fences.js';

// A fence walked along x, so that a corner's z is how far it stands to one side of the line.
const path = [[0, 0], [8, 0]];
const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => ({ s: mesh[i * 10], y: mesh[i * 10 + 1], out: mesh[i * 10 + 2], tone: mesh.slice(i * 10 + 6, i * 10 + 9) }));

test('every fence is made on both faces, keeps to its line and weighs less from afar', () => {
  for (const [kind, make] of ['paling', 'gardenwall', 'blockwall', 'ribgate'].map((name) => [name, FENCES[name]])) {
    const near = make({ path, high: 2, color: [0.6, 0.5, 0.3], seed: 4 });
    const far = make({ path, high: 2, color: [0.6, 0.5, 0.3], seed: 4, light: true });
    assert.ok(near.every(Number.isFinite), kind);
    assert.ok(far.length < near.length / 2, kind);
    const made = corners(near);
    assert.ok(made.some((c) => c.out > 0.02 && c.y > 0.5 && c.y < 1.5) && made.some((c) => c.out < -0.001 && c.y > 0.5 && c.y < 1.5), `${kind} has two faces`);
    assert.ok(made.every((c) => c.s > -0.25 && c.s < 8.25 && Math.abs(c.out) < 0.4 && c.y > -0.5 && c.y < 2.6), `${kind} stays on its line`);
  }
});

test('the paler stretch of a painted wall is painted on it, not set before it', () => {
  const wall = { path, high: 2, color: [0.72, 0.17, 0.2], seed: 2 };
  const [plain, patched] = [FENCES.gardenwall(wall), FENCES.gardenwall({ ...wall, pale: [0, 1.8, [0.78, 0.76, 0.72]] })].map(corners);
  assert.ok(patched.every((c) => Math.abs(c.out) < 0.13));
  const green = (made) => made.filter((c) => c.s < 1.79 && c.y > 0.8 && c.y < 1.5 && Math.abs(Math.abs(c.out) - 0.085) < 0.02).map((c) => c.tone[1]);
  assert.ok(Math.min(...green(patched)) > Math.max(...green(plain)));
});

test('a change of paint is a clean edge, and an uncapped top is not quite level', () => {
  const red = [0.72, 0.17, 0.2];
  const made = corners(FENCES.gardenwall({ path, high: 2, color: red, cap: false, pale: [0, 1.8, [0.8, 0.8, 0.76]], seed: 2 }));
  const face = made.filter((c) => Math.abs(Math.abs(c.out) - 0.085) < 0.001 && c.y > 0.8 && c.y < 1.5);
  assert.ok(face.some((c) => c.s < 1.7 && c.tone[1] > 0.4) && face.some((c) => c.s > 1.9 && c.tone[1] < 0.3));
  const along = new Map();
  for (const c of made) along.set(c.s.toFixed(1), Math.max(along.get(c.s.toFixed(1)) ?? 0, c.y));
  const tops = [...along.values()];
  assert.ok(Math.max(...tops) - Math.min(...tops) > 0.005 && tops.every((y) => y > 1.9 && y < 2.1));
});

test('what stands at the wall is closed in depth and lighter from afar', () => {
  for (const kind of ['banner', 'standee', 'entrance', 'wallbox']) {
    const item = { path: [[0, 0], [kind === 'entrance' ? 3 : 1.6, 0]], color: [0.72, 0.17, 0.2] };
    const [near, far] = [FENCES[kind](item), FENCES[kind]({ ...item, light: true })];
    assert.ok(near.every(Number.isFinite) && far.length < near.length, kind);
    assert.ok(corners(near).every((c) => c.y > -0.2 && c.y < 2.7 && Math.abs(c.out) < 1.7), kind);
  }
});
