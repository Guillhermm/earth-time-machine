import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIFT, PLANT, RANGES, SOW_BATCH, arrange, createSward, hasSward, gather, lawnsOf, shapeOf, sow, sowable, supply } from '../src/city/sward.js';
import { LAWN_ROLE, frayed, inRing, mownBlades, seamOf } from '../src/city/street.js';
import { toWorld } from '../src/city/camera.js';
import { landmarkShapes, placeLandmarks } from '../src/city/landmarks.js';
import { shareCorners } from '../src/city/cull.js';
import { streetscape } from '../src/city/street.js';
import { DETAIL, LEAF_CARD, LOOSE, card, crownLeaves } from '../src/city/detail.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));
const placed = placeLandmarks(read('landmarks.json'), read('city.json'));
const sownStreets = placed.filter((one) => one.sown);
const plants = sow(placed);
const items = [
  { kind: 'meadow', path: [[0, 0], [6, 0]], from: -1, to: 1, per: 10 },
  { kind: 'shrubs', path: [[0, 3], [3, 3]], every: 1, wide: 1.2, tall: 1.5, cards: 60, leaf: 0.3, seed: 4 },
  { kind: 'crowns', path: [[2, 5]], cards: 80 },
];
const street = { sown: true, x: 100, z: 200, from: 2000, to: Infinity, items };

test('a sown street leaves its grass and leaves out of its mesh and keeps its wood', () => {
  const whole = streetscape({ items }).body;
  const sown = streetscape({ items, sown: true }).body;
  assert.ok(sown.length && sown.length < whole.length / 3);
});

test('flowering and box shrubs stay in the mesh, having colors no shared shape can give', () => {
  assert.ok(!sowable({ kind: 'shrubs', flower: [1, 0, 0] }));
  assert.ok(!sowable({ kind: 'shrubs', box: true }));
  assert.ok(sowable({ kind: 'verge' }));
});

test('the blades of a yard are drawn only near the eye', () => {
  const yard = sow([{ x: 0, z: 0, from: 0, to: Infinity, items: [{ kind: 'villa', path: [[0, 0], [12, 0]], count: 1, deep: 7, style: { back: true, turf: true } }] }]);
  assert.ok(yard.length > 500 && yard.every(({ name }) => name.startsWith('lawn-')));
  const field = arrange(yard);
  const [x, z] = [0, 1].map((k) => yard.reduce((sum, { row }) => sum + row[k], 0) / yard.length);
  const seen = (away, far) => [...gather(field, [x + away, 1, z], 2020)].filter(([name]) => name.endsWith(':far') === far)
    .reduce((sum, [, rows]) => sum + rows.length / PLANT, 0);
  assert.equal(seen(0, false) + seen(0, true), yard.length);
  assert.equal(seen(RANGES.lawn.whole + 9, false), 0);
  assert.equal(seen(RANGES.lawn.far + 9, true), 0);
  assert.ok(RANGES.lawn.near <= 14 && RANGES.lawn.far <= 30);
});

test('a clump of lawn has all its blades only close by, and the light modes draw fewer of them, simple', () => {
  [0, 1, 2, 3].forEach((v) => assert.deepEqual(shapeOf(`lawn-${v}`).map((points) => points.length / 30), [16, 6]));
  const yard = sow([{ x: 0, z: 0, from: 0, to: Infinity, items: [{ kind: 'villa', path: [[0, 0], [12, 0]], count: 1, deep: 7, style: { back: true, turf: true } }] }]);
  const field = arrange(yard);
  const [x, z] = [0, 1].map((k) => yard.reduce((sum, { row }) => sum + row[k], 0) / yard.length);
  const seen = (detail) => [...gather(field, [x, 1.6, z], 2020, detail)].map(([name, rows]) => ({ far: name.endsWith(':far'), many: rows.length / PLANT }));
  const count = (list, far) => list.filter((bed) => bed.far === far).reduce((sum, { many }) => sum + many, 0);
  const full = seen(1);
  assert.ok(count(full, false) > 0 && count(full, true) > 0);
  assert.ok(yard.filter(({ row }) => Math.hypot(row[0] - x, row[1] - z) < RANGES.lawn.whole).length >= count(full, false));
  const light = seen(0.7);
  assert.equal(count(light, false), 0);
  assert.ok(count(light, true) < 0.85 * yard.length && count(light, true) > 0.55 * yard.length, `${count(light, true)} of ${yard.length}`);
});

