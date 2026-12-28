import { LOOSE, coat, front, luck, shade } from './detail.js';
import { tri } from './shapes.js';

// The bridges of the map up to LONG_BRIDGE, all built the same way. Only the small one over the creek on the riverside street appears in street
// photos; the form of the others is illustration. Their many pieces are one box, one stone and one weed drawn over and over
// by the sward; only the approaches, shaped to each bank, are meshes of their own.

// Up to this width in meters the map means a footbridge.
export const FOOT_WIDE = 4;
const SINCE = 1901;
// The footbridge of the creek street is first seen with that street, in frames of 23 February 2021.
const SEEN = [{ lon: -45.275303, lat: -23.575376, from: 2021.15 }];
const CONCRETE = [0.62, 0.6, 0.55];
const WORN = [0.45, 0.44, 0.41];
const TIMBER = [0.4, 0.36, 0.29];
const SILVERED = [0.55, 0.54, 0.5];
const NEW_WOOD = [0.53, 0.43, 0.3];
const NAIL = [0.17, 0.13, 0.11];
const RUST = [0.34, 0.2, 0.11];
const DAMP_WOOD = [0.68, 0.7, 0.6];
const GRIME = [0.7, 0.68, 0.6];
const EARTH = [0.42, 0.33, 0.22];
// The tone of the roads of the ground (ROAD_FRAGMENT), the sand blown to their sides and the tar of a joint.
const ASPHALT = [0.43, 0.42, 0.41];
const SAND = [0.64, 0.57, 0.43];
const TAR = [0.17, 0.16, 0.15];
const PAINT = [0.76, 0.66, 0.36];
const GRASS = [0.3, 0.33, 0.16];
const STONE = [0.43, 0.41, 0.37];
// Past this distance in meters from the eye an approach is a few pixels, and not worth a draw.
export const APPROACH_NEAR = 400;
// A bridge is shaped as the eye comes this near, as a street is; until then, and well past it, the road's surface stands.
export const BRIDGE_WITHIN = 800;
// A longer one is not built here: its piers need the form of a real viaduct, and it keeps the plain deck of BRIDGE_VERTEX.
export const LONG_BRIDGE = 60;
// How far a road that ends at its bridge is carried on as a track.
const TRACK = 14;
// A road on the ground is painted this high over it.
const ON_ROAD = 0.262;
const FORM = {
  foot: { lift: 0.62, thick: 0.16, ramp: 2.4, rail: 1, every: 1.5 },
  road: { lift: 0.62, thick: 0.34, ramp: 6, rail: 0.92, every: 2.2 },
};

const rowsOf = (data) => Array.from({ length: Math.floor(data.length / 6) }, (_, i) => data.subarray(i * 6, i * 6 + 6));
const endsOf = (row, { width, depth }) => [0, 1, 2, 3].map((k) => (row[k] / 65535) * (k % 2 ? depth : width));
const longOf = ([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az);

// The rows of the bridges too long to be built here, as the card takes them.
export const longDecks = (data, city) => Uint16Array.from(rowsOf(data).filter((row) => longOf(endsOf(row, city)) > LONG_BRIDGE).flatMap((row) => [...row]));

// Whether a road of the map leads on from an end of a deck, `out` being the way the deck points there.
const carriedOn = (roads, city, [x, z], [dx, dz]) => {
  for (let i = 0; i < roads.length; i += 6) {
    const [ax, az, bx, bz] = endsOf(roads.subarray(i, i + 4), city);
    // Quick to pass over: no stretch of the table is longer than this.
    if (Math.abs(ax - x) > 400 || Math.abs(az - z) > 400) continue;
    const [vx, vz] = [bx - ax, bz - az];
    for (const [px, pz] of [[x + dx * 2, z + dz * 2], [x, z]]) {
      const f = Math.min(1, Math.max(0, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1)));
      if (Math.hypot(px - ax - vx * f, pz - az - vz * f) > 1.5) continue;
      // A stretch that only runs back under the deck does not count.
      const reach = Math.max((ax - x) * dx + (az - z) * dz, (bx - x) * dx + (bz - z) * dz);
      const aside = Math.max(Math.abs((ax - x) * dz - (az - z) * dx), Math.abs((bx - x) * dz - (bz - z) * dx));
      if (reach > 1 || aside > 3) return true;
    }
  }
  return false;
};

