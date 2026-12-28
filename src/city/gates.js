// Steel gates and the pillars that hold them, set out along fronts as detail.js does: the street is to the left of the walk.
import { capping, coat, front, luck, shade, tiles } from './detail.js';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// A tall gate of flat upright bars in a frame, with the garden seen between them, on rollers along a concrete sill.
const bars = ({ path: [a, b], high = 2.8, color = [0.1, 0.09, 0.09], light = false }) => {
  const F = front(a, b);
  const steel = (k) => coat(shade(color, k), 'timber');
  const n = Math.floor((F.long - 0.16) / (light ? 0.3 : 0.12));
  const step = (F.long - 0.16) / n;
  return [
    ...F.block(0, F.long, -0.16, 0.14, -0.3, 0.3, coat([0.55, 0.53, 0.5], 'concrete')),
    ...[0.34, 1.12, high - 0.32].flatMap((y) => F.block(0.04, F.long - 0.04, -0.035, 0.03, y, y + 0.07, steel(1.25))),
    ...[0, F.long - 0.09].flatMap((s) => F.block(s, s + 0.09, -0.05, 0.05, 0.3, high, steel(1.1))),
    ...many(n, (i) => {
      const s = 0.08 + i * step + (light ? 0.05 : 0.035);
      return F.block(s, s + (light ? 0.16 : 0.048), 0.03, 0.052 + 0.004 * luck(i, 110), 0.34, high + 0.015 * (luck(i, 111) - 0.5), steel(0.85 + 0.35 * luck(i, 112)));
    }),
  ];
};

// A sliding gate closed with sheet below and horizontal slats above, the light showing between them.
const sliding = ({ path: [a, b], high = 2.35, sheet = 1.4, color = [0.13, 0.25, 0.19], light = false }) => {
  const F = front(a, b);
  const steel = (k) => coat(shade(color, k), 'timber');
  const posts = Math.max(1, Math.round(F.long / 1.5));
  return [
    ...F.block(0, F.long, -0.14, 0.12, -0.3, 0.22, coat([0.55, 0.53, 0.5], 'concrete')),
    // The sheet, folded into upright ribs.
    ...many(light ? 1 : Math.round(F.long / 0.2), (i) => {
      const n = light ? 1 : Math.round(F.long / 0.2);
      return F.block((i * F.long) / n, ((i + 1) * F.long) / n, -0.015, i % 2 ? 0.012 : 0.028, 0.24, sheet, steel(0.9 + 0.16 * luck(i, 113)));
    }),
    ...many(light ? 3 : Math.floor((high - sheet - 0.1) / 0.115), (i) => {
      const gap = light ? (high - sheet - 0.1) / 3 : 0.115;
      return F.block(0.03, F.long - 0.03, -0.012, 0.018, sheet + 0.07 + i * gap, sheet + 0.07 + i * gap + gap * 0.6, steel(1.05 + 0.2 * luck(i, 114)));
    }),
    ...[sheet, high - 0.04].flatMap((y) => F.block(0, F.long, -0.03, 0.04, y, y + 0.06, steel(1.3))),
    ...many(posts + 1, (i) => F.block(Math.min(F.long - 0.06, (i * F.long) / posts), Math.min(F.long, (i * F.long) / posts + 0.06), -0.035, 0.045, 0.22, high + 0.02, steel(1.2))),
  ];
};

