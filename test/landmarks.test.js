import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keptClear, landmarkMesh, palmsOf, placeLandmarks, treesOf } from '../src/city/landmarks.js';
import { ears, pierced } from '../src/city/shapes.js';
import { shareCorners } from '../src/city/cull.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const city = json('city.json');
const placed = placeLandmarks(json('landmarks.json'), city);
const find = (id) => placed.find((l) => l.id === id);
const numbers = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); };

test('every landmark is inside the city and made of whole triangles', () => {
  assert.equal(new Set(placed.map((l) => l.id)).size, placed.length);
  placed.forEach((one) => {
    assert.ok(one.x > 0 && one.x < city.width && one.z > 0 && one.z < city.depth, one.id);
    Object.values(landmarkMesh(one)).forEach((points) => {
      assert.equal(points.length % 30, 0, one.id);
      assert.ok(points.every(Number.isFinite), one.id);
      assert.ok(shareCorners(points, 10).points.length / 10 < 65536, one.id);
    });
  });
});

const tallest = (points) => points.reduce((top, v, i) => (i % 10 === 1 ? Math.max(top, v) : top), 0);

test('the saint of today is 20 m tall over the pedestal', () => {
  const { body } = landmarkMesh(find('santoAntonio3'));
  assert.ok(Math.abs(tallest(body) - 6.2 - 20) < 0.5, `${tallest(body)}`);
});

test('the hill never holds two monuments, and holds none in 2000', () => {
  const saints = placed.filter((l) => l.id.startsWith('santoAntonio'));
  const standing = (year) => saints.filter((l) => year >= l.from && year < l.to).map((l) => l.id);
  for (let year = 1900; year < 2030; year += 0.5) assert.ok(standing(year).length < 2, `${year}`);
  assert.deepEqual(standing(1975), ['santoAntonio1']);
  assert.deepEqual(standing(2000), []);
  assert.deepEqual(standing(2026), ['santoAntonio3']);
});

test('the church looks at its square', () => {
  const [church, square] = [find('matriz'), find('pracaMatriz')];
  const [dx, dz] = [square.x - church.x, square.z - church.z];
  assert.ok((dx * Math.cos(church.turn) + dz * Math.sin(church.turn)) / Math.hypot(dx, dz) > 0.9);
});

test('no guessed building stands in the squares, in the church or on the hilltop', () => {
  const table = numbers('buildings.bin');
  assert.equal(table.length, city.buildings * 8);
  [['pracaMatriz', 14], ['pracaCandidoMota', 13], ['santoAntonio3', 30]].forEach(([id, r]) => {
    const { x, z } = find(id);
    for (let i = 0; i < table.length; i += 8) assert.ok(Math.hypot((table[i] / 65535) * city.width - x, (table[i + 1] / 65535) * city.depth - z) > r, id);
  });
});

test('the squares have trees, inside them', () => {
  const woods = find('tabatingaWoods');
  const trees = treesOf(placed).filter(([x, z]) => Math.hypot(x - woods.x, z - woods.z) > 400);
  assert.equal(trees.length, 16);
  trees.forEach(([x, z]) => assert.ok(['pracaMatriz', 'pracaCandidoMota'].some((id) => Math.hypot(x - find(id).x, z - find(id).z) < 40)));
});

// Distance from a point to the nearest of the stretches in a file of ways, less half the width of that stretch.
const offWays = (name, x, z) => {
  const ways = numbers(name);
  const [sx, sz] = [city.width / 65535, city.depth / 65535];
  let best = Infinity;
  for (let k = 0; k < ways.length; k += 6) {
    const [ax, az, bx, bz] = [ways[k] * sx, ways[k + 1] * sz, ways[k + 2] * sx, ways[k + 3] * sz];
    if (Math.abs(ax - x) > 300 || Math.abs(az - z) > 300) continue;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z) - ways[k + 4] / 200);
  }
  return best;
};

