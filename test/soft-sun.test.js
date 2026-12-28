import test from 'node:test';
import assert from 'node:assert/strict';
import * as shaders from '../src/city/shaders.js';
import { LIGHT } from '../src/city/light.js';
import { compile } from './glsl.js';

const SIDE = 2048, HALF = 28, DEEP = 250;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// The hardware's comparison with linear filtering over a map told texel by texel.
const bilinear = (depthAt) => (_, [u, v, , ref]) => {
  const [x, y] = [u * SIDE - 0.5, v * SIDE - 0.5];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - i, y - j];
  return [[0, 0], [1, 0], [0, 1], [1, 1]].reduce((sum, [a, b]) => sum
    + (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (ref <= depthAt(i + a, j + b) ? 1 : 0), 0);
};
const reader = (depthAt) => {
  let reads = 0;
  const map = bilinear(depthAt);
  const shader = compile(LIGHT.replace(/\n#(if|ifdef|ifndef|endif)\b[^\n]*/g, ''), ['nearTap', 'softSun'], {
    lampMaps: 0, vec4: (...a) => a.flat(), texture: (m, at) => { reads += 1; return map(m, at); },
  });
  return { soft: (u, v, ref, ln, reach = 1.3) => shader.softSun([u, v], ref, ln, HALF, SIDE, reach), hard: (u, v, ref) => map(0, [u, v, 0, ref]), reads: () => reads };
};
// The normal through the map's matrix, for a face that leans from the sun's line by the given cosine.
const face = (cos) => [Math.sqrt(1 - cos * cos) / HALF, 0, -cos / DEEP];

test('the steps of the map texels are smoothed, over a wider round where the sun grazes the face', () => {
  // A shadow edge slanting across the texels: the worst case for steps.
  const edge = (i, j) => (i - 1000 + 0.35 * (j - 1003) < 0.3 ? 0 : 1);
  const { soft, hard } = reader(edge);
  const walk = (read) => Array.from({ length: 400 }, (_, k) => read((995 + k * 0.03) / SIDE, 1003.7 / SIDE, 0.5));
  const steepest = (v) => Math.max(...v.slice(1).map((x, k) => Math.abs(x - v[k])));
  const width = (v) => v.filter((x) => x > 0.02 && x < 0.98).length;
  const sharp = walk(hard), facing = walk((u, v, r) => soft(u, v, r, face(1))), grazed = walk((u, v, r) => soft(u, v, r, face(0.25)));
  assert.ok(steepest(facing) < steepest(sharp) * 0.8, `${steepest(facing)} ${steepest(sharp)}`);
  assert.ok(width(facing) > width(sharp) * 1.5 && width(grazed) > width(facing) * 1.2, `${width(sharp)} ${width(facing)} ${width(grazed)}`);
  // A floor keeps a tighter edge than a wall.
  assert.ok(width(walk((u, v, r) => soft(u, v, r, face(1), 0.7))) < width(facing));
});

test('a grazed face does not shade itself through the wide taps, and the open costs five reads', () => {
  const cos = 0.25, u0 = 1000.5 / SIDE, ref = 0.5;
  // Its depth climbs across the texels as the face leans.
  const slope = (Math.sqrt(1 - cos * cos) / cos) * ((2 * HALF) / SIDE) / (2 * DEEP);
  // The map holds the face, and the reading already stands a texel of its slope off it.
  const { soft, reads } = reader((i) => ref + slope * (i - 1000 + 1.1));
  assert.ok(soft(u0, u0, ref, face(cos)) > 0.99);
  const open = reader(() => 1);
  assert.equal(open.soft(u0, u0, ref, face(cos)), 1);
  assert.equal(open.reads(), 5);
  assert.ok(reads() <= 9);
});

