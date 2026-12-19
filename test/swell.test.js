import test from 'node:test';
import assert from 'node:assert/strict';
import { PERIOD, arrivalTimes, speedAt } from '../src/city/swell.js';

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