// Where the forest ends at the Rio Tabatinga in Sentinel-2, the second point of its mouth in tools/places.py.
const corner = (() => {
  const [lon, lat] = [-45.27663, -23.57866];
  return [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
})();

test('the woods by the Rio Tabatinga stand on its bank and at the foot of the headland, off the water and the road', () => {
  const woods = find('tabatingaWoods');
  assert.ok(woods.path.length > 100);
  const river = offWays('streams.bin', woods.x, woods.z);
  assert.ok(river < 60, 'the woods are by the river');
  woods.path.forEach(([a, b]) => {
    const [x, z] = [woods.x + a, woods.z + b];
    assert.ok(offWays('streams.bin', x, z) > 2.5, 'no trunk in the water');
    assert.ok(offWays('roads.bin', x, z) > 2.5, 'no trunk on the road');
    assert.ok(offWays('streams.bin', x, z) < 40 || Math.hypot(x - corner[0], z - corner[1]) < 95, 'every tree is on the bank or by the mouth');
  });
  assert.ok(woods.path.some(([a, b]) => Math.hypot(woods.x + a - corner[0], woods.z + b - corner[1]) < 20), 'the woods reach the corner of the mouth');
});

test('a granite ledge lines the south bank at the corner of the mouth, under the trees and into the water', () => {
  const ledge = find('tabatingaLedge');
  const line = world(ledge);
  assert.ok(line.some(([x, z]) => Math.hypot(x - corner[0], z - corner[1]) < 10), 'it reaches the corner');
  line.forEach(([x, z]) => assert.ok(offWays('streams.bin', x, z) < 4, 'it follows the bank'));
  const rock = corners(landmarkMesh(ledge).body);
  assert.ok(rock.every((v) => v[9] === 6), 'every corner is granite');
  const heights = rock.map((v) => v[1]);
  assert.ok(Math.max(...heights) > 2 && Math.max(...heights) < 3, 'it stands between 2 and 3 m');
  assert.ok(Math.min(...heights) < 0, 'its foot is under the ground and the water');
  const woods = world(find('tabatingaWoods'));
  woods.forEach(([x, z]) => assert.ok(nearest(line, x, z) > 6, 'no trunk on its face'));
});

const corners = (points) => Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 10));
const world = (one) => one.path.map(([a, b, ...rest]) => [a + one.x, b + one.z, ...rest]);
const nearest = (line, x, z) => Math.min(...line.slice(1).map(([bx, bz], i) => {
  const [ax, az] = line[i];
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(ax + t * dx - x, az + t * dz - z);
}));

test('the seafront walk is between the avenue and the sea, and the cycle path on its sea side', () => {
  const [sea, land] = [find('orlaMar'), find('orlaTerra')];
  const walk = corners(landmarkMesh(sea).floor);
  const bike = walk.filter((c) => c[9] === 0);
  const stones = walk.filter((c) => c[9] === 4);
  assert.ok(bike.length && stones.length);
  const far = (list) => list.reduce((sum, [x, , z]) => sum + nearest(world(land), x + sea.x, z + sea.z), 0) / list.length;
  assert.ok(far(bike) > far(stones) + 2, `${far(bike)} ${far(stones)}`);
  assert.ok(far(stones) > far(corners(landmarkMesh(land).floor).map(([x, y, z]) => [x + land.x - sea.x, y, z + land.z - sea.z])) + 10);
});

test('the walks leave room for the side streets', () => {
  const land = find('orlaTerra');
  assert.ok(land.gaps.length > 10);
  const along = corners(landmarkMesh(land).floor).map((c) => c[6]);
  land.gaps.forEach(([a, b]) => assert.ok(!along.some((d) => d > a + 1.6 && d < b - 1.6), `${a}`));
});

test('the median palms and lamp posts stand on its lawn, between the two ways of the avenue', () => {
  const palms = palmsOf(placed);
  const medians = placed.filter((l) => l.model === 'median');
  assert.ok(palms.length > 80);
  palms.forEach(([x, z]) => assert.ok(medians.some((m) => nearest(world(m), x, z) < 0.5)));
  medians.forEach((m) => {
    const posts = corners(landmarkMesh(m).body).filter((c) => c[1] > 10);
    assert.ok(posts.length > 0);
    assert.ok(posts.every(([x, y, z]) => y < 10.6 && nearest(world(m), x + m.x, z + m.z) < 2.6));
  });
});

test('nothing grows on the walks', () => {
  const clear = keptClear(placed);
  const sea = find('orlaMar');
  world(sea).forEach(([x, z]) => assert.ok(clear.some((c) => Math.hypot(c.x - x, c.z - z) < c.clear)));
});

const area = (line) => line.reduce((sum, [x, z], i) => { const [u, v] = line[(i + 1) % line.length]; return sum + (x * v - u * z) / 2; }, 0);

test('an outline with a hole is cut into triangles that leave the hole open', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const bean = [[3, 3], [7, 3], [7, 7], [5, 5], [3, 7]];
  const whole = (parts) => parts.reduce((sum, t) => sum + Math.abs(area(t)), 0);
  assert.ok(Math.abs(whole(ears(bean)) - area(bean)) < 1e-9);
  assert.ok(Math.abs(whole(ears(pierced(square, bean))) - (100 - area(bean))) < 1e-9);
});
