import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DETAIL, DETAIL_ROLE, LEAF_CARD, LOOSE } from '../src/city/detail.js';
import { GATES } from '../src/city/gates.js';
import { WIRE, streetscape } from '../src/city/street.js';
import { ALLEY } from '../src/city/lane.js';

const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => mesh.slice(i * 10, i * 10 + 10));
const triangles = (mesh) => Array.from({ length: mesh.length / 30 }, (_, i) => corners(mesh.slice(i * 30, i * 30 + 30)));
// Whether the gate, walked eastward from the origin, covers the point of its plane seen square on.
const covers = (mesh, x, y) => triangles(mesh).some((t) => {
  if (t.some((p) => Math.abs(p[5]) < 0.9)) return false;
  const side = t.map((p, i) => { const q = t[(i + 1) % 3]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); });
  return side.every((v) => v > 1e-9) || side.every((v) => v < -1e-9);
});
const share = (mesh, y) => Array.from({ length: 400 }, (_, i) => covers(mesh, 0.301 + i * 0.0071, y)).filter(Boolean).length / 400;
const path = [[0, 0], [4, 0]];

test('the bars of a tall gate leave the garden to be seen between them', () => {
  const open = share(GATES.bars({ path, high: 2.8 }), 2);
  assert.ok(open > 0.25 && open < 0.6, `${open}`);
  assert.ok(GATES.bars({ path, light: true }).length < GATES.bars({ path }).length / 2);
});

test('a sliding gate is closed with sheet below and slatted above', () => {
  const mesh = GATES.sliding({ path });
  assert.ok(share(mesh, 0.8) > 0.97);
  const lines = Array.from({ length: 60 }, (_, i) => covers(mesh, 0.77, 1.5 + i * 0.012));
  assert.ok(lines.includes(true) && lines.includes(false), 'light between the slats');
});

test('a pillar carries its meter box on the face toward the street', () => {
  const plain_ = corners(GATES.pillar({ path: [[0, 0], [0.6, 0]], color: [0.7, 0.8, 0.7] }));
  const metered = corners(GATES.pillar({ path: [[0, 0], [0.6, 0]], color: [0.7, 0.8, 0.7], meter: true }));
  const reach = (mesh) => Math.min(...mesh.filter((p) => p[1] > 1 && p[1] < 2).map((p) => p[2]));
  // Left of an eastward walk is north, which is -z.
  assert.ok(reach(metered) < reach(plain_) - 0.02);
});

test('a clipped hedge has its leaves over its faces only, level on top, and a light shape for afar', () => {
  const hedge = { kind: 'clipped', path: [[0, 0], [10, 0]], wide: 0.8, tall: 1 };
  const near = DETAIL.clipped(hedge);
  const leaves = corners(near).filter((p) => p[9] >= LEAF_CARD);
  assert.ok(leaves.length > 600);
  assert.ok(leaves.every((p) => Math.abs(p[2]) > 0.15 || p[1] > 0.7), 'none buried in the middle');
  assert.ok(Math.max(...corners(near).map((p) => p[1])) < 1.2);
  assert.ok(DETAIL.clipped({ ...hedge, light: true }).length < near.length / 4);
});

test('a garden door has a roof of clay tiles over it, sloping to both sides', () => {
  const mesh = corners(GATES.porch({ path: [[0, 0], [2, 0]], high: 2.25 }));
  const top = mesh.filter((c) => c[1] > 2.6);
  assert.ok(top.length, 'a ridge above the door');
  assert.ok(Math.min(...mesh.map((c) => c[2])) < -0.55 && Math.max(...mesh.map((c) => c[2])) > 0.55, 'eaves on both sides');
  assert.ok(GATES.porch({ path: [[0, 0], [2, 0]], light: true }).length < GATES.porch({ path: [[0, 0], [2, 0]] }).length / 2);
});

