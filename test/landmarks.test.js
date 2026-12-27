import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEANING, LEDGE_DROWNED, LEDGE_SOIL, keptClear, landmarkMesh, palmFree, palmsOf, placeLandmarks, treesOf } from '../src/city/landmarks.js';
import { shareChunks } from '../src/city/cull.js';
import { ears, pierced } from '../src/city/shapes.js';
import { readBeach } from '../src/city/beach.js';
import { LANDMARK_VERTEX } from '../src/city/shaders.js';
import { STOPS } from '../src/city/timeline.js';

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
      // What is handed to the graphics card is cut into pieces that 16 bits can count, as landmarkShapes does it, without
      // shaping the landmark a second time.
      shareChunks(points, 10).forEach((chunk) => assert.ok(chunk.points.length / 10 <= 65536, one.id));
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
  const trees = treesOf(placed.filter((l) => l.model !== 'street')).filter(([x, z]) => Math.hypot(x - woods.x, z - woods.z) > 400);
  assert.equal(trees.length, 21);
  trees.forEach(([x, z]) => assert.ok([['pracaMatriz', 40], ['pracaCandidoMota', 40], ['orlaMartimPraca', 60]].some(([id, r]) => Math.hypot(x - find(id).x, z - find(id).z) < r)));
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
    assert.ok(offWays('streams.bin', x, z) < 40 || Math.hypot(x - corner[0], z - corner[1]) < 95 || nearest(world(find('tabatingaLedge')), x, z) < 12, 'every tree is on the bank, by the mouth or over the rock of the headland');
  });
  assert.ok(woods.path.some(([a, b]) => Math.hypot(woods.x + a - corner[0], woods.z + b - corner[1]) < 20), 'the woods reach the corner of the mouth');
});

test('a granite ledge rises straight out of the river at the mouth and goes on along the foot of the headland to its rocks', () => {
  const ledge = find('tabatingaLedge');
  const line = world(ledge);
  assert.ok(line.some(([x, z]) => Math.hypot(x - corner[0], z - corner[1]) < 10), 'it reaches the corner');
  // The first beach meters run down the coast, the rest up the river.
  line.slice(ledge.beach + 10).forEach(([x, z]) => assert.ok(offWays('streams.bin', x, z) < 4, 'it follows the bank'));
  const [coastX, coastZ] = line[0];
  assert.ok(Math.hypot(coastX - corner[0], coastZ - corner[1]) > 120 && offWays('streams.bin', coastX, coastZ) > 100, 'it ends on the coast, far from the river');
  const rock = corners(landmarkMesh(ledge).body);
  assert.ok(rock.every((v) => v[9] >= 6 && v[9] < 6.99), 'every corner is drawn by the bank shader, with how bare its rock is');
  // Granite all along the coast and up the river to rock[1]; past it the bank is earth.
  const [from, to] = ledge.rock;
  assert.ok(from === 0 && to > ledge.beach + 30 && to < ledge.beach + 60 && line.length > 300, 'rock on the coast and the last tens of meters of the river');
  const upstream = rock.filter((v) => v[7] > to + 10);
  assert.ok(upstream.length > 0 && upstream.every((v) => v[9] < 6.2), 'earth up the river');
  assert.ok(rock.filter((v) => v[7] > 10 && v[7] < to - 10).every((v) => v[9] > 6.9), 'bare rock along the coast and at the corner');
  const heights = rock.map((v) => v[1]);
  assert.ok(Math.max(...heights) > 2.8 && Math.max(...heights) < 5, 'it rises 3 to 5 m to the trees');
  assert.ok(Math.min(...heights) < 0, 'its foot is under the ground and the water');
  const top = rock.filter((v) => Math.abs(v[8] - 3.9) < 0.01 && v[7] > 10 && v[7] < to);
  const crest = top.filter((v) => Math.abs(v[7] - ledge.beach) > 30).map((v) => v[1]);
  assert.ok(crest.length > 0 && Math.max(...crest) - Math.min(...crest) < 0.4, 'its crest runs nearly level');
  const dip = top.filter((v) => Math.abs(v[7] - ledge.beach) < 2).map((v) => v[1]);
  assert.ok(dip.length > 0 && Math.max(...dip) < Math.min(...crest) - 0.6, 'and dips toward the corner');
  // Seen from above every triangle of the sheet turns the same way; the loose blocks keep to one row each.
  const turns = [];
  for (let k = 0; k < rock.length; k += 3) {
    const [a, b, c] = rock.slice(k, k + 3);
    if (a[7] !== b[7] || a[7] !== c[7]) turns.push((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]));
  }
  assert.ok(turns.every((t) => t < 1e-6) || turns.every((t) => t > -1e-6), 'no triangle of the sheet is flipped');
  const woods = world(find('tabatingaWoods'));
  woods.forEach(([x, z]) => assert.ok(nearest(line, x, z) > LEDGE_SOIL - 0.5, 'no trunk on its face'));
  const leaning = woods.filter((t) => t.length === 3);
  assert.ok(leaning.length > woods.length / 2, 'most trees by the water lean out over it');
  leaning.filter(([x, z]) => nearest(line, x, z) < LEDGE_SOIL + 3).forEach(([x, z, heading]) => {
    const [dx, dz] = [Math.cos((heading * Math.PI) / 180), Math.sin((heading * Math.PI) / 180)];
    assert.ok(nearest(line, x + dx * 3, z + dz * 3) < nearest(line, x, z), 'the row behind the rock leans out over it');
  });
  const codes = treesOf([find('tabatingaWoods')]).map((t) => t[3]);
  assert.equal(codes.filter((c) => c <= LEANING).length, leaning.length, 'each heading reaches the shader as a code below LEANING');
  const clear = keptClear([ledge]);
  [[0.25, 2.5], [0.6, 2.5]].forEach(([share, across]) => {
    const k = Math.round(share * (line.length - 2));
    const [[ax, az], [bx, bz]] = [line[k], line[k + 1]];
    const l = Math.hypot(bx - ax, bz - az);
    const [x, z] = [ax - ((bz - az) / l) * across, az + ((bx - ax) / l) * across];
    assert.ok(clear.some((c) => Math.hypot(c.x - x, c.z - z) < c.clear), 'the forest of the picture keeps off its face');
  });
});

