import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROACH_NEAR, BRIDGE_WITHIN, LONG_BRIDGE, FOOT_WIDE, PIECES_NEAR, bridge, bridgePieces, deckOf, readBridges } from '../src/city/bridges.js';
import { shareChunks } from '../src/city/cull.js';
import { PLANT, arrange, gather, shapeOf } from '../src/city/sward.js';

const at = (name) => new URL(`../data/city/caraguatatuba/${name}`, import.meta.url);
const city = JSON.parse(readFileSync(at('city.json')));
const raw = readFileSync(at('bridges.bin'));
const data = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
const flat = () => 2;
const crossings = readBridges(data, city, flat);
const corners = (points) => Array.from({ length: points.length / 10 }, (_, i) => points.slice(i * 10, i * 10 + 10));
const foot = crossings.find(({ wide, long }) => wide <= FOOT_WIDE && long > 8);
const road = crossings.find(({ wide, long }) => wide > FOOT_WIDE && long > 20);

test('every bridge of the map becomes a landmark', () => {
  assert.equal(crossings.length, city.bridges);
  crossings.forEach(({ model, long, wide, from, items }) => {
    assert.equal(model, 'bridge');
    assert.ok(long >= 1 && wide >= 2 && from === 1901);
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
    assert.ok(tip > one.long / 2 + 2 && top < 0.2);
  });
});

test('the deck stands above the banks and above the road beyond', () => {
  const level = { wide: 8, approach: [[0, 0, 0], [0, 0, 0]], beyond: [0, 0] };
  assert.ok(deckOf(level) > 0.5);
  assert.ok(deckOf({ ...level, approach: [[1, 1, 1], [0, 0, 0]] }) > 1.5);
  assert.ok(deckOf({ ...level, beyond: [3, 0] }) > 3);
});

test('a road bridge has one tone of slab, not stripes along it', () => {
  const lengthwise = near(road).filter(({ name, row }) => name === 'box-concrete' && row[4] > 2 && Math.abs(across(road, { row }).top - deckOf(road)) < 0.001);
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

test('what stains the slab is flat, uneven and lit as the slab is', () => {
  const stains = near(road).filter(({ name }) => name.startsWith('blot'));
  assert.ok(stains.length > road.long);
  stains.forEach(({ name }) => {
    const points = corners(shapeOf(name)[0]);
    assert.ok(points.length >= 36 && points.every(([, y, , nx, ny, nz]) => y === 0 && nx === 0 && ny > 0.99 && nz === 0));
    assert.ok(new Set(points.map(([x, , z]) => Math.hypot(x, z).toFixed(3))).size > 8);
    // No edge: the rim is the slab's own tone, and the heart less than a tenth darker.
    const far = Math.max(...points.map(([x, , z]) => Math.hypot(x, z)));
    points.forEach(([x, , z, , , , tone]) => assert.ok(tone >= 0.9 && (tone === 1 || Math.hypot(x, z) < far * 0.95)));
    assert.ok(points.some(([, , , , , , tone]) => tone === 1) && points.some(([, , , , , , tone]) => tone < 0.98));
  });
});

test('every bridge is sown, or no deck would ever show, and a long one is shaped from farther off', () => {
  assert.ok(crossings.every(({ sown }) => sown === true));
  const long = crossings.filter((one) => one.long > LONG_BRIDGE);
  assert.ok(long.length > 0 && long.length < crossings.length / 8, `only the few: ${long.length}`);
  crossings.forEach((one) => assert.equal(one.within > BRIDGE_WITHIN, one.long > LONG_BRIDGE));
});
