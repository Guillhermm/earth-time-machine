import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createQueue } from '../src/city/warmup.js';

// Frames of 16 ms, the queue asked at each; the times at which it let a program be set up.
const run = (queue, from, to, events = {}) => {
  const ran = [];
  for (let now = from; now < to; now += 16) {
    events[now]?.(queue);
    if (queue.ready(now, 16)) { ran.push(now); queue.ran(); }
  }
  return ran;
};

test('one program at a time, with 200 ms of normal frames between two', () => {
  const ran = run(createQueue(), 0, 1600);
  assert.ok(ran.length > 3);
  ran.slice(1).forEach((t, i) => assert.ok(t - ran[i] >= 200, `${t - ran[i]}`));
});

test('input stops the queue and stillness resumes it', () => {
  const wheel = (queue) => queue.input({ type: 'wheel' }, 640);
  const ran = run(createQueue(), 0, 2000, { 640: wheel });
  assert.ok(ran.some((t) => t < 640));
  assert.deepEqual(ran.filter((t) => t >= 640 && t < 1040), []);
  assert.ok(ran.some((t) => t >= 1040));
});

test('a pointer or a key held down keeps it stopped until the release', () => {
  [[{ type: 'pointerdown', pointerId: 1 }, { type: 'pointerup', pointerId: 1 }], [{ type: 'keydown', code: 'KeyQ' }, { type: 'keyup', code: 'KeyQ' }],
    [{ type: 'pointerdown', pointerId: 2 }, { type: 'blur' }]].forEach(([down, up]) => {
    const ran = run(createQueue(), 0, 4000, { 0: (q) => q.input(down, 0), 1600: (q) => q.input(up, 1600) });
    assert.ok(ran.length > 0 && ran[0] >= 2000, `${down.type} ${up.type}: ${ran[0]}`);
  });
});

test('a moving camera and a slow frame hold it back', () => {
  const queue = createQueue();
  for (let now = 0; now < 1000; now += 16) { queue.stir(now); assert.equal(queue.ready(now, 16), false); }
  assert.equal(queue.ready(2000, 16), true);
  assert.equal(queue.ready(2150, 150), false);
});

test('the city page asks the queue before each piece of the warm-up, and tells it of every input', () => {
  const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
  assert.match(main, /\['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'keyup', 'blur'\]\.forEach\(\(type\) => addEventListener\(type, \(event\) => queue\.input\(event, performance\.now\(\)\), \{ passive: true \}\)\);/);
  assert.match(main, /if \(at !== seen\) \{ seen = at; queue\.stir\(now\); \}/);
  assert.match(main, /const calm = queue\.ready\(now, gap\);\n {4}warmed = cold && !trip && !shadowed && calm;/);
  assert.match(main, /queue\.ran\(\);/);
});
