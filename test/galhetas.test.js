import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GALHETAS, GALHETAS_FLOOR, profile } from '../src/city/galhetas.js';
import { keptClear, landmarkMesh, landmarkShapes, palmFree, palmsOf, placeLandmarks, shrubsOf, treesOf, yardsOf } from '../src/city/landmarks.js';
import { plantPalms } from '../src/city/palms.js';
import { coverOf, offRock } from '../src/city/rocks.js';
import { planting } from '../src/city/trees.js';
import { LESTE } from '../src/city/leste.js';
import { shareCorners } from '../src/city/cull.js';
import { shapeOf, sow } from '../src/city/sward.js';
import { STREWN, front, tufts } from '../src/city/detail.js';
import { streetscape } from '../src/city/street.js';
import { surfaceAt } from '../src/city/relief.js';
import { LANDMARK_FRAGMENT, SOWN_VERTEX } from '../src/city/shaders.js';
import { deckedRoads, noSidewalkRows } from '../src/city/bridges.js';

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
  assert.equal(street.length, 4);
  assert.ok(street.every((one) => one.from === 2021.15));
  assert.ok(street[0].items.some((item) => item.kind === 'yard'));
  street.forEach((one) => Object.values(landmarkMesh(one)).forEach((mesh) => assert.ok(mesh.every(Number.isFinite), one.id)));
});

const bytesOf = (meshes) => meshes.reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);

test('the entries of the road weigh under 20 MB, meshes and sown shapes together', () => {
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


test('the thinned edges and the faded ends of the track come down to the ground', () => {
  const made = corners(GALHETAS_FLOOR.track({ path: [[0, 0], [20, 0]], half: 3, fade: [true, true], light: true }));
  // Where earth hardly covers the ground it lies on it.
  const thinned = made.filter((c) => c[9] >= STREWN.soil && c[9] < STREWN.soil + 0.06);
  assert.ok(thinned.length > 100 && thinned.every((c) => c[1] < 0.05), `${Math.max(...thinned.map((c) => c[1]))}`);
  // In the middle it stands at the height of a floor, and at both ends it is down.
  assert.ok(made.filter((c) => Math.abs(c[0] - 10) < 0.6 && Math.abs(c[2]) < 2).every((c) => c[1] > 0.25));
  assert.ok(made.filter((c) => c[0] < 0.01 || c[0] > 19.99).every((c) => c[1] < 0.02));
  // An end that lies on a road narrower than the track comes down to the ground beside it.
  const over = corners(GALHETAS_FLOOR.track({ path: [[0, 0], [20, 0]], half: 3.5, fade: [false, true], on: 0.266, past: 2.9, light: true })).filter((c) => c[0] > 19.99);
  assert.ok(over.some((c) => Math.abs(c[2]) < 2.5 && c[1] > 0.25) && over.filter((c) => Math.abs(c[2]) > 3).every((c) => c[1] < 0.02));
});

test('the floor of the track covers the map road where it turns the corner toward the bridge road', () => {
  const [, road] = street;
  const [, corner] = road.items.filter((i) => i.kind === 'clearing');
  const floor = (landmarkShapes(road).floor ?? []).flatMap(({ points, order }) => Array.from({ length: order.length / 3 }, (_, t) => [0, 1, 2].map((k) => [points[order[t * 3 + k] * 10], points[order[t * 3 + k] * 10 + 2]])));
  const covered = ([x, z]) => floor.some((t) => {
    const turns = t.map(([ax, az], i) => (t[(i + 1) % 3][0] - ax) * (z - az) - (t[(i + 1) % 3][1] - az) * (x - ax));
    return turns.every((v) => v >= -1e-6) || turns.every((v) => v <= 1e-6);
  });
  const bare = corner.path.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = corner.path[i];
    const long = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    return Array.from({ length: Math.ceil(long) }, (_, d) => [-2, -1, 0, 1, 2].map((out) => [ax + ux * d - uz * out, az + uz * d + ux * out])).flat();
  }).filter((p) => !covered(p));
  assert.ok(corner.path.length > 8);
  assert.deepEqual(bare, []);
});

