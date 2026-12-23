import { blob, box, lathe, plain, quad, rod, role, skin, tri } from './shapes.js';

// Boats look along x and float with the waterline at y = 0. Role 1 takes the main color of each boat and 5 its second one.
// A fraction on top of a role frees a corner from the rocking of the boat, up to 0.9, which stays with the sea: the mooring line uses it.
const WHITE = plain([0.93, 0.93, 0.91]);
const CREAM = plain([0.84, 0.80, 0.71]);
const DECK = plain([0.80, 0.80, 0.77]);
const SHADE = plain([0.50, 0.50, 0.48]);
const TEAK = plain([0.56, 0.41, 0.27]);
const GLASS = plain([0.035, 0.05, 0.06]);
const BLACK = plain([0.10, 0.105, 0.115]);
const STEEL = plain([0.74, 0.76, 0.78]);
const RUBBER = plain([0.17, 0.17, 0.18]);
const BOTTOM = plain([0.50, 0.17, 0.11]);
const FLOAT = [0.95, 0.42, 0.06];

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
// A value read from a list of [at, value], straight from one to the next.
const read = (list, t) => {
  const i = Math.min(list.length - 2, Math.max(0, list.findIndex(([at]) => at > t) - 1 + (t >= list.at(-1)[0] ? list.length : 0)));
  const [[a, u], [b, v]] = [list[i], list[i + 1]];
  return mix(u, v, Math.min(1, Math.max(0, (t - a) / (b - a))));
};

// t goes from the stern, 0, to the bow, 1. level goes from the keel, 0, by the chine, 1, to the rim, 2.
export const vessel = ({ long, beam, stern = 0.9, full = 0.5, sheer, chine, keel, rake = 0.5, flare = 0.5, fine }) => {
  const steps = fine ? 22 : 8;
  // The corners of the stern are rounded.
  const half = (t) => (beam / 2) * (0.88 + 0.12 * Math.sqrt(Math.min(1, t / 0.05))) * (t < full ? mix(stern, 1, Math.sin((t / full) * Math.PI / 2)) : Math.max(0.012, (1 - ((t - full) / (1 - full)) ** 2.3) ** 0.85));
  const at = (t, level, side) => {
    const [low, mid, top] = [keel(t), chine(t), sheer(t)];
    const tuck = 0.86 - flare * ease(t) ** 2;
    const y = level < 1 ? mix(low, mid, level) : mix(mid, top, level - 1);
    const z = half(t) * (level < 1 ? tuck * level : mix(tuck, 1, (level - 1) ** (1 + 0.8 * t * flare)));
    return [(t - 0.5) * long + rake * ease(Math.max(0, t * 2 - 1)) * (y - top), y, side * z];
  };
  const band = (from, to, paint, t0 = 0, t1 = 1) => [-1, 1].flatMap((s) => skin((u, v) => at(mix(t0, t1, Math.min(1, Math.max(0, u))), mix(from, to, v), s), steps, fine && to - from > 0.3 ? 3 : 1, paint));
  const transom = (paint) => {
    const ring = [[0, 1], [1, 1], [2, 1], [2, -1], [1, -1]].map(([level, s]) => at(0, level, s));
    return ring.slice(2).flatMap((p, i) => tri(ring[0], ring[i + 1], p, paint));
  };
  // The deck between two places, with a crown in the middle. inset leaves the edge out.
  const deck = (t0, t1, paint, crown = 0.06, up = 0) => skin((u, v) => {
    const t = mix(t0, t1, Math.min(1, Math.max(0, u)));
    const k = v * 2 - 1;
    const [x, y, z] = at(t, 2, 1);
    return [x, y + up + crown * (1 - k * k) * Math.min(1, half(t) / beam * 4), z * k];
  }, fine ? 12 : 4, fine ? 6 : 2, paint);
  // A well sunk in the deck, with side decks g wide.
  const well = (t0, t1, floor, g, paint, ground = SHADE) => {
    const inner = (t, y, s) => { const [x, , z] = at(t, 2, s); return [x, y, z - s * Math.min(Math.abs(z), g)]; };
    const n = fine ? 10 : 3;
    const pieces = Array.from({ length: n }, (_, i) => [mix(t0, t1, i / n), mix(t0, t1, (i + 1) / n)]);
    const end = (t) => quad(inner(t, floor, -1), inner(t, floor, 1), inner(t, sheer(t), 1), inner(t, sheer(t), -1), paint);
    return [
      ...pieces.flatMap(([a, b]) => [
        ...[-1, 1].flatMap((s) => [...quad(at(a, 2, s), at(b, 2, s), inner(b, sheer(b), s), inner(a, sheer(a), s), WHITE), ...quad(inner(a, sheer(a), s), inner(b, sheer(b), s), inner(b, floor, s), inner(a, floor, s), paint)]),
        ...quad(inner(a, floor, -1), inner(b, floor, -1), inner(b, floor, 1), inner(a, floor, 1), ground),
      ]),
      ...end(t0), ...end(t1),
    ];
  };
  const rim = (t0, t1, r, paint, up = 0, n = 14) => [-1, 1].flatMap((s) => rod(Array.from({ length: n + 1 }, (_, i) => { const [x, y, z] = at(mix(t0, t1, i / n), 2, s); return [x, y + up, z, r]; }), 4, paint));
  const rail = (t0, t1, tall, posts, r = 0.016) => [
    ...[-1, 1].flatMap((s) => Array.from({ length: posts }, (_, i) => { const [x, y, z] = at(mix(t0, t1, i / (posts - 1)), 2, s); return rod([[x, y, z * 0.95, r], [x, y + tall, z * 0.92, r]], 4, STEEL); }).flat()),
    ...rim(t0, t1, r, STEEL, tall),
  ];
  return { at, band, transom, deck, well, rim, rail, half, sheer, long };
};

