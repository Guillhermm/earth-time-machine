// The tractor, the boats on their trailers and the huts by the ramp, made to be looked at from a few meters. Each has a
// lighter make for when the eye is far.
import { MOTORBOAT_HULL, awning, tubeAt, vessel } from './boats.js';
import { coat, front, lathe, luck, shade, windowIn, doorIn, pierced } from './detail.js';
import { box, plain, quad, rod, skin, tri, turned } from './shapes.js';

const mix = (a, b, t) => a + (b - a) * t;
const list = (n, make) => Array.from({ length: n }, (_, i) => make(i)).flat();
const facing = (parts, turn, [x, z]) => {
  const a = (turn * Math.PI) / 180;
  return turned(parts, Math.sin(a), -Math.cos(a), x, z);
};

const DARK = plain([0.07, 0.07, 0.07]);
const RUBBER = coat([0.09, 0.085, 0.08], 'concrete');
const IRON = coat([0.19, 0.17, 0.15], 'concrete');
const STEEL = plain([0.55, 0.56, 0.57]);
const GALVANIZED = coat([0.52, 0.54, 0.55], 'concrete');
const MUD = coat([0.43, 0.34, 0.23], 'concrete');
// Old red paint, bleached unevenly by the sun.
const red = (seed) => coat(shade([0.62, 0.13, 0.08], 0.82 + 0.34 * luck(seed, 3)).map((v, i) => v + 0.09 * luck(seed, 5) * (i ? 1 : 0.4)), 'plaster');

// A solid between two quadrilaterals given in the same order.
const hexa = (low, high, paint) => [
  ...quad(low[0], low[1], low[2], low[3], paint), ...quad(high[0], high[3], high[2], high[1], paint),
  ...low.flatMap((p, i) => quad(p, high[i], high[(i + 1) % 4], low[(i + 1) % 4], paint)),
];

// A box with its edges and corners rounded, smooth all over: e goes from nearly square at 0 to an ellipsoid at 1. taper
// narrows it toward the top.
export const puff = ([x, y, z], [rx, ry, rz], paint, { e = 0.3, around = 24, up = 10, taper = 0 } = {}) => {
  const bend = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  const at = (i, j) => {
    const [u, v] = [(i / around) * Math.PI * 2, (j / up - 0.5) * Math.PI];
    const [cu, su, cv, sv] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)];
    const narrow = 1 - taper * (bend(sv, e) + 1) / 2;
    const n = [bend(cv, 2 - e) * bend(cu, 2 - e) / rx, bend(sv, 2 - e) / ry, bend(cv, 2 - e) * bend(su, 2 - e) / rz];
    const long = Math.hypot(...n) || 1;
    return [x + rx * narrow * bend(cv, e) * bend(cu, e), y + ry * bend(sv, e), z + rz * narrow * bend(cv, e) * bend(su, e), ...n.map((c) => c / long), ...paint];
  };
  return list(around * up, (k) => {
    const [i, j] = [k % around, Math.floor(k / around)];
    return [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)].flat();
  });
};

// A wheel about an axle along z: the tire turned from its section, lugs in a chevron, and a dished rim with its bolts.
export const tire = ([x, y, z], r, wide, { sides = 28, lugs = 0, rim, seed = 0 }) => {
  const at = (a, radius, off) => [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + off];
  const turn = (section, paint) => skin((u, v) => {
    const k = Math.min(section.length - 1, Math.max(0, v * (section.length - 1)));
    const i = Math.min(section.length - 2, Math.floor(k));
    const [radius, off] = [0, 1].map((j) => mix(section[i][j], section[i + 1][j], k - i));
    return at(u * Math.PI * 2, radius * r, off * wide);
  }, sides, section.length - 1, paint);
  const cleats = list(lugs, (i) => [-1, 1].flatMap((side) => {
    const a = (i / lugs) * Math.PI * 2 + (side > 0 ? Math.PI / lugs : 0);
    const bar = (radius) => [at(a, radius, side * 0.48 * wide), at(a + 0.07, radius, side * 0.48 * wide), at(a + 0.23, radius, side * 0.02 * wide), at(a + 0.16, radius, side * 0.02 * wide)];
    return hexa(bar(r * 0.96), bar(r * 1.06), luck(i + seed, side) > 0.6 ? MUD : RUBBER);
  }));
  return [
    ...turn([[0.62, -0.42], [0.82, -0.52], [0.95, -0.46], [1, -0.3], [1, 0.3], [0.95, 0.46], [0.82, 0.52], [0.62, 0.42]], RUBBER),
    ...cleats,
    ...[-1, 1].flatMap((side) => [
      ...turn([[0.62, side * 0.42], [0.58, side * 0.2], [0.42, side * 0.14], [0.2, side * 0.26], [0.03, side * 0.34]], rim),
      ...(lugs ? list(6, (i) => {
        const [px, py] = at((i / 6) * Math.PI * 2, r * 0.3, 0);
        return rod([[px, py, z + side * wide * 0.2, 0.018], [px, py, z + side * wide * 0.33, 0.016]], 5, IRON);
      }) : []),
    ]),
  ];
};

// Cross sections along x joined into a hood with rounded shoulders: each is its place, half its width and its crown.
const hooded = (sections, y0, paint, fine) => {
  const n = sections.length - 1;
  return skin((u, v) => {
    const k = Math.min(n, Math.max(0, u * n));
    const i = Math.min(n - 1, Math.floor(k));
    const [x, half, crown] = [0, 1, 2].map((j) => mix(sections[i][j], sections[i + 1][j], k - i));
    const a = Math.min(1, Math.max(0, v)) * Math.PI;
    return [x, y0 + (crown - y0) * Math.sin(a) ** 0.35, -half * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.35];
  }, fine ? n * 4 : n, fine ? 24 : 6, paint);
};

const tractorParts = (light) => {
  const sides = light ? 10 : 28;
  const rim = coat([0.72, 0.66, 0.52], 'plaster');
  const slim = light ? 4 : 8;
  const seat = coat([0.13, 0.11, 0.09], 'plaster');
  return [
    // Engine block, sump and the pipes about it, under the hood.
    ...box([0.35, 0.5, -0.2], [1.35, 0.95, 0.2], IRON), ...box([0.5, 0.4, -0.14], [1.2, 0.5, 0.14], MUD),
    ...(light ? [] : [
      ...[-0.23, 0.23].flatMap((z) => [
        ...rod([[0.45, 0.82, z, 0.035], [0.8, 0.9, z, 0.035], [1.15, 0.78, z, 0.03], [1.5, 0.95, z * 0.6, 0.03]], 6, IRON),
        ...list(4, (i) => box([0.5 + i * 0.17, 0.62, z - 0.03], [0.6 + i * 0.17, 0.86, z + 0.03], DARK)),
      ]),
      ...rod([[1.45, 1.05, 0.12, 0.09], [1.62, 1.05, 0.12, 0.09]], 10, DARK),
    ]),
    // Gearbox, rear axle and front axle.
    ...box([-0.85, 0.52, -0.24], [0.4, 0.92, 0.24], red(1)), ...rod([[-0.65, 0.72, -0.8, 0.09], [-0.65, 0.72, 0.8, 0.09]], slim, IRON),
    ...box([1.22, 0.36, -0.55], [1.38, 0.46, 0.55], IRON), ...box([1.2, 0.42, -0.09], [1.42, 0.62, 0.09], IRON),
    ...hooded([[0.3, 0.33, 1.4], [0.9, 0.31, 1.38], [1.5, 0.29, 1.3], [1.74, 0.27, 1.24]], 0.93, red(2), !light),
    // Nose, grille slats in their frame, and the vents of both sides.
    ...box([1.74, 0.62, -0.28], [1.8, 1.22, 0.28], red(7)), ...box([1.8, 0.7, -0.21], [1.805, 1.12, 0.21], DARK),
    ...(light ? [] : [
      ...list(8, (i) => box([1.805, 0.72 + i * 0.05, -0.2], [1.825, 0.742 + i * 0.05, 0.2], STEEL)),
      ...box([1.805, 0.7, -0.012], [1.83, 1.12, 0.012], red(9)),
      ...[-1, 1].flatMap((s) => list(7, (i) => box([1.0 + i * 0.075, 0.97, s * 0.335 - 0.006], [1.035 + i * 0.075, 1.14, s * 0.335 + 0.006], DARK))),
      // Headlights and the filler cap.
      ...[-1, 1].flatMap((s) => [...rod([[1.68, 1.18, s * 0.38, 0.075], [1.79, 1.18, s * 0.38, 0.085]], 10, IRON), ...rod([[1.79, 1.18, s * 0.38, 0.07], [1.8, 1.18, s * 0.38, 0.03]], 10, coat([0.8, 0.82, 0.78], 'glass'))]),
      ...rod([[1.35, 1.32, 0, 0.05], [1.35, 1.42, 0, 0.05]], 8, DARK),
    ]),
    // The exhaust stands through the hood, with its muffler and rain flap.
    ...rod([[0.95, 1.2, 0.2, 0.04], [0.95, 1.55, 0.2, 0.045], [0.95, 1.6, 0.2, 0.085], [0.95, 1.95, 0.2, 0.085], [0.95, 2.0, 0.2, 0.04], [0.95, 2.28, 0.2, 0.038]], slim, coat([0.24, 0.17, 0.13], 'concrete')),
    ...hexa([[0.9, 2.3, 0.16], [1.02, 2.34, 0.16], [1.02, 2.34, 0.24], [0.9, 2.3, 0.24]], [[0.9, 2.315, 0.16], [1.02, 2.355, 0.16], [1.02, 2.355, 0.24], [0.9, 2.315, 0.24]], IRON),
    // Dash, column and the steering wheel with its spokes.
    ...box([0.18, 0.92, -0.3], [0.32, 1.36, 0.3], red(11)), ...rod([[0.22, 1.25, 0, 0.028], [-0.04, 1.57, 0, 0.025]], 6, DARK),
    ...rod(Array.from({ length: light ? 9 : 41 }, (_, i) => { const a = (i / (light ? 8 : 40)) * Math.PI * 2; return [-0.04 + Math.sin(a) * 0.15, 1.57 + Math.sin(a) * 0.12, Math.cos(a) * 0.2, 0.017]; }), light ? 3 : 10, DARK),
    ...(light ? [] : list(3, (i) => { const a = (i / 3) * Math.PI * 2; return rod([[-0.04, 1.57, 0, 0.012], [-0.04 + Math.sin(a) * 0.15, 1.57 + Math.sin(a) * 0.12, Math.cos(a) * 0.2, 0.01]], 4, DARK); })),
    // Deck, steps, the seat on its spring and its curved back.
    ...[-1, 1].flatMap((s) => [...box([-0.35, 0.72, s * 0.395 - 0.155], [0.35, 0.76, s * 0.395 + 0.155], IRON), ...box([0.0, 0.42, s * 0.5 - 0.09], [0.24, 0.45, s * 0.5 + 0.09], MUD)]),
    ...rod([[-0.55, 0.92, 0, 0.05], [-0.62, 1.12, 0, 0.04]], 6, IRON),
    ...hexa([[-0.82, 1.12, -0.21], [-0.42, 1.14, -0.17], [-0.42, 1.14, 0.17], [-0.82, 1.12, 0.21]], [[-0.82, 1.18, -0.21], [-0.42, 1.19, -0.17], [-0.42, 1.19, 0.17], [-0.82, 1.18, 0.21]], seat),
    ...hexa([[-0.82, 1.16, -0.21], [-0.76, 1.16, -0.21], [-0.76, 1.16, 0.21], [-0.82, 1.16, 0.21]], [[-0.95, 1.52, -0.17], [-0.9, 1.53, -0.17], [-0.9, 1.53, 0.17], [-0.95, 1.52, 0.17]], seat),
    // Levers, the hitch with its drawbar and the arms behind.
    ...(light ? [] : [-0.13, 0.13].flatMap((z) => [...rod([[-0.2, 0.9, z, 0.014], [-0.3, 1.34, z * 1.3, 0.012]], 4, DARK), ...rod([[-0.3, 1.33, z * 1.3, 0.028], [-0.31, 1.38, z * 1.3, 0.02]], 6, DARK)])),
    ...box([-1.0, 0.5, -0.3], [-0.85, 0.9, 0.3], IRON), ...box([-1.42, 0.48, -0.04], [-1.0, 0.54, 0.04], IRON),
    ...rod([[-1.45, 0.45, 0, 0.022], [-1.45, 0.62, 0, 0.022]], 6, STEEL),
    ...(light ? [] : [-0.34, 0.34].flatMap((z) => rod([[-0.9, 0.6, z, 0.028], [-1.36, 0.42, z * 1.25, 0.024]], 5, IRON))),
    // Fenders: an arc over each rear wheel with its inner side.
    ...[-1, 1].flatMap((s) => {
      const n = light ? 5 : 24;
      const arc = (u, radius, z) => { const a = mix(0.12, 0.9, u) * Math.PI; return [-0.65 + Math.cos(a) * radius, 0.72 + Math.sin(a) * radius, s * z]; };
      return [
        // The plate, rolled down at its outer edge, and the flat side that closes it inward.
        ...skin((u, v) => arc(u, 0.84 - 0.07 * Math.max(0, v - 0.75) * 4 * Math.max(0, v - 0.75) * 4, mix(0.6, 1.0, v)), n, light ? 1 : 8, red(20 + s)),
        ...skin((u, v) => arc(u, mix(0.84, 0.44, v), 0.6 - 0.035 * v * (1 - v) * 4), n, light ? 1 : 3, red(40 + s)),
        ...(light ? [] : rod(Array.from({ length: 25 }, (_, i) => [...arc(i / 24, 0.77, 1.0), 0.014]), 6, red(50))),
      ];
    }),
    ...[-0.8, 0.8].flatMap((z) => tire([-0.65, 0.7, z], 0.67, 0.34, { sides, lugs: light ? 0 : 18, rim, seed: z > 0 ? 3 : 9 })),
    ...[-0.62, 0.62].flatMap((z) => tire([1.3, 0.4, z], 0.39, 0.18, { sides: light ? 8 : 22, rim })),
    // Mud thrown up on the gearbox.
    ...(light ? [] : list(14, (i) => {
      const [px, py, s] = [-0.8 + 1.0 * luck(i, 1), 0.55 + 0.25 * luck(i, 2), i % 2 ? 1 : -1];
      return tri([px, py, s * 0.243], [px + 0.14 * luck(i, 3), py + 0.02, s * 0.243], [px + 0.05, py + 0.11 * luck(i, 4), s * 0.243], MUD);
    })),
  ];
};