test('no banana leaf of the two roads past the last bend comes through a wall', () => {
  const both = placeLandmarks(data('landmarks.json'), data('city.json')).filter((one) => /^tabatinga(Leste|Galhetas)/.test(one.id));
  const walls = both.flatMap((e) => e.items.filter((i) => /wall$/.test(i.kind) && i.high).flatMap((i) => i.path.slice(1).map((b, k) => ({ a: [i.path[k][0] + e.x, i.path[k][1] + e.z], b: [b[0] + e.x, b[1] + e.z], high: i.high }))));
  // Whether the edge from p to q passes through the upright face of a wall, under its top.
  const through = (p, q, { a, b, high }) => {
    const r = [q[0] - p[0], q[2] - p[2]];
    const s = [b[0] - a[0], b[1] - a[1]];
    const d = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(d) < 1e-9) return false;
    const t = ((a[0] - p[0]) * s[1] - (a[1] - p[2]) * s[0]) / d;
    const u = ((a[0] - p[0]) * r[1] - (a[1] - p[2]) * r[0]) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 && p[1] + (q[1] - p[1]) * t < high;
  };
  both.forEach((e) => e.items.filter((i) => i.kind === 'bananas').forEach((item) => {
    const made = corners(GALHETAS.bananas(item)).map(([x, y, z]) => [x + e.x, y, z + e.z]);
    const near = walls.filter((w) => made.some(([x, , z]) => Math.hypot(x - w.a[0], z - w.a[1]) < 15));
    for (let i = 0; i < made.length; i += 3) {
      const face = made.slice(i, i + 3);
      assert.ok(!near.some((w) => face.some((p, k) => through(p, face[(k + 1) % 3], w))), `${e.id} ${(face[0][0] - e.x).toFixed(1)},${(face[0][2] - e.z).toFixed(1)}`);
    }
  }));
});

test('grass raised to the foot of a wall has a floor under each of its blades', () => {
  const both = placeLandmarks(data('landmarks.json'), data('city.json')).filter((one) => /^tabatinga(Leste|Galhetas)/.test(one.id));
  // Every floor of the two roads in one frame, that of the city.
  const floor = both.flatMap((e) => {
    const made = streetscape({ items: e.items, x: e.x, z: e.z }).floor ?? [];
    return Array.from({ length: made.length / 30 }, (_, t) => [0, 10, 20].map((k) => [made[t * 30 + k] + e.x, made[t * 30 + k + 1], made[t * 30 + k + 2] + e.z]));
  });
  const height = (x, z, near) => near.reduce((top, [a, b, c]) => {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    return u >= 0 && v >= 0 && u + v <= 1 ? Math.max(top, u * a[1] + v * b[1] + (1 - u - v) * c[1]) : top;
  }, 0);
  both.filter((e) => e.id.startsWith('tabatingaGalhetas')).forEach((e) => e.items.filter((i) => i.kind === 'grass' && i.y > 0.15).forEach(({ path: [a, b], from = 0, to = 0.6, per = 9, seed, y, tall }) => {
    const made = corners(tufts(front(a, b), from, to, per, seed, y, tall)).map(([x, up, z]) => [x + e.x, up, z + e.z]);
    const roots = made.filter((c) => c[1] < y + 0.001);
    const near = floor.filter((t) => t.some((p) => Math.hypot(p[0] - a[0] - e.x, p[2] - a[1] - e.z) < 12));
    roots.forEach(([x, , z]) => assert.ok(height(x, z, near) > y - 0.06, `${e.id} ${(x - e.x).toFixed(1)},${(z - e.z).toFixed(1)}`));
  }));
});

