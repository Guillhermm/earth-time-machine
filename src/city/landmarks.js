import { shareChunks } from './cull.js';
import { barrierAt, splash } from './beach-pieces.js';
import { DETAIL_ROLE, capping, doorIn, front, pierced as walled, tiles, windowIn } from './detail.js';
import { blob, box, ears, lathe, pierced, plain, quad, rod, skin, slab, tri, trim, turned } from './shapes.js';
import { SHRUB } from './grove.js';
import { bridge } from './bridges.js';
import { frayed, shrubbery, streetscape } from './street.js';

// Places built one by one after photos. Each model looks along x and stands on y = 0.
// floor is paving laid on the ground, body is what stands. In a model that lies along the ground every corner takes the height of its
// own spot. Roles: 0 keeps the color, 1 and 2 are stone mosaics whose pattern is drawn per pixel from the first two numbers of the color.
const BLUE = plain([0.07, 0.41, 0.72]);
const WHITE = plain([0.93, 0.93, 0.92]);
const DARK = plain([0.07, 0.07, 0.08]);
const TILE = plain([0.66, 0.37, 0.25]);
const STEEL = plain([0.62, 0.64, 0.66]);
const WOOD = plain([0.46, 0.31, 0.19]);
const CONCRETE = plain([0.70, 0.68, 0.63]);
const GRANITE = plain([0.64, 0.55, 0.49]);
const LAWN = plain([0.30, 0.42, 0.17]);

const { PI, cos, sin, abs, max, min } = Math;
const between = (path, y) => {
  const i = max(1, path.findIndex(([at]) => at >= y));
  const [a, b] = [path[i - 1], path[i]];
  const t = min(1, max(0, (y - a[0]) / (b[0] - a[0])));
  return a.map((v, k) => v + (b[k] - v) * t * t * (3 - 2 * t));
};
const arch = (z, y0, y1, half, n = 10) => [[z - half, y0], ...Array.from({ length: n + 1 }, (_, i) => [z - cos((i / n) * PI) * half, y1 - half + sin((i / n) * PI) * half]), [z + half, y0]];
const ring = (z, y, r, n = 18, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * PI * 2; return [z + cos(a) * r, y + sin(a) * r]; });
const cross = (x, y, z, size, paint) => [
  ...box([x - 0.07, y, z - 0.07], [x + 0.07, y + size, z + 0.07], paint),
  ...box([x - 0.07, y + size * 0.6, z - size * 0.32], [x + 0.07, y + size * 0.6 + 0.14, z + size * 0.32], paint),
  ...[[z - size * 0.32, y + size * 0.6 + 0.07], [z + size * 0.32, y + size * 0.6 + 0.07], [z, y + size]].flatMap(([w, v]) => blob([x, v, w], [0.1, 0.14, 0.14], paint, 6, 4)),
];
// A corner pillar whose foot spreads, as on the church.
const pillar = (z, half, top, out) => [
  ...slab([[z - half * 1.35, 0], [z - half * 1.3, 1.25], [z + half * 1.3, 1.25], [z + half * 1.35, 0]], -0.2, out + 0.16, BLUE),
  ...slab([[z - half * 1.15, 1.25], [z - half, top], [z + half, top], [z + half * 1.15, 1.25]], -0.2, out, BLUE),
  ...slab([[z - half * 1.2, top - 0.35], [z - half * 1.35, top], [z + half * 1.35, top], [z + half * 1.2, top - 0.35]], -0.2, out + 0.1, BLUE),
];
const gabled = ([x0, x1], [z0, z1], wall, top, over, roof) => {
  const mid = (z0 + z1) / 2;
  const drop = ((top - wall) / (mid - z0)) * over;
  return [
    ...quad([x0 - over, top, mid], [x1, top, mid], [x1, wall - drop, z0 - over], [x0 - over, wall - drop, z0 - over], roof),
    ...quad([x0 - over, top, mid], [x1, top, mid], [x1, wall - drop, z1 + over], [x0 - over, wall - drop, z1 + over], roof),
    ...tri([x0, wall, z0], [x0, wall, z1], [x0, top, mid], WHITE),
  ];
};

const BODY = 2.3;
const DOOR = [[1.75, 2.9], [1.2, 3.25], [0.5, 3.42], [0, 3.45], [-0.5, 3.42], [-1.2, 3.25], [-1.75, 2.9]];
const GABLE = [[3.55, 9.35], [3.35, 9.45], [3.1, 10.1], [2.75, 10.55], [2.6, 11.05], [1.9, 11.35], [1.45, 11.2], [1.4, 11.75], [0.7, 11.95]];
const church = () => {
  const [left, right, tower] = [6.4, -6.6, -4.2];
  const gable = [...GABLE, ...GABLE.toReversed().map(([s, y]) => [-s, y])].map(([s, y]) => [BODY + s, y]);
  const clock = (y, z) => [
    ...slab(ring(z, y, 0.56), 0, 0.1, DARK), ...slab(ring(z, y, 0.47), 0, 0.13, WHITE),
    ...Array.from({ length: 12 }, (_, i) => (i / 6) * PI).flatMap((a) => trim([[z + cos(a) * 0.32, y + sin(a) * 0.32], [z + cos(a) * 0.43, y + sin(a) * 0.43]], 0.035, 0, 0.15, DARK)),
    ...trim([[z, y], [z - 0.16, y + 0.2]], 0.03, 0, 0.16, DARK), ...trim([[z, y], [z + 0.05, y + 0.36]], 0.022, 0, 0.16, DARK),
  ];
  const opening = [
    ...slab(arch(0, 9.7, 12.95, 0.98), -0.1, 0.12, BLUE), ...slab(arch(0, 9.9, 12.78, 0.78), -0.1, 0.16, WHITE),
    ...slab([[-0.62, 9.95], [-0.62, 11.35], [0.62, 11.35], [0.62, 9.95]], 0, 0.19, plain([0.80, 0.78, 0.73])),
    ...Array.from({ length: 9 }, (_, i) => 10.05 + i * 0.14).flatMap((y) => box([0.18, y, -0.58], [0.21, y + 0.05, 0.58], plain([0.66, 0.64, 0.60]))),
    ...box([0.17, 9.95, -0.03], [0.23, 11.35, 0.03], BLUE),
    ...box([-0.1, 9.55, -1.15], [0.28, 9.72, 1.15], BLUE),
    ...turned(clock(12.0, 0), 1, 0, 0.12, 0),
  ];
  const ledge = (y, size, paint) => box([-4.8 - size, y, right - size], [size, y + 0.26, -1.8 + size], paint);
  return [
    ...box([-36, -2, -1.8], [0, 8.6, left], WHITE),
    ...gabled([-36, -0.2], [-1.8, left], 8.6, 10.9, 0.45, TILE),
    ...box([-4.8, -2, right], [0, 14, -1.8], WHITE),
    ...slab([[BODY - 4.1, 8.5], [BODY - 4.1, 9.35], ...gable.toReversed(), [BODY + 4.1, 9.35], [BODY + 4.1, 8.5]], -0.45, 0, WHITE),
    ...slab([[BODY - 4.1, 8.5], [BODY - 4.1, 9.35], ...gable.toReversed(), [BODY + 4.1, 9.35], [BODY + 4.1, 8.5]], 0, -0.45, WHITE),
    ...trim(gable, 0.15, -0.55, 0.16, BLUE),
    ...[-1, 1].flatMap((s) => [...trim(ring(BODY + s * 1.55, 11.02, 0.34, 14), 0.12, -0.5, 0.2, BLUE), ...slab(ring(BODY + s * 1.55, 11.02, 0.14, 8), -0.5, 0.18, WHITE), ...trim(ring(BODY + s * 3.12, 9.75, 0.22, 10), 0.09, -0.5, 0.2, BLUE)]),
    ...trim([[BODY - 1.6, 11.82], [BODY - 0.7, 12.08], [BODY, 12.12], [BODY + 0.7, 12.08], [BODY + 1.6, 11.82]], 0.12, -0.6, 0.3, BLUE),
    ...box([-0.05, 9.28, BODY - 3.5], [0.1, 9.4, BODY + 3.5], BLUE),
    ...cross(-0.2, 12.2, BODY, 1.45, WHITE),
    // Cornice over the whole front, in two blue ledges with a white strip between them.
    ...box([-0.3, 7.35, right - 0.1], [0.16, 7.6, left + 0.1], BLUE),
    ...box([-0.3, 8.05, right - 0.25], [0.35, 8.3, left + 0.25], BLUE),
    ...box([-0.3, 8.3, right - 0.5], [0.62, 8.58, left + 0.5], BLUE),
    ...[left - 0.45, -1.35, -2.25, right + 0.45].flatMap((z) => [...pillar(z, 0.42, 7.35, 0.2), ...box([-0.2, 7.6, z - 0.5], [0.3, 8.05, z + 0.5], BLUE)]),
    // Pinnacles where the gable ends.
    ...[left - 0.5, -1.45].flatMap((z) => [...box([-0.75, 8.58, z - 0.4], [0.2, 10.3, z + 0.4], BLUE), ...box([-0.85, 10.3, z - 0.52], [0.3, 10.5, z + 0.52], BLUE), ...lathe([-0.28, z], [[10.5, 0.16], [10.65, 0.16], [10.8, 0.3], [11, 0.26], [11.15, 0.1], [11.45, 0.02]], 8, BLUE)]),
    // Door with its curved hood and the medallion above it.
    ...slab([[BODY - 1.28, 0], [BODY - 1.28, 3.1], [BODY, 3.4], [BODY + 1.28, 3.1], [BODY + 1.28, 0]], 0, 0.16, BLUE),
    ...slab([[BODY - 0.95, 0.35], ...ring(BODY, 1.9, 1.25, 8, 0.385, 0.115), [BODY + 0.95, 0.35]], 0, 0.18, plain([0.10, 0.06, 0.05])),
    ...slab([[BODY - 0.93, 2.45], [BODY - 0.85, 2.82], [BODY, 3.12], [BODY + 0.85, 2.82], [BODY + 0.93, 2.45]], 0, 0.2, plain([0.26, 0.12, 0.08])),
    ...trim(DOOR.map(([s, y]) => [BODY + s, y + 0.12]), 0.14, 0, 0.42, BLUE),
    ...[-1.6, 1.6].flatMap((s) => lathe([0.24, BODY + s], [[3.2, 0.1], [3.4, 0.12], [3.65, 0.01]], 6, BLUE)),
    ...slab(ring(BODY, 4.2, 0.34), 0, 0.1, BLUE), ...slab(ring(BODY, 4.2, 0.25), 0, 0.14, plain([0.74, 0.82, 0.88])),
    ...[-2.4, 0, 2.4].flatMap((s) => {
      const z = BODY + s;
      return [
        ...slab([[z - 0.7, 4.85], [z - 0.7, 6.5], [z, 6.72], [z + 0.7, 6.5], [z + 0.7, 4.85]], 0, 0.12, BLUE),
        ...slab([[z - 0.48, 5.05], [z - 0.48, 6.2], [z, 6.36], [z + 0.48, 6.2], [z + 0.48, 5.05]], 0, 0.15, plain([0.13, 0.14, 0.17])),
        ...[-0.24, 0, 0.24].flatMap((d) => box([0.14, 5.05, z + d - 0.015], [0.18, 6.22, z + d + 0.015], WHITE)),
        ...[5.35, 5.65, 5.95].flatMap((y) => box([0.14, y, z - 0.48], [0.18, y + 0.03, z + 0.48], WHITE)),
        ...trim([[z - 0.86, 6.5], [z - 0.45, 6.74], [z, 6.82], [z + 0.45, 6.74], [z + 0.86, 6.5]], 0.1, 0, 0.26, BLUE),
        ...box([0, 4.72, z - 0.82], [0.24, 4.9, z + 0.82], BLUE),
      ];
    }),
    // The upper tower, the same on its four sides.
    ...[0, 1, 2, 3].flatMap((k) => turned([
      ...turned(opening, 1, 0, 2.4, 0),
      ...[-2.05, 2.05].flatMap((z) => [...box([2.3, 8.6, z - 0.36], [2.56, 13.6, z + 0.36], BLUE), ...box([2.3, 13.1, z - 0.46], [2.66, 13.45, z + 0.46], BLUE)]),
    ], cos((k * PI) / 2), sin((k * PI) / 2), -2.4, tower)),
    ...ledge(13.55, 0.22, BLUE), ...ledge(13.95, 0.45, BLUE), ...ledge(14.2, 0.78, BLUE),
    ...box([-4.3, 14.45, right + 0.5], [-0.5, 14.85, -2.3], WHITE),
    ...lathe([-2.4, tower], [[14.85, 1.55], [15.1, 1.35], [15.45, 1.0]], 8, BLUE), ...lathe([-2.4, tower], [[15.45, 1.22], [15.7, 1.22]], 8, WHITE),
    ...lathe([-2.4, tower], [[15.7, 1.1], [15.95, 1.75], [16.3, 1.95], [16.65, 1.8], [16.95, 1.25]], 12, BLUE), ...lathe([-2.4, tower], [[16.95, 1.2], [17.12, 1.14]], 12, WHITE),
    ...lathe([-2.4, tower], [[17.12, 1.1], [17.5, 0.72], [18.1, 0.46], [18.9, 0.28]], 12, BLUE),
    ...blob([-2.4, 19.08, tower], [0.24, 0.24, 0.24], WHITE), ...cross(-2.4, 19.25, tower, 0.95, WHITE),
    // Low wings on both sides, then the blue step and the rails.
    ...box([-36, -2, -11], [-3, 5.6, -1.8], WHITE), ...box([-36, 5.6, -11], [-3, 5.7, -6.6], CONCRETE), ...box([-3.1, 5.5, -11.1], [-2.85, 5.85, -6.6], BLUE),
    ...box([-38, -2, left], [-7, 4.6, 10.6], WHITE), ...quad([-38.3, 5.9, left], [-6.8, 5.9, left], [-6.8, 4.5, 11], [-38.3, 4.5, 11], TILE),
    ...[-8.8].flatMap((z) => [...turned(slab(arch(z, 2.9, 4.7, 0.6), 0, 0.08, DARK), 1, 0, -3, 0), ...box([-3, -0.2, z - 1.1], [-2.9, 2.2, z + 1.1], WOOD)]),
    ...box([-0.2, -1.5, right - 0.2], [0.75, 0.16, left + 0.2], BLUE), ...box([-0.2, -1.5, BODY - 2.6], [1.5, 0.32, BODY + 2.6], BLUE),
    ...[-3.3, 3.3].flatMap((s) => {
      const [a, b] = [BODY + s, BODY + s * 0.62];
      return [0.5, 0.95].flatMap((y) => rod([[1.6, y, a, 0.03], [1.6, y + 0.1, b, 0.03]], 5, WHITE)).concat([a, (a + b) / 2, b].flatMap((z) => rod([[1.6, -0.2, z, 0.03], [1.6, 1.02, z, 0.03]], 5, WHITE)));
    }),
  ];
};

