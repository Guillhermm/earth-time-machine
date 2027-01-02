// The pieces of a back lane seen from arm's length: walls with their thickness, holes, cracks and dirt, ribbed sheet, a tin
// shed with its sliding door, a low house under one slope of tiles, and what lies about. Set out along fronts as detail.js does.
import { STREWN, blackened, capping, coat, front, luck, pierced, shade, tiles, tinted } from './detail.js';
import { lip, lobed, plain, quad, rod, tri } from './shapes.js';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// The faces inside a hole, from one depth to the other, darker the deeper.
export const through = (F, { s, wide, low, high }, out, back, color, deep = 0.45) => [
  [[s, low], [s + wide, low]], [[s + wide, low], [s + wide, high]], [[s + wide, high], [s, high]], [[s, high], [s, low]],
].flatMap(([[a, b], [c, d]]) => tinted([F.at(a, out, b), F.at(c, out, d), F.at(c, back, d), F.at(a, back, b)], [color, color, shade(color, deep), shade(color, deep)], 'concrete'));
// How dark it is behind each hole: some are open to the yard, some choked with mortar and leaves.
const behind = (i, seed) => shade([0.07, 0.07, 0.085], 0.25 + 1.05 * luck(seed + i, 35) ** 2);
// Most holes are open to the yard; the rest are choked with mortar and leaves.
const open = (i, seed) => luck(seed + i, 35) < 0.7;

// The openings of a wall of pierced blocks: rows of square holes, every other row moved half a step.
const lattice = ({ from, to, low, high, step = 0.34, wide = 0.17 }) => many(Math.floor((high - low) / step), (row) => {
  const off = row % 2 ? step / 2 : 0;
  return Array.from({ length: Math.floor((to - from - off - wide) / step) + 1 }, (_, i) => ({ s: from + off + i * step, wide, low: low + row * step, high: low + row * step + wide }));
});

export const ramp = (from, to, v) => Math.max(0, Math.min(1, (v - from) / (to - from)));
export const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// Noise that changes smoothly, about once for each unit.
export const drift = (x, y = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  // Asked for millions of times in shaping a lane: mixed from whole numbers, far cheaper than the sine of luck().
  const at = (di, dj) => {
    const h = Math.imul((i + di) | 0, 0x27d4eb2d) ^ Math.imul((j + dj) | 0, 0x165667b1);
    return (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 8) / 16777216;
  };
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
};

// Just over the roads of the map, which lie 25 cm above the ground and would show through anything lower.
const GROUND = 0.272;
const SOIL = [0.47, 0.4, 0.29];
const MOLD = [0.3, 0.31, 0.27];
// The color of a painted wall s meters along and y up: splashed with soil at the foot, darkened in runs from the top, and
// never quite even between. A clean wall keeps only a little of the first.
export const toneOf = (color, { high, seed = 3, foot = 1, top = 1, bare = 0 }) => (s, y) => {
  const splash = 0.15 + 0.55 * drift(s * 1.4, seed) + 0.15 * drift(s * 3, seed + 9);
  const run = 0.1 + 1.6 * drift(s * 2.3, seed + 4) ** 3 + 0.5 * drift(s * 7, seed + 2) ** 2;
  const even = 0.95 + 0.07 * drift(s * 0.8, y * 0.9 + seed) + 0.03 * drift(s * 3.3, y * 2.7);
  const painted = mix(mix(shade(color, even), SOIL, Math.min(1, foot * 0.6 * ramp(splash, -0.1, y) ** 1.5)), MOLD, top * 0.55 * ramp(high(s) - run, high(s), y) * drift(s * 3.1, y * 0.4 + seed));
  // Along the top the rain has taken the paint off, deeper in some places than in others.
  const deep = 0.04 + 0.5 * drift(s * 1.1, seed + 21) ** 3;
  return mix(painted, [0.56, 0.55, 0.51], bare * ramp(high(s) - deep - 0.2, high(s) - deep + 0.1, y) * (0.5 + drift(s * 9, y * 9)));
};

const steps = (from, to, step, also = []) => {
  const n = Math.max(1, Math.round((to - from) / step));
  return [...new Set([...Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n), ...also.filter((v) => v > from && v < to)])].sort((p, q) => p - q);
};

// One face of a wall as a grid fine enough to carry its weather, with the holes left out. high(s) is its top.
export const washed = (F, out, high, tone, { holes = [], from = 0, to = F.long, low = -0.3, step = 0.36, rise = 0.3, kind = 'paint' } = {}) => {
  const along = steps(from, to, step, holes.flatMap((h) => [h.s, h.s + h.wide]));
  const edges = holes.flatMap((h) => [h.low, h.high]);
  const tallest = Math.max(...along.map(high));
  const up = steps(low, tallest, rise, edges);
  return along.slice(1).flatMap((s1, i) => up.slice(1).flatMap((y1, j) => {
    const [s0, y0] = [along[i], up[j]];
    if (y0 >= high(s0) && y0 >= high(s1)) return [];
    if (holes.some((h) => s0 >= h.s - 1e-6 && s1 <= h.s + h.wide + 1e-6 && y0 >= h.low - 1e-6 && y1 <= h.high + 1e-6)) return [];
    const at = [[s0, Math.min(y0, high(s0))], [s1, Math.min(y0, high(s1))], [s1, Math.min(y1, high(s1))], [s0, Math.min(y1, high(s0))]];
    return tinted(at.map(([s, y]) => F.at(s, out, y)), at.map(([s, y]) => tone(s, y)), kind);
  }));
};

// Blocks under many coats of paint: the joints are shallow grooves, a little darker, and no two faces lie quite flush.
const coursed = (F, out, side, from, to, low, high, tone, seed) => {
  const backing = washed(F, out - 0.004 * side, () => high, (s, y) => shade(tone(s, y), 0.965), { from, to, low, step: 0.6, rise: 0.4 });
  const blocks = many(Math.ceil((high - Math.max(0, low)) / 0.2), (j) => many(Math.ceil((to - from) / 0.4) + 1, (i) => {
    const n = seed + j * 131 + i;
    const shift = from + i * 0.4 - (j % 2) * 0.2;
    const [s0, s1] = [Math.max(from, shift) + 0.004, Math.min(to, shift + 0.4) - 0.004];
    const [y0, y1] = [Math.max(low, j * 0.2) + 0.004, Math.min(high, j * 0.2 + 0.2) - 0.004];
    if (s1 - s0 < 0.04 || y1 - y0 < 0.04) return [];
    const at = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]];
    const own = 0.98 + 0.03 * luck(n, 92);
    return tinted(at.map(([s, y]) => F.at(s, out, y)), at.map(([s, y]) => shade(tone(s, y), own)), 'paint');
  }));
  return [...backing, ...blocks, ...washed(F, out, () => 0, tone, { from, to, low, step: 0.4 })];
};

