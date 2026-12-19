import test from 'node:test';
import assert from 'node:assert/strict';
import { createPins, uncrowd } from '../src/pins.js';
import { PLACES } from '../src/places.js';

const ids = PLACES.map((p) => p.id);
const shelf = (saved = null) => ({ saved, getItem() { return this.saved; }, setItem(_, value) { this.saved = value; } });

test('a first visit starts with Caraguatatuba pinned', () => {
  [null, 'broken{', '{}', '"rio"'].forEach((saved) => assert.deepEqual(createPins(ids, shelf(saved)).all(), ['caraguatatuba']));
});

test('unpinning everything is remembered, and differs from a first visit', () => {
  const store = shelf();
  createPins(ids, store).set([]);
  assert.deepEqual(createPins(ids, store).all(), []);
});

test('cities are pinned one by one or all at once, and an earlier list can come back', () => {
  const store = shelf();
  const pins = createPins(ids, store);
  pins.toggle('tokyo');
  assert.deepEqual(createPins(ids, store).all(), ['caraguatatuba', 'tokyo']);
  const before = pins.all();
  pins.fill();
  assert.equal(pins.all().length, pins.total);
  pins.set(before);
  pins.toggle('caraguatatuba');
  assert.ok(pins.has('tokyo') && !pins.has('caraguatatuba'));
});

test('cities that no longer exist are dropped, and blocked storage does not break the page', () => {
  assert.deepEqual(createPins(ids, shelf('["atlantis","rio"]')).all(), ['rio']);
  const fail = () => { throw new Error('blocked'); };
  const pins = createPins(ids, { getItem: fail, setItem: fail });
  pins.toggle('rio');
  assert.deepEqual(pins.all(), ['caraguatatuba', 'rio']);
});

test('names that would cover a more important one or leave the screen are left out', () => {
  const box = (x, y) => ({ x, y, width: 100, height: 20 });
  assert.deepEqual(uncrowd([box(0, 0), box(50, 10), box(50, 30), box(120, 0), box(250, 90)], 300), [true, false, true, true, false]);
});
