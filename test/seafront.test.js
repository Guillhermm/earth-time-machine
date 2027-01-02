import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEAFRONT } from '../src/city/seafront.js';
import { front } from '../src/city/detail.js';
import { streetscape } from '../src/city/street.js';

// A wall walked along x, so that how far a corner stands in front of it is minus its z.
const path = [[0, 0], [20, 0]];
const bays = ['roll', 'door', 'door', 'roll'];
const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => ({ s: mesh[i * 10], y: mesh[i * 10 + 1], out: -mesh[i * 10 + 2] }));

test('a row of garages stands on the street side of its wall, under its eave, within its length', () => {
  const near = corners(SEAFRONT.garages({ path, bays }));
  assert.ok(near.every((c) => c.out > -0.03 && c.out < 1 && c.s > -0.1 && c.s < 20.1 && c.y < 3.5));
  assert.ok(near.every((c) => c.y > 2.7 || c.out < 0.3), 'nothing but the eave reaches out over the sidewalk');
  assert.ok(near.some((c) => c.out > 0.9 && c.y < 3.1), 'the eave juts out and drips');
});

test('the curtains are relief, slat by slat, and the piers stand proud of them', () => {
  const near = corners(SEAFRONT.garages({ path, bays }));
  const slats = near.filter((c) => c.out > 0.03 && c.out < 0.07 && c.y > 0.5 && c.y < 2);
  assert.ok(new Set(slats.map((c) => c.y.toFixed(2))).size > 25);
  assert.ok(near.some((c) => c.out > 0.16 && c.y < 2));
});

test('from afar the row is a small part of its weight', () => {
  const near = SEAFRONT.garages({ path, bays });
  const far = SEAFRONT.garages({ path, bays, light: true });
  assert.ok(far.length < near.length / 10);
  assert.ok(near.every(Number.isFinite) && far.every(Number.isFinite));
});

test('the seafront garages front their shed: its other corners lie behind them', () => {
  const list = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
  const curve = list.find((e) => e.id === 'tabatingaSulCurva');
  const row = curve.items.find((i) => i.kind === 'garages');
  const shed = curve.items.find((i) => i.kind === 'shed');
  assert.deepEqual(row.path, shed.path.slice(0, 2));
  const meters = ([lon, lat]) => [(lon - curve.lon) * 111320 * Math.cos((curve.lat * Math.PI) / 180), (curve.lat - lat) * 110950];
  const F = front(...row.path.map(meters));
  const [ox, , oz] = F.at(0, 1, 0).map((v, i) => v - F.at(0, 0, 0)[i]);
  const [x0, , z0] = F.at(0, 0, 0);
  for (const [x, z] of shed.path.slice(2).map(meters)) assert.ok((x - x0) * ox + (z - z0) * oz < -1);
});

test('the wear on a curtain runs across it instead of filling whole pieces', () => {
  const mesh = SEAFRONT.garages({ path, bays });
  const mixed = Array.from({ length: mesh.length / 30 }, (_, i) => mesh.slice(i * 30, i * 30 + 30))
    .filter((t) => t[6] !== t[16] || t[6] !== t[26]);
  assert.ok(mixed.length > 2000);
});

test('the back of the row has windows and pipes close to its wall', () => {
  const back = corners(SEAFRONT.rear({ path }));
  assert.ok(back.every((c) => c.out > -0.05 && c.out < 0.25 && c.s > -0.2 && c.s < 20.2 && c.y < 3.3));
  assert.ok(back.some((c) => c.out > 0.06 && c.y > 2.6), 'the pipes reach the roof');
  assert.ok(SEAFRONT.rear({ path, light: true }).length < SEAFRONT.rear({ path }).length / 10);
});

