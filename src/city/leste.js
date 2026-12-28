// The pieces of the road past the last bend that no other street has: the water tank on its column and the traveler's palm.
import { coat, front, lathe, luck, shade } from './detail.js';
import { blade } from './galhetas.js';
import { toneOf, washed } from './lane.js';
import { rod } from './shapes.js';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

const MASONRY = [0.72, 0.7, 0.62];
const TANK = [0.17, 0.21, 0.27];
const PIPE = [0.86, 0.86, 0.82];
const IRON = [0.2, 0.18, 0.16];
const RUST = [0.42, 0.24, 0.12];

// A shallow round tank on a square column, as behind the hedge of the dead end: a slab under it, a ribbed drum with a
// domed lid faded on top, a white pipe up one face and an iron ladder up another.
const watertank = ({ path: [[x, z]], tall = 4.2, turn = 0, seed = 5, light = false }) => {
  const a = (turn * Math.PI) / 180;
  const [ux, uz] = [Math.cos(a), Math.sin(a)];
  const at = (s, o, y) => [x + ux * s - uz * o, y, z + uz * s + ux * o];
  const flat = (p) => [p[0], p[2]];
  const half = 0.22;
  const corners = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([s, o]) => flat(at(s, o, 0)));
  const tone = toneOf(MASONRY, { high: () => tall, seed, foot: 1.6, top: 2 });
  const column = corners.flatMap((c, i) => washed(front(c, corners[(i + 1) % 4]), 0, () => tall, tone, { low: -0.3, step: light ? 1 : 0.15, rise: light ? 1.4 : 0.26 }));
  const slab = (r, y0, y1, color) => {
    const F = front(flat(at(-r, 0, 0)), flat(at(r, 0, 0)));
    return F.block(0, 2 * r, -r, r, y0, y1, coat(color, 'concrete'));
  };
  const sides = light ? 9 : 22;
  const [foot, lid] = [tall + 0.24, tall + 0.96];
  const paint = (k) => coat(shade(TANK, k), 'concrete');
  const drum = [
    ...lathe(at(0, 0, foot), [[0, 0], [0.66, 0], [0.69, 0.04], [0.76, 0.68], [0.76, 0.72]], sides, paint(1)),
    ...(light ? [] : [0.2, 0.44].flatMap((up) => lathe(at(0, 0, foot + up), [[0.69 + up * 0.1, 0], [0.73 + up * 0.1, 0.025], [0.69 + up * 0.1, 0.05]], sides, paint(1.2)))),
    // The sun has chalked the lid.
    ...lathe(at(0, 0, lid), [[0.8, 0], [0.8, 0.05], [0.68, 0.1], [0.3, 0.17], [0.12, 0.18], [0.12, 0.24], [0, 0.25]], sides, paint(1.7)),
  ];
  const pipe = (path, r, color) => rod(path.map((p) => [...p, r]), light ? 4 : 7, coat(color));
  const out = half + 0.07;
  const water = [
    ...pipe([at(out, 0.1, -0.1), at(out, 0.1, tall + 0.14), at(0.62, 0.1, tall + 0.2), at(0.66, 0.1, tall + 0.62)], 0.032, PIPE),
    ...(light ? [] : [0.5, 1.7, 2.9, tall - 0.2].flatMap((y) => pipe([at(half - 0.01, 0.1, y), at(out + 0.04, 0.1, y)], 0.012, IRON))),
    // The overflow, a stub from the rim with its drip stain down the column.
    ...pipe([at(-0.6, -0.14, tall + 0.82), at(-0.9, -0.14, tall + 0.8), at(-0.91, -0.14, tall + 0.62)], 0.025, PIPE),
  ];
  const step = -half - 0.13;
  const ladder = [
    ...[-0.19, 0.19].flatMap((s) => [
      ...pipe([at(s, step, -0.1), at(s, step, tall + 0.2), at(s, -0.8, tall + 0.5), at(s, -0.82, tall + 1.15)], 0.018, IRON),
      ...(light ? [] : [0.3, 1.9, 3.5].flatMap((y) => pipe([at(s, -half + 0.01, y), at(s, step, y)], 0.012, RUST))),
    ]),
    ...(light ? [] : many(Math.floor(tall / 0.29), (i) => pipe([at(-0.19, step, 0.28 + i * 0.29), at(0.19, step, 0.28 + i * 0.29)], 0.012, luck(seed, i) > 0.6 ? RUST : IRON))),
  ];
  // Rust weeping from under the slab, each run its own length.
  const runs = light ? [] : many(9, (i) => {
    const face = i % 4;
    const F = front(corners[face], corners[(face + 1) % 4]);
    const s = 0.05 + 0.34 * luck(seed + i, 3);
    const low = tall - 0.2 - 1.3 * luck(seed + i, 4) ** 2;
    return rod([[...F.at(s, 0.006, tall), 0.014], [...F.at(s + 0.01, 0.006, low), 0.003]], 3, coat(shade(RUST, 0.8 + 0.6 * luck(seed + i, 5))));
  });
  return [...column, ...slab(0.62, tall, tall + 0.14, shade(MASONRY, 0.8)), ...slab(0.82, tall + 0.14, tall + 0.24, shade(MASONRY, 0.9)), ...drum, ...water, ...ladder, ...runs];
};

