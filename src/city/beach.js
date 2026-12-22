import { FLEET } from './boats.js';
import { inBlocks } from './palms.js';
import { blob, plain, quad, rod, role, skin, turned } from './shapes.js';

// Life on the beach: umbrellas, tables and people. Boats are in boats.js. Everything looks along x.
// The role of a corner, read by the shader: 0 keeps the color, 1 and 5 take the colors of the thing, 2 is skin, 3 shorts, 4 hair, 6 the cloth of a beach chair, darkened by its red. A quarter or three quarters on top of a role swings with the steps.
export const KINDS = ['umbrella', 'table', 'standing', 'sitting', 'walking', 'bathing', 'motorboat', 'yacht', 'fishing', 'cruiser', 'sailboat', 'inflatable', 'buoy'];
export const AFLOAT = 6;
// The first year people are drawn on the beach, and their prints in the sand.
export const PEOPLE_SINCE = 1960;

const METAL = [0.70, 0.71, 0.70];

// A beach umbrella as sold on the coast: about two meters across, eight aluminum ribs, a cloth that sags between them and a
// short scalloped valance. Role 1 and 5 alternate by panel, so a striped one and a plain one share the mesh.
const RIBS = 8;
const umbrella = (fine = true) => {
  const [reach, top, drop] = [1.0, 2.24, 0.4];
  const along = fine ? 4 : 1, across = fine ? 3 : 1;
  const angle = (i) => (i / RIBS) * Math.PI * 2;
  const rib = (r) => top - drop * (r / reach) ** 1.5;
  const sheet = (i, u, v) => {
    const [a, r] = [angle(i + u), v * reach];
    const sag = 0.05 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(v * 1.15, 1));
    const pulled = r * (1 - 0.035 * Math.sin(Math.PI * u));
    return [Math.cos(a) * pulled, rib(r) - sag, Math.sin(a) * pulled];
  };
  const rim = rib(reach);
  return [
    ...rod([[0, -0.25, 0, 0.021], [0, 1.45, 0, 0.021], [0, 1.47, 0, 0.026], [0, 1.53, 0, 0.026], [0, 1.55, 0, 0.018], [0, top + 0.02, 0, 0.018]], fine ? 6 : 4, plain(METAL)),
    ...(fine ? blob([0, top + 0.05, 0], [0.035, 0.05, 0.035], plain(METAL), 6, 3) : []),
    ...Array.from({ length: RIBS }, (_, i) => {
      const paint = role(i % 2 ? 5 : 1);
      return [
        ...skin((u, v) => sheet(i, u, 0.04 + 0.96 * v), along, across, paint),
        ...(fine ? skin((u, v) => {
          const [x, , z] = sheet(i, u, 1);
          return [x * 1.004, rim - v * (0.1 + 0.035 * Math.sin(Math.PI * u)), z * 1.004];
        }, along, 1, paint) : []),
        // Each rib runs from the runner on the pole to the edge, under the cloth.
        ...(fine ? rod([[0, 1.53, 0, 0.007], [Math.cos(angle(i)) * 0.5, rib(0.5) - 0.025, Math.sin(angle(i)) * 0.5, 0.007]], 3, plain(METAL)) : []),
      ];
    }).flat(),
  ];
};

// The folding aluminum beach chair, seat low on the sand and a striped cloth across seat and back. Role 6 is that cloth.
const beachChair = (x, z, turn) => {
  const tube = (path) => rod(path.map(([a, b, c]) => [a, b, c, 0.011]), 4, plain(METAL));
  const stripes = 5;
  const cloth = (from, to, sag) => Array.from({ length: stripes }, (_, k) => skin((u, v) => {
    const w = -0.24 + ((k + u) / stripes) * 0.48;
    const p = from.map((f, i) => f + (to[i] - f) * v);
    return [p[0], p[1] - sag * Math.sin(Math.PI * v) * (1 - (2 * ((k + u) / stripes) - 1) ** 2), w];
  }, 2, 3, [k % 2 ? 1 : 0.55, 1, 1, 6])).flat();
  const parts = [
    ...cloth([0.24, 0.27, 0], [-0.2, 0.2, 0], 0.06),
    ...cloth([-0.21, 0.22, 0], [-0.4, 0.8, 0], 0.03),
    ...[-0.25, 0.25].flatMap((w) => [
      ...tube([[0.3, 0, w], [0.24, 0.27, w], [-0.2, 0.2, w], [-0.41, 0.82, w]]),
      ...tube([[-0.3, 0, w], [-0.05, 0.24, w]]),
      ...tube([[0.22, 0.27, w], [0.2, 0.42, w], [-0.22, 0.45, w]]),
    ]),
    ...tube([[-0.41, 0.82, -0.25], [-0.41, 0.82, 0.25]]),
    ...tube([[0.3, 0.01, -0.25], [0.3, 0.01, 0.25]]),
  ];
  return turned(parts, Math.cos(turn), Math.sin(turn), x, z);
};

