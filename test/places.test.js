import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkMesh, placeLandmarks } from '../src/city/landmarks.js';
import { streetscape } from '../src/city/street.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = json('city.json');
const stretches = placeLandmarks(json('landmarks.json'), city).filter((one) => one.id?.startsWith('tabatinga') && one.items);
const [gate] = placeLandmarks(json('gates.json'), city).filter((one) => one.model === 'narrowGate');

const hull = (points) => {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turns = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => list.reduce((out, p) => {
    while (out.length > 1 && turns(out.at(-2), out.at(-1), p) <= 0) out.pop();
    out.push(p);
    return out;
  }, []).slice(0, -1);
  return [...half(sorted), ...half(sorted.toReversed())];
};
// Two convex shapes are apart when some edge of one has all of the other to one side.
const overlap = (a, b) => [a, b].every((ring) => ring.every(([x, z], i) => {
  const [nx, nz] = [ring[(i + 1) % ring.length][1] - z, x - ring[(i + 1) % ring.length][0]];
  const [p, q] = [a, b].map((shape) => shape.map(([u, v]) => u * nx + v * nz));
  return Math.max(...p) > Math.min(...q) + 1e-6 && Math.max(...q) > Math.min(...p) + 1e-6;
}));
const round = ([x, z], r) => Array.from({ length: 8 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 4), z + r * Math.sin((i * Math.PI) / 4)]);
const strip = ([ax, az], [bx, bz], half) => {
  const long = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(-(bz - az) / long) * half, ((bx - ax) / long) * half];
  return hull([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]);
};
// What an item covers below the eaves, from the mesh that is drawn for it.
const built = (item) => {
  const { body } = streetscape({ items: [item] });
  const low = [];
  for (let i = 0; i < body.length; i += 10) if (body[i + 1] < 2.5) low.push([body[i], body[i + 2]]);
  return [hull(low)];
};
const TRUNKS = { slim: 0.15, poles: 0.2, almonds: 0.3, coconut: 0.25, rocks: 0.9 };
const COVERS = {
  hut: built, boat: built, tractor: built, board: built, signpost: built, noParking: built, porch: built,
  posts: (item) => item.path.slice(1).map((b, i) => strip(item.path[i], b, 0.09)),
  hedge: (item) => item.path.slice(1).map((b, i) => strip(item.path[i], b, 0.5)),
  ...Object.fromEntries(Object.entries(TRUNKS).map(([kind, r]) => [kind, (item) => item.path.map((p) => round(p, r))])),
};
// Things that are one thing each, so that two of a kind on one line are also told apart.
const SINGLE = new Set([...Object.keys(TRUNKS)]);
const standing = stretches.flatMap(({ id, x, z, items }) => items.flatMap((item, n) => {
  if (!COVERS[item.kind]) return [];
  const world = { ...item, path: item.path.map(([a, b, ...rest]) => [a + x, b + z, ...rest]) };
  const shapes = COVERS[item.kind](world);
  return SINGLE.has(item.kind)
    ? shapes.map((shape, k) => ({ name: `${id} ${n} ${item.kind} ${k}`, shapes: [shape] }))
    : [{ name: `${id} ${n} ${item.kind}`, shapes }];
}));
// The gate is a lane among walls, so it covers what each of its triangles covers, not the hull of them all.
const gateShapes = () => {
  const { body } = landmarkMesh(gate);
  const [c, s] = [Math.cos(gate.turn), Math.sin(gate.turn)];
  const at = (i) => [gate.x + c * body[i] - s * body[i + 2], gate.z + s * body[i] + c * body[i + 2]];
  const shapes = [];
  for (let i = 0; i < body.length; i += 30) {
    const corners = [i, i + 10, i + 20];
    if (!corners.every((k) => body[k + 1] > 0.2 && body[k + 1] < 2.7)) continue;
    const shape = hull(corners.map(at));
    if (shape.length > 2) shapes.push(shape);
  }
  return shapes;
};