test('the lawns a worker found come with the street, and its row is not built again', () => {
  const street = () => ({ x: 0, z: 0, from: 0, to: Infinity, items: [{ kind: 'villa', path: [[0, 0], [12, 0]], count: 1, deep: 7, style: { back: true, turf: true } }] });
  const [there, here] = [street(), street()];
  const lawns = lawnsOf(there);
  assert.equal(lawns.length, 1);
  assert.equal(lawns[0][1].length, sow([there]).length);
  supply(here, structuredClone([[0, lawns[0][1].slice(0, 7)]]));
  assert.equal(sow([here]).length, 7);
});

test('every plant has a place of its own and a shape that can be built', () => {
  const list = sow([street]);
  assert.ok(list.length > 60);
  list.forEach(({ name, row, from }) => {
    assert.equal(row.length, PLANT);
    assert.ok(row.every(Number.isFinite), name);
    assert.equal(from, 2000);
  });
  new Set(list.map(({ name }) => name)).forEach((name) => shapeOf(name).forEach((points) => {
    assert.equal(points.length % 30, 0);
    assert.ok(points.length && points.every(Number.isFinite), name);
  }));
});

test('plants are whole up close, simple and fewer farther off, and grass gives way to the ground', () => {
  const list = sow([street]);
  const field = arrange(list);
  const count = (distance, family, far) => [...gather(field, [103 + distance, 1, 200], 2020)]
    .filter(([key]) => key.startsWith(family) && key.endsWith(':far') === far).reduce((sum, [, rows]) => sum + rows.length / PLANT, 0);
  const all = list.filter(({ name }) => name.startsWith('meadow')).length;
  assert.equal(count(0, 'meadow', false), all);
  const middle = count(30, 'meadow', true);
  assert.ok(middle > 0 && middle < all * 0.7);
  assert.equal(count(RANGES.meadow.far + 8, 'meadow', true), 0);
  assert.ok(count(RANGES.meadow.far + 8, 'shrub', true) > 0);
  assert.equal(gather(field, [103, 1, 200], 1999).size, 0);
});

test('the sown streets of the creek weigh under 20 MB, meshes and shapes together', () => {
  // The school block, the streets north of it, João Manoel, the road past the last bend and the road of the Galhetas are sown
  // too and have budgets of their own (street.test.js, galhetas.test.js).
  const creek = sownStreets.filter(({ id }) => !/^tabatinga(Escola|Pereira|EscolaBacks|NorteTravessa|NorteBeco|JoaoManoelSul|JoaoManoelNorte|JoaoManoelMeio|JoaoManoelDezesseis|Leste|LesteRua|LestePonte|GalhetasRua|GalhetasBananas)$/.test(id));
  const bytes = creek.reduce((sum, one) => sum + Object.values(landmarkShapes(one)).flat()
    .reduce((s, { points, order }) => s + points.byteLength + order.byteLength, 0), 0);
  const shapes = [...new Set(sow(creek).map(({ name }) => name))].flatMap(shapeOf)
    .map((points) => shareCorners(new Float32Array(points), 10)).reduce((s, { points, order }) => s + points.byteLength + order.byteLength, 0);
  assert.ok(creek.length === 4 && bytes + shapes < 20e6, `${bytes} ${shapes}`);
});

test('blades thin as the eye climbs, shrinking before they go, and shrubs stay', () => {
  const field = arrange(sow([street]));
  const seen = (height, family) => [...gather(field, [103, height, 200], 2020)].filter(([name]) => name.startsWith(family))
    .flatMap(([, rows]) => Array.from({ length: rows.length / PLANT }, (_, i) => rows[i * PLANT + 5]));
  const [low, mid, high] = [2, 16, 29].map((h) => seen(h, 'meadow'));
  assert.ok(mid.length < low.length && high.length < mid.length && high.length > 0);
  assert.ok(high.length < low.length * 0.25);
  assert.deepEqual(seen(LIFT.from, 'meadow'), low);
  assert.ok(mid.some((tall) => tall < Math.min(...low)), 'some are on their way out');
  assert.equal(seen(16, 'shrub').length, seen(2, 'shrub').length);
});