// A square pillar of painted masonry with its cap. A meter box with its dark window, a blank name plate and a lamp on an
// arm are fixed to the face toward the street when asked.
const pillar = ({ path: [a, b], high = 2.8, thick = 0.34, color, meter = false, lamp = false }) => {
  const F = front(a, b);
  const half = thick / 2;
  const face = half + 0.004;
  return [
    ...F.block(0, F.long, -half, half, -0.3, high, coat(color, 'paint')),
    ...F.block(-0.04, F.long + 0.04, -half - 0.04, half + 0.04, high, high + 0.09, coat(shade(color, 0.85), 'concrete')),
    ...F.block(-0.015, F.long + 0.015, -half - 0.015, half + 0.015, -0.3, 0.42, coat(shade(color, 0.74), 'concrete')),
    ...(meter ? [
      ...F.block(F.long / 2 - 0.17, F.long / 2 + 0.17, face, face + 0.05, 0.85, 1.35, coat([0.12, 0.17, 0.14], 'timber')),
      ...F.block(F.long / 2 - 0.11, F.long / 2 + 0.11, face + 0.05, face + 0.058, 1.08, 1.27, coat([0.5, 0.56, 0.56], 'glass')),
      ...F.block(F.long / 2 - 0.19, F.long / 2 + 0.19, face, face + 0.02, 1.62, 1.95, coat([0.82, 0.82, 0.77], 'concrete')),
    ] : []),
    ...(lamp ? [
      ...F.bar([[F.long / 2, 0, high, 0.028], [F.long / 2, 0.1, high + 0.55, 0.026], [F.long / 2, 0.45, high + 0.7, 0.02]], 7, coat([0.2, 0.2, 0.21], 'timber')),
      ...F.block(F.long / 2 - 0.09, F.long / 2 + 0.09, 0.4, 0.62, high + 0.6, high + 0.72, coat([0.78, 0.78, 0.72], 'glass')),
    ] : []),
  ];
};

// A railing on top of a wall, between its own thin posts: upright iron bars between two rails, or boards laid level
// with the light between them.
const railing = ({ path: [a, b], low = 1, high = 1.9, color = [0.14, 0.13, 0.12], boards = false, light = false }) => {
  const F = front(a, b);
  const paint = (k) => coat(shade(color, k), 'timber');
  const posts = Math.max(1, Math.round(F.long / 2.2));
  const stand = many(posts + 1, (i) => {
    const s = Math.min(F.long - 0.07, (i * F.long) / posts);
    return F.block(s, s + 0.07, -0.045, 0.045, low - 0.05, high + 0.05, paint(0.9));
  });
  if (boards) {
    const n = Math.max(1, Math.floor((high - low) / (light ? 0.34 : 0.15)));
    return [...stand, ...many(n, (i) => {
      const y = low + ((i + 0.2) * (high - low)) / n;
      return F.block(0, F.long, -0.02, 0.025 + 0.004 * luck(i, 120), y, y + (light ? 0.17 : 0.085), paint(0.92 + 0.12 * luck(i, 121)));
    })];
  }
  const step = light ? 0.36 : 0.12;
  return [
    ...stand,
    ...[low + 0.08, high - 0.14].flatMap((y) => F.block(0, F.long, -0.02, 0.02, y, y + 0.035, paint(1.2))),
    ...many(Math.floor(F.long / step), (i) => F.block(i * step + 0.05, i * step + (light ? 0.11 : 0.072), -0.011, 0.011, low, high + 0.02 * (luck(i, 122) - 0.5), paint(0.85 + 0.3 * luck(i, 123)))),
  ];
};

// A garden door under its own little roof: two posts, a slope of clay tiles to each side and the ridge between them.
const porch = ({ path: [a, b], high = 2.25, color = [0.64, 0.31, 0.19], wall = [0.82, 0.76, 0.62], door = [0.3, 0.19, 0.11], light = false }) => {
  const F = front(a, b);
  const ridge = high + 0.55;
  return [
    ...sliding({ path: [a, b], high, sheet: high * 0.62, color: door, light }),
    ...[-0.26, F.long].flatMap((s) => F.block(s, s + 0.26, -0.15, 0.15, -0.3, high + 0.14, coat(wall, 'paint'))),
    ...F.block(-0.34, F.long + 0.34, -0.09, 0.09, high + 0.1, high + 0.24, coat([0.4, 0.3, 0.21], 'timber')),
    ...[-1, 1].flatMap((side) => tiles(F, -0.45, F.long + 0.45, [0, ridge], [0.62 * side, high + 0.18], color, 4 + side, light)),
    ...capping(F, -0.45, F.long + 0.45, 0, ridge + 0.04, color, 0.1, light),
  ];
};

export const GATES = { bars, sliding, pillar, porch, railing };
export const GATES_LIGHTEN = ['bars', 'sliding', 'porch', 'railing'];