test('no two things placed at Tabatinga stand in each other, gate, huts, boats, tractor, posts, boards and trunks', () => {
  const all = [...standing, { name: 'beach gate', shapes: gateShapes() }];
  assert.ok(all.length > 60);
  // Where one stretch ends and the next begins, both list the post the wires hang from: it is one post.
  const joint = (a, b) => [a, b].every((one) => one.name.includes(' poles ')) && a.shapes[0].every(([x, z], i) => Math.hypot(x - b.shapes[0][i][0], z - b.shapes[0][i][1]) < 0.05);
  const met = all.flatMap((a, i) => all.slice(i + 1)
    .filter((b) => !joint(a, b) && a.shapes.some((p) => b.shapes.some((q) => overlap(p, q))))
    .map((b) => `${a.name} / ${b.name}`));
  assert.deepEqual(met, []);
});

const away = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const seafront = [[-45.2767441, -23.5754973], [-45.2767049, -23.5756431], [-45.2766608, -23.5757857], [-45.2766069, -23.5759423], [-45.2765579, -23.5760750]];

test('the four huts by the ramp stand in one line along the beach side of the street, the open one at the corner', () => {
  const huts = stretches.find((one) => one.id === 'tabatingaRampa');
  const fronts = huts.items.filter((i) => i.kind === 'hut').map((i) => ({ ...i, path: i.path.map(([a, b]) => [a + huts.x, b + huts.z]) }));
  const [street] = placeLandmarks([{ path: seafront }], city);
  const middle = street.path.map(([a, b]) => [a + street.x, b + street.z]);
  const off = (p) => Math.min(...middle.slice(1).map((b, i) => away(p, middle[i], b)));
  fronts.forEach(({ path }) => path.forEach((p) => assert.ok(Math.abs(off(p) - 6.5) < 0.3, `${off(p)}`)));
  // Seaward of the street is to the west, and each walk goes south, so that the front faces the street.
  fronts.forEach(({ path: [a, b] }) => assert.ok(b[1] > a[1] && a[0] < middle[0][0]));
  const south = fronts.toSorted((a, b) => a.path[0][1] - b.path[0][1]).map((i) => i.look);
  assert.deepEqual(south, ['kiosk', 'plank', 'plank', 'white']);
});

test('the beach gate has its kiosk across the lane from an open wall that the painted wall meets', () => {
  const { body } = landmarkMesh(gate);
  const corners = Array.from({ length: body.length / 10 }, (_, i) => body.subarray(i * 10, i * 10 + 10));
  const boxed = corners.filter((v) => Math.abs(v[1] - 2.6) < 1e-3 && v[0] > -3.65 && v[0] < -0.35 && v[2] > 0.45);
  assert.ok(boxed.length > 0, 'the kiosk is on the far side of the lane');
  assert.ok(!corners.some((v) => Math.abs(v[1] - 2.6) < 1e-3 && v[2] < -0.4 && v[2] > -2.45), 'and none on the street side of it');
  // Through the middle of each opening there is nothing but bars, thinner than the gaps between them.
  const filled = (x) => corners.some((_, i) => i % 3 === 0 && (() => {
    const t = corners.slice(i, i + 3);
    if (!t.every((v) => v[2] <= -2.5 && v[2] >= -2.7)) return false;
    const side = (a, b) => (b[0] - a[0]) * (1.5 - a[1]) - (b[1] - a[1]) * (x - a[0]);
    const d = [side(t[0], t[1]), side(t[1], t[2]), side(t[2], t[0])];
    return d.every((v) => v > 1e-9) || d.every((v) => v < -1e-9);
  })());
  const open = Array.from({ length: 80 }, (_, i) => -4.1 + i * 0.05).filter((x) => !filled(x));
  assert.ok(open.length > 40, `${open.length}`);
  const walls = new Uint16Array(readFileSync(new URL('walls.bin', folder)).buffer);
  const [c, s] = [Math.cos(gate.turn), Math.sin(gate.turn)];
  const end = [gate.x + c * -4.4 - s * -2.6, gate.z + s * -4.4 + c * -2.6];
  const ends = Array.from({ length: walls.length / 8 }, (_, i) => walls.subarray(i * 8, i * 8 + 8)).filter((r) => r[4] === 2)
    .flatMap((r) => [[r[0], r[1]], [r[2], r[3]]]).map(([a, b]) => [(a / 65535) * city.width, (b / 65535) * city.depth]);
  assert.ok(Math.min(...ends.map((p) => Math.hypot(p[0] - end[0], p[1] - end[1]))) < 0.6);
});