// Half widths of the habit, across and front to back, from the hem to the collar.
const HABIT = [[0, 3.05, 2.45], [3.5, 2.85, 2.2], [9, 2.45, 1.85], [12.6, 2.12, 1.5], [13.1, 2.05, 1.45], [14.6, 2.5, 1.65], [16, 2.5, 1.45], [16.75, 1.6, 1.1], [17.3, 0.82, 0.82]];
const friar = (paint) => {
  const fold = (u, y) => {
    const a = u * PI * 2;
    return (1 - abs(sin(a * 7 + 0.9 * sin(a * 3) + y * 0.04))) ** 1.6;
  };
  const depth = (y) => (y < 13 ? 0.17 * (1 - y / 17) : 0.05);
  const habit = (u, v) => {
    const [y, wide, deep] = between(HABIT, v * 17.3);
    const r = 1 - depth(y) * fold(u, y);
    return [cos(u * PI * 2) * deep * r, y, sin(u * PI * 2) * wide * r];
  };
  const on = (angle, y, out) => { const [, wide, deep] = between(HABIT, y); return [cos(angle) * (deep + out), y, sin(angle) * (wide + out)]; };
  const beads = (angle, from, to, n, r) => Array.from({ length: n }, (_, i) => blob(on(angle + 0.12 * sin(i * 0.4), from + ((to - from) * i) / (n - 1), 0.08), [r, r, r], paint, 5, 4)).flat();
  const arm = (path) => rod(path, 12, paint);
  return [
    ...skin(habit, 140, 30, paint, (u, v) => 1 - (v < 0.75 ? 0.5 : 0.3) * fold(u, between(HABIT, v * 17.3)[0])),
    ...[-0.8, 0.9].flatMap((z) => blob([2.2, 0.15, z], [0.95, 0.4, 0.5], paint, 9, 6)),
    // Hood lying on the shoulders, rope at the waist, its end and the rosary.
    ...skin((u, v) => { const [a, b] = [u * PI * 2, v * PI * 2]; const r = 1.2 + 0.42 * cos(b); return [cos(a) * r - 0.12, 16.75 + 0.42 * sin(b) - 0.2 * cos(a), sin(a) * r * 1.15]; }, 28, 8, paint),
    ...skin((u, v) => { const [a, b] = [u * PI * 2, v * PI * 2]; return [cos(a) * (1.5 + 0.14 * cos(b)), 12.95 + 0.17 * sin(b), sin(a) * (2.12 + 0.14 * cos(b))]; }, 40, 6, paint),
    ...rod([[12.9, 0.16], [9.5, 0.13], [6, 0.13], [2.6, 0.13]].map(([y, r]) => [...on(0.95, y, 0.1), r]), 6, paint),
    ...[10.5, 7.5, 4.6, 2.6].flatMap((y) => blob(on(0.95, y, 0.12), [0.22, 0.28, 0.22], paint, 7, 5)),
    ...beads(-0.75, 12.6, 3.4, 34, 0.14),
    // Head: face, jaw, nose, brow, ears and the ring of hair around the shaved crown.
    ...rod([[-0.05, 16.8, 0, 0.72], [0.05, 17.8, 0, 0.68]], 12, paint),
    ...blob([0.1, 18.55, 0], [1.08, 1.42, 0.98], paint, 20, 14), ...blob([0.42, 17.85, 0], [0.68, 0.55, 0.66], paint, 12, 8),
    ...blob([1.16, 18.45, 0], [0.24, 0.36, 0.15], paint, 8, 6), ...blob([0.98, 18.86, 0], [0.2, 0.11, 0.66], paint, 10, 6),
    ...blob([1.04, 17.98, 0], [0.14, 0.09, 0.28], paint, 8, 5),
    ...[-1, 1].flatMap((s) => [...blob([0.02, 18.5, s * 1.0], [0.22, 0.36, 0.12], paint, 8, 6), ...blob([1.0, 18.62, s * 0.36], [0.1, 0.1, 0.17], paint, 7, 5)]),
    ...Array.from({ length: 30 }, (_, i) => 0.62 + (i / 29) * (2 * PI - 1.24)).flatMap((a, i) => [19.15, 18.75].flatMap((y, k) => blob([0.02 + cos(a) * (0.98 + k * 0.1), y + 0.12 * (i % 2), sin(a) * (0.9 + k * 0.08)], [0.24, 0.34, 0.24], paint, 6, 5))),
    ...Array.from({ length: 9 }, (_, i) => -0.6 + i * 0.15).flatMap((a) => blob([cos(a) * 0.92, 19.42, sin(a) * 0.86], [0.2, 0.18, 0.2], paint, 6, 5)),
    // The right arm holds lilies, the left one carries the Child.
    ...arm([[0, 16.1, 2.1, 0.75], [-0.1, 14.4, 3.0, 0.85], [0.3, 12.7, 3.2, 0.92], [1.3, 13.1, 2.8, 0.95], [1.9, 13.5, 2.5, 0.8]]),
    ...blob([1.75, 12.6, 2.75], [0.55, 1.1, 0.5], paint, 10, 7),
    ...blob([2.35, 13.75, 2.3], [0.42, 0.42, 0.36], paint, 9, 7),
    ...[[2.2, 17.4, 2.9], [2.7, 16.9, 2.4], [2.3, 16.6, 3.3], [2.7, 16.2, 2.8], [2.4, 17.1, 2.1]].flatMap(([x, y, z]) => [...rod([[2.3, 12.9, 2.35, 0.08], [x, y, z, 0.05]], 4, paint), ...lathe([x, z], [[y - 0.2, 0.04], [y + 0.15, 0.14], [y + 0.5, 0.34]], 6, paint)]),
    ...arm([[0, 16.1, -2.1, 0.75], [-0.1, 14.6, -2.95, 0.85], [0.2, 13.3, -3.2, 0.95], [1.3, 13.4, -2.9, 0.9], [2.1, 13.6, -2.3, 0.6]]),
    ...blob([0.9, 12.7, -3.0], [0.75, 1.3, 0.6], paint, 10, 7), ...blob([2.35, 13.75, -2.0], [0.35, 0.3, 0.45], paint, 8, 6),
    ...skin((u, v) => { const a = u * PI * 2; const r = (0.98 - 0.12 * v - 0.5 * v ** 5) * (1 - 0.08 * abs(sin(a * 5))); return [1.0 + cos(a) * r * 0.8, 14.2 + v * 2.95, -3.0 + sin(a) * r]; }, 40, 8, paint),
    ...rod([[1.0, 16.9, -3.0, 0.4], [1.02, 17.4, -3.02, 0.34]], 8, paint), ...blob([1.5, 14.55, -3.0], [1.15, 0.62, 1.0], paint, 14, 8),
    ...blob([1.05, 18.0, -3.05], [0.74, 0.86, 0.68], paint, 14, 10), ...blob([0.95, 18.26, -3.05], [0.8, 0.72, 0.76], paint, 10, 7), ...blob([1.79, 17.9, -3.05], [0.12, 0.16, 0.09], paint, 6, 5),
    ...[[-3.4, 1], [-2.6, 1.4]].flatMap(([z, x]) => [...arm([[1.1, 14.7, z, 0.5], [x + 1, 14.6, z, 0.42], [x + 1.05, 13.4, z + 0.1, 0.28], [x + 1.0, 12.9, z + 0.1, 0.22]]), ...blob([x + 1.25, 12.75, z + 0.1], [0.36, 0.16, 0.18], paint, 7, 5)]),
    ...arm([[1.0, 16.8, -3.5, 0.28], [1.2, 16.6, -4.2, 0.24], [1.4, 17.6, -4.55, 0.18]]), ...blob([1.42, 17.85, -4.6], [0.16, 0.26, 0.2], paint, 7, 5),
    ...arm([[1.1, 16.8, -2.5, 0.28], [1.6, 15.9, -2.3, 0.24], [2.0, 15.6, -2.8, 0.17]]),
  ];
};
const stretched = (parts, k, lift) => parts.map((v, i) => (i % 10 > 2 ? v : v * k + (i % 10 === 1 ? lift : 0)));

const lampPost = (x, z, tall) => [
  ...rod([[x, -0.5, z, 0.14], [x, tall, z, 0.08]], 6, STEEL), ...box([x - 0.05, tall, z - 1.1], [x + 0.05, tall + 0.1, z + 1.1], STEEL),
  ...[-0.8, 0.8].flatMap((d) => box([x + 0.02, tall + 0.1, z + d - 0.35], [x + 0.42, tall + 0.6, z + d + 0.35], DARK, -0.2)),
];
const fence = (path, rails, tall, paint) => path.slice(1).flatMap(([bx, bz], i) => {
  const [ax, az] = path[i];
  const n = max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2));
  const at = (k) => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n];
  return [
    ...Array.from({ length: n + 1 }, (_, k) => at(k)).flatMap(([x, z]) => box([x - 0.06, 0, z - 0.06], [x + 0.06, tall, z + 0.06], paint)),
    ...rod([[ax, tall, az, 0.07], [bx, tall, bz, 0.07]], 5, paint),
    ...Array.from({ length: rails }, (_, k) => (tall * (k + 1)) / (rails + 1)).flatMap((y) => rod([[ax, y, az, 0.015], [bx, y, bz, 0.015]], 3, STEEL)),
  ];
});
const disc = (x, z, r, y, paint, n = 28) => Array.from({ length: n }, (_, i) => [i, i + 1].map((k) => [x + cos((k / n) * PI * 2) * r, y, z + sin((k / n) * PI * 2) * r])).flatMap(([a, b]) => tri([x, y, z], b, a, paint));

const saint = (paint, k) => [
  ...box([-4.6 * k, -3, -4.6 * k], [4.6 * k, 4.8 * k, 4.6 * k], WHITE), ...box([-3.8 * k, 4.8 * k, -3.8 * k], [3.8 * k, 6.2 * k, 3.8 * k], WHITE),
  ...stretched(friar(paint), k, 6.2 * k),
];
const today = () => ({
  body: [
    ...saint(plain([0.80, 0.75, 0.66]), 1),
    ...box([4.6, -3, -9], [10, 0.5, 9], WOOD),
    ...turned(fence([[0, -9], [5.4, -9], [5.4, 9], [0, 9]], 4, 1.1, WOOD).map((v, i) => (i % 10 === 1 ? v + 0.5 : v)), 1, 0, 4.6, 0),
    ...[[9, -12], [9, 12], [-9, -11], [-9, 11]].flatMap(([x, z]) => lampPost(x, z, 11)),
  ],
});
// Bare ground in the middle of the clearing on the hilltop. The grass around it is painted on the ground itself.
const summit = () => ({ floor: disc(0, 0, 15, 0.1, plain([0.66, 0.60, 0.52])) });
// The first monument: a small saint on a tall square pillar over steps.
const first = () => ({ body: [
  ...[0, 1, 2].flatMap((i) => box([-1.5 + i * 0.35, i ? i * 0.22 : -2, -1.5 + i * 0.35], [1.5 - i * 0.35, (i + 1) * 0.22, 1.5 - i * 0.35], CONCRETE)),
  ...box([-0.4, 0.66, -0.4], [0.4, 2.3, 0.4], CONCRETE), ...box([-0.5, 2.3, -0.5], [0.5, 2.42, 0.5], CONCRETE), ...stretched(friar(CONCRETE), 0.08, 2.42),
] });

const ramp = () => ({ body: [
  ...box([-9, -0.2, -6], [1, 0.25, 6], plain([0.52, 0.60, 0.66])),
  ...quad([1, 0.25, -2], [15, -2.2, -2], [15, -2.2, 2], [1, 0.25, 2], plain([0.52, 0.60, 0.66])), ...quad([1, -0.15, -2], [15, -2.6, -2], [15, -2.6, 2], [1, -0.15, 2], WOOD),
  ...[-2, 2].flatMap((z) => quad([1, 0.25, z], [15, -2.2, z], [15, -2.6, z], [1, -0.15, z], WOOD)),
  ...[[-1, 4.5], [-1, -4.5], [7, 0], [13, 0]].flatMap(([x, z]) => box([x - 0.45, -26, z - 0.45], [x + 0.45, x > 1 ? -1.1 - (x - 7) * 0.18 : -0.2, z + 0.45], WOOD)),
] });

const mosaic = (wide, deep) => {
  const [n, m] = [wide, deep].map((v) => Math.ceil(v / 4));
  const p = (i, j) => [(i / n - 0.5) * wide, 0.1, (j / m - 0.5) * deep];
  const corner = ([x, y, z]) => [x, y, z, 0, 1, 0, x, z, 0, 1];
  return Array.from({ length: n * m }, (_, k) => [k % n, Math.floor(k / n)]).flatMap(([i, j]) => [p(i, j), p(i, j + 1), p(i + 1, j), p(i + 1, j), p(i, j + 1), p(i + 1, j + 1)].flatMap(corner));
};
const bench = (x, z, turn) => turned([...box([-0.24, 0.1, -0.9], [0.24, 0.5, 0.9], CONCRETE), ...box([-0.32, 0.5, -1], [0.32, 0.6, 1], CONCRETE)], cos(turn), sin(turn), x, z);
const lantern = (x, z) => [...rod([[x, 0, z, 0.07], [x, 3.6, z, 0.05]], 6, DARK), ...blob([x, 3.85, z], [0.26, 0.28, 0.26], plain([0.95, 0.94, 0.88]), 8, 6)];
// A lawn behind a low stone wall, rounded at the ends.
const bed = (x, z, wide, deep) => {
  const n = 20;
  const rim = (i, k, y) => { const a = (i / n) * PI * 2; const soft = (v) => Math.sign(v) * abs(v) ** 0.45; return [x + soft(cos(a)) * (wide / 2) * k, y, z + soft(sin(a)) * ((deep / 2) - (1 - k) * 0.5)]; };
  const inner = 1 - 0.5 / (wide / 2);
  return Array.from({ length: n }, (_, i) => [
    quad(rim(i, 1, -0.3), rim(i + 1, 1, -0.3), rim(i + 1, 1, 0.65), rim(i, 1, 0.65), GRANITE), quad(rim(i, 1, 0.65), rim(i + 1, 1, 0.65), rim(i + 1, inner, 0.65), rim(i, inner, 0.65), CONCRETE),
    tri(rim(i, inner, 0.62), rim(i + 1, inner, 0.62), [x, 0.75, z], LAWN),
  ].flat()).flat();
};

const SQUARES = {
  church: { wide: 54, deep: 32, beds: [[-17, -10, 15, 7], [8, -10.5, 20, 6], [-17, 10, 15, 7], [8, 10.5, 20, 6]], trees: [[-20, -10], [-14, -9], [3, -10], [12, -11], [-20, 10], [-13, 10], [2, 11], [13, 10]] },
  fountain: { wide: 76, deep: 27, beds: [[-26, -8, 18, 6], [26, -8, 18, 6], [-34, 8, 7, 6], [-20, 8, 9, 6], [26, 8, 18, 6]], trees: [[-31, -8], [-23, -8], [21, -8], [30, -8], [-34, 8], [-20, 8], [22, 8], [31, 8]] },
};
const square = ({ wide, deep, beds }) => ({
  floor: mosaic(wide, deep),
  body: [
    ...beds.flatMap(([x, z, w, d]) => [...bed(x, z, w, d), ...[-0.25, 0.25].flatMap((s) => bench(x + s * w, z - Math.sign(z) * (d / 2 + 0.7), PI / 2))]),
    ...[-0.42, -0.14, 0.14, 0.42].flatMap((s) => [-1, 1].flatMap((side) => lantern(s * wide, side * (deep / 2 - 1)))),
  ],
});

const POOL = plain([0.66, 0.78, 0.86]);
const BASIN = plain([0.13, 0.36, 0.58]);
const fountain = () => ({ body: [
  ...lathe([0, 0], [[-1, 7.2], [0.62, 7.2], [0.62, 6.8], [0.3, 6.8]], 32, CONCRETE), ...disc(0, 0, 6.8, 0.3, POOL),
  // A five-pointed star carries the bowl.
  ...Array.from({ length: 10 }, (_, i) => [i, i + 1].map((k) => { const r = k % 2 ? 1.5 : 3.6; return [cos((k / 10) * PI * 2) * r, sin((k / 10) * PI * 2) * r]; })).flatMap(([[a, b], [c, d]]) => [...quad([a, 0.3, b], [c, 0.3, d], [c, 0.75, d], [a, 0.75, b], POOL), ...tri([0, 0.95, 0], [a, 0.75, b], [c, 0.75, d], BASIN)]),
  ...lathe([0, 0], [[0.8, 1.5], [1.15, 1.5]], 20, BASIN), ...lathe([0, 0], [[1.15, 1.25], [1.55, 1.25]], 20, plain([0.62, 0.50, 0.24])),
  ...lathe([0, 0], [[1.55, 1.45], [2.5, 2.2], [2.62, 2.2], [2.62, 2.0], [2.4, 1.9]], 28, BASIN), ...disc(0, 0, 1.95, 2.42, POOL),
  ...rod([[0, 2.4, 0, 0.09], [0, 3.6, 0, 0.07]], 6, CONCRETE),
] });

