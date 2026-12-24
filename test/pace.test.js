import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPace, fit } from '../src/pace.js';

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
const city = () => createPace({ least: 0.9, late: 25, steps: 3 });

test('a slow minute followed by fast ones gets the resolution and the detail back', () => {
  const pace = city();
  run(pace, 60, true, () => 70);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 3]);
  run(pace, 40, true, () => 16);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
});

test('a machine too slow for full detail settles instead of swinging', () => {
  const pace = city();
  // Comfortable with everything lowered, late as soon as anything is raised.
  const cost = (ratio, given) => (ratio <= 0.9 && given === 3 ? 16 : 60);
  run(pace, 120, true, cost);
  const later = run(pace, 600, true, cost);
  assert.ok(changes(later) <= 8, `${changes(later)} changes in ten minutes`);
  assert.equal(later.filter((v) => v === '0.9 3').length / later.length > 0.98, true);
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

test('a still camera gets everything back while a frame stays under 120 ms', () => {
  const pace = city();
  run(pace, 60, true, () => 90);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 3]);
  run(pace, 30, false, () => 110);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
  pace.watch(110, true);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 3], 'and lets go of it as the camera moves');
});

test('past 120 ms a frame, a still picture gives up pixels before detail', () => {
  const pace = city();
  const seen = run(pace, 120, false, () => 180);
  const first = seen.findIndex((v) => !v.endsWith(' 0'));
  assert.ok(seen[first - 1].startsWith('0.9 '), seen[first - 1]);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 3]);
});

test('a still picture softened by very slow frames is sharp again once they are quicker', () => {
  const pace = city();
  run(pace, 30, false, () => 180);
  run(pace, 60, false, () => 60);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
});

test('pauses of a hidden tab count for nothing', () => {
  const pace = city();
  for (let i = 0; i < 500; i++) pace.watch(5000, true);
  assert.deepEqual([pace.ratio(), pace.detail()], [1.5, 0]);
  run(pace, 60, true, () => 70);
  for (let i = 0; i < 500; i++) pace.watch(5000, false);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.9, 3]);
});

test('a light mode neither sharpens at rest nor takes back what it gave up', () => {
  const pace = createPace({ most: 1, least: 0.6, start: 0, late: 25, steps: 1, rise: false });
  run(pace, 60, true, () => 70);
  run(pace, 120, false, () => 16);
  assert.deepEqual([pace.ratio(), pace.detail()], [0.6, 1]);
});

test('the canvas keeps its full size and a part of it is stretched over it', () => {
  let made = 0;
  const canvas = { clientWidth: 1000, clientHeight: 500, style: {}, set width(v) { made += 1; this.w = v; }, get width() { return this.w; }, height: 0 };
  assert.deepEqual(fit(canvas, 1.5, 1.5), [1500, 750]);
  assert.equal(canvas.style.transform, '');
  assert.deepEqual(fit(canvas, 0.9, 1.5), [900, 450]);
  assert.equal(made, 1, 'a change of resolution makes no new buffer');
  assert.deepEqual([canvas.width, canvas.height], [1500, 750]);
  assert.equal(canvas.style.transform, `scale(${1500 / 899}, ${750 / 449})`);
});

test('only a slow picture at rest is taken one frame at a time', () => {
  const pace = city();
  run(pace, 5, false, () => 90);
  assert.equal(pace.slow(), true);
  pace.watch(90, true);
  assert.equal(pace.slow(), false, 'a moving camera queues as it always did');
  run(pace, 5, false, () => 30);
  assert.equal(pace.slow(), false);
});

test('the three frames after a change are left out of the averages', () => {
  const pace = createPace({ most: 1.5, least: 0.9, late: 25 });
  for (let i = 0; i < 400 && pace.ratio() === 1.5; i++) pace.watch(60, true);
  const after = pace.ratio();
  assert.ok(after < 1.5);
  for (let i = 0; i < 3; i++) pace.watch(199, true);
  // Counted, those three would carry the average past late within a few quick frames.
  for (let i = 0; i < 3; i++) pace.watch(24, true);
  assert.equal(pace.ratio(), after);
});

test('the stretched part is anchored where the drawing starts, at the bottom left', () => {
  const css = readFileSync(new URL('../styles/app.css', import.meta.url), 'utf8');
  assert.match(css.match(/^#scene \{[^}]*\}/m)[0], /transform-origin: 0 100%;/);
});

// The head of the frame loop of the city, run over names the test can change between frames.
const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
const loop = (state) => {
  const [from, to] = [main.indexOf('  let [drawnView, drawnPosition]'), main.indexOf('    const moment = momentAt(position);\n')];
  assert.ok(from > 0 && to > from);
  return new Function('state', `with (state) { ${main.slice(from, to)} }; return frame; }`)(state);
};

test('a drag, a flight and a turn of the time slider count as movement, and a camera left alone does not', () => {
  const seen = [];
  let ready = true;
  const state = {
    view: {}, position: 3, goal: 3, trip: null, last: 0, warmed: false, unjudged: 0, city: {}, shell: { follow: () => {} }, mark: () => {}, settle: (v) => v,
    want: () => true, picturesAlong: () => [], approach: (from, to) => to, requestAnimationFrame: () => {},
    scene: { ready: () => ready, watchSpeed: (ms, moving) => seen.push(moving) },
  };
  const frame = loop(state);
  const next = (change = {}) => { Object.assign(state, change); frame(state.last + 16); return seen.at(-1); };
  assert.equal(next(), false);
  assert.equal(next({ view: {} }), true);
  assert.equal(next(), false);
  assert.equal(next({ goal: 5 }), true, 'the slider sends the time on its way');
  assert.equal(next(), false);
  assert.equal(next({ position: 4, goal: 4 }), true, 'a scrub sets the time at once');
  assert.equal(next({ trip: { began: 0, seconds: 1e9, at: () => state.view } }), true);
  next({ trip: null });
  ready = false;
  const count = seen.length;
  next();
  assert.equal(seen.length, count, 'no frame while the GPU still holds the last still one');
  assert.equal(next({ view: {} }), true, 'a movement does not wait for it');
});

test('the frames in which a past ground goes up say nothing of the pace', async () => {
  const [from, to] = [main.indexOf('  const want = (names) => {'), main.indexOf('  let goal = position;')];
  assert.ok(from > 0 && to > from);
  const state = {
    ready: new Set(), coming: new Set(), later: null, unjudged: 0, picture: async () => ({}), scene: { picture: () => {} },
  };
  new Function('state', `with (state) { ${main.slice(from, to)}; want(['y1975']); }`)(state);
  await new Promise((done) => setImmediate(done));
  assert.equal(state.unjudged, 2);

  const seen = [];
  Object.assign(state, {
    view: {}, position: 3, goal: 3, trip: null, last: 0, warmed: false, city: {}, shell: { follow: () => {} }, mark: () => {}, settle: (v) => v,
    want: () => true, picturesAlong: () => [], approach: (at) => at, requestAnimationFrame: () => {},
  });
  state.scene = { ready: () => true, watchSpeed: (ms) => seen.push(ms) };
  const frame = loop(state);
  [400, 90, 16].forEach((gap) => frame(state.last + gap));
  assert.deepEqual(seen, [16]);
});