// Where the paint has come away: an uneven patch with a thin raised rim, the paint of years before inside it and, in the
// middle of some, the wall itself.
const peel = (F, out, side, [s, up], radius, tone, seed, kind) => {
  const around = 48;
  const ring = (k, lift) => Array.from({ length: around }, (_, i) => {
    const a = (i / around) * Math.PI * 2;
    const r = radius * k * lobed(a, seed);
    // A patch low on the wall runs on into the soil, which cuts it.
    return [s + Math.cos(a) * r * 1.5, Math.max(-0.05, up + Math.sin(a) * r * 0.75), out + side * lift];
  });
  const [skirt, rim, inner, core] = [ring(1.08, 0.004), ring(1, 0.008), ring(0.9, 0.006), ring(0.45, 0.007)];
  // The paint of years before, close to the wall's own where the two meet.
  const old = (p, much) => mix(tone(p[0], p[1]), [0.55, 0.63, 0.61], much * (0.8 + 0.4 * drift(p[0] * 9, p[1] * 9)));
  const bare = (p) => mix(old(p, 0.3), [0.56, 0.54, 0.48], luck(seed, 61) > 0.5 ? 0.35 : 0.1);
  const at_ = (i) => (i / around) * Math.PI * 2;
  // The edge is of the same stuff as the wall round it, and gathers the same dirt.
  const band = (a, b, ca, cb) => many(around, (i) => {
    const j = (i + 1) % around;
    const at = [a[i], a[j], b[j], b[i]];
    return tinted(at.map((p) => F.at(p[0], p[2], p[1])), [ca(a[i], i), ca(a[j], j), cb(b[j], j), cb(b[i], i)], kind);
  });
  const wall = (p) => tone(p[0], p[1]);
  const edge = (p, i) => shade(wall(p), lip(at_(i), seed));
  const inside_ = (p) => old(p, 0.08);
  return [...band(skirt, rim, wall, edge), ...band(rim, inner, edge, inside_), ...band(inner, core, inside_, (p) => old(p, 0.22)),
    ...many(around, (i) => {
      const at = [core[i], core[(i + 1) % around], [s, Math.max(-0.05, up), out + side * 0.007]];
      return tinted(at.map((p) => F.at(p[0], p[2], p[1])), at.map(bare), kind);
    }),
    // Crumbs that came away just outside the edge.
    ...many(9, (i) => {
      const a = (i + luck(seed + i, 62)) * 0.7;
      const r = radius * lobed(a, seed) * (1.22 + 0.16 * luck(seed + i, 63));
      const [x, y, size] = [s + Math.cos(a) * r * 1.5, up + Math.sin(a) * r * 0.75, 0.006 + 0.01 * luck(seed + i, 64)];
      if (x < size || x > F.long - size || y < 0.03) return [];
      const at = many(5, (k) => [[x + size * Math.cos((k / 5) * Math.PI * 2), y + size * 0.7 * Math.sin((k / 5) * Math.PI * 2)]]);
      return many(5, (k) => tinted([at[k], at[(k + 1) % 5], [x, y]].map(([u, v]) => F.at(u, out + side * 0.005, v)), [0, 1, 2].map(() => shade(tone(x, y), 0.86)), 'concrete'));
    })];
};

// A hair of a crack that wanders down and along.
const crack = (F, out, side, [from, height], tone, seed, top = Infinity) => {
  let [s, up] = [from, Math.min(height, top - 0.04)];
  return many(12, (j) => {
    const [s1, up1] = [s + 0.07 + 0.07 * luck(seed + j, 15), Math.max(0.05, Math.min(top - 0.03, up + 0.16 * (luck(seed + j, 16) - 0.64)))];
    const thick = 0.009 * (1 - j / 14);
    const at = [[s, up], [s1, up1], [s1, up1 + thick * 0.8], [s, up + thick]];
    [s, up] = [s1, up1];
    return s1 > F.long ? [] : tinted(at.map(([x, y]) => F.at(x, out + side * 0.008, y)), at.map(([x, y]) => shade(tone(x, y), 0.55)), 'concrete');
  });
};

// One long crack running down at an angle from `from` to `to`, open wide in places, with the lip of paint along it lit and a
// few short branches.
const split = (F, out, side, from, to, tone, seed) => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const n = Math.round(long / 0.09);
  const at = (i) => {
    const k = i / n;
    const stray = i && i < n ? 0.16 * (drift(k * long * 1.3, seed) - 0.5) + 0.03 * (luck(seed + i, 38) - 0.5) : 0;
    return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + stray];
  };
  const wide = (i) => 0.008 + 0.042 * drift(i * 0.16, seed + 3) ** 2 * Math.min(1, i / 5, (n - i) / 8);
  const strip = (p, q, w0, w1, lift, shadeBy) => (p[0] < 0 || p[0] > F.long || q[0] < 0 || q[0] > F.long ? [] : tinted(
    [[p, -w0 / 2], [q, -w1 / 2], [q, w1 / 2], [p, w0 / 2]].map(([[s, y], d]) => F.at(s, out + side * lift, y + d)),
    [p, q, q, p].map(([s, y]) => shade(tone(s, y), shadeBy)), 'concrete'));
  const up = ([s, y], d) => [s, y + d];
  return many(n, (i) => {
    const [p, q, w0, w1] = [at(i), at(i + 1), wide(i), wide(i + 1)];
    const branch = i % 13 === 7 ? many(5, (j) => {
      const step = (m) => [p[0] + Math.sign(to[0] - from[0]) * 0.07 * m, p[1] - 0.05 * m - 0.03 * luck(seed + i + m, 39)];
      return strip(step(j), step(j + 1), 0.009 * (1 - j / 6), 0.009 * (1 - (j + 1) / 6), 0.008, 0.45);
    }) : [];
    return [...strip(p, q, w0, w1, 0.008, 0.3), ...strip(up(p, w0 / 2 + 0.008), up(q, w1 / 2 + 0.008), 0.016, 0.016, 0.009, 1.2), ...branch];
  });
};

// Damage gathered low on a wall, a place every few meters.
// A patch that would pass the top or an end of its wall, or lie over an opening, is left out.
const harm = (F, out, side, tone, seed, every = 5.5, { top = Infinity, holes = [], kind = 'paint' } = {}) => many(Math.floor(F.long / every), (i) => {
  const k = seed + 37 * i;
  const [s, up] = [i * every + 0.8 + (every - 1.6) * luck(k, 9), 0.25 + 0.8 * luck(k, 10) ** 2];
  const radius = 0.14 + 0.22 * luck(k, 11) ** 2;
  const [wide, tall] = [radius * 1.5 * 1.7, radius * 0.75 * 1.7];
  const fits = s - wide > 0 && s + wide < F.long && up + tall < top && !holes.some((h) => s + wide > h.s && s - wide < h.s + h.wide && up + tall > h.low && up - tall < h.high);
  return [...(fits ? peel(F, out, side, [s, up], radius, tone, k, kind) : []),
    ...(luck(k, 12) > 0.4 ? crack(F, out, side, [s + 0.1, up + 0.5 + luck(k, 14)], tone, k + 5, top) : [])];
});

// Loose stones and crumbs of mortar, each its own.
const pebble = ([x, y, z], r, color, seed) => {
  const at = (i) => {
    const a = (i / 5) * Math.PI * 2 + 6 * luck(seed, 17);
    const reach = r * (0.65 + 0.7 * luck(seed + i, 18));
    return [x + Math.cos(a) * reach, y + r * 0.1 * luck(seed + i, 19), z + Math.sin(a) * reach];
  };
  const top = [x + r * 0.4 * (luck(seed, 20) - 0.5), y + r * (0.6 + 0.6 * luck(seed, 21)), z + r * 0.4 * (luck(seed, 22) - 0.5)];
  const paint = coat(shade(color, 0.7 + 0.55 * luck(seed, 23)), 'concrete');
  return many(5, (i) => tri(at(i), top, at((i + 1) % 5), paint));
};

// One face of old plaster, as crisp as a clean one and drawn with its grain by the shader. Rain has washed gray brown down
// it from the coping: a band that joins the runs under the slabs, and soft runs of their own width, length and strength, a
// few of them strong. Damp stands in a ragged band at its foot.
// A moldy one is black green along its top, where the wet stays.
const aged = (F, out, high, color, seed, moldy = false) => {
  const runs = [];
  for (let s = 0.2, i = 0; s < F.long - 0.2; i++) {
    const half = 0.025 + 0.11 * luck(seed + i, 84) ** 2;
    const strong = luck(seed + i, 85) < 0.14;
    runs.push({ s, half, dark: strong ? 0.42 + 0.14 * luck(seed + i, 83) : 0.1 + 0.2 * luck(seed + i, 83), long: high * (0.15 + 0.7 * luck(seed + i, 86) ** 2) });
    s += half * 2 + 0.02 + 0.35 * luck(seed + i, 87) ** 2;
  }
  const clear = Array.from({ length: Math.floor(F.long / 0.3) }, (_, i) => (i + 1) * 0.3).filter((s) => s < F.long && runs.every((r) => Math.abs(r.s - s) > r.half + 0.01));
  const columns = [{ s: 0 }, { s: F.long }, ...clear.map((s) => ({ s })),
    ...runs.flatMap((r) => [{ s: r.s - r.half }, { s: r.s, ...r }, { s: r.s + r.half }])].sort((p, q) => p.s - q.s);
  const wave = (s, long, k) => { const i = Math.floor(s / long); const t = s / long - i; return luck(seed + i, k) + (luck(seed + i + 1, k) - luck(seed + i, k)) * t; };
  const toward = (from, to, share) => from.map((c, n) => c + (to[n] - c) * share);
  const wash = moldy ? [0.2, 0.22, 0.15] : [0.33, 0.27, 0.19];
  const rows = columns.map(({ s, dark = 0, long = 0.3 }) => {
    const damp = 0.18 + 0.2 * wave(s, 1.4, 89) + 0.04 * wave(s, 0.21, 88);
    // How much has run together under the slabs here, and how far down.
    const joined = (moldy ? 0.42 : 0.16) + 0.34 * wave(s, 0.7, 90) * wave(s, 0.23, 92);
    const depth = (0.07 + 0.2 * wave(s, 0.5, 93)) * (moldy ? 1.8 : 1);
    const own = shade(color, 0.93 + 0.14 * wave(s, 1.3, 91));
    const start = Math.min(Math.max(high - long, damp + 0.04), high - depth - 0.06);
    const middle = (start + high - depth) / 2;
    const foot = toward(own, moldy ? [0.2, 0.22, 0.14] : [0.2, 0.19, 0.11], moldy ? 0.68 : 0.45);
    return [[-0.3, foot], [damp - 0.09, foot], [damp + 0.07, own], [start, own], [middle, toward(own, wash, dark * 0.65)],
      [high - depth, toward(own, wash, Math.min(0.6, dark + 0.05))], [high, toward(own, wash, Math.min(moldy ? 0.85 : 0.62, dark + joined))]]
      .map(([y, tone]) => ({ at: F.at(s, out, y), tone }));
  });
  return many(columns.length - 1, (i) => many(rows[i].length - 1, (k) => {
    const four = [rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]];
    return tinted(four.map((p) => p.at), four.map((p) => p.tone), moldy ? 'roughcast' : 'clean');
  }));
};

