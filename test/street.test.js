import { deckedRoads } from '../src/city/bridges.js';
import { MATERIALS } from '../src/city/materials.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEANING, LIGHT_BEYOND, LIGHT_BEYOND_LARGE, LIGHT_FADE, LIGHT_SLACK, beyondOf, boxOf, drawOrder, landmarkShapes, lodKeeper, lodOf, shadowOf, OPEN_ALMOND, keptClear, landmarkMesh, palmsOf, placeLandmarks, treesOf, shrubsOf, yardsOf, goneTable, reachOf, streetBlocks, tooFar, SWAP, swapped, streetSwap, floorRank } from '../src/city/landmarks.js';
import { LAWN_ROLE, SURFACE, WIRE, heightOf, streetscape, unburied, yardBlades, MEADOW } from '../src/city/street.js';
import { compile, expand } from './glsl.js';
import { eyeOf, viewMatrix } from '../src/city/camera.js';
import * as SHADERS from '../src/city/shaders.js';
import { sow, shapeOf } from '../src/city/sward.js';
import { barrels, capping, conditioner, cracks, standingAt, front as wallFront, BALUSTER, DETAIL_ROLE, LEAF_CARD, backOpenings, isLeafCard, isStone, litter, placesOf, shrub, stem, tiles, DETAIL, LOOSE, STREWN, leanly, backsOf, mortarPatch, washTub, lathe, gasBottle, windowIn, doorIn } from '../src/city/detail.js';
import { quad } from '../src/city/shapes.js';
import { trailer, boat } from '../src/city/beach-pieces.js';
import { ALLEY } from '../src/city/lane.js';
import { AFLOAT, PEOPLE_SINCE, readBeach } from '../src/city/beach.js';
import { plantPalms, standing } from '../src/city/palms.js';
import { cardsLast, blocksOf, shareCorners, weaver } from '../src/city/cull.js';
import { SPRIG_LAYERS, changedPatches, lotPatches, sprigs, takenCells } from '../src/city/trees.js';
import { BUILDING_VERTEX, LANDMARK_FRAGMENT, LEAFY_FRAGMENT, LEAFY_VERTEX } from '../src/city/shaders.js';
import { listedSpecies, speciesOf } from '../src/city/grove.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));
const numbers = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); };
const city = json('city.json');
const placed = placeLandmarks(json('landmarks.json'), city);
const streets = placed.filter((l) => l.model === 'street');
// An item of a street as it stands over the city, with every path it lists.
const over = (s, item) => {
  const moved = (path) => path.map(([a, b, ...rest]) => [s.x + a, s.z + b, ...rest]);
  return { ...item, path: moved(item.path), ...(item.way && { way: moved(item.way) }), ...(item.walls && { walls: item.walls.map(moved) }) };
};
const items = (kind) => streets.flatMap((s) => s.items.filter((i) => i.kind === kind).map((i) => over(s, i)));
const of = (id, kind) => {
  const { x, z, items: own } = streets.find((s) => s.id === id);
  return own.filter((i) => i.kind === kind).map((i) => ({ ...i, path: i.path.map(([a, b]) => [x + a, z + b]) }));
};
const corners = (points) => Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 10));
// Shaping takes most of this file's time, so each item of the streets is shaped once, in the street's own frame as the page
// shapes it, and kept as the card gets it.
const kept = new Map();
const shaped = (item) => {
  if (!kept.has(item)) {
    const { floor, body } = streetscape({ items: [item] });
    kept.set(item, { floor: new Float32Array(floor), body: new Float32Array(body) });
  }
  return kept.get(item);
};
// The corners of an item where its street stands, as numbers of the city.
const stood = (s, points) => {
  const out = Array.from(points);
  for (let i = 0; i < out.length; i += 10) {
    out[i] += s.x;
    out[i + 2] += s.z;
  }
  return out;
};
const pairs = (...kinds) => streets.flatMap((s) => s.items.filter((i) => kinds.includes(i.kind)).map((item) => [s, item]));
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

// A ramp draws nothing by itself: it lowers what the street has laid.
test('a street item of a kind nobody draws or reads is a typo', () => {
  const drawn = (kind) => pairs(kind).map(([, item]) => shaped(item)).some(({ body, floor }) => body.length + floor.length > 0);
  const kinds = new Set(streets.flatMap((s) => s.items.map((i) => i.kind)));
  kinds.forEach((kind) => assert.ok(['yard', 'clearing', 'coconut', 'almonds', 'bowers', 'hedge', 'slim', 'ramp'].includes(kind) || drawn(kind), kind));
});

test('the ground of a street lies flat just over the terrain, and every surface is one the shader draws', () => {
  streets.forEach((s) => s.items.forEach((item) => {
    const { floor, body } = shaped(item);
    corners(floor).forEach((c) => assert.ok(c[1] > 0 && c[1] < 0.3 && c[4] === 1, s.id));
    [...corners(floor), ...corners(body)].forEach((c) => assert.ok(c[9] === 0 || c[9] === WIRE[3] || c[9] === LAWN_ROLE || Object.values(SURFACE).includes(Math.floor(c[9])) || Object.values(DETAIL_ROLE).includes(c[9]) || c[9] === DETAIL_ROLE.tile + 0.25 || (c[9] >= DETAIL_ROLE.eaved && c[9] < 16) || (c[9] >= DETAIL_ROLE.rained && c[9] < DETAIL_ROLE.rained + 0.25) || Object.values(STREWN).some((set) => c[9] >= set && c[9] <= set + 1) || (c[9] >= LEAF_CARD && c[9] < LEAF_CARD + SPRIG_LAYERS) || Math.floor(c[9]) === LOOSE, `${s.id} ${c[9]}`));
  }));
  assert.ok(Object.values(SURFACE).every((n) => n > 8.5), 'past the lawn of the landmark shader');
});

