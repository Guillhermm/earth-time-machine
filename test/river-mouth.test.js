import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { STREAM_FRAGMENT, STREAM_VERTEX, TERRAIN_FRAGMENT } from '../src/city/shaders.js';
import { MOUTH, SHOALS, STRIDE, chained } from '../src/city/streams.js';
import { budgetFor } from '../src/city/budget.js';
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
  const found = shader.slice(shader.lastIndexOf('void main()')).match(new RegExp(`float ${name} = ([^;]+);`));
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
  assert.ok(at(1, 1) >= 0.12 && at(1, 1) <= 0.5, 'the scarp');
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
  assert.equal(STREAM_FRAGMENT.match(/const vec3 SAND_DRY = [^;]+;/g).length, 1);
  const body = STREAM_FRAGMENT.slice(STREAM_FRAGMENT.indexOf('void main()'));
  assert.ok(body.includes('SAND_DAMP') && body.includes('SAND_SOAKED'));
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
const glsl = (noise, more = {}) => compile(STREAM_FRAGMENT, ['grit'], { noise: () => noise, lavish: 1, float: Number, ...more });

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
  assert.ok(bankSeen({ noise: 0.9, eyeHeight: 0.01 }).seen <= 2.4 * 1.75, 'capped, with its broken top');
  assert.ok(bankSeen({ noise: 0.9, towards: -1, sandy: 0 }).edge > 0, 'an earth step still hides its water');
  assert.equal(bankSeen({ noise: 0.9, towards: -1, sandy: 0 }).seen, 0, 'and shows no face from behind');
});