// A cabin. Each station is x, half the width at the foot and at the roof, and the height of both. The edges of the roof are rounded.
const cabin = (stations, round, fine) => {
  const part = (k) => (x) => read(stations.map((s) => [s[0], s[k]]), x);
  const [foot, top, low, high] = [1, 2, 3, 4].map(part);
  const [x0, x1] = [stations[0][0], stations.at(-1)[0]];
  const side = (x, h, s, out = 0) => [x, mix(low(x), high(x), h), s * (mix(foot(x), top(x), h) + out)];
  const ring = (x, v) => {
    const r = Math.min(round, top(x) * 0.9, (high(x) - low(x)) * 0.9);
    const cut = 1 - r / Math.max(high(x) - low(x), 1e-3);
    const s = v < 0.5 ? -1 : 1;
    const k = 1 - Math.abs(v * 2 - 1);
    if (k < 0.4) return side(x, (k / 0.4) * cut, s);
    const z = mix(foot(x), top(x), cut);
    if (k < 0.7) { const a = ((k - 0.4) / 0.3) * Math.PI / 2; return [x, high(x) - r + r * Math.sin(a), s * (z - r * (1 - Math.cos(a)))]; }
    return [x, high(x) + 0.04 * ((k - 0.7) / 0.3), s * (z - r) * (1 - (k - 0.7) / 0.3)];
  };
  const shell = (paint) => [
    ...stations.slice(1).flatMap((b, i) => skin((u, v) => ring(mix(stations[i][0], b[0], Math.min(1, Math.max(0, u))), v), 1, fine ? 20 : 10, paint)),
    ...[x0, x1].flatMap((x) => Array.from({ length: 10 }, (_, i) => tri([x, low(x), 0], ring(x, i / 10), ring(x, (i + 1) / 10), paint)).flat()),
  ];
  // A window on both sides: places along x, each with the share of the height where it starts and ends.
  const pane = (list, paint = GLASS, out = 0.012) => [-1, 1].flatMap((s) => list.slice(1).flatMap(([x, a, b], i) => {
    const [w, c, d] = list[i];
    return quad(side(w, c, s, out), side(x, a, s, out), side(x, b, s, out), side(w, d, s, out), paint);
  }));
  // Glass over a sloping front or back, between two stations.
  const shield = (a, b, margin, paint = GLASS) => {
    const p = (x, s) => [x, high(x) + 0.055, s * (top(x) - margin)];
    return quad(p(a, -1), p(b, -1), p(b, 1), p(a, 1), paint);
  };
  return { shell, pane, shield, side, high, top };
};