// The first public tap, a white pillar under a blue spire.
const tap = () => {
  const side = [
    ...slab([[-0.42, 1.95], ...ring(0, 1.95, 0.42, 10, 0.5, 0), [0.42, 1.95]], 0.3, 0.44, BLUE), ...slab(ring(0, 1.98, 0.27, 12), 0.3, 0.47, WHITE), ...slab(ring(0, 1.98, 0.12, 8), 0.3, 0.5, plain([0.75, 0.6, 0.25])),
    ...slab([[-0.22, 0.75], [-0.22, 1.62], [0.22, 1.62], [0.22, 0.75]], 0.3, 0.41, BLUE), ...slab([[-0.17, 0.8], [-0.17, 1.57], [0.17, 1.57], [0.17, 0.8]], 0.3, 0.42, WHITE),
  ];
  return { body: [
    ...box([-0.62, -0.6, -0.62], [0.62, 0.45, 0.62], BLUE), ...box([-0.4, 0.45, -0.4], [0.4, 2.0, 0.4], WHITE),
    ...[0, 1, 2, 3].flatMap((k) => turned(side, cos((k * PI) / 2), sin((k * PI) / 2), 0, 0)),
    ...box([0.4, -0.6, -0.36], [1.1, 0.45, 0.36], BLUE), ...box([0.45, 0.45, -0.28], [1.0, 0.72, 0.28], plain([0.45, 0.68, 0.85])), ...box([0.42, 0.72, -0.34], [1.05, 0.82, 0.34], BLUE),
    ...lathe([0, 0], [[2.05, 0.56], [2.35, 0.46], [3.3, 0.06]], 4, BLUE), ...blob([0, 3.42, 0], [0.16, 0.16, 0.16], WHITE),
  ] };
};

const sundial = () => ({ body: [
  ...[[1.75, 0.18], [1.45, 0.38], [1.15, 0.58], [0.9, 0.76]].flatMap(([r, y]) => box([-r * 0.85, y === 0.18 ? -0.6 : y - 0.2, -r], [r * 0.85, y, r], GRANITE)),
  ...box([-0.5, 0.76, -0.68], [0.5, 1.2, 0.68], CONCRETE), ...box([0.5, 0.82, -0.62], [0.52, 1.15, 0.62], plain([0.80, 0.52, 0.45])),
  ...slab([[-0.36, 1.2], [-0.3, 2.95], [0.3, 2.95], [0.4, 1.2]], -0.34, 0.34, CONCRETE), ...slab([[-0.36, 1.2], [-0.3, 2.95], [0.3, 2.95], [0.4, 1.2]], 0.34, -0.34, CONCRETE),
  ...box([0.34, 1.45, -0.24], [0.36, 2.75, 0.24], plain([0.86, 0.72, 0.64])), ...box([-0.4, 2.95, -0.36], [0.4, 3.02, 0.36], GRANITE),
  ...slab([[-0.27, 3.02], [-0.27, 3.38], [0.29, 3.5], [0.29, 3.02]], -0.08, 0.08, WHITE), ...slab([[-0.27, 3.02], [-0.27, 3.38], [0.29, 3.5], [0.29, 3.02]], 0.08, -0.08, WHITE),
] });

const bandstand = () => {
  const at = (i, r) => [cos(((i + 0.5) / 8) * PI * 2) * r, sin(((i + 0.5) / 8) * PI * 2) * r];
  return { body: [
    ...lathe([0, 0], [[-0.6, 3.3], [0.8, 3.3], [0.8, 0.01]], 8, WHITE), ...lathe([0, 0], [[0.72, 3.4], [0.86, 3.4], [0.86, 3.2]], 8, BLUE),
    ...Array.from({ length: 8 }, (_, i) => at(i, 3.05)).flatMap(([x, z]) => rod([[x, 0.8, z, 0.09], [x, 3.5, z, 0.08]], 6, WHITE)),
    ...fence(Array.from({ length: 8 }, (_, i) => at(i, 3.05)), 2, 0.9, BLUE).map((v, i) => (i % 10 === 1 ? v + 0.8 : v)),
    ...lathe([0, 0], [[3.5, 3.2], [3.75, 3.6], [3.8, 3.5], [4.7, 1.6], [5.4, 0.15]], 8, BLUE), ...blob([0, 5.5, 0], [0.16, 0.2, 0.16], WHITE),
  ] };
};

const legs = (path) => path.slice(1).map(([bx, bz], i) => { const [ax, az] = path[i]; const l = Math.hypot(bx - ax, bz - az); return { ax, az, l, c: (bx - ax) / l, s: (bz - az) / l }; });
// Where the planters of the pedestrian street stand, leg by leg.
const potsOf = (path) => legs(path).map(({ ax, az, l, c, s }) => Array.from({ length: Math.max(0, Math.ceil((l - 14) / 16)) }, (_, i) => {
  const d = 12 + i * 16;
  return [ax + c * d + s * 0.9, az + s * d - c * 0.9];
}));
// The pedestrian street. path: places in meters around its middle.
const promenade = (path) => {
  const half = 4.6;
  const way = legs(path);
  const pots = potsOf(path);
  let along = 0;
  const [floor, body] = [[], []];
  way.forEach(({ ax, az, l, c, s }, k) => {
    const n = Math.ceil(l / 5);
    const corner = (i, side) => { const d = (i / n) * l; return [ax + c * d - s * side * half, 0.1, az + s * d + c * side * half, 0, 1, 0, along + d, side * half, 0, 2]; };
    for (let i = 0; i < n; i++) floor.push(...[[i, -1], [i, 1], [i + 1, -1], [i + 1, -1], [i, 1], [i + 1, 1]].flatMap(([a, b]) => corner(a, b)));
    for (let d = 8; d < l - 6; d += 16) {
      const spot = (forward, side) => [ax + c * forward - s * side, az + s * forward + c * side];
      const [bx, bz] = spot(d, 0.9);
      body.push(...turned([...box([-0.3, 0.42, -0.9], [0.3, 0.5, 0.9], WOOD), ...box([-0.3, 0, -0.8], [0.3, 0.42, -0.65], DARK), ...box([-0.3, 0, 0.65], [0.3, 0.42, 0.8], DARK), ...box([-0.36, 0.5, -0.9], [-0.28, 0.95, 0.9], WOOD)], c, s, bx, bz));
      const [lx, lz] = spot(d + 8, (d + k) % 32 < 16 ? -1.6 : 1.6);
      body.push(...lantern(lx, lz));
      const [px, pz] = pots[k][(d - 8) / 16];
      body.push(...lathe([px, pz], [[0, 0.55], [0.55, 0.7], [0.55, 0.6]], 10, CONCRETE));
    }
    along += l;
  });
  return { floor, body };
};

// Along a way of the seafront: each corner of the path with the distance to it and the direction across, averaged at the bends
// so that strips laid on both sides meet without cracks. A third number in a corner is kept, as the median keeps its width there.
const stations = (path) => {
  let far = 0;
  return path.map(([x, z, ...rest], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) far += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
    return { x, z, far, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l, c: (b[0] - a[0]) / l, s: (b[1] - a[1]) / l, rest };
  });
};
const open = (gaps, d) => !gaps.some(([a, b]) => d > a && d < b);
// A strip lying on the ground from a to b across the way, at height y. paint gives the color of a corner from its distance along
// and across; width, given a corner of the path and the side, scales a and b. Pieces are short so the ground under them is followed, and those inside a gap, where a street crosses, are left out.
const strip = (path, a, b, paint, { gaps = [], y = 0.1, width } = {}) => stations(path).flatMap((q, i, all) => {
  if (!i) return [];
  const p = all[i - 1];
  const n = Math.max(1, Math.ceil((q.far - p.far) / 3));
  return Array.from({ length: n }, (_, k) => [k / n, (k + 1) / n]).filter(([t0, t1]) => open(gaps, p.far + ((t0 + t1) / 2) * (q.far - p.far))).flatMap((ts) => {
    const corner = (t, side) => {
      const lerp = (u, v) => u + (v - u) * t;
      const across = width ? lerp(width(p, side), width(q, side)) * side : side;
      const [x, z, far] = [lerp(p.x, q.x) + lerp(p.nx, q.nx) * across, lerp(p.z, q.z) + lerp(p.nz, q.nz) * across, lerp(p.far, q.far)];
      return [x, y, z, 0, 1, 0, ...paint(far, across)];
    };
    const [t0, t1] = ts;
    return [[t0, a], [t0, b], [t1, a], [t1, a], [t0, b], [t1, b]].flatMap(([t, side]) => corner(t, side));
  });
});
// Places every step along a way, outside the gaps, with the direction of the way there.
const every = (path, step, from, gaps = []) => {
  const all = stations(path);
  const spots = [];
  for (let d = from; d < all.at(-1).far; d += step) {
    const i = Math.max(1, all.findIndex((q) => q.far >= d));
    const [p, q] = [all[i - 1], all[i]];
    const t = (d - p.far) / (q.far - p.far || 1);
    if (open(gaps, d)) spots.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, nx: p.nx, nz: p.nz, c: p.c, s: p.s, wide: p.rest[0] + ((q.rest[0] ?? 0) - (p.rest[0] ?? 0)) * t, far: d });
  }
  return spots;
};

// The lamp posts of the seafront: a pale pole under two red wings spread like a gull's, crossing the way.
const RED = plain([0.72, 0.09, 0.10]);
const POLE = plain([0.78, 0.78, 0.76]);
const wing = (side) => [[0, 0], [1.1, 0.62], [2.3, 1.2]].slice(1).flatMap(([z, y], i, all) => {
  const [w, v] = i ? all[i - 1] : [0, 0];
  const [thin0, thin1] = [0.26 - w * 0.08, 0.26 - z * 0.08];
  return slab([[w * side, 9.0 + v], [z * side, 9.0 + y], [z * side, 9.0 + y + thin1], [w * side, 9.0 + v + thin0]], -0.05, 0.05, RED);
});
const gull = ({ x, z, c, s }) => turned([...rod([[0, 0, 0, 0.13], [0, 9.15, 0, 0.08]], 8, POLE), ...wing(1), ...wing(-1), ...box([-0.12, 8.75, -0.18], [0.12, 8.95, 0.18], DARK)], c, s, x, z);

const STONE = [[0.88, 0.86, 0.80], [0.10, 0.10, 0.11]];
const BIKE = [0.33, 0.32, 0.33, 0];
// The walk along the beach, in stones laid in waves, white and black, or pale and grayish brown where tone is 1. bike adds the
// cycle path on the side the sign of it says.
const waves = ({ path, half, bike = 0, gaps = [], lamps, tone = 0 }) => ({
  floor: [
    ...strip(path, -half, half, (far, across) => [far, across, tone, 4], { gaps }),
    ...(bike ? strip(path, Math.sign(bike) * half, Math.sign(bike) * (half + Math.abs(bike)), () => BIKE, { gaps }) : []),
  ],
  body: lamps ? every(path, 30, 12, gaps).flatMap(({ x, z, nx, nz, c, s }) => gull({ x: x - Math.sign(bike) * nx * half * 0.4, z: z - Math.sign(bike) * nz * half * 0.4, c, s })) : [],
});

// The middle of the avenue: a lawn with palms and lamp posts between two rows of parking. Each corner of path gives the half
// width there; where it is narrow only the lawn is left.
const LAWN_HALF = 1.1;
const median = ({ path, gaps = [] }) => {
  const lawn = (q) => Math.min(LAWN_HALF, q.rest[0]);
  const grass = () => [...LAWN.slice(0, 3), 0];
  return {
    floor: [
      ...strip(path, -1, 1, grass, { gaps, y: 0.25, width: lawn }),
      ...[-1, 1].flatMap((side) => strip(path, side * 0.0001, side, (far, across) => [far, across, 0, 5], { gaps, width: (q) => q.rest[0] })),
    ],
    body: [
      ...[-1, 1].flatMap((side) => strip(path, side, side * 1.08, () => [...CONCRETE.slice(0, 3), 0], { gaps, y: 0.25, width: lawn })),
      ...every(path, 30, 15, gaps).flatMap(gull),
    ],
  };
};

// The middle of the Avenida Miramar in Porto Novo, after a drone video: a lawn with an open concrete channel down its middle, a row
// of royal palms and the gull lamp posts on the side of the sea. Each corner of path gives the half width there; side is the sign
// of across toward the sea.
const CHANNEL = 1.3;
const CANAL_WATER = plain([0.17, 0.21, 0.19]);
const canalSpots = ({ path, gaps = [], side }, step, from) => every(path, step, from, gaps.map(([a, b]) => [a - 3, b + 3]))
  .filter(({ wide }) => wide > CHANNEL + 1.4).map((p) => ({ ...p, x: p.x + p.nx * side * (CHANNEL + p.wide) / 2, z: p.z + p.nz * side * (CHANNEL + p.wide) / 2 }));
const canalMedian = (one) => {
  const { path, gaps = [] } = one;
  const channel = (q) => Math.min(CHANNEL, q.rest[0] * 0.4);
  return {
    floor: [
      // The lawn on each side of the channel, from its wall out to the road.
      ...[-1, 1].flatMap((k) => strip(path, k, k * 0.5, () => GRASS, { gaps, y: 0.25, width: (q, side) => (side === k ? q.rest[0] : 2 * channel(q)) })),
      ...strip(path, -1, 1, () => [...CANAL_WATER.slice(0, 3), 0], { gaps, y: 0.3, width: channel }),
    ],
    body: [
      ...every(path, 3, 1.5, gaps).flatMap(({ x, z, nx, nz, c, s, wide }) => [-1, 1].flatMap((k) => {
        const off = k * (Math.min(CHANNEL, wide * 0.4) + 0.1);
        return turned(box([-1.55, 0, -0.1], [1.55, 0.6, 0.1], CONCRETE), c, s, x + nx * off, z + nz * off);
      })),
      ...canalSpots(one, 30, 12).flatMap(gull),
    ],
  };
};

// A lawn the city keeps between the avenue and the beach. Each corner of path gives the half width there.
// It is laid in bands across, so that the ground's own bulges between the edges stay under it.
// Role 8; the ledge already takes 6 to 6.98.
const GRASS = [0, 0, 0, 8];
const lawn = ({ path, gaps = [] }) => ({ floor: Array.from({ length: 12 }, (_, k) => strip(path, -1 + k / 6, -1 + (k + 1) / 6, () => GRASS, { gaps, y: 0.12, width: (q) => q.rest[0] })).flat(), body: [] });