// A road trailer under a hull: two beams drawn to a coupler, cross members, rollers and padded bunks, winch, lamps, two
// wheels under mudguards, and the jack it stands on while uncoupled.
const coupled = (metal) => [
  // Coupler, winch post with its drum and handle.
  ...box([3.5, 0.44, -0.07], [3.95, 0.54, 0.07], IRON), ...rod([[3.9, 0.55, 0, 0.055], [3.98, 0.5, 0, 0.04]], 8, IRON),
  ...box([2.95, 0.5, -0.05], [3.03, 1.3, 0.05], metal), ...rod([[2.99, 1.22, -0.12, 0.07], [2.99, 1.22, 0.12, 0.07]], 8, IRON),
  ...rod([[2.99, 1.22, 0.14, 0.014], [2.99, 1.22, 0.2, 0.014], [3.1, 1.08, 0.2, 0.012], [3.1, 1.08, 0.27, 0.016]], 5, DARK),
];

// A bar of square section from one point to another, both in the same cross section of a trailer or along it.
const strut = (a, b, thick, paint) => {
  const d = [0, 1, 2].map((k) => b[k] - a[k]);
  const side = Math.abs(d[0]) > Math.abs(d[2]) ? [0, 0, thick / 2] : [thick / 2, 0, 0];
  const up = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
  const size = (thick / 2) / (Math.hypot(...up) || 1);
  const ring = (p) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => p.map((c, k) => c + side[k] * i + up[k] * size * j));
  return hexa(ring(a), ring(b), paint);
};

// The heavy yard trailers: how long, how far apart and deep their beams are, where the pairs of arms stand and how high
// they reach, and their wheels, each a place along the beam, a size and how far out every tire of that axle is.
const YARD = {
  beam: { long: 12, half: 0.72, arms: [-5.2, -3.4, -1.5, 0.4, 2.3, 4.1], top: 1.62, reach: 1.3, pad: [0.09, 0.08, 0.075], wheels: [[4.9, 0.6, 0.34, [1.08]], [-4.3, 0.36, 0.2, [1.0]], [-5.1, 0.36, 0.2, [1.0]]], chains: [1, 3, 4] },
  double: { long: 9, half: 0.68, arms: [-3.6, -1.7, 0.2, 2.1], top: 1.78, reach: 1.25, pad: [0.27, 0.15, 0.08], wheels: [[3.6, 0.55, 0.26, [1.0, 1.3]], [-3.4, 0.36, 0.2, [0.98]]], chains: [2] },
  small: { long: 4.4, half: 0.55, arms: [-1.3, 0.8], top: 1.3, reach: 0.95, pad: [0.08, 0.08, 0.09], wheels: [[0.2, 0.36, 0.2, [0.85]]], chains: [] },
};

// Left out in the weather: deep steel beams on their wheels, arms raked out in pairs to take a keel and bilges, each with a
// thick pad on top, chains hung from some, and rust where the paint has given way.
const yard = (light, metal, seed, make, rusted) => {
  const { long, half, arms, top, reach, pad, wheels, chains } = YARD[make];
  const [x0, x1, low, high] = [-long / 2, long / 2, 0.44, 0.78];
  const box_ = (p, q, paint) => box(p, q, paint);
  const made = [
    ...[-half, half].flatMap((z) => [
      ...box_([x0, low, z - 0.015], [x1, high, z + 0.015], metal),
      ...[low, high - 0.035].flatMap((y) => box_([x0, y, z - 0.08], [x1, y + 0.035, z + 0.08], metal)),
    ]),
    ...[0.1, ...arms.map((x) => x - x0), long - 0.1].flatMap((s) => box_([x0 + s - 0.06, low + 0.04, -half], [x0 + s + 0.06, high - 0.08, half], metal)),
    ...arms.flatMap((x, i) => [-1, 1].flatMap((side) => {
      const lift = top * (0.95 + 0.1 * luck(seed + i * 3 + side, 163));
      const foot = [x, high, side * half * 0.45], end = [x, lift, side * reach];
      const at = (t, out = 0) => [x, foot[1] + (end[1] - foot[1]) * t + out, foot[2] + (end[2] - foot[2]) * t];
      const soft = coat(shade(pad, 0.8 + 0.45 * luck(seed + i * 5 + side, 165)), 'timber');
      if (light) return [...strut(foot, end, 0.1, metal), ...strut(at(0.3, 0.12), at(1.12, 0.12), 0.18, soft)];
      return [
        ...strut(foot, end, 0.11, metal),
        // The pad, thicker at its outer end where the hull bears on it.
        ...strut(at(0.28, 0.11), at(0.75, 0.12), 0.15, soft), ...strut(at(0.75, 0.13), at(1.14, 0.13), 0.19, soft),
        ...strut([x + 0.55, high, side * half], at(0.62), 0.07, metal),
        ...strut([x, high, side * half], at(0.4), 0.07, metal),
      ];
    })),
    ...wheels.flatMap(([x, r, wide, outs]) => [
      ...strut([x, r, -outs[outs.length - 1]], [x, r, outs[outs.length - 1]], 0.09, metal),
      ...[-0.2, 0.2].flatMap((dx) => strut([x + dx, r, -half], [x, low + 0.02, -half], 0.05, metal).concat(strut([x + dx, r, half], [x, low + 0.02, half], 0.05, metal))),
      ...[-1, 1].flatMap((side) => outs.flatMap((z) => tire([x, r, side * z], r, wide, { sides: light ? 8 : 14, rim: metal }))),
    ]),
    // The drawbar to its towing eye, and a leg to stand on.
    ...[-half, half].flatMap((z) => strut([x0, 0.56, z], [x0 - 1.25, 0.56, z * 0.06], 0.13, metal)),
    ...box_([x0 - 1.42, 0.5, -0.07], [x0 - 1.22, 0.62, 0.07], IRON), ...box_([x0 - 0.5, -0.02, -0.07], [x0 - 0.36, 0.56, 0.07], IRON), ...box_([x0 - 0.62, -0.02, -0.14], [x0 - 0.24, 0.06, 0.14], IRON),
    // Chains left hanging from the arms, link through link.
    ...(light ? [] : chains.flatMap((i) => list(11, (k) => {
      const [x, z, y] = [arms[i] + 0.07, (i % 2 ? 1 : -1) * reach * 0.82, top * 0.84 - k * 0.085];
      const [dx, dz] = k % 2 ? [0.035, 0.009] : [0.009, 0.035];
      return box_([x - dx, y - 0.1, z - dz], [x + dx, y, z + dz], IRON);
    }))),
  ];
  // Rust through the paint, and the paint itself gone dull, in patches wherever the weather sits.
  return made.map((v, i) => {
    const k = i % 10;
    if (k < 6 || k > 8 || made[i - k + 9] !== metal[3]) return v;
    const [x, y, z] = [made[i - k], made[i - k + 1], made[i - k + 2]];
    const n = Math.sin(x * 4.3 + seed) + Math.sin(z * 6.1 + x * 2.2) + Math.sin(y * 9.7 + x * 1.3 + seed * 2);
    if (n > 2.1 - rusted * 1.4) return v + ([0.46, 0.21, 0.08][k - 6] - v) * Math.min(0.85, n - 0.5);
    return n < -1.3 ? v * 0.7 : v;
  });
};

export const trailer = (light, metal = GALVANIZED) => {
  const sides = light ? 8 : 20;
  const arm = (z) => [
    ...box([-2.7, 0.4, z - 0.035], [1.9, 0.5, z + 0.035], metal),
    ...hexa([[1.9, 0.4, z - 0.035], [1.9, 0.4, z + 0.035], [3.55, 0.42, z * 0.1 + 0.035], [3.55, 0.42, z * 0.1 - 0.035]], [[1.9, 0.5, z - 0.035], [1.9, 0.5, z + 0.035], [3.55, 0.51, z * 0.1 + 0.035], [3.55, 0.51, z * 0.1 - 0.035]], metal),
  ];
  return [
    ...arm(-0.55), ...arm(0.55),
    ...[-2.6, -1.4, -0.7, 0.5, 1.7].flatMap((x) => box([x - 0.04, 0.41, -0.55], [x + 0.04, 0.48, 0.55], metal)),
    ...coupled(metal),
    ...rod([[2.99, 1.28, 0, 0.012], [2.55, 1.25, 0, 0.012]], 4, coat([0.12, 0.2, 0.42], 'plaster')),
    // Jack.
    ...rod([[3.25, 0.62, 0.14, 0.032], [3.25, 0.1, 0.14, 0.03]], 8, STEEL), ...tire([3.25, 0.1, 0.14], 0.1, 0.07, { sides: 10, rim: IRON }),
    // Keel rollers and the two bunks the hull lies on.
    ...[-2.6, -1.4, 0.5, 1.7].flatMap((x) => [...rod([[x, 0.56, -0.14, 0.06], [x, 0.54, 0, 0.038], [x, 0.56, 0.14, 0.06]], light ? 5 : 10, RUBBER), ...box([x - 0.03, 0.47, -0.17], [x + 0.03, 0.56, -0.14], IRON), ...box([x - 0.03, 0.47, 0.14], [x + 0.03, 0.56, 0.17], IRON)]),
    ...[-0.62, 0.62].flatMap((z) => [...box([-2.4, 0.66, z - 0.07], [0.9, 0.73, z + 0.07], coat([0.2, 0.24, 0.34], 'plaster')), ...[-2.0, 0.6].flatMap((x) => box([x - 0.03, 0.46, z * 0.92 - 0.03], [x + 0.03, 0.66, z * 0.92 + 0.03], metal))]),
    ...rod([[-0.7, 0.34, -1.2, 0.035], [-0.7, 0.34, 1.2, 0.035]], 6, IRON),
    ...[-1, 1].flatMap((s) => {
      const arc = (i, radius, z) => { const a = mix(0.1, 0.9, i / 8) * Math.PI; return [-0.7 + Math.cos(a) * radius, 0.34 + Math.sin(a) * radius, s * z]; };
      return [
        ...tire([-0.7, 0.34, s * 1.2], 0.33, 0.17, { sides, rim: metal }),
        ...list(8, (i) => quad(arc(i, 0.4, 1.08), arc(i + 1, 0.4, 1.08), arc(i + 1, 0.4, 1.33), arc(i, 0.4, 1.33), metal)),
        ...(light ? [] : list(3, (i) => box([-1.0 + i * 0.03, 0.36 + i * 0.022, s * 0.6 - 0.02], [-0.4 - i * 0.03, 0.378 + i * 0.022, s * 0.6 + 0.02], IRON))),
        ...box([-2.78, 0.42, s * 0.62 - 0.09], [-2.7, 0.52, s * 0.62 + 0.09], coat([0.55, 0.07, 0.05], 'glass')),
      ];
    }),
  ];
};

const GEL = plain([0.9, 0.9, 0.88]);
const INNER = plain([0.82, 0.8, 0.73]);
const VINYL = plain([0.76, 0.72, 0.62]);
const PIPING = plain([0.33, 0.33, 0.34]);
const STAIN = plain([0.55, 0.52, 0.4]);
const CHROME = plain([0.72, 0.74, 0.76]);
const LIFT = 0.99;