test('the light modes draw fewer plants, and fewer of them whole', () => {
  const field = arrange(plants);
  const [{ x, z }] = sownStreets;
  const total = (detail) => [...gather(field, [x, 2, z], 2026, detail)].reduce((sum, [key, rows]) => {
    sum[key.endsWith(':far') ? 'simple' : 'whole'] += rows.length / PLANT;
    return sum;
  }, { whole: 0, simple: 0 });
  const [full, light, lightest] = [1, 0.7, 0.5].map(total);
  [[full, light], [light, lightest]].forEach(([more, less]) => {
    assert.ok(less.whole < more.whole && less.whole + less.simple < more.whole + more.simple);
  });
  assert.deepEqual(total(1), full);
});

test('gathering passes over a street out of range and stays quick up close', () => {
  const field = arrange(plants);
  const [{ x, z }] = sownStreets;
  assert.equal(gather(field, [x + 3000, 2, z], 2026).size, 0);
  // The best of many, which a busy machine does not spoil.
  const best = (at) => Math.min(...Array.from({ length: 40 }, (_, i) => {
    const start = performance.now();
    gather(field, [at + (i % 3) * 1.5, 2, z], 2026);
    return performance.now() - start;
  }));
  assert.ok(best(x) < 1.5);
  assert.ok(best(x + 3000) < 0.2);
});

test('the frame draws the sward once the painting that trusts the laid depth is over', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  const code = scene.slice(scene.indexOf('// What laid its depth first'), scene.indexOf("lap('sward')"));
  const drawn = [];
  let depth = 'LESS';
  const gl = { LESS: 'LESS', LEQUAL: 'LEQUAL', depthFunc: (value) => { depth = value; } };
  new Function('gl', 'surveyed', 'honor', 'plantOut', 'lap', code)(gl, true, () => {}, (cast) => drawn.push([cast, depth]), () => {});
  assert.deepEqual(drawn, [[0, 'LESS']]);
});

const sceneText = () => readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');

test('the sun maps are painted with the plants of the sward, which so cast their shade', () => {
  assert.match(sceneText(), /honor\('body', lamp\.reach\);\s*plantOut\(lamp\.reach\);/);
});

const sown = (beds) => [...beds.values()].flat().reduce((sum, rows) => sum + rows.length / PLANT, 0);
const big = sownStreets.reduce((a, b) => (sow([b]).length > sow([a]).length ? b : a));
// A clock on which every look takes longer than a slice, so that each frame does one thing.
const slow = () => {
  let t = 0;
  return () => (t += 100);
};
const eye = [[big.x, 2, big.z], 2026, 1];

test('a street is sorted over several frames, a lot of its plants at a time, and none shows before all are', () => {
  const sward = createSward({ now: slow() });
  let frames = 1;
  while (!sward.raise(big)) {
    assert.equal(sown(sward.gather(...eye)), 0);
    frames += 1;
  }
  const total = sow([big]).length;
  assert.ok(total > 2 * SOW_BATCH);
  // Every lot is sorted in a frame of its own.
  assert.ok(frames > big.items.filter(sowable).length + total / SOW_BATCH - 1, `${frames}`);
  const hurried = createSward({ now: () => 0 });
  let steps = 1;
  while (!hurried.raise(big)) steps += 1;
  assert.ok(steps >= Math.ceil(total / SOW_BATCH), `${steps} steps for ${total}`);
  // The same plants as sorted in one go, give or take those the thinning by distance picks in another order.
  const whole = [...gather(arrange(sow([big])), ...eye).values()].reduce((sum, rows) => sum + rows.length / PLANT, 0);
  assert.ok(Math.abs(sown(sward.gather(...eye)) - whole) < whole * 0.03);
  assert.ok(sward.raise(big), 'a street that stands is not sorted again');
});

