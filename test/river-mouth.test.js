import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { SEA_FRAGMENT, STREAM_FRAGMENT, STREAM_VERTEX } from '../src/city/shaders.js';
import { MOUTH, SHOALS } from '../src/city/streams.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const file = readFileSync(new URL('streams.bin', folder));
const rows = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

// The stretch of river nearest to a spot: how far off its middle and half its width, in meters.
const river = (spot) => {
  const { x, z } = toWorld(city, spot);
  let best = { off: Infinity };
  for (let i = 0; i < rows.length; i += 6) {
    const [ax, az, bx, bz] = [(rows[i] / 65535) * city.width, (rows[i + 1] / 65535) * city.depth, (rows[i + 2] / 65535) * city.width, (rows[i + 3] / 65535) * city.depth];
    const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    const off = Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k);
    if (off < best.off) best = { off, half: rows[i + 4] / 200 };
  }
  return best;
};

// The arithmetic is taken from the shader text and run here.
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rule = (shader, name, names) => {
  const found = shader.match(new RegExp(`float ${name} = ([^;]+);`));
  assert.ok(found, `${name} is in the shader`);
  const scope = { vec2: () => 0, smoothstep, mix, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), max: Math.max, abs: Math.abs, noise: () => 0.5 };
  return new Function(...Object.keys(scope), ...names, `return ${found[1].replaceAll('w / ', '0 * ')};`).bind(null, ...Object.values(scope));
};

test('the mouth is placed where the river ends, and its sand bars lie in the channel', () => {
  assert.ok(river(MOUTH).off < 6, 'on the last stretch of the river');
  assert.ok(Math.abs(Math.hypot(...MOUTH.seaward) - 1) < 0.01, 'a unit step');
  SHOALS.forEach((shoal) => {
    const { off, half } = river(shoal);
    assert.ok(off < half, `${off} m off the middle of a river ${half} m to each side`);
    assert.ok(shoal.across < half, 'it leaves water beside it');
  });
});

test('the river fades out over its last meters instead of running on into the sea', () => {
  const kept = rule(STREAM_FRAGMENT, 'kept', ['atMouth', 'seaward']);
  assert.equal(kept(1, -40), 1, 'upstream');
  assert.equal(kept(1, 8), 0, 'past the shore');
  assert.ok(kept(1, -8) > 0.2 && kept(1, -8) < 0.8, 'by degrees');
  assert.equal(kept(0, 8), 1, 'other rivers are left as they were');
});

test('its brown goes on into the sea, spreading and thinning, and ends', () => {
  const shape = rule(SEA_FRAGMENT, 'plume', ['outward', 'ragged2', 'streak']);
  // With the noise at its middle, the edge is not ragged.
  const plume = (outward, aside) => shape(outward, aside, 0);
  assert.ok(plume(5, 0) > 0.9, 'right off the mouth');
  assert.ok(plume(80, 0) > 0.02 && plume(80, 0) < 0.5, 'thin 80 m out, past the reach of the shore map');
  assert.equal(plume(200, 0), 0, 'gone by 200 m');
  assert.equal(plume(5, 30), 0, 'narrow at the mouth');
  assert.ok(plume(30, 18) > plume(0, 18), 'wider farther out');
  assert.equal(plume(-60, 0), 0, 'none behind the beach');
  assert.match(SEA_FRAGMENT, /silt = max\(silt, [\d.]+ \* closed \* plume\);/);
});

test('across a beach the bank is a scarp of some decimeters or a wet slope, and elsewhere it keeps its step', () => {
  const tall = rule(STREAM_FRAGMENT, 'tall', ['CUT', 'strand', 'bank', 'p', 'scarp', 'sandy', 'atMouth', 'seaward', 'along', 'north']);
  const at = (scarp, sandy, seaward = -100) => tall(0.3, () => 0, 0, { y: 0 }, scarp, sandy, 1, seaward, 0, 1);
  assert.ok(at(1, 1) >= 0.2 && at(1, 1) <= 0.5, 'the scarp');
  assert.ok(at(0, 1) < 0.1, 'the slope');
  assert.equal(at(1, 0), 0.3, 'an earth bank');
  assert.equal(at(1, 1, 0), 0, 'nothing stands at the waterline of the sea');
});

test('a widening river has the same width on both sides of the line between two stretches', () => {
  const past = rule(STREAM_FRAGMENT, 'past', ['along', 's']);
  const reach = rule(STREAM_FRAGMENT, 'reach', ['sized', 'halves', 'past', 's']);
  // Stretches of 10 m with half widths of 5, 6 and 7 m: the second and third, read at the point where they meet.
  const widthAt = (along, half, halves, s) => reach({ x: half }, halves, past(along, s), s);
  const second = widthAt(20, 6, { x: 5, y: 7 }, [0, 0, 10, 20]);
  const third = widthAt(20, 7, { x: 6, y: 7 }, [0, 0, 20, 30]);
  assert.equal(second, 6.5);
  assert.equal(third, second);
});

test('the sand of the banks is named once, where it can be swapped', () => {
  assert.equal(STREAM_FRAGMENT.match(/const vec3 BANK_DRY = [^;]+;/g).length, 1);
  const body = STREAM_FRAGMENT.slice(STREAM_FRAGMENT.indexOf('void main()'));
  assert.ok(body.includes('BANK_DAMP') && body.includes('BANK_SOAKED'));
});

test('a scarp is long and even, and stands only past the edge of the water', () => {
  const [, period] = STREAM_FRAGMENT.match(/float scarp = [^;]*noise\(vec2\(along \/ ([\d.]+),/);
  assert.ok(Number(period) >= 30, `stretches of ${period} m`);
  assert.match(STREAM_FRAGMENT, /cut \*= mix\(1\.0, [^;]*\* \(1\.0 - smoothstep\(edge - pixel, edge \+ pixel, deep\)\), sandy\);/);
});

test('the ray is taken through the strip as it is drawn, so neighbor stretches agree near the eye', () => {
  assert.match(STREAM_VERTEX, /drawn = mix\(spot, eye, [^;]+;\n  gl_Position = camera \* vec4\(drawn, 1\.0\);/);
  assert.match(STREAM_FRAGMENT, /vec3 dir = normalize\(drawn - eye\);/);
});
