import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxCells, boxHouses, boxRocks, cellsOf, covered, partBalls, runsOf } from '../src/city/hidden.js';
import { blocksOf } from '../src/city/cull.js';

const bytes = (name) => {
  const file = readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
};
const city = JSON.parse(new TextDecoder().decode(bytes('city.json')));
const { cols, rows } = city.ground;
const ground = Float32Array.from(new Int16Array(bytes('ground.bin')), (v) => v / 10);
const [cellX, cellZ] = [city.width / cols, city.depth / rows];
const at = (i, j) => ground[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))];
const heightAt = (x, z) => at(Math.floor(x / cellX), Math.floor(z / cellZ));

const inside = ([x0, z0, x1, z1, top, bottom], x, y, z) => x >= x0 && x <= x1 && y >= bottom && y <= top && z >= z0 && z <= z1;
const within = ([cx, cy, cz, r], x, y, z) => Math.hypot(x - cx, y - cy, z - cz) <= r + 1e-6;

test('every house, roof and foot, is in the box and the ball of its block', () => {
  const houses = blocksOf(new Uint16Array(bytes('buildings.bin')), city, 400);
  boxHouses(houses, city, heightAt);
  houses.blocks.forEach(({ first, count, box, ball }) => {
    for (let i = first * 8; i < (first + count) * 8; i += 8) {
      const t = houses.sorted;
      const [x, z] = [(t[i] / 65535) * city.width, (t[i + 1] / 65535) * city.depth];
      const [wide, deep, tall] = [t[i + 2] / 100, t[i + 3] / 100, t[i + 5] / 100];
      const half = Math.hypot(wide, deep) / 2;
      for (const y of [heightAt(x, z) - 7, heightAt(x, z) + tall + 0.22 * Math.max(wide, deep) + 3.6]) {
        for (const [a, b] of [[-half, -half], [half, half]]) {
          assert.ok(inside(box, x + a, y, z + b));
          assert.ok(within(ball, x + a, y, z + b));
        }
      }
    }
  });
});

test('every rock is in the box of its block', () => {
  const rocks = Float32Array.from([10, 1, 20, 0, 4, 2, 3, 0.5, 200, -3, 40, 1, 1, 1, 1, 0.2]);
  const cliffs = { rocks, blocks: [{ first: 0, count: 2 }] };
  boxRocks(cliffs);
  const [{ box, ball }] = cliffs.blocks;
  assert.ok(inside(box, 5, 3, 16) && inside(box, 201, -4, 41));
  assert.ok(within(ball, 5, 3, 16) && within(ball, 201, -4, 41));
});

test('road stretches are sorted into squares, each whole and once, with its width inside the box', () => {
  const roads = new Uint16Array(bytes('roads.bin'));
  const cells = cellsOf(roads, 6, city);
  const rows6 = (t) => Array.from({ length: t.length / 6 }, (_, i) => t.subarray(i * 6, i * 6 + 6).join()).sort();
  assert.deepEqual(rows6(cells.sorted), rows6(roads));
  assert.equal(cells.blocks.reduce((sum, b) => sum + b.count, 0), roads.length / 6);
  boxCells(cells, 6, city, heightAt);
  cells.blocks.forEach(({ first, count, box }) => {
    for (let i = first * 6; i < (first + count) * 6; i += 6) {
      for (const end of [0, 2]) {
        const [x, z] = [(cells.sorted[i + end] / 65535) * city.width, (cells.sorted[i + end + 1] / 65535) * city.depth];
        const half = cells.sorted[i + 4] / 100 + 3.6;
        assert.ok(inside(box, x - half, heightAt(x, z) + 0.25, z + half));
      }
    }
  });
});

test('a map is asked about a block once, and again when another map takes its place', () => {
  const asked = [];
  const map = (answer) => ({ hides: (...box) => (asked.push(box), answer) });
  const [block, first, second] = [{ box: [1, 2, 3, 4, 5, 0] }, map(true), map(false)];
  assert.deepEqual([covered(first, block), covered(first, block), covered(second, block), covered(second, block)], [true, true, false, false]);
  assert.equal(asked.length, 2);
});

test('neighboring shown blocks are joined into one run', () => {
  const blocks = [{ first: 0, count: 3 }, { first: 3, count: 2 }, { first: 5, count: 4 }, { first: 9, count: 1 }];
  assert.deepEqual(runsOf(blocks, (b) => b.first !== 5), [[0, 5], [9, 1]]);
  assert.deepEqual(runsOf(blocks, () => false), []);
  const spread = [0, 10, 14, 30].map((first) => ({ first, count: 2 }));
  assert.deepEqual(runsOf(spread, () => true, 2), [[0, 16], [30, 2]], 'past the most, the narrowest gaps are drawn too');
});

test('the ball of a grove part holds its ground and trees, on the steepest slopes of the city too', () => {
  const ball = partBalls(heightAt, cellX, cellZ);
  let steepest = 0;
  [[8, 23], [30, 31], [3, 6]].forEach(([step, part]) => {
    const half = (step * part) / 2;
    for (let z = half + 8; z < city.depth - half; z += 512) for (let x = half + 8; x < city.width - half; x += 512) {
      const around = ball(x, z, half);
      for (let v = -half; v <= half; v += 9) for (let u = -half; u <= half; u += 9) {
        const h = heightAt(x + u, z + v);
        steepest = Math.max(steepest, h - heightAt(x, z));
        assert.ok(within(around, x + u, h, z + v) && within(around, x + u, h + 30, z + v), `${x} ${z}`);
      }
    }
  });
  assert.ok(steepest > 150, `slopes of ${steepest.toFixed(0)} m were met`);
});