// Cast slabs along the top of an old wall, overhanging it, none quite level, each darkened by its own share of moss.
const castCoping = (F, high, half, color, seed, cast = color.map((c) => c * 0.25 + 0.3)) => {
  const n = Math.max(1, Math.round(F.long / 0.9));
  return many(n, (i) => {
    const [p, q] = [(i * F.long) / n, ((i + 1) * F.long) / n - 0.008];
    const lift = high + 0.014 * (luck(seed + i, 92) - 0.5);
    // Cement gone gray, a little of the paint still on it.
    const tone = shade(cast, 0.7 + 0.5 * luck(seed + i, 93));
    return [...F.block(p, q, -half - 0.055, half + 0.055, lift, lift + 0.05, coat(tone, 'concrete')),
      ...F.block(p, q, -half - 0.02, half + 0.02, lift + 0.05, lift + 0.075, coat(shade(tone, 1.2), 'concrete'))];
  });
};

// A painted wall with its thickness. holes gives it a band of openings, dark behind; blocks lets the courses show through
// the paint; clean leaves it nearly untouched and worn breaks its paint low down.
const limewall = ({ path: [a, b], high, color, holes: band, thick = band ? 0.32 : 0.22, blocks = false, clean = false, worn = false, damp = false, old = false, cap, stripe, moldy, slab, runs = false, seed = 3, light = false }) => {
  const F = front(a, b);
  const half = thick / 2;
  const kind = clean ? 'clean' : moldy ? 'roughcast' : 'paint';
  const tone = toneOf(color, { high: () => high, seed, ...(clean ? { foot: 0.4, top: 0.05 } : blocks && { foot: 1.5, bare: damp ? 0 : 0.8, top: damp ? 3 : worn ? 1.6 : 0.4 }) });
  const holes = band ? lattice({ from: 0.2, to: F.long - 0.2, ...band }) : [];
  const caps = [0, F.long].flatMap((s) => quad(F.at(s, -half, -0.3), F.at(s, half, -0.3), F.at(s, half, high), F.at(s, -half, high), coat(shade(color, 0.92), 'plaster')));
  const n = Math.max(1, Math.round(F.long / 0.55));
  // The mortar along the top, laid by hand.
  // cap 'cast' seats the cast coping of an old wall on one that is not.
  const coping = (old || cap === 'cast') && !light ? castCoping(F, high, half, color, seed, slab) : cap === 'tiles' ? [[0.1, 0.04], [-0.1, 0.04], [0, 0.12]].flatMap(([out, up]) => capping(F, 0, F.long, out, high + up, [0.66, 0.33, 0.2], 0.09, light)) : many(n, (i) => F.block((i * F.long) / n, ((i + 1) * F.long) / n, -half - 0.015 - 0.02 * luck(seed + i, 24), half + 0.015 + 0.02 * luck(seed + i, 25), high, high + 0.03 + 0.04 * luck(seed + i, 26), coat(shade(color, (clean ? 0.82 : damp ? 0.3 : 0.66) + 0.16 * luck(seed + i, 27)), 'concrete')));
  if (light) {
    // From afar each hole is still its own dark.
    const spots = holes.flatMap((h, i) => F.face(h.s, h.s + h.wide, half + 0.006, h.low, h.high, coat(shade(behind(i, seed), 1.8), 'concrete')));
    return [...[half, -half].flatMap((out) => washed(F, out, () => high, tone, { step: 4, rise: 1.4 })), ...caps, ...coping, ...spots];
  }
  const [low, top] = band ? [band.low, band.high] : [high, high];
  const front_ = old ? aged(F, half, high, color, seed, moldy) : !blocks ? washed(F, half, () => high, tone, { holes, kind })
    : [...coursed(F, half, 1, 0, F.long, -0.3, low, tone, seed), ...(band ? [...washed(F, half, () => top, tone, { holes, low, step: 0.6 }), ...coursed(F, half, 1, 0, F.long, top, high, tone, seed + 7)] : [])];
  const faces = [...front_, ...washed(F, -half, () => high, tone, { holes: holes.filter((h, i) => open(i, seed)), step: 0.5, rise: 0.4, kind })];
  return [
    ...(runs ? blackened(faces, () => high) : faces),
    ...holes.flatMap((hole, i) => [
      ...through(F, hole, half, open(i, seed) ? -half : -half + 0.03, shade(color, 0.56), open(i, seed) ? 0.7 : 0.12 + 0.2 * luck(seed + i, 36)),
      ...(open(i, seed) ? [] : F.face(hole.s, hole.s + hole.wide, -half + 0.03, hole.low, hole.high, coat(behind(i, seed), 'concrete'))),
      // The lip of mortar the sill of each block leaves, which catches the light and throws a line of shade.
      ...F.block(hole.s, hole.s + hole.wide, half - 0.004, half + 0.008 + 0.006 * luck(seed + i, 37), hole.low - 0.018, hole.low, coat(shade(tone(hole.s, hole.low), 0.82), 'concrete')),
    ]),
    ...caps,
    ...coping,
    // A painted stripe under the top, proud of the plaster on both faces.
    ...(stripe ? [half, -half - 0.006].flatMap((out) => F.block(0, F.long, out, out + 0.006, high - 0.24, high - 0.1, coat(stripe, 'paint'))) : []),
    ...(clean ? [] : worn ? [half, -half].flatMap((out, k) => harm(F, out, Math.sign(out), tone, seed + 211 * k, 3, { top: high, holes, kind })) : []),
    ...many(Math.round(F.long * 7), (i) => pebble(F.at(luck(seed + i, 28) * F.long, (i % 2 ? 1 : -1) * (half + 0.03 + 0.22 * luck(seed + i, 29) ** 2), GROUND), 0.012 + 0.03 * luck(seed + i, 30) ** 3, [0.66, 0.58, 0.45], seed * 7 + i)),
  ];
};

// Sheet rolled in ribs, standing along a wall: each sheet its own color and cut a little high or low.
export const sheeting = (F, s0, s1, out, low, high, colors, { sheet = 0.65, seed = 5, light = false, top = () => high } = {}) => {
  const step = light ? sheet : sheet / 8;
  const n = Math.max(1, Math.round((s1 - s0) / step));
  return many(n, (i) => {
    const [p, q] = [s0 + (i * (s1 - s0)) / n, s0 + ((i + 1) * (s1 - s0)) / n];
    const k = Math.floor((p - s0 + 1e-6) / sheet);
    const depth = (j) => out + (light ? 0 : [0, 0.028, 0.028, 0][j % 4]);
    const lip = 0.035 * (luck(seed + k, 31) - 0.5);
    const paint = coat(shade(colors[k % colors.length], 0.93 + 0.12 * luck(seed + k, 32)), 'concrete');
    return quad(F.at(p, depth(i), low), F.at(q, depth(i + 1), low), F.at(q, depth(i + 1), top(q) + lip), F.at(p, depth(i), top(p) + lip), paint);
  });
};

