import { STREWN, tufts, capping, coat, conditioner, cracks, front, luck, pierced, shade, tiles, windowIn } from './detail.js';
import { WIRE, blob, plain, quad, rod, tri } from './shapes.js';

const TRIM = [0.84, 0.83, 0.77];
const RAIL = [0.88, 0.88, 0.85];
const SLAB = [0.63, 0.64, 0.54];

// Long runs of dirt the rain draws down a painted face from its top, each its own width, length and depth of tone. One stops
// over an opening it meets, since the pane lies set back and the run would hang in the air before it.
const runs = (G, long, top, out, color, every, seed, reach, start = 0, holes = []) => Array.from({ length: Math.floor(long / every) }, (_, i) => {
  const s = start + (i + 0.8 * luck(seed + i, 311)) * every;
  const wide = 0.02 + 0.11 * luck(seed + i, 312) ** 2;
  const low = holes.filter((h) => s < h.s + h.wide + 0.1 && s + wide > h.s - 0.1 && h.high + 0.1 < top)
    .reduce((y, h) => Math.max(y, h.high + 0.1), top - 0.25 - reach * luck(seed + i, 313) ** 1.5);
  const paint = coat(shade(color, 0.8 + 0.14 * luck(seed + i, 314)), 'plaster');
  const lift = out + 0.001 * (i % 4);
  return quad(G.at(s + wide * 0.35, lift, low), G.at(s + wide * 0.65, lift, low), G.at(s + wide, lift, top), G.at(s, lift, top), paint);
}).flat();

// A ragged patch on a face, such as paint flaked off down to the render.
const blot = (G, s, up, wide, tall, out, seed, paint, sides = 11, rough = 0.6) => {
  const ring = Array.from({ length: sides }, (_, i) => {
    const turn = (i / sides) * Math.PI * 2;
    const r = 1.15 - rough + rough * luck(seed + i, 321);
    return [s + (wide / 2) * r * Math.cos(turn), up + (tall / 2) * r * Math.sin(turn)];
  });
  return ring.flatMap((p, i) => tri(G.at(s, out, up), G.at(p[0], out, p[1]), G.at(...[ring[(i + 1) % sides][0], out, ring[(i + 1) % sides][1]]), paint));
};

// A triangle whose corners take their own colors, so that one tone can run into another.
const shaded = (points, colors, role) => {
  const made = tri(...points, coat(colors[0], role));
  colors.forEach((color, i) => color.forEach((v, k) => { made[i * 10 + 6 + k] = v; }));
  return made;
};

// A mend laid with a trowel: squarish, its edge feathered into the wall, and a few strokes left across it.
const mend = (G, s, up, wide, tall, out, seed, color, tone) => {
  const sides = 28;
  const own = shade(color, 1 + (tone - 1) * 0.6);
  const point = (i, k, lift = 0) => {
    const turn = (((i % sides) + 0.5) / sides) * Math.PI * 2;
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const r = k * (1 + 0.5 * (luck(seed + (i % sides), 384) - 0.5) + 0.18 * Math.sin(turn * 3 + seed));
    return G.at(s + (wide / 2) * r * Math.sign(c) * Math.abs(c) ** 0.7, out + lift, up + (tall / 2) * r * Math.sign(n) * Math.abs(n) ** 0.7);
  };
  return [
    ...Array.from({ length: sides }, (_, i) => [
      ...shaded([G.at(s, out, up), point(i, 0.72), point(i + 1, 0.72)], [own, own, own], 'plaster'),
      ...shaded([point(i, 0.72), point(i, 1.12), point(i + 1, 1.12)], [own, color, color], 'plaster'),
      ...shaded([point(i, 0.72), point(i + 1, 1.12), point(i + 1, 0.72)], [own, color, own], 'plaster'),
    ]).flat(),
    ...[-0.26, 0.04, 0.3].flatMap((k, i) => {
      const [y, long, rise] = [up + tall * k, wide * (0.28 + 0.14 * luck(seed + i, 385)), 0.06 * tall * (luck(seed + i, 386) - 0.5)];
      const stroke = shade(own, i % 2 ? 1.04 : 0.95);
      const [a, b] = [G.at(s - long, out + 0.0006, y - rise), G.at(s + long, out + 0.0006, y + rise)];
      return [1, -1].flatMap((side) => {
        const middle = G.at(s, out + 0.0006, y + side * 0.012);
        return shaded([a, middle, b], [own, stroke, own], 'plaster');
      });
    }),
  ];
};

// The curve of a balcony: s runs along the wall and out is how far it stands from it.
const bow = (s0, s1, reach, sides) => Array.from({ length: sides + 1 }, (_, i) => [s0 + ((s1 - s0) * i) / sides, reach * Math.sin((Math.PI * (i + 0.6)) / (sides + 1.2)) ** 0.5]);

// A curved concrete slab with its low wall and, above it, a white rail on thin bars.
const balcony = (F, s0, s1, y, color, light) => {
  const ring = bow(s0, s1, 0.95, light ? 4 : 10);
  const at = ([s, out], up) => F.at(s, out, up);
  const band = (low, high, paint, set = 0) => ring.slice(1).flatMap((b, i) => {
    const a = ring[i];
    return quad(at([a[0], a[1] - set], low), at([b[0], b[1] - set], low), at([b[0], b[1] - set], high), at([a[0], a[1] - set], high), paint);
  });
  const flat = (up, paint) => ring.slice(1).flatMap((b, i) => quad(at([ring[i][0], 0], up), at([b[0], 0], up), at(b, up), at(ring[i], up), paint));
  const rail = plain(RAIL);
  return [
    ...band(y - 0.16, y + 0.02, coat(SLAB, 'concrete')),
    ...flat(y - 0.16, coat(shade(SLAB, 0.8), 'concrete')),
    ...flat(y + 0.02, coat(shade(SLAB, 0.9), 'concrete')),
    ...band(y + 0.02, y + 0.55, coat(shade(color, 1.18), 'plaster'), 0.04),
    ...band(y + 0.02, y + 0.55, coat(shade(color, 0.8), 'plaster'), 0.12),
    ...band(y + 0.53, y + 0.59, coat(SLAB, 'concrete'), 0.02),
    ...band(y + 0.98, y + 1.04, rail, 0.05),
    ...(light ? [] : ring.flatMap(([s, out], i) => (i < ring.length - 1 ? [0, 0.5] : [0]).flatMap((t) => {
      const next = ring[Math.min(i + 1, ring.length - 1)];
      const p = [s + (next[0] - s) * t, out + (next[1] - out) * t - 0.05];
      return F.bar([[...p, y + 0.57, 0.012], [...p, y + 1, 0.012]], 3, rail);
    }))),
  ];
};

