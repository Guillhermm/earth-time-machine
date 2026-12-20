import { inBlocks } from './palms.js';
import { limb } from './trees.js';

// Life on the beach: umbrellas, tables, people and boats. Everything looks along x.
// Ten numbers per corner: place, normal, color, and a role the shader reads. 0 keeps the color, 1 and 5 take the colors of the thing,
// 2 is skin, 3 shorts, 4 hair. A quarter or three quarters on top of a role swings with the steps.
export const KINDS = ['umbrella', 'table', 'standing', 'sitting', 'walking', 'bathing', 'motorboat', 'yacht', 'fishing'];
export const AFLOAT = 6;

const WHITE = [0.93, 0.93, 0.91];
const GLASS = [0.07, 0.09, 0.11];
const WOOD = [0.55, 0.42, 0.28];
const STEEL = [0.72, 0.73, 0.74];
const plain = (color) => [...color, 0];
const role = (n) => [1, 1, 1, n];

const minus = (a, b) => a.map((v, i) => v - b[i]);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const tri = (a, b, c, paint) => { const n = unit(cross(minus(b, a), minus(c, a))); return [a, b, c].flatMap((p) => [...p, ...n, ...paint]); };
const quad = (a, b, c, d, paint) => [...tri(a, b, c, paint), ...tri(a, c, d, paint)];

const rod = (path, sides, paint) => {
  const corners = limb(path, sides);
  return Array.from({ length: corners.length / 9 }, (_, i) => [...corners.slice(i * 9, i * 9 + 6), ...paint]).flat();
};

const blob = ([x, y, z], [rx, ry, rz], paint, around = 7, up = 5) => {
  const at = (i, j) => {
    const [u, v] = [(i / around) * Math.PI * 2, (j / up) * Math.PI];
    const n = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    return [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz, ...unit([n[0] / rx, n[1] / ry, n[2] / rz]), ...paint];
  };
  return Array.from({ length: around * up }, (_, k) => [k % around, Math.floor(k / around)])
    .flatMap(([i, j]) => [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)].flat());
};

const box = ([x0, y0, z0], [x1, y1, z1], paint, lean = 0) => {
  const p = (i, j, k) => [(i ? x1 : x0) + j * lean, j ? y1 : y0, k ? z1 : z0];
  return [
    quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), paint), quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), paint),
    quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), paint), quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), paint),
    quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), paint), quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), paint),
  ].flat();
};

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
const turned = (parts, c, s, x, z) => Array.from({ length: parts.length / 10 }, (_, i) => {
  const [px, py, pz, nx, ny, nz, ...rest] = parts.slice(i * 10, i * 10 + 10);
  return [px * c - pz * s + x, py, px * s + pz * c + z, nx * c - nz * s, ny, nx * s + nz * c, ...rest];
}).flat();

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

// The skin of a hull, from stern to bow. shape gives half the width, the height of the side and the depth of the keel, for t from 0 to 1.
const hull = (long, shape, side, stripe, deck) => {
  const n = 14;
  const at = (i) => {
    const t = i / n;
    const [w, y, k] = shape(t);
    const x = (t - 0.5) * long;
    return { keel: [x - 0.04 * long * t ** 4, k, 0], chine: (s) => [x, k * 0.35, s * w * 0.8], belt: (s) => [x, y * 0.72, s * w * 0.97], rim: (s) => [x, y, s * w], floor: [x, y - 0.06, 0] };
  };
  const skin = Array.from({ length: n }, (_, i) => [at(i), at(i + 1)]).flatMap(([a, b]) => [-1, 1].flatMap((s) => [
    quad(a.keel, b.keel, b.chine(s), a.chine(s), side),
    quad(a.chine(s), b.chine(s), b.belt(s), a.belt(s), side),
    quad(a.belt(s), b.belt(s), b.rim(s), a.rim(s), stripe),
    quad(a.rim(s), b.rim(s), b.floor, a.floor, deck),
  ].flat()));
  const a = at(0);
  return [...skin, ...quad(a.chine(-1), a.chine(1), a.rim(1), a.rim(-1), side), ...tri(a.keel, a.chine(1), a.chine(-1), side)];
};
const bow = (t, beam, from) => (beam / 2) * (t < from ? 0.9 + 0.1 * (t / from) : Math.max(0.02, 1 - ((t - from) / (1 - from)) ** 2.1));