test('a parking sign is small on a pole, without a post of its own', () => {
  const sign = (more) => corners(streetscape({ items: [{ kind: 'noParking', path: [[0, 0]], ...more }] }).body);
  assert.ok(Math.min(...sign({}).map((c) => c[1])) < 0, 'its own post reaches the ground');
  const small = sign({ post: false, radius: 0.22 });
  assert.ok(Math.min(...small.map((c) => c[1])) > 2.3, 'no post');
  assert.ok(Math.max(...small.map((c) => c[1])) - Math.min(...small.map((c) => c[1])) < 0.5, 'small');
});

test('fallen leaves lie on the ground round their places and are left out from afar', () => {
  const [fine, far] = [false, true].map((light) => streetscape({ items: [{ kind: 'leaves', path: [[5, 5]], reach: 1, many: 40, light }] }));
  assert.ok(fine.body.length && corners(fine.body).every((c) => Math.hypot(c[0] - 5, c[2] - 5) < 1.2 && c[1] > 0.19 && c[1] < 0.3));
  assert.ok(!(fine.far ?? far.body).length);
});

test('a tree behind a wall hangs down its face, no lower than asked, from a trunk on the ground', () => {
  const tree = { kind: 'drape', path: [[0, 0], [6, 0], [3, 2]], low: 1.5, out: 1.4 };
  const mesh = corners(DETAIL.drape(tree));
  const leaves = mesh.filter((c) => c[9] >= LEAF_CARD);
  assert.ok(leaves.some((c) => c[2] < -0.6 && c[1] < 2.2), 'leaves before the face of the wall, below its top');
  assert.ok(leaves.some((c) => c[2] > 1 && c[1] > 5), 'and high behind it');
  assert.ok(leaves.every((c) => c[1] > 1.2), 'none down on the ground');
  assert.ok(mesh.some((c) => c[9] < LEAF_CARD && c[1] < 0 && Math.hypot(c[0] - 3, c[2] - 2) < 0.5), 'the trunk');
  assert.ok(DETAIL.drape({ ...tree, light: true }).length < DETAIL.drape(tree).length / 4);
});

test('a wall capped with tiles carries clay along its top, and fewer corners of it from afar', () => {
  const wall = { path, high: 2, color: [0.9, 0.9, 0.86], seed: 3 };
  const over = (item) => corners(ALLEY.limewall(item)).filter((c) => c[1] > 2.05);
  // Lichen grays a tile without taking the clay out of it, and mortar is far from either.
  const clay = (c) => c[6] > c[8] * 1.4;
  assert.ok(!over(wall).some(clay), 'mortar alone');
  const tiled = over({ ...wall, cap: 'tiles' });
  const [tile, mortar] = [true, false].map((is) => tiled.filter((c) => (c[9] === DETAIL_ROLE.tile) === is));
  assert.ok(tile.length > 0 && tile.every(clay));
  const highest = (all) => Math.max(...all.map((c) => c[1]));
  assert.ok(mortar.length > 0 && !mortar.some(clay) && highest(mortar) < highest(tile), 'mortar only under the tiles');
  assert.ok(Math.max(...tiled.map((c) => c[1])) > 2.12, 'a ridge above its two eaves');
  assert.ok(over({ ...wall, cap: 'tiles', light: true }).length < tiled.length / 2);
});