// An outboard engine: a rounded cowl in two halves with the seam between them, a strip of decal, the leg with its plates and
// skeg, three pitched blades, the clamp on the transom, the tilt handle and the fuel hose.
const outboard = ([x, y], size, light, color) => {
  const gray = plain([0.2, 0.215, 0.23]);
  const lower = plain([0.15, 0.158, 0.172]);
  const p = (dx, dy, dz = 0) => [x + dx * size, y + dy * size, dz * size];
  const s = (v) => v.map((c) => c * size);
  const fine = light ? { around: 8, up: 4 } : { around: 28, up: 12 };
  return [
    ...puff(p(-0.13, 0.62), s([0.3, 0.19, 0.17]), gray, { ...fine, e: 0.55, taper: 0.18 }),
    ...puff(p(-0.11, 0.38), s([0.27, 0.085, 0.155]), lower, { ...fine, e: 0.45 }),
    ...(light ? [] : [
      ...puff(p(-0.12, 0.455), s([0.285, 0.008, 0.162]), coat([0.04, 0.04, 0.045], 'concrete'), { ...fine, e: 0.5 }),
      // A plain stripe along each side.
      ...[-1, 1].flatMap((side) => skin((u, v) => p(-0.33 + 0.38 * u, 0.6 + 0.045 * v + 0.03 * u, side * (0.158 - 0.02 * (2 * u - 1) ** 2)), 8, 1, color)),
      // Vents at the back of the cowl.
      ...list(4, (i) => box(p(-0.425, 0.55 + i * 0.03, -0.07), p(-0.395, 0.562 + i * 0.03, 0.07), DARK)),
    ]),
    ...puff(p(-0.1, 0.0), s([0.075, 0.36, 0.045]), lower, { ...fine, e: 0.4 }),
    ...puff(p(-0.2, -0.38), s([0.2, 0.014, 0.13]), lower, { ...fine, e: 0.5 }),
    ...puff(p(-0.13, -0.68), s([0.25, 0.075, 0.07]), lower, { ...fine, e: 0.85 }),
    ...tri(p(-0.24, -0.73), p(-0.02, -0.73), p(-0.2, -0.95), lower),
    // Hub and blades.
    ...rod([[...p(-0.37, -0.68), 0.05 * size], [...p(-0.47, -0.68), 0.025 * size]], 10, IRON),
    ...list(3, (i) => {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      return skin((u, v) => {
        const turn = a + (v - 0.5) * (0.5 + 1.4 * u * (1 - u));
        const r = 0.04 + 0.15 * u;
        return p(-0.42 + (v - 0.5) * 0.09, -0.68 + Math.sin(turn) * r, Math.cos(turn) * r);
      }, light ? 2 : 6, light ? 1 : 3, CHROME);
    }),
    // Clamp bracket, tilt handle and the fuel hose down into the boat.
    ...[-0.1, 0.1].flatMap((z) => [...box(p(0.06, -0.04, z - 0.025), p(0.17, 0.36, z + 0.025), IRON), ...box(p(0.17, 0.3, z - 0.025), p(0.27, 0.36, z + 0.025), IRON)]),
    ...rod([[...p(0.11, 0.05, -0.13), 0.022], [...p(0.11, 0.05, 0.13), 0.022]], 8, CHROME),
    ...(light ? [] : [
      ...rod([[...p(0.12, 0.36, -0.14), 0.016], [...p(0.34, 0.42, -0.16), 0.016], [...p(0.42, 0.42, -0.16), 0.024]], 8, DARK),
      ...rod([[...p(0.12, 0.4, 0.08), 0.02], [...p(0.3, 0.52, 0.14), 0.02], [...p(0.46, 0.44, 0.2), 0.02], [...p(0.55, 0.25, 0.22), 0.02], [...p(0.68, 0.16, 0.24), 0.02]], 8, RUBBER),
    ]),
  ];
};

// A seat cushion with the cord sewn round its top and two seams across.
const cushion = (at, [rx, ry, rz], light) => [
  ...puff(at, [rx, ry, rz], VINYL, light ? { around: 8, up: 4 } : { e: 0.35 }),
  ...(light ? [] : [
    ...puff([at[0], at[1] + ry * 0.68, at[2]], [rx * 1.004, 0.007, rz * 1.004], PIPING, { e: 0.3, up: 4 }),
    ...[-1, 1].flatMap((k) => box([at[0] - rx * 0.86, at[1] + ry - 0.004, at[2] + k * rz * 0.33 - 0.004], [at[0] + rx * 0.86, at[1] + ry + 0.002, at[2] + k * rz * 0.33 + 0.004], PIPING)),
  ]),
];

const cleat = ([x, y, z]) => [
  ...[-0.035, 0.035].flatMap((dx) => rod([[x + dx, y - 0.01, z, 0.012], [x + dx, y + 0.045, z, 0.01]], 6, CHROME)),
  ...rod([[x - 0.1, y + 0.05, z, 0.008], [x - 0.04, y + 0.055, z, 0.014], [x + 0.04, y + 0.055, z, 0.014], [x + 0.1, y + 0.05, z, 0.008]], 6, CHROME),
];

// What the sea and the sand leave on a hull: the line where it floats, and scrapes low on the sides.
const worn = (hull, seed) => [-1, 1].flatMap((side) => {
  const out = (t, level, lift = 0) => { const [x, y, z] = hull.at(t, level, side); return [x, y + lift, z + side * 0.004]; };
  return [
    ...list(30, (i) => {
      const [a, b] = [i / 31, (i + 1) / 31];
      const [p, q] = [0.9 + 0.1 * luck(seed + i, side), 0.9 + 0.1 * luck(seed + i + 1, side)];
      return quad(out(a, p), out(b, q), out(b, q + 0.07), out(a, p + 0.07), STAIN);
    }),
    ...list(14, (i) => {
      const [t, level] = [0.05 + 0.85 * luck(seed + i, 31 + side), 0.35 + 0.5 * luck(seed + i, 33 + side)];
      return tri(out(t, level), out(t + 0.04 + 0.05 * luck(i, 35), level + 0.02), out(t + 0.01, level + 0.07), plain([0.6, 0.57, 0.5]));
    }),
  ];
});

const motorboat = (color, light) => {
  const hull = vessel({ ...MOTORBOAT_HULL, fine: !light });
  const sheerAt = (t, side, inset = 0.06) => { const [x, y, z] = hull.at(t, 2, side); return [x, y + 0.03, z - side * inset]; };
  // The windscreen bends about the front of the console.
  const screen = (u, v) => { const a = (u - 0.5) * 2.2; return [0.36 + Math.cos(a) * 0.17 - v * 0.16, 1.07 + v * 0.34, Math.sin(a) * 0.38]; };
  return [
    ...hull.band(0, 1, GEL), ...hull.band(1, 1.5, GEL), ...hull.band(1.5, 1.72, color), ...hull.band(1.72, 2, GEL), ...hull.transom(GEL),
    ...hull.deck(0.8, 1, GEL), ...hull.well(0.05, 0.8, 0.2, 0.2, INNER), ...hull.deck(0, 0.05, GEL, 0),
    ...hull.rim(0, 1, 0.036, RUBBER, -0.04, light ? 8 : 28),
    ...puff([0.17, 0.64, 0], [0.37, 0.45, 0.36], GEL, light ? { around: 8, up: 4 } : { e: 0.28, taper: 0.14 }),
    ...cushion([-0.82, 0.62, 0], [0.24, 0.09, 0.5], light), ...cushion([-1.07, 0.9, 0], [0.08, 0.2, 0.5], light),
    ...cushion([-2.6, 0.56, 0], [0.26, 0.09, 0.82], light), ...cushion([-2.9, 0.82, 0], [0.08, 0.17, 0.82], light),
    ...cushion([1.6, 0.5, 0], [0.32, 0.08, 0.48], light),
    ...[-0.82, -2.6, 1.6].flatMap((x) => box([x - 0.2, 0.2, -0.42], [x + 0.2, 0.5, 0.42], INNER)),
    ...awning(-1.75, 0.6, 0.98, 2.28, color, !light, [[0.02, -0.7, 0.75, 1.02], [0.5, -0.55, 0.75, 1.02], [0.98, -0.4, 0.75, 1.02]]),
    ...outboard([-3.33, 0.44], 1.05, light, color),
    ...(light ? [] : [
      ...skin(screen, 16, 1, plain([0.3, 0.42, 0.46])),
      ...rod(Array.from({ length: 17 }, (_, i) => [...screen(i / 16, 1), 0.012]), 6, CHROME),
      ...[0, 0.5, 1].flatMap((u) => rod([[...screen(u, 0), 0.01], [...screen(u, 1), 0.01]], 5, CHROME)),
      // Dials and the wheel on the console.
      ...[-0.16, 0, 0.16].flatMap((z) => rod([[-0.2, 1.0, z, 0.045], [-0.21, 1.0, z, 0.042]], 12, DARK)),
      ...rod(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [-0.3 - Math.sin(a) * 0.05, 0.88 + Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0.015]; }), 8, DARK),
      ...[0.3, 2.4, 4.5].flatMap((a) => rod([[-0.24, 0.88, 0, 0.01], [-0.3 - Math.sin(a) * 0.05, 0.88 + Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0.01]], 5, CHROME)),
      ...[0.08, 0.55, 0.86].flatMap((t) => [-1, 1].flatMap((side) => cleat(sheerAt(t, side)))),
      ...hull.rail(0.62, 0.99, 0.34, 5),
      ...[[-1.6, 1], [0.4, -1]].flatMap(([x, side]) => [
        ...rod([[x, 0.06, side * 1.25, 0.02], [x, 0.14, side * 1.25, 0.09], [x, 0.46, side * 1.25, 0.09], [x, 0.56, side * 1.25, 0.02]], 14, GEL),
        ...rod([[x, 0.55, side * 1.25, 0.006], [x, 0.86, side * 1.17, 0.006]], 4, DARK),
      ]),
      ...worn(hull, 5),
    ]),
  ].map((v, i) => (i % 10 === 1 ? v + LIFT : v));
};

// An inflatable: one tube up a side, round the bow and down the other, ending aft in cones, over a rigid hull.
const inflatable = (color, light) => {
  const n = light ? 10 : 48;
  const tube = Array.from({ length: n + 1 }, (_, i) => [...tubeAt((i / n) * 2 - 1), 0.25]);
  const cone = (side) => [[-2.55, 0.25], [-2.7, 0.215], [-2.85, 0.15], [-2.95, 0.08], [-2.99, 0.02]].map(([x, r]) => [x, 0.4, side * 0.86, r]);
  const skinColor = plain([0.72, 0.73, 0.72]);
  // A place on the outer face of the tube, a radians round its section from level.
  const on = (t, a, side, r = 0.256) => {
    const [x, y, z] = tubeAt(side * (1 - t));
    return [x + (Math.abs(z) < 0.4 ? Math.cos(a) * r : 0), y + Math.sin(a) * r, z + Math.sign(z || side) * Math.cos(a) * r * Math.min(1, Math.abs(z) / 0.6)];
  };
  return [
    ...rod(tube, light ? 6 : 18, skinColor),
    ...[-1, 1].flatMap((side) => rod(cone(side), light ? 6 : 18, color)),
    // The rubbing strake round the outside.
    ...rod(Array.from({ length: n + 1 }, (_, i) => { const [x, y, z] = tubeAt((i / n) * 2 - 1); return [x + (Math.abs(z) < 0.4 ? 0.25 : 0), y - 0.02, z + Math.sign(z) * 0.25 * Math.min(1, Math.abs(z) / 0.6), 0.04]; }), light ? 4 : 8, RUBBER),
    ...(light ? [] : [-1, 1].flatMap((side) => [
      // Grab lines sagging between their patches.
      ...list(5, (i) => {
        const t = 0.06 + i * 0.13;
        return [
          ...rod(Array.from({ length: 9 }, (_, k) => [...on(t + (k / 8) * 0.13, 0.95 - 0.35 * Math.sin((k / 8) * Math.PI), side, 0.268), 0.012]), 5, DARK),
          ...skin((u, v) => on(t - 0.018 + u * 0.036, 0.75 + v * 0.4, side), 3, 4, RUBBER),
        ];
      }),
      // A repair and a lifting patch.
      ...skin((u, v) => on(0.22 + u * 0.07, -0.15 + v * 0.55, side), 4, 5, color),
    ])),
    ...box([-2.3, 0.18, -0.72], [1.5, 0.24, 0.72], INNER), ...quad([1.5, 0.24, -0.72], [2.35, 0.4, -0.1], [2.35, 0.4, 0.1], [1.5, 0.24, 0.72], INNER),
    ...[-1, 1].flatMap((side) => skin((u, v) => [mix(-2.4, mix(1.9, 1.7, v), u), mix(0.2, -0.28, v) + 0.4 * v * u ** 3, side * mix(0.8, 0.02, v ** 1.6) * (1 - 0.3 * u ** 3)], light ? 3 : 10, light ? 1 : 5, GEL)),
    ...box([-2.45, -0.2, -0.65], [-2.35, 0.62, 0.65], GEL),
    ...puff([0.08, 0.6, 0], [0.3, 0.38, 0.27], GEL, light ? { around: 8, up: 4 } : { e: 0.3, taper: 0.16 }),
    ...cushion([-0.95, 0.62, 0], [0.3, 0.11, 0.4], light), ...box([-1.15, 0.24, -0.3], [-0.75, 0.52, 0.3], INNER),
    ...outboard([-2.66, 0.3], 0.9, light, color),
    ...awning(-1.7, 0.2, 0.84, 2.05, color, !light, [[0.03, -0.9, 0.5, 0.9], [0.97, -0.7, 0.5, 0.9]]),
    ...(light ? [] : [
      ...skin((u, v) => { const a = (u - 0.5) * 1.8; return [0.2 + Math.cos(a) * 0.12 - v * 0.1, 0.96 + v * 0.24, Math.sin(a) * 0.27]; }, 10, 1, plain([0.3, 0.42, 0.46])),
      ...rod(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [-0.28 - Math.sin(a) * 0.05, 0.84 + Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.014]; }), 8, DARK),
      ...cleat([-2.3, 0.63, 0.55]), ...cleat([-2.3, 0.63, -0.55]),
    ]),
  ].map((v, i) => (i % 10 === 1 ? v + LIFT : v));
};