// The square of Martim de Sá: the walk widens toward the sand into a paved square with round lawns behind blue curbs, a tiled
// kiosk, and the sculpture of a sail. path is the walk where it widens, side the sign of across toward the sea, and start how far
// along the walk the path begins, so its waves run on unbroken. Places are meters along the path and across from its middle.
const PLAZA = {
  deep: 20,
  beds: [[20, 11, 4.2, 'palm'], [38, 17.5, 3.4, 'tree'], [56, 12, 4.2, 'sail'], [73, 18, 3.4, 'tree'], [90, 11, 4.0, 'palm']],
  kiosk: [33, 9.5],
  trees: [[14, 19], [64, 21], [98, 19]],
};
const TEAL = plain([0.12, 0.50, 0.56]);
const KIOSK = plain([0.36, 0.60, 0.56]);
const SAIL = plain([0.94, 0.93, 0.89]);
const plazaWidth = (far, long) => PLAZA.deep * Math.sin(PI * min(1, max(0, far / long))) ** 0.4;
const onPlaza = ({ path, side }) => {
  const long = stations(path).at(-1).far;
  const at = (far, across) => { const [p] = every(path, Infinity, min(far, long - 0.01)); return { x: p.x + p.nx * across * side, z: p.z + p.nz * across * side, c: p.c, s: p.s }; };
  return { long, at };
};
const plazaPlaces = (one) => {
  const { at } = onPlaza(one);
  const bed = ([far, across, r, kind]) => ({ ...at(far, across), r, kind });
  return { beds: PLAZA.beds.map(bed), kiosk: at(...PLAZA.kiosk), trees: PLAZA.trees.map(([f, a]) => at(f, a)) };
};
// A sail of the kind fishermen's rafts carry, white with blue and yellow bands at its foot, beside a bent blue mast.
const sail = () => {
  const [foot, top, wide] = [0.35, 4.6, 2.5];
  const edge = (y) => wide * (1 - (y - foot) / (top - foot));
  const band = (y0, y1, paint) => [-0.03, 0.03].flatMap((z) => quad([0.15, y0, z], [0.15 + edge(y0), y0, z], [0.15 + edge(y1), y1, z], [0.15, y1, z], paint));
  return [
    ...[-0.02, 0.02].flatMap((z) => tri([0.15, foot, z], [0.15 + wide, foot, z], [0.15, top, z], SAIL)),
    ...band(foot, foot + 0.3, TEAL), ...band(foot + 0.3, foot + 0.42, YELLOW), ...band(foot + 0.42, foot + 0.62, TEAL),
    ...rod([[0, 0, 0, 0.13], [0.12, 1.6, 0, 0.12], [0.18, 3.4, 0, 0.11], [0.05, 5.0, 0, 0.09]], 8, TEAL),
  ];
};
const martimPlaza = (one) => {
  const { path, side, half, start } = one;
  const { long } = onPlaza(one);
  const paint = (far, across) => [far + start, across, 1, 4];
  const { beds, kiosk } = plazaPlaces(one);
  return {
    floor: [
      ...strip(path, -side, 0, paint, { width: () => half }),
      // In bands across, so that the ground's own bulges between the corners stay under it.
      ...Array.from({ length: 6 }, (_, k) => strip(path, (side * k) / 6, (side * (k + 1)) / 6, paint, { width: (q) => half + plazaWidth(q.far, long) })).flat(),
    ],
    body: [
      ...beds.flatMap(({ x, z, r }) => [...lathe([x, z], [[-0.3, r], [0.42, r], [0.42, r - 0.32], [0.3, r - 0.32]], 28, TEAL), ...disc(x, z, r - 0.3, 0.36, LAWN)]),
      ...beds.filter(({ kind }) => kind === 'sail').flatMap(({ x, z, c, s }) => turned(sail(), c, s, x - c * 0.8, z - s * 0.8)),
      ...turned([...box([-3.1, 0, -3.1], [3.1, 2.7, 3.1], KIOSK), ...box([-3.15, 0.9, -3.15], [3.15, 2.0, 3.15], plain([0.22, 0.34, 0.32])), ...hipped(3.9, 2.7, 4.7, TILE)], kiosk.c, kiosk.s, kiosk.x, kiosk.z),
      ...every(path, 30, (((12 - start) % 30) + 30) % 30).flatMap(gull),
    ],
  };
};

// The items of one kind listed by the streets, with their places over the city.
// A dated item is born with its street: before that year there is nothing of it, not even as illustration.
const listed = (placed, kind) => placed.flatMap(({ x, z, from, items }) => (items ?? []).filter((item) => item.kind === kind)
  .flatMap((item) => item.path.map(([a, b, ...rest]) => Object.assign([x + a, z + b, ...rest], item.dated && { born: from }))));
// How far from its middle a landmark reaches, along its path or the items listed in it.
export const reachOf = ({ path = [], items = [] }) => Math.max(0, ...[path, ...items.map((item) => item.path)].flat().map(([a, b]) => Math.hypot(a, b)));
// Too far to draw: past the limit of its kind, or past its own near, both counted from its edge.
export const tooFar = ({ x, z, reach, near = Infinity }, eye, clearance, limit) => Math.hypot(x - eye[0], z - eye[2], clearance) - reach > Math.min(near, limit);
// Past this distance in meters a street is drawn with its lighter shapes. Those that hold things large on the screen, as
// the gate, the huts and the boats, keep the close ones farther. The slack on each side keeps a viewer who stands at the
// limit from flipping between the two, and the change takes this many seconds, after which only one shape is drawn.
export const LIGHT_BEYOND = 25;
export const LIGHT_BEYOND_LARGE = 40;
export const LIGHT_SLACK = 3;
export const LIGHT_FADE = 0.3;
const LARGE = new Set(['hut', 'boat', 'tractor']);
export const beyondOf = ({ items = [] }) => (items.some(({ kind }) => LARGE.has(kind)) ? LIGHT_BEYOND_LARGE : LIGHT_BEYOND);
// How far a street's pieces stand from the points of its paths.
const AROUND = 8;
export const boxOf = ({ x, z, items = [] }) => {
  // A landmark of one piece stands at its own place.
  const points = items.length ? items.flatMap((item) => item.path) : [[0, 0]];
  return [0, 1].flatMap((k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]).map((v, i) => v + (i < 2 ? x : z));
};
// Which of its shapes a street wears from the eye, given the one it wore.
export const lodOf = ([west, east, north, south], [x, , z], clearance, was, beyond = LIGHT_BEYOND) => {
  const near = Math.hypot(Math.max(west - AROUND - x, 0, x - east - AROUND), Math.max(north - AROUND - z, 0, z - south - AROUND), Math.max(clearance - AROUND, 0));
  const slack = was === 'body' ? LIGHT_SLACK : was === 'far' ? -LIGHT_SLACK : 0;
  return near > beyond + slack ? 'far' : 'body';
};
// Keeps the shape each street wears, and how far the change to it has gone. A street not asked about for a moment was out
// of sight, so it takes its shape at once.
export const lodKeeper = () => {
  const worn = new WeakMap();
  return (one, eye, clearance, now) => {
    const last = worn.get(one);
    const seen = last && now - last.seen < 0.25 ? last : undefined;
    const shape = lodOf(one.box, eye, clearance, seen?.shape, beyondOf(one.place));
    const since = !seen ? -Infinity : shape === seen.shape ? seen.since : now;
    worn.set(one, { shape, since, seen: now });
    return { shape, kept: Math.min(1, (now - since) / LIGHT_FADE) };
  };
};
// The floors of two entries often lie in one plane, where the one drawn last would win, and that changes with the eye and
// with what discards. Each entry's floor is instead drawn this much nearer, in shares of the floor's own nudge: a later
// entry lies over an earlier one. The bridges come after the modeled entries, and the last of some two hundred is drawn
// about 2 cm nearer seen from twelve meters.
export const floorRank = (index) => index / 1000;
// What a mesh casts its shadow from: a lighter shape covers about as much at a fraction of the triangles.
export const shadowOf = (one, part) => (part === 'body' ? one.caster || one.far || one.body : one[part]);
// The close pieces are drawn after the rest, those without leaf cards first and each lot from the nearest, so that what is
// hidden is not shaded.
export const drawOrder = (list, [x, , z]) => {
  const away = ({ box: [west, east, north, south] }) => Math.hypot(Math.max(west - x, 0, x - east), Math.max(north - z, 0, z - south));
  return [...list.filter((one) => !one.box), ...list.filter((one) => one.box).sort((a, b) => a.leafy - b.leafy || away(a) - away(b))];
};
// Past this distance from its edge, in metres, a street that stands where blocks of the estimate were hands them back, so
// that a street adds nothing seen from afar. It goes at `far` and returns at `near`, so as not to flicker between them.
export const SWAP = { near: 550, far: 600 };
export const swapped = ({ model, items = [] }) => model === 'street' && items.some(({ kind }) => kind === 'shed' || kind === 'villaShell' || kind === 'villa' || kind === 'yard');
// Which of those streets are modeled from where the eye is. The one answer serves both for drawing a street and for hiding
// its blocks, so the two cannot disagree.
export const streetSwap = (placed, ready = () => true) => {
  const streets = placed.filter(swapped).map((one) => ({ one, reach: reachOf(one) }));
  let shown = new Set();
  return (eye, clearance) => {
    const next = new Set(streets.filter(({ one, reach }) => ready(one) && !tooFar({ ...one, reach }, eye, clearance, shown.has(one) ? SWAP.far : SWAP.near)).map(({ one }) => one));
    const changed = next.size !== shown.size || [...next].some((one) => !shown.has(one));
    shown = next;
    return { shown, changed };
  };
};
// The blocks each swapped street takes the place of, each with the year it goes, in sixteenths of a year. Found once, in one
// pass, since the table has tens of thousands of buildings: the box around a street's yards rules out nearly all of them.
export const streetBlocks = (table, { width, depth }, placed) => {
  const streets = placed.filter(swapped).map((one) => {
    const yards = yardsOf([one]);
    const span = (k) => [Math.min(...yards.map((y) => y[k] - y.r)), Math.max(...yards.map((y) => y[k] + y.r))];
    return { one, yards, across: span('x'), along: span('z'), blocks: [] };
  });
  for (let i = 0; i < table.length / 8; i++) {
    const [x, z] = [(table[i * 8] / 65535) * width, (table[i * 8 + 1] / 65535) * depth];
    streets.forEach(({ yards, across, along, blocks }) => {
      if (x < across[0] || x > across[1] || z < along[0] || z > along[1]) return;
      const years = yards.filter((y) => Math.hypot(x - y.x, z - y.z) < y.r).map((y) => y.from);
      if (years.length) blocks.push([i, Math.round(Math.min(...years) * 16)]);
    });
  }
  return new Map(streets.map(({ one, blocks }) => [one, blocks]));
};
// The years of going as the streets shown change. Only the blocks of those that came or left are written, and the span of
// the table that holds them is returned, to be sent again; nothing when none has to be.
export const goneTable = (count, listed) => {
  const years = new Uint16Array(count);
  let before = new Set();
  return (shown) => {
    const touched = new Set([...listed.keys()].filter((one) => shown.has(one) !== before.has(one)).flatMap((one) => listed.get(one).map(([i]) => i)));
    before = shown;
    if (!touched.size) return null;
    touched.forEach((i) => { years[i] = 0; });
    shown.forEach((one) => listed.get(one)?.forEach(([i, year]) => { if (touched.has(i) && (!years[i] || year < years[i])) years[i] = year; }));
    const first = [...touched].reduce((a, b) => Math.min(a, b));
    return { years, first, length: [...touched].reduce((a, b) => Math.max(a, b)) - first + 1 };
  };
};
// Where buildings of the estimate give way to the models of a street, as x, z and radius, from the year the street is shown.
export const yardsOf = (placed) => placed.flatMap((one) => listed([one], 'yard').map(([x, z, r]) => ({ x, z, r, from: one.from })));
// Every shrub of the city, as a place for the trees' meshes: where, its height and height above the ground, and its code.
export const shrubsOf = (placed) => placed.flatMap(({ model, x, z, turn = 0, from, path, items }) => {
  const garden = model.endsWith('Square') && SQUARES[model.replace('Square', '')];
  const at = items ? shrubbery(items).map(([a, b, ...rest]) => [x + a, z + b, ...rest])
    : model === 'promenade' ? potsOf(path).flat().map(([a, b]) => [x + a, z + b, 1, 0.5])
      // A clump every few meters along each bed of the squares.
      : garden ? garden.beds.flatMap(([bx, bz, w, d]) => Array.from({ length: Math.floor(w / 1.3) }, (_, i) => {
        const [a, b] = [bx - w / 2 + 1.2 + i * 1.25, bz + Math.sin(i * 2.4 + bz) * d * 0.22];
        return [x + a * cos(turn) - b * sin(turn), z + a * sin(turn) + b * cos(turn), 0.75 + 0.8 * ((i * 0.618) % 1), 0.6];
      })) : [];
  return at.map(([a, b, high, lift]) => Object.assign([a, b, high + 8 * Math.round(lift * 10), SHRUB], from > -Infinity && { born: from }));
});
export const palmsOf = (placed) => [
  ...listed(placed, 'coconut'),
  // The slim palms of the gardens come with their street, each with its height.
  ...placed.flatMap(({ x, z, from, items = [] }) => items.filter(({ kind }) => kind === 'slim')
    .flatMap(({ path, tall = 5 }) => path.map(([a, b], k) => Object.assign([x + a, z + b, 'slim', tall * (0.85 + 0.1 * (k % 4))], from > -Infinity && { born: from })))),
  ...placed.filter(({ model }) => model === 'median').flatMap(({ x, z, path, gaps }) => every(path, 15, 7.5, (gaps ?? []).map(([a, b]) => [a - 3, b + 3]))
    .filter(({ wide }) => wide > 0.6).map((p) => [x + p.x, z + p.z])),
  ...placed.filter(({ model }) => model === 'palmRows').flatMap(({ x, z, path, kind }) => path.map(([a, b]) => [x + a, z + b, kind])),
  ...placed.filter(({ model }) => model === 'canalMedian').flatMap((one) => canalSpots(one, 9, 7.5).map((p) => [one.x + p.x, one.z + p.z, 'royal'])),
  ...placed.filter(({ model }) => model === 'martimPlaza').flatMap((one) => plazaPlaces(one).beds.filter(({ kind }) => kind !== 'tree').map((b) => [one.x + b.x, one.z + b.z])),
];
// Where nothing else may grow: along the walks, the medians and the square of Martim de Sá, and around the palms set in rows.
// The lawns the city keeps, where the coconut palms of the beach do not grow but its other trees do.
export const palmFree = (placed) => placed.filter(({ model }) => model === 'lawn')
  .flatMap(({ x, z, path }) => every(path, 10, 0).map((p) => ({ x: x + p.x, z: z + p.z, clear: p.wide + 5, palmsOnly: true })));
export const keptClear = (placed) => [
  // Those of a street carry its year: nothing gives way before it is there.
  ...placed.flatMap((one) => [
    ...listed([one], 'clearing').map(([x, z, clear]) => ({ x, z, clear, from: one.from })),
    ...listed([one], 'coconut').map(([x, z]) => ({ x, z, clear: 3, from: one.from })),
  ]),
  ...placed.filter(({ model }) => model === 'waves' || model === 'median' || model === 'canalMedian').flatMap(({ x, z, path, half, bike }) => every(path, 4, 0)
    .map((p) => ({ x: x + p.x, z: z + p.z, clear: (half ?? p.wide) + Math.abs(bike ?? 0) }))),
  ...placed.filter(({ model }) => model === 'martimPlaza').flatMap((one) => {
    const { long, at } = onPlaza(one);
    return Array.from({ length: Math.ceil(long / 4) + 1 }, (_, i) => i * 4).map((far) => ({ ...at(far, PLAZA.deep / 2), clear: one.half + PLAZA.deep / 2 }))
      .map((p) => ({ x: one.x + p.x, z: one.z + p.z, clear: p.clear }));
  }),
  ...placed.filter(({ model }) => model === 'palmRows').flatMap(({ x, z, path }) => path.map(([a, b]) => ({ x: x + a, z: z + b, clear: 3 }))),
  // The forest grown from the picture keeps its trunks off the bare face of a ledge.
  ...placed.filter(({ model }) => model === 'ledge').flatMap(({ x, z, path }) => every(path, 3, 0).map((p) => ({ x: x + p.x + p.nx * 2.5, z: z + p.z + p.nz * 2.5, clear: 4 }))),
  // The satellite took the bright crest of the breakwaters for boats.
  ...placed.filter(({ model }) => model === 'jetty').flatMap(({ x, z, path }) => every(path, 4, 0).map((p) => ({ x: x + p.x, z: z + p.z, clear: 11 }))),
];

