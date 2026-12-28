import assert from 'node:assert/strict';
import { expand } from './glsl.js';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { FADE_FRAMES, FOOT, LIGHT, MOVERS, RANGES, SUN, createLamps, dueLamps, lampStamp, lampsFor, planLamps } from '../src/city/light.js';
import { compile } from './glsl.js';
import { AFLOAT } from '../src/city/beach.js';
import { lens } from '../src/city/cull.js';
import * as SHADERS from '../src/city/shaders.js';

const through = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
const view = (eye, more = {}) => ({ eye, target: [eye[0], eye[2] - 12], clearance: 2, ground: () => 0, ...more });
const scene = () => readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');

test('a sun map looks along the light: what stands toward the sun from a spot lands on the same texel, nearer', () => {
  const [lamp] = planLamps(view([5000, 2, 4000]));
  const floor = through(lamp.matrix, [5001, 0, 4001]);
  const above = through(lamp.matrix, [5001, 0, 4001].map((v, i) => v + SUN[i] * 6));
  assert.ok(Math.abs(above[0] - floor[0]) < 1e-3 && Math.abs(above[1] - floor[1]) < 1e-3);
  assert.ok(above[2] < floor[2] - 0.01);
});

test('the footprint map looks straight down, so that a higher thing hides a lower one', () => {
  const foot = planLamps(view([5000, 2, 4000])).find((l) => l.layer === 3);
  const [low, high] = [0, 3].map((y) => through(foot.matrix, [5000, y, 4000]));
  assert.ok(Math.abs(low[0] - high[0]) < 1e-6 && Math.abs(low[1] - high[1]) < 1e-6);
  assert.ok(high[2] < low[2]);
  assert.equal(foot.half, FOOT);
});

test('the eye stays well inside every map, and a map is kept while the eye turns or steps a little', () => {
  const wanted = planLamps(view([5000, 2, 4000]));
  assert.deepEqual(wanted.map((l) => l.layer), [0, 1, 2, 3, MOVERS]);
  wanted.forEach((l) => {
    const [x, y] = through(l.matrix, [5000, 0, 4000]);
    assert.ok(Math.abs(x) < 0.3 && Math.abs(y) < 0.3, `layer ${l.layer}: ${x} ${y}`);
  });
  const turned = planLamps(view([5000, 2, 4000], { target: [5012, 4000] }));
  assert.deepEqual(turned.map((l) => l.key), wanted.map((l) => l.key));
  const far = planLamps(view([5000 + RANGES[1], 2, 4000]));
  assert.ok(far.every((l, i) => l.layer === 2 || l.layer === MOVERS || l.key !== wanted[i].key));
});

test('as the eye rises the maps widen, the footprints go, and none grows past the town', () => {
  const high = planLamps(view([5000, 120, 4000], { clearance: 120 }));
  assert.deepEqual(high.map((l) => l.layer), [0, 1, 2]);
  assert.equal(high[0].half, RANGES[0] * 4);
  assert.ok(planLamps(view([5000, 800, 4000], { clearance: 800 })).every((l) => l.half <= 3200));
});

test('the light modes draw fewer and coarser maps, and the second none', () => {
  assert.deepEqual(lampsFor(0), { size: 2048, layers: [0, 1, 2, 3, MOVERS] });
  assert.deepEqual(lampsFor(1).layers, [0, 1]);
  assert.equal(planLamps(view([0, 2, 0], { light: 2 })).length, 0);
});

test('a first frame draws every map, afterwards one stale map a frame, and what moves on every frame', () => {
  const wanted = planLamps(view([5000, 2, 4000]));
  const drawn = new Map();
  const layers = (stamp) => dueLamps(wanted, drawn, stamp).map((l) => l.layer);
  assert.deepEqual(layers('a'), [0, 1, 2, 3, MOVERS]);
  wanted.forEach((l) => drawn.set(l.layer, { key: l.key, stamp: 'a' }));
  assert.deepEqual(layers('a'), [MOVERS]);
  assert.deepEqual(layers('b'), [0, MOVERS]);
});

