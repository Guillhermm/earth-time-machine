import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALLEY, ALLEY_FLOOR, steelLeaf, toneOf } from '../src/city/lane.js';
import { DETAIL_ROLE, STREWN, front } from '../src/city/detail.js';
import { placeLandmarks } from '../src/city/landmarks.js';
import { FINISH, FINISH_FADE, createFinish, finishTile } from '../src/city/grain.js';

const data = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));
const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => mesh.slice(i * 10, i * 10 + 10));
const triangles = (mesh) => Array.from({ length: mesh.length / 30 }, (_, i) => corners(mesh.slice(i * 30, i * 30 + 30)));
const light = (color) => color[0] + color[1] + color[2];

const wall = { path: [[0, 0], [8, 0]], high: 4, color: [0.9, 0.9, 0.88] };
// Whether some triangle of the plane z covers the point, seen square on.
const covers = (mesh, z, x, y) => triangles(mesh).some((t) => {
  if (t.some((p) => Math.abs(p[2] - z) > 1e-6)) return false;
  const side = t.map((p, i) => { const q = t[(i + 1) % 3]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); });
  return side.every((v) => v > 1e-9) || side.every((v) => v < -1e-9);
});

test('the openwork of a wall is open on its face, with dark behind each hole', () => {
  const mesh = ALLEY.limewall({ ...wall, holes: { low: 2, high: 3, step: 0.4, wide: 0.2 } });
  // The first hole starts 0.2 m along; the face looks to +out, which is -z for a wall walked eastward.
  const face = -0.16, behind = 0.13;
  assert.ok(!covers(mesh, face, 0.31, 2.11), 'the face is open there');
  assert.ok(covers(mesh, face, 0.51, 2.11), 'and closed between two holes');
  assert.ok(covers(mesh, behind, 0.33, 2.11), 'with a backing');
  const backing = triangles(mesh).filter((t) => t.every((p) => Math.abs(p[2] - behind) < 1e-6));
  assert.ok(backing.length > 0 && backing.flat().every((p) => light(p.slice(6, 9)) < 0.3), 'which is dark');
  assert.ok(face - behind < -0.25, 'and deep enough to be seen into from the side');
  assert.ok(new Set(backing.map((t) => light(t[0].slice(6, 9)).toFixed(3))).size > 10, 'no two holes alike');
  const afar = corners(ALLEY.limewall({ ...wall, holes: { low: 2, high: 3, step: 0.4, wide: 0.2 }, light: true })).filter((p) => light(p.slice(6, 9)) < 0.45);
  assert.ok(new Set(afar.map((p) => light(p.slice(6, 9)).toFixed(3))).size > 10, 'from afar each hole is still its own dark');
});

test('dirt gathers at the foot and along the top, and a clean wall keeps little of it', () => {
  const average = (tone, y) => Array.from({ length: 200 }, (_, i) => light(tone(i * 0.1, y))).reduce((a, b) => a + b) / 200;
  const worn = toneOf(wall.color, { high: () => 4, foot: 1.5, bare: 0.8 });
  const clean = toneOf(wall.color, { high: () => 4, foot: 0.4, top: 0.05 });
  assert.ok(average(worn, 0) < average(worn, 2) - 0.2 && average(worn, 3.95) < average(worn, 2) - 0.1);
  assert.ok(average(clean, 0) > average(worn, 0) + 0.1 && average(clean, 3.95) > average(clean, 2) - 0.05);
});

test('courses show as blocks a shade apart, and lie flush', () => {
  const mesh = ALLEY.limewall({ ...wall, blocks: true });
  const front = corners(mesh).filter((p) => p[9] === DETAIL_ROLE.paint && Math.abs(p[5]) > 0.99 && p[2] < -0.1 && p[2] > -0.112 && p[1] > 1 && p[1] < 3);
  assert.deepEqual([...new Set(front.map((p) => p[2].toFixed(4)))].sort(), ['-0.1060', '-0.1100'], 'the face and the grooves, 4 mm behind');
  assert.ok(front.length > 600);
});

const left = (p) => p[9] - (p[9] >= STREWN.pavers ? STREWN.pavers : STREWN.soil);
const sanded = { path: [[0, 0], [6, 0], [6, 6], [0, 6]], way: [[3, 3], [3, 20]], walls: [[[0, 0], [0, 6]]] };