test('the road does not show through a puddle where the ground under both bends', () => {
  const city = data('city.json');
  const { cols, rows } = city.ground;
  const bytes = readFileSync(new URL('../data/city/caraguatatuba/ground.bin', import.meta.url));
  const ground = Float32Array.from(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), (v) => v / 10);
  // The height a floor is draped on by its vertex shader: the triangles of the terrain where the street is laid on them,
  // or else the smooth ground or the triangles, the higher.
  const terrain = (x, z, laid) => {
    const [u, v] = [(x / city.width) * cols - 0.5, (z / city.depth) * rows - 0.5];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a, b) => ground[(j + b) * cols + i + a];
    const smooth = (at(0, 0) * (1 - u + i) + at(1, 0) * (u - i)) * (1 - v + j) + (at(0, 1) * (1 - u + i) + at(1, 1) * (u - i)) * (v - j);
    return laid === 'terrain' ? surfaceAt(ground, cols, rows, u, v, -1e4) : Math.max(smooth, surfaceAt(ground, cols, rows, u, v, -1e4));
  };
  const draped = (e, item) => {
    // With the puddles of its street, which the road sinks under.
    const made = streetscape({ items: [item, ...(item.kind === 'track' ? e.items.filter((i) => i.kind === 'puddles') : [])], sown: e.sown, x: e.x, z: e.z }).floor;
    return Array.from({ length: made.length / 30 }, (_, t) => [0, 10, 20].map((k) => {
      const [x, z] = [made[t * 30 + k] + e.x, made[t * 30 + k + 2] + e.z];
      return [x, terrain(x, z, e.laid) + made[t * 30 + k + 1], z];
    }));
  };
  const height = (faces, x, z) => faces.reduce((top, [a, b, c]) => {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    return u >= 0 && v >= 0 && u + v <= 1 ? Math.max(top, u * a[1] + v * b[1] + (1 - u - v) * c[1]) : top;
  }, -1e9);
  street.filter((e) => e.items.some((i) => i.kind === 'puddles')).forEach((e) => {
    const pools = e.items.filter((i) => i.kind === 'puddles');
    // The road alone: the water that comes with it is taken out by its height.
    const roads = e.items.filter((i) => i.kind === 'track').flatMap((i) => draped(e, i).slice(0, streetscape({ items: [i], sown: e.sown, x: e.x, z: e.z }).floor.length / 30));
    pools.forEach((item) => item.path.forEach((spot, k) => {
      const water = draped(e, { ...item, path: [spot], seed: (item.seed ?? 8) + k });
      const [x, z] = [spot[0] + e.x, spot[1] + e.z];
      const near = (faces) => faces.filter((f) => f.some((p) => Math.hypot(p[0] - x, p[2] - z) < 4));
      const [under, over] = [near(roads), near(water)];
      let shows = 0;
      for (let i = -20; i <= 20; i++) {
        for (let j = -20; j <= 20; j++) {
          const [px, pz] = [x + i * 0.03, z + j * 0.03];
          const top = height(over, px, pz);
          if (top > -1e9 && height(under, px, pz) > top - 0.002) shows++;
        }
      }
      assert.equal(shows, 0, `${e.id} puddle ${k} of ${item.path.length}`);
    }));
  });
});

test('no wall, pillar or house of the road stands on a paved road of the map or on its sidewalk', () => {
  const city = data('city.json');
  const raw = readFileSync(new URL('../data/city/caraguatatuba/roads.bin', import.meta.url));
  const rows = deckedRoads(new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2), city);
  // The roads of earth have no sidewalk, and their width is that of the floors laid on them.
  const marked = noSidewalkRows(rows, city, street.flatMap((e) => e.items.flatMap((i) => (i.unpaved ? [i.unpaved] : []))));
  const [sx, sz] = [city.width / 65535, city.depth / 65535];
  const paved = Array.from({ length: rows.length / 6 }, (_, i) => ({ a: [rows[i * 6] * sx, rows[i * 6 + 1] * sz], b: [rows[i * 6 + 2] * sx, rows[i * 6 + 3] * sz], half: rows[i * 6 + 4] / 200 }))
    .filter((r, i) => marked[i] < 2 && street.some((e) => Math.hypot(r.a[0] - e.x, r.a[1] - e.z) < 300));
  const away = (x, z, { a, b }) => {
    const [vx, vz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1)));
    const far = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
    // Past the end of a stretch the sidewalk of the next one is measured by its own: here only the asphalt counts.
    return t > 0 && t < 1 ? far : far + 1.8;
  };
  const built = /wall|pillar|stones|boulders|hip|shed|slotbox|blockwork/;
  street.forEach((e) => e.items.forEach((item, n) => {
    if (!built.test(item.kind)) return;
    const made = streetscape({ items: [item], sown: e.sown, x: e.x, z: e.z }).body ?? [];
    for (let i = 0; i < made.length; i += 10) {
      const [x, y, z] = [made[i] + e.x, made[i + 1], made[i + 2] + e.z];
      if (y < 2.5) paved.forEach((r) => assert.ok(away(x, z, r) > r.half + 1.8, `${e.id} ${n} ${item.kind} ${(x - e.x).toFixed(1)},${(z - e.z).toFixed(1)}`));
    }
  }));
});

