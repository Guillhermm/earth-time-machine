import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEAFRONT } from '../src/city/seafront.js';
import { front } from '../src/city/detail.js';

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