// Cloth over bent tubes, thin enough to be seen from below.
export const awning = (x0, x1, wide, y, paint, fine, legs = []) => {
  const shape = (u, v) => { const k = v * 2 - 1; return [mix(x0, x1, u), y - 0.16 * Math.abs(k) ** 2.6 - 0.07 * (u * 2 - 1) ** 2, k * wide]; };
  return [
    ...skin(shape, fine ? 5 : 2, fine ? 10 : 4, paint),
    ...(fine ? legs.flatMap(([u, x, foot, z]) => [
      ...rod([[x, foot, -z, 0.016], ...[0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((v) => { const p = shape(u, v); return [p[0], p[1] - 0.02, p[2], 0.016]; }), [x, foot, z, 0.016]], 4, STEEL),
    ]) : []),
  ];
};
const pad = (x0, x1, z, y0, y1, paint, fine, z0 = 0) => {
  const s = cabin([[x0, z, z * 0.96, y0, y1], [x1, z, z * 0.96, y0, y1]], 0.05, false);
  const parts = fine ? s.shell(paint) : box([x0, y0, -z], [x1, y1, z], paint);
  return z0 ? parts.map((v, i) => (i % 10 === 2 ? v + z0 : v)) : parts;
};
const outboard = (x, y, size, fine, z = 0) => {
  const hood = cabin([[-0.42, 0.08, 0.06, 0.30, 0.62], [-0.34, 0.15, 0.12, 0.18, 0.80], [0.02, 0.17, 0.14, 0.14, 0.84], [0.18, 0.13, 0.09, 0.20, 0.70]], 0.08, false);
  const parts = fine ? [
    ...hood.shell(BLACK), ...hood.pane([[-0.3, 0.42, 0.52], [0.1, 0.42, 0.52]], STEEL),
    ...box([-0.22, -0.75, -0.04], [0.04, 0.2, 0.04], RUBBER), ...box([-0.4, -0.5, -0.12], [0.02, -0.47, 0.12], RUBBER),
    ...blob([-0.16, -0.72, 0], [0.26, 0.07, 0.07], RUBBER, 6, 4), ...box([0.06, -0.05, -0.13], [0.3, 0.3, 0.13], RUBBER),
  ] : [...box([-0.4, 0.15, -0.16], [0.16, 0.8, 0.16], BLACK), ...box([-0.2, -0.7, -0.05], [0, 0.2, 0.05], RUBBER)];
  return parts.map((v, i) => (i % 10 === 0 ? v * size + x : i % 10 === 1 ? v * size + y : i % 10 === 2 ? v * size + z : v));
};
const wheel = (x, y, z, r) => rod(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [x - Math.sin(a) * r * 0.35, y + Math.sin(a) * r, z + Math.cos(a) * r, 0.014]; }), 4, BLACK);
const fender = (x, y, z) => lathe([x, z], [[y - 0.5, 0.02], [y - 0.44, 0.09], [y - 0.14, 0.09], [y - 0.06, 0.02], [y + 0.12, 0.008]], 6, WHITE);

const buoyAt = (x, loose) => blob([x, 0.1, 0], [0.24, 0.22, 0.24], [...FLOAT, loose], 8, 6);
// The line from the bow down to the buoy it is tied to.
const mooring = ([x, y], out) => {
  const p = (u) => [mix(x, x + out, u), mix(y, 0.16, u) - 0.7 * Math.min(y, 1.2) * u * (1 - u), 0, 0.014];
  const n = 7;
  return [
    ...Array.from({ length: n }, (_, i) => rod([p(i / n), p((i + 1) / n)], 3, [0.72, 0.70, 0.62, ((i + 0.5) / n) * 0.9])).flat(),
    ...buoyAt(x + out + 0.2, 0.9),
  ];
};

// The hull and the tube are also those of the boats drawn up close on their trailers. Their fittings are not shared: those
// are made to be seen from a few meters, these from the beach.
export const MOTORBOAT_HULL = { long: 6.6, beam: 2.35, sheer: (t) => 0.72 + 0.3 * t * t, chine: (t) => 0.06 + 0.42 * t ** 3, keel: (t) => -0.32 + 0.45 * t ** 4, rake: 1.0, flare: 0.55 };
// The middle of the inflatable's tube, a going from -1, the end of one side, by 0, the bow, to 1, the end of the other.
export const tubeAt = (a) => {
  const k = Math.min(1, (1 - Math.abs(a)) / 0.55);
  return [-2.55 + 5.2 * Math.sin(k * Math.PI / 2) ** 0.8, 0.40 + 0.24 * Math.max(0, 1 - Math.abs(a) * 1.9), Math.sign(a) * 0.86 * Math.min(1, (Math.abs(a) / 0.45) ** 0.7)];
};

