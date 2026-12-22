import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { PEOPLE_SINCE } from '../src/city/beach.js';
import { SAND, MOUTH_FLAT } from '../src/city/sand.js';
import { TERRAIN_FRAGMENT, SEA_FRAGMENT } from '../src/city/shaders.js';
import { compile } from './glsl.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const { x, z } = toWorld(city, MOUTH_FLAT);

// The sand is drawn in GLSL; the shader text itself is run here, over a sea at 0, an eye 3 m up and the sun to the east.
const sandAt = ({ year = 2026, lavish = 1, eyeHigh = 3, stubs = {} } = {}) => compile(TERRAIN_FRAGMENT,
  ['hash', 'noise', 'streaks', 'ripples', 'footprints', 'beachSand'],
  { eye: [x, eyeHigh, z], sun: [0.52, 0.66, -0.54], moment: [year, 0, 0, 0], plain: [x, z], lavish, ...stubs });
// Over the flat by default: far from the water, seen from too far for anything fine.
const draw = (gpu, w, { bankX = 30, bankZ = 1, wet = 1, seaside = 1, far = 300 } = {}) => {
  const [color, gloss, pale] = gpu.beachSand(w, [bankX, 99, bankZ], 0.3, seaside, wet, 0.5, far, 0, 0);
  return { color, gloss, pale, light: color[0] + color[1] + color[2] };
};
const grid = (n, step, east = 0, south = 0) => Array.from({ length: n * n }, (_, i) => [x + east + (i % n - n / 2) * step, z + south + (Math.floor(i / n) - n / 2) * step]);
const spread = (values) => Math.max(...values) - Math.min(...values);
const near = (a, b, by = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < by);
// How much a row of points 4 cm apart bends: ripples do, the broad tones of the sand hardly.
const bend = (gpu, options) => {
  const row = Array.from({ length: 400 }, (_, i) => draw(gpu, [x + 20 + i * 0.04, z + 10], options).light);
  return row.slice(2).reduce((sum, v, i) => sum + Math.abs(v - 2 * row[i + 1] + row[i]), 0);
};

test('dry sand is paler than damp and damp than soaked, all beige and none orange', () => {
  const { SAND_DRY, SAND_DAMP, SAND_SOAKED } = sandAt();
  SAND_DRY.forEach((c, i) => assert.ok(c > SAND_DAMP[i] && SAND_DAMP[i] > SAND_SOAKED[i]));
  for (const [r, g, b] of [SAND_DRY, SAND_DAMP, SAND_SOAKED]) assert.ok(r > g && g > b && r / b < 1.3, `${[r, g, b]}`);
});

test('darker streaks cross the flat at the mouth, and nowhere away from it', () => {
  const gpu = sandAt();
  const darkest = (east) => Math.min(...grid(20, 4, east).map((w) => draw(gpu, w).light));
  const [flat, away] = [darkest(0), darkest(600)];
  assert.ok(flat < away - 0.05, `${flat} against ${away}`);
});

test('the streaks run down the head of the flat and turn west along the river, side by side', () => {
  const gpu = sandAt();
  // Over some meters, how much less a streak changes going one way than the other.
  const changes = (south, [dx, dz]) => grid(14, 5, 0, south).reduce((sum, [a, b]) => sum + Math.abs(gpu.streaks([a + 6 * dx, b + 6 * dz], 0.5) - gpu.streaks([a, b], 0.5)), 0);
  assert.ok(changes(-35, [0, 1]) < 0.6 * changes(-35, [1, 0]), 'south at the head');
  assert.ok(changes(70, [-0.88, 0.48]) < 0.6 * changes(70, [0.48, 0.88]), 'west by the river');
});

test('a smooth wet band follows the water, only on sand and only where the sea is near', () => {
  const gpu = sandAt();
  const at = (options) => draw(gpu, [x + 600, z], { bankZ: 0.78, wet: 0, bankX: 1, ...options }).color;
  const { SAND_SOAKED, SAND_DRY } = gpu;
  assert.ok(near(at({}), SAND_SOAKED, 0.01), 'soaked at the water');
  for (const [name, options] of [['up the beach', { bankX: 30 }], ['off the sand', { bankZ: 0.1 }], ['no sea about', { seaside: 0 }]]) assert.ok(near(at(options), SAND_DRY, 0.05), name);
});

