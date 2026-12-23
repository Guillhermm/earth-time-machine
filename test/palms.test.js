import test from 'node:test';
import assert from 'node:assert/strict';
import { SLIM, palmMesh, plantPalms } from '../src/city/palms.js';
import { PALM_VERTEX } from '../src/city/shaders.js';
import { compile } from './glsl.js';

const size = { cols: 100, rows: 60, width: 2800, depth: 1800 };
const ground = Float32Array.from({ length: 6000 }, (_, i) => (Math.floor(i / 100) < 40 ? 3 : -2));
const none = new Uint16Array(0);
const toUnits = (x, z) => [(x / size.width) * 65535, (z / size.depth) * 65535];
const each = (palms) => Array.from({ length: palms.length / 4 }, (_, i) => palms.subarray(i * 4, i * 4 + 4));

test('palms stand on the beach, facing the sea, the same on every visit', () => {
  const { palms, blocks, radius } = plantPalms({ ground, ...size, buildings: none, roads: none });
  assert.ok(palms.length / 4 > 50);
  each(palms).forEach(([, z, luck, toSea]) => {
    assert.ok(z > 1080 && z < 1200, `${z} is off the beach`);
    assert.ok(luck >= 0 && luck < 1);
    assert.ok(Math.sin(toSea) > 0.9);
  });
  assert.deepEqual(plantPalms({ ground, ...size, buildings: none, roads: none }).palms, palms);
  assert.equal(blocks.reduce((sum, b) => sum + b.count, 0), palms.length / 4);
  blocks.forEach(({ first, count, x, z }) => each(palms).slice(first, first + count)
    .forEach((p) => assert.ok(Math.hypot(p[0] - x, p[1] - z) <= radius)));
});

test('no palm grows through a building or a street', () => {
  const buildings = Uint16Array.from([...toUnits(1400, 1150), 4000, 3000, 0, 0, 0, 0]);
  const roads = Uint16Array.from([...toUnits(0, 1120), ...toUnits(2800, 1120), 800, 0]);
  const open = plantPalms({ ground, ...size, buildings: none, roads: none }).palms;
  const { palms } = plantPalms({ ground, ...size, buildings, roads });
  assert.ok(palms.length > 0 && palms.length < open.length);
  each(palms).forEach(([x, z]) => {
    assert.ok(Math.abs(z - 1120) > 5.5);
    assert.ok(Math.hypot(x - 1400, z - 1150) > 25);
  });
});

test('both palms carry the same crown and fit a 16-bit index', () => {
  const [far, near] = [palmMesh(false), palmMesh(true)];
  [far, near].forEach((m) => {
    assert.equal(m.length % 30, 0);
    assert.ok(m.every(Number.isFinite));
    assert.ok(m.length / 10 < 65536);
  });
  const tips = (m) => Array.from({ length: m.length / 10 }, (_, i) => m.subarray(i * 10, i * 10 + 10))
    .filter((c) => c[5] === 1 && c[3] === 1 && c[4] === 0).map((c) => [...c.subarray(0, 3)].map((v) => v.toFixed(3)).join());
  assert.deepEqual(new Set(tips(far)), new Set(tips(near)));
});

test('almonds and palms share the beach without repeating a place', () => {
  const { palms, shade } = plantPalms({ ground, ...size, buildings: none, roads: none });
  const places = (list) => each(list).map(([x, z]) => `${x} ${z}`);
  const [a, b] = [places(palms), places(shade.list)];
  assert.ok(b.length > 0 && b.length < a.length);
  assert.equal(new Set([...a, ...b]).size, a.length + b.length);
  assert.equal(shade.blocks.reduce((sum, block) => sum + block.count, 0), b.length);
});

test('royal palms are marked apart, and a lawn drops the beach palms but keeps its trees', () => {
  const { palms } = plantPalms({ ground, ...size, buildings: none, roads: none, lined: [[100, 100, 'royal'], [200, 100]] });
  const lined = each(palms).filter(([, z]) => z === 100);
  assert.equal(lined.length, 2);
  lined.forEach(([x, , , lean]) => assert.equal(lean >= 100, x === 100));
  const open = plantPalms({ ground, ...size, buildings: none, roads: none });
  const lawn = [{ x: 1400, z: 1140, clear: 600, palmsOnly: true }];
  const kept = plantPalms({ ground, ...size, buildings: none, roads: none, cleared: lawn });
  each(kept.palms).forEach(([x, z]) => assert.ok(Math.hypot(x - 1400, z - 1140) >= 600));
  assert.ok(kept.palms.length < open.palms.length);
  assert.deepEqual(kept.shade.list, open.shade.list);
});

test('a slim palm of a garden carries its height past the marks of the other palms, and comes with its street', async () => {
  const { palmsOf } = await import('../src/city/landmarks.js');
  const street = { model: 'street', x: 90, z: 100, from: 2021.15, items: [{ kind: 'slim', tall: 5, path: [[10, 0], [20, 0]] }] };
  const lined = palmsOf([street]);
  assert.deepEqual(lined.map((p) => [...p, p.born]), [[100, 100, 'slim', 4.25, 2021.15], [110, 100, 'slim', 4.75, 2021.15]]);
  const { palms } = plantPalms({ ground, ...size, buildings: none, roads: none, lined });
  const planted = each(palms).filter(([, z]) => z === 100).map(([x, , , lean]) => [x, lean - SLIM]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(planted, [[100, 4.25], [110, 4.75]]);
});

test('the shader gives a slim palm the height its number holds, and the others their own', () => {
  const lines = [/slim = palm\.w > [^\n]*;/, /royal = step[^\n]*;/, /float upright = [^\n]*;/, /float tall = mix[^\n]*;/, /if \(upright > 0\.5\) \{ tall = slim;[^\n]*\}/]
    .map((find) => PALM_VERTEX.match(find)[0]).join('\n').replaceAll('palm.w', 'w');
  const grown = (w) => compile(PALM_VERTEX, [], {}).run(lines, { slim: null, royal: null, w, lucky: [0.5, 0.5, 0.5, 0.5], luck: 0.5 }, ['tall', 'big', 'royal', 'upright']);
  assert.deepEqual(grown(SLIM + 4.25), { tall: 4.25, big: 0.5, royal: 0, upright: 1 });
  assert.deepEqual([grown(120).tall, grown(120).royal, grown(120).upright], [12, 1, 0]);
  assert.deepEqual([grown(3).tall, grown(3).royal, grown(3).upright], [8.75, 0, 0]);
});