test('a thin line or a single texel of shade is not passed over between the taps, on a grazed face', () => {
  const steepest = (v) => Math.max(...v.slice(1).map((x, k) => Math.abs(x - v[k])));
  // One column of texels in shade, then one row.
  [(i) => (i === 1000 ? 0 : 1), (i, j) => (j === 1003 ? 0 : 1)].forEach((line, turn) => {
    const { soft } = reader(line);
    const walk = Array.from({ length: 300 }, (_, k) => {
      const at = [(1000.5 + (turn ? 0 : -6 + k * 0.04)) / SIDE, (1003.5 + (turn ? -6 + k * 0.04 : 0)) / SIDE];
      return soft(...at, 0.5, face(0.25));
    });
    assert.ok(steepest(walk) < 0.08, `${turn} ${steepest(walk)}`);
  });
  const { soft } = reader((i, j) => (i === 1000 && j === 1003 ? 0 : 1));
  assert.ok(soft(1000.5 / SIDE, 1003.5 / SIDE, 0.5, face(0.25)) < 0.9);
});

test('the near filter fades out from 16 to 22 m', () => {
  let filtered = 0;
  const at = (far) => {
    filtered = 0;
    const shader = compile(LIGHT.replace(/\n#(if|ifdef|ifndef|endif)\b[^\n]*/g, ''), ['fineSun'], {
      lampMaps: 0, lamps: [1], lampTexel: [2 * HALF / SIDE], eye: [0, 0, 0], mat3: (m) => m, vec4: (...a) => a.flat(),
      textureSize: () => [SIDE, SIDE, 4], distance: () => far, texture: () => 0, softSun: () => { filtered += 1; return 1; },
    });
    return [shader.fineSun([0, 0, 0], [0, 1, 0], [0.5, 0.5, 0.5]), filtered];
  };
  assert.deepEqual(at(3), [1, 1]);
  assert.deepEqual(at(15.9), [1, 1]);
  const [half, called] = at(19);
  assert.ok(Math.abs(half - 0.5) < 1e-9 && called === 1, `${half}`);
  assert.deepEqual(at(22), [0, 0]);
  assert.deepEqual(at(400), [0, 0]);
});

// The lines of a shader that a compiler keeps: conditions on the two defines that steer the sun's reading.
const kept = (text, defines) => {
  const stack = [];
  const on = new Set(defines);
  return text.split('\n').filter((line) => {
    const [, word, rest = ''] = /^\s*#(\w+)\s*(.*)$/.exec(line) ?? [];
    const live = stack.every(Boolean);
    if (word === 'ifdef') stack.push(on.has(rest.trim()));
    else if (word === 'ifndef') stack.push(!on.has(rest.trim()));
    else if (word === 'else') stack.push(!stack.pop());
    else if (word === 'endif') stack.pop();
    else if (word === 'define' && live) on.add(rest.split(' ')[0]);
    else return live;
    return false;
  }).join('\n');
};
const texts = Object.entries(shaders).filter(([name, text]) => /_(VERTEX|FRAGMENT)$/.test(name) && typeof text === 'string');
const soft = (text) => /softSun|nearTap/.test(text);

test('no leaf corner and nothing in a light mode reads the sun more than once', () => {
  const vertex = texts.filter(([name]) => name.endsWith('_VERTEX'));
  const fragment = texts.filter(([name]) => name.endsWith('_FRAGMENT'));
  assert.ok(vertex.length > 15 && fragment.length > 15);
  // The light modes define PLAIN in every fragment shader and in the buildings' vertex shader; the other vertex shaders never get it.
  vertex.forEach(([name, text]) => assert.ok(!soft(kept(text, [])) && !soft(kept(text, ['PLAIN'])), name));
  fragment.forEach(([name, text]) => assert.ok(!soft(kept(text, ['PLAIN'])), name));
  const full = fragment.filter(([, text]) => soft(kept(text, []))).map(([name]) => name);
  ['LANDMARK_FRAGMENT', 'BUILDING_FRAGMENT', 'THING_FRAGMENT'].forEach((name) => assert.ok(full.includes(name), name));
  // The mask has its own many taps: its sunAt does not call the near filter.
  assert.ok(!/float sunAt[^]*?\n}/.exec(shaders.MASK_FRAGMENT)[0].includes('fineSun'));
});