const motorboat = () => [
  ...hull(6.4, (t) => [bow(t, 2.2, 0.45), 0.62 + 0.28 * t * t, -0.28 + 0.22 * t ** 3], plain(WHITE), role(1), plain([0.82, 0.80, 0.75])),
  ...box([0.0, 0.6, -0.62], [0.5, 0.98, 0.62], plain(WHITE), 0.1),
  ...quad([0.1, 1.0, -0.66], [0.1, 1.0, 0.66], [-0.22, 1.42, 0.56], [-0.22, 1.42, -0.56], plain(GLASS)),
  ...box([-1.2, 0.5, -0.6], [-0.75, 0.95, 0.6], plain([0.88, 0.86, 0.8])),
  ...box([-2.7, 0.5, -0.8], [-2.3, 0.92, 0.8], plain([0.88, 0.86, 0.8])),
  ...box([-3.48, 0.62, -0.15], [-3.12, 0.98, 0.15], plain([0.16, 0.17, 0.19])),
  ...box([-3.36, -0.1, -0.06], [-3.2, 0.62, 0.06], plain([0.35, 0.36, 0.38])),
  ...[[-1.7, -0.85], [-1.7, 0.85], [0.1, -0.8], [0.1, 0.8]].flatMap(([x, z]) => rod([[x, 0.6, z, 0.025], [x, 2.1, z, 0.025]], 4, plain(STEEL))),
  ...box([-1.9, 2.1, -0.95], [0.3, 2.16, 0.95], role(1)),
];

const yacht = () => [
  ...hull(14, (t) => [bow(t, 4.2, 0.4), 1.35 + 0.75 * t * t, -0.6 + 0.4 * t ** 3], plain(WHITE), plain(WHITE), plain([0.80, 0.74, 0.63])),
  ...box([-3.6, 1.3, -1.6], [2.3, 2.0, 1.6], plain(WHITE), -0.25),
  ...box([-3.8, 2.0, -1.58], [1.9, 2.75, 1.58], plain(GLASS), -0.7),
  ...box([-5.2, 2.75, -1.75], [1.0, 2.95, 1.75], plain(WHITE)),
  ...box([-1.2, 2.95, -1.3], [0.5, 3.55, 1.3], plain(WHITE), -0.4),
  ...box([-3.6, 2.95, -1.1], [-2.6, 3.4, 1.1], plain([0.85, 0.82, 0.76])),
  ...rod([[-2.2, 2.95, -1.2, 0.05], [-2.6, 4.6, -1.2, 0.05]], 4, plain(STEEL)),
  ...rod([[-2.2, 2.95, 1.2, 0.05], [-2.6, 4.6, 1.2, 0.05]], 4, plain(STEEL)),
  ...box([-4.0, 4.6, -1.5], [-0.6, 4.7, 1.5], plain(WHITE)),
  ...box([-7.9, 0.15, -1.7], [-6.9, 0.3, 1.7], plain(WOOD)),
];

const fishing = () => [
  ...hull(8.6, (t) => [bow(t, 2.7, 0.5) * (0.72 + 0.28 * Math.min(1, t * 4)), 0.85 + 1.0 * (t - 0.35) ** 2 * 2.2, -0.45], role(1), role(5), plain(WOOD)),
  ...box([-2.6, 0.8, -0.85], [-0.6, 2.3, 0.85], role(5)),
  ...box([-2.62, 1.55, -0.6], [-0.58, 2.05, 0.6], plain(GLASS)),
  ...box([-2.1, 1.55, -0.87], [-1.1, 2.05, 0.87], plain(GLASS)),
  ...box([-2.9, 2.3, -1.05], [-0.3, 2.38, 1.05], role(1)),
  ...rod([[0.6, 0.8, 0, 0.06], [0.6, 4.2, 0, 0.04]], 5, plain(WOOD)),
  ...rod([[0.6, 3.9, 0, 0.02], [4.1, 1.7, 0, 0.02]], 3, plain(STEEL)),
];

export const thingMeshes = () => {
  const person = standing();
  const all = { umbrella: umbrella(), table: table(), standing: person, sitting: sitting(), walking: person, bathing: person, motorboat: motorboat(), yacht: yacht(), fishing: fishing() };
  return Object.fromEntries(Object.entries(all).map(([name, points]) => [name, new Float32Array(points)]));
};

// Rows of beach.bin sorted by kind, then into squares. Each is x, z, a number of its own and where it looks.
export const readBeach = (rows, width, depth) => KINDS.map((_, kind) => {
  const held = [];
  for (let i = 0; i < rows.length; i += 4) if (rows[i + 2] >> 12 === kind) held.push([(rows[i] / 65535) * width, (rows[i + 1] / 65535) * depth, (rows[i + 2] % 4096) / 4096, (rows[i + 3] / 65536) * Math.PI * 2]);
  return inBlocks(held);
});
