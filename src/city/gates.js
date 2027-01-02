// Steel gates and the pillars that hold them, set out along fronts as detail.js does: the street is to the left of the walk.
import { capping, coat, front, luck, shade, tiles } from './detail.js';
import { steelLeaf } from './lane.js';
import { quad } from './shapes.js';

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

const GRIME = [0.16, 0.15, 0.14];

// A works gate of folded sheet in framed leaves that run on wheels along a rail in the ground and are held at the head.
const steelgate = ({ path: [a, b], high = 2.9, color = [0.2, 0.34, 0.55], leaf = 2.4, seed = 1, light = false }) => {
  const F = front(a, b);
  const n = Math.max(1, Math.round(F.long / leaf));
  const wide = F.long / n;
  const frame = coat(shade(color, 0.72), 'concrete');
  const iron = coat([0.24, 0.23, 0.22], 'concrete');
  return [
    ...F.block(-0.05, F.long + 0.05, -0.12, 0.16, -0.3, 0.035, coat([0.47, 0.46, 0.43], 'concrete')),
    ...F.block(-0.05, F.long + 0.05, 0.015, 0.045, 0.035, 0.06, iron),
    ...many(n, (i) => {
      const [s0, s1] = [i * wide + 0.012, (i + 1) * wide - 0.012];
      // One leaf laps the next a little, so each stands in its own plane.
      const out = i % 2 ? 0.032 : 0;
      return [
        ...steelLeaf(F, s0 + 0.05, s1 - 0.05, out - 0.02, 0.15, high - 0.06, color, seed * 7 + i, light,
        // Most leaves are sound; the others rust a little, each in its own places.
        luck(seed * 7 + i, 211) < 0.45 ? 0 : 0.2 + 0.4 * luck(seed * 7 + i, 212)),
        ...[[s0, s0 + 0.06], [s1 - 0.06, s1]].flatMap(([p, q]) => F.block(p, q, out - 0.035, out + 0.045, 0.09, high, frame)),
        ...[0.09, high - 0.07, ...(light ? [] : [high * 0.52])].flatMap((y) => F.block(s0, s1, out - 0.03, out + 0.04, y, y + 0.07, frame)),
        ...(light ? [] : [s0 + 0.28, s1 - 0.28].flatMap((s) => [
          ...F.bar([[s, out + 0.012, 0.1, 0.05], [s, out + 0.048, 0.1, 0.05]], 10, iron),
          ...F.block(s - 0.045, s + 0.045, out + 0.045, out + 0.058, 0.09, 0.2, frame),
        ])),
      ];
    }),
    ...F.block(-0.1, F.long + 0.1, -0.05, 0.09, high + 0.02, high + 0.09, iron),
    ...(light ? [] : many(n + 1, (i) => F.block(Math.min(F.long, i * wide) - 0.02, Math.min(F.long, i * wide) + 0.02, -0.08, -0.03, 0, high + 0.06, iron))),
  ];
};

// A tall roll-up shutter: narrow curved slats, the box they wind into, the rails they run in and a stiff foot bar.
const rollup = ({ path: [a, b], high = 4.6, color = [0.23, 0.24, 0.25], seed = 1, light = false }) => {
  const F = front(a, b);
  const L = F.long;
  // Whole slats from the foot bar to the box.
  const n = light ? 6 : Math.round((high - 0.16) / 0.095);
  const slat = (high - 0.16) / n;
  const tone = (k) => coat(shade(color, k), 'concrete');
  const face = (y0, y1, o0, o1, paint) => quad(F.at(0.05, o0, y0), F.at(L - 0.05, o0, y0), F.at(L - 0.05, o1, y1), F.at(0.05, o1, y1), paint);
  return [
    ...many(n, (i) => {
      const y = 0.16 + i * slat;
      // Dust settles unevenly, and the lowest slats take the splashes.
      const k = 0.9 + 0.16 * luck(seed + i, 201) - (y < 0.6 ? 0.18 * luck(seed + i, 202) : 0);
      const mud = y < 0.45 ? coat(shade([0.4, 0.33, 0.25], 0.8 + 0.4 * luck(seed + i, 203)), 'concrete') : tone(k);
      return light ? face(y, y + slat, 0.01, 0.01, tone(k)) : [
        ...face(y, y + slat * 0.55, 0.004, 0.03, mud),
        ...face(y + slat * 0.55, y + slat * 0.86, 0.03, 0.012, tone(k * 1.16)),
        ...face(y + slat * 0.86, y + slat, 0.012, 0.004, coat(GRIME, 'concrete')),
      ];
    }),
    ...F.block(0.03, L - 0.03, -0.01, 0.06, 0.05, 0.16, tone(0.7)),
    ...[[-0.07, 0.05], [L - 0.05, L + 0.07]].flatMap(([p, q]) => F.block(p, q, -0.04, 0.075, -0.1, high, tone(1.35))),
    ...F.block(-0.14, L + 0.14, -0.06, 0.27, high, high + 0.36, tone(1.25)),
    ...F.block(-0.15, L + 0.15, 0.27, 0.285, high + 0.02, high + 0.05, tone(0.8)),
    ...(light ? [] : [L * 0.5 - 0.09, L * 0.5 + 0.05].flatMap((s) => F.block(s, s + 0.04, 0.06, 0.085, 0.09, 0.13, coat([0.1, 0.1, 0.1], 'concrete')))),
  ];
};

export const GATES = { bars, sliding, pillar, porch, railing, steelgate, rollup };
export const GATES_LIGHTEN = ['bars', 'sliding', 'porch', 'railing', 'steelgate', 'rollup'];