// A block of flats seen from the bend: windows let into a painted face, two stacks of curved balconies, rain streaks under
// the sills, air units, a flat roof with its lip, the water tank above the stair and an aerial.
const tenement = ({ path: [a, b], deep = 11, floors = 4, story = 2.85, color = [0.38, 0.41, 0.22], trim, light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const top = floors * story + 0.3;
  const paint = coat(color, 'plaster');
  // With a trim the front alternates bays of its color with stacks of balconies in the other, a band of it at every floor.
  const stacks = trim ? [0.08, 0.41, 0.74].map((k) => [L * k, L * k + Math.min(3.4, L * 0.19)]) : [[L * 0.24, L * 0.24 + 2.6], [L * 0.68, L * 0.68 + 2.6]];
  const openings = (spots) => Array.from({ length: floors }, (_, f) => spots.map(([s, wide, door]) => ({ s, wide, low: f * story + (door ? 0.1 : 1.1), high: f * story + 2.25 }))).flat();
  const windowsOn = (G, spots, seed) => {
    const holes = openings(spots);
    return [
      ...pierced(G, 0, G.long, 0, -0.4, top, holes, paint),
      ...holes.flatMap((hole, i) => (light ? G.face(hole.s, hole.s + hole.wide, -0.05, hole.low, hole.high, coat([0.2, 0.25, 0.3], 'glass')) : [
        ...windowIn(G, hole, 0, { frame: TRIM }),
        ...G.block(hole.s - 0.06, hole.s + hole.wide + 0.06, -0.02, 0.07, hole.low - 0.07, hole.low, coat(TRIM, 'concrete')),
        ...G.block(hole.s - 0.09, hole.s, -0.02, 0.03, hole.low, hole.high + 0.09, coat(TRIM, 'plaster')),
        ...G.block(hole.s + hole.wide, hole.s + hole.wide + 0.09, -0.02, 0.03, hole.low, hole.high + 0.09, coat(TRIM, 'plaster')),
        ...G.block(hole.s, hole.s + hole.wide, -0.02, 0.03, hole.high, hole.high + 0.09, coat(TRIM, 'plaster')),
        // Rain has washed the dust off the sill down the wall, more on some than on others.
        ...[0.04, hole.wide - 0.1].flatMap((d, k) => G.face(hole.s + d, hole.s + d + 0.05, 0.004, hole.low - 0.25 - 0.6 * luck(seed + i, k + 3), hole.low - 0.07, coat(shade(color, 0.78), 'plaster'))),
        // A curtain drawn part of the way in some.
        ...(luck(seed + i, 9) < 0.5 ? G.face(hole.s + 0.05, hole.s + hole.wide * (0.25 + 0.4 * luck(seed + i, 10)), -0.19, hole.low + 0.05, hole.high - 0.05, plain([0.72, 0.68, 0.6])) : []),
      ])),
    ];
  };
  const face = trim
    ? [0.035, 0.31, 0.37, 0.64, 0.7, 0.965].map((k) => [L * k - 0.45, 0.9]).concat(stacks.map(([s0, s1]) => [s0 + 0.5, s1 - s0 - 1, true]))
    : [0.05, 0.14, 0.4, 0.53, 0.84, 0.93].map((k) => [L * k - 0.45, 0.9]).concat(stacks.map(([s0, s1]) => [(s0 + s1) / 2 - 0.55, 1.1, true]));
  const cream = trim && coat(trim, 'plaster');
  // What is left of s0 to s1, between two heights, once the openings of the front and their frames are taken out.
  const clear = (s0, s1, low, high) => openings(face).filter((o) => o.low - 0.07 < high && o.high + 0.09 > low).sort((p, q) => p.s - q.s)
    .reduce((spans, o) => spans.flatMap(([p, q]) => (o.s - 0.09 >= q || o.s + o.wide + 0.09 <= p ? [[p, q]]
      : [[p, o.s - 0.09], [o.s + o.wide + 0.09, q]].filter(([u, v]) => v - u > 0.02))), [[s0, s1]]);
  const dressed = !trim ? [] : [
    // The band runs under each balcony door as its sill and on either side of it.
    ...Array.from({ length: floors }, (_, f) => [
      ...F.block(0, L, -0.01, 0.05, f * story + 0.02, f * story + 0.1, cream),
      ...clear(0, L, f * story + 0.1, f * story + 0.3).flatMap(([s0, s1]) => F.block(s0, s1, -0.01, 0.05, f * story + 0.1, f * story + 0.3, cream)),
    ]).flat(2),
    ...stacks.flatMap(([s0, s1]) => [s0 - 0.28, s1].flatMap((s) => F.block(s, s + 0.28, -0.01, 0.16, 0, top, cream))),
    // Courses of brick between the bands, on the bays that keep their color.
    ...(light ? [] : [[0, stacks[0][0] - 0.28], ...stacks.map(([, s1], i) => [s1 + 0.28, (stacks[i + 1]?.[0] ?? L + 0.28) - 0.28])].flatMap(([s0, s1]) =>
      Array.from({ length: Math.floor(top / 0.24) }, (_, j) => {
        const y = j * 0.24 + 0.32;
        return j * 0.24 % story < 1.05 && s1 - s0 > 0.3
          ? clear(s0, s1, y, y + 0.015).flatMap(([p, q]) => F.face(p, q, 0.003, y, y + 0.015, coat(shade(color, 1.45), 'plaster'))) : [];
      }).flat())),
  ];
  const corner = (s, out) => { const [x, , z] = F.at(s, out, 0); return [x, z]; };
  const around = [[corner(L, 0), corner(L, -deep)], [corner(L, -deep), corner(0, -deep)], [corner(0, -deep), corner(0, 0)]];
  const tank = [L * 0.6, L * 0.6 + 2.6];
  const stair = [L * 0.4, L * 0.4 + 3.4];
  return [
    ...(light ? [] : runs(F, L, top, 0.004, color, 0.45, 500, 3.6, 0, openings(face))),
    ...F.block(stair[0], stair[1], -3.2, -0.3, top, top + 2.7, paint),
    ...F.block(stair[0] - 0.14, stair[1] + 0.14, -3.34, -0.16, top + 2.7, top + 2.85, coat(SLAB, 'concrete')),
    ...F.face(stair[0] + 1.3, stair[0] + 2.1, -0.29, top + 0.9, top + 1.9, coat([0.2, 0.25, 0.3], 'glass')),
    ...F.block(stair[0] + 1.22, stair[0] + 2.18, -0.32, -0.24, top + 0.82, top + 0.9, coat(TRIM, 'concrete')),
    ...(light ? [] : runs(F, 3.2, top + 2.7, -0.292, color, 0.4, 540, 1.6, stair[0])),
    ...dressed,
    ...windowsOn(F, face, 11),
    ...around.flatMap(([p, q], i) => {
      const G = front(p, q);
      return windowsOn(G, [0.2, 0.5, 0.8].map((k) => [G.long * k - 0.45, 0.9]), 40 + i * 30);
    }),
    ...stacks.flatMap(([s0, s1]) => Array.from({ length: floors - 1 }, (_, f) => balcony(F, s0 - 0.2, s1 + 0.2, (f + 1) * story, trim ? shade(trim, 0.86) : color, light)).flat()),
    // The stair cases of the two stacks rise a little past the roof.
    ...stacks.flatMap(([s0, s1]) => F.block(s0 - 0.2, s1 + 0.2, -0.6, 0.12, top - 0.05, top + 0.55, coat(shade(color, 1.06), 'plaster'))),
    ...quad(F.at(0, -deep, top), F.at(L, -deep, top), F.at(L, 0, top), F.at(0, 0, top), coat([0.45, 0.44, 0.4], 'concrete')),
    ...F.block(-0.1, L + 0.1, -0.08, 0.14, top - 0.06, top + 0.14, coat(SLAB, 'concrete')),
    ...F.block(tank[0], tank[1], -deep * 0.55, -deep * 0.55 + 2.4, top, top + 2.3, paint),
    ...F.block(tank[0] - 0.12, tank[1] + 0.12, -deep * 0.55 - 0.12, -deep * 0.55 + 2.52, top + 2.3, top + 2.42, coat(SLAB, 'concrete')),
    // The mast of the aerial is the top of the block, so the far shape keeps it.
    ...F.bar([[tank[0] + 0.5, -deep * 0.5, top + 2.4, 0.02], [tank[0] + 0.5, -deep * 0.5, top + 4.1, 0.015]], light ? 3 : 4, plain([0.3, 0.3, 0.31])),
    ...(light ? [] : [
      ...[3.4, 3.7, 4].flatMap((y) => F.bar([[tank[0] + 0.1, -deep * 0.5, top + y, 0.008], [tank[0] + 0.9, -deep * 0.5, top + y, 0.008]], 3, plain([0.3, 0.3, 0.31]))),
      ...[[0.3, 1], [0.9, 2], [0.72, 3]].flatMap(([k, f]) => F.block(L * k, L * k + 0.7, 0, 0.28, f * story + 0.35, f * story + 0.85, coat([0.8, 0.8, 0.77], 'clean'))),
    ]),
  ];
};

// What keeps a long shed wall from reading as a slab: a darker plinth, pilasters with their caps, high barred windows,
// rainwater pipes on their clips and the sheet eave with its rafter ends.
const shedfront = ({ path: [a, b], out = 0.11, high, color, roof = [0.3, 0.25, 0.22], bay = 6.2, light = false }) => {
  const F = front(a, b);
  const bays = Math.max(1, Math.round(F.long / bay));
  const step = F.long / bays;
  const pipe = plain([0.72, 0.72, 0.68]);
  const iron = plain([0.2, 0.2, 0.21]);
  const windows = Array.from({ length: bays }, (_, i) => ({ s: i * step + step * 0.5 - 0.55, wide: 1.1, high: high - 0.79 })).filter((_, i) => luck(i, 301) >= 0.25);
  return [
    ...F.block(0, F.long, out - 0.02, out + 0.03, -0.3, 0.14, coat(shade(color, 0.55), 'concrete')),
    ...(light ? [] : runs(F, F.long, high - 0.05, out + 0.005, color, 0.55, 600, high * 0.7, 0, windows)),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 0.8) }, (_, i) => blot(F, i * 0.8 + 0.4, 0.18 + 0.45 * luck(i, 331) ** 2, 0.3 + 0.9 * luck(i, 332), 0.14 + 0.5 * luck(i, 333) ** 2, out + 0.013 + 0.001 * (i % 3), i * 17,
      coat(luck(i, 334) < 0.3 ? [0.46, 0.43, 0.38] : shade(color, 0.7 + 0.15 * luck(i, 335)), 'concrete'))).flat()),
    ...Array.from({ length: bays + 1 }, (_, i) => {
      const s = Math.min(F.long - 0.4, Math.max(0, i * step - 0.2));
      return [...F.block(s, s + 0.4, out - 0.02, out + 0.12, 0.55, high - 0.35, coat(shade(color, 0.93), 'plaster')),
        ...F.block(s - 0.05, s + 0.45, out - 0.02, out + 0.16, high - 0.35, high - 0.22, coat(shade(color, 0.8), 'concrete'))];
    }).flat(),
    ...(light ? [] : windows.map(({ s }) => {
      return [
        ...F.face(s, s + 1.1, out + 0.016, high - 1.5, high - 0.85, coat([0.12, 0.14, 0.16], 'glass')),
        ...F.block(s - 0.08, s + 1.18, out, out + 0.09, high - 1.58, high - 1.5, coat(shade(color, 0.75), 'concrete')),
        ...[0, 1, 2, 3, 4, 5].flatMap((k) => F.bar([[s + k * 0.22, out + 0.045, high - 1.5, 0.012], [s + k * 0.22, out + 0.045, high - 0.85, 0.012]], 3, iron)),
        ...F.block(s - 0.04, s + 1.14, out, out + 0.05, high - 0.85, high - 0.79, coat(shade(color, 0.75), 'concrete')),
      ];
    }).flat()),
    ...(light ? [] : Array.from({ length: Math.floor(bays / 2) + 1 }, (_, i) => {
      const s = Math.min(F.long - 0.6, (i * 2 + 1) * step + 0.35);
      // Each clip is a plate screwed to the wall with a strap round the pipe, and the pipe turns out at its foot.
      return [...F.bar([[s, out + 0.28, 0.07, 0.05], [s, out + 0.09, 0.3, 0.05], [s, out + 0.09, high - 0.35, 0.05], [s, out + 0.4, high - 0.08, 0.05]], 6, pipe),
        ...[0.8, 2.6, high - 0.9].flatMap((y) => [
          ...F.block(s - 0.12, s + 0.12, out, out + 0.035, y - 0.035, y + 0.075, iron),
          ...F.block(s - 0.068, s + 0.068, out + 0.03, out + 0.155, y, y + 0.04, iron),
          ...[-0.095, 0.095].flatMap((k) => F.block(s + k - 0.012, s + k + 0.012, out + 0.035, out + 0.05, y + 0.008, y + 0.032, plain([0.45, 0.4, 0.33]))),
        ])];
    }).flat()),
    // The eave: a sheet slope with ribs past the wall, a board along its edge and the rafter ends under it.
    ...quad(F.at(0, out - 0.5, high + 0.5), F.at(F.long, out - 0.5, high + 0.5), F.at(F.long, out + 0.55, high + 0.02), F.at(0, out + 0.55, high + 0.02), coat(roof, 'clean')),
    ...F.block(0, F.long, out + 0.5, out + 0.55, high - 0.1, high + 0.02, coat(shade(roof, 0.8), 'timber')),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 0.28) }, (_, i) => F.bar([[i * 0.28 + 0.1, out - 0.45, high + 0.5, 0.025], [i * 0.28 + 0.1, out + 0.55, high + 0.04, 0.025]], 3, coat(shade(roof, 0.75 + 0.4 * luck(i, 302)), 'clean'))).flat()),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 1.2) }, (_, i) => F.block(i * 1.2 + 0.3, i * 1.2 + 0.38, out, out + 0.5, high - 0.09, high + 0.01, coat([0.24, 0.17, 0.11], 'timber'))).flat()),
  ];
};

