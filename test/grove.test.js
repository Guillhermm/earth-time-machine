import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDOVER, PICKED, SHRUB, listedSpecies, plantedSpecies, sorter, speciesOf } from '../src/city/grove.js';
import { inBlocks, standing } from '../src/city/palms.js';
import { shrubsOf } from '../src/city/landmarks.js';
import { LEAFY_FRAGMENT, TREE_FRAGMENT } from '../src/city/shaders.js';

const scene = { eye: [1000, 1.8, 1000], sees: () => true, height: () => 0, year: 2026, natural: 0, near: 40, far: 165, taken: () => false };
const places = (entries) => ({ ...inBlocks(entries), radius: 96 });
const drawn = ({ list, draws }) => draws.flatMap(({ near, species, first, count }) => Array.from({ length: count }, (_, k) => ({ near, species, place: [...list.subarray((first + k) * 4, (first + k) * 4 + 4)] })));

test('a tree close by takes the near mesh, one farther off the far one, and one in between both', () => {
  const listed = places([[1010, 1000, 0.5, -10], [1040, 1000, 0.5, -10], [1100, 1000, 0.5, -10]]);
  const found = drawn(sorter()({ ...scene, far: 0, listed }));
  const meshes = (x) => found.filter((t) => t.place[0] === x).map((t) => t.near).sort();
  assert.deepEqual(meshes(1010), [true]);
  assert.deepEqual(meshes(1040), [false, true]);
  assert.deepEqual(meshes(1100), [false]);
});

test('the shadow pass throws the far meshes alone', () => {
  const found = drawn(sorter()({ ...scene, cast: 200, listed: places([[1005, 1000, 0.5, -10]]) }));
  assert.ok(found.length > 100 && found.every((t) => !t.near));
});

test('planted cells are picked round the viewer, and those built over are left out', () => {
  const every = drawn(sorter()({ ...scene, listed: false }));
  assert.ok(every.length > 1200);
  assert.ok(every.every((t) => t.place[3] === PICKED && Math.hypot(t.place[0] * 8 - 1000, t.place[1] * 8 - 1000) < 165 + 12));
  const half = drawn(sorter()({ ...scene, listed: false, taken: (i) => i % 2 === 0 }));
  assert.ok(half.length && half.every((t) => Math.abs(t.place[0] % 2) === 1));
});

test('listed trees are drawn only as many as stand in the year', () => {
  const later = Object.assign([1020, 1000, 0.5, -10], { born: 2021.15 });
  const listed = places([[1010, 1000, 0.5, -10], later]);
  const count = (year) => new Set(drawn(sorter()({ ...scene, far: 0, year, listed })).map((t) => t.place[0])).size;
  assert.deepEqual([count(2020), count(2026)], [1, 2]);
  assert.equal(listed.blocks.reduce((s, b) => s + standing(b, 2026), 0), 2);
});

test('shrubs are left out past their reach, trees are not', () => {
  const found = drawn(sorter()({ ...scene, far: 0, listed: places([[1300, 1000, 1.9, SHRUB], [1300, 1010, 0.5, -10]]) }));
  assert.deepEqual(found.map((t) => t.place[3]), [-10]);
});

test('the codes of the listed trees give their species, and neighbors in the forest differ', () => {
  const seafront = Array.from({ length: 200 }, (_, i) => listedSpecies(i, 1, 7, 2026));
  const open = seafront.filter((s) => s === speciesOf('openAlmond')).length;
  assert.ok(open > 100 && open < 160, `most are sea almonds, not all: ${open}`);
  assert.ok(seafront.includes(speciesOf('upright')) && seafront.includes(speciesOf('dense')));
  assert.ok([speciesOf('almond'), speciesOf('broadAlmond')].includes(listedSpecies(1, 1, 0, 1975)));
  assert.equal(listedSpecies(1, 1, -20, 2026), speciesOf('flowering'));
  assert.equal(listedSpecies(1, 1, SHRUB, 2026), speciesOf('shrub'));
  const kinds = new Set(Array.from({ length: 40 }, (_, i) => plantedSpecies(i, 3, 0)));
  assert.ok(kinds.size >= 3);
  assert.ok(!Array.from({ length: 400 }, (_, i) => plantedSpecies(i, 3, 1)).includes(speciesOf('cecropia')), 'none in the old forest');
});

test('hedges and tire planters are planted with shrubs from the year of their street, not modeled as solids', () => {
  const street = { model: 'street', x: 100, z: 200, from: 2021.15, items: [{ kind: 'hedge', path: [[0, 0], [10, 0]] }, { kind: 'tires', path: [[5, 5]] }] };
  const shrubs = shrubsOf([street]);
  assert.ok(shrubs.length > 10);
  assert.ok(shrubs.every((p) => p[3] === SHRUB && p.born === 2021.15 && p[2] % 8 > 0.4 && p[2] % 8 < 2));
  assert.equal(Math.floor(shrubs.at(-1)[2] / 8), 5, 'planted on the tires, half a meter up');
  assert.ok(HANDOVER > 0);
});

test('two meshes handing over to each other split the pixels between them', () => {
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const [, test_] = /return (n >= smoothstep\(band\.x.*);/.exec(LEAFY_FRAGMENT);
  const dithered = new Function('n', 'far', 'band', 'smoothstep', `return ${test_};`);
  const [near, far] = [{ x: -2, y: -1, z: 35, w: 45 }, { x: 35, y: 45, z: 151, w: 165 }];
  [36, 40, 44].forEach((d) => [0, 0.2, 0.5, 0.8, 0.99].forEach((n) => assert.equal(dithered(n, d, near, smoothstep) !== dithered(n, d, far, smoothstep), true, `${d} ${n}`)));
  assert.ok(TREE_FRAGMENT.includes(test_), 'the plain trees of far off share it');
});

test('no sea almond is drawn in 1500 or before: the species came to Brazil after that', () => {
  const almonds = ['almond', 'broadAlmond', 'openAlmond'].map(speciesOf);
  [-19000, -3500, 1500].forEach((year) => Array.from({ length: 100 }, (_, i) => [0, 7].map((code) => listedSpecies(i, 2, code, year)))
    .flat().forEach((s) => assert.ok(!almonds.includes(s), `${year}: ${s}`)));
});