// One slope of ribbed sheet from a ridge (out, up) down to an eave, between s0 and s1: each sheet its own tone, soot drawn
// down it toward the eave, and a darker face under it.
const sheetSlope = (F, s0, s1, [out0, up0], [out1, up1], color, seed, light) => {
  const n = Math.max(1, Math.round((s1 - s0) / 0.85));
  const rows = light ? 1 : 5;
  const tone = (s, t) => mix(shade(color, 0.93 + 0.12 * luck(seed + Math.floor(s / 0.85), 33)), [0.4, 0.37, 0.32], 0.45 * t ** 2 * drift(s * 2.6, seed) + 0.15 * drift(s * 0.9, t * 3 + seed));
  // The ribs are the shader's, at this distance and at any other.
  const top = many(n, (i) => {
    const [p, q] = [s0 + (i * (s1 - s0)) / n, s0 + ((i + 1) * (s1 - s0)) / n];
    return many(rows, (r) => {
      const at = [[p, r], [q, r], [q, r + 1], [p, r + 1]];
      return tinted(at.map(([s, k]) => F.at(s, out0 + ((out1 - out0) * k) / rows, up0 + ((up1 - up0) * k) / rows)), at.map(([s, k]) => tone(s, k / rows)), 'ribbed');
    });
  });
  return light ? top : [...top, ...quad(F.at(s1, out0, up0 - 0.05), F.at(s0, out0, up0 - 0.05), F.at(s0, out1, up1 - 0.05), F.at(s1, out1, up1 - 0.05), coat(shade(color, 0.6), 'concrete'))];
};

const IRON = coat([0.24, 0.25, 0.26], 'concrete');
const RUST = [0.4, 0.2, 0.09];

// One leaf of a sliding door of ribbed steel on the front F, s0 to s1, its pans at out: ribs standing 5 cm proud, the
// whole pushed in where things have struck it, rusting up from the foot and chalky where the sun reaches.
export const steelLeaf = (F, s0, s1, out, low, high, color, seed, light = false, rust = 1) => {
  const ribs = Math.max(1, Math.round((s1 - s0) / 0.22));
  const wide = (s1 - s0) / ribs;
  // Across one rib: the pan, the slope up, the flat crest and the slope down.
  const profile = [[0, 0], [0.34, 0], [0.48, 0.05], [0.8, 0.05], [0.94, 0]];
  const across = light ? [[s0, 0.02], [s1, 0.02]] : [...many(ribs, (i) => profile.map(([at, up]) => [s0 + (i + at) * wide, up])), [s1, 0]];
  // The rows at 2 m and 2.4 m are for tall leaves: a lower one ends at its own top.
  const up = light ? [low, high] : [...new Set([...steps(low, 2, 0.18, [low + 0.07]), ...steps(2.4, high, 0.45)].map((y) => Math.min(y, high)))];
  const knocks = Array.from({ length: 5 }, (_, k) => [s0 + luck(seed + k, 101) * (s1 - s0), low + 0.3 + 1.3 * luck(seed + k, 102), 0.11 + 0.2 * luck(seed + k, 103), 0.02 + 0.03 * luck(seed + k, 104)]);
  const dent = (s, y) => (light ? 0 : knocks.reduce((sum, [ks, ky, r, deep]) => sum + deep * Math.max(0, 1 - Math.hypot(s - ks, (y - ky) * 1.4) / r) ** 2, 0));
  const tone = (s, y, proud) => {
    // A leaf kept painted, below full rust, takes it only along some stretches of its foot.
    const kept = rust < 1;
    const foot = kept ? low + 0.06 + 0.3 * ramp(0.45, 0.8, drift(s * 0.8 + seed, 3.1)) * rust + 0.1 * drift(s * 9, y * 6)
      : low + 0.12 + 0.55 * drift(s * 2.1, seed) ** 2 + 0.2 * drift(s * 9, y * 6);
    const rusted = (kept && light ? 0 : rust) * ramp(foot + 0.08, foot - 0.14, y);
    const run = ramp(0.68, 0.85, drift(s * 7, seed + 9)) * ramp(high - 0.1 - 1.8 * drift(s * 3, seed + 4), high, y);
    const chalk = drift(s * 0.9 + seed, y * 0.7);
    const lit = shade(color, (proud > 0.03 ? 1.18 : proud > 0.01 ? 0.82 : 1) * (0.92 + 0.16 * drift(s * 1.3, y * 1.1 + seed)));
    const chalked = mix(lit, [0.38, 0.43, 0.52], 0.35 * ramp(0.4, 0.85, chalk));
    // Where the paint holds, what shows at the foot is the dust splashed up from the walk.
    const faded = kept ? mix(chalked, [0.52, 0.47, 0.38], 0.4 * ramp(low + 0.3, low, y)) : chalked;
    return mix(faded, shade(RUST, 0.7 + 0.6 * drift(s * 14, y * 14)), Math.max(rusted, (kept ? 0.25 * rust : 0.8) * run, rust * ramp(0.012, 0.035, dent(s, y)) * ramp(0.55, 0.8, drift(s * 11, y * 11))));
  };
  return across.slice(1).flatMap(([q, upQ], i) => {
    const [p, upP] = across[i];
    return up.slice(1).flatMap((y1, j) => {
      const at = [[p, up[j], upP], [q, up[j], upQ], [q, y1, upQ], [p, y1, upP]];
      return tinted(at.map(([s, y, proud]) => F.at(s, out + proud - dent(s, y), y)), at.map(([s, y, proud]) => tone(s, y, (upP + upQ) / 2)), 'concrete');
    });
  });
};

// What a sliding leaf hangs and runs by, and what it is pulled with.
const runners = (F, s0, s1, out, high, seed, light) => {
  const worn = coat([0.36, 0.34, 0.31], 'concrete');
  const dark = coat([0.09, 0.09, 0.1], 'concrete');
  if (light) return [];
  const hang = [s0 + 0.25, s1 - 0.25].flatMap((s) => [
    // The strap bolted to the leaf, the wheel it carries along the rail and the bolts.
    ...F.block(s - 0.05, s + 0.05, out + 0.06, out + 0.075, high - 0.28, high + 0.09, worn),
    ...F.bar([[s, out + 0.012, high + 0.1, 0.055], [s, out + 0.062, high + 0.1, 0.055]], 12, dark),
    ...F.bar([[s, out + 0.055, high + 0.1, 0.014], [s, out + 0.092, high + 0.1, 0.014]], 6, worn),
    ...[high - 0.2, high - 0.08].flatMap((y) => F.bar([[s, out + 0.07, y, 0.016], [s, out + 0.09, y, 0.012]], 6, dark)),
  ]);
  const grip = seed % 2 ? s0 + 0.16 : s1 - 0.16;
  return [...hang,
    // The handle stands off the steel on two feet.
    ...F.bar([[grip, out + 0.07, 0.92, 0.014], [grip, out + 0.14, 0.95, 0.018], [grip, out + 0.14, 1.23, 0.018], [grip, out + 0.07, 1.26, 0.014]], 8, worn),
    ...F.block(grip - 0.05, grip + 0.05, out + 0.05, out + 0.078, 0.89, 0.95, dark), ...F.block(grip - 0.05, grip + 0.05, out + 0.05, out + 0.078, 1.23, 1.29, dark),
    // A hasp with its padlock.
    ...F.block(grip - 0.07, grip + 0.07, out + 0.06, out + 0.08, 0.72, 0.76, worn),
    ...F.bar([[grip - 0.022, out + 0.095, 0.69, 0.006], [grip - 0.022, out + 0.095, 0.735, 0.006], [grip + 0.022, out + 0.095, 0.735, 0.006], [grip + 0.022, out + 0.095, 0.69, 0.006]], 6, worn),
    ...F.block(grip - 0.035, grip + 0.035, out + 0.078, out + 0.112, 0.62, 0.695, coat([0.55, 0.42, 0.16], 'concrete')),
  ];
};