test('past the last shutter come two stone pillars taller than it, a gate between them and grass at the foot', () => {
  const path = [[0, 0], [3.6, 0]];
  const near = corners(SEAFRONT.gateway({ path }));
  assert.ok(near.every((c) => c.out > -0.35 && c.out < 2 && c.s > -0.2 && c.s < 5 && c.y < 5.6));
  assert.ok(near.some((c) => c.y > 4.3 && c.s > 0.4 && c.s < 1.1) && near.some((c) => c.y > 3.4 && c.s > 3 && c.s < 3.6));
  assert.ok(near.some((c) => c.y > 3 && c.y < 3.4 && c.s > 1.5 && c.s < 2.5), 'sheets over the planks');
  assert.ok(SEAFRONT.gateway({ path, light: true }).length < SEAFRONT.gateway({ path }).length / 5);
});

// Two faces of different tones in one plane flicker as the eye moves. Only the faces toward the street or the lots are
// looked at: where one piece butts against another the sides touch out of sight.
test('no two faces of the front that look out share a plane in different tones', () => {
  const list = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
  const curve = list.find((e) => e.id === 'tabatingaSulCurva');
  const meters = ([lon, lat]) => [(lon - curve.lon) * 111320 * Math.cos((curve.lat * Math.PI) / 180), (curve.lat - lat) * 110950];
  const items = curve.items.slice(0, 6).map((i) => ({ ...i, path: i.path.map(meters) }));
  assert.deepEqual(items.map((i) => i.kind), ['shed', 'garages', 'rear', 'coil', 'gateway', 'panel']);
  const [a, b] = items[1].path;
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const across = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  const minus = (p, q) => p.map((v, i) => v - q[i]);
  const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const dot = (p, q) => p.reduce((sum, v, i) => sum + v * q[i], 0);
  const faces = items.flatMap((item) => {
    const mesh = streetscape({ items: [item] }).body;
    return Array.from({ length: mesh.length / 30 }, (_, k) => {
      const corners = [0, 10, 20].map((o) => mesh.slice(k * 30 + o, k * 30 + o + 10));
      const at = corners.map((c) => c.slice(0, 3));
      const wound = cross(minus(at[1], at[0]), minus(at[2], at[0]));
      const twice = Math.hypot(...wound);
      const normal = wound.map((v) => (v / twice) * (dot(wound, corners[0].slice(3, 6)) < 0 ? -1 : 1));
      const middle = [0, 1, 2].map((i) => (at[0][i] + at[1][i] + at[2][i]) / 3);
      return { at, normal, middle, area: twice / 2, tone: [6, 7, 8].map((c) => (corners[0][c] + corners[1][c] + corners[2][c]) / 3) };
    });
  }).filter((f) => f.area > 1e-5 && Math.abs(f.normal[0] * across[0] + f.normal[2] * across[1]) > 0.99);
  assert.ok(faces.length > 4000);
  const holds = (f, point) => f.at.every((p, i) => {
    const edge = minus(f.at[(i + 1) % 3], p);
    const side = (q) => dot(cross(edge, minus(q, p)), f.normal);
    return side(point) * side(f.at[(i + 2) % 3]) > 1e-9 * Math.hypot(...edge);
  });
  // Filed by where each one lies, so that a middle is only held against the faces that reach its cell.
  const cell = (p) => p.map((v) => Math.floor(v / 0.25));
  const filed = new Map();
  for (const g of faces) {
    const [low, high] = [Math.min, Math.max].map((pick) => cell([0, 1, 2].map((i) => pick(...g.at.map((p) => p[i])))));
    for (let x = low[0]; x <= high[0]; x++) {
      for (let y = low[1]; y <= high[1]; y++) {
        for (let z = low[2]; z <= high[2]; z++) filed.set(`${x} ${y} ${z}`, [...(filed.get(`${x} ${y} ${z}`) ?? []), g]);
      }
    }
  }
  const near = (f) => filed.get(cell(f.middle).join(' ')) ?? [];
  const shared = faces.filter((f) => near(f).some((g) => g !== f && g.area >= f.area && dot(f.normal, g.normal) > 0.999
    && Math.abs(dot(g.normal, minus(f.middle, g.at[0]))) < 0.0015 && f.tone.some((v, i) => Math.abs(v - g.tone[i]) > 0.08) && holds(g, f.middle)));
  assert.deepEqual(shared.map((f) => f.middle.map((v) => +v.toFixed(2))), []);
});
