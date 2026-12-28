// The pieces of the Estrada das Galhetas that no other street has: the painted wall that steps down in curves with its gate,
// the concrete box with slots and a railing, banana plants, boulders, the earth track and its puddles.
import { coat, front, luck, shade, tufts } from './detail.js';
import { drift, through, toneOf, washed } from './lane.js';
import { quad, rod, tri } from './shapes.js';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const ease = (t) => t * t * (3 - 2 * t);
// Just over the roads of the map, as the ground of lane.js.
const GROUND = 0.272;

// The height at s of a top given by points, going from each to the next in an easy curve.
export const profile = (tops) => (s) => {
  const i = tops.findIndex(([at]) => at >= s);
  if (i <= 0) return tops[i === 0 ? 0 : tops.length - 1][1];
  const [[a, low], [b, high]] = [tops[i - 1], tops[i]];
  return low + (high - low) * ease((s - a) / (b - a));
};

// A high painted wall. tops gives its height along the way, gate the stretch taken by a gate of planks between brick posts.
// The street is to the left of the way along it.
const sweptwall = ({ path: [a, b], tops, color, gate, brick = [0.55, 0.2, 0.13], seed = 5, light = false }) => {
  const F = front(a, b);
  const high = profile(tops);
  const tone = toneOf(color, { high, seed, foot: 0.7, top: 0.35 });
  const half = 0.13;
  const [from, to] = gate ?? [F.long, F.long];
  const stretches = [[0, from], [to, F.long]].filter(([s0, s1]) => s1 - s0 > 0.1);
  const step = light ? 2 : 0.36;
  const rim = (s0, s1) => {
    const n = Math.max(1, Math.ceil((s1 - s0) / (light ? 1 : 0.25)));
    const way = (out, up, r) => rod(Array.from({ length: n + 1 }, (_, i) => {
      const s = s0 + ((s1 - s0) * i) / n;
      return [...F.at(s, out, high(s) + up), r * (0.9 + 0.2 * luck(seed + i, 3))];
    }), light ? 4 : 6, coat([0.16, 0.2, 0.19], 'concrete'));
    // The molding along the top, dark with mold, and the thin painted bead under it.
    return [...way(0, 0.03, 0.15), ...way(half + 0.01, -0.13, 0.035)];
  };
  const wall = stretches.flatMap(([s0, s1]) => [
    ...[half, -half].flatMap((out) => washed(F, out, high, tone, { from: s0, to: s1, step, rise: light ? 1.4 : 0.34 })),
    ...[s0, s1].flatMap((s) => quad(F.at(s, -half, -0.3), F.at(s, half, -0.3), F.at(s, half, high(s)), F.at(s, -half, high(s)), coat(shade(color, 0.85), 'plaster'))),
    ...rim(s0, s1),
  ]);
  if (!gate) return wall;
  const tall = high((from + to) / 2);
  const panels = 3;
  const span = (to - from) / panels;
  // Each post is brick laid course by course, proud of the wall, under a cap of concrete.
  const post = (s) => [
    ...F.block(s - 0.15, s + 0.15, -0.17, 0.17, -0.3, tall + 0.1, coat([0.62, 0.55, 0.47], 'concrete')),
    ...many(light ? 0 : Math.floor((tall + 0.1) / 0.085), (j) => F.block(s - 0.16, s + 0.16, -0.18, 0.18 + 0.008 * luck(j, 4), j * 0.085 + 0.008, j * 0.085 + 0.077, coat(shade(brick, 0.75 + 0.5 * luck(j, seed)), 'tile'))),
    ...(light ? F.block(s - 0.17, s + 0.17, -0.19, 0.19, -0.3, tall + 0.1, coat(brick, 'tile')) : []),
    ...F.block(s - 0.2, s + 0.2, -0.22, 0.22, tall + 0.1, tall + 0.18, coat([0.4, 0.37, 0.33], 'concrete')),
  ];
  const iron = coat([0.1, 0.16, 0.15], 'concrete');
  return [
    ...wall,
    ...many(panels + 1, (i) => post(from + i * span)),
    ...many(panels, (i) => {
      const [s0, s1] = [from + i * span + 0.16, from + (i + 1) * span - 0.16];
      const n = Math.max(1, Math.round((s1 - s0) / (light ? 0.6 : 0.16)));
      return [
        ...many(n, (k) => {
          const [p, q] = [s0 + ((s1 - s0) * k) / n + 0.006, s0 + ((s1 - s0) * (k + 1)) / n - 0.006];
          return F.block(p, q, -0.03, 0.03 + 0.007 * luck(k, 7 + i), 0.06 + 0.02 * luck(k, i), tall - 0.14 + 0.02 * luck(k, i + 2), coat(shade(color, 0.82 + 0.24 * luck(k, seed + i)), 'timber'));
        }),
        ...[0.35, tall / 2, tall - 0.42].flatMap((y) => F.block(s0, s1, 0.03, 0.05, y, y + 0.06, coat(shade(color, 0.7), 'timber'))),
        ...(light ? [] : [0.5, tall - 0.6].flatMap((y) => F.block(s0 - 0.02, s0 + 0.22, 0.05, 0.065, y, y + 0.035, iron))),
        ...F.block(s0, s1, -0.14, 0.14, tall - 0.12, tall - 0.02, coat([0.18, 0.22, 0.2], 'concrete')),
      ];
    }),
  ];
};

