import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from '../src/pace.js';

globalThis.devicePixelRatio = 2;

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
  assert.equal(pace.judge(() => 20), false);
  assert.equal(pace.judge(() => 60), true);
  assert.equal(pace.ratio(), 0.8);
  assert.equal(pace.judge(() => 60), true);
  assert.ok(Math.abs(pace.ratio() - 0.64) < 1e-9);
  assert.equal(pace.judge(() => 60), true);
  assert.equal(pace.ratio(), 0.6);
  assert.equal(pace.judge(() => 60), false);
});

test('one slow frame at the opening does not lower the resolution', () => {
  const pace = createPace({ most: 1, least: 0.6, late: 25 });
  const times = [400, 90, 20];
  assert.equal(pace.judge(() => times.shift()), false);
  assert.equal(pace.ratio(), 1);
  assert.equal(times.length, 0);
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

// Frames that take what the machine needs for the pixels and detail asked of it, never under the 16 ms of the screen.
const run = (pace, seconds, moving, cost) => {
  const seen = [];
  for (let t = 0; t < seconds * 1000;) {
    const ms = Math.max(16, cost(pace.ratio(), pace.detail()));
    pace.watch(ms, moving);
    t += ms;
    seen.push(`${pace.ratio()} ${pace.detail()}`);
  }
  return seen;
};
const changes = (seen) => seen.filter((v, i) => i && v !== seen[i - 1]).length;
const city = () => createPace({ least: 0.9, late: 25, steps: 2 });

test('a slow minute followed by fast ones gets the resolution and the detail back', () => {
  const pace = city();
  run(pace, 60, true, () => 70);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 2]);
  run(pace, 40, true, () => 16);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
});

test('a machine too slow for full detail settles instead of swinging', () => {
  const pace = city();
  // Comfortable with everything lowered, late as soon as anything is raised.
  const cost = (ratio, given) => (ratio <= 0.9 && given === 2 ? 16 : 60);
  run(pace, 120, true, cost);
  const later = run(pace, 600, true, cost);
  assert.ok(changes(later) <= 8, `${changes(later)} changes in ten minutes`);
  assert.equal(later.filter((v) => v === '0.9 2').length / later.length > 0.98, true);
});

test('a machine that is never comfortable is left as it was lowered', () => {
  const pace = city();
  run(pace, 60, true, () => 60);
  assert.equal(changes(run(pace, 300, true, () => 40)), 0);
});

test('detail lost comes back at frames that would never have cost it, pixels only at quick ones', () => {
  const pace = city();
  run(pace, 60, true, () => 70);
  run(pace, 60, true, () => 30);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 0]);
});

test('the stall of a resize is not taken for a slow drawing', () => {
  const pace = city();
  run(pace, 30, true, (ratio) => ratio * 30);
  const smooth = pace.ratio();
  for (let turn = 0; turn < 40; turn++) {
    run(pace, 1, false, () => 30);
    pace.watch(199, false);
    pace.watch(30, true);
    pace.watch(199, true);
    run(pace, 0.1, true, () => 24);
  }
  assert.equal(pace.ratio(), smooth);
});

test('a still camera is drawn sharp and a moving one lets go at once', () => {
  const pace = city();
  run(pace, 30, true, (ratio) => ratio * 30);
  const smooth = pace.ratio();
  assert.ok(smooth < 1);
  run(pace, 0.3, false, () => 45);
  assert.equal(pace.ratio(), smooth, 'not before the camera has rested');
  run(pace, 5, false, () => 45);
  assert.equal(pace.ratio(), 1.5);
  assert.equal(pace.detail(), 0);
  pace.watch(45, true);
  assert.equal(pace.ratio(), smooth);
});

test('a still picture under 20 frames a second gives up some of its sharpness, and keeps that', () => {
  const pace = city();
  run(pace, 30, true, (ratio) => ratio * 30);
  const smooth = pace.ratio();
  run(pace, 20, false, (ratio) => ratio * 40);
  const rested = pace.ratio();
  assert.ok(rested < 1.5 && rested >= smooth && rested * 40 <= 50);
  assert.equal(changes(run(pace, 60, false, (ratio) => ratio * 40)), 0);
});

test('a still picture softened by a slow spell is sharp again once resting frames are quick', () => {
  const pace = city();
  run(pace, 30, true, (ratio) => ratio * 30);
  run(pace, 20, false, () => 80);
  const soft = pace.ratio();
  assert.ok(soft < 1.5);
  run(pace, 30, false, () => 28);
  assert.equal(pace.ratio(), 1.5);
});

test('pauses of a hidden tab count for nothing', () => {
  const pace = city();
  for (let i = 0; i < 500; i++) pace.watch(5000, true);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
  run(pace, 60, true, () => 70);
  for (let i = 0; i < 500; i++) pace.watch(5000, false);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 2]);
});

test('a light mode neither sharpens at rest nor takes back what it gave up', () => {
  const pace = createPace({ most: 1, least: 0.6, start: 0, late: 25, steps: 1, rise: false });
  run(pace, 60, true, () => 70);
  run(pace, 120, false, () => 16);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.6, 1]);
});
