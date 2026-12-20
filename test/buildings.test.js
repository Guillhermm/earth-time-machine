import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name) => { const b = readFileSync(new URL(name, root)); return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const city = JSON.parse(readFileSync(new URL('city.json', root)));
const [sx, sz] = [city.width / 65535, city.depth / 65535];
const b = raw('buildings.bin');
const boxes = Array.from({ length: city.buildings }, (_, i) => {
  const turn = (b[i * 8 + 4] / 65535) * Math.PI;
  return { x: b[i * 8] * sx, z: b[i * 8 + 1] * sz, w: b[i * 8 + 2] / 100, d: b[i * 8 + 3] / 100, c: Math.cos(turn), s: Math.sin(turn), style: Math.floor(b[i * 8 + 6] / 4096) };
});
const CELL = 50;
const binned = (items, at) => {
  const bins = new Map();
  items.forEach((item) => { const k = at(item); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(item); });
  return bins;
};
const key = (x, z) => Math.floor(z / CELL) * 4096 + Math.floor(x / CELL);
const around = (bins, x, z, reach) => {
  const out = [];
  for (let v = Math.floor((z - reach) / CELL); v <= Math.floor((z + reach) / CELL); v++) for (let u = Math.floor((x - reach) / CELL); u <= Math.floor((x + reach) / CELL); u++) out.push(...(bins.get(v * 4096 + u) ?? []));
  return out;
};
// How far a point is outside a building, 0 when it is inside.
const outside = (box, px, pz) => {
  const [dx, dz] = [px - box.x, pz - box.z];
  const u = Math.abs(box.c * dx + box.s * dz) - box.w / 2;
  const v = Math.abs(-box.s * dx + box.c * dz) - box.d / 2;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0));
};
// Points every meter along each stretch of a file of ways, with the half width there.
const along = (name) => {
  const r = raw(name);
  const points = [];
  for (let k = 0; k < r.length; k += 6) {
    const [ax, az, bx, bz] = [r[k] * sx, r[k + 1] * sz, r[k + 2] * sx, r[k + 3] * sz];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let i = 0; i <= n; i++) points.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n, half: r[k + 4] / 200 });
  }
  return points;
};
const deepest = (name) => {
  const bins = binned(along(name), (p) => key(p.x, p.z));
  return boxes.map((box) => Math.max(0, ...around(bins, box.x, box.z, Math.hypot(box.w, box.d) / 2 + 8).map((p) => p.half - outside(box, p.x, p.z))));
};

test('no building stands on a street', () => {
  const into = deepest('roads.bin');
  const on = into.filter((d, i) => d > 1.6 && boxes[i].style !== 1 && boxes[i].style !== 4);
  assert.equal(on.length, 0);
  assert.ok(into.filter((d) => d > 0.5).length < city.buildings / 200, 'hardly any even grazes one');
});

test('no building stands in a river', () => {
  const into = deepest('streams.bin');
  assert.equal(into.filter((d, i) => d > 0.35 && boxes[i].style !== 1 && boxes[i].style !== 4).length, 0);
});

test('no building covers another', () => {
  const bins = binned(boxes, (box) => key(box.x, box.z));
  const corners = (box) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [box.x + box.c * u * box.w / 2 - box.s * v * box.d / 2, box.z + box.s * u * box.w / 2 + box.c * v * box.d / 2]);
  const overlap = (p, q) => {
    const [A, B] = [corners(p), corners(q)];
    let least = Infinity;
    [A, B].forEach((P) => [0, 1].forEach((k) => {
      const [ex, ez] = [P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]];
      const l = Math.hypot(ex, ez);
      const [nx, nz] = [-ez / l, ex / l];
      const [pa, pb] = [A, B].map((Q) => Q.map(([x, z]) => x * nx + z * nz));
      least = Math.min(least, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)));
    }));
    return least;
  };
  let covered = 0;
  boxes.forEach((p) => around(bins, p.x, p.z, 110).forEach((q) => {
    if (q === p || q.x < p.x || Math.hypot(p.x - q.x, p.z - q.z) > (Math.hypot(p.w, p.d) + Math.hypot(q.w, q.d)) / 2) return;
    if (overlap(p, q) > 0.6 && !([1, 4].includes(p.style) && [1, 4].includes(q.style))) covered++;
  }));
  assert.equal(covered, 0);
});
