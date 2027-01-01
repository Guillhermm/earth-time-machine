import { coat, front, luck, pierced, shade, windowIn } from './detail.js';
import { plain, quad, tri } from './shapes.js';

const TRIM = [0.84, 0.83, 0.77];
const RAIL = [0.88, 0.88, 0.85];
const SLAB = [0.63, 0.64, 0.54];

// Long runs of dirt the rain draws down a painted face from its top, each its own width, length and depth of tone.
const runs = (G, long, top, out, color, every, seed, reach, start = 0) => Array.from({ length: Math.floor(long / every) }, (_, i) => {
  const s = start + (i + 0.8 * luck(seed + i, 311)) * every;
  const wide = 0.02 + 0.11 * luck(seed + i, 312) ** 2;
  const low = top - 0.25 - reach * luck(seed + i, 313) ** 1.5;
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
const tenement = ({ path: [a, b], deep = 11, floors = 4, story = 2.85, color = [0.38, 0.41, 0.22], light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const top = floors * story + 0.3;
  const paint = coat(color, 'plaster');
  const stacks = [[L * 0.24, L * 0.24 + 2.6], [L * 0.68, L * 0.68 + 2.6]];
  const windowsOn = (G, spots, seed) => {
    const holes = Array.from({ length: floors }, (_, f) => spots.map(([s, wide, door]) => ({ s, wide, low: f * story + (door ? 0.1 : 1.1), high: f * story + 2.25 }))).flat();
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
  const face = [0.05, 0.14, 0.4, 0.53, 0.84, 0.93].map((k) => [L * k - 0.45, 0.9]).concat(stacks.map(([s0, s1]) => [(s0 + s1) / 2 - 0.55, 1.1, true]));
  const corner = (s, out) => { const [x, , z] = F.at(s, out, 0); return [x, z]; };
  const around = [[corner(L, 0), corner(L, -deep)], [corner(L, -deep), corner(0, -deep)], [corner(0, -deep), corner(0, 0)]];
  const tank = [L * 0.6, L * 0.6 + 2.6];
  const stair = [L * 0.4, L * 0.4 + 3.4];
  return [
    ...(light ? [] : runs(F, L, top, 0.004, color, 0.45, 500, 3.6)),
    ...F.block(stair[0], stair[1], -3.2, -0.3, top, top + 2.7, paint),
    ...F.block(stair[0] - 0.14, stair[1] + 0.14, -3.34, -0.16, top + 2.7, top + 2.85, coat(SLAB, 'concrete')),
    ...F.face(stair[0] + 1.3, stair[0] + 2.1, -0.29, top + 0.9, top + 1.9, coat([0.2, 0.25, 0.3], 'glass')),
    ...F.block(stair[0] + 1.22, stair[0] + 2.18, -0.32, -0.24, top + 0.82, top + 0.9, coat(TRIM, 'concrete')),
    ...(light ? [] : runs(F, 3.2, top + 2.7, -0.292, color, 0.4, 540, 1.6, stair[0])),
    ...windowsOn(F, face, 11),
    ...around.flatMap(([p, q], i) => {
      const G = front(p, q);
      return windowsOn(G, [0.2, 0.5, 0.8].map((k) => [G.long * k - 0.45, 0.9]), 40 + i * 30);
    }),
    ...stacks.flatMap(([s0, s1]) => Array.from({ length: floors - 1 }, (_, f) => balcony(F, s0 - 0.2, s1 + 0.2, (f + 1) * story, color, light)).flat()),
    // The stair cases of the two stacks rise a little past the roof.
    ...stacks.flatMap(([s0, s1]) => F.block(s0 - 0.2, s1 + 0.2, -0.6, 0.12, top - 0.05, top + 0.55, coat(shade(color, 1.06), 'plaster'))),
    ...quad(F.at(0, -deep, top), F.at(L, -deep, top), F.at(L, 0, top), F.at(0, 0, top), coat([0.45, 0.44, 0.4], 'concrete')),
    ...F.block(-0.1, L + 0.1, -0.08, 0.14, top - 0.06, top + 0.14, coat(SLAB, 'concrete')),
    ...F.block(tank[0], tank[1], -deep * 0.55, -deep * 0.55 + 2.4, top, top + 2.3, paint),
    ...F.block(tank[0] - 0.12, tank[1] + 0.12, -deep * 0.55 - 0.12, -deep * 0.55 + 2.52, top + 2.3, top + 2.42, coat(SLAB, 'concrete')),
    ...(light ? [] : [
      ...F.bar([[tank[0] + 0.5, -deep * 0.5, top + 2.4, 0.02], [tank[0] + 0.5, -deep * 0.5, top + 4.1, 0.015]], 4, plain([0.3, 0.3, 0.31])),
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
  return [
    ...F.block(0, F.long, out - 0.02, out + 0.03, -0.3, 0.14, coat(shade(color, 0.55), 'concrete')),
    ...(light ? [] : runs(F, F.long, high - 0.05, out + 0.008, color, 0.55, 600, high * 0.7)),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 0.8) }, (_, i) => blot(F, i * 0.8 + 0.4, 0.18 + 0.45 * luck(i, 331) ** 2, 0.3 + 0.9 * luck(i, 332), 0.14 + 0.5 * luck(i, 333) ** 2, out + 0.013 + 0.001 * (i % 3), i * 17,
      coat(luck(i, 334) < 0.3 ? [0.46, 0.43, 0.38] : shade(color, 0.7 + 0.15 * luck(i, 335)), 'concrete'))).flat()),
    ...Array.from({ length: bays + 1 }, (_, i) => {
      const s = Math.min(F.long - 0.4, Math.max(0, i * step - 0.2));
      return [...F.block(s, s + 0.4, out - 0.02, out + 0.12, 0.55, high - 0.35, coat(shade(color, 0.93), 'plaster')),
        ...F.block(s - 0.05, s + 0.45, out - 0.02, out + 0.16, high - 0.35, high - 0.22, coat(shade(color, 0.8), 'concrete'))];
    }).flat(),
    ...(light ? [] : Array.from({ length: bays }, (_, i) => {
      const s = i * step + step * 0.5 - 0.55;
      if (luck(i, 301) < 0.25) return [];
      return [
        ...F.face(s, s + 1.1, out + 0.012, high - 1.5, high - 0.85, coat([0.12, 0.14, 0.16], 'glass')),
        ...F.block(s - 0.08, s + 1.18, out, out + 0.09, high - 1.58, high - 1.5, coat(shade(color, 0.75), 'concrete')),
        ...[0, 1, 2, 3, 4, 5].flatMap((k) => F.bar([[s + k * 0.22, out + 0.045, high - 1.5, 0.012], [s + k * 0.22, out + 0.045, high - 0.85, 0.012]], 3, iron)),
        ...F.block(s - 0.04, s + 1.14, out, out + 0.05, high - 0.85, high - 0.79, coat(shade(color, 0.75), 'concrete')),
      ];
    }).flat()),
    ...(light ? [] : Array.from({ length: Math.floor(bays / 3) + 1 }, (_, i) => {
      const s = Math.min(F.long - 0.6, (i * 3 + 1) * step + 0.35);
      return [...F.bar([[s, out + 0.09, 0.15, 0.05], [s, out + 0.09, high - 0.1, 0.05]], 6, pipe),
        ...[0.8, 2.6, high - 0.7].flatMap((y) => F.block(s - 0.08, s + 0.08, out, out + 0.15, y, y + 0.04, iron))];
    }).flat()),
    // The eave: a sheet slope with ribs past the wall, a board along its edge and the rafter ends under it.
    ...quad(F.at(0, out - 0.5, high + 0.5), F.at(F.long, out - 0.5, high + 0.5), F.at(F.long, out + 0.55, high + 0.02), F.at(0, out + 0.55, high + 0.02), coat(roof, 'clean')),
    ...F.block(0, F.long, out + 0.5, out + 0.55, high - 0.1, high + 0.02, coat(shade(roof, 0.8), 'timber')),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 0.28) }, (_, i) => F.bar([[i * 0.28 + 0.1, out - 0.45, high + 0.5, 0.025], [i * 0.28 + 0.1, out + 0.55, high + 0.04, 0.025]], 3, coat(shade(roof, 0.75 + 0.4 * luck(i, 302)), 'clean'))).flat()),
    ...(light ? [] : Array.from({ length: Math.floor(F.long / 1.2) }, (_, i) => F.block(i * 1.2 + 0.3, i * 1.2 + 0.38, out, out + 0.5, high - 0.09, high + 0.01, coat([0.24, 0.17, 0.11], 'timber'))).flat()),
  ];
};