test('an old wall is clean plaster with stains that run straight down it, damp at its foot and cast slabs on top', () => {
  const item = { path, high: 2.2, color: [0.79, 0.6, 0.17], old: true, seed: 5 };
  const mesh = corners(ALLEY.limewall(item));
  const face = mesh.filter((c) => c[9] === DETAIL_ROLE.clean && c[2] < -0.1);
  assert.ok(face.length > 300 && face.every((c) => Math.abs(c[2] - face[0][2]) < 1e-6), 'a flat face, its grain left to the shader');
  const red = (rows) => rows.reduce((sum, c) => sum + c[6], 0) / rows.length;
  const middle = red(face.filter((c) => c[1] > 0.5 && c[1] < 0.9));
  assert.ok(red(face.filter((c) => c[1] > 2.15)) < 0.9 * middle, 'darker under the coping');
  assert.ok(red(face.filter((c) => c[1] < 0.1)) < 0.7 * middle, 'damp at the foot');
  const stains = face.filter((c) => c[1] > 0.9 && c[1] < 2.1);
  assert.ok(stains.every((c) => c[6] > 0.5 * middle), 'a wash, never black');
  const strong = stains.filter((c) => c[6] < 0.75 * middle);
  assert.ok(strong.length > 0 && strong.length < stains.length / 8, 'few of them strong');
  assert.ok(new Set(stains.map((c) => (c[6] / middle).toFixed(1))).size > 3, 'of varied strength');
  assert.ok(mesh.some((c) => c[1] > 2.25 && Math.abs(c[2]) > 0.15), 'slabs overhang the wall');
});

const STONE = [DETAIL_ROLE.stone, DETAIL_ROLE.boulder];

test('a rough wall of river stones is crowned by stones of many heights, where a smooth one is flat', () => {
  const wall = { kind: 'stones', path, high: 1.6, color: [0.4, 0.36, 0.29] };
  const rough = corners(streetscape({ items: [{ ...wall, grain: true }] }).body);
  const bare = corners(streetscape({ items: [wall] }).body);
  assert.ok(Math.max(...bare.map((c) => c[1])) <= 1.6 && bare.every((c) => c[9] === 0));
  assert.ok(rough.every((c) => STONE.includes(c[9])));
  const [from, to] = [path[0][0], path[1][0]];
  const crests = Array.from({ length: 12 }, (_, i) => Math.max(...rough.filter((c) => Math.abs(c[0] - from - ((i + 0.5) * (to - from)) / 12) < Math.abs(to - from) / 24).map((c) => c[1])));
  assert.ok(new Set(crests.map((v) => v.toFixed(2))).size > 5 && Math.min(...crests) > 1.5, `${crests}`);
});

test('a rough stone wall is built through: two faces, its ends broken by stones, no daylight across it', () => {
  const made = corners(streetscape({ items: [{ kind: 'stones', path: [[0, 0], [3, 0]], high: 1.62, color: [0.4, 0.36, 0.29], grain: true }] }).body);
  // Walking east, the front is to the north (-z) and the back 0.24 m behind it.
  const flat = made.filter((c) => c[9] === DETAIL_ROLE.stone);
  assert.ok(flat.some((c) => c[5] === -1 && c[2] < 0) && flat.some((c) => c[5] === 1 && c[2] > 0.23), 'each face looks its own way');
  const lumps = made.filter((c) => c[9] === DETAIL_ROLE.boulder);
  assert.ok(lumps.some((c) => c[0] < -0.02) && lumps.some((c) => c[0] > 3.02), 'past both ends');
  assert.ok(lumps.some((c) => c[1] < 1.4 && c[2] < -0.04) && lumps.some((c) => c[1] < 1.4 && c[2] > 0.27), 'and out of both faces');
  const mesh = made.flat();
  Array.from({ length: 200 }, (_, i) => assert.ok(covers(mesh, 0.05 + (i % 20) * 0.151, 0.01 + Math.floor(i / 20) * 0.16), `${i}`));
});

test('a wooden pole is weathered timber, and a concrete one is not', () => {
  const [wood, concrete] = [false, true].map((made) => corners(streetscape({ items: [{ kind: 'poles', path: [[0, 0], [20, 0]], concrete: made }] }).body));
  const timber = (mesh) => mesh.filter((c) => c[9] === DETAIL_ROLE.timber && c[1] < 2);
  assert.ok(timber(wood).length > 0 && timber(wood).every((c) => c[6] > c[8] && c[6] > 0.3), 'bleached gray brown, not black');
  assert.equal(timber(concrete).length, 0);
});