// A shed of sheet on a plastered base. path holds its corners: the first two are the side on the lane, the next closes the
// end with the sliding door.
const tinshed = ({ path: [a, b, c, d], tall, rise = 1.1, base = 5.2, color, sheets, roof, door, light = false }) => {
  const tone = toneOf(color, { high: () => base, seed: 11, top: 1.8 });
  const centroid = [0, 1].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
  // Each side as a front whose out looks away from the middle.
  const outward = (p, q) => {
    const F = front(p, q);
    const [x, z] = [F.at(0, 1, 0)[0] - F.at(0, 0, 0)[0], F.at(0, 1, 0)[2] - F.at(0, 0, 0)[2]];
    return (centroid[0] - p[0]) * x + (centroid[1] - p[1]) * z < 0 ? F : front(q, p);
  };
  const side = outward(a, b);
  const end = outward(b, c);
  const lane = [
    ...washed(side, 0, () => base, tone, { kind: 'flaked', ...(light && { step: 4, rise: 1.4 }) }),
    ...(light ? [] : harm(side, 0, 1, tone, 11, 7, { top: base, kind: 'flaked' })),
    // Placed as s from a toward b, whichever way the face was walked.
    ...(light ? [] : [[[32.5, 3.9], [18, 0.9], 71], [[13, 3.0], [6.5, 1.7], 72]].flatMap(([p, q, seed]) => {
      const flip = ([s, y]) => [Math.hypot(side.at(0, 0, 0)[0] - a[0], side.at(0, 0, 0)[2] - a[1]) < 1 ? s : side.long - s, y];
      return split(side, 0, 1, flip(p), flip(q), tone, seed);
    })),
    ...side.block(0, side.long, -0.02, 0.07, base, base + 0.07, coat(shade(color, 0.7), 'concrete')),
    ...sheeting(side, 0, side.long, 0.02, base + 0.05, tall, sheets, { seed: 12, light }),
  ];
  const opening = { s: (end.long - door.wide) / 2, wide: door.wide, low: -0.3, high: door.high };
  const leaf = (s0, s1, out, seed) => [
    ...steelLeaf(end, s0, s1, out, 0.06, door.high - 0.04, door.color, seed, light),
    ...[s0, s1 - 0.07].flatMap((s) => end.block(s, s + 0.07, out - 0.02, out + 0.065, 0.05, door.high - 0.03, IRON)),
    ...[0.06, 1.1, door.high - 0.11].flatMap((y) => end.block(s0, s1, out + 0.03, out + 0.064, y, y + 0.07, IRON)),
    ...runners(end, s0, s1, out, door.high - 0.04, seed, light),
  ];
  const mouth = [
    ...washed(end, 0, () => base, tone, { holes: [opening], ...(light && { step: 4, rise: 1.4 }) }),
    // The jambs and the head of the opening, and the dark inside behind the two leaves.
    ...[opening.s, opening.s + opening.wide].flatMap((s) => quad(end.at(s, 0, -0.3), end.at(s, -0.5, -0.3), end.at(s, -0.5, door.high), end.at(s, 0, door.high), coat(shade(color, 0.7), 'plaster'))),
    ...quad(end.at(opening.s, 0, door.high), end.at(opening.s + opening.wide, 0, door.high), end.at(opening.s + opening.wide, -0.5, door.high), end.at(opening.s, -0.5, door.high), coat(shade(color, 0.55), 'plaster')),
    ...end.face(opening.s, opening.s + opening.wide, -0.5, -0.3, door.high, coat([0.05, 0.05, 0.06], 'concrete')),
    ...leaf(opening.s, opening.s + door.wide * 0.53, -0.2, 14),
    ...leaf(opening.s + door.wide * 0.49, opening.s + door.wide, -0.12, 15),
    // The box rail the wheels run in, its brackets, and the channel that holds the foot of the leaves to the sill.
    ...end.block(opening.s - 0.35, opening.s + opening.wide + 0.35, -0.21, -0.02, door.high + 0.01, door.high + 0.05, IRON),
    ...end.block(opening.s - 0.35, opening.s + opening.wide + 0.35, -0.21, 0.02, door.high + 0.14, door.high + 0.18, IRON),
    ...many(8, (i) => end.block(opening.s - 0.3 + (i * (opening.wide + 0.55)) / 7, opening.s - 0.24 + (i * (opening.wide + 0.55)) / 7, -0.02, 0.05, door.high - 0.02, door.high + 0.22, IRON)),
    ...[-0.22, -0.12, -0.04].flatMap((out) => end.block(opening.s, opening.s + opening.wide, out, out + 0.025, -0.05, 0.08, IRON)),
    ...end.block(opening.s - 0.1, opening.s + opening.wide + 0.1, -0.3, 0.16, -0.3, 0.015, coat([0.5, 0.49, 0.45], 'concrete')),
    ...sheeting(end, 0, end.long, 0.02, base, tall, [[0.86, 0.87, 0.86]], { sheet: 0.9, seed: 16, light, top: (s) => tall + rise * Math.max(0, 1 - Math.abs((2 * s) / end.long - 1)) }),
    ...end.block(0, end.long, -0.02, 0.06, base - 0.06, base + 0.02, coat([0.7, 0.72, 0.72], 'concrete')),
  ];
  const others = [[c, d, 17], [d, a, 18]].flatMap(([p, q, seed]) => {
    const F = outward(p, q);
    const ridge = seed === 18 ? (s) => tall + rise * Math.max(0, 1 - Math.abs((2 * s) / F.long - 1)) : undefined;
    return [...F.face(0, F.long, 0, -0.3, 1.0, coat(color, 'plaster')), ...sheeting(F, 0, F.long, 0.02, 0.95, tall, [color], { sheet: 0.9, seed, light, ...(ridge && { top: ridge }) })];
  });
  // The two slopes lie along the lane side, their ridge halfway across the shed.
  const deep = (d[0] - a[0]) * (side.at(0, 1, 0)[0] - side.at(0, 0, 0)[0]) + (d[1] - a[1]) * (side.at(0, 1, 0)[2] - side.at(0, 0, 0)[2]);
  const eave = 0.22 * -Math.sign(deep);
  const slopes = [
    ...sheetSlope(side, -0.15, side.long + 0.15, [deep / 2, tall + rise], [eave, tall], roof, 19, light),
    ...sheetSlope(side, -0.15, side.long + 0.15, [deep / 2, tall + rise], [deep - eave, tall], roof, 20, light),
    ...side.bar([[-0.17, deep / 2, tall + rise + 0.05, 0.09], [side.long + 0.17, deep / 2, tall + rise + 0.05, 0.09]], 8, coat(shade(roof, 0.8), 'concrete')),
    ...[eave, deep - eave].flatMap((out) => side.bar([[-0.15, out, tall - 0.03, 0.07], [side.long + 0.15, out, tall - 0.03, 0.07]], 8, coat(shade(roof, 0.65), 'concrete'))),
    // The verge at each end and the board under each eave.
    ...[-0.16, side.long + 0.16].flatMap((s) => [eave, deep - eave].flatMap((out) => side.bar([[s, deep / 2, tall + rise, 0.07], [s, out, tall, 0.07]], 6, coat([0.55, 0.56, 0.56], 'concrete')))),
    ...[eave, deep - eave].flatMap((out) => side.block(-0.16, side.long + 0.16, out - 0.02, out + 0.02, tall - 0.2, tall - 0.01, coat([0.62, 0.63, 0.63], 'concrete'))),
    ...side.bar([[0.3, 0.09, -0.1, 0.05], [0.3, 0.09, tall - 0.1, 0.05]], 8, coat([0.75, 0.77, 0.78], 'concrete')),
  ];
  return [...lane, ...mouth, ...others, ...slopes];
};

// A light roof of sheet hung out from a wall that runs from a to b, to the left of that walk: rafters and two purlins under
// the sheet, a beam along its edge and iron struts back to the wall.
const awning = ({ path: [a, b], out, tall, rise = 0.35, color, posts = false, light = false }) => {
  const F = front(a, b);
  const rafters = Math.max(2, Math.round(F.long / 1.1) + 1);
  const under = (k) => tall + rise * (1 - k) - 0.1;
  return [
    ...sheetSlope(F, 0, F.long, [0, tall + rise], [out, tall], color, 41, light),
    // A roof too wide to hang from its wall stands on iron posts at both edges.
    ...(posts ? many(Math.round(F.long / 4) + 1, (i) => {
      const s = 0.1 + (i * (F.long - 0.2)) / Math.round(F.long / 4);
      return [0.05, out].flatMap((o) => {
        const [top, toward] = [under(o / out), o < out / 2 ? 1 : -1];
        return [...F.bar([[s, o, -0.3, 0.07], [s, o, top, 0.06]], 6, IRON),
          // A short knee from the head of each post up to its rafter.
          ...(light ? [] : F.bar([[s, o, top - 0.6, 0.028], [s, o + toward * 0.6, under((o + toward * 0.6) / out) - 0.06, 0.028]], 4, IRON))];
      });
    }) : []),
    ...F.block(0, F.long, out - 0.04, out + 0.04, tall - 0.16, tall - 0.02, IRON),
    ...[0.08, 0.55].flatMap((k) => F.bar([[0, out * k, under(k), 0.035], [F.long, out * k, under(k), 0.035]], 4, IRON)),
    ...many(rafters, (i) => {
      const s = 0.04 + (i * (F.long - 0.08)) / (rafters - 1);
      return [...F.bar([[s, 0, under(0) - 0.05, 0.05], [s, out + 0.08, under(1) - 0.04, 0.05]], 5, IRON),
        // Hung from its wall, a sheet is braced off it; on posts there may be no wall there to brace from.
        ...(posts ? [] : [...F.bar([[s, 0.02, tall - 1.05, 0.03], [s, out * 0.82, under(0.82) - 0.08, 0.03]], 5, IRON),
          ...F.block(s - 0.06, s + 0.06, 0, 0.04, tall - 1.15, tall - 0.95, IRON)])];
    }),
  ];
};

