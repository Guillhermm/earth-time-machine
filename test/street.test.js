import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPEN_ALMOND, keptClear, landmarkMesh, palmsOf, placeLandmarks, treesOf, yardsOf, goneYears, reachOf, tooFar } from '../src/city/landmarks.js';
import { SURFACE, streetscape } from '../src/city/street.js';
import { readBeach } from '../src/city/beach.js';
import { plantPalms, standing } from '../src/city/palms.js';
import { takenCells, withLots } from '../src/city/trees.js';
import { BUILDING_VERTEX, LEAFY_VERTEX } from '../src/city/shaders.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const numbers = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); };
const city = json('city.json');
const placed = placeLandmarks(json('landmarks.json'), city);
const streets = placed.filter((l) => l.model === 'street');
const items = (kind) => streets.flatMap((s) => s.items.filter((i) => i.kind === kind).map((i) => ({ ...i, path: i.path.map(([x, z, ...rest]) => [s.x + x, s.z + z, ...rest]) })));
const of = (id, kind) => {
  const { x, z, items: own } = streets.find((s) => s.id === id);
  return own.filter((i) => i.kind === kind).map((i) => ({ ...i, path: i.path.map(([a, b]) => [x + a, z + b]) }));
};
const corners = (points) => Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 10));
const inside = ([x, z], ring) => ring.reduce((odd, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !odd : odd;
}, false);
const away = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const distance = (p, path) => Math.min(...path.slice(1).map((b, i) => away(p, path[i], b)));

test('a street item of a kind nobody draws or reads is a typo', () => {
  const drawn = (kind) => { const { body, floor } = streetscape({ items: items(kind) }); return body.length + floor.length > 0; };
  const kinds = new Set(streets.flatMap((s) => s.items.map((i) => i.kind)));
  kinds.forEach((kind) => assert.ok(['yard', 'clearing', 'coconut', 'almonds'].includes(kind) || drawn(kind), kind));
});

test('the ground of a street lies flat just over the terrain, and every surface is one the shader draws', () => {
  streets.forEach((s) => {
    const { floor, body } = landmarkMesh(s);
    corners([...floor]).forEach((c) => assert.ok(c[1] > 0 && c[1] < 0.3 && c[4] === 1, s.id));
    [...corners([...floor]), ...corners([...body])].forEach((c) => assert.ok(c[9] === 0 || Object.values(SURFACE).includes(Math.floor(c[9])), `${s.id} ${c[9]}`));
  });
  assert.ok(Object.values(SURFACE).every((n) => n > 8.5), 'past the lawn of the landmark shader');
});

test('no wall of the buildings reaches into the paved street', () => {
  const walls = ['shed', 'gable', 'panel', 'lean', 'hut', 'tables'].flatMap(items);
  const { body } = streetscape({ items: walls });
  items('paving').forEach(({ path, width }) => {
    const low = corners(body).filter((c) => c[1] < 2.5);
    assert.ok(low.length > 100);
    low.forEach((c) => assert.ok(distance([c[0], c[2]], path) > width / 2 - 0.6, `${c[0]} ${c[2]}`));
  });
});

test('doors and bands stand outside the shed, whichever way its footprint is listed', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  [square, [...square].reverse()].forEach((path) => {
    const door = { from: 0, at: 2, wide: 2, low: 0, high: 3, color: [0, 0, 1] };
    const { body } = streetscape({ items: [{ kind: 'shed', path, tall: 5, color: [1, 1, 0], roof: [1, 1, 1], surface: 'flat', details: [door] }] });
    const blue = corners(body).filter((c) => c[6] === 0 && c[8] === 1);
    assert.ok(blue.some((c) => !inside([c[0], c[2]], square)), 'it shows');
  });
});

test('the estimated blocks give way to the modeled sheds, from 2021 on, and nothing else does', () => {
  const rows = numbers('buildings.bin');
  const spots = Array.from({ length: rows.length / 8 }, (_, i) => [(rows[i * 8] / 65535) * city.width, (rows[i * 8 + 1] / 65535) * city.depth]);
  const yards = yardsOf(placed);
  assert.ok(yards.length > 0);
  yards.forEach(({ from }) => assert.ok(from > 2000 && from <= 2026));
  const sheds = items('shed').map((s) => s.path);
  const years = goneYears(rows, city, yards);
  const gone = spots.filter((_, i) => years[i]);
  assert.ok(gone.length >= 4);
  gone.forEach((p) => assert.ok(sheds.some((ring) => inside(p, ring) || distance(p, [...ring, ring[0]]) < 6), `${p}`));
  spots.filter((p) => sheds.some((ring) => inside(p, ring))).forEach((p) => assert.ok(gone.includes(p), `${p} stands inside a shed`));
});

