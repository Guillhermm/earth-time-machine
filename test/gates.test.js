import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkMesh, placeLandmarks } from '../src/city/landmarks.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const raw = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); };
const city = json('city.json');
const gates = placeLandmarks(json('gates.json'), city);
const table = raw('walls.bin');
const walls = Array.from({ length: table.length / 8 }, (_, i) => {
  const [ax, az, bx, bz, kind, from, tall, owner] = table.subarray(i * 8, i * 8 + 8);
  const at = (x, z) => [(x / 65535) * city.width, (z / 65535) * city.depth];
  return { a: at(ax, az), b: at(bx, bz), kind, from, tall, owner };
});
const away = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};

test('walls come in short stretches, with no community older than 1975', () => {
  assert.equal(walls.length, city.walls);
  walls.forEach(({ a, b, kind, from, tall }) => {
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 11);
    assert.ok(kind <= 2);
    assert.ok(from > 1975 && tall >= 200 && tall <= 300);
  });
});

test('no wall closes a gate', () => {
  gates.forEach(({ id, model, x, z }) => {
    const room = { mainGate: 9.6, gatehouse: 9, gate: 3.6, narrowGate: 2 }[model];
    walls.forEach(({ a, b }) => assert.ok(away([x, z], a, b) > room, id));
  });
});

test('Costa Verde has its gatehouse on the highway, missing in 1975 and there in 2000', () => {
  const [spot] = placeLandmarks([{ lon: -45.27965, lat: -23.56666 }], city);
  const main = gates.find(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < 40);
  assert.equal(main.model, 'mainGate');
  assert.ok(Math.hypot(main.x - spot.x, main.z - spot.z) < 2, 'between its two mapped gates');
  assert.ok(main.from > 1975 && main.from <= 2000);
  assert.ok(Math.sin(main.turn) < -0.8, 'it looks north, at the highway');
});

test('a gate is made of whole triangles', () => {
  ['gatehouse', 'gate', 'mainGate', 'narrowGate'].forEach((model) => {
    const { body } = landmarkMesh({ model });
    assert.equal(body.length % 30, 0);
    assert.ok(body.every(Number.isFinite));
  });
});

test('buildings inside a community are marked, so they get no shops', () => {
  const b = raw('buildings.bin');
  const inside = Array.from({ length: city.buildings }, (_, i) => b[i * 8 + 6]).filter((v) => v >= 3 * 4096);
  assert.ok(inside.length > 1500 && inside.length < city.buildings / 10, `${inside.length}`);
});

test('Costa Verde has no houses in 1975 and has some in 2000', () => {
  const b = raw('buildings.bin');
  const [middle] = placeLandmarks([{ lon: -45.2814, lat: -23.5675 }], city);
  const near = Array.from({ length: city.buildings }, (_, i) => b.subarray(i * 8, i * 8 + 8))
    .filter((r) => r[6] >= 3 * 4096 && Math.hypot((r[0] / 65535) * city.width - middle.x, (r[1] / 65535) * city.depth - middle.z) < 150)
    .map((r) => r[6] % 4096);
  assert.ok(near.length > 10);
  assert.ok(near.every((year) => year >= 1980));
  assert.ok(near.some((year) => year <= 2000));
});

test('the green wall of Costa Verde runs from the highway to the beach, and stops short of the sand', () => {
  const green = walls.filter(({ kind }) => kind === 2);
  const [highway, gate] = placeLandmarks([{ lon: -45.27253, lat: -23.56624 }, { lon: -45.27676, lat: -23.57542 }], city);
  [highway, gate].forEach((spot) => assert.ok(green.some(({ a, b }) => away([spot.x, spot.z], a, b) < 8)));
  assert.ok(green.every(({ tall }) => tall >= 200 && tall <= 300));
  const long = green.reduce((sum, { a, b }) => sum + Math.hypot(a[0] - b[0], a[1] - b[1]), 0);
  assert.ok(long > 1200 && long < 1800, `${long}`);
});

test('the green wall stands where PAINTED in the build script puts it', () => {
  const script = readFileSync(new URL('../tools/build_gates.py', import.meta.url), 'utf8');
  const list = script.match(/PAINTED = \{'costaVerde': \[([^\]]*)\]/)[1];
  const path = placeLandmarks([...list.matchAll(/\((-[\d.]+), (-[\d.]+)\)/g)].map(([, lon, lat]) => ({ lon: +lon, lat: +lat })), city)
    .map(({ x, z }) => [x, z]);
  const ends = walls.filter(({ kind }) => kind === 2).flatMap(({ a: from, b }) => [from, b]);
  // The first vertex may be a few meters from the gate.
  path.slice(1).forEach((p) => assert.ok(ends.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1), `no wall at ${p}`));
  ends.forEach((e) => assert.ok(path.slice(1).some((p, i) => away(e, path[i], p) < 3), `wall off the path at ${e}`));
});

