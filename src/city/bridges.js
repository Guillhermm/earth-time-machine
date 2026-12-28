import { LOOSE, coat, front, luck, shade } from './detail.js';
import { tri } from './shapes.js';

// The bridges of the map, all built the same way. Only the small one over the creek on the riverside street appears in street
// photos; the form of the others is illustration. Their many pieces are one box, one stone and one weed drawn over and over
// by the sward; only the approaches, shaped to each bank, are meshes of their own.

// Up to this width in meters the map means a footbridge.
export const FOOT_WIDE = 4;
const SINCE = 1901;
const CONCRETE = [0.62, 0.6, 0.55];
const WORN = [0.45, 0.44, 0.41];
const TIMBER = [0.4, 0.36, 0.29];
const DAMP_WOOD = [0.7, 0.78, 0.62];
const GRIME = [0.7, 0.68, 0.6];
const EARTH = [0.42, 0.33, 0.22];
const STONE = [0.43, 0.41, 0.37];
// Past this distance in meters from the eye an approach is a few pixels, and not worth a draw.
export const APPROACH_NEAR = 400;
// A bridge is shaped as the eye comes this near, as a street is; until then, and well past it, the road's surface stands.
export const BRIDGE_WITHIN = 800;
// The rail of a long one still draws a line far off, and would be seen to appear: it is shaped as far as its pieces show.
export const LONG_BRIDGE = 60;
const FORM = {
  foot: { lift: 0.62, thick: 0.16, ramp: 2.4, rail: 1, every: 1.5 },
  road: { lift: 0.62, thick: 0.34, ramp: 6, rail: 0.92, every: 2.2 },
};

// Each bridge of bridges.bin as a landmark: its middle, its heading and the ground under the places that shape it, all
// heights from the ground at the middle, which is where the shader stands it.
export const readBridges = (data, { width, depth }, heightAt) => Array.from({ length: Math.floor(data.length / 6) }, (_, i) => {
  const [ax, az, bx, bz] = [0, 1, 2, 3].map((k) => (data[i * 6 + k] / 65535) * (k % 2 ? depth : width));
  const wide = data[i * 6 + 4] / 100;
  const [x, z, long] = [(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az)];
  if (long < 1) return null;
  const turn = Math.atan2(bz - az, bx - ax);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const { ramp } = FORM[wide <= FOOT_WIDE ? 'foot' : 'road'];
  const base = heightAt(x, z);
  const half = long / 2;
  const at = (s) => heightAt(x + cos * s, z + sin * s) - base;
  const steps = Math.max(2, Math.ceil(long / 0.6));
  const reach = half + ramp;
  const items = [{ kind: 'span', path: [[-cos * reach, -sin * reach], [cos * reach, sin * reach]] }];
  return {
    model: 'bridge', sown: true, within: long > LONG_BRIDGE ? PIECES_FAR : BRIDGE_WITHIN, near: APPROACH_NEAR, seed: i + 1, x, z, turn, wide, long, base, from: SINCE, to: Infinity, items,
    under: Array.from({ length: steps + 1 }, (_, k) => at((k / steps) * long - half)),
    approach: [-1, 1].map((side) => [0, 0.5, 1].map((f) => at(side * (half + f * ramp)))),
    beyond: [at(-half - 12), at(half + 12)],
  };
}).filter(Boolean);

// The deck rests on the higher bank, and higher still when the road beyond it climbs.
export const deckOf = ({ wide, approach, beyond }) =>
  Math.max(approach[0][0], approach[1][0], Math.max(...beyond) - 0.4) + FORM[wide <= FOOT_WIDE ? 'foot' : 'road'].lift;

const groundAt = ({ under, long }, s) => {
  const f = Math.min(1, Math.max(0, s / long + 0.5)) * (under.length - 1);
  const i = Math.min(under.length - 2, Math.floor(f));
  return under[i] + (under[i + 1] - under[i]) * (f - i);
};