// The roof over the Praça da Cultura, 120 by 30 m: four brown slopes on steel columns, open at the sides.
const ROOF = plain([0.40, 0.28, 0.21]);
const stageRoof = () => {
  const [a, b, eave, ridge] = [60, 15, 6.5, 11.5];
  const e = (i, k) => [i * a, eave, k * b];
  const r = (i) => [i * (a - b), ridge, 0];
  const columns = [];
  for (let u = -a + 2; u <= a - 2; u += 116 / 11) [-1, 1].forEach((k) => columns.push(...box([u - 0.2, 0, k * (b - 1) - 0.2], [u + 0.2, eave, k * (b - 1) + 0.2], STEEL)));
  [-1, 1].forEach((i) => [-b / 3, b / 3].forEach((w) => columns.push(...box([i * (a - 1) - 0.2, 0, w - 0.2], [i * (a - 1) + 0.2, eave, w + 0.2], STEEL))));
  return {
    floor: quad([-a, 0.1, -b], [-a, 0.1, b], [a, 0.1, b], [a, 0.1, -b], CONCRETE),
    body: [
      ...quad(e(-1, -1), e(1, -1), r(1), r(-1), ROOF), ...quad(e(1, 1), e(-1, 1), r(-1), r(1), ROOF),
      ...tri(e(-1, 1), e(-1, -1), r(-1), ROOF), ...tri(e(1, -1), e(1, 1), r(1), ROOF),
      ...[[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].flatMap(([i, k, j, l]) => quad([i * a, eave - 0.5, k * b], [j * a, eave - 0.5, l * b], e(j, l), e(i, k), DARK)),
      ...columns,
    ],
  };
};

// The way into a gated community, seen from the street, which is toward x. What the real ones look like is not recorded, so these are plain.
const PLASTER = plain([0.84, 0.81, 0.74]);
const post = (x, z, top) => [...box([x - 0.32, -1, z - 0.32], [x + 0.32, top, z + 0.32], PLASTER), ...box([x - 0.4, top, z - 0.4], [x + 0.4, top + 0.1, z + 0.4], CONCRETE)];
const railing = (x, z0, z1) => [
  ...box([x - 0.04, 0.12, z0], [x + 0.04, 0.24, z1], DARK), ...box([x - 0.04, 2.1, z0], [x + 0.04, 2.2, z1], DARK),
  ...Array.from({ length: Math.round((z1 - z0) / 0.22) }, (_, i) => box([x - 0.02, 0.2, z0 + i * 0.22], [x + 0.02, 2.15, z0 + i * 0.22 + 0.05], DARK)).flat(),
];
const arm = (z, way) => [
  ...box([1.35, 0, z - 0.16], [1.65, 1.1, z + 0.16], plain([0.86, 0.64, 0.12])),
  ...Array.from({ length: 6 }, (_, i) => box([1.46, 0.92, min(z + way * i * 0.6, z + way * (i + 1) * 0.6)], [1.54, 1.02, max(z + way * i * 0.6, z + way * (i + 1) * 0.6)], i % 2 ? WHITE : plain([0.75, 0.10, 0.08]))).flat(),
];
const gatehouse = () => ({ body: [
  ...box([-2.4, -1, -1.25], [2.4, 0.16, 1.25], CONCRETE), ...box([-1.7, 0.16, -0.95], [1.1, 1.05, 0.95], PLASTER),
  ...box([-1.66, 1.05, -0.91], [1.06, 2.25, 0.91], plain([0.07, 0.10, 0.12])), ...box([-1.7, 2.25, -0.95], [1.1, 2.75, 0.95], PLASTER),
  ...[[-1.66, -0.91], [-1.66, 0.91], [1.06, -0.91], [1.06, 0.91], [-0.3, -0.93], [-0.3, 0.93]].flatMap(([x, z]) => box([x - 0.06, 1.05, z - 0.04], [x + 0.06, 2.25, z + 0.04], WHITE)),
  ...box([-3.2, 4.7, -9.2], [2.9, 5.15, 9.2], WHITE), ...box([2.9, 4.62, -9.25], [3.0, 5.25, 9.25], plain([0.30, 0.34, 0.36])),
  ...[[-2, -8.6], [1.8, -8.6], [-2, 8.6], [1.8, 8.6], [-2, 0], [1.8, 0]].flatMap(([x, z]) => box([x - 0.2, -1, z - 0.2], [x + 0.2, 4.7, z + 0.2], PLASTER)),
  ...arm(-1.6, -1), ...arm(1.6, 1), ...post(0, -9.6, 2.8), ...post(0, 9.6, 2.8),
] });
const gate = (half = 4.2) => ({ body: [...post(0, -half, 2.8), ...post(0, half, 2.8), ...railing(0, 0.3 - half, 0), ...railing(-0.12, 0, half - 0.3)] });

// The main way into Costa Verde, after a photo taken from the highway: a kiosk under a roof of old clay tiles on an island between the
// lanes, dark wooden beams in front, a white beam over both lanes, black railings and yellow barriers.
const OLD_TILE = plain([0.34, 0.26, 0.21]);
const BEAM = plain([0.22, 0.12, 0.09]);
const YELLOW = plain([0.90, 0.62, 0.10]);
const hipped = (half, low, high, paint, rolls = 26) => {
  const at = (k, t) => { const a = (k + 0.5) * PI * 0.5; const r = half * Math.SQRT2 * (1 - t); return [cos(a) * r, low + (high - low) * t, sin(a) * r]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  return [0, 1, 2, 3].flatMap((k) => Array.from({ length: 11 }, (_, c) => {
    const [u, v] = [c / 11, (c + 1) / 11];
    const lift = (p) => [p[0], p[1] + 0.07, p[2]];
    const row = Array.from({ length: max(2, Math.round(rolls * (1 - u))) }, (_, r, n = max(2, Math.round(rolls * (1 - u)))) => {
      const [p, q] = [mix(at(k, u), at(k + 1, u), (r + 0.5) / n), mix(at(k, v), at(k + 1, v), (r + 0.5) / n)];
      const tone = 0.8 + 0.45 * abs(sin(k * 31 + c * 12.7 + r * 78.2));
      return rod([[...lift(p), 0.075], [...q, 0.06]], 4, [...paint.slice(0, 3).map((x) => x * tone), 0]);
    }).flat();
    return [...quad(at(k, u), at(k + 1, u), at(k + 1, v), at(k, v), paint), ...row];
  }).flat());
};
const barrier = (x, z, way, long) => [
  ...box([x - 0.18, 0, z - 0.18], [x + 0.18, 1.15, z + 0.18], YELLOW),
  ...Array.from({ length: Math.round(long / 0.6) }, (_, i) => box([x - 0.04, 0.92, min(z + way * i * 0.6, z + way * (i + 1) * 0.6)], [x + 0.04, 1.02, max(z + way * i * 0.6, z + way * (i + 1) * 0.6)], i % 2 ? WHITE : plain([0.75, 0.10, 0.08]))).flat(),
];
// Letters in blocks, three wide and five tall, one digit for each row from the top.
const FONT = { A: '25755', C: '34443', D: '65556', E: '74647', I: '72227', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', R: '65655', S: '34216', T: '72222', V: '55552' };
const sign = (x, z, y, half, tall, lines) => [
  ...box([x, y, z - half], [x + 0.05, y + tall, z + half], WHITE),
  ...lines.flatMap(([text, at, size]) => [...text].flatMap((letter, k) => [...FONT[letter]].flatMap((row, r) => [4, 2, 1].flatMap((bit, c) => {
    if (!(Number(row) & bit)) return [];
    const [w, v] = [z + (text.length * 2 - 0.5 - k * 4 - c) * size, y + tall * at - r * size];
    return quad([x + 0.056, v - size, w - size], [x + 0.056, v - size, w], [x + 0.056, v, w], [x + 0.056, v, w - size], DARK);
  })))),
];
const mainGate = () => ({ body: [
  ...box([-5, -1.2, -2.7], [4.6, 0.16, 2.7], CONCRETE), ...box([4.6, -1.2, -1.9], [7.4, 0.14, 1.9], WHITE), ...box([4.7, 0.1, -1.75], [7.2, 0.2, 1.75], LAWN),
  ...box([-1.6, 0.16, -1.3], [1.4, 1.0, 1.3], WHITE), ...box([-1.55, 1.0, -1.25], [1.35, 2.5, 1.25], plain([0.06, 0.07, 0.08])), ...box([-1.6, 2.5, -1.3], [1.4, 2.85, 1.3], WHITE),
  ...hipped(3.5, 3.15, 4.95, OLD_TILE), ...box([-3.4, 3.02, -3.4], [3.4, 3.15, 3.4], BEAM),
  ...[-2.4, 2.4].flatMap((z) => [-2.6, 2.6, 4.2].flatMap((x) => box([x - 0.15, 0.1, z - 0.15], [x + 0.15, 3.05, z + 0.15], WHITE))),
  ...box([4.05, 2.85, -3.9], [4.35, 3.1, 3.9], BEAM), ...[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].flatMap((z) => box([2.6, 3.1, z - 0.07], [5.1, 3.26, z + 0.07], BEAM)),
  ...box([1.0, 3.0, -9.6], [1.4, 3.42, -2.4], WHITE), ...box([1.0, 3.0, 2.4], [1.4, 3.42, 9.6], WHITE),
  ...[-9.3, 9.3].flatMap((z) => [0.2, 2.2].flatMap((x) => [...box([x - 0.15, -1, z - 0.15], [x + 0.15, 3.42, z + 0.15], WHITE)])), ...[-9.3, 9.3].flatMap((z) => box([0.05, 3.0, z - 0.15], [2.35, 3.42, z + 0.15], WHITE)),
  ...railing(2.6, -2.25, 2.25), ...railing(-2.6, -2.25, 2.25),
  ...barrier(3.4, -2.95, -1, 5.4), ...barrier(3.4, 2.95, 1, 5.4),
  ...sign(4.4, 0, 2.2, 0.95, 0.72, [['PORTARIA', 0.88, 0.05], ['PRINCIPAL', 0.44, 0.05]]), ...sign(1.42, 5.6, 3.02, 0.95, 0.38, [['CONDOMINOS', 0.8, 0.044]]), ...sign(1.42, 8.4, 2.5, 0.6, 0.92, [['VISITANTES', 0.8, 0.027]]),
  ...[-1, 1].flatMap((s) => [...box([-0.12, -1, min(s * 9.45, s * 11.2)], [0.12, 2.6, max(s * 9.45, s * 11.2)], WHITE), ...box([-0.2, -1, s * 10.4 - 0.2], [0.2, 2.8, s * 10.4 + 0.2], WHITE)]),
] });

// The gate of Costa Verde at the beach end of Rua João Manoel de Oliveira, after a street photo of 2021 on Mapillary and
// corrected from local knowledge: along the street an open wall with barred openings and coiled wire, behind it the lane with
// its barrier, a guard kiosk under clay tiles on the far side of the lane and a second tiled cover over the lane itself.
// The street is toward -z, the beach toward x, and the green wall of the community meets the open wall at x = -4.4.
const MOSS = plain([0.17, 0.23, 0.19]);
const barred = (x0, x1, y0, y1, z, out) => [
  ...box([x0, y0, z + min(0, out * 0.01)], [x1, y1, z + max(0, out * 0.01)], DARK),
  ...Array.from({ length: Math.round((x1 - x0) / 0.12) }, (_, i) => box([x0 + 0.05 + i * 0.12, y0, z + out * 0.02], [x0 + 0.08 + i * 0.12, y1, z + out * 0.05], DARK)).flat(),
];
const OPENINGS = [[-4.15, -2.95], [-2.7, -1.5], [-1.05, 0.15]];
const coiled = (from, to, y, at) => Array.from({ length: Math.round((to - from) / 0.24) }, (_, i) => {
  const ring = Array.from({ length: 11 }, (_, k) => [...at(from + i * 0.24 + k * 0.012, Math.cos((k / 10) * PI * 2) * 0.2), y + Math.sin((k / 10) * PI * 2) * 0.2]);
  return ring.slice(1).flatMap(([x, z, up], k) => rod([[ring[k][0], ring[k][2], ring[k][1], 0.008], [x, up, z, 0.008]], 3, STEEL));
}).flat();
// A tiled gable with its ridge along x: two slopes of clay tiles, the ridge, and the timber that shows under them.
const tiledGable = (x0, x1, z, half, eave, ridge, seed) => {
  const F = front([x0, z], [x1, z]);
  const long = x1 - x0;
  const wood = (k) => [0.3 * k, 0.21 * k, 0.13 * k, DETAIL_ROLE.timber];
  return [
    ...[-1, 1].flatMap((side) => [
      ...tiles(F, 0, long, [0, ridge], [side * half, eave], OLD_TILE.slice(0, 3), seed + side),
      // The boarding the tiles lie on, so that no sky shows between them.
      ...quad(F.at(0, 0, ridge - 0.02), F.at(long, 0, ridge - 0.02), F.at(long, side * half, eave - 0.02), F.at(0, side * half, eave - 0.02), wood(0.7)),
      // Rafters, and the board that closes the ends of the lowest tiles.
      ...Array.from({ length: Math.floor(long / 0.45) + 1 }, (_, i) => {
        const s = 0.03 + (i * (long - 0.12)) / Math.floor(long / 0.45);
        return F.bar([[s + 0.03, 0, ridge - 0.07, 0.035], [s + 0.03, side * (half + 0.04), eave - 0.05, 0.032]], 4, wood(0.8 + 0.4 * abs(sin(i * 7.3 + seed))));
      }).flat(),
      ...F.block(0, long, side * half - 0.025, side * half + 0.025, eave - 0.1, eave, wood(0.75)),
    ]),
    ...capping(F, 0, long, 0, ridge + 0.03, OLD_TILE.slice(0, 3)),
    ...F.bar([[0, 0, ridge - 0.12, 0.06], [long, 0, ridge - 0.12, 0.06]], 4, wood(0.9)),
  ];
};
// The guard kiosk: rendered walls with barred windows and a door toward the street end, damp at the foot.
const guardhouse = () => {
  const coat = [...MOSS.slice(0, 3), DETAIL_ROLE.plaster];
  const corners = [[-3.6, 0.5], [-0.4, 0.5], [-0.4, 2.7], [-3.6, 2.7]];
  const [lane, end, back, west] = corners.map((c, i) => front(c, corners[(i + 1) % 4]));
  const windows = [{ s: 0.4, wide: 1.0, low: 1.05, high: 2.15 }, { s: 1.85, wide: 1.0, low: 1.05, high: 2.15 }];
  const door = { s: 0.65, wide: 0.86, low: 0.14, high: 2.2 };
  return [
    ...walled(lane, 0, lane.long, 0, -1, 2.6, windows, coat),
    ...windows.flatMap((hole) => [
      ...windowIn(lane, hole, 0, { frame: [0.72, 0.72, 0.68], wear: 1 }),
      ...Array.from({ length: 6 }, (_, i) => lane.bar([[hole.s + 0.09 + i * 0.165, 0.05, hole.low, 0.012], [hole.s + 0.09 + i * 0.165, 0.05, hole.high, 0.012]], 4, DARK)).flat(),
    ]),
    ...walled(end, 0, end.long, 0, -1, 2.6, [door], coat), ...doorIn(end, door, 0, { color: [0.25, 0.2, 0.15], step: 0.2 }),
    ...[back, west].flatMap((G) => G.face(0, G.long, 0, -1, 2.6, coat)),
    ...[[lane, windows], [end, [door]], [back, []], [west, []]].flatMap(([G, holes], i) => blocked(G, 2.52, holes, 10 + i)),
    ...[lane, end, back, west].flatMap((G) => G.block(-0.05, G.long + 0.05, -0.02, 0.05, 2.52, 2.66, [0.66, 0.65, 0.6, DETAIL_ROLE.concrete])),
    // The gable ends under the tiles.
    ...[-3.6, -0.4].flatMap((x) => tri([x, 2.6, 0.5], [x, 2.6, 2.7], [x, 3.42, 1.6], coat)),
    ...tiledGable(-3.85, -0.15, 1.6, 1.4, 2.72, 3.5, 3),
  ];
};
// Painted blocks laid in courses over a face, each a little off the plane and of its own tone, with dark joints between
// them, darker and stained toward the foot. holes are left clear: s, wide, low, high.
const blocked = (F, y1, holes, seed) => {
  const tone = (k) => [...MOSS.slice(0, 3).map((c) => Math.min(1, c * k)), DETAIL_ROLE.concrete];
  const rows = Math.round(y1 / 0.2);
  return [
    ...walled(F, 0, F.long, 0.002, 0.1, y1, holes, tone(0.62)),
    ...Array.from({ length: rows }, (_, row) => {
      const [low, high] = [0.1 + (row * (y1 - 0.1)) / rows, 0.1 + ((row + 1) * (y1 - 0.1)) / rows];
      return Array.from({ length: Math.ceil(F.long / 0.4) + 1 }, (_, i) => {
        const at = (i - (row % 2) * 0.5) * 0.4;
        let spans = [[Math.max(0, at), Math.min(F.long, at + 0.4)]];
        holes.filter((h) => high > h.low && low < h.high).forEach((h) => { spans = spans.flatMap(([a, b]) => [[a, Math.min(b, h.s)], [Math.max(a, h.s + h.wide), b]]); });
        const own = abs(sin(seed + i * 12.9 + row * 78.2)) * 43758.5453 % 1;
        return spans.filter(([a, b]) => b - a > 0.05).flatMap(([a, b]) => F.face(a + 0.006, b - 0.006, 0.006 + 0.007 * own, low + 0.006, high - 0.006, tone((0.82 + 0.34 * own) * (row < 2 ? 0.7 + 0.12 * row : 1))));
      }).flat();
    }).flat(),
    // Rain throws the soil up onto the foot, between the openings that reach the ground.
    ...holes.filter((h) => h.low < 0.2).sort((a, b) => a.s - b.s).reduce((spans, h) => [...spans.slice(0, -1), [spans.at(-1)[0], h.s], [h.s + h.wide, F.long]], [[0, F.long]])
      .filter(([a, b]) => b - a > 0.05).flatMap(([a, b]) => splash(F, a, b, 0.016, 0.1, 0.6, MOSS, seed)),
  ];
};
// Iron bars in a frame that sits within the thickness of the wall.
const grille = (x0, x1, y0, y1, z) => [
  ...[y0, 1.22, y1 - 0.045].flatMap((y) => box([x0, y, z - 0.02], [x1, y + 0.045, z + 0.02], DARK)),
  ...[x0, x1 - 0.045].flatMap((x) => box([x, y0, z - 0.025], [x + 0.045, y1, z + 0.025], DARK)),
  ...Array.from({ length: 7 }, (_, i) => rod([[x0 + 0.17 + i * 0.145, y0, z, 0.014], [x0 + 0.17 + i * 0.145, y1, z, 0.014]], 6, DARK)).flat(),
];
const beachGateBody = () => [
  ...box([-4.4, -1, -3.2], [0.6, 0.12, 3.0], CONCRETE),
  // The open wall on the street: a sill, a lintel and the piers between the bars.
  ...box([-4.4, -1, -2.7], [0.4, 0.8, -2.5], MOSS), ...box([-4.4, 2.2, -2.7], [0.4, 2.6, -2.5], MOSS),
  ...[-4.4, ...OPENINGS.flat(), 0.4].flatMap((x, i, all) => (i % 2 ? [] : box([x, 0.8, -2.7], [all[i + 1], 2.2, -2.5], MOSS))),
  ...OPENINGS.flatMap(([x0, x1]) => grille(x0, x1, 0.8, 2.2, -2.6)),
  ...blocked(front([-4.4, -2.7], [0.4, -2.7]), 2.6, OPENINGS.map(([a, b]) => ({ s: a + 4.4, wide: b - a, low: 0.8, high: 2.2 })), 1),
  ...blocked(front([0.4, -2.5], [-4.4, -2.5]), 2.6, OPENINGS.map(([a, b]) => ({ s: 0.4 - b, wide: b - a, low: 0.8, high: 2.2 })), 2),
  ...box([-1.4, 1.2, -2.76], [-1.16, 1.55, -2.7], STEEL),
  ...coiled(-4.3, 0.4, 2.82, (x, side) => [x, -2.6 + side]),
  ...barrierAt(0.2, -2.15, 2.4),
  ...guardhouse(),
  // The wall that closes what is left beyond the kiosk up to the planting.
  ...box([-1.67, -1, 2.7], [-1.47, 2.6, 5.1], MOSS),
  ...blocked(front([-1.47, 2.7], [-1.47, 5.1]), 2.6, [], 3), ...blocked(front([-1.67, 5.1], [-1.67, 2.7]), 2.6, [], 4),
  ...coiled(2.8, 5.05, 2.82, (z, side) => [-1.57 + side, z]),
  // The second roof, over the lane, stands on posts from the top of the open wall and of the kiosk, tied by beams.
  ...[...[-2.7, -1.3, 0.2].map((x) => [x, -2.6]), ...[-2.7, -1.6, -0.5].map((x) => [x, 0.62])].flatMap(([x, z], i) => rod([[x, 2.55, z, 0.07], [x, 3.4, z, 0.06]], 7, [0.33 + 0.02 * (i % 3), 0.25, 0.17, DETAIL_ROLE.timber])),
  ...[-2.6, 0.62].flatMap((z) => box([-2.85, 3.3, z - 0.06], [0.45, 3.44, z + 0.06], BEAM)),
  ...[-2.7, -1.45, -0.2, 0.35].flatMap((x) => box([x - 0.05, 3.27, -2.6], [x + 0.05, 3.37, 0.62], BEAM)),
  ...tiledGable(-2.95, 0.55, -1.0, 1.95, 3.4, 4.1, 11),
];
// The same gate as masses, for when single tiles, bars and the wire are too small to see: the walls with their openings, the
// kiosk, the two roofs on their posts and the barrier.
const beachGateAfar = () => {
  const roof = (x0, x1, z, half, eave, ridge) => [-1, 1].flatMap((side) => quad([x0, ridge, z], [x1, ridge, z], [x1, eave, z + side * half], [x0, eave, z + side * half], OLD_TILE));
  return [
    ...box([-4.4, -1, -3.2], [0.6, 0.12, 3.0], CONCRETE),
    ...box([-4.4, -1, -2.7], [0.4, 0.8, -2.5], MOSS), ...box([-4.4, 2.2, -2.7], [0.4, 2.6, -2.5], MOSS),
    ...[-4.4, ...OPENINGS.flat(), 0.4].flatMap((x, i, all) => (i % 2 ? [] : box([x, 0.8, -2.7], [all[i + 1], 2.2, -2.5], MOSS))),
    ...box([-3.6, -1, 0.5], [-0.4, 2.66, 2.7], MOSS), ...roof(-3.85, -0.15, 1.6, 1.4, 2.72, 3.5),
    ...box([-1.67, -1, 2.7], [-1.47, 2.6, 5.1], MOSS),
    ...[-2.7, 0.2].flatMap((x) => [-2.6, 0.62].flatMap((z) => box([x - 0.07, 2.55, z - 0.07], [x + 0.07, 3.4, z + 0.07], BEAM))),
    ...roof(-2.95, 0.55, -1.0, 1.95, 3.4, 4.1),
    ...box([0.02, 0.12, -2.33], [0.38, 1.18, -1.97], plain([0.8, 0.62, 0.16])),
    ...box([0.08, 1.0, -1.97], [0.14, 1.08, 0.45], plain([0.72, 0.4, 0.36])),
  ];
};
const beachGate = () => ({ body: beachGateBody(), far: beachGateAfar(), caster: beachGateAfar() });

// Role 3 is water with a tiled floor under it.
const WATER = [0.16, 0.62, 0.66, 3];
const DEEP = [0.06, 0.27, 0.68, 3];
const level = (triangles, y, paint) => triangles.flatMap((t) => t.flatMap(([x, z]) => [x, y, z, 0, 1, 0, ...paint]));
const lining = (line, low, high, paint) => line.flatMap(([ax, az], i) => {
  const [bx, bz] = line[(i + 1) % line.length];
  return quad([ax, low, az], [bx, low, bz], [bx, high, bz], [ax, high, az], paint);
});
// The same outline a little larger, every side moved straight out.
const wider = (line, by) => line.map(([x, z], i) => {
  const [[ax, az], [bx, bz]] = [line[(i + line.length - 1) % line.length], line[(i + 1) % line.length]];
  const [p, q] = [[x - ax, z - az], [bx - x, bz - z]].map(([u, v]) => { const l = Math.hypot(u, v) || 1; return [v / l, -u / l]; });
  const k = by / max(0.45, 1 + p[0] * q[0] + p[1] * q[1]);
  return [x + (p[0] + q[0]) * k, z + (p[1] + q[1]) * k];
});
// A basin cut into paving: the water lies below the rim and the lining shows above it.
const basin = (line, top, water = WATER) => {
  const rim = wider(line, 0.34);
  const around = line.flatMap((a, i) => { const j = (i + 1) % line.length; return quad([a[0], top + 0.05, a[1]], [line[j][0], top + 0.05, line[j][1]], [rim[j][0], top + 0.05, rim[j][1]], [rim[i][0], top + 0.05, rim[i][1]], plain([0.93, 0.91, 0.86])); });
  return [...around, ...lining(rim, top - 0.02, top + 0.05, plain([0.86, 0.83, 0.77])), ...lining(line, top - 0.5, top + 0.05, plain([0.30, 0.66, 0.76])), ...level(ears(line), top - 0.12, water)];
};
const lounger = (x, z, turn, top) => turned([
  ...box([-0.95, 0.26, -0.32], [0.35, 0.34, 0.32], WHITE), ...quad([0.35, 0.34, -0.32], [0.35, 0.34, 0.32], [0.92, 0.78, 0.32], [0.92, 0.78, -0.32], WHITE),
  ...quad([0.35, 0.27, 0.32], [0.35, 0.27, -0.32], [0.95, 0.72, -0.32], [0.95, 0.72, 0.32], WHITE), ...[-0.8, 0.3].flatMap((u) => [-0.28, 0.28].flatMap((w) => box([u - 0.03, 0, w - 0.03], [u + 0.03, 0.27, w + 0.03], WHITE))),
], cos(turn), sin(turn), x, z).map((v, i) => (i % 10 === 1 ? v + top : v));
const PAVING = [[0.84, 0.79, 0.69], [0.78, 0.73, 0.66], [0.88, 0.86, 0.82], [0.72, 0.60, 0.49]].map(plain);
const pool = ({ id, line, deck, chairs, top }) => {
  const pick = Number(id.slice(4));
  return { body: [...level(ears(pierced(deck, line)), top, PAVING[pick % 4]), ...lining(deck, top - 2.5, top, plain([0.74, 0.70, 0.63])), ...basin(line, top, pick % 5 === 2 ? DEEP : WATER), ...chairs.flatMap(([x, z, turn]) => lounger(x, z, turn, top))] };
};

// The terrace at the tip of the Tabatinga headland, after a drone video: two round pools on a deck held up by a pierced wall.
const DECK = plain([0.80, 0.62, 0.47]);
const SLOPE = plain([0.35, 0.42, 0.18]);
const CREAM = plain([0.88, 0.80, 0.70]);
const tent = (x, z, half, floor) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i, all) => {
  const [c, d] = all[(i + 1) % 4];
  return [...tri([x + a * half, floor + 2.8, z + b * half], [x, floor + 4.6, z], [x + c * half, floor + 2.8, z + d * half], WHITE), ...box([x + a * half - 0.06, floor, z + b * half - 0.06], [x + a * half + 0.06, floor + 2.8, z + b * half + 0.06], WHITE)];
});
// A sports court of Tabatinga from its mapped outline. Colors after the drone video of 2026: hard tennis courts blue inside a
// green border, clay ones orange, the others red. Lines and the size of the play follow the rules of each game.
const COURT_PAINT = {
  tennis: { hard: [[0.21, 0.41, 0.31], [0.17, 0.33, 0.55]], clay: [[0.69, 0.37, 0.24], [0.71, 0.38, 0.25]] },
  soccer: { grass: [[0.27, 0.45, 0.21], [0.29, 0.48, 0.22]] },
  multi: { hard: [[0.21, 0.41, 0.31], [0.60, 0.27, 0.21]] },
};
// The court lies on the ground, cut in squares small enough to follow it. The elevation model is too coarse there to say how
// the terraces it stands on were cut.
// A beach volleyball court has no paint: two wooden posts and the net between them, its top at the men's 2.43 m.
const POST = plain([0.45, 0.40, 0.33]);
const MESH = plain([0.20, 0.20, 0.19]);
const volleyNet = (long, wide) => {
  const [c, s] = [Math.cos(long), Math.sin(long)];
  const at = (q, y) => [-q * s, y, q * c];
  const reach = wide / 2 + 1;
  const posts = [-reach, reach].flatMap((q) => {
    const [x, , z] = at(q, 0);
    return box([x - 0.06, -0.3, z - 0.06], [x + 0.06, 2.6, z + 0.06], POST);
  });
  const band = (q0, q1, y0, y1, paint) => [...quad(at(q0, y0), at(q1, y0), at(q1, y1), at(q0, y1), paint), ...quad(at(q0, y1), at(q1, y1), at(q1, y0), at(q0, y0), paint)];
  // The mesh is open, in squares of about 10 cm, drawn here a strand every 20 cm so the sea shows through.
  const span = wide / 2 + 0.5;
  const strands = [
    ...Array.from({ length: Math.round((2 * span) / 0.2) + 1 }, (_, k) => -span + k * 0.2).flatMap((q) => band(q - 0.006, q + 0.006, 1.43, 2.37, MESH)),
    ...Array.from({ length: 5 }, (_, k) => 1.43 + k * 0.2).flatMap((y) => band(-span, span, y - 0.006, y + 0.006, MESH)),
  ];
  // White tapes along the top and the bottom, and a cord from each end to its post.
  return [...posts, ...strands, ...band(-span, span, 2.36, 2.43, WHITE), ...band(-span, span, 1.40, 1.45, WHITE), ...band(-reach, -span, 2.40, 2.42, WHITE), ...band(span, reach, 2.40, 2.42, WHITE)];
};
const court = ({ line, long, sport, surface }) => {
  if (sport === 'beachvolleyball') return { body: volleyNet(long, 8) };
  const kinds = COURT_PAINT[sport] ?? COURT_PAINT.multi;
  const [around, play] = kinds[surface] ?? Object.values(kinds)[0];
  const [c, s] = [Math.cos(long), Math.sin(long)];
  const local = line.map(([x, z]) => [x * c + z * s, -x * s + z * c]);
  const [u0, u1, w0, w1] = [Math.min(...local.map((p) => p[0])), Math.max(...local.map((p) => p[0])), Math.min(...local.map((p) => p[1])), Math.max(...local.map((p) => p[1]))];
  const size = sport === 'tennis' ? [23.77, 10.97] : sport === 'soccer' ? [u1 - u0 - 2, w1 - w0 - 2] : [Math.min(28, u1 - u0 - 4), Math.min(15, w1 - w0 - 4)];
  const [a, b] = [Math.min(size[0], (u1 - u0) * 0.86) / 2, Math.min(size[1], (w1 - w0) * 0.86) / 2];
  const inside = (u, w) => local.reduce((odd, [pu, pw], i) => {
    const [qu, qw] = local[(i + 1) % local.length];
    return (pw > w) !== (qw > w) && u < pu + ((w - pw) / (qw - pw)) * (qu - pu) ? !odd : odd;
  }, false);
  const at = (u, w, y) => [u * c - w * s, y, u * s + w * c];
  const patch = (p0, q0, p1, q1, y, paint) => quad(at(p0, q0, y), at(p0, q1, y), at(p1, q1, y), at(p1, q0, y), plain(paint));
  const STEP = 1.5;
  const floor = [];
  for (let u = u0; u < u1; u += STEP) for (let w = w0; w < w1; w += STEP) {
    const [mu, mw] = [u + STEP / 2, w + STEP / 2];
    if (!inside(mu, mw)) continue;
    floor.push(...patch(u, w, u + STEP, w + STEP, 0.06, Math.abs(mu) < a && Math.abs(mw) < b ? play : around));
  }
  // A line is cut in pieces as long as a square, so it lies on the same ground.
  const stripe = (p0, q0, p1, q1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(p1 - p0, q1 - q0) / STEP));
    return Array.from({ length: n }, (_, k) => {
      const [f, g] = [k / n, (k + 1) / n];
      return patch(p0 + (p1 - p0) * f - 0.03, q0 + (q1 - q0) * f - 0.03, p0 + (p1 - p0) * g + 0.03, q0 + (q1 - q0) * g + 0.03, 0.08, [0.90, 0.90, 0.88]);
    }).flat();
  };
  const lines = [stripe(-a, -b, a, -b), stripe(-a, b, a, b), stripe(-a, -b, -a, b), stripe(a, -b, a, b), stripe(0, -b, 0, b)];
  if (sport === 'tennis') {
    const single = Math.min(4.115, b - 0.5);
    lines.push(stripe(-a, -single, a, -single), stripe(-a, single, a, single), stripe(-6.4, -single, -6.4, single), stripe(6.4, -single, 6.4, single), stripe(-6.4, 0, 6.4, 0));
  }
  const NET = plain([0.12, 0.13, 0.13]);
  const net = sport === 'tennis' ? Array.from({ length: 2 * Math.ceil(b + 0.9) }, (_, k) => {
    const [q0, q1] = [-b - 0.9 + k, Math.min(-b - 0.9 + k + 1, b + 0.9)];
    return [...quad(at(0, q0, 0), at(0, q1, 0), at(0, q1, 0.91), at(0, q0, 0.91), NET), ...quad(at(0, q0, 0.91), at(0, q1, 0.91), at(0, q1, 0), at(0, q0, 0), NET)];
  }).flat() : [];
  return { floor: [...floor, ...lines.flat()], body: net };
};