test('every part of the time is in the stamp of a map, and the rest of what it shows is not', () => {
  const moment = { year: 2026, from: null, to: null, blend: 0, sea: 0 };
  const base = lampStamp(moment, true);
  Object.entries({ year: 1975, from: 'dunes', to: 'dunes', blend: 0.5, sea: 3 }).forEach(([key, value]) => {
    assert.notEqual(lampStamp({ ...moment, [key]: value }, true), base, key);
  });
  assert.notEqual(lampStamp(moment, false), base);
  assert.match(scene(), /sunMaps\.update\(casts, lampStamp\(moment, surveyed\), paintCasters, `\$\{changes\}`, warming \? undefined : performance\.now\(\), changes !== shaded\)/);
});

// A graphics card that keeps the storage asked for and the last values of each uniform array.
const card = () => {
  const sent = new Map(), storage = [];
  const gl = new Proxy({
    uniform1fv: (name, values) => sent.set(name, [...values]), uniform1i: () => {}, uniformMatrix4fv: () => {}, checkFramebufferStatus: () => 0,
    texStorage3D: (...args) => storage.push(args.slice(3)),
  }, { get: (own, key) => own[key] ?? (/^[A-Z0-9_]+$/.test(key) ? 0 : () => ({})) });
  return { gl, sent, storage };
};

const lit = (lamps, sent) => { lamps.upload((name) => name); return sent.get('lampOn'); };

test('every wanted map is painted and then read', () => {
  const { gl, sent } = card();
  const lamps = createLamps(gl);
  const painted = [];
  const wanted = planLamps(view([5000, 2, 4000]));
  assert.equal(lamps.update(wanted, 'a', (l) => painted.push(l.layer)), 5);
  assert.deepEqual(painted, [0, 1, 2, 3, MOVERS]);
  assert.deepEqual(lit(lamps, sent), [1, 1, 1, 1, 1]);
  lamps.upload((name) => name, true);
  assert.deepEqual(sent.get('lampOn'), [0, 0, 0, 0, 0], 'no map is read while one is drawn');
});

test('while the time changes no map of another time is read, and each comes back by degrees', () => {
  const { gl, sent } = card();
  const lamps = createLamps(gl);
  const wanted = planLamps(view([5000, 2, 4000]));
  const painted = [];
  const frame = (stamp) => { painted.length = 0; lamps.update(wanted, stamp, (l) => painted.push(l.layer)); return lit(lamps, sent); };
  frame('a');
  ['b', 'c', 'd'].forEach((stamp) => {
    const on = frame(stamp);
    assert.deepEqual(painted, [0, MOVERS]);
    assert.deepEqual(on.slice(1, 4), [0, 0, 0], `year ${stamp}`);
    assert.ok(on[0] > 0 && on[0] < 1, `${on[0]}`);
  });
  let on;
  for (let i = 0; i < 3 + FADE_FRAMES; i += 1) on = frame('d');
  assert.deepEqual(on, [1, 1, 1, 1, 1]);
});

test('a map redrawn for a step of the eye stays in full', () => {
  const { gl, sent } = card();
  const lamps = createLamps(gl);
  lamps.update(planLamps(view([5000, 2, 4000])), 'a', () => {});
  lamps.update(planLamps(view([5030, 2, 4000])), 'a', () => {});
  assert.equal(lit(lamps, sent)[0], 1);
});

test('a street swapped in redraws the maps in turn, each read as it was until then', () => {
  const { gl, sent } = card();
  const lamps = createLamps(gl);
  const wanted = planLamps(view([5000, 2, 4000]));
  lamps.update(wanted, 'a', () => {}, '0 0');
  const painted = [];
  for (let i = 0; i < 4; i++) {
    lamps.update(wanted, 'a', ({ layer }) => painted.push(layer), '0 1');
    assert.deepEqual(lit(lamps, sent).slice(0, 4), [1, 1, 1, 1], `frame ${i}`);
  }
  assert.deepEqual(painted.filter((layer) => layer !== MOVERS), [0, 1, 2, 3]);
});