// A stone of no regular shape, one unit across: eight faces about a middle, each corner pushed its own way.
export const stoneShape = (v) => {
  const seed = 311 + v * 17;
  const corner = (k, dx, dy, dz) => {
    const r = 0.5 * (0.65 + 0.7 * luck(seed, k));
    return [dx * r + (luck(seed, k + 7) - 0.5) * 0.25, dy * r * 0.6 + 0.2, dz * r + (luck(seed, k + 13) - 0.5) * 0.25];
  };
  const [e, w, up, down, s, n] = [corner(1, 1, 0, 0), corner(2, -1, 0, 0), corner(3, 0, 1, 0), corner(4, 0, -1, 0), corner(5, 0, 0, 1), corner(6, 0, 0, -1)];
  const paint = coat([1, 1, 1], 'concrete');
  return [[up, s, e], [up, w, s], [up, n, w], [up, e, n], [down, e, s], [down, s, w], [down, w, n], [down, n, e]].flatMap(([a, b, c]) => tri(a, b, c, paint));
};

// How dark the heart of each blotch is against the slab: the first two for what drips, the others for wheel tracks.
const BLOT_HEART = [0.925, 0.945, 0.955, 0.97];
// A blotch one unit across, many cornered and uneven, lying flat so that it is lit as the slab under it is. Its rim is the
// slab's own tone, so that it has no edge.
export const blotShape = (v) => {
  const seed = 523 + v * 29;
  const sides = 16;
  const role = coat([1, 1, 1], 'concrete')[3];
  const corner = (i, share, tone) => {
    const [a, r] = [((i % sides) / sides) * Math.PI * 2, share * (0.3 + 0.3 * luck(seed, i % sides))];
    return [Math.sin(a) * r, 0, Math.cos(a) * r, 0, 1, 0, tone, tone, tone, role];
  };
  const heart = BLOT_HEART[v];
  return Array.from({ length: sides }, (_, i) => {
    const [a, b, c, d] = [corner(i, 0.45, heart), corner(i + 1, 0.45, heart), corner(i, 1, 1), corner(i + 1, 1, 1)];
    return [corner(0, 0, heart), a, b, a, c, d, a, d, b].flat();
  }).flat();
};

// The approaches: a fill of earth up to the deck, walked or driven bare down the middle, ragged and grown over at its sides.
const ramp = (one, F, side, deck, light) => {
  const foot = one.wide <= FOOT_WIDE;
  const form = FORM[foot ? 'foot' : 'road'];
  const heights = one.approach[side < 0 ? 0 : 1];
  const half = one.wide / 2;
  const rows = light ? 2 : Math.ceil(form.ramp / 0.5);
  const across = light ? [-1, 0, 1] : [-1, -0.62, -0.2, 0.2, 0.62, 1];
  const along = (f) => {
    const k = f < 0.5 ? 0 : 1;
    const ground = heights[k] + (heights[k + 1] - heights[k]) * (f * 2 - k);
    return { s: side * (one.long / 2 + f * form.ramp), ground, top: deck + (ground + 0.03 - deck) * f };
  };
  const seed = one.seed * 13 + side * 5 + 9;
  // Each row across: the foot of one shoulder, the walked surface and the foot of the other.
  const grid = Array.from({ length: rows + 1 }, (_, r) => {
    const p = along(r / rows);
    const rough = light || r === 0 ? 0 : 1;
    const jitter = (k, size) => (luck(seed + r * 17, k) - 0.5) * size * rough;
    const spread = 0.35 + 0.8 * Math.max(0, p.top - p.ground) + jitter(40, 0.5);
    const surface = across.map((f, k) => F.at(p.s + jitter(k, 0.22), f * half + jitter(k + 8, 0.2), p.top + jitter(k + 16, foot ? 0.05 : 0.02)));
    return [F.at(p.s + jitter(30, 0.4), -half - spread, p.ground - 0.12), ...surface, F.at(p.s + jitter(31, 0.4), half + spread, p.ground - 0.12)];
  });
  // One color to each corner, so that the patches blend instead of showing the triangles. Earth and growth are loose ground,
  // grained, with small stones and breaking into crumbs at the foot; a road keeps its deck's concrete up the middle.
  const color = (r, k, loose) => {
    const foots = k === 0 || k === across.length + 1;
    const edge = k === 1 || k === across.length;
    const green = foots || (edge && luck(seed + r, k * 3) > 0.35);
    const worn = foot && !edge && !foots ? 1.14 : 1;
    const tone = shade(green ? [0.3, 0.33, 0.16] : loose ? EARTH : WORN, worn * (0.88 + 0.22 * luck(seed + r * 7, k)));
    return loose ? [...tone, LOOSE + (foots ? 0 : 0.98)] : coat(tone, 'concrete');
  };
  const parts = grid.slice(1).flatMap((next, r) => next.slice(1).flatMap((_, i) => {
    const [a, b, c, d] = [[r, i], [r, i + 1], [r + 1, i], [r + 1, i + 1]];
    // Both kinds of surface never meet inside one face: the number that tells them apart would be blended across it.
    const loose = foot || i === 0 || i === across.length;
    // Trodden ground is lit as level ground is.
    return (side > 0 ? [a, b, d, a, d, c] : [d, b, a, c, d, a]).flatMap(([row, k]) => [...grid[row][k], 0, 1, 0, ...color(row, k, loose)]);
  }));
  return parts;
};

