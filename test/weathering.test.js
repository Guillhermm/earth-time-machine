import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from './glsl.js';
import { BUILDING_FRAGMENT, LANDMARK_FRAGMENT } from '../src/city/shaders.js';
import { DETAIL_ROLE } from '../src/city/detail.js';

const gpu = compile(BUILDING_FRAGMENT, ['hash', 'noise', 'aged'], {});
const mean = (up, damp) => Array.from({ length: 600 }, (_, i) => gpu.aged([i * 0.173, i * 0.0719], up, damp)).reduce((a, b) => a + b) / 600;

test('a roof darkens in soft areas that no tile edge cuts', () => {
  // Across and down the slope by the centimeter, over many of the 0.24 by 0.38 m tiles.
  [[1, 0], [0, 1]].forEach(([x, y]) => {
    const line = Array.from({ length: 1200 }, (_, i) => gpu.aged([3 + x * i * 0.01, 7 + y * i * 0.01], 2, 0.5));
    assert.ok(Math.max(...line) - Math.min(...line) > 0.2, 'some of it dark, some clean');
    assert.ok(line.every((v, i) => !i || Math.abs(v - line[i - 1]) < 0.12));
  });
});

test('what has grown on a roof darkens its color, more the nearer it is seen', () => {
  const block = /\n {6}if \(close > 0\.0\) \{\n {8}float damp[\s\S]*?\n {6}\}\n/.exec(BUILDING_FRAGMENT)[0];
  const tiled = compile(BUILDING_FRAGMENT, ['hash', 'noise', 'aged'], { sun: [0, 1, 0] });
  const red = (close) => tiled.run(block, { close, clay: [0.6, 0.3, 0.2], out3: [0, 0.8, 0.6], woods: 1, slope: [1, 1], luck: 0.5, local: [0, 3, 0], trait: [0, 0, 3] }, ['clay']).clay[0];
  assert.equal(red(0), 0.6);
  assert.ok(red(1) < 0.57 && red(1) < red(0.5) && red(0.5) < 0.6, `${red(1)} ${red(0.5)}`);
});

test('it darkens more toward the eave and where sun and trees leave it damp', () => {
  assert.ok(mean(0, 0) > mean(2, 0) + 0.06);
  assert.ok(mean(2, 1) > mean(2, 0) + 0.04);
});

test('field stone and a loose stone of its wall go to the stone shading, and nothing else does', () => {
  const found = /\n {2}if \(kind > ([\d.]+) && kind < ([\d.]+)\) return fieldstone\(base, p, n, kind < ([\d.]+)\);/.exec(LANDMARK_FRAGMENT);
  const [low, high, joints] = found.slice(1).map(Number);
  const read = (kind) => (kind > low && kind < high ? (kind < joints ? 'jointed' : 'loose') : null);
  assert.equal(read(DETAIL_ROLE.stone), 'jointed');
  assert.equal(read(DETAIL_ROLE.boulder), 'loose');
  [DETAIL_ROLE.timber, DETAIL_ROLE.tile, DETAIL_ROLE.plaster].forEach((role) => assert.equal(read(role), null));
});

test('the shader cuts mortar joints across the faces of field stone, and none across a loose stone', () => {
  const full = LANDMARK_FRAGMENT.replace(/\n#ifdef PLAIN\n[^\n]*\n#else/g, '').replace(/\n#endif/g, '');
  // Seen from so far that only tone and joints are left, the mortar is one color, whatever the stones beside it.
  const shader = compile(full, ['hash', 'noise', 'lot', 'fitted', 'solid', 'fieldstone'], { fwidth: () => [1, 1, 1], heightAt: () => 0, mod: (v, m) => v - m * Math.floor(v / m), distance: (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) });
  const base = [0.4, 0.36, 0.29];
  const mortar = base.map((v, i) => (v + ([0.5, 0.47, 0.4][i] - v) * 0.55) * 0.87 * 0.8);
  const share = (jointed) => {
    const seen = Array.from({ length: 900 }, (_, i) => shader.fieldstone(base, [30.1 + (i % 30) * 0.047, 0.2 + Math.floor(i / 30) * 0.043, 7.3], [0, 0, 1], jointed));
    return seen.filter((c) => c.every((v, k) => Math.abs(v - mortar[k]) < 1e-3)).length / seen.length;
  };
  assert.ok(share(true) > 0.06 && share(true) < 0.4, `${share(true)}`);
  assert.equal(share(false), 0);
});
