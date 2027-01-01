import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARK_FRAGMENT } from '../src/city/shaders.js';
import { SURFACE } from '../src/city/street.js';
import { DETAIL_ROLE } from '../src/city/detail.js';
import { compile } from './glsl.js';

// The shader as the compiler sees it, in the normal mode or in the light ones.
const seen = (plain) => {
  const open = [];
  return LANDMARK_FRAGMENT.split('\n').filter((line) => {
    const [, word, name] = /^#(ifdef|ifndef|else|endif)\b\s*(\w*)/.exec(line) ?? [];
    if (word === 'else') open.push(!open.pop());
    else if (word === 'endif') open.pop();
    else if (word) open.push((name === 'PLAIN' && plain) === (word === 'ifdef'));
    return !word && open.every(Boolean);
  }).join('\n');
};
const [full, light] = [seen(false), seen(true)];
const of = (text) => compile(text, ['hash', 'noise', 'dampEarth', 'trodden', 'weathered'], { heightAt: () => 0 });

// The brightness of an earth of unit color every centimeter along 20 m, on three lines across a street's coordinates.
const walk = (read) => [3.2, 137.9, 401.4].map((z) => Array.from({ length: 2000 }, (_, i) => read([211.3 + i * 0.01, z + i * 0.004])));
const steepest = (lines) => Math.max(...lines.flatMap((line) => line.slice(1).map((v, i) => Math.abs(v - line[i]))));

test('the damp on loose earth and on yards of soil has no hard rim, in either mode', () => {
  [full, light].forEach((text) => {
    const shader = of(text);
    const loose = walk((q) => shader.trodden([1, 1, 1], q, 0)[0]);
    const yard = walk((q) => shader.weathered([1, 1, 1], [0.4, 0.3, 0.2], SURFACE.soil, q, [0, 1, 0], [0, 1, 0], 0, 1, true)[0]);
    [loose, yard].forEach((lines) => assert.ok(steepest(lines) < 0.016, `${steepest(lines)}`));
    const all = yard.flat();
    assert.ok(Math.min(...all) >= 0.82 && Math.min(...all) < 0.86 && Math.max(...all) > 0.99, 'damp and dry, neither far');
  });
});

test('a yard of soil is told from concrete, which keeps its own blotches', () => {
  const shader = of(full);
  const flat = (kind) => walk((q) => shader.weathered([1, 1, 1], [0.6, 0.6, 0.6], kind, q, [0, 1, 0], [0, 1, 0], 0, 1, true)[0]).flat();
  assert.ok(SURFACE.soil > DETAIL_ROLE.concrete && SURFACE.soil < 19.1);
  assert.notDeepEqual(flat(SURFACE.soil), flat(DETAIL_ROLE.concrete));
  assert.ok(Math.min(...flat(DETAIL_ROLE.concrete)) < 0.87);
});