test('the ramp is left to the boats: no umbrella or person, and no palm of the gardens', () => {
  const [ramp] = placeLandmarks([{ lon: -45.27688, lat: -23.57553 }], city);
  const near = (x, z) => Math.hypot(x - ramp.x, z - ramp.z) < 8;
  const before = readBeach(numbers('beach.bin'), city.width, city.depth);
  const after = readBeach(numbers('beach.bin'), city.width, city.depth, keptClear(placed));
  const count = (kinds) => kinds.flatMap(({ list }) => corners([...list].flatMap((v, i) => (i % 4 === 3 ? [v, 0, 0, 0, 0, 0, 0] : [v])))).length;
  const sizes = (kinds, year) => kinds.reduce((sum, { blocks }) => sum + blocks.reduce((n, b) => n + standing(b, year), 0), 0);
  assert.ok(sizes(after, 2026) < sizes(before, 2026));
  after.forEach(({ list, blocks }) => blocks.forEach((b) => { for (let i = b.first; i < b.first + standing(b, 2026); i++) assert.ok(!near(list[i * 4], list[i * 4 + 1])); }));
  const flat = new Float32Array(16);
  const lot = { ground: flat, cols: 4, rows: 4, width: 65535, depth: 65535, buildings: [], roads: [], garden: [100, 100, 500, 500] };
  assert.equal(plantPalms(lot).palms.length, 8);
  assert.equal(plantPalms({ ...lot, cleared: [{ x: 100, z: 100, clear: 5 }] }).palms.length, 4);
});

test('the palm and the sea almonds of a street are planted with the city', () => {
  const [coconut] = items('coconut')[0].path;
  assert.ok(palmsOf(placed).some(([x, z]) => Math.hypot(x - coconut[0], z - coconut[1]) < 0.1));
  const almonds = items('almonds').flatMap((a) => a.path);
  almonds.forEach(([x, z]) => {
    const tree = treesOf(placed).find(([a, b]) => Math.hypot(a - x, b - z) < 0.1);
    assert.ok(tree && tree[3] === OPEN_ALMOND, 'the heading marks a tall green almond');
  });
});

test('wires hang from pole to pole', () => {
  const { body } = streetscape({ items: [{ kind: 'poles', path: [[0, 0], [20, 0]] }] });
  const middle = corners(body).filter((c) => Math.abs(c[0] - 10) < 0.1);
  assert.ok(middle.length > 0);
  assert.ok(middle.every((c) => c[1] > 5 && c[1] < 10));
});

test('the open almonds stand taller than the tropical kind and keep their leaves green', () => {
  assert.ok(OPEN_ALMOND > -9, 'still an almond to the shader');
  assert.ok(LEAFY_VERTEX.includes(`step(${(OPEN_ALMOND - 0.5).toFixed(1)}, place.w)`));
});

test('the kiosk is an open frame: nothing fills it at chest height between its posts', () => {
  const path = [[0, 0], [6, 0]];
  const { body } = streetscape({ items: [{ kind: 'hut', path, deep: 4, tall: 3, color: [0.3, 0.2, 0.1], look: 'kiosk' }] });
  const triangles = Array.from({ length: body.length / 30 }, (_, i) => corners(body.slice(i * 30, i * 30 + 30)));
  const covers = (tri_, x, y) => {
    const side = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    const s = [side(tri_[0], tri_[1]), side(tri_[1], tri_[2]), side(tri_[2], tri_[0])];
    return s.every((v) => v > 1e-9) || s.every((v) => v < -1e-9);
  };
  [0.8, 2.2, 3.7, 5.2].forEach((x) => assert.ok(!triangles.some((t) => covers(t, x, 1.8)), `open at ${x} m`));
});

test('the small things of a street stop being drawn far off, the buildings that replace blocks do not', () => {
  streets.forEach((s) => {
    const sheds = s.items.some((i) => i.kind === 'shed');
    assert.equal(s.near === undefined, sheds, s.id);
    if (!sheds) assert.ok(s.near >= 300 && s.near < 700, s.id);
  });
});

test('the slate sign wall is a narrow panel beside the long yellow shed, and no taller than it', () => {
  const [panel] = of('tabatingaRampa', 'panel');
  const yellow = of('tabatingaRampa', 'shed').filter((s) => s.surface === 'painted' && s.color[0] > s.color[2] + 0.2);
  const front = Math.max(...yellow.flatMap((s) => s.path.flatMap((a) => s.path.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])))));
  assert.ok(Math.hypot(panel.path[0][0] - panel.path[1][0], panel.path[0][1] - panel.path[1][1]) < front / 5);
  assert.ok(panel.high <= Math.max(...yellow.map((s) => s.tall)));
});