const HULLS = { motorboat, inflatable };
const TINTS = { motorboat: [0.78, 0.55, 0.12], inflatable: [0.45, 0.08, 0.08] };
export const boat = ({ path: [p], turn = 0, make = 'motorboat', color, light }) => facing([
  ...HULLS[make](coat(color ?? TINTS[make], 'plaster'), light),
  ...trailer(light),
], turn, p);

export const tractor = ({ path: [p], turn = 0, light }) => facing(tractorParts(light), turn, p);
// A trailer left empty on the grass, rusted through its paint.
export const cradle = ({ path: [p], turn = 0, color = [0.36, 0.17, 0.09], size = 1, make, rusted = 0.3, light }) => facing(
  // Every tenth number from the first three is a place, the rest is its normal and its paint.
  (make ? yard(light, coat(color, 'concrete'), Math.round(Math.abs(p[0] * 7 + p[1] * 13)), make, rusted) : trailer(light, coat(color, 'concrete'))).map((v, i) => (i % 10 < 3 ? v * size : v)), turn, p);

const WHITE_WALL = [0.9, 0.9, 0.87];
const WEATHERED = [0.45, 0.31, 0.18];

// A quad of the paint low that fades into high toward its upper edge, c and d.
const faded = (a, b, c, d, low, high) => {
  const made = quad(a, b, c, d, low);
  for (let i = 0; i < made.length; i += 10) if ([c, d].some((p) => p.every((v, k) => Math.abs(made[i + k] - v) < 1e-9))) made.splice(i + 6, 3, ...high.slice(0, 3));
  return made;
};

// A wall from low up to top(s), in the plane out of the face of F.
const band = (F, s0, s1, out, low, top, paint, n) => list(n, (i) => {
  const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
  return quad(F.at(a, out, low), F.at(b, out, low), F.at(b, out, top(b)), F.at(a, out, top(a)), paint);
});

// Boards side by side from s0 to s1, no two of a tone, a length or a depth, with the dark of the inside between them.
const boarded = (F, s0, s1, low, high, color, seed, light, under) => {
  if (light && !under) return F.face(s0, s1, 0, low, high, coat(color, 'timber'));
  if (light) return band(F, s0, s1, 0, low, under, coat(color, 'timber'), 1);
  const n = Math.max(1, Math.round((s1 - s0) / 0.16));
  const wide = (s1 - s0) / n;
  return [
    ...(under ? band(F, s0, s1, -0.03, low, (s) => under(s) - 0.025, DARK, n * 4) : F.face(s0, s1, -0.03, low, high - 0.06, DARK)),
    ...list(n, (i) => {
      const tone = coat(shade(color, 0.76 + 0.5 * luck(seed + i, 2)), 'timber');
      const reach = under ? Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => under(s0 + (i + k) * wide))) - 0.022 * luck(seed + i, 4) : high - 0.05 * luck(seed + i, 4);
      const [a, top, out] = [s0 + i * wide, reach, 0.012 * luck(seed + i, 6)];
      const foot = low + 0.04 * luck(seed + i, 8);
      return [
        ...F.block(a + 0.006, a + wide - 0.006, out - 0.022, out, foot, top, tone),
        // Damp climbing from the sand.
        ...F.face(a + 0.006, a + wide - 0.006, out + 0.002, foot, Math.min(top, foot + 0.1 + 0.28 * luck(seed + i, 9)), coat(shade(color, 0.45), 'timber')),
      ];
    }),
  ];
};

// A sheet of corrugated roofing from one eave to the other, its waves running down the slope.
// Soil thrown up by the rain onto the foot of a wall: ragged and soft, in three washes that fade from the dirt toward the
// wall's own color as they rise.
export const splash = (F, s0, s1, out, low, rise, wall, seed) => {
  const n = Math.max(2, Math.round((s1 - s0) / 0.03));
  const wave = (s, long, k) => { const i = Math.floor(s / long); const t = s / long - i; return mix(luck(seed + i, k), luck(seed + i + 1, k), t * t * (3 - 2 * t)); };
  return [[1, 0.22], [0.62, 0.48], [0.3, 0.8]].flatMap(([share, much], layer) => {
    const paint = coat([0.33, 0.28, 0.19].map((c, j) => mix(wall[j], c, much)), 'concrete');
    const top = (s) => low + rise * share * (0.15 + 0.6 * wave(s, 0.31, 81 + layer) ** 2 + 0.2 * wave(s, 0.09, 84 + layer) + 0.1 * wave(s, 0.037, 87));
    return list(n, (i) => {
      const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
      return quad(F.at(a, out + layer * 0.001, low), F.at(b, out + layer * 0.001, low), F.at(b, out + layer * 0.001, top(b)), F.at(a, out + layer * 0.001, top(a)), paint);
    });
  });
};

// Each wave is cut in quarters, or in finer shares where its edge is looked at from close by.
const corrugated = (F, s0, s1, [out0, y0], [out1, y1], color, seed, light, shares = 4) => {
  const n = light ? 1 : Math.round((s1 - s0) / 0.18 * shares);
  const step = (s1 - s0) / n;
  const rise = (i) => (light ? 0 : 0.022 * Math.sin((i / shares) * Math.PI * 2));
  return list(n, (i) => {
    const [a, b] = [s0 + i * step, s0 + (i + 1) * step];
    const paint = coat(shade(color, 0.85 + 0.28 * luck(seed + Math.floor((i * 4) / shares / 20), 12)), 'concrete');
    return quad(F.at(a, out0, y0 + rise(i)), F.at(b, out0, y0 + rise(i + 1)), F.at(b, out1, y1 + rise(i + 1)), F.at(a, out1, y1 + rise(i)), paint);
  });
};

const roofOver = (F, long, deep, tall, color, seed, light, { side = 0.3, back = 0.3, shares } = {}) => [
  ...corrugated(F, -side, long + side, [0.55, tall + 0.1], [-deep - back, tall + 0.42], color, seed, light, shares),
  ...F.block(-side + 0.06, long + side - 0.06, 0.4, 0.45, tall, tall + 0.1, coat(shade(WEATHERED, 0.7), 'timber')),
  ...(light ? [] : list(Math.floor(long / 0.7) + 1, (i) => {
    const s = 0.08 + i * ((long - 0.22) / Math.floor(long / 0.7));
    return quad(F.at(s, 0.5, tall + 0.03), F.at(s + 0.07, 0.5, tall + 0.03), F.at(s + 0.07, -0.05, tall + 0.11), F.at(s, -0.05, tall + 0.11), coat(shade(WEATHERED, 0.8), 'timber'));
  })),
];

// How far a closed hut's sheets pass its back and its sides.
const EAVE = { back: 0.17, side: 0.15, shares: 8 };
// The height of those sheets s along the front and d behind it, waves and all.
const underSheets = (long, deep, tall, light) => {
  const step = (long + 2 * EAVE.side) / Math.round((long + 2 * EAVE.side) / 0.18 * EAVE.shares);
  const wave = (i) => (light ? 0 : 0.022 * Math.sin((i / EAVE.shares) * Math.PI * 2));
  return (s, d) => {
    const at = (s + EAVE.side) / step;
    const i = Math.floor(at);
    return tall + 0.1 + (0.32 * (0.55 + d)) / (0.55 + deep + EAVE.back) + mix(wave(i), wave(i + 1), at - i);
  };
};

// Underside, lip and rust of the sheets where they pass the walls.
const eaves = (F, long, deep, tall, seed, light) => {
  if (light) return [];
  const y = underSheets(long, deep, tall, light);
  const rust = (k) => coat(shade([0.36, 0.22, 0.13], 0.75 + 0.5 * luck(seed + k, 93)), 'concrete');
  const n = Math.round((long + 2 * EAVE.side) / 0.18 * EAVE.shares);
  const at = (i) => -EAVE.side + ((long + 2 * EAVE.side) * i) / n;
  const far = deep + EAVE.back;
  return [
    ...list(n, (i) => {
      const [a, b] = [at(i), at(i + 1)];
      return [
        ...quad(F.at(a, -far, y(a, far) - 0.028), F.at(b, -far, y(b, far) - 0.028), F.at(b, -far, y(b, far)), F.at(a, -far, y(a, far)), rust(Math.floor(i / 6))),
        ...quad(F.at(a, -deep + 0.02, y(a, deep) - 0.016), F.at(b, -deep + 0.02, y(b, deep) - 0.016), F.at(b, -far, y(b, far) - 0.016), F.at(a, -far, y(a, far) - 0.016), coat([0.24, 0.23, 0.22], 'concrete')),
      ];
    }),
    ...[-EAVE.side, long + EAVE.side].flatMap((s, k) => list(8, (i) => {
      const [p, q] = [-0.55 + ((far + 0.55) * i) / 8, -0.55 + ((far + 0.55) * (i + 1)) / 8];
      return quad(F.at(s, -p, y(s, p) - 0.028), F.at(s, -q, y(s, q) - 0.028), F.at(s, -q, y(s, q)), F.at(s, -p, y(s, p)), rust(k * 9 + i));
    })),
  ];
};

// What the blank back of a whitewashed hut carries: a boarded window, a downpipe, a joint between its panels, damp from
// the ground and rust run down from the nails of the sheets.
const dressed = (G, long, top, color, seed) => {
  const wood = (k) => coat(shade(WEATHERED, k), 'timber');
  const [s0, s1] = [long * 0.56, long * 0.56 + 0.72];
  const pipe = coat([0.5, 0.5, 0.48], 'plaster');
  return [
    ...G.face(s0, s1, 0.004, 1.35, 1.95, DARK),
    ...list(4, (i) => G.block(s0 + 0.01, s1 - 0.01 - 0.03 * luck(seed + i, 94), 0.006, 0.024, 1.36 + i * 0.148, 1.49 + i * 0.148, wood(0.7 + 0.4 * luck(seed + i, 95)))),
    ...[1.31, 1.95].flatMap((y) => G.block(s0 - 0.05, s1 + 0.05, 0, 0.05, y, y + 0.045, wood(0.62))),
    ...[s0 - 0.05, s1].flatMap((s) => G.block(s, s + 0.05, 0, 0.045, 1.35, 1.95, wood(0.62))),
    ...G.face(long * 0.38, long * 0.38 + 0.014, 0.004, 0, top, coat(shade(color, 0.6), 'plaster')),
    ...G.block(long * 0.38 + 0.02, long * 0.38 + 0.075, 0, 0.016, 0.1, top - 0.02, coat(shade(color, 0.93), 'plaster')),
    ...G.bar([[long * 0.17, 0.05, top - 0.03, 0.028], [long * 0.17, 0.05, 0.42, 0.028], [long * 0.17 + 0.07, 0.09, 0.3, 0.028]], 8, pipe),
    ...[0.7, 1.9].flatMap((y) => G.block(long * 0.17 - 0.045, long * 0.17 + 0.045, 0, 0.085, y, y + 0.035, coat([0.3, 0.24, 0.18], 'concrete'))),
    ...splash(G, 0, long, 0.005, 0, 0.42, color, seed + 11),
    ...list(Math.floor(long / 0.36), (i) => {
      if (luck(seed + i, 99) < 0.3) return [];
      const at = 0.14 + i * 0.36 + 0.14 * luck(seed + i, 96);
      const drop = 0.25 + 0.55 * luck(seed + i, 97) ** 2;
      const tone = coat(color.map((c, k) => mix(c, [0.48, 0.29, 0.14][k], 0.45 + 0.4 * luck(seed + i, 98))), 'plaster');
      return faded(G.at(at - 0.004, 0.003, top - drop), G.at(at + 0.004, 0.003, top - drop), G.at(at + 0.013, 0.003, top), G.at(at - 0.013, 0.003, top), coat(color, 'plaster'), tone);
    }),
  ];
};

// The four walls of a hut as walks that have the outside to their left.
const walls = (a, b, deep) => {
  const F = front(a, b);
  const [c, d] = [F.at(F.long, -deep, 0), F.at(0, -deep, 0)].map(([x, , z]) => [x, z]);
  return [F, front(b, c), front(c, d), front(d, a)];
};