test('the forest of the headland is the mapped wood, cut to the headland, holes and all', () => {
  const forest = find('tabatingaForest');
  assert.ok(forest.rings.length > 1 && forest.rings.every((r) => r.length >= 3));
  const inside = (x, z) => forest.rings.reduce((odd, ring) => ring.reduce((o, [ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    return (az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !o : o;
  }, odd), false);
  const at = (lon, lat) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
  assert.ok(inside(...at(-45.2760, -23.5800)), 'the olive crowns south of the road are forest');
  assert.ok(!inside(...at(-45.2760, -23.5776)), 'the sand and lawns north of the river are not');
  assert.ok(!inside(...at(-45.2790, -23.5800)), 'nor the sea');
  assert.deepEqual(landmarkMesh(forest), {});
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
  const medians = placed.filter((l) => l.model === 'median');
  const palms = palmsOf(medians);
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

const ground = (() => {
  const file = readFileSync(new URL('ground.bin', folder));
  const heights = new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const { cols, rows } = city.ground;
  return (x, z) => heights[Math.min(rows - 1, Math.floor((z / city.depth) * rows)) * cols + Math.min(cols - 1, Math.floor((x / city.width) * cols))] / 10;
})();

test('the walk of Martim de Sá follows its mapped ways in brown stones, and widens toward the sea into a square where they meet', () => {
  const [walk, square] = [find('orlaMartim'), find('orlaMartimPraca')];
  const line = world(walk);
  const length = line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
  assert.ok(length > 1300 && length < 1450, `${length}`);
  const stones = corners(landmarkMesh(walk).floor);
  assert.ok(stones.every((c) => c[9] === 4 && c[8] === 1));
  const [a, b] = walk.gaps[0];
  assert.ok(!stones.some((c) => c[6] > a + 1.6 && c[6] < b - 1.6), 'the walk gives way to the square');
  const floor = corners(landmarkMesh(square).floor).map(([x, , z, , , , along]) => [x + square.x, z + square.z, along]);
  const out = floor.map(([x, z]) => nearest(line, x, z));
  assert.ok(Math.max(...out) > 18 && Math.max(...out) < walk.half + 20.5, `${Math.max(...out)}`);
  assert.ok(floor.every(([, , along]) => along > a - 0.5 && along < b + 0.5), 'its waves go on from the walk');
  const wide = floor.filter((_, i) => out[i] > 10);
  assert.ok(wide.every(([x, z]) => offWays('roads.bin', x, z) > 10), 'it widens away from the avenue');
  const body = corners(landmarkMesh(square).body);
  assert.ok(body.some((c) => c[1] > 4.5 && c[1] < 5.2), 'the sail stands up to about 5 m');
});

test('the coconut grove of Martim de Sá stands on the sand on the sea side of the walk', () => {
  const [walk, grove] = [find('orlaMartim'), find('orlaMartimCoqueiral')];
  const line = world(walk);
  const palms = world(grove);
  assert.ok(palms.length > 35);
  palms.forEach(([x, z]) => {
    const off = nearest(line, x, z) - walk.half;
    assert.ok(off > 1.5 && off < 12, `${off}`);
    assert.ok(offWays('roads.bin', x, z) > 8, 'no palm by the avenue');
    assert.ok(ground(x, z) > 0, 'no palm in the sea');
  });
  const listed = palmsOf(placed);
  assert.ok(palms.every(([x, z]) => listed.some(([u, v]) => Math.hypot(u - x, v - z) < 0.01)), 'every palm of the grove is drawn');
});

test('nothing left on the beach stands on the square of Martim de Sá', () => {
  const file = readFileSync(new URL('beach.bin', folder));
  const square = find('orlaMartimPraca');
  const line = world(square);
  // Someone standing on the square itself, so the test holds whoever the file happens to put there.
  const [x0, z0] = line[0];
  const rows = Uint16Array.from([...new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), (x0 / city.width) * 65535, (z0 / city.depth) * 65535, 2 * 4096, 0]);
  const on = (kinds) => kinds.flatMap(({ list }) => Array.from({ length: list.length / 4 }, (_, i) => [list[i * 4], list[i * 4 + 1]]))
    .filter(([x, z]) => nearest(line, x, z) < 20);
  assert.ok(on(readBeach(rows, city.width, city.depth)).length > 0, 'the beach file has people where the square is');
  assert.deepEqual(on(readBeach(rows, city.width, city.depth, keptClear(placed))), []);
});

const area = (line) => line.reduce((sum, [x, z], i) => { const [u, v] = line[(i + 1) % line.length]; return sum + (x * v - u * z) / 2; }, 0);

test('an outline with a hole is cut into triangles that leave the hole open', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const bean = [[3, 3], [7, 3], [7, 7], [5, 5], [3, 7]];
  const whole = (parts) => parts.reduce((sum, t) => sum + Math.abs(area(t)), 0);
  assert.ok(Math.abs(whole(ears(bean)) - area(bean)) < 1e-9);
  assert.ok(Math.abs(whole(ears(pierced(square, bean))) - (100 - area(bean))) < 1e-9);
});

test('palms and the trees planted one by one stay out of the water, which the ground alone is too coarse to tell', () => {
  const shaders = readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8');
  assert.match(shaders, /float ashore\(vec2 p\)/);
  const palm = shaders.slice(shaders.indexOf('export const PALM_VERTEX'), shaders.indexOf('export const PALM_FRAGMENT'));
  assert.match(palm, /surveyed > 0\.0 && ashore\(p\) < 1\.5/);
  assert.match(shaders, /if \(set_\) \{[^\n]*ashore\(t\.p\) > 1\.0/);
});

test('the breakwaters of the Juqueriquerê stand on the water, the north one with its walk and lighthouse from the end of 2024', async () => {
  const { AT_SEA } = await import('../src/city/landmarks.js');
  const [bare, walked, south, light] = ['molheNorte', 'molheNorteCalcada', 'molheSul', 'farolJuqueriquere'].map(find);
  [bare, walked, south, light].forEach((one) => assert.ok(AT_SEA.has(one.model), one.id));
  assert.equal(bare.to, walked.from);
  assert.equal(light.from, walked.from);
  // The lighthouse is the OpenStreetMap node, and the north walk ends at it.
  const end = walked.path.at(-1);
  assert.ok(Math.hypot(walked.x + end[0] - light.x, walked.z + end[1] - light.z) < 3);
  // About a kilometer each, as the city reported.
  const long = ({ path }) => path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0);
  assert.ok(long(walked) > 950 && long(south) > 950, `${long(walked)} ${long(south)}`);
  const heights = (points) => points.filter((_, i) => i % 10 === 1);
  const most = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity);
  const least = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);
  const deck = heights(landmarkMesh(walked).body);
  assert.ok(deck.every((y) => y > 1), 'the walk stays above the water');
  assert.ok(most(deck) > 3.7, 'the parapet stands a meter over the walk');
  const rock = heights(landmarkMesh(south).rocks);
  assert.ok(least(rock) < -1.5 && most(rock) > 2.3, 'armor stone from under the water to the crest');
  assert.ok(most(heights(landmarkMesh(light).body)) > 13, 'lantern and mast above the tower');
});

