import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HANDOVER, LAST, PICKED, SHRUB, SHRUB_NEAR, bandOf, drawnWith, heldBack, layersOf, listedSpecies, nearOf, plantedSpecies, shaderHash, sightOf, sorter, speciesOf, takenBy } from '../src/city/grove.js';
import { FAR_SPRIGS, SPECIES, SPRIG_LAYERS, changedPatches, lotPatches, sprigs, treeShape } from '../src/city/trees.js';
import { inBlocks, standing } from '../src/city/palms.js';
import { shrubsOf } from '../src/city/landmarks.js';
import { compile } from './glsl.js';
import { LEAFY_FRAGMENT, LEAFY_VERTEX, TREE_FRAGMENT, TREE_VERTEX, LANDMARK_FRAGMENT, LANDMARK_VERTEX } from '../src/city/shaders.js';
import { LAYER } from '../src/city/detail.js';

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

test('a leaf coming up to the eye shrinks about its twig, and nothing near is left half there', () => {
  const code = LEAFY_FRAGMENT.slice(LEAFY_FRAGMENT.indexOf('  float facet ='), LEAFY_FRAGMENT.indexOf('  drawn = shrunkCard'));
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const eyeRoom = (away) => smoothstep(...LEAFY_FRAGMENT.match(/float eyeRoom\(float away\) \{ return smoothstep\(([\d.]+), ([\d.]+), away\)/).slice(1).map(Number), away);
  const at = new Function('card', 'thrown', 'seen', 'far', 'smoothstep', 'mix', 'abs', 'dot', 'distance', 'own', 'look', 'eye', 'spot', 'eyeRoom',
    `${code.replaceAll(/^ *float /gm, 'let ')} return [kept, mix(1.0, facet, afar)];`);
  const leaf = (far, seen = 1, thrown = 0, card = true) => at(card, thrown, seen, far, smoothstep, (a, b, t) => a + (b - a) * t, Math.abs, () => seen, () => far, null, null, null, null, eyeRoom);
  assert.deepEqual([leaf(0.6), leaf(1.8), leaf(5)].map(([kept]) => kept), [0, 1, 1]);
  assert.ok(leaf(1.2)[0] > 0.3 && leaf(1.2)[0] < 0.7);
  // Seen edge on: close by the card shrinks and stays solid, far off it keeps its size and thins.
  assert.deepEqual([leaf(5, 0), leaf(20, 0)], [[0, 1], [1, 0]]);
  assert.deepEqual([leaf(0.5, 0, 100), leaf(0.5, 0, 0, false)], [[1, 1], [1, 1]], 'shadows and wood keep their shape');
  assert.ok(!/distance\(eye, spot\) < [\d.]+\) discard/.test(LEAFY_FRAGMENT));
});

test('the normal of a near card comes out true at city distances, where a float steps by two millimetres', () => {
  const eye = [20000.3, 30.2, 11000.7];
  // Three neighboring pixels, 1.5 mm apart, on a card tilted 45 degrees two meters from the eye.
  const pixels = [[0, 0, 0], [0.0015, 0, 0], [0, 0.0011, 0.0011]].map((p) => p.map((v, k) => eye[k] + v + [0.4, -0.3, -2][k]));
  const varying = (values) => values.map((v) => v.map(Math.fround));
  // Each varying is interpolated from its corners in its own size, so it is rounded at that size.
  const [spot, ray] = [varying(pixels), varying(pixels.map((p) => p.map((v, k) => v - eye[k])))];
  const sub = (a, b) => a.map((v, k) => v - b[k]);
  for (const [vertex, fragment] of [[LEAFY_VERTEX, LEAFY_FRAGMENT], [LANDMARK_VERTEX, LANDMARK_FRAGMENT]]) {
    assert.equal(/\n  ray = ([^;]+);/.exec(vertex)[1], 'spot - eye');
    const statement = /own = normalize\(cross\([^;]+?\)\)\)/.exec(fragment)[0];
    const own = new Function('spot', 'ray', 'dFdx', 'dFdy', 'cross', 'normalize', `const ${statement}; return own;`)(
    spot, ray, (v) => sub(v[1], v[0]), (v) => sub(v[2], v[0]),
    (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    (a) => a.map((v) => v / Math.hypot(...a)));
    const off = Math.acos(Math.min(1, Math.abs(own[2] - own[1]) / Math.SQRT2)) * 180 / Math.PI;
    assert.ok(off < 1, `${off.toFixed(1)} degrees off`);
  }
});

