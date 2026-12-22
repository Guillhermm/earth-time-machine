import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { STREAM_FRAGMENT, STREAM_VERTEX } from '../src/city/shaders.js';
import { MOUTH, SHOALS } from '../src/city/streams.js';
import { compile } from './glsl.js';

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
  const scope = { vec2: () => 0, smoothstep, mix, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), max: Math.max, abs: Math.abs, noise: () => 0.5, grit: () => 0.5 };
  return new Function(...Object.keys(scope), ...names, `return ${found[1]};`).bind(null, ...Object.values(scope));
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

// The shader text between two of its lines, to be run as it is.
const between = (from, to, shader = STREAM_FRAGMENT) => {
  const start = shader.indexOf(from), end = shader.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} ... ${to}`);
  return shader.slice(start, end);
};
const glsl = (noise, more = {}) => compile(STREAM_FRAGMENT, ['grit'], { noise: () => noise, sparing: 0, float: Number, ...more });

// A bank of sand seen from 10 m off at eye height. The noise sets whether the stretch is a scarp.
const bankSeen = ({ noise, towards = 1, sandy = 1, eyeHeight = 1.7 }) => {
  const length = Math.hypot(10, eyeHeight);
  const { run, grit } = glsl(noise);
  return run(between('float low2 =', 'float depthm ='), {
    grit, noise: () => noise, north: 1, sandy, along: 0, off: 3, axis: [0, 0], p: [0, 0, 3], deep: 0,
    eye: [0, eyeHeight, 3 - 10 * towards], dir: [0, -eyeHeight / length, (10 * towards) / length],
    CUT: 0.3, strand: () => 0, bank: [5, 0, 1], atMouth: 0, seaward: -100,
  }, ['scarp', 'face', 'edge', 'seen']);
};

test('a scarp stands on the far side of a sandy stretch, higher than a slope, and no higher than a few meters of picture', () => {
  const scarp = bankSeen({ noise: 0.9 }), slope = bankSeen({ noise: 0.1 });
  assert.equal(scarp.scarp, 1);
  assert.equal(slope.scarp, 0);
  assert.ok(scarp.seen > 5 * slope.seen && scarp.seen > 1, `${scarp.seen} against ${slope.seen}`);
  assert.equal(bankSeen({ noise: 0.9, towards: -1 }).seen, 0, 'its back is not seen');
  assert.equal(bankSeen({ noise: 0.9, towards: -1 }).edge, 0, 'and sand hides no water');
  assert.ok(bankSeen({ noise: 0.9, eyeHeight: 0.01 }).seen <= 4 * 1.75, 'capped, with its broken top');
  assert.ok(bankSeen({ noise: 0.9, towards: -1, sandy: 0 }).edge > 0, 'an earth step still hides its water');
  assert.equal(bankSeen({ noise: 0.9, towards: -1, sandy: 0 }).seen, 0, 'and shows no face from behind');
});

test('the face of a scarp is painted past the water and nowhere on the water or on a slope', () => {
  const painted = (scarp, deep, water = 0) => {
    const { run, grit, BANK_DRY, BANK_DAMP, BANK_SOAKED } = glsl(0.5);
    return run(between('vec3 wall =', '// Beyond the step'), {
      grit, BANK_DRY, BANK_DAMP, BANK_SOAKED, outward: [0, 1], p: [0, 0, 0], sun: [0, 1, 0], seen: 2, edge: 0,
      deep, pixel: 0.05, water, sandy: 1, scarp, along: 0,
    }, ['cut']).cut;
  };
  assert.ok(painted(1, -1) > 0.95, 'the face');
  assert.equal(painted(0, -1), 0, 'no face without a scarp');
  assert.equal(painted(1, 1), 0, 'none out in the river');
  assert.equal(painted(1, -1, 1), 0, 'none over the water');
});

// The loop over the bars uses indexing the runner does not read, so its body is run once for one bar.
const barAt = (from, size) => {
  const body = between('vec2 from = p.xz - shoals[i].xy;', '\n  }').replace('shoals[i].xy', 'spot').replace('shoals[i].zw', 'size').replace('bars[i]', 'float bar');
  return glsl(0.5).run(body, { p: [from[0], 0, from[1]], spot: [0, 0], size, flow: [-1, 0], side: [0, -1], surveyed: 1 }, ['bar']).bar;
};

test('the sand bars come out of the water as sand, and leave it deep elsewhere', () => {
  assert.match(STREAM_FRAGMENT, /for \(int i = 0; i < 2; i\+\+\) \{\n    vec2 from/);
  assert.equal(barAt([0, 0], [15, 3]), 1);
  assert.equal(barAt([0, 8], [15, 3]), 0);
  assert.equal(barAt([30, 0], [15, 3]), 0);
  const line = between('depthm *= (1.0 - smoothstep(0.0, 0.65', '\n').replaceAll('bars[0]', 'long').replaceAll('bars[1]', 'low');
  const depth = (long, low) => glsl(0.5).run(line, { depthm: 1, long, low }, ['depthm']).depthm;
  assert.equal(depth(1, 0), 0, 'the tongue stands dry');
  assert.ok(depth(0, 1) > 0 && depth(0, 1) < 0.1, 'the patch is just under');
  assert.equal(depth(0, 0), 1);
  const paint = between('c = mix(c, mix(BANK_DAMP', '\n').replaceAll('bars[0]', 'long');
  const color = (long) => {
    const { run, grit, BANK_DRY, BANK_DAMP } = glsl(0.5);
    return run(paint, { grit, BANK_DRY, BANK_DAMP, c: [0, 0, 0], p: [0, 0, 0], long, water: 1 }, ['c']).c;
  };
  assert.ok(color(1)[0] > 0.5, 'sand');
  assert.deepEqual(color(0), [0, 0, 0]);
});

test('toward the sea the channel spreads, loses its depth, its scarp and at last itself', () => {
  const at = (seaward) => {
    const { run } = glsl(0.5);
    const { spread } = run(between('float spread =', 'deep += 3.5'), { atMouth: 1, seaward }, ['spread']);
    const { depthm } = run(between('depthm *= 1.0 - 0.9 * atMouth', '\n'), { depthm: 1, atMouth: 1, seaward }, ['depthm']);
    const { cut } = run(between('cut *= fade *', '\n'), { cut: 1, fade: 1, atMouth: 1, seaward }, ['cut']);
    const { a } = run(between('float kept =', 'if (a < 0.003)'), { a: 1, atMouth: 1, seaward, moment: [0, 0, 0], p: [0, 1, 0] }, ['a']);
    return { spread, depthm, cut, a };
  };
  assert.deepEqual(at(-60), { spread: 0, depthm: 1, cut: 1, a: 1 });
  const end = at(8);
  assert.ok(end.spread === 1 && end.depthm < 0.2 && end.cut === 0 && end.a === 0);
});

test('the woods over a river are those of the map, not every green pixel of the satellite', () => {
  const woodedAt = (value) => compile(STREAM_VERTEX, ['woodedAt'], {
    texelFetch: () => [value / 255, 0, 0, 0], ivec2: (v) => v, float: Number, taken: 0, wooded: () => 1, groundAt: () => 0, span: [1, 1],
  }).woodedAt([80, 80]);
  const woods = Number(STREAM_VERTEX.match(/\.r \* 255\.0 - (\d+)\.0/)[1]);
  assert.equal(woodedAt(woods), 1);
  assert.equal(woodedAt(woods + 1), 0);
});

test('every uniform the rivers declare is set by the scene', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  const names = [...(STREAM_VERTEX + STREAM_FRAGMENT).matchAll(/^uniform \w+ ([^;]+);/gm)].flatMap(([, list]) => list.split(',').map((n) => n.trim().replace(/\[.*/, '')));
  assert.ok(names.includes('shoals') && names.includes('mouth') && names.includes('sparing'));
  // Textures are bound to their units by name, from a list.
  const unset = names.filter((name) => !scene.includes(`at('${name}')`) && !new RegExp(`'${name}'[,\\]]`).test(scene));
  assert.deepEqual(unset, []);
});