test('no leaf or stem of the climber comes through the wall it grows behind', () => {
  street.flatMap((e) => e.items.filter((i) => i.kind === 'climber').map((i) => streetscape({ items: [i], sown: e.sown, x: e.x, z: e.z }).body)).forEach((mesh) => {
    assert.ok(mesh.length > 0);
  });
  const path = [[0, 0], [-6, -3], [-14, -10]];
  const mesh = GALHETAS.climber({ path, top: 1.75, back: 1 });
  let over = 0;
  for (let i = 0; i < mesh.length; i += 10) {
    // The side it grows on, measured from the stretch of wall beside the corner.
    const sides = path.slice(1).map((b, k) => {
      const a = path[k];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const s = (mesh[i] - a[0]) * ux + (mesh[i + 2] - a[1]) * uz;
      return { gap: Math.max(0, -s, s - long), d: -(mesh[i] - a[0]) * uz + (mesh[i + 2] - a[1]) * ux };
    }).sort((p, q) => p.gap - q.gap || Math.abs(p.d) - Math.abs(q.d));
    if (mesh[i + 1] < 1.8) assert.ok(sides[0].d > 0.1, `${mesh[i].toFixed(2)},${mesh[i + 1].toFixed(2)},${mesh[i + 2].toFixed(2)} ${sides[0].d.toFixed(2)}`);
    else if (sides[0].d < 0) over++;
  }
  assert.ok(over > 0, 'some of it spills over the top');
});

test('where the smooth ground stands high over the terrain, the road is laid on the triangles the camera walks', () => {
  const city = data('city.json');
  const { cols, rows } = city.ground;
  const bytes = readFileSync(new URL('../data/city/caraguatatuba/ground.bin', import.meta.url));
  const ground = Float32Array.from(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), (v) => v / 10);
  // How far the smooth ground stands over the terrain's triangles at a place in meters.
  const lift = (x, z) => {
    const [u, v] = [(x / city.width) * cols - 0.5, (z / city.depth) * rows - 0.5];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a, b) => ground[(j + b) * cols + i + a];
    const smooth = (at(0, 0) * (1 - u + i) + at(1, 0) * (u - i)) * (1 - v + j) + (at(0, 1) * (1 - u + i) + at(1, 1) * (u - i)) * (v - j);
    return smooth - surfaceAt(ground, cols, rows, u, v, -1e4);
  };
  let worst = 0;
  street.forEach((e) => {
    const { floor } = streetscape(e);
    for (let i = 0; i < floor.length; i += 10) {
      const up = lift(floor[i] + e.x, floor[i + 2] + e.z);
      if (e.laid === 'terrain') worst = Math.max(worst, up);
      else assert.ok(up < 0.2, `${e.id} stands ${up.toFixed(2)} over the terrain`);
    }
  });
  assert.ok(worst > 1, `the corner is still where the two grounds part: ${worst}`);
  assert.match(SOWN_VERTEX, /grown\.w < -0\.5 \? surfaceOver/);
  assert.ok(sow(street.filter((e) => e.laid)).every((plant) => plant.row[7] === -1));
});

const all = ['landmarks.json', 'gates.json', 'pools.json', 'courts.json'].flatMap(data);
const city = data('city.json');

