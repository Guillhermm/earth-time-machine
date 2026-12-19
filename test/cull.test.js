import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeOf, viewMatrix } from '../src/city/camera.js';
import { blocksOf, lens, onShore, shareCorners } from '../src/city/cull.js';

test('the lens keeps what is ahead and drops what is behind or far aside', () => {
  const view = { x: 9000, z: 8000, distance: 1500, yaw: 0, pitch: 30 };
  const eye = eyeOf(view, () => 0);
  const sees = lens(viewMatrix(view, eye, 1.6, 700));
  assert.ok(sees(9000, 0, 8000, 10));
  assert.ok(!sees(9000, 0, eye[2] + 2000, 100));
  assert.ok(!sees(19000, 0, 8000, 100));
  assert.ok(sees(19000, 0, 8000, 20000), 'a ball wide enough to reach the picture');
});

test('blocks hold every building once, inside their own ball', () => {
  const size = { width: 3000, depth: 2000 };
  const table = Uint16Array.from({ length: 8 * 500 }, (_, i) => (i * 7919) % 65536);
  const { sorted, blocks, radius } = blocksOf(table, size, 800);
  assert.equal(blocks.reduce((sum, b) => sum + b.count, 0), 500);
  const rows = (t) => Array.from({ length: 500 }, (_, i) => t.subarray(i * 8, i * 8 + 8).join()).sort();
  assert.deepEqual(rows(sorted), rows(table));
  blocks.forEach(({ first, count, x, z }) => {
    for (let i = first; i < first + count; i++) {
      assert.ok(Math.hypot((sorted[i * 8] / 65535) * size.width - x, (sorted[i * 8 + 1] / 65535) * size.depth - z) <= radius);
    }
  });
});

test('shared corners draw the same triangles', () => {
  const square = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  const { points, order } = shareCorners(square, 2);
  assert.equal(points.length, 8);
  assert.deepEqual([...order].flatMap((i) => [...points.subarray(i * 2, i * 2 + 2)]), [...square]);
});

test('the shore is found where it is, on cells that are not square', () => {
  const size = { cols: 100, rows: 50, width: 1000, depth: 1500 };
  const ground = Float32Array.from({ length: 5000 }, (_, i) => (Math.floor(i / 100) < 40 ? 3 : -2));
  assert.ok(onShore(ground, size, 500, 1200, 60));
  assert.ok(!onShore(ground, size, 500, 900, 60));
  assert.ok(!onShore(ground, size, 500, 1400, 60));
});