// Weeds and pebbles on the shoulders of an approach.
const overgrown = (one, put, side, deck) => {
  const foot = one.wide <= FOOT_WIDE;
  const form = FORM[foot ? 'foot' : 'road'];
  const heights = one.approach[side < 0 ? 0 : 1];
  const half = one.wide / 2;
  const seed = one.seed * 13 + side * 5 + 9;
  const along = (f) => {
    const k = f < 0.5 ? 0 : 1;
    const ground = heights[k] + (heights[k + 1] - heights[k]) * (f * 2 - k);
    return { s: side * (one.long / 2 + f * form.ramp), ground, top: deck + (ground + 0.03 - deck) * f };
  };
  [-1, 1].forEach((edge) => Array.from({ length: Math.round(form.ramp * (foot ? 22 : 14)) }, (_, i) => {
    const n = seed * 101 + i + edge * 37;
    const [u, v] = [luck(n, 61), luck(n, 62)];
    const p = along(u);
    const spread = 0.35 + 0.8 * Math.max(0, p.top - p.ground);
    put.weed(p.s, edge * (half - 0.04 + v * spread), p.top + (p.ground - p.top) * v - 0.05, (foot ? 1.2 : 1.6) * (0.7 + 0.8 * luck(n, 63)), n);
  }));
  Array.from({ length: Math.round(form.ramp * Math.min(one.wide, 5)) }, (_, i) => {
    const p = along(luck(seed, i + 300));
    put.stone(p.s, (luck(seed, i + 302) - 0.5) * one.wide * 1.1, p.top - 0.01, 0.05 + 0.1 * luck(seed, i + 301) ** 2, seed * 71 + i);
  });
};

// What holds each end: a concrete face going into the bank, wings turned back along the sides and stones at its foot.
const abutment = (one, put, side, deck) => {
  const { thick } = FORM[one.wide <= FOOT_WIDE ? 'foot' : 'road'];
  const half = one.wide / 2;
  const end = side * (one.long / 2);
  const low = groundAt(one, end) - 0.9;
  const paint = shade(CONCRETE, 0.78);
  put.box(end - 0.3, end + 0.3, -half - 0.12, half + 0.12, low, deck - thick, paint);
  [-1, 1].forEach((edge) => put.box(end - 0.15 + side * 0.3, end + 0.15 + side * 1.1, edge * half - 0.14, edge * half + 0.14, low, deck - thick - 0.18, paint));
  const inward = -side;
  Array.from({ length: Math.round(Math.min(one.wide, 8) * 1.6) + 4 }, (_, i) => {
    const seed = one.seed * 211 + i + side * 57 + 101;
    const s = end + inward * (0.25 + 1.3 * luck(seed, 1) ** 2);
    const size = 0.2 + 0.4 * luck(seed, 3) ** 2;
    put.stone(s, (luck(seed, 2) - 0.5) * (one.wide + 1.6), groundAt(one, s) - 0.04, size, seed);
  });
  Array.from({ length: 16 }, (_, i) => {
    const n = one.seed * 7 + side + i * 29 + 3;
    const out = (i % 2 ? -1 : 1) * (half + 0.15 + luck(n, 64) * 0.9);
    const s = end + inward * (luck(n, 65) * 1.3 - 0.2);
    put.weed(s, out, groundAt(one, s) - 0.02, 1 + 0.8 * luck(n, 66), n);
  });
};

