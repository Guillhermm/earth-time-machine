import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetFor } from '../src/city/budget.js';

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
