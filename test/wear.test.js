import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALLEY } from '../src/city/lane.js';
import { ROADSIDE } from '../src/city/roadside.js';
import { lobed } from '../src/city/shapes.js';

const rows = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
const items = rows.flatMap((row) => (row.items ?? []).map((item, i) => ({ row, item, name: `${row.id} ${item.kind} ${i}` })));
// In meters from the first place of the row, east and south.
const local = (row, path) => path.map(([lon, lat]) => [(lon - row.lon) * 101990, (row.lat - lat) * 110574]);
const corners = (body) => Array.from({ length: body.length / 10 }, (_, i) => body.slice(i * 10, i * 10 + 10));
// Where each corner stands along a wall and how high.
const along = ([a, b], body) => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = corners(body).map(([x, y, z]) => [((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / long, y]);
  return { long, at };
};

test('a patch of wear swells and narrows slowly, with no point standing out as a star', () => {
  for (const seed of [1, 5, 66, 913]) {
    const radius = Array.from({ length: 48 }, (_, i) => lobed((i / 48) * Math.PI * 2, seed));
    assert.ok(radius.every((r, i) => r > 0.55 && r < 1.45 && Math.abs(r - radius[(i + 1) % 48]) < 0.19));
  }
});

test('no patch of any wall of the city passes its top or its ends', () => {
  const patched = items.filter(({ item }) => item.kind === 'spalls' || item.kind === 'weathered');
  assert.ok(patched.length > 30);
  for (const { row, item, name } of patched) {
    if (item.kind === 'spalls') assert.ok(item.top > 1 && item.color, name);
    const path = local(row, item.path);
    const { long, at } = along(path, ROADSIDE[item.kind]({ ...item, path }));
    const top = item.top ?? 2.5;
    // The damp band at the foot of a weathered wall may reach past a very low top.
    assert.ok(at.every(([s, y]) => s > -0.03 && s < long + 0.03 && (y <= top + 0.004 || (item.kind === 'weathered' && y < 0.75))), name);
  }
});

test('the paint that has come away on a worn wall keeps under its top, within its ends and off its openings', () => {
  const worn = items.filter(({ item }) => item.kind === 'limewall' && item.worn);
  assert.ok(worn.length >= 10);
  for (const { row, item, name } of worn) {
    const path = local(row, item.path);
    const plain = new Set(corners(ALLEY.limewall({ ...item, path, worn: false })).map(String));
    const harm = corners(ALLEY.limewall({ ...item, path })).filter((c) => !plain.has(String(c))).flat();
    const { long, at } = along(path, harm);
    assert.ok(at.every(([s, y]) => s > -0.03 && s < long + 0.03 && y < item.high + 0.001), name);
  }
});

test('no wall is streaked with polygons, and the trees of a row of 2021 are born with it', () => {
  assert.deepEqual(items.filter(({ item }) => item.kind === 'streaks' || item.streaked).map((i) => i.name), []);
  const trees = items.filter(({ row, item }) => row.from >= 2021 && ['coconut', 'almonds', 'bowers'].includes(item.kind));
  assert.deepEqual(trees.filter(({ item }) => !item.dated).map((i) => i.name), []);
});

test('no wall that the rain runs down is taller than the shader can measure', () => {
  // The height of the top travels in the fraction of the surface number, which holds it up to 7.9 m.
  assert.deepEqual(items.filter(({ item }) => (item.runs || item.rough) && item.high > 7.9).map((i) => i.name), []);
});