test('each hidden building carries its year, however many yards there are, and the shader reads it', () => {
  const size = { width: 65535, depth: 65535 };
  const table = new Uint16Array(6 * 8);
  for (let i = 0; i < 6; i++) table.set([i * 100, 0], i * 8);
  const yards = Array.from({ length: 5 }, (_, i) => ({ x: i * 100, z: 0, r: 10, from: 2021 + i }));
  assert.deepEqual([...goneYears(table, size, [...yards, { x: 0, z: 0, r: 10, from: 2030 }])], [...yards.map((y) => y.from * 16), 0]);
  assert.match(BUILDING_VERTEX, /in float gone;/);
  assert.match(BUILDING_VERTEX, /moment\.x >= gone \/ 16\.0\) rise = 0\.0/);
});

test('a street is drawn while any of it may be seen, and its near counts from its edge', () => {
  const street = { x: 0, z: 0, items: [{ path: [[0, 0], [300, 0]] }, { path: [[-20, 5]] }] };
  assert.equal(reachOf(street), 300);
  const one = { ...street, reach: reachOf(street), near: 400 };
  assert.equal(tooFar(one, [650, 0, 0], 0, 1500), false);
  assert.equal(tooFar(one, [750, 0, 0], 0, 1500), true);
  assert.equal(tooFar({ ...one, near: undefined }, [750, 0, 0], 0, 1500), false);
  assert.equal(tooFar(one, [650, 0, 0], 0, 200), true);
});

const area = ([a, b, c]) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
const triangles = (points) => Array.from({ length: points.length / 30 }, (_, i) => corners(points.slice(i * 30, i * 30 + 30)));

test('every shed is closed on top by a roof as large as its footprint', () => {
  items('shed').forEach((shed) => {
    const roof = triangles(streetscape({ items: [shed] }).body).filter((t) => t.every((c) => c[4] === 1 && Math.abs(c[1] - shed.tall) < 1e-6));
    const footprint = Math.abs(shed.path.reduce((sum, [x, z], i) => { const [u, v] = shed.path[(i + 1) % shed.path.length]; return sum + x * v - u * z; }, 0)) / 2;
    assert.ok(Math.abs(roof.reduce((sum, t) => sum + area(t), 0) - footprint) < footprint * 0.01, `${shed.path[0]}`);
  });
});

test('a wall tells the shader how high it goes, so low ones are stained under their eaves too', () => {
  [3, 7].forEach((tall) => {
    const { body } = streetscape({ items: [{ kind: 'shed', path: [[0, 0], [10, 0], [10, 10]], tall, color: [1, 1, 0], roof: [1, 1, 1] }] });
    const walls = corners(body).filter((c) => c[4] === 0);
    assert.ok(walls.length && walls.every((c) => Math.floor(c[9]) === SURFACE.corrugated && (c[9] % 1) * 64 === tall));
  });
});

test('a surface nobody draws is refused, not drawn flat', () => {
  const panel = (surface) => streetscape({ items: [{ kind: 'panel', path: [[0, 0], [1, 0]], high: 2, color: [1, 1, 1], surface }] });
  assert.throws(() => panel('corugated'), /corugated/);
  [undefined, 'flat', 'painted'].forEach((surface) => assert.ok(panel(surface).body.length));
});

test('the data colors the parts of a lean-to, board, curb, row of posts and kiosk', () => {
  const color = [0.11, 0.22, 0.33];
  const path = [[0, 0], [6, 0]];
  [{ kind: 'lean', deep: 3, tall: 3, roof: color }, { kind: 'board' }, { kind: 'curb' }, { kind: 'posts' }, { kind: 'hut', look: 'kiosk', deep: 4, tall: 3 }].forEach((item) => {
    const { body } = streetscape({ items: [{ path, color, ...item }] });
    assert.ok(corners(body).some((c) => color.every((v, i) => Math.abs(c[6 + i] - v) < 1e-9)), item.kind);
  });
});

