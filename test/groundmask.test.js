import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COARSE, createGroundMask, groundLight, maskCenter, maskLight, MASK_FADE, MASK_REACH, MASK_UNIT } from '../src/city/groundmask.js';
import { LIGHT, UNIT } from '../src/city/light.js';
import { FINISH_UNIT } from '../src/city/grain.js';
import { MATERIAL_UNIT } from '../src/city/materials.js';
import { readFileSync } from 'node:fs';

test('a mask moves in whole steps, so it does not shimmer', () => {
  const [half] = MASK_REACH;
  assert.deepEqual(maskCenter([0.4, 9, -0.4], half), maskCenter([0, 1, 0], half));
  assert.deepEqual(maskCenter([half / 4, 0, 0], half), [half / 4, 0]);
});

test('the ground fetches its sun and contact and reads no map for them', () => {
  const ground = groundLight(LIGHT);
  assert.match(ground, /float sunAt\(vec3 p, vec3 n\) \{ return min\(maskedAt\(p\.xz\)\.r, moving\(p, n\)\); \}/);
  assert.match(ground, /float contact\(vec3 p, vec3 n\) \{ return maskedAt\(p\.xz\)\.g; \}/);
  assert.ok(ground.includes('vec3 lightOn('));
});

// A graphics context that keeps count of the textures made and what is left of them, and refuses the sizes it is told to.
const context = (refuses = () => false) => {
  const made = [], kept = new Set(), sent = {};
  let last = null, bound = null;
  const own = {
    createTexture: () => ({}),
    texStorage3D: (...a) => { last = a.slice(2); },
    framebufferTextureLayer: (_target, _attachment, map) => { if (!kept.has(map)) { map.spec = last; made.push(last); kept.add(map); } bound = map; },
    deleteTexture: (map) => kept.delete(map),
    checkFramebufferStatus: () => (refuses(bound.spec) ? 'FRAMEBUFFER_UNSUPPORTED' : 'FRAMEBUFFER_COMPLETE'),
    uniform4fv: (name, value) => { sent[name] = [...value]; },
  };
  const gl = new Proxy(own, { get: (o, key) => o[key] ?? (/^[A-Z]/.test(key) ? key : () => ({})) });
  return { gl, made, kept, sent };
};
const painter = (mask, painted) => (eye, time, marks, now = 0, lit = true) => {
  painted.length = 0;
  mask.update(eye, time, marks, lit, ([x, , texel]) => painted.push([x, texel]), now);
  return painted.length;
};
// How far the close and the far picture have come in.
const shown = (mask, world) => { mask.upload((name) => name); return [world.sent.maskAt[3], world.sent.maskAt[7]]; };

test('after a jump a rough picture comes at once, and the fine one a strip a frame', () => {
  const painted = [], frame = painter(createGroundMask(context().gl), painted);
  const [half] = MASK_REACH;
  assert.equal(frame([0, 0, 0], 'now', 'maps'), 2);
  assert.equal(painted[0][1], (2 * half) / COARSE);
  // Sixteen strips of the close one, then sixteen of the far one, and nothing more while nothing changes.
  for (let k = 0; k < 32; k++) assert.equal(frame([0, 0, 0], 'now', 'maps'), 1);
  assert.equal(frame([0, 0, 0], 'now', 'maps'), 0);
  assert.equal(frame([0, 0, 0], 'now', 'redrawn'), 1);
  // Another time, or an eye far off, is rough at once again.
  assert.equal(frame([0, 0, 0], 'then', 'maps'), 2);
  assert.equal(frame([5000, 0, 0], 'then', 'maps'), 2);
});

test('no picture of another time is shown while the maps of this one are not ready', () => {
  const world = context(), mask = createGroundMask(world.gl), painted = [], frame = painter(mask, painted);
  frame([0, 0, 0], '2026', 'maps', 0);
  frame([0, 0, 0], '2026', 'maps', 1000);
  assert.deepEqual(shown(mask, world), [1, 1]);
  assert.equal(frame([0, 0, 0], '1900', null, 1016), 0);
  assert.deepEqual(shown(mask, world), [0, 0]);
});