const motorboat = (fine) => {
  const v = vessel({ ...MOTORBOAT_HULL, fine });
  const console_ = cabin([[-0.15, 0.36, 0.34, 0.2, 1.02], [0.3, 0.36, 0.32, 0.2, 1.08], [0.52, 0.34, 0.26, 0.2, 0.8]], 0.06, fine);
  return [
    ...v.band(0, 1, WHITE), ...v.band(1, 1.5, WHITE), ...v.band(1.5, 1.72, role(1)), ...v.band(1.72, 2, WHITE), ...v.transom(WHITE),
    ...v.deck(0.80, 1, WHITE), ...v.well(0.05, 0.80, 0.2, 0.2, CREAM), ...v.deck(0, 0.05, WHITE, 0),
    ...v.rim(0, 1, 0.032, RUBBER, -0.04),
    ...console_.shell(WHITE),
    ...pad(-1.05, -0.6, 0.5, 0.2, 0.68, CREAM, fine), ...pad(-1.12, -1.0, 0.5, 0.66, 1.08, CREAM, fine),
    ...pad(-2.85, -2.35, 0.85, 0.2, 0.62, CREAM, fine), ...pad(-2.95, -2.82, 0.85, 0.6, 0.98, CREAM, fine),
    ...pad(1.3, 1.9, 0.5, 0.2, 0.56, CREAM, fine),
    ...awning(-1.75, 0.6, 0.98, 2.28, role(1), fine, [[0.02, -0.7, 0.75, 1.02], [0.5, -0.55, 0.75, 1.02], [0.98, -0.4, 0.75, 1.02]]),
    ...outboard(-3.45, 0.42, 1.05, fine),
    ...(fine ? [
      ...skin((u, w) => { const a = (u - 0.5) * 2.2; return [0.36 + Math.cos(a) * 0.16 - w * 0.16, 1.05 + w * 0.38, Math.sin(a) * 0.36]; }, 8, 1, GLASS),
      ...wheel(-0.2, 0.92, 0, 0.17), ...v.rail(0.62, 0.99, 0.34, 5), ...fender(-1.6, 0.62, 1.24), ...fender(0.4, 0.66, -1.26),
      ...box([3.0, 0.98, -0.05], [3.25, 1.05, 0.05], STEEL),
    ] : []),
    ...mooring([3.2, 0.9], 3.2),
  ];
};

const cruiser = (fine) => {
  const v = vessel({ long: 9.4, beam: 2.95, full: 0.42, sheer: (t) => 1.02 + 0.42 * t - 0.12 * t * t, chine: (t) => 0.06 + 0.62 * t ** 3, keel: (t) => -0.45 + 0.6 * t ** 4, rake: 1.15, flare: 0.5, fine });
  const trunk = cabin([[-0.2, 1.02, 0.92, 1.1, 1.86], [0.35, 1.0, 0.88, 1.12, 1.84], [1.5, 0.86, 0.62, 1.2, 1.56], [3.3, 0.42, 0.22, 1.26, 1.38]], 0.12, fine);
  return [
    ...v.band(0, 1, WHITE), ...v.band(1, 1.22, WHITE), ...v.band(1.22, 1.62, role(1), 0.03, 0.97), ...v.band(1.22, 1.62, WHITE, 0, 0.03), ...v.band(1.22, 1.62, WHITE, 0.97, 1), ...v.band(1.62, 2, WHITE), ...v.transom(WHITE),
    ...v.deck(0.47, 1, WHITE, 0.10), ...v.well(0.07, 0.47, 0.45, 0.24, WHITE, TEAK), ...v.deck(0, 0.07, WHITE, 0),
    ...v.rim(0, 1, 0.035, STEEL, -0.05),
    ...trunk.shell(WHITE), ...trunk.shield(0.42, 1.44, 0.1), ...trunk.pane([[-0.1, 0.45, 0.82], [0.35, 0.42, 0.82], [1.2, 0.4, 0.62]]),
    // The low bathing platform and the seats around the cockpit.
    ...box([-5.5, 0.28, -1.15], [-4.6, 0.36, 1.15], TEAK), ...box([-5.52, 0.20, -1.2], [-4.6, 0.29, 1.2], WHITE), ...(fine ? box([-4.72, 0.36, 0.45], [-4.69, 1.0, 0.95], SHADE) : []),
    ...pad(-3.9, -3.3, 1.05, 0.45, 0.88, CREAM, fine), ...pad(-4.02, -3.88, 1.05, 0.85, 1.28, CREAM, fine),
    ...pad(-0.95, -0.5, 0.32, 0.45, 1.2, CREAM, fine, 0.5), ...pad(-1.05, -0.94, 0.32, 1.1, 1.6, CREAM, fine, 0.5),
    // The arch that carries the cloth.
    ...[-1, 1].flatMap((s) => box([-2.2, 1.15, s * 1.2 - 0.04], [-1.92, 2.35, s * 1.2 + 0.04], WHITE, 0.5)),
    ...box([-1.8, 2.28, -1.25], [-1.3, 2.36, 1.25], WHITE),
    ...awning(-1.55, 0.35, 1.12, 2.55, role(1), fine, [[0.05, -0.6, 1.2, 1.2], [0.95, -0.45, 1.2, 1.2]]), ...awning(-3.4, -1.75, 1.12, 2.45, role(1), fine, [[0.05, -2.5, 1.15, 1.2]]),
    ...(fine ? [
      ...v.rail(0.5, 0.995, 0.5, 7), ...wheel(-0.32, 1.45, 0.5, 0.19), ...box([1.75, 1.5, -0.25], [2.2, 1.535, 0.25], GLASS),
      ...[0.60, 0.68, 0.75].flatMap((t) => [-1, 1].flatMap((s) => { const [x, y, z] = v.at(t, 1.80, s); return blob([x, y, z], [0.17, 0.065, 0.03], GLASS, 8, 4); })),
      ...fender(-2.8, 1.0, 1.55), ...fender(-0.4, 1.1, 1.58), ...fender(-1.6, 1.0, -1.56),
      ...rod([[-1.6, 2.36, -0.9, 0.012], [-2.1, 4.0, -0.9, 0.006]], 3, WHITE), ...blob([-1.55, 2.48, 0], [0.2, 0.13, 0.2], WHITE, 8, 4),
    ] : []),
    ...mooring([4.6, 1.2], 4),
  ];
};

