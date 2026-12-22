import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { TERRAIN_FRAGMENT, SEA_FRAGMENT, SEA_VERTEX } from '../src/city/shaders.js';
import { BAR, STILLEST, opennessOf, shelterOf, unswept } from '../src/city/swell.js';

// The swash is drawn in GLSL; its arithmetic is pulled out of the shader text and run here.
const grab = (pattern) => {
  const found = TERRAIN_FRAGMENT.match(pattern);
  assert.ok(found, `${pattern} is in the shader`);
  return found[1];
};
const UP = Number(grab(/const float SWASH_UP = ([\d.]+);/));
const js = (glsl) => glsl.replaceAll('pow(', 'Math.pow(').replaceAll('sqrt(', 'Math.sqrt(').replaceAll('max(', 'Math.max(').replaceAll('SWASH_UP', String(UP));
const rise = new Function('cycle', `return ${js(grab(/float rise = ([^;]+);/))};`);
const left = new Function('e', `return ${js(grab(/float left = ([^;]+);/))};`);

test('the sheet runs up in the shorter part of the cycle and ends where it began', () => {
  assert.ok(UP > 0.2 && UP < 0.5, `run up takes ${UP} of the cycle`);
  assert.ok(Math.abs(rise(0) - rise(0.9999)) < 1e-3, 'no jump from one crest to the next');
  const samples = Array.from({ length: 1001 }, (_, i) => i / 1000);
  const top = samples.reduce((a, b) => (rise(b) > rise(a) ? b : a));
  assert.ok(Math.abs(top - UP) < 2e-3, 'highest when the flow turns');
  // Slows on the way up, speeds up on the way down.
  assert.ok(rise(0.05) - rise(0) > rise(UP) - rise(UP - 0.05));
  assert.ok(rise(0.95) - rise(1) > rise(UP) - rise(UP + 0.05));
});

test('the sand is left bare at the moment the falling sheet passes it', () => {
  for (const e of [0.05, 0.3, 0.6, 0.95]) {
    const when = left(e);
    assert.ok(when > UP && when <= 1, `bared while the sheet runs back, not up (${when})`);
    assert.ok(Math.abs(rise(when) - e) < 1e-9, `the sheet stands at ${e} when it leaves`);
  }
});

test('both the sea and the beach draw the swash, read from the waterline and thinner on the way back', () => {
  [TERRAIN_FRAGMENT, SEA_FRAGMENT].forEach((shader) => {
    assert.match(shader, /vec2 edge = w - uphill \* \(bank\.x \+ 6\.0\)/);
    assert.match(shader, /mix\(1\.0, 0\.4, backwash\)/);
    assert.match(shader, /flowAt = w - uphill \* travel/);
  });
});

test('the swell bands fade out where the swell is a few centimeters high, as in a sheltered bay', () => {
  const band = TERRAIN_FRAGMENT.match(/water \*= 1\.0 \+ 0\.11 \* crisp \* min\(sets, 1\.0\) \* smoothstep\(([\d.]+), ([\d.]+), tall\)/);
  assert.ok(band, 'the band strength follows the height of the swell');
  const [low, high] = band.slice(1).map(Number);
  // The shader takes the share the worker stored, with no floor of its own.
  assert.match(TERRAIN_FRAGMENT, /float shareOf\(ivec2 at\) \{ return texelFetch\(arrival, [^;]*\)\.g; \}/);
  // The highest swell left in the bay of Tabatinga (openness 0.1), 6 m deep, in the largest group.
  const tall = 0.4 * (12 / 6) ** 0.25 * 1.25 * shelterOf(0.1);
  const fade = (t) => { const k = Math.min(Math.max((t - low) / (high - low), 0), 1); return k * k * (3 - 2 * k); };
  assert.ok(fade(tall) < 0.15, `bands at ${fade(tall)} of full strength in a bay`);
  assert.equal(fade(0.4), 1);
});

test('closed bays are stiller than before and open beaches are as they were', () => {
  assert.equal(shelterOf(0), STILLEST);
  assert.ok(STILLEST > 0, 'no bay is a mirror');
  assert.ok(shelterOf(0.1) < 0.15, 'Tabatinga');
  for (const open of [0.3, 0.36, 0.7, 0.92, 1]) assert.ok(Math.abs(shelterOf(open) - (0.16 + 0.84 * open)) < 1e-12, `open ${open}`);
  const shares = Array.from({ length: 101 }, (_, i) => shelterOf(i / 100));
  assert.ok(shares.every((v, i) => i === 0 || v >= shares[i - 1]), 'more open is never calmer');
});

// The bay color's arithmetic, run as the shader writes it.
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const run = (name, names) => new Function('smoothstep', 'max', ...names, `return ${SEA_FRAGMENT.match(new RegExp(`float ${name} = ([^;]+);`))[1]};`).bind(null, smoothstep, Math.max);
const closedOf = run('closed', ['surveyed', 'sheltered', 'deep']);
const siltRule = run('silt', ['closed', 'depth', 'bank', 'reached']);
const siltOf = (depth, x, river = 64) => siltRule(1, depth, { x, y: river }, x);