test('every clearing, yard and circle of the city has a finite place and radius, and one without is refused by name', () => {
  const placed = placeLandmarks(all, city);
  const circles = [...keptClear(placed), ...palmFree(placed)];
  assert.ok(circles.length > 1000);
  assert.deepEqual(circles.filter((c) => ![c.x, c.z, c.clear].every(Number.isFinite)), []);
  assert.deepEqual(yardsOf(placed).filter((c) => ![c.x, c.z, c.r].every(Number.isFinite)), []);
  ['clearing', 'yard'].forEach((kind) => {
    const bad = [{ id: 'someStreet', model: 'street', items: [{ kind, path: [[-45.27, -23.57, 3], [-45.27, -23.571]] }] }];
    assert.throws(() => placeLandmarks(bad, city), /someStreet/);
  });
});

test('the only plants of the city that the road takes away stand inside the circles it keeps clear', () => {
  const words = (name) => {
    const bytes = readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
    return new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
  };
  const raw = readFileSync(new URL('../data/city/caraguatatuba/ground.bin', import.meta.url));
  const ground = Float32Array.from(new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2), (v) => v / 10);
  const [shore, buildings, roads, streams, garden] = ['shore.bin', 'buildings.bin', 'roads.bin', 'streams.bin', 'palms.bin'].map(words);
  const covers = coverOf(data('rocky.json'), shore, city);
  const planted = (list) => {
    const placed = placeLandmarks(list, city);
    return plantPalms({ ground, cols: city.ground.cols, rows: city.ground.rows, width: city.width, depth: city.depth, buildings, roads, shore, streams, shading: [...treesOf(placed), ...shrubsOf(placed)], garden, lined: palmsOf(placed), cleared: [...placed.filter((l) => l.model === 'pool'), ...keptClear(placed), ...palmFree(placed), ...offRock({ shore, width: city.width, depth: city.depth, covers })] });
  };
  // Each block lists those that stand for good first, and then those that leave, with the years they do.
  const standing = ({ list, blocks }, year) => new Set(blocks.flatMap(({ first, count, born, leaves }) => (born > year ? [] : Array.from({ length: count }, (_, k) => {
    const going = leaves[k - (count - leaves.length)];
    return going <= year ? null : `${list[(first + k) * 4].toFixed(2)} ${list[(first + k) * 4 + 1].toFixed(2)}`;
  }).filter(Boolean))));
  const ours = (one) => one.id?.startsWith('tabatingaGalhetas');
  const [without, made] = [planted(all.filter((one) => !ours(one))), planted(all)];
  const circles = keptClear(placeLandmarks(all.filter(ours), city));
  [2021.5, 2027].forEach((year) => {
    [['palms', (p) => ({ list: p.palms, blocks: p.blocks })], ['trees and shrubs', (p) => p.shade]].forEach(([name, pick]) => {
      const [before, after] = [without, made].map((p) => standing(pick(p), year));
      assert.ok(before.size > 500, name);
      const far = [...before].filter((key) => !after.has(key)).filter((key) => {
        const [x, z] = key.split(' ').map(Number);
        return !circles.some((c) => Math.hypot(c.x - x, c.z - z) <= c.clear + 1.51);
      });
      assert.deepEqual(far, [], `${name} in ${year}`);
    });
  });
});