const yacht = (fine) => {
  const v = vessel({ long: 15, beam: 4.4, full: 0.45, sheer: (t) => 1.45 + 0.95 * t - 0.15 * t * t, chine: (t) => 0.08 + 0.95 * t ** 3, keel: (t) => -0.8 + 1.0 * t ** 4, rake: 1.2, flare: 0.5, fine });
  const saloon = cabin([[-3.4, 1.72, 1.58, 1.55, 3.05], [0.5, 1.70, 1.48, 1.75, 3.05], [1.5, 1.62, 1.28, 1.8, 2.86], [3.4, 1.25, 0.72, 1.95, 2.18], [5.2, 0.5, 0.25, 2.05, 2.14]], 0.18, fine);
  const bridge = cabin([[-4.9, 1.62, 1.66, 3.05, 3.32], [-3.2, 1.66, 1.72, 3.05, 3.66], [0.0, 1.56, 1.50, 3.05, 3.66], [1.1, 1.15, 0.95, 3.02, 3.30]], 0.1, fine);
  return [
    ...v.band(0, 1, BOTTOM), ...v.band(1, 1.15, WHITE), ...v.band(1.15, 1.80, role(1), 0.10, 0.985), ...v.band(1.15, 1.80, WHITE, 0, 0.10), ...v.band(1.15, 1.80, WHITE, 0.985, 1), ...v.band(1.80, 2, WHITE), ...v.transom(WHITE),
    ...v.deck(0.27, 1, WHITE, 0.10), ...v.well(0.05, 0.27, 1.0, 0.3, WHITE, TEAK), ...v.deck(0, 0.05, WHITE, 0),
    ...v.rim(0, 1, 0.05, STEEL, -0.06),
    ...saloon.shell(WHITE), ...saloon.shield(1.6, 3.2, 0.14),
    ...saloon.pane([[-3.2, 0.30, 0.80], [-0.8, 0.22, 0.84], [0.5, 0.20, 0.84], [1.5, 0.26, 0.78], [2.7, 0.42, 0.50]]),
    ...box([-3.45, 1.1, -1.35], [-3.41, 2.75, 1.35], GLASS),
    ...bridge.shell(WHITE), ...box([-3.1, 3.68, -1.4], [-0.1, 3.72, 1.4], SHADE),
    ...box([-9.1, 0.38, -1.85], [-7.45, 0.48, 1.85], TEAK), ...box([-9.13, 0.24, -1.9], [-7.45, 0.39, 1.9], WHITE), ...(fine ? box([-7.54, 0.55, -0.9], [-7.51, 1.35, 0.9], GLASS) : []), ...[-1, 1].flatMap((s) => box([-7.5, 0.48, s * 1.5 - 0.35], [-6.6, 1.45, s * 1.5 + 0.35], WHITE, 0.4)),
    ...pad(-6.7, -6.0, 1.2, 1.0, 1.5, CREAM, fine), ...pad(-6.85, -6.68, 1.2, 1.45, 1.95, CREAM, fine),
    ...pad(-2.9, -2.2, 1.2, 3.7, 4.1, CREAM, fine), ...pad(-0.95, -0.5, 0.8, 3.7, 4.3, WHITE, fine),
    // The hard roof over the bridge.
    ...cabin([[-3.6, 1.2, 1.05, 5.45, 5.58], [-2.8, 1.5, 1.4, 5.45, 5.62], [-0.6, 1.42, 1.32, 5.45, 5.62], [0.2, 0.9, 0.8, 5.42, 5.54]], 0.06, fine).shell(WHITE),
    ...[-1, 1].flatMap((s) => [...box([-3.5, 3.6, s * 1.3 - 0.04], [-3.2, 5.5, s * 1.3 + 0.04], WHITE, 0.6), ...rod([[0.0, 3.6, s * 1.25, 0.035], [-0.6, 5.5, s * 1.25, 0.035]], 4, STEEL)]),
    ...(fine ? [
      ...skin((u, w) => { const a = (u - 0.5) * 2.4; return [-0.3 + Math.cos(a) * 1.0 - w * 0.2, 3.62 + w * 0.5, Math.sin(a) * 1.5]; }, 10, 1, GLASS),
      ...v.rail(0.36, 0.995, 0.72, 11, 0.022), ...v.rim(0.36, 0.995, 0.012, STEEL, 0.38), ...pad(3.1, 4.7, 0.62, 2.1, 2.34, CREAM, fine),
      ...[0.50, 0.58, 0.66].flatMap((t) => [-1, 1].flatMap((s) => { const [x, y, z] = v.at(t, 1.5, s); return blob([x, y, z], [0.42, 0.13, 0.03], GLASS, 10, 4); })),
      ...rod([[-2.6, 5.6, 0, 0.05], [-2.9, 6.3, 0, 0.04]], 4, WHITE), ...blob([-2.6, 5.85, 0], [0.34, 0.12, 0.34], WHITE, 8, 4), ...blob([-1.7, 5.82, 0.6], [0.26, 0.24, 0.26], WHITE, 8, 5),
      ...[-0.8, 0.8].flatMap((z) => rod([[-2.9, 5.6, z, 0.014], [-3.6, 7.9, z, 0.006]], 3, WHITE)),
      ...[[-5.6, 2.22], [-2.2, 2.32], [1.2, 2.3]].flatMap(([x, z]) => [-1, 1].flatMap((s) => fender(x, 1.3, s * z))),
      ...[-1, 1].flatMap((s) => rod([[-6.9, 1.5, s * 1.95, 0.022], [-6.9, 2.2, s * 1.95, 0.022], [-4.2, 2.3, s * 1.95, 0.022], [-3.5, 2.9, s * 1.75, 0.022]], 4, STEEL)),
    ] : []),
    ...mooring([7.4, 2.0], 5.5),
  ];
};