test('nothing the satellite saw is left standing on the breakwaters', () => {
  const clear = keptClear(placed);
  const end = find('farolJuqueriquere');
  assert.ok(clear.some((c) => Math.hypot(c.x - end.x, c.z - end.z) < c.clear), 'the end of the north breakwater');
  const south = find('molheSul');
  const middle = south.path[Math.floor(south.path.length / 2)];
  assert.ok(clear.some((c) => Math.hypot(c.x - south.x - middle[0], c.z - south.z - middle[1]) < 2), 'the south breakwater');
});

test('the beach volleyball net by the mouth is open mesh between two posts, its top at 2.43 m', () => {
  const net = placeLandmarks(json('courts.json'), city).find((one) => one.sport === 'beachvolleyball');
  const { floor, body } = landmarkMesh(net);
  assert.ok(!floor || floor.length === 0, 'no paint on the sand');
  const parts = corners(body);
  assert.ok(Math.abs(Math.max(...parts.map((p) => p[1])) - 2.6) < 1e-6, 'posts 2.6 m tall');
  const mesh = parts.filter((p) => p[1] > 1.42 && p[1] < 2.44);
  assert.ok(Math.max(...mesh.map((p) => p[1])) <= 2.43 + 1e-6);
  // Open: what the strands cover is a small share of the net's area.
  let covered = 0;
  for (let i = 0; i < mesh.length; i += 3) {
    const [a, b, c] = [mesh[i], mesh[i + 1], mesh[i + 2]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    covered += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  assert.ok(covered / 2 < 0.3 * 9 * 1.0, `${covered}`);
  const [x, z] = [net.x, net.z];
  assert.ok(offWays('streams.bin', x, z) > 15, 'on the sand, off the river');
});

test('the mapped courts of Tabatinga lie on the ground in squares, tennis ones at the size of the rules, and no palm stands on one', () => {
  const all = placeLandmarks(json('courts.json'), city);
  assert.equal(all.length, 12);
  const courts = all.filter((one) => one.sport !== 'beachvolleyball');
  const palms = numbers('palms.bin');
  courts.forEach((one) => {
    const { floor, body } = landmarkMesh(one);
    assert.equal(floor.length % 30, 0);
    const pieces = corners(floor);
    assert.ok(pieces.every((p) => p[1] > 0 && p[1] < 0.1), one.id);
    // Squares no larger than 1.5 m keep the court on a slope above the drawn terrain.
    for (let i = 0; i < pieces.length; i += 3) assert.ok(Math.hypot(pieces[i][0] - pieces[i + 2][0], pieces[i][2] - pieces[i + 2][2]) < 2.2, one.id);
    if (one.sport === 'tennis') {
      const blue = pieces.filter((p) => p[6] < 0.25 && p[8] > 0.5);
      if (one.surface === 'hard') assert.ok(blue.length > 0 && body.length > 0, one.id);
    }
    const outline = one.line.map(([a, b]) => [a + one.x, b + one.z]);
    for (let i = 0; i < palms.length; i += 2) {
      const [x, z] = [(palms[i] / 65535) * city.width, (palms[i + 1] / 65535) * city.depth];
      if (Math.hypot(x - one.x, z - one.z) > 60) continue;
      const inside = outline.reduce((odd, [pu, pw], k) => {
        const [qu, qw] = outline[(k + 1) % outline.length];
        return (pw > z) !== (qw > z) && x < pu + ((z - pw) / (qw - pw)) * (qu - pu) ? !odd : odd;
      }, false);
      assert.ok(!inside, `${one.id} palm at ${x} ${z}`);
    }
  });
});

test('in Porto Novo the royal palms stand on the sea side of the channel, and the lawn keeps clear of it', () => {
  const medians = placed.filter((l) => l.model === 'canalMedian');
  assert.ok(palmsOf(medians).length > 150);
  medians.forEach((median) => {
  const middle = world(median);
  palmsOf([median]).forEach(([x, z, kind]) => {
    assert.equal(kind, 'royal');
    const d = nearest(middle, x, z);
    assert.ok(d > 1.3 && d < 8, `${d}`);
    // The sea lies east, and x grows eastward.
    const [mx] = middle.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best));
    assert.ok(x > mx);
  });
  const { floor } = landmarkMesh(median);
  const grass = corners(floor).filter((c) => c[9] === 8).map(([x, , z]) => nearest(middle, x + median.x, z + median.z));
  // The channel is 1.3 m to each side of the middle, or less where the median is narrow; the lawn starts at its wall.
  assert.ok(grass.length > 0 && Math.min(...grass) > 0.5, `${Math.min(...grass)}`);
  });
});

test('the Porto Novo lawn keeps out the beach palms only', () => {
  const lawn = find('portoNovoGramado1');
  assert.ok(!keptClear([lawn]).length);
  const free = palmFree([lawn]);
  assert.ok(free.length > 100 && free.every((c) => c.palmsOnly));
  assert.ok(lawn.gaps.length > 0);
});

test('the ledge sinks into the ground under a raised sea, and stands as modeled at every other time', () => {
  assert.ok(LANDMARK_VERTEX.includes(`if (bank) spot.y -= smoothstep(0.0, ${LEDGE_DROWNED.toFixed(1)}, moment.z) * (corner.y + 2.0);`), 'nothing moves while the sea is at today’s level or below');
  STOPS.forEach(({ id, sea }) => assert.ok(id === 'highSea' ? sea >= LEDGE_DROWNED : sea <= 0, `${id}: wholly sunk or not at all`));
  const lowest = Math.min(...corners(landmarkMesh(find('tabatingaLedge')).body).map((v) => v[1]));
  assert.ok(lowest > -2, 'no corner is raised by the sinking');
});
