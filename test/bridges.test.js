import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROACH_NEAR, BRIDGE_WITHIN, deckedRoads, LONG_BRIDGE, FOOT_WIDE, PIECES_NEAR, bridge, bridgePieces, deckOf, longDecks, noSidewalkRows, readBridges } from '../src/city/bridges.js';
import { withSidewalks } from '../src/city/joints.js';
import { cutWalks } from '../src/city/walks.js';
import { shareChunks } from '../src/city/cull.js';
import { PLANT, arrange, gather, shapeOf } from '../src/city/sward.js';
import { DETAIL_ROLE, coat } from '../src/city/detail.js';
import { BRIDGE_VERTEX, LANDMARK_FRAGMENT, ROAD_VERTEX } from '../src/city/shaders.js';
import { SURFACE, streetscape } from '../src/city/street.js';
import { expand } from './glsl.js';

const at = (name) => new URL(`../data/city/caraguatatuba/${name}`, import.meta.url);
const city = JSON.parse(readFileSync(at('city.json')));
const raw = readFileSync(at('bridges.bin'));
const data = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
const flat = () => 2;
const roadsRaw = readFileSync(at('roads.bin'));
const roads = new Uint16Array(roadsRaw.buffer, roadsRaw.byteOffset, roadsRaw.length / 2);
const crossings = readBridges(data, city, flat, roads);
const metres = ([lon, lat]) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
const nearest = (where) => {
  const [x, z] = metres(where);
  return crossings.reduce((best, c) => (Math.hypot(c.x - x, c.z - z) < Math.hypot(best.x - x, best.z - z) ? c : best));
};
const corners = (points) => Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 10));
const foot = crossings.find(({ wide, long }) => wide <= FOOT_WIDE && long > 8);
const road = crossings.find(({ wide, long }) => wide > FOOT_WIDE && long > 20);

test('every bridge of the map becomes a landmark', () => {
  // A bridge whose form is known from a year on stands twice, once for each form.
  assert.equal(new Set(crossings.map(({ x, z }) => `${x} ${z}`)).size + longDecks(data, city).length / 6, city.bridges);
  crossings.forEach(({ model, long, wide, from, items }) => {
    assert.equal(model, 'bridge');
    assert.ok(long >= 1 && wide >= 2 && (from === 1901 || from >= 2010));
    const reach = Math.hypot(...items[0].path[0]);
    assert.ok(reach > long / 2, 'the reach covers the approaches');
  });
});

test('every corner of every bridge is a number, near and far', () => {
  crossings.forEach((one) => Object.values(bridge(one)).forEach((points) => {
    assert.equal(points.length % 30, 0);
    assert.ok(points.every(Number.isFinite));
  }));
});

const near = (one) => bridgePieces(one).filter(({ band }) => band[0] === 0);
// A box as its heights over the middle of its bridge and how far it lies across it.
const across = (one, { row: [x, z, y, , , high] }) => ({
  side: (x - one.x) * Math.sin(one.turn) - (z - one.z) * Math.cos(one.turn), low: y - one.base, top: y - one.base + high,
});

test('footbridges are timber, road bridges are concrete, and both carry weeds and stones only up close', () => {
  [[foot, 'box-timber'], [road, 'box-concrete']].forEach(([one, box]) => {
    const names = (pieces) => new Set(pieces.map(({ name }) => name.replace(/-\d.*/, '')));
    assert.ok(near(one).some(({ name }) => name === box));
    ['stone', 'tuft', 'leaves'].forEach((kind) => assert.ok(names(near(one)).has(kind), kind));
    const far = bridgePieces(one).filter(({ band }) => band[0] > 0);
    assert.deepEqual([...names(far)].filter((name) => !name.startsWith('box')), []);
    assert.ok(far.length < near(one).length / 3);
  });
});

test('a bridge has a rail at each edge, a slab with thickness and feet in the ground', () => {
  [foot, road].forEach((one) => {
    const boxes = near(one).filter(({ name }) => name.startsWith('box')).map((piece) => across(one, piece));
    const deck = deckOf(one);
    [-1, 1].forEach((edge) => assert.ok(boxes.some(({ side, top }) => top > deck + 0.8 && side * edge > one.wide / 2 - 0.3)));
    assert.ok(Math.max(...boxes.map(({ top }) => top)) < deck + 1.3, 'the rail is low');
    assert.ok(boxes.some(({ low }) => low < -0.5), 'the abutments go into the bank');
    assert.ok(boxes.some(({ low }) => low < deck - 0.14 && low > deck - 0.7), 'there is depth under the deck');
  });
});