// Tags sprayed over an old wall: looping strokes of a can that make no letters, over one another in a second color.
const scrawl = ({ path: [a, b], out = 0.13, low = 0.45, high = 1.9, color = [0.08, 0.08, 0.1], seed = 1, light = false }) => {
  const F = front(a, b);
  const spray = (from, n, tall, base, wide, paint, lift, thick) => {
    const points = Array.from({ length: 96 }, (_, i) => {
      const t = i / 95;
      const turn = t * Math.PI * 2 * (2.2 + 1.6 * luck(n, 3)) + 6 * luck(n, 4);
      return [from + t * wide + 0.14 * (1 + luck(n + Math.floor(i / 12), 6)) * Math.cos(turn) * (0.4 + luck(n, 7)),
        base + tall * (0.5 + 0.42 * Math.sin(turn * (1 + 0.5 * luck(n, 8))) + 0.16 * (luck(n + Math.floor(i / 6) * 3, 9) - 0.5))];
    });
    return points.slice(1).flatMap(([s1, y1], i) => {
      const [s0, y0] = points[i];
      const long = Math.hypot(s1 - s0, y1 - y0) || 1;
      // The line swells where the can lingered and thins where it was swung.
      const half = thick * (0.8 + 0.4 * luck(n + Math.floor(i / 8), 10));
      const [ws, wy] = [(-(y1 - y0) / long) * half, ((s1 - s0) / long) * half];
      // Each length runs a little past its ends, or a sharp turn would leave a notch.
      const [es, ey] = [wy * 0.8, -ws * 0.8];
      const at = (s, y) => F.at(s, out + lift + 0.0002 * (i % 3), y);
      return quad(at(s0 - ws - es, y0 - wy - ey), at(s1 - ws + es, y1 - wy + ey), at(s1 + ws + es, y1 + wy + ey), at(s0 + ws - es, y0 + wy - ey), coat(paint, 'clean'));
    });
  };
  if (light) return [];
  // Old tags fade to gray under the newer ones.
  return [[[0.46, 0.46, 0.47], 1.3, 0], [[0.27, 0.27, 0.3], 1.7, 1], [color, 2.3, 2]].flatMap(([paint, step, layer]) => Array.from({ length: Math.floor((F.long - 1.6) / step) }, (_, k) => {
    const n = seed * 57 + layer * 211 + k * 13;
    if (luck(n, 1) < 0.25) return [];
    const tall = 0.3 + 0.75 * luck(n, 2);
    const base = low + (high - low - tall) * luck(n, 5);
    return spray(k * step + 0.2 + 0.3 * luck(n, 12), n, tall, base, 0.6 + 0.9 * luck(n, 11), paint, layer * 0.002, 0.014 + 0.018 * luck(n, 13));
  }).flat());
};