test('a leaf card of a street shrinks at the eye, but its shadow keeps its whole shape', () => {
  const kept = /shrunkCard\(facing\.xy, [^;]*?, (thrown > 0\.0 \? [^;]+)\);/.exec(LANDMARK_FRAGMENT)[1];
  const at = new Function('thrown', 'eyeRoom', 'distance', 'eye', 'spot', `return ${kept};`);
  const given = (thrown) => at(thrown, () => 0, () => 0.5);
  assert.deepEqual([given(0), given(100)], [0, 1]);
});

test('low leaves are drawn up, and no shadow dithers', () => {
  const lift = LEAFY_VERTEX.match(/if \((!shrub && under[^)]*)\) spot\.y = (mix\(spot\.y[^;]*);/);
  const high = (above, shrub) => compile(LEAFY_VERTEX, [], {}).run(`float y = ${lift[1]} ? ${lift[2].replaceAll('spot.y', 'was')} : was;`.replaceAll('t.h', 'ground'),
    { was: above, above, ground: 0, pliant: 1, shrub, under: 0, tall: 9 }, ['y']).y;
  assert.deepEqual([high(1, false), high(3.5, false), high(4, false), high(1, true)], [2.95, 3.575, 4, 1]);
  [LEAFY_FRAGMENT, TREE_FRAGMENT].forEach((shader) => {
    const test_ = shader.match(/if \((thrown <= 0\.0 && dithered\(remote\))\) discard;/)?.[1];
    const out = (thrown) => compile(shader, [], { dithered: () => true }).run(`float gone = ${test_} ? 1.0 : 0.0;`, { thrown, remote: 50 }, ['gone']).gone;
    assert.deepEqual([out(0), out(100)], [1, 0]);
  });
});

test('the corners of the bed of a tree are told from bark by a negative radius, each part by its own', () => {
  const made = treeShape(speciesOf('openAlmond'), true);
  const codes = new Set();
  for (let i = 0; i < made.length; i += 9) if (made[i + 6] < 1 && made[i + 7] < 0) codes.add(made[i + 7] >= -2 ? 'earth' : made[i + 7]);
  assert.deepEqual([...codes].map(String).sort(), ['-3', '-4', 'earth']);
  const shrub = treeShape(speciesOf('shrub'), true);
  for (let i = 0; i < shrub.length; i += 9) assert.ok(shrub[i + 6] >= 1 || shrub[i + 7] >= 0);
});

test('the shrubs of hedges and planters are planted with the trees, and drawn a few steps away with their near mesh', () => {
  const code = source('scene.js');
  const line = code.slice(code.indexOf('const shore = plantPalms('), code.indexOf('\n', code.indexOf('const shore = plantPalms(')));
  const names = ['measured', 'cols', 'rows', 'buildings', 'roads', 'coast', 'streams', 'placed', 'garden', 'covers'];
  const given = { ...Object.fromEntries(names.map((n) => [n, []])), city: {}, plantPalms: (all) => all, treesOf: () => ['tree'], shrubsOf: () => ['shrub'], palmsOf: () => [], keptClear: () => [], palmFree: () => [], offRock: () => [] };
  assert.deepEqual(new Function(...Object.keys(given), `${line}\nreturn shore;`)(...Object.values(given)).shading, ['tree', 'shrub']);
  const found = drawn(sorter()({ ...scene, far: 0, listed: places([[1005, 1000, 1.9, SHRUB], [1000 + SHRUB_NEAR + 20, 1000, 1.9, SHRUB]]) }));
  assert.deepEqual(found.map((t) => [t.near, t.species, t.place[0]]), [[true, speciesOf('shrub'), 1005], [false, speciesOf('shrub'), 1000 + SHRUB_NEAR + 20]]);
});


test('from high up no listed tree is drawn past its reach, measured from the eye', () => {
  const listed = places([[1500, 1000, 0.5, -10], [1200, 1000, 0.5, -10]]);
  const found = drawn(sorter()({ ...scene, eye: [1000, 500, 1000], far: 0, listed }));
  assert.deepEqual(found.map((t) => t.place[0]), [1200]);
});