// The white or colored resin chair and table that kiosks rent out by the umbrella.
const resinChair = (x, z, turn, paint) => {
  const seat = 0.44;
  const parts = [
    ...skin((u, v) => [0.22 - 0.44 * v, seat + 0.012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), -0.23 + 0.46 * u], 3, 3, paint),
    ...skin((u, v) => [0.22 - 0.44 * v, seat - 0.03, -0.23 + 0.46 * u], 1, 1, paint),
    ...skin((u, v) => {
      const a = (u - 0.5) * 1.3;
      return [-0.2 - 0.06 * v - 0.11 * (1 - Math.cos(a)), seat + 0.02 + 0.44 * v, Math.sin(a) * 0.25];
    }, 5, 3, paint),
    ...[-1, 1].flatMap((s) => [
      ...rod([[-0.22, seat + 0.24, s * 0.25, 0.022], [0.2, seat + 0.2, s * 0.25, 0.022], [0.21, seat - 0.02, s * 0.24, 0.02]], 4, paint),
      ...rod([[0.2, seat - 0.02, s * 0.21, 0.026], [0.25, -0.03, s * 0.25, 0.018]], 4, paint),
      ...rod([[-0.19, seat - 0.02, s * 0.21, 0.026], [-0.26, -0.03, s * 0.25, 0.018]], 4, paint),
    ]),
  ];
  return turned(parts, Math.cos(turn), Math.sin(turn), x, z);
};
const table = () => [
  ...skin((u, v) => [-0.36 + 0.72 * u, 0.72, -0.36 + 0.72 * v], 2, 2, role(1)),
  ...[0, 1, 2, 3].flatMap((k) => {
    const [a, b] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
    return quad([0.36 * a - 0.36 * b, 0.72, 0.36 * b + 0.36 * a], [0.36 * a + 0.36 * b, 0.72, 0.36 * b - 0.36 * a], [0.37 * a + 0.37 * b, 0.67, 0.37 * b - 0.37 * a], [0.37 * a - 0.37 * b, 0.67, 0.37 * b + 0.37 * a], role(1));
  }),
  ...[[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].flatMap(([a, b]) => rod([[a, 0.7, b, 0.028], [a * 1.12, -0.04, b * 1.12, 0.02]], 5, role(1))),
  ...resinChair(0.05, -0.78, Math.PI / 2, role(1)),
  ...resinChair(-0.76, 0.06, 0, role(1)),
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
  ...beachChair(-0.02, 0, 0),
  ...head(1.03, -0.13),
  ...blob([-0.1, 0.64, 0], [0.12, 0.28, 0.185], role(1), 8, 5),
  ...blob([-0.02, 0.36, 0], [0.16, 0.11, 0.17], role(3), 8, 4),
  ...[-1, 1].flatMap((s) => [
    ...rod([[0, 0.37, s * 0.085, 0.085], [0.28, 0.42, s * 0.1, 0.07]], 6, role(3)),
    ...rod([[0.24, 0.42, s * 0.1, 0.058], [0.42, 0.41, s * 0.11, 0.052], [0.6, 0.05, s * 0.12, 0.035]], 6, role(2)),
    ...rod([[-0.1, 0.82, s * 0.19, 0.048], [-0.02, 0.56, s * 0.25, 0.036], [0.2, 0.5, s * 0.2, 0.028]], 5, role(2)),
  ]),
];

// Boats and umbrellas come in two makes: fine shows what is only seen from near.
export const thingMeshes = (fine = true) => {
  const person = standing();
  const all = { umbrella: umbrella(fine), table: table(), standing: person, sitting: sitting(), walking: person, bathing: person, ...Object.fromEntries(KINDS.slice(AFLOAT).map((name) => [name, FLEET[name](fine)])) };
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
  const over = (x, z) => (bins.get(Math.floor(z / 50) * 4096 + Math.floor(x / 50)) ?? []).filter((c) => Math.hypot(c.x - x, c.z - z) < c.clear);
  return KINDS.map((_, kind) => {
    const held = [];
    for (let i = 0; i < rows.length; i += 4) {
      if (rows[i + 2] >> 12 !== kind) continue;
      const [x, z] = [(rows[i] / 65535) * width, (rows[i + 1] / 65535) * depth];
      const covering = over(x, z);
      if (covering.some((c) => !(c.from > -Infinity))) continue;
      const place = [x, z, (rows[i + 2] % 4096) / 4096, (rows[i + 3] / 65536) * Math.PI * 2];
      if (covering.length) place.gone = Math.min(...covering.map((c) => c.from));
      held.push(place);
    }
    return inBlocks(held);
  });
};