// The small fishing boat of this coast: a wooden hull with a high bow, a wheelhouse at the back under a flat roof, and a boom.
const fishing = (fine) => {
  const v = vessel({ long: 9, beam: 2.9, stern: 0.76, full: 0.5, sheer: (t) => 0.98 + 1.5 * Math.max(0, t - 0.35) ** 2 * 1.7 + 0.25 * Math.max(0, 0.3 - t), chine: (t) => -0.05 + 0.5 * t ** 4, keel: () => -0.7, rake: 0.55, flare: 0.42, fine });
  const house = cabin([[-3.2, 0.92, 0.90, 0.5, 2.25], [-0.75, 0.95, 0.92, 0.5, 2.25]], 0.04, false);
  const crate = (x, y, z, paint) => [...box([x - 0.3, y, z - 0.2], [x + 0.3, y + 0.28, z + 0.2], paint), ...(fine ? box([x - 0.26, y + 0.285, z - 0.16], [x + 0.26, y + 0.29, z + 0.16], RUBBER) : [])];
  return [
    ...v.band(0, 1, BOTTOM), ...v.band(1, 1.22, BOTTOM), ...v.band(1.22, 1.42, WHITE), ...v.band(1.42, 1.49, role(1)), ...v.band(1.49, 1.70, WHITE), ...v.band(1.70, 2, role(1)), ...v.transom(WHITE),
    ...v.well(0.03, 0.88, 0.5, 0.10, plain([0.72, 0.68, 0.60]), TEAK), ...v.deck(0.88, 1, role(1), 0.02), ...v.deck(0, 0.03, WHITE, 0),
    ...v.rim(0, 1, 0.05, role(1), 0.02), 
    ...house.shell(WHITE), ...house.pane([[-2.9, 0.56, 0.86], [-2.2, 0.56, 0.86]]), ...house.pane([[-1.9, 0.56, 0.86], [-1.1, 0.56, 0.86]]),
    ...[-1, 1].flatMap((s) => box([-0.745, 1.45, s * 0.45 - 0.34], [-0.73, 1.98, s * 0.45 + 0.34], GLASS)),
    ...box([-4.0, 2.26, -1.28], [-0.25, 2.33, 1.28], role(5)), ...box([-4.04, 2.20, -1.31], [-0.21, 2.27, 1.31], role(1)),
    ...[-1, 1].flatMap((s) => rod([[-3.95, 0.95, s * 1.02, 0.035], [-3.95, 2.25, s * 1.15, 0.035]], 4, WHITE)),
    ...awning(-0.2, 1.5, 1.02, 2.05, role(1), fine, [[0.98, 1.45, 0.95, 1.2]]),
    // Mast, boom and the lines that hold them.
    ...rod([[0.1, 0.5, 0, 0.065], [0.1, 4.7, 0, 0.045]], 6, TEAK), ...rod([[0.2, 1.5, 0, 0.045], [3.1, 4.1, 0, 0.035]], 5, TEAK),
    ...crate(1.95, 0.5, -0.4, plain([0.85, 0.55, 0.12])), ...crate(1.95, 0.5, 0.35, plain([0.20, 0.38, 0.62])), ...crate(2.0, 0.79, -0.35, plain([0.82, 0.82, 0.78])),
    ...blob([2.85, 0.62, 0.05], [0.5, 0.26, 0.5], plain([0.16, 0.34, 0.27]), 9, 5), ...blob([2.6, 0.72, 0.3], [0.3, 0.2, 0.28], plain([0.20, 0.40, 0.30]), 7, 4),
    ...(fine ? [
      ...[[[0.1, 4.65, 0], [4.35, 2.0, 0]], [[0.1, 4.65, 0], [3.1, 4.1, 0]], [[0.1, 4.65, 0], [-3.9, 2.3, 0]], [[0.1, 4.4, 0], [-0.1, 1.0, 1.42]], [[0.1, 4.4, 0], [-0.1, 1.0, -1.42]], [[3.1, 4.1, 0], [2.0, 1.2, 1.2]]].flatMap(([a, b]) => rod([[...a, 0.012], [...b, 0.012]], 3, RUBBER)),
      ...box([-2.0, 0.55, 0.955], [-1.5, 1.4, 0.965], role(1)), ...box([4.2, 1.9, -0.06], [4.75, 2.0, 0.06], STEEL),
      // Old tires along the side keep it off other hulls.
      ...[-2.4, -0.6, 1.2].flatMap((x) => [-1, 1].flatMap((s) => { const t = x / v.long + 0.5; const [, y, z] = v.at(t, 1.8, s); return rod(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [x + Math.cos(a) * 0.22, y - 0.2 + Math.sin(a) * 0.22, z + s * 0.06, 0.07]; }), 5, RUBBER); })),
      ...box([-3.0, 2.34, -0.5], [-2.2, 2.46, 0.5], WHITE), ...lathe([-1.4, 0.6], [[2.33, 0.2], [2.75, 0.2], [2.78, 0.1]], 8, plain([0.14, 0.33, 0.60])),
      ...rod([[-3.3, 2.3, -0.9, 0.02], [-3.3, 3.6, -0.9, 0.012]], 4, STEEL), ...blob([0.1, 4.75, 0], [0.07, 0.1, 0.07], WHITE, 6, 4),
    ] : []),
    ...mooring([4.4, 1.9], 4.2),
  ];
};