test('concertina is round loops of thin wire with barbs, held at the height asked, and the light one is lighter', () => {
  const coil = { kind: 'coil', path: [[0, 0], [6, 0]], y: 3, radius: 0.22 };
  const [fine, light] = [false, true].map((made) => corners(streetscape({ items: [{ ...coil, light: made }] }).body));
  const first = fine.filter((c) => c[0] < 0.1 && c[1] > 2.7 && c[1] < 3.3);
  assert.ok(Math.max(...first.map((c) => c[1])) - Math.min(...first.map((c) => c[1])) > 0.38, 'a full round');
  assert.ok(fine.every((c) => c[1] > 2.6 && c[1] < 3.3));
  assert.ok(new Set(fine.filter((c) => c[0] < 0.3).map((c) => c[1].toFixed(2))).size > 10, 'not a hexagon');
  assert.ok(light.length < fine.length / 2);
});

test('concertina carries barbs that stand out of its loops, and the light one none', () => {
  const coil = { kind: 'coil', path: [[0, 0], [6, 0]], y: 3, radius: 0.22 };
  // A barb is the only thing with a side as long as its points stand apart, 44 mm across the wire.
  const barbs = (light) => triangles(streetscape({ items: [{ ...coil, light }] }).body)
    .filter((tri) => tri.some((c, i) => Math.abs(Math.hypot(...[0, 1, 2].map((k) => c[k] - tri[(i + 1) % 3][k])) - 0.044) < 0.001)).length;
  assert.ok(barbs(false) > 100);
  assert.equal(barbs(true), 0);
});

test('a railing stands on its wall with light between its bars or its boards', () => {
  [false, true].forEach((boards) => {
    const made = corners(GATES.railing({ path: [[0, 0], [2, 0]], low: 1, high: 1.9, boards }));
    assert.ok(made.every((c) => c[1] >= 0.9 && c[1] <= 2));
    assert.ok(share(GATES.railing({ path: [[0, 0], [4, 0]], low: 1, high: 1.9, boards }), boards ? 1.45 : 1.4) < 0.75);
    assert.ok(GATES.railing({ path: [[0, 0], [4, 0]], boards, light: true }).length < GATES.railing({ path: [[0, 0], [4, 0]], boards }).length);
  });
});

test('a rough plaster wall is thrown on in lumps and carries its runs under its top', () => {
  const given = { path: [[0, 0], [3, 0]], high: 2, color: [0.8, 0.8, 0.76] };
  const [smooth, rough] = [DETAIL.rendered(given), DETAIL.rendered({ ...given, rough: true })];
  assert.ok(rough.length > smooth.length * 1.3);
  const plastered = corners(rough).filter((c) => c[9] >= DETAIL_ROLE.eaved && c[9] < 16);
  assert.ok(plastered.length > 0);
  assert.ok(plastered.every((c) => Math.abs((c[9] - DETAIL_ROLE.eaved) * 32 - 2) < 1e-6));
  assert.ok(corners(smooth).every((c) => c[9] < DETAIL_ROLE.eaved || c[9] >= 16));
  assert.equal(DETAIL.rendered({ ...given, rough: true, light: true }).length, DETAIL.rendered({ ...given, light: true }).length);
});

test('a leaning pole stands on its foot and carries its wires from its head', () => {
  const [straight, leaning] = [{}, { lean: [0.9, 0] }].map((how) => corners(streetscape({ items: [{ kind: 'poles', path: [[0, 0, how], [20, 0]] }] }).body));
  const reach = (mesh, low, high) => Math.min(...mesh.filter((c) => Math.abs(c[0]) < 2 && c[1] > low && c[1] < high).map((c) => c[0]));
  assert.ok(Math.abs(reach(leaning, -1, 0) - reach(straight, -1, 0)) < 0.05);
  assert.ok(reach(leaning, 9.9, 11) - reach(straight, 9.9, 11) > 0.8);
  // The path runs east, so a wire's westmost corner is where it hangs from the first pole.
  const end = (mesh) => Math.min(...mesh.filter((c) => c[9] === WIRE[3]).map((c) => c[0]));
  assert.ok(Math.abs(end(straight)) < 0.02);
  assert.ok(Math.abs(end(leaning) - 0.9) < 0.02);
});