test('the pieces give way to the few large ones with distance, the whole bridge at once', () => {
  const pieces = bridgePieces(road);
  const field = arrange(pieces);
  const count = (distance) => [...gather(field, [road.x + road.long / 2 + distance, 2, road.z], 2026).values()].reduce((sum, rows) => sum + rows.length / PLANT, 0);
  assert.equal(count(0), near(road).length);
  assert.equal(count(PIECES_NEAR + 5), pieces.length - near(road).length);
  assert.equal(gather(field, [road.x, 2, road.z], 1800).size, 0);
  new Set(pieces.map(({ name }) => name)).forEach((name) => shapeOf(name).forEach((points) => assert.ok(points.length && points.length % 30 === 0, name)));
});

test('the meshes of all the bridges stay within 6 MB', () => {
  const bytes = crossings.flatMap((one) => Object.values(bridge(one))).flatMap((points) => shareChunks(new Float32Array(points), 10))
    .reduce((sum, { points, order }) => sum + points.byteLength + order.byteLength, 0);
  assert.ok(bytes < 6e6, `${bytes}`);
});

test('the approaches come down from the deck to the ground', () => {
  [foot, road].forEach((one) => {
    const points = corners(bridge(one).far);
    const tip = Math.max(...points.map(([x]) => x));
    const top = Math.max(...points.filter(([x]) => x > tip - 0.3).map(([, y]) => y));
    assert.ok(tip > one.long / 2 + 2 && top < (one.wide > FOOT_WIDE && !one.dead[1] ? 0.3 : 0.2), `${top}`);
  });
});

test('the deck stands above the banks and above the road beyond', () => {
  const level = { wide: 8, approach: [[0, 0, 0], [0, 0, 0]], beyond: [0, 0] };
  assert.ok(deckOf(level) > 0.5);
  assert.ok(deckOf({ ...level, approach: [[1, 1, 1], [0, 0, 0]] }) > 1.5);
  assert.ok(deckOf({ ...level, beyond: [3, 0] }) > 3);
});

test('a road bridge has one tone of slab, not stripes along it', () => {
  const lengthwise = near(road).filter(({ name, row }) => name === 'box-concrete' && row[4] > 2 && Math.abs(across(road, { row }).top - deckOf(road) + 0.08) < 0.001);
  assert.ok(lengthwise.length);
  lengthwise.forEach(({ row }) => assert.ok(Math.abs(row[6] - road.wide) < 0.001, 'every casting is as wide as the deck'));
});

test('the approaches are left out far from the eye', () => {
  crossings.forEach(({ near: limit }) => assert.equal(limit, APPROACH_NEAR));
});

test('the footbridge over the creek lands clear of the shed beyond it', () => {
  const landmarks = JSON.parse(readFileSync(at('landmarks.json')));
  const metres = ([lon, lat]) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
  const shed = landmarks.find(({ id }) => id === 'tabatingaPonteBlocksA').items.find(({ kind }) => kind === 'shed').path.map(metres);
  const [x, z] = metres([-45.2753036, -23.5753756]);
  const one = crossings.reduce((best, c) => (Math.hypot(c.x - x, c.z - z) < Math.hypot(best.x - x, best.z - z) ? c : best));
  assert.ok(one.wide <= FOOT_WIDE && Math.hypot(one.x - x, one.z - z) < 1);
  const reach = Math.hypot(...one.items[0].path[0]);
  [-reach, reach].forEach((s) => {
    const [px, pz] = [one.x + Math.cos(one.turn) * s, one.z + Math.sin(one.turn) * s];
    const gap = Math.min(...shed.map(([ax, az], i) => {
      const [bx, bz] = shed[(i + 1) % shed.length];
      const f = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      return Math.hypot(px - ax - (bx - ax) * f, pz - az - (bz - az) * f);
    }));
    assert.ok(gap > 2.5, `${gap}`);
  });
});

const ASPHALT = DETAIL_ROLE.asphalt;
const paving = (one) => corners(bridge(one).body).filter((p) => p[9] === ASPHALT);
// Along and across a bridge, the flat ground of these tests putting its middle at the origin.
const level = (points, s) => points.filter(([x]) => Math.abs(x - s) < 0.35).map(([, y]) => y);