// A low house under a single slope of tiles. path holds the four corners, the first two on the side seen from the lane, and
// heights says how tall the walls stand at each of those two. The panel of pierced blocks is at the lower end. Its paint is
// recent: only the ground has soiled it.
const skillion = ({ path: [a, b, c, d], heights: [ha, hb], color, roof = [0.66, 0.31, 0.19], light = false }) => {
  const F = front(a, b);
  const [low, high] = [Math.min(ha, hb), Math.max(ha, hb)];
  const at = (s) => (ha < hb ? s : F.long - s);
  const holes = lattice({ from: Math.min(at(0.25), at(2.4)), to: Math.max(at(0.25), at(2.4)), low: low - 1.25, high: low - 0.1, step: 0.22, wide: 0.12 });
  const top = (s) => ha + ((hb - ha) * s) / F.long;
  const D = front(a, d);
  const run = Math.sign((D.at(0, 1, 0)[0] - a[0]) * (b[0] - a[0]) + (D.at(0, 1, 0)[2] - a[1]) * (b[1] - a[1])) * F.long;
  const past = (s) => (s - F.long / 2) * Math.sign(run) + run / 2;
  const wall = (W, roofline, seed, openings = []) => washed(W, 0, roofline, toneOf(color, { high: roofline, seed, foot: 0.4, top: 0.05 }), { holes: openings, kind: 'clean', ...(light && { step: 2, rise: 1.4 }) });
  const side = (p, q, from, to, seed) => {
    const S = front(p, q);
    return wall(S, (s) => from + ((to - from) * s) / S.long, seed);
  };
  return [
    ...wall(F, top, 43, holes),
    ...(light ? [] : holes.flatMap((hole) => through(F, hole, 0, -0.12, shade(color, 0.62)))),
    ...F.face(Math.min(at(0.2), at(2.5)), Math.max(at(0.2), at(2.5)), -0.12, low - 1.3, low - 0.05, coat([0.08, 0.08, 0.08], 'concrete')),
    ...side(b, c, hb, hb, 47),
    ...side(c, d, hb, ha, 53),
    ...side(d, a, ha, ha, 59),
    // The boards along the edges, which give the roof its thickness.
    ...[0.12, -D.long - 0.12].flatMap((out) => F.bar([[-0.22, out * Math.sign(run), top(0) - 0.03, 0.08], [F.long + 0.22, out * Math.sign(run), top(F.long) - 0.03, 0.08]], 4, coat(shade(color, 0.8), 'timber'))),
    ...[-0.22, F.long + 0.22].flatMap((s) => F.bar([[s, 0.12 * Math.sign(run), top(Math.max(0, Math.min(F.long, s))) - 0.05, 0.09], [s, -(D.long + 0.12) * Math.sign(run), top(Math.max(0, Math.min(F.long, s))) - 0.05, 0.09]], 4, coat([0.5, 0.36, 0.27], 'timber'))),
    ...tiles(D, -0.12, D.long + 0.12, [past(ha > hb ? -0.1 : F.long + 0.1), high + 0.03], [past(ha > hb ? F.long + 0.25 : -0.25), low - 0.01], roof, 9, light),
    // The row of cap tiles along each edge of the slope.
    ...[0.02, -D.long].flatMap((out) => {
      const n = light ? 1 : Math.round(F.long / 0.34);
      return many(n, (i) => {
        const [s0, s1] = [(i * F.long) / n, Math.min(F.long, ((i + 1.12) * F.long) / n)];
        const edge = Math.sign(run) * (out > 0 ? 1 : 1);
        return F.bar([[s0, out * edge, top(s0) + 0.08, 0.07], [s1, out * edge, top(s1) + 0.1, 0.085]], light ? 4 : 7, coat(shade(roof, 0.82 + 0.3 * luck(i, 49)), 'tile'));
      });
    }),
  ];
};

// A heap of broken stone, with what has rolled away from it.
const heap = ([x, z], radius, tall, color, seed) => {
  const at = (i, j) => {
    const a = (i / 18) * Math.PI * 2;
    const far = radius * (j / 4) * (0.82 + 0.3 * drift((i % 18) * 0.7 + seed, j));
    const up = GROUND - 0.03 + tall * 0.92 * (1 - j / 4) ** 0.85 * (j ? 0.85 + 0.3 * luck(seed + (i % 18), j) : 1);
    return [x + Math.cos(a) * far, up, z + Math.sin(a) * far * 0.8];
  };
  const tone = (i, j) => shade(color, 0.82 + 0.2 * drift((i % 18) * 1.3, j * 2.1 + seed));
  return many(18, (i) => many(4, (j) => tinted([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], [tone(i, j), tone(i, j + 1), tone(i + 1, j + 1), tone(i + 1, j)], 'concrete')));
};
const gravel = ({ path, radius = 1.4, tall = 0.7, color = [0.62, 0.6, 0.56], light = false }) => path.flatMap(([x, z], k) => heap([x, z], radius, tall, color, k + radius).concat(many(light ? 90 : 1300, (i) => {
  const n = k * 997 + i;
  const loose = i % 9 === 0;
  const [turn, far] = [luck(n, 51) * Math.PI * 2, radius * (loose ? 1 + 0.8 * luck(n, 52) : Math.sqrt(luck(n, 52)))];
  const up = loose ? GROUND : GROUND - 0.01 + tall * Math.max(0, 1 - far / radius) * (0.75 + 0.25 * luck(n, 53));
  return pebble([x + Math.cos(turn) * far, up, z + Math.sin(turn) * far * 0.8], (light ? 0.14 : 0.03) + 0.05 * luck(n, 54) ** 2, color, n);
})));

// Ragged weeds where a wall meets the ground, to the left of the walk from a to b: clumps of blades and a few broad leaves
// and dry stalks, bunched in some places and missing in others. out is how far the wall face stands from that line.
const weeds = ({ path: [a, b], out = 0.12, per = 3.2, seed = 3, y = GROUND, light = false }) => {
  if (light) return [];
  const F = front(a, b);
  return many(Math.round(F.long * per), (i) => {
    const n = seed * 131 + i;
    const s = luck(n, 80) * F.long;
    const lush = drift(s * 0.8, seed);
    if (lush < 0.35) return [];
    const o = out + 0.14 * luck(n, 81) ** 2;
    const dry = luck(n, 82) < 0.22;
    const broad = !dry && luck(n, 83) < 0.3;
    return many(broad ? 7 : 13, (k) => {
      const m = n * 17 + k;
      const turn = luck(m, 84) * Math.PI * 2;
      const tall = (0.05 + 0.3 * luck(n, 85) ** 2 * lush) * (0.5 + 0.8 * luck(m, 86));
      const reach = (broad ? 0.09 : 0.05 + 0.1 * luck(m, 87)) * (0.5 + lush);
      const [ds, d_] = [Math.cos(turn) * reach, Math.abs(Math.sin(turn)) * reach];
      const half = broad ? 0.028 : 0.006;
      const color = dry ? [0.6, 0.52, 0.3] : [0.22 + 0.22 * luck(m, 88), 0.36 + 0.18 * luck(m, 89), 0.12];
      const root = (side) => F.at(s + side * 0.012, o, y);
      const bend = (side) => F.at(s + ds * 0.55 - (side * half * d_) / reach, o + d_ * 0.55 + (side * half * ds) / reach, y + tall * (broad ? 0.6 : 0.8));
      const tip = F.at(s + ds, o + d_, y + tall * (broad ? 0.45 : 0.85 + 0.3 * luck(m, 90)));
      const paint = plain(color);
      return [...tri(root(-1), root(1), bend(1), paint), ...tri(root(-1), bend(1), bend(-1), paint), ...tri(bend(-1), bend(1), tip, plain(shade(color, 1.15)))];
    });
  });
};

