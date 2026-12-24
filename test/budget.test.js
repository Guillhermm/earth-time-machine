import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetFor, openingLight } from '../src/city/budget.js';

const full = { within: { leaves: 64, sprigs: 165, shadows: 900, rocks: 130, rich: 500, palms: 160, understory: 36 }, understory: { step: 3, side: 24, part: 6 } };

test('the normal mode keeps every distance and grid as they are', () => {
  assert.deepEqual(budgetFor(0, full), full);
});

test('the light modes bring the coarser things in sooner, and the second drops the shadows', () => {
  const [one, two] = [budgetFor(1, full), budgetFor(2, full)];
  assert.ok(Math.abs(one.within.leaves - 44.8) < 1e-9);
  assert.equal(one.within.shadows, 630);
  assert.equal(two.within.rocks, 65);
  assert.equal(two.within.shadows, 0);
});

test('a tree grid still covers its whole ring, in whole parts', () => {
  [0, 1, 2].forEach((light) => {
    const { within, understory } = budgetFor(light, full);
    [[understory, within.understory]].forEach(([grid, radius]) => {
      assert.equal(grid.side % grid.part, 0);
      assert.ok(grid.side * grid.step >= 2 * radius);
      assert.ok((grid.side - grid.part) * grid.step < 2 * radius, 'no whole row of parts beyond the ring');
    });
  });
});

test('a slow machine in the normal mode brings distances in first and gives up its shadows last', () => {
  const [one, two, three] = [1, 2, 3].map((given) => budgetFor(0, full, given).within);
  assert.deepEqual([one.shadows, two.shadows, three.shadows], [630, 450, 0]);
  assert.equal(two.rocks, 65);
  assert.equal(three.rocks, 65);
  assert.equal(budgetFor(1, full, 1).within.shadows, 0);
});

const iphone = { touches: 5, coarse: true, width: 390, height: 844 };

test('an iPhone, which does not report its memory, saves it in the pictures and keeps the full mode, held either way', () => {
  assert.deepEqual(openingLight(iphone), { light: 0, lean: true });
  assert.deepEqual(openingLight({ ...iphone, width: 932, height: 430 }), { light: 0, lean: true });
});

test('an iPad, a touch laptop and a computer save nothing', () => {
  [{ ...iphone, width: 744, height: 1133 }, { touches: 10, coarse: false, width: 1366, height: 768 }, { width: 1440, height: 900 },
    // A small window on a computer is not a small screen held in the hand.
    { width: 480, height: 800 }].forEach((device) => assert.deepEqual(openingLight(device), { light: 0, lean: false }));
});

test('a device that reports its memory goes by it, whatever its screen', () => {
  assert.deepEqual(openingLight({ ...iphone, memory: 8 }), { light: 0, lean: false });
  assert.deepEqual(openingLight({ memory: 2, width: 1280, height: 800 }), { light: 1, lean: true });
});

test('a lost context still sends any device to the light mode it left, which saves memory too', () => {
  assert.deepEqual(openingLight({ stored: 2, ...iphone }), { light: 2, lean: true });
  assert.deepEqual(openingLight({ stored: 1, width: 1440, height: 900 }), { light: 1, lean: true });
});