// Each bridge of bridges.bin as a landmark: its middle, its heading and the ground under the places that shape it, all
// heights from the ground at the middle, which is where the shader stands it.
export const readBridges = (data, city, heightAt, roads = new Uint16Array(0)) => rowsOf(data).map((row, i) => {
  const [ax, az, bx, bz] = endsOf(row, city);
  const wide = row[4] / 100;
  const [x, z, long] = [(ax + bx) / 2, (az + bz) / 2, longOf([ax, az, bx, bz])];
  if (long < 1 || long > LONG_BRIDGE) return null;
  const turn = Math.atan2(bz - az, bx - ax);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const foot = wide <= FOOT_WIDE;
  const { ramp } = FORM[foot ? 'foot' : 'road'];
  const base = heightAt(x, z);
  const half = long / 2;
  const at = (s) => heightAt(x + cos * s, z + sin * s) - base;
  const steps = Math.max(2, Math.ceil(long / 0.6));
  const dead = [-1, 1].map((side) => !foot && roads.length > 0 && !carriedOn(roads, city, [x + cos * half * side, z + sin * half * side], [cos * side, sin * side]));
  const ramps = dead.map((ends) => (ends ? TRACK : ramp));
  const items = [{ kind: 'span', path: [[-cos * (half + ramps[0]), -sin * (half + ramps[0])], [cos * (half + ramps[1]), sin * (half + ramps[1])]] }];
  const seen = SEEN.find(({ lon, lat }) => Math.hypot(((lon - city.west) / (city.east - city.west)) * city.width - x, ((city.north - lat) / (city.north - city.south)) * city.depth - z) < 3);
  return {
    model: 'bridge', sown: true, within: BRIDGE_WITHIN, near: APPROACH_NEAR, seed: i + 1, x, z, turn, wide, long, base, ramps, dead,
    // The year the road along it opens (mark_highway.py), or the one it is first seen in.
    from: seen?.from ?? (row[5] || SINCE), to: Infinity, items,
    under: Array.from({ length: steps + 1 }, (_, k) => at((k / steps) * long - half)),
    approach: [-1, 1].map((side, e) => [0, 0.5, 1].map((f) => at(side * (half + f * ramps[e])))),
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

// The way along one approach: how far out, the ground there and the height of what is walked on, f going from the deck to
// the tip.
const slope = (one, side, deck) => {
  const e = side < 0 ? 0 : 1;
  const heights = one.approach[e];
  const long = one.ramps?.[e] ?? FORM[one.wide <= FOOT_WIDE ? 'foot' : 'road'].ramp;
  // A road comes level with the road on the ground; a path and a track come down to the ground itself.
  const lifted = one.wide > FOOT_WIDE && !one.dead?.[e];
  return (f) => {
    const k = f < 0.5 ? 0 : 1;
    const ground = heights[k] + (heights[k + 1] - heights[k]) * (f * 2 - k);
    const end = heights[2] + (lifted ? ON_ROAD : 0.03);
    const slant = deck + (end - deck) * f;
    return { s: side * (one.long / 2 + f * long), ground, long, top: lifted ? Math.max(slant, ground + ON_ROAD) : slant };
  };
};

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Noise along a line, from 0 to 1.
const drift = (s, seed) => {
  const k = Math.floor(s);
  const t = smooth(0, 1, s - k);
  return luck(seed, k) * (1 - t) + luck(seed, k + 1) * t;
};

// Across a road, as shares of its half width: close enough for the tracks of the wheels and the sand at the sides.
const ACROSS = [-1, -0.86, -0.66, -0.48, -0.29, -0.14, 0, 0.14, 0.29, 0.48, 0.66, 0.86, 1];
// Worn asphalt at a place of the bridge: paler where the wheels run, darker where engines drip between them, patched by
// age and taken by sand towards the sides.
const worn = (one, s, o) => {
  const half = one.wide / 2;
  const at = Math.abs(o) / half;
  const track = Math.max(0, 1 - Math.abs(at - 0.29) / 0.13, 1 - Math.abs(at - 0.66) / 0.13);
  const drip = Math.max(0, 1 - Math.abs(at - 0.475) / 0.14);
  const age = 0.93 + 0.14 * drift(s / 2.3, one.seed + Math.round((o / half) * 3)) + 0.05 * (luck(one.seed + Math.round(s * 9), Math.round(o * 9)) - 0.5);
  const tone = shade(ASPHALT, age * (1 + 0.1 * track - 0.09 * drip * drift(s / 1.1, one.seed + 5)));
  const side = o < 0 ? 0 : 7;
  const bank = half - 0.32 - 0.75 * drift(s / 1.7, one.seed + side + 11) ** 2 - 0.2 * drift(s / 0.4, one.seed + side + 12);
  return mix(tone, shade(SAND, 0.92 + 0.16 * drift(s / 0.6, one.seed + side + 13)), 0.9 * smooth(bank - 0.25, bank + 0.3, Math.abs(o)));
};

const vertex = (place, color, role) => [...place, 0, 1, 0, ...color, role];
const ASPHALT_ROLE = coat(ASPHALT, 'asphalt')[3];
// Two rows of corners, each a list of place and color, sewn into faces of one role.
const sewn = (near, far, role, turned) => near.slice(1).flatMap((_, i) => {
  const [a, b, c, d] = [near[i], near[i + 1], far[i], far[i + 1]];
  return (turned ? [d, b, a, c, d, a] : [a, b, d, a, d, c]).flatMap(([place, color]) => vertex(place, color, role));
});

// The wearing course over the slab, the joint at each end of it and the middle line, so that the road runs on over the
// bridge with no step.
const course = (one, F, deck, light) => {
  const half = one.wide / 2 - 0.3;
  const long = one.long / 2;
  const across = light ? [-1, -0.8, 0, 0.8, 1] : ACROSS;
  const count = light ? 1 : Math.ceil(one.long / 0.55);
  const y = deck + (light ? 0.03 : 0.012);
  const rows = Array.from({ length: count + 1 }, (_, r) => {
    const s = (r / count) * one.long - long;
    return across.map((f) => [F.at(s, f * half, y), worn(one, s, f * half)]);
  });
  const parts = rows.slice(1).flatMap((next, r) => sewn(rows[r], next, ASPHALT_ROLE, false));
  if (light) return parts;
  // A road of two ways has its middle parted by a broken line, rubbed thin here and there.
  if (one.wide > 7.5) {
    for (let s = -long + 1; s < long - 0.5; s += 6) {
      const to = Math.min(long - 0.2, s + 3);
      const bits = Math.ceil((to - s) / 0.5);
      for (let k = 0; k < bits; k++) {
        const [a, b] = [s + (k / bits) * (to - s), s + ((k + 1) / bits) * (to - s)];
        const ink = (at) => mix(worn(one, at, 0), PAINT, 0.45 + 0.5 * drift(at * 2.1, one.seed + 31));
        parts.push(...sewn([[F.at(a, -0.06, y + 0.004), ink(a)], [F.at(a, 0.06, y + 0.004), ink(a)]], [[F.at(b, -0.06, y + 0.004), ink(b)], [F.at(b, 0.06, y + 0.004), ink(b)]], ASPHALT_ROLE, false));
      }
    }
  }
  // Tar poured in the joint, its two edges broken by the wheels that cross it.
  [-1, 1].forEach((side) => {
    const bits = Math.ceil((half * 2) / 0.22);
    const lip = (k, way) => {
      const o = (k / bits) * half * 2 - half;
      const s = side * long + 0.1 * (drift(o / 0.7, one.seed + side + 51) - 0.5) + way * (0.015 + 0.055 * luck(one.seed * 17 + side + way * 3, k) ** 2);
      return [F.at(s, o, y + 0.006), mix(worn(one, s, o), TAR, 0.62 + 0.3 * luck(one.seed + k, side + 40))];
    };
    const places = Array.from({ length: bits + 1 }, (_, k) => k);
    parts.push(...sewn(places.map((k) => lip(k, -1)), places.map((k) => lip(k, 1)), ASPHALT_ROLE, false));
  });
  return parts;
};

// The approaches: a fill of earth up to the deck, ragged and grown over at its sides. A path is trodden bare down the
// middle; a road brings its asphalt, and where the map's road ends at the bridge it goes on as a track that the grass takes.
const ramp = (one, F, side, deck, light) => {
  const foot = one.wide <= FOOT_WIDE;
  const dead = one.dead?.[side < 0 ? 0 : 1];
  const half = one.wide / 2;
  const at = slope(one, side, deck);
  const { long } = at(0);
  const rows = light ? (dead ? 4 : 2) : Math.ceil(long / 0.5);
  const across = foot ? (light ? [-1, 0, 1] : [-1, -0.62, -0.2, 0.2, 0.62, 1]) : light ? [-1, -0.8, 0, 0.8, 1] : ACROSS;
  const seed = one.seed * 13 + side * 5 + 9;
  // Each row across: the foot of one shoulder, the walked surface and the foot of the other.
  const grid = Array.from({ length: rows + 1 }, (_, r) => {
    const f = r / rows;
    const p = at(f);
    const rough = light || r === 0 ? 0 : 1;
    const jitter = (k, size) => (luck(seed + r * 17, k) - 0.5) * size * rough;
    const spread = 0.35 + 0.8 * Math.max(0, p.top - p.ground) + jitter(40, 0.5);
    const narrow = dead ? 1 - 0.45 * smooth(0.15, 0.8, f) : 1;
    // A road keeps to the width of its deck where it leaves it, and opens out to the whole of it past the curbs.
    const wide = foot ? half : (half - 0.3 + 0.3 * smooth(0, 1.2, f * long)) * narrow;
    const surface = across.map((v, k) => {
      const o = v * wide + (foot ? jitter(k + 8, 0.2) : 0);
      const s = p.s + (foot ? jitter(k, 0.22) : 0);
      const lump = foot ? jitter(k + 16, 0.05) : 0;
      const green = (k === 0 || k === across.length - 1) && luck(seed + r, k * 3 + 1) > 0.35;
      if (foot) return [F.at(s, o, p.top + lump), green ? GRASS : shade(EARTH, (k === 0 || k === across.length - 1 ? 1 : 1.14) * (0.88 + 0.22 * luck(seed + r * 7, k)))];
      let color = worn(one, p.s, o);
      if (dead) {
        const earth = shade(EARTH, 0.85 + 0.3 * luck(seed + r * 3, k));
        const ruts = Math.abs(Math.abs(v) - 0.45) < 0.2 ? 0 : 1;
        color = mix(mix(color, earth, smooth(0.04, 0.3, f + 0.12 * (luck(seed + r, k) - 0.5))), GRASS, smooth(0.4, 0.9, f) * (0.35 + 0.65 * ruts));
      }
      return [F.at(s, o, p.top + (light ? 0.03 : 0.012 * (1 - smooth(0.6, 1, f)))), color];
    });
    const bank = (edge, k) => [F.at(p.s + jitter(30 + k, 0.4), edge * (wide + spread), p.ground - 0.12), shade(GRASS, 0.88 + 0.22 * luck(seed + r * 7, k + 20))];
    return [bank(-1, 0), ...surface, bank(1, 1)];
  });
  const loose = (cover) => LOOSE + cover;
  return grid.slice(1).flatMap((next, r) => {
    const [a, b] = [grid[r], next];
    const f = (r + 0.5) / rows;
    // Over a track the faces are loose, and less of them hold the farther it goes.
    const paved = !foot && !(dead && f > 0.16);
    const middle = paved ? ASPHALT_ROLE : foot ? coat(WORN, 'concrete')[3] : loose(0.98 * (1 - smooth(0.55, 1, f)));
    const last = a.length - 1;
    const shoulder = dead ? loose(0.9 * (1 - smooth(0.5, 1, f))) : loose(0);
    // Both kinds of surface never meet inside one face: the number that tells them apart would be blended across it.
    const edges = foot
      ? sewn(a.slice(1, 3), b.slice(1, 3), loose(0.98), side < 0).concat(sewn(a.slice(last - 2, last), b.slice(last - 2, last), loose(0.98), side < 0))
      : [];
    const walked = foot ? sewn(a.slice(2, last - 1), b.slice(2, last - 1), middle, side < 0) : sewn(a.slice(1, last), b.slice(1, last), middle, side < 0);
    return [...sewn(a.slice(0, 2), b.slice(0, 2), shoulder, side < 0), ...edges, ...walked, ...sewn(a.slice(last - 1), b.slice(last - 1), shoulder, side < 0)];
  });
};

// Weeds and pebbles on the shoulders of an approach.
const overgrown = (one, put, side, deck) => {
  const foot = one.wide <= FOOT_WIDE;
  const form = FORM[foot ? 'foot' : 'road'];
  const half = one.wide / 2;
  const seed = one.seed * 13 + side * 5 + 9;
  const along = slope(one, side, deck);
  [-1, 1].forEach((edge) => Array.from({ length: Math.round(form.ramp * (foot ? 22 : 14)) }, (_, i) => {
    const n = seed * 101 + i + edge * 37;
    const [u, v] = [luck(n, 61), luck(n, 62)];
    const p = along(u);
    const spread = 0.35 + 0.8 * Math.max(0, p.top - p.ground);
    put.weed(p.s, edge * (half - 0.04 + v * spread), p.top + (p.ground - p.top) * v - 0.05, (foot ? 1.2 : 1.6) * (0.7 + 0.8 * luck(n, 63)), n);
  }));
  Array.from({ length: Math.round(form.ramp * Math.min(one.wide, 5)) }, (_, i) => {
    const p = along(luck(seed, i + 300));
    // Pebbles lie at the sides: the wheels throw them off the middle.
    const off = (luck(seed, i + 302) - 0.5) * 2;
    put.stone(p.s, Math.sign(off) * half * (0.88 + 0.2 * Math.abs(off)), p.top - 0.01, 0.04 + 0.07 * luck(seed, i + 301) ** 2, seed * 71 + i);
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
  // From brown, where sheltered or new, to the silver gray that sun and salt leave.
  const wood = (seed, k = 1) => shade(mix(TIMBER, SILVERED, 0.25 + 0.75 * luck(one.seed + 3, seed)), k * (0.82 + 0.34 * luck(one.seed, seed)));
  if (light) put.box(lo, hi, -half, half, deck - 0.1, deck, wood(1), 'timber');
  else {
    const fresh = Math.floor(one.long * 2.7) % Math.max(1, Math.floor(one.long * 4));
    let s = lo;
    for (let i = 0; s < hi - 0.06; i++) {
      const wide = Math.min(hi - s, 0.13 + 0.11 * luck(i, one.seed + 2));
      const [a, b] = [s + 0.003, s + wide - 0.006 - 0.014 * luck(i, one.seed + 7) ** 2];
      const top = deck - 0.014 * luck(i, one.seed);
      const tone = i === fresh ? shade(NEW_WOOD, 0.95 + 0.1 * luck(i, 2)) : wood(i + 40);
      const ends = [-half - 0.06 * luck(i, 3), half + 0.06 * luck(i, 4)];
      // A plank that has warped stands proud at one end; the feet of years have worn the middle of each pale and low.
      const warp = luck(i, one.seed + 12) > 0.86 ? 0.016 : 0;
      const trod = [-half * (0.12 + 0.5 * luck(i, 8)), half * (0.12 + 0.5 * luck(i, 9))];
      const cuts = [ends[0], trod[0], trod[1], ends[1]];
      // The grain of the card's timber lies along the world, not along a plank: here it is laid on, run by run.
      const rise = (k) => (k === 1 ? -0.004 : k === 2 ? warp : 0);
      [shade(tone, 0.95), shade(tone, 1.05 + 0.08 * luck(i, 10)), shade(tone, 0.92)].forEach((color, k) =>
        put.box(a, b, cuts[k], cuts[k + 1], top - 0.045, top + rise(k), color));
      Array.from({ length: 7 }, (_, g) => {
        const n = i * 7 + g;
        const x = a + 0.012 + (b - a - 0.024) * luck(n, 21);
        const from = ends[0] + (ends[1] - ends[0]) * 0.75 * luck(n, 22);
        const to = Math.min(ends[1] - 0.01, from + 0.12 + 0.55 * luck(n, 23));
        const k = from < trod[0] ? 0 : from < trod[1] ? 1 : 2;
        put.box(x - 0.002, x + 0.002 + 0.004 * luck(n, 24), from, to, top - 0.01, top + Math.max(0, rise(k)) + 0.0015, shade(tone, g % 3 ? 0.83 : 1.12));
      });
      // Two nails into each beam, their heads rusted, and a stain of rust about some.
      [-1, 1].forEach((edge) => [0.3, 0.7].forEach((f, k) => {
        const [x, o] = [a + (b - a) * f, edge * (half - 0.22) + 0.03 * (luck(i, edge + k + 20) - 0.5)];
        const up = top + (edge > 0 ? warp : 0);
        put.box(x - 0.009, x + 0.009, o - 0.009, o + 0.009, up - 0.01, up + 0.003, NAIL, 'timber');
        if (luck(i * 4 + k, edge + 30) > 0.6) put.box(x - 0.016, x + 0.016, o - 0.014, o + 0.014, up - 0.01, up + 0.001, RUST, 'timber');
      }));
      // A split along the grain from one end.
      if (luck(i, one.seed + 15) > 0.7) {
        const end = luck(i, 16) > 0.5 ? 1 : 0;
        const x = a + (b - a) * (0.3 + 0.4 * luck(i, 17));
        const into = ends[end] + (end ? -1 : 1) * (0.14 + 0.3 * luck(i, 18));
        put.box(x - 0.003, x + 0.003, Math.min(ends[end], into), Math.max(ends[end], into), top - 0.01, top + (end ? warp : 0) + 0.002, shade(tone, 0.35));
      }
      s += wide;
    }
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
      put.box(s - 0.052 + lean, s + 0.052 + lean, out - 0.052, out + 0.052, deck - thick - 0.12, damp - 0.09, post.map((v, c) => v * DAMP_WOOD[c]), 'timber');
      // The damp dies out upward.
      put.box(s - 0.051 + lean, s + 0.051 + lean, out - 0.051, out + 0.051, damp - 0.09, damp, post.map((v, c) => v * (1 + DAMP_WOOD[c]) * 0.5), 'timber');
      put.box(s - 0.05 + lean, s + 0.05 + lean, out - 0.05, out + 0.05, damp, deck + rail + 0.06 * luck(i, edge + 5), post, 'timber');
    });
    [0.52, rail - 0.06].forEach((up) => stands.slice(1).forEach((b, i) => {
      const sag = (luck(one.seed + i, up * 10 + edge) - 0.5) * 0.03;
      const paint = wood(i + edge * 30 + Math.round(up * 100), 1.04);
      put.box(stands[i] - 0.03, b + 0.03, out - 0.035, out + 0.035, deck + up + sag, deck + up + sag + 0.085, paint);
      // Checks opened along the top of a rail by sun and rain.
      const from = stands[i] + (b - stands[i]) * 0.6 * luck(i, up * 9 + edge);
      put.box(from, from + 0.2 + 0.4 * luck(i, up * 5), out - 0.004, out + 0.004, deck + up + sag + 0.07, deck + up + sag + 0.087, shade(paint, 0.5));
    }));
  });
  places(one.long, 3.2).slice(1, -1).forEach((s) => [-1, 1].forEach((edge) =>
    put.box(s - 0.07, s + 0.07, edge * (half - 0.22) - 0.07, edge * (half - 0.22) + 0.07, groundAt(one, s) - 0.6, deck - thick, wood(Math.round(s * 7) + edge, 0.55), 'timber')));
};

// A concrete slab cast in lengths, under its wearing course (course), a chipped curb at each edge and a low rail on posts.
const roadbridge = (one, put, deck, light) => {
  const half = one.wide / 2;
  const [lo, hi] = [-one.long / 2, one.long / 2];
  const { thick, rail, every } = FORM.road;
  const cast = places(one.long, light ? one.long : 3.2);
  cast.slice(1).forEach((b, i) => {
    const a = cast[i] + (light ? 0 : 0.02);
    // Well under the wearing course: the card's ground and this one differ by some centimeters.
    put.box(a, b, -half, half, deck - thick, deck - 0.08, shade(WORN, 0.98 + 0.04 * luck(one.seed, i)));
  });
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
  const deck = deckOf(one);
  return [...(one.wide > FOOT_WIDE ? course(one, F, deck, light) : []), ...[-1, 1].flatMap((side) => ramp(one, F, side, deck, light))];
};

export const bridge = (one) => ({ body: approaches(one, false), far: approaches(one, true) });