test('the road runs over a bridge with no step, level with the road on the ground past it', () => {
  const one = crossings.find(({ wide, long, dead }) => wide > 7.5 && long > 12 && !dead[0] && !dead[1]);
  const points = paving(one);
  const half = one.long / 2;
  for (let s = -half - 6; s <= half + 6; s += 0.5) assert.ok(level(points, s).length, `asphalt at ${s}`);
  [-half, half].forEach((joint) => {
    const near = level(points, joint);
    assert.ok(Math.max(...near) - Math.min(...near) < 0.06, 'level across the joint');
    const tar = points.filter(([x, , , , , , r, g]) => Math.abs(x - joint) < 0.13 && r < 0.3 && g < 0.3);
    assert.ok(new Set(tar.map(([x]) => x.toFixed(3))).size > 6, 'a ragged line of tar');
  });
  // The road of the ground is painted 0.25 over it.
  const tip = level(points, half + one.ramps[1]);
  tip.forEach((y) => assert.ok(y >= 0.25 && y < 0.29, `${y}`));
  // Sand at the sides, asphalt between.
  const middle = points.filter(([x, , z]) => Math.abs(x) < 2 && Math.abs(z) < 1);
  const side = points.filter(([x, , z]) => Math.abs(x) < 3 && Math.abs(z) > one.wide / 2 - 0.35);
  const warmth = (list) => list.reduce((sum, p) => sum + p[6] - p[8], 0) / list.length;
  assert.ok(warmth(side) > warmth(middle) + 0.08, `${warmth(side)} ${warmth(middle)}`);
});

test('where the map’s road ends at its bridge a track goes on and the grass takes it', () => {
  const one = nearest([-45.273809, -23.573688]);
  assert.deepEqual(one.dead, [false, true]);
  assert.ok(one.ramps[1] > 2 * one.ramps[0]);
  const far = corners(bridge(one).body).filter(([x]) => x > one.long / 2 + one.ramps[1] - 2);
  assert.ok(far.length && far.every((p) => p[9] !== ASPHALT));
  assert.ok(far.filter(([, , , , , , r, g]) => g > r).length > far.length / 2, 'green');
});

test('the planks of a footbridge differ, gap and carry their nails', () => {
  const planks = near(foot).filter(({ name }) => name.startsWith('plank'));
  // One board is one piece from rail to rail.
  assert.ok(planks.length > 3 * foot.long && planks.every(({ row }) => row[6] >= foot.wide));
  assert.ok(new Set(planks.map(({ row }) => row[4].toFixed(3))).size > 8, 'widths');
  assert.ok(new Set(planks.map(({ row }) => row.slice(8, 11).map((v) => v.toFixed(2)).join())).size > 8, 'tones');
  const shape = corners(shapeOf(planks[0].name)[0]);
  assert.equal(shape.filter(([, y]) => y > 1).length, 24, 'two nails over each beam');
  assert.ok(!near(foot).some(({ name, row }) => name.startsWith('box') && row[4] < 0.03 && row[6] < 0.04), 'no nail is a piece of its own');
});

test('the footbridge of the creek street comes with its street, and the long bridges wait for their road', () => {
  const landmarks = JSON.parse(readFileSync(at('landmarks.json')));
  const street = landmarks.find(({ id }) => id === 'tabatingaPonteStreetA');
  assert.equal(nearest([-45.275303, -23.575376]).from, street.from);
  const long = longDecks(data, city);
  assert.ok(long.length / 6 > 0 && long.length / 6 < city.bridges / 8);
  const opening = Array.from({ length: long.length / 6 }, (_, i) => long[i * 6 + 5]);
  assert.ok(opening.includes(2023));
  const [, hidden] = /\|\| (moment\.x < .*?)\) gl_Position/.exec(BRIDGE_VERTEX);
  const hides = new Function('moment', 'wide', `return ${hidden};`);
  assert.deepEqual([1975, 2022, 2026].map((x) => hides({ x }, { y: 2023 / 65535 })), [true, true, false]);
});

test('every bridge is sown, or no deck would ever show', () => {
  assert.ok(crossings.every(({ sown, within, long }) => sown === true && within === BRIDGE_WITHIN && long <= LONG_BRIDGE));
});