test('a floor that climbs above the eye keeps its normal up, and turns it only when seen from beneath', () => {
  const [, body] = /vec3 n = normalize\(facing\);\n([\s\S]*?)#ifndef FLOOR/.exec(LANDMARK_FRAGMENT);
  // The lines the floor program compiles between the two, then those of the others.
  const compiled = (floor) => body.replace(/#ifdef FLOOR\n([\s\S]*?)#else\n([\s\S]*?)#endif\n/g, (_, yes, no) => (floor ? yes : no));
  // up: the normal's y; faces: its dot with the way to the eye; triangle: the y of the drawn triangle's normal on the
  // side the eye is on.
  const turned = (floor, up, faces, triangle) => {
    const code = compiled(floor);
    const [, condition] = /if \((.*)\) n = -n;/.exec(code);
    const beneath = /bool beneath = (.*);/.exec(code)?.[1];
    const dot = (a) => (a === 'n' ? faces : -1);
    return new Function('n', 'eye', 'spot', 'side', 'ray', 'dot', `const beneath = ${beneath ?? false}; return ${condition};`)({ y: up }, null, null, { y: triangle }, null, (a) => dot(a?.y === up ? 'n' : 'side'));
  };
  assert.equal(turned(true, 1, -0.2, 0.9), false, 'a floor higher than the eye, seen from above its slope');
  assert.equal(turned(true, 1, -0.2, -1), true, 'a floor seen from beneath');
  assert.equal(turned(true, 0, -0.2, 0.9), true, 'the side of a paving seen from behind');
  assert.equal(turned(false, 1, -0.2, 0.9), true, 'the other programs are as they were');
});

test('the ground about every puddle is wet: darker than the road it lies on and of the same earth', () => {
  const e = street.find((one) => one.items.some((i) => i.kind === 'puddles'));
  const floorOf = (items) => corners(items.flatMap((item) => streetscape({ items: [item], sown: e.sown, x: e.x, z: e.z }).floor));
  const road = floorOf(e.items.filter((i) => i.kind === 'track'));
  const mean = (list) => [6, 7, 8].map((k) => list.reduce((sum, c) => sum + c[k], 0) / list.length);
  const light = (c) => c[0] + c[1] + c[2];
  e.items.filter((i) => i.kind === 'puddles').forEach((item) => item.path.forEach(([x, z], k) => {
    const under = mean(road.filter((c) => Math.abs(Math.hypot(c[0] - x, c[2] - z) - 1.25) < 0.75));
    const water = floorOf([{ ...item, path: [[x, z]], seed: (item.seed ?? 8) + k, brown: item.brown?.includes(k) ? [0] : [] }]);
    const far = Math.max(...water.map((c) => Math.hypot(c[0] - x, c[2] - z)));
    const rim = mean(water.filter((c) => Math.hypot(c[0] - x, c[2] - z) > far * 0.5));
    assert.ok(light(rim) < light(under) * 0.92, `puddle ${k}: rim ${light(rim).toFixed(2)} on ${light(under).toFixed(2)}`);
    assert.ok(Math.abs(rim[0] / rim[2] - under[0] / under[2]) < 0.45, `puddle ${k}: ${(rim[0] / rim[2]).toFixed(2)} on ${(under[0] / under[2]).toFixed(2)}`);
  }));
});

test('no tree of the forest stands so near a wall of the road that its crown comes through it', () => {
  const circles = keptClear(placeLandmarks(data('landmarks.json'), data('city.json')));
  const walls = street.flatMap((e) => e.items.filter((i) => i.kind === 'limewall')
    .flatMap((i) => i.path.slice(1).map((b, k) => [i.path[k], b].map(([x, z]) => [x + e.x, z + e.z]))));
  assert.ok(walls.length > 4);
  walls.forEach(([[ax, az], [bx, bz]]) => {
    const long = Math.hypot(bx - ax, bz - az);
    // The cells of the planting grid are 8 m, each with one place for its tree.
    for (let i = Math.floor(Math.min(ax, bx) / 8) - 1; i <= Math.floor(Math.max(ax, bx) / 8) + 1; i++) {
      for (let j = Math.floor(Math.min(az, bz) / 8) - 1; j <= Math.floor(Math.max(az, bz) / 8) + 1; j++) {
        const [x, z] = planting(i, j);
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long ** 2));
        if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) > 2.5) continue;
        assert.ok(circles.some((c) => c.from <= 2027 && Math.hypot(x - c.x, z - c.z) < c.clear), `a tree at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  });
});

test('a seam of crept earth thins at its two ends, and the verges of the join have one across theirs', () => {
  const seam = corners(LESTE.brim({ path: [[0, 0], [6, 0]], light: true }));
  const held = (test_) => Math.max(...seam.filter(([x]) => test_(x)).map((c) => c[9] % 1));
  assert.ok(held((x) => x < 0.1) < 0.4 && held((x) => x > 5.9) < 0.4, `${held((x) => x < 0.1)}`);
  assert.ok(held((x) => x > 2 && x < 4) > 0.9);
  const bridge = data('landmarks.json').find((e) => e.id === 'tabatingaLestePonte').items;
  const soft = bridge.filter((i) => i.kind === 'brim' && i.low === undefined);
  const covered = ([x, z]) => soft.some(({ path: [a, b] }) => {
    const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)));
    return Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t) < 0.000006;
  });
  // The corners of the four verges where the join meets them, which ended square on the ground of the map.
  // Four of the corners are on the east side of the join and four on the west, all within some meters of it.
  const ends = bridge.filter((i) => i.kind === 'ground' && i.carriageway).flatMap((i) => i.path)
    .filter(([x, z]) => Math.hypot(x + 45.2729722, z + 23.5774767) < 0.00008);
  assert.ok(ends.length >= 4, `${ends.length}`);
  ends.filter(([x, z]) => Math.hypot(x + 45.2729722, z + 23.5774767) < 0.00006).forEach((p) => assert.ok(covered(p), `${p}`));
});

test('a seam keeps full cover where another goes on from it, and thins where it ends alone', () => {
  const seams = placeLandmarks(data('landmarks.json'), data('city.json'))
    .flatMap(({ x, z, items = [] }) => items.filter((i) => i.kind === 'brim').map((item) => ({ item, ends: item.path.map(([a, b]) => [a + x, b + z]) })));
  let [joined, free] = [0, 0];
  seams.forEach(({ item, ends }) => {
    const mesh = corners(LESTE.brim({ ...item, light: true }));
    const [[ax, az], [bx, bz]] = item.path;
    const long = Math.hypot(bx - ax, bz - az);
    const along = ([x, , z]) => ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long;
    const held = (list) => Math.max(...list.map((c) => c[9] % 1));
    ends.forEach((end, k) => {
      // The corners of the end row lie across the path at that end, as far out as the seam is wide.
      const row = mesh.filter((c) => Math.abs(along(c) - k * long) < 0.01);
      assert.ok(row.length > 0, `${end}`);
      const alone = !seams.some((other) => other.item !== item && other.ends.some((e) => Math.hypot(e[0] - end[0], e[1] - end[1]) < 0.3));
      if (alone) free++; else joined++;
      assert.ok(alone ? held(row) < 0.4 * held(mesh) : held(row) > 0.9 * held(mesh), `${alone ? 'free' : 'joined'} end at ${end}: ${held(row)} of ${held(mesh)}`);
    });
  });
  assert.ok(joined > 100 && free > 10, `${joined} joined, ${free} free`);
});

const over = ([a, b, c], x, z) => {
  const q = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / q;
  const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / q;
  return u >= 0 && v >= 0 && u + v <= 1 ? u * a[1] + v * b[1] + (1 - u - v) * c[1] : undefined;
};
const faces = (list) => Array.from({ length: list.length / 30 }, (_, i) => corners(list.slice(i * 30, i * 30 + 30)));

test('two seams that turn a corner leave no square notch on its outer side', () => {
  const pair = [[[0, 0], [4, 0]], [[4, 0], [4, 4]]].flatMap((path, k) =>
    faces(LESTE.brim({ path, wide: 1.5, seed: k + 3, joined: [k === 1, k === 0], light: true })));
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, j]) => {
    const [x, z] = [4 + 0.2 * i, 0.2 * j];
    assert.ok(pair.some((face) => over(face, x, z) !== undefined), `${x} ${z}`);
  });
});

test('the soft seams of the join lie above the paving and the verges they cover', () => {
  const { x, z, sown, items } = placeLandmarks(data('landmarks.json'), data('city.json')).find((one) => one.id === 'tabatingaLestePonte');
  const floors = items.filter((i) => i.kind === 'paving' || (i.kind === 'ground' && i.carriageway))
    .flatMap((item) => faces(streetscape({ items: [item], sown, x, z }).floor));
  const full = items.filter((i) => i.kind === 'brim' && i.seed > 9200 && i.seed < 9210)
    .flatMap((item) => corners(LESTE.brim({ ...item, light: true }))).filter((c) => c[9] % 1 > 0.9);
  assert.ok(full.length > 50, `${full.length}`);
  let met = 0;
  full.forEach(([px, py, pz]) => floors.forEach((face) => {
    const floor = over(face, px, pz);
    if (floor === undefined) return;
    met++;
    assert.ok(py - floor > 0.003, `${px} ${pz}: ${py} over ${floor}`);
  }));
  assert.ok(met > 20, `${met}`);
});