// A box of plastered concrete with a row of narrow slots near its top, a flat roof with a tube railing and rain stains. The
// path is its front, the street to the left of it; it goes back `deep` meters.
const slotbox = ({ path: [a, b], tall = 2.5, deep = 2.4, color = [0.73, 0.66, 0.52], seed = 9, light = false }) => {
  const F = front(a, b);
  const tone = toneOf(color, { high: () => tall, seed, foot: 1.6, top: 1.5 });
  const slots = Array.from({ length: Math.floor((F.long - 0.5) / 0.36) }, (_, i) => ({ s: 0.3 + i * 0.36, wide: 0.13, low: tall - 0.95, high: tall - 0.14 }));
  const wall = [
    ...washed(F, 0, () => tall, tone, { holes: light ? [] : slots, low: -0.3, step: light ? 3 : 0.36, rise: light ? 1.4 : 0.3 }),
    ...(light ? slots.flatMap((h) => F.face(h.s, h.s + h.wide, 0.006, h.low, h.high, coat(shade(color, 0.2), 'concrete'))) : slots.flatMap((h) => [
      ...through(F, h, 0, -0.16, shade(color, 0.7), 0.3),
      ...F.face(h.s, h.s + h.wide, -0.16, h.low, h.high, coat([0.05, 0.05, 0.055], 'concrete')),
    ])),
    ...washed(F, -deep, () => tall, tone, { step: 1.2, rise: 0.6 }),
    ...[0, F.long].flatMap((s) => {
      const side = front([F.at(s, 0, 0)[0], F.at(s, 0, 0)[2]], [F.at(s, -deep, 0)[0], F.at(s, -deep, 0)[2]]);
      return washed(side, 0, () => tall, tone, { step: 0.6, rise: 0.4 });
    }),
    ...F.block(-0.07, F.long + 0.07, -deep - 0.07, 0.07, tall, tall + 0.11, coat(shade(color, 0.72), 'concrete')),
  ];
  const top = tall + 0.11;
  const paint = coat([0.9, 0.91, 0.9], 'clean');
  const corners = [[0.02, 0], [F.long - 0.02, 0], [F.long - 0.02, -deep + 0.05], [0.02, -deep + 0.05], [0.02, 0]];
  const railing = corners.slice(1).flatMap(([s1, o1], i) => {
    const [s0, o0] = corners[i];
    const n = Math.max(1, Math.round(Math.hypot(s1 - s0, o1 - o0) / 1.1));
    return [
      ...[0.52, 1.02].flatMap((y) => rod([[...F.at(s0, o0, top + y), 0.028], [...F.at(s1, o1, top + y), 0.028]], light ? 3 : 7, paint)),
      ...many(n, (k) => {
        const [s, o] = [s0 + ((s1 - s0) * k) / n, o0 + ((o1 - o0) * k) / n];
        return rod([[...F.at(s, o, top - 0.04), 0.03], [...F.at(s, o, top + 1.05), 0.026]], light ? 3 : 7, paint);
      }),
    ];
  });
  return [...wall, ...railing];
};