const places = (long, every) => {
  const bays = Math.max(1, Math.round(long / every));
  return Array.from({ length: bays + 1 }, (_, k) => (k / bays) * long - long / 2);
};

// Planks laid across two beams, posts that start below the deck and two rails, all weathered each in its own way.
const footbridge = (one, put, deck, light) => {
  const half = one.wide / 2;
  const [lo, hi] = [-one.long / 2, one.long / 2];
  const { thick, rail, every } = FORM.foot;
  const wood = (seed, k = 1) => shade(TIMBER, k * (0.82 + 0.34 * luck(one.seed, seed)));
  if (light) put.box(lo, hi, -half, half, deck - 0.1, deck, wood(1), 'timber');
  else {
    places(one.long, 0.2).slice(1).forEach((next, i) => {
      const s = next - one.long / Math.round(one.long / 0.2);
      const top = deck - 0.012 * luck(i, one.seed);
      put.box(s + 0.006, next - 0.012, -half - 0.05 * luck(i, 3), half + 0.05 * luck(i, 4), top - 0.045, top, wood(i + 40), 'timber');
    });
  }
  [-1, 1].forEach((edge) => put.box(lo, hi, edge * (half - 0.22) - 0.07, edge * (half - 0.22) + 0.07, deck - thick - 0.04, deck - 0.05, wood(edge + 3, 0.7), 'timber'));
  const stands = places(one.long, every);
  [-1, 1].forEach((edge) => {
    const out = edge * (half + 0.045);
    stands.forEach((s, i) => {
      const lean = (luck(one.seed + i, edge + 2) - 0.5) * 0.05;
      const post = wood(i + edge * 20 + 60, 1.18);
      const damp = deck + 0.12 + 0.22 * luck(i, edge + 8);
      // Rain keeps the foot of each post damp and green.
      put.box(s - 0.052 + lean, s + 0.052 + lean, out - 0.052, out + 0.052, deck - thick - 0.12, damp, post.map((v, c) => v * DAMP_WOOD[c]), 'timber');
      put.box(s - 0.05 + lean, s + 0.05 + lean, out - 0.05, out + 0.05, damp, deck + rail + 0.06 * luck(i, edge + 5), post, 'timber');
    });
    [0.52, rail - 0.06].forEach((up) => stands.slice(1).forEach((b, i) => {
      const sag = (luck(one.seed + i, up * 10 + edge) - 0.5) * 0.03;
      put.box(stands[i] - 0.03, b + 0.03, out - 0.035, out + 0.035, deck + up + sag, deck + up + sag + 0.085, wood(i + edge * 30 + Math.round(up * 100), 1.04), 'timber');
    }));
  });
  places(one.long, 3.2).slice(1, -1).forEach((s) => [-1, 1].forEach((edge) =>
    put.box(s - 0.07, s + 0.07, edge * (half - 0.22) - 0.07, edge * (half - 0.22) + 0.07, groundAt(one, s) - 0.6, deck - thick, wood(Math.round(s * 7) + edge, 0.55), 'timber')));
};