const poolTerrace = ({ shapes, deck, tents, top }) => {
  const sides = deck.flatMap(([ax, az], i) => {
    const [bx, bz] = deck[(i + 1) % deck.length];
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 1.1));
    const at = (t, y, out = 0) => [ax + (bx - ax) * t + ((bz - az) / l) * out, y, az + (bz - az) * t - ((bx - ax) / l) * out];
    const holes = Array.from({ length: n }, (_, k) => [0, 1, 2].flatMap((r) => quad(at((k + 0.28) / n, top - 2.6 + r * 0.8, 0.03), at((k + 0.72) / n, top - 2.6 + r * 0.8, 0.03), at((k + 0.72) / n, top - 2.1 + r * 0.8, 0.03), at((k + 0.28) / n, top - 2.1 + r * 0.8, 0.03), plain([0.42, 0.33, 0.28])))).flat();
    return [...quad(at(0, -12), at(1, -12), at(1, top + 0.9), at(0, top + 0.9), CREAM), ...holes];
  });
  // Mown ground leans against the wall on every side.
  const [near, mid, far] = [[0.2, top - 3], [6, top - 6.5], [14, top - 15]].map(([out, y]) => wider(deck, out).map(([x, z]) => [x, y, z]));
  const bank = deck.flatMap((_, i) => { const j = (i + 1) % deck.length; return [...quad(near[i], near[j], mid[j], mid[i], SLOPE), ...quad(mid[i], mid[j], far[j], far[i], SLOPE)]; });
  return { body: [...bank, ...level(ears(shapes.reduce((around, line) => pierced(around, line), deck)), top, DECK), ...sides, ...shapes.flatMap((line) => basin(line, top)), ...tents.flatMap(([x, z]) => tent(x, z, 2.6, top))] };
};

