import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from './glsl.js';
import { BUILDING_FRAGMENT } from '../src/city/shaders.js';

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
