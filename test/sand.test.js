import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { SAND, VEINS, VEINS_ORIGIN, VEINS_REACH } from '../src/city/sand.js';
import { TERRAIN_FRAGMENT, SEA_FRAGMENT } from '../src/city/shaders.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const city = JSON.parse(readFileSync(new URL('city.json', folder)));

// The sand is drawn in GLSL; its arithmetic is pulled out of the shader text and run here.
const grab = (pattern) => {
  const found = SAND.match(pattern);
  assert.ok(found, `${pattern} is in the shader`);
  return found[1];
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const glsl = (args, body) => new Function('smoothstep', 'clamp', 'max', 'min', ...args, `return ${body};`).bind(null, smoothstep, clamp, Math.max, Math.min);
const color = (name) => grab(new RegExp(`const vec3 ${name} = vec3\\(([^)]+)\\);`)).split(',').map(Number);

test('dry sand is paler than damp and damp than soaked, all beige and none orange', () => {
  const [dry, damp, soaked] = ['SAND_DRY', 'SAND_DAMP', 'SAND_SOAKED'].map(color);
  dry.forEach((c, i) => assert.ok(c > damp[i] && damp[i] > soaked[i]));
  for (const [r, g, b] of [dry, damp, soaked]) assert.ok(r > g && g > b && r / b < 1.3, `${[r, g, b]}`);
});

test('the veins cross the flat without running into the river, all inside the box the shader reads', () => {
  const origin = toWorld(city, VEINS_ORIGIN);
  const bytes = readFileSync(new URL('streams.bin', folder));
  const streams = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const river = Array.from({ length: streams.length / 6 }, (_, i) => [(streams[i * 6] / 65535) * city.width, (streams[i * 6 + 1] / 65535) * city.depth]);
  for (const { path, width, shade } of VEINS) {
    assert.ok(shade > 0 && shade <= 1 && width < 3);
    for (const [east, south] of path) {
      assert.ok(east > 10 && east < VEINS_REACH.east - 10 && south > 10 && south < VEINS_REACH.south - 10, `${[east, south]}`);
      const near = Math.min(...river.map(([x, z]) => Math.hypot(origin.x + east - x, origin.z + south - z)));
      assert.ok(near > 4, `${[east, south]} is ${near.toFixed(1)} m from the middle of a river`);
    }
  }
  const drawn = SAND.match(/v = max\(v, vein\(/g).length;
  assert.equal(drawn, VEINS.reduce((n, v) => n + v.path.length - 1, 0));
});

test('sand mirrors the sky by the water and in soaked hollows, never where it is dry', () => {
  const gloss = glsl(['damp', 'edge', 'soaked'], grab(/gloss = (damp \*[^;]+);/));
  assert.ok(gloss(1, 0, 0) > 0.9, 'at the water');
  assert.equal(gloss(1, 30, 0), 0, 'damp and drained');
  assert.ok(gloss(1, 30, 1) > 0.5, 'a pool far up the flat');
  assert.equal(gloss(0, 0, 1), 0, 'dry');
});

test('a smooth wet band follows the water on a beach, and only on sand', () => {
  const band = glsl(['edge', 'bank'], grab(/float band = ([^;]+);/));
  assert.ok(band(2, { z: 0.78 }) > 0.99);
  assert.equal(band(20, { z: 0.78 }), 0);
  assert.equal(band(2, { z: 0.1 }), 0);
});

test('a footprint is a hollow, shaded toward the sun and lit on the far side', () => {
  const print = glsl(['r', 'slope'], grab(/return (\(1\.0 - smoothstep\(0\.7, 1\.25, r\)\)[^;]+);/));
  assert.ok(print(0, 0.8) < print(0, 0) && print(0, -0.8) > print(0, 0));
  assert.ok(print(0, 0) < 0);
  assert.ok(Math.abs(print(2, 1)) === 0, 'nothing outside it');
});

test('the beach and the sea both draw the sand, with no cloud shaped film on it', () => {
  for (const shader of [TERRAIN_FRAGMENT, SEA_FRAGMENT]) {
    assert.match(shader, /beachSand\(spot\.xz, bank, wet/);
    assert.match(shader, /mirrored\(spot, gaze\)/);
    assert.doesNotMatch(shader, /float film = smoothstep\(0\.42/);
  }
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /uniform2f\(at\('mouth'\), mouth\.x, mouth\.z\)/);
});
