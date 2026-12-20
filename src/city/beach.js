import { FLEET } from './boats.js';
import { inBlocks } from './palms.js';
import { blob, box, plain, quad, rod, role, tri, turned } from './shapes.js';

// Life on the beach: umbrellas, tables and people. Boats are in boats.js. Everything looks along x.
// The role of a corner, read by the shader: 0 keeps the color, 1 and 5 take the colors of the thing, 2 is skin, 3 shorts, 4 hair. A quarter or three quarters on top of a role swings with the steps.
export const KINDS = ['umbrella', 'table', 'standing', 'sitting', 'walking', 'bathing', 'motorboat', 'yacht', 'fishing', 'cruiser', 'sailboat', 'inflatable', 'buoy'];
export const AFLOAT = 6;

const WHITE = [0.93, 0.93, 0.91];
const umbrella = () => {
  const rim = (i, r, y) => [Math.cos((i / 8) * Math.PI * 2) * r, y, Math.sin((i / 8) * Math.PI * 2) * r];
  return [
    ...rod([[0, -0.2, 0, 0.022], [0, 2.28, 0, 0.018]], 5, plain(WHITE)),
    ...Array.from({ length: 8 }, (_, i) => {
      const paint = role(i % 2 ? 5 : 1);
      return [
        tri([0, 2.26, 0], rim(i + 1, 0.6, 2.13), rim(i, 0.6, 2.13), paint),
        quad(rim(i, 0.6, 2.13), rim(i + 1, 0.6, 2.13), rim(i + 1, 1.12, 1.88), rim(i, 1.12, 1.88), paint),
        quad(rim(i, 1.12, 1.88), rim(i + 1, 1.12, 1.88), rim(i + 1, 1.13, 1.74), rim(i, 1.13, 1.74), paint),
      ].flat();
    }).flat(),
  ];
};

const chair = (x, z, seat, turn, paint) => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const parts = [
    box([-0.22, seat - 0.04, -0.22], [0.22, seat, 0.22], paint),
    box([-0.26, seat, -0.22], [-0.21, seat + 0.45, 0.22], paint, -0.1),
    ...[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([a, b]) => box([a - 0.02, -0.05, b - 0.02], [a + 0.02, seat, b + 0.02], paint)),
  ].flat();
  return turned(parts, c, s, x, z);
};
const table = () => [
  ...box([-0.36, 0.69, -0.36], [0.36, 0.72, 0.36], role(1)),
  ...[[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].flatMap(([a, b]) => box([a - 0.02, -0.05, b - 0.02], [a + 0.02, 0.7, b + 0.02], role(1))),
  ...chair(0.1, -0.72, 0.43, Math.PI / 2, role(1)),
  ...chair(-0.7, 0.1, 0.43, 0, role(1)),
];

const head = (y, x = 0) => [...rod([[x, y - 0.2, 0, 0.05], [x, y, 0, 0.05]], 5, role(2)), ...blob([x, y, 0], [0.095, 0.12, 0.085], role(2)), ...blob([x - 0.018, y + 0.03, 0], [0.1, 0.115, 0.094], role(4))];

const standing = () => [
  ...head(1.56),
  ...blob([0, 1.18, 0], [0.11, 0.28, 0.185], role(1), 8, 5),
  ...blob([0, 0.88, 0], [0.12, 0.15, 0.165], role(3), 8, 4),
  ...[[-1, 0.25], [1, 0.75]].flatMap(([s, swing]) => [
    ...rod([[0, 0.9, s * 0.085, 0.085], [0, 0.62, s * 0.09, 0.08]], 6, role(3 + swing)),
    ...rod([[0, 0.66, s * 0.09, 0.062], [0.01, 0.45, s * 0.09, 0.052], [0, 0.04, s * 0.09, 0.036]], 6, role(2 + swing)),
    ...rod([[-0.04, 0.03, s * 0.09, 0.034], [0.15, 0.02, s * 0.1, 0.03]], 5, role(2 + swing)),
    ...rod([[0, 1.36, s * 0.19, 0.05], [-0.01, 1.1, s * 0.235, 0.038], [0.05, 0.84, s * 0.23, 0.028]], 5, role(2 + (1 - swing))),
  ]),
];

const sitting = () => [
  ...chair(0, 0, 0.28, 0, plain(WHITE)),
  ...head(1.03, -0.13),
  ...blob([-0.1, 0.64, 0], [0.12, 0.28, 0.185], role(1), 8, 5),
  ...blob([-0.02, 0.36, 0], [0.16, 0.11, 0.17], role(3), 8, 4),
  ...[-1, 1].flatMap((s) => [
    ...rod([[0, 0.37, s * 0.085, 0.085], [0.28, 0.42, s * 0.1, 0.07]], 6, role(3)),
    ...rod([[0.24, 0.42, s * 0.1, 0.058], [0.42, 0.41, s * 0.11, 0.052], [0.6, 0.05, s * 0.12, 0.035]], 6, role(2)),
    ...rod([[-0.1, 0.82, s * 0.19, 0.048], [-0.02, 0.56, s * 0.25, 0.036], [0.2, 0.5, s * 0.2, 0.028]], 5, role(2)),
  ]),
];

// Boats come in two makes: fine shows what is only seen from near.
export const thingMeshes = (fine = true) => {
  const person = standing();
  const all = { umbrella: umbrella(), table: table(), standing: person, sitting: sitting(), walking: person, bathing: person, ...Object.fromEntries(KINDS.slice(AFLOAT).map((name) => [name, FLEET[name](fine)])) };
  return Object.fromEntries(Object.entries(all).map(([name, points]) => [name, new Float32Array(points)]));
};

// Rows of beach.bin sorted by kind, then into squares. Each is x, z, a number of its own and where it looks.
// cleared lists circles, x, z and clear, where the beach was paved or planted after these were placed, and nothing is put there.
export const readBeach = (rows, width, depth, cleared = []) => {
  const bins = new Map();
  cleared.forEach((c) => {
    for (let v = Math.floor((c.z - c.clear) / 50); v <= Math.floor((c.z + c.clear) / 50); v++) for (let u = Math.floor((c.x - c.clear) / 50); u <= Math.floor((c.x + c.clear) / 50); u++) {
      const id = v * 4096 + u;
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(c);
    }
  });
  const free = (x, z) => !(bins.get(Math.floor(z / 50) * 4096 + Math.floor(x / 50)) ?? []).some((c) => Math.hypot(c.x - x, c.z - z) < c.clear);
  return KINDS.map((_, kind) => {
    const held = [];
    for (let i = 0; i < rows.length; i += 4) {
      if (rows[i + 2] >> 12 !== kind) continue;
      const [x, z] = [(rows[i] / 65535) * width, (rows[i + 1] / 65535) * depth];
      if (free(x, z)) held.push([x, z, (rows[i + 2] % 4096) / 4096, (rows[i + 3] / 65536) * Math.PI * 2]);
    }
    return inBlocks(held);
  });
};