// What weather and wheels leave on the slab: blotches by the curbs, and two broken tracks a little darker than the rest.
const stained = (one, put, deck) => {
  const half = one.wide / 2;
  const mark = (s, o, long, wide, kind, n) => put.stain(s, o, deck, long, wide, shade(WORN, 0.99 + 0.02 * luck(n, 84)), n, kind);
  [-1, 1].forEach((edge) => {
    Array.from({ length: Math.round(one.long / 0.8) }, (_, i) => {
      const n = one.seed * 307 + edge * 11 + i * 3;
      const wide = 0.16 + 0.26 * luck(n, 81);
      mark((luck(n, 82) - 0.5) * (one.long - 1.2), edge * (half - 0.33 - wide * 0.4), 0.3 + 0.7 * luck(n, 83) ** 2, wide, 0, n);
    });
    Array.from({ length: Math.round(one.long / 0.7) }, (_, i) => {
      const n = one.seed * 401 + edge * 13 + i * 5;
      mark((luck(n, 85) - 0.5) * (one.long - 2), edge * half * 0.42 + (luck(n, 86) - 0.5) * 0.24, 0.6 + luck(n, 87), 0.14 + 0.16 * luck(n, 88), 2, n);
    });
  });
};

// A concrete slab cast in lengths, marked by use, a chipped curb at each edge and a low rail on posts.
const roadbridge = (one, put, deck, light) => {
  const half = one.wide / 2;
  const [lo, hi] = [-one.long / 2, one.long / 2];
  const { thick, rail, every } = FORM.road;
  const cast = places(one.long, light ? one.long : 3.2);
  cast.slice(1).forEach((b, i) => {
    const a = cast[i] + (light ? 0 : 0.02);
    put.box(a, b, -half, half, deck - thick, deck, shade(WORN, 0.98 + 0.04 * luck(one.seed, i)));
    // The joint between one casting and the next, filled with tar.
    if (!light && i) put.box(cast[i] - 0.01, a + 0.01, -half + 0.3, half - 0.3, deck - 0.03, deck - 0.004, shade(WORN, 0.45));
  });
  if (!light) stained(one, put, deck);
  [-1, 0, 1].forEach((k) => put.box(lo, hi, k * (half - 0.6) - 0.2, k * (half - 0.6) + 0.2, deck - thick - 0.26, deck - thick, shade(CONCRETE, 0.66)));
  const stands = places(one.long, every);
  [-1, 1].forEach((edge) => {
    places(one.long, light ? one.long : 1.1).slice(1).forEach((b, i, all) => {
      const a = b - one.long / all.length;
      const high = 0.15 + (light ? 0 : 0.03 * (luck(one.seed + i, edge + 4) - 0.5));
      const [inner, outer] = [edge * (half - 0.3), edge * (half + 0.06)];
      put.box(a + (light ? 0 : 0.012), b, Math.min(inner, outer), Math.max(inner, outer), deck - 0.12, deck + high, shade(CONCRETE, 0.92 + 0.16 * luck(i, edge + 8)));
    });
    const out = edge * (half - 0.11);
    stands.forEach((s, i) => {
      const lean = (luck(one.seed + i, edge + 2) - 0.5) * 0.025;
      const paint = shade(CONCRETE, 0.86 + 0.18 * luck(i, edge + 6));
      const splashed = light ? deck + 0.1 : deck + 0.24 + 0.14 * luck(i, edge + 9);
      if (!light) put.box(s - 0.092 + lean, s + 0.092 + lean, out - 0.092, out + 0.092, deck + 0.1, splashed, paint.map((v, c) => v * GRIME[c]));
      put.box(s - 0.09 + lean, s + 0.09 + lean, out - 0.09, out + 0.09, splashed, deck + rail, paint);
      if (!light) put.box(s - 0.11 + lean, s + 0.11 + lean, out - 0.11, out + 0.11, deck + rail, deck + rail + 0.06, paint);
    });
    (light ? [rail - 0.14] : [0.45, rail - 0.14]).forEach((up) => stands.slice(1).forEach((b, i) => {
      const [a, z] = [stands[i] + 0.09, b - 0.09];
      // Cast in one length and stained in patches by the rain.
      const stains = light ? [a, z] : [a, a + (z - a) * (0.25 + 0.5 * luck(i, up * 7 + edge)), z];
      stains.slice(1).forEach((to, k) => put.box(stains[k], to, out - 0.045, out + 0.045, deck + up, deck + up + 0.09, shade(CONCRETE, 0.86 + 0.2 * luck(i * 2 + k, up * 10 + edge))));
    }));
  });
  places(one.long, 12).slice(1, -1).forEach((s) => {
    put.box(s - 0.3, s + 0.3, -half + 0.5, half - 0.5, groundAt(one, s) - 1.2, deck - thick - 0.26, shade(CONCRETE, 0.7));
    put.box(s - 0.42, s + 0.42, -half + 0.3, half - 0.3, deck - thick - 0.44, deck - thick - 0.26, shade(CONCRETE, 0.76));
  });
};