test('a picture comes in over its time, at first, after a jump and after a descent', () => {
  const world = context(), mask = createGroundMask(world.gl), painted = [], frame = painter(mask, painted);
  const at = (now, eye = [0, 0, 0], marks = 'maps', lit = true) => { frame(eye, '2026', marks, now, lit); return shown(mask, world); };
  assert.deepEqual(at(1000), [0, 0]);
  assert.deepEqual(at(1000 + MASK_FADE / 2), [0.5, 0.5]);
  assert.deepEqual(at(1000 + MASK_FADE), [1, 1]);
  // Up and away no shadow is asked for; back down they start over.
  assert.deepEqual(at(5000, [0, 0, 0], null, false), [0, 0]);
  assert.deepEqual(at(6000), [0, 0]);
  assert.deepEqual(at(7000), [1, 1]);
  // A jump leaves both pictures behind until they are drawn where the eye now is.
  assert.deepEqual(at(8000, [5000, 0, 0], null), [0, 0]);
  assert.deepEqual(at(9000, [5000, 0, 0]), [0, 0]);
  assert.deepEqual(at(9000 + MASK_FADE, [5000, 0, 0]), [1, 1]);
});

test('a picture that cannot be drawn to is made at half the size, or not at all', () => {
  const small = context(([, side]) => side > 1024);
  createGroundMask(small.gl);
  assert.deepEqual([...small.kept].map(({ spec }) => spec[1]), [1024, 1024]);
  const none = context(() => true), mask = createGroundMask(none.gl), painted = [], frame = painter(mask, painted);
  assert.equal(none.kept.size, 0);
  assert.equal(frame([0, 0, 0], 'now', 'maps', 0), 0);
  assert.equal(frame([0, 0, 0], 'now', 'maps', 1000), 0);
  assert.deepEqual(shown(mask, none), [0, 0]);
  // With nothing shown the ground reads full sun, and no picture at all.
  assert.match(LIGHT, /vec2 seen = vec2\(1\.0\);/);
});

test('a phone holds smaller pictures, and the last light mode none', () => {
  const bytes = (light) => { const { gl, made } = context(); createGroundMask(gl, light); return made.reduce((s, [format, w, h, pages]) => s + w * h * pages * (format === 'RG8' ? 2 : 1), 0); };
  assert.equal(bytes(0), 18 * 2 ** 20);
  assert.equal(bytes(1), 4.5 * 2 ** 20);
  assert.equal(bytes(2), 0);
});

test('the mask keeps the full reading of the sun and of the foot of things', () => {
  const full = maskLight(LIGHT);
  // Nothing is smeared unless the slope asks.
  assert.match(full, /float smear = 0\.0;/);
  // Four taps first: full sun and full shade are settled by them, and the soft edge alone pays for more, on one map.
  assert.match(full, /float seen = taps\(i, s\.xy, s\.z, max\(max\(1\.1 \/ side, 0\.13 \/ size\), wide\)\);\n {4}if \(seen > 0\.0 && seen < 1\.0\) \{/);
  assert.match(full, /return 0\.2 \* texture\(lampMaps, vec4\(uv, float\(i\), ref\)\) \+ 0\.8 \* taps\(i, uv, ref, 0\.75 \* spread\);/);
  assert.match(full, /if \(min\(min\(taps\(3, s\.xy, low, 0\.7 \* reach\)[^\n]*>= 1\.0\) return 1\.0;/);
  assert.match(full, /float lit = sum \+ left;/);
  assert.match(full, /return lit;\n\}/);
});

test('no two samplers share a texture unit, and every unit is one WebGL 2 has', () => {
  const read = (file) => readFileSync(new URL(`../src/city/${file}`, import.meta.url), 'utf8');
  const scene = read('scene.js');
  const units = new Map(scene.match(/\['ground',[^\]]*\]/)[0].match(/\w+/g).map((name, i) => [name, i]));
  units.set('sprigs', units.get('sprigs')).set('lampMaps', UNIT).set('maskNear', MASK_UNIT).set('maskFar', MASK_UNIT + 1);
  units.set('finishMap', FINISH_UNIT);
  assert.match(scene, /gl\.uniform1i\(at\('finishMap'\), FINISH_UNIT\)/);
  units.set('materials', MATERIAL_UNIT);
  assert.match(scene, /gl\.uniform1i\(at\('materials'\), MATERIAL_UNIT\)/);
  const declared = [read('shaders.js'), read('light.js'), read('materials.js')].join('').matchAll(/uniform (?:\w+ )?sampler\w+ ([^;]+);/g);
  const names = new Set([...declared].flatMap(([, list]) => list.split(',').map((n) => n.trim())));
  names.forEach((name) => assert.ok(units.has(name), `${name} has no unit`));
  const taken = [...units.values()];
  assert.equal(new Set(taken).size, taken.length, `${[...units]}`);
  // Combined units are 32 at the least; the 16 of the standard are what one shader may read, which linking checks.
  assert.ok(taken.every((unit) => unit >= 0 && unit < 32));
  // What is filled at a unit by number stays clear of those given by name.
  [...scene.matchAll(/texture\((\d+), \(\) =>/g)].forEach(([, unit]) => assert.ok(Number(unit) < UNIT, unit));
});