const sailboat = (fine) => {
  const v = vessel({ long: 9.6, beam: 3.0, stern: 0.72, full: 0.45, sheer: (t) => 0.98 + 0.26 * t * t, chine: (t) => 0.0 + 0.3 * t ** 4, keel: (t) => -0.42 + 0.35 * t ** 4, rake: 0.9, flare: 0.3, fine });
  const trunk = cabin([[-1.3, 0.92, 0.80, 1.0, 1.52], [1.0, 0.82, 0.68, 1.04, 1.46], [2.4, 0.46, 0.3, 1.1, 1.2]], 0.1, fine);
  const line = (a, b, r = 0.009) => rod([[...a, r], [...b, r]], 3, STEEL);
  return [
    ...v.band(0, 1, BOTTOM), ...v.band(1, 1.15, role(1)), ...v.band(1.15, 2, WHITE), ...v.transom(WHITE),
    ...v.deck(0.37, 1, WHITE, 0.08), ...v.well(0.06, 0.37, 0.55, 0.45, WHITE, TEAK), ...v.deck(0, 0.06, WHITE, 0), ...v.rim(0, 1, 0.025, TEAK, 0.01),
    ...trunk.shell(WHITE), ...trunk.pane([[-0.9, 0.36, 0.74], [0.1, 0.36, 0.74], [1.2, 0.42, 0.64]]),
    ...rod([[0.7, 1.4, 0, 0.075], [0.62, 12.6, 0, 0.05]], 7, STEEL), ...rod([[0.6, 2.25, 0, 0.05], [-3.1, 2.3, 0, 0.045]], 6, STEEL),
    // The sail, folded on the boom under its cover, and the other one rolled on the forestay.
    ...blob([-1.15, 2.46, 0], [1.75, 0.2, 0.14], role(1), 10, 6), ...rod([[4.5, 1.5, 0, 0.06], [0.72, 11.4, 0, 0.03]], 5, WHITE),
    ...(fine ? [
      ...[-1, 1].flatMap((s) => [line([0.62, 12.5, 0], [0.5, 1.05, s * 1.42]), line([0.64, 7.0, s * 0.62], [0.2, 1.05, s * 1.4]), rod([[0.65, 7.0, 0, 0.02], [0.6, 7.0, s * 0.62, 0.015]], 4, STEEL), line([0.62, 12.5, 0], [-4.6, 1.0, s * 0.5])].flat()),
      ...v.rail(0.84, 0.995, 0.6, 4, 0.02), ...v.rail(0.03, 0.14, 0.6, 3, 0.02), ...v.rim(0.14, 0.84, 0.008, STEEL, 0.6),
      ...[0.28, 0.42, 0.56, 0.70].flatMap((t) => [-1, 1].flatMap((s) => { const [x, y, z] = v.at(t, 2, s); return rod([[x, y, z * 0.95, 0.013], [x, y + 0.6, z * 0.95, 0.013]], 4, STEEL); })),
      ...wheel(-3.4, 1.3, 0, 0.4), ...box([-3.36, 0.55, -0.1], [-3.2, 1.3, 0.1], WHITE), ...box([1.5, 1.42, -0.22], [1.95, 1.46, 0.22], GLASS), ...awning(-2.1, -0.9, 0.85, 2.02, role(1), fine),
    ] : []),
    ...mooring([4.75, 1.1], 4),
  ];
};

