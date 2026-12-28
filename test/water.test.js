import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRIDE, chained } from '../src/city/streams.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const { west, east, north, south, width, depth, ground: { cols, rows } } = city;
const ground = raw('ground.bin', Int16Array);
const heightAt = (u, v) => {
  const [x, y] = [Math.min(cols - 1.001, Math.max(0, u * cols - 0.5)), Math.min(rows - 1.001, Math.max(0, v * rows - 0.5))];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (a, b) => ground[(j + b) * cols + i + a] / 10;
  return (at(0, 0) * (1 - x + i) + at(1, 0) * (x - i)) * (1 - y + j) + (at(0, 1) * (1 - x + i) + at(1, 1) * (x - i)) * (y - j);
};
const streams = raw('streams.bin', Uint16Array);
const near = (lon, lat) => {
  const [x, z] = [((lon - west) / (east - west)) * width, ((north - lat) / (north - south)) * depth];
  return Array.from({ length: streams.length / 6 }, (_, i) => Math.hypot((streams[i * 6] / 65535) * width - x, (streams[i * 6 + 1] / 65535) * depth - z)).reduce((a, b) => Math.min(a, b));
};

test('houses stand on land', () => {
  const b = raw('buildings.bin', Uint16Array);
  const sunk = Array.from({ length: city.buildings }, (_, i) => [b[i * 8] / 65535, b[i * 8 + 1] / 65535])
    .filter(([u, v]) => u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99 && heightAt(u, v) < 0);
  assert.ok(sunk.length < 5, `${sunk.length} below the sea`);
});

test('the rivers are where they should be', () => {
  assert.equal(streams.length, city.streams * 6);
  assert.equal(raw('bridges.bin', Uint16Array).length, city.bridges * 6);
  assert.ok(near(-45.27611, -23.5782) < 20, 'Rio Tabatinga at the beach');
  assert.ok(near(-45.2776, -23.5788) < 20, 'Rio Tabatinga at the sea');
  assert.ok(near(-45.4164, -23.6312) < 20, 'Rio Santo Antônio');
  assert.ok(near(-45.2836, -23.5722) > 60, 'none on the middle of Tabatinga beach');
});

test('water on the plain hardly ever climbs', () => {
  let [climbs, count] = [0, 0];
  for (let i = 0; i < streams.length; i += 6) {
    const [a, b] = [heightAt(streams[i] / 65535, streams[i + 1] / 65535), heightAt(streams[i + 2] / 65535, streams[i + 3] / 65535)];
    if (a > 40) continue;
    count++;
    if (b > a + 1) climbs++;
  }
  assert.ok(climbs / count < 0.03, `${climbs} of ${count}`);
});

test('each stretch of river knows the two before and the two after it', () => {
  // Three stretches of one river, then one alone.
  const streams = new Uint16Array([0, 0, 10, 0, 500, 1, 10, 0, 20, 5, 500, 2, 20, 5, 30, 5, 500, 3, 100, 100, 110, 100, 300, 9]);
  const out = chained(streams);
  assert.equal(out.length, 4 * STRIDE);
  const around = (i) => [...out.subarray(i * STRIDE + 6, i * STRIDE + STRIDE)];
  assert.deepEqual([...out.subarray(STRIDE, STRIDE + 6)], [10, 0, 20, 5, 500, 110]);
  assert.deepEqual(around(0), [0, 0, 0, 0, 20, 5, 30, 5, 500, 500, 65535, 0]);
  assert.deepEqual(around(1), [0, 0, 0, 0, 30, 5, 30, 5, 500, 500, 65535, 65535]);
  assert.deepEqual(around(2), [0, 0, 10, 0, 30, 5, 30, 5, 500, 500, 0, 65535]);
  assert.deepEqual(around(3), [100, 100, 100, 100, 110, 100, 110, 100, 300, 300, 65535, 65535]);
});

test('each stretch knows how wide the river is just before and just after it', () => {
  const out = chained(new Uint16Array([0, 0, 10, 0, 1000, 1, 10, 0, 20, 0, 1200, 2, 20, 0, 30, 0, 1400, 3]));
  assert.deepEqual([0, 1, 2].map((i) => [...out.subarray(i * STRIDE + 14, i * STRIDE + 16)]), [[1000, 1200], [1000, 1400], [1200, 1400]]);
});

test('a river mapped as two ways carries on across them, and a confluence does not', () => {
  const row = (ax, az, bx, bz, width) => [ax, az, bx, bz, width, 0];
  const around = (rows, i) => [...chained(new Uint16Array(rows.flat())).subarray(i * STRIDE + 6, i * STRIDE + 16)];
  const wide = row(0, 0, 10, 0, 2600), other = row(100, 100, 110, 100, 300), narrow = row(10, 0, 20, 0, 1400);
  assert.deepEqual(around([wide, other, narrow], 0), [0, 0, 0, 0, 20, 0, 20, 0, 2600, 1400]);
  assert.deepEqual(around([wide, other, narrow], 2), [0, 0, 0, 0, 20, 0, 20, 0, 2600, 1400]);
  const joining = row(10, 9, 10, 0, 300);
  assert.deepEqual(around([wide, other, narrow, other, joining], 0).slice(4), [10, 0, 10, 0, 2600, 2600], 'two ways end there');
  assert.deepEqual(around([wide, other, narrow, other, joining], 2).slice(0, 4), [10, 0, 10, 0]);
});

test('the distance along a river is told in decimeters and runs on across its ways and joins', () => {
  // Two ways of one river, the second given first, and a ditch alone. The town is as wide as the table's steps, so they are meters.
  const rows = [10, 0, 30, 0, 300, 0, 0, 0, 4, 0, 300, 100, 4, 0, 10, 0, 300, 4, 50, 50, 60, 50, 200, 32768 + 7];
  const out = chained(new Uint16Array(rows));
  assert.deepEqual([0, 1, 2, 3].map((i) => out[i * STRIDE + 5]), [1100, 1000, 1040, 32768 + 70]);
});

test('a creek that goes on past a junction has no end there, and creeks that finish together do', () => {
  const dead = (rows) => { const out = chained(new Uint16Array(rows.flat())); return rows.map((_, i) => [out[i * STRIDE + 16] > 0, out[i * STRIDE + 17] > 0]); };
  // Two creeks join and go on as a third: the chain stops at the junction, the water does not.
  assert.deepEqual(dead([[10, 10, 30, 10, 300, 0], [0, 0, 10, 10, 300, 0], [0, 20, 10, 10, 300, 0]]), [[false, true], [true, false], [true, false]]);
  // Two that finish at one point, with nothing going on from it.
  assert.deepEqual(dead([[0, 0, 10, 10, 300, 0], [0, 20, 10, 10, 300, 0]]), [[true, true], [true, true]]);
  // A tributary that ends partway along the river it feeds, sharing no point with it, has no end there either.
  assert.deepEqual(dead([[0, 0, 40000, 0, 300, 0], [20000, 9000, 20000, 1, 300, 0]])[1], [true, false]);
  // One creek mapped as two ways, drawn toward each other or apart: it goes on, so neither has an end where they meet.
  assert.deepEqual(dead([[0, 0, 10, 10, 300, 0], [21, 19, 10, 10, 300, 0]]), [[true, false], [true, false]]);
  assert.deepEqual(dead([[10, 10, 0, 0, 300, 0], [10, 10, 21, 19, 300, 0]]), [[false, true], [false, true]]);
});
