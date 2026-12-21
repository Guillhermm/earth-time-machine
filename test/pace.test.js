import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from '../src/pace.js';

const spend = (pace, ms, frames) => { for (let i = 0; i < frames; i++) pace.watch(ms); };

test('slow frames lower the resolution down to a limit, quick ones and pauses do not', () => {
  const pace = createPace({ most: 1, least: 0.6 });
  spend(pace, 16, 500);
  spend(pace, 5000, 500);
  assert.equal(pace.ratio(), 1);
  spend(pace, 40, 45);
  assert.equal(pace.ratio(), 0.8);
  spend(pace, 40, 500);
  assert.equal(pace.ratio(), 0.6);
});

test('a frame timed on purpose lowers the resolution at once, down to the limit', () => {
  const pace = createPace({ most: 1, least: 0.6, late: 25 });
  assert.equal(pace.judge(20), false);
  assert.equal(pace.judge(60), true);
  assert.equal(pace.ratio(), 0.8);
  assert.equal(pace.judge(60), true);
  assert.ok(Math.abs(pace.ratio() - 0.64) < 1e-9);
  assert.equal(pace.judge(60), true);
  assert.equal(pace.ratio(), 0.6);
  assert.equal(pace.judge(60), false);
});

test('a light mode can start at its lowest resolution, never under it', () => {
  globalThis.devicePixelRatio = 2;
  assert.equal(createPace({ most: 1, least: 0.6, start: 0 }).ratio(), 0.6);
  assert.equal(createPace({ most: 1, least: 0.6 }).ratio(), 1);
  assert.equal(createPace({ most: 1.5, least: 0.9, start: 1.2 }).ratio(), 1.2);
});

test('at the fewest pixels and still slow, detail is given up a step at a time, as far as allowed', () => {
  const pace = createPace({ most: 1, least: 0.6, late: 25, steps: 2 });
  spend(pace, 16, 300);
  assert.equal(pace.detail(), 0);
  spend(pace, 60, 2000);
  assert.equal(pace.ratio(), 0.6);
  assert.equal(pace.detail(), 2);
  assert.equal(createPace({ steps: 0 }).detail(), 0);
  const none = createPace({ most: 1, least: 0.6, late: 25 });
  spend(none, 60, 2000);
  assert.equal(none.detail(), 0, 'no steps unless offered');
});

test('detail is given up only after the resolution has reached its floor', () => {
  const pace = createPace({ most: 1, least: 0.6, late: 25, steps: 2 });
  for (let i = 0; i < 4000 && pace.ratio() > 0.6; i++) { pace.watch(60); assert.equal(pace.detail(), 0); }
});

test('frames short of 60 a second but not of 22 keep the detail', () => {
  const pace = createPace({ most: 1, least: 0.6, late: 25, steps: 2 });
  spend(pace, 35, 5000);
  assert.equal(pace.ratio(), 0.6);
  assert.equal(pace.detail(), 0);
});
