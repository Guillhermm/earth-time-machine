// The pieces of the road past the last bend that no other street has: the water tank on its column and the traveler's palm.
import { BANK, DETAIL_ROLE, STREWN, coat, front, lathe, luck, shade, tufts, whereabouts } from './detail.js';
import { blade } from './galhetas.js';
import { toneOf, washed } from './lane.js';
import { rod, tri } from './shapes.js';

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

// Flat slats with gaps between them under a top line that may slope, high giving the height at a and at b: two rails and
// a post at each end behind them.
const pickets = ({ path: [a, b], high = [1.9, 1.9], wide = 0.1, gap = 0.07, color, low = 0.08, seed = 3, light = false }) => {
  const F = front(a, b);
  const top = (s) => high[0] + ((high[1] - high[0]) * s) / F.long;
  const n = Math.max(2, Math.round((F.long + gap) / (wide + gap)));
  const each = (F.long - wide) / (n - 1);
  const paint = (k) => coat(shade(color, k), 'timber');
  const slats = many(n, (i) => {
    const s = i * each + 0.008 * (luck(seed + i, 1) - 0.5);
    const tall = top(s + wide / 2) + 0.025 * (luck(seed + i, 2) - 0.5);
    // Weathered paint: some slats have faded more than others.
    const tone = paint(0.86 + 0.2 * luck(seed + i, 3) - (luck(seed + i, 4) > 0.9 ? 0.12 : 0));
    return light ? F.face(s, s + wide, 0.012, low, tall, tone) : [...F.block(s, s + wide, -0.012, 0.012, low, tall - 0.03, tone), ...F.block(s + 0.012, s + wide - 0.012, -0.01, 0.01, tall - 0.03, tall, tone)];
  });
  const rails = [0.3, 1].flatMap((part) => many(light ? 1 : 6, (i) => {
    const [s0, s1] = [(i * F.long) / (light ? 1 : 6), ((i + 1) * F.long) / (light ? 1 : 6)];
    const y = part === 1 ? top((s0 + s1) / 2) - 0.32 : low + 0.25;
    return F.block(s0, s1, -0.05, -0.012, y, y + 0.07, paint(0.8));
  }));
  const posts = [[0, high[0]], [F.long - 0.09, high[1]]].flatMap(([s, tall]) => F.block(s, s + 0.09, -0.08, -0.012, -0.2, tall + 0.05, paint(0.75)));
  return [...slats, ...rails, ...posts];
};

const lump = ([x, y, z], r, seed, paint) => {
  const at = (i) => {
    const a = (i / 5) * Math.PI * 2 + 0.6 * (luck(seed, i) - 0.5);
    const k = r * (0.7 + 0.6 * luck(seed + 1, i));
    return [x + Math.cos(a) * k, y, z + Math.sin(a) * k];
  };
  const crown = [x + 0.3 * r * (luck(seed, 8) - 0.5), y + r * (0.5 + 0.4 * luck(seed, 9)), z];
  return many(5, (i) => tri(at(i), crown, at((i + 1) % 5), paint));
};