// One blade of a banana: a midrib that rises and droops, and two halves torn across by the wind into strips.
export const blade = (from, turn, long, lift, wide, color, seed, light) => {
  const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
  const rib = (t) => [from[0] + dx * long * t * 0.82, from[1] + long * (lift * t - (lift * 0.75 + 0.22) * t * t), from[2] + dz * long * t * 0.82];
  const n = light ? 4 : 13;
  const span = (t) => wide * Math.sin(Math.PI * Math.min(0.97, 0.1 + t * 0.9)) ** 0.6;
  const leaf = many(n, (i) => {
    const [t0, t1] = [0.14 + (0.86 * i) / n, 0.14 + (0.86 * (i + 1)) / n];
    return [-1, 1].flatMap((side) => {
      const k = seed * 31 + i * 2 + side;
      // A torn strip hangs lower than its neighbors and leaves a slit beside it.
      const torn = !light && luck(k, 5) < 0.34;
      const slit = torn ? 0.3 : luck(k, 6) < 0.3 ? 0.12 : 0;
      const hang = torn ? 0.25 + 0.3 * luck(k, 7) : 0.05 + 0.14 * t0;
      const out = (t, w) => { const [x, y, z] = rib(t); const reach = w * (0.88 + 0.2 * luck(k, 8)); return [x - dz * side * reach + dx * reach * 0.4, y - reach * hang, z + dx * side * reach + dz * reach * 0.4]; };
      const t = t1 - (t1 - t0) * slit;
      const green = shade(color, 0.85 + 0.3 * luck(k, 9));
      return [
        ...quad(rib(t0), out(t0, span(t0)), out(t, span(t)), rib(t), coat(side > 0 ? green : shade(green, 0.86))),
        ...(luck(k, 10) < 0.08 ? tri(out(t0, span(t0)), out(t, span(t)), out((t0 + t) / 2, span(t) * 1.08), coat([0.5, 0.4, 0.15])) : []),
      ];
    });
  });
  const n2 = light ? 2 : 7;
  const stalk = Array.from({ length: n2 + 1 }, (_, i) => [...rib(i / n2), 0.035 * (1 - (0.85 * i) / n2) + 0.004]);
  return [...rod(stalk, light ? 3 : 5, coat(shade(color, 1.35))), ...leaf];
};
const LEAF = [[0.24, 0.45, 0.1], [0.32, 0.53, 0.12], [0.2, 0.38, 0.09], [0.4, 0.57, 0.14]];
// Banana plants in clumps: a stem of wrapped sheaths, blades spreading from its head and dead ones hanging down it.
const bananas = ({ path, tall = 2.6, seed = 3, light = false }) => path.flatMap(([x, z], c) => many(3, (j) => {
  const k = seed * 101 + c * 7 + j;
  const [px, pz] = [x + (j ? (luck(k, 1) - 0.5) * 1.5 : 0), z + (j ? (luck(k, 2) - 0.5) * 1.5 : 0)];
  const high = tall * [1, 0.68, 0.42][j] * (0.85 + 0.3 * luck(k, 3));
  const [lx, lz] = [(luck(k, 4) - 0.5) * 0.35, (luck(k, 5) - 0.5) * 0.35];
  const head = [px + lx, high, pz + lz];
  const at = (t) => [px + lx * t, -0.15 + (high + 0.15) * t, pz + lz * t];
  const sheath = [[0.3, 0.33, 0.14], [0.37, 0.29, 0.16], [0.44, 0.42, 0.2]];
  return [
    ...many(4, (i) => rod([i / 4, (i + 0.6) / 4, (i + 1) / 4].map((t, m) => [...at(t), (0.11 - 0.055 * t) * (m === 1 ? 1.12 : 1)]), light ? 4 : 8, coat(sheath[(i + j) % 3], 'timber'))),
    ...many(j ? 5 : 8, (i) => blade(head, i * 2.4 + k, high * (0.5 + 0.3 * luck(k + i, 6)) + 0.35, 0.55 + 1 * luck(k + i, 7), 0.24 + 0.16 * luck(k + i, 8), LEAF[(k + i) % LEAF.length], k * 13 + i, light)),
    ...(light ? [] : many(3, (i) => blade([...at(0.72 + 0.08 * i)], i * 2.2 + k, high * 0.38, -0.55, 0.13, [0.48, 0.34, 0.16], k * 17 + i, false))),
  ];
}));