test('a street let go takes its plants along, also one half sorted', () => {
  const sward = createSward({ now: slow() });
  sward.raise(big);
  sward.drop(big);
  assert.equal(sward.version, 0);
  while (!sward.raise(big));
  const stood = sward.version;
  assert.ok(sown(sward.gather(...eye)) > 0);
  sward.drop(big);
  assert.ok(sward.version > stood);
  assert.equal(sown(sward.gather(...eye)), 0);
});

// What the scene hands the street loader, run by itself over stand-ins.
const loader = (sward) => {
  const scene = sceneText();
  const code = scene.slice(scene.indexOf('const onDemand = createStreets('), scene.indexOf('// Those wholly arrived.'));
  const joined = [];
  const monuments = [];
  const hooks = new Function('createStreets', 'coming', 'placed', 'GATES', 'workers', 'rising', 'born', 'sward', 'hasSward', 'weave', 'join', 'assemble', 'groundsOf', 'monuments', 'free', 'open', 'UPLOAD', 'performance', `${code} return onDemand;`)(
    (list, given) => given, () => true, [], 1, 1, new Map(), new Map(), sward, hasSward, (mesh) => mesh, (one) => joined.push(one), (one) => one, () => [], monuments, () => {}, false, 1000, performance);
  return { hooks, joined };
};

test('a sown street joins only once its plants are sorted, and takes them with it when dropped', () => {
  const calls = [];
  let left = 3;
  const { hooks, joined } = loader({ raise: (one) => { calls.push(one); return (left -= 1) === 0; }, drop: (one) => calls.push(`drop ${one.id}`) });
  const street = { id: 'a', sown: true };
  let frames = 0;
  while (!hooks.add(street, { body: [{}] })) {
    assert.equal(joined.length, 0);
    frames += 1;
  }
  assert.equal(joined.length, 1);
  assert.equal(frames, 3, 'the meshes in one frame, the plants in three');
  hooks.drop(street);
  assert.deepEqual(calls.at(-1), 'drop a');
});

test('the pieces of a bridge stand once it is raised, and go when it is dropped', () => {
  const bridge = { model: 'bridge', sown: true, items: [{ kind: 'span' }], seed: 1, x: 100, z: 200, turn: 0, wide: 2.5, long: 9, base: 1, from: 1901, to: Infinity, under: [0, -1, 0], approach: [[0, 0, 0], [0, 0, 0]], beyond: [0, 0] };
  const sward = createSward();
  while (!sward.raise(bridge));
  assert.ok(sown(sward.gather([100, 2, 200], 2026, 1)) > 50);
  sward.drop(bridge);
  assert.equal(sown(sward.gather([100, 2, 200], 2026, 1)), 0);
});

test('a street of one mesh with its plants in it joins at once', () => {
  const { hooks, joined } = loader({ raise: () => assert.fail('nothing to sort') });
  assert.ok(hooks.add({ id: 'b' }, { body: [{}] }));
  assert.equal(joined.length, 1);
});

test('the plants are gathered again for any change of the year, so none lags behind the walls of its street', () => {
  const scene = sceneText();
  const code = scene.slice(scene.indexOf("let gathered = '';"), scene.indexOf('const lodAt = lodKeeper'));
  const years = [];
  const sward = { version: 0, gather: (at, year) => { years.push(year); return new Map(); } };
  const replant = new Function('sward', 'beds', 'bedOf', 'gl', 'PLANT', `${code} return replant;`)(sward, new Map(), null, null, PLANT);
  [2021.1, 2021.1, 2021.2].forEach((year) => replant([0, 2, 0], 2, year, 1));
  assert.deepEqual(years, [2021.1, 2021.2]);
  // A street that arrives or goes is seen at once.
  sward.version += 1;
  replant([0, 2, 0], 2, 2021.2, 1);
  assert.equal(years.length, 3);
});

test('a sown crown has the very leaves of a card crown: flowers by the bough, deep shade, share, skipped and far ones', () => {
  const item = { kind: 'crowns', path: [[0, 0], [9, 0], [18, 0]], up: 4, round: 2, cards: 120, leaf: 0.3, color: [0.17, 0.3, 0.08], flower: [[0.57, 0.28, 0.31], [0.66, 0.39, 0.4]], share: 0.58, deep: true, skip: [1], behind: [2] };
  const drawn = DETAIL.crowns(item);
  const cards = drawn.filter((_, i) => drawn[i - (i % 10) + 9] >= LEAF_CARD && drawn[i - (i % 10) + 9] < LOOSE);
  assert.deepEqual(crownLeaves(item).flatMap(({ at, size, kind, tone, n }) => card(at, size, kind, tone, n)), cards);
  assert.equal(crownLeaves(item).length, 120 + 24);
});

