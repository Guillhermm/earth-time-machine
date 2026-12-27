import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { expand } from './glsl.js';
import { KINDS, MATERIALS_OF, materialTiles } from '../src/city/grain.js';
import { createMaterials, materialBytes, MATERIAL_SIZE, MATERIAL_FADE, MATERIAL_UNIT, MATERIALS } from '../src/city/materials.js';
import { BUILDING_FRAGMENT, LANDMARK_FRAGMENT, ROAD_FRAGMENT, TERRAIN_FRAGMENT, WALL_FRAGMENT } from '../src/city/shaders.js';
import { SAND } from '../src/city/sand.js';

const SIZE = 128;
const tiles = materialTiles(SIZE);
const layerOf = (name) => tiles.subarray(KINDS[name] * SIZE * SIZE * 4, (KINDS[name] + 1) * SIZE * SIZE * 4);
const channel = (name, c) => Array.from({ length: SIZE * SIZE }, (_, i) => layerOf(name)[i * 4 + c]);
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

test('there is one layer for every kind, all of them in one array, which takes one sampler', () => {
  assert.equal(tiles.length, SIZE * SIZE * 4 * MATERIALS_OF.length);
  assert.deepEqual(Object.values(KINDS), MATERIALS_OF.map((_, i) => i));
  assert.deepEqual(MATERIALS.match(/uniform \w+ sampler\w+ \w+/g), ['uniform mediump sampler2D finishMap', 'uniform mediump sampler2DArray materials']);
});

test('every tile has relief and tone, and keeps on the whole the color of what it is laid on', () => {
  MATERIALS_OF.forEach(({ name }) => {
    [0, 1, 2].forEach((c) => assert.ok(new Set(channel(name, c)).size > 8, `${name} is flat in channel ${c}`));
    // Seen from afar only the mean is left, which must neither tint nor tilt the surface.
    assert.ok(Math.abs(mean(channel(name, 2)) - 128) < 4, `${name} tone ${mean(channel(name, 2))}`);
    [0, 1].forEach((c) => assert.ok(Math.abs(mean(channel(name, c)) - 128) < 3, `${name} slope ${c}`));
  });
});

test('every tile repeats without a seam', () => {
  MATERIALS_OF.forEach(({ name }) => {
    const tone = channel(name, 2);
    const step = (a, b) => mean(Array.from({ length: SIZE }, (_, y) => Math.abs(tone[y * SIZE + a] - tone[y * SIZE + b])));
    const rows = (a, b) => mean(Array.from({ length: SIZE }, (_, x) => Math.abs(tone[a * SIZE + x] - tone[b * SIZE + x])));
    const usual = Math.max(...Array.from({ length: SIZE - 1 }, (_, i) => step(i, i + 1)));
    const tall = Math.max(...Array.from({ length: SIZE - 1 }, (_, i) => rows(i, i + 1)));
    assert.ok(step(SIZE - 1, 0) <= usual, `${name} across`);
    assert.ok(rows(SIZE - 1, 0) <= tall, `${name} up`);
  });
});

test('grass, weeds, shells and dry leaves are marked where they lie', () => {
  ['pavers', 'earth', 'sand', 'litter'].forEach((name) => {
    const marked = channel(name, 3).filter((v) => v > 128).length / SIZE ** 2;
    assert.ok(marked > 0.001 && marked < 0.3, `${name} ${marked}`);
  });
});

const card = () => {
  const calls = [];
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z0-9_]+$/.test(name) ? (name === 'TEXTURE0' ? 0 : name) : (...args) => { calls.push([name, ...args]); return {}; }) });
  return { gl, calls };
};

test('the surfaces are plain until the worker hands the tiles over, which then fade in with mipmaps', () => {
  const { gl, calls } = card();
  let [asked, ended, clock] = [null, false, 1000];
  const worker = { postMessage: (size) => { asked = size; }, terminate: () => { ended = true; } };
  const shown = createMaterials(gl, worker, 256, null, () => clock);
  const sides = () => calls.filter(([name]) => name === 'texImage3D').map((call) => call[4]);
  assert.deepEqual([asked, sides(), shown()], [null, [1], 0], 'nothing is asked for while the city opens');
  shown.make();
  assert.deepEqual([asked, sides(), shown()], [256, [1], 0], 'nothing is drawn on this thread');
  calls.length = 0;
  worker.onmessage({ data: new Uint8Array(256 * 256 * 4 * MATERIALS_OF.length) });
  const names = calls.map(([name]) => name);
  assert.deepEqual(sides(), [256]);
  assert.ok(calls.some(([name, unit]) => name === 'activeTexture' && unit === MATERIAL_UNIT));
  assert.ok(names.indexOf('generateMipmap') > names.indexOf('texImage3D'));
  assert.ok(ended && shown() === 0);
  clock += MATERIAL_FADE / 2;
  assert.ok(shown() > 0.4 && shown() < 0.6);
  clock += MATERIAL_FADE;
  assert.equal(shown(), 1);
});

