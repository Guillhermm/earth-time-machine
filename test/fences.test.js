import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('a gate ends at its own height, near and far', () => {
  for (const high of [1.9, 2.0, 2.2, 2.75]) {
    for (const light of [false, true]) {
      const made = corners(FENCES.ribgate({ path: [[0, 0], [2.4, 0]], high, seed: 3, light }));
      assert.ok(Math.max(...made.map((c) => c.y)) < high + 1e-4, `${high} ${light ? 'far' : 'near'}`);
    }
  }
});

const street = (id) => JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url))).find((m) => m.id === id).items;
const meters = ([lon, lat]) => [(lon + 45.2767) * 102029, -(lat + 23.5755) * 110574];
const inside = ([x, z], ring) => ring.reduce((odd, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !odd : odd;
}, false);

test('the way in and the board on the walk stand on the walk, not in it', () => {
  const walks = street('tabatingaSulMeioRua').filter((i) => i.kind === 'ground' && i.surface === 'concrete').map((i) => ({ y: i.y, ring: i.path.map(meters) }));
  for (const item of street('tabatingaSulMeio').filter((i) => i.kind === 'entrance' || i.kind === 'standee')) {
    const [a, b] = item.path.map(meters);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // A little to the street side of the line, where the step and the board are.
    const at = [(a[0] + b[0]) / 2 + 0.1 * along[1], (a[1] + b[1]) / 2 - 0.1 * along[0]];
    const walk = walks.find((w) => inside(at, w.ring));
    assert.equal(item.floor, walk.y, item.kind);
    const made = corners(FENCES[item.kind]({ ...item, path: [[0, 0], [long, 0]] }));
    if (item.kind === 'standee') assert.ok(Math.abs(Math.min(...made.map((c) => c.y)) - walk.y) < 0.02);
    else {
      // The step's nose, which stands proud of the line: a front's street side is toward negative z here.
      const nose = made.filter((c) => Math.abs(c.out + 0.14) < 1e-3).map((c) => c.y);
      assert.ok(nose.length && Math.max(...nose) > walk.y + 0.1);
    }
  }
});

test('the red wall turns its corner and the gates sit in the line of their walls', () => {
  const items = street('tabatingaSulMeio');
  const ends = items.filter((i) => i.kind === 'gardenwall' || i.kind === 'blockwall').flatMap((i) => [i.path[0], i.path.at(-1)]).map(meters);
  const off = (p) => Math.min(...ends.map((e) => Math.hypot(e[0] - p[0], e[1] - p[1])));
  // A step in the line of the red wall is closed by a length that reaches from one end to the other.
  const [from, to] = [meters(items[12].path.at(-1)), meters(items[13].path[0])];
  assert.ok(items.some((i) => i.kind === 'gardenwall' && Math.hypot(meters(i.path[0])[0] - from[0], meters(i.path[0])[1] - from[1]) < 0.1 && Math.hypot(meters(i.path.at(-1))[0] - to[0], meters(i.path.at(-1))[1] - to[1]) < 0.1));
  for (const gate of items.filter((i) => i.kind === 'ribgate')) {
    for (const p of gate.path.map(meters)) assert.ok(off(p) < 0.15 || off(p) > 0.5, `gate ${gate.seed} leaves a slit`);
  }
});

test('the way in has a rear wall and sides with thickness', () => {
  const made = corners(FENCES.entrance({ path: [[0, 0], [3, 0]], color: [0.67, 0.22, 0.29], high: 2.6 }));
  assert.ok(made.some((c) => c.out > 1.65 && Math.abs(c.y - 2.6) < 1e-3));
  assert.ok(made.some((c) => c.s > 0.1 && c.s < 0.14 && c.out > 1.4 && c.y > 2.2));
});

test('a block wall that bends has no strip at the bend and its coping runs on', () => {
  const bent = [[0, 0], [2, 0], [4, 0.4]];
  const made = corners(FENCES.blockwall({ path: bent, high: 2.2, seed: 4 }));
  // Full height faces across the wall are its two ends, never the joint.
  const across = [];
  for (let i = 0; i + 2 < made.length; i += 3) {
    const t = made.slice(i, i + 3);
    const xs = t.map((c) => c.s);
    const ys = t.map((c) => c.y);
    if (Math.max(...xs) - Math.min(...xs) < 0.05 && Math.max(...ys) - Math.min(...ys) > 1.5) across.push(xs[0]);
  }
  assert.ok(across.length && across.every((x) => x < 0.2 || x > 3.8), `${across}`);
  const crest = (x) => made.filter((c) => Math.abs(c.s - x) < 0.3 && c.y > 2.25 && c.y < 2.29);
  assert.ok(crest(2).length);
});

test('each banner lies within the wall it hangs on', () => {
  const items = street('tabatingaSulMeio');
  const walls = items.filter((i) => i.kind === 'gardenwall').map((i) => [meters(i.path[0]), meters(i.path[1])]);
  for (const banner of items.filter((i) => i.kind === 'banner')) {
    const ends = banner.path.map(meters);
    assert.ok(walls.some(([a, b]) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [x, z] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      return ends.every((p) => {
        const s = (p[0] - a[0]) * x + (p[1] - a[1]) * z;
        return s >= 0 && s <= long && Math.abs((p[0] - a[0]) * z - (p[1] - a[1]) * x) < 0.1;
      });
    }), `banner ${banner.seed}`);
  }
});