const GREENS = [[0.24, 0.43, 0.11], [0.3, 0.5, 0.13], [0.2, 0.37, 0.1], [0.36, 0.52, 0.15]];

// One leaf of the banana stood in the plane of the fan: rolled so that its halves lie in it, lifted to its angle and
// turned to the plane's heading. Its normals go round with it.
const stood = (points, lift, heading, from, flip, long) => {
  const [cl, sl, ch, sh] = [Math.cos(lift), Math.sin(lift), Math.cos(heading), Math.sin(heading)];
  const turned = (x, y, z) => {
    const [x1, y1, z1] = [x, flip * z, -flip * y];
    const [x2, y2] = [x1 * cl - y1 * sl, x1 * sl + y1 * cl];
    return [x2 * ch - z1 * sh, y2, x2 * sh + z1 * ch];
  };
  const out = points.slice();
  for (let i = 0; i < points.length; i += 10) {
    const p = turned(points[i], points[i + 1], points[i + 2]);
    // A leaf lying near level sags under its own weight.
    const sag = 0.16 * long * (Math.hypot(points[i], points[i + 2]) / long) ** 2 * cl * cl;
    out.splice(i, 6, from[0] + p[0], from[1] + p[1] - sag, from[2] + p[2], ...turned(points[i + 3], points[i + 4], points[i + 5]));
  }
  return out;
};

// The traveler's palm: a ringed trunk and, at its head, leaves like a banana's on long stalks, all spread in one flat fan,
// their sheaths crossing at the foot of it. turn is the heading of the fan's plane in degrees.
const ravenala = ({ path, tall = 2.6, turn = 0, seed = 7, light = false }) => path.flatMap(([x, z], k) => {
  const heading = (turn * Math.PI) / 180;
  const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
  const n = seed * 131 + k;
  const high = tall * (0.85 + 0.3 * luck(n, 1));
  const rings = light ? 4 : Math.ceil(high / 0.16);
  const trunk = rod(Array.from({ length: rings + 1 }, (_, i) => [x, -0.2 + ((high + 0.2) * i) / rings, z, (0.17 - 0.04 * (i / rings)) * (i % 2 ? 1.1 : 0.96)]), light ? 5 : 10, coat([0.36, 0.3, 0.2], 'timber'));
  const count = light ? 11 : 17;
  return [...trunk, ...many(count, (i) => {
    const lift = -0.2 + (3.54 * i) / (count - 1) + 0.1 * (luck(n + i, 2) - 0.5);
    const [cl, sl] = [Math.cos(lift), Math.sin(lift)];
    const along = (r, up = 0, side = 0) => [x + ux * cl * r - uz * side, high + up + sl * r, z + uz * cl * r + ux * side];
    const stalk = 1 + 0.45 * Math.max(0, sl) + 0.2 * luck(n + i, 3);
    const long = 1.25 + 0.55 * luck(n + i, 4);
    const green = GREENS[(n + i) % GREENS.length];
    // Each sheath clasps the one above from the other side, which draws the chevrons under the fan.
    const sheath = rod([[...along(0, -0.55 + 0.05 * (i % 2), (i % 2 ? 1 : -1) * 0.07), 0.07], [...along(0.45, -0.15), 0.055], [...along(stalk), 0.022]], light ? 4 : 7, coat(shade([0.4, 0.45, 0.19], 0.8 + 0.4 * luck(n + i, 5))));
    const leaf = blade([0, 0, 0], 0, long, 0.12, 0.27 + 0.1 * luck(n + i, 6), green, n * 17 + i, light);
    return [...sheath, ...stood(leaf, lift, heading, along(stalk - 0.05), i % 2 ? 1 : -1, long)];
  })];
});

export const LESTE = { watertank, ravenala };
export const LESTE_LIGHTENS = ['watertank', 'ravenala'];