// What is fixed to a wall that runs from a to b, facing left of that walk: louvered vents, meter boxes and lamps.
const fittings = ({ path: [a, b], proud = 0.11, list = [] }) => {
  const G = front(a, b);
  const d = proud - 0.11;
  const F = { block: (s0, s1, o0, o1, ...rest) => G.block(s0, s1, o0 + d, o1 + d, ...rest), bar: (path, ...rest) => G.bar(path.map(([s, out, up, r]) => [s, out + d, up, r]), ...rest) };
  const grey = coat([0.72, 0.73, 0.7], 'concrete');
  const dark = coat([0.12, 0.12, 0.12], 'concrete');
  const made = {
    vent: ({ s, up, wide = 0.45, tall = 0.7 }) => [
      ...F.block(s, s + wide, 0.11, 0.15, up, up + tall, grey),
      ...many(Math.floor(tall / 0.08), (i) => F.block(s + 0.04, s + wide - 0.04, 0.15, 0.175, up + 0.03 + i * 0.08, up + 0.065 + i * 0.08, coat([0.55, 0.56, 0.54], 'concrete'))),
    ],
    meter: ({ s, up }) => [...F.block(s, s + 0.32, 0.11, 0.23, up, up + 0.44, grey), ...F.block(s + 0.05, s + 0.27, 0.23, 0.245, up + 0.2, up + 0.38, dark),
      ...F.bar([[s + 0.16, 0.14, up + 0.44, 0.02], [s + 0.16, 0.14, up + 2.3, 0.02]], 6, dark)],
    lamp: ({ s, up }) => [...F.block(s, s + 0.26, 0.11, 0.17, up, up + 0.2, dark), ...F.block(s + 0.03, s + 0.23, 0.17, 0.19, up + 0.03, up + 0.17, coat([0.85, 0.86, 0.8], 'glass'))],
  };
  return list.flatMap((one) => made[one.type](one));
};

// A plastic chair as sold everywhere here.
const chair = ({ path: [[x, z]], turn = 0, color = [0.7, 0.07, 0.05] }) => {
  const a = (turn * Math.PI) / 180;
  const F = front([x, z], [x + Math.cos(a), z + Math.sin(a)]);
  const paint = coat(color, 'timber');
  return [
    ...F.block(-0.24, 0.24, -0.23, 0.23, 0.7, 0.73, paint),
    ...[[-0.23, -0.22], [0.23, -0.22], [-0.23, 0.22], [0.23, 0.22]].flatMap(([s, o]) => F.bar([[s * 1.15, o * 1.15, GROUND, 0.018], [s, o, 0.71, 0.028]], 6, paint)),
    ...[-0.22, 0.22].flatMap((s) => F.bar([[s, -0.22, 0.72, 0.026], [s * 0.95, -0.3, 1.17, 0.022]], 6, paint)),
    ...[0.89, 1.01, 1.13].flatMap((y) => F.block(-0.22, 0.22, -0.25 - (y - 0.72) * 0.18, -0.235 - (y - 0.72) * 0.18, y, y + 0.07, paint)),
  ];
};

const apart = (x, z, path) => path.slice(1).reduce((best, [bx, bz], i) => {
  const [ax, az] = path[i];
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.min(best, Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k));
}, Infinity);
const within = (x, z, ring) => ring.reduce((inside, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !inside : inside;
}, false);

const YARD = [0.74, 0.69, 0.59];
// What the two layers of a beaten yard share: how much sand is left at each place, and how near a wall it is.
const sand = ({ path, way, half = 2.4, road = 2, walls = [], y = GROUND, color = [0.72, 0.63, 0.48] }) => {
  const cell = 0.4;
  // The grid holds the outline and the way with the ragged rim about them, which is widest where the cars turn.
  const around = [...[...path, ...way].map((p) => [p, half + 2.5]), [way.at(-1), 9]];
  const [x0, z0] = [0, 1].map((k) => Math.min(...around.map(([p, far]) => p[k] - far)));
  const [across, down] = [x0, z0].map((from, k) => Math.ceil((Math.max(...around.map(([p, far]) => p[k] + far)) - from) / cell));
  const ring = [...path, path[0]];
  const beside = (x, z) => walls.reduce((best, wall) => Math.min(best, apart(x, z, wall)), Infinity);
  const end = way.at(-1);
  // Both are asked for at the same corners many times over, so each place is worked out once, to the centimeter.
  const kept = (of) => {
    const seen = new Map();
    return (x, z) => {
      const key = Math.round((x - x0) * 100) * 100000 + Math.round((z - z0) * 100);
      let value = seen.get(key);
      if (value === undefined) seen.set(key, (value = of(x, z)));
      return value;
    };
  };
  // All of it within the lane and along the walls, thinning unevenly past them, and to nothing where the cars stop going.
  // The map draws a road under the lane, which ends square in the yard: the sand stays whole over it past the mouth.
  const thick = (x, z) => {
    const inside = (within(x, z, path) ? 1 : -1) * apart(x, z, ring);
    // Where the cars turn, at the end of the way, it spreads wider than the lane.
    const turning = 4.5 - Math.hypot(x - end[0], z - end[1]) + 4 * (drift(x * 0.4 + 17, z * 0.4) - 0.5);
    const reach = Math.max(inside, half - apart(x, z, way), turning);
    const ragged = 2.2 * (drift(x * 0.55 + 4, z * 0.55) - 0.5) + 0.8 * (drift(x * 1.9, z * 1.9 + 8) - 0.5);
    const trails = inside > 0 ? 1 : ramp(0.5, 8, Math.hypot(x - end[0], z - end[1]) + ragged);
    const open = ramp(-0.6, 1.5, reach + ragged) * trails;
    const over = ramp(road + 0.35 + 1.6 * Math.max(0, ragged + 0.6), road + 0.25, apart(x, z, way)) * ramp(5, 10, Math.hypot(x - way[0][0], z - way[0][1]));
    return Math.max(open, over, reach > -0.2 ? ramp(0.9, 0.45, beside(x, z)) : 0);
  };
  const cover = kept(thick);
  // Past the walls of the lane it takes on the color of the yard.
  const inland = way[Math.min(3, way.length - 1)];
  const hue = (x, z) => {
    const d = apart(x, z, way);
    const packed = ramp(2, 0.4, d + 1.4 * (drift(x * 0.5, z * 0.5) - 0.5));
    const damp = ramp(0.4, 0.95, drift(x * 0.21 + 7, z * 0.21)) * packed;
    const base = mix(mix(shade(color, 0.97 + 0.06 * drift(x * 0.9, z * 0.9)), [0.6, 0.5, 0.37], 0.55 * packed), [0.46, 0.39, 0.29], 0.55 * damp);
    // Broad pale stretches where the sun has dried it, dark ones that hold the damp, and mottling within both.
    const rough = 0.35 * (drift(x * 1.1, z * 1.1) - 0.5);
    const dried = mix(base, [0.83, 0.77, 0.63], 0.85 * ramp(0.5, 0.68, drift(x * 0.16 + 3, z * 0.16) + rough));
    const wet = mix(dried, [0.4, 0.34, 0.25], 0.8 * ramp(0.62, 0.74, drift(x * 0.19 + 31, z * 0.19 + 5) + rough));
    const grit = shade(wet, 0.9 + 0.2 * drift(x * 0.75 + 11, z * 0.75));
    const lane = mix(grit, [0.8, 0.73, 0.58], ramp(1.1, 0.15, beside(x, z) + 0.7 * (drift(x * 2.3, z * 2.3) - 0.5)));
    return mix(lane, YARD, 0.45 * ramp(8, 24, Math.hypot(x - inland[0], z - inland[1])));
  };
  const tone = kept(hue);
  // Within a few meters of its mouth the lane runs out over the pavers of the seafront.
  const under = (x, z) => (Math.hypot(x - way[0][0], z - way[0][1]) < 9 ? STREWN.pavers : STREWN.soil);
  // Triangles of sand, each corner told how much of it is left there.
  const strewn = (points, colors) => {
    // Where it is thin it has been trodden into the soil of the yard and taken its color.
    const mesh = tinted(points, colors.map((c, k) => mix(c, YARD, 0.6 * (1 - cover(points[k][0], points[k][2])))), 'earth');
    const set = under(points[0][0], points[0][2]);
    for (let at = 0; at < mesh.length; at += 10) mesh[at + 9] = set + cover(mesh[at], mesh[at + 2]);
    return mesh;
  };
  return { cover, beside, tone, strewn, x0, z0, across, down, cell, y, way, color };
};

