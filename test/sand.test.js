import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { SAND, MOUTH_FLAT } from '../src/city/sand.js';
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

test('the streaks run down the head of the flat and turn west along the river, side by side', () => {
  const unit = (name) => grab(new RegExp(`${name} = dot\\(q, vec2\\(([^)]+)\\)\\)`)).split(',').map(Number);
  const [d, n] = [unit('float along'), unit('float across')];
  const bend = Number(grab(/\+ ([\d.]+) \* along \* along/));
  // The way a streak heads at a given distance along it, east and south.
  const heading = (along) => [d[0] - 2 * bend * along * n[0], d[1] - 2 * bend * along * n[1]];
  const [head, foot] = [heading(-40), heading(60)];
  assert.ok(Math.abs(head[0]) < 0.3 && head[1] > 0.8, `south at the head: ${head}`);
  assert.ok(foot[0] < -Math.abs(foot[1]), `west by the river: ${foot}`);
  // Stretched along the way they drain, and broad: several meters across.
  const [across, long] = SAND.match(/noise\(vec2\(across \/ ([\d.]+), along \/ ([\d.]+)\)\)/).slice(1).map(Number);
  assert.ok(across > 5 && long > 5 * across);
  const flat = toWorld(city, MOUTH_FLAT);
  assert.ok(flat.x > 0 && flat.x < city.width && flat.z > 0 && flat.z < city.depth);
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
    assert.match(shader, /mirrored\(spot, gaze, gloss\)/);
    assert.match(shader, /water = mix\(water, SAND_SOAKED \*/);
    assert.match(shader, /cover = max\(cover, \(1\.0 - stone\) \* shoreline/);
    assert.doesNotMatch(shader, /vein\(/);
    assert.doesNotMatch(shader, /float film = smoothstep\(0\.42/);
  }
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /uniform2f\(at\('mouth'\), mouth\.x, mouth\.z\)/);
});