// One made-up letter: a few strokes of a can between points of its box, slanted, that spell nothing.
const glyph = (F, s, base, wide, tall, n, paint, out, thick) => {
  const point = (k) => [Math.floor(3 * luck(n + k, 361)) / 2, Math.floor(4 * luck(n + k, 362)) / 3];
  const strokes = 2 + Math.floor(3 * luck(n, 363));
  return Array.from({ length: strokes }, (_, i) => {
    const [x0, y0] = i ? point(i * 2) : [0.1 * luck(n, 364), 0];
    let [x1, y1] = i ? point(i * 2 + 1) : [0.2 * luck(n, 365), 1];
    if (x0 === x1 && y0 === y1) [x1, y1] = [1 - x0, 1 - y0];
    const [cx, cy] = [(x0 + x1) / 2 + 2 * (luck(n + i, 366) - 0.5), (y0 + y1) / 2 + 1.3 * (luck(n + i, 367) - 0.5)];
    const points = Array.from({ length: 8 }, (__, k) => {
      const t = k / 7;
      const mix = (from, by, to) => (1 - t) ** 2 * from + 2 * t * (1 - t) * by + t * t * to;
      return [s + wide * (Math.max(0, Math.min(1, mix(x0, cx, x1))) + 0.3 * mix(y0, cy, y1)), base + tall * Math.max(0, Math.min(1, mix(y0, cy, y1)))];
    });
    return points.slice(1).flatMap(([s1, h1], k) => {
      const [s0, h0] = points[k];
      const long = Math.hypot(s1 - s0, h1 - h0) || 1;
      const [ws, wy] = [(-(h1 - h0) / long) * thick, ((s1 - s0) / long) * thick];
      // Each length runs a little past its ends, or a sharp turn would leave a notch.
      const [es, ey] = [wy * 0.8, -ws * 0.8];
      const at = (p, y) => F.at(p, out + 0.0002 * (i % 3), y);
      return quad(at(s0 - ws - es, h0 - wy - ey), at(s1 - ws + es, h1 - wy + ey), at(s1 + ws + es, h1 + wy + ey), at(s0 + ws - es, h0 + wy - ey), coat(paint, 'clean'));
    });
  }).flat();
};