// Patches where the whitewash has fallen and the bricks show in their mortar.
const spalls = ({ path: [a, b], out = 0.126, seed = 1, light = false }) => {
  const F = front(a, b);
  return Array.from({ length: Math.floor(F.long / 2.3) }, (_, k) => {
    const n = seed * 31 + k * 7;
    const [wide, tall] = [0.5 + 1.1 * luck(n, 341), 0.3 + 0.7 * luck(n, 342)];
    const [s, up] = [k * 2.3 + 0.9, luck(n, 343) < 0.6 ? tall * 0.45 : 1 + 1.4 * luck(n, 344)];
    const rows = light ? 0 : Math.floor((tall * 0.8) / 0.075);
    return [
      ...blot(F, s, up, wide * 1.12, tall * 1.12, out, n, coat([0.56, 0.52, 0.46], 'concrete'), light ? 8 : 24, 0.3),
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

// A mark of nobody's on a painted front, where the frames show a sign: a ring of paint and three strokes of water under it.
const emblem = ({ path: [a, b], out = 0.13, up = 1.9, radius = 0.62, light = false }) => {
  const F = front(a, b);
  const middle = F.long / 2;
  const sides = light ? 10 : 28;
  const paint = (color) => coat(color, 'clean');
  const at = (turn, r) => F.at(middle + r * Math.cos(turn), out, up + r * Math.sin(turn));
  return [
    ...Array.from({ length: sides }, (_, i) => {
      const [t0, t1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      return quad(at(t0, radius), at(t1, radius), at(t1, radius - 0.09), at(t0, radius - 0.09), paint([0.72, 0.5, 0.2]));
    }).flat(),
    ...[0.04, -0.14, -0.32].flatMap((drop, k) => Array.from({ length: 12 }, (_, i) => {
      const point = (j, thick) => F.at(middle - radius * 0.8 + (radius * 1.6 * j) / 12, out + 0.002, up + drop * radius * 1.6 + 0.05 * Math.sin((j / 12) * Math.PI * 4 + k) + thick);
      return quad(point(i, 0), point(i + 1, 0), point(i + 1, 0.055), point(i, 0.055), paint([0.14, 0.3, 0.55]));
    }).flat()),
  ];
};

export const ROADSIDE = { tenement, shedfront, scrawl, spalls, emblem };