test('the green wall has no gap, and crosses no building', () => {
  const green = walls.filter(({ kind }) => kind === 2);
  green.slice(1).forEach(({ a }, i) => assert.ok(Math.hypot(a[0] - green[i].b[0], a[1] - green[i].b[1]) < 1, `gap at ${a}`));
  const [middle] = placeLandmarks([{ lon: -45.2814, lat: -23.5706 }], city);
  const near = solids(middle.x, middle.z, 1600, 0);
  green.forEach(({ a, b }) => {
    for (let t = 0; t <= 1; t += 1 / 64) {
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      assert.ok(!near.some((s) => covers(s, p)), `${p}`);
    }
  });
});

test('houses of Costa Verde have at most two stories', () => {
  const b = raw('buildings.bin');
  const homes = Array.from({ length: city.buildings }, (_, i) => b.subarray(i * 8, i * 8 + 8)).filter((r) => Math.floor(r[6] / 4096) === 4);
  assert.ok(homes.length > 400);
  assert.ok(homes.every((r) => r[5] <= 680 && r[6] % 4096 >= 1980));
});

// Corners of each building near a place, pushed in or out by some meters.
const solids = (x, z, reach, grow) => {
  const b = raw('buildings.bin');
  return Array.from({ length: city.buildings }, (_, i) => {
    const [u, v, long, wide, turn] = b.subarray(i * 8, i * 8 + 8);
    return { x: (u / 65535) * city.width, z: (v / 65535) * city.depth, long: long / 200 + grow, wide: wide / 200 + grow, turn: (turn / 65535) * Math.PI };
  }).filter((s) => Math.hypot(s.x - x, s.z - z) < reach);
};
const covers = (s, [x, z]) => {
  const [dx, dz, c, n] = [x - s.x, z - s.z, Math.cos(s.turn), Math.sin(s.turn)];
  return Math.abs(dx * c + dz * n) < s.long && Math.abs(-dx * n + dz * c) < s.wide;
};

test('every pool has its water in the open, and whole triangles', () => {
  const pools = placeLandmarks(json('pools.json'), city).filter(({ model }) => model === 'pool');
  assert.equal(pools.length, 111);
  const near = solids(pools[0].x, pools[0].z, 2500, 0);
  pools.forEach((one) => {
    const edge = one.line.map(([x, z]) => [one.x + x, one.z + z]);
    assert.ok(!near.some((s) => edge.some((p) => covers(s, p))), `${one.id} under a house`);
    const { body } = landmarkMesh(one);
    assert.equal(body.length % 30, 0, one.id);
    assert.ok(body.every(Number.isFinite), one.id);
  });
});

test('the beach gate is past the last pool, so none is left outside', () => {
  const [gate] = placeLandmarks([{ lon: -45.276762, lat: -23.575421 }], city);
  const door = gates.find(({ x, z }) => Math.hypot(x - gate.x, z - gate.z) < 2);
  assert.ok(door);
  placeLandmarks(json('pools.json'), city).forEach(({ id, x, z }) => assert.ok((x - door.x) * Math.cos(door.turn) + (z - door.z) * Math.sin(door.turn) < 5 || Math.hypot(x - door.x, z - door.z) > 300, id));
});

test('no wall of Costa Verde goes through a house', () => {
  const [middle] = placeLandmarks([{ lon: -45.2814, lat: -23.5706 }], city);
  const near = solids(middle.x, middle.z, 1200, -0.5);
  walls.filter(({ a }) => Math.hypot(a[0] - middle.x, a[1] - middle.z) < 1100).forEach(({ a, b }) => {
    const points = [0, 0.25, 0.5, 0.75, 1].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    assert.ok(!near.some((s) => points.some((p) => covers(s, p))), `${a}`);
  });
});

test('from afar the beach gate is its masses: no wire, bars or single tiles, over the same ground and as high', () => {
  const { body, far, caster } = landmarkMesh({ model: 'narrowGate' });
  const extent = (mesh, k) => { const all = Array.from({ length: mesh.length / 10 }, (_, i) => mesh[i * 10 + k]); return [Math.min(...all), Math.max(...all)]; };
  assert.ok(far.length < body.length / 20, `${far.length / 30} of ${body.length / 30}`);
  assert.deepEqual(caster, far);
  [0, 1, 2].forEach((k) => extent(far, k).forEach((v, side) => assert.ok(Math.abs(v - extent(body, k)[side]) < 0.45, `axis ${k}: ${v} ${extent(body, k)[side]}`)));
});

test('the beach gate of Costa Verde has a tiled roof, a yellow barrier and barred openings', () => {
  const { body } = landmarkMesh({ model: 'narrowGate' });
  const paints = Array.from({ length: body.length / 10 }, (_, i) => body.slice(i * 10 + 6, i * 10 + 9).map((v) => Math.round(v * 100)).join());
  ['34,26,21', '80,62,16', '7,7,8', '17,23,19'].forEach((paint) => assert.ok(paints.includes(paint), paint));
});