// Tags sprayed over an old wall: rows of cramped lettering that reads as nothing, old ones faded under the newer.
const scrawl = ({ path: [a, b], out = 0.13, low = 0.45, high = 1.9, color = [0.08, 0.08, 0.1], seed = 1, light = false }) => {
  if (light) return [];
  const F = front(a, b);
  return [[[0.4, 0.41, 0.42], 0.34, 0.012], [[0.26, 0.26, 0.29], 0.48, 0.017], [color, 0.62, 0.025]].flatMap(([paint, size, thick], layer) => {
    const made = [];
    let s = 0.15 + 0.4 * luck(seed + layer, 12);
    for (let word = 0; s < F.long - 0.8; word++) {
      const n = seed * 57 + layer * 211 + word * 13;
      const tall = size * (0.7 + 0.6 * luck(n, 2));
      const base = low + (high - low - tall) * luck(n, 5);
      const from = s;
      for (let k = 0; k < 3 + Math.floor(4 * luck(n, 3)) && s < F.long - 0.8; k++) {
        const wide = tall * (0.45 + 0.35 * luck(n + k, 4));
        // No letter runs past the end of its wall.
        if (s + 1.3 * wide + thick > F.long) break;
        made.push(...glyph(F, s, base, wide, tall, n * 7 + k, paint, out + layer * 0.002, thick));
        s += wide * (0.72 + 0.35 * luck(n + k, 6));
      }
      // Now and then a long stroke swung under the word.
      if (luck(n, 7) < 0.3) {
        const at = (p, y) => F.at(p, out + layer * 0.002 + 0.0006, y);
        const [y0, y1] = [base - 0.07, base - 0.07 + 0.12 * (luck(n, 8) - 0.5)];
        made.push(...quad(at(from, y0 - thick), at(s, y1 - thick * 0.4), at(s, y1 + thick * 0.4), at(from, y0 + thick), coat(paint, 'clean')));
      }
      s += 0.08 + 0.35 * luck(n, 9);
    }
    return made;
  });
};

// What a wall takes from years by a street: damp risen from the ground, mends of newer render standing a little proud,
// cracks, and on a wall with no eave the runs of the rain. top bounds the mends, under any opening the wall has.
const weathered = ({ path: [a, b], out = 0.118, top = 2.5, color = [0.8, 0.8, 0.77], streaked = false, seed = 1, light = false }) => {
  if (light) return [];
  const F = front(a, b);
  const many = Math.max(1, Math.round(F.long / 0.16));
  const step = F.long / many;
  // How high the damp has come, rising and falling over a meter or more.
  const level = (i) => 0.24 + 0.16 * Math.sin(i * 0.17 + seed) * Math.sin(i * 0.053 + seed * 3) + 0.07 * Math.sin(i * 0.41 + seed * 5) + 0.025 * luck(seed + i, 371);
  const damp = [color[0] * 0.64, color[1] * 0.68, color[2] * 0.6];
  const half = shade(color, 0.82);
  return [
    // Dark at the ground, fading up into the wall with no line of its own.
    ...Array.from({ length: many }, (_, i) => {
      const [s0, s1, h0, h1] = [i * step, (i + 1) * step, level(i), level(i + 1)];
      const band = (low0, low1, high0, high1, under, over) => {
        const [a, b, c, d] = [F.at(s0, out, low0), F.at(s1, out, low1), F.at(s1, out, high1), F.at(s0, out, high0)];
        return [...shaded([a, b, c], [under, under, over], 'plaster'), ...shaded([a, c, d], [under, over, over], 'plaster')];
      };
      return [
        ...band(-0.1, -0.1, h0 * 0.5, h1 * 0.5, damp, damp),
        ...band(h0 * 0.5, h1 * 0.5, h0, h1, damp, half),
        ...band(h0, h1, h0 + 0.22, h1 + 0.22, half, color),
      ];
    }).flat(),
    ...Array.from({ length: Math.floor(F.long / 2.1) }, (_, i) => {
      const n = seed * 13 + i * 19;
      const [wide, tall] = [0.3 + 0.6 * luck(n, 373), 0.22 + 0.3 * luck(n, 374)];
      const [s, up] = [i * 2.1 + 0.6 + 0.9 * luck(n, 375), 0.6 + Math.max(0, top - 1.05) * luck(n, 376)];
      return s - 0.65 * wide < 0 || s + 0.65 * wide > F.long ? [] : mend(F, s, up, wide, tall, out + 0.006, n, color, luck(n, 377) < 0.5 ? 1.035 : 0.955);
    }).flat(),
    ...Array.from({ length: Math.floor(F.long * 7) }, (_, i) => {
      const n = seed * 29 + i * 5;
      const size = 0.012 + 0.05 * luck(n, 378) ** 3;
      return blot(F, 0.05 + (F.long - 0.1) * luck(n, 379), 0.15 + Math.max(0, top - 0.3) * luck(n, 380) ** 2, size * 1.4, size, out + 0.005, n, coat(shade(color, 0.55 + 0.25 * luck(n, 381)), 'concrete'), 6, 0.7);
    }).flat(),
    ...Array.from({ length: Math.ceil(F.long / 2.5) }, (_, i) => cracks(F, out + 0.002, { from: i * 2.5, to: Math.min(F.long, (i + 1) * 2.5), top, tone: color })).flat(),
    ...(streaked ? runs(F, F.long, top - 0.04, out + 0.001, color, 0.4, seed * 7, top * 0.75) : []),
  ];
};

