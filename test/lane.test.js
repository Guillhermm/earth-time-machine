import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALLEY, ALLEY_FLOOR, toneOf } from '../src/city/lane.js';
import { DETAIL_ROLE } from '../src/city/detail.js';
import { placeLandmarks } from '../src/city/landmarks.js';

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
  const face = -0.11, behind = 0.08;
  assert.ok(!covers(mesh, face, 0.31, 2.11), 'the face is open there');
  assert.ok(covers(mesh, face, 0.51, 2.11), 'and closed between two holes');
  assert.ok(covers(mesh, behind, 0.31, 2.11), 'with a backing');
  const backing = triangles(mesh).filter((t) => t.every((p) => Math.abs(p[2] - behind) < 1e-6));
  assert.ok(backing.length > 0 && backing.flat().every((p) => light(p.slice(6, 9)) < 0.3), 'which is dark');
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

test('the sand is laid on the way and inside its outline only, in its own role', () => {
  const mesh = ALLEY_FLOOR.earth({ path: [[0, 0], [6, 0], [6, 6], [0, 6]], way: [[3, 3], [3, 20]], walls: [[[0, 0], [0, 6]]] });
  const at = corners(mesh).filter((p) => p[9] === DETAIL_ROLE.earth);
  assert.ok(at.length > 500);
  assert.ok(at.every(([x, , z]) => (x > -0.5 && x < 6.5 && z > -0.5 && z < 6.5) || (Math.abs(x - 3) < 2.9 && z < 22.5)));
  assert.ok(at.some(([, , z]) => z > 18));
  assert.ok(Math.max(...at.map(([, y]) => y)) < 0.14);
  const stones = ALLEY.earth({ path: [[0, 0], [6, 0], [6, 6], [0, 6]], way: [[3, 3], [3, 20]] });
  assert.ok(stones.length > 0 && corners(stones).every((p) => p[1] < 0.17));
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