const inflatable = (fine) => {
  // One tube runs up one side, around the bow and down the other.
  const n = fine ? 18 : 8;
  const tube = Array.from({ length: n + 1 }, (_, i) => [...tubeAt((i / n) * 2 - 1), i === 0 || i === n ? 0.1 : 0.25]);
  return [
    ...rod(tube, fine ? 9 : 5, role(5)), ...(fine ? rod(tube.map(([x, y, z]) => [x + (Math.abs(z) < 0.4 ? 0.23 : 0), y, z + Math.sign(z) * 0.23 * Math.min(1, Math.abs(z) / 0.6), 0.04]), 4, RUBBER) : []),
    ...box([-2.3, 0.18, -0.72], [1.5, 0.24, 0.72], SHADE), ...quad([1.5, 0.24, -0.72], [2.35, 0.4, -0.1], [2.35, 0.4, 0.1], [1.5, 0.24, 0.72], SHADE),
    ...[-1, 1].flatMap((s) => quad([-2.3, 0.18, s * 0.85], [1.9, 0.22, s * 0.6], [1.7, -0.12, 0], [-2.3, -0.28, 0], WHITE)), ...box([-2.45, -0.2, -0.65], [-2.35, 0.62, 0.65], WHITE),
    ...cabin([[-0.2, 0.28, 0.26, 0.24, 0.95], [0.2, 0.28, 0.24, 0.24, 1.0], [0.4, 0.26, 0.2, 0.24, 0.7]], 0.05, false).shell(WHITE),
    ...pad(-1.2, -0.65, 0.42, 0.24, 0.72, RUBBER, fine), ...outboard(-2.75, 0.26, 0.9, fine),
    ...awning(-1.7, 0.2, 0.84, 2.05, role(1), fine, [[0.03, -0.9, 0.5, 0.9], [0.97, -0.7, 0.5, 0.9]]),
    ...(fine ? [...wheel(-0.25, 0.86, 0, 0.15), ...box([0.15, 0.98, -0.24], [0.17, 1.25, 0.24], GLASS, -0.12)] : []),
    ...mooring([2.6, 0.6], 2.6),
  ];
};

const buoy = () => [...buoyAt(0, 0), ...rod([[0, 0.3, 0, 0.03], [0, 0.42, 0, 0.03]], 4, RUBBER)];

// What sits under a cloth or a roof gets less light. Each shelter goes from x0 to x1, so far to each side and up to a height.
const under = (make, shelters) => (fine) => {
  const parts = make(fine);
  for (let i = 0; i < parts.length; i += 10) {
    const [x, y, z] = parts.slice(i, i + 3);
    if (parts[i + 9] < 0.5 && y > 0.1 && shelters.some(([x0, x1, wide, top]) => x > x0 && x < x1 && Math.abs(z) < wide && y < top)) for (let k = 6; k < 9; k++) parts[i + k] *= 0.68;
  }
  return parts;
};

export const FLEET = { motorboat: under(motorboat, [[-1.8, 0.65, 0.9, 1.9]]), yacht: under(yacht, [[-5, -3.36, 1.8, 2.95], [-3.4, 0.1, 1.45, 5.3]]), fishing: under(fishing, [[-4.1, 1.5, 1.2, 0.95]]), cruiser: under(cruiser, [[-3.4, 0.3, 1.1, 2.2]]), sailboat, inflatable, buoy };
