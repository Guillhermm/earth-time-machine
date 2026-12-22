import test from 'node:test';
import assert from 'node:assert/strict';
import { TERRAIN_FRAGMENT, SEA_FRAGMENT } from '../src/city/shaders.js';
import { STILLEST, shelterOf } from '../src/city/swell.js';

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
  assert.match(TERRAIN_FRAGMENT, /float shelterAt\(vec2 uv\) \{[^}]*return texelFetch\(arrival,/);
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

test('the bay color follows the shelter only on measured ground with the sea near its level', () => {
  assert.match(SEA_FRAGMENT, /float closed = surveyed \* smoothstep\(8\.0, 4\.0, abs\(moment\.z\)\) \* \(1\.0 - smoothstep\([\d.]+, [\d.]+, shelterAt\(uv\)\)\);/);
});