test('where the road turns away at a bridge the asphalt breaks up into sand and earth, not in a line', () => {
  const one = nearest([-45.285887, -23.571458]);
  assert.deepEqual([one.dead, one.turned], [[false, false], [true, true]]);
  const tip = corners(bridge(one).body).filter(([x]) => x > one.long / 2 + one.ramps[1] - 1.2);
  assert.ok(tip.length && tip.every((p) => p[9] !== ASPHALT));
  assert.ok(new Set(tip.map((p) => p[9].toFixed(2))).size > 2, 'ragged');
  // The asphalt ends at a different distance along each column of the face, so no line across the road ends it.
  const reaches = new Map();
  corners(bridge(one).body).filter((p) => p[9] === ASPHALT && p[0] > one.long / 2).forEach((p) => {
    const column = Math.round(p[2]);
    reaches.set(column, Math.max(reaches.get(column) ?? 0, p[0]));
  });
  assert.ok(Math.max(...reaches.values()) - Math.min(...reaches.values()) > 0.5, JSON.stringify([...reaches]));
});

test('no surface or role comes near the role of the asphalt', () => {
  // street.js adds up to 16 m of wall, in 64ths, to the role of a surface.
  // Asphalt is a surface of the streets too, of this very role, and takes no addition however high the piece.
  Object.entries(SURFACE).filter(([name]) => name !== 'asphalt').forEach(([, role]) => assert.ok(ASPHALT < role - 0.05 || ASPHALT > role + 0.3, `${role}`));
  const { body } = streetscape({ items: [{ kind: 'panel', path: [[0, 0], [4, 0]], high: 12, color: [0.5, 0.5, 0.5], surface: 'asphalt' }] });
  assert.ok(body.length > 0 && Array.from({ length: body.length / 10 }, (_, i) => body[i * 10 + 9]).every((role) => role === ASPHALT));
  Object.entries(DETAIL_ROLE).filter(([name]) => name !== 'asphalt').forEach(([name, role]) => assert.ok(Math.abs(role - ASPHALT) > 0.2, name));
});

