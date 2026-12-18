import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, pull, release, land, depart, advance, pause, arriveHome, reset, nextStop } from '../src/journey.js';

const landedAt = (age) => land(release(pull(HOME, age), age));

test('a full trip goes back once, then only forward until today', () => {
  let state = landedAt(250);
  assert.deepEqual(state, { phase: 'landed', age: 250, start: 250 });
  state = advance(depart(state), 100);
  assert.equal(state.age, 100);
  state = arriveHome(advance(state, 0));
  assert.equal(state.phase, 'back');
  assert.equal(reset(state), HOME);
});

test('the lever does nothing once in the past', () => {
  const landed = landedAt(66);
  assert.equal(pull(landed, 4500), landed);
  const returning = depart(landed);
  assert.equal(pull(returning, 4500), returning);
});

test('the return never moves backward', () => {
  const returning = depart(landedAt(66));
  assert.equal(advance(returning, 70), returning);
  assert.equal(advance(returning, 66), returning);
});

test('time does not move while landed or paused', () => {
  const landed = landedAt(66);
  assert.equal(advance(landed, 10), landed);
  const paused = pause(depart(landed));
  assert.equal(advance(paused, 10), paused);
});

test('letting go near the present cancels the trip', () => {
  assert.equal(release(pull(HOME, 0.1), null), HOME);
});

test('next stop is the closest younger one', () => {
  const stops = [{ age: 300 }, { age: 66 }, { age: 133 }];
  assert.equal(nextStop(250, stops).age, 133);
  assert.equal(nextStop(133, stops).age, 66);
  assert.equal(nextStop(66, stops), null);
});
