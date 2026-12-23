import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWorld } from '../src/city/camera.js';
import { STREAM_FRAGMENT, STREAM_VERTEX, TERRAIN_FRAGMENT } from '../src/city/shaders.js';
import { MOUTH, SHOALS, STRIDE, chained, nearby } from '../src/city/streams.js';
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
      grit, SAND_DRY, SAND_DAMP, SAND_SOAKED, lit: [1, 1, 1], outward: [0, 1], p: [0, 0, 0], sun: [0, 1, 0], seen: 2, edge: 0,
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
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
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

test('only the stretches close to the eye are drawn again over the shadows', () => {
  const all = chained(rows);
  const { x, z } = toWorld(city, MOUTH);
  const near = nearby(all, x, z, 450, city.width, city.depth);
  assert.ok(near.length > 0 && near.length < all.length / 20, `${near.length / STRIDE} of ${all.length / STRIDE}`);
  assert.equal(near.length % STRIDE, 0);
  assert.equal(nearby(all, x, z, 1e6, city.width, city.depth).length, all.length);
  assert.equal(nearby(all, -1e6, 0, 450, city.width, city.depth).length, 0);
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
  const state = { test: false, func: null, op: null, blend: null, depth: 'LESS', uniforms: {} };
  const draws = [], uploads = [];
  const calls = {
    enable: (flag) => { if (flag === 'STENCIL_TEST') state.test = true; },
    disable: (flag) => { if (flag === 'STENCIL_TEST') state.test = false; },
    stencilFunc: (...args) => { state.func = args; },
    stencilOp: (...args) => { state.op = args; },
    blendFunc: (...args) => { state.blend = args; },
    depthFunc: (value) => { state.depth = value; },
    uniform1f: (name, value) => { state.uniforms[name] = value; },
    bufferData: (target, data) => uploads.push(data.length / STRIDE),
  };
  const gl = new Proxy(calls, { get: (made, name) => made[name] ?? (/^[A-Z_0-9]+$/.test(name) ? name : () => {}) });
  const note = (what, more) => draws.push({ what, test: state.test, func: state.func, op: state.op, blend: state.blend, depth: state.depth, step: state.uniforms.step, ...more });
  return { gl, state, draws, uploads, note };
};

const stretches = chained(rows);
const shadowText = () => part('if (clearance < within.shadows', "lap('shadows');");
const shadowPasses = ({ light = 0, sea = 0, ice = 0, year = 2026, frames = [[0, 0]] } = {}) => {
  const { gl, state, draws, uploads, note } = card();
  const { within } = budgetFor(light, { within: { shadows: 900, sprigs: 1, leaves: 1, understory: 1 }, woods: { step: 1, part: 1 }, thicket: { step: 1, part: 1 }, understory: { step: 1, part: 1 } });
  const { x, z } = toWorld(city, MOUTH);
  const casts = {};
  const caster = (name) => (cast) => { casts[name] = cast; note(name); };
  const given = {
    within, moment: { year, sea, sand: 0, ice, lava: 0 }, blend: (paint) => paint(), gl, surveyed: !ice,
    build3d: caster('buildings'), grow: caster('trees'), visit: caster('boats'), honor: (name, cast) => caster('landmarks')(cast), enclose: caster('walls'),
    use: (program, cast) => { state.cast = cast; return (name) => name; }, programs: { stream: 'stream' }, lifted: { array: 'lifted', held: 'held', count: 6 },
    nearby, stretches, city, STRIDE, LIFT_STEP: Number(scene().match(/const LIFT_STEP = (\d+);/)[1]),
    scatter: (count, times) => note('lift', { times, cast: state.cast, data: uploads.at(-1) }),
  };
  const run = new Function(...Object.keys(given), 'eye', 'clearance', 'at', `let liftedAt = [Infinity, Infinity], liftedReach = 0, liftedCount = 0;
    return (spot, level) => { eye = [spot[0], 2, spot[1]]; clearance = 2; if (level) within = level; ${shadowText()} };`)(...Object.values(given), null, 0, null);
  frames.forEach(([dx, dz, level]) => run([x + dx, z + dz], level));
  return { draws, uploads, casts, state, within };
};

test('after the shadows the river close by is drawn once more, adding light where a shadow lies on it', () => {
  const { draws, state } = shadowPasses();
  const lift = draws.at(-1);
  assert.equal(lift.what, 'lift');
  assert.equal(lift.step, 3);
  assert.deepEqual(lift.func, ['EQUAL', 0x81, 255]);
  assert.deepEqual(lift.op, ['KEEP', 'KEEP', 'ZERO'], 'once, though stretches overlap');
  assert.deepEqual(lift.blend, ['DST_COLOR', 'ONE']);
  assert.equal(lift.depth, 'LEQUAL');
  assert.ok(lift.test);
  assert.equal(state.depth, 'LESS', 'put back');
  assert.equal(state.test, false);
  draws.slice(0, -1).forEach((draw) => {
    assert.deepEqual(draw.func, ['EQUAL', 0, 0x7f], draw.what);
    assert.deepEqual(draw.op, ['KEEP', 'KEEP', 'INCR'], draw.what);
  });
});

test('no light is given back past the edge of the water', () => {
  assert.match(STREAM_FRAGMENT, /if \(step > 2\.5 && deep <= 0\.0\) discard;/);
});

test('the light comes back only as far as the shadows of the trees reach, in each mode', () => {
  [0, 1].forEach((light) => {
    const { draws, casts, within } = shadowPasses({ light });
    assert.equal(draws.at(-1).cast, casts.trees, `light mode ${light}`);
    assert.equal(casts.trees, within.shadows / 4);
  });
  const fade = (text) => {
    const [, expression] = text.match(/(1\.0 - smoothstep\(0\.4, 1\.0, distance\(p, eye\) \/ thrown\))/);
    return (far) => glsl(0.5).run(`float f = ${expression};`, { p: [far, 0, 0], eye: [0, 0, 0], thrown: 225, distance: (a, b) => Math.abs(a[0] - b[0]) }, ['f']).f;
  };
  const shadow = fade(TERRAIN_FRAGMENT.match(/vec4 dusk\(vec3 p\) \{.*\}/)[0]);
  const back = fade(between('float back =', 'color = vec4(vec3(back)'));
  [0, 100, 150, 200, 225, 300].forEach((far) => assert.equal(back(far), shadow(far), `at ${far} m`));
  const strength = (far) => glsl(0.9).run(between('float back =', 'color = vec4(vec3(back)'), { along: 0, across: 0, time: 0, p: [far, 0, 0], eye: [0, 0, 0], thrown: 225, noise: () => 0.9, distance: (a, b) => Math.abs(a[0] - b[0]) }, ['back']).back;
  assert.ok(strength(0) > 0.4);
  assert.equal(strength(225), 0, 'none where the shadow is gone');
});

test('the stretches drawn again are those within the reach of the shadows, picked anew as the eye or the reach moves', () => {
  const still = shadowPasses({ frames: [[0, 0], [10, 0]] });
  assert.equal(still.uploads.length, 1, 'not on every frame');
  const near = still.draws.at(-1);
  assert.ok(near.times > 0 && near.times < stretches.length / STRIDE / 40, `${near.times} stretches`);
  assert.equal(near.times, near.data, 'as many as were sent');
  const { x, z } = toWorld(city, MOUTH);
  assert.equal(near.times, nearby(stretches, x, z, 225 + 50, city.width, city.depth).length / STRIDE);
  assert.equal(shadowPasses({ frames: [[0, 0], [80, 0]] }).uploads.length, 2);
  const lighter = shadowPasses({ frames: [[0, 0], [0, 0, { shadows: 630 }]] });
  assert.equal(lighter.uploads.length, 2);
  assert.ok(lighter.uploads[1] < lighter.uploads[0]);
});

test('no light is given back where no shadow falls: ice age, the lightest mode, a sea far from today', () => {
  assert.equal(shadowPasses({ ice: 1 }).draws.length, 0);
  assert.equal(shadowPasses({ light: 2 }).draws.length, 0);
  assert.ok(shadowPasses({ sea: -120 }).draws.every((draw) => draw.what !== 'lift'));
});

test('the river leaves its water marked for the shadows, and land unmarked', () => {
  const { gl, draws, note } = card();
  const given = { surveyed: true, moment: { sea: 0 }, use: () => (name) => name, programs: {}, gl, stream: { array: 'stream', count: 6 }, city: { streams: 3 }, blend: (paint) => paint(), scatter: () => note('river'), streamCells: {}, shown: null, runsOf: () => [], inRuns: () => note('river'), STRIDE, reaches: [] };
  new Function(...Object.keys(given), 'at', part('if (surveyed && moment.sea > -5) {\n      at = use(programs.stream);', "lap('rivers');"))(...Object.values(given), null);
  // One pixel's stencil through the passes, by the rules of the card.
  const pass = { ALWAYS: () => true, EQUAL: (ref, value) => ref === value, NOTEQUAL: (ref, value) => ref !== value, LESS: (ref, value) => ref < value };
  const apply = (value, { func: [test, ref, mask], op: [, , op] }) => {
    if (!pass[test](ref & mask, value & mask)) return value;
    return { KEEP: value, REPLACE: ref, INCR: Math.min(255, value + 1), ZERO: 0 }[op];
  };
  const [claim, paint, restore] = draws;
  assert.equal(draws.length, 3);
  // Two stretches cover the same spot of water.
  const water = [claim, claim, paint, paint, restore, restore].reduce(apply, 0);
  assert.equal(water, 0x80);
  assert.equal([paint, restore].reduce(apply, 0), 0, 'land no stretch claimed');
  const { draws: after } = shadowPasses();
  const shadow = after[0], lift = after.at(-1);
  const shaded = [shadow, shadow].reduce(apply, water);
  assert.equal(shaded, 0x81, 'one shadow, however many casters');
  assert.equal(apply(shaded, lift), 0, 'given light once');
  assert.equal(apply(water, lift), water, 'none where no shadow fell');
  assert.equal(apply([shadow].reduce(apply, 0), lift), 1, 'nor on a shadow on land');
});