// The old concrete of the lane showing through the sand, in broken pieces with sand washed over their edges and cracks across.
const slabs = ({ way, y = GROUND }, cover, tone) => way.slice(1, 3).flatMap((to, k) => {
  const F = front(way[k], to);
  return many(Math.floor(F.long / 1.7), (i) => {
    const n = i * 53 + 7 + 991 * k;
    const [s, out] = [i * 1.7 + 0.9 * luck(n, 70), 1.9 * (luck(n, 71) - 0.5)];
    const [along, across] = [0.5 + 1.1 * luck(n, 72), 0.25 + 0.65 * luck(n, 73)];
    const around = 30;
    const rim = Array.from({ length: around }, (_, j) => {
      const a = -(j / around) * Math.PI * 2;
      const r = 0.55 + 0.75 * drift(Math.cos(a) * 2.4 + n, Math.sin(a) * 2.4) + 0.22 * (luck(n + j, 74) - 0.5);
      return [s + Math.cos(a) * along * r, out + Math.sin(a) * across * r];
    });
    const spot = ([t, o], up) => F.at(t, o, y + up);
    const grey = (p, k) => { const [x, , z] = spot(p, 0); return mix(tone(x, z), shade([0.62, 0.6, 0.55], 0.85 + 0.3 * drift(x * 1.9, z * 1.9)), k); };
    const inner = rim.map(([t, o]) => [s + (t - s) * 0.91, out + (o - out) * 0.91]);
    const piece = many(around, (j) => {
      const next = (j + 1) % around;
      const edge = [rim[j], rim[next], inner[next], inner[j]];
      const heart = [inner[j], inner[next], [s, out]];
      return [edge, heart].flatMap((ring, part) => {
        const colors = ring.map((p, m) => (!part && m < 2 ? shade(grey(p, 0.55), 0.74) : grey(p, 0.82)));
        const points = ring.map((p) => spot(p, 0.019));
        return points.every(([x, , z]) => cover(x, z) > 0.9) ? level(points, colors) : [];
      });
    });
    const crack_ = i % 2 ? [] : many(7, (j) => {
      const at = (m) => [s + along * 0.18 * (luck(n + m, 75) - 0.5), out + across * 0.8 * (m / 3.5 - 1)];
      const points = [at(j), at(j + 1)].flatMap((p) => [spot(p, 0.022), spot([p[0] + 0.012, p[1]], 0.022)]);
      const ring = [points[0], points[2], points[3], points[1]];
      return cover(ring[0][0], ring[0][2]) > 0.9 ? level(ring, ring.map(([x, , z]) => shade(tone(x, z), 0.5))) : [];
    });
    return [...piece, ...crack_];
  });
});
// A flat face of the floor, its corners turned so that it looks up.
const level = (points, colors) => {
  const [a, b, c] = points;
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
  return tinted(up ? points : [...points].reverse(), up ? colors : [...colors].reverse(), 'slab');
};

// Sand beaten by cars over the ground inside path and within `half` of the way: packed and damp along the middle, two wheel
// tracks with the print of the tread, loose and pale against the walls, and small stones everywhere.
const earth = (item) => {
  const { cover, tone, strewn, x0, z0, across, down, cell, y, way } = sand(item);
  // The corners are shared between cells, so the colors run on without an edge.
  const made = new Map();
  const corner = (i, j) => {
    const key = j * (across + 1) + i;
    if (!made.has(key)) {
      const [x, z] = [x0 + i * cell, z0 + j * cell];
      made.set(key, [[x, y, z], tone(x, z), cover(x, z)]);
    }
    return made.get(key);
  };
  const ground = many(down, (j) => many(across, (i) => {
    const four = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
    return four.some(([, , left]) => left > 0) ? strewn(four.map(([p]) => p), four.map(([, c]) => c)) : [];
  }));
  // Two ruts, soft at their sides, that fade where the ground is hard, with the bars of the tread pressed into them.
  // Cars also turn and back in the open ground past the lane: two more passes wander across it.
  const roam = way.length < 4 ? [] : [[2.6, 0.9], [-2.9, 3.7]].map(([off, phase]) => ({ from: way[2], to: way.at(-1), k: way.length, off: (t) => off + 2.2 * Math.sin(t * 0.17 + phase), lift: 0.002 }));
  const tracks = [...way.slice(1).map((to, k) => ({ from: way[k], to, k, off: () => 0, lift: 0 })), ...roam].flatMap(({ from, to, k, off, lift }) => {
    const F = front(from, to);
    return [-0.75, 0.75].flatMap((out) => many(Math.ceil(F.long / 0.15), (i) => {
      const s = i * 0.15;
      const spot = (t, o) => F.at(t, out + off(t) + 0.22 * (drift(t * 0.22, out) - 0.5) + o, y + 0.012 + lift);
      const [x, , z] = spot(s, 0);
      if (cover(x, z) <= 0.05 || s >= F.long) return [];
      // They come and go with the ground, and die away over the last meters of the way.
      const strength = (t) => {
        const [px, , pz] = spot(t, 0);
        const left = Math.hypot(px - way.at(-1)[0], pz - way.at(-1)[1]);
        const turning = k === way.length ? Math.min(1, t / 6, (F.long - t) / 6) : 1;
        return ramp(0.25, 0.6, drift(t * 0.35, out * 3 + k)) * ramp(1.5, 11, left) * ramp(0.6, 1, cover(px, pz)) * Math.max(0, turning);
      };
      const paint = (t, o, deep) => {
        const [px, , pz] = spot(t, o);
        return shade(tone(px, pz), 1 - deep * strength(t));
      };
      const t1 = Math.min(F.long, s + 0.3);
      const strip = [[-0.24, 0], [-0.13, 0.2], [0.13, 0.2], [0.24, 0]];
      const band = i % 2 ? [] : strip.slice(1).flatMap(([o1, d1], j) => {
        const [o0, d0] = strip[j];
        return strewn([spot(s, o0), spot(t1, o0), spot(t1, o1), spot(s, o1)], [paint(s, o0, d0), paint(t1, o0, d0), paint(t1, o1, d1), paint(s, o1, d1)]);
      });
      // One bar of the tread, pointed like the letter it leaves.
      const bar = strength(s) < 0.6 ? [] : [-1, 1].flatMap((half_) => {
        const at = [[s, 0], [s + 0.05, half_ * 0.12], [s + 0.11, half_ * 0.12], [s + 0.06, 0]];
        const dark = paint(s, 0, 0.33);
        return strewn((half_ > 0 ? at.reverse() : at).map(([t, o]) => [spot(t, o)[0], y + 0.016 + lift, spot(t, o)[2]]), [dark, dark, dark, dark]);
      });
      return [...band, ...bar];
    }));
  });
  return [...ground, ...tracks, ...slabs(item, cover, tone)];
};

// Small stones loose on that ground, thickest along the walls.
const crumbs = (item) => {
  const { cover, beside, tone, x0, z0, across, down, cell, y } = sand(item);
  const stones = many(2600, (i) => {
    const [x, z] = [x0 + luck(i, 64) * across * cell, z0 + luck(i, 65) * down * cell];
    if (cover(x, z) < 0.3 + 0.6 * luck(i, 69) || (beside(x, z) > 1.2 && luck(i, 66) < 0.4)) return [];
    return pebble([x, y, z], 0.008 + 0.028 * luck(i, 67) ** 4, shade(tone(x, z), luck(i, 68) > 0.5 ? 1.25 : 0.95), i);
  });
  return stones;
};

export const ALLEY = { earth: crumbs, limewall, tinshed, awning, skillion, gravel, fittings, chair, weeds };
export const ALLEY_LIGHTENS = ['limewall', 'tinshed', 'awning', 'skillion', 'gravel', 'weeds'];
export const ALLEY_FLOOR = { earth };