// A blank board in a frame.
const board = (F, s0, s1, low, high, color) => [
  ...F.block(s0, s1, 0.03, 0.065, low, high, plain(color)),
  ...[low - 0.035, high].flatMap((y) => F.block(s0 - 0.035, s1 + 0.035, 0.03, 0.085, y, y + 0.035, coat(shade(WEATHERED, 0.7), 'timber'))),
  ...[s0 - 0.035, s1].flatMap((s) => F.block(s, s + 0.035, 0.03, 0.085, low, high, coat(shade(WEATHERED, 0.7), 'timber'))),
];

const closed = ({ a, b, deep, tall, color, look, sign, seed, light }) => {
  const [F, ...others] = walls(a, b, deep);
  const white = look === 'white';
  const door = { s: F.long * 0.09, wide: 0.86, low: 0.12, high: 2.12 };
  const pane = { s: F.long * 0.5, wide: Math.min(1.1, F.long * 0.3), low: 1.0, high: 1.9 };
  const holes = sign ? [door] : [door, pane];
  const plaster = coat(color, 'plaster');
  const y = underSheets(F.long, deep, tall, light);
  // The sheets' height s along each walk: the front, a side, the back and the other side.
  const tops = [(s) => y(s, 0), (s) => y(F.long, s), (s) => y(F.long - s, deep), (s) => y(0, deep - s)].map((f) => (s) => f(s) - 0.006);
  const fine = (long) => (light ? 1 : Math.round(long / 0.0225));
  // Plaster runs flat to tall and on up under every wave of the sheets.
  // Under the edge of the sheets the wall sees little sky.
  const crown = (G, top) => list(fine(G.long), (i) => {
    const [p, q] = [i, i + 1].map((k) => (G.long * k) / fine(G.long));
    const under = coat(shade(color, 0.62), 'plaster');
    return [
      ...quad(G.at(p, 0, tall), G.at(q, 0, tall), G.at(q, 0, top(q) - 0.14), G.at(p, 0, top(p) - 0.14), coat(color, 'plaster')),
      ...faded(G.at(p, 0, top(p) - 0.14), G.at(q, 0, top(q) - 0.14), G.at(q, 0, top(q)), G.at(p, 0, top(p)), coat(color, 'plaster'), under),
    ];
  });
  const face = () => {
    if (light) return band(F, 0, F.long, 0, -1, tops[0], coat(color, white ? 'plaster' : 'timber'), 1);
    if (white) return [...pierced(F, 0, F.long, 0, -1, tall, holes, plaster), ...crown(F, tops[0])];
    // The boards stop at each opening and go on under and over it.
    const cuts = [0, ...holes.flatMap((h) => [h.s, h.s + h.wide]), F.long];
    return cuts.slice(1).flatMap((right, i) => {
      const hole = holes.find((h) => h.s === cuts[i]);
      return hole
        ? [...boarded(F, cuts[i], right, -0.2, hole.low, color, seed + i * 40), ...boarded(F, cuts[i], right, hole.high, tall, color, seed + i * 40, false, (s) => tops[0](s))]
        : boarded(F, cuts[i], right, -0.2, tall, color, seed + i * 40, false, tops[0]);
    });
  };
  const posts = [F, ...others].flatMap((G, i) => G.block(-0.04, 0.06, -0.06, 0.04, -0.3, Math.min(tops[i](0), tops[i](0.06)), coat(white ? shade(color, 0.92) : shade(WEATHERED, 0.8), white ? 'plaster' : 'timber')));
  return [
    ...face(),
    ...others.flatMap((G, i) => {
      if (light) return band(G, 0, G.long, 0, -1, tops[i + 1], coat(color, white ? 'plaster' : 'timber'), 1);
      return white ? [...G.face(0, G.long, 0, -1, tall, plaster), ...crown(G, tops[i + 1])] : boarded(G, 0, G.long, -0.2, tall, color, seed + 200 + i * 60, false, tops[i + 1]);
    }),
    ...posts,
    ...(light ? [] : [
      // A shallow step: the huts stand right by the sidewalk.
      ...doorIn(F, door, 0, { color: white ? [0.16, 0.3, 0.38] : [0.3, 0.19, 0.1], step: 0.08 }),
      ...(holes.length > 1 ? windowIn(F, pane, 0, { frame: [0.85, 0.84, 0.8], shutters: white ? null : [0.2, 0.33, 0.3], leaves: 0.3, wear: 1 }) : []),
      // Dirt splashed up by the rain.
      ...(white ? [[0, door.s], [door.s + door.wide, F.long]].flatMap(([p, q]) => splash(F, p, q, 0.003, 0, 0.55, color, seed + 7)) : []),
    ]),
    ...(white && !light ? dressed(others[1], others[1].long, tall + 0.34, color, seed) : []),
    ...(sign ? board(F, F.long * 0.42, F.long * 0.92, 1.35, 2.2, sign) : []),
    ...roofOver(F, F.long, deep, tall, [0.55, 0.53, 0.5], seed, light, EAVE),
    ...eaves(F, F.long, deep, tall, seed, light),
  ];
};

// The open kiosk: round posts, a deck of boards, rails, a counter with shelves and stools, and glass in frames at its ends.
const kiosk = ({ a, b, deep, tall, color, seed, light }) => {
  const [F, side, back, other] = walls(a, b, deep);
  const wood = (k) => coat(shade(color, k), 'timber');
  const slim = light ? 4 : 9;
  const posts = [0, 1, 2, 3, 4].flatMap((i) => [-0.07, -deep + 0.07].flatMap((out) => F.bar([[0.07 + (i * (F.long - 0.14)) / 4, out, -0.2, 0.078], [0.07 + (i * (F.long - 0.14)) / 4, out, tall + 0.05, 0.062]], slim, wood(0.82 + 0.3 * luck(seed + i, out)))));
  const deck = light ? F.block(0, F.long, -deep, 0, -0.1, 0.16, wood(0.75))
    : list(Math.floor(F.long / 0.14), (i) => F.block(i * 0.14 + 0.006, i * 0.14 + 0.134, -deep, 0.05, 0.1, 0.16, wood(0.62 + 0.35 * luck(seed + i, 21))));
  const rails = [F, side, back, other].flatMap((G) => [
    ...G.block(0, G.long, -0.09, -0.02, 0.98, 1.05, wood(1.05)), ...G.block(0, G.long, -0.07, -0.03, 0.45, 0.5, wood(0.9)),
    // Below the rail it is boarded up, but for the way in at the front.
    ...(light ? [] : list(Math.floor((G.long - 0.15) / 0.13), (i) => (G === F && i > 14 && i < 23 ? [] : G.block(0.1 + i * 0.13, 0.222 + i * 0.13, -0.064, -0.042, 0.16 + 0.02 * luck(seed + i, 25), 1.0, wood(0.62 + 0.4 * luck(seed + i, 23)))))),
  ]);
  const counter = [
    ...F.block(0.5, F.long * 0.62, -deep + 0.75, -deep + 1.15, 0.16, 1.05, wood(1)),
    ...F.block(0.42, F.long * 0.64, -deep + 0.68, -deep + 1.28, 1.05, 1.11, wood(1.12)),
  ];
  const wares = light ? [] : [
    // The shelves stand on two posts from the deck, so that the sea still shows between the bottles.
    ...[0.46, F.long * 0.62].flatMap((s) => F.block(s, s + 0.08, -deep + 0.06, -deep + 0.16, 0.16, 2.25, wood(0.7))),
    ...[1.45, 1.85].flatMap((y) => [
      ...F.block(0.5, F.long * 0.62, -deep + 0.12, -deep + 0.34, y, y + 0.03, wood(0.9)),
      ...list(Math.floor((F.long * 0.62 - 0.6) / 0.17), (i) => {
        const [x, , z] = F.at(0.6 + i * 0.17 + 0.04 * luck(i, y), -deep + 0.23, 0);
        const tone = [[0.15, 0.32, 0.18], [0.45, 0.24, 0.08], [0.75, 0.76, 0.72], [0.55, 0.1, 0.08]][Math.floor(luck(seed + i, y) * 4)];
        return lathe([x, y + 0.03, z], [[0.035, 0], [0.035, 0.15], [0.012, 0.2], [0.012, 0.25]], 8, coat(tone, 'glass'));
      }),
    ]),
    ...[0.28, 0.46].flatMap((t) => {
      const [x, , z] = F.at(F.long * t, -deep + 1.6, 0);
      return [
        ...lathe([x, 0.78, z], [[0, 0], [0.17, 0], [0.17, 0.05], [0, 0.05]], 12, wood(0.95)),
        ...[0, 1, 2, 3].flatMap((k) => { const [u, v] = [Math.cos(k * 1.57 + 0.6), Math.sin(k * 1.57 + 0.6)]; return rod([[x + u * 0.17, 0.16, z + v * 0.17, 0.018], [x + u * 0.08, 0.79, z + v * 0.08, 0.018]], 5, DARK); }),
      ];
    }),
  ];
  // Glazing to the roof on the end that faces the ramp and beside the way in: slim frames, and of the glass only the glints
  // on it, since what is behind must show.
  const glazing = (G, s0, s1, bays) => {
    const wide = (s1 - s0) / bays;
    const frame = plain([0.34, 0.35, 0.34]);
    return [
      ...[1.06, 2.12, tall - 0.18].flatMap((y) => G.block(s0, s1, -0.03, -0.005, y, y + 0.035, frame)),
      ...list(bays + 1, (i) => G.block(s0 + i * wide - 0.016, s0 + i * wide + 0.016, -0.03, -0.005, 0.18, tall - 0.14, frame)),
      ...(light ? [] : list(bays, (i) => [[0.18, 0.62, 0.016], [0.34, 0.72, 0.006]].flatMap(([u, v, thick]) => {
        const at = (du, y) => G.at(s0 + (i + du) * wide, -0.012, y);
        return quad(at(u, 1.15), at(u + thick / wide, 1.15), at(v + thick / wide, 2.05), at(v, 2.05), coat([0.78, 0.86, 0.9], 'glass'));
      }))),
    ];
  };
  const glazed = [
    ...glazing(other, 0.1, other.long - 0.1, 3), ...glazing(side, 0.1, side.long - 0.1, 3),
    ...glazing(F, 0.1, F.long * 0.3, 2), ...glazing(F, F.long * 0.62, F.long - 0.1, 3),
  ];
  // Blank plates: one over the way in and a round one stuck to the glass.
  const plates = light ? [] : [
    ...F.block(F.long * 0.4, F.long * 0.52, -0.02, 0.0, tall - 0.34, tall - 0.14, coat([0.86, 0.84, 0.78], 'plaster')),
    ...other.bar([[other.long * 0.5, -0.008, 1.55, 0.17], [other.long * 0.5, 0.006, 1.55, 0.17]], 20, coat([0.9, 0.89, 0.85], 'plaster')),
    ...other.bar([[other.long * 0.5, 0.006, 1.55, 0.17], [other.long * 0.5, 0.008, 1.55, 0.002]], 20, coat([0.9, 0.89, 0.85], 'plaster')),
  ];
  // What is left about: a traffic cone by the way in, an ice box and bottle crates on the deck.
  const about = light ? [] : [
    ...((x, z) => [
      ...box([x - 0.16, 0, z - 0.16], [x + 0.16, 0.04, z + 0.16], coat([0.45, 0.2, 0.08], 'concrete')),
      ...rod([[x, 0.04, z, 0.11], [x, 0.3, z, 0.072]], 14, coat([0.78, 0.33, 0.07], 'plaster')), ...rod([[x, 0.3, z, 0.072], [x, 0.4, z, 0.056]], 14, coat([0.82, 0.8, 0.74], 'plaster')),
      ...rod([[x, 0.4, z, 0.056], [x, 0.62, z, 0.022]], 14, coat([0.78, 0.33, 0.07], 'plaster')),
    ])(F.at(F.long * 0.36, -0.35, 0)[0], F.at(F.long * 0.36, -0.35, 0)[2]),
    ...puff(F.at(F.long - 0.7, -deep + 0.55, 0.45), [0.32, 0.29, 0.32], coat([0.82, 0.84, 0.86], 'plaster'), { e: 0.2 }),
    ...puff(F.at(F.long - 0.7, -deep + 0.55, 0.77), [0.34, 0.045, 0.34], coat([0.18, 0.3, 0.55], 'plaster'), { e: 0.25 }),
    ...[[0.55, 0.16], [0.55, 0.46], [0.98, 0.16]].flatMap(([s, y], k) => {
      const tone = coat([[0.65, 0.12, 0.1], [0.72, 0.55, 0.1], [0.65, 0.12, 0.1]][k], 'plaster');
      return [...[y, y + 0.12, y + 0.24].flatMap((h) => F.block(s, s + 0.38, -deep + 1.75, -deep + 2.05, h, h + 0.05, tone)), ...[s, s + 0.34].flatMap((u) => F.block(u, u + 0.04, -deep + 1.75, -deep + 2.05, y, y + 0.29, tone))];
    }),
  ];
  return [
    ...posts, ...deck, ...rails, ...counter, ...wares, ...glazed, ...plates, ...about,
    ...[F, back].flatMap((G) => G.block(0, G.long, -0.12, -0.02, tall - 0.12, tall + 0.03, wood(0.8))),
    ...roofOver(F, F.long, deep, tall, [0.47, 0.44, 0.4], seed, light),
  ];
};