// Where soil meets paving the edge is never a ruled line: washes of earth lie over it, with loose stones and tufts. The
// path is that edge, and y the height of the paving.
const spill = ({ path, y = 0.274, color = [0.42, 0.34, 0.24], seed = 11, light = false }) => (light ? [] : path.slice(1).flatMap((b, k) => {
  const F = front(path[k], b);
  const n = seed * 613 + k * 97;
  const washes = many(Math.floor(F.long / 0.7), (i) => {
    const s = i * 0.7 + 0.35;
    const [reach, deep] = [0.14 + 0.12 * luck(n + i, 1), 0.1 + 0.13 * luck(n + i, 2)];
    const middle = F.at(s, 0.05 * (luck(n + i, 3) - 0.5), y + 0.028);
    const rim = (j) => {
      const a = (j / 9) * Math.PI * 2;
      const r = 0.6 + 0.8 * luck(n + i * 9 + j, 4);
      return F.at(s + Math.cos(a) * reach * r, Math.sin(a) * deep * r, y - 0.004);
    };
    const paint = coat(shade(color, 0.85 + 0.35 * luck(n + i, 5)), 'earth');
    return many(9, (j) => tri(rim(j), middle, rim((j + 1) % 9), paint));
  });
  const stones = many(Math.round(F.long * 7), (i) => {
    const m = n + i * 3;
    const at = F.at(luck(m, 6) * F.long, 0.6 * (luck(m, 7) - 0.5), y + 0.002);
    return lump(at, 0.012 + 0.045 * luck(m, 8) ** 3, m, coat(shade([0.55, 0.5, 0.42], 0.65 + 0.6 * luck(m, 9)), 'concrete'));
  });
  return [...washes, ...stones, ...tufts(F, -0.25, 0.25, 7, n, y - 0.004, 1.2, [0.95, 0.9, 0.8])];
}));

// Earth that has crept over the edge of a floor, so that no line of it is ruled: path is the edge, wandering 10 to 40 cm
// across it, thinning into grains on both sides, with grass through it. With low, what lies past the floor is that far down
// and the earth is banked to it, out being the left of the path.
const brim = ({ path: [a, b], y = 0.27, low, color = [0.42, 0.34, 0.24], seed = 1, wide = 1, light = false, joined = [false, false] }) => {
  const F = front(a, b);
  const n = Math.max(1, Math.round(F.long / 0.3));
  // shrink and held narrow and thin a row of the rounded tail past an end.
  const row = (i, s, shrink = 1, held = 1) => {
    const wave = 0.55 * Math.sin(s * 1.7 + seed) + 0.3 * Math.sin(s * 4.3 + seed * 2.3) + 0.3 * (luck(seed + i, 41) - 0.5);
    const across = low === undefined
      ? [[-0.46 + 0.26 * wave, 0, y], [-0.16 + 0.26 * wave, 0.98, y], [0.1 + 0.2 * wave, 0.98, y], [0.36 + 0.2 * wave, 0, y]]
      : [[-0.35 + 0.12 * wave, 0, y], ...[-0.04 + 0.12 * wave, 0.28 + 0.16 * wave, 0.55 + 0.28 * wave].map((out, k) => [out, BANK[k].cover, low + (y - low) * BANK[k].up])];
    const tone = shade(color, 0.9 + 0.2 * luck(seed + i, 42));
    // Thin at a free end too, or it stops there on a square cut. Where another seam goes on from it, thinning would pinch.
    const end = (i === 0 && !joined[0]) || (i === n && !joined[1]) ? 0.3 : 1;
    return across.map(([out, cover, up]) => [...F.at(s, out * wide * shrink, up + 0.004), 0, 1, 0, ...tone, STREWN.soil + cover * end * held]);
  };
  // Where two seams turn a corner their square ends leave the outer side of it open, with the gray ground cut square
  // there, so a joined end runs on in a rounded tail.
  const tail = (i, s, way) => [0.4, 0.75, 1].map((t) => row(i, s + way * 0.55 * wide * t, Math.sqrt(1 - 0.85 * t * t), 1 - 0.4 * t));
  const rows = [
    ...(joined[0] ? tail(0, 0, -1).reverse() : []),
    ...Array.from({ length: n + 1 }, (_, i) => row(i, (i / n) * F.long)),
    ...(joined[1] ? tail(n, F.long, 1) : []),
  ];
  const earth = rows.slice(1).flatMap((row, i) => row.slice(1).flatMap((d, j) => {
    const [p, q, r] = [rows[i][j], row[j], rows[i][j + 1]];
    return [...p, ...q, ...d, ...p, ...d, ...r];
  }));
  if (light) return earth;
  return earth.concat(Array.from({ length: Math.round(F.long * 1.4 * wide * wide) }, (_, k) => {
    const s = luck(seed + k, 43) * (F.long - 0.2);
    const out = (low === undefined ? 0 : 0.1) + 0.4 * wide * (luck(seed + k, 44) - 0.5);
    const [[x0, , z0], [x1, , z1]] = [F.at(s, out, 0), F.at(s + 0.2, out, 0)];
    return tufts(front([x0, z0], [x1, z1]), -0.08, 0.08, 10, seed * 31 + k, y - 0.012, 0.5 + 0.7 * luck(seed + k, 45));
  }).flat());
};