test('no wall of the buildings reaches into the paved street', () => {
  const low = pairs('shed', 'gable', 'panel', 'lean', 'hut', 'tables').flatMap(([s, item]) => corners(stood(s, shaped(item).body)).filter((c) => c[1] < 2.5));
  items('paving').forEach(({ path, width }) => {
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

// The ground a building takes, seen from above: a shed's outline, or the front of a row of houses and its depth, to either
// side of it.
const footprints = (sheds, rows) => [...sheds, ...rows.filter((r) => r.path.length === 2).map(({ path: [a, b], deep = 6 }) => {
  const [u, v] = [(a[1] - b[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]), (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1])];
  return [[a[0] + u * deep, a[1] + v * deep], [b[0] + u * deep, b[1] + v * deep], [b[0] - u * deep, b[1] - v * deep], [a[0] - u * deep, a[1] - v * deep]];
})];

// A block of flats and a porch roof stand on the line of their front, so their ground is that line carried back or out.
const carried = (list, by) => list.map((i) => {
  const [[x, z], [u, v]] = i.path;
  const long = Math.hypot(u - x, v - z);
  const [dx, dz] = [((v - z) / long) * by(i), (-(u - x) / long) * by(i)];
  return [[x, z], [u, v], [u + dx, v + dz], [x + dx, z + dz]];
});

// The ground a roof covers: its ridge path, half the span to either side.
const roofed = ({ path: [a, b], half }) => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [x, z] = [(-(b[1] - a[1]) / long) * half, ((b[0] - a[0]) / long) * half];
  return [[a[0] + x, a[1] + z], [b[0] + x, b[1] + z], [b[0] - x, b[1] - z], [a[0] - x, a[1] - z]];
};

test('the estimated blocks give way to the modeled sheds, from 2021 on, and nothing else does', () => {
  const rows = numbers('buildings.bin');
  const spots = Array.from({ length: rows.length / 8 }, (_, i) => [(rows[i * 8] / 65535) * city.width, (rows[i * 8 + 1] / 65535) * city.depth]);
  const yards = yardsOf(placed);
  assert.ok(yards.length > 0);
  yards.forEach(({ from }) => assert.ok(from > 2000 && from <= 2026));
  const sheds = items('shed').map((s) => s.path);
  const built = [...['tinshed', 'skillion'].flatMap(items).map((s) => s.path),
    ...carried(items('tenement'), (i) => -i.deep), ...carried(items('awning'), (i) => i.out), ...items('gable').map(roofed)];
  const years = goneYears(rows, city, yards);
  const gone = spots.filter((_, i) => years[i]);
  assert.ok(gone.length >= 4);
  const taken = [...footprints(sheds, [...items('villa'), ...items('flats')]), ...built];
  gone.forEach((p) => assert.ok(taken.some((ring) => inside(p, ring) || distance(p, [...ring, ring[0]]) < 6), `${p}`));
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

test('a wire casts no shadow, which would come out as dashes', () => {
  const { body } = streetscape({ items: [{ kind: 'poles', path: [[0, 0], [20, 0]] }] });
  const marks = Array.from({ length: body.length / 10 }, (_, i) => [body[i * 10], body[i * 10 + 9]]);
  assert.ok(marks.filter(([x]) => Math.abs(x - 10) < 0.1).every(([, mark]) => mark === WIRE[3]), 'mid span there is only wire');
  assert.ok(marks.some(([, mark]) => mark === 0), 'the poles still cast');
  // The mark that the shader drops while casting, and no other use of the last channel falls inside it.
  const [, low, high] = LANDMARK_FRAGMENT.match(/if \(thrown > 0\.0\) \{[\s\S]*?if \(dye\.a > ([\d.]+) && dye\.a < ([\d.]+)\) discard;/);
  assert.ok(WIRE[3] > Number(low) && WIRE[3] < Number(high));
});

test('the open almonds stand taller than the tropical kind and show their old leaves', () => {
  assert.ok(OPEN_ALMOND > -9, 'still an almond to the shader');
  assert.ok(Array.from({ length: 20 }, (_, i) => listedSpecies(i, 20, OPEN_ALMOND, 2026)).includes(speciesOf('openAlmond')));
  assert.ok(LEAFY_VERTEX.includes(`if (coded && place.w >= ${OPEN_ALMOND - 0.5}) tall *= 1.55;`));
  assert.doesNotMatch(LEAFY_FRAGMENT, /bare/, 'yellow and red leaves stay on the open ones too');
});

const boardHut = (look) => streetscape({ items: [{ kind: 'hut', path: [[0, 0], [7.2, 0]], deep: 3.8, tall: 2.6, color: [0.22, 0.16, 0.11], look }] }).body;
// Whether anything has a corner between the two heights, along that span, from just behind the front to that depth.
const stands = (mesh, [from, to], [low, high], depth) => corners(mesh).some(([x, y, z]) => x > from && x < to && y > low && y < high && z > 0.15 && z < depth);

test('the three huts across from the school are each their own and weigh no more than three and a half boxes of boards', () => {
  const made = ['porch', 'whitewash', 'red'].map(boardHut);
  assert.equal(new Set(made.map((mesh) => mesh.length)).size, 3);
  assert.ok(made.reduce((sum, mesh) => sum + mesh.length, 0) <= 3.5 * boardHut('plank').length);
});

test('the dark hut has its porch open and the red one a deck the sea shows through', () => {
  assert.ok(!stands(boardHut('porch'), [0.5, 2.4], [1.2, 1.9], 1.2), 'the wall stands back from the porch');
  assert.ok(stands(boardHut('plank'), [0.5, 2.4], [1.2, 1.9], 4), 'a closed box has something there');
  assert.ok(!stands(boardHut('red'), [0.5, 1.7], [1.2, 1.9], 3.8), 'nothing closes the open end');
});

// Through the gaps between boards the one would flicker over the other.
test('the lining of the porch and the back of the side wall never lie in one plane', () => {
  const sheets = triangles(boardHut('porch')).filter((t) => t.every(([x]) => Math.abs(x - t[0][0]) < 1e-6) && Math.max(...t.map((c) => c[1])) - Math.min(...t.map((c) => c[1])) > 2);
  const planes = (red) => [...new Set(sheets.filter(([c]) => Math.abs(c[6] - red) < 1e-6).map(([c]) => c[0].toFixed(3)))];
  const [black, brown] = [0.07, 0.3].map(planes);
  assert.ok(black.length > 0 && brown.length > 0);
  for (const x of black) for (const other of brown) assert.ok(Math.abs(x - other) > 0.005, `${x} and ${other}`);
});

// From the sand behind, the eye went in over the back wall and found the dark side of the front one.
test('a board hut is closed up to its sheets, and no wall shows a black back inside', () => {
  for (const look of ['porch', 'whitewash', 'red']) {
    const faces = triangles(boardHut(look));
    const flat = faces.filter((t) => t.every(([, , z]) => Math.abs(z - t[0][2]) < 1e-6));
    const closed = flat.filter((t) => Math.abs(t[0][2] - 3.8) < 0.1 && Math.max(...t.map((c) => c[1])) > 2.9);
    assert.ok(closed.length > 0, `${look} is open over its back wall`);
    const tall = flat.filter((t) => Math.max(...t.map((c) => c[1])) - Math.min(...t.map((c) => c[1])) > 1);
    // The door is a blue with as little red as the black, so the green tells them apart.
    const planes = (red, green) => [...new Set(tall.filter(([c]) => Math.abs(c[6] - red) < 1e-6 && Math.abs(c[7] - green) < 1e-6).map(([c]) => c[2]))];
    const [black, brown] = [planes(0.07, 0.07), planes(0.3, 0.21)];
    // z grows into the hut, so the lining of a front wall comes just after its black sheet.
    for (const z of black.filter((v) => v < 3)) assert.ok(brown.some((other) => other - z > 0.015 && other - z < 0.07), `${look}: bare black sheet at ${z}`);
    for (const z of black) for (const other of brown) assert.ok(Math.abs(z - other) > 0.005, `${look}: ${z} and ${other}`);
  }
});

test('no post of a lining ends in the plane of a side wall, and no board lies on a black sheet', () => {
  const walls = { porch: [0.22, 0.16, 0.11], whitewash: [0.86, 0.85, 0.8], red: [0.27, 0.07, 0.08] };
  for (const [look, wall] of Object.entries(walls)) {
    const upright = triangles(boardHut(look)).filter((t) => t.every(([x]) => Math.abs(x - t[0][0]) < 1e-6) && Math.max(...t.map((c) => c[1])) - Math.min(...t.map((c) => c[1])) > 2);
    // Every tint of a paint keeps the proportions of its red, green and blue.
    const painted = ([r, g, b]) => upright.filter(([c]) => Math.abs(c[6] * g - c[7] * r) < 1e-6 && Math.abs(c[7] * b - c[8] * g) < 1e-6)
      .map((t) => ({ x: t[0][0], from: Math.min(...t.map((c) => c[2])), to: Math.max(...t.map((c) => c[2])) }));
    const fight = (one, other, apart) => Math.abs(one.x - other.x) < apart && Math.min(one.to, other.to) - Math.max(one.from, other.from) > 0.02;
    const [sides, posts, boards, sheets] = [wall, [0.45, 0.31, 0.18], [0.3, 0.21, 0.13], [0.07, 0.07, 0.07]].map(painted);
    assert.ok(sides.length > 0 && posts.length > 0 && boards.length > 0, look);
    for (const post of posts) assert.ok(!sides.some((side) => fight(post, side, 0.0025)), `${look}: post at ${post.x}`);
    for (const sheet of sheets) assert.ok(!boards.some((board) => fight(sheet, board, 0.004)), `${look}: sheet at ${sheet.x}`);
  }
});

test('no hole in the sand where two frayed pieces meet before the whitewashed hut', () => {
  const list = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
  const placed = placeLandmarks(list, JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/city.json', import.meta.url))));
  const floor = ['tabatingaSulNorteRua', 'tabatingaSulMeioRua'].flatMap((id) => {
    const street = placed[list.findIndex((entry) => entry.id === id)];
    const { floor: mesh } = streetscape(street);
    return Array.from({ length: mesh.length / 30 }, (_, i) => [0, 1, 2].map((k) => [mesh[i * 30 + k * 10] + street.x, mesh[i * 30 + k * 10 + 2] + street.z]));
  });
  // The front of the hut, from its end by the red one, and the way out to the street.
  const huts = placed[list.findIndex((entry) => entry.id === 'tabatingaSulMeio')];
  const [a, b] = huts.items.filter((item) => item.kind === 'hut')[1].path.map(([x, z]) => [x + huts.x, z + huts.z]);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [u, v] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const covered = ([x, z]) => floor.some((t) => {
    const turns = t.map((p, i) => { const q = t[(i + 1) % 3]; return (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]); });
    return turns.every((c) => c >= -1e-6) || turns.every((c) => c <= 1e-6);
  });
  const holes = [];
  for (let s = 0; s <= 3; s += 0.1) for (let out = -1; out <= 2.5; out += 0.1) {
    if (!covered([a[0] + u * s + v * out, a[1] + v * s - u * out])) holes.push([s.toFixed(1), out.toFixed(1)]);
  }
  assert.deepEqual(holes, []);
});

test('the boards under the kiosk rail end inside it, not flush with its underside', () => {
  const { body } = streetscape({ items: [{ kind: 'hut', path: [[0, 0], [6, 0]], deep: 4, tall: 3, color: [0.3, 0.2, 0.1], look: 'kiosk' }] });
  const flush = Array.from({ length: body.length / 30 }, (_, i) => [0, 10, 20].map((k) => body.slice(i * 30 + k, i * 30 + k + 10)))
    .filter((t) => t.every((c) => Math.abs(c[1] - 0.98) < 1e-4) && Math.abs(t[0][4]) > 0.9);
  // Only the rail's own underside lies there.
  assert.equal(new Set(flush.map((t) => `${t[0].slice(6, 9)}`)).size, 1);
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
    const built = s.items.some((i) => i.kind === 'shed' || i.kind === 'villaShell' || i.kind === 'villa' || i.kind === 'yard');
    assert.equal(swapped(s), built, s.id);
    // The rows by the creek give way sooner: drawn from the overview of Tabatinga they are over the budget of draws.
    const early = /^tabatingaPonteBlocks[AB]$/.test(s.id);
    assert.equal(s.near === undefined, built && !early, s.id);
    if (!built || early) assert.ok(s.near >= 100 && s.near < 700, s.id);
  });
});

test('each swapped street hides the blocks under its own sheds, so it never leaves them to another', () => {
  modeled.forEach((s) => {
    const sheds = of(s.id, 'shed').map((i) => i.path);
    const built = [...['tinshed', 'skillion'].flatMap((kind) => of(s.id, kind)).map((i) => i.path),
      ...carried(of(s.id, 'tenement'), (i) => -i.deep), ...carried(of(s.id, 'awning'), (i) => i.out), ...of(s.id, 'gable').map(roofed)];
    const own = new Set(hidden([s]));
    own.forEach((i) => assert.ok([...footprints(sheds, [...of(s.id, 'villa'), ...of(s.id, 'flats')]), ...built].some((ring) => inside(spots[i], ring) || distance(spots[i], [...ring, ring[0]]) < 6), `${s.id} hides ${spots[i]}`));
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
  // As painted, narrower under a deck that has no room for the map's width.
  const rows = deckedRoads(numbers('roads.bin'), city);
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
// The roads by the squares of 20 m they come near, since a street of detailed pieces asks about millions of places.
const CELL = 20;
const near = new Map();
roads.forEach((r) => {
  const [columns, rows] = [0, 1].map((k) => [Math.floor((Math.min(r.a[k], r.b[k]) - r.half - 2) / CELL), Math.floor((Math.max(r.a[k], r.b[k]) + r.half + 2) / CELL)]);
  for (let i = columns[0]; i <= columns[1]; i++) for (let j = rows[0]; j <= rows[1]; j++) {
    const key = `${i} ${j}`;
    if (!near.has(key)) near.set(key, []);
    near.get(key).push(r);
  }
});
// Where a street's frames show a road narrower than the map has it, its paving says so, and there the paving is the carriageway.
const narrows = streets.flatMap((s) => s.items.filter((i) => i.narrow).map((i) => [s, i]));
const halfFor = (r) => {
  const mid = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
  const own = narrows.find(([s, i]) => i.path.slice(1).some((b, k) => away([mid[0] - s.x, mid[1] - s.z], i.path[k], b) < 1));
  return own ? own[1].width / 2 : r.half;
};
// Where a track was laid over a road of the map there is no asphalt left: what grows along its edge is on earth.
const tracked = (r) => {
  const mid = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
  return streets.some((s) => s.items.some((i) => i.kind === 'track' && i.path.slice(1).some((b, k) => away([mid[0] - s.x, mid[1] - s.z], i.path[k], b) < 1)));
};
const onto = ([x, , z], margin) => near.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`)?.find((r) => away([x, z], r.a, r.b) < halfFor(r) + margin);
const BUILDINGS = ['flats', 'shed', 'panel', 'lean', 'hut', 'tables', 'villa', 'villaShell'];

test('no building of any street stands on a road of the map or on its sidewalk', () => {
  streets.forEach((s) => s.items.filter((i) => BUILDINGS.includes(i.kind)).forEach((item) => {
    low(stood(s, shaped(item).body), 2.5).forEach((p) => assert.ok(!onto(p, 1.6), `${s.id} ${item.kind} ${(p[0] - s.x).toFixed(1)},${(p[2] - s.z).toFixed(1)}`));
  }));
});

test('no furniture of any street stands on the asphalt, and no sidewalk of its own covers it', () => {
  streets.forEach((s) => s.items.forEach((item) => {
    // What earth lays in the body is loose stones of a few centimeters, part of the ground it paves (lane.test.js).
    // Fallen leaves lie flat wherever they fall. A paving laid on a road of the map is the carriageway itself, laid again, and so is ground marked as such, which
    // fills the odd shape where two pavings meet.
    if (BUILDINGS.includes(item.kind) || item.kind === 'gable' || item.kind === 'earth' || item.kind === 'paving' || item.carriageway || item.kind === 'leaves' || item.kind === 'brim' || item.kind === 'setts' || item.kind === 'mound') return;
    const [body, floor] = [shaped(item).body, shaped(item).floor].map((points) => stood(s, points));
    // A wall may not take any of the carriageway; a curb or a parked thing may lap its edge.
    low(body, 2.5).forEach((p) => assert.ok(!onto(p, item.kind === 'rendered' ? 0 : -0.4), `${s.id} ${item.kind} ${(p[0] - s.x).toFixed(1)},${(p[2] - s.z).toFixed(1)}`));
    const raised = triangles(floor).filter((t) => t[0][1] > 0.15);
    raised.forEach((t) => {
      const ring = t.map((c) => [c[0], c[2]]);
      const middle = [0, 1].map((k) => (ring[0][k] + ring[1][k] + ring[2][k]) / 3);
      assert.ok(!onto([middle[0], 0, middle[1]], -0.4), `${s.id} sidewalk ${item.kind} ${(middle[0] - s.x).toFixed(1)},${(middle[1] - s.z).toFixed(1)}`);
    });
  }));
});

test('no tree, palm or pole of any street stands on the asphalt of a road of the map', () => {
  const planted = ['almonds', 'bowers', 'coconut', 'slim', 'palms', 'poles', 'mast', 'yardpole'];
  const on = streets.flatMap((s) => s.items.filter((i) => planted.includes(i.kind)).flatMap((i) => i.path
    .filter(([a, b]) => onto([s.x + a, 0, s.z + b], 0)).map(([a, b]) => `${s.id} ${i.kind} ${a.toFixed(1)},${b.toFixed(1)} at ${(s.x + a).toFixed(1)},${(s.z + b).toFixed(1)}`)));
  assert.deepEqual(on, []);
});

test('the trees of the seafront south and of Rua Raimundo Muniz are born with their street, as no source shows them before; those of the ramp are not', () => {
  const south = streets.filter((s) => /^tabatinga(Sul|Muniz)/.test(s.id));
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
    const points = [...shaped(item).floor, ...shaped(item).body];
    assert.equal(points.length % 30, 0, `${s.id} ${item.kind}`);
    const listed = [...item.path, ...(item.way ?? [])];
    const xs = listed.map(([x]) => x);
    const zs = listed.map(([, z]) => z);
    // Poles carry a lamp arm and the roofs and canopies jut out; nothing reaches farther than that.
    const margin = 10;
    corners(points).forEach((c) => {
      assert.ok(c[0] > Math.min(...xs) - margin && c[0] < Math.max(...xs) + margin && c[2] > Math.min(...zs) - margin && c[2] < Math.max(...zs) + margin, `${s.id} ${item.kind} ${c[0]} ${c[2]}`);
      assert.ok(Math.abs(Math.hypot(c[3], c[4], c[5]) - 1) < 1e-3 || Math.hypot(c[3], c[4], c[5]) === 0 || c[9] >= LEAF_CARD, `${s.id} ${item.kind} normal`);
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
  assert.match(scene, /monument: \{ \.\.\.one, \.\.\.parts, place: one, rank: floorRank\(placed\.indexOf\(one\)\), swaps: swapped\(one\), reach,/);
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
    gl, mesh, scatter, blocksOf, streetBlocks, goneTable, streetSwap, placed, city, buildings: rows, onDemand: { built: () => true }, landed: { has: () => true }, landing: { has: () => true },
    boxMesh: () => null, richMesh: () => null, pinned: false, warming: false, programs: {}, use: () => () => {}, sees: () => true, heightAt: () => 0, within: { rich: 1000 }, surveyed: true, shown: () => true,
  };
  const made = run(`${part('const city3d = blocksOf(', 'await breathe(0.22)')}
    return {
      sorted: city3d.sorted,
      frame: (eye, clearance) => { ${part('const streets =', 'const peak =')} },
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
    gl, scatter, standing, programs: {}, use: () => () => {}, sees: () => true, eye: [0, 0, 0], clearance: 0, within: { palms: 100 }, PALM_FAR: 1000, HANDOVER: 5,
    planted: gl.createBuffer(), palm: shape(), nearPalm: shape(), shore: { blocks: [block], radius: 10 },
    things: [{ blocks: [block], radius: 10, where: gl.createBuffer(), makes: [{ ...shape(), from: 0, within: 100 }] }], AFLOAT, PEOPLE_SINCE,
  };
  [['const line = (cast) => {', 'const pile = (cast) => {', 'line', 2], ['const visit = (cast, moving = false) => {', 'const line = (cast) => {', 'visit', 1]].forEach(([from, to, name, passes]) => {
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
  const given = { gl, texture, takenCells, lotPatches, changedPatches, keptClear, city, placed, buildings: [], roads: [], streams: [] };
  // The pause for a frame between the two is left out: the slice runs as one here.
  const clearLots = run(`${part('const held = takenCells(', 'gl.activeTexture(gl.TEXTURE10)').replace('await breathe(0.09);', '')}return clearLots;`, given);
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

test('the stain under the eaves follows how high each wall goes', () => {
  const [, expression] = /float under = (.*?);\n/.exec(MATERIALS);
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const under = new Function('top', 'h', 'smoothstep', 'noise', 'vec2', 't', `return ${expression};`);
  [0, 0.5, 1].forEach((grain) => [2, 4, 6.5].forEach((top) => {
    const at = (h) => under(top, h, smoothstep, () => grain, () => null, 3);
    assert.ok(at(top - 0.15) > 0.5, `under the eaves of a wall of ${top} m`);
    assert.equal(at(top - 2.5), 0, `well below the eaves of a wall of ${top} m`);
  }));
  assert.equal(under(0, 1, smoothstep, () => 0.5, () => null, 3), 0, 'no eaves, no stain');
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

test('a bush in flower shows its color over green, and only a tall one has a stem', () => {
  const body = (tall) => corners(streetscape({ items: [{ kind: 'bloom', path: [[0, 0]], tall, wide: 1, color: [0.9, 0.1, 0.2] }] }).body);
  const flowers = body(1.4).filter((c) => c[6] === 0.9 && c[7] === 0.1);
  assert.ok(flowers.length > 100 && flowers.length < body(1.4).length);
  assert.ok(flowers.every((c) => c[1] > 0.5));
  assert.ok(body(1.4).every((c) => c[1] > -0.01));
  assert.ok(body(4).some((c) => c[1] < 0));
});

test('the river stones cover the foot of a wall, each in its own shade', () => {
  const body = corners(streetscape({ items: [{ kind: 'stones', path: [[0, 0], [7.2, 0]], high: 1.04, color: [0.5, 0.4, 0.3] }] }).body);
  assert.ok(body.every((c) => c[2] <= 0.001 && c[2] > -0.07 && c[1] >= 0 && c[1] <= 1.1 && c[0] >= -0.02 && c[0] <= 7.4));
  assert.ok(body.some((c) => c[1] > 0.9) && body.some((c) => c[0] > 7));
  assert.ok(new Set(body.map((c) => c[6])).size > 20);
});

test('every mesh of a street is handed over in pieces of no more corners than can be told apart', () => {
  streets.forEach((s) => Object.values(landmarkShapes(s)).flat().forEach(({ points, order }) => assert.ok(points.length / 10 <= 65536 && order.length % 3 === 0, s.id)));
});

test('foliage is many small leaves, loose by itself, even and low when trimmed, with flowers only above', () => {
  const body = (more) => corners(streetscape({ items: [{ kind: 'foliage', path: [[0, 0], [12, 0]], wide: 1, tall: 1, leaves: 80, size: 0.15, ...more }] }).body);
  const tops = (b) => Array.from({ length: 12 }, (_, i) => Math.max(0, ...b.filter((c) => Math.floor(c[0]) === i).map((c) => c[1])));
  const [loose, cut] = [body({}), body({ trimmed: true, flower: [0.9, 0.1, 0.1] })];
  const spread = (values) => Math.max(...values) - Math.min(...values);
  assert.ok(spread(tops(loose)) > 0.25 && spread(tops(cut)) < 0.12, `${spread(tops(loose))} ${spread(tops(cut))}`);
  assert.ok(new Set(loose.map((c) => c[7])).size > 100, 'shades');
  const red = cut.filter((c) => c[6] === 0.9);
  assert.ok(red.length > 30 && red.length < cut.length * 0.25 && red.every((c) => c[1] > 0.5));
  assert.ok(loose.every((c) => c[6] !== 0.9 && Math.abs(c[2]) < 0.8));
});

test('a tree of a bower leans to the heading written with its place', () => {
  const lot = { model: 'street', x: 10, z: 20, from: 2021, items: [{ kind: 'bowers', path: [[1, 2, 49], [3, 4, 229]], dated: true }] };
  assert.deepEqual(treesOf([lot]).map(([x, z, , heading]) => [x, z, heading]), [[11, 22, LEANING - 49], [13, 24, LEANING - 229]]);
  assert.ok(treesOf([lot]).every((t) => t.born === 2021));
});

const detail = (item) => corners(streetscape({ items: [item] }).body);
const front = [[0, 0], [30, 0]];
const extent = (body, k) => [Math.min(...body.map((c) => c[k])), Math.max(...body.map((c) => c[k]))];

test('the detailed row has turned balusters, openings that go back into the wall, and tiles laid one by one', () => {
  const part = (name) => detail({ kind: 'villa', path: front, count: 5, part: name });
  // A front that runs east has its houses to the south, at positive z.
  const balusters = part('balcony').filter((c) => c[1] > 2.95 && c[1] < 3.6 && c[2] < -1.0 && c[2] > -1.25);
  const radii = new Set(balusters.filter((c) => c[0] > 0.6 && c[0] < 0.9).map((c) => Math.round(Math.hypot(c[0] - 0.75, c[2] + 1.12) * 1000)));
  assert.ok(BALUSTER.length > 6 && radii.size >= 4, `profile ${[...radii]}`);
  const walls = part('walls');
  const glass = walls.filter((c) => c[9] === DETAIL_ROLE.glass);
  assert.ok(glass.length > 0 && glass.every((c) => c[2] > 0.1), 'the glass stands back from the face');
  const behind = walls.filter((c) => c[9] === DETAIL_ROLE.plaster && Math.abs(c[2]) < 1e-6);
  assert.ok(triangles(behind.flat()).every((t) => {
    const [x, y] = [0, 1].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
    return !(x > 2.9 && x < 4.3 && y > 1.0 && y < 2.0);
  }), 'no wall across the window');
  const tiles = part('roof').filter((c) => c[9] === DETAIL_ROLE.tile);
  assert.ok(new Set(tiles.map((c) => c[6].toFixed(3))).size > 200, 'each tile its own tone');
  assert.ok(new Set(tiles.filter((c) => c[2] < -0.5).map((c) => c[1].toFixed(2))).size > 10, 'an uneven eave');
});

test('the houses of the row differ from one another, and none is a single color', () => {
  const { houses } = items('villa').find((row) => row.houses);
  const walls = detail({ kind: 'villa', path: front, count: 5, part: 'walls', houses });
  const colors = (i) => new Set(walls.filter((c) => c[0] > i * 6 + 0.5 && c[0] < i * 6 + 5.5).map((c) => c.slice(6, 9).map((v) => v.toFixed(2)).join()));
  assert.ok([0, 1, 2, 3, 4].every((i) => colors(i).size > 4));
  assert.ok(new Set([0, 1, 2, 3, 4].map((i) => [...colors(i)].sort().join(' '))).size > 3);
});

test('the pickets come to a point and stand a little unlike one another', () => {
  const body = detail({ kind: 'palings', path: [[0, 0], [6, 0]] });
  const tips = body.filter((c) => c[1] > 1.12 && c[1] < 1.19);
  assert.ok(new Set(tips.map((c) => c[1].toFixed(4))).size > 20);
});

test('a shrub is cutout cards of leaves at many turns, on stems, with its flowers only above', () => {
  const body = detail({ kind: 'shrubs', path: [[0, 0]], wide: 1, tall: 1.2, cards: 80, leaf: 0.2, color: [0.2, 0.3, 0.1], flower: [0.9, 0.1, 0.1] });
  const cards = body.filter((c) => c[9] >= LEAF_CARD);
  assert.ok(cards.length >= 80 * 6 && cards.every((c) => c[3] >= 0 && c[3] <= 1 && c[4] >= 0 && c[4] <= 1 && c[5] === 0), 'the normal is the place in the drawing');
  assert.ok(cards.filter((c) => c[6] === 0.9).every((c) => c[1] > 0.4) && cards.some((c) => c[6] === 0.9));
  assert.ok(body.some((c) => c[9] === DETAIL_ROLE.bark && c[1] < 0), 'stems from the ground');
  assert.ok(new Set(cards.map((c) => `${c[0].toFixed(2)},${c[2].toFixed(2)}`)).size > 200);
});

test('the leaves of a shrub gather on its shoots, not anywhere in its box', () => {
  const mesh = corners(shrub([0, 0], { wide: 3, tall: 2, cards: 200, leaf: 0.2, seed: 4 }));
  const cards = mesh.filter((c) => c[9] >= LEAF_CARD), stems = mesh.filter((c) => c[9] < LEAF_CARD && c[1] > 0.1);
  const off = Array.from({ length: cards.length / 6 }, (_, i) => {
    const middle = [0, 2].map((k) => cards.slice(i * 6, i * 6 + 6).reduce((sum, c) => sum + c[k], 0) / 6);
    return Math.min(...stems.map((s) => Math.hypot(middle[0] - s[0], middle[1] - s[2])));
  }).sort((a, b) => a - b);
  assert.ok(off[off.length >> 1] < 0.22 && off[Math.floor(off.length * 0.9)] < 0.55, `${off[off.length >> 1]}`);
});

test('the washing hangs in folds, not as flat boards', () => {
  const cloth = detail({ kind: 'clutter', path: [[0, 0]], seed: 5 }).filter((c) => c[9] === DETAIL_ROLE.plaster);
  assert.ok(cloth.length > 0 && new Set(cloth.map((c) => `${c[3].toFixed(2)},${c[5].toFixed(2)}`)).size > 20);
});

test('a corrugated sheet turns its normal across each wave, and its rust shows unless the mode is light', () => {
  const [from, to] = ['float u = fract(t / 0.26)', 'return mix(sheet, grime'].map((mark) => SHADERS.LANDMARK_FRAGMENT.indexOf(mark));
  assert.ok(from > 0 && to > from);
  const { run } = compile('', []);
  const at = (plain, t, h) => run(expand(SHADERS.LANDMARK_FRAGMENT.slice(from, to), plain), {
    t, h, fine: 0.001, n: [0, 0, 1], base: [0.5, 0.5, 0.5], p: [0, h, 0], q: [t, h], pixel: 0.001, noise: () => 0.5, hash: () => 0.9,
  }, ['n', 'sheet']);
  assert.ok(at(true, 0.01, 0.6).n[0] * at(true, 0.14, 0.6).n[0] < 0 && at(false, 0.01, 0.6).n[0] !== 0, 'the normal turns with the wave');
  // Right under a nail, where its rust weeps: red over blue only where it is painted.
  const under = (plain) => at(plain, 0.282 * 0.26, 1.05).sheet;
  assert.ok(under(false)[0] > under(false)[2] * 1.3, `${under(false)}`);
  assert.ok(Math.abs(under(true)[0] - under(true)[2]) < 1e-9, 'none in the light modes');
});

test('the walls across from the row are courses, copings and louvers, not single panels', () => {
  const along = [[0, 0], [8, 0]];
  const block = detail({ kind: 'blockwork', path: along, high: 2.4, color: [0.9, 0.9, 0.9] });
  assert.ok(new Set(block.filter((c) => c[9] === DETAIL_ROLE.concrete).map((c) => c[6].toFixed(4))).size > 100, 'each block its own');
  assert.ok(block.some((c) => c[9] === DETAIL_ROLE.tile && c[1] > 2.4), 'coped with tiles');
  const gable = detail({ kind: 'blockwork', path: along, high: 2.4, rise: 2, color: [0.9, 0.9, 0.9] });
  const highest = (from, to) => Math.max(...gable.filter((c) => c[0] >= from && c[0] <= to).map((c) => c[1]));
  assert.ok(highest(0, 1) < 2.9 && highest(7, 8) > 4.2, 'a gable climbs from one end to the other, under its tiles');
  const fence = detail({ kind: 'louvers', path: along });
  const slats = fence.filter((c) => c[9] === DETAIL_ROLE.timber && c[1] < 0.14);
  assert.ok(new Set(slats.map((c) => c[0].toFixed(2))).size > 100 && extent(fence, 1)[1] < 1.7, 'low, with upright slats');
  const gate = detail({ kind: 'boards', path: [[0, 0], [2.6, 0]], color: [0.5, 0.2, 0.1] });
  assert.ok(gate.some((c) => c[9] === DETAIL_ROLE.tile) && extent(gate, 1)[1] > 2.7);
  const wall = detail({ kind: 'rendered', path: along, high: 3, color: [0.9, 0.8, 0.6] });
  assert.ok(new Set(wall.filter((c) => c[9] === DETAIL_ROLE.plaster && c[1] > 2.9).map((c) => c[1].toFixed(4))).size > 8, 'an uneven top');
});

test('the pole carries its crossarms, insulators and transformer, and the cables sag, thick and thin', () => {
  const pole = detail({ kind: 'pylon', path: [[0, 0]] });
  assert.ok(pole.filter((c) => c[9] === DETAIL_ROLE.glass).length > 500 && extent(pole, 1)[1] > 9.4);
  assert.ok(detail({ kind: 'pylon', path: [[0, 0]], transformer: false }).length < pole.length);
  const wires = detail({ kind: 'cables', path: [[0, 0], [20, 0]], lines: [[0, 8, 1, 8, 0.01, 0.4], [0, 6, 1, 6, 0.03, 0.2]] });
  const middle = wires.filter((c) => Math.abs(c[0] - 10) < 0.8);
  assert.ok(Math.min(...middle.map((c) => c[1]).filter((y) => y > 7)) < 7.7);
  const thick = (y) => { const own = wires.filter((c) => c[0] < 0.1 && Math.abs(c[1] - y) < 0.1); return Math.max(...own.map((c) => c[2])) - Math.min(...own.map((c) => c[2])); };
  assert.ok(thick(6) > 2 * thick(8));
});

test('the row seen from afar is its shell, drawn inside the detailed walls, and it swaps by distance', () => {
  const [shell, walls] = [detail({ kind: 'villaShell', path: front, count: 5 }), detail({ kind: 'villa', path: front, count: 5, part: 'walls' })];
  assert.ok(extent(shell, 2)[0] > -0.6 && extent(shell, 2)[1] < 7 && extent(shell, 1)[1] < 7);
  assert.ok(shell.length < walls.length / 10);
  assert.ok(swapped({ model: 'street', items: [{ kind: 'villaShell' }] }));
});

test('the landmark shader cuts the leaves out of their cards, in their shadows too', () => {
  const [, before] = /\n {2}if \(dye\.a > 21\.5\) \{([\s\S]*?)if \(thrown > 0\.0\) \{ color = vec4\(0\.0\)/.exec(LANDMARK_FRAGMENT);
  assert.match(before, /if \(drawn\.a < 0\.45\) discard;/);
});

test('a pole of timber leans as its path says, and the wires follow it from pole to pole', () => {
  const top = (body) => body.filter((c) => c[1] > 9.55).reduce((s, c, _, all) => s + c[0] / all.length, 0);
  const plumb = detail({ kind: 'pylon', path: [[0, 0]], wood: true, transformer: false });
  const leaning = detail({ kind: 'pylon', path: [[0, 0, 0.5, 0]], wood: true, transformer: false });
  assert.ok(Math.abs(top(leaning) - top(plumb) - 0.5) < 0.05);
  assert.ok(new Set(plumb.filter((c) => c[9] === DETAIL_ROLE.timber).map((c) => c[6].toFixed(3))).size > 20, 'weathered stave by stave');
  const wires = detail({ kind: 'wiring', path: [[0, 0, 1, 0], [20, 0]] });
  assert.ok(Math.min(...wires.map((c) => c[0])) > 0.4, 'they start where the leaning pole is');
  const low = wires.filter((c) => Math.abs(c[0] - 10) < 1.2 && c[1] < 7);
  assert.ok(new Set(low.map((c) => c[1].toFixed(1))).size > 5, 'many cables, each with its own sag');
  const across = triangles(wires.flat()).map((t) => Math.min(...[[0, 1], [1, 2], [2, 0]].map(([i, j]) => Math.hypot(t[i][0] - t[j][0], t[i][1] - t[j][1], t[i][2] - t[j][2]))));
  assert.ok(new Set(across.map((d) => d.toFixed(3))).size > 6, 'and its own thickness');
});

test('only meshes with leaf cards pay for a shader that discards, and every piece casts its own shadow', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /LANDMARK_FRAGMENT\.replace\('if \(drawn\.a < 0\.45\) discard;', ''\)/);
  assert.ok(LANDMARK_FRAGMENT.includes('if (drawn.a < 0.45) discard;'), 'the text the solid program takes out');
  assert.deepEqual([21.9, 22, 23].map((role) => isLeafCard([0, 0, 0, 0, 0, 0, 0, 0, 0, role], 0)), [false, true, true]);
  // What casts is what is drawn: no piece is left out of the sun maps by its row.
  assert.ok(!scene.includes('place.shade') && streets.every((s) => !('shade' in s)));
});

test('a row is its data: openings, colors, heights, balcony, roof and wear all change what is built', () => {
  const build = (part, more = {}) => detail({ kind: 'villa', path: [[0, 0], [6, 0]], count: 1, part, ...more }).flat();
  const differs = (part, more) => assert.notDeepEqual(build(part, more), build(part), `${part} ${JSON.stringify(more)}`);
  differs('walls', { style: { openings: [{ s: 1, wide: 1, low: 1, high: 2 }] } });
  differs('walls', { style: { end: [] } });
  ['tone', 'frame', 'door'].forEach((key) => differs('walls', { style: { [key]: [0.8, 0.3, 0.2] } }));
  differs('walls', { style: { shutters: [0.2, 0.3, 0.4] } });
  differs('walls', { tall: 6.4 });
  differs('walls', { houses: [{ wear: 0 }] });
  differs('balcony', { style: { balcony: { floor: 3.2 } } });
  differs('balcony', { style: { balcony: { out: 0.9 } } });
  differs('balcony', { houses: [{ balcony: { rail: 0.95 } }] });
  differs('roof', { style: { roof: { color: [0.6, 0.25, 0.15] } } });
  differs('roof', { style: { roof: { rise: 1.8 } } });
  differs('fittings', { style: { unit: true } });
  differs('fittings', { style: { pot: true } });
  differs('yard', { style: { planting: [] } });
  assert.equal(build('balcony', { style: { balcony: false } }).length, 0);
  assert.ok(build('roof', { style: { balcony: false } }).length < build('roof').length, 'no roof over a balcony that is not there');
  // The house says more than its row, and the row more than the common style, field by field inside the balcony and roof too.
  const top = (more) => Math.max(...detail({ kind: 'villa', path: [[0, 0], [6, 0]], count: 1, part: 'balcony', ...more }).map((c) => c[1]));
  assert.ok(Math.abs(top({ style: { balcony: { floor: 3.4 } }, houses: [{ balcony: { rail: 0.9 } }] }) - 5.52) < 1e-9);
  const wear = (value) => detail({ kind: 'villa', path: [[0, 0], [6, 0]], count: 1, part: 'walls', style: { wear: value } });
  assert.equal(wear(0).length, wear(1).length, 'no stain is a shape of its own');
  assert.notDeepEqual(wear(0), wear(1), 'a worn wall has a darker plinth');
});

const triangleCount = (item) => detail(item).length / 3;

test('past a few dozen meters balusters, tiles and leaves are drawn lighter and grass not at all, about the same place', () => {
  const extent3 = (body) => [0, 1, 2].flatMap((k) => extent(body, k));
  const cases = [
    { kind: 'villa', path: front, count: 5, part: 'balcony' }, { kind: 'villa', path: front, count: 5, part: 'roof' }, { kind: 'villa', path: front, count: 5, part: 'yard' },
    { kind: 'palings', path: front }, { kind: 'shrubs', path: [[0, 0]], wide: 2, tall: 2, cards: 100, leaf: 0.3 }, { kind: 'crowns', path: [[0, 0]], cards: 100 },
  ];
  cases.forEach((item) => {
    const [fine, light] = [detail(item), detail({ ...item, light: true })];
    assert.ok(light.length > 0 && light.length < fine.length * 0.65, `${item.kind} ${item.part} ${light.length / fine.length}`);
    // It stands in for the fine one, so it reaches about as far each way.
    extent3(light).forEach((v, i) => assert.ok(Math.abs(v - extent3(fine)[i]) < 0.7, `${item.kind} ${item.part} side ${i}`));
  });
  assert.ok(triangleCount({ kind: 'villa', path: front, count: 5, part: 'roof', light: true }) < 500);
  assert.equal(detail({ kind: 'grass', path: front, light: true }).length, 0);
  const muniz = streets.find((s) => s.id === 'tabatingaMunizPilotoBalcony');
  const { body, far } = landmarkMesh(muniz);
  assert.ok(far.length < body.length / 10);
  assert.ok(!('far' in landmarkMesh(streets.find((s) => s.items.every((i) => i.kind === 'ground')))));
});

test('the lighter shapes are taken from past the ground the pieces cover, and the close pieces are drawn last, nearest first', () => {
  assert.equal(LIGHT_BEYOND, 25);
  const box = boxOf({ x: 100, z: 50, items: [{ path: [[-10, 0], [10, 5]] }] });
  assert.deepEqual(box, [90, 110, 50, 55]);
  assert.equal(lodOf(box, [100, 0, 52], 1.7), 'body');
  const at_ = (away, was, beyond) => lodOf(box, [110 + 8 + away, 0, 52], 1.7, was, beyond);
  assert.deepEqual([at_(LIGHT_BEYOND - 1), at_(LIGHT_BEYOND + 1)], ['body', 'far']);
  assert.deepEqual([at_(LIGHT_BEYOND + 1, 'body'), at_(LIGHT_BEYOND - 1, 'far')], ['body', 'far'], 'it does not flip back and forth at the limit');
  assert.deepEqual([at_(LIGHT_BEYOND + LIGHT_SLACK + 1, 'body'), at_(LIGHT_BEYOND - LIGHT_SLACK - 1, 'far')], ['far', 'body']);
  assert.equal(at_(LIGHT_BEYOND_LARGE - 5, undefined, LIGHT_BEYOND_LARGE), 'body');
  assert.equal(lodOf(box, [100, 0, 52], 8 + LIGHT_BEYOND + 1), 'far', 'from above too');
  assert.equal(beyondOf({ items: [{ kind: 'wall' }, { kind: 'boat' }] }), LIGHT_BEYOND_LARGE);
  assert.equal(beyondOf({ items: [{ kind: 'wall' }] }), LIGHT_BEYOND);
  const at = (name, x, leafy = false) => ({ name, box: [x, x + 1, 0, 1], leafy });
  const order = drawOrder([{ name: 'church' }, at('leaves', 1, true), at('far', 40), at('close', 2), { name: 'pier' }], [0, 0, 0]).map((one) => one.name);
  assert.deepEqual(order, ['church', 'pier', 'close', 'far', 'leaves']);
  const street = (name, x) => ({ model: 'street', x: 0, z: 0, turn: 0, from: 0, to: 9999, lies: 0, reach: 10, place: {}, box: [x, x + 1, 0, 1], body: [{ array: name, count: 3, cards: 0 }] });
  const painted = honored([[0, 0, 0]], false, 0, "honor('body', 0);", { monuments: [street('far', 40), street('close', 2)] })[0];
  assert.deepEqual(painted.map((d) => d.array), ['close', 'far']);
  assert.match(scene, /box: parts\.far && boxOf\(one\),/);
});

test('the soot and lichen of clay fade with distance and stay no wider than a tile', () => {
  assert.match(LANDMARK_FRAGMENT, /0\.55 \* mid \* smoothstep\(0\.52, 0\.8, noise\(p\.xz \* 6\.0 \+ p\.y\)\) \* noise\(p\.xz \* 29\.0\)/);
  assert.match(LANDMARK_FRAGMENT, /0\.3 \* smoothstep\(0\.62, 0\.86, noise\(p\.xz \* 24\.0 \+ p\.y \* 7\.0\)\) [^;]*\* mid\);/);
});

test('no close piece drops out near the eye: the row goes with its shell at the swap, the rest where a picket is under a pixel', () => {
  streets.filter((s) => s.id.startsWith('tabatingaMunizPiloto')).forEach((s) => {
    if (s.items.some((i) => i.kind === 'villa' || i.kind === 'villaShell')) assert.ok(swapped(s) && s.near === undefined, s.id);
    else assert.ok(s.near >= SWAP.near, s.id);
  });
});

test('the kinds the road tests set apart are kinds a street can draw', () => {
  const path = [[0, 0], [12, 0], [12, 8]];
  BUILDINGS.forEach((kind) => assert.ok(items(kind).length > 0 || streetscape({ items: [{ kind, path, deep: 3, tall: 3, roof: [1, 1, 1], color: [1, 1, 1] }] }).body.length > 0, kind));
});

test('no leaf, blade of grass or stem reaches over the asphalt of a road of the map', () => {
  const green = ['creeper', 'meadow', 'thicket', 'palms', 'grass', 'shrubs', 'crowns', 'foliage', 'bloom', 'areca', 'verge', 'foot', 'lot'];
  const over = streets.flatMap((s) => s.items.filter((i) => green.includes(i.kind)).flatMap((item) => {
    const at = { ...item, path: item.path.map(([a, b]) => [s.x + a, s.z + b]) };
    const close = roads.filter((r) => at.path.some((p) => away(p, r.a, r.b) < 60) && !tracked(r)).map((r) => ({ ...r, half: halfFor(r) }));
    // Only a corner inside a road's box can be over its asphalt: measuring every corner took a minute.
    const by = ({ a, b, half }, x, z) => x > Math.min(a[0], b[0]) - half && x < Math.max(a[0], b[0]) + half && z > Math.min(a[1], b[1]) - half && z < Math.max(a[1], b[1]) + half;
    const deep = corners(stood(s, shaped(item).body)).filter((c) => c[1] < 2.5)
      .reduce((worst, c) => close.reduce((w, r) => (by(r, c[0], c[2]) ? Math.max(w, r.half - away([c[0], c[2]], r.a, r.b)) : w), worst), 0);
    return deep > 0.02 ? [`${s.id} ${item.kind} ${deep.toFixed(2)}`] : [];
  }));
  assert.deepEqual(over, []);
});

test('each tile is a rounded strip with its lower end lifted, not a flat sheet', () => {
  // A roof that falls straight to the front: how far each corner stands over that plane.
  const roof = detail({ kind: 'villa', path: front, count: 5, part: 'roof' }).filter((c) => c[9] === DETAIL_ROLE.tile);
  const lifts = roof.filter((c) => c[2] > -2.9 && c[2] < 0.4 && c[1] > 5.55).map((c) => c[1] - (5.6 + ((0.55 - c[2]) / 3.55) * 1.4));
  assert.ok(new Set(lifts.map((v) => v.toFixed(2))).size > 6 && Math.max(...lifts) - Math.min(...lifts) > 0.08, `${Math.min(...lifts)} ${Math.max(...lifts)}`);
  const normals = new Set(roof.map((c) => `${c[3].toFixed(2)},${c[4].toFixed(2)}`));
  assert.ok(normals.size > 12, 'the light falls differently across each tile');
});

test('plaster, wood, clay, concrete and paving turn their normals, and whitewashed blocks stand at different depths', () => {
  ['trowelled', 'relief', 'paved'].forEach((name) => {
    const [, body] = new RegExp(`\\n(?:vec3|float) ${name}\\([^\\n]*\\{\\n([\\s\\S]*?)\\n\\}`).exec(LANDMARK_FRAGMENT);
    assert.match(body, /n = normalize\(n [-+] /, name);
  });
  const detailedBody = /vec3 detailed\([\s\S]*?\n\}/.exec(LANDMARK_FRAGMENT)[0];
  assert.match(detailedBody, /return paved\(/);
  assert.match(detailedBody, /float grain = relief\(/);
  assert.match(/float relief\([\s\S]*?\n\}/.exec(LANDMARK_FRAGMENT)[0], /return trowelled\(/);
  const blocks = detail({ kind: 'blockwork', path: [[0, 0], [8, 0]], high: 2.4, color: [0.9, 0.9, 0.9] }).filter((c) => c[9] === DETAIL_ROLE.concrete && Math.abs(c[2]) > 0.088 && Math.abs(c[2]) < 0.115);
  assert.ok(new Set(blocks.map((c) => c[2].toFixed(4))).size > 40);
});

test('every wire of a span hangs below the straight line between its ends', () => {
  const wires = detail({ kind: 'wiring', path: [[0, 0], [24, 0]] });
  const each = wires.length / 17;
  Array.from({ length: 17 }, (_, i) => wires.slice(i * each, (i + 1) * each)).forEach((wire, i) => {
    const height = (x) => { const near = wire.filter((c) => Math.abs(c[0] - x) < 0.5); return near.reduce((sum, c) => sum + c[1], 0) / near.length; };
    assert.ok((height(0) + height(24)) / 2 - height(12) > 0.15, `wire ${i}`);
  });
});

// The pass that draws the landmarks, run over a card that notes what each draw was given.
const honored = (eyes, leafy = false, cast = 0, then = `honor('body', ${cast});`, more = {}) => {
  let [draws, program, band, clock] = [[], null, null, 0];
  const one = { model: 'street', x: 0, z: 0, turn: 0, from: 0, to: 9999, lies: 0, reach: 10, leafy, box: [-15, 15, -1, 1], place: {}, body: [{ array: 'fine', count: 9, cards: leafy ? 3 : 0 }, { array: 'fine2', count: 3, cards: 0 }], far: [{ array: 'light', count: 6, cards: leafy ? 3 : 0 }], caster: cast ? [{ array: 'masses', count: 3, cards: 0 }] : undefined, ...more.one };
  const gl = { colorMask: (...v) => more.mask?.colorMask(...v), enable: () => {}, disable: () => {}, stencilMask: () => {}, stencilFunc: () => {}, stencilOp: () => {}, uniform4f: (_, ...v) => { band = v; }, uniform3f: () => {}, uniform1f: () => {}, bindVertexArray: (array) => draws.push({ array, program, band }), drawElements: (_, count, type, offset) => Object.assign(draws.at(-1), { count, offset }) };
  const code = `${part('// The bands of a mesh that stays', "// The walls lay their depth first")}${then}`;
  const lodAt = lodKeeper();
  // Each frame a tenth of a second after the one before.
  return eyes.map((eye) => {
    draws = [];
    program = null;
    run(code, {
      shadowOf, gl, eye, casting: Boolean(cast), clearance: 1.7, monuments: [one], drawOrder, lodAt, performance: { now: () => (clock += 100) }, moment: { year: 2026 }, tooFar: () => false, sees: () => true, heightAt: () => 0, modeled: new Set(), arrived: () => 1, landed: { has: () => true },
      use: (p) => { program = p; return (name) => name; }, programs: { solid: 'solid', landmark: 'caster', cutout: 'cutout', stony: 'stony', stonyCutout: 'stonyCutout', floor: 'floor', floorCutout: 'floorCutout' }, PAVED: 1, GATES: 1, POOLS: 1, MONUMENTS: 1, UNDERLAID: 128, stencil: true, ...more,
    });
    return draws;
  });
};

test('before the ground the walls lay their depth alone: no color, nothing that discards, and only on surveyed ground', () => {
  const laid = (surveyed, eyes = [[200, 0, 0]]) => {
    const masks = [];
    const gl = { colorMask: (red) => masks.push(red) };
    const draws = honored(eyes, true, 0, `${part('// The walls lay their depth first', 'const clearing')}layWalls();`, { surveyed, mask: gl }).at(-1);
    return [draws.map((d) => [d.array, d.program, d.count]), masks.slice(-2)];
  };
  assert.deepEqual(laid(true), [[['light', 'solid', 3]], [false, true]]);
  assert.deepEqual(laid(true, [[0, 0, 0], [200, 0, 0]])[0], [], 'a change of shape discards, so it waits for its turn');
  assert.deepEqual(laid(false), [[], []]);
});

test('walls and floors are both laid for depth under the stencil mark that holds the rivers off them', () => {
  const calls = [];
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z_]+$/.test(name) ? name : (...args) => calls.push(`${name} ${args}`)) });
  run(`${part('// The walls lay their depth first', 'const clearing')}layWalls();`, { surveyed: true, stencil: true, gl, UNDERLAID: 128, honor: (name) => calls.push(`lay ${name}`) });
  assert.deepEqual(calls.filter((c) => /^(lay |enable|disable|stencil)/.test(c)), [
    'enable STENCIL_TEST', 'stencilMask 128', 'stencilFunc ALWAYS,128,128', 'stencilOp KEEP,KEEP,REPLACE',
    'lay body', 'lay floor', 'disable STENCIL_TEST', 'stencilMask 255',
  ]);
});

test('the ground of a sown street is laid for depth as well, its loose patches with it, so that each spot is shaded once', () => {
  const floor = [{ array: 'paving', count: 9, cards: 3 }];
  const laid = (sown, coming = 1) => honored([[0, 0, 0]], false, 0, `${part('// The walls lay their depth first', 'const clearing')}layWalls();`, { surveyed: true, arrived: () => coming, one: { floor, sown, body: [] } }).at(-1).map((d) => [d.array, d.program, d.count]);
  assert.deepEqual(laid(true), [['paving', 'floor', 6], ['paving', 'floorCutout', 3]], 'a street floor has programs of its own');
  assert.deepEqual(laid(false), [], 'other floors are drawn once, as they were');
  // Painted, a street still coming in drops some of its spots, which nothing may have been kept off.
  assert.deepEqual(laid(true, 0.5), [], 'a floor still fading in is not laid for depth');
  assert.match(scene, /gl\.depthFunc\(gl\.LEQUAL\);\s*if \(surveyed\) honor\('floor', 0\);\s*gl\.depthFunc\(gl\.LESS\);/);
});

test('the walls are painted at the very depth they laid, which a strict test would reject', () => {
  let test_ = 'LESS';
  const painted = [];
  run(part('// What laid its depth first', "lap('landmarks');"), {
    gl: { LESS: 'LESS', LEQUAL: 'LEQUAL', depthFunc: (value) => { test_ = value; } }, surveyed: true, honor: (name) => painted.push([name, test_]),
  });
  assert.deepEqual(painted, [['body', 'LEQUAL'], ['rocks', 'LEQUAL']]);
  assert.equal(test_, 'LESS');
});

test('a street changes shape over time, never by where its pixels are, and then draws one shape only', () => {
  const [close, away] = [[0, 0, 0], [200, 0, 0]];
  const frames = honored([close, away, away, away, away, away]);
  const names = frames.map((draws) => draws.map((d) => d.array));
  assert.deepEqual(names[0], ['fine', 'fine2'], 'seen for the first time, at once');
  assert.deepEqual([names[1], names[2]], [['fine', 'fine2', 'light'], ['fine', 'fine2', 'light']], 'both while it changes');
  const [gives, takes] = [frames[2][0].band, frames[2][2].band];
  assert.deepEqual([gives[2], gives[3]], [takes[0], takes[1]], 'one keeps the pixels the other drops');
  assert.ok(gives[3] - gives[2] > 1e6 && frames[2].every((d) => d.program === 'cutout'));
  assert.ok(Math.round(LIGHT_FADE * 10) + 2 <= frames.length);
  assert.deepEqual([names.at(-1), frames.at(-1)[0].program], [['light'], 'solid']);
  assert.ok(frames.at(-1)[0].band[1] < 0 && frames.at(-1)[0].band[2] > 1e7);
  // Offsets are in bytes, two to an index.
  const runs = (draws) => draws.map((d) => [d.array, d.program, d.count, d.offset]);
  assert.deepEqual(runs(honored([away], true)[0]), [['light', 'solid', 3, 0], ['light', 'cutout', 3, 6]]);
  assert.deepEqual(runs(honored([close, away], true)[1]), [['fine', 'cutout', 9, 0], ['fine2', 'cutout', 3, 0], ['light', 'cutout', 6, 0]], 'a change of shape discards everywhere');
  assert.deepEqual(honored([close], false, 1)[0].map((d) => d.array), ['masses'], 'the shadow is cast by the lighter shape');
  assert.match(LANDMARK_FRAGMENT, /if \(thrown <= 0\.0 && dithered\(distance\(spot, eye\)\)\) discard;/);
  assert.match(scene, /\.replace\('if \(thrown <= 0\.0 && dithered\(distance\(spot, eye\)\)\) discard;', ''\)/);
});

test('a street that has just arrived dissolves in by itself, with no second shape drawn against it', () => {
  const [draws] = honored([[0, 0, 0]], false, 0, "honor('body', 0);", { arrived: () => 0.5 });
  assert.deepEqual(draws.map((d) => [d.array, d.program]), [['fine', 'cutout'], ['fine2', 'cutout']]);
  assert.deepEqual(draws[0].band, [-0.5e7, 0.5e7, 1e8, 2e8]);
});

// The meshes the worker sends are handed to the card as they are: telling their corners apart again is the second of work it spares.
test('the page does not share again the corners the worker already shared', () => {
  const held = [];
  const gl = named({ createVertexArray: () => ({}), createBuffer: () => ({}), bufferData: (target, data) => { held.push(data); } });
  const mesh = { points: new Float32Array(30), order: new Uint16Array(6) };
  assert.equal(weaver(gl).woven(mesh, [3, 3, 4]).count, 6);
  assert.deepEqual(held, [mesh.points, mesh.order]);
  assert.equal(cardsLast(mesh, 10, () => false).points, mesh.points);
});

test('leaf cards go to the end of a mesh, every triangle whole and in its turn', () => {
  const points = new Float32Array(60);
  [3, 4, 5].forEach((corner) => { points[corner * 10 + 9] = 23; });
  const sorted = cardsLast({ points, order: Uint16Array.from([3, 4, 5, 0, 1, 2, 5, 4, 3, 2, 1, 0]) }, 10, (all, at) => all[at + 9] >= 22);
  assert.deepEqual([...sorted.order], [0, 1, 2, 2, 1, 0, 3, 4, 5, 5, 4, 3]);
  assert.equal(sorted.cards, 6);
});

test('a row of eight houses is cut into meshes that each hold their corners, whole or part by part', () => {
  const row = { x: 0, z: 0, model: 'street', items: [{ kind: 'villa', path: [[0, 0], [48, 0]], count: 8 }] };
  const { body } = landmarkMesh(row);
  const chunks = landmarkShapes(row).body;
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(({ points }) => points.length / 10 <= 65536));
  // Corners that differ by less than a tenth of a millimeter are one, as cull.js shares them.
  const corner = (points, i) => Array.from(points.subarray(i * 10, i * 10 + 10), (v) => Math.round(v * 1e4) || 0).join();
  const drawn = chunks.flatMap(({ points, order }) => Array.from(order, (i) => corner(points, i)));
  assert.deepEqual(drawn, Array.from({ length: body.length / 10 }, (_, i) => corner(body, i)), 'the same corners in the same order');
  const roof = { ...row, items: [{ ...row.items[0], path: [[0, 0], [96, 0]], count: 16, part: 'roof' }] };
  assert.ok(landmarkShapes(roof).body.length > 1);
  const whole = detail(row.items[0]).length;
  assert.equal(whole, ['walls', 'balcony', 'roof', 'fittings', 'yard'].reduce((n, name) => n + detail({ ...row.items[0], part: name }).length, 0));
});

test('the lamp and the pot of a house stand where its data says, or not at all', () => {
  const at = (style) => detail({ kind: 'villa', path: [[0, 0], [6, 0]], count: 1, part: 'fittings', style });
  const lamp = (body) => body.filter((c) => c[9] === DETAIL_ROLE.glass && c[1] > 1.4 && c[1] < 2.6 && c[2] > -0.2);
  assert.equal(lamp(at({ lamp: false })).length, 0);
  assert.ok(Math.abs(Math.min(...lamp(at({ lamp: { s: 3 } })).map((c) => c[0])) - 3.465) < 1e-6);
  const pot = (body) => body.filter((c) => c[9] === DETAIL_ROLE.tile);
  const middle = (body) => [0, 2].map((k) => (Math.min(...body.map((c) => c[k])) + Math.max(...body.map((c) => c[k]))) / 2);
  const moved = middle(pot(at({ pot: { s: 3.2, out: 0.8 } })));
  const usual = middle(pot(at({ pot: true })));
  assert.ok(Math.abs(moved[0] - usual[0] - 1.45) < 1e-6 && Math.abs(usual[1] - moved[1] - 0.5) < 1e-6, `${moved} ${usual}`);
  assert.equal(pot(at({ pot: false })).length, 0);
});

test('a boat on its trailer has no mooring line and no buoy, near or far', () => {
  ['motorboat', 'inflatable'].forEach((make) => {
    const { body, far } = streetscape({ items: [{ kind: 'boat', path: [[0, 0]], make }] });
    [body, far].forEach((mesh) => {
      assert.ok(mesh.length > 0);
      for (let i = 0; i < mesh.length; i += 10) {
        // The mooring line stays with the sea by a fraction on its role, and the buoy is its own orange.
        assert.equal(mesh[i + 9] % 1, 0);
        assert.ok(Math.hypot(mesh[i + 6] - 0.95, mesh[i + 7] - 0.42, mesh[i + 8] - 0.06) > 0.05, 'buoy orange');
      }
    });
  });
});

test('a boat on its trailer stands on wheels and carries its engine over the stern, near and far', () => {
  ['motorboat', 'inflatable'].forEach((make) => {
    const { body, far } = streetscape({ items: [{ kind: 'boat', path: [[0, 0]], make }] });
    [body, far].forEach((mesh) => {
      const all = corners(mesh);
      // The hull is lifted about a meter, so only the trailer reaches the ground.
      assert.ok(Math.min(...all.map((c) => c[1])) < 0.1, `${make} has no trailer`);
      // The dark gray of the cowl, which nothing else of a boat wears, stands high at the stern.
      assert.ok(all.some((c) => Math.hypot(c[6] - 0.2, c[7] - 0.215, c[8] - 0.23) < 0.005 && c[1] > 1.6), `${make} has no engine`);
    });
  });
});

test('near the eye the tractor is the detailed one, several times the far one', () => {
  const { body, far } = streetscape({ items: [{ kind: 'tractor', path: [[0, 0]] }] });
  assert.ok(body.length / 30 > 4000 && far.length < body.length / 3, `${body.length / 30} near, ${far.length / 30} far`);
});

test('a gate may have battens nailed in chevrons over its boards, sloping down from the middle to both posts', () => {
  const [plain_, chevron] = [false, true].map((on) => detail({ kind: 'boards', path: [[0, 0], [4, 0]], high: 2.4, color: [0.2, 0.1, 0.05], chevron: on }));
  assert.ok(chevron.length > plain_.length + 100);
  const battens = chevron.filter((c) => Math.abs(Math.abs(c[2]) - 0.042) < 1e-4);
  const low = (x) => Math.min(...battens.filter((c) => Math.abs(c[0] - x) < 0.2).map((c) => c[1]));
  const highest = (x) => Math.max(...battens.filter((c) => Math.abs(c[0] - x) < 0.2).map((c) => c[1]));
  assert.ok(highest(2) > highest(0.2) + 0.1 && highest(2) > highest(3.8) + 0.1 && low(0.2) < 0.2);
});

test('a plant is cut from one drawing of leaves among those asked for, and a crown in flower takes its color mostly on top', () => {
  const kinds = (item) => new Set(detail(item).filter((c) => c[9] >= LEAF_CARD).map((c) => c[9] - LEAF_CARD));
  const many = Array.from({ length: 12 }, (_, i) => [i * 3, 0]);
  assert.deepEqual([...kinds({ kind: 'shrubs', path: [[0, 0]], wide: 1, tall: 1, cards: 40, leaf: 0.2, kinds: [4] })], [6]);
  assert.deepEqual([...kinds({ kind: 'shrubs', path: many, wide: 1, tall: 1, cards: 10, leaf: 0.2, kinds: [3, 4, 5] })].sort(), [3, 6, 7]);
  const crown = detail({ kind: 'crowns', path: [[0, 0]], up: 6, round: 2, cards: 200, leaf: 0.6, flower: [0.9, 0.1, 0.5] }).filter((c) => c[9] === LEAF_CARD + 4);
  const green = detail({ kind: 'crowns', path: [[0, 0]], up: 6, round: 2, cards: 200, leaf: 0.6, flower: [0.9, 0.1, 0.5] }).filter((c) => c[9] === LEAF_CARD);
  const height = (cards) => cards.reduce((sum, c) => sum + c[1], 0) / cards.length;
  assert.ok(crown.length > 400 && height(crown) > height(green) + 0.3);
});

test('worn paving is stained corner by corner: sand at the edges and darker wheel tracks', () => {
  const { floor } = streetscape({ items: [{ kind: 'paving', path: [[0, 0], [20, 0]], width: 6.6, color: [0.6, 0.55, 0.5], surface: 'cobbles', y: 0.1 }] });
  const at = corners([...floor]);
  const mean = (lies) => { const some = at.filter((c) => lies(Math.abs(c[2]))); return some.reduce((sum, c) => sum + c[6], 0) / some.length; };
  assert.ok(mean((z) => z > 3) > mean((z) => z < 0.1) && mean((z) => z > 1 && z < 1.3) < 0.9 * mean((z) => z < 0.1));
  assert.ok(at.every((c) => c[1] === Math.fround(0.1) || c[1] === 0.1));
  // The stains only darken or lighten the stone, so what turns it warmer is the sand lying on it.
  const warmth = (lies) => { const some = at.filter((c) => lies(Math.abs(c[2]))); return some.reduce((sum, c) => sum + (c[6] - c[8]) / c[6], 0) / some.length; };
  assert.ok(warmth((z) => z > 3) > 1.1 * warmth((z) => z > 1 && z < 1.3));
});

test('the card holds one layer for each sprig drawn', () => {
  const pen = new Proxy({}, { get: () => () => {}, set: () => true });
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  try {
    assert.equal(sprigs(8).length, SPRIG_LAYERS);
    assert.match(scene, /texStorage3D\(gl\.TEXTURE_2D_ARRAY, 10, gl\.RGBA8, 512, 512, SPRIG_LAYERS\)/);
  } finally { globalThis.document = before; }
});

test('a street casts its shadow from its lighter shapes, and what has none casts from its own', () => {
  const [body, far, caster, floor] = [['near'], ['afar'], ['masses'], ['ground']];
  assert.equal(shadowOf({ body, far }, 'body'), far);
  assert.equal(shadowOf({ body, far, caster }, 'body'), caster);
  assert.equal(shadowOf({ body, far: false }, 'body'), body);
  assert.equal(shadowOf({ body, far, floor }, 'floor'), floor);
});

test('river stones belly out of their wall, and a pole may carry a lamp out over the street', () => {
  const stones = detail({ kind: 'stones', path: [[0, 0], [4, 0]], high: 1.2, color: [0.5, 0.45, 0.4] });
  assert.ok(stones.some((c) => c[2] < -0.025) && stones.every((c) => c[2] < 0.001 && c[2] > -0.07));
  const reach = (lamp) => Math.max(...detail({ kind: 'pylon', path: [[0, 0]], tall: 9, wood: true, transformer: false, lamp }).map((c) => Math.hypot(c[0], c[2])));
  assert.ok(reach(true) > 1.7 && reach(false) < 1);
});

test('every card of a crown sits on one of its boughs, and a picket fence may start at a masonry pier', () => {
  const crown = detail({ kind: 'crowns', path: [[0, 0]], up: 6, round: 3, cards: 150, leaf: 0.6 });
  const wood = crown.filter((c) => c[9] === DETAIL_ROLE.bark);
  const leaves = crown.filter((c) => c[9] >= LEAF_CARD);
  for (let i = 0; i < leaves.length; i += 6) {
    const at = [0, 1, 2].map((k) => (leaves[i][k] + leaves[i + 2][k]) / 2);
    assert.ok(wood.some((w) => Math.hypot(w[0] - at[0], w[1] - at[1], w[2] - at[2]) < 1.7), `a card at ${at} has no bough`);
  }
  const fence = (pier) => Math.min(...detail({ kind: 'palings', path: [[0, 0], [3, 0]], high: 1.2, pier }).map((c) => c[0]));
  assert.ok(fence(true) < -0.4 && fence(false) > -0.1);
});

test('every boat, tractor and hut fills the same room far off as near', () => {
  const pieces = [{ kind: 'tractor' }, { kind: 'boat', make: 'motorboat' }, { kind: 'boat', make: 'inflatable' },
    ...['white', 'plank', 'kiosk', 'porch', 'whitewash', 'red'].map((look) => ({ kind: 'hut', look, deep: 4, tall: 3, color: [0.3, 0.2, 0.1] }))];
  pieces.forEach((piece) => {
    const { body, far } = streetscape({ items: [{ ...piece, path: piece.kind === 'hut' ? [[0, 0], [4, 0]] : [[0, 0]] }] });
    const [near, afar] = [body, far].map((mesh) => [0, 1, 2].map((axis) => corners(mesh).reduce(([low, high], c) => [Math.min(low, c[axis]), Math.max(high, c[axis])], [Infinity, -Infinity])));
    const name = piece.make ?? piece.look ?? piece.kind;
    [0, 2].forEach((axis) => [0, 1].forEach((end) => assert.ok(Math.abs(near[axis][end] - afar[axis][end]) < 0.1, `${name} axis ${axis}: ${near[axis][end]} near, ${afar[axis][end]} far`)));
    // The far hut leaves out what stands thin above its roof.
    assert.ok(afar[1][1] < near[1][1] + 0.1 && afar[1][1] > near[1][1] - 0.8 && near[1][0] < 0.1 && afar[1][0] < 0.1, `${name}: ${near[1]} near, ${afar[1]} far`);
  });
});

test('the hull of a boat rests on the bunks of its trailer, near and far', () => {
  ['motorboat', 'inflatable'].forEach((make) => [false, true].forEach((light) => {
    const all = boat({ path: [[0, 0]], make, light });
    const under = trailer(light);
    const along = (mesh) => corners(mesh).filter(([x, , z]) => x >= -2.4 && x <= 0.9 && Math.abs(z) < 0.8);
    const keel = Math.min(...along(all.slice(0, all.length - under.length)).map((c) => c[1]));
    const bunks = Math.max(...along(under).filter((c) => Math.abs(c[2]) > 0.54 && Math.abs(c[2]) < 0.7).map((c) => c[1]));
    assert.ok(keel - bunks > -0.2 && keel - bunks < 0.15, `${make}: keel at ${keel}, bunks at ${bunks}`);
  }));
});

test('the channels under the tiles of a roof close it from below, darkest at the eave', () => {
  const F = { at: (s, out, up) => [s, up, out], bar: () => [] };
  // Nineteen tiles across four meters, a channel under each.
  const deck = corners(tiles(F, 0, 4, [0, 3], [2, 2], [0.7, 0.3, 0.2]).slice(0, 19 * 60));
  const spots = [...new Set(deck.map(([x]) => Math.round(x * 1000) / 1000))].sort((p, q) => p - q);
  assert.deepEqual([spots.length, spots[0], spots.at(-1)], [20, 0, 4]);
  assert.deepEqual([...new Set(deck.map(([, y]) => Math.round(y * 1000) / 1000))].sort(), [1.985, 2.985]);
  assert.ok(deck.every((c) => c[9] === DETAIL_ROLE.tile && c[6] < 0.5));
  assert.ok(Math.max(...deck.filter((c) => c[1] < 2.5).map((c) => c[6])) < Math.min(...deck.filter((c) => c[1] > 2.5).map((c) => c[6])));
});

test('no tree or shrub listed anywhere in Tabatinga stands on the asphalt of a road of the map', () => {
  const tabatinga = placed.filter((l) => /^tabatinga/.test(l.id));
  const on = [...treesOf(tabatinga), ...shrubsOf(tabatinga), ...palmsOf(tabatinga)]
    .filter(([x, z]) => onto([x, 0, z], 0)).map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`);
  assert.deepEqual(on, []);
});

test('a row with a step stands each house further back than the one before, up close and from afar', () => {
  const along = [[0, 0], [18, 0]];
  for (const kind of ['villa', 'villaShell']) {
    const [flush, stepped] = [0, 0.5].map((step) => detail({ kind, path: along, count: 3, step }));
    const depth = (body, from) => extent(body.filter((c) => c[0] > from && c[0] < from + 5.6), 2);
    for (const [house, from] of [[0, 0.2], [2, 12.2]]) {
      depth(stepped, from).forEach((z, end) => assert.ok(Math.abs(Math.abs(z - depth(flush, from)[end]) - 0.5 * house) < 0.01, `${kind} house ${house} ${z}`));
    }
  }
});

test('a gable wall carries a verge of tiles up its slope, and an old one is rendered, with no stain modeled', () => {
  const along = [[0, 0], [8, 0]];
  const wall = { kind: 'blockwork', path: along, high: 2.4, rise: 2, color: [0.9, 0.9, 0.9] };
  const slope = (x) => 2.4 + x / 4;
  const tiled = detail(wall).filter((c) => c[9] === DETAIL_ROLE.tile);
  assert.ok(tiled.every((c) => Math.abs(c[1] - slope(c[0])) < 0.3), 'the tiles climb with the wall');
  assert.ok(extent(tiled, 2)[1] - extent(tiled, 2)[0] > 2, 'and run back over the roof behind');
  const old = detail({ ...wall, worn: true });
  // The runs of damp are the shader's: each corner of the whitewash says how high the top is above it, and no darker
  // piece is laid over the face.
  const plaster = old.filter((c) => c[9] >= DETAIL_ROLE.eaved && c[9] < 16);
  assert.ok(plaster.every((c) => Math.abs((c[9] - DETAIL_ROLE.eaved) * 32 - slope(c[0])) < 1e-3 && c[6] > 0.65));
  const bare = plaster.filter((c) => c[6] < 0.85).length / 6;
  const blocks = (8 * 3.4) / 0.08;
  assert.ok(bare > blocks * 0.1 && bare < blocks * 0.7, `${bare} of ${blocks} blocks show`);
  assert.ok(detail(wall).every((c) => c[9] !== DETAIL_ROLE.plaster && (c[9] < DETAIL_ROLE.eaved || c[9] >= 16)), 'a sound wall has neither');
});

test('an old wall is a coat of render broken here and there onto blocks set back behind it, and open at its window', () => {
  const wall = { kind: 'blockwork', path: [[0, 0], [8, 0]], high: 2.4, color: [0.55, 0.54, 0.51], worn: true, rendering: true };
  const old = detail(wall);
  // The damp under its top turns the plaster role into the eaved one.
  const painted = (c) => c[9] === DETAIL_ROLE.plaster || (c[9] >= DETAIL_ROLE.eaved && c[9] < 16) || (c[9] >= DETAIL_ROLE.rained && c[9] < DETAIL_ROLE.rained + 0.25);
  // Along +x the face of a wall looks to -z.
  const proud = (c) => -c[2];
  const coat = old.filter(painted);
  assert.ok(new Set(coat.map((c) => proud(c).toFixed(3))).size > 8, 'it bulges a little');
  assert.ok(new Set(coat.map((c) => c[6].toFixed(2))).size > 6, 'mended in other cement');
  const blocks = old.filter((c) => c[9] === DETAIL_ROLE.concrete && proud(c) > 0.069 && proud(c) < 0.079);
  assert.ok(blocks.length > 100, 'blocks under the breaks');
  assert.ok(Math.max(...blocks.map(proud)) < Math.min(...coat.map(proud)), 'set back from the render');
  const open = detail({ ...wall, holes: [{ at: 3, wide: 1, low: 0.8, high: 1.7 }] });
  const across = (c) => c[0] > 3.05 && c[0] < 3.95 && c[1] > 0.85 && c[1] < 1.65;
  assert.ok(open.filter((c) => across(c) && painted(c)).length === 0, 'no render over the opening');
  assert.ok(open.some((c) => c[9] === DETAIL_ROLE.glass && proud(c) < 0), 'a dark room behind, deeper than the face');
});

test('the bricks left on a wall are laid one by one, in mortar', () => {
  const bricks = detail({ kind: 'tiers', path: [[0, 0], [2, 0]], low: 3, high: 3.32 }).filter((c) => c[9] === DETAIL_ROLE.tile);
  assert.ok(new Set(bricks.map((c) => c[6].toFixed(3))).size > 15, 'each its own color');
  assert.ok(extent(bricks, 1)[0] > 2.99 && extent(bricks, 1)[1] < 3.34);
});

test('a window of a shed is let into its wall, with glass behind the face', () => {
  const path = [[0, 0], [10, 0], [10, 8], [0, 8]];
  const shed = (ring) => detail({ kind: 'shed', path: ring, tall: 4.8, color: [0.6, 0.6, 0.6], roof: [0.2, 0.3, 0.4], details: [{ from: 0, at: 2, wide: 1.6, low: 1.6, high: 3.2, color: [0.3, 0.4, 0.4], surface: 'window' }] });
  [path, path.toReversed()].forEach((ring) => {
    const glass = shed(ring).filter((c) => c[9] === DETAIL_ROLE.glass);
    const z = ring[0][1];
    assert.ok(glass.length && glass.every((c) => Math.abs(c[2] - z) > 0.15 && c[2] > 0 && c[2] < 8), 'set in from the side it is on');
  });
});

test('a span of wires has as many strands as it is asked for', () => {
  const of = (strands) => detail({ kind: 'wiring', path: [[0, 0, 0, 0], [20, 0]], strands }).length;
  assert.ok(of(1) > 0 && of(3) === 3 * of(1) && of(5) === 5 * of(1) && of(undefined) > of(5));
});

test('the lanes under the plants are found again when detail reaches farther, not only when the camera moves', () => {
  const asked = [];
  const lanesAt = run(`${part("  let lanes = { key: '' };", '  const lots = lotPatches')}return lanesAt;`, {
    lanesNear: (roads, city, at, reach) => { asked.push(reach); return { ends: reach, halves: reach }; }, roads: [], city: {},
  });
  assert.equal(lanesAt(10, 10, 18).ends, 22);
  lanesAt(10, 10, 18);
  assert.equal(lanesAt(10, 10, 36).ends, 40);
  assert.deepEqual(asked, [22, 40]);
});

test('a fence the GPU never signals is given up after a second, and deleted', () => {
  let [now, status, deleted] = [5000, 'unsignaled', []];
  const gl = { UNSIGNALED: 'unsignaled', getSyncParameter: () => status, deleteSync: (fence) => deleted.push(fence) };
  const card = run(`${part('  let fence = null;', '  // While a frame is profiled')}return { ready, give: (f) => { fence = f; fencedAt = performance.now(); } };`, { gl, performance: { now: () => now } });
  card.give('one');
  now += 999;
  assert.equal(card.ready(), false);
  now += 1;
  assert.equal(card.ready(), true);
  assert.equal(card.ready(), true);
  assert.deepEqual(deleted, ['one']);
  card.give('two');
  status = 'signaled';
  assert.equal(card.ready(), true);
});

test('a stem near the eye is bark that splays at the foot, bends and thins over fallen leaves, and far off stays a plain rod', () => {
  const at = (light) => shrub([0, 0], { wide: 1, tall: 2, cards: 1, seed: 4, light });
  const of = (mesh, role) => Array.from({ length: mesh.length / 10 }, (_, i) => mesh.slice(i * 10, i * 10 + 10)).filter((c) => Math.abs(c[9] - role) < 0.01);
  const [near, far] = [at(false), at(true)];
  assert.ok(of(far, DETAIL_ROLE.bark).length === 0 && of(far, DETAIL_ROLE.timber).length === 2 * 4 * 6 && of(far, 0).length === 0);
  const wood = of(stem([[0, -0.1, 0, 0.022], [0.2, 0.9, 0.1, 0.015], [0.4, 1.6, 0.2, 0.006]], 9, { sides: 6 }).flat(), DETAIL_ROLE.bark);
  const rings = Array.from({ length: wood.length / 36 }, (_, k) => wood.slice(k * 36, k * 36 + 36));
  // The first and third corner of each face of a span lie on its lower ring.
  const middle = (ring) => [0, 1, 2].map((axis) => ring.filter((_, i) => i % 6 === 0).reduce((sum, c) => sum + c[axis], 0) / 6);
  const thick = (ring) => Math.hypot(...[0, 1, 2].map((axis) => ring[0][axis] - middle(ring)[axis]));
  assert.ok(thick(rings[0]) > 2 * thick(rings.at(-1)) && thick(rings[0]) > 0.04);
  const off = (ring) => { const [x, y, z] = middle(ring); return Math.hypot(x - 0.2 * (y + 0.1), z - 0.1 * (y + 0.1)); };
  assert.ok(rings.some((ring) => middle(ring)[1] > 0.2 && middle(ring)[1] < 1.5 && off(ring) > 0.015));
  const dead = of(near, 0);
  assert.ok(dead.length >= 9 * 6 && dead.every((c) => c[1] > 0 && c[1] < 0.06 && Math.hypot(c[0], c[2]) < 0.55));
});

test('no stem, fork or bough ends in the air with a sawn face: each runs out to a twig', () => {
  const ends = (mesh) => {
    const wood = Array.from({ length: mesh.length / 10 }, (_, i) => mesh.slice(i * 10, i * 10 + 10)).filter((c) => c[9] === DETAIL_ROLE.bark);
    // The corners of one end stand within its own girth of each other.
    return new Set(wood.filter((c) => c[8] <= 0.0016).map((c) => [0, 1, 2].map((k) => c[k].toFixed(1)).join())).size;
  };
  const path = [[0, -0.1, 0, 0.022], [0.2, 0.9, 0.1, 0.015], [0.4, 1.6, 0.2, 0.006]];
  assert.ok(ends(stem(path, 9)) >= 1);
  assert.ok(ends(stem(path, 9, { fork: true })) > ends(stem(path, 9)));
  const crown = streetscape({ items: [{ kind: 'crowns', path: [[0, 0]], up: 6, round: 3, cards: 10, leaf: 0.6 }] }).body;
  assert.ok(ends(crown) >= 4, `${ends(crown)} ends`);
});

test('the role a stem carries is painted as bark by the shader of the street, cracks and all', () => {
  const whole_ = expand(LANDMARK_FRAGMENT, false);
  const main = whole_.slice(whole_.indexOf('vec3 n = normalize(facing);'));
  const plain = main.indexOf('if (dye.a > 15.5)');
  // The branches by role, down to the end of the one that paints every other worked surface.
  const branches = main.slice(main.indexOf('\n  if (dye.a'), main.indexOf('\n  }\n', plain) + 4).replaceAll('return;', '');
  const paint = (role, noise3) => {
    const painted = [];
    // A patch of bark seen from above, so the slopes the shader takes from the screen are those of level ground.
    const slope = (along) => (v) => (Array.isArray(v) ? along : 0);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    compile(LANDMARK_FRAGMENT, [], {
      noise3: () => noise3, noise: () => 0.5, hash: () => 0, fwidth: () => 0.001, dFdx: slope([1, 0, 0]), dFdy: slope([0, 0, -1]), sign: Math.sign,
      mod: (a, b) => a - b * Math.floor(a / b), cross, detailed: () => [9, 9, 9], tileLip: () => [1, 0], shaded: (c) => c, hazed: (c) => c, lightOn: () => [1, 1, 1], sunAt: () => 1, vec4: (c) => painted.push(c),
    }).run(branches, { color: null, dye: [1, 0.5, 0.02, role], n: [0, 1, 0], sun: [0, 1, 0], spot: [0, 0, 0], ray: [0, 0, 0], local: [0, 1, 0] }, []);
    return painted[0];
  };
  const [cracked, whole] = [paint(DETAIL_ROLE.bark, 0.5), paint(DETAIL_ROLE.bark, 0.9)];
  assert.ok(whole[0] < 1 && whole[0] > whole[2] && cracked[0] < 0.8 * whole[0], `${cracked} in a crack, ${whole} beside it`);
  assert.ok(paint(DETAIL_ROLE.cobbles, 0.5)[0] > 1, 'cobbles are not bark');
});

test('the bark of a stem is told its angle round it, its height and its girth, and twigs with leaves stand out from it', () => {
  const corners = stem([[0, -0.1, 0, 0.03], [0, 1.5, 0, 0.01]], 3, { sides: 6, twigs: 3 });
  const all = Array.from({ length: corners.length / 10 }, (_, i) => corners.slice(i * 10, i * 10 + 10));
  const wood = all.filter((c) => c[9] === DETAIL_ROLE.bark);
  assert.ok(wood.every((c) => c[6] >= 0 && c[6] <= 2 * Math.PI + 1e-9 && c[7] >= 0 && c[7] < 2.2 && c[8] > 0 && c[8] <= 0.07));
  assert.ok(Math.max(...wood.map((c) => c[6])) > 6.2 && wood.some((c) => c[8] > 0.06) && wood.some((c) => c[8] < 0.002), 'twigs are thin');
  assert.equal(all.filter((c) => c[9] >= LEAF_CARD).length, 3 * 6);
});

test('a street not asked about while the tab was hidden takes its shape at once, with no change to run', () => {
  const lodAt = lodKeeper();
  const one = { box: [0, 10, 0, 10], place: { items: [] } };
  const near = [5, 1.7, 5];
  const far = [500, 1.7, 5];
  assert.deepEqual(lodAt(one, near, 1.7, 0), { shape: 'body', kept: 1 });
  assert.equal(lodAt(one, far, 1.7, 0.1).kept, 0);
  assert.deepEqual(lodAt(one, near, 1.7, 30), { shape: 'body', kept: 1 });
});

test('a hipped roof falls to all four sides past the walls, and a level wall top has no tiles', () => {
  const parts = detail({ kind: 'villa', path: [[0, 0], [8, 0]], count: 1, part: 'roof', tall: 5.5, deep: 6, style: { roof: { hip: true, rise: 1.6, color: [0.6, 0.3, 0.2] } } });
  const tile = parts.filter((c) => c[9] === DETAIL_ROLE.tile);
  const [xs, zs] = [tile.map((c) => c[0]), tile.map((c) => c[2])];
  assert.ok(Math.min(...xs) < -0.2 && Math.max(...xs) > 8.2 && Math.min(...zs) < -0.6 && Math.max(...zs) > 6.6);
  assert.ok(Math.max(...tile.map((c) => c[1])) > 7.0);
  const wall = { kind: 'rendered', path: [[0, 0], [4, 0]], high: 3, color: [0.9, 0.9, 0.9] };
  assert.ok(detail(wall).some((c) => c[9] === DETAIL_ROLE.tile));
  assert.ok(!detail({ ...wall, level: true }).some((c) => c[9] === DETAIL_ROLE.tile));
});

test('no estimated block of the map is left standing inside a house of Rua Victor Soares or of the unnamed street along the creek', () => {
  const file = readFileSync(new URL('../data/city/caraguatatuba/buildings.bin', import.meta.url));
  const table = new Uint16Array(file.buffer, file.byteOffset, file.length / 2);
  const gone = yardsOf(placed);
  const blocks = Array.from({ length: table.length / 8 }, (_, i) => ({ x: (table[i * 8] / 65535) * city.width, z: (table[i * 8 + 1] / 65535) * city.depth, r: Math.hypot(table[i * 8 + 2], table[i * 8 + 3]) / 200 }))
    .filter((b) => !gone.some((y) => Math.hypot(b.x - y.x, b.z - y.z) < y.r));
  const left = placed.filter((s) => /^tabatinga(Soares|Ponte)/.test(s.id)).flatMap((s) => s.items.filter((i) => i.kind === 'villa' && i.part === 'walls').flatMap(({ path: [a, b], deep = 6 }) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // The front and the back of the house: a block whose middle is inside, or close enough to reach into it, is in the way.
    const back = [a, b].map(([x, z]) => [x - uz * deep, z + ux * deep]);
    const ring = [a, b, back[1], back[0]].map(([x, z]) => [s.x + x, s.z + z]);
    return blocks.filter((k) => {
      const p = [k.x, k.z];
      return inside(p, ring) || distance(p, [...ring, ring[0]]) < Math.min(k.r * 0.7, 5);
    }).map((k) => `${s.id} ${k.x.toFixed(0)},${k.z.toFixed(0)}`);
  }));
  assert.deepEqual(left, []);
});

test('a clump of areca palms has canes of unequal height leaning out from one foot, with fronds down to the ground', () => {
  const all = corners(DETAIL.areca({ path: [[0, 0]], tall: 7 }));
  const reach = (from, to) => Math.max(...all.filter((c) => c[1] >= from && c[1] < to).map((c) => Math.hypot(c[0], c[2])));
  assert.ok(Math.max(...all.map((c) => c[1])) > 5.5 && Math.min(...all.map((c) => c[1])) < 0.3);
  assert.ok(reach(4, 9) > 1.5 && reach(0, 1) > 0.8 && reach(0, 9) < 4);
  assert.ok(new Set(all.filter((c) => c[1] > 2).map((c) => Math.round(c[1]))).size > 3);
  assert.ok(DETAIL.areca({ path: [[0, 0]], light: true }).length < all.length * 10 / 2);
});

test('grass can stand on raised ground and grow tall, and fallen leaves can be laid flat on a floor', () => {
  const blades = (more) => corners(streetscape({ items: [{ kind: 'grass', path: [[0, 0], [2, 0]], per: 10, ...more }] }).body).map((c) => c[1]);
  const [low, raised] = [blades({}), blades({ y: 0.29, tall: 2 })];
  assert.ok(Math.abs(Math.min(...raised) - Math.min(...low) - 0.2) < 0.01);
  assert.ok(Math.max(...raised) - Math.min(...raised) > (Math.max(...low) - Math.min(...low)) * 1.7);
  const leaves = litter([10, 10], 1, 40, 3, 0.297, 0.04);
  // Each has a leaf's outline: five corners, longer than it is wide, not a square.
  assert.equal(leaves.length, 30 * 90);
  const first = Array.from({ length: 9 }, (_, i) => `${leaves[i * 10].toFixed(5)} ${leaves[i * 10 + 2].toFixed(5)}`);
  assert.equal(new Set(first).size, 5);
  const points = Array.from({ length: leaves.length / 10 }, (_, i) => leaves.slice(i * 10, i * 10 + 3));
  assert.ok(points.every(([x, y, z]) => y >= 0.297 && y < 0.3 && Math.hypot(x - 10, z - 10) < 1.11));
});

test('a ragged patch with two corners in one place is still laid', () => {
  const { floor } = streetscape({ items: [{ kind: 'ground', path: [[0, 0], [1, 0], [1, 0], [1, 1], [0, 1]], color: [0.4, 0.3, 0.2], surface: 'soil', y: 0.12, ragged: 0.1 }] });
  assert.ok(floor.length > 0 && floor.every(Number.isFinite));
});

test('loose ground is full inside its outline and fades out over a rim beyond it', () => {
  const square = { kind: 'ground', path: [[0, 0], [2, 0], [2, 2], [0, 2]], color: [0.5, 0.4, 0.3], surface: 'soil', y: 0.12, loose: true };
  const all = corners(streetscape({ items: [square] }).floor);
  assert.ok(all.every((c) => Math.floor(c[9]) === LOOSE));
  const [full, none] = [all.filter((c) => c[9] % 1 > 0.9), all.filter((c) => c[9] % 1 === 0)];
  assert.ok(full.length && none.length && full.length + none.length === all.length);
  assert.ok(full.every((c) => c[0] > 0 && c[0] < 2 && c[2] > 0 && c[2] < 2));
  assert.ok(none.every((c) => c[0] < 0 || c[0] > 2 || c[2] < 0 || c[2] > 2));
  assert.ok(Math.max(...none.map((c) => c[0])) - Math.max(...full.map((c) => c[0])) > 0.1);
  const shaders = readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8');
  assert.match(shaders, /if \(dye\.a > \$\{LOOSE - 0\.5\}\) \{/);
});

test('a paving or a curb with a corner listed twice is laid as if listed once', () => {
  const made = (path) => ['cobbles', 'pavers'].map((surface) => streetscape({ items: [{ kind: 'paving', path, width: 6, color: [0.6, 0.6, 0.5], surface, y: 0.12 }] }).floor);
  const [once, twice] = [made([[0, 0], [8, 0], [8, 8]]), made([[0, 0], [8, 0], [8, 0], [8, 0], [8, 8]])];
  assert.deepEqual(twice, once);
  assert.ok(streetscape({ items: [{ kind: 'curb', path: [[0, 0], [0, 0], [3, 0]] }] }).body.every(Number.isFinite));
});

test('a verge scatters earth, growth and leaves from its seed, on its side of the path', () => {
  const verge = { kind: 'verge', path: [[0, 0], [20, 0]], side: 1, width: 2.1, seed: 5, gates: [8], poles: [14] };
  const { floor, body, far } = streetscape({ items: [verge] });
  assert.deepEqual(streetscape({ items: [verge] }), { floor, body, far });
  assert.notDeepEqual(streetscape({ items: [{ ...verge, seed: 6 }] }).floor, floor);
  const [ground, grass] = [corners(floor), corners(body)];
  assert.ok(floor.every(Number.isFinite) && ground.length > 500 && grass.length > 500);
  assert.ok(ground.every((c) => c[1] > 0.1 && c[1] < 0.3 && c[2] < 1.1 && c[2] > -3.2));
  assert.ok(grass.every((c) => c[2] < 0.1 && c[2] > -2.6));
  assert.ok(!far || far.length < body.length);
  const mirrored = corners(streetscape({ items: [{ ...verge, side: -1 }] }).body);
  assert.ok(mirrored.every((c) => c[2] > -0.1 && c[2] < 2.6));
});

test('the foot of a wall banks earth and tall grass on its open side, and a lot is scattered within its width', () => {
  const foot = streetscape({ items: [{ kind: 'foot', path: [[0, 0], [5, 0]], side: 1, seed: 2 }] });
  assert.ok(corners(foot.floor).every((c) => c[2] < 0.3 && c[2] > -0.9 && c[1] < 0.3));
  assert.ok(Math.max(...corners(foot.body).map((c) => c[1])) > 0.5 && corners(foot.body).every((c) => c[2] < 0.1));
  const lot = streetscape({ items: [{ kind: 'lot', path: [[0, 0], [10, 0]], width: 6, count: 20, seed: 3 }] });
  assert.ok(corners(lot.floor).every((c) => c[0] > -2.5 && c[0] < 12.5 && Math.abs(c[2]) < 5) && lot.body.length > 0);
});

test('a plant no view shows is skipped, one barely shown keeps its far shape, and the others keep their own', () => {
  const at = (more) => streetscape({ items: [{ kind: 'shrubs', path: [[0, 0], [5, 0]], wide: 1, tall: 1.5, cards: 40, ...more }] }).body;
  const [both, first, second] = [at({}), at({ skip: [1] }), at({ skip: [0] })];
  assert.deepEqual(both, [...first, ...second]);
  const barely = at({ behind: [1] });
  assert.deepEqual(barely.slice(0, first.length), first);
  assert.ok(barely.length - first.length < second.length / 2);
});

test('every verge of the city has some width and a seed of its own, without which it would still be drawn', () => {
  const verges = streets.flatMap((s) => s.items.filter((i) => i.kind === 'verge').map((i) => [s.id, i]));
  assert.ok(verges.length > 0);
  verges.forEach(([id, { width, seed }]) => assert.ok(width > 0 && Number.isInteger(seed), `${id} width ${width} seed ${seed}`));
});

test('the seed of a lot moves where its patches lie, not only their outline', () => {
  const middle = (seed) => {
    const all = corners(streetscape({ items: [{ kind: 'lot', path: [[0, 0], [20, 0]], width: 12, count: 1, seed }] }).floor);
    return [0, 2].map((k) => all.reduce((sum, c) => sum + c[k], 0) / all.length);
  };
  const [first, ...others] = [1, 2, 3, 4].map(middle);
  assert.ok(Math.max(...others.map(([x, z]) => Math.hypot(x - first[0], z - first[1]))) > 3);
});

const rowBack = { kind: 'villa', path: front, count: 5, style: { back: true } };

test('each back wall has its own door and windows, inside the wall and clear of one another', () => {
  const walls = [5, 7].flatMap((wide) => [3.4, 5.7].flatMap((tall) => [1, 2, 3, 4, 5].map((seed) => ({ wide, tall, ...backOpenings(wide, tall, seed) }))));
  walls.forEach(({ wide, tall, list }) => {
    assert.ok(list.some((o) => o.kind === 'door') && list.some((o) => o.kind === 'kitchen') && list.some((o) => o.kind === 'bath'));
    assert.ok(list.every((o) => o.s > 0 && o.s + o.wide < wide && o.high < tall));
    list.forEach((o) => assert.ok(list.every((p) => p === o || p.s >= o.s + o.wide || o.s >= p.s + p.wide || p.low >= o.high || o.low >= p.high)));
  });
  assert.ok(new Set(walls.map((w) => JSON.stringify(w.list))).size === walls.length && new Set(walls.map((w) => w.toward)).size === 2);
});

test('a long back wall has no blank stretch: openings along it, and something fixed between them', () => {
  [8, 12, 14].forEach((wide) => [1, 2, 3, 4, 5, 6].forEach((seed) => {
    const along = [0, ...backOpenings(wide, 3, seed, true).list.sort((p, q) => p.s - q.s).flatMap((o) => [o.s, o.s + o.wide]), wide];
    const blank = along.filter((_, i) => i % 2 === 0).map((s, i) => along[2 * i + 1] - s);
    assert.ok(Math.max(...blank) < 4, `${wide} ${seed} ${blank.map((v) => v.toFixed(1))}`);
  }));
  const back = detail({ ...rowBack, style: { back: true, dressed: true }, part: 'back' });
  assert.ok(back.some((c) => c[1] > 0.6 && c[1] < 1.6 && c[2] > 6.1 && c[2] < 6.45), 'taps, meters, pipes and sinks on the wall');
});

test('only a dressed back gets more openings and the things on its wall', () => {
  const [plain, dressed] = [false, true].map((on) => backOpenings(14, 3, 2, on).list);
  assert.ok(dressed.length > plain.length);
  assert.ok(plain.every((o) => o.kind !== 'room'), `${plain.map((o) => o.kind)}`);
});

test('no two backs of the dressed streets are laid out alike, whatever their width', () => {
  const list = json('landmarks.json');
  const houses = placed.filter((_, i) => /^tabatinga(Apolinario|Benedito)$/.test(list[i].id))
    .flatMap(({ items, x, z }) => standingAt([x, z], () => items.filter(({ kind }) => kind === 'villa').flatMap(backsOf)));
  assert.equal(houses.length, 16);
  houses.forEach(({ wide, tall, list: openings }) => {
    assert.ok(openings.some((o) => o.kind === 'door') && openings.some((o) => o.kind === 'kitchen'));
    openings.forEach((o) => assert.ok(o.s > 0 && o.s + o.wide < wide && o.high < tall
      && openings.every((p) => p === o || p.s >= o.s + o.wide || o.s >= p.s + p.wide || p.low >= o.high || o.low >= p.high)));
  });
  // Along from the nearer corner, so that a wall which is only longer in the middle counts as the same.
  const laid = ({ wide, list: openings }) => [...openings].sort((p, q) => p.s - q.s).map((o) => ({ kind: o.kind, wide: o.wide, gap: Math.min(o.s, wide - o.s - o.wide) }));
  const alike = (p, q) => p.length === q.length && p.every((o, i) => o.kind === q[i].kind && Math.abs(o.gap - q[i].gap) < 0.3 && Math.abs(o.wide - q[i].wide) < 0.3);
  const made = houses.map(laid);
  made.forEach((p, i) => made.slice(i + 1).forEach((q, j) => assert.ok(!alike(p, q), `houses ${i} and ${i + 1 + j}: ${JSON.stringify(p)}`)));
});

test('no patch of newer mortar lies over an opening', () => {
  const list = json('landmarks.json');
  const houses = placed.filter((_, i) => /^tabatinga(Apolinario|Benedito)$/.test(list[i].id))
    .flatMap(({ items, x, z }) => standingAt([x, z], () => items.filter(({ kind }) => kind === 'villa').flatMap(backsOf)));
  const patches = houses.map(({ wide, mark, list: openings }) => [mortarPatch(wide, openings, mark), wide, openings]).filter(([patch]) => patch);
  assert.ok(patches.length > 3, `${patches.length}`);
  patches.forEach(([p, wide, openings]) => {
    assert.ok(p.s > 0 && p.s + p.wide < wide);
    openings.forEach((o) => assert.ok(p.s + p.wide < o.s || p.s > o.s + o.wide || p.high < o.low || p.low > o.high, `${p.s.toFixed(2)} over ${o.kind}`));
  });
});

test('behind a house on turf the ground is worn from each of its doors, with grass beside it', () => {
  const row = { ...rowBack, style: { back: true, dressed: true, turf: true } };
  const at = [1234.5, -987.6];
  const made = (item) => streetscape({ items: [item], x: at[0], z: at[1] });
  const houses = standingAt(at, () => backsOf(row));
  const tris = (floor) => Array.from({ length: floor.length / 30 }, (_, k) => [0, 10, 20].map((o) => floor.slice(k * 30 + o, k * 30 + o + 10)));
  const worn = tris(made(row).floor).filter(([a]) => a[6] === 0.5 && a[7] === 0.42);
  const under = (px, pz) => worn.some(([a, b, c]) => {
    const side = (p, q) => (q[0] - p[0]) * (pz - p[2]) - (q[2] - p[2]) * (px - p[0]);
    const v = [side(a, b), side(b, c), side(c, a)];
    return v.every((n) => n >= 0) || v.every((n) => n <= 0);
  });
  houses.forEach(({ G, list }) => list.filter((o) => o.kind === 'door').forEach((o) => [0.6, 1.2].forEach((out) => {
    const [px, , pz] = G.at(o.s + o.wide / 2, out, 0);
    assert.ok(under(px, pz), `${out} m before the door at ${o.s.toFixed(1)}`);
  })));
  const blades = standingAt(at, () => yardBlades(row));
  const by = ({ G, list }) => list.filter((o) => o.kind === 'door').map((o) => G.at(o.s + o.wide / 2, 1, 0));
  const near = (px, pz, reach) => blades.filter((b) => Math.hypot(b.x - px, b.z - pz) < reach).length;
  houses.forEach((house) => {
    by(house).forEach(([px, , pz]) => {
      const [ax, , az] = house.G.at(house.wide / 2, 2.5, 0);
      assert.ok(near(px, pz, 0.2) < 4, `${near(px, pz, 0.2)} blades before a door, of some 7 in as much lawn`);
      assert.ok(near(ax, az, 1) > 40, `${near(ax, az, 1)} blades in the lawn`);
    });
  });
  assert.ok(new Set(blades.map((b) => b.tint.join())).size === 4 && new Set(blades.map((b) => b.tall.toFixed(1))).size > 4, 'growth of several kinds');
  const sown = sow([{ items: [row], x: at[0], z: at[1], from: 2000 }]);
  assert.equal(sown.length, blades.length);
  assert.equal(sow([{ items: [{ ...row, style: { back: true, dressed: true } }], x: at[0], z: at[1] }]).length, 0);
  assert.equal(made({ ...row, style: { back: true, dressed: true } }).floor.length, 0);
});

// Triangles seen from above, filed by the squares of ground their boxes reach, so that a blade is held against a few.
const bySquare = (triangles) => {
  const squares = new Map();
  triangles.forEach((t) => {
    const [x0, x1, z0, z1] = [0, 2].flatMap((k) => [Math.min(...t.map((p) => p[k])) - 0.25, Math.max(...t.map((p) => p[k])) + 0.25]).map(Math.floor);
    for (let i = x0; i <= x1; i++) for (let k = z0; k <= z1; k++) (squares.get(`${i} ${k}`) ?? squares.set(`${i} ${k}`, []).get(`${i} ${k}`)).push(t);
  });
  return (x, z) => squares.get(`${Math.floor(x)} ${Math.floor(z)}`) ?? [];
};
const trianglesOf = (mesh, dx = 0, dz = 0) => Array.from({ length: mesh.length / 30 }, (_, k) => [0, 10, 20].map((o) => [mesh[k * 30 + o] + dx, mesh[k * 30 + o + 1], mesh[k * 30 + o + 2] + dz, [mesh[k * 30 + o + 6], mesh[k * 30 + o + 7], mesh[k * 30 + o + 8]]]));
// Every turfed street as the page shapes it, once for all these tests: its blades, and the floor of both of its entries.
let yardsShaped;
const yards = () => (yardsShaped ??= ['Apolinario', 'Benedito'].map((name) => {
  const ids = json('landmarks.json').map(({ id }) => id);
  const [houses, road] = [`tabatinga${name}`, `tabatinga${name}Rua`].map((id) => placed[ids.indexOf(id)]);
  const at = [houses.x, houses.z];
  const [own, beyond] = [streetscape(houses), streetscape(road)];
  const floor = [...trianglesOf(own.floor), ...trianglesOf(beyond.floor, road.x - houses.x, road.z - houses.z)];
  const blades = standingAt(at, () => houses.items.filter(({ style }) => style?.turf).flatMap((item) => yardBlades(item)));
  return { houses, road, own, floor, blades };
}));
const holds = ([a, b, c], x, z) => {
  const sides = [[a, b], [b, c], [c, a]].map(([p, q]) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]));
  return sides.every((v) => v >= -1e-9) || sides.every((v) => v <= 1e-9);
};
const offLine = (x, z, [ax, az], [bx, bz]) => {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
};
const flatArea = ([a, b, c]) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]));

test('every blade and every patch of the real yards has a floor just under it', () => {
  yards().forEach(({ own, floor, blades }) => {
    assert.ok(blades.length > 500);
    const under = bySquare(floor);
    const floating = blades.filter(({ x, y, z }) => !under(x, z).some((t) => t[0][1] <= y && t[0][1] > y - 0.02 && holds(t, x, z)));
    assert.equal(floating.length, 0, `${floating.length} of ${blades.length} blades`);
    const lawns = floor.filter(([a]) => a[1] < 0.2 && a[1] > 0.19 && a[3].every((v, k) => Math.abs(v - MEADOW[k]) < 1e-6));
    const patches = corners(own.floor).filter((c) => c[1] > 0.2 && c[1] < 0.22);
    const bare = patches.filter(([x, , z]) => !under(x, z).some((t) => t[0][1] <= 0.202 && t[0][1] > 0.19 && holds(t, x, z)));
    assert.ok(lawns.length > 0);
    assert.equal(bare.length, 0, `${bare.length} of ${patches.length} corners of patches`);
  });
});

test('no blade comes through a step, a sink or a wall', () => {
  yards().forEach(({ houses, own, blades }) => {
    const through = trianglesOf(own.body).filter((t) => t.some((p) => p[1] < 0.3) && t.some((p) => p[1] > 0.22));
    const solid = bySquare(through.filter((t) => flatArea(t) > 1e-4));
    const inside = blades.filter(({ x, z }) => solid(x, z).some((t) => holds(t, x, z)));
    assert.equal(inside.length, 0, `${inside.length} of ${blades.length} inside a step or a sink`);
    // Upright faces are lines from above: the walls between the yards and the back walls of the houses among them.
    const upright = bySquare(through.filter((t) => flatArea(t) <= 1e-4));
    const close = blades.filter(({ x, z }) => upright(x, z).some((t) => t.some((p, i) => offLine(x, z, [p[0], p[2]], [t[(i + 1) % 3][0], t[(i + 1) % 3][2]]) < 0.08)));
    assert.equal(close.length, 0, `${close.length} of ${blades.length} against an upright face`);
  });
});

test('no blade comes through the stepping stones or the bare earth any street lays in a yard', () => {
  let laid = 0;
  yards().forEach(({ houses, road, blades }) => {
    const rings = [[houses, 0, 0], [road, road.x - houses.x, road.z - houses.z]].flatMap(([one, dx, dz]) => one.items
      .filter(({ kind, surface, color }) => kind === 'ground' && (surface === 'concrete' || (!surface && color[0] >= color[1])))
      .map(({ path }) => path.map(([a, b]) => [a + dx, b + dz])));
    const within = (x, z, ring) => ring.reduce((odd, [ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length];
      return (az > z) !== (bz > z) && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !odd : odd;
    }, false);
    const through = blades.filter(({ x, z }) => rings.some((ring) => within(x, z, ring)));
    assert.equal(through.length, 0, `${through.length} of ${blades.length}`);
    // Some of them lie where the yard would otherwise be sown.
    const item = houses.items.find(({ style }) => style?.turf);
    laid += standingAt([houses.x, houses.z], () => yardBlades({ ...item, bare: [] }).length - yardBlades(item).length);
  });
  assert.ok(laid > 0);
});

test('the soffits of a pitched roof stay under its slopes', () => {
  [6, 9].forEach((deep) => {
    const item = { kind: 'villa', path: [[0, 0], [14, 0]], count: 2, deep, part: 'roof', style: { back: true } };
    const F = wallFront(...item.path);
    const made = corners(standingAt([0, 0], () => DETAIL.villa(item)));
    const local = made.map((c) => ({ out: (c[0] - F.at(0, 0, 0)[0]) * (F.at(0, 1, 0)[0] - F.at(0, 0, 0)[0]) + (c[2] - F.at(0, 0, 0)[2]) * (F.at(0, 1, 0)[2] - F.at(0, 0, 0)[2]), y: c[1], mark: c[9] }));
    // The ridge stands over the middle of the house, and the slopes fall from it in straight lines.
    const ridge = Math.max(...local.filter((c) => c.mark === DETAIL_ROLE.tile && Math.abs(c.out + deep / 2) < 0.2).map((c) => c.y));
    // The porch roof over a balcony is of tiles too, a floor lower.
    const eave = Math.min(...local.filter((c) => c.mark === DETAIL_ROLE.tile && c.out > 0.45 && c.y > ridge - 1.6).map((c) => c.y));
    const slope = (out) => ridge - ((ridge - eave) * Math.abs(out + deep / 2)) / (deep / 2 + 0.55);
    const wall = local.filter((c) => c.mark === DETAIL_ROLE.timber && c.y > eave - 0.05 && (Math.abs(c.out) < 0.01 || Math.abs(c.out + deep) < 0.01));
    assert.ok(wall.length > 0);
    wall.forEach((c) => assert.ok(c.y < slope(c.out) - 0.02, `${deep} m deep: ${c.y} against ${slope(c.out)} at ${c.out}`));
  });
});

test('the grass of a yard is low, grows from the color of the ground, and keeps within its reach', () => {
  const row = { ...rowBack, style: { back: true, dressed: true, turf: true } };
  const blades = standingAt([0, 0], () => yardBlades(row));
  const houses = standingAt([0, 0], () => backsOf(row));
  blades.forEach(({ x, y, z, tall }) => {
    assert.ok(y > 0.198 && y < 0.214, `${y}`);
    assert.ok(tall > 0 && tall < 2, `${tall}`);
    const out = Math.min(...houses.map(({ G }) => { const [a, , b] = G.at(0, 0, 0); const [c, , d] = G.at(0, 1, 0); return (x - a) * (c - a) + (z - b) * (d - b); }));
    assert.ok(out > -0.1 && out < 3.75, `${out}`);
  });
  [0, 1, 2, 3].forEach((v) => {
    const corners_ = corners(shapeOf(`lawn-${v}`)[0]);
    assert.ok(Math.max(...corners_.map((c) => c[1])) < 0.08, 'mown short');
    assert.ok(corners_.some((c) => c[1] > 0 && c[1] < 0.015), 'some lie over');
    corners_.forEach((c) => (c[1] === 0 ? c.slice(6, 9).forEach((w, k) => assert.ok(Math.abs(w - MEADOW[k]) < 1e-6)) : assert.ok(c[7] > MEADOW[1], 'paler at the tip')));
  });
});

test('a laundry sink is a hollow basin with a washboard, under a rim, on its foot', () => {
  const F = wallFront([0, 0], [4, 0]);
  [1, 2, 3, 4, 5, 6].forEach((seed) => {
    const made = corners(washTub(F, 1, seed));
    const local = made.map((c) => ({ s: c[0], y: c[1], out: F.at(0, 1, 0)[2] > 0 ? c[2] : -c[2] }));
    // Nothing closes the basin: above its floor, the half under the tap holds no surface but its walls.
    const high = local.filter((c) => c.y > 1.3);
    const tap = high.reduce((sum, c) => sum + c.s, 0) / high.length;
    const middle = local.filter((c) => c.y > 0.9 && c.y < 1.0 && c.out > 0.15 && c.out < 0.35);
    assert.ok(middle.every((c) => Math.abs(c.s - tap) > 0.08), `${seed} ${tap}`);
    const ribs = new Set(local.filter((c) => c.out > 0.1 && c.out < 0.4 && c.y > 0.86 && c.y < 1.03).map((c) => c.y.toFixed(3)));
    assert.ok(ribs.size > 7, 'ribs down the slope');
    assert.ok(local.some((c) => c.y < 0 && c.out < 0.45), 'stands on the ground');
    assert.ok(made.every((c) => c.every(Number.isFinite)));
    assert.ok(corners(washTub(F, 1, seed, true)).length < made.length * 0.7, 'lighter on a row drawn for weight');
  });
});

test('a gas cylinder has round shoulders, a guard open on one side, a foot ring and chips, and one of two has its hose', () => {
  const F = wallFront([0, 0], [4, 0]);
  const [x, , z] = F.at(1, 0.24, 0);
  [1, 2, 3, 4].forEach((seed) => {
    const made = corners(gasBottle(F, 1, seed, true));
    assert.ok(made.every((c) => c.every(Number.isFinite)));
    const away = (c) => Math.hypot(c[0] - x, c[2] - z);
    const body = made.filter((c) => away(c) > 0.17 && away(c) < 0.182);
    assert.ok(body.length > 0, 'as wide as a 13 kg cylinder');
    body.forEach((c) => assert.ok((c[3] * (c[0] - x) + c[5] * (c[2] - z)) / away(c) > 0.9, 'lit round, facing out'));
    // Shoulders: the radius falls off by steps as it rises, not at one edge.
    assert.ok(new Set(made.filter((c) => c[1] > 0.3 && c[1] < 0.46 && away(c) > 0.05).map((c) => away(c).toFixed(3))).size > 3);
    const guard = made.filter((c) => c[1] > 0.52);
    const angles = guard.filter((c) => away(c) > 0.1).map((c) => Math.atan2(c[2] - z, c[0] - x)).sort((p, q) => p - q);
    const gap = Math.max(...angles.map((v, i) => (i ? v - angles[i - 1] : v + 2 * Math.PI - angles.at(-1))));
    assert.ok(gap > 1.2 && gap < 2, `${gap}`);
    assert.ok(made.some((c) => c[1] < 0.02 && away(c) > 0.13), 'stands on its ring');
    assert.ok(made.some((c) => c[6] > c[8] + 0.1 && c[1] < 0.1 && away(c) > 0.1), 'rust at the foot');
    const wall = (list) => list.some((c) => c[1] > 0.7 && Math.abs((c[0] - x) * (F.at(0, 1, 0)[0]) + (c[2] - z) * F.at(0, 1, 0)[2]) > 0.2);
    assert.ok(wall(made) && !wall(corners(gasBottle(F, 1, seed, false))));
  });
});

test('a trunk widens into its roots below ground, with soil and grass against it', () => {
  const trunk = [[0, -0.2, 0, 0.12], [0, 2, 0, 0.08]];
  const made = corners(standingAt([0, 0], () => stem(trunk, 32, { sides: 7, ground: 0.13 })));
  const flare = made.filter((c) => c[9] === DETAIL_ROLE.bark && c[8] < 0);
  const reach = (list) => list.map((c) => Math.hypot(c[0], c[2]));
  const low = Math.min(...flare.map((c) => c[1]));
  const bottom = flare.filter((c) => c[1] < 0.13 - 0.069);
  assert.ok(low < 0.13 - 0.05, 'the lowest ring is under the floor');
  assert.ok(Math.max(...reach(bottom)) > 0.3 && Math.max(...reach(bottom)) - Math.min(...reach(bottom)) > 0.12, 'roots run out unevenly');
  const high = flare.filter((c) => c[1] > 0.13 + 0.35);
  assert.ok(high.length && Math.max(...reach(high)) < 0.12, 'and it ends inside the round above');
  assert.ok(flare.every((c) => Math.abs(c[7] - (c[1] - 0.43)) < 1e-9), 'its bark is measured from the floor');
  const ring = (c) => c[9] > STREWN.soil && c[9] < STREWN.soil + 1;
  const soil = made.filter(ring);
  assert.ok(soil.length && soil.every((c) => c[1] > 0.1 && c[1] < 0.2), 'soil is heaped on the floor given');
  // A surface that jumps between rings gets no normal and is drawn black.
  assert.ok([...flare, ...soil].every((c) => Math.abs(Math.hypot(c[3], c[4], c[5]) - 1) < 1e-6), 'every corner has a normal');
  assert.ok(soil.every((c) => c[4] > 0), 'the heap faces the sky');
  // Thick at the trunk and nearly gone at the rim, and drawn by a program that may discard, or it ends in a hard disc.
  assert.ok(Math.min(...soil.map((c) => c[9])) < STREWN.soil + 0.1 && Math.max(...soil.map((c) => c[9])) > STREWN.soil + 0.7);
  assert.ok(isLeafCard(soil[0], 0));
  assert.ok(made.some((c) => c[9] === 0 && c[1] > 0.2 && Math.hypot(c[0], c[2]) < 0.3), 'grass stands against the bark');
  // A thicket seen from afar has none of it, and neither has a twig or a shoot of a shrub.
  for (const plain_ of [stem(trunk, 32, { sides: 3, rooted: false }), stem([[0, -0.1, 0, 0.02], [0, 1, 0, 0.01]], 3)]) {
    assert.ok(!corners(plain_).some((c) => ring(c) || c[8] < 0));
  }
});

test('a modeled tile says at its lower edge how far down it a spot lies', () => {
  const F = wallFront([0, 0], [2, 0]);
  const roles = new Set(corners(tiles(F, 0, 2, [-2, 4], [0.3, 3], [0.6, 0.3, 0.2])).map((c) => c[9]));
  assert.ok(roles.has(DETAIL_ROLE.tile) && roles.has(DETAIL_ROLE.tile + 0.25));
  assert.ok(!corners(tiles(F, 0, 2, [-2, 4], [0.3, 3], [0.6, 0.3, 0.2], 1, true)).some((c) => c[9] === DETAIL_ROLE.tile + 0.25));
  assert.match(LANDMARK_FRAGMENT, /tileLip\(ray, n, dye\.a\)/);
});

test('the soil round a tree lies on the floor its street lays there', () => {
  const tree = { kind: 'crowns', path: [[2, 2]], up: 4 };
  const patch = { kind: 'ground', path: [[0, 0], [4, 0], [4, 4], [0, 4]], color: [0.5, 0.4, 0.3], y: 0.27 };
  const soil = (items) => corners(streetscape({ items }).body).filter((c) => c[9] > STREWN.soil && c[9] < STREWN.soil + 1).map((c) => c[1]);
  assert.ok(soil([tree]).length && soil([tree, patch]).length);
  assert.ok(soil([tree, patch]).every((y) => y > 0.25 && y < 0.34));
  assert.ok(soil([tree]).every((y) => y > -0.02 && y < 0.07));
});

test('lichen takes a roof tile from its lower edge, more toward the eave', () => {
  const made = corners(tiles(wallFront([0, 0], [2.1, 0]), 0, 2.1, [0, 3], [1, 2.5], [0.6, 0.3, 0.2], 1)).filter((c) => Math.floor(c[9]) === DETAIL_ROLE.tile);
  const green = (list) => list.reduce((sum, c) => sum + c[7] / c[6], 0) / list.length;
  // Cover tiles only: the channels under them are clay in shadow.
  const covers = made.slice(10 * 6);
  const rows = [[0, 18], [180, 18], [360, 36]].map(([from, each]) => covers.slice(from, from + 10 * each));
  assert.ok(green(rows[2]) > green(rows[0]) * 1.05, `${green(rows[0])} ${green(rows[2])}`);
});

test('the strips of a roof tile share the corners between them', () => {
  const slope = (seed) => tiles(wallFront([0, 0], [2.1, 0]), 0, 2.1, [0, 3], [1, 2.5], [0.6, 0.3, 0.2], seed);
  const made = corners(slope(1)).filter((c) => Math.floor(c[9]) === DETAIL_ROLE.tile);
  // Ten tiles across and three down, two ends each, four points across and seven on the eave row, whose edge is what is
  // seen from the street; and four corners to each channel under them.
  assert.equal(new Set(made.map(String)).size, 20 * 8 + 10 * 14 + 10 * 4);
  made.forEach((c) => assert.ok(Math.abs(Math.hypot(c[3], c[4], c[5]) - 1) < 1e-6 && c[4] > 0, 'unit normals, facing the sky'));
  // Round: the two flanks of a tile face apart.
  const across = made.map((c) => c[3]);
  assert.ok(Math.min(...across) < -0.5 && Math.max(...across) > 0.5, 'lit round');
});

test('a row told of its back gets openings set into it, an eave, the laundry and the walls between the yards', () => {
  const part = (name, more = {}) => detail({ ...rowBack, part: name, ...more });
  assert.equal(part('back', { style: {} }).length, 0);
  // The houses lie at positive z, their backs six meters in.
  const walls = part('walls');
  const glass = walls.filter((c) => c[9] === DETAIL_ROLE.glass && c[2] > 3);
  assert.ok(glass.length > 0 && glass.every((c) => c[2] < 5.9), 'glass set into the back');
  assert.ok(Math.max(...detail({ ...rowBack, kind: 'villaShell' }).map((c) => c[2]).filter((z) => z < 6)) < 5.8, 'the shell stops short of it');
  const back = part('back');
  assert.ok(back.some((c) => c[2] > 8.5 && c[1] > 1.6), 'walls between the yards');
  assert.ok(back.some((c) => c[2] > 6.45 && c[1] > 5), 'gutter past the eave');
  const far = part('back', { light: true });
  assert.ok(far.length > 0 && far.length < back.length / 2);
});

test('every house of Rua Victor Soares that is told of its back has one built', () => {
  const soares = streets.filter((s) => s.id.startsWith('tabatingaSoares'));
  const villas = soares.flatMap((s) => s.items.filter((i) => i.kind === 'villa' && i.style?.back));
  const where = (part) => villas.filter((i) => i.part === part).map((i) => JSON.stringify(i.path)).sort();
  assert.ok(where('walls').length >= 4);
  assert.deepEqual(where('back'), where('walls'));
});

test('no trunk or stem of a street plant starts inside a building or a landmark house', () => {
  const rows = numbers('buildings.bin');
  const yards = yardsOf(placed);
  // The estimated blocks of the map that still stand, each a turned box.
  const blocks = Array.from({ length: rows.length / 8 }, (_, i) => {
    const [x, z, wide, deep, turn] = rows.subarray(i * 8, i * 8 + 5);
    const angle = (turn / 65535) * Math.PI;
    return { x: (x / 65535) * city.width, z: (z / 65535) * city.depth, wide: wide / 100, deep: deep / 100, c: Math.cos(angle), s: Math.sin(angle) };
  }).filter((b) => !yards.some((y) => Math.hypot(b.x - y.x, b.z - y.z) < y.r));
  // A house stands behind its front, and no farther than it is deep.
  const houses = ['villa', 'villaShell', 'flats', 'hut'].flatMap(items).filter((r) => r.path.length === 2).map(({ kind, path: [a, b], deep = kind === 'flats' ? 9 : 6 }) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u, v] = [((a[1] - b[1]) / long) * deep, ((b[0] - a[0]) / long) * deep];
    return [a, b, [b[0] + u, b[1] + v], [a[0] + u, a[1] + v]];
  });
  const rings = [...houses, ...items('shed').map((i) => i.path)];
  const trees = ['crowns', 'bowers', 'almonds', 'coconut', 'slim', 'areca', 'palms', 'thicket'].flatMap((kind) => items(kind).flatMap((i) => i.path.map((p, k) => (i.skip?.includes(k) ? null : [kind, p])).filter(Boolean)));
  const bushes = items('shrubs').flatMap((i) => placesOf(i).map((p, k) => (i.skip?.includes(k) ? null : ['shrubs', p])).filter(Boolean));
  const within = ([x, z], b) => Math.abs((x - b.x) * b.c + (z - b.z) * b.s) < b.wide / 2 && Math.abs((z - b.z) * b.c - (x - b.x) * b.s) < b.deep / 2;
  const caught = [...trees, ...bushes].filter(([, p]) => rings.some((ring) => inside(p, ring)) || blocks.some((b) => within(p, b)));
  assert.deepEqual(caught.map(([kind, [x, z]]) => `${kind} ${(city.west + (x / city.width) * (city.east - city.west)).toFixed(6)},${(city.north - (z / city.depth) * (city.north - city.south)).toFixed(6)}`), []);
  // A hip roof reaches half its width to either side of its ridge line, past the walls under it: no palm rises through one.
  // Checked along this stretch of the seafront; elsewhere some palms stand under eaves and lean out from below them.
  const eaves = streets.filter((s) => s.id.startsWith('tabatingaSulMeio')).flatMap((s) => s.items.filter((i) => i.kind === 'hip').map((i) => over(s, i))).map(({ path: [a, b], half }) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u, v] = [((a[1] - b[1]) / long) * half, ((b[0] - a[0]) / long) * half];
    return [[a[0] + u, a[1] + v], [b[0] + u, b[1] + v], [b[0] - u, b[1] - v], [a[0] - u, a[1] - v]];
  });
  assert.deepEqual(trees.filter(([kind, p]) => kind === 'coconut' && eaves.some((ring) => inside(p, ring))), []);
});

test('the boughs of a crown leave the trunk one by one, each with leaves along it', () => {
  const crown = (light) => detail({ kind: 'crowns', path: [[0, 0]], up: 8, round: 3.6, cards: 260, leaf: 1, light });
  // All eleven boughs starting at the fork would gather a great many corners there.
  const gathered = crown(true).filter((c) => c[9] < LEAF_CARD && Math.hypot(c[0], c[1] - 4.8, c[2]) < 0.2);
  assert.ok(gathered.length < 60, `${gathered.length} corners of wood at the fork`);
  const cards = crown(false).filter((c) => c[9] >= LEAF_CARD);
  assert.ok(cards.filter((c) => Math.hypot(c[0], c[2]) < 1.2).length > cards.length / 25, 'leaves close to the trunk');
});

test('a trailer left empty has no hull, grows with its size and takes the paint given', () => {
  const at = (size, color) => corners(streetscape({ items: [{ kind: 'cradle', path: [[0, 0]], size, color }] }).body);
  const length = (all) => Math.max(...all.map((c) => c[0])) - Math.min(...all.map((c) => c[0]));
  const rust = [0.36, 0.17, 0.09];
  assert.ok(Math.abs(length(at(1.5, rust)) / length(at(1, rust)) - 1.5) < 0.01);
  assert.ok(Math.max(...at(1, rust).map((c) => c[1])) < 1.5);
  assert.ok(at(1, rust).some((c) => Math.abs(c[6] - rust[0]) < 0.01 && Math.abs(c[7] - rust[1]) < 0.01));
});

test('the empty cradles are told apart: a long beam, a shorter rusted double and a small one, each with arms in a V', () => {
  const at = (make) => corners(streetscape({ items: [{ kind: 'cradle', path: [[0, 0]], make, rusted: 0 }] }).body);
  const [beam, double, small] = ['beam', 'double', 'small'].map(at);
  const length = (all) => Math.max(...all.map((c) => c[0])) - Math.min(...all.map((c) => c[0]));
  assert.ok(length(beam) > length(double) && length(double) > length(small));
  for (const all of [beam, double, small]) {
    assert.ok(Math.min(...all.map((c) => c[1])) < 0.1, 'on its wheels');
    // Tips of the arms stand far to both sides, high over the frame.
    const tips = all.filter((c) => c[1] > Math.max(...all.map((q) => q[1])) - 0.25).map((c) => c[2]);
    assert.ok(Math.min(...tips) < -0.5 && Math.max(...tips) > 0.5);
  }
});

test('the round of a half-round tile turns its normals across one face', () => {
  const tiled = corners(barrels(wallFront([0, 0], [2, 0]), 0, 2, [0, 3], [1, 2.6], [0.66, 0.33, 0.2])).filter((c) => c[9] === DETAIL_ROLE.tile);
  const turns = (i) => Math.abs(tiled[i][3] - tiled[i + 1][3]) > 0.3;
  assert.ok(Array.from({ length: tiled.length / 3 }, (_, i) => turns(i * 3)).filter(Boolean).length > tiled.length / 12);
});

test('a satellite dish stands at its height with a bowl of its radius on a mast below it', () => {
  const all = corners(streetscape({ items: [{ kind: 'dish', path: [[0, 0]], y: 4, radius: 0.6 }] }).body);
  const span = (k) => Math.max(...all.map((c) => c[k])) - Math.min(...all.map((c) => c[k]));
  const ys = all.map((c) => c[1]);
  assert.ok(Math.min(...ys) < 3.1 && Math.max(...ys) > 4.3 && Math.max(...ys) < 4.7);
  assert.ok(Math.abs(Math.max(span(0), span(2)) - 1.2) < 0.1);
});

test('no crown of a street goes more than half a meter into a wall', () => {
  const rows = numbers('buildings.bin');
  const yards = yardsOf(placed);
  // Each building as a turned box and the height its walls reach: what hangs over the roof is fine.
  const blocks = Array.from({ length: rows.length / 8 }, (_, i) => {
    const [x, z, wide, deep, turn, high] = rows.subarray(i * 8, i * 8 + 6);
    const angle = (turn / 65535) * Math.PI;
    return { x: (x / 65535) * city.width, z: (z / 65535) * city.depth, wide: wide / 100, deep: deep / 100, c: Math.cos(angle), s: Math.sin(angle), high: high / 100 };
  }).filter((b) => !yards.some((y) => Math.hypot(b.x - y.x, b.z - y.z) < y.r));
  const houses = ['villa', 'villaShell', 'flats'].flatMap(items).filter((r) => r.path.length === 2).map(({ kind, path: [a, b], floors = 4, story = 2.9, deep = kind === 'flats' ? 9 : 6, tall = kind === 'flats' ? floors * story : 5.7 }) => {
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [c, s] = [(b[0] - a[0]) / wide, (b[1] - a[1]) / wide];
    return { x: (a[0] + b[0]) / 2 - (s * deep) / 2, z: (a[1] + b[1]) / 2 + (c * deep) / 2, wide, deep, c, s, high: tall };
  });
  const sheds = items('shed').map(({ path: [a, b, far], tall = 3 }) => {
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: (a[0] + far[0]) / 2, z: (a[1] + far[1]) / 2, wide, deep: Math.hypot(far[0] - b[0], far[1] - b[1]), c: (b[0] - a[0]) / wide, s: (b[1] - a[1]) / wide, high: tall };
  });
  const walls = [...blocks, ...houses, ...sheds];
  const depth = (x, z, w) => Math.min(w.wide / 2 - Math.abs((x - w.x) * w.c + (z - w.z) * w.s), w.deep / 2 - Math.abs((z - w.z) * w.c - (x - w.x) * w.s));
  const clipping = pairs('crowns').flatMap(([s, raw]) => {
    const item = over(s, raw);
    const near = walls.filter((w) => item.path.some(([x, z]) => Math.hypot(w.x - x, w.z - z) < (w.wide + w.deep) / 2 + 14));
    const found = near.length ? corners(stood(s, shaped(raw).body)).find(([x, y, z]) => near.some((w) => y <= w.high && depth(x, z, w) > 0.5)) : undefined;
    return found ? [`${(city.west + (found[0] / city.width) * (city.east - city.west)).toFixed(5)},${(city.north - (found[2] / city.depth) * (city.north - city.south)).toFixed(5)}`] : [];
  });
  assert.deepEqual(clipping, []);
});

test('loose and strewn ground are each drawn by their own branch of the shader', () => {
  const gates = [...LANDMARK_FRAGMENT.matchAll(/if \(dye\.a > ([\d.]+)\) \{/g)].map((m) => Number(m[1]));
  const branch = (role) => gates.find((gate) => role > gate);
  const square = { kind: 'ground', path: [[0, 0], [2, 0], [2, 2], [0, 2]], color: [0.5, 0.4, 0.3], surface: 'soil', y: 0.12, loose: true };
  const roles = corners(streetscape({ items: [square] }).floor).map((c) => Math.fround(c[9]));
  assert.ok(roles.some((role) => role % 1 > 0.9));
  assert.deepEqual([...new Set(roles.map(branch))], [LOOSE - 0.5]);
  const strewn = Object.values(STREWN).flatMap((set) => [set, set + 1]);
  strewn.forEach((role) => assert.equal(branch(role), gates[0], `${role}`));
  // Multisampling reads a role a little past its corners, so a full cover keeps clear of the next gate.
  assert.ok(gates[0] - (LOOSE + 0.98) > 0.4);
});

test('loose ground takes the light of the sun maps, once, and casts no painted shadow of its own', () => {
  const block = LANDMARK_FRAGMENT.slice(LANDMARK_FRAGMENT.indexOf(`if (dye.a > ${LOOSE - 0.5}) {`), LANDMARK_FRAGMENT.indexOf('if (dye.a > 21.5) {'));
  assert.equal(block.match(/daylight\(/g).length, 1);
  assert.ok(!block.includes('dot(n, sun)'), 'no sun of its own on top of daylight');
});

test('in the sun map full loose cover casts its shadow, and where it breaks into grains it casts none', () => {
  const from = LANDMARK_FRAGMENT.indexOf('if (thrown > 0.0)', LANDMARK_FRAGMENT.indexOf(`if (dye.a > ${LOOSE - 0.5}) {`));
  const line = LANDMARK_FRAGMENT.slice(from, LANDMARK_FRAGMENT.indexOf('\n', from));
  assert.match(line, /discard;/);
  const { run } = compile('', []);
  // The line as it runs in the map, a discard noted where the card would drop the pixel.
  const casts = (cover) => run(line.replace('discard;', 'dropped = 1.0;').replace('return;', ''), { thrown: 1, cover, dropped: 0, color: null }, ['dropped']).dropped === 0;
  [0.98, 0.97, 0.96].forEach((cover) => assert.ok(casts(cover), `${cover}`));
  [0.9, 0.6, 0.05].forEach((cover) => assert.ok(!casts(cover), `${cover}`));
});

test('a street that is not yet shaped is not swapped in, so its estimated houses stand', () => {
  const one = { model: 'street', x: 0, z: 0, items: [{ kind: 'shed', path: [[0, 0], [50, 0]] }] };
  let there = false;
  const update = streetSwap([one], () => there);
  assert.equal(update([0, 0, 0], 0).shown.size, 0);
  there = true;
  assert.deepEqual(update([0, 0, 0], 0), { shown: new Set([one]), changed: true });
});

test('the full inside of loose ground is solid, and only its broken rim is cut out', () => {
  const corner = (cover) => [0, 0, 0, 0, 1, 0, 0.5, 0.4, 0.3, LOOSE + cover];
  const points = new Float32Array([...corner(0.98), ...corner(0.98), ...corner(0.98), ...corner(0)]);
  const sorted = cardsLast({ points, order: Uint16Array.of(0, 1, 3, 0, 1, 2) }, 10, isLeafCard);
  assert.deepEqual([...sorted.order], [0, 1, 2, 0, 1, 3]);
  assert.equal(sorted.cards, 3);
});

test('the floors are painted after the ground, the river and the roads, which they cover only where they are drawn', () => {
  const code = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  const frame = code.slice(code.indexOf('    layWalls();\n'), code.indexOf("lap('bridges and floors')"));
  const calls = [];
  const honor = (part) => calls.push(part);
  run(frame, { surveyed: true, gl: { depthFunc: () => {} }, layWalls: () => {}, lap: () => {}, honor, paintGround: () => calls.push('ground'), paintWays: () => calls.push('rivers and roads') });
  assert.deepEqual(calls, ['ground', 'rivers and roads', 'floor']);
});

test('what is solid is seen through the program without discards, and casts through the one that has them', () => {
  const programs = (cast) => honored([[0, 0, 0]], true, cast)[0].map(({ program }) => program);
  assert.deepEqual(programs(0), ['solid', 'solid', 'cutout']);
  assert.ok(programs(1).includes('caster') && !programs(1).includes('solid'));
});

// What each surface a floor may have comes to in the floor program has to be what it comes to in the whole one.
test('the floor program paints every surface a floor may have as the whole shader does', () => {
  const roles = [0, ...Object.values(SURFACE), ...Object.values(DETAIL_ROLE), LOOSE + 0.5, STREWN.soil + 0.5, STREWN.pavers + 0.5].filter(onFloor);
  // Cast and beaten floors are only ever laid flat, which the test below holds the data to.
  const cast = (role) => role > 15.5 && role < 20.5;
  const reached = (names) => {
    const text = expand(SHADERS.LANDMARK_FRAGMENT, false, names);
    const chain = [...text.split('\nvoid main() {').at(-1).matchAll(/^  if \((dye\.a[^{]*)\) \{$/gm)].map(([, test]) => [test, new Function('dye', `return ${test};`)]);
    let calls = [];
    const stub = (name, value) => (...args) => { calls.push(`${name} ${JSON.stringify(args)}`); return value; };
    const flat = (value) => stub(value, 0.3);
    const stubs = {
      ...Object.fromEntries(['ribbed', 'asphalted', 'paved', 'glazed', 'fieldstone', 'clouded', 'flaked', 'streaked', 'weather', 'trodden'].map((name) => [name, stub(name, [0.2, 0.4, 0.6])])),
      ...Object.fromEntries(['noise', 'hash', 'trowelled', 'finished', 'finishedOnce', 'dampEarth', 'solid'].map((name) => [name, flat(name)])),
      lampOn: [1, 1, 1, 0.5], matter: stub('matter', [0.9, 0.8, 0.7, 0.1]), heightAt: () => 0, fwidth: () => 0.004, mod: (a, b) => (Array.isArray(a) ? a.map((v, i) => v % (b[i] ?? b)) : a % b),
      cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mat2: () => 1,
    };
    const made = compile(text, ['surface', 'relief', 'weathered', 'detailed'], stubs);
    return (role) => {
      const branch = chain.find(([, holds]) => holds({ a: role }))?.[0];
      calls = [];
      const painted = [role > 15.5 && role < LOOSE ? made.detailed : role > 8.5 && role < LOOSE ? made.surface : null].filter(Boolean)
        .flatMap((paint) => (cast(role) ? [[0, 1, 0]] : [[0, 1, 0], [1, 0, 0]]).map((normal) => paint([0.5, 0.4, 0.3], role, [1.3, 0.2, 2.1], normal)));
      return { role, branch, painted, calls };
    };
  };
  const [whole, floor] = [reached([]), reached(['FLOOR'])];
  assert.ok(roles.length > 6);
  roles.forEach((role) => assert.deepEqual(floor(role), whole(role)));
});

// A GPU that works by tiles leaves out what is hidden only until a mesh that discards comes by, so one drawn among the opaque
// ones costs every pixel behind it.
test('no street draws anything opaque after the first thing it draws that discards', () => {
  const chunk = () => ({ array: 'wall', count: 12, cards: 3, rare: 3 });
  const street = { floor: [chunk()], body: [chunk()], far: undefined, sown: true };
  const monuments = [0, 1, 2].map((k) => ({ model: 'street', x: k, z: 0, turn: 0, from: 0, to: 9999, lies: 0, reach: 10, box: [-15, 15, -1, 1], place: { k }, leafy: true, ...street }));
  const discarding = new Set(['cutout', 'stonyCutout', 'floorCutout']);
  for (const then of ["honor('body', 0);", "honor('floor', 0);", "honor('floor', 0, true);", "honor('body', 0, true);"]) {
    for (const arrived of [() => 1, (place) => (place.k === 1 ? 0.5 : 1)]) {
      const programs = honored([[0, 0, 0]], true, 0, then, { monuments, arrived })[0].map((d) => d.program);
      const first = programs.findIndex((p) => discarding.has(p));
      assert.ok(programs.length > 0 && programs.slice(first < 0 ? programs.length : first).every((p) => discarding.has(p)), `${then} ${programs}`);
    }
  }
});

test('a street that finishes arriving between the two rounds is drawn whole in that frame', () => {
  const drawn = (arrived) => honored([[0, 0, 0]], true, 0, "honor('body', 0);", { arrived })[0].map((d) => [d.array, d.program, d.count]);
  let asked = 0;
  // A clock of its own says 0.9 the first time and 1 after; told the frame's time it says 0.9 both times.
  const crossing = (place, at) => (at === undefined && asked++ ? 1 : 0.9);
  assert.deepEqual(drawn(crossing), drawn(() => 0.9));
  assert.match(scene, /const arrived = \(one, now = performance\.now\(\) \/ 1000\)/);
});

test('two streets whose floors lie in one plane are never drawn at the same depth there', () => {
  const cells = new Map();
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const apart = ([A, B]) => [A, B].some((T) => T.some((from, i) => {
    const to = T[(i + 1) % 3];
    const axis = [from[1] - to[1], to[0] - from[0]];
    const span = (P) => P.map((q) => q[0] * axis[0] + q[1] * axis[1]);
    const [u, v] = [span(A), span(B)];
    return Math.min(Math.max(...u), Math.max(...v)) - Math.max(Math.min(...u), Math.min(...v)) <= 0.01 * Math.hypot(...axis);
  }));
  const tied = new Map();
  streets.forEach((s) => s.items.forEach((item) => {
    for (let t = shaped(item).floor, i = 0; i < t.length; i += 30) {
      const flat = [0, 10, 20].map((o) => [s.x + t[i + o], s.z + t[i + o + 2]]);
      const y = t[i + 1];
      if (Math.abs(t[i + 11] - y) > 0.001 || Math.abs(t[i + 21] - y) > 0.001) continue;
      if (Math.abs(cross([flat[1][0] - flat[0][0], flat[1][1] - flat[0][1]], [flat[2][0] - flat[0][0], flat[2][1] - flat[0][1]])) < 0.002) continue;
      const span = (k) => [Math.floor(Math.min(...flat.map((q) => q[k]))), Math.floor(Math.max(...flat.map((q) => q[k])))];
      const [[x0, x1], [z0, z1]] = [span(0), span(1)];
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).forEach((other) => {
          if (other.s !== s && Math.abs(other.y - y) < 0.002 && !tied.has(`${other.s.id} ${s.id}`) && !apart([flat, other.flat])) tied.set(`${other.s.id} ${s.id}`, [other.s, s]);
        });
        cells.get(key).push({ s, y, flat });
      }
    }
  }));
  assert.ok(tied.size > 5, `${tied.size}`);
  const rank = (s) => floorRank(placed.indexOf(s));
  assert.deepEqual([...tied].filter(([, [a, b]]) => rank(a) === rank(b)).map(([ids]) => ids), []);
  // Every entry the scene lists, the bridges after the modeled ones, lies over all those before it.
  const listed = placed.length + json('city.json').bridges;
  for (let i = 1; i < listed; i++) assert.ok(floorRank(i) > floorRank(i - 1), `${i}`);
});

// The statements of the street vertex shader that place a corner, run in the single precision the card works in.
test('a pane eight millimeters before its wall stays before it, anywhere along the view, at the city\'s coordinates', () => {
  const f = Math.fround;
  const each = (op) => (a, b) => (Array.isArray(a) ? a.map((v, k) => f(op(v, Array.isArray(b) ? b[k] : b))) : Array.isArray(b) ? b.map((v) => f(op(a, v))) : f(op(a, b)));
  const times = each((a, b) => a * b);
  const mul = (a, b) => {
    if (a?.turn) return [f(f(a.turn[0] * b[0]) + f(a.turn[2] * b[1])), f(f(a.turn[1] * b[0]) + f(a.turn[3] * b[1]))];
    if (a?.length !== 16) return times(a, b);
    return [0, 1, 2, 3].map((r) => f(f(f(f(a[r] * b[0]) + f(a[4 + r] * b[1])) + f(a[8 + r] * b[2])) + f(a[12 + r] * b[3])));
  };
  const { run } = compile('', [], { mul, add: each((a, b) => a + b), sub: each((a, b) => a - b), mat2: (...m) => ({ turn: m.map(f) }), heightAt: () => 0, surfaceOver: () => -1e4 });
  const placing = SHADERS.LANDMARK_VERTEX.split('\n').filter((line) => /^\s*(mat2 spin|vec2 p |vec2 off |vec3 from |spot = |gl_Position = )/.test(line)).join('\n').replace('mat2 spin', 'vec4 spin');
  const view = { x: 29041.9, z: 2983.4, distance: 12, yaw: 47.3, pitch: -6 };
  const eye = eyeOf(view, () => 0);
  const whole = { camera: viewMatrix(view, eye, 1.7, 1.8), nearby: viewMatrix(view, [0, 0, 0], 1.7, 1.8), eye: eye.map(f) };
  const street = [29012.3, 2958.7, 0];
  const depth = (x, y, z) => {
    const { gl_Position: [, , deep, w] } = run(placing, { ...whole, place: street.map(f), shift: [street[0] - eye[0], -eye[1], street[1] - eye[2]].map(f), corner: [f(x - street[0]), y, f(z - street[1])], lies: 1, moment: [2026, 0, 0, 0] }, ['gl_Position']);
    return deep / w;
  };
  const ahead = [Math.sin(view.yaw * Math.PI / 180), -Math.cos(view.yaw * Math.PI / 180)];
  const lost = [];
  for (let away = 4; away < 40; away += 0.37) {
    const at = (back) => depth(eye[0] + ahead[0] * (away + back), 3, eye[2] + ahead[1] * (away + back));
    if (!(at(0) < at(0.008))) lost.push(Math.round(away * 100) / 100);
  }
  assert.deepEqual(lost, []);
  // The difference of two city coordinates is only exact if the processor takes it.
  assert.match(scene, /gl\.uniformMatrix4fv\(at\('nearby'\), false, casting \? seeing : fromEye\);/);
  assert.match(scene, /gl\.uniform3f\(at\('shift'\), \.\.\.\(casting \? \[x, 0, z\] : \[x - eye\[0\], -eye\[1\], z - eye\[2\]\]\)\);/);
});

// Each other vertex shader hands its corner to `seen`; its own statements are run, at a wall far from the city's corner.
test('every vertex shader puts its corner through a camera measured from the eye', () => {
  const f = Math.fround;
  const each = (op) => (a, b) => (Array.isArray(a) ? a.map((v, k) => f(op(v, Array.isArray(b) ? b[k] : b))) : Array.isArray(b) ? b.map((v) => f(op(a, v))) : f(op(a, b)));
  const times = each((a, b) => a * b);
  const mul = (a, b) => (a?.length === 16 ? [0, 1, 2, 3].map((r) => f(f(f(f(a[r] * b[0]) + f(a[4 + r] * b[1])) + f(a[8 + r] * b[2])) + f(a[12 + r] * b[3]))) : times(a, b));
  const ops = { mul, add: each((a, b) => a + b), sub: each((a, b) => a - b) };
  const names = ['TERRAIN', 'SEA', 'BUILDING', 'ROAD', 'STREAM', 'BRIDGE', 'TREE', 'LEAFY', 'ROCK', 'PALM', 'BEAST', 'THING', 'SOWN', 'COLLAR', 'WAKE', 'WALL', 'SPRAY'];
  // A vertex shader added later has to join the list.
  assert.deepEqual(Object.keys(SHADERS).filter((key) => key.endsWith('_VERTEX')).map((key) => key.slice(0, -7)).sort(), [...names, 'LANDMARK', 'MASK', 'SKY'].sort());
  const view = { x: 29041.9, z: 2983.4, distance: 12, yaw: 47.3, pitch: -6 };
  const eye = eyeOf(view, () => 0);
  const whole = { camera: viewMatrix(view, eye, 1.7, 1.8), nearby: viewMatrix(view, [0, 0, 0], 1.7, 1.8), eye: eye.map(f), origin: eye.map(f) };
  const ahead = [Math.sin(view.yaw * Math.PI / 180), -Math.cos(view.yaw * Math.PI / 180)];
  const body = /vec4 seen\(vec3 p\) \{ return ([^;]+); \}/.exec(SHADERS.TERRAIN_VERTEX)[1];
  const seen = compile('', [], ops).run;
  const through = (p) => seen(`gl_Position = ${body};`, { ...whole, p: p.map(f) }, ['gl_Position']).gl_Position;
  const { run } = compile('', [], { ...ops, seen: through });
  for (const name of names) {
    const placing = SHADERS[`${name}_VERTEX`].split('\n').filter((line) => /^\s*gl_Position = /.test(line) && /seen\(|camera/.test(line)).join('\n');
    assert.ok(placing, name);
    const lost = [];
    for (let away = 4; away < 40; away += 0.37) {
      const at = (back) => {
        const spot = [eye[0] + ahead[0] * (away + back), 3, eye[2] + ahead[1] * (away + back)].map(f);
        const { gl_Position: [, , deep, w] } = run(placing, { ...whole, spot, drawn: spot, rise: 1, here: 1 }, ['gl_Position']);
        return deep / w;
      };
      if (!(at(0) < at(0.008))) lost.push(Math.round(away * 100) / 100);
    }
    assert.deepEqual(lost, [], name);
  }
  assert.match(scene, /gl\.uniform3fv\(at\('origin'\), casting \? \[0, 0, 0\] : eye\);/);
});

// A camera can stand inside a modeled house and see its windows from behind, where hidden faces of one plane would flicker.
test('neither the glass, the leaf nor the reveals of an opening share a plane with its frame', () => {
  const F = wallFront([0, 0], [6, 0]);
  const hole = { s: 1, wide: 1.6, low: 0.9, high: 2.1 };
  const meshes = [windowIn(F, hole, 0, { frame: [0.6, 0.6, 0.6] }), doorIn(F, hole, 0, { color: [0.4, 0.2, 0.1] })];
  for (const mesh of meshes) {
    const tris = [];
    for (let i = 0; i < mesh.length; i += 30) {
      const spans = [0, 1, 2].map((a) => [0, 10, 20].map((o) => mesh[i + o + a])).map((v) => [Math.min(...v), Math.max(...v)]);
      tris.push({ spans, role: Math.floor(mesh[i + 9]) });
    }
    // The wall itself lies at no distance out.
    assert.deepEqual(tris.filter(({ spans: [, , [near, far]] }) => Math.abs(near) < 1e-4 && Math.abs(far) < 1e-4).map(({ role }) => role), []);
    // Only what stands in the opening itself: the sill and the head are on the wall.
    const inside = tris.filter(({ spans: [, [low, high]] }) => low >= hole.low && high <= hole.high);
    const shared = inside.flatMap((p, i) => inside.slice(i + 1).filter((q) => p.role !== q.role && [0, 1, 2].some((a) => p.spans[a][1] - p.spans[a][0] < 1e-6
      && q.spans[a][1] - q.spans[a][0] < 1e-6 && Math.abs(p.spans[a][0] - q.spans[a][0]) < 0.001
      && [0, 1, 2].filter((b) => b !== a).every((b) => Math.min(p.spans[b][1], q.spans[b][1]) - Math.max(p.spans[b][0], q.spans[b][0]) > 0.001))).map((q) => `${p.role} and ${q.role}`));
    assert.deepEqual([...new Set(shared)], []);
  }
});

// A branch written before the camera was measured from the eye would still name the old one, which no program has now.
test('no shader of the city but the sky\'s asks for a camera that carries city coordinates', () => {
  const asking = Object.entries(SHADERS).filter(([name, text]) => !name.startsWith('SKY_') && typeof text === 'string' && /\bcamera \*/.test(text)).map(([name]) => name);
  assert.deepEqual(asking, []);
});

test('field stone has programs of its own, through a fade as well, and goes with the rest where no surface is asked for', () => {
  const chunk = [{ array: 'wall', count: 12, cards: 3, rare: 3 }];
  const one = { body: chunk, far: undefined };
  const drawn = (cast = 0, then, more) => honored([[0, 0, 0]], true, cast, then, { one, ...more })[0].map((d) => [d.program, d.count, d.offset]);
  assert.deepEqual(drawn(), [['solid', 6, 0], ['stony', 3, 12], ['cutout', 3, 18]]);
  assert.deepEqual(drawn(0, undefined, { arrived: () => 0.5 }), [['cutout', 6, 0], ['cutout', 3, 18], ['stonyCutout', 3, 12]]);
  assert.deepEqual(honored([[0, 0, 0]], false, 1, "honor('body', 1);", { one: { body: chunk, caster: chunk } })[0].map((d) => [d.program, d.count]), [['caster', 9], ['cutout', 3]]);
  assert.deepEqual(drawn(0, "honor('body', 0, true);"), [['solid', 9, 0]]);
});

test('granite, which is cut off at the water, is painted by the program that can cut it, and only ledges have it', () => {
  const programs = (model) => honored([[0, 0, 0]], false, 0, "honor('body', 0);", { one: { model } })[0].map(({ program }) => program);
  assert.deepEqual(programs('ledge'), ['caster', 'caster']);
  assert.deepEqual(programs('pool'), ['solid', 'solid']);
  const granite = placed.filter((one) => Object.values(landmarkShapes(one)).flat().some(({ points }) => points.some((role, i) => i % 10 === 9 && role > 5.5 && role <= 7.5)));
  assert.ok(granite.length > 0);
  assert.deepEqual([...new Set(granite.map(({ model }) => model))], ['ledge']);
});

test('a crack is short angular runs from a corner, the foot or the top, thinning to nothing, and many walls have none', () => {
  const F = wallFront([0, 0], [6, 0]);
  const hole = { s: 2, wide: 1.2, low: 1, high: 2.2 };
  const walls = Array.from({ length: 60 }, (_, k) => standingAt([k * 13, k * 7], () => cracks(F, 0, { top: 3, holes: [hole], tone: [1, 1, 1] })));
  const quads = walls.map((w) => Array.from({ length: w.length / 60 }, (_, i) => Array.from({ length: 6 }, (__, k) => w.slice(i * 60 + k * 10, i * 60 + k * 10 + 3))));
  assert.ok(walls.filter((w) => !w.length).length > 15, 'many walls have none');
  assert.ok(Math.max(...quads.map((w) => w.length)) <= 60, 'few on a wall');
  quads.flat().forEach(([a, b, c, , , d]) => {
    const wide = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    assert.ok(wide(a, b) <= 0.0051 && wide(c, d) <= wide(a, b) + 1e-9, 'a hairline that only thins');
    assert.ok(Math.hypot(c[0] - a[0], c[1] - a[1]) < 0.11, 'short straight runs');
    [a, b, c, d].forEach(([x, y]) => {
      assert.ok(x > 0 && x < 6 && y > -0.01 && y < 3.01, `${x} ${y}`);
      assert.ok(!(x > 2.01 && x < 3.19 && y > 1.01 && y < 2.19), 'not across the opening');
    });
  });
  assert.ok(walls.some((w) => w.length), 'and some have one');
  assert.ok(new Set(walls.filter((w) => w.length).map(String)).size > 10, 'walls made alike in two places crack apart');
});

test('a crack runs on from where it starts and never comes back to it', () => {
  const F = wallFront([0, 0], [6, 0]);
  const hole = { s: 2, wide: 1.2, low: 1, high: 2.2 };
  const walls = Array.from({ length: 200 }, (_, k) => standingAt([k * 13, k * 7], () => cracks(F, 0, { top: 3, holes: [hole], tone: [1, 1, 1] })));
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4;
  walls.forEach((wall) => {
    const runs = Array.from({ length: wall.length / 60 }, (_, i) => {
      const [a, b, c, , , d] = Array.from({ length: 6 }, (__, k) => wall.slice(i * 60 + k * 10, i * 60 + k * 10 + 2));
      return { from: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], to: [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2] };
    });
    runs.forEach((run) => {
      let [back, long] = [run, 0];
      for (let step = 0; back; step++) {
        assert.ok(step < 40, 'a loop');
        long += Math.hypot(back.to[0] - back.from[0], back.to[1] - back.from[1]);
        const before = runs.find((one) => near(one.to, back.from));
        if (!before) break;
        back = before;
      }
      const away = Math.hypot(run.to[0] - back.from[0], run.to[1] - back.from[1]);
      assert.ok(away > 0.35 * long, `${away} of ${long}`);
    });
  });
});

test('no stain hangs from a sill or the eaves as a triangle of the mesh', () => {
  const items = streets.flatMap(({ items: all }) => all.filter(({ kind }) => kind === 'villa' || kind === 'rendered'));
  assert.ok(items.length > 20);
  const hung = items.flatMap((item) => {
    const mesh = DETAIL[item.kind](item);
    return Array.from({ length: mesh.length / 30 }, (_, i) => [0, 10, 20].map((k) => mesh.slice(i * 30 + k, i * 30 + k + 10))).filter((corners) => {
      // Plaster or concrete on an upright face: two corners level, the third well under them and between.
      const [p, q, low] = [...corners].sort((u, v) => v[1] - u[1]);
      if (p[9] < 16 || p[9] >= 20 || Math.abs(p[4]) > 0.01 || p[1] - q[1] > 1e-6 || q[1] - low[1] < 0.25) return false;
      const [x, z] = [q[0] - p[0], q[2] - p[2]];
      const wide = Math.hypot(x, z);
      const along = ((low[0] - p[0]) * x + (low[2] - p[2]) * z) / (wide * wide);
      return wide > 0.04 && wide < 0.3 && along > 0.1 && along < 0.9;
    });
  });
  assert.equal(hung.length, 0);
});

test('a window of a shed is set back into its wall, whichever way the ring is listed', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  [square, [...square].reverse()].forEach((path) => {
    const from = path.findIndex((p, i) => p[1] === 0 && path[(i + 1) % 4][1] === 0);
    const window = { from, at: 2, wide: 1.2, low: 1, high: 2.2, window: true };
    const { body } = streetscape({ items: [{ kind: 'shed', path, tall: 5, color: [1, 1, 0], roof: [1, 1, 1], surface: 'flat', details: [window] }] });
    const all = Array.from({ length: body.length / 10 }, (_, i) => body.slice(i * 10, i * 10 + 10));
    const start = path[from][0];
    const middle = start + Math.sign(path[(from + 1) % 4][0] - start) * 2.6;
    // The ring is the square from 0 to 10, so inward from the side along z = 0 is toward greater z.
    const glass = all.filter((c) => c[9] === DETAIL_ROLE.glass);
    assert.ok(glass.length && glass.every((c) => c[2] > 0.15 && c[2] < 0.25 && Math.abs(c[0] - middle) < 0.61), `glass of ${from}`);
    assert.ok(all.some((c) => c[9] === DETAIL_ROLE.timber && c[2] > 0.1 && Math.abs(c[0] - middle) < 0.7), 'a frame');
  });
});

test('nothing that Rua Apolinário or Rua Benedito Serrado plants stands before the street does', () => {
  const entries = placed.filter(({ id }) => /^tabatinga(Apolinario|Benedito)/.test(id));
  const plants = [...treesOf(entries), ...shrubsOf(entries), ...palmsOf(entries)];
  assert.ok(plants.length > 20);
  [1975, 2000].forEach((year) => assert.deepEqual(plants.filter(({ born }) => !(born > year)), [], `${year}`));
});

test('the tiles along a wall top overlap, differ one from the next, sit on mortar and are closed at both ends', () => {
  const F = wallFront([0, 0], [4, 0]);
  const made = corners(capping(F, 0, 4, 0, 2, [0.7, 0.34, 0.2], 0.14));
  const clay = made.filter((c) => c[9] === DETAIL_ROLE.tile);
  const mortar = made.filter((c) => c[9] === DETAIL_ROLE.concrete);
  assert.ok(new Set(clay.map((c) => `${c[6].toFixed(2)} ${c[7].toFixed(2)}`)).size > 30, 'lichen and clay of many tones');
  assert.ok(new Set(mortar.filter((c) => c[1] < 1.96).map((c) => c[1].toFixed(3))).size > 8, 'an uneven bed under the edge');
  [0.012, 3.988].forEach((x) => assert.ok(mortar.filter((c) => Math.abs(c[0] - x) < 1e-6).length >= 12, `plug at ${x}`));
  const starts = [...new Set(clay.filter((c) => Math.abs(c[3]) > 0.9).map((c) => c[0].toFixed(3)))];
  assert.ok(starts.length >= 10 && Number(starts[1]) < 4 / 11, 'each rides on the one before');
});

test('an air conditioner shows its fan and guard, two bent pipes and a drip stain that fades into the wall', () => {
  const F = wallFront([0, 0], [4, 0]);
  const tone = [0.8, 0.6, 0.4];
  const made = corners(conditioner(F, 1, 0, 2, tone));
  const stain = made.filter((c) => c[1] < 1.6 && c[9] === DETAIL_ROLE.plaster && c[6] < 0.9 && c[7] < c[6] * 0.8);
  assert.ok(stain.length > 0 && new Set(made.filter((c) => c[1] < 1.6).map((c) => c[6].toFixed(2))).size > 3, 'soft');
  assert.ok(made.some((c) => c[1] < 1.3 && Math.abs(c[6] - tone[0]) < 1e-9), 'its rim is the wall\'s own tone');
  const marked = made.filter((c) => c[1] < 1.63 && c[2] < 0.01 && c[6] !== 0.7 && c[9] === DETAIL_ROLE.plaster && c[8] <= tone[2] + 1e-9);
  const top = Math.max(...marked.map((c) => c[1]));
  assert.ok(marked.filter((c) => c[1] > top - 0.05).every((c) => Math.abs(c[6] - tone[0]) < 1e-9), 'no hard upper edge');
  assert.ok(made.filter((c) => Math.abs(Math.hypot(c[0] - 1.944, c[1] - 1.64) - 0.055) < 1e-6).length >= 16, 'a round collar where the pipes go in');
  assert.ok(new Set(made.filter((c) => c[0] > 1.1 && c[0] < 1.5 && c[1] > 2.05 && c[1] < 2.5).map((c) => c[2].toFixed(3))).size > 5, 'fan, blades and guard at their own depths');
});


test('a paving that ends on asphalt is broken up by sand that crosses the line, not sawn straight', () => {
  const sawn = streetscape({ items: [{ kind: 'paving', path: [[0, 0], [20, 0]], width: 6, color: [0.6, 0.6, 0.6], y: 0.1 }] });
  const ragged = streetscape({ items: [{ kind: 'paving', path: [[0, 0], [20, 0]], width: 6, color: [0.6, 0.6, 0.6], y: 0.1, ragged: ['end'] }] });
  const past = (mesh) => mesh.filter((_, i) => i % 10 === 0 && mesh[i] > 20.3);
  assert.equal(past(sawn.floor).length, 0);
  assert.ok(past(ragged.floor).length > 20);
  assert.ok(Math.max(...ragged.floor.filter((_, i) => i % 10 === 0)) < 22);
});

test('a ramp brings the end of a floor down, keeping what lies over what', () => {
  const end = { kind: 'ground', path: [[0, -2], [5, -2], [8, -2], [10, -2], [10, 2], [8, 2], [5, 2], [0, 2]], color: [0.5, 0.5, 0.5], y: 0.2 };
  const { floor } = streetscape({ items: [end, { kind: 'ramp', path: [[7, 0], [10, 0]], sink: 3, span: 3, drop: 0.18 }] });
  const heights = (from, to) => Array.from({ length: floor.length / 10 }, (_, i) => floor.slice(i * 10, i * 10 + 3)).filter((c) => c[0] >= from && c[0] <= to).map((c) => c[1]);
  assert.ok(heights(9.99, 10).every((h) => Math.abs(h - 0.02) < 1e-6));
  assert.ok(heights(0, 7).every((h) => h === 0.2), 'whole before the ramp');
});

test('the earth over an edge wanders across it, and is banked down where the floor ends above the ground', () => {
  const make = (more) => {
    const { body } = streetscape({ items: [{ kind: 'brim', path: [[0, 0], [12, 0]], y: 0.27, ...more }] });
    return Array.from({ length: body.length / 10 }, (_, i) => body.slice(i * 10, i * 10 + 10)).filter((c) => c[9] >= STREWN.soil && c[9] < STREWN.pavers);
  };
  const flat = make({});
  const core = flat.filter((c) => c[9] > STREWN.soil + 0.8);
  const middles = [...new Set(core.map((c) => c[0].toFixed(2)))].map((x) => { const own = core.filter((c) => c[0].toFixed(2) === x); return own.reduce((sum, c) => sum + c[2], 0) / own.length; });
  assert.ok(Math.max(...middles) - Math.min(...middles) > 0.2 && Math.max(...middles) - Math.min(...middles) < 0.6, 'uneven by a hand or two');
  assert.ok(flat.every((c) => Math.abs(c[1] - 0.274) < 1e-6));
  const bank = make({ low: 0.012 });
  const far = bank.filter((c) => c[9] < STREWN.soil + 0.1 && c[1] < 0.1);
  // Out is the left of the path: toward -z for one that runs along x.
  assert.ok(far.length && far.every((c) => c[2] < -0.2));
});

test('the back of a block wall is drawn as blocks with their joints, not as flat grainy cement', () => {
  const wall = DETAIL.blockwork({ path: [[0, 0], [3, 0]], high: 2, color: [0.5, 0.5, 0.5] });
  const rendered_ = DETAIL.blockwork({ path: [[0, 0], [3, 0]], high: 2, color: [0.5, 0.5, 0.5], rendering: true, worn: true });
  [wall, rendered_].forEach((mesh) => assert.ok(mesh.filter((_, i) => i % 10 === 9).filter((role) => role === DETAIL_ROLE.blocks).length >= 6));
});

test('a level block wall reaches the bed of its coping, so no sky shows under the tiles', () => {
  const wall = DETAIL.blockwork({ path: [[0, 0], [3, 0]], high: 2.2, color: [0.7, 0.7, 0.7] });
  const tops = wall.filter((_, i) => i % 10 === 9).map((role, i) => (role === DETAIL_ROLE.blocks ? wall[i * 10 + 1] : 0));
  assert.ok(Math.max(...tops) >= 2.24, `${Math.max(...tops)}`);
});

test('two walls at different places are not copies of each other, in their tiles or in their blocks', () => {
  [{}, { rendering: true, worn: true }].forEach((kind) => {
    const [near, far] = [0, 7].map((z) => DETAIL.blockwork({ path: [[0, z], [3, z]], high: 2.2, color: [0.6, 0.6, 0.6], ...kind }));
    ['tile', 'concrete'].forEach((role) => {
      // The coping is bedded in concrete too: only under it are the corners the blocks' own.
      const under = role === 'tile' ? Infinity : 1.9;
      const shape = (mesh, z) => mesh.filter((_, i) => i % 10 === 9).flatMap((r, i) => (r === DETAIL_ROLE[role] && mesh[i * 10 + 1] < under ? [`${mesh[i * 10].toFixed(3)},${mesh[i * 10 + 1].toFixed(3)},${(mesh[i * 10 + 2] - z).toFixed(3)}`] : [])).join();
      assert.notEqual(shape(near, 0), shape(far, 7), role);
    });
  });
});

test('a shed window is barred and its panes are not one flat color', () => {
  const made = streetscape({ items: [{ kind: 'shed', path: [[0, 0], [8, 0], [8, 6], [0, 6]], tall: 4.8, color: [0.6, 0.6, 0.6], roof: [0.2, 0.3, 0.4], details: [{ from: 0, at: 2, wide: 1.6, low: 1.6, high: 3.2, color: [0.3, 0.36, 0.38], surface: 'window' }] }] }).body;
  const tones = new Set();
  for (let i = 0; i < made.length; i += 10) if (made[i + 1] > 1.6 && made[i + 1] < 3.2 && made[i + 2] > 0.1) tones.add(made.slice(i + 6, i + 9).map((v) => v.toFixed(2)).join());
  assert.ok(tones.size >= 5, `${tones.size} tones behind the bars`);
});

test('a sown street carries no triangle that nothing can show', () => {
  // A wall reaching under the ground, and a single course of bricks just above it, whose bed has no thickness.
  const items = [{ kind: 'tiers', path: [[0, 0], [2, 0]], low: -1, high: 0.5 }, { kind: 'tiers', path: [[0, 3], [2, 3]], low: 0.02, high: 0.12 }];
  const triangles = (mesh) => Array.from({ length: mesh.length / 30 }, (_, k) => [0, 10, 20].map((o) => mesh.slice(k * 30 + o, k * 30 + o + 3)));
  const under = (tri) => Math.max(...tri.map((p) => p[1])) < -0.03;
  const empty = ([a, b, c]) => {
    const [u, v] = [b, c].map((p) => p.map((q, i) => q - a[i]));
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-9;
  };
  const low = (tri) => !empty(tri) && tri.every((p) => p[2] > 2 && p[1] >= 0 && p[1] < 0.3);
  const [built, sown] = [false, true].map((on) => triangles(streetscape({ items, sown: on }).body));
  assert.ok(built.some(under) && built.some(empty), 'as built there is something under the ground and something empty');
  assert.ok(!sown.some(under) && !sown.some(empty));
  assert.ok(built.some(low));
  assert.equal(sown.filter(low).length, built.filter(low).length, 'what is just above the ground stays');
});

test('the rubble at a wall foot is broken stone, none like the next', () => {
  const made = streetscape({ items: [{ kind: 'rubble', path: [[0, 0], [4, 0]] }] }).body;
  const heights = new Set();
  for (let i = 1; i < made.length; i += 10) if (made[i] > 0.05) heights.add(made[i].toFixed(3));
  assert.ok(heights.size > 100, `${heights.size} heights`);
  assert.ok(made.some((v, i) => i % 10 === 9 && v === DETAIL_ROLE.concrete), 'with grain');
});

test('a narrow door in a wall keeps its leaf behind its jambs and fills the gap it was left', () => {
  const made = corners(DETAIL.irondoor({ path: [[0, 0], [1.05, 0]] }));
  const F = wallFront([0, 0], [1.05, 0]);
  const front = Math.sign(F.at(0, 1, 0)[2]);
  const iron = made.filter((c) => c[9] !== DETAIL_ROLE.timber && c[1] > 0.3 && c[1] < 1.8 && c[7] > c[6] * 2);
  assert.ok(iron.length && iron.every((c) => c[2] * front < -0.015), 'the leaf stands back from the face');
  const jambs = made.filter((c) => c[9] === DETAIL_ROLE.timber);
  assert.ok(Math.min(...jambs.map((c) => c[0])) < 0.001 && Math.max(...jambs.map((c) => c[0])) > 1.049);
  assert.ok(jambs.some((c) => c[2] * front > 0.08));
});

test('a cut sea almond keeps a pale trunk, pale cut ends and shoots of broad leaves leaning the way it is told', () => {
  const made = corners(DETAIL.stump({ path: [[0, 0]], tall: 3.9, reach: [5, 0] }));
  // Only the trunk reaches the ground: limbs and shoots leave it higher up.
  assert.ok(made.filter((c) => c[1] < 0.5).every((c) => Math.hypot(c[0], c[2]) < 0.45));
  assert.ok(made.some((c) => c[9] === DETAIL_ROLE.concrete && c[1] < 0.3));
  assert.ok(made.filter((c) => c[9] === DETAIL_ROLE.timber && c[1] > 2.4).length >= 30, 'three cut ends');
  const leaves = made.filter((c) => isLeafCard(c, 0));
  assert.ok(leaves.length && leaves.every((c) => c[1] > 1.4), 'no leaf low on the trunk');
  assert.ok(leaves.filter((c) => c[0] > 0.8).length > 3 * leaves.filter((c) => c[0] < -0.8).length);
});

test('a refuse skip stands on its casters, clear of the ground but for them', () => {
  const made = corners(DETAIL.dumpster({ path: [[0, 0], [1.5, 0]] }));
  const body = made.filter((c) => c[9] === DETAIL_ROLE.timber);
  assert.ok(body.length && body.every((c) => c[1] >= 0.2 && c[1] <= 1.75 && Math.abs(c[2]) <= 0.95));
  assert.ok(made.every((c) => c[1] > -0.01));
});

test('a shrub in flower takes one color or a list of them, and refuses anything else out loud', () => {
  const made = (flower) => corners(shrub([0, 0], { cards: 200, flower, seed: 3 }));
  assert.ok([[0.9, 0.1, 0.1], [[0.9, 0.1, 0.1]], [[0.9, 0.1, 0.1], [0.9, 0.8, 0.1]]].every((flower) => made(flower).every((c) => c.every(Number.isFinite))));
  assert.throws(() => made([[0.9, 0.1]]), /flower/);
  assert.throws(() => made('red'), /flower/);
});

test('the school corner has a mesh of its own, and neither it nor Benedito Serrado comes near 20 MB', () => {
  const [corner, rest] = ['tabatingaEscolaCorner', 'tabatingaBenedito'].map((id) => streets.find((s) => s.id === id));
  assert.ok(corner.items.some((i) => i.kind === 'porch') && corner.items.some((i) => i.kind === 'pylon'));
  [corner, rest].forEach((one) => {
    const bytes = Object.values(landmarkShapes(one)).flat().reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
    assert.ok(bytes < 20e6, `${one.id} ${bytes}`);
  });
});

test('a moldy wall is thrown rough, on both faces', () => {
  const wall = (moldy) => corners(ALLEY.limewall({ path: [[0, 0], [3, 0]], high: 2.2, color: [0.64, 0.5, 0.25], old: true, moldy }));
  const rough = wall(true).filter((c) => c[9] === DETAIL_ROLE.roughcast);
  assert.ok(rough.some((c) => c[2] > 0) && rough.some((c) => c[2] < 0));
  assert.ok(!wall(false).some((c) => c[9] === DETAIL_ROLE.roughcast));
});

test('the school block has its ocher wall and pillared fence on the school side and houses only across the street', () => {
  const school = streets.find((s) => s.id === 'tabatingaEscola');
  const across = streets.find((s) => s.id === 'tabatingaPereira');
  assert.ok(school.sown && across.sown && school.from === 2021.15 && across.from === 2021.15);
  assert.ok(school.items.filter((i) => i.kind === 'limewall' && i.old).length >= 5);
  assert.equal(school.items.filter((i) => i.kind === 'irondoor').length, 1);
  assert.ok(school.items.filter((i) => i.kind === 'railing').length >= 8);
  // The one building on the school side is its own low range, seen over the wall only and so drawn light.
  assert.ok(school.items.filter((i) => i.kind === 'villa').every((i) => i.tall < 3.5 && i.light));
  assert.ok(across.items.some((i) => i.kind === 'villa') && across.items.some((i) => i.kind === 'limewall' && i.stripe));
});

test('a coped yard wall carries jointed slabs and the runs the rain draws under them', () => {
  const house = (coped) => corners(DETAIL.villa({ path: [[0, 0], [6, 0]], count: 1, part: 'back', style: { back: true, coped } }));
  const wall = (made) => made.filter((c) => c[9] >= DETAIL_ROLE.eaved && c[9] < DETAIL_ROLE.plaster);
  assert.ok(wall(house(true)).length > wall(house(false)).length);
  assert.ok(house(true).length > house(false).length, 'more than the one slab');
});

test('each of the two streets of the school block weighs under 20 MB, meshes and shapes together', () => {
  const weigh = (list) => list.reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
  Object.entries({
    'Manoel Pereira dos Santos': ['tabatingaEscola', 'tabatingaPereira', 'tabatingaEscolaBacks'],
    'Antônio M. de Oliveira Filho': ['tabatingaEscolaCorner'],
  }).forEach(([name, ids]) => {
    const list = ids.map((id) => streets.find((s) => s.id === id));
    const meshes = weigh(list.flatMap((one) => Object.values(landmarkShapes(one)).flat()));
    const sown = list.filter((one) => one.sown);
    const shapes = weigh([...new Set(sow(sown).map(({ name }) => name))].flatMap(shapeOf).map((points) => shareCorners(new Float32Array(points), 10)));
    assert.ok(meshes + shapes < 20e6, `${name}: ${meshes} ${shapes}`);
  });
});

test('each stretch of João Manoel weighs under 20 MB, meshes and shapes together', () => {
  const weigh = (list) => list.reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
  for (const id of ['tabatingaJoaoManoelSul', 'tabatingaJoaoManoelNorte', 'tabatingaJoaoManoelMeio', 'tabatingaJoaoManoelDezesseis']) {
    const one = streets.find((s) => s.id === id);
    const meshes = weigh(Object.values(landmarkShapes(one)).flat());
    const shapes = weigh([...new Set(sow([one]).map(({ name }) => name))].flatMap(shapeOf).map((points) => shareCorners(new Float32Array(points), 10)));
    assert.ok(one.sown && meshes + shapes < 20e6, `${id}: ${meshes} ${shapes}`);
  }
});

test('each entry of the road past the last bend weighs under 20 MB, meshes and shapes together', () => {
  const weigh = (list) => list.reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
  ['tabatingaLeste', 'tabatingaLesteRua', 'tabatingaLestePonte'].forEach((id) => {
    const one = streets.find((s) => s.id === id);
    const meshes = weigh(Object.values(landmarkShapes(one)).flat());
    const shapes = weigh([...new Set(sow([one]).map(({ name }) => name))].flatMap(shapeOf).map((points) => shareCorners(new Float32Array(points), 10)));
    assert.ok(one.sown && meshes + shapes < 20e6, `${id}: ${meshes} ${shapes}`);
  });
});

test('a face shut against a larger one is left out, and the two faces of a sheet stay', () => {
  const at = (mesh) => mesh.length / 30;
  const wall = quad([0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [1, 1, 1, 0]);
  const back = quad([0.5, 0.5, 0], [0.5, 0.8, 0], [0.8, 0.8, 0], [0.8, 0.5, 0], [1, 1, 1, 0]);
  const sheet = [...quad([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [1, 1, 1, 0]), ...quad([0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0, 1], [1, 1, 1, 0])];
  assert.equal(at(unburied([...wall, ...back])), at(wall));
  assert.equal(at(unburied(sheet)), at(sheet));
  // Beside the wall, in its plane but not on it, a face that looks the other way is seen.
  assert.equal(at(unburied([...wall, ...back.map((v, i) => (i % 10 === 0 ? v + 5 : v))])), at(wall) + at(back));
});

test('the balusters of a street at its weight share their corners and keep their moldings', () => {
  const made = (on) => leanly(on, () => lathe([0, 0, 0], BALUSTER, 8, [1, 1, 1, 0]));
  const stored = (mesh) => shareCorners(new Float32Array(mesh), 10).points.length / 10;
  assert.equal(made(true).length, made(false).length);
  assert.ok(stored(made(true)) < stored(made(false)) * 0.65, `${stored(made(true))} of ${stored(made(false))}`);
  assert.ok(stored(made(true)) >= 8 * 2 * (BALUSTER.length - 1), 'one ring at each side of each molding');
});

test('the house backs that look onto the school block lots have openings, a lawn and blades', () => {
  // The houses with a range built against them have no yard.
  const rows = streets.find((s) => s.id === 'tabatingaPereira').items.filter((i) => i.kind === 'villa' && i.style.back);
  assert.ok(rows.length >= 3);
  rows.forEach((row) => {
    assert.ok(backsOf(row).every(({ list }) => list.some((o) => o.kind === 'door')));
    assert.ok(streetscape({ items: [row] }).floor.length > 0 && yardBlades(row).length > 100);
  });
});

test('the lumps of roughcast are drawn near the eye and left out of the plain build and of far walls', () => {
  const relief = (plain) => expand(SHADERS.LANDMARK_FRAGMENT, plain);
  const body = (source, name) => source.match(new RegExp(`\\nfloat ${name}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}`))[1];
  assert.match(body(relief(false), 'relief'), new RegExp(`${DETAIL_ROLE.roughcast.toFixed(5)}.*return roughcast\\(`));
  assert.match(body(relief(false), 'roughcast'), /if \(big \+ fine <= 0\.0\) return broad;/);
  assert.match(body(relief(false), 'roughcast'), /n = normalize\(n - along \* slope\.x - across \* slope\.y\);/);
  ['roughcast', 'trowelled'].forEach((name) => assert.doesNotMatch(body(relief(true), name), /noise/));
});

test('a moldy wall is washed darker and greener along its top than a dry one', () => {
  const top = (moldy) => {
    const made = corners(ALLEY.limewall({ path: [[0, 0], [6, 0]], high: 2.2, color: [0.64, 0.5, 0.25], old: true, moldy, seed: 9 })).filter((c) => Math.abs(c[1] - 2.2) < 1e-6 && Math.abs(Math.abs(c[2]) - 0.11) < 1e-6);
    return [6, 7, 8].map((k) => made.reduce((sum, c) => sum + c[k], 0) / made.length);
  };
  const [dry, damp] = [top(false), top(true)];
  assert.ok(damp[0] < dry[0] * 0.85, `${damp[0]} of ${dry[0]}`);
  assert.ok(damp[1] / damp[0] > (dry[1] / dry[0]) * 1.05);
});

test('a painted stripe runs under the top of a wall on both of its faces', () => {
  const blue = [0.16, 0.33, 0.6];
  const made = corners(ALLEY.limewall({ path: [[0, 0], [4, 0]], high: 2.05, color: [0.93, 0.93, 0.9], stripe: blue }))
    .filter((c) => blue.every((v, i) => Math.abs(c[6 + i] - v) < 1e-6));
  assert.ok(made.some((c) => c[2] > 0.11) && made.some((c) => c[2] < -0.11));
  assert.deepEqual(extent(made, 1).map((y) => +y.toFixed(2)), [1.81, 1.95]);
});

test('a no parking sign is crossed from corner to corner in red, or by a level dark bar where it says so', () => {
  const bar = (mark) => detail({ kind: 'noParking', path: [[0, 0]], post: false, mark }).filter((c) => c[2] < -0.2);
  const height = (made) => extent(made, 1)[1] - extent(made, 1)[0];
  assert.ok(height(bar(true)) < 0.1, `${height(bar(true))}`);
  assert.ok(height(bar(false)) > 0.4, `${height(bar(false))}`);
});

test('the refuse skip is weathered: rust and mud at its foot, its paint uneven above', () => {
  const sheet = corners(DETAIL.dumpster({ path: [[0, 0], [1.5, 0]] })).filter((c) => c[9] === DETAIL_ROLE.timber);
  const brown = (c) => c[6] > c[8];
  const low = sheet.filter((c) => c[1] < 0.3);
  assert.ok(low.filter(brown).length > low.length * 0.3, `${low.filter(brown).length} of ${low.length}`);
  assert.ok(sheet.filter((c) => c[1] > 0.6 && !brown(c)).length > sheet.length * 0.2);
  assert.ok(new Set(sheet.map((c) => c.slice(6, 9).map((v) => v.toFixed(2)).join())).size > 300);
});

test('rust runs up the foot of the iron door', () => {
  const rust = corners(DETAIL.irondoor({ path: [[0, 0], [1.05, 0]] })).filter((c) => Math.abs(c[6] - 0.34) < 1e-6 && Math.abs(c[7] - 0.17) < 1e-6);
  assert.ok(rust.length >= 30);
  assert.ok(rust.every((c) => c[1] < 0.4));
});

test('the bark left on the cut sea almond lies in patches and pores of their own shades', () => {
  const skin = [0.5, 0.47, 0.41];
  const made = corners(DETAIL.stump({ path: [[0, 0]], tall: 3.9, reach: [5, 0] })).filter((c) => c[9] === DETAIL_ROLE.concrete);
  const shades = made.map((c) => c[6] / skin[0]).filter((k, i) => Math.abs(made[i][7] / skin[1] - k) < 1e-3);
  assert.ok(shades.filter((k) => Math.abs(k - 0.62) < 1e-3).length > 100, 'pores');
  assert.ok(new Set(shades.map((k) => k.toFixed(2))).size > 15, 'patches');
});

test('a list of flower colors gives one shrub one of them and another shrub another', () => {
  const colors = [[0.9, 0.1, 0.1], [0.9, 0.8, 0.1]];
  const worn = new Set(Array.from({ length: 12 }, (_, seed) => colors.findIndex((color) => corners(shrub([0, 0], { cards: 200, flower: colors, seed })).some((c) => Math.abs(c[7] - color[1]) < 1e-6 && Math.abs(c[6] - color[0]) < 1e-6))));
  assert.deepEqual([...worn].sort(), [0, 1]);
});

test('a face is kept when a larger one shuts only its middle', () => {
  const small = quad([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0], [1, 1, 1, 0]);
  const strip = quad([0.4, -1, 0], [0.9, -1, 0], [0.9, 2, 0], [0.4, 2, 0], [1, 1, 1, 0]);
  assert.equal(unburied([...small, ...strip]).length, small.length + strip.length);
});

test('an old wall takes the color asked of its cast slabs, warm ones beside warm yard walls', () => {
  const top = (slab) => corners(ALLEY.limewall({ path: [[0, 0], [3, 0]], high: 1.6, color: [0.7, 0.7, 0.7], old: true, slab })).filter((c) => c[1] > 1.63);
  const warmth = (made) => made.reduce((sum, c) => sum + c[6] / c[8], 0) / made.length;
  assert.ok(warmth(top([0.68, 0.6, 0.46])) > 1.3);
  assert.ok(warmth(top()) < 1.05);
});

test('the far form of a house row and of the skip keeps its openings and drops what is a speck from afar', () => {
  const row = { kind: 'villa', path: [[0, 0], [9, 0]], count: 1, light: true, style: { back: true, coped: true, dressed: true, balcony: false, planting: [], openings: [{ s: 1, wide: 1.3, low: 1, high: 2.2 }], roof: { color: [0.6, 0.3, 0.2], rise: 1.4 } } };
  const skip = { kind: 'dumpster', path: [[0, 0], [2.4, 0]], light: true };
  [row, skip].forEach((item) => assert.ok(DETAIL[item.kind]({ ...item, afar: true }).length < 0.7 * DETAIL[item.kind](item).length, item.kind));
  // Glass still stands in the window from afar.
  // Set back from the front only, which stands on z 0: the windows of the back are a house deep behind it.
  const glass = corners(DETAIL.villa({ ...row, afar: true, part: 'walls' })).filter((c) => Math.abs(Math.abs(c[2]) - 0.12) < 0.001 && c[6] < 0.2 && c[8] > c[6]);
  assert.equal(glass.length, 6);
});

test('the far shape of a sown street takes the farther forms, and that of a finished street does not', () => {
  const row = { kind: 'villa', path: [[0, 0], [9, 0]], count: 1, style: { back: true, coped: true, dressed: true, balcony: false, planting: [], openings: [{ s: 1, wide: 1.3, low: 1, high: 2.2 }, { s: 4, wide: 1.3, low: 1, high: 2.2 }], roof: { color: [0.6, 0.3, 0.2], rise: 1.4 } } };
  const far = (sown) => streetscape({ items: [row], sown }).far.length;
  assert.ok(far(true) < 0.7 * far(false), `${far(true)} of ${far(false)}`);
});

test('the two streets north of the school hide only the eight footprints their models stand on', () => {
  const north = ['tabatingaNorteTravessa', 'tabatingaNorteBeco'].map((id) => streets.find((s) => s.id === id));
  assert.ok(north.every((s) => s.sown));
  north.forEach((one) => {
    const bytes = Object.values(landmarkShapes(one)).flat().reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
    assert.ok(bytes < 20e6, `${one.id} ${bytes}`);
  });
  const gone = hidden(north);
  assert.equal(gone.length, 8);
  const houses = north.flatMap((s) => [...of(s.id, 'villa'), ...of(s.id, 'flats')]);
  // Within a house's depth of the middle of a model, so that nothing is cleared where no model stands.
  const far = gone.map((i) => [i, Math.round(Math.min(...houses.map(({ path }) => distance(spots[i], path))))]).filter(([, d]) => d >= 15);
  assert.deepEqual(far, []);
});

const side = (p, q, r) => (q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]);
const covers = ([i, j, k], p) => { const d = [side(i, j, p), side(j, k, p), side(k, i, p)]; return d.every((n) => n >= 0) || d.every((n) => n <= 0); };
const floorsOf = (s, kinds) => s.items.filter((i) => kinds.includes(i.kind)).flatMap((i) => triangles(stood(s, shaped(i).floor)));

// A roof seen from the road must not show daylight under it: past a gate or on the cap of a wall aside, each of its four
// sides stands over a wall.
test('every roof of the road past the last bend stands over closed walls', () => {
  const own = streets.filter((s) => s.id.startsWith('tabatingaLeste'));
  const lines = own.flatMap((s) => s.items.filter((i) => ['limewall', 'rendered', 'boards', 'pickets', 'palings', 'sliding', 'stones'].includes(i.kind))
    .map((i) => ({ kind: i.kind, a: [i.path[0][0] + s.x, i.path[0][1] + s.z], b: [i.path.at(-1)[0] + s.x, i.path.at(-1)[1] + s.z] })));
  const roofs = own.flatMap((s) => s.items.filter((i) => i.kind === 'hip').map((i) => ({ half: i.half, a: [i.path[0][0] + s.x, i.path[0][1] + s.z], b: [i.path[1][0] + s.x, i.path[1][1] + s.z] })));
  const closed = roofs.filter(({ a, b, half }) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u, v] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const at = (s, o) => [a[0] + u * s - v * o, a[1] + v * s + u * o];
    const gate = lines.some((w) => ['sliding', 'palings', 'pickets', 'stones'].includes(w.kind) && away(at(long / 2, 0), w.a, w.b) < 0.8
      && Math.abs((w.b[0] - w.a[0]) * u + (w.b[1] - w.a[1]) * v) > 0.9 * Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]));
    if (gate) return false;
    const sides = [[at(long / 2, half), 'front'], [at(long / 2, -half), 'back'], [at(0, 0), 'end'], [at(long, 0), 'end']];
    sides.forEach(([p, side]) => assert.ok(lines.some((w) => away(p, w.a, w.b) < 0.65), `open ${side} under the roof at ${a.map((c) => c.toFixed(1))}`));
    return true;
  });
  assert.ok(closed.length >= 2);
});

// Floors millimeters apart break into shards on screen. A point 3 cm inside a triangle of one floor, so that joins and
// the rounding of places do not count, must not lie on another within 2 cm of its height.
test('the road past the last bend has one floor to a place', () => {
  const own = streets.filter((s) => s.id.startsWith('tabatingaLeste'));
    // Single blocks are laid over a paving, and the asphalt that comes out of the map's road over the earth.
  const laidOver = (item) => item.kind === 'setts' || (item.surface === 'asphalt' && item.fray);
  const floors = own.flatMap((s) => s.items.flatMap((item, n) => (laidOver(item) ? [] : triangles(stood(s, shaped(item).floor)).map((t) => ({ t, name: `${item.kind} ${n}` })))));
  assert.ok(floors.length > 100);
  const deep = ([x, z], t) => {
    const turn = Math.sign((t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]));
    return turn !== 0 && t.every((a, i) => {
      const b = t[(i + 1) % 3];
      return turn * ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) > 0.03 * Math.hypot(b[0] - a[0], b[2] - a[2]);
    });
  };
  const STEP = 0.31;
  const seen = new Map();
  const shared = new Set();
  floors.forEach(({ t, name }, k) => {
    const [xs, zs] = [t.map((c) => c[0]), t.map((c) => c[2])];
    for (let i = Math.ceil(Math.min(...xs) / STEP); i * STEP <= Math.max(...xs); i++) for (let j = Math.ceil(Math.min(...zs) / STEP); j * STEP <= Math.max(...zs); j++) {
      const p = [i * STEP, j * STEP];
      if (!deep(p, t)) continue;
      const key = `${i} ${j}`;
      const under = seen.get(key) ?? seen.set(key, []).get(key);
      under.filter((o) => o.k !== k && Math.abs(o.y - t[0][1]) < 0.02).forEach((o) => shared.add(`${o.name} and ${name} at ${p[0].toFixed(1)},${p[1].toFixed(1)}`));
      under.push({ k, y: t[0][1], name });
    }
  });
  assert.equal(shared.size, 0, [...shared].slice(0, 12).join('; '));
});

test('a road of the map drawn narrower is covered from side to side and from end to end', () => {
  const floors = streets.flatMap((s) => floorsOf(s, ['paving', 'ground', 'track']));
  // Every stretch of the map that some street narrows, not one to a street.
  const narrowed = roads.filter((r) => halfFor(r) !== r.half);
  assert.ok(narrows.length && narrowed.length);
  const bare = narrowed.flatMap(({ a, b, half }) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [u, v] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const near = floors.filter((t) => t.some((c) => away([c[0], c[2]], a, b) < 15));
    const open = [];
    for (let t = 0; t <= long; t += 0.25) {
      for (let o = -half; o <= half; o += 0.25) {
        const p = [a[0] + u * t + v * o, 0, a[1] + v * t - u * o];
        if (!near.some((three) => covers(three, p))) open.push(`${p[0].toFixed(1)},${p[2].toFixed(1)}`);
      }
    }
    return open;
  });
  assert.deepEqual(bare, []);
});

test('no earth of one street lies over the paving of another, around the streets north of the school', () => {
  const north = streets.filter((s) => /^tabatingaNorte/.test(s.id));
  const close = streets.filter((s) => north.some((n) => Math.hypot(n.x - s.x, n.z - s.z) < 150));
  const laid = close.map((s) => ({ s, paving: floorsOf(s, ['paving']), earth: floorsOf(s, ['ground']) }));
  const over = north.flatMap((n) => laid.filter(({ s }) => s !== n).flatMap((other) => {
    const own = laid.find(({ s }) => s === n);
    return [[own, other], [other, own]].flatMap(([over_, under]) => {
      const earth = over_.earth.filter((t) => t.some((c) => under.paving.length && Math.hypot(c[0] - n.x, c[2] - n.z) < 80));
      return under.paving.flatMap((t) => {
        const middle = [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
        return earth.some((e) => e[0][1] > middle[1] && covers(e, middle)) ? [`${over_.s.id} over ${under.s.id} ${(middle[0] - n.x).toFixed(1)},${(middle[2] - n.z).toFixed(1)}`] : [];
      });
    });
  }));
  assert.deepEqual(over.slice(0, 12), []);
});

test('a long lamp arm ends over the street, from a pole on either side of it', () => {
  // The lamp is what stands highest and farthest from the foot of its pole.
  const head = (item) => {
    const [x, z] = item.path[0];
    const far = corners(shaped(item).body).filter((c) => c[1] > item.tall - 0.6 && Math.hypot(c[0] - x, c[2] - z) > 2.4);
    assert.ok(far.length);
    return [0, 2].map((k) => far.reduce((sum, c) => sum + c[k], 0) / far.length);
  };
  // A street along x, with a pole four meters off on each side, turned toward it.
  [[4, 270], [-4, 90]].forEach(([side, turn]) => {
    const [x, z] = head({ kind: 'pylon', path: [[0, side]], turn, tall: 9, wood: true, lamp: true, arm: true, transformer: false });
    assert.ok(Math.abs(z) < 1.5 && Math.abs(x) < 0.3, `${x} ${z}`);
  });
  const armed = streets.flatMap((s) => s.items.filter((i) => i.kind === 'pylon' && i.arm).map((i) => [s, i]));
  assert.ok(armed.length);
  armed.forEach(([s, item]) => {
    const [foot, lamp] = [item.path[0], head(item)].map(([a, b]) => [s.x + a, s.z + b]);
    const off = (p) => Math.min(...roads.map((r) => away(p, r.a, r.b)));
    assert.ok(off(lamp) < off(foot) - 2, `${s.id} ${off(foot)} ${off(lamp)}`);
  });
});

test('field stone goes just before the cards, to be drawn by the one program that knows it', () => {
  const points = new Float32Array([1, DETAIL_ROLE.plaster, DETAIL_ROLE.stone, LEAF_CARD, DETAIL_ROLE.boulder].flatMap((role) => [0, 0, 0, 0, 1, 0, 0, 0, 0, role]));
  const sorted = cardsLast({ points, order: Uint16Array.of(2, 2, 2, 3, 3, 3, 1, 1, 1, 4, 4, 4) }, 10, isLeafCard, isStone);
  assert.deepEqual([...sorted.order], [1, 1, 1, 2, 2, 2, 4, 4, 4, 3, 3, 3]);
  assert.deepEqual([sorted.cards, sorted.rare], [3, 6]);
  assert.match(LANDMARK_FRAGMENT, /#ifdef STONE\n {2}if [^\n]*return fieldstone\([^\n]*\n#endif/);
});

// The floors of the streets are drawn by a program with what only walls and plants reach left out, so a surface laid on one
// has to be one that program paints: plain, the lawn, pavers, concrete, sand, soil, slabs, beaten earth, cobbles, asphalt
// and the loose and strewn grounds.
const onFloor = (role) => role === 0 || (role >= LAWN_ROLE && role <= SURFACE.sand + 0.25) || (role >= DETAIL_ROLE.concrete && role < 19.7)
  || (role >= DETAIL_ROLE.asphalt - 0.02 && role <= 21.1) || (role >= LOOSE && role <= STREWN.pavers + 1)
  || (role >= STREWN.asphalt && role <= STREWN.asphalt + 1);

test('no street lays on its floor a surface the floor program leaves out', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url)));
  const streets = placeLandmarks(read('landmarks.json'), read('city.json')).filter((one) => one.model === 'street');
  assert.ok(streets.length > 0);
  for (const one of streets) {
    const laid = corners(streetscape(one).floor);
    // What the floor program paints of a cast or beaten floor is what it looks like lying down.
    assert.ok(laid.every((c) => !(c[9] > 15.5 && c[9] < 20.5) || Math.abs(c[4]) > 0.7), `${one.id} stands a cast floor up`);
    const roles = new Set(laid.map((c) => c[9]));
    assert.deepEqual([...roles].filter((role) => !onFloor(role)), [], one.id);
  }
});

// Whether the straight line from p to q goes through a triangle of the mesh.
const pierces = (mesh, p, q) => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d = sub(q, p);
  for (let i = 0; i < mesh.length; i += 30) {
    const [a, b, c] = [0, 10, 20].map((k) => [mesh[i + k], mesh[i + k + 1], mesh[i + k + 2]]);
    const [e, f] = [sub(b, a), sub(c, a)];
    const h = cross(d, f);
    const det = dot(e, h);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(p, a);
    const u = dot(s, h) / det;
    const g = cross(s, e);
    const v = dot(d, g) / det;
    const t = dot(f, g) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1) return true;
  }
  return false;
};

test('every warehouse and house of João Manoel is closed under its roof, ends and back as the front', () => {
  const list = json('landmarks.json');
  const streets = placed.filter((_, i) => list[i].id.startsWith('tabatingaJoaoManoel'));
  let [sheds, skewed] = [0, 0];
  for (const one of streets) {
    const mesh = streetscape(one).body;
    for (const { path: [a, b], half, tall } of one.items.filter((i) => i.kind === 'gable')) {
      sheds += 1;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const own = ([x, z]) => [(x - a[0]) * dx + (z - a[1]) * dz, -(x - a[0]) * dz + (z - a[1]) * dx];
      const at = (s, out, y) => [a[0] + dx * s - dz * out, y, a[1] + dz * s + dx * out];
      // The outline under this roof, as its walls draw it: an end may stand on the skew, short of where the roof begins.
      // A neighbor's lower wall is none of this roof's.
      const outline = one.items.filter((i) => (i.kind === 'limewall' || i.kind === 'rendered') && i.high >= tall - 0.5).map((i) => i.path.map(own))
        .filter((ends) => ends.every(([s, out]) => s > -4.5 && s < long + 0.5 && Math.abs(out) < half + 0.5));
      assert.ok(outline.length >= 4);
      const off = ([s, out], [[s0, o0], [s1, o1]]) => {
        const k = Math.max(0, Math.min(1, ((s - s0) * (s1 - s0) + (out - o0) * (o1 - o0)) / ((s1 - s0) ** 2 + (o1 - o0) ** 2)));
        return Math.hypot(s - s0 - (s1 - s0) * k, out - o0 - (o1 - o0) * k);
      };
      outline.forEach((wall) => wall.forEach((end) => assert.ok(outline.some((other) => other !== wall && off(end, other) < 0.45), `the outline is open at ${end}`)));
      for (const [[s0, o0], [s1, o1]] of outline) {
        const run = Math.hypot(s1 - s0, o1 - o0);
        const [ns, no] = [(0.5 * (o1 - o0)) / run, (-0.5 * (s1 - s0)) / run];
        for (const y of [1, tall - 0.12]) {
          for (const k of [0.12, 0.5, 0.88]) {
            const [s, out] = [s0 + (s1 - s0) * k, o0 + (o1 - o0) * k];
            assert.ok(pierces(mesh, at(s + ns, out + no, y), at(s - ns, out - no, y)), `open at ${y} through ${s.toFixed(1)}, ${out.toFixed(1)}`);
          }
        }
        // What lies between a skewed end and the start of the roof is lidded, with no sliver left along the wall.
        if (Math.abs(s1 - s0) > 1 && Math.abs(o1 - o0) > 1) {
          skewed += 1;
          for (let k = 0.02; k < 0.99; k += 0.03) {
            const [s, out] = [s0 + (s1 - s0) * k, o0 + (o1 - o0) * k];
            for (let on = s + 0.04; on < -0.02; on += 0.08) assert.ok(pierces(mesh, at(on, out, tall + 3), at(on, out, tall - 0.6)), `no lid at ${on.toFixed(2)}, ${out.toFixed(2)}`);
          }
        }
      }
    }
  }
  // The warehouse the marina's shed already stands for has no roof of its own.
  assert.equal(sheds, 16);
  assert.ok(skewed >= 1, 'no skewed end was found under any roof');
});

test('an awning stands on posts only when asked, and a bollard takes its color and height', () => {
  const awning = { path: [[0, 0], [8, 0]], out: 3, tall: 3, color: [0.3, 0.3, 0.3] };
  const low = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => mesh[i * 10 + 1]).filter((y) => y < 0).length;
  assert.equal(low(ALLEY.awning(awning)), 0);
  assert.ok(low(ALLEY.awning({ ...awning, posts: true })) >= 6 * 6);
  const yellow = [0.85, 0.66, 0.08];
  const mesh = streetscape({ items: [{ kind: 'bollards', path: [[0, 0], [10, 0]], every: 4, tall: 1.15, color: yellow }] });
  const corners = Array.from({ length: mesh.body.length / 10 }, (_, i) => mesh.body.slice(i * 10, i * 10 + 10));
  assert.ok(Math.abs(Math.max(...corners.map((v) => v[1])) - 1.15) < 1e-4);
  assert.ok(corners.every((v) => yellow.every((c, k) => Math.abs(v[6 + k] - c) < 1e-4)));
});

test('what is painted or worn on the walls of João Manoel lies 0 to 5 cm in front of the face of its wall', () => {
  const list = json('landmarks.json');
  for (const one of placed.filter((_, i) => list[i].id.startsWith('tabatingaJoaoManoel'))) {
    const walls = one.items.filter((i) => i.kind === 'limewall' || i.kind === 'rendered').map(({ kind, path: [a, b] }) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { a, long, dir: [(b[0] - a[0]) / long, (b[1] - a[1]) / long], face: kind === 'limewall' ? 0.11 : 0.1 };
    });
    const worn = one.items.map((item, i) => [item, i]).filter(([item]) => ['weathered', 'spalls', 'scrawl', 'emblem'].includes(item.kind));
    const seen = new Set();
    for (const [item, i] of worn) {
      const mesh = streetscape({ items: [item], x: one.x, z: one.z }).body;
      assert.ok(mesh.length > 0, `${i} ${item.kind} draws nothing`);
      seen.add(item.kind);
      for (let k = 0; k < mesh.length; k += 10) {
        const [x, z] = [mesh[k], mesh[k + 2]];
        const on = walls.some(({ a, long, dir: [dx, dz], face }) => {
          const along = (x - a[0]) * dx + (z - a[1]) * dz;
          const out = (x - a[0]) * dz - (z - a[1]) * dx;
          return along > -0.06 && along < long + 0.06 && out > face - 1e-3 && out < face + 0.05;
        });
        assert.ok(on, `${i} ${item.kind} leaves its wall at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
    assert.ok(seen.has('weathered') && seen.size >= 2, `${[...seen]}`);
  }
});

test('a frayed end of paving goes on across its whole width, thinning to nothing, with its tone run toward the road it meets', () => {
  const paving = { kind: 'paving', path: [[0, 0], [10, 0], [20, 0]], width: 8, color: [0.5, 0.5, 0.5], to: [0.2, 0.2, 0.2], ease: 12, surface: 'asphalt', y: 0.11, fray: ['end'], reach: 8 };
  const corners_ = corners(streetscape({ items: [paving] }).floor);
  const frayed_ = corners_.filter((c) => c[9] >= STREWN.asphalt);
  assert.ok(Math.abs(Math.min(...frayed_.map((c) => c[0])) - 20) < 1e-3 && Math.abs(Math.max(...frayed_.map((c) => c[0])) - 28) < 1e-3);
  const cover = (from, to) => { const own = frayed_.filter((c) => c[0] >= from && c[0] <= to).map((c) => c[9] - STREWN.asphalt); return own.reduce((sum, v) => sum + v, 0) / own.length; };
  assert.ok(cover(20, 20.01) > 0.97 && cover(20, 22) > 0.7 && cover(26, 28) < 0.2);
  // No part of the width is left out, and no station of the fray is narrower than the paving.
  for (let x = 20; x <= 28; x += 0.5) {
    const out = frayed_.filter((c) => Math.abs(c[0] - x) < 1e-3).map((c) => c[2]);
    assert.ok(Math.abs(Math.max(...out) - Math.min(...out) - 8) < 1e-3, `narrow at ${x}`);
  }
  const tone = (x) => { const own = corners_.filter((c) => Math.abs(c[0] - x) < 0.5 && Math.abs(c[2]) < 2); return own.reduce((sum, c) => sum + c[6], 0) / own.length; };
  assert.ok(tone(0) > 0.42 && tone(28) < 0.25);
});

test('the blocks that give way one by one sit on the lattice of their paving and thin toward the far end', () => {
  const item = { kind: 'setts', path: [[0, 0], [2, 0]], width: 4, color: [0.5, 0.5, 0.5], paving: 'cobbles', kept: [1, 0], y: 0.27, grass: true };
  const { floor, body } = streetscape({ items: [item] });
  const centers = Array.from({ length: floor.length / 30 }, (_, i) => floor.slice(i * 30, i * 30 + 3));
  centers.forEach(([x, , z]) => assert.ok(Math.abs(x / 0.13 - Math.round(x / 0.13)) < 1e-6 && Math.abs(z / 0.225 - Math.round(z / 0.225)) < 1e-6));
  assert.ok(centers.filter(([x]) => x < 0.7).length > 3 * centers.filter(([x]) => x > 1.3).length);
  assert.ok(body.length > 0, 'grass where blocks have gone');
});

test('the sides of a paving with a rim take the tone of what lies beside it', () => {
  const tones = (rim) => corners(streetscape({ items: [{ kind: 'paving', path: [[0, 0], [10, 0]], width: 4, color: [0.3, 0.2, 0.1], surface: 'soil', damp: true, y: 0.27, rim }] }).floor).filter((c) => Math.abs(Math.abs(c[2]) - 2) < 1e-6).map((c) => c[6]);
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  assert.ok(mean(tones([0.6, 0.5, 0.4])) > 1.5 * mean(tones()));
});

test('a paving of blocks or of wet earth frays past its end as one of asphalt does', () => {
  [{ surface: 'cobbles' }, { surface: 'soil', damp: true }].forEach((more) => {
    const paving = { kind: 'paving', path: [[0, 0], [10, 0]], width: 4, color: [0.5, 0.4, 0.3], y: 0.27, fray: ['end'], reach: 4, ...more };
    const frayed_ = corners(streetscape({ items: [paving] }).floor).filter((c) => c[9] >= STREWN.soil && c[9] <= STREWN.soil + 1);
    assert.ok(Math.abs(Math.max(...frayed_.map((c) => c[0])) - 14) < 1e-3, more.surface);
  });
});

test('rubbish bags sit on the ground and no higher than a person’s knee and hip', () => {
  const body = streetscape({ items: [{ kind: 'bags', path: [[0, 0]] }] }).body;
  const heights = Array.from({ length: body.length / 10 }, (_, i) => body[i * 10 + 1]);
  assert.ok(Math.min(...heights) >= 0 && Math.max(...heights) > 0.6 && Math.max(...heights) < 1.1);
});

test('no wall or roof of João Manoel stands inside a shed or under a roof of another street', () => {
  const ours = streets.filter((s) => s.id.startsWith('tabatingaJoaoManoel'));
  const solids = ours.flatMap((s) => s.items.flatMap((item) => {
    const half = item.kind === 'gable' ? item.half : ['limewall', 'rendered'].includes(item.kind) ? 0.12 : 0;
    if (!half) return [];
    const [a, b] = item.path.map(([x, z]) => [s.x + x, s.z + z]);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [{ a, dir: [(b[0] - a[0]) / long, (b[1] - a[1]) / long], long, half, top: item.kind === 'gable' ? item.tall + item.rise : item.high }];
  }));
  const near = ([x, z]) => solids.some(({ a }) => Math.hypot(x - a[0], z - a[1]) < 60);
  const others = streets.filter((s) => !ours.includes(s)).flatMap((s) => s.items
    .filter((item) => ['shed', 'gable'].includes(item.kind) && item.path.some(([x, z]) => near([s.x + x, s.z + z])))
    .flatMap((item) => corners(shaped(item).body).map(([x, y, z]) => [s.x + x, y, s.z + z, `${s.id} ${item.kind}`])));
  assert.ok(solids.length > 40 && others.length > 100);
  const crossed = new Set(solids.flatMap(({ a, dir, long, half, top }) => others.filter(([x, y, z]) => {
    const [u, v] = [(x - a[0]) * dir[0] + (z - a[1]) * dir[1], -(x - a[0]) * dir[1] + (z - a[1]) * dir[0]];
    return y > 1.5 && y < top && u > 0.08 && u < long - 0.08 && Math.abs(v) < half - 0.08;
  }).map((p) => p[3])));
  assert.deepEqual([...crossed], []);
});

test('inside its foot a trunk runs straight to the ground, its top ring within it and no bend folding it back', () => {
  for (let seed = 0; seed < 120; seed++) {
    // A crown's trunk with its fork, and one of a thicket, leaning.
    for (const path of [[[0, -0.2, 0, 0.12], [0.1, 3, -0.1, 0.08], [0, 5, 0, 0.03]], [[0, -0.2, 0, 0.1], [0.9, 2.8, 0.7, 0.055], [1.8, 5, 1.4, 0.012]]]) {
      const [[x, y, z, r], knee] = path;
      const at = (high) => [x + ((knee[0] - x) * (high - y)) / (knee[1] - y), z + ((knee[2] - z) * (high - y)) / (knee[1] - y)];
      const ground = 0.13;
      const made = corners(stem(path, seed, { sides: 5, ground })).filter((c) => c[9] === DETAIL_ROLE.bark);
      const top = made.filter((c) => c[8] < 0 && Math.abs(c[1] - ground - 0.4) < 1e-9);
      const [cx, cz] = at(ground + 0.4);
      assert.ok(top.length && top.every((c) => Math.hypot(c[0] - cx, c[2] - cz) <= r * 0.81), `seed ${seed}: the foot comes out of the stem`);
      const wood = made.filter((c) => c[8] > 0);
      assert.ok(Math.min(...wood.map((c) => c[1])) < -0.15, 'the stem reaches into the ground');
      // The first two segments, laid down by the mesher in order, both rise.
      for (const segment of [0, 1]) {
        const six = Array.from({ length: 5 }, (_, side) => wood.slice((segment * 5 + side) * 6, (segment * 5 + side) * 6 + 2));
        assert.ok(six.every(([low, high]) => high[1] > low[1]), `seed ${seed}: segment ${segment} folds back`);
      }
    }
  }
});

test('a trunk standing by the edge of a raised floor neither runs on under it nor reaches past it', () => {
  const trunk = [[0, -0.2, 0, 0.12], [0, 2, 0, 0.08]];
  const wood = (edge) => corners(stem(trunk, 5, { sides: 7, ground: 0.29, lie: (x) => (x > edge ? 0 : 0.29) })).filter((c) => c[9] === DETAIL_ROLE.bark);
  assert.ok(Math.min(...wood(0.2).map((c) => c[1])) > 0.29 - 0.1, 'nothing to be seen under the floor');
  assert.ok(wood(0.2).every((c) => c[0] < 0.22), 'the roots end at the edge');
  assert.ok(Math.min(...wood(0.05).map((c) => c[1])) < -0.15, 'past the edge the stem goes down to the terrain');
});

test('no root, soil, grass or dead leaf of a tree on a real street hangs over the edge of a raised floor', () => {
  for (const s of streets) {
    const trees = s.items.filter((i) => i.kind === 'crowns' || i.kind === 'thicket');
    if (!trees.length) continue;
    const { floor: whole, body } = streetscape(s);
    const made = corners(body).filter((c) => (c[9] > STREWN.soil && c[9] < STREWN.soil + 1) || (c[9] === DETAIL_ROLE.bark && c[8] < 0 && c[7] < -0.36));
    // The floor under a tree and its roots, not the street's: going over all of it for each corner took two minutes.
    const under = (x, z) => Array.from({ length: whole.length / 30 }, (_, t) => t * 30).filter((t) => [[0, x], [2, z]].every(([k, at]) => {
      const sides = [whole[t + k], whole[t + 10 + k], whole[t + 20 + k]];
      return Math.min(...sides) < at + 0.6 && Math.max(...sides) > at - 0.6;
    })).flatMap((t) => [...whole.slice(t, t + 30)]);
    for (const [px, pz] of trees.flatMap((i) => i.path)) {
      const floor = under(px, pz);
      if (heightOf(floor, px, pz) < 0.08) continue;
      // What lies about the foot: soil, and the roots' lowest ring.
      const about = made.filter((c) => Math.hypot(c[0] - px, c[2] - pz) < 0.5);
      for (const c of about) assert.ok(c[1] <= heightOf(floor, c[0], c[2]) + 0.09, `${s.id} ${px.toFixed(1)}, ${pz.toFixed(1)}: ${(c[1] - heightOf(floor, c[0], c[2])).toFixed(2)} m over the floor`);
    }
  }
});

test('earth over the end of a sidewalk lies on its slab, falls with the ramp to the ground and breaks at its rim', () => {
  const body = corners(streetscape({ items: [{ kind: 'mound', path: [[0, 0], [2.2, 0]], wide: 2.3, color: [0.5, 0.45, 0.35] }] }).body);
  const earth = body.filter((c) => c[9] >= STREWN.soil && c[9] <= STREWN.soil + 1);
  const slab = (x) => 0.25 - 0.33 * Math.max(0, Math.min(1, (x - 0.51) / 0.7));
  const crest = earth.filter((c) => c[0] > 0.1 && c[0] < 1.2 && Math.abs(c[2]) < 0.5);
  assert.ok(crest.length > 0);
  crest.forEach((c) => assert.ok(c[1] >= slab(c[0]) && c[1] <= 0.27, `${c[0]} ${c[1]}`));
  assert.ok(Math.max(...earth.filter((c) => c[0] > 1.8).map((c) => c[1])) < 0.06);
  assert.ok(Math.min(...earth.map((c) => c[9])) < STREWN.soil + 0.05 && Math.max(...earth.map((c) => c[9])) > STREWN.soil + 0.9);
  assert.ok(body.length > earth.length, 'no grass through the earth');
});

test('a closed hut reaches its sheets on all four sides, along their slope', () => {
  for (const look of ['plank', 'white']) {
    const faces = triangles(boardHut(look));
    const reach = (k, at) => Math.max(...faces.filter((t) => t.every((c) => Math.abs(c[k] - at) < 0.05)).flatMap((t) => t.map((c) => c[1])));
    assert.ok(reach(2, 0) > 2.65 && reach(2, 3.8) > 2.9, `${look}: front and back`);
    assert.ok(reach(0, 0) > 2.9 && reach(0, 7.2) > 2.9, `${look}: sides`);
  }
});

test('no painted band of João Manoel runs across a gate, and no air unit hangs over a window', () => {
  const list = json('landmarks.json');
  for (const one of placed.filter((_, i) => list[i].id.startsWith('tabatingaJoaoManoel'))) {
    // Where something stands along a line and how far from it.
    const beside = ({ path: [a, b] }) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      return { long, on: ([x, z]) => [(x - a[0]) * dx + (z - a[1]) * dz, Math.abs((z - a[1]) * dx - (x - a[0]) * dz)] };
    };
    const overlap = (line, path, near) => {
      const ends = path.map(line.on);
      if (ends.some(([, off]) => off > near)) return 0;
      const [from, to] = ends.map(([s]) => s).sort((p, q) => p - q);
      return Math.min(to, line.long) - Math.max(from, 0);
    };
    for (const gate of one.items.filter((i) => i.kind === 'steelgate')) {
      const line = beside(gate);
      for (const band of one.items.filter((i) => i.kind === 'panel' && (i.low ?? 0) < gate.high)) {
        // One that crosses the gate's line, as a pilaster's side or a flank does not.
        if (overlap(line, band.path, 0.3) > 0.02) assert.fail(`${list.find((l) => l.items === one.items)?.id ?? ''} band across a gate at ${JSON.stringify(gate.path)}`);
      }
    }
    for (const units of one.items.filter((i) => i.kind === 'aircons')) {
      const line = beside(units);
      for (const window of one.items.filter((i) => i.kind === 'casement')) {
        const [from, to] = window.path.map(line.on).map(([s]) => s).sort((p, q) => p - q);
        if (window.path.map(line.on).some(([, off]) => off > 0.4)) continue;
        for (const s of units.at) {
          const clear = s + 0.58 <= from - 0.06 || s >= to + 0.06 || units.y + 0.6 <= window.low || units.y - 0.06 >= window.high;
          assert.ok(clear, `air unit at ${s} over a window ${window.low} to ${window.high}`);
        }
      }
    }
  }
});

// A spread silently replaces an earlier piece of the same name, so the tables are read from the source, not the objects.
test('no kind of a street is named twice among the modules and inline pieces of its body and floor tables', async () => {
  const source = readFileSync(new URL('../src/city/street.js', import.meta.url), 'utf8');
  const imported = new Map([...source.matchAll(/^import \{([^}]+)\} from '([^']+)';/gm)]
    .flatMap(([, names, file]) => names.split(',').map((name) => [name.trim(), file])));
  for (const table of ['BODY', 'FLOOR']) {
    const start = source.indexOf(`const ${table} = {`) + `const ${table} = {`.length;
    const entries = [''];
    for (let i = start, depth = 0; depth >= 0; i++) {
      const c = source[i];
      depth += '{(['.includes(c) ? 1 : '})]'.includes(c) ? -1 : 0;
      if (c === ',' && depth === 0) entries.push('');
      else if (depth >= 0) entries[entries.length - 1] += c;
    }
    const named = await Promise.all(entries.map((e) => e.trim()).filter(Boolean).map(async (entry) => {
      if (!entry.startsWith('...')) return [entry.match(/^\w+/)[0]];
      const name = entry.slice(3);
      return Object.keys((await import(new URL(imported.get(name), new URL('../src/city/', import.meta.url))))[name]);
    }));
    const kinds = named.flat();
    assert.ok(kinds.length > (table === 'BODY' ? 100 : 5), table);
    assert.deepEqual(kinds.filter((k, i) => kinds.indexOf(k) !== i), [], table);
  }
});