// The granite foot of the headland at the mouth of the Tabatinga, after photos taken from the river and the sand: a smooth slab
// leaning some 35 degrees out of the water, an uneven foot, about 3.3 m up to the trees along a nearly level crest, and behind it
// the forest floor going down to the road. path follows the bank with the land on its right. Each corner keeps in its color
// where it lies on the rock, meters along and across, so stains run down the face.
const LEDGE = [[-1.6, -0.7], [-1.0, -0.3], [-0.68, 0.02], [-0.55, 0.25], [-0.32, 0.45], [-0.05, 0.64], [0.4, 1.0], [1.1, 1.7], [1.8, 2.2],
  [2.5, 2.65], [3.2, 3.0], [3.9, 3.35], [3.9, 3.35], [4.6, 3.2], [5.4, 3.05], [6.0, 2.85], [6.6, 2.6], [7.4, 1.9], [8.1, 1.1], [8.7, 0.4], [9.3, 0.1], [10.5, 0.08]];
// The crest is listed twice so the face and the forest floor behind it each keep their own normal and meet in an edge.
// Past the crest the sheet is the forest floor, a hand above the ground.
export const LEDGE_SOIL = 5.4;
// The sheet is modeled on today's bank, and the ground behind it lies lower than a sea a few meters up, which would leave a wall
// out in the bay. It sinks into the ground as the sea rises. The water is
// already behind it at 1 m over today's level, so it is gone soon after, at this many meters.
export const LEDGE_DROWNED = 1.5;
// Loose blocks in the water by the lip, with where they lie along the ledge, across it and their size. The photos show none on
// the face, which the river keeps bare.
const BLOCKS = [[0.15, -1.6, 0.7], [0.42, -1.4, 0.9], [0.7, -1.8, 0.6], [0.9, -0.6, 1.0], [0.98, -1.9, 0.7]];
// A broken block of granite: three rings of five corners knocked about, wide at the waist and drawn in at the top, with flat faces.
const chunk = ([x, y, z], size, seed, paint) => {
  const luck = (k) => { const v = sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const rings = [[-0.35, 0.8], [0.25, 1.0], [0.7, 0.55]].map(([up, wide], r) => Array.from({ length: 5 }, (_, k) => {
    const a = (k + 0.5 * luck(r * 5 + k)) * 1.2566 + luck(40) * 6.28;
    const reach = size * 0.55 * wide * (0.6 + 0.8 * luck(r * 5 + k + 15));
    // The top leans one way, so no face lies flat.
    const tilt = (cos(a - luck(41) * 6.28) * 0.15) * (r === 2 ? 1 : 0);
    return [x + cos(a) * reach, y + size * (up + tilt + 0.3 * (luck(r * 5 + k + 30) - 0.5) * (r ? 1 : 0)), z + sin(a) * reach * 0.8];
  }));
  const top = rings[2].reduce((m, p) => m.map((v, i) => v + p[i] / 5), [0, 0, 0]);
  return [
    ...[0, 1].flatMap((r) => rings[r].flatMap((p, k) => quad(p, rings[r][(k + 1) % 5], rings[r + 1][(k + 1) % 5], rings[r + 1][k], paint))),
    ...rings[2].flatMap((p, k) => tri(p, rings[2][(k + 1) % 5], top, paint)),
  ];
};
// rock: from and to, in meters along the path, where the granite shows; elsewhere the bank is earth under the forest. Toward
// each end of the rock it sinks, so its lowest part, at the water, goes on longest. A little short of its end up the river a low
// shelf of the same rock comes forward, and toward the corner, beach meters along, the crest dips, as the photos show.
const ledge = ({ path, rock = [0, Infinity], beach = 0 }) => {
  const all = stations(path);
  const length = all.at(-1).far;
  const spots = every(path, 1, 0).concat([{ ...all.at(-1), far: length }]);
  const rows = spots.map(({ far }, i) => {
    // The line and the way out are averaged over a few meters, or the face pinches into teeth at every bend of the bank.
    const near = spots.slice(i - min(6, i, spots.length - 1 - i), i + min(6, i, spots.length - 1 - i) + 1);
    const [x, z, sx, sz] = near.reduce((sum, q) => [q.x, q.z, q.nx, q.nz].map((v, k) => sum[k] + v / near.length), [0, 0, 0, 0]);
    const nx = sx / Math.hypot(sx, sz), nz = sz / Math.hypot(sx, sz);
    const ends = min(1, far / 8, (length - far) / 8);
    const low = max(0, 1 - ((far - beach) / 30) ** 2) ** 2;
    const swell = (1 + 0.035 * sin(far * 0.06 + 0.5) + 0.015 * sin(far * 0.17 + 2)) * (1 - 0.35 * low);
    // Nothing shorter than a few meters, or the waterline turns saw-toothed seen from low over the river.
    const wander = 0.22 * sin(far * 0.41) + 0.08 * sin(far * 1.13 + 2) + 0.16 * sin(far * 0.19 + 4);
    const shelf = max(0, 1 - ((far - rock[1] + 13) / 7) ** 2);
    const row = LEDGE.map(([across, up]) => {
      if (across > 9.0) return [x + nx * across, 0.1 * ends - 0.3 * (1 - ends), z + nz * across, across];
      const rough = min(1, max(0, across / 2));
      const lumps = 0.02 * sin(across * 2.3 + far * 0.2) + 0.02 * sin(across * 5.1 - far * 0.35);
      // The shelf is part of the face: behind the crest it would fold the forest floor over itself.
      const ahead = across < 3.9 ? shelf : 0;
      const flat = up + ahead * min(0, 0.6 + 0.08 * up - up) * (up < 1.5 ? 1 : 0);
      const out = across + wander * min(1, max(0, (2.2 - across) / 1.8)) - 1.9 * ahead * min(1, max(0, (2 - up) / 1.4));
      const y = flat + rough * (flat * (swell * ends - 1) - 0.6 * (1 - ends) + lumps) - 0.8 * (1 - ends) * (1 - rough);
      return [x + nx * out, y, z + nz * out, across, out];
    });
    return Object.assign(row, { line: { x, z, nx, nz } });
  });
  // Across the face a neighbor that lies on the point itself is skipped, which leaves the crest an edge.
  const normal = (i, k) => {
    const [a, b] = [rows[max(0, i - 1)][k], rows[min(rows.length - 1, i + 1)][k]];
    const row = rows[i], last = LEDGE.length - 1;
    const twin = (j) => row[j][3] === row[k][3];
    const c = row[max(0, k - 1)], d = row[min(last, k + 1)];
    const [from, to] = twin(min(last, k + 1)) ? [c, row[k]] : twin(max(0, k - 1)) ? [row[k], d] : [c, d];
    const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], over = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const n = [along[1] * over[2] - along[2] * over[1], along[2] * over[0] - along[0] * over[2], along[0] * over[1] - along[1] * over[0]];
    const l = Math.hypot(...n) || 1;
    return n.map((v) => (v / l) * Math.sign(n[1] || 1));
  };
  // How bare the granite is along the bank rides on the role, 6 on earth to 6.98 on rock, so the shader can draw a ragged edge
  // between them rather than one row's step.
  const bare = (i) => min(1, max(0, min(i - rock[0], rock[1] - i) / 8 + 0.15));
  const corner = (i, k) => {
    const [x, y, z, across, out = across] = rows[i][k];
    // The stains are laid out by where the corner really stands, so they do not bend where the foot wanders or the shelf
    // comes forward.
    return [x, y, z, ...normal(i, k), y, i, out, 6 + 0.98 * bare(i)];
  };
  // Where the rock's face is, at a row and a distance across, so a block sits on it rather than inside it.
  const face = (row, across) => {
    const k = max(1, row.findIndex(([, , , a], j) => j > 4 && a >= across));
    const [p, q] = [row[k - 1], row[k]];
    return p[1] + (q[1] - p[1]) * min(1, max(0, (across - p[3]) / (q[3] - p[3] || 1)));
  };
  const blocks = BLOCKS.flatMap(([share, across, size], n) => {
    const [from, to] = [max(0, rock[0]), min(length, rock[1])];
    const i = Math.round(from + share * (to - from));
    const { x, z, nx, nz } = rows[i].line;
    // A block at the lip is bedded in it, or it stands on end like a post.
    const base = across < -0.6 ? -0.1 : max(face(rows[i], across), 0) - 0.3 * size;
    // As far from the foot as listed, wherever the foot has wandered or come forward in this row.
    const [, , , foot, stands] = rows[i][2];
    const out = across + stands - foot;
    return chunk([x + nx * out, base, z + nz * out], size, n + 1, [base + size * 0.5, i, min(out, 10), 6.98]);
  });
  return {
    body: [
      ...rows.slice(1).flatMap((row, j) => row.slice(1).flatMap((_, m) => {
        const [i, k] = [j + 1, m + 1];
        return [[i - 1, k - 1], [i, k - 1], [i, k], [i - 1, k - 1], [i, k], [i - 1, k]].flatMap(([a, b]) => corner(a, b));
      })),
      ...blocks,
    ],
  };
};