test('the face of a scarp is painted past the water and nowhere on the water or on a slope', () => {
  const painted = (scarp, deep, water = 0) => {
    const { run, grit, SAND_DRY, SAND_DAMP, SAND_SOAKED } = glsl(0.5);
    return run(between('vec3 wall =', '// Beyond the step'), {
      grit, SAND_DRY, SAND_DAMP, SAND_SOAKED, lit: [1, 1, 1], sunlit: 1, lightOn: () => [1, 1, 1], outward: [0, 1], p: [0, 0, 0], sun: [0, 1, 0], seen: 2, edge: 0,
      deep, pixel: 0.05, water, sandy: 1, scarp, along: 0, moment: [2026, 0, 0, 0], close: 0,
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
  const paint = between('c = mix(c, mix(SAND_', '\n').replaceAll('bars[0]', 'long');
  const color = (long) => {
    const { run, grit, SAND_SOAKED, SAND_DAMP } = glsl(0.5);
    return run(paint, { grit, SAND_SOAKED, SAND_DAMP, lit: [1, 1, 1], c: [0, 0, 0], p: [0, 0, 0], long, water: 1 }, ['c']).c;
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
  const scene = ['scene.js', 'light.js', 'groundmask.js'].map((file) => readFileSync(new URL(`../src/city/${file}`, import.meta.url), 'utf8')).join('');
  const names = [...(STREAM_VERTEX + STREAM_FRAGMENT).matchAll(/^uniform \w+ ([^;]+);/gm)].flatMap(([, list]) => list.split(',').map((n) => n.trim().replace(/\[.*/, '')));
  assert.ok(names.includes('shoals') && names.includes('mouth') && names.includes('lavish'));
  // Textures are bound to their units by name, from a list.
  const unset = names.filter((name) => !scene.includes(`at('${name}')`) && !new RegExp(`'${name}'[,\\]]`).test(scene));
  assert.deepEqual(unset, []);
});

test('a scarp at its highest, broken top and all, is half a meter', () => {
  const { run, grit } = glsl(1);
  const { face } = run(between('float tall =', 'float edge ='), {
    grit, noise: () => 1, CUT: 0.3, strand: () => 0, bank: [5, 0, 1], p: [0, 0, 0], scarp: 1, sandy: 1,
    atMouth: 0, seaward: -100, along: 0, north: 1, facing: 1, lean: 1,
  }, ['face']);
  assert.ok(face > 0.45 && face <= 0.5, `${face} m`);
});

test('a broad river across a surveyed beach is sandy, and nothing else is', () => {
  const sandy = (surveyed, stony, reach) => glsl(0.5).run(between('float sandy =', 'float north ='), { surveyed, bank: [5, 0, stony], reach }, ['sandy']).sandy;
  assert.equal(sandy(1, 1, 6), 1);
  assert.equal(sandy(1, 0, 6), 0, 'off the beach');
  assert.equal(sandy(1, 1, 1), 0, 'a creek');
  assert.equal(sandy(0, 1, 6), 0, 'another time');
});

test('where one bank alone is wooded, that side runs deep and the other shallow', () => {
  const block = between('float lopsided =', '// Toward the sea the channel').replace('at.woods', 'woods').replace('to = sign(at.woods)', 'to = sign(woods)');
  const depth = (woods, across) => glsl(0.5).run(block, {
    noise: () => 0.5, grit: () => 0.5, sign: Math.sign, woods, across, side: [0, 1], reach: 6, p: [0, 0, 0],
    deep: 3, edge: 0, depthm: 1, woodsAt: [0, 0, -1],
  }, ['depthm']).depthm;
  assert.ok(depth(1, 4) > 1.5, 'under the trees');
  assert.ok(depth(1, -4) < 0.6, 'on the open side');
  assert.ok(depth(-1, -4) > 1.5, 'whichever side they stand on');
  assert.equal(depth(0, 4), 1, 'both banks alike');
});

test('the level under a point is read from all five stretches of the chain', () => {
  const [, from, to, body] = STREAM_FRAGMENT.match(/float levelAt\(vec2 p\) \{\n[^\n]*\n\s*for \(int i = (\d+); i < (\d+); i\+\+\) \{\n([\s\S]*?)\n  \}/);
  const points = [0, 1, 2, 3, 4, 5].map((i) => [10 * i, 0]), levels = [0, 1, 2, 3, 4, 5];
  const levelAt = (x) => {
    let found = { best: 1e9, level: levels[2] };
    for (let i = Number(from); i < Number(to); i++) {
      const text = body.replaceAll('pts[i + 1]', 'b').replaceAll('pts[i]', 'a').replaceAll('low[i + 1]', 'high').replaceAll('low[i]', 'base');
      const { run } = glsl(0.5, { distance: (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) });
      found = run(text, { ...found, p: [x, 1], a: points[i], b: points[i + 1], base: levels[i], high: levels[i + 1] }, ['best', 'level']);
    }
    return found.level;
  };
  [5, 15, 25, 35, 45].forEach((x) => assert.ok(Math.abs(levelAt(x) - x / 10) < 1e-9, `at ${x}`));
});

test('the ray is followed to where it meets the sloping water', () => {
  const [, times, step] = STREAM_FRAGMENT.match(/if \(dir\.y < -0\.002\) for \(int i = 0; i < (\d+); i\+\+\) (t = [^\n]*;)/);
  const eye = [0, 10, 0], dir = [0.8, -0.6, 0];
  let t = 5;
  for (let i = 0; i < Number(times); i++) t = glsl(0.5).run(step, { t, eye, dir, levelAt: (xz) => 0.1 * xz[0] }, ['t']).t;
  assert.ok(Math.abs(eye[1] + dir[1] * t - 0.1 * dir[0] * t) < 0.05, `stopped at ${t}`);
});

const scene = () => readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');

test('each attribute of a river stretch is read from its place in the data, the widths beside it too', () => {
  const [, list] = scene().match(/const stretches = streamCells\.sorted, reaches = (\[.*\]);/);
  const layout = JSON.parse(list);
  const sizes = [...STREAM_VERTEX.matchAll(/layout\(location = [1-9]\) in vec(\d) \w+;/g)].map(([, size]) => Number(size));
  assert.deepEqual(layout.map(([size]) => size), sizes);
  let offset = 0;
  layout.forEach(([size, at]) => { assert.equal(at, offset); offset += 2 * size; });
  assert.equal(offset, 2 * STRIDE);
});

test('the finest grain is left out in the light modes only', () => {
  const [, value] = scene().match(/at\('lavish'\), ([^)]*)\);/);
  const lavish = (light) => new Function('light', `return ${value};`)(light);
  const grain = (light) => glsl(0.9, { lavish: lavish(light) }).grit([0, 0]);
  assert.equal(grain(0), 0.9);
  assert.equal(grain(1), 0.5);
  assert.equal(grain(2), 0.5);
});

test('the reflection of the wooded bank comes in by degrees, with no line where one bank starts to differ', () => {
  const block = between('float lopsided =', '// Toward the sea the channel').replace('at.woods', 'woods').replace('to = sign(at.woods)', 'to = sign(woods)');
  const reflection = between('if (woodsAt.z >= 0.0) {', 'float mirror =');
  const sky = (woods) => {
    const { woodsAt } = glsl(0.5).run(block, {
      noise: () => 0.5, grit: () => 0.5, sign: Math.sign, woods, across: 0, side: [0, 1], reach: 6, p: [0, 0, 0],
      deep: 3, edge: 0, depthm: 1, woodsAt: [0, 0, -1],
    }, ['woodsAt']);
    // A ray leaving the water low, toward the trees.
    return glsl(0.5).run(reflection, { woodsAt, out2: [0, 1], up: [0, 0.1, 0.99], sky: [1, 1, 1] }, ['sky']).sky[0];
  };
  let last = sky(0);
  assert.equal(last, 1);
  for (let woods = 0.005; woods <= 1; woods += 0.005) {
    const next = sky(woods);
    assert.ok(Math.abs(next - last) < 0.05, `jumps from ${last} to ${next} at ${woods}`);
    last = next;
  }
  assert.ok(last < 0.1, 'and in full it shows the trees');
});

test('neighbor stretches read the same banks whatever their widths, and narrow ones are left even', () => {
  const block = between('float lopsided =', 'if (lopsided > 0.0)').replace('at.woods', 'woods').replace('to = sign(at.woods)', 'to = sign(woods)');
  const lopsided = (reach) => glsl(0.5).run(block, { sign: Math.sign, woods: 1, reach }, ['lopsided']).lopsided;
  assert.equal(lopsided(4), 0);
  assert.equal(lopsided(6), 1);
});

test('the banks are looked up for every stretch that can paint a broad river, and for no other', () => {
  const broad = (wide, before, after, surveyed = 1) => glsl(0.5).run(between('bool broad =', 'lopBack =', STREAM_VERTEX), { surveyed, wide, halves: [before / 2, after / 2] }, ['broad']).broad;
  assert.equal(broad(12, 12, 12), true);
  assert.equal(broad(6, 12, 6), true, 'a narrow stretch next to a broad one');
  assert.equal(broad(6, 6, 12), true);
  assert.equal(broad(8, 8, 8), false);
  assert.equal(broad(12, 12, 12, 0), false, 'another time');
});

// The passes of scene.js run over a stand-in for the graphics card that notes the state of every draw.
const part = (from, to) => {
  const code = scene(), start = code.indexOf(from), end = code.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} ... ${to}`);
  return code.slice(start, end);
};

const card = () => {
  const state = { test: false, func: null, op: null, writes: 255, blend: null, depth: 'LESS', uniforms: {} };
  const draws = [], uploads = [];
  const calls = {
    enable: (flag) => { if (flag === 'STENCIL_TEST') state.test = true; },
    disable: (flag) => { if (flag === 'STENCIL_TEST') state.test = false; },
    stencilFunc: (...args) => { state.func = args; },
    stencilOp: (...args) => { state.op = args; },
    stencilMask: (mask) => { state.writes = mask; },
    blendFunc: (...args) => { state.blend = args; },
    depthFunc: (value) => { state.depth = value; },
    uniform1f: (name, value) => { state.uniforms[name] = value; },
    bufferData: (target, data) => uploads.push(data.length / STRIDE),
  };
  const gl = new Proxy(calls, { get: (made, name) => made[name] ?? (/^[A-Z_0-9]+$/.test(name) ? name : () => {}) });
  const note = (what, more) => draws.push({ what, test: state.test, func: state.func, op: state.op, writes: state.writes, blend: state.blend, depth: state.depth, step: state.uniforms.step, ...more });
  return { gl, state, draws, uploads, note };
};

const stretches = chained(rows);
test('the river paints each spot once and gives back the depth of the ground only where it painted', () => {
  const { gl, draws, note } = card();
  const given = { surveyed: true, moment: { sea: 0 }, use: () => (name) => name, programs: {}, gl, stream: { array: 'stream', count: 6 }, city: { streams: 3 }, blend: (paint) => paint(), scatter: () => note('river'), streamCells: {}, shown: null, runsOf: () => [], inRuns: () => note('river'), STRIDE, reaches: [], UNDERLAID: 128 };
  new Function(...Object.keys(given), 'at', part('if (surveyed && moment.sea > -5) {\n      at = use(programs.stream);', "lap('rivers');"))(...Object.values(given), null);
  // One pixel's stencil through the passes, by the rules of the card.
  const pass = { ALWAYS: () => true, GEQUAL: (ref, value) => ref >= value, EQUAL: (ref, value) => ref === value, NOTEQUAL: (ref, value) => ref !== value, LESS: (ref, value) => ref < value };
  const apply = (value, { func: [test, ref, mask], op: [, , op], writes }) => {
    if (!pass[test](ref & mask, value & mask)) return value;
    const next = { KEEP: value, REPLACE: ref, INCR: Math.min(255, value + 1), ZERO: 0 }[op];
    return (value & ~writes) | (next & writes);
  };
  const [claim, paint, restore] = draws;
  assert.equal(draws.length, 3);
  // Two stretches cover the same spot of water.
  const water = [claim, claim, paint, paint].reduce(apply, 0);
  assert.equal(apply(0, claim), 1);
  assert.equal(water, 2, 'the first painted, the second turned away');
  assert.equal(pass[restore.func[0]](restore.func[1] & restore.func[2], water & restore.func[2]), true);
  assert.equal(pass[restore.func[0]](restore.func[1] & restore.func[2], 0), false, 'land no stretch claimed');
  assert.equal(apply(water, restore), water);
  assert.doesNotMatch(STREAM_FRAGMENT, /step > 2\.5/);
});

test('no sun shadows where none fall: ice, sand or lava over the land, high up, and the lightest mode', () => {
  const expression = scene().match(/const sunny = ([^;]+);/)[1];
  const sunny = new Function('within', 'clearance', 'moment', `return ${expression};`);
  const moment = { sand: 0, ice: 0, lava: 0 };
  assert.equal(sunny({ shadows: 900 }, 2, moment), true);
  ['sand', 'ice', 'lava'].forEach((cover) => assert.equal(sunny({ shadows: 900 }, 2, { ...moment, [cover]: 1 }), false, cover));
  assert.equal(sunny({ shadows: 900 }, 901, moment), false);
  assert.equal(sunny({ shadows: 0 }, 2, moment), false);
  // Without them no map is planned and no picture of them is shown.
  assert.match(scene(), /const casts = sunny \? planLamps\(/);
  assert.match(scene(), /casts\.length > 0, \(region\) =>/);
});

test('a creek is read along a heading that turns evenly round each bend, not along the chords the curve is measured in', () => {
  const [, turned] = STREAM_FRAGMENT.match(/u - 0\.25 \* \(1\.0 - q\)\),\s*(mix\(p1 - p0, p2 - p1, [^\n]*)\);\n/);
  const { run } = glsl(0.5);
  const points = [[0, 0], [6, 1], [10, 6], [11, 13], [16, 17]];
  const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // The heading at share q of chord j of the bend round point k.
  const heading = (k, j, q) => {
    const { way } = run(`vec2 way = ${turned};`, { p0: middle(points[k - 1], points[k]), p1: points[k], p2: middle(points[k], points[k + 1]), u: j * 0.25, q }, ['way']);
    return Math.atan2(way[1], way[0]);
  };
  for (let k = 1; k < 4; k++) {
    for (let j = 1; j < 4; j++) assert.ok(Math.abs(heading(k, j, 1) - heading(k, j + 1, 0)) < 1e-9, `chords ${j} and ${j + 1} of bend ${k}`);
    if (k < 3) assert.ok(Math.abs(heading(k, 4, 1) - heading(k + 1, 1, 0)) < 1e-9, `bends ${k} and ${k + 1}`);
  }
  assert.ok(Math.abs(heading(2, 4, 1) - heading(2, 1, 0)) > 0.3, 'it does turn');
  assert.match(STREAM_FRAGMENT, /vec2 course = heading\(at\.course, flow\);[\s\S]{0,400}vec4 near_ = creek\(p, dir, course, /);
});

// The creek's own functions, run as they are written, counting what they read of the noise.
const bed = (noise = 0.5) => {
  const read = { count: 0 };
  const functions = compile(STREAM_FRAGMENT, ['some', 'shore', 'bedUnder', 'lipSeen'], { noise: () => { read.count++; return noise; }, sign: Math.sign, float: Number });
  return { ...functions, read };
};
const constant = (name) => Number(STREAM_FRAGMENT.match(new RegExp(`const float [^;]*\\b${name} = ([\\d.]+)`))[1]);

test('a creek lies sunk some decimeters between banks that climb back to the land', () => {
  const { bedUnder } = bed();
  const half = 1.3, slope = constant('SLOPE');
  assert.ok(Math.abs(bedUnder(0, 0, half, 1) + 0.34) < 1e-9, `${bedUnder(0, 0, half, 1)} in the middle`);
  const on = bedUnder(half + slope / 2, 0, half, 1);
  assert.ok(on < -0.05 && on > -0.3, `${on} half way up`);
  assert.equal(bedUnder(half + slope + 0.1, 0, half, 1), 0);
  assert.notEqual(bed(1).shore(1.3, 4, half, 1), bed(0).shore(1.3, 4, half, 1), 'the edge wanders');
});

test('the mud of a bank gives way to the land at its lip instead of ending on a line', () => {
  const { lipSeen } = bed();
  const slope = constant('SLOPE');
  assert.equal(lipSeen(0.1, [0, 0], 1), 1);
  const lip = lipSeen(slope + 0.1, [0, 0], 1);
  assert.ok(lip > 0.05 && lip < 0.95, `${lip} at the lip`);
  assert.equal(lipSeen(slope + 0.6, [0, 0], 1), 0);
  assert.match(STREAM_FRAGMENT, /return vec4\(c, lipSeen\(e, at\.xz, detail\)\);/);
});

test('the fine grain of a creek is read only from near', () => {
  const near = bed(), far = bed();
  near.bedUnder(1.5, 0, 1.3, 1);
  far.bedUnder(1.5, 0, 1.3, 0);
  assert.deepEqual([near.read.count, far.read.count], [3, 1]);
});

test('where streams meet, each spot goes to the stretch whose water is nearest', () => {
  const { claimed } = compile(STREAM_FRAGMENT, ['claimed'], { float: Number });
  assert.ok(claimed(0.5, 0) < claimed(0.2, 0), 'water before any bank');
  assert.ok(claimed(0, 0) < claimed(-0.5, 0), 'the nearer bank');
  assert.ok(claimed(-0.5, 0) < claimed(-0.5, 0.4), 'a side bank before the round end of another stretch');
  assert.equal(claimed(1, 0.4), claimed(2, 0), 'water is water, round an end too');
  assert.match(STREAM_FRAGMENT, /float near = t \* \(close > 0\.0 \? claimed\(deep, beyond\) : 0\.5\);/);
});

test('past a true end water and bank give way to the ground, read by the ground and not in rings', () => {
  const [, line] = STREAM_FRAGMENT.match(/float ended = ([^;]+);/);
  const smoothstep = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const at = (beyond, grain) => new Function('beyond', 'smoothstep', 'noise', `return ${line.replace('p.xz * 2.1', '0')};`)(beyond, smoothstep, () => grain);
  [0, 0.5, 1].forEach((grain) => {
    assert.equal(at(0, grain), 1, 'short of the end all of it stays');
    assert.equal(at(1.6, grain), 0);
  });
  assert.match(STREAM_FRAGMENT, /a \*= ended \* /);
  assert.match(STREAM_FRAGMENT, /bool over = beyond > 0\.0;/);
  assert.match(STREAM_FRAGMENT, /over \? dot\(aside, vec2\(-course\.y, course\.x\)\) : across < 0\.0 \? -off : off, over \? along \+ dot\(aside, course\) : along/);
});

test('a creek that ends on or beside wide water goes on into it, thins out over its water and opens its banks', () => {
  // Every true end is looked at, at the foot and at the head, from the stretches that see it, and nowhere along a river.
  assert.match(STREAM_VERTEX, /bool footHere = distance\(ahead\.xy, b\) < 0\.01, headHere = distance\(back\.zw, a\) < 0\.01;/);
  assert.match(STREAM_VERTEX, /if \(surveyed > 0\.0 && wide < NARROW\)/);
  // A creek that passes wide water by has no true end there, and keeps its water and both banks.
  assert.match(STREAM_VERTEX, /bool atFoot = \(footHere \|\| footNext\) && dead\.y > 0\.5, atHead = !atFoot && \(headHere \|\| headNext\) && dead\.x > 0\.5;\s*if \(atFoot \|\| atHead\) \{/);
  assert.match(STREAM_VERTEX, /if \(gap >= 0\.0\)/);
  assert.match(STREAM_VERTEX, /thins = touching \? vec2\(-3\.0, ONWARD\) : vec2\(0\.0, 2\.0\);/);
  assert.match(STREAM_FRAGMENT, /float past_ = dot\(p\.xz - meets\.xy, meets\.zw\), joining = distance\(p\.xz, meets\.xy\) < 2\.0 \* ONWARD \? smoothstep\(thins\.x, thins\.y, /);
  assert.match(STREAM_FRAGMENT, /max\(reach \+ shift - 0\.3, 0\.35\) \* thread \+ 1\.8 \* joining\)/);
  assert.match(STREAM_FRAGMENT, /a \*= ended \* \(1\.0 - joining\);/);
  const onward = (shader) => Number(/ONWARD = ([\d.]+)/.exec(shader)[1]);
  assert.equal(onward(STREAM_VERTEX), onward(STREAM_FRAGMENT), 'the water goes on as far as it takes to thin out');
});

test('what stands in a creek is seen down to its water, below the land', () => {
  assert.match(STREAM_FRAGMENT, /if \(close > 0\.0 && deep > 0\.0 && dir\.y < -0\.05\) ground = [^;]*\(SUNK - 0\.2\)/);
});

test('where the creek covers the plain strip whole, the strip is not worked out', () => {
  assert.match(STREAM_FRAGMENT, /vec3 c = close < 1\.0 \? brook\(/);
  assert.match(STREAM_FRAGMENT, /vec3 rgb = close < 1\.0 \? /);
});

test('the distance along reaches the shader in meters, canals and ditches marked apart', () => {
  const [line] = STREAM_VERTEX.match(/sized = vec3\([^;]+;/);
  const at = (s, dug) => compile(STREAM_VERTEX, [], { mod: (a, b) => a % b, float: Number }).run(line, { sized: null, wide: 2.6, s, dug }, ['sized']).sized;
  assert.deepEqual(at(1234, false), [1.3, 123.4, 0]);
  assert.ok(Math.abs(at(32768 + 70, true)[1] - 7) < 1e-9);
  assert.equal(at(32768 + 70, true)[2], 1);
});

test('the rivers are chained with the size of the town, or their distances along are in no unit', () => {
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /cellsOf\(chained\(streams, city\), STRIDE, city\)/);
});

test('the creek is drawn over the plain strip wherever the river is close enough for one', () => {
  const block = between('if (close > 0.0) {\n    // Its banks', 'if (a < 0.003) discard;').replace('at.course', 'course0').replace('vec4 near_', 'float near_');
  const drawn = (close) => compile(STREAM_FRAGMENT, [], { creek: () => [0.1, 0.2, 0.3, 0.8], hazed: (c) => c, shaded: (c) => c, noise: () => 0.5, heading: (c) => c, float: Number })
    .run(block, { close, rgb: [1, 1, 1], a: 0, course0: [1, 0], flow: [1, 0], thread: 1, left: 1e3, p: [0, 0, 0], dir: [0, -1, 0], across: 1, off: 1, along: 0, axis: [0, 0], reach: 1.3, shift: 0, deep: 1, beyond: 0, fade: 1, joining: 0 }, ['rgb', 'a']);
  const over = drawn(1);
  [0.1, 0.2, 0.3].forEach((v, i) => assert.ok(Math.abs(over.rgb[i] - v) < 1e-9, `channel ${i}: ${over.rgb[i]}`));
  assert.ok(Math.abs(over.a - 0.8) < 1e-9);
  assert.deepEqual(drawn(0), { rgb: [1, 1, 1], a: 0 });
});

test('the bank fades only past the true end of a river, never round a bend', () => {
  const { tip } = compile(STREAM_FRAGMENT, ['tip'], { float: Number });
  const [line] = STREAM_FRAGMENT.match(/float ends = [^;]+;\s*float beyond = [^;]+;/);
  const run = line.replace(/pts\[(\d)\]/g, 'pt$1');
  const beyond = (pts, p, axis, flow) => compile(STREAM_FRAGMENT, [], { tip, float: Number })
    .run(run, { p: [p[0], 0, p[1]], axis, flow, ...Object.fromEntries(pts.map((v, i) => [`pt${i}`, v])) }, ['beyond']).beyond;
  // A river east and then north, a right angle mapped at (10, 0).
  const bend = [[-10, 0], [0, 0], [10, 0], [10, 10], [10, 20], [10, 30]];
  assert.equal(beyond(bend, [11, -1], [9, 0.5], [0.7, 0.7]), 0, 'outside the corner');
  // The same corner two points before the river ends, so a repeated point is already in sight.
  const nearing = [...bend.slice(0, 5), [10, 20]];
  assert.equal(beyond(nearing, [11, -1], [9, 0.5], [0.7, 0.7]), 0, 'outside a corner short of the end');
  // The same river ending at (10, 0): the points after it repeat the last.
  const ending = [[-30, 0], [-20, 0], [0, 0], [10, 0], [10, 0], [10, 0]];
  assert.ok(Math.abs(beyond(ending, [11.5, 1], [10, 0], [1, 0]) - 1.5) < 1e-9, 'past the end');
  assert.equal(beyond(ending, [5, 1], [5, 0], [1, 0]), 0, 'along its side');
  const head = [[0, 0], [0, 0], [0, 0], [10, 0], [20, 0], [30, 0]];
  assert.ok(beyond(head, [-0.8, 0], [0, 0], [1, 0]) > 0.7, 'before the head');
});

// Every true end of the data, as chained() tells it: where it is, the way into it, and the stops the shader gives its stretch.
const trueEnds = () => {
  const out = chained(rows, city), found = [];
  const [line] = STREAM_VERTEX.match(/stops = wide < NARROW && [^;]+;/);
  const [, narrow] = STREAM_VERTEX.match(/NARROW = ([\d.]+)/);
  for (let i = 0; i < rows.length / 6; i++) {
    const at = (k) => [(out[i * STRIDE + k] / 65535) * city.width, (out[i * STRIDE + k + 1] / 65535) * city.depth];
    const [a, b, back, p1, ahead, n2] = [at(0), at(2), at(6), at(8), at(10), at(12)];
    const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
    const footHere = same(ahead, b), headHere = same(p1, a);
    const footNext = !footHere && same(n2, ahead), headNext = !headHere && same(back, p1);
    const dead = [out[i * STRIDE + 16] ? 1 : 0, out[i * STRIDE + 17] ? 1 : 0];
    const wide = out[i * STRIDE + 4] / 100;
    const dug = rows[i * 6 + 5] >= 32768;
    if (!(dead[0] || dead[1]) || wide >= Number(narrow)) continue;
    const { stops } = compile(STREAM_VERTEX, [], { float: Number }).run(line, { stops: null, wide, dug, NARROW: Number(narrow), headHere, headNext, footHere, footNext, dead }, ['stops']);
    const end = (from, to) => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]); return { at: to, way: [(to[0] - from[0]) / l, (to[1] - from[1]) / l], length: l }; };
    if (dead[0]) found.push({ dug, row: i, stop: stops[0], ...end(headHere ? b : a, headHere ? a : p1) });
    if (dead[1]) found.push({ dug, row: i, stop: stops[1], ...end(footHere ? a : b, footHere ? b : ahead) });
  }
  return found;
};

test('at every true end of the data no water is drawn across the channel, and the creek dies away short of a line', () => {
  const { heading, ebb } = compile(STREAM_FRAGMENT, ['heading', 'ebb'], { float: Number });
  const found = trueEnds();
  assert.ok(found.length > 100, `${found.length} ends`);
  for (const { dug, stop, way, length } of found) {
    assert.ok(length > 0);
    assert.equal(stop > 0, !dug, 'a dug channel keeps its cut end, every other one dies away');
    // At the end point the curve hands over no heading at all: the chord's is taken, so a spot to the side stays to the side.
    const course = heading([0, 0], way);
    for (const side of [-6, -3, 3, 6]) {
      const aside = [way[0] * 0.5 - way[1] * side, way[1] * 0.5 + way[0] * side];
      const across = aside[0] * -course[1] + aside[1] * course[0];
      assert.ok(Math.abs(across - side) < 1e-6);
    }
  }
  // Whatever the grain, nothing is left 2.4 m past the end, all of it 5.5 m short, and between them grass breaks through in
  // patches that come and go over meters.
  assert.equal(ebb(-2.4, 1.6, 1), 0);
  assert.equal(ebb(5.5, -1.6, 0), 1);
  assert.ok(ebb(1, -1.6, 0.5) === 0 && ebb(1, 1.6, 0.5) > 0.9);
  assert.match(STREAM_FRAGMENT, /a \*= ebb\(left, /);
  assert.match(STREAM_FRAGMENT, /deep -= reach \* \(1\.0 - thread\);/);
  // Under trees the damp earth is in their shade.
  assert.match(STREAM_FRAGMENT, /vec3 damp_ = [^;]*\* lit, p, 0\.2\), p\);/);
  assert.match(STREAM_FRAGMENT, /bool level = close < 1\.0 \|\| left < 6\.0;/, 'lit wherever the earth is drawn');
});

test('no creek that ends in the water of another is taken to die there, on the real data', () => {
  const found = trueEnds();
  const corners = (i) => [0, 2].map((k) => [(rows[i * 6 + k] / 65535) * city.width, (rows[i * 6 + k + 1] / 65535) * city.depth]);
  const seg = Array.from({ length: rows.length / 6 }, (_, i) => ({ a: corners(i)[0], b: corners(i)[1], half: rows[i * 6 + 4] / 200 }));
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
  const off = ([x, z], { a: [ax, az], b: [bx, bz] }) => {
    const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k);
  };
  // The stretches joined to one by shared points, within 20 m of it: its own creek.
  const own = (first) => {
    const seen = new Map([[first, 0]]);
    for (const [i, run] of seen) {
      if (run > 20) continue;
      seg.forEach((s, j) => {
        if (!seen.has(j) && [s.a, s.b].some((p) => same(p, seg[i].a) || same(p, seg[i].b))) seen.set(j, run + Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
      });
    }
    return seen;
  };
  const drowned = found.filter(({ at, row }) => {
    const mine = own(row);
    return seg.some((s, j) => !mine.has(j) && off(at, s) <= s.half + 1);
  });
  assert.deepEqual(drowned.map(({ at }) => at.map(Math.round)), []);
  // Mouths around Tabatinga that pinched into the grass.
  for (const mouth of [[28926, 2139], [28966, 2399], [28420, 2240], [28948, 2337], [28474, 2284], [28953, 2307], [27923, 2189], [29210, 2872]]) {
    assert.ok(found.every(({ at }) => Math.hypot(at[0] - mouth[0], at[1] - mouth[1]) > 3), `no end at ${mouth}`);
  }
});