test('the bay color falls on closed, shallow water over measured ground', () => {
  const bay = shelterOf(0.1);
  assert.equal(closedOf(1, bay, 4), 1, 'Tabatinga, 4 m deep');
  assert.equal(closedOf(1, bay, 14), 0, 'deep water in the lee of an island');
  assert.ok(closedOf(1, bay, 9) > 0 && closedOf(1, bay, 9) < 1, 'it fades out with depth');
  assert.equal(closedOf(1, shelterOf(0.77), 2), 0, 'Massaguaçu');
  assert.equal(closedOf(0, bay, 4), 0, 'invented ground, or the sea far from where it is');
});

test('brown water lies over the shallows by the shore and by a river, not far out', () => {
  assert.ok(siltOf(0.3, -10) > 0.5, 'over the sand');
  assert.equal(siltOf(0.3, -63.5), 0, 'past the reach of the shore map');
  assert.equal(siltOf(3, -10), 0, 'deeper water');
  assert.ok(siltOf(2, -63.5, 6) > 0.5, 'by the river');
  assert.equal(siltRule(0, 0.3, { x: -10, y: 6 }, -10), 0, 'open water has none');
  assert.match(SEA_FRAGMENT, /water = mix\(water, vec3\([^)]*\) \* [^;]*, closed \* [\d.]+\);/);
  assert.match(SEA_FRAGMENT, /water = mix\(water, vec3\([^)]*\), silt\);/);
});

test('the surf off the river mouth is a small spot of water just seaward of it', () => {
  const [x, z] = BAR.seaward;
  assert.ok(Math.abs(Math.hypot(x, z) - 1) < 0.01, 'a unit step');
  assert.ok(x < 0, 'out to sea is west of this mouth');
  assert.ok(BAR.along < 120 && BAR.across < 50, 'it stays small');
  assert.ok(Math.abs(BAR.lon + 45.2776) < 0.001 && Math.abs(BAR.lat + 23.5785) < 0.001, 'by the Rio Tabatinga');
});

// The surf's arithmetic, taken from the shader text.
const rule = (name) => SEA_FRAGMENT.match(new RegExp(`float ${name} = ([^;]+);`))[1];
const onBarOf = new Function('surveyed', 'aside', 'out2sea', 'barSize', 'depth', 'smoothstep', 'vec2', 'length', `return ${rule('onBar')};`);
const strength = (surveyed, aside, out2sea, depth) => onBarOf(surveyed, aside, out2sea, { x: BAR.along, y: BAR.across }, depth, smoothstep, (a, b) => [a, b], ([a, b]) => Math.hypot(a, b));
const rollOf = new Function('out2sea', 'time', 'noise', 'vec2', 'w', `return ${rule('roll').replace(/float\(/g, 'Number(').replaceAll('w / ', '0 * ')};`);
const roll = (out2sea, time) => rollOf(out2sea, time, () => 0, () => 0, 0);

test('the lines stand only on the bar, over water and over measured ground', () => {
  assert.equal(strength(1, 0, 0, 2), 1);
  assert.equal(strength(1, BAR.along + 1, 0, 2), 0, 'past its end');
  assert.equal(strength(1, 0, BAR.across + 1, 2), 0, 'too far out');
  assert.ok(strength(1, BAR.across + 1, 0, 2) > 0, 'longer along the shore than across it');
  assert.equal(strength(1, 0, 0, 0.05), 0, 'on the sand');
  assert.equal(strength(0, 0, 0, 2), 0, 'invented ground');
});

test('each line rolls in toward the sand', () => {
  // A second later the same line, the same value of roll, is nearer the shore.
  const perMeter = roll(1, 0) - roll(0, 0);
  const perSecond = roll(0, 1) - roll(0, 0);
  assert.ok(perMeter > 0 && perSecond > 0);
  const moved = -perSecond / perMeter;
  assert.ok(moved < -0.5 && moved > -6, `${moved} m in a second`);
  assert.ok(Math.abs(roll(10 + moved, 1) - roll(10, 0)) < 1e-9);
});

test('the sea near the viewer rises with the same lines the paint draws', () => {
  [SEA_VERTEX, SEA_FRAGMENT].forEach((shader) => assert.match(shader, /vec2 line = barAt\([pw], depth\);/));
});