// The three board huts across from the cross street of the school, each after the photos of 2021. s runs from the end
// by the notice panel (0) to the end toward the kiosk, out is positive toward the street.
const WHITEWASH = [0.86, 0.85, 0.8];
const BARN = [0.27, 0.07, 0.08];
const BARE = [0.47, 0.45, 0.41];
const toward = (color, other, k) => color.map((v, i) => mix(v, other[i], k));
const RUST = [0.45, 0.22, 0.1];
const SAND = [0.66, 0.56, 0.4];

// Upright boards of uneven width, top and foot, some shrunk apart, the paint gone to bare wood in places.
const planks = (F, s0, s1, out, low, high, color, seed, { ragged = 0.07, bare = 0, dirt = shade(color, 0.55), faded } = {}) => {
  const parts = [...F.face(s0, s1, out - 0.03, low, high - ragged - 0.01, DARK)];
  for (let s = s0, i = 0; s < s1 - 0.03; i++) {
    const wide = Math.min(s1 - s, 0.11 + 0.13 * luck(seed + i, 31));
    const gap = luck(seed + i, 32) > 0.82 ? 0.022 : 0.005;
    const [top, foot, proud] = [high - ragged * luck(seed + i, 4), low + 0.05 * luck(seed + i, 8), out + 0.014 * luck(seed + i, 6)];
    const gray = luck(seed + i, 36) < bare ? 0.75 : bare * luck(seed + i, 37);
    parts.push(...F.block(s, s + wide - gap, proud - 0.022, proud, foot, top, coat(toward(shade(color, 0.82 + 0.34 * luck(seed + i, 2)), BARE, gray), 'timber')));
    if (faded && low < 0.5 && luck(seed + i, 38) > 0.35) {
      const from = foot + (top - foot) * (0.45 + 0.35 * luck(seed + i, 39));
      const pale = coat(toward(color, faded, 0.25 + 0.45 * luck(seed + i, 40)), 'timber');
      parts.push(...quad(F.at(s + 0.012, proud + 0.0015, from), F.at(s + wide - gap - 0.012, proud + 0.0015, from + 0.22 * (luck(seed + i, 57) - 0.5)), F.at(s + wide - gap, proud + 0.0015, top), F.at(s, proud + 0.0015, top), pale));
    }
    const worn = foot + (top - foot) * 0.6 * luck(seed + i, 33);
    if (luck(seed + i, 34) > 0.6) {
      const tall = 0.1 + 0.4 * luck(seed + i, 35);
      const bare = coat(color.map((v, j) => mix(v, [0.38, 0.3, 0.2][j], 0.5)), 'timber');
      parts.push(...quad(F.at(s + wide * 0.3, proud + 0.002, worn), F.at(s + wide * 0.48, proud + 0.002, worn + 0.04), F.at(s + wide * 0.62, proud + 0.002, worn + tall), F.at(s + wide * 0.36, proud + 0.002, worn + tall * 0.6), bare));
    }
    if (low < 0.5) {
      const [left, right] = [9, 58].map((k) => foot + 0.07 + 0.26 * luck(seed + i, k));
      parts.push(...quad(F.at(s, proud + 0.003, foot), F.at(s + wide - gap, proud + 0.003, foot), F.at(s + wide - gap, proud + 0.003, right), F.at(s, proud + 0.003, left), coat(dirt, 'timber')));
    }
    s += wide;
  }
  return parts;
};

// Boards laid flat one over another, each course in two lengths that meet at its own place.
// A fence seen from both sides: nothing behind the boards but the joints between them.
const courses = (F, s0, s1, out, low, high, color, seed) => {
  const parts = [];
  for (let y = low, i = 0; y < high - 0.05; i++) {
    const tall = Math.min(high - y, 0.12 + 0.11 * luck(seed + i, 41));
    const joint = s0 + (s1 - s0) * (0.25 + 0.5 * luck(seed + i, 42));
    [[s0 - 0.03 * luck(seed + i, 43), joint], [joint + 0.012, s1 + 0.05 * luck(seed + i, 44)]].forEach(([a, b], k) => {
      const proud = out + 0.018 * luck(seed + i, 45 + k);
      const gray = luck(seed + i, 49 + k) < 0.2 ? 0.7 : 0.4 * luck(seed + i, 59 + k);
      parts.push(...F.block(a, b, proud - 0.025, proud, y, y + tall - 0.012, coat(toward(shade(color, 0.8 + 0.28 * luck(seed + i, 47 + k)), BARE, gray), 'timber')));
    });
    y += tall;
  }
  return parts;
};

// Sheets of roofing laid one over the next, none quite in line, rusted from the low edge up.
const sheets = (F, s0, s1, [out0, y0], [out1, y1], color, seed, light) => {
  if (light) return corrugated(F, s0, s1, [out0, y0], [out1, y1], color, seed, light);
  const count = Math.max(1, Math.round((s1 - s0) / 1.05));
  const wide = (s1 - s0) / count;
  return list(count, (k) => {
    const [sag, slip] = [0.012 * (k % 2) + 0.01 * luck(seed + k, 51), 0.06 * luck(seed + k, 52)];
    const reach = 0.15 + 0.4 * luck(seed + k, 53);
    const mid = [out0 + slip + (out1 - out0 - slip) * reach, y0 + sag + (y1 - y0) * reach];
    const tone = shade(color, 0.82 + 0.32 * luck(seed + k, 54));
    const eaten = tone.map((v, j) => mix(v, RUST[j], 0.3 + 0.65 * luck(seed + k, 55)));
    const n = Math.round((wide + 0.05) / 0.055);
    return list(n, (i) => {
      const [a, b] = [s0 + k * wide + (i * (wide + 0.05)) / n, s0 + k * wide + ((i + 1) * (wide + 0.05)) / n];
      const [ra, rb] = [i, i + 1].map((v) => sag + 0.02 * Math.sin((v / 4) * Math.PI * 2));
      const ragged = 0.07 * luck(seed + k * 40 + i, 56);
      return [
        ...quad(F.at(a, out0 + slip, y0 + ra), F.at(b, out0 + slip, y0 + rb), F.at(b, mid[0] - ragged, mid[1] + rb - sag), F.at(a, mid[0] - ragged, mid[1] + ra - sag), coat(eaten, 'concrete')),
        ...quad(F.at(a, mid[0] - ragged, mid[1] + ra - sag), F.at(b, mid[0] - ragged, mid[1] + rb - sag), F.at(b, out1, y1 + rb), F.at(a, out1, y1 + ra), coat(tone, 'concrete')),
      ];
    });
  });
};

const under = ([out0, y0], [out1, y1], out) => y0 + ((y1 - y0) * (out0 - out)) / (out0 - out1) - 0.05;

const roof = (F, s0, s1, front, back, color, seed, light) => [
  ...sheets(F, s0, s1, front, back, color, seed, light),
  ...F.block(s0 + 0.06, s1 - 0.06, front[0] - 0.14, front[0] - 0.08, front[1] - 0.13, front[1] - 0.03, coat(shade(WEATHERED, 0.65), 'timber')),
  ...(light ? [] : list(Math.floor((s1 - s0) / 0.8) + 1, (i) => {
    const s = s0 + 0.12 + i * ((s1 - s0 - 0.32) / Math.floor((s1 - s0) / 0.8));
    return quad(F.at(s, front[0] - 0.05, under(front, back, front[0] - 0.05)), F.at(s + 0.07, front[0] - 0.05, under(front, back, front[0] - 0.05)), F.at(s + 0.07, -0.05, under(front, back, -0.05)), F.at(s, -0.05, under(front, back, -0.05)), coat(shade(WEATHERED, 0.8), 'timber'));
  })),
];

// A round post as it was cut: thicker at the foot and not quite plumb.
const pole = (F, s, out, high, color, seed, light) => F.bar([
  [s, out, -0.2, 0.075], [s + 0.03 * (luck(seed, 61) - 0.5), out, high * 0.5, 0.062 + 0.01 * luck(seed, 62)], [s + 0.05 * (luck(seed, 63) - 0.5), out, high, 0.055],
], light ? 4 : 8, coat(color, 'timber'));

// Sand drifted against the foot, in an uneven tongue, with dry leaves of the sea almonds over it.
const drift = (F, s0, s1, out, seed) => {
  const n = Math.max(2, Math.round((s1 - s0) / 0.3));
  const reach = (i) => 0.08 + 0.3 * luck(seed + i, 71);
  const rise = (i) => 0.11 + 0.09 * luck(seed + i, 72);
  return [
    ...list(n, (i) => {
      const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
      return quad(F.at(a, out + reach(i), 0.082), F.at(b, out + reach(i + 1), 0.082), F.at(b, out, rise(i + 1)), F.at(a, out, rise(i)), coat(shade(SAND, 0.88 + 0.2 * luck(seed + i, 73)), 'concrete'));
    }),
    ...list(n * 2, (i) => {
      const [s, o, turn] = [s0 + (s1 - s0) * luck(seed + i, 74), out + 0.08 + 0.3 * luck(seed + i, 75), 6.283 * luck(seed + i, 76)];
      const [u, v] = [0.085 * Math.cos(turn), 0.085 * Math.sin(turn)];
      const tone = [[0.55, 0.27, 0.07], [0.42, 0.3, 0.12], [0.5, 0.14, 0.05]][Math.floor(3 * luck(seed + i, 77))];
      return quad(F.at(s - u, o - v, 0.11), F.at(s + v * 0.55, o - u * 0.55, 0.115), F.at(s + u, o + v, 0.135), F.at(s - v * 0.55, o + u * 0.55, 0.115), coat(tone, 'timber'));
    }),
  ];
};

const drum = (F, s, out, color, high = 0.62) => {
  const [x, , z] = F.at(s, out, 0);
  return lathe([x, 0, z], [[0, 0], [0.19, 0], [0.215, high * 0.25], [0.2, high * 0.3], [0.23, high * 0.55], [0.2, high * 0.8], [0.215, high * 0.85], [0.18, high], [0.15, high - 0.03], [0, high - 0.03]], 14, coat(color, 'plaster'));
};

const crate = (F, s, out, y, color) => [
  ...[y, y + 0.12, y + 0.24].flatMap((h) => F.block(s, s + 0.38, out - 0.3, out, h, h + 0.05, coat(color, 'plaster'))),
  ...[s, s + 0.34].flatMap((u) => F.block(u, u + 0.04, out - 0.296, out - 0.004, y, y + 0.29, coat(shade(color, 0.85), 'plaster'))),
];

// The unpainted inside of a hut, dim but never black.
const INSIDE = coat([0.3, 0.21, 0.13], 'timber');

// A wall seen from inside: boards on end with the joints between them, posts, and a rail above door height.
const lining = (G, s0, s1, out, high, holes, seed) => {
  const n = Math.max(1, Math.round((s1 - s0) / 0.21));
  const wide = (s1 - s0) / n;
  const posts = Math.max(1, Math.round((s1 - s0) / 1.2));
  const frame = coat(shade(WEATHERED, 0.6), 'timber');
  return [
    ...pierced(G, s0, s1, out, -0.1, high, holes, INSIDE),
    ...list(n, (i) => pierced(G, s0 + i * wide + 0.008, s0 + (i + 1) * wide - 0.008, out - 0.01, -0.1, high, holes, coat(shade(INSIDE.slice(0, 3), 0.8 + 0.45 * luck(seed + i, 86)), 'timber'))),
    ...list(posts + 1, (i) => {
      const s = s0 + (i * (s1 - s0 - 0.08)) / posts;
      return holes.some((h) => s + 0.08 > h.s && s < h.s + h.wide) ? [] : G.block(s, s + 0.08, out - 0.06, out - 0.01, -0.1, high, frame);
    }),
    ...(high > 2.3 ? G.block(s0, s1, out - 0.045, out - 0.01, 2.18, 2.27, frame) : []),
    // A window's own frame and upright, which the front of it does not give to who looks from inside.
    ...holes.filter((h) => h.low > 0).flatMap((h) => [
      ...[h.low - 0.05, h.high].flatMap((y) => G.block(h.s - 0.05, h.s + h.wide + 0.05, out - 0.05, out - 0.012, y, y + 0.05, frame)),
      ...[h.s - 0.05, h.s + h.wide / 2 - 0.02, h.s + h.wide].flatMap((s, i) => G.block(s, s + (i === 1 ? 0.04 : 0.05), out - 0.045, out - 0.015, h.low, h.high, frame)),
    ]),
  ];
};