// Up to this distance in meters from a bridge it is drawn piece by piece, and past it in its few large pieces.
export const PIECES_NEAR = 45;
const PIECES_FAR = 2500;
// Every piece of a bridge as the sward draws it: the shape, the place in city meters and height over the sea, the heading,
// the size and the color.
export const bridgePieces = (one) => {
  const deck = deckOf(one);
  const [cos, sin] = [Math.cos(one.turn), Math.sin(one.turn)];
  const out = [];
  const about = { x: one.x, z: one.z, reach: one.long / 2 };
  // s runs along the bridge from its middle and o across it, to the left.
  const place = (name, s, o, y, size, color, band) => out.push({ name, from: one.from, to: one.to, about, band,
    row: [one.x + cos * s + sin * o, one.z + sin * s - cos * o, one.base + y, one.turn, ...size, 1, ...color] });
  const putting = (band, fine) => ({
    box: (s0, s1, o0, o1, y0, y1, color, kind = 'concrete') => place(`box-${kind}`, (s0 + s1) / 2, (o0 + o1) / 2, y0, [s1 - s0, y1 - y0, o1 - o0], color, band),
    stone: (s, o, y, size, n) => fine && place(`stone-${n % 3}`, s, o, y, [size, size, size], shade(STONE, 0.8 + 0.4 * luck(n, 20)), [0, PIECES_NEAR]),
    // A few millimeters over the slab, each at a height of its own, so that two that meet do not flicker.
    stain: (s, o, y, long, wide, color, n, kind) => fine && place(`blot-${kind + (Math.abs(n) % 2)}`, s, o, y + 0.002 + 0.004 * luck(n, 90), [long, 1, wide], color, [0, PIECES_NEAR]),
    // Blades for the most part, with a broader leaf now and then.
    weed: (s, o, y, size, n) => fine && (n % 4
      ? place(`tuft-${n % 6}`, s, o, y, [size * 1.6, size * 2.6, size * 1.6], [0.85 + 0.3 * luck(n, 67), 0.9 + 0.2 * luck(n, 68), 0.8], [0, PIECES_NEAR])
      : place(`leaves-0-${n % 4}`, s, o, y + 0.12 * size, [0.4 * size, 0.4 * size, 0.4 * size], [0.5 + 0.2 * luck(n, 69), 0.76 + 0.2 * luck(n, 70), 0.24], [0, PIECES_NEAR])),
  });
  const span = one.wide <= FOOT_WIDE ? footbridge : roadbridge;
  const [near, far] = [putting([0, PIECES_NEAR], true), putting([PIECES_NEAR, PIECES_FAR], false)];
  span(one, near, deck, false);
  span(one, far, deck, true);
  [-1, 1].forEach((side) => {
    [near, far].forEach((put) => abutment(one, put, side, deck));
    overgrown(one, near, side, deck);
  });
  return out;
};

const approaches = (one, light) => {
  const whole = front([-one.long / 2, 0], [one.long / 2, 0]);
  // Along and across from the middle of the bridge, not from one end of it.
  const F = { ...whole, at: (s, out, up) => whole.at(s + one.long / 2, out, up) };
  return [-1, 1].flatMap((side) => ramp(one, F, side, deckOf(one), light));
};

export const bridge = (one) => ({ body: approaches(one, false), far: approaches(one, true) });