test('the sand lies on the way and inside its outline, and thins to nothing before the mesh ends', () => {
  const mesh = corners(ALLEY_FLOOR.earth(sanded));
  const at = mesh.filter((p) => p[9] >= STREWN.soil);
  assert.ok(at.length > 500);
  const full = at.filter((p) => left(p) > 0.99);
  assert.ok(full.every(([x, , z]) => (x > -0.5 && x < 6.5 && z > -0.5 && z < 6.5) || (Math.abs(x - 3) < 4.5 && z < 22)));
  assert.ok(at.some(([x, , z]) => x > 5.5 && z > 2 && z < 4), 'up to the outline');
  assert.ok(at.some((p) => left(p) > 0.2 && left(p) < 0.8));
  assert.ok(at.every(([, y]) => y > 0.25 && y < 0.3), 'just over the roads of the map');
  // An edge that only one triangle of the sheet has is where the mesh ends: nothing may be left there.
  const sheet = corners(ALLEY_FLOOR.earth(sanded)).filter((p) => p[9] >= STREWN.soil && Math.abs(p[1] - 0.272) < 1e-6);
  const edges = new Map();
  const name = (p) => `${p[0].toFixed(4)},${p[2].toFixed(4)}`;
  for (let i = 0; i < sheet.length; i += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const key = [name(sheet[i + a]), name(sheet[i + b])].sort().join(' ');
      edges.set(key, [...(edges.get(key) ?? []), [sheet[i + a], sheet[i + b]]]);
    }
  }
  const outer = [...edges.values()].filter((uses) => uses.length === 1).flatMap(([ends]) => ends);
  assert.ok(outer.length > 100 && outer.every((p) => left(p) < 1e-3));
});

test('the sand lingers in the joints only at the mouth of the lane, where pavers lie under it', () => {
  const at = corners(ALLEY_FLOOR.earth(sanded)).filter((p) => p[9] >= STREWN.soil);
  assert.ok(at.every(([x, , z, , , , , , , role]) => (role >= STREWN.pavers) === (Math.hypot(x - 3, z - 3) < 9) || Math.abs(Math.hypot(x - 3, z - 3) - 9) < 0.7));
});

test('small stones lie where the sand does', () => {
  const stones = ALLEY.earth(sanded);
  assert.ok(stones.length > 0 && corners(stones).every((p) => p[1] < 0.33));
});

test('a leaf of the steel door is ribbed, dented and rusted at its foot', () => {
  const F = front([0, 0], [4, 0]);
  const at = corners(steelLeaf(F, 0, 3.5, 0, 0.06, 5, [0.13, 0.16, 0.23], 14));
  const depths = at.map((p) => p[2]);
  assert.ok(Math.max(...depths) - Math.min(...depths) > 0.05, 'relief');
  const red = (from, to) => { const band = at.filter((p) => p[1] >= from && p[1] < to); return band.reduce((sum, p) => sum + p[6] - p[8], 0) / band.length; };
  assert.ok(red(0, 0.2) > red(2, 3) + 0.15, 'brown below, blue above');
});

test('the roof of the shed leaves its ribs to the shader, the same from far and near', () => {
  const shed = items.find((item) => item.kind === 'tinshed') ?? placeLandmarks(data('landmarks.json'), data('city.json')).flatMap((one) => one.items ?? []).find((item) => item.kind === 'tinshed');
  for (const light of [false, true]) {
    const roof = corners(ALLEY.tinshed({ ...shed, light })).filter((p) => p[9] === DETAIL_ROLE.ribbed);
    assert.ok(roof.length > 20);
    // Each slope is one plane: every normal is one of two.
    assert.equal(new Set(roof.map((p) => p.slice(3, 6).map((v) => v.toFixed(2)).join())).size, 2);
  }
});

const street = placeLandmarks(data('landmarks.json'), data('city.json')).filter((one) => one.id.startsWith('tabatingaSerafim'));
const items = street.flatMap((one) => one.items);
const from = (x, z, path) => Math.min(...path.slice(1).map(([bx, bz], i) => {
  const [ax, az] = path[i];
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k);
}));

test('in Rua Serafim nothing planted stands in the lane, and the white house has no door', () => {
  const { way, walls } = items.find((item) => item.kind === 'earth');
  assert.ok([way, ...walls].flat().every(([x, z]) => Math.hypot(x, z) < 120), 'the way and the walls are placed in meters, as the paths are');
  const planted = items.filter((item) => ['almonds', 'slim', 'hedge'].includes(item.kind));
  assert.ok(planted.length >= 3);
  planted.forEach((item) => item.path.forEach(([x, z]) => assert.ok(from(x, z, way) > 2.4, `${item.kind} at ${x}, ${z}`)));
  const house = ALLEY.skillion(items.find((item) => item.kind === 'skillion'));
  assert.ok(!corners(house).some((p) => p[9] === DETAIL_ROLE.timber && p[1] > 0.1 && p[1] < 2 && p[6] < 0.35), 'no door');
});

