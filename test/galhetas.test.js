import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GALHETAS, GALHETAS_FLOOR, profile } from '../src/city/galhetas.js';
import { landmarkMesh, landmarkShapes, placeLandmarks } from '../src/city/landmarks.js';
import { shareCorners } from '../src/city/cull.js';
import { shapeOf, sow } from '../src/city/sward.js';

const data = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));
const corners = (list) => Array.from({ length: list.length / 10 }, (_, i) => list.slice(i * 10, i * 10 + 10));
const street = placeLandmarks(data('landmarks.json'), data('city.json')).filter((one) => one.id.startsWith('tabatingaGalhetas'));

test('the top of the swept wall passes through each height given, easing from one to the next', () => {
  const high = profile([[0, 2], [4, 5], [10, 3]]);
  assert.deepEqual([-1, 0, 4, 10, 12].map(high), [2, 2, 5, 3, 3]);
  assert.equal(high(2), 3.5);
  assert.ok(high(0.4) < 2.3 && high(3.6) > 4.7, 'level at each point, steep between');
});

test('the painted wall steps down as its tops say, and its gate stands between brick posts', () => {
  const made = corners(GALHETAS.sweptwall({ path: [[0, 0], [12, 0]], tops: [[0, 2.4], [6, 3], [12, 5]], color: [0.16, 0.74, 0.66], gate: [1, 4] }));
  const paint = made.filter((c) => Math.abs(c[9] - 16.25) < 0.01);
  const top = (from, to) => Math.max(...paint.filter((c) => c[0] > from && c[0] < to).map((c) => c[1]));
  assert.ok(top(5, 6) < 3.05 && top(11, 12) > 4.8);
  assert.equal(paint.filter((c) => c[0] > 1.2 && c[0] < 3.8 && Math.abs(c[2]) > 0.1 && c[1] < 2).length, 0, 'no wall where the gate is');
  const red = made.filter((c) => c[9] === 18 && c[6] > 2 * c[7]);
  assert.ok([1, 4].every((s) => red.some((c) => Math.abs(c[0] - s) < 0.2)));
});

test('the concrete box has slots that go into it and a railing over its roof', () => {
  const made = corners(GALHETAS.slotbox({ path: [[0, 0], [6, 0]], tall: 2.5 }));
  const dark = made.filter((c) => c[6] < 0.1 && c[1] > 1.4 && c[1] < 2.4);
  // The street is to the left of the front, which is toward smaller z: inside is the other way.
  assert.ok(dark.length > 0 && dark.every((c) => c[2] > 0.1), 'dark behind each slot');
  assert.ok(made.some((c) => c[1] > 3.5 && c[6] > 0.8), 'rails a meter over the roof');
});

test('bananas, boulders and puddles stay where they are put', () => {
  const near = (list, reach, at) => corners(list).every(([x, , z]) => Math.hypot(x - at[0], z - at[1]) < reach);
  assert.ok(near(GALHETAS.bananas({ path: [[5, 5]] }), 5, [5, 5]));
  assert.ok(near(GALHETAS.boulders({ path: [[5, 5]] }), 3.5, [5, 5]));
  assert.ok(near(GALHETAS_FLOOR.puddles({ path: [[5, 5]] }), 3.5, [5, 5]));
  assert.ok(corners(GALHETAS_FLOOR.puddles({ path: [[5, 5]] })).every((c) => c[4] > 0.9), 'water lies flat');
});

test('the Estrada das Galhetas is shown from February 2021 and hides the estimated blocks of the houses it models', () => {
  assert.equal(street.length, 2);
  assert.ok(street.every((one) => one.from === 2021.15));
  assert.ok(street[0].items.some((item) => item.kind === 'yard'));
  street.forEach((one) => Object.values(landmarkMesh(one)).forEach((mesh) => assert.ok(mesh.every(Number.isFinite), one.id)));
});

const bytesOf = (meshes) => meshes.reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);

test('the two entries weigh under 20 MB, meshes and sown shapes together', () => {
  const meshes = street.reduce((sum, one) => sum + bytesOf(Object.values(landmarkShapes(one)).flat()), 0);
  const shapes = bytesOf([...new Set(sow(street).map(({ name }) => name))].flatMap(shapeOf).map((points) => shareCorners(new Float32Array(points), 10)));
  assert.ok(meshes + shapes < 20e6, `${meshes} ${shapes}`);
});

test('the stone base stands proud of the painted wall on the side of the street', () => {
  const [walls] = street;
  const [[a, b]] = walls.items.filter((i) => i.kind === 'sweptwall').map((i) => i.path);
  const base = walls.items.find((i) => i.kind === 'stones');
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Positive to the left of the way along the wall, which is where the street is.
  const out = ([x, z]) => ((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / long;
  assert.ok(base.grain && base.path.every((p) => out(p) > 0.13 && out(p) < 0.2), base.path.map(out).join(' '));
});

test('no map road is drawn where the track turns the corner toward the bridge road', () => {
  const [, road] = street;
  const cleared = road.items.filter((i) => i.kind === 'clearing');
  assert.equal(cleared.length, 2);
  const corner = cleared[1].path;
  // It reaches back to where the track begins and on past the end of the other street's paving.
  const track = road.items.find((i) => i.kind === 'track').path;
  assert.ok(Math.hypot(corner[0][0] - track[0][0], corner[0][1] - track[0][1]) < 0.5);
  assert.ok(Math.hypot(corner.at(-1)[0] - track[0][0], corner.at(-1)[1] - track[0][1]) > 40);
});
