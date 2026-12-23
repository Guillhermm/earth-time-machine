import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HANDOVER, LAST, PICKED, SHRUB, SHRUB_NEAR, bandOf, drawnWith, heldBack, listedSpecies, plantedSpecies, shaderHash, sightOf, sorter, speciesOf, takenBy } from '../src/city/grove.js';
import { SPECIES, treeShape } from '../src/city/trees.js';
import { inBlocks, standing } from '../src/city/palms.js';
import { shrubsOf } from '../src/city/landmarks.js';
import { LEAFY_FRAGMENT, LEAFY_VERTEX, TREE_FRAGMENT, TREE_VERTEX } from '../src/city/shaders.js';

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
  const kinds = new Set(Array.from({ length: 40 }, (_, i) => plantedSpecies(i, 3, 0, 0)));
  assert.ok(kinds.size >= 3);
  const pale = (cool) => Array.from({ length: 2000 }, (_, i) => plantedSpecies(i, 3, 1, cool)).filter((s) => s === speciesOf('cecropia')).length;
  assert.ok(pale(0) > 60 && pale(0) < 200, `about six in a hundred: ${pale(0)}`);
  assert.equal(pale(1), 0, 'none in the cold');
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

test('the near trees are drawn front to back, or the crowns they hide would be shaded', () => {
  const listed = places([30, 10, 20, 5, 25].map((d) => [1000 + d, 1000, 0.5, -10]));
  const near = drawn(sorter()({ ...scene, far: 0, listed })).filter((t) => t.near);
  assert.equal(near.length, 5);
  near.forEach((t, i) => assert.ok(!i || near[i - 1].species !== t.species || near[i - 1].place[0] < t.place[0], `${t.place[0]}`));
});

test('the shadow pass scans no farther than the trees with leaves, however far the shadows reach', () => {
  const found = drawn(sorter()({ ...scene, cast: 5000, listed: false }));
  assert.ok(found.length > 1000 && found.every((t) => Math.hypot(t.place[0] * 8 - 1000, t.place[1] * 8 - 1000) < 165 + 12));
  assert.equal(sorter()({ ...scene, cast: 5000, far: 0, listed: false }).draws.length, 0, 'high up the plain trees throw all the shadows');
});

test('a house or a way holds its cell in every year, the lot of a street from 1950 on', () => {
  assert.deepEqual([255, 128, 40, 0].map((v) => [heldBack(v, 1900), heldBack(v, 2000)]), [[true, true], [false, true], [false, false], [false, false]]);
});

test('a near mesh ends where its far one begins, and the far trees of the grid give way to the plain ones', () => {
  assert.deepEqual(bandOf(true, 40, 165), [-2, -1, 40 - HANDOVER, 40 + HANDOVER]);
  assert.deepEqual(bandOf(false, 40, 165), [40 - HANDOVER, 40 + HANDOVER, 165 - LAST, 165]);
  assert.deepEqual(bandOf(false, 0, 0), [-2, -1, 1e8, 2e8]);
});

test('a listed tree stands however close, and only the leaves in the face of the viewer give way', () => {
  assert.match(LEAFY_VERTEX, /if \(set_\) \{[^}]*return t\.grow > 0\.5 && \(surveyed <= 0\.0 \|\| ashore\(t\.p\) > 1\.0\); \}/);
  assert.match(LEAFY_FRAGMENT, /if \(thrown <= 0\.0 && distance\(eye, spot\) < 1\.2\) discard;/);
  assert.match(LEAFY_VERTEX, /above < 3\.6\) spot\.y = mix\(spot\.y, t\.h \+ 2\.7 \+ 0\.25 \* above, pliant\);/, 'and none hang at head height');
});

test('the corners of the bed of a tree are told from bark by a negative radius, each part by its own', () => {
  const made = treeShape(speciesOf('openAlmond'), true);
  const codes = new Set();
  for (let i = 0; i < made.length; i += 9) if (made[i + 6] < 1 && made[i + 7] < 0) codes.add(made[i + 7] >= -2 ? 'earth' : made[i + 7]);
  assert.deepEqual([...codes].map(String).sort(), ['-3', '-4', 'earth']);
  assert.ok(LEAFY_VERTEX.includes('card.y < 0.0 ? vec3(-card.y - 1.0, card.z, card.y) : vec3(card.x * 15.708 * card.y, card.z, card.y)'));
  assert.ok(LEAFY_VERTEX.includes('if (isCard < 0.5 && card.y < 0.0 && !coded) gl_Position'), 'no bed in the forest');
  const shrub = treeShape(speciesOf('shrub'), true);
  for (let i = 0; i < shrub.length; i += 9) assert.ok(shrub[i + 6] >= 1 || shrub[i + 7] >= 0);
});

test('the shrubs of hedges and planters are planted with the trees, and drawn a few steps away with their near mesh', () => {
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /shading: \[\.\.\.treesOf\(placed\), \.\.\.shrubsOf\(placed\)\]/);
  const found = drawn(sorter()({ ...scene, far: 0, listed: places([[1005, 1000, 1.9, SHRUB], [1000 + SHRUB_NEAR + 20, 1000, 1.9, SHRUB]]) }));
  assert.deepEqual(found.map((t) => [t.near, t.species, t.place[0]]), [[true, speciesOf('shrub'), 1005], [false, speciesOf('shrub'), 1000 + SHRUB_NEAR + 20]]);
});