test('a strip of tufts at the foot of a house keeps them all, however near the wall they stand', () => {
  const strip = { kind: 'foot', path: [[0, 0], [10, 0]], side: 1, seed: 2 };
  const grown = (solid) => sow([{ x: 0, z: 0, from: 0, to: Infinity, sown: true, items: [{ ...strip, solid }] }]);
  const free = grown([]);
  const out = Math.sign(free[0].row[1]);
  assert.ok(free.length > 20 && free.every(({ row: [, z] }) => z * out > 0));
  assert.equal(grown([[[-1, 0], [11, 0], [11, -4 * out], [-1, -4 * out]]]).length, free.length);
  assert.equal(grown([[[-1, -1], [11, -1], [11, 1], [-1, 1]]]).length, 0);
});

test('a mown lawn by a street wears a ragged floor under clumps that keep off bare earth, and none in the light modes', () => {
  const soil = { kind: 'ground', surface: 'soil', color: [0.4, 0.3, 0.2], path: [[4, 2], [8, 2], [8, 5], [4, 5]], y: 0.13, loose: true };
  const lawn = { kind: 'ground', surface: 'lawn', mown: true, color: [0.3, 0.4, 0.16], path: [[0, 0], [20, 0], [20, 12], [0, 12]], y: 0.11, ragged: 0.45, seed: 3, bare: [soil.path] };
  const street = { model: 'street', sown: true, x: 100, z: 50, from: 2021, to: 9999, items: [lawn] };
  const clumps = sow([street]);
  assert.ok(clumps.length > 3000 && clumps.length < 240 / 0.15 ** 2, `${clumps.length} clumps`);
  assert.ok(clumps.every(({ name }) => name.startsWith('mown-')));
  const at = clumps.map(({ row: [x, z] }) => [x - 100, z - 50]);
  assert.ok(at.every(([x, z]) => x > -0.8 && x < 20.8 && z > -0.8 && z < 12.8));
  assert.ok(at.every(([x, z]) => !(x > 4 && x < 8 && z > 2 && z < 5)), 'none on the bare earth');
  assert.ok(at.some(([x]) => x < 0) && at.some(([x]) => x > 20), 'the edge is not ruled');
  assert.equal(new Set(clumps.map(({ row }) => row[10].toFixed(2))).size > 20, true, 'no two greens alike for long');
  assert.deepEqual(lawnsOf(street).map(([i]) => i), [0]);
  const field = arrange(clumps);
  const drawn = (detail) => [...gather(field, [110, 1.6, 56], 2026, detail).values()].reduce((n, rows) => n + rows.length / PLANT, 0);
  assert.ok(drawn(1) > 1000);
  assert.equal(drawn(0.7), 0);
  [0, 1, 2, 3].forEach((v) => assert.deepEqual(shapeOf(`mown-${v}`).map((points) => points.length / 30), [12, 5]));
});

test('the floor of a mown lawn breaks up at its rim and changes color from spot to spot', () => {
  const lawn = { kind: 'ground', surface: 'lawn', mown: true, color: [0.3, 0.4, 0.16], path: [[0, 0], [20, 0], [20, 12], [0, 12]], y: 0.11, ragged: 0.45, seed: 3 };
  const floor = streetscape({ items: [lawn], sown: true }).floor;
  const corners = Array.from({ length: floor.length / 10 }, (_, i) => floor.slice(i * 10, i * 10 + 10));
  assert.ok(corners.every((c) => c[9] !== LAWN_ROLE), 'not the flat lawn of the landmark shader');
  assert.equal(new Set(corners.map((c) => c.slice(6, 9).map((v) => v.toFixed(2)).join())).size, 3, 'dull, parched and worn');
});

