import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPEN_ALMOND, keptClear, landmarkMesh, palmsOf, placeLandmarks, treesOf, yardsOf, goneTable, reachOf, streetBlocks, tooFar, SWAP, swapped, streetSwap } from '../src/city/landmarks.js';
import { LAWN_ROLE, SURFACE, streetscape } from '../src/city/street.js';
import { AFLOAT, PEOPLE_SINCE, readBeach } from '../src/city/beach.js';
import { plantPalms, standing } from '../src/city/palms.js';
import { blocksOf } from '../src/city/cull.js';
import { lotPatches, takenCells } from '../src/city/trees.js';
import { BUILDING_VERTEX, LANDMARK_FRAGMENT, LEAFY_VERTEX } from '../src/city/shaders.js';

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
// What the table of going years has to hold for a set of yards, worked out the plain way, building by building.
const goneYears = (table, { width, depth }, yards) => Uint16Array.from({ length: table.length / 8 }, (_, i) => {
  const at = [(table[i * 8] / 65535) * width, (table[i * 8 + 1] / 65535) * depth];
  const years = yards.filter((y) => Math.hypot(at[0] - y.x, at[1] - y.z) < y.r).map((y) => y.from);
  return years.length ? Math.round(Math.min(...years) * 16) : 0;
});

test('a street item of a kind nobody draws or reads is a typo', () => {
  const drawn = (kind) => { const { body, floor } = streetscape({ items: items(kind) }); return body.length + floor.length > 0; };
  const kinds = new Set(streets.flatMap((s) => s.items.map((i) => i.kind)));
  kinds.forEach((kind) => assert.ok(['yard', 'clearing', 'coconut', 'almonds'].includes(kind) || drawn(kind), kind));
});