test('the landmark shader paints the asphalt’s role as asphalt, not as the cobbles its number passes', () => {
  const [, head] = /\nvec3 detailed\(vec3 base, float kind, vec3 p, inout vec3 n\) \{\n([\s\S]*?)\n  bool flat_/.exec(expand(LANDMARK_FRAGMENT, false));
  const painted = new Function('base', 'kind', 'p', 'n', 'ribbed', 'asphalted', 'heightAt', `${head.replace(/float /g, 'let ').replace(/abs\(/g, 'Math.abs(')}\n  return 'on to the other roles';`);
  const paint = (role) => painted(0, role, { xz: 0, y: 0 }, 0, () => 'ribbed', () => 'asphalted', () => 0);
  assert.equal(paint(DETAIL_ROLE.asphalt), 'asphalted');
  assert.equal(paint(DETAIL_ROLE.cobbles), 'on to the other roles');
});

test('the bridge past the last bend is one car wide, with round rails in turquoise and plates on the south side', () => {
  const [one, ...others] = crossings.filter((c) => c.look?.rails);
  assert.equal(others.length, 0);
  assert.ok(one.wide > FOOT_WIDE && one.wide < 5);
  const deck = deckOf(one);
  // Across is z here: south of the deck is positive, as the middle of the bridge heads east.
  [bridge(one).body, bridge(one).far].forEach((points) => {
    const rails = corners(points).filter((p) => p[8] > 2 * p[6] && p[1] > deck + 0.1);
    assert.ok([-1, 1].every((edge) => rails.some((p) => p[2] * edge > one.wide / 2 - 0.2)));
    assert.ok(rails.every((p) => p[1] < deck + 1.05 && Math.abs(p[2]) < one.wide / 2));
  });
  const low = corners(bridge(one).body).filter((p) => p[1] > deck + 0.13 && p[1] < deck + 0.3 && Math.abs(p[2]) > 2);
  assert.ok(low.some((p) => p[2] > 0) && low.every((p) => p[2] > 0), 'the plates');
});

test('before it was seen, that bridge is a plain deck of earth as narrow, with no tubes', () => {
  const [seen, before] = crossings.filter((c) => c.look);
  assert.equal(before.to, seen.from);
  assert.ok(before.from < 1975 && seen.from > 2021 && before.wide === seen.wide);
  const turquoise = (one) => corners(bridge(one).body).filter((p) => p[8] > 2 * p[6] && p[7] > 2 * p[6]);
  assert.ok(turquoise(seen).length > 0);
  assert.equal(turquoise(before).length, 0);
  const asphalt = coat([0.43, 0.42, 0.41], 'asphalt')[3];
  assert.equal(corners(bridge(before).body).filter((p) => p[9] === asphalt).length, 0);
});

test('no weed or stone of its approach stands on the paving that turns away from that bridge', () => {
  const [one] = crossings.filter((c) => c.look?.rails);
  const marks = JSON.parse(readFileSync(at('landmarks.json')));
  const paved = marks.find(({ id }) => id === 'tabatingaLesteRua').items.filter((i) => i.kind === 'paving' && i.path && i.width);
  const pieces = bridgePieces(one).filter(({ name }) => /^(tuft|leaves|stone)/.test(name));
  // Past the deck, where the paving leaves the line of the bridge.
  const past = pieces.filter(({ row: [x, z] }) => Math.hypot(x - one.x, z - one.z) > one.long / 2 + 1);
  assert.ok(past.length > 20);
  past.forEach(({ row: [x, z] }) => paved.forEach(({ path, width }) => path.slice(1).forEach((b, i) => {
    const [[ax, az], [bx, bz]] = [metres(path[i]), metres(b)];
    const f = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    assert.ok(Math.hypot(x - ax - (bx - ax) * f, z - az - (bz - az) * f) > width / 2 - 0.15, `${x.toFixed(1)},${z.toFixed(1)}`);
  })));
});

test('no painted road or sidewalk shows over the water beside that deck, and every other road keeps its own', () => {
  const [one] = crossings.filter((c) => c.look?.rails);
  const out = deckedRoads(roads, city);
  const changed = Array.from({ length: roads.length / 6 }, (_, row) => row).filter((row) => out[row * 6 + 4] !== roads[row * 6 + 4]);
  assert.equal(changed.length, 1);
  assert.ok(out[changed[0] * 6 + 4] / 100 < one.wide);
  assert.equal(out[changed[0] * 6 + 4] % 100, roads[changed[0] * 6 + 4] % 100);
  const noSidewalk = noSidewalkRows(out, city);
  assert.equal(noSidewalk.length, roads.length / 6);
  assert.deepEqual(Array.from(noSidewalk.keys()).filter((row) => noSidewalk[row]), changed);
  assert.match(ROAD_VERTEX, /layout\(location = 6\) in float noSidewalk;/);
  assert.match(ROAD_VERTEX, /walk > 0\.5 \? curbed \* \(1\.0 - min\(noSidewalk, 1\.0\)\) : 1\.0/);
  // A floor beside the bridge cuts its sidewalk into pieces, which would be drawn without the field: none are made for it.
  const row = out.slice(changed[0] * 6, changed[0] * 6 + 6);
  const [x, z] = [(row[0] + row[2]) / 2 / 65535 * city.width, (row[1] + row[3]) / 2 / 65535 * city.depth];
  const floor = [x - 2, z - 6, x + 2, z - 6, x, z + 6];
  assert.ok(cutWalks(row, city, floor).pieces.length);
  assert.deepEqual(cutWalks(row, city, floor, [1]), { rows: [0], pieces: new Float32Array() });
});

test('each row of the roads hands the shader its joints, its highway ends and whether it goes without sidewalk', () => {
  const joints = Float32Array.from({ length: 12 }, (_, i) => i);
  assert.deepEqual([...withSidewalks(joints, Float32Array.from([0, 1]))], [0, 1, 2, 3, 4, 5, 0, 6, 7, 8, 9, 10, 11, 1]);
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /vertexAttribPointer\(6, 1, gl\.FLOAT, false, 28, first \* 28 \+ 24\)/);
  assert.match(scene, /cutter\.postMessage\(\{ roads: roadRows, noSidewalk,/);
});

test('the approach beside the paving comes down into it with a lip of uneven width', () => {
  const [one, earlier] = crossings.filter((b) => b.look);
  assert.equal(earlier.lip, undefined);
  const side = (made) => {
    const points = bridge(made).body;
    return Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 3))
      .filter(([x, , z]) => x > made.long / 2 - 0.3 && z > made.wide / 2 + 0.05 || x > made.long / 2 - 0.3 && z < -made.wide / 2 - 0.05);
  };
  const edge = one.look.lip.edge;
  const down = side(one).filter(([, y, z]) => z * edge < 0 && y > 0.25 && y < 0.27);
  assert.ok(down.length > 10, `${down.length}`);
  const reaches = down.map(([, , z]) => Math.abs(z) - one.wide / 2);
  assert.ok(Math.max(...reaches) - Math.min(...reaches) > 0.25, `${Math.min(...reaches)} ${Math.max(...reaches)}`);
});