// A rounded rock, lumpy, darker and mossy where the damp stays, half sunk in the ground.
const boulder = ([x, z], r, seed, light) => {
  const [around, up] = light ? [8, 4] : [18, 11];
  const point = (i, j) => {
    const [u, v] = [(i / around) * Math.PI * 2, (j / up) * Math.PI];
    const n = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    const lump = 0.72 + 0.5 * drift(n[0] * 1.7 + seed, n[2] * 1.7 + n[1] * 1.3) + 0.1 * drift(n[0] * 5 + n[1] * 4, n[2] * 5 + seed);
    return [x + n[0] * r * lump * 1.15, r * 0.3 + n[1] * r * lump * 0.75, z + n[2] * r * lump];
  };
  const tone = ([px, py, pz]) => {
    const base = shade([0.5, 0.47, 0.42], 0.75 + 0.45 * drift(px * 3.1 + seed, pz * 3.1 + py * 2));
    return mix(mix(base, [0.22, 0.27, 0.12], Math.max(0, drift(px * 1.6, pz * 1.6 + seed) - 0.45) * 1.7), [0.33, 0.25, 0.16], Math.max(0, 1 - py / (r * 0.35)));
  };
  return many(around, (i) => many(up, (j) => [[point(i, j), point(i + 1, j), point(i + 1, j + 1)], [point(i, j), point(i + 1, j + 1), point(i, j + 1)]].flatMap((three) => {
    const flat = tri(three[0], three[1], three[2], coat([1, 1, 1], 'concrete'));
    three.forEach((p, k) => tone(p).forEach((v, c) => { flat[k * 10 + 6 + c] = v; }));
    return flat;
  })));
};
const boulders = ({ path, size = 0.6, seed = 4, light = false }) => path.flatMap(([x, z], k) => [
  ...boulder([x, z], size * (0.65 + 0.6 * luck(seed + k, 1)), seed + k * 5, light),
  ...many(2, (i) => boulder([x + (luck(k + i, 2) - 0.5) * size * 3, z + (luck(k + i, 3) - 0.5) * size * 3], size * (0.18 + 0.2 * luck(k + i, 4)), seed + k + i, light)),
  ...(light ? [] : tufts(front([x - size, z + size * 0.8], [x + size, z + size * 0.6]), -0.2, 0.2, 14, seed + k, 0.1, 1.5)),
]);

// The places along a way, every `step` meters, with the unit vector to its left.
const stations = (path, step) => path.slice(1).flatMap((b, i) => {
  const a = path[i];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(long / step));
  const last = i === path.length - 2;
  return Array.from({ length: n + (last ? 1 : 0) }, (_, k) => {
    const t = k / n;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, side: [(b[1] - a[1]) / long, -(b[0] - a[0]) / long] };
  });
});