// The blocks of a paving that gives way one by one: hexagons on the same lattice the shader draws that paving with, so that
// those left carry on from it. along a to b each is kept with a chance that goes from kept[0] to kept[1], less at the sides.
const LATTICE = { cobbles: [0.26, 0.45], pavers: [0.3, 0.52] };
const ROLE = { cobbles: DETAIL_ROLE.cobbles, pavers: 9 };
const blocks = ({ path: [a, b], width, paving = 'cobbles', kept = [1, 0], seed = 1 }) => {
  const F = front(a, b);
  const [x, z] = whereabouts();
  const [cx, cz] = LATTICE[paving];
  const far = Math.hypot(F.long, width / 2);
  const [mx, mz] = [x + (a[0] + b[0]) / 2, z + (a[1] + b[1]) / 2];
  const [ux, uz] = [(b[0] - a[0]) / F.long, (b[1] - a[1]) / F.long];
  return [0, 0.5].flatMap((half) => Array.from({ length: Math.ceil((2 * far) / cx) }, (_, i) => Array.from({ length: Math.ceil((2 * far) / cz) }, (__, j) => {
    const [u, v] = [Math.floor((mx - far) / cx) + i, Math.floor((mz - far) / cz) + j];
    const [px, pz] = [(u + half) * cx - x - a[0], (v + half) * cz - z - a[1]];
    const [s, out] = [px * ux + pz * uz, pz * ux - px * uz];
    if (s < 0 || s > F.long || Math.abs(out) > width / 2) return [];
    const n = seed + u * 131 + v * 17 + half * 2;
    const t = s / F.long;
    const chance_ = kept[0] + (kept[1] - kept[0]) * t - 1.4 * t * (1 - t) * Math.max(0, Math.abs(out) / (width / 2) - 0.5);
    return [{ center: [a[0] + px, a[1] + pz], held: luck(n, 51) < chance_, n }];
  }).flat()).flat());
};
const setts = (item) => {
  const { y = 0.27, color, paving = 'cobbles' } = item;
  const r = LATTICE[paving][0] / 2;
  const rim = [[1, 0.5774], [0, 1.1547], [-1, 0.5774], [-1, -0.5774], [0, -1.1547], [1, -0.5774]];
  return blocks(item).filter(({ held }) => held).flatMap(({ center: [px, pz], n }) => {
    const tone = [...shade(color, 0.93 + 0.14 * luck(n, 52)), ROLE[paving]];
    const at = ([u, v]) => [px + u * r, y + 0.0015 * (n % 3), pz + v * r, 0, 1, 0, ...tone];
    return rim.flatMap((p, k) => [...at([0, 0]), ...at(rim[(k + 1) % 6]), ...at(p)]);
  });
};
// Grass in the places the blocks have left.
const settGrass = (item) => {
  const { y = 0.27, seed = 1, grass = false, light = false } = item;
  if (light || !grass) return [];
  return blocks(item).filter(({ held, n }) => !held && luck(n, 53) < 0.5).flatMap(({ center: [px, pz], n }) => tufts(front([px - 0.1, pz], [px + 0.1, pz]), -0.08, 0.08, 8, seed + n, y - 0.012, 0.4 + 0.6 * luck(n, 54)));
};

export const LESTE_FLOOR = { setts };
export const LESTE = { setts: settGrass, watertank, ravenala, pickets, spill, brim };
export const LESTE_LIGHTENS = ['watertank', 'ravenala', 'pickets', 'spill', 'brim', 'setts'];