test('the approach beside the paving ends flush over the road and the paving all across a slope, in every year', () => {
  const [flatly] = crossings.filter((b) => b.look);
  // Ground that rises a tenth to each side of the way, whichever way the bridge turns.
  const across = (x, z) => Math.abs((x - flatly.x) * Math.sin(flatly.turn) - (z - flatly.z) * Math.cos(flatly.turn));
  const looks = readBridges(data, city, (x, z) => 2 + 0.1 * across(x, z), roads).filter((b) => b.look);
  assert.equal(looks.length, 2);
  looks.forEach((made) => [-1, 1].forEach((side, e) => {
    const tip = side * (made.long / 2 + made.ramps[e]);
    // The walked face, asphalt or loose, and none of the banks beside it.
    const ends = corners(bridge(made).body).filter(([x, , z]) => Math.abs(x - tip) < 0.05 && Math.abs(z) < made.wide / 2 - 0.35);
    assert.ok(ends.length > 6, `${ends.length}`);
    // Over the paving, whose highest lies at .274, and by no more than a finger or two.
    ends.forEach(([, y, z]) => assert.ok(y - 0.1 * Math.abs(z) > 0.276 && y - 0.1 * Math.abs(z) < 0.31, `${y} at ${z}`));
  }));
});

test('the sides of the approach beside the paving give out in grains, with no solid edge to rule a line', () => {
  const asphalt = coat([0, 0, 0], 'asphalt')[3];
  crossings.filter((b) => b.look).forEach((made) => {
    const points = corners(bridge(made).body);
    [-1, 1].forEach((side) => {
      // Past the deck and its joint, the corners farthest out that are solid asphalt stay inside the width of the surface.
      const past = points.filter(([x]) => x * side > made.long / 2 + 0.6);
      // The lipped side has an edge of its own, wavering.
      const edge = made.look.lip?.edge ?? 1;
      const solid = past.filter(([, , z, , , , , , , role]) => role === asphalt && !(side === made.look.lip?.end && z * edge < 0)).map(([, , z]) => Math.abs(z));
      assert.ok(Math.max(0, ...solid) < made.wide / 2 - 0.25, `${Math.max(...solid)} of ${made.wide / 2}`);
    });
  });
});

test('the roads the frames show in earth are marked so and lose the sidewalk of the map', () => {
  const marks = JSON.parse(readFileSync(at('landmarks.json')));
  const unpaved = marks.flatMap((one) => (one.items ?? []).flatMap((item) => (item.unpaved ? [item.unpaved] : [])));
  const rows = deckedRoads(roads, city);
  const marked = noSidewalkRows(rows, city, unpaved);
  assert.equal(marked.filter((v) => v === 2).length, unpaved.reduce((sum, line) => sum + line.length - 1, 0));
  assert.ok(noSidewalkRows(rows, city).every((v) => v < 2));
  assert.match(ROAD_VERTEX, /earth = max\(step\(1\.5, noSidewalk\)/);
});

test('a road of earth wholly under the floor of a street is not drawn once the floor is there', () => {
  const marks = JSON.parse(readFileSync(at('landmarks.json')));
  const items = marks.flatMap((one) => (one.items ?? []).map((item) => ({ item, from: one.from })));
  const unpaved = items.flatMap(({ item }) => (item.unpaved ? [item.unpaved] : []));
  const covered = items.flatMap(({ item, from }) => (item.kind === 'track' ? [{ line: item.path, from }] : []));
  const marked = noSidewalkRows(deckedRoads(roads, city), city, unpaved, covered);
  assert.ok(marked.filter((v) => v > 2000).length > 20, 'rows under the Galhetas floors');
  assert.ok(marked.some((v) => v === 2), 'the road goes on past the end of the floors');
  assert.match(ROAD_VERTEX, /noSidewalk > 3\.5 && moment\.x >= noSidewalk\) wide = 0\.0/);
});

test('the approach of that bridge, in either look, throws no shadow of its own', () => {
  crossings.filter((c) => c.look).forEach((one) => {
    const { caster, far } = bridge(one);
    const past = (points) => corners(points).filter((p) => p[0] > one.long / 2 + 1 && (p[9] === coat([0, 0, 0], 'asphalt')[3] || p[9] >= 40));
    assert.ok(past(far).length > 0);
    assert.equal(past(caster).length, 0);
    assert.ok(corners(caster).length > 0, 'the course over the deck still casts');
  });
});