// Patches where the whitewash has fallen and the bricks show in their mortar.
// With bare, only the coat under the whitewash shows, in that tone, and no brick.
const spalls = ({ path: [a, b], out = 0.126, seed = 1, bare, light = false }) => {
  const F = front(a, b);
  return Array.from({ length: Math.floor(F.long / 2.3) }, (_, k) => {
    const n = seed * 31 + k * 7;
    const [wide, tall] = [0.5 + 1.1 * luck(n, 341), 0.3 + 0.7 * luck(n, 342)];
    const [s, up] = [k * 2.3 + 0.9, luck(n, 343) < 0.6 ? tall * 0.45 : 1 + 1.4 * luck(n, 344)];
    const rows = light || bare ? 0 : Math.floor((tall * 0.8) / 0.075);
    // A patch that would pass the end of the wall is left out.
    if (s - 0.65 * wide < 0 || s + 0.65 * wide > F.long) return [];
    return [
      ...blot(F, s, up, wide * 1.12, tall * 1.12, out, n, coat(bare ?? [0.56, 0.52, 0.46], 'concrete'), light ? 8 : 24, bare ? 0.7 : 0.3),
      ...Array.from({ length: rows }, (_, r) => {
        const y = up - (rows * 0.075) / 2 + r * 0.075;
        const half = (wide / 2) * 0.85 * Math.sqrt(Math.max(0, 1 - (((y + 0.03 - up) / (tall / 2)) ** 2)));
        const start = s - half + (r % 2) * 0.11;
        return Array.from({ length: Math.floor((half * 2) / 0.23) }, (__, c) => F.face(start + c * 0.23, start + c * 0.23 + 0.21, out + 0.003, y, y + 0.062,
          coat(shade([0.62, 0.33, 0.22], 0.75 + 0.45 * luck(n + r * 9 + c, 345)), 'concrete'))).flat();
      }).flat(),
    ];
  }).flat();
};

// A painted mark on the white wall, where the photos show a sign: three round-topped posts over a long diamond, a shape
// and colors of nobody's.
const emblem = ({ path: [a, b], out = 0.13, up = 1.6, light = false }) => {
  const F = front(a, b);
  const middle = F.long / 2;
  const sides = light ? 4 : 12;
  const green = coat([0.13, 0.32, 0.22], 'clean');
  const maroon = coat([0.46, 0.11, 0.15], 'clean');
  const at = (s, y) => F.at(middle + s, out, y);
  return [
    ...[[-0.42, 0.34], [-0.08, 0.68], [0.26, 0.48]].flatMap(([s, tall]) => [
      ...quad(at(s, up), at(s + 0.18, up), at(s + 0.18, up + tall), at(s, up + tall), green),
      ...Array.from({ length: sides }, (_, i) => {
        const point = (k) => at(s + 0.09 + 0.09 * Math.cos((k / sides) * Math.PI), up + tall + 0.09 * Math.sin((k / sides) * Math.PI));
        return tri(at(s + 0.09, up + tall), point(i), point(i + 1), green);
      }).flat(),
    ]),
    ...quad(at(-0.72, up - 0.17), at(0, up - 0.29), at(0.72, up - 0.17), at(0, up - 0.06), maroon),
  ];
};