test('the worker hands the tiles over', async () => {
  const sent = [];
  Object.assign(globalThis, { onmessage: null, postMessage: (data) => sent.push(data) });
  await import('../src/city/grain-worker.js');
  globalThis.onmessage({ data: 64 });
  assert.equal(sent[0].length, 64 * 64 * 4 * MATERIALS_OF.length);
  delete globalThis.onmessage;
  delete globalThis.postMessage;
});

test('the light modes read no tile and take no memory for them', () => {
  assert.equal(materialBytes(MATERIAL_SIZE), 9786709);
  [TERRAIN_FRAGMENT, BUILDING_FRAGMENT, ROAD_FRAGMENT, LANDMARK_FRAGMENT, WALL_FRAGMENT].forEach((shader) => {
    const main = (plain) => expand(shader, plain).split('void main() {').slice(1).join();
    assert.doesNotMatch(expand(shader, true).replace(/\n(vec4|float) (matter|matterAt|finishedOnce)\([\s\S]*?\n}/g, ''), /\b(matter|matterAt|finishedOnce)\(/);
    assert.ok(main(false).length > 0);
  });
  assert.match(expand(ROAD_FRAGMENT, false), /matter\(\d, spot\.xz/);
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /light \? fragment\.replace\('\\n', '\\n#define PLAIN 1\\n'\) : fragment/);
  assert.match(scene, /const materialsShown = light \? /);
});

test('the shader knows the size of every kind, and the surfaces of the city read their own', () => {
  MATERIALS_OF.slice(0, -1).forEach((_, i) => assert.match(MATERIALS, new RegExp(`kind == ${i} \\? vec2`)));
  const read = (shader, name) => assert.match(shader, new RegExp(`matter(At)?\\([^;]*\\b${KINDS[name]}\\b`), name);
  read(BUILDING_FRAGMENT, 'concrete');
  read(TERRAIN_FRAGMENT, 'litter');
  read(ROAD_FRAGMENT, 'asphalt');
  read(ROAD_FRAGMENT, 'concrete');
  ['pavers', 'concrete', 'sand', 'earth'].forEach((name) => read(LANDMARK_FRAGMENT, name));
  assert.match(TERRAIN_FRAGMENT, new RegExp(`\\? ${KINDS.sand} : ${KINDS.earth}, spot\\.xz`));
  read(WALL_FRAGMENT, 'block');
  // Plastered walls, of the houses as of the street pieces, take the finish of the lane's.
  [BUILDING_FRAGMENT, WALL_FRAGMENT, LANDMARK_FRAGMENT].forEach((shader) => assert.match(shader.slice(shader.indexOf('void main()')) + shader, /finished(Once)?\((m|face|q), \w+, \w+, 0\.7\)/));
});

// The rule of the shore, run here as written in the shader, on readings of the map taken at real places.
const shoreSand = (() => {
  const [, body] = SAND.match(/float shoreSand\(vec3 bank\) \{\s*return ([^;]+);/);
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return new Function('smoothstep', 'max', 'bank', `return ${body};`).bind(null, smoothstep, Math.max);
})();

test('the ground drawn for yards stays off the sand of the shore', () => {
  const at = (x, y, z) => shoreSand({ x, y, z });
  assert.equal(at(10.8, 63.5, 1), 1, 'the beach by the kiosks');
  assert.equal(at(4.1, 63.5, 0.13), 1, 'the water line by the mouth, which the mapped beach leaves out');
  assert.equal(at(11, 63.5, 0.45), 1, 'the dune at the top of the beach');
  assert.equal(at(63.5, 63.5, 0), 0, 'a yard behind Soares de Moura');
  assert.equal(at(63.5, 2.5, 0), 0, 'the bank of the river, far from the sea');
  assert.ok(TERRAIN_FRAGMENT.includes('(1.0 - max(strand_, shoreSand(bank)))'), 'the yard detail leaves it out');
});

test('a tile that no longer shows is not read', () => {
  const body = (from) => BUILDING_FRAGMENT.slice(BUILDING_FRAGMENT.indexOf(from), BUILDING_FRAGMENT.indexOf('\n}', BUILDING_FRAGMENT.indexOf(from)));
  [body('float finished(vec2 q'), body('float finishedOnce('), body('vec4 matter(int kind')].forEach((read) => {
    assert.match(read, /if \(seen <= 0\.0\) return /);
    assert.ok(read.indexOf('seen <= 0.0') < read.search(/textureGrad|matterAt\(/), 'before the reading');
  });
});