test('the height and the dark face do not break at a front', () => {
  const at = (shader, name, x, y) => new Function('smoothstep', 'line', 'q', `return ${shader.match(new RegExp(`float ${name} = ([^;]+);`))[1]};`)(smoothstep, { x, y }, y);
  const [behind, ahead] = [1e-6, 1 - 1e-6];
  [[SEA_VERTEX, 'crest'], [SEA_FRAGMENT, 'dark']].forEach(([shader, name]) => {
    assert.ok(Math.abs(at(shader, name, 1, ahead) - at(shader, name, 1, behind)) < 1e-4, `${name} meets at the front`);
    assert.ok(at(shader, name, 1, behind) > 0.2, `${name} is there at the front`);
    assert.ok(at(shader, name, 1, 0.5) < 1e-9, `${name} is gone between lines`);
    for (let q = 0; q < 1; q += 0.001) assert.ok(Math.abs(at(shader, name, 1, q + 0.001) - at(shader, name, 1, q)) < 0.1, `${name} at ${q}`);
  });
  assert.match(SEA_VERTEX, /return near \* \([^;]*\+ crest\);/, 'the sea near the viewer rises with it');
  assert.match(SEA_FRAGMENT, /water \*= 1\.0 - [\d.]+ \* line\.x \* dark;/);
});

test('the face ahead of a front has the strength of that front', () => {
  const lineOf = new Function('roll', 'floor', `return ${SEA_FRAGMENT.match(/float line = (floor[^;]+);/)[1]};`);
  const line = (roll) => lineOf(roll, Math.floor);
  assert.equal(line(2.9), line(3.0));
  assert.equal(line(2.5), 2);
});

test('a narrow hole in the seabed does not fade the bay color', () => {
  const body = SEA_FRAGMENT.match(/deep = min\(depth, ([^;]+)\);/);
  assert.ok(body, 'the depth around is read');
  const around = new Function('moment', 'heightAt', 'spot', 'ring', 'max', `return ${body[1].replace(/spot\.xz ([+-]) ring\.(xy|yx)/g, "'$1$2'")};`);
  const deepAt = (depth, floor) => Math.min(depth, around({ z: 0 }, () => -floor, null, null, Math.max));
  assert.equal(closedOf(1, shelterOf(0.1), deepAt(20, 4)), 1, 'a hole among shallows');
  assert.equal(closedOf(1, shelterOf(0.1), deepAt(20, 20)), 0, 'deep all around');
  assert.match(SEA_FRAGMENT, /if \(depth > 6\.0 && sheltered < 0\.45\) \{/);
});

test('the shelter is blended between the four cells around', () => {
  const body = SEA_FRAGMENT.match(/float shelterAt\(vec2 uv\) \{\s*vec2 g = uv \* cells - 0\.5, f = fract\(g\);\s*ivec2 i = ivec2\(floor\(g\)\);\s*return ([^;]+);/);
  assert.ok(body, 'read from the cell centers around the point');
  const blend = new Function('mix', 'shareOf', 'i', 'ivec2', 'f', `return ${body[1].replace(/i \+ ivec2/g, 'ivec2').replace(/shareOf\(i\)/g, 'shareOf(ivec2(0, 0))')};`);
  const at = (fx, fy) => blend((a, b, t) => a + (b - a) * t, ([x, y]) => 1 + 2 * x + 5 * y, null, (x, y) => [x, y], { x: fx, y: fy });
  assert.equal(at(0, 0), 1);
  assert.equal(at(0.25, 0), 1.5);
  assert.equal(at(0, 0.5), 3.5);
  assert.equal(at(1, 1), 8);
});

test('the scene fills the swell open and tells the shaders where the bar is', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /texture\(6, \(\) => gl\.texImage2D\([^;]*, unswept\(cols \* rows\)\)\);/);
  assert.match(scene, /const bar = toWorld\(city, BAR\);/);
  assert.match(scene, /gl\.uniform4f\(at\('bar'\), bar\.x, bar\.z, \.\.\.BAR\.seaward\);/);
  assert.match(scene, /gl\.uniform2f\(at\('barSize'\), BAR\.along, BAR\.across\);/);
});

test('before the worker answers the whole sea counts as open', () => {
  const field = unswept(3);
  assert.deepEqual([...field], [0, 1, 0, 1, 0, 1]);
  assert.equal(closedOf(1, field[1], 4), 0);
});

test('the worker stores the share the bay keeps, not how open it is', async () => {
  const size = { cols: 60, rows: 60, width: 1680, depth: 1680 };
  // A pool that opens to the sea only through a gap in its south shore.
  const ground = Float32Array.from({ length: 3600 }, (_, i) => {
    const [c, r] = [i % 60, Math.floor(i / 60)];
    return r > 36 && r < 42 && Math.abs(c - 30) > 3 ? 8 : -5;
  });
  let answer;
  globalThis.onmessage = null;
  globalThis.postMessage = (data) => { answer = data; };
  await import('../src/city/swell-worker.js');
  globalThis.onmessage({ data: { ground, shore: new Uint16Array(0), size } });
  const open = opennessOf(ground, size);
  assert.ok(open.some((v) => v < 0.3), 'part of the pool is closed');
  open.forEach((v, i) => assert.equal(answer.swell[i * 2 + 1], Math.fround(shelterOf(v))));
});
