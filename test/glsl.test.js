import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from './glsl.js';

const f = (body, type = 'float') => () => compile(`\n${type} f(vec3 v) {\n${body}\n}\n`, ['f'], {}).f([1, 2, 3]);

test('what GLSL would refuse or compute otherwise is refused, not read in silence', () => {
  for (const [body, message] of [
    ['return v.w;', /no component w/],
    ['return vec2(1.0).z;', /no component z/],
    ['int a = 5; return float(a / 2);', /int division/],
    ['int a = 5; a /= 2; return float(a);', /int division/],
    ['return float(5 / 2);', /int division/],
    ['if (v == vec3(1.0, 2.0, 3.0)) return 1.0; return 0.0;', /not compared/],
    ['return length(v + vec2(1.0));', /3 and 2 components/],
    ['return dot(v, vec2(1.0));', /3 and 2 components/],
    ['return length(vec2(1.0, 2.0, 3.0));', /vec2 made of 3/],
  ]) assert.throws(f(body), message, body);
  assert.equal(f('int a = 5; return float(a) / 2.0;')(), 2.5);
  assert.equal(f('if (v.x == 1.0) return 5. / 2.; return 0.0;')(), 2.5);
});

test('a constant may be another one', () => {
  const made = compile('\nconst vec3 A = vec3(0.5, 0.4, 0.3);\nconst vec3 B = A;\nconst vec3 C = B * 2.0;\n', [], {});
  assert.deepEqual(made.B, [0.5, 0.4, 0.3]);
  assert.deepEqual(made.C, [1, 0.8, 0.6]);
});