// The breakwaters at the mouth of the Juqueriquerê, after drone videos of 2025: two long mounds of dark armor stone, the north
// one topped by a concrete walk with a cycle lane, a parapet on the open sea side, a railing over the river mouth and a striped
// lighthouse at its end. They stand on the sea, so heights here are meters above the water rather than above the ground.
const ARMOR = 2.1;
const luck2 = (i, j, k = 0) => { const v = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
// Each stone is a pillow between creases, laid in staggered courses; far and across are meters on the face.
const armor = (far, across) => {
  const i = Math.floor(far / ARMOR);
  const v = across / (ARMOR * 0.8) + 0.5 * (i % 2);
  const j = Math.floor(v);
  const swell = sin(PI * (far / ARMOR - i)) * sin(PI * (v - j));
  return { i, j, bump: swell ** 0.6 * (0.3 + 0.5 * luck2(i, j)) };
};
const stoneTone = (i, j, y) => {
  const t = luck2(i, j, 1);
  const dry = [0.19 + 0.2 * t, 0.19 + 0.19 * t, 0.19 + 0.17 * t].map((c, k) => c * (0.92 + 0.16 * luck2(i, j, 2 + k)));
  // Below the high-water line the stone is wet and green with weed.
  const wet = min(1, max(0, (0.9 - y) / 0.8));
  return dry.map((c, k) => c + ([0.13, 0.15, 0.12][k] - c) * wet * 0.8);
};
// A sheet of armor stone from rows of [x, y, z, far, across, weight], weight scaling the stones' relief; corners share normals.
const rubble = (rows) => {
  const shaped = rows.map((row) => row.map(([x, y, z, far, across, weight]) => {
    const { i, j, bump } = armor(far, across);
    const h = y + bump * weight;
    return [x, h, z, ...stoneTone(i, j, h)];
  }));
  const normal = (r, k) => {
    const [a, b] = [shaped[max(0, r - 1)][k], shaped[min(shaped.length - 1, r + 1)][k]];
    const [c, d] = [shaped[r][max(0, k - 1)], shaped[r][min(shaped[r].length - 1, k + 1)]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    return n.map((v) => (v / l) * Math.sign(n[1] || 1));
  };
  const corner = (r, k) => { const [x, y, z, ...c] = shaped[r][k]; return [x, y, z, ...normal(r, k), ...c, 0]; };
  return shaped.slice(1).flatMap((row, q) => row.slice(1).flatMap((_, m) => {
    const [r, k] = [q + 1, m + 1];
    return [[r - 1, k - 1], [r, k - 1], [r, k], [r - 1, k - 1], [r, k], [r - 1, k]].flatMap(([a, b]) => corner(a, b));
  }));
};
// Across the mound, as [distance from the middle, height]: from its crest down to the sea floor.
const slope = (from, top) => [[from, top], [from + 1.2, top - 0.5], [from + 2.6, top - 1.6], [from + 4.2, top - 3.0], [from + 6, top - 4.4], [from + 7.4, -2.2]];
const across = (profile, step = 0.6) => profile.slice(1).flatMap(([d1, y1], k) => {
  const [d0, y0] = profile[k];
  const n = Math.max(1, Math.round(Math.abs(d1 - d0) / step));
  return Array.from({ length: n + (k === profile.length - 2 ? 1 : 0) }, (_, m) => [d0 + ((d1 - d0) * m) / n, y0 + ((y1 - y0) * m) / n]);
});
const mound = (path, profile, rest) => {
  const all = stations(path);
  const spots = every(path, 0.7, 0).concat([{ ...all.at(-1), far: all.at(-1).far }]);
  return rubble(spots.map(({ x, z, nx, nz, far }) => profile.map(([d, y]) => [x + nx * d, y, z + nz * d, far, d, min(1, abs(abs(d) - rest) / 0.9)])));
};
const lifted = (parts, dy) => parts.map((v, i) => (i % 10 === 1 ? v + dy : v));
// A vertical band along the way at a distance across, from low to high.
const band = (path, at, low, high, paint) => stations(path).flatMap((q, i, all) => {
  if (!i) return [];
  const p = all[i - 1];
  const [a, b] = [[p.x + p.nx * at, p.z + p.nz * at], [q.x + q.nx * at, q.z + q.nz * at]];
  return quad([a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]], paint);
});
const JETTY = { deck: 3.9, top: 2.8, wall: 1.0, rail: 3.65 };
const WALK = plain([0.68, 0.66, 0.61]);
const LANE = plain([0.74, 0.17, 0.14]);
const jetty = ({ path, walk = false, top = JETTY.top }) => {
  if (!walk) {
    const crest = [[0, top], [1.4, top - 0.1]];
    const side = (k) => across([...crest, ...slope(2.4, top - 0.2)]).map(([d, y]) => [d * k, y]);
    return { rocks: mound(path, [...side(-1).reverse(), ...side(1).slice(1)], -99) };
  }
  const { deck, wall, rail } = JETTY;
  const side = (k) => across(slope(deck, top - 0.25)).map(([d, y]) => [d * k, y]);
  const length = stations(path).at(-1).far;
  const dashes = Array.from({ length: Math.ceil(length / 6) }, (_, k) => [k * 6 + 3, k * 6 + 6]);
  const kept = stations(path).map(({ x, z, nx, nz }) => [x + nx * rail, z + nz * rail]);
  return {
    rocks: [...mound(path, side(-1), deck), ...mound(path, side(1), deck)],
    body: [
      ...strip(path, -deck, deck, () => WALK, { y: top }),
      // The cycle lane on the river side: red edges with a white line inside them, and a broken yellow line down its middle.
      ...[[0.55, 0.8], [3.0, 3.25]].flatMap(([a, b]) => strip(path, a, b, () => LANE, { y: top + 0.012 })),
      ...[[0.86, 0.96], [2.89, 2.99]].flatMap(([a, b]) => strip(path, a, b, () => WHITE, { y: top + 0.012 })),
      ...strip(path, 1.86, 1.98, () => plain([0.85, 0.7, 0.16]), { y: top + 0.012, gaps: dashes }),
      // The parapet on the sea side, and the deck's edge over the river.
      ...band(path, -deck, top - 1.6, top + wall, CONCRETE), ...band(path, -deck + 0.45, top, top + wall, CONCRETE),
      ...strip(path, -deck, -deck + 0.45, () => CONCRETE, { y: top + wall }),
      ...band(path, deck, top - 1.4, top, CONCRETE),
      ...lifted(fence(kept, 3, 1.1, STEEL), top),
      ...every(path, 45, 20).flatMap(({ x, z, nx, nz }) => {
        const [px, pz] = [x + nx * (rail - 0.25), z + nz * (rail - 0.25)];
        return [...rod([[px, top, pz, 0.09], [px, top + 7, pz, 0.06]], 6, STEEL), ...box([px - 0.18, top + 7, pz - 0.18], [px + 0.18, top + 7.25, pz + 0.18], STEEL)];
      }),
    ],
  };
};
// The lighthouse at the end of the north breakwater: a white eight-sided tower with red panels, a gallery, a red lantern and a
// mast, on a round concrete platform ringed with armor stone.
const PLATFORM = 5.5;
const lighthouse = () => {
  const top = JETTY.top;
  const apron = Array.from({ length: 61 }, (_, r) => {
    const a = (r / 60) * PI * 2;
    return across(slope(PLATFORM, top - 0.25)).map(([d, y]) => [cos(a) * d, y, sin(a) * d, a * 9, d, min(1, (d - PLATFORM) / 0.9)]);
  });
  const radius = (y) => 1.55 - 0.35 * ((y - top) / 6.6);
  const face = (i, y, t, out = 1.012) => {
    const [a0, a1] = [((i + 0.5) / 8) * PI * 2, ((i + 1.5) / 8) * PI * 2];
    const r = radius(y) * out;
    return [cos(a0) * r + (cos(a1) - cos(a0)) * r * t, y, sin(a0) * r + (sin(a1) - sin(a0)) * r * t];
  };
  const panels = Array.from({ length: 8 }, (_, i) => [0, 1, 2, 3].flatMap((row) => {
    const [y0, y1] = [top + 0.45 + row * 1.55, top + 1.45 + row * 1.55];
    return quad(face(i, y0, 0.18), face(i, y0, 0.82), face(i, y1, 0.82), face(i, y1, 0.18), RED);
  })).flat();
  const g = top + 6.6;
  const glass = plain([0.55, 0.6, 0.63]);
  const windows = Array.from({ length: 8 }, (_, i) => {
    const [a0, a1] = [((i + 0.5) / 8) * PI * 2, ((i + 1.5) / 8) * PI * 2];
    const p = (t, y) => [0.97 * (cos(a0) + (cos(a1) - cos(a0)) * t), y, 0.97 * (sin(a0) + (sin(a1) - sin(a0)) * t)];
    return quad(p(0.15, g + 0.35), p(0.85, g + 0.35), p(0.85, g + 1.3), p(0.15, g + 1.3), glass);
  }).flat();
  return {
    rocks: rubble(apron),
    body: [
      ...disc(0, 0, PLATFORM, top, WALK, 36), ...lathe([0, 0], [[top - 1.4, PLATFORM], [top, PLATFORM]], 36, CONCRETE),
      ...lathe([0, 0], [[top, 1.55], [g, 1.2]], 8, WHITE), ...panels,
      ...disc(0, 0, 1.8, g + 0.15, plain([0.85, 0.85, 0.84]), 16), ...lathe([0, 0], [[g, 1.8], [g + 0.15, 1.8]], 16, WHITE),
      ...Array.from({ length: 16 }, (_, i) => rod([[cos((i / 16) * PI * 2) * 1.72, g + 0.15, sin((i / 16) * PI * 2) * 1.72, 0.025], [cos((i / 16) * PI * 2) * 1.72, g + 1.05, sin((i / 16) * PI * 2) * 1.72, 0.025]], 3, WHITE)).flat(),
      ...lathe([0, 0], [[g + 1.0, 1.72], [g + 1.06, 1.72]], 16, WHITE),
      ...lathe([0, 0], [[g + 0.15, 0.95], [g + 1.5, 0.95]], 8, RED), ...windows,
      ...lathe([0, 0], [[g + 1.5, 1.1], [g + 1.62, 1.1], [g + 1.95, 0.62], [g + 2.1, 0.12], [g + 2.12, 0]], 8, RED),
      ...rod([[0, g + 2.0, 0, 0.05], [0, g + 4.6, 0, 0.03]], 5, STEEL),
      ...rod([[-0.35, g + 3.8, 0, 0.02], [0.35, g + 3.8, 0, 0.02]], 3, STEEL),
    ],
  };
};

const MODELS = {
  church: () => ({ floor: quad([0, 0.05, -15], [0, 0.05, 15], [24, 0.05, 15], [24, 0.05, -15], plain([0.62, 0.59, 0.53])), body: church() }), bandstand, tap, sundial, fountain, gatehouse, mainGate, gate: () => gate(), narrowGate: beachGate, summit, today, first, ramp,
  before: () => ({ body: saint(plain([0.62, 0.50, 0.34]), 0.75) }),
  pool, poolTerrace, court,
  churchSquare: () => square(SQUARES.church), fountainSquare: () => square(SQUARES.fountain),
  promenade: ({ path }) => promenade(path),
  waves, median, canalMedian, lawn, stageRoof,
  grove: () => ({}), palmRows: () => ({}), woods: () => ({}),
  ledge, martimPlaza, jetty, lighthouse, street: streetscape, bridge,
};
export const LAID = new Set(['churchSquare', 'fountainSquare', 'promenade', 'waves', 'median', 'canalMedian', 'lawn', 'ledge', 'martimPlaza', 'court', 'street']);
// Those that stand on the sea take their heights from the water, not from the sea floor under them.
export const AT_SEA = new Set(['jetty', 'lighthouse']);

// The kinds whose points keep a circle clear of the rest of the city. One with no radius would keep the whole city clear of
// its plants, and say nothing.
const CIRCLES = { clearing: 3, yard: 3, coconut: 2 };
const checkCircles = (list) => list.forEach(({ id, items = [] }) => items.forEach(({ kind, path }) => {
  const size = CIRCLES[kind];
  if (size && !path.every((p) => p.length >= size && p.slice(0, size).every(Number.isFinite))) throw new Error(`${id}: a point of a ${kind} has no finite place${size > 2 ? ' and radius' : ''}`);
}));
export const placeLandmarks = (list, { west, east, north, south, width, depth }) => {
  checkCircles(list);
  const at = ([lon, lat, ...rest]) => [((lon - west) / (east - west)) * width, ((north - lat) / (north - south)) * depth, ...rest];
  const placed = list.map((one) => {
    const path = one.path?.map(at);
    const [x, z] = path ? [0, 1].map((k) => (path[0][k] + path.at(-1)[k]) / 2) : at([one.lon, one.lat]);
    const own = (line) => line?.map(at).map(([a, b, ...rest]) => [a - x, b - z, ...rest]);
    const items = one.items?.map((item) => ({ ...item, path: own(item.path), ...(item.way && { way: own(item.way) }), ...(item.walls && { walls: item.walls.map(own) }) }));
    return { from: -Infinity, to: Infinity, ...one, x, z, turn: ((one.turn ?? 0) * PI) / 180, path: own(one.path), items, rings: one.rings?.map((ring) => ring.map(at)) };
  });
  return bared(seamed(placed));
};
// Which ends of each seam of crept earth another seam starts or ends at, whichever street that one is listed with. Seams
// that meet at a corner are laid up to a hand and a half apart.
const JOINED = 0.3;
const seamed = (placed) => {
  const ends = placed.flatMap(({ x, z, items = [] }) => items.filter((i) => i.kind === 'brim')
    .flatMap((item) => item.path.map(([a, b]) => ({ item, at: [a + x, b + z] }))));
  return placed.map((one) => (!one.items?.some((i) => i.kind === 'brim') ? one : {
    ...one,
    items: one.items.map((item) => (item.kind !== 'brim' ? item : {
      ...item,
      joined: item.path.map(([a, b]) => ends.some((e) => e.item.path !== item.path && Math.hypot(e.at[0] - a - one.x, e.at[1] - b - one.z) < JOINED)),
    })),
  }));
};
// How far past its own path an item may grow: the yards of a row go back much farther than a strip of grass is wide.
const BESIDE = 30;
const ALONGSIDE = 10;
// The side of the squares the rings are filed in, so that an item is weighed only against those around it.
const SQUARE = 32;
const filed = (boxes) => {
  const squares = new Map();
  boxes.forEach((box) => {
    for (let i = Math.floor(box.across[0] / SQUARE); i <= Math.floor(box.across[1] / SQUARE); i++) {
      for (let j = Math.floor(box.along[0] / SQUARE); j <= Math.floor(box.along[1] / SQUARE); j++) {
        const key = i * 65536 + j;
        if (squares.has(key)) squares.get(key).push(box);
        else squares.set(key, [box]);
      }
    }
  });
  return (west, east, north, south) => {
    const found = new Set();
    for (let i = Math.floor(west / SQUARE); i <= Math.floor(east / SQUARE); i++) {
      for (let j = Math.floor(north / SQUARE); j <= Math.floor(south / SQUARE); j++) {
        for (const box of squares.get(i * 65536 + j) ?? []) {
          if (box.across[1] > west && box.across[0] < east && box.along[1] > north && box.along[0] < south) found.add(box);
        }
      }
    }
    return [...found];
  };
};
const WALLS = { limewall: 0.22, rendered: 0.2, blockwork: 0.2, boards: 0.1, stones: 0.34, clipped: 0.6, dumpster: 1.1, louvers: 0.1, porch: 0.3 };
const GROWN = new Set(['grass', 'verge', 'foot', 'meadow']);
const extent = (points, k) => {
  let [low, high] = [Infinity, -Infinity];
  for (const at of points) [low, high] = [Math.min(low, at[k]), Math.max(high, at[k])];
  return [low, high];
};
// The blades behind a turfed row keep off what any street paves or wears bare there, its own or a neighbor's. Neither they
// nor the tufts of a strip of grass come up through a wall, the skip or a building, whichever entry it belongs to.
const bared = (placed) => {
  const shifted = (keep) => placed.flatMap(({ x, z, items = [] }) => items.filter(keep).map((item) => ({ item, path: item.path.map(([a, b]) => [a + x, b + z]) })));
  // Each ring is boxed once: every strip of grass is weighed against every one of them as the city opens.
  const boxed = (ring) => ({ ring, across: extent(ring, 0), along: extent(ring, 1) });
  const patches = shifted(({ kind, surface, color }) => kind === 'ground' && surface !== 'lawn' && (surface || color?.[0] >= color?.[1]))
    .map(({ item, path }) => ({ ...boxed(path), drawn: item.ragged ? frayed(path, item.ragged) : path }));
  const walls = shifted(({ kind, path }) => kind in WALLS && path?.length === 2).map(({ item, path: [[ax, az], [bx, bz]] }) => {
    const out = (item.thick ?? WALLS[item.kind]) / 2 / Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bz - az) * out, (ax - bx) * out];
    return boxed([[ax + dx, az + dz], [bx + dx, bz + dz], [bx - dx, bz - dz], [ax - dx, az - dz]]);
  });
  const houses = shifted(({ kind, path }) => kind === 'shed' || ((kind === 'villa' || kind === 'flats') && path?.length === 2)).map(({ item: { kind, deep = kind === 'flats' ? 9 : 6 }, path }) => {
    if (kind === 'shed') return boxed(path);
    const F = front(...path);
    return boxed([[0, 0], [F.long, 0], [F.long, -deep], [0, -deep]].map(([s, out]) => [F.at(s, out, 0)[0], F.at(s, out, 0)[2]]));
  });
  const [floors, standing, solid] = [filed(patches), filed(walls), filed([...walls, ...houses])];
  const sown = (item) => item.style?.turf || item.mown || GROWN.has(item.kind);
  return placed.map((one) => (!one.items?.some(sown) ? one : {
    ...one,
    items: one.items.map((item) => {
      if (!sown(item)) return item;
      const [[west, east], [north, south]] = [0, 1].map((k) => extent(item.path, k).map((v) => v + (k ? one.z : one.x)));
      const grown = GROWN.has(item.kind);
      const reach = grown ? ALONGSIDE : BESIDE;
      const near = (of) => of(west - reach, east + reach, north - reach, south + reach).map(({ ring, drawn }) => (item.mown ? drawn ?? ring : ring).map(([px, pz]) => [px - one.x, pz - one.z]));
      // A mown lawn runs into the earth of a yard, so it is told walls from floors, and takes the floors by their drawn edge.
      if (item.mown) return { ...item, bare: near(floors), solid: near(solid) };
      return grown ? { ...item, solid: near(solid) } : { ...item, bare: [...near(floors), ...near(standing)] };
    }),
  }));
};

export const landmarkMesh = (one) => Object.fromEntries(Object.entries(MODELS[one.model](one)).map(([name, points]) => [name, new Float32Array(points)]));

// Trees of the squares and of the groves, in the rows that palms.js keeps: place, a number of its own and a heading, which here says the kind of tree.
const COMMON = -10;
// A tree that leans out over open ground carries its heading in degrees below this.
export const LEANING = -100;
// A heading past this marks a tall, open sea almond in full green, as those that shade the huts of Tabatinga.
export const OPEN_ALMOND = 7;
export const treesOf = (placed) => [
  ...listed(placed, 'almonds').map(({ 0: x, 1: z, born }, i) => Object.assign([x, z, (i * 0.37 + 0.55) % 1, OPEN_ALMOND], born && { born })),
  // Trees whose crowns close over a street from either side: the third value of each place is the heading they lean to, in
  // degrees from the east toward the south.
  ...listed(placed, 'bowers').map(({ 0: x, 1: z, 2: heading, born }, i) => Object.assign([x, z, (i * 0.37 + 0.2) % 1, LEANING - heading], born && { born })),
  ...placed.filter(({ model }) => model.endsWith('Square')).flatMap(({ model, x, z, turn }) => SQUARES[model.replace('Square', '')].trees
    .map(([a, b], i) => [x + a * cos(turn) - b * sin(turn), z + a * sin(turn) + b * cos(turn), (i * 0.37 + 0.2) % 1, COMMON])),
  ...placed.filter(({ model }) => model === 'grove').flatMap(({ x, z, path }) => path.map(([a, b, lean], i) => [x + a, z + b, (i * 0.37 + 0.2) % 1, lean === undefined ? COMMON : LEANING - lean])),
  ...placed.filter(({ model }) => model === 'martimPlaza').flatMap((one) => {
    const { beds, trees } = plazaPlaces(one);
    return [...beds.filter(({ kind }) => kind === 'tree'), ...trees].map((t, i) => [one.x + t.x, one.z + t.z, (i * 0.37 + 0.2) % 1, COMMON]);
  }),
];

// A landmark's meshes ready for the card: each corner once and the order they are drawn in. Telling the corners apart takes
// longer than shaping them, so this runs where the shaping does.
export const landmarkShapes = (one) => Object.fromEntries(Object.entries(landmarkMesh(one)).map(([name, points]) => [name, shareChunks(points, 10)]));