// Boards from the top of a wall up to the sheets, with a beam over the joint.
const gable = (G, s0, s1, tall, [h0, h1], color, seed, light) => {
  const top = (s) => mix(h0, h1, (s - s0) / (s1 - s0));
  const panel = (a, b, out, low, paint) => quad(G.at(a, out, low), G.at(b, out, low), G.at(b, out, top(b)), G.at(a, out, top(a)), paint);
  if (light) return panel(s0, s1, 0, tall - 0.1, coat(color, 'timber'));
  const n = Math.max(1, Math.round((s1 - s0) / 0.21));
  const wide = (s1 - s0) / n;
  return [
    ...panel(s0, s1, -0.012, tall - 0.09, INSIDE),
    ...list(n, (i) => panel(s0 + i * wide + 0.008, s0 + (i + 1) * wide - 0.008, 0.018, tall - 0.1, coat(shade(color, 0.72 + 0.5 * luck(seed + i, 88)), 'timber'))),
    ...G.block(s0 - 0.02, s1 + 0.02, -0.07, 0.032, tall - 0.11, tall - 0.035, coat(shade(color, 0.72), 'timber')),
  ];
};

// The sides and the back, seen from the sand.
const shell = (F, s0, s1, deep, tall, eave, color, seed, light) => {
  const corner = (s, out) => { const [x, , z] = F.at(s, out, 0); return [x, z]; };
  return [[corner(s1, 0), corner(s1, -deep)], [corner(s1, -deep), corner(s0, -deep)], [corner(s0, -deep), corner(s0, 0)]]
    .flatMap(([a, b], i) => {
      const G = front(a, b);
      const up = gable(G, 0, G.long, tall, [[eave(0), eave(-deep)], [eave(-deep), eave(-deep)], [eave(-deep), eave(0)]][i], color, seed + i * 60, light);
      if (light) return [...boarded(G, 0, G.long, -0.2, tall, color, seed, light), ...up];
      // Flat boards: nobody stands close enough back here to see their edges.
      const n = Math.max(1, Math.round(G.long / 0.21));
      return [
        ...up,
        // Short of the corners, or the posts' ends would lie in the plane of the next wall's boards.
        ...lining(G, 0.015, G.long - 0.015, -0.03, tall - 0.08, [], seed + i * 60),
        ...list(n, (k) => G.face((k * G.long) / n + 0.008, ((k + 1) * G.long) / n - 0.008, 0, -0.2 + 0.2 * luck(seed + i * 60 + k, 8), tall - 0.06 * luck(seed + i * 60 + k, 4), coat(shade(color, 0.72 + 0.5 * luck(seed + i * 60 + k, 2)), 'timber'))),
      ];
    });
};

const INSIDE_BOARDS = [0.34, 0.24, 0.15];

const porch = ({ a, b, deep, tall, color, seed, light }) => {
  const F = front(a, b);
  const back = -1.3;
  const L = F.long;
  const door = { s: L * 0.52, wide: 1.05 };
  const pane = { s: L * 0.2, wide: 0.95 };
  const [c, d] = [F.at(0, back, 0), F.at(L, back, 0)].map(([x, , z]) => [x, z]);
  const G = front(c, d);
  const [eaves, ridge] = [[0.5, tall + 0.04], [-deep - 0.3, tall + 0.95]];
  const eave = (out) => under(eaves, ridge, out) + 0.03;
  const way = { s: door.s, wide: door.wide, low: -0.1, high: 2.1 };
  const glass = { s: pane.s, wide: pane.wide, low: 1.15, high: 1.95 };
  const wall = light ? G.face(0, L, 0, -0.1, tall, coat(color, 'timber')) : [
    ...lining(G, 0.015, L - 0.015, -0.05, tall - 0.08, [way, glass], seed + 140),
    ...lining(G, door.s, door.s + door.wide, -0.5, 2.1, [], seed + 160),
    ...[door.s - 0.03, door.s + door.wide].flatMap((s) => G.block(s, s + 0.03, -0.51, -0.05, -0.1, 2.12, INSIDE)),
    ...G.block(door.s, door.s + door.wide, -0.51, -0.05, 2.1, 2.12, INSIDE),
    ...planks(G, 0, pane.s, 0, -0.1, tall, color, seed),
    ...planks(G, pane.s, pane.s + pane.wide, 0, -0.1, 1.15, color, seed + 20),
    ...planks(G, pane.s, pane.s + pane.wide, 0, 1.95, tall, color, seed + 30),
    ...planks(G, pane.s + pane.wide, door.s, 0, -0.1, tall, color, seed + 40),
    ...planks(G, door.s, door.s + door.wide, 0, 2.1, tall, color, seed + 60),
    ...planks(G, door.s + door.wide, L, 0, -0.1, tall, color, seed + 70),
    ...planks(G, door.s, door.s + door.wide, -0.45, 0, 2.1, INSIDE_BOARDS, seed + 50),
    // The leaf of the door swung out into the porch.
    ...G.block(door.s + door.wide - 0.04, door.s + door.wide + 0.02, 0.01, 0.72, 0.04, 2.06, coat([0.07, 0.1, 0.24], 'timber')),
    ...G.face(pane.s, pane.s + pane.wide, -0.06, 1.15, 1.95, coat([0.12, 0.17, 0.2], 'glass')),
    ...[pane.s, pane.s + pane.wide / 2 - 0.025, pane.s + pane.wide - 0.05].flatMap((s) => G.block(s, s + 0.05, -0.05, 0.04, 1.15, 1.95, coat([0.7, 0.68, 0.62], 'timber'))),
    ...[1.11, 1.93].flatMap((y) => G.block(pane.s - 0.04, pane.s + pane.wide + 0.04, -0.05, 0.06, y, y + 0.05, coat([0.7, 0.68, 0.62], 'timber'))),
    ...[1.15, 1.55].flatMap((y, row) => [
      ...G.block(door.s + 0.08, door.s + door.wide - 0.3, -0.42, -0.24, y, y + 0.03, coat(shade(WEATHERED, 0.7), 'timber')),
      ...list(4, (i) => {
        const [x, , z] = G.at(door.s + 0.16 + i * 0.14 + 0.03 * luck(seed + i, row), -0.33, 0);
        const tone = [[0.15, 0.32, 0.18], [0.45, 0.24, 0.08], [0.6, 0.62, 0.58]][Math.floor(3 * luck(seed + i, 78 + row))];
        return lathe([x, y + 0.03, z], [[0.04, 0], [0.04, 0.16], [0.012, 0.22], [0.012, 0.27]], 5, coat(tone, 'glass'));
      }),
    ]),
    // A blank board over the way in.
    ...G.block(door.s + 0.06, door.s + door.wide - 0.06, 0.03, 0.05, 2.18, 2.36, coat([0.55, 0.52, 0.45], 'timber')),
  ];
  return [
    ...wall,
    ...gable(G, 0, L, tall, [eave(back), eave(back)], color, seed + 180, light),
    ...shell(F, 0, L, deep, tall, eave, color, seed, light),
    // The side walls of the porch, lined with the same boards, in front of the posts of the wall behind.
    ...(light ? [] : [[[0, 0], [0, back]], [[L, back], [L, 0]]].flatMap((ends, i) => {
      const [u, v] = ends.map(([s, out]) => F.at(s, out, 0)).map(([x, , z]) => [x, z]);
      const H = front(u, v);
      return planks(H, 0.02, H.long - 0.02, 0.115, -0.1, tall - 0.04, color, seed + 110 + i * 20);
    })),
    ...[0.09, L * 0.36, L * 0.68, L - 0.09].flatMap((s, i) => pole(F, s, -0.08, tall + 0.06, shade(WEATHERED, 0.9), seed + i, light)),
    ...roof(F, -0.25, L + 0.3, eaves, ridge, [0.4, 0.37, 0.34], seed, light),
    ...(light ? [] : [
      // The boarded floor of the porch.
      ...list(Math.floor(L / 0.19), (i) => F.block(i * 0.19 + 0.008, i * 0.19 + 0.182, back, 0.02 * luck(seed + i, 64), -0.05, 0.15 + 0.012 * luck(seed + i, 65), coat(shade(WEATHERED, 0.55 + 0.3 * luck(seed + i, 66)), 'timber'))),
      ...planks(F, 0.14, L * 0.3, -0.12, 0.09, 1.02, WHITEWASH, seed + 90),
      ...F.block(0.08, L * 0.31, -0.3, -0.04, 1.02, 1.08, coat(shade(WEATHERED, 1.1), 'timber')),
      ...F.block(L * 0.76, L * 0.93, -1.22, -0.86, 0.42, 0.48, coat(shade(WEATHERED, 1.2), 'timber')),
      ...[L * 0.77, L * 0.9].flatMap((s) => F.block(s, s + 0.05, -1.2, -0.88, 0.09, 0.42, coat(shade(WEATHERED, 0.8), 'timber'))),
      ...crate(F, L * 0.43, -0.85, 0.09, [0.62, 0.12, 0.09]), ...crate(F, L * 0.43, -0.85, 0.38, [0.7, 0.52, 0.1]),
      ...drum(F, L * 0.63, -0.55, [0.1, 0.24, 0.5]),
      ...drift(F, 0.1, L - 0.1, 0.02, seed),
    ]),
  ];
};

const LIMED = { ragged: 0.24, bare: 0.2, dirt: [0.45, 0.4, 0.3] };

// A low wall of flat boards gone over with whitewash, and past it a hut of upright ones under a dark sheet roof.
const whitewash = ({ a, b, deep, tall, seed, light }) => {
  const F = front(a, b);
  const L = F.long;
  const join = L * 0.52;
  const door = { s: join * 0.56, wide: 0.82 };
  const [eaves, ridge] = [[0.44, tall + 0.06], [-deep - 0.25, tall + 0.75]];
  const eave = (out) => under(eaves, ridge, out) + 0.03;
  return [
    ...(light ? [...F.face(0, join, 0, -0.1, tall, coat(WHITEWASH, 'timber')), ...F.face(join, L, -0.12, -0.1, 2.0, coat(WHITEWASH, 'timber'))] : [
      ...lining(F, 0.015, join - 0.015, -0.085, tall - 0.08, [], seed + 140),
      ...planks(F, 0, door.s, 0, -0.1, tall, WHITEWASH, seed, LIMED),
      ...planks(F, door.s + door.wide, join, 0, -0.1, tall, WHITEWASH, seed + 30, LIMED),
      ...planks(F, door.s, door.s + door.wide, -0.035, 0.02, 2.05, shade(WHITEWASH, 0.9), seed + 50),
      ...planks(F, door.s, door.s + door.wide, 0, 2.08, tall, WHITEWASH, seed + 60, LIMED),
      ...[0.55, 1.6].flatMap((y) => F.block(door.s + 0.05, door.s + door.wide - 0.05, -0.03, 0.005, y, y + 0.09, coat(shade(WHITEWASH, 0.8), 'timber'))),
      ...F.block(door.s + door.wide - 0.14, door.s + door.wide - 0.08, -0.02, 0.03, 1.0, 1.14, IRON),
      ...[door.s - 0.07, door.s + door.wide].flatMap((s) => F.block(s, s + 0.07, -0.02, 0.04, 0, 2.12, coat(shade(WEATHERED, 0.6), 'timber'))),
      ...F.block(door.s - 0.07, door.s + door.wide + 0.07, -0.02, 0.045, 2.05, 2.13, coat(shade(WEATHERED, 0.6), 'timber')),
      ...courses(F, join + 0.04, L - 0.06, -0.12, -0.05, 2.0, WHITEWASH, seed + 80),
      ...[join + 0.04, join + (L - join) * 0.5, L - 0.14].flatMap((s, i) => F.block(s, s + 0.09, -0.11, -0.05, -0.2, 2.08 - 0.09 * luck(seed + i, 67), coat(shade(WEATHERED, 0.75), 'timber'))),
      // From behind: posts, two rails and a brace.
      ...[join + 0.1, join + (L - join) * 0.55, L - 0.2].flatMap((s, i) => F.block(s, s + 0.08, -0.215, -0.14, -0.2, 1.93 + 0.06 * luck(seed + i, 63), coat(shade(WEATHERED, 0.85), 'timber'))),
      ...[0.38, 1.55].flatMap((y) => F.block(join + 0.05, L - 0.08, -0.18, -0.142, y, y + 0.09, coat(shade(WEATHERED, 1.05), 'timber'))),
      ...F.bar([[join + 0.16, -0.19, 0.45, 0.028], [join + (L - join) * 0.55, -0.19, 1.55, 0.028]], 4, coat(shade(WEATHERED, 0.95), 'timber')),
    ]),
    ...F.block(-0.02, 0.07, -0.05, 0.035, -0.2, tall, coat(shade(WHITEWASH, 0.85), 'timber')),
    ...F.block(join - 0.05, join + 0.04, -0.05, 0.035, -0.2, tall, coat(shade(WHITEWASH, 0.85), 'timber')),
    ...shell(F, 0, join, deep, tall, eave, WHITEWASH, seed, light),
    // From lower down than the others: these boards end far more ragged, and the lining showed in the notches.
    ...gable(F, 0, join, tall - 0.16, [eave(0), eave(0)], WHITEWASH, seed + 180, light),
    ...roof(F, -0.2, join + 0.2, eaves, ridge, [0.16, 0.19, 0.27], seed + 9, light),
    ...(light ? [] : [
      ...drum(F, join + (L - join) * 0.13, 0.22, [0.1, 0.25, 0.55]),
      ...drum(F, join + (L - join) * 0.44, 0.26, [0.12, 0.11, 0.1], 0.5),
      // A full bag of refuse, knotted at the top.
      ...((x, z) => [
        ...puff([x, 0.2, z], [0.23, 0.2, 0.2], coat([0.12, 0.42, 0.2], 'plaster'), { e: 0.75, around: 14, up: 7, taper: 0.3 }),
        ...rod([[x, 0.38, z, 0.05], [x + 0.03, 0.47, z, 0.015]], 6, coat([0.1, 0.36, 0.17], 'plaster')),
      ])(F.at(join + (L - join) * 0.28, 0.26, 0)[0], F.at(join + (L - join) * 0.28, 0.26, 0)[2]),
      // Boards left over, leaning.
      ...[0, 1, 2].flatMap((i) => F.bar([[L - 0.6 + i * 0.13, 0.18, 0.02, 0.028], [L - 0.56 + i * 0.16, -0.08, 1.35 + 0.3 * luck(seed + i, 68), 0.028]], 4, coat(shade(WEATHERED, 0.8 + 0.2 * i), 'timber'))),
      ...drift(F, 0.1, L - 0.1, 0.02, seed + 11),
    ]),
  ];
};