// The earth of a track one car wide: two pale worn ruts, damp between and beside them, broken old concrete showing in
// places, and dark litter and weeds toward the edges, which wander.
const track = ({ path, half = 3.4, seed = 6, y = GROUND }) => {
  const across = 18;
  const rows = stations(path, 0.45).map(({ x, z, side }) => Array.from({ length: across + 1 }, (_, j) => {
    const edge = half * (1 + 0.3 * (drift(x * 0.35 + j, z * 0.35) - 0.5));
    const out = ((j / across) * 2 - 1) * (j === 0 || j === across ? edge : half);
    const [px, pz] = [x + side[0] * out, z + side[1] * out];
    const rut = Math.max(0, 1 - Math.abs(Math.abs(out + 0.35 * (drift(x * 0.1, z * 0.1) - 0.5)) - 0.8) / 0.45);
    const patch = drift(px * 0.9 + seed, pz * 0.9);
    let color = mix([0.45, 0.34, 0.22], [0.66, 0.55, 0.4], rut * (0.6 + 0.6 * drift(px * 2.1, pz * 2.1)));
    color = mix(color, [0.29, 0.23, 0.15], Math.max(0, drift(px * 0.5 + 9, pz * 0.5) - 0.55) * 2.2);
    // The old concrete of the road, in broken pieces.
    if (drift(px * 0.23 + 3, pz * 0.23 + seed) > 0.62 && Math.abs(out) < 2.1) color = shade([0.62, 0.59, 0.52], 0.8 + 0.35 * patch);
    color = mix(color, mix([0.2, 0.24, 0.1], [0.34, 0.26, 0.13], patch), ease(Math.min(1, Math.max(0, (Math.abs(out) - 1.6 - drift(px, pz)) / 0.9))));
    return { at: [px, y + 0.004 * drift(px * 3, pz * 3) - 0.008 * rut, pz], color: shade(color, 0.86 + 0.28 * drift(px * 5.3, pz * 5.3)) };
  }));
  return rows.slice(1).flatMap((row, i) => many(across, (j) => {
    const [p, q, r, s] = [rows[i][j], rows[i][j + 1], row[j + 1], row[j]];
    return [[p, q, r], [p, r, s]].flatMap((three) => {
      const [a, b, c] = three.map((v) => v.at);
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0 ? three : [three[0], three[2], three[1]];
      const flat = tri(up[0].at, up[1].at, up[2].at, coat([1, 1, 1], 'earth'));
      up.forEach((v, k) => v.color.forEach((value, n) => { flat[k * 10 + 6 + n] = value; }));
      return flat;
    });
  }));
};

// Puddles left by the rain: the sky in the middle of each, muddy water toward its ragged edge and wet earth around.
const puddles = ({ path, size = 0.7, seed = 8, y = GROUND }) => path.flatMap(([x, z], k) => {
  const n = 26;
  const turn = luck(seed + k, 1) * Math.PI;
  const r = size * (0.6 + 0.8 * luck(seed + k, 2));
  const ring = (scale, up) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const wobble = 0.55 + 0.9 * drift(Math.cos(a) * 2 + seed + k, Math.sin(a) * 2);
    const [u, v] = [Math.cos(a) * r * wobble * scale * 1.5, Math.sin(a) * r * wobble * scale * 0.75];
    return [x + u * Math.cos(turn) - v * Math.sin(turn), y + up, z + u * Math.sin(turn) + v * Math.cos(turn)];
  });
  const [mud, rim, inner] = [ring(1.45, 0.012), ring(1, 0.016), ring(0.55, 0.018)];
  const colors = { mud: [0.3, 0.23, 0.14], rim: [0.33, 0.28, 0.2], inner: [0.45, 0.52, 0.55], heart: [0.55, 0.66, 0.76] };
  // A triangle of ground turned to look up, each corner its own color.
  const lying = (three, paint) => {
    const up = tri(...three.map(([p]) => p), paint)[4] > 0 ? three : [three[0], three[2], three[1]];
    const flat = tri(...up.map(([p]) => p), paint);
    up.forEach(([, c], m) => c.forEach((value, q) => { flat[m * 10 + 6 + q] = value; }));
    return flat;
  };
  const band = (a, b, ca, cb) => many(n, (i) => {
    const j = (i + 1) % n;
    return [[[a[i], ca], [a[j], ca], [b[j], cb]], [[a[i], ca], [b[j], cb], [b[i], cb]]].flatMap((three) => {
      return lying(three, coat([1, 1, 1]));
    });
  });
  const heart = [x, y + 0.019, z];
  return [...band(mud, rim, colors.mud, colors.rim), ...band(rim, inner, colors.rim, colors.inner),
    ...many(n, (i) => lying([[inner[i], colors.heart], [inner[(i + 1) % n], colors.heart], [heart, colors.heart]], coat(colors.heart)))];
});

export const GALHETAS = { sweptwall, slotbox, bananas, boulders };
export const GALHETAS_LIGHTENS = ['sweptwall', 'slotbox', 'bananas', 'boulders'];
export const GALHETAS_FLOOR = { track, puddles };
