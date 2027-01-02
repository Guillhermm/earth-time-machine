// The pieces of the Estrada das Galhetas that no other street has: the painted wall that steps down in curves with its gate,
// the concrete box with slots and a railing, banana plants, boulders, the earth track and its puddles.
import { BANK, STREWN, coat, front, litter, luck, shade, tufts } from './detail.js';
import { drift, through, toneOf, washed } from './lane.js';
import { plain, quad, rod, tri } from './shapes.js';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const ease = (t) => t * t * (3 - 2 * t);
// Just over the roads of the map, as the ground of lane.js.
const GROUND = 0.272;
// Just over the terrain, where the banked edges of a floor end.
const LAID_ON = 0.005;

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
    // Broken rock, not a ball: one slow swell and hollow and a rough face over it, flattened where it split.
    const lump = Math.min(1.02, 0.5 + 0.85 * drift(n[0] * 2.1 + seed, n[2] * 2.1 + n[1] * 1.6) + 0.28 * drift(n[0] * 5 + n[1] * 4, n[2] * 5 + seed));
    return [x + n[0] * r * lump * 1.15, r * 0.3 + n[1] * r * lump * 0.75, z + n[2] * r * lump];
  };
  const tone = ([px, py, pz]) => {
    const base = shade([0.5, 0.47, 0.42], 0.75 + 0.45 * drift(px * 3.1 + seed, pz * 3.1 + py * 2));
    return mix(mix(base, [0.22, 0.27, 0.12], Math.max(0, drift(px * 1.6, pz * 1.6 + seed) - 0.45) * 1.7), [0.33, 0.25, 0.16], Math.max(0, 1 - py / (r * 0.35)));
  };
  return many(around, (i) => many(up, (j) => [[point(i, j), point(i + 1, j), point(i + 1, j + 1)], [point(i, j), point(i + 1, j + 1), point(i, j + 1)]].flatMap((three) => {
    const flat = tri(three[0], three[1], three[2], coat([1, 1, 1], 'boulder'));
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

// A triangle of ground turned to look up, each corner with its own color and, where given, its own share of cover: a
// corner with a share is beaten sand that thins out in grains over what lies under it.
const lying = (three) => {
  const [a, b, c] = three.map((v) => v.at);
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0 ? three : [three[0], three[2], three[1]];
  const flat = tri(up[0].at, up[1].at, up[2].at, coat([1, 1, 1], 'earth'));
  up.forEach((v, k) => {
    flat.splice(k * 10 + 3, 3, 0, 1, 0);
    v.color.forEach((value, n) => { flat[k * 10 + 6 + n] = value; });
    if (v.share !== undefined) flat[k * 10 + 9] = STREWN.soil + v.share * 0.98;
  });
  return flat;
};

// The earth of a track one car wide: gray beige where it is packed, two paler ruts, broken old concrete showing in
// places and dead leaves lying on it, reddish only toward the sides. Its edges, and the ends asked to fade, thin out in
// grains instead of stopping at a line. on is what a fading end lies on: the bare ground, or a floor or asphalt that runs
// on past it, no wider to each side than past at the far end: what stands out of that comes down to the ground.
// Under its puddles (hollows: where and how far) the road sinks, so that it cannot cut through their water.
// How deep the road lies under a puddle at a place: all of it under the water, none of it a step outside.
const HOLLOW = 0.035;
const sinkOf = (hollows) => (x, z) => hollows.reduce((deep, [hx, hz, reach]) => Math.max(deep, HOLLOW * ease(Math.min(1, Math.max(0, (reach + 0.7 - Math.hypot(x - hx, z - hz)) / 0.7)))), 0);
// Where the water of the puddles of a street lies and how far it reaches.
export const hollowsOf = (items) => items.filter((i) => i.kind === 'puddles').flatMap(({ path, size = 0.7, seed = 8 }) => path.map(([x, z], k) => [x, z, radiusOf(size, seed + k) * 2.2]));
const track = ({ path, half = 3.4, seed = 6, y = GROUND, fade = [false, false], on = LAID_ON, past = Infinity, hollows = [], woods = Infinity, light = false }) => {
  const across = 12;
  const sunk = sinkOf(hollows);
  const along = stations(path, 0.5);
  const RUN = 7;
  const shareAt = (i) => Math.min(fade[0] ? i / RUN : 1, fade[1] ? (along.length - 1 - i) / RUN : 1, 1);
  const rows = along.map(({ x, z, side }, i) => {
    const edge = (j) => half * (1 + 0.34 * (drift(x * 0.6 + j, z * 0.6) - 0.5));
    const at = (out) => {
      const [px, pz] = [x + side[0] * out, z + side[1] * out];
      const rut = Math.max(0, 1 - Math.abs(Math.abs(out + 0.35 * (drift(x * 0.1, z * 0.1) - 0.5)) - 0.8) / 0.45);
      const patch = drift(px * 0.9 + seed, pz * 0.9);
      let color = mix([0.41, 0.37, 0.3], [0.58, 0.55, 0.47], rut * (0.6 + 0.6 * drift(px * 2.1, pz * 2.1)));
      color = mix(color, [0.28, 0.25, 0.2], Math.max(0, drift(px * 0.5 + 9, pz * 0.5) - 0.55) * 2.2);
      // Past woods, in meters along the way, the way is brown earth: no concrete is left, which read as asphalt in the shade.
      const wooded = ease(Math.min(1, Math.max(0, (i * 0.5 - woods) / 12)));
      // The old concrete of the road, in broken pieces.
      // Worn unevenly into the earth, so that no piece ends on a straight side.
      const whole = ease(Math.min(1, Math.max(0, (drift(px * 0.23 + 3, pz * 0.23 + seed) - 0.6 + 0.2 * (drift(px * 1.9, pz * 1.9 + seed) - 0.5)) / 0.08)));
      const within = ease(Math.min(1, Math.max(0, (1.7 + 2.2 * (drift(px * 0.8 + 7, pz * 0.8) - 0.5) - Math.abs(out)) / 0.8)));
      color = mix(color, shade([0.6, 0.58, 0.53], 0.85 + 0.25 * patch), wooded ? 0 : whole * within * (0.45 + 0.55 * drift(px * 1.3 + 5, pz * 1.3)));
      color = mix(color, mix([0.39, 0.27, 0.17], [0.23, 0.24, 0.12], patch), ease(Math.min(1, Math.max(0, (Math.abs(out) - (half - 1.8) - drift(px, pz)) / 0.9))));
      color = mix(color, shade([0.38, 0.28, 0.17], 0.8 + 0.4 * patch), wooded);
      return { at: [px, y + 0.004 * drift(px * 3, pz * 3) - 0.008 * rut - sunk(px, pz), pz], color: shade(color, 0.86 + 0.28 * drift(px * 5.3, pz * 5.3)) };
    };
    const share = shareAt(i);
    // The floor stands a step over the bare ground, so where it thins out it is banked down to it, or it would hang there.
    const banked = (v, part, to = LAID_ON) => ({ ...v, at: [v.at[0], to + (v.at[1] - to) * part, v.at[2]] });
    // A fading end gives out in tongues, some corners sooner than others: by the row alone it stopped on a straight line.
    const frayed = (v, base) => ({ ...v, share: base <= 0 || base >= 1 ? base : Math.min(1, Math.max(0, base + 1.8 * (drift(v.at[0] * 0.9, v.at[2] * 0.9) - 0.5))) });
    const inner = Array.from({ length: across + 1 }, (_, j) => {
      const out = ((j / across) * 2 - 1) * (j === 0 || j === across ? edge(j) : half * 0.94);
      const v = frayed(at(out), share);
      return banked(v, Math.min(1, v.share * 2), i * 2 > along.length && Math.abs(out) > past ? LAID_ON : on);
    });
    const fringe = [-1, 1].map((way) => {
      const from = edge(way < 0 ? 0 : across);
      const reach = 0.45 + 0.5 * drift(x * 1.7 + way, z * 1.7);
      return [0.5, 1].map((part, k) => banked(at(way * (from + reach * part)), Math.min(BANK[k + 1].up, share)));
    });
    return { inner, fringe, share };
  });
  const quadOf = (p, q, r, t) => [...lying([p, q, r]), ...lying([p, r, t])];
  return rows.slice(1).flatMap((row, i) => {
    const was = rows[i];
    const thin = was.share < 1 || row.share < 1;
    // Where the whole width is full cover the corners carry no share: the floor there is plain ground.
    const held = ({ share, ...v }) => (thin ? { ...v, share } : v);
    return [
      ...many(across, (j) => quadOf(held(was.inner[j]), held(was.inner[j + 1]), held(row.inner[j + 1]), held(row.inner[j]))),
      ...[0, 1].flatMap((k) => {
        const [a, b] = [was, row].map((r) => [r.inner[k * across], ...r.fringe[k]].map((v, j) => ({ ...v, share: r.inner[k * across].share * BANK[j].cover })));
        return [0, 1].flatMap((j) => quadOf(a[j], a[j + 1], b[j + 1], b[j]));
      }),
      // Dead leaves, seen as lying flat as the ground.
      ...(light || y > 0.275 ? [] : litter([along[i].x, along[i].z], half, 5, seed * 7 + i, y + 0.006, 0.4).map((v, k) => (k % 10 === 3 || k % 10 === 5 ? 0 : k % 10 === 4 ? 1 : v))),
    ];
  });
};

// Puddles left by the rain: dark still water with a little of the sky in patches, inside a shore that wanders, and wet
// earth around it that thins out into the ground.
// The longest step from the edge of a puddle to its middle in one face.
const STEP = 0.35;
const between = (a, b, t) => (t === 0 ? a : t === 1 ? b
  : { at: mix(a.at, b.at, t), color: mix(a.color, b.color, t), ...(a.share !== undefined && { share: a.share + (b.share - a.share) * t }) });
const radiusOf = (size, n) => size * (0.5 + 0.7 * luck(n, 2));
// Wet ground around the water, from the outer edge in: darker than what it lies on, over the worn road or over bare
// brown earth (the ones listed in brown).
const WET = {
  worn: [[0.36, 0.32, 0.24], [0.3, 0.27, 0.2], [0.26, 0.23, 0.17]],
  brown: [[0.33, 0.24, 0.14], [0.26, 0.18, 0.1], [0.21, 0.15, 0.09]],
};
const puddles = ({ path, size = 0.7, seed = 8, y = GROUND, brown = [] }) => path.flatMap(([x, z], k) => {
  const n = 40;
  const turn = luck(seed + k, 1) * Math.PI;
  const r = radiusOf(size, seed + k);
  const ring = (scale, up, paint, share) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    // Broad, shallow bays: sharp lobes read as a star.
    const wobble = 0.72 + 0.45 * drift(Math.cos(a) * 1.1 + seed + k, Math.sin(a) * 1.1) + 0.07 * drift(Math.cos(a) * 5 + k, Math.sin(a) * 5 + seed);
    const [u, v] = [Math.cos(a) * r * wobble * scale * 1.5, Math.sin(a) * r * wobble * scale * 0.75];
    const at = [x + u * Math.cos(turn) - v * Math.sin(turn), y + up, z + u * Math.sin(turn) + v * Math.cos(turn)];
    return { at, color: shade(paint, 0.85 + 0.35 * drift(at[0] * 6, at[2] * 6)), ...(share !== undefined && { share }) };
  });
  // The water and the road under it are draped on a ground that folds, each by its own corners: faces longer than a hand
  // or two cut through one another there, and the road showed through the water in the shape of a star.
  const band = (a, b) => {
    const steps = Math.ceil(Math.hypot(a[0].at[0] - b[0].at[0], a[0].at[2] - b[0].at[2]) / STEP) || 1;
    const rows = Array.from({ length: steps + 1 }, (_, k) => a.map((v, i) => between(v, b[i], k / steps)));
    return rows.slice(1).flatMap((next, k) => many(n, (i) => [...lying([rows[k][i], rows[k][(i + 1) % n], next[(i + 1) % n]]), ...(next[i].at === next[(i + 1) % n].at ? [] : lying([rows[k][i], next[(i + 1) % n], next[i]]))]));
  };
  // The wet rim takes the tone of the road as it goes out, so that no line shows where it ends.
  const wet = WET[brown.includes(k) ? 'brown' : 'worn'];
  const [outer, halo, damp] = [ring(2.5, 0.019, wet[0], 0), ring(1.75, 0.02, wet[1], 0.6), ring(1.2, 0.021, wet[2], 1)];
  const [mud, shore, middle] = [ring(1.2, 0.021, wet[2]), ring(0.9, 0.023, brown.includes(k) ? [0.18, 0.14, 0.09] : [0.22, 0.2, 0.16]), ring(0.45, 0.024, [0.24, 0.26, 0.24])];
  const heart = Array(n).fill({ at: [x, y + 0.025, z], color: [0.27, 0.3, 0.29] });
  return [...band(outer, halo), ...band(halo, damp), ...band(mud, shore), ...band(shore, middle), ...band(middle, heart)];
});

// One leaf bent along its midrib, from its foot toward a way it points, its sides lifted or dropped by fold: flat cards
// of one size in one plane read as paper.
const folded = (foot, way, side, long, wide, fold, paint) => {
  const at = (t, out) => [0, 1, 2].map((k) => foot[k] + way[k] * long * t + side[k] * wide * out - (k === 1 ? fold * wide * Math.abs(out) : 0));
  const tip = at(1, 0);
  const mid = at(0.45, 0);
  return [...tri(foot, at(0.4, 1), mid, paint), ...tri(mid, at(0.4, 1), tip, paint), ...tri(foot, mid, at(0.4, -1), shade(paint.slice(0, 3), 0.82).concat(0)), ...tri(mid, tip, at(0.4, -1), shade(paint.slice(0, 3), 0.82).concat(0))];
};
export const aim = (turn, rise) => [Math.cos(turn) * Math.cos(rise), Math.sin(rise), Math.sin(turn) * Math.cos(rise)];

// A clump of red cordylines: ringed canes, each under a head of long folded leaves, the young ones upright and red, the
// old ones hanging and going to green and brown.
const cordyline = ({ path: [[x, z]], tall = 4.2, seed = 12, light = false }) => many(5, (c) => {
  const n = seed * 61 + c * 7;
  const turn = c * 2.4 + luck(n, 1);
  const high = tall * (c === 0 ? 0.92 : 0.45 + 0.4 * luck(n, 2));
  const lean = 0.15 + 0.35 * luck(n, 3);
  const at = (t) => [x + Math.cos(turn) * (0.08 + lean * t * t), high * t, z + Math.sin(turn) * (0.08 + lean * t * t)];
  const cane = rod([-0.04, 0.35, 0.7, 1].map((t) => [...at(t), 0.04 - 0.018 * Math.max(0, t)]), light ? 3 : 6, coat([0.42, 0.37, 0.28], 'timber'));
  const scars = light ? [] : many(Math.floor(high / 0.11), (j) => {
    const p = at((j * 0.11) / high);
    return rod([[p[0], p[1], p[2], 0.044 - (0.018 * j * 0.11) / high], [p[0], p[1] + 0.018, p[2], 0.04 - (0.018 * j * 0.11) / high]], 6, coat([0.28, 0.23, 0.17], 'timber'));
  });
  const top = at(1);
  const leaves = many(light ? 14 : 34, (i) => {
    const m = n * 53 + i;
    const age = i / (light ? 14 : 34);
    const a = i * 2.4 + luck(m, 4);
    const rise = 1.35 - 2 * age + 0.4 * (luck(m, 5) - 0.5);
    const color = shade(age > 0.72 ? mix([0.17, 0.27, 0.09], [0.35, 0.22, 0.1], luck(m, 6) * 0.7) : luck(m, 7) < 0.22 ? [0.2, 0.31, 0.11] : mix([0.56, 0.08, 0.16], [0.3, 0.05, 0.09], luck(m, 8)), 0.8 + 0.4 * luck(m, 9));
    const long = 0.36 + 0.28 * luck(m, 10);
    const foot = [top[0], top[1] - 0.3 * age, top[2]];
    const half = long * 0.55;
    const way = aim(a, rise);
    const side = [-Math.sin(a), 0, Math.cos(a)];
    // In two lengths, the outer one bent further down.
    const knee = foot.map((v, k) => v + way[k] * half);
    return [...folded(foot, way, side, half * 1.25, 0.04 + 0.02 * luck(m, 11), -0.7, plain(color)), ...folded(knee, aim(a, rise - 0.45 - 0.4 * luck(m, 12)), side, half, 0.035 + 0.02 * luck(m, 13), -0.5, plain(color))];
  });
  return [...cane, ...scars, ...leaves];
});

// A leaf with a rounded outline, cupped along its midrib and turned to face a way of its own.
export const leaflet = (foot, way, side, long, wide, paint) => {
  const at = (t, out) => [0, 1, 2].map((k) => foot[k] + way[k] * long * t + side[k] * wide * out - (k === 1 ? 0.22 * wide * Math.abs(out) : 0));
  const half = shade(paint.slice(0, 3), 0.86).concat(0);
  const tip = at(1, 0);
  return [1, -1].flatMap((hand) => {
    const rim = [at(0.18, 0.7 * hand), at(0.48, hand), at(0.78, 0.68 * hand), tip];
    return rim.slice(1).flatMap((q, i) => tri(foot, rim[i], q, hand > 0 ? paint : half));
  });
};

// Climbers heaped on the crest of a wall, with tails that hang over its face, above everything a hand behind it. back is
// the side of the way they grow on: below the top no leaf comes nearer the wall than a hand, so none shows through it.
const climber = ({ path, top = 1.75, back = 1, seed = 4, light = false }) => many(path.length - 1, (k) => {
  const [a, b] = [path[k], path[k + 1]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const [nx, nz] = [-uz * back, ux * back];
  const place = (s, off, y) => [a[0] + ux * s + nx * off, y, a[1] + uz * s + nz * off];
  const kept = (mesh) => {
    for (let i = 0; i < mesh.length; i += 10) {
      const d = (mesh[i] - a[0]) * nx + (mesh[i + 2] - a[1]) * nz;
      if (mesh[i + 1] < top + 0.1 && d < 0.18) { mesh[i] += nx * (0.18 - d); mesh[i + 2] += nz * (0.18 - d); }
    }
    return mesh;
  };
  const wood = (points, thick, thin, sides = 3) => rod(points.map((q, i) => [...q, thick + ((thin - thick) * i) / (points.length - 1)]), sides, coat([0.24, 0.22, 0.12], 'timber'));
  // Leaves along a stem, each with its foot on it.
  const leafy = (points, count, m) => {
    const tone = GREENERY[Math.floor(luck(m, 10) * GREENERY.length)];
    const each = light ? Math.ceil(count / 3) : count;
    return many(each, (j) => {
      const l = m * 31 + j;
      const t = ((j + 0.7) / each) * (points.length - 1);
      const i = Math.min(points.length - 2, Math.floor(t));
      const foot = points[i].map((v, q) => v + (points[i + 1][q] - v) * (t - i));
      const turn = j * 2.4 + luck(l, 15) * 2;
      const size = (0.08 + 0.08 * luck(l, 16)) * (light ? 1.7 : 1);
      return leaflet(foot, aim(turn, -0.6 + 0.9 * luck(l, 17)), aim(turn + Math.PI / 2, (luck(l, 18) - 0.5) * 1.3), size, size * 0.42, plain(shade(tone, 0.7 + 0.65 * luck(l, 20))));
    });
  };
  // Twigs that leave one node, each with its leaves.
  const spray = (node, twigs, reach, m) => many(twigs, (i) => {
    const l = m * 17 + i;
    const end = node.map((v, q) => v + (luck(l, 12 + q) - (q === 1 ? 0.4 : 0.5)) * reach);
    const bend = node.map((v, q) => (v + end[q]) / 2 + (q === 1 ? 0.06 : 0));
    return [...(light ? [] : wood([node, bend, end], 0.007, 0.003)), ...leafy([node, bend, end], 6, l)];
  });
  // The stem that runs the whole coping, which every heap grows from.
  const steps = Math.ceil(long / 0.28);
  const along = (i) => place((i / steps) * long, 0.17 + 0.08 * luck(seed + k * 31 + i, 7), top + 0.02 + 0.07 * luck(seed + k * 31 + i, 8));
  const vine = light ? [] : wood(Array.from({ length: steps + 1 }, (_, i) => along(i)), 0.012, 0.012, 4);
  return kept([...vine, ...many(steps, (i) => {
    const n = seed * 997 + k * 211 + i * 13;
    const s = (i + 0.5) * (long / steps);
    const full = drift((k * 9 + s) * 0.7, seed + 3);
    const from = along(i).map((v, q) => (v + along(i + 1)[q]) / 2);
    // Bare coping shows between one heap and the next, with a few leaves on the stem.
    if (full < 0.34) return leafy([along(i), along(i + 1)], 4, n);
    const crest = top + 0.08 + 0.75 * (full - 0.34) * drift((k * 9 + s) * 1.9, seed);
    const off = 0.16 + 0.24 * luck(n, 1);
    const node = place(s, off, crest);
    // Here and there one roots behind the wall and winds up it, no two the same way.
    const wind = (j, by) => (luck(n, 20 + j) - 0.5) * by;
    const climb = (j) => place(s + wind(j, 0.7), off + 0.26 + wind(j + 5, 0.24), top * (0.22 * j + wind(j + 10, 0.16)) - 0.1);
    const stem = [climb(0), climb(1), climb(2), climb(3), from, node];
    const rooted = luck(n, 5) < 0.28;
    const low = place(s + wind(1, 0.4), off + 0.2 + 0.2 * luck(n, 6), top - 0.25 - 0.5 * luck(n, 2));
    // The shoot that hangs behind sags in a bend of its own, with leaves all the way down it.
    const sag = [from, from.map((v, q) => (v * 2 + low[q]) / 3 + wind(30 + q, 0.3) + (q === 1 ? 0.12 : 0)), from.map((v, q) => (v + low[q] * 2) / 3 + wind(33 + q, 0.3)), low];
    const heap = [...(rooted && !light ? wood(stem, 0.016, 0.005, 4) : []), ...(light ? [] : wood(sag, 0.004, 0.002)), ...leafy(sag, 9, n * 7),
      ...spray(node, 5, 0.42, n * 3), ...spray(low, 4, 0.55, n * 3 + 1), ...(rooted ? leafy(stem.slice(0, 5), 16, n * 3 + 2) : [])];
    if (luck(n, 3) > 0.45) return heap;
    const drop = top + 0.15 + 0.15 * luck(n, 4);
    const tail = [node, place(s + 0.05, -0.02, crest + 0.05), place(s + 0.1, -0.17, crest - 0.06), place(s + 0.14, -0.18, drop)];
    return [...heap, ...(light ? [] : wood(tail, 0.008, 0.004)), ...leafy(tail, 18, n * 5)];
  })]);
});
const GREENERY = [[0.19, 0.33, 0.1], [0.26, 0.41, 0.12], [0.14, 0.25, 0.09], [0.33, 0.43, 0.13], [0.22, 0.34, 0.17]];

// A lone pier of blockwork: each block laid proud of the mortar, a footing, a coping with a weathered cap, moss where
// the damp stays and pale lichen.
const pier = ({ path: [a, b], high = 4.3, color = [0.42, 0.41, 0.36], seed = 9, deep = 0.44, light = false }) => {
  const F = front(a, b);
  const half = deep / 2;
  const mortar = coat([0.6, 0.57, 0.48], 'concrete');
  const course = 0.2;
  const rows = Math.floor((high - 0.15) / course);
  const blocks = many(rows, (j) => {
    const y = 0.15 + j * course;
    const cut = 0.5 + 0.16 * (luck(seed + j, 1) - 0.5) + (j % 2 ? 0.12 : -0.12);
    const paint = () => coat(shade(color, 0.93 + 0.14 * luck(seed + j, 2)), 'concrete');
    const proud = (q) => 0.006 + 0.012 * luck(seed + j * 3 + q, 3);
    const parts = j % 2
      ? [[0, F.long * cut - 0.008, -half, half], [F.long * cut + 0.008, F.long, -half, half]]
      : [[0, F.long, -half, -half + deep * cut - 0.008], [0, F.long, -half + deep * cut + 0.008, half]];
    return parts.flatMap(([s0, s1, o0, o1], q) => F.block(s0 - proud(q), s1 + proud(q + 1), o0 - proud(q + 2), o1 + proud(q + 3), y + 0.007, y + course - 0.007, paint()));
  });
  const top = 0.15 + rows * course;
  // A colony of small uneven specks on one face, thick at its middle and scattered toward its rim.
  const colony = (i, y, spread, count, speck, tone) => {
    const face = Math.floor(luck(i, 11) * 4);
    const wide = face < 2 ? F.long : deep;
    const u = (0.1 + 0.8 * luck(i, 12)) * wide;
    return many(count, (j) => {
      const l = i * 41 + j;
      const [turn, out] = [luck(l, 13) * Math.PI * 2, spread * luck(l, 14)];
      const [cu, cy] = [u + Math.cos(turn) * out, y + Math.sin(turn) * out * 1.4];
      const size = speck * (0.5 + luck(l, 15));
      // Each a hair farther out than the last, so that two never lie in one plane.
      const off = 0.021 + 0.0004 * (j % 7);
      const pts = Array.from({ length: 5 }, (_, q) => {
        const t = (q / 5) * Math.PI * 2 + luck(l, 16);
        const r = size * (0.5 + 0.9 * luck(l * 5 + q, 17));
        const s = Math.max(0, Math.min(wide, cu + Math.cos(t) * r));
        const h = cy + Math.sin(t) * r;
        return face < 2 ? F.at(s, (face ? 1 : -1) * (half + off), h) : F.at(face === 2 ? -off : F.long + off, s - half, h);
      });
      const paint = plain(shade(tone, 0.8 + 0.4 * luck(l, 18)));
      return pts.slice(2).flatMap((p, q) => tri(pts[0], pts[q + 1], p, paint));
    });
  };
  return [
    ...F.block(0.012, F.long - 0.012, -half + 0.012, half - 0.012, -0.3, top, mortar),
    ...blocks,
    ...F.block(-0.09, F.long + 0.09, -half - 0.09, half + 0.09, -0.3, 0.1, coat(shade(color, 0.9), 'concrete')),
    ...F.block(-0.05, F.long + 0.05, -half - 0.05, half + 0.05, 0.1, 0.17, coat(shade(color, 1.1), 'concrete')),
    ...F.block(-0.07, F.long + 0.07, -half - 0.07, half + 0.07, top, top + 0.07, coat(shade(color, 1.25), 'concrete')),
    ...F.block(-0.04, F.long + 0.04, -half - 0.04, half + 0.04, top + 0.07, top + 0.11, coat(shade(color, 0.95), 'concrete')),
    ...(light ? [] : [
      // Moss keeps to the foot, the bed joints and the shade under the coping, lichen spreads over the faces.
      ...many(22, (i) => colony(seed * 101 + i, i % 3 ? 0.15 + course * Math.floor(7 * luck(i, seed) ** 2) : top - 0.03 - 0.2 * luck(i, seed + 1), 0.11, 34, 0.026, [0.27, 0.4, 0.1])),
      ...many(26, (i) => colony(seed * 307 + i, 0.5 + (top - 0.7) * luck(i, seed + 4), 0.1, 18, 0.017, [0.68, 0.72, 0.56])),
      ...tufts(F, -half - 0.16, half + 0.16, 20, seed + 2, 0.02, 1.2),
    ]),
  ];
};

export const GALHETAS = { sweptwall, slotbox, bananas, boulders, cordyline, climber, pier };
export const GALHETAS_LIGHTENS = ['sweptwall', 'slotbox', 'bananas', 'boulders', 'cordyline', 'climber', 'pier'];
export const GALHETAS_FLOOR = { track, puddles };