const source = (name) => readFileSync(new URL(`../src/city/${name}`, import.meta.url), 'utf8');
const part = (from, to) => {
  const code = source('scene.js');
  const start = code.indexOf(from);
  const end = code.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} ... ${to}`);
  return code.slice(start, end);
};
const run = (code, given) => new Function(...Object.keys(given), code)(...Object.values(given));
const named = (calls) => new Proxy(calls, { get: (own, name) => own[name] ?? (/^[A-Z_0-9]+$/.test(name) ? name : () => {}) });

test('the cecropias stand in the cells the shader picks, and grow to their own height there', () => {
  const { hash } = compile(TREE_VERTEX, ['hash'], {});
  [[14, 13], [17, 13], [23, 14], [2, 9]].forEach(([x, y]) => {
    // Both are a fraction, so just under one and just over none are close.
    const apart = Math.abs(hash([x, y]) - shaderHash(x, y));
    assert.ok(Math.min(apart, 1 - apart) < 0.01, `${x} ${y}`);
  });
  const cells = [];
  for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) if (plantedSpecies(i, j, 0, 0) === speciesOf('cecropia')) cells.push([i, j]);
  assert.ok(cells.length > 10);
  cells.forEach(([i, j]) => assert.ok(shaderHash(i + 13, j + 13) < 0.06, `${i} ${j}`));
  assert.deepEqual(cells.slice(0, 4), [[1, 0], [4, 0], [7, 0], [10, 1]]);
  const lines = LEAFY_VERTEX.match(/bool pale = [^\n]*\n\s*float size = [^\n]*\n\s*float tall = [^\n]*/)[0]
    .replaceAll('place.w', 'code').replaceAll('moment.w', 'cool').replaceAll('t.cell', 'cell').replaceAll('t.luck', 'luck').replaceAll('t.grow', 'grow');
  const grown = (cell, cool, coded) => compile(LEAFY_VERTEX, [], { hash: (v) => shaderHash(...v) }).run(lines, { code: 3000, cool, coded, cell, luck: [0.5, 0.5], grow: 1 }, ['pale', 'tall', 'size']);
  assert.deepEqual(grown([1, 0], 0, false), { pale: true, tall: 15, size: 3.3 });
  assert.deepEqual(grown([1, 0], 1, false), { pale: false, tall: 12.5, size: 5.2 });
  assert.deepEqual(grown([2, 0], 0, false), { pale: false, tall: 12.5, size: 5.2 });
});

test('bark takes its length round the wood from the radius, a bed its code, a card its sky', () => {
  const line = LEAFY_VERTEX.match(/bark = [^\n]*;/)[0];
  const told = (isCard, card) => compile(LEAFY_VERTEX, [], {}).run(line, { bark: null, isCard, card, open: 0.7, yellow: 1 }, ['bark']).bark;
  const [round, along, radius] = told(0, [0.4, 0.25, 3]);
  assert.ok(Math.abs(round - 2 * Math.PI * 0.25) < 1e-3, `once round the limb: ${round}`);
  assert.deepEqual([along, radius], [3, 0.25]);
  assert.deepEqual(told(0, [0.4, -3, 2]), [2, 2, -3]);
  assert.deepEqual(told(1, [0.4, 0.25, 3]), [0.7, 1, 0]);
});

// The scene's own loop over the picks, with a card that keeps what each draw was given.
const leafDraws = ({ listed = [], natural = 0, cool = 0, year = 2026, far = 0, lots = 0, ready = true }) => {
  const draws = [];
  const set = {};
  const keep = (name, ...values) => { set[name] = values; };
  const gl = named({ uniform1f: keep, uniform2f: keep, uniform4f: keep });
  const given = {
    gl, picks: sorter(), eye: [1000, 1.8, 1000], sees: () => true, moment: { natural, cool, year, sea: 0 }, heightAt: () => 0, surveyed: true,
    held: { cols: 200, rows: 200 }, lotsHeld: new Uint8Array(40000).fill(lots), shore: { shade: places(listed) }, programs: {}, use: () => (name) => name,
    chosen: {}, closeMesh: (species) => (ready ? { count: `near ${species}` } : undefined), distant: (species) => ({ count: `far ${species}` }),
    scatter: (mesh) => draws.push({ mesh: mesh.split(' ')[0], species: set.species[0], layers: set.layers }),
    sightOf, takenBy, drawnWith, layersOf, nearOf, bandOf, SPECIES,
  };
  run(`let at; ${part('const leaves = (cast, near, far) => {', 'const grow = (cast) => {')} leaves(0, 40, ${far});`, given);
  return draws;
};
const kinds = (draws) => new Set(draws.map((d) => SPECIES[d.species].name));

test('a tree close by wears its near mesh and drawing, and until that has come the far mesh and the drawing of fine grain', () => {
  const listed = [[1010, 1000, 0.5, -10]];
  const [with_] = leafDraws({ listed });
  const [without] = leafDraws({ listed, ready: false });
  const { layer, second = layer } = SPECIES[with_.species];
  assert.deepEqual([with_.mesh, with_.layers], ['near', [layer, second]]);
  assert.deepEqual([without.mesh, without.species, without.layers], ['far', with_.species, [FAR_SPRIGS, SPECIES[with_.species].second ?? FAR_SPRIGS]]);
});

test('each mesh takes its drawings: the far one of fine grain, but for the hands of the cecropia; flowers keep theirs', () => {
  const of = (name, fine) => layersOf(SPECIES[speciesOf(name)], fine);
  assert.deepEqual([of('forest', true), of('forest', false)], [[3, 3], [FAR_SPRIGS, FAR_SPRIGS]]);
  assert.deepEqual([of('flowering', true), of('flowering', false)], [[3, 4], [FAR_SPRIGS, 4]]);
  assert.deepEqual([of('cecropia', true), of('cecropia', false)], [[2, 2], [2, 2]]);
});

test('the card holds every drawing a mesh asks for', () => {
  const pen = new Proxy({}, { get: (own, key) => own[key] ?? (() => ({ addColorStop: () => {} })) });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  const uploads = [];
  let depth;
  const gl = named({ texStorage3D: (...args) => { depth = args.at(-1); }, texSubImage3D: (...args) => uploads.push(args[4]) });
  const code = part('gl.activeTexture(gl.TEXTURE10);', 'gl.generateMipmap').replace('await breathe(0.11);', '');
  run(code, { gl, sprigs, SPRIG_LAYERS });
  delete globalThis.document;
  const asked = SPECIES.flatMap((kind) => [...layersOf(kind, true), ...layersOf(kind, false)]);
  assert.equal(depth, Math.max(...asked, ...LAYER) + 1);
  assert.deepEqual(uploads, Array.from({ length: depth }, (_, i) => i));
});

test('the loop draws by the year, by how cold it is and by the lots built over', () => {
  const grove = Array.from({ length: 40 }, (_, i) => [1004 + (i % 8), 1000 + Math.floor(i / 8), 0.5, 7]);
  const almonds = (year) => [...kinds(leafDraws({ listed: grove, year }))].filter((name) => /almond/i.test(name)).length;
  assert.ok(almonds(2026) > 0);
  assert.equal(almonds(1500), 0);
  const wild = (cool) => kinds(leafDraws({ natural: 1, cool, far: 165 }));
  assert.ok(wild(0).has('cecropia') && wild(0).size > 2);
  assert.ok(!wild(1).has('cecropia') && wild(1).size > 1);
  assert.equal(leafDraws({ natural: 1, far: 165, lots: 255 }).length, 0);
  assert.ok(leafDraws({ natural: 1, far: 165, lots: 128, year: 1900 }).length > 0);
  assert.equal(leafDraws({ natural: 1, far: 165, lots: 128, year: 2000 }).length, 0);
});

test('the lot of a street is taken from the year of its street, in the cells the loop reads', () => {
  const held = { cells: new Uint8Array(400), cols: 20, rows: 20 };
  const lots = lotPatches(held, [{ x: 44, z: 44, clear: 10, from: 2021 }]);
  const { clearLots, lotsHeld } = run(`${part('let lotsShown = 0;', 'gl.activeTexture(gl.TEXTURE10);')} return { clearLots, lotsHeld };`, { gl: named({}), held, lots, changedPatches });
  const taken = (year) => { clearLots(year); return takenBy(held, lotsHeld, true, year)(5, 5); };
  assert.deepEqual([taken(2000), taken(2026), taken(2000)], [false, true, false]);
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
});

test('a furrow in bark is only a little darker than the plate beside it, or a trunk reads as painted in stripes', () => {
  const line = LEAFY_FRAGMENT.match(/vec3 c = mix\(vec3\(0\.\d+, [^\n]*fine\)\);/)[0];
  const tone = (furrow) => compile(LEAFY_FRAGMENT, [], {}).run(line, { furrow, flake: 0.5, fine: 1 }, ['c']).c.reduce((a, b) => a + b);
  const ratio = tone(1) / tone(0);
  assert.ok(ratio > 1.15 && ratio < 1.45, `${ratio}`);
});

test('two scales of bark take one tone where they meet, and none of their own where the crack between them has closed', () => {
  const lines = LEAFY_FRAGMENT.match(/float tone = mix\([\s\S]*?noise\(q \* vec2\(110\.0, 70\.0\)\)\), fine\);/)[0];
  const shade = (own, beside, apart, closed) => compile(LEAFY_FRAGMENT, [], { hash: ([h]) => h, noise: () => 0.5 })
    .run(lines, { own: [own, 0], beside: [beside, 0], apart, closed, soft: 0.1, fine: 1, q: [0, 0], c: [1, 1, 1] }, ['c']).c[0];
  // The same pixel of the crack, reckoned from the one scale and from the other.
  assert.ok(Math.abs(shade(-5, -4.6, 0, 0) - shade(-4.6, -5, 0, 0)) < 1e-9);
  assert.ok(Math.abs(shade(-5, -4.6, 1, 0) - shade(-4.6, -5, 1, 0)) > 0.1);
  assert.ok(Math.abs(shade(-5, -4.6, 1, 1) - shade(-4.6, -5, 1, 1)) < 1e-9);
});
