import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOATYARD } from '../src/city/boatyard.js';

// A wall walked along x, so that how far a corner stands in front of it is minus its z.
const path = [[0, 0], [10, 0]];
const corners = (mesh) => Array.from({ length: mesh.length / 10 }, (_, i) => ({ s: mesh[i * 10], y: mesh[i * 10 + 1], out: -mesh[i * 10 + 2], tone: mesh.slice(i * 10 + 6, i * 10 + 9) }));
const list = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/landmarks.json', import.meta.url)));
const entry = (id) => list.find((e) => e.id === id);

test('sheet stands on its wall in ribs, within its height', () => {
  const made = corners(BOATYARD.tinwall({ path, high: 5 }));
  assert.ok(made.every((c) => c.out > -0.05 && c.out < 0.2 && c.s > -0.1 && c.s < 10.1 && c.y < 5.1));
  assert.ok(new Set(made.filter((c) => c.y > 1 && c.y < 2).map((c) => c.out.toFixed(3))).size > 1);
});

test('the openings in the plaster are holes with a dark back, not paint on its face', () => {
  const made = BOATYARD.plasterwall({ path, holes: [[4, 0.45, 1.5, 1.95]] });
  const behind = [];
  for (let i = 0; i < made.length; i += 30) {
    const p = [0, 10, 20].map((o) => [made[i + o], made[i + o + 1]]);
    const sides = p.map((a, k) => {
      const b = p[(k + 1) % 3];
      return (b[0] - a[0]) * (1.62 - a[1]) - (b[1] - a[1]) * (4.1 - a[0]);
    });
    if (sides.every((v) => v > 1e-9) || sides.every((v) => v < -1e-9)) behind.push({ out: -made[i + 2], tone: made[i + 6] });
  }
  assert.ok(behind.length && behind.every((f) => f.out < 0.05 && f.tone < 0.15));
});

test('the walls of sheet and plaster stand on the corners of the sheds and panels they cover', () => {
  const items = entry('tabatingaRampa').items;
  const held = items.filter((i) => i.kind === 'shed' || i.kind === 'panel').flatMap((i) => i.path.map(String));
  const covers = items.filter((i) => i.kind === 'tinwall' || i.kind === 'plasterwall');
  assert.equal(covers.length, 7);
  for (const cover of covers) for (const point of cover.path) assert.ok(held.includes(String(point)), `${cover.kind} ${point}`);
});

test('no pole of the seafront is a bare post: each has its arms, and from afar a pole and its wires weigh little', () => {
  const items = [entry('tabatingaOrla'), entry('tabatingaSulNorteRua')].flatMap((e) => e.items);
  assert.ok(!items.some((i) => i.kind === 'poles'));
  assert.equal(items.filter((i) => i.kind === 'yardpole').length, 16);
  const pole = { path: [[0, 0]], tall: 9.4, turn: 0, wood: true, transformer: false, foot: 2.4, footTone: [0.86, 0.66, 0.2] };
  const [near, far] = [BOATYARD.yardpole(pole), BOATYARD.yardpole({ ...pole, light: true })];
  assert.ok(far.length < near.length / 10);
  assert.ok(corners(far).some((c) => c.y > 9 && Math.abs(c.s) > 0.8), 'the arms stay');
  const wires = { path: [[0, 0], [30, 0]], tall: 9.4 };
  assert.ok(BOATYARD.lines({ ...wires, light: true }).length < BOATYARD.lines(wires).length);
});

test('the boards of the hut leave its windows open and the painted shape carries no letters, only rings and points', () => {
  const made = corners(BOATYARD.boardwall({ path, windows: [[3, 0.9]], motif: 1.1 }));
  assert.ok(made.every((c) => Number.isFinite(c.y) && c.out < 0.15 && c.y < 2.7));
  assert.ok(made.filter((c) => c.s > 3.2 && c.s < 3.7 && c.y > 1.1 && c.y < 1.8).every((c) => c.out < 0.1));
});

test('the planted edge keeps to the foot of the wall and every piece has a lighter form', () => {
  const made = corners(BOATYARD.edging({ path, tires: [2] }));
  assert.ok(made.every((c) => c.y < 1.1 && c.out > -1.2 && c.out < 0.6));
  for (const kind of ['tinwall', 'plasterwall', 'leanto', 'boardwall', 'fringe', 'edging', 'hutporch']) {
    assert.ok(BOATYARD[kind]({ path, light: true }).length < BOATYARD[kind]({ path }).length, kind);
  }
  assert.ok(BOATYARD.benches({ path: [[0, 0], [2, 0]], light: true }).length < BOATYARD.benches({ path: [[0, 0], [2, 0]] }).length);
});

test('no corner of the porch stands above the gable that roofs it', () => {
  const items = entry('tabatingaSulNorte').items;
  const at = items.findIndex((i) => i.kind === 'hutporch');
  const porch = items[at], roof = items[at + 1];
  assert.equal(roof.kind, 'gable');
  const meters = ([lon, lat]) => [(lon - porch.path[0][0]) * 102029, (porch.path[0][1] - lat) * 110574];
  const [a, b] = roof.path.map(meters);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dir = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const mesh = BOATYARD.hutporch({ ...porch, path: porch.path.map(meters) });
  for (let i = 0; i < mesh.length; i += 10) {
    const [x, y, z] = [mesh[i] - a[0], mesh[i + 1], mesh[i + 2] - a[1]];
    const across = Math.abs(x * dir[1] - z * dir[0]);
    if (y < roof.tall - 0.3) continue;
    assert.ok(across <= roof.half && y < roof.tall + roof.rise * (1 - across / roof.half), `${y.toFixed(2)} at ${across.toFixed(2)} from the ridge`);
  }
});

test('the wires pass through the head of each pole they hang from, leaning ones too', () => {
  const items = entry('tabatingaOrla').items;
  const poles = items.filter((i) => i.kind === 'yardpole');
  for (const lines of items.filter((i) => i.kind === 'lines')) {
    for (const [lon, lat, dx = 0, dz = 0] of lines.path) {
      const pole = poles.find((p) => p.path[0][0] === lon && p.path[0][1] === lat);
      const [tx, tz] = pole.tilt ?? [0, 0];
      assert.ok(Math.hypot(dx - tx * lines.tall, dz - tz * lines.tall) < 0.01, `${lon} ${lat}`);
    }
  }
});

test('a pole that carries no wire has no crossarms', () => {
  const pole = { path: [[0, 0]], tall: 8, wood: true, transformer: false };
  for (const light of [false, true]) {
    const wide = (more) => Math.max(...corners(BOATYARD.yardpole({ ...pole, ...more, light })).filter((c) => c.y > 6.4).map((c) => Math.abs(c.s)));
    assert.ok(wide({}) > 0.7);
    assert.ok(wide({ crossarms: false }) < 0.4);
  }
});