test('the lawn by the boat trailers stops at the walls of the yard next to it', () => {
  const city = read('city.json');
  const entry = (id) => read('landmarks.json').find((o) => o.id === id).items;
  const flat = (path) => path.map(([lon, lat]) => { const { x, z } = toWorld(city, { lon, lat }); return [x, z]; });
  const lawn = entry('tabatingaPonteStreetB').find((i) => i.mown);
  const clumps = mownBlades({ ...lawn, path: flat(lawn.path), bare: [] });
  const walls = [6, 7].map((k) => flat(entry('tabatingaPonteBlocksB')[k].path));
  // Both walls run north to south, the lawn east of them. Past the far end of the second the yard is open again.
  const behind = clumps.filter(({ x, z }) => walls.some(([[ax, az], [bx, bz]]) => z > az && z < bz - 0.2 && x < ax + ((bx - ax) * (z - az)) / (bz - az) + 0.05));
  assert.ok(clumps.length > 5000);
  assert.equal(behind.length, 0, `${behind.length} clumps at or behind the walls`);
});

test('a mown lawn is told the floors by their drawn edge and the walls apart, and none of its clumps stands in a wall', () => {
  const [all, city] = [read('landmarks.json'), read('city.json')];
  const laid = (over) => placeLandmarks(all.map((one) => (one.id === 'tabatingaPonteStreetB' ? { ...one, items: [...one.items, ...over] } : one)), city).find(({ id }) => id === 'tabatingaPonteStreetB');
  const own = all.find(({ id }) => id === 'tabatingaPonteStreetB').items;
  const { path } = own.find(({ mown }) => mown);
  // A shed over the first corners of the lawn, large enough to pass for a yard were it taken for a floor.
  const lawnIn = (street) => street.items.find(({ mown }) => mown);
  const [free, built] = [laid([]), laid([{ kind: 'shed', path: path.slice(0, 5) }])].map(lawnIn);
  assert.equal(built.bare.length, free.bare.length);
  assert.equal(built.solid.length, free.solid.length + 1);
  assert.deepEqual(seamOf(built), seamOf(free));
  const soil = laid([]).items.find(({ kind, surface, ragged }) => kind === 'ground' && surface === 'soil' && ragged);
  const near = (ring, other) => ring.length === other.length && ring.every(([x, z], i) => Math.hypot(x - other[i][0], z - other[i][1]) < 1e-6);
  assert.ok(free.bare.some((ring) => near(ring, frayed(soil.path, soil.ragged))), 'the soil as it is drawn');
  const clumps = (lawn) => sow([{ x: 0, z: 0, from: 0, to: Infinity, sown: true, items: [lawn] }]).map(({ row: [x, z] }) => [x, z]);
  const [before, after] = [free, built].map(clumps);
  assert.ok(after.length > 5000 && after.length < before.length, `${after.length} of ${before.length}`);
  assert.ok(after.every(([x, z]) => !built.solid.some((ring) => inRing(x, z, ring))));
});

test('grass and the earth of a yard run into each other over half a meter, and ruts keep their own edge', () => {
  const yard = [[10, -2], [30, -2], [30, 14], [10, 14]];
  // A wheel track a hand or two from the yard's edge, within what the grass runs over.
  const rut = [[9.6, 2], [9.8, 2], [9.8, 8], [9.6, 8]];
  const lawn = { kind: 'ground', surface: 'lawn', mown: true, color: [0.3, 0.4, 0.16], path: [[0, 0], [20, 0], [20, 12], [0, 12]], y: 0.11, seed: 3, bare: [yard, rut] };
  const seam = seamOf(lawn);
  assert.ok(seam.length > 30);
  assert.ok(seam.every(({ x, into }) => Math.abs(x - 10) < 1e-6 && into[0] === 1), 'along the yard alone, the way into it');
  const past = mownBlades(lawn).filter(({ x, z }) => x > 10.1 && x < 20 && z > 0 && z < 12);
  assert.ok(past.length > 30, `${past.length} clumps run onto the earth`);
  assert.ok(past.every(({ x }) => x < 10 + 0.55), 'and no farther than half a meter');
  assert.deepEqual(mownBlades(lawn).filter(({ x, z }) => x > 9.6 && x < 9.8 && z > 2 && z < 8), [], 'none on the track');
});
