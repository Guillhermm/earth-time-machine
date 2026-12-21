import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from '../src/city/palms.js';
import { leafyMesh, takenCells } from '../src/city/trees.js';

const size = { width: 800, depth: 400 };
const units = (x, z) => [(x / size.width) * 65535, (z / size.depth) * 65535];
const empty = { ...size, buildings: new Uint16Array(0), roads: new Uint16Array(0), streams: new Uint16Array(0) };
const treeOf = (i, j) => [(i + 0.15 + 0.7 * hash(i, j, 1)) * 8, (j + 0.15 + 0.7 * hash(i, j, 2)) * 8];

test('the near tree is whole triangles with a trunk and cards that point every way', () => {
  const mesh = leafyMesh(48, 4);
  assert.equal(mesh.length % 27, 0);
  assert.ok(mesh.every(Number.isFinite));
  const corners = Array.from({ length: mesh.length / 9 }, (_, i) => mesh.subarray(i * 9, i * 9 + 9));
  const cards = corners.filter((c) => c[6] === 1);
  assert.equal(cards.length, 48 * 6);
  assert.ok(corners.length > cards.length);
  [3, 4, 5].forEach((k) => assert.ok(Math.abs(cards.reduce((s, c) => s + c[k], 0) / cards.length) < 0.06));
});

test('no tree stands in a river, a street or a house, and the rest of the land stays free', () => {
  const streams = Uint16Array.from([...units(100, 0), ...units(100, 400), 1000, 0]);
  const roads = Uint16Array.from([...units(0, 200), ...units(800, 200), 800, 0]);
  const buildings = Uint16Array.from([...units(600, 80), 2000, 2000, 0, 0, 0, 0]);
  const { cells, cols, rows } = takenCells({ ...size, streams, roads, buildings });
  assert.deepEqual([cols, rows], [100, 50]);
  cells.forEach((held, k) => {
    const [x, z] = treeOf(k % cols, Math.floor(k / cols));
    if (Math.abs(x - 100) < 5) assert.equal(held, 255);
    else if (Math.abs(z - 200) < 4 || Math.hypot(x - 600, z - 80) < 10) assert.ok(held >= 128);
    else if (Math.abs(x - 100) > 8 && Math.abs(z - 200) > 8 && Math.hypot(x - 600, z - 80) > 16) assert.equal(held, 0);
  });
  assert.ok(takenCells(empty).cells.every((v) => v === 0));
});

test('forest lit by the sun still reads as forest, while pasture and lawns do not', async () => {
  const { TREE_VERTEX } = await import('../src/city/shaders.js');
  const body = TREE_VERTEX.match(/float wooded\(vec3 c\) \{([\s\S]*?)\n\}/)[1].replace(/float /g, 'const ').replace(/max\(/g, 'Math.max(');
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wooded = (r, g, b) => new Function('smoothstep', 'c', body)(smoothstep, { r, g, b });
  assert.ok(wooded(0.12, 0.22, 0.1) > 0.9, 'shaded forest');
  assert.ok(wooded(0.24, 0.42, 0.18) >= 0.25, 'forest on a slope facing the sun');
  assert.ok(wooded(0.42, 0.46, 0.22) < 0.25, 'pasture');
  assert.ok(wooded(0.4, 0.49, 0.2) < 0.25, 'mown lawn');
});