test('a mode holds no more layers than it draws, and the second none', () => {
  [[0, [2048, 2048, 5]], [1, [1024, 1024, 2]]].forEach(([light, size]) => {
    const { gl, storage } = card();
    createLamps(gl, light);
    assert.deepEqual(storage.at(-1), size, `light ${light}`);
  });
  const { gl, storage } = card();
  createLamps(gl, 2);
  assert.deepEqual(storage, [[1, 1, 1]]);
});

const sources = Object.entries(SHADERS).filter(([, text]) => typeof text === 'string');
// Built into GLSL ES 3.00, and the keywords that look like calls.
const BUILTIN = new Set(('abs acos all any asin atan ceil clamp cos cross dFdx dFdy degrees determinant distance dot equal exp exp2 floor fract fwidth greaterThan greaterThanEqual inverse inversesqrt isinf isnan length lessThan lessThanEqual log log2 max min mix mod modf normalize not notEqual outerProduct pow radians reflect refract round sign sin smoothstep sqrt step tan texelFetch texture textureGrad textureLod textureSize transpose trunc ' +
  'bool int uint float vec2 vec3 vec4 bvec2 bvec3 bvec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 mat2 mat3 mat4 if for while switch return layout').split(' '));

test('no shader calls a function it does not define', () => {
  assert.ok(sources.length > 20);
  sources.forEach(([name, text]) => {
    const code = text.replace(/\/\/[^\n]*/g, '');
    const structs = [...code.matchAll(/\bstruct (\w+)/g)].map((m) => m[1]);
    const types = ['void', 'float', 'int', 'bool', 'vec[234]', 'mat[234]', ...structs].join('|');
    const own = new Set([...structs, ...[...code.matchAll(new RegExp(`\\b(?:${types})\\s+(\\w+)\\s*\\(`, 'g'))].map((m) => m[1])]);
    const missing = [...code.matchAll(/(?<![.\w])([A-Za-z_]\w*)\s*\(/g)].map((m) => m[1]).filter((f) => !BUILTIN.has(f) && !own.has(f));
    assert.deepEqual([...new Set(missing)], [], name);
  });
});

test('the tone curve is put on once, with the haze', () => {
  sources.forEach(([name, text]) => {
    const calls = [...text.replace(/\/\/[^\n]*/g, '').matchAll(/(?<!vec3 )\btoned\(/g)].length;
    assert.equal(calls, /vec3 hazed\(/.test(text) ? 1 : 0, name);
  });
});

test('what casts has the shape that is drawn', () => {
  // The plain box's flat lid lies over the recessed roof of the rich one.
  assert.match(scene(), /const wanted = cast \|\| away < within\.rich \? rich : box;/);
  const { LANDMARK_FRAGMENT, WALL_FRAGMENT } = SHADERS;
  const casting = (text) => text.slice(text.indexOf('void main()')).match(/\n  if \(thrown > 0\.0\) \{[\s\S]*?\n  \}/)[0];
  assert.match(casting(LANDMARK_FRAGMENT), /if \(granite && emerged\(spot\) < 0\.0\) discard;/);
  assert.match(casting(WALL_FRAGMENT), /if \(above > 0\.06\) discard;/);
  assert.match(LANDMARK_FRAGMENT, /float above = emerged\(spot\);/);
});

test('a steep bank is not darkened as the foot of a wall', () => {
  const { TERRAIN_FRAGMENT } = SHADERS;
  assert.match(TERRAIN_FRAGMENT, /soil = true;\n  vec3 lamp = lightOn\(spot, n, sunlit\);/);
  // The ground reads no map but the movers': the slope and the many taps belong to the mask, drawn once.
  const { TERRAIN_VERTEX, MASK_FRAGMENT } = SHADERS;
  assert.ok(!TERRAIN_VERTEX.includes('vec3 lie'));
  assert.match(MASK_FRAGMENT, /smear = 1\.0 - smoothstep\(0\.6, 0\.97, dot\(lie, sun\) \/ sun\.y\);/);
  assert.match(TERRAIN_FRAGMENT, /float sunAt\(vec3 p, vec3 n\) \{ return min\(maskedAt\(p\.xz\)\.r, moving\(p, n\)\); \}/);
  // Ground turned from the sun reads nothing.
  assert.match(TERRAIN_FRAGMENT, /float sunlit = facing_ > 0\.0 \? mix\(0\.55, sunAt\(spot, n\), facing_\) : 0\.55;/);
});

// The warm draw of scene.js, over a stand-in card that draws the listed kinds each time.
const warming = (light, kinds) => {
  const [, body] = scene().match(/\n  (const met = new Set\(\);[\s\S]*?return pinned;\n  \};)\n/);
  const drawn = [], handles = kinds.map(() => ({}));
  let current = null;
  const forgotten = [];
  const gl = {
    getParameter: (what) => (what === 'program' ? current : null), CURRENT_PROGRAM: 'program', FRAMEBUFFER_BINDING: 'frame', isEnabled: () => false, getVertexAttrib: () => false,
    drawArrays: (...args) => drawn.push(args[0]), drawElements: () => {}, drawArraysInstanced: () => {}, drawElementsInstanced: () => {},
  };
  const plain = gl.drawArrays;
  const draw = () => kinds.forEach((kind, i) => { current = handles[i]; gl.drawArrays(kind); });
  const warm = new Function('gl', 'light', 'programs', 'draw', 'sunMaps', `let warming = false, pinned = false;\n${body}\nreturn warm;`)(gl, light, handles.map((handle) => ({ handle })), draw, { forget: (layer) => { forgotten.push(layer); } });
  return { warm, drawn, gl, plain, forgotten };
};

test('a street is set up one kind of draw a frame, a map at a time, and ends with the partial maps forgotten', () => {
  const card = warming(0, ['box', 'tree', 'wall']);
  const answers = Array.from({ length: 7 }, () => card.warm());
  assert.deepEqual(answers, [true, true, true, true, true, true, false]);
  assert.deepEqual(card.drawn, ['box', 'tree', 'wall']);
  assert.deepEqual(card.forgotten, [0, 1, 2, 3, 4, 0, 1, undefined]);
  assert.equal(card.gl.drawArrays, card.plain);
});

test('the street swapped in by the warm-up stays until it ends or a descent takes over', () => {
  assert.match(scene(), /const streets = pinned && !warming \? \{ shown: modeled, changed: false \} : swap\(eye, clearance\);/);
  assert.match(scene(), /if \(pinned && !warming && clearance < within\.shadows\) \{ pinned = false; sunMaps\.forget\(\); \}/);
});

test('the light modes set up no street ahead', () => {
  [1, 2].forEach((light) => {
    const card = warming(light, ['box']);
    assert.equal(card.warm(), false);
    assert.deepEqual(card.drawn, []);
  });
});

test('the street is set up after the cover lifts, close to the ground, on today whatever time is shown', () => {
  const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
  assert.ok(main.indexOf('cold = scene.warm(street,') > main.indexOf('const frame = (now) =>'));
  assert.match(main, /warmed = cold && !trip && !shadowed && calm;/);
  // Only the sea's program is compiled under the cover.
  assert.ok(main.indexOf('scene.prime(street,') < main.indexOf('loading.done();'));
  assert.match(scene(), /only\(view, moment, 0, \(kind\) => kind\.startsWith\(sea\) && Boolean\(met\.add\(kind\)\)\);/);
  assert.match(main, /scene\.warm\(street, \{ \.\.\.momentAt\(STOPS\.length - 1\), from: moment\.from, to: moment\.to, blend: moment\.blend \}, time\);/);
  assert.match(main, /if \(!warmed\) scene\.watchSpeed\(gap, /);
  const [, distance] = main.match(/const WARMUP = \{[^}]*distance: (\d+)/);
  assert.ok(Number(distance) < 25);
  assert.match(scene(), /clearance < SEA_FROM && \(swellSince !== null \|\| warming\) &&/);
});

test('the ground takes the light that falls on it', () => {
  const { TERRAIN_FRAGMENT } = SHADERS;
  const lamp = TERRAIN_FRAGMENT.match(/vec3 lamp = .*;/)[0], applied = TERRAIN_FRAGMENT.match(/\n  (land \*= lamp [^\n]+;)/)[1];
  const lightOn = () => [0.5, 0.25, 0.125];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const out = compile(TERRAIN_FRAGMENT, [], { mix }).run(`${lamp}\n${applied}`, { lightOn, spot: [0, 0, 0], n: [0, 1, 0], sunlit: 1, land: [1, 1, 1], aloft: () => 0 }, ['land']).land;
  assert.deepEqual(out, [0.5, 0.25, 0.125]);
});

test('only what stays put goes onto the maps that are kept', () => {
  const text = scene();
  const kept = text.slice(text.indexOf('const visit = (cast, moving = false) => {'), text.indexOf('const line = (cast) => {'));
  assert.match(kept, /if \(cast && moving !== \(kind === STROLLING \|\| kind >= AFLOAT\)\) return;/);
  assert.match(text, /if \(lamp\.layer === MOVERS\) \{\s*if \(surveyed\) visit\(lamp\.reach, true\);/);
});

test('casters outside a map are left out by the same lens as the view uses', () => {
  const [lamp] = planLamps(view([5000, 2, 4000]));
  const sees = lens(lamp.matrix);
  assert.ok(sees(5000, 0, 4000, 1));
  assert.ok(!sees(5000 + 200, 0, 4000, 1));
});

test('nothing is flattened onto the ground any more, and the maps are drawn before the frame', () => {
  const text = scene();
  const frame = text.slice(text.indexOf('sunMaps.update('), text.indexOf('return { camera, eye };'));
  assert.ok(frame.indexOf('paintSky()') > 0 && frame.indexOf('paintGround()') > frame.indexOf('paintSky()'));
  assert.doesNotMatch(readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8'), /fallen\(|dusk\(/);
});

test('each surface is lit as many times as it has kinds of surface to light, and no more', () => {
  const times = { BEAST: 1, BRIDGE: 1, BUILDING: 2, COLLAR: 0, LANDMARK: 9, LEAFY: 3, MASK: 0, PALM: 3, ROAD: 1, ROCK: 1, SEA: 2, SKY: 0, SPRAY: 0, STREAM: 2, TERRAIN: 2, THING: 1, TREE: 2, WAKE: 0, WALL: 1 };
  Object.entries(SHADERS).filter(([name]) => name.endsWith('_FRAGMENT')).forEach(([name, text]) => {
    // With and without the tiles, which the light modes leave out.
    [true, false].forEach((plain) => {
      const calls = expand(text, plain).slice(expand(text, plain).indexOf('void main()')).match(/\b(daylight|lightOn)\(/g) ?? [];
      assert.equal(calls.length, times[name.replace('_FRAGMENT', '')], `${name} ${plain}`);
    });
  });
});

test('a surface takes one comparison a map, and only the mask takes many', () => {
  const { BUILDING_FRAGMENT, MASK_FRAGMENT } = SHADERS;
  const sunAt = (text) => text.match(/\nfloat sunAt\(vec3 p, vec3 n\) \{[\s\S]*?\n\}/)[0];
  assert.ok(!sunAt(BUILDING_FRAGMENT).includes('for (') && !sunAt(BUILDING_FRAGMENT).includes('softTaps'));
  assert.match(sunAt(BUILDING_FRAGMENT), /return min\(lit, moving\(p, n\)\);/);
  // What moves is not baked into the mask.
  assert.match(sunAt(MASK_FRAGMENT), /softTaps\(i, s\.xy, s\.z, soft\)/);
  assert.ok(!sunAt(MASK_FRAGMENT).includes('lampOn[4]'));
  assert.match(MASK_FRAGMENT, /float foot = max\(taps\(3, s\.xy, seat/);
});

test('water in a shadow is darker than water in the sun', () => {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const { STREAM_FRAGMENT } = SHADERS;
  assert.match(STREAM_FRAGMENT, /float sunlit = close < 1\.0 \? sunAt\(p, vec3\(0\.0, 1\.0, 0\.0\)\) : 0\.0;/);
  const shade = STREAM_FRAGMENT.match(/\n  (c \*= mix\(vec3\([^)]*\), vec3\(1\.0\), sunlit\);)/)[1];
  const water = (sunlit) => compile(STREAM_FRAGMENT, [], { mix }).run(shade, { c: [1, 1, 1], sunlit }, ['c']).c;
  water(0).forEach((v, i) => assert.ok(v < water(1)[i] - 0.1, `channel ${i}`));
});

test('a surface is read off itself toward the sun, more where the sun grazes it and never far', () => {
  const { BUILDING_FRAGMENT } = SHADERS;
  assert.match(BUILDING_FRAGMENT, /float off = min\(texel, 0\.25\);/);
  assert.match(BUILDING_FRAGMENT, /vec4\(p \+ n \* off \* \(0\.4 \+ slant\) \+ sun \* off \* 0\.2, 1\.0\)/);
  assert.match(BUILDING_FRAGMENT, /slant = 1\.0 - clamp\(dot\(n, sun\), 0\.0, 1\.0\)[,;]/);
  assert.match(readFileSync(new URL('../src/city/light.js', import.meta.url), 'utf8'), /gl\.polygonOffset\(1\.5, 2\);/);
});

test('a sun map stands on a whole step, so shadows do not crawl as the eye moves', () => {
  planLamps(view([5003.7, 2, 4001.3])).forEach(({ layer, matrix }) => {
    // Its middle is a whole number of quarter half sides along both of its own axes.
    [matrix[12], matrix[13]].forEach((v) => assert.ok(Math.abs(v * 4 - Math.round(v * 4)) < 1e-2, `map ${layer}: ${v * 4}`));
  });
});

test('what floats shades the water plainly, and its own shaded corners are not left to the sky', () => {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const { SEA_FRAGMENT, THING_FRAGMENT } = SHADERS;
  assert.match(SEA_FRAGMENT, /float shade = depth > 0\.0 \? sunAt\(spot \+ vec3\(spark\.x, 0\.0, spark\.z\) \* 0\.6, vec3\(0\.0, 1\.0, 0\.0\)\) : sunlit;/);
  const water = SEA_FRAGMENT.match(/\n  (water \*= mix\(vec3\([^)]*\), vec3\(1\.0\), shade\);)/)[1];
  const out = compile(SEA_FRAGMENT, [], { mix }).run(water, { water: [1, 1, 1], shade: 0 }, ['water']).water;
  assert.ok(out[0] < 0.6 && out[1] < 0.7);
  // Only what floats gets the light thrown back; people and umbrellas in shade stay in shade.
  assert.match(THING_FRAGMENT, /c = dye \* lightOn\(spot, n, mix\(kind > 5\.5 \? 0\.25 : 0\.0, 1\.0, sunlit\)\);/);
  assert.equal(AFLOAT, 6);
});

test('a coarse map takes larger flecks of sun, which fine ones would turn into stripes', () => {
  const { LEAFY_FRAGMENT } = SHADERS;
  assert.match(LEAFY_FRAGMENT, /vec2 q = \(p\.xz - sun\.xz \/ sun\.y \* p\.y\) \* min\(1\.0, 0\.04 \/ max\(lampGrain, 0\.001\)\);/);
  assert.match(scene(), /texel = \(lamp\.half \* 2\) \/ lamp\.size;/);
  assert.match(scene(), /gl\.uniform1f\(at\('lampGrain'\), texel\);/);
  // Only the finest map keeps the flecks at their own size.
  const sizes = planLamps(view([5000, 2, 4000])).filter(({ layer }) => layer < 2).map(({ half, size }) => Math.min(1, 0.04 / ((half * 2) / size)));
  assert.equal(sizes[0], 1);
  assert.ok(sizes[1] < 0.4);
});

test('a context lost in the warm-up is tried again lighter, one lost later is not', () => {
  const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
  const [, body] = main.match(/\n    lost: \(\) => \{\n([\s\S]*?)\n    \},\n/);
  const lose = (opened, warmedAt, light = 0) => {
    const done = [];
    new Function('opened', 'warmedAt', 'light', 'performance', 'sessionStorage', 'LIGHT', 'location', 'loading', 'strings', 'lang', 'stage', 'graphicsName', body)(
      opened, warmedAt, light, { now: () => 100000 }, { setItem: (k, v) => done.push(`light ${v}`) }, 'key', { reload: () => done.push('reload') }, { fail: () => done.push('fail') }, { en: {} }, 'en', 'run', () => 'card');
    return done;
  };
  assert.deepEqual(lose(false, -Infinity), ['light 1', 'reload']);
  assert.deepEqual(lose(true, 99000), ['light 1', 'reload']);
  assert.deepEqual(lose(true, 90000), ['fail']);
  assert.deepEqual(lose(true, 99000, 2), ['fail']);
  assert.match(main, /if \(warmed\) warmedAt = now;/);
});

test('the shadows fade in over 0.4 s when the eye comes down to them', () => {
  const sent = [];
  const gl = new Proxy({ uniform1fv: (where, v) => where === 'lampOn' && sent.push(v[0]), FRAMEBUFFER_COMPLETE: 1, checkFramebufferStatus: () => 1 }, { get: (o, k) => o[k] ?? (() => ({})) });
  const maps = createLamps(gl);
  const lamps = planLamps(view([5003.7, 2, 4001.3]));
  const on = (now, wanted = lamps) => {
    maps.update(wanted, 'now', () => {}, '', now);
    maps.upload((name) => name);
    return sent.at(-1);
  };
  assert.equal(on(1000), 0);
  assert.ok(Math.abs(on(1200) - 0.5) < 1e-6);
  assert.equal(on(1400), 1);
  // Gone from high up, they fade in again on the next way down.
  on(2000, []);
  assert.equal(on(3000), 0);
});

test('the opening dates the warm-up, and the frame says when the sun maps are in use', () => {
  const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
  // A context lost in the first five seconds after the cover lifts is still part of the opening.
  assert.match(main, /\n {2}opened = true;\n {2}warmedAt = performance\.now\(\);\n/);
  assert.match(main, /\(\{ camera, sunny: shadowed \} = scene\.draw\(view, moment, time\)\);/);
  assert.match(scene(), /return \{ camera, eye, sunny \};/);
});

test('shade keeps the brightness of the sky and half its tint, and the sunlit side keeps all of it', () => {
  const line = LIGHT.match(/sky = mix\(sky, vec3\(dot\(sky, vec3\(([^)]*)\)\)\), ([\d.]+) \* \(1\.0 - seen\)\);/);
  const weights = line[1].split(',').map(Number), share = Number(line[2]);
  assert.ok(Math.abs(weights.reduce((a, b) => a + b) - 1) < 1e-4);
  assert.equal(share, 0.5);
});

// A card that refuses to draw to maps larger than the given size.
const refusing = (most) => {
  const { gl, sent } = card();
  const kept = new Set();
  let last = null, bound = null;
  const own = {
    createTexture: () => ({}), texStorage3D: (...args) => { last = args[3]; },
    bindTexture: (_target, map) => { if (map) own.bound = map; },
    texParameteri: () => { if (own.bound.side === undefined) { own.bound.side = last; kept.add(own.bound); } },
    framebufferTextureLayer: (_t, _a, map) => { bound = map; }, deleteTexture: (map) => kept.delete(map),
    checkFramebufferStatus: () => (bound.side > most ? 1 : 0),
  };
  return { gl: new Proxy(own, { get: (o, key) => o[key] ?? gl[key] }), sent, kept };
};

test('a sun map that cannot be drawn to is made at half the size, or not at all, and never reads as shade', () => {
  const wanted = planLamps(view([5000, 2, 4000]));
  const half = refusing(1024), some = createLamps(half.gl);
  assert.deepEqual([...half.kept].map((map) => map.side).sort((a, b) => a - b), [1, 1024]);
  assert.equal(some.update(wanted, 'a', () => {}), 5);
  assert.deepEqual(lit(some, half.sent), [1, 1, 1, 1, 1]);
  const none = refusing(1), maps = createLamps(none.gl);
  assert.deepEqual([...none.kept].map((map) => map.side), [1]);
  assert.equal(maps.update(wanted, 'a', () => assert.fail('nothing to draw on')), 0);
  assert.deepEqual(lit(maps, none.sent), [0, 0, 0, 0, 0]);
  // Every reading of a map that is off is full sun, and the ground pictures are never drawn from none.
  assert.equal(maps.mark(), null);
});

test('a card of leaves casts the leaves drawn on it, not the whole card', () => {
  const main_ = SHADERS.LANDMARK_FRAGMENT.slice(SHADERS.LANDMARK_FRAGMENT.indexOf('void main()'));
  const caster = main_.search(/\n  if \(thrown > 0\.0\) \{/);
  const cut = main_.indexOf('if (drawn.a < 0.45) discard;');
  assert.ok(cut > 0 && cut < caster, 'the cards cut themselves out before any caster returns');
});

test('the maps are keyed by a count of changes, so a street leaving as another arrives still redraws them', () => {
  assert.match(scene(), /groundMask\.update\([^;]*`\$\{mark\} \$\{changes\}`/);
  // It only ever grows: once for a street that arrives or leaves, once for a swap of streets for blocks in either direction.
  assert.match(scene(), /onDemand\.listen\(\(one, there\) => \{\n.*\n\s*changes \+= 1;\n\s*\}\);/);
  assert.match(scene(), /if \(taken\) changes \+= 1;/);
  assert.equal(scene().match(/\bchanges\b\s*(-=|--|=(?!=))/g).length, 1, 'only its declaration sets it');
});

// The samplers a shader reads: those it declares and names in main() or in a function main() reaches.
const samplersRead = (source) => {
  const code = source.replace(/\/\/.*$/gm, '');
  const declared = [...code.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?[iu]?sampler\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((name) => name.trim()));
  const bodies = new Map();
  for (const [body, name] of code.matchAll(/^\w+[ \t]+(\w+)[ \t]*\([^)]*\)\s*\{(?:[^\n]*\}$|[\s\S]*?^\})/gm)) bodies.set(name, (bodies.get(name) ?? '') + body);
  const reached = new Set();
  const visit = (name) => {
    if (reached.has(name) || !bodies.has(name)) return;
    reached.add(name);
    for (const [, called] of bodies.get(name).matchAll(/\b(\w+)\s*\(/g)) visit(called);
  };
  visit('main');
  const text = [...reached].map((name) => bodies.get(name)).join('\n');
  // An array of samplers takes one unit for each of its elements.
  return declared.flatMap((entry) => {
    const [, name, size] = entry.match(/^(\w+)(?:\[(\d+)\])?/);
    return new RegExp(`\\b${name}\\b`).test(text) ? Array.from({ length: Number(size ?? 1) }, () => name) : [];
  });
};

test('no fragment shader reads more samplers than the 16 WebGL 2 guarantees', () => {
  const probe = 'uniform sampler2D a, b, unread;\nuniform mediump sampler2DArray c[2];\nvec4 deep() { return texture(c[0], vec3(0)); }\nvec4 help() { return texture(b, vec2(0)) + deep(); }\nvoid main() {\n  color = texture(a, vec2(0)) + help();\n}';
  assert.deepEqual(samplersRead(probe), ['a', 'b', 'c', 'c']);
  const counts = Object.entries(SHADERS).filter(([name]) => name.endsWith('_FRAGMENT')).map(([name, text]) => [name, samplersRead(text).length]);
  counts.forEach(([name, count]) => assert.ok(count <= 16, `${name} reads ${count}`));
  // The ground is the fullest; were it to read fewer here, the count would have lost sight of the helpers.
  assert.ok(Object.fromEntries(counts).TERRAIN_FRAGMENT >= 15);
});