test('a house flush with the street has nothing of a front garden folded onto its facade', () => {
  const house = { path: [[0, 0], [8, 0]], count: 1, tall: 3, style: { planting: [[2, null]] } };
  assert.equal(DETAIL.villa({ ...house, yard: 0, part: 'yard' }).length, 0);
  assert.ok(DETAIL.villa({ ...house, yard: 2.2, part: 'yard' }).length > 0);
});

test('a deep crown in flower shows several tones by clumps, lets leaves through and darkens inside', () => {
  const tones = [[0.66, 0.28, 0.36], [0.74, 0.41, 0.46]];
  const grown = (more) => corners(DETAIL.crowns({ path: [[0, 0]], up: 3, round: 2, cards: 600, flower: tones, ...more })).filter((c) => c[9] >= LEAF_CARD && c[9] < LOOSE);
  const red = (mesh) => mesh.filter((c) => c[6] > c[7] * 1.3);
  const half = grown({ share: 0.5 });
  assert.ok(red(half).length < red(grown({ share: 0.9 })).length * 0.75);
  assert.ok(red(half).length > 0 && red(half).length < half.length / 2);
  const hues = new Set(red(half).map((c) => (c[8] / c[6]).toFixed(2)));
  assert.equal(hues.size, 2);
  const light = (mesh) => mesh.reduce((sum, c) => sum + c[6] + c[7] + c[8], 0) / mesh.length;
  assert.ok(light(grown({ share: 0.5, deep: true })) < 0.95 * light(half));
});

test('an earth yard marked weedy has grass along its edges, left out from afar', () => {
  const yard = { kind: 'ground', path: [[0, 0], [6, 0], [6, 4], [0, 4]], color: [0.42, 0.34, 0.24], y: 0.2, loose: true };
  const [bare, weedy, far] = [yard, { ...yard, weedy: true }, { ...yard, weedy: true, light: true }].map((item) => corners(streetscape({ items: [item] }).body));
  assert.equal(bare.length, 0);
  assert.ok(weedy.length > 100 && far.length === 0);
  assert.ok(weedy.every((c) => Math.min(Math.abs(c[0]), Math.abs(c[0] - 6), Math.abs(c[2]), Math.abs(c[2] - 4)) < 0.7), 'at the edges only');
});

test('the four back yards of earth in the two new streets stay loose, with grass at their edges', () => {
  const file = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
  const yards = file.filter((l) => ['tabatingaApolinarioRua', 'tabatingaBeneditoRua'].includes(l.id)).flatMap((l) => l.items.filter((i) => i.kind === 'ground' && i.color.join() === '0.42,0.34,0.24'));
  assert.equal(yards.length, 4);
  assert.ok(yards.every((i) => i.loose && i.weedy && !i.surface));
});

test('nothing else is built along the line of a rough stone wall, which has its own body', () => {
  const file = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
  const rough = file.filter((l) => l.model === 'street').flatMap((l) => l.items.filter((i) => i.kind === 'stones' && i.grain).map((wall) => ({ street: l, wall })));
  assert.ok(rough.length > 0);
  rough.forEach(({ street, wall }) => {
    const twins = street.items.filter((i) => i !== wall && i.path && JSON.stringify(i.path) === JSON.stringify(wall.path));
    const near = street.items.filter((i) => ['limewall', 'rendered', 'blockwork'].includes(i.kind) && i.path.every((p) => wall.path.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3e-6)));
    assert.deepEqual([...twins, ...near], []);
  });
});