test('every mesh of a tree gives way by the dither, and no shadow does', () => {
  [LEAFY_FRAGMENT, TREE_FRAGMENT].forEach((shader) => assert.match(shader, /if \(thrown <= 0\.0 && dithered\(remote\)\) discard;/));
});

test('from high up no listed tree is drawn past its reach, measured from the eye', () => {
  const listed = places([[1500, 1000, 0.5, -10], [1200, 1000, 0.5, -10]]);
  const found = drawn(sorter()({ ...scene, eye: [1000, 500, 1000], far: 0, listed }));
  assert.deepEqual(found.map((t) => t.place[0]), [1200]);
});

const source = (name) => readFileSync(new URL(`../src/city/${name}`, import.meta.url), 'utf8');

test('the cecropias stand in the cells the shader picks, and grow to their own height there', () => {
  assert.ok(TREE_VERTEX.includes('vec3 q = fract(vec3(p.xyx) * 0.1031);\n  q += dot(q, q.yzx + 33.33);\n  return fract((q.x + q.y) * q.z);'), 'shaderHash mirrors this');
  const cells = [];
  for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) if (plantedSpecies(i, j, 0, 0) === speciesOf('cecropia')) cells.push([i, j]);
  assert.ok(cells.length > 10);
  cells.forEach(([i, j]) => assert.ok(shaderHash(i + 13, j + 13) < 0.06, `${i} ${j}`));
  assert.deepEqual(cells.slice(0, 4), [[1, 0], [4, 0], [7, 0], [10, 1]]);
  assert.ok(LEAFY_VERTEX.includes('bool pale = place.w > 2999.5 && hash(t.cell + 13.0) < 0.06 && moment.w < 0.5;'));
  assert.ok(LEAFY_VERTEX.includes('float tall = (pale ? 12.0 + 6.0 * t.luck.x : coded ? 6.0 + 3.0 * t.luck.x : 9.0 + 7.0 * t.luck.x) * t.grow;'));
  assert.ok(LEAFY_VERTEX.includes('float size = (pale ? 2.8 + 1.0 * t.luck.y : coded ? 3.6 + 2.2 * t.luck.y : 3.6 + 3.2 * t.luck.y) * t.grow;'));
});

test('the sorter is told the year, how natural the land is and how cold', () => {
  assert.deepEqual(sightOf({ year: 1500, natural: 1, cool: 0.4, sea: 3 }), { year: 1500, natural: 1, cool: 0.4 });
  assert.ok(source('scene.js').includes('eye, sees, cast, near, far, ...sightOf(moment),'));
});

test('a cell is taken where its byte says so in that year, on a measured city and inside its grid', () => {
  const lots = Uint8Array.from([0, 255, 128, 0, 0, 255]);
  const cells = (surveyed, year) => {
    const taken = takenBy({ cols: 3, rows: 2 }, lots, surveyed, year);
    return [[0, 0], [1, 0], [2, 0], [2, 1], [-1, 0], [3, 0], [0, 2]].map(([i, j]) => taken(i, j));
  };
  assert.deepEqual(cells(true, 2000), [false, true, true, true, false, false, false]);
  assert.deepEqual(cells(true, 1900), [false, true, false, true, false, false, false]);
  assert.deepEqual(cells(false, 2000), [false, false, false, false, false, false, false]);
  assert.ok(source('scene.js').includes('taken: takenBy(held, lotsHeld, surveyed, moment.year),'));
});

test('bark takes its radius and length from the wood, a bed its code, a card its sky', () => {
  assert.ok(LEAFY_VERTEX.includes('bark = isCard > 0.5 ? vec3(open, yellow, 0.0) : card.y < 0.0 ? vec3(-card.y - 1.0, card.z, card.y) : vec3(card.x * 15.708 * card.y, card.z, card.y);'));
});

test('a tree close by wears its near mesh, and the far one only until that has come', () => {
  const distant = (species) => `far ${species}`;
  assert.deepEqual(drawnWith({ near: true, species: 3 }, (species) => `near ${species}`, distant), { shape: 'near 3', fine: true });
  assert.deepEqual(drawnWith({ near: false, species: 3 }, (species) => `near ${species}`, distant), { shape: 'far 3', fine: false });
  assert.deepEqual(drawnWith({ near: true, species: 3 }, () => undefined, distant), { shape: 'far 3', fine: false });
  const scene = source('scene.js');
  assert.ok(scene.includes('drawnWith(draw, closeMesh, (species) => distant[species])'));
  assert.ok(scene.includes('woven(treeShape(i, false), [3, 3, 3])') && !scene.includes('treeShape(i, true)'), 'no near mesh is shaped on the page');
  assert.match(source('tree-worker.js'), /shareCorners\(new Float32Array\(treeShape\(species, true\)\), 9\)/);
});