const WORN = { dirt: [0.2, 0.14, 0.1], faded: [0.55, 0.3, 0.27] };

// The red hut with its small white window, and beside it an open deck on red posts, with the sea seen through.
const redHut = ({ a, b, deep, tall, seed, light }) => {
  const F = front(a, b);
  const L = F.long;
  const join = L * 0.54;
  const pane = { s: join + (L - join) * 0.36, wide: 0.66, low: 1.25, high: 1.95 };
  const white = coat([0.9, 0.89, 0.84], 'timber');
  const [eaves, ridge] = [[0.44, tall + 0.04], [-deep - 0.25, tall + 0.7]];
  const eave = (out) => under(eaves, ridge, out) + 0.03;
  return [
    ...(light ? F.face(join, L, 0, -0.1, tall, coat(BARN, 'timber')) : [
      ...lining(F, join + 0.015, L - 0.015, -0.09, tall - 0.08, [pane], seed + 140),
      ...planks(F, join, pane.s, 0, -0.1, tall, BARN, seed, WORN),
      ...planks(F, pane.s, pane.s + pane.wide, 0, -0.1, pane.low, BARN, seed + 25, WORN),
      ...planks(F, pane.s, pane.s + pane.wide, 0, pane.high, tall, BARN, seed + 35, WORN),
      ...planks(F, pane.s + pane.wide, L, 0, -0.1, tall, BARN, seed + 45, WORN),
      ...F.face(pane.s, pane.s + pane.wide, -0.07, pane.low, pane.high, coat([0.14, 0.2, 0.24], 'glass')),
      ...[0, 0.5, 1].flatMap((t) => F.block(pane.s + t * (pane.wide - 0.06), pane.s + t * (pane.wide - 0.06) + 0.06, -0.06, 0.045, pane.low, pane.high, white)),
      ...[0, 0.5, 1].flatMap((t) => F.block(pane.s - 0.04, pane.s + pane.wide + 0.04, -0.06, t === 0.5 ? 0.035 : 0.065, pane.low + t * (pane.high - pane.low - 0.06), pane.low + t * (pane.high - pane.low - 0.06) + 0.06, white)),
    ]),
    ...[join - 0.02, L - 0.07].flatMap((s) => F.block(s, s + 0.09, -0.05, 0.035, -0.2, tall, coat(shade(BARN, 0.8), 'timber'))),
    ...shell(F, join, L, deep, tall, eave, BARN, seed, light),
    ...gable(F, join, L, tall, [eave(0), eave(0)], BARN, seed + 180, light),
    ...roof(F, join - 0.15, L + 0.15, eaves, ridge, [0.36, 0.2, 0.15], seed + 3, light),
    ...[0.25, join * 0.5, join - 0.3].flatMap((s, i) => [-0.12, -deep * 0.5, -deep + 0.12].flatMap((out, k) => [
      ...pole(F, s, out, tall - 0.42 + 0.1 * k, BARN, seed + i * 3 + k, light),
      // Splashed at the foot.
      ...(light ? [] : F.bar([[s, out, 0.08, 0.08], [s, out, 0.22 + 0.2 * luck(seed + i * 3 + k, 79), 0.073]], 8, coat(WORN.dirt, 'timber'))),
    ])),
    ...roof(F, 0.05, join - 0.1, [0.15, tall - 0.4], [-deep - 0.15, tall + 0.05], [0.33, 0.3, 0.28], seed + 17, light),
    ...(light ? F.block(0, join, -deep, 0, -0.1, 0.12, coat(shade(WEATHERED, 0.7), 'timber'))
      : list(Math.floor(join / 0.17), (i) => F.block(i * 0.17 + 0.008, i * 0.17 + 0.162, -deep, 0.04 * luck(seed + i, 69), 0.06, 0.17, coat(shade(WEATHERED, 0.6 + 0.35 * luck(seed + i, 70)), 'timber')))),
    ...[-0.12, -deep + 0.12].flatMap((out) => F.block(0.25, join - 0.3, out - 0.03, out + 0.03, 0.92, 0.99, coat(shade(BARN, 0.9), 'timber'))),
    ...(light ? [] : [
      ...crate(F, join - 0.85, -0.4, 0.12, [0.1, 0.3, 0.55]),
      ...drift(F, 0.1, L - 0.1, 0.02, seed + 23),
    ]),
  ];
};

// A hut with its front from a to b, the back to the right of that walk. kiosk is open, porch, whitewash and red are
// the three across from the school, the rest are closed boxes.
export const hut = ({ path: [a, b], deep, tall, color, look, sign, light }) => {
  const seed = Math.round(Math.abs(a[0] * 7 + a[1] * 13)) % 97;
  const made = { a, b, deep, tall, color: color ?? (look === 'white' ? WHITE_WALL : WEATHERED), look, sign, seed, light };
  return ({ kiosk, porch, whitewash, red: redHut }[look] ?? closed)(made);
};

// A square post of concrete painted white: corners cut and chipped unevenly, soiled at the foot, set in a lump of footing.
const post = (x, z, seed, color) => {
  const ring = (y, half, k) => [[-1, -0.7], [-0.7, -1], [0.7, -1], [1, -0.7], [1, 0.7], [0.7, 1], [-0.7, 1], [-1, 0.7]]
    .map(([u, v], i) => { const nick = half * (1 - 0.2 * Math.max(0, luck(seed + i, k) - 0.55) * 2.2); return [x + u * nick, y, z + v * nick]; });
  const levels = [[-0.2, 0.092], [0.03, 0.092], [0.13 + 0.06 * luck(seed, 51), 0.09], [0.5, 0.09], [0.78, 0.088], [0.83, 0.078], [0.86, 0.04]];
  const paint = color ? coat(color, 'plaster') : coat([0.88, 0.87, 0.82], 'plaster');
  return [
    ...levels.slice(1).flatMap(([y, half], k) => {
      const [low, high] = [ring(levels[k][0], levels[k][1], k), ring(y, half, k + 1)];
      return list(8, (i) => quad(low[i], low[(i + 1) % 8], high[(i + 1) % 8], high[i], k < 2 ? coat([0.5, 0.42, 0.3], 'concrete') : paint));
    }),
    ...list(8, (i) => { const top = ring(0.86, 0.04, 6); return tri([x, 0.868, z], top[(i + 1) % 8], top[i], paint); }),
    ...rod([[x, -0.06, z, 0.17 + 0.03 * luck(seed, 53)], [x, 0.015, z, 0.14], [x, 0.035, z, 0.1]], 7, coat([0.55, 0.5, 0.42], 'concrete')),
  ];
};
export const posts = ({ path, every = 1.4, color }) => path.slice(1).flatMap((b, i) => {
  const a = path[i];
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / every));
  return list(n + 1, (k) => post(mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), i * 31 + k, color));
});

// A notice board on two steel legs: a framed blank panel with its paint chipped at the edges, the legs footed and soiled.
export const noticeBoard = ({ path: [p], turn = 0, wide = 2.4, tall = 1.7, low = 1.0, color = [0.10, 0.27, 0.62], face = [0.88, 0.88, 0.85] }) => facing([
  ...box([-0.05, low, -wide / 2], [0.05, low + tall, wide / 2], coat(color, 'plaster')),
  ...box([0.05, low + 0.12, -wide / 2 + 0.12], [0.062, low + tall - 0.45, wide / 2 - 0.12], plain(face)),
  ...[low, low + tall - 0.035].flatMap((y) => box([0.05, y, -wide / 2], [0.075, y + 0.035, wide / 2], coat(shade(color, 0.7), 'plaster'))),
  ...[-wide / 2, wide / 2 - 0.035].flatMap((z) => box([0.05, low, z], [0.075, low + tall, z + 0.035], coat(shade(color, 0.7), 'plaster'))),
  ...list(18, (i) => {
    const [z, y] = [(luck(i, 61) - 0.5) * (wide - 0.14), i % 2 ? low + 0.035 : low + tall - 0.035];
    const [w, h] = [0.02 + 0.06 * luck(i, 63), (i % 2 ? 1 : -1) * (0.012 + 0.04 * luck(i, 65))];
    return tri([0.0765, y, z - w], [0.0765, y, z + w], [0.0765, y + h, z + w * (luck(i, 67) - 0.5)], coat([0.42, 0.36, 0.3], 'concrete'));
  }),
  ...[-1, 1].flatMap((side) => {
    const z = side * (wide / 2 - 0.15);
    return [
      ...rod([[-0.02, -0.2, z, 0.042], [-0.02, low + 0.05, z, 0.04]], 10, GALVANIZED),
      ...rod([[-0.02, -0.02, z, 0.046], [-0.02, 0.24 + 0.1 * luck(side, 69), z, 0.045]], 10, MUD),
      ...rod([[-0.02, -0.05, z, 0.16], [-0.02, 0.02, z, 0.13], [-0.02, 0.045, z, 0.07]], 7, coat([0.55, 0.5, 0.42], 'concrete')),
    ];
  }),
], turn, p);

// The barrier of the beach gate: a housing on a bolted base plate with its door, lock and hinge, and the arm in faded bands,
// its post at x, z and the arm reaching toward greater z.
export const barrierAt = (x, z, long) => {
  const yellow = coat([0.8, 0.62, 0.16], 'plaster');
  const n = Math.round(long / 0.3);
  return [
    ...box([x - 0.27, 0.12, z - 0.27], [x + 0.27, 0.145, z + 0.27], IRON),
    ...[-0.22, 0.22].flatMap((dx) => [-0.22, 0.22].flatMap((dz) => rod([[x + dx, 0.14, z + dz, 0.022], [x + dx, 0.175, z + dz, 0.018]], 6, STEEL))),
    ...puff([x, 0.66, z], [0.18, 0.52, 0.18], yellow, { e: 0.12, around: 32, up: 16 }),
    // Splashed mud about the foot.
    ...puff([x, 0.2, z], [0.183, 0.065, 0.183], coat([0.5, 0.42, 0.26], 'concrete'), { e: 0.14, around: 32, up: 6 }),
    // The door on the side toward the lane, sunk in a dark gap, with two hinges and a lock.
    ...box([x + 0.176, 0.28, z - 0.125], [x + 0.182, 0.98, z + 0.125], coat([0.2, 0.16, 0.08], 'concrete')),
    ...box([x + 0.182, 0.295, z - 0.11], [x + 0.19, 0.965, z + 0.11], coat([0.74, 0.58, 0.17], 'plaster')),
    ...[0.38, 0.86].flatMap((y) => rod([[x + 0.192, y, z - 0.118, 0.016], [x + 0.192, y + 0.08, z - 0.118, 0.016]], 8, STEEL)),
    ...rod([[x + 0.19, 0.64, z + 0.075, 0.018], [x + 0.2, 0.64, z + 0.075, 0.016]], 10, STEEL),
    ...puff([x, 1.2, z], [0.2, 0.035, 0.2], coat([0.25, 0.22, 0.18], 'concrete'), { e: 0.25 }),
    ...rod([[x - 0.09, 1.04, z + 0.14, 0.06], [x - 0.09, 1.04, z + 0.23, 0.055]], 12, IRON),
    ...list(n, (i) => rod([[x - 0.09, 1.04 - 0.012 * (i / n), z + 0.2 + (i * long) / n, 0.04], [x - 0.09, 1.04 - 0.012 * ((i + 1) / n), z + 0.2 + ((i + 1) * long) / n, 0.04]], 10,
      coat(shade(i % 2 ? [0.86, 0.85, 0.8] : [0.66, 0.14, 0.1], 0.86 + 0.22 * luck(i, 71)), 'plaster'))),
    ...puff([x - 0.09, 1.028, z + 0.22 + long], [0.05, 0.05, 0.035], RUBBER, { e: 0.5, around: 12, up: 6 }),
  ];
};