const casement = ({ path: [a, b], out = 0.115, low = 1.05, high = 2.15, frame = [0.86, 0.84, 0.78], light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const paint = coat(frame, 'clean');
  const bar = (s0, s1, y0, y1, proud) => F.block(s0, s1, out, out + proud, y0, y1, paint);
  return [
    ...F.face(0, L, out + 0.012, low, high, coat([0.13, 0.16, 0.19], 'glass')),
    ...bar(-0.06, 0, low, high, 0.06), ...bar(L, L + 0.06, low, high, 0.06), ...bar(-0.06, L + 0.06, high, high + 0.08, 0.07),
    ...F.block(-0.12, L + 0.12, out, out + 0.11, low - 0.07, low, coat(shade(frame, 0.8), 'concrete')),
    ...(light ? [] : [
      ...bar(L / 2 - 0.025, L / 2 + 0.025, low, high, 0.04), ...bar(0, L, low + (high - low) * 0.62, low + (high - low) * 0.62 + 0.035, 0.035),
      ...[0.2, 0.35, 0.65, 0.8].flatMap((k) => F.bar([[L * k, out + 0.055, low, 0.007], [L * k, out + 0.055, high, 0.007]], 4, plain([0.16, 0.16, 0.17]))),
    ]),
  ];
};

// Rubbish put out in bags: lumpy, slumped against one another, each tied at its neck.
const bags = ({ path: [[x, z]], light = false }) => [[0, 0, 0.34, 0], [0.5, 0.18, 0.28, 1], [-0.38, 0.3, 0.26, 0], [0.16, -0.36, 0.24, 2], [0.12, 0.08, 0.22, 0]].flatMap(([dx, dz, r, tone], k) => {
  const color = [[0.11, 0.115, 0.13], [0.14, 0.24, 0.47], [0.68, 0.68, 0.66]][tone];
  const y = k === 4 ? 0.62 : r * 0.72;
  const made = blob([x + dx, y, z + dz], [r, r * 0.8, r * 0.92], coat(color, 'clean'), light ? 7 : 22, light ? 5 : 16);
  // Pushed in and out where it lies, by what is inside.
  for (let i = 0; i < made.length; i += 10) {
    const [u, v, w] = [made[i] - x - dx, made[i + 1] - y, made[i + 2] - z - dz];
    const swell = 1 + 0.13 * Math.sin(13 * u + 5 * k) * Math.sin(11 * v + 2) + 0.09 * Math.sin(15 * w + k);
    [made[i], made[i + 1], made[i + 2]] = [x + dx + u * swell, Math.max(0.02, y + v * swell), z + dz + w * swell];
    // Thin plastic catches the sky along its folds.
    const sheen = Math.max(0, made[i + 4]) * (0.5 + 0.5 * Math.sin(31 * u + 19 * w + 7 * v)) ** 3;
    for (let c = 0; c < 3; c++) made[i + 6 + c] = color[c] + 0.3 * sheen;
  }
  // The mouth gathered, wound with its tie and left in two ears.
  const top = y + r * 0.74;
  const knot = blob([x + dx, top + 0.03, z + dz], [0.04, 0.035, 0.04], coat(shade(color, 1.4), 'clean'), 8, 6);
  const ears = [-1, 1].flatMap((side) => {
    const root = [x + dx, top + 0.05, z + dz];
    const [p, q] = [[x + dx + side * 0.11, top + 0.14, z + dz + 0.03], [x + dx + side * 0.04, top + 0.15, z + dz - 0.04]];
    return [...tri(root, p, q, coat(color, 'clean')), ...tri(root, q, p, coat(color, 'clean'))];
  });
  return [...made, ...knot, ...ears];
});

// Earth left over the broken end of a sidewalk: path runs from on the slab to past its end. It is a thin spread that
// follows the slab down the ramp at its end and runs out on the ground, in a ragged oval with grass through it.
const mound = ({ path: [a, b], wide = 3.2, color, light = false }) => {
  const F = front(a, b);
  const [nu, nv] = light ? [8, 6] : [22, 20];
  const end = F.long * 0.55;
  const height = (s, out) => {
    // The slab stands 25 cm up and goes down into the soil over its last 70 cm.
    const ramp = Math.max(0, Math.min(1, (s - end + 0.7) / 0.7));
    const over = s <= end ? 0.265 - 0.17 * ramp ** 1.7 : 0.095 * Math.max(0, 1 - (s - end) / (F.long - end));
    return Math.max(0.012, over * Math.max(0, Math.min(1, 1 - (Math.abs(out) - 0.95) / 0.45)));
  };
  const point = (i, j) => {
    const u = Math.max(0, Math.min(1, (i + (i % nu ? 0.7 * (luck(i + j * 31, 392) - 0.5) : 0)) / nu));
    const v = ((j + (j % nv ? 0.7 * (luck(i * 31 + j, 393) - 0.5) : 0)) / nv) * 2 - 1;
    const [s, out, turn] = [u * F.long, (v * wide) / 2, Math.atan2(v, 2 * u - 1)];
    const reach = (Math.abs(2 * u - 1) ** 3 + Math.abs(v) ** 3) ** (1 / 3) * (1 + 0.14 * Math.sin(3 * turn + F.long * 7) + 0.1 * Math.sin(7 * turn + wide));
    const cover = Math.max(0, Math.min(0.98, 2.4 * (1 - reach) + 0.5 * (luck(i * 7 + j, 394) - 0.5) * Math.min(1, 2 * reach)));
    return [...F.at(s, out, height(s, out)), 0, 1, 0, ...shade(color, 0.95 + 0.1 * luck(i * 11 + j * 5, 395)), STREWN.soil + cover];
  };
  const earth = Array.from({ length: nu }, (_, i) => Array.from({ length: nv }, (__, j) => {
    const [p, q, r, t] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
    return [...p, ...q, ...r, ...p, ...r, ...t];
  }).flat()).flat();
  if (light) return earth;
  const grass = Array.from({ length: 22 }, (_, k) => {
    const [s, out] = [F.long * (0.12 + 0.76 * luck(k, 396)), wide * 0.6 * (luck(k, 397) - 0.5)];
    const [[x0, , z0], [x1, , z1]] = [F.at(s - 0.08, out, 0), F.at(s + 0.08, out, 0)];
    return tufts(front([x0, z0], [x1, z1]), -0.06, 0.06, 13, 400 + k, height(s, out) - 0.01, 0.6 + 0.6 * luck(k, 398));
  }).flat();
  return earth.concat(grass);
};

// A guyed radio mast of three legs laced together, painted in turns of red and white, each rod as thin as the real one.
const mast = ({ path: [[x, z]], tall = 22, wide = 0.42, light = false }) => {
  const legs = [0, 1, 2].map((i) => [Math.cos((i * 2 * Math.PI) / 3 + 0.5) * wide / 2, Math.sin((i * 2 * Math.PI) / 3 + 0.5) * wide / 2]);
  const band = tall / 7;
  const paint = (y) => coat(Math.floor(y / band) % 2 ? [0.82, 0.82, 0.8] : [0.62, 0.2, 0.14], 'concrete');
  const at = (i, y, r) => [x + legs[i][0], y, z + legs[i][1], r];
  const step = light ? 1.6 : 0.42;
  return [
    ...legs.flatMap((_, i) => Array.from({ length: 7 }, (__, k) => rod([at(i, k * band, 0.022), at(i, (k + 1) * band, 0.022)], 4, paint((k + 0.5) * band))).flat()),
    ...Array.from({ length: Math.floor(tall / step) }, (_, k) => [0, 1, 2].flatMap((i) => [
      ...rod([at(i, k * step, 0.008), at((i + 1) % 3, (k + 0.5) * step, 0.008), at(i, (k + 1) * step, 0.008)], 3, paint((k + 0.5) * step)),
    ])).flat(),
    ...rod([[x, tall, z, 0.016], [x, tall + 2.4, z, 0.01]], 4, coat([0.3, 0.3, 0.31], 'concrete')),
    ...[0.55, 0.93].flatMap((k) => [0, 1, 2].flatMap((i) => rod([at(i, tall * k, 0.006), [x + legs[i][0] * 18, 0, z + legs[i][1] * 18, 0.006]], 3, WIRE))),
  ];
};

// Dark runs of rain under the top of a painted front.
const streaks = ({ path: [a, b], out = 0.12, top, color, every = 0.35, reach = 1.6, seed = 1, light = false }) => {
  const F = front(a, b);
  return light ? [] : runs(F, F.long, top, out, color, every, seed, reach);
};

// One frond: the rib leaves its foot rising by lift and falls away, with leaflets hanging to both sides of it.
const pinnate = ([px, py, pz], turn, long, lift, fall, reach, count, color, seed) => {
  const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
  const at = (t) => [px + dx * long * t, py + lift * t - fall * t * t, pz + dz * long * t];
  const leaf = (k) => plain(shade(color, 0.8 + 0.4 * luck(seed + k, 301)));
  return [
    ...rod([0, 0.33, 0.66, 1].map((t) => [...at(t), 0.035 * (1 - 0.75 * t)]), 3, leaf(0)),
    ...Array.from({ length: count }, (_, i) => {
      const t = 0.14 + (0.84 * (i + 0.5)) / count;
      const [a, b] = [at(t - 0.38 / count), at(t + 0.38 / count)];
      const span = reach * (1 - 0.5 * t) * (0.75 + 0.5 * luck(seed + i, 302));
      return [-1, 1].flatMap((side) => tri(a, b, [(a[0] + b[0]) / 2 - dz * side * span * 0.6 + dx * span * 0.5, (a[1] + b[1]) / 2 - span * 0.8, (a[2] + b[2]) / 2 + dx * side * span * 0.6 + dz * span * 0.5], leaf(i)));
    }).flat(),
  ];
};

// A tall old palm: a ringed gray trunk, a dark crown, under it the dead fronds it has not shed and its hanging bunches.
const skirtpalm = ({ path: [[x, z]], tall = 10, light = false }) => {
  const trunk = Array.from({ length: 9 }, (_, k) => rod([[x, (tall * k) / 9 - (k ? 0 : 0.2), z, 0.2 - 0.006 * k], [x, (tall * (k + 1)) / 9, z, 0.195 - 0.006 * k]], light ? 5 : 9, plain(shade([0.45, 0.41, 0.35], k % 2 ? 0.86 : 1.05))));
  const ring = (count, make) => Array.from({ length: count }, (_, i) => make(i, i * 2.399, luck(i, 303))).flat();
  return [
    ...trunk.flat(),
    ...ring(light ? 8 : 16, (i, turn, roll) => pinnate([x, tall, z], turn, 2.4 + 1.1 * roll, 2.4 - 1.6 * (i / 16), 3.0, 0.75, light ? 7 : 18, [0.19, 0.29, 0.11], 310 + i * 29)),
    ...ring(light ? 7 : 17, (i, turn, roll) => pinnate([x, tall - 0.25 - 0.9 * (i / 17), z], turn + 1.1, 0.7 + 0.5 * roll, 0.35, 2.4 + 1.4 * luck(i, 304), 0.55, light ? 5 : 13, [0.43, 0.31, 0.17], 900 + i * 31)),
    ...(light ? [] : ring(5, (k, turn) => ring(22, (i) => {
      const [a, r] = [turn + 0.35 * (luck(k * 23 + i, 305) - 0.5), 0.28 + 0.35 * luck(k * 23 + i, 306)];
      const end = [x + r * Math.cos(a) * 1.5, tall - 1.5 - 1.1 * luck(k * 23 + i, 307), z + r * Math.sin(a) * 1.5];
      return rod([[x + 0.15 * Math.cos(turn), tall - 0.2, z + 0.15 * Math.sin(turn), 0.012], [x + r * Math.cos(a) * 1.2, tall - 0.55, z + r * Math.sin(a) * 1.2, 0.01], [...end, 0.016]], 3, plain(shade([0.62, 0.47, 0.22], 0.8 + 0.4 * luck(i, 308 + k))));
    }))),
  ];
};

// A weeping shrub: stems that rise and bend over, and from them long strands of narrow leaves nearly to the ground.
const weeper = ({ path: [[x, z]], tall = 2.8, light = false }) => Array.from({ length: light ? 14 : 70 }, (_, i) => {
  const [turn, out] = [i * 2.399, 0.2 + 0.75 * Math.sqrt(luck(i, 311))];
  const top = tall * (0.72 + 0.28 * luck(i, 312));
  const bend = [x + out * 0.6 * Math.cos(turn), top, z + out * 0.6 * Math.sin(turn)];
  const end = [x + out * Math.cos(turn), 0.15 + 1.1 * luck(i, 313), z + out * Math.sin(turn)];
  const leaves = light ? 3 : 12;
  const across = [-Math.sin(turn) * 0.035, 0, Math.cos(turn) * 0.035];
  const on = (t) => bend.map((v, k) => v + (end[k] - v) * (k === 1 ? t * t : t));
  return [
    ...(i % 7 ? [] : rod([[x, -0.1, z, 0.03], [(x + bend[0]) / 2, top * 0.6, (z + bend[2]) / 2, 0.022], [...bend, 0.012]], 4, plain([0.3, 0.25, 0.16]))),
    ...Array.from({ length: leaves }, (__, j) => {
      const [p, q] = [on(j / leaves), on((j + 0.9) / leaves)];
      const color = plain(shade([0.4, 0.5, 0.2], 0.75 + 0.5 * luck(i * 17 + j, 314)));
      const wide = across.map((v) => v * (light ? 3 : 1));
      const mid = p.map((v, k) => (v + q[k]) / 2);
      return [...tri(p, mid.map((v, k) => v + wide[k]), q, color), ...tri(p, q, mid.map((v, k) => v - wide[k]), color)];
    }).flat(),
  ];
}).flat();

// Outdoor units of air conditioners along a front, each at its own distance from the start and all a little apart in tone.
const aircons = ({ path: [a, b], at, y, color, light }) => {
  const F = front(a, b);
  return light ? [] : at.flatMap((s, i) => conditioner(F, s, 0.12, y + 0.12 * (luck(i, 61) - 0.5), color));
};

// A board with nothing on it between two round timber posts: planks sun-bleached each in its own way, or one sheet
// gone chalky, with the rust its bolts have let run.
const signframe = ({ path: [a, b], low, high, color, post = [0.33, 0.24, 0.17], lean = 0.05, sheet = false, light }) => {
  const F = front(a, b);
  const wood = coat(post, 'timber');
  const planks = light || sheet ? 1 : Math.round((high - low) / 0.22);
  const bolts = light || !sheet ? [] : [[0.16, high - 0.09], [F.long - 0.2, high - 0.09], [0.18, low + 0.09], [F.long - 0.18, low + 0.09]];
  return [
    ...[0, F.long].flatMap((s, i) => F.bar([[s, 0, -0.3, 0.09], [s + lean * (i - 0.3), 0, high + 0.35, 0.07]], light ? 5 : 8, wood)),
    ...Array.from({ length: planks }, (_, i) => F.block(0.07, F.long - 0.07, 0.03, 0.07, low + (i * (high - low)) / planks, low + ((i + (sheet ? 1 : 0.95)) * (high - low)) / planks, coat(shade(color, sheet ? 1 : 0.9 + 0.18 * luck(i, 62)), sheet ? 'clean' : 'timber'))).flat(),
    ...[low, high].flatMap((y) => F.block(-0.03, F.long + 0.03, -0.01, 0.1, y - 0.04, y + 0.04, wood)),
    ...bolts.flatMap(([s, y], i) => {
      const drop = 0.16 + 0.3 * luck(i, 63);
      return [...F.block(s, s + 0.035, 0.07, 0.085, y - 0.017, y + 0.017, plain([0.3, 0.22, 0.16])),
        ...quad(F.at(s + 0.012, 0.072, Math.max(low, y - drop)), F.at(s + 0.022, 0.072, Math.max(low, y - drop)), F.at(s + 0.035, 0.072, y), F.at(s, 0.072, y), coat([0.6, 0.5, 0.4], 'plaster'))];
    }),
    ...(light || !sheet ? [] : Array.from({ length: 9 }, (_, i) => blot(F, 0.25 + (F.long - 0.5) * luck(i, 64), low + 0.15 + (high - low - 0.3) * luck(i, 65), 0.1 + 0.3 * luck(i, 66), 0.05 + 0.16 * luck(i, 67), 0.0715 + 0.00005 * i, i * 7, coat(shade(color, 0.92 + 0.05 * luck(i, 68)), 'plaster'), 14, 0.5)).flat()),
  ];
};

// Rain pipes down a face, each on its clips, turned out at the foot and into the eave at the head.
const downpipe = ({ path: [a, b], at, high, color = [0.72, 0.72, 0.68], light }) => {
  const F = front(a, b);
  const iron = plain([0.2, 0.2, 0.21]);
  return at.flatMap((s) => [
    ...F.bar([[s, 0.38, 0.07, 0.05], [s, 0.17, 0.3, 0.05], [s, 0.17, high - 0.3, 0.05], [s, 0.3, high, 0.05]], light ? 5 : 10, coat(color, 'clean')),
    ...(light ? [] : [0.8, high / 2, high - 0.6].flatMap((y) => F.block(s - 0.08, s + 0.08, 0.09, 0.23, y, y + 0.045, iron))),
  ]);
};

// Loose sheets of corrugated iron stood on edge as a gate, each [start, end, height, lean, belly]: bent, ragged at the
// top, and rusting from the ground up. Both faces are drawn, since one can stand beside it.
const bentsheets = ({ path: [a, b], sheets, color, light }) => {
  const F = front(a, b);
  const rust = [0.4, 0.24, 0.14];
  return sheets.flatMap(([s0, s1, high, lean, belly], k) => {
    const [across, up] = [Math.max(2, Math.round((s1 - s0) / (light ? 0.3 : 0.0225))), light ? 2 : 10];
    const wave = (s) => (light ? 0 : Math.sin((s - s0) * 70));
    const where = (i) => s0 + ((s1 - s0) * i) / across;
    // The rows crowd toward the ground, where the rust is.
    const rise = (j) => (j / up) ** 1.5;
    const at = (i, j) => {
      const [u, v, s] = [i / across, rise(j), where(i)];
      const top = high + 0.09 * Math.sin(u * 5 + k * 2) + 0.012 * luck(i + k * 97, 131);
      const out = 0.012 * k + 0.02 * wave(s) + lean * v + belly * Math.sin(Math.PI * v) * Math.sin(Math.PI * (u * 0.8 + 0.1)) + 0.05 * u * u * v;
      return [s + 0.05 * v * (luck(k, 132) - 0.5), out, top * v];
    };
    // The ridges catch the light and the troughs hold the dirt. Rust climbs higher in the troughs, in tongues of uneven
    // height, and thins out upward corner by corner, so that it has no edge of its own.
    const paint = (i, j) => {
      const s = where(i);
      const reach = 0.2 + 0.08 * Math.sin(s * 7.3 + k * 3) + 0.05 * Math.sin(s * 23 + k) - 0.07 * wave(s) + 0.05 * (luck(i + k * 313, 133) - 0.5);
      const eaten = 0.85 * Math.max(0, Math.min(1, (reach - rise(j)) / 0.16 + 0.35 * (luck(i * 37 + j + k * 911, 134) - 0.5) + 0.3));
      const own = shade(color, (0.93 + 0.1 * luck(k, 135)) * (1 + 0.16 * wave(s)));
      return own.map((c, n) => c + (rust[n] - c) * eaten);
    };
    const sheet = (corners, off) => {
      const made = quad(...corners.map(([i, j]) => { const [s, o, y] = at(i, j); return F.at(s, o + off, y); }), coat(color, 'clean'));
      // quad lays its corners as two triangles, 0 1 2 and 0 2 3.
      [0, 1, 2, 0, 2, 3].forEach((c, n) => paint(...corners[c]).forEach((v, m) => { made[n * 10 + 6 + m] = v; }));
      return made;
    };
    return Array.from({ length: across }, (_, i) => Array.from({ length: up }, (__, j) => [
      ...sheet([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], 0),
      ...sheet([[i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]], -0.003),
    ]).flat()).flat();
  });
};

// A carport under one long slope of tiles: round plastered pillars on their plinths along the path, a deep beam over them,
// another against the house, and at the far end a door in the back wall, which stands `back` behind the pillars.
const carport = ({ path: [a, b], pillars, back = 4.4, high = 2.4, color, tile, door = [0.86, 0.85, 0.8], light }) => {
  const F = front(a, b);
  const L = F.long;
  const plaster = coat(color, 'plaster');
  const sides = light ? 6 : 16;
  const [top, eave] = [high + 1.62, high + 0.36];
  const wall = -back + 0.1;
  const leaf = [L - 1.45, L - 0.55];
  return [
    ...pillars.flatMap((s) => [
      ...F.bar([[s, 0, -0.1, 0.21], [s, 0, 0.16, 0.2]], sides, coat(shade(color, 0.72), 'concrete')),
      // The foot of each pillar is splashed and handled, and stays darker.
      ...F.bar([[s, 0, 0.14, 0.165], [s, 0, 0.5, 0.162]], sides, coat(shade(color, 0.83), 'plaster')),
      ...F.bar([[s, 0, 0.5, 0.162], [s, 0, high, 0.15]], sides, plaster),
      ...F.block(s - 0.19, s + 0.19, -0.19, 0.19, high - 0.08, high, plaster),
      ...F.block(s - 0.1, s + 0.1, -back, 0.14, high + 0.06, high + 0.32, coat(shade(color, 0.9), 'plaster')),
    ]),
    ...F.block(-0.1, L + 0.1, -0.16, 0.16, high, high + 0.42, plaster),
    ...F.block(-0.1, L + 0.1, 0.16, 0.185, high + 0.02, high + 0.07, coat(shade(color, 0.78), 'plaster')),
    ...F.block(0, L, -back, -back + 0.22, high + 0.2, high + 0.52, coat(shade(color, 0.9), 'plaster')),
    ...tiles(F, -0.25, L + 0.25, [-back - 0.25, top], [0.62, eave], tile, 5, light),
    ...capping(F, -0.25, L + 0.25, -back - 0.25, top + 0.03, tile, 0.1, light),
    ...[-0.27, L + 0.27].flatMap((s) => F.bar([[s, -back - 0.25, top - 0.04, 0.05], [s, 0.62, eave - 0.04, 0.05]], 4, coat([0.3, 0.2, 0.13], 'timber'))),
    ...(light ? [] : [
      ...[[leaf[0] - 0.07, leaf[0], 0, 2.17], [leaf[1], leaf[1] + 0.07, 0, 2.17], [leaf[0], leaf[1], 2.1, 2.17]].flatMap(([s0, s1, y0, y1]) => F.block(s0, s1, wall, wall + 0.09, y0, y1, coat(shade(door, 0.86), 'clean'))),
      ...F.block(leaf[0], leaf[1], wall, wall + 0.035, 0.02, 2.1, coat(door, 'clean')),
      ...[[0.18, 0.92], [1.12, 1.95]].flatMap(([y0, y1]) => F.block(leaf[0] + 0.13, leaf[1] - 0.13, wall + 0.035, wall + 0.05, y0, y1, coat(shade(door, 0.95), 'clean'))),
      ...F.block(leaf[0] + 0.07, leaf[0] + 0.1, wall + 0.035, wall + 0.09, 0.98, 1.12, plain([0.35, 0.33, 0.3])),
    ]),
  ];
};

// A plank leaned from the ground at a against something at b, to hold it up.
const prop = ({ path: [a, b], high, color }) => {
  const F = front(a, b);
  return F.bar([[0, 0, -0.05, 0.055], [F.long, 0, high, 0.045]], 4, coat(color, 'timber'));
};

export const ROADSIDE = { downpipe, bentsheets, carport, prop, aircons, signframe, skirtpalm, weeper, mound, bags, casement, tenement, shedfront, scrawl, spalls, emblem, weathered, mast, streaks };
export const ROADSIDE_LIGHTENS = Object.keys(ROADSIDE);