test('the ground of a street lies flat just over the terrain, and every surface is one the shader draws', () => {
  streets.forEach((s) => {
    const { floor, body } = landmarkMesh(s);
    corners([...floor]).forEach((c) => assert.ok(c[1] > 0 && c[1] < 0.3 && c[4] === 1, s.id));
    [...corners([...floor]), ...corners([...body])].forEach((c) => assert.ok(c[9] === 0 || c[9] === LAWN_ROLE || Object.values(SURFACE).includes(Math.floor(c[9])), `${s.id} ${c[9]}`));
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

const rows = numbers('buildings.bin');
const spots = Array.from({ length: rows.length / 8 }, (_, i) => [(rows[i * 8] / 65535) * city.width, (rows[i * 8 + 1] / 65535) * city.depth]);
const hidden = (entries) => [...goneYears(rows, city, yardsOf(entries))].flatMap((year, i) => (year ? [i] : []));
const modeled = streets.filter(swapped);

test('a street that stands where blocks were is swapped with them by distance, the rest of a street only stops past its near', () => {
  assert.ok(modeled.length >= 4);
  streets.forEach((s) => {
    const built = s.items.some((i) => i.kind === 'shed' || i.kind === 'yard');
    assert.equal(swapped(s), built, s.id);
    assert.equal(s.near === undefined, built, s.id);
    if (!built) assert.ok(s.near >= 300 && s.near < 700, s.id);
  });
});

test('each swapped street hides the blocks under its own sheds, so it never leaves them to another', () => {
  modeled.forEach((s) => {
    const sheds = of(s.id, 'shed').map((i) => i.path);
    const own = new Set(hidden([s]));
    own.forEach((i) => assert.ok(sheds.some((ring) => inside(spots[i], ring) || distance(spots[i], [...ring, ring[0]]) < 6), `${s.id} hides ${spots[i]}`));
    spots.forEach((p, i) => { if (sheds.some((ring) => inside(p, ring))) assert.ok(own.has(i), `${s.id} stands on ${p}`); });
  });
});

test('seen from any distance and at any year, a street and its blocks are never both there nor both missing', () => {
  const update = streetSwap(placed);
  const ramp = modeled.find((s) => s.id === 'tabatingaRampa');
  const path = [2000, 900, 640, 560, 100, 0, 620, 700, 1500, 620, 500, 0, 3000];
  const own = new Map(modeled.map((s) => [s, new Set(hidden([s]))]));
  const retake = goneTable(rows.length / 8, streetBlocks(rows, city, placed));
  let gone = new Uint16Array(rows.length / 8);
  let changes = 0;
  path.forEach((d) => {
    const { shown, changed } = update([ramp.x, 0, ramp.z - d], 0);
    changes += changed;
    gone = (changed && retake(shown)?.years) || gone;
    assert.deepEqual(gone, goneYears(rows, city, yardsOf([...shown])), `the table at ${d} m`);
    modeled.forEach((s) => own.get(s).forEach((i) => [1975, 2000, 2020, 2022, 2026].forEach((year) => {
      const drawn = shown.has(s) && year >= s.from;
      const blockGone = gone[i] > 0 && year >= gone[i] / 16;
      const another = modeled.some((o) => o !== s && shown.has(o) && year >= o.from && own.get(o).has(i));
      assert.equal(blockGone, drawn || another, `${s.id} at ${d} m in ${year}`);
    })));
  });
  assert.ok(changes >= 6);
});

test('a street is swapped out past the far distance and back within the near one, from its edge and from above', () => {
  const one = { model: 'street', x: 0, z: 0, items: [{ kind: 'shed', path: [[0, 0], [50, 0]] }] };
  const update = streetSwap([one]);
  const at = (d, height = 0) => update([50 + d, 0, 0], height).shown.has(one);
  assert.deepEqual([at(SWAP.far + 100), at((SWAP.near + SWAP.far) / 2), at(SWAP.near - 10), at((SWAP.near + SWAP.far) / 2), at(SWAP.far + 10), at((SWAP.near + SWAP.far) / 2)], [false, false, true, true, false, false]);
  assert.equal(at(0, 2000), false);
  assert.equal(update([0, 0, 0], 0).changed, true);
  assert.equal(update([0, 0, 0], 0).changed, false);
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
  const street = { model: 'street', x: 0, z: 0, from: 2021, items: [{ kind: 'yard', path: yards.map((y) => [y.x, y.z, y.r]) }] };
  const listed = streetBlocks(table, size, [street, { ...street, from: 2030, items: [{ kind: 'yard', path: [[0, 0, 10]] }] }]);
  assert.deepEqual([...listed.values()], [yards.map((y, i) => [i, 2021 * 16]), [[0, 2030 * 16]]]);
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

test('no tree, palm or pole of any street stands on the asphalt of a road of the map', () => {
  const planted = ['almonds', 'coconut', 'slim', 'poles'];
  const on = streets.flatMap((s) => s.items.filter((i) => planted.includes(i.kind)).flatMap((i) => i.path
    .filter(([a, b]) => onto([s.x + a, 0, s.z + b], 0)).map(([a, b]) => `${s.id} ${i.kind} ${a.toFixed(1)},${b.toFixed(1)} at ${(s.x + a).toFixed(1)},${(s.z + b).toFixed(1)}`)));
  assert.deepEqual(on, []);
});

test('the trees of the seafront south are born with their street, as no source shows them before; those of the ramp are not', () => {
  const south = streets.filter((s) => s.id.startsWith('tabatingaSul'));
  const spots = [...treesOf(south), ...palmsOf(south)];
  assert.ok(spots.length > 20 && spots.every((p) => p.born === south[0].from));
  assert.ok([...treesOf(placed), ...palmsOf(placed)].filter((p) => !p.born).length > 0);
  const lot = { ground: new Float32Array(16), cols: 4, rows: 4, width: 65535, depth: 65535, buildings: [], roads: [] };
  const tree = (x, born) => Object.assign([x, 100, 0.5, 7], born && { born });
  const { shade, palms, blocks } = plantPalms({ ...lot, shading: [tree(10, 2021.15), tree(20), tree(30, 2021.15)], lined: [tree(40, 2021.15), tree(50)] });
  const drawn = (set, list, year) => set.flatMap((b) => Array.from({ length: standing(b, year) }, (_, k) => list[(b.first + k) * 4])).sort((a, b) => a - b);
  assert.deepEqual([1975, 2000, 2026].map((year) => drawn(shade.blocks, shade.list, year)), [[20], [20], [10, 20, 30]]);
  assert.deepEqual([2000, 2026].map((year) => drawn(blocks, palms, year)), [[50], [40, 50]]);
});

// A color handed over with its role already on it shifts every number after it, and the shapes come out twisted across the street.
test('every part of a street is made of corners of ten numbers that stay beside its own path', () => {
  streets.forEach((s) => s.items.forEach((item) => {
    const { body, floor } = streetscape({ items: [item] });
    const points = [...floor, ...body];
    assert.equal(points.length % 30, 0, `${s.id} ${item.kind}`);
    const xs = item.path.map(([x]) => x);
    const zs = item.path.map(([, z]) => z);
    // Poles carry a lamp arm and the roofs and canopies jut out; nothing reaches farther than that.
    const margin = 10;
    corners(points).forEach((c) => {
      assert.ok(c[0] > Math.min(...xs) - margin && c[0] < Math.max(...xs) + margin && c[2] > Math.min(...zs) - margin && c[2] < Math.max(...zs) + margin, `${s.id} ${item.kind} ${c[0]} ${c[2]}`);
      assert.ok(Math.abs(Math.hypot(c[3], c[4], c[5]) - 1) < 1e-3 || Math.hypot(c[3], c[4], c[5]) === 0, `${s.id} ${item.kind} normal`);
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

// The grid as it has to read in a year, rebuilt whole: what the patches have to add up to.
const rebuilt = ({ cells }, size, circles, year) => {
  const lots = takenCells({ ...size, buildings: [], roads: [], streams: [], clear: circles.filter((c) => year >= c.from) }).cells;
  return cells.map((held, k) => Math.max(held, lots[k]));
};
const patched = (cells, cols, { left, top, width }, data) => data.forEach((v, k) => { cells[(top + Math.floor(k / width)) * cols + left + (k % width)] = v; });

test('the patches of the lots add up to the whole grid rebuilt, in every state their years give', () => {
  const size = { width: 80, depth: 80 };
  const grid = takenCells({ ...size, buildings: [], roads: [], streams: [] });
  grid.cells[11] = 255;
  const circles = [{ x: 20, z: 20, clear: 15, from: 2021 }, { x: 34, z: 22, clear: 9, from: 2030 }, { x: 2, z: 78, clear: 12, from: 2021 }];
  const { years, patches } = lotPatches(grid, circles);
  assert.deepEqual(years, [2021, 2030]);
  const cells = grid.cells.slice();
  [[2026, 1], [2031, 2], [1975, 0], [2031, 2], [2021, 1]].forEach(([year, state]) => {
    patches.forEach((p) => patched(cells, grid.cols, p, p.data[state]));
    assert.deepEqual(cells, rebuilt(grid, size, circles, year), `${year}`);
  });
});

test('a window can be set on the last side of a shed, the one that closes its ring', () => {
  const window_ = { from: 3, at: 1, wide: 2, low: 1, high: 2, color: [0, 0, 1], surface: 'painted' };
  const { body } = streetscape({ items: [{ kind: 'shed', path: [[0, 0], [10, 0], [10, 10], [0, 10]], tall: 5, color: [1, 1, 0], roof: [1, 1, 1], details: [window_] }] });
  const blue = corners(body).filter((c) => c[6] === 0 && c[8] === 1);
  assert.ok(blue.length && blue.every((c) => Math.abs(c[0]) < 0.1 && c[2] >= 0 && c[2] <= 10));
});

// scene.js needs WebGL, so how it wires the tested parts together is read from its source.
const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');

test('the scene reaches each model as far as its items go and skips it only past that', () => {
  assert.match(scene, /const reach = reachOf\(one\);/);
  assert.match(scene, /monuments\.push\(\{ \.\.\.one, \.\.\.parts, place: one, swaps: swapped\(one\), reach,/);
  assert.match(scene, /const off = one\.swaps \? !modeled\.has\(one\.place\) \|\| \(cast && tooFar\(one, eye, clearance, cast\)\) : tooFar\(one, eye, clearance, limit\);/);
  // A street behind the view is left out by a smaller margin than a monument, which keeps the far views within budget.
  assert.match(scene, /if \(off \|\| !sees\(x, heightAt\(x, z\), z, \(model === 'street' \? 30 : 130\) \+ reach\)\) return;/);
});

// The pieces of the scene are cut from its source and run over a stand-in for the graphics card.
const part = (from, to) => {
  const start = scene.indexOf(from);
  const end = scene.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} ... ${to}`);
  return scene.slice(start, end);
};
const run = (code, given) => new Function(...Object.keys(given), code)(...Object.values(given));
const named = (calls) => new Proxy(calls, { get: (own, name) => own[name] ?? (/^[A-Z_0-9]+$/.test(name) ? name : () => {}) });

// A card that keeps what each buffer holds and how each vertex array reads them, so that a draw can be asked what it saw.
const holding = () => {
  const draws = [];
  let bound = null;
  let array = null;
  const gl = named({
    createBuffer: () => ({ data: null }),
    createVertexArray: () => ({ on: new Set(), reads: {}, every: {} }),
    bindBuffer: (target, buffer) => { if (target === 'ARRAY_BUFFER') bound = buffer; },
    bindVertexArray: (value) => { array = value; },
    bufferData: (target, data) => { bound.data = data.slice(); },
    bufferSubData: (target, at, data, first = 0, length = data.length - first) => { bound.data.set(data.subarray(first, first + length), at / data.BYTES_PER_ELEMENT); },
    enableVertexAttribArray: (i) => { array.on.add(i); },
    disableVertexAttribArray: (i) => { array.on.delete(i); },
    vertexAttribPointer: (i, size, type, normalized, stride, offset) => { array.reads[i] = { buffer: bound, offset }; },
    vertexAttribDivisor: (i, every) => { array.every[i] = every; },
  });
  const scatter = (count, instances) => draws.push({ instances, on: new Set(array.on), reads: { ...array.reads }, every: { ...array.every } });
  return { gl, draws, scatter };
};

test('the buildings are drawn reading, from attribute 5, the years of the streets modeled from where the eye is', () => {
  const { gl, draws, scatter } = holding();
  const mesh = () => ({ array: gl.createVertexArray(), held: gl.createBuffer(), count: 36 });
  const given = {
    gl, mesh, scatter, blocksOf, streetBlocks, goneTable, streetSwap, placed, city, buildings: rows,
    boxMesh: () => null, richMesh: () => null, programs: {}, use: () => () => {}, sees: () => true, heightAt: () => 0, within: { rich: 1000 },
  };
  const made = run(`${part('const city3d = blocksOf(', 'await breathe(0.22)')}
    return {
      sorted: city3d.sorted,
      frame: (eye, clearance) => { ${part('const streets = swap(eye, clearance);', 'const peak =')} },
      paint: (eye, clearance) => { ${part('const build3d = (cast) => {', 'const ahead =')} build3d(0); },
    };`, given);
  const ramp = modeled.find((s) => s.id === 'tabatingaRampa');
  const answer = streetSwap(placed);
  [0, 5000, 100, 640, 900].forEach((d) => {
    const eye = [ramp.x, 0, ramp.z - d];
    // In a frame something else was the last buffer bound.
    gl.bindBuffer('ARRAY_BUFFER', Object.assign(gl.createBuffer(), { data: new Uint16Array(rows.length / 8) }));
    made.frame(eye, 0);
    const expected = goneYears(made.sorted, city, yardsOf([...answer(eye, 0).shown]));
    draws.length = 0;
    made.paint(eye, 0);
    assert.ok(draws.length > 50);
    draws.forEach(({ on, reads, every }) => {
      assert.ok(on.has(5) && every[5] === 1, 'attribute 5 is on, once a building');
      assert.equal(reads[5].offset, reads[1].offset / 8, 'from the same building as the rest');
      assert.deepEqual(reads[5].buffer.data, expected, `at ${d} m`);
    });
  });
});

test('the years of the blocks are written only where a street came or left, and a block two streets take stays gone with either', () => {
  const [a, b] = [{}, {}];
  const retake = goneTable(10, new Map([[a, [[2, 50], [3, 50]]], [b, [[3, 40], [7, 40]]]]));
  const read = (shown) => { const { years, first, length } = retake(new Set(shown)); return [first, length, ...years]; };
  assert.deepEqual(read([a]), [2, 2, 0, 0, 50, 50, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(read([a, b]), [3, 5, 0, 0, 50, 40, 0, 0, 0, 40, 0, 0]);
  assert.deepEqual(read([b]), [2, 2, 0, 0, 0, 40, 0, 0, 0, 40, 0, 0]);
  assert.deepEqual(read([]), [3, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(retake(new Set()), null);
});

test('palms, people and boats are drawn only as many as stand in the year', () => {
  const block = { first: 0, count: 10, x: 0, z: 0, leaves: [2021.15, 2021.15, 2030] };
  const { gl, draws, scatter } = holding();
  const shape = () => ({ array: gl.createVertexArray(), count: 3 });
  const given = {
    gl, scatter, standing, programs: {}, use: () => () => {}, sees: () => true, eye: [0, 0, 0], clearance: 0, within: { palms: 100 }, PALM_FAR: 1000,
    planted: gl.createBuffer(), palm: shape(), nearPalm: shape(), shore: { blocks: [block], radius: 10 },
    things: [{ blocks: [block], radius: 10, where: gl.createBuffer(), makes: [{ ...shape(), from: 0, within: 100 }] }], AFLOAT, PEOPLE_SINCE,
  };
  [['const line = (cast) => {', 'const pile = () => {', 'line', 2], ['const visit = (cast) => {', 'const line = (cast) => {', 'visit', 1]].forEach(([from, to, name, passes]) => {
    [[2020, 10], [2026, 8], [2031, 7]].forEach(([year, count]) => {
      draws.length = 0;
      run(`let at; ${part(from, to)} ${name}(0);`, { ...given, moment: { year } });
      assert.deepEqual(draws.map((d) => d.instances), Array(passes).fill(count), `${name} in ${year}`);
    });
  });
});

test('the scene takes the planted trees off the lots of the streets from their year on, sending only their cells', () => {
  const uploads = [];
  let unit;
  let grid;
  const gl = named({
    activeTexture: (value) => { unit = value; },
    texImage2D: (...args) => { grid = args.at(-1); },
    texSubImage2D: (target, level, left, top, width, height, format, type, data) => { assert.equal(unit, 'TEXTURE9'); uploads.push([{ left, top, width, height }, data]); },
  });
  const texture = (at, upload) => { assert.equal(at, 9); upload(); };
  const given = { gl, texture, takenCells, lotPatches, keptClear, city, placed, buildings: [], roads: [], streams: [] };
  const clearLots = run(`${part('const held = takenCells(', 'gl.activeTexture(gl.TEXTURE10)')}return clearLots;`, given);
  const cols = Math.ceil(city.width / 8);
  const lots = keptClear(placed).filter((c) => c.from > -Infinity);
  const texels = grid.slice();
  const cross = (year) => {
    uploads.length = 0;
    clearLots(year);
    uploads.forEach(([at, data]) => { assert.equal(data.length, at.width * at.height); patched(texels, cols, at, data); });
    return uploads.reduce((n, [, data]) => n + data.length, 0);
  };
  assert.equal(cross(1975), 0);
  const sent = cross(2026);
  assert.ok(sent > 0 && sent < grid.length / 100, `${sent} cells sent`);
  // Compared as bytes: a list of the differences among millions of cells would take minutes to print.
  assert.equal(Buffer.compare(texels, rebuilt({ cells: grid }, city, lots, 2026)), 0);
  assert.ok(texels.reduce((n, v, i) => n + (v !== grid[i]), 0) > 50);
  assert.equal(cross(2026), 0, 'only a year that crosses a street sends cells again');
  cross(1975);
  assert.equal(Buffer.compare(texels, grid), 0);
  assert.match(part('const draw = (view, moment', "lap('start');"), /\n    clearLots\(moment\.year\);/);
  // Rows are not always a multiple of four bytes, as WebGL takes them to be unless told.
  assert.deepEqual([...scene.matchAll(/UNPACK_ALIGNMENT, (\d)/g)].map(([, bytes]) => bytes), ['1']);
});

test('the trees listed one by one are drawn only as many as stand in the year', () => {
  const block = { first: 0, count: 10, x: 0, z: 0, leaves: [2021.15, 2021.15, 2030] };
  const { gl, draws, scatter } = holding();
  const shape = () => ({ array: gl.createVertexArray(), count: 3 });
  const given = {
    gl, scatter, standing, programs: {}, use: () => () => {}, sees: () => true, plant: () => {}, line: () => {}, eye: [0, 0, 0], clearance: 0,
    GROVE: { reach: 1000 }, PINES: {}, HERD: {}, within: { leaves: 100, sprigs: 0, understory: 0 }, shading: gl.createBuffer(), shore: { shade: { blocks: [block], radius: 10 } },
    tree: null, pine: null, beast: null, woods: null, thicket: null, understory: null, leafyTree: shape(), nearTree: shape(),
  };
  [[2020, 10], [2026, 8], [2031, 7]].forEach(([year, count]) => {
    draws.length = 0;
    run(`let at; ${part('const grow = (cast) => {', 'if (surveyed) pile();')} grow(0);`, { ...given, moment: { year, sand: 0, ice: 0, lava: 0, cool: 0, natural: 0, beasts: 0 } });
    assert.deepEqual(draws.map((d) => d.instances), [count, count], `in ${year}`);
  });
});

test('the stain under the eaves follows how high each wall goes', () => {
  const [, expression] = /float eaves = (step\(0\.5, top\).*?) \* smoothstep\(0\.3/.exec(LANDMARK_FRAGMENT);
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const step = (edge, x) => (x < edge ? 0 : 1);
  const eaves = new Function('top', 'h', 'step', 'smoothstep', `return ${expression};`);
  [2, 4, 6.5].forEach((top) => {
    assert.ok(eaves(top, top - 0.15, step, smoothstep) > 0.9, `under the eaves of a wall of ${top} m`);
    assert.equal(eaves(top, top - 2.5, step, smoothstep), 0, `well below the eaves of a wall of ${top} m`);
  });
  assert.equal(eaves(0, 1, step, smoothstep), 0, 'no eaves, no stain');
});

test('the flat lots by the seafront have no hill left by the surface model', () => {
  const file = readFileSync(new URL('ground.bin', folder));
  const heights = new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const { cols, rows } = city.ground;
  [[-45.27541, -23.57680], [-45.27569, -23.57681], [-45.27542, -23.57708]].forEach(([lon, lat]) => {
    const col = Math.floor(((lon - city.west) / (city.east - city.west)) * cols);
    const row = Math.floor(((city.north - lat) / (city.north - city.south)) * rows);
    assert.ok(heights[row * cols + col] <= 25, `${lon} ${lat}: ${heights[row * cols + col] / 10} m`);
  });
  // The committed ground is what the tool leaves: each cell at the height written there, so that a run changes nothing.
  const tool = readFileSync(new URL('../tools/flatten_spikes.py', import.meta.url), 'utf8');
  const spikes = [...tool.match(/^SPIKES = \[(.*)\]$/m)[1].matchAll(/\(([-\d.]+), ([-\d.]+), (\d+)\)/g)].map((m) => m.slice(1).map(Number));
  assert.equal(spikes.length, 3);
  spikes.forEach(([lon, lat, height]) => {
    const col = Math.floor(((lon - city.west) / (city.east - city.west)) * cols);
    const row = Math.floor(((city.north - lat) / (city.north - city.south)) * rows);
    assert.equal(heights[row * cols + col], height);
  });
  const build = readFileSync(new URL('../tools/build_city.py', import.meta.url), 'utf8');
  assert.match(build, /level\(stored, WEST, EAST, SOUTH, NORTH\)\nstored\.tofile\(out \/ 'ground\.bin'\)/);
});
