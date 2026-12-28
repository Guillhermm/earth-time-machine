import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as source from '../src/city/shaders.js';

// No GPU here to compile with, so what would stop a program from linking is read from the text of the pairs scene.js builds.
const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
const pairs = [...scene.matchAll(/(\w+): build\(gl, source\.(\w+_VERTEX), (?:inMode\()?source\.(\w+_FRAGMENT)/g)].map(([, name, vertex, fragment]) => [name, source[vertex], source[fragment]]);
const bare = (text) => text.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
const passed = (text, way) => new Map([...bare(text).matchAll(new RegExp(`^\\s*(?:flat\\s+)?${way}\\s+(?:(?:low|medium|high)p\\s+)?(\\w+)\\s+([\\w, ]+);`, 'gm'))]
  .flatMap(([, type, names]) => names.split(',').map((name) => [name.trim(), type])));
test('the scene builds its programs from pairs this reads', () => {
  assert.ok(pairs.length >= 20);
  pairs.forEach(([name, vertex, fragment]) => assert.ok(vertex && fragment, name));
});

test('every input of a fragment shader comes out of its vertex shader, of the same type', () => {
  pairs.forEach(([name, vertex, fragment]) => {
    const out = passed(vertex, 'out');
    passed(fragment, 'in').forEach((type, input) => assert.equal(out.get(input), type, `${name}: ${input}`));
  });
});

test('sunlit leaves are warmed near the eye and today, and neither the forest trees nor the past', () => {
  const warmed = source.LEAFY_FRAGMENT.slice(source.LEAFY_FRAGMENT.indexOf('float warmed'), source.LEAFY_FRAGMENT.indexOf('warmed);'));
  ['species < 2.5 ? 0.0', 'distance(eye, spot)', 'smoothstep(2010.0, 2020.0, moment.x)', '1.0 - moment.y'].forEach((gate) => assert.ok(warmed.includes(gate), gate));
});
