import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PERIOD, arrivalTimes, echoTimes, opennessOf, speedAt } from '../src/city/swell.js';

const near = (a, b, slack) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);

test('waves obey the limits for deep and shallow water', () => {
  near(speedAt(500), (9.81 * PERIOD) / (2 * Math.PI), 0.01);
  near(speedAt(0.5), Math.sqrt(9.81 * 0.5), 0.02);
  [1, 3, 10, 30].reduce((last, h) => { assert.ok(speedAt(h) > last); return speedAt(h); }, 0);
});

test('over a flat seabed the swell crosses at one speed', () => {
  const size = { cols: 80, rows: 60, width: 8000, depth: 6000 };
  const times = arrivalTimes(new Float32Array(80 * 60).fill(-60), size);
  near(times[30 * 80 + 40] - times[30 * 80 + 41], (100 / speedAt(60)) * Math.sqrt(1 - 0.09), 0.2);
});

test('crests turn toward a beach and go around an island', () => {
  const size = { cols: 100, rows: 80, width: 5000, depth: 4000 };
  const at = (i, j) => j * 100 + i;
  // The seabed rises toward a beach in the north while the swell travels west.
  const slope = Float32Array.from({ length: 8000 }, (_, k) => -0.3 - Math.floor(k / 100) * 0.4);
  const times = arrivalTimes(slope, size);
  const heading = (i, j) => Math.abs(times[at(i, j - 1)] - times[at(i, j + 1)]) / Math.abs(times[at(i - 1, j)] - times[at(i + 1, j)]);
  assert.ok(heading(40, 3) > 2 * heading(40, 60));
  const island = new Float32Array(8000).fill(-20);
  for (let j = 30; j < 50; j++) for (let i = 45; i < 55; i++) island[at(i, j)] = 30;
  const shaded = arrivalTimes(island, size);
  const open = arrivalTimes(new Float32Array(8000).fill(-20), size);
  assert.ok(shaded.every((t) => t < 1e6));
  assert.ok(shaded[at(42, 40)] > open[at(42, 40)] + 5, 'late behind the island');
  near(shaded[at(42, 78)], open[at(42, 78)], 1);
});

test('a cliff sends the swell back the way it came, weaker with the distance', () => {
  const size = { cols: 100, rows: 60, width: 1000, depth: 600 };
  const sea = Float32Array.from({ length: 6000 }, (_, k) => (k % 100 < 20 ? 20 : -20));
  const times = arrivalTimes(sea, size);
  const wall = Uint16Array.from(Array.from({ length: 60 }, (_, j) => [(20.5 / 100) * 65535, ((j + 0.5) / 60) * 65535, 0]).flat());
  const echo = echoTimes(sea, times, wall, size);
  const part = (i, k) => echo[(30 * 100 + i) * 4 + k];
  near(part(21, 0), 0, 8);
  near(part(35, 0), 2 * (times[30 * 100 + 20] - times[30 * 100 + 35]), 6);
  assert.ok(part(35, 1) > 0 && times[30 * 100 + 36] < times[30 * 100 + 34], 'one goes in, the other out');
  assert.ok(part(22, 3) > 0.8 && part(22, 3) > part(28, 3) && part(28, 3) > part(35, 3) && part(45, 3) === 0);
});

test('a deep bay is calmer than an open beach', () => {
  const city = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/city.json', import.meta.url)));
  const file = readFileSync(new URL('../data/city/caraguatatuba/ground.bin', import.meta.url));
  const ground = Float32Array.from(new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), (v) => v / 10);
  const { cols, rows } = city.ground;
  const open = opennessOf(ground, { cols, rows, width: city.width, depth: city.depth });
  const at = (lon, lat) => open[Math.floor(((city.north - lat) / (city.north - city.south)) * rows) * cols + Math.floor(((lon - city.west) / (city.east - city.west)) * cols)];
  assert.ok(open.every((v) => v >= 0 && v <= 1.0001));
  assert.ok(at(-45.283, -23.575) < 0.3, 'Tabatinga');
  assert.ok(at(-45.34, -23.597) > 0.6, 'Massaguaçu');
});
