import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeOf, viewMatrix } from '../src/city/camera.js';
import { blocksOf, lens, shareChunks, shareCorners } from '../src/city/cull.js';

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

test('every square of ground the eye looks at is drawn, on cells that are not square', async () => {
  const { groundTiles } = await import('../src/city/cull.js');
  const { eyeOf, viewMatrix } = await import('../src/city/camera.js');
  const [cols, rows, width, depth] = [1152, 756, 32629.3, 23259.6];
  const [cellX, cellZ] = [width / cols, depth / rows];
  // The case that lost the ground near the Juqueriquerê: far south, looking east and down at the sea.
  for (const yaw of [0, 90, 150, 200, 270]) {
    const view = { x: 14275, z: 17112, distance: 450, yaw, pitch: 30 };
    const eye = eyeOf(view, () => 0);
    const clearance = eye[1];
    const tiles = groundTiles({ cols, rows, cellX, cellZ, least: 64, eye, clearance, peak: 1100, sees: lens(viewMatrix(view, eye, 1.75, clearance)) });
    const [i, j] = [view.x / cellX, view.z / cellZ];
    assert.ok(tiles.some(([x, y, size]) => i >= x && i < x + size && j >= y && j < y + size), `the square under the gaze is drawn at yaw ${yaw}`);
  }
});

test('a mesh past what 16 bit indices tell apart is refused, not wrapped around', () => {
  const corners = (count) => Float32Array.from({ length: count }, (_, i) => i);
  assert.equal(shareCorners(corners(65536), 1).points.length, 65536);
  assert.throws(() => shareCorners(corners(65537), 1), /65536/);
});

test('a mesh past what one can tell apart is cut between triangles, in one pass, and drawn again as it was', () => {
  const points = Float32Array.from({ length: 200001 }, (_, i) => (i % 70000) / 8);
  const chunks = shareChunks(points, 1);
  assert.ok(chunks.length > 1);
  chunks.forEach(({ order, points: kept }) => assert.ok(order.length % 3 === 0 && kept.length <= 65536));
  assert.deepEqual(chunks.flatMap(({ order, points: kept }) => Array.from(order, (i) => kept[i])), Array.from(points));
});