// The roads of the map near the streets, as their middles and half widths; the renderer lays a sidewalk 1.8 m past the asphalt.
const roads = (() => {
  const rows = numbers('roads.bin');
  const [sx, sz] = [city.width / 65535, city.depth / 65535];
  return Array.from({ length: rows.length / 6 }, (_, i) => ({ a: [rows[i * 6] * sx, rows[i * 6 + 1] * sz], b: [rows[i * 6 + 2] * sx, rows[i * 6 + 3] * sz], half: rows[i * 6 + 4] / 200 }))
    .filter(({ a }) => streets.some((s) => Math.hypot(a[0] - s.x, a[1] - s.z) < 600));
})();
// Points along the edges of the triangles, below head and roof height.
const low = (points, under) => triangles(points).flatMap((t) => t.flatMap((a, i) => {
  const b = t[(i + 1) % 3];
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.4) || 1;
  return Array.from({ length: n }, (_, k) => [0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * k) / n));
})).filter((p) => p[1] < under);
const onto = ([x, , z], margin) => roads.find((r) => away([x, z], r.a, r.b) < r.half + margin);
const BUILDINGS = ['shed', 'panel', 'lean', 'hut', 'tables'];

test('no building of any street stands on a road of the map or on its sidewalk', () => {
  streets.forEach((s) => s.items.filter((i) => BUILDINGS.includes(i.kind)).forEach((item) => {
    const at = { ...item, path: item.path.map(([a, b]) => [s.x + a, s.z + b]) };
    low(streetscape({ items: [at] }).body, 2.5).forEach((p) => assert.ok(!onto(p, 1.6), `${s.id} ${item.kind} ${(p[0] - s.x).toFixed(1)},${(p[2] - s.z).toFixed(1)}`));
  }));
});

test('no furniture of any street stands on the asphalt, and no sidewalk of its own covers it', () => {
  streets.forEach((s) => s.items.forEach((item) => {
    if (BUILDINGS.includes(item.kind) || item.kind === 'gable') return;
    const at = { ...item, path: item.path.map(([a, b, ...rest]) => [s.x + a, s.z + b, ...rest]) };
    const { body, floor } = streetscape({ items: [at] });
    low(body, 2.5).forEach((p) => assert.ok(!onto(p, -0.4), `${s.id} ${item.kind} ${(p[0] - s.x).toFixed(1)},${(p[2] - s.z).toFixed(1)}`));
    const raised = triangles(floor).filter((t) => t[0][1] > 0.15);
    raised.forEach((t) => {
      const ring = t.map((c) => [c[0], c[2]]);
      const middle = [0, 1].map((k) => (ring[0][k] + ring[1][k] + ring[2][k]) / 3);
      assert.ok(!onto([middle[0], 0, middle[1]], -0.4), `${s.id} sidewalk ${(middle[0] - s.x).toFixed(1)},${(middle[1] - s.z).toFixed(1)}`);
    });
  }));
});

test('a street clears its lots only from the year it is drawn: before it the beach is as it was', () => {
  const clear = keptClear(placed);
  const lots = clear.filter((c) => c.from > 2000);
  assert.ok(lots.length >= items('clearing')[0].path.length);
  const all = readBeach(numbers('beach.bin'), city.width, city.depth, clear.filter((c) => !lots.includes(c)));
  const dated = readBeach(numbers('beach.bin'), city.width, city.depth, clear);
  const count = (kinds, year) => kinds.reduce((sum, { blocks }) => sum + blocks.reduce((n, block) => n + standing(block, year), 0), 0);
  assert.equal(count(dated, 1975), count(all, 2026));
  assert.ok(count(dated, 2026) < count(dated, 1975));
  // Drawing only the standing ones of a square leaves out exactly those inside a lot.
  dated.forEach(({ list, blocks }) => blocks.forEach((block) => {
    for (let i = 0; i < block.count; i++) {
      const [x, z] = [list[(block.first + i) * 4], list[(block.first + i) * 4 + 1]];
      assert.equal(i >= standing(block, 2026), lots.some((c) => Math.hypot(c.x - x, c.z - z) < c.clear));
    }
  }));
  const garden = [100, 100, 500, 500];
  const scale = { ground: new Float32Array(16), cols: 4, rows: 4, width: 65535, depth: 65535, buildings: [], roads: [], garden };
  const { palms, blocks } = plantPalms({ ...scale, cleared: [{ x: 100, z: 100, clear: 5, from: 2021 }] });
  assert.equal(palms.length, 8);
  assert.deepEqual([1975, 2026].map((year) => blocks.reduce((n, b) => n + standing(b, year), 0)), [2, 1]);
});

test('the grid of the planted forest keeps a lot free only from the year of its street', () => {
  const size = { width: 80, depth: 80 };
  const grid = takenCells({ ...size, buildings: [], roads: [], streams: [] });
  const circles = [{ x: 20, z: 20, clear: 15, from: 2021 }];
  assert.ok(withLots(grid, size, circles, 1975).cells.every((v) => v === 0));
  assert.ok(withLots(grid, size, circles, 2026).cells.some((v) => v === 128));
});