test('the finish of a wall is one tile with pinholes that repeats without a seam', () => {
  const small = { size: 128, meters: 0.32 };
  const tile = finishTile(small);
  const at = (x, y, c) => tile[(y * small.size + x) * 4 + c];
  const column = (x) => Array.from({ length: small.size }, (_, y) => at(x, y, 2));
  const step = (a, b) => column(a).reduce((sum, v, i) => sum + Math.abs(v - column(b)[i]), 0) / small.size;
  assert.ok(step(small.size - 1, 0) < 1.6 * step(40, 41), 'no step across the edge');
  const tones = Array.from(tile.filter((_, i) => i % 4 === 2));
  assert.ok(Math.abs(tones.reduce((a, b) => a + b) / tones.length - 128) < 6, 'the wall keeps its color from afar');
  assert.ok(tones.filter((v) => v < 60).length > 20, 'with pits');
});

test('weeds root at the wall foot, on the open side, in clumps with gaps', () => {
  const at = corners(ALLEY.weeds({ path: [[0, 0], [20, 0]], out: 0.12 }));
  assert.ok(at.length > 600);
  // Left of an eastward walk is north, which is -z.
  assert.ok(at.every(([, y, z]) => y >= 0.27 && y < 0.77 && z < 0.1));
  const clumps = new Set(at.map(([x]) => Math.floor(x)));
  assert.ok(clumps.size > 6 && clumps.size < 21);
  assert.deepEqual(ALLEY.weeds({ path: [[0, 0], [20, 0]], light: true }), []);
});

test('the old concrete shows through the sand as flat pieces along the lane', () => {
  const item = { path: [[0, 0], [20, 0], [20, 6], [0, 6]], way: [[0, 3], [10, 3], [20, 3]] };
  const pieces = corners(ALLEY_FLOOR.earth(item)).filter((p) => p[9] === DETAIL_ROLE.slab);
  assert.ok(pieces.length > 300 && pieces.every((p) => p[4] === 1 && p[1] > 0.28 && p[1] < 0.3));
});

test('the wall is plain until the tile arrives, which then fades in, with mipmaps so that it cannot shimmer', () => {
  const calls = [];
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z0-9_]+$/.test(name) ? (name === 'TEXTURE0' ? 0 : name) : (...args) => calls.push([name, ...args])) });
  let [ended, asked, clock] = [false, 0, 1000];
  const worker = { postMessage: () => { asked++; }, terminate: () => { ended = true; } };
  const shown = createFinish(gl, worker, null, () => clock);
  const sizes = () => calls.filter(([name]) => name === 'texImage2D').map((call) => call[4]);
  assert.deepEqual([asked, sizes(), shown()], [1, [1], 0], 'nothing is built on this thread');
  assert.ok(calls.some(([name, , key, value]) => name === 'texParameteri' && key === 'TEXTURE_MIN_FILTER' && value === 'LINEAR_MIPMAP_LINEAR'));
  calls.length = 0;
  worker.onmessage({ data: new Uint8Array(FINISH.size ** 2 * 4) });
  const names = calls.map(([name]) => name);
  assert.deepEqual(sizes(), [FINISH.size]);
  assert.ok(names.indexOf('generateMipmap') > names.indexOf('texImage2D'), 'the levels are made from the tile');
  assert.ok(ended && shown() === 0);
  clock += FINISH_FADE / 2;
  assert.ok(shown() > 0.4 && shown() < 0.6);
  clock += FINISH_FADE;
  assert.equal(shown(), 1);
});

test('the worker hands the tile over', async () => {
  const sent = [];
  Object.assign(globalThis, { onmessage: null, postMessage: (data) => sent.push(data) });
  await import('../src/city/grain-worker.js');
  globalThis.onmessage({ data: null });
  assert.equal(sent[0].length, FINISH.size ** 2 * 4);
  delete globalThis.onmessage;
  delete globalThis.postMessage;
});

test('the open holes of pierced blocks go right through the wall, so the sun reaches the ground behind', () => {
  const [low, high, long] = [1, 1.8, 4];
  const made = ALLEY.limewall({ path: [[0, 0], [long, 0]], high: 2.1, color: [0.8, 0.8, 0.8], holes: { low, high }, seed: 3 });
  const corner = (i) => [made[i * 10], made[i * 10 + 1]];
  const triangles = Array.from({ length: made.length / 30 }, (_, i) => [0, 1, 2].map((k) => corner(i * 3 + k)));
  const covers = ([a, b, c], p) => {
    const side = (u, v) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]);
    const signs = [side(a, b), side(b, c), side(c, a)];
    return signs.every((v) => v > 1e-9) || signs.every((v) => v < -1e-9);
  };
  // The middle of each hole, seen square on to the wall.
  const holes = [0, 1].flatMap((row) => Array.from({ length: 10 }, (_, i) => [0.2 + (row % 2) * 0.17 + i * 0.34 + 0.083, low + row * 0.34 + 0.087]));
  const through = holes.filter((p) => !triangles.some((t) => covers(t, p)));
  assert.ok(through.length > holes.length / 2 && through.length < holes.length, `${through.length} of ${holes.length}`);
});