test('prints mark dry sand near the eye whenever people are drawn, and not in the light modes', () => {
  const dry = (options, far = 14) => grid(40, 0.11, 600).map((w) => draw(sandAt(options), w, { bankZ: 0.78, wet: 0, far }).light);
  const printed = dry({}), bare = dry({ year: PEOPLE_SINCE - 1 });
  const hollows = printed.filter((v, i) => v < bare[i] - 0.1).length;
  assert.ok(hollows > 40 && hollows < 600, `${hollows} points in hollows`);
  assert.deepEqual(dry({ year: PEOPLE_SINCE }), printed);
  assert.ok(spread(dry({ lavish: 0 })) < 1e-9, 'even in a light mode');
  assert.ok(spread(dry({}, 200)) < 1e-9, 'none far off');
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /moment\.year < PEOPLE_SINCE\) return;/);
});

test('ripples show close on the wet flat, not from far nor in the light modes', () => {
  const close = bend(sandAt(), { far: 14 });
  assert.ok(close > 4 * bend(sandAt(), {}), 'from far');
  assert.ok(close > 4 * bend(sandAt({ lavish: 0 }), { far: 14 }), 'light mode');
});

test('sand mirrors the sky by the water, never where it is dry nor in the light modes', () => {
  const away = [x + 600, z];
  assert.ok(draw(sandAt(), away, { bankX: 0, bankZ: 0.78 }).gloss > 0.9);
  assert.equal(draw(sandAt(), away, { bankZ: 0.78, wet: 0 }).gloss, 0);
  assert.equal(draw(sandAt({ lavish: 0 }), away, { bankX: 0 }).gloss, 0);
});

// The block of the ground shader that lays the sand over the satellite picture. The ring of map readings around the pixel is
// stubbed: wetness of the wettest of them, and meters to the sea of the lowest.
const block = TERRAIN_FRAGMENT.slice(TERRAIN_FRAGMENT.indexOf('float gloss = 0.0, pale = 0.0;'), TERRAIN_FRAGMENT.indexOf('float steep = 1.0 - n.y;'));
const PICTURE = [0.2, 0.3, 0.4];
const ground = ({ surveyed = 1, stone = 0, bankX = 30, bankZ = 1, ringZ = 1, ringX = -10 } = {}) => {
  const gpu = sandAt({ stubs: { bankAt: () => [ringX, 99, ringZ], span: [1, 1] } });
  return gpu.run(block, { surveyed, stone, coarse: 0.3, raw: 0.3, trust: 1, grain: 0.5, far: 300, land: PICTURE, bank: [bankX, 99, bankZ], spot: [x + 600, 0.3, z] }, ['land']).land;
};

test('sand is laid only on the measured ground with the sea where it is, and never on rock', () => {
  assert.ok(!near(ground(), PICTURE));
  for (const [name, options] of [['no survey', { surveyed: 0 }], ['sea far from its level', { surveyed: 0.3 }], ['rock', { stone: 1 }]]) {
    assert.ok(near(ground(options), PICTURE, 1e-9), name);
  }
});

test('no dry line parts the shoreline from the wet flat, and no band lies where the sea is not near', () => {
  const { SAND_DRY, SAND_DAMP } = sandAt();
  const dip = { bankX: 10, bankZ: 0.6 };
  assert.ok(ground(dip)[0] < SAND_DAMP[0] + 0.03, 'damp beside wet sand');
  assert.ok(ground({ ...dip, ringZ: 0.78 })[0] > SAND_DRY[0] - 0.06, 'dry beside dry sand');
  // Past the reach of the shoreline's own wetness, what is left is the band by the water.
  const old = { bankX: 8.8, bankZ: 0.78, ringZ: 0.78 };
  assert.ok(ground({ ...old, ringX: 20 })[0] > ground({ ...old, ringX: -10 })[0] + 0.02, 'no band along the old shoreline inside a flat');
});

test('only the shallowest water over a beach shows the wet sand', () => {
  const line = TERRAIN_FRAGMENT.match(/\n  (water = mix\(water, SAND_SOAKED[^\n]+;)/)[1];
  const sea = [0.1, 0.3, 0.3];
  const at = (depth, sandy = 1) => sandAt().run(line, { water: sea, light: 1, sandy, depth }, ['water']).water;
  assert.ok(at(0)[0] > 0.35, 'sand at the edge');
  assert.ok(near(at(0.35), sea, 1e-9), 'the sea from 35 cm down');
  assert.ok(near(at(0, 0), sea, 1e-9), 'rock');
});

test('the beach and the sea both draw the sand, told where the flat is and which mode runs', () => {
  for (const shader of [TERRAIN_FRAGMENT, SEA_FRAGMENT]) {
    assert.ok(shader.includes(SAND));
    assert.match(shader, /mirrored\(gaze\)/);
    assert.doesNotMatch(shader, /float film = smoothstep\(0\.42/);
  }
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /uniform2f\(at\('plain'\), plain\.x, plain\.z\)/);
  assert.match(scene, /uniform1f\(at\('lavish'\), light \? 0 : 1\)/);
});
