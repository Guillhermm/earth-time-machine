import { LOOSE, coat, front, luck, shade } from './detail.js';
import { box, rod, tri } from './shapes.js';

// The bridges of the map up to LONG_BRIDGE, all built the same way. Only the small one over the creek on the riverside street appears in street
// photos; the form of the others is illustration. Their many pieces are one box, one stone and one weed drawn over and over
// by the sward; only the approaches, shaped to each bank, are meshes of their own.

// Up to this width in meters the map means a footbridge.
export const FOOT_WIDE = 4;
const SINCE = 1901;
// The footbridge of the creek street is first seen with that street, in frames of 23 February 2021.
const SEEN = [{ lon: -45.275303, lat: -23.575376, from: 2021.15 }];
// Bridges whose own form is known from street photos, found by their middle. The one past the last bend, seen on 23 February
// 2021, is one car wide, hardly higher than the road, with rails of round tube that were once painted turquoise. Nothing
// says how it looked before that, and the earth road led to it: until then it is a plain narrow deck of earth. bare is
// where the paving that leaves it turns across the line of its approach, and no weed or stone stands there. lip is the end
// and the edge of that approach beside which the paving runs, lower than the approach (-1 or 1 along and across it).
const LOOKS = [{ lon: -45.273548, lat: -23.577244, wide: 4.8, lift: 0.3, since: 2021.15, rails: 'tubes', lip: { end: 1, edge: 1 }, paved: [0.56, 0.54, 0.49], strewn: [0.36, 0.29, 0.18],
  bare: { width: 4.4, path: [[-45.2737648, -23.5772589], [-45.2737454, -23.5772409], [-45.2737209, -23.5772273], [-45.2736963, -23.5772246], [-45.2736723, -23.5772254]] } }];
const PLAIN = { earth: true, rails: undefined, lip: undefined, paved: [0.46, 0.36, 0.24], strewn: [0.34, 0.31, 0.18] };
const TURQUOISE = [0.13, 0.47, 0.47];
const FADED = [0.4, 0.58, 0.55];
const RUST = [0.4, 0.23, 0.13];
const CONCRETE = [0.62, 0.6, 0.55];
const WORN = [0.45, 0.44, 0.41];
const TIMBER = [0.4, 0.36, 0.29];
const SILVERED = [0.55, 0.54, 0.5];
const NEW_WOOD = [0.52, 0.47, 0.38];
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
// Where the ground of a bedded approach is read: along it as shares of its length, and this far past its edges.
const BED = [0, 0.25, 0.5, 0.75, 1];
const BEDDED_OUT = 0.8;
// Over the ground, above the road and the highest paving laid on it.
const ON_BED = 0.29;
// Just over the paving of a street, which lies at 0.255.
const ON_PAVING = 0.259;
const FORM = {
  foot: { lift: 0.62, thick: 0.16, ramp: 2.4, rail: 1, every: 1.5 },
  road: { lift: 0.62, thick: 0.34, ramp: 6, rail: 0.92, every: 2.2 },
};

const rowsOf = (data) => Array.from({ length: Math.floor(data.length / 6) }, (_, i) => data.subarray(i * 6, i * 6 + 6));
const endsOf = (row, { width, depth }) => [0, 1, 2, 3].map((k) => (row[k] / 65535) * (k % 2 ? depth : width));
const longOf = ([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az);

// The rows of the bridges too long to be built here, as the card takes them.
export const longDecks = (data, city) => Uint16Array.from(rowsOf(data).filter((row) => longOf(endsOf(row, city)) > LONG_BRIDGE).flatMap((row) => [...row]));

// Side of the squares by which the roads near the deck ends are found, and how far past its square a road still counts.
const BY = 256;
const SPARE = 24;

// For each deck end the rows of roads.bin that pass near it. One look at each of the city's roads, and nothing made for
// those elsewhere.
const roadsBy = (roads, { width, depth }, ends) => {
  const [sx, sz] = [width / 65535, depth / 65535];
  const wanted = new Map(ends.map(([x, z]) => [Math.floor(x / BY) * 4096 + Math.floor(z / BY), []]));
  for (let i = 0; i < roads.length; i += 6) {
    const ax = roads[i] * sx;
    const az = roads[i + 1] * sz;
    const bx = roads[i + 2] * sx;
    const bz = roads[i + 3] * sz;
    const right = Math.floor(((ax > bx ? ax : bx) + SPARE) / BY);
    const far = Math.floor(((az > bz ? az : bz) + SPARE) / BY);
    for (let u = Math.floor(((ax < bx ? ax : bx) - SPARE) / BY); u <= right; u++) {
      for (let v = Math.floor(((az < bz ? az : bz) - SPARE) / BY); v <= far; v++) wanted.get(u * 4096 + v)?.push(i);
    }
  }
  return ([x, z]) => (wanted.get(Math.floor(x / BY) * 4096 + Math.floor(z / BY)) ?? []).map((i) => endsOf(roads.subarray(i, i + 4), { width, depth }));
};

const off = (x, z, [ax, az, bx, bz]) => {
  const [vx, vz] = [bx - ax, bz - az];
  const f = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(x - ax - vx * f, z - az - vz * f);
};

// Whether a road of the map leads on from an end of a deck, `out` being the way the deck points there.
const carriedOn = (near, [x, z], [dx, dz]) => near.some((road) => {
  const [ax, az, bx, bz] = road;
  if (off(x + dx * 2, z + dz * 2, road) > 1.5 && off(x, z, road) > 1.5) return false;
  // A stretch that only runs back under the deck does not count.
  const reach = Math.max((ax - x) * dx + (az - z) * dz, (bx - x) * dx + (bz - z) * dz);
  const aside = Math.max(Math.abs((ax - x) * dz - (az - z) * dx), Math.abs((bx - x) * dz - (bz - z) * dx));
  return reach > 1 || aside > 3;
});

const by = (city, x, z) => ({ lon, lat }) => Math.hypot(((lon - city.west) / (city.east - city.west)) * city.width - x, ((city.north - lat) / (city.north - city.south)) * city.depth - z) < 3;

const lookUnder = (table, i, city) => LOOKS.find(by(city, (table[i] + table[i + 2]) / 2 / 65535 * city.width, (table[i + 1] + table[i + 3]) / 2 / 65535 * city.depth));

// The rows of roads.bin as they are painted: under a deck narrower than the map has its road, the road is painted narrower
// than the deck, so that none of it shows over the water beside the bridge. The width is in centimeters over the marks of
// one way and highway, which stay.
export const deckedRoads = (roads, city) => {
  const out = roads.slice();
  for (let i = 0; i < out.length; i += 6) {
    const look = lookUnder(out, i, city);
    if (look) out[i + 4] = Math.round(look.wide - 0.8) * 100 + (out[i + 4] % 100);
  }
  return out;
};

// One number to a row of the table: 1 where the deck over it has no room for the map's sidewalk, 2 where street frames show
// a road of earth, which the map draws as paved. unpaved has those roads as lines of longitude and latitude. covered
// has the floors laid along them, and a road wholly under one takes the year from which it is there, and is not drawn.
export const noSidewalkRows = (table, city, unpaved = [], covered = []) => {
  const inCity = (line) => line.map(([lon, lat]) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth]);
  const lines = unpaved.map(inCity);
  const floors = covered.map(({ line, from }) => ({ line: inCity(line), from }));
  const near = (x, z, line, most) => line.slice(1).some((b, k) => off(x, z, [...line[k], ...b]) < most);
  return Float32Array.from({ length: table.length / 6 }, (_, row) => {
    const [ax, az, bx, bz] = endsOf(table.subarray(row * 6, row * 6 + 4), city);
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    if (lines.some((line) => near(x, z, line, 0.5))) return floors.find(({ line }) => near(ax, az, line, 1.5) && near(bx, bz, line, 1.5))?.from ?? 2;
    return lookUnder(table, row * 6, city) ? 1 : 0;
  });
};

// Each bridge of bridges.bin as a landmark: its middle, its heading and the ground under the places that shape it, all
// heights from the ground at the middle, which is where the shader stands it.
export const readBridges = (data, city, heightAt, roads = new Uint16Array(0)) => {
  const built = rowsOf(data).map((row) => ({ row, at: endsOf(row, city) }));
  const around = roadsBy(roads, city, built.filter(({ row, at }) => row[4] > FOOT_WIDE * 100 && longOf(at) <= LONG_BRIDGE).flatMap(({ at: [ax, az, bx, bz] }) => [[ax, az], [bx, bz]]));
  return built.flatMap(({ row, at: [ax, az, bx, bz] }, i) => {
  const [x, z, long] = [(ax + bx) / 2, (az + bz) / 2, longOf([ax, az, bx, bz])];
  const look = LOOKS.find(by(city, x, z));
  const wide = look?.wide ?? row[4] / 100;
  if (long < 1 || long > LONG_BRIDGE) return [];
  const turn = Math.atan2(bz - az, bx - ax);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const foot = wide <= FOOT_WIDE;
  const { ramp } = FORM[foot ? 'foot' : 'road'];
  const base = heightAt(x, z);
  const half = long / 2;
  const at = (s) => heightAt(x + cos * s, z + sin * s) - base;
  const steps = Math.max(2, Math.ceil(long / 0.6));
  const tips = [-1, 1].map((side) => [x + cos * half * side, z + sin * half * side]);
  const near = !foot && roads.length > 0 ? tips.map(around) : null;
  const dead = [-1, 1].map((side, e) => Boolean(near) && !carriedOn(near[e], tips[e], [cos * side, sin * side]));
  const ramps = dead.map((ends) => (ends ? TRACK : ramp));
  // Where the road turns away at the end, the approach runs past it onto open ground.
  const turned = [-1, 1].map((side, e) => Boolean(near) && !dead[e]
    && !near[e].some((road) => off(tips[e][0] + cos * 7 * side, tips[e][1] + sin * 7 * side, road) < wide / 2));
  const items = [{ kind: 'span', path: [[-cos * (half + ramps[0]), -sin * (half + ramps[0])], [cos * (half + ramps[1]), sin * (half + ramps[1])]] }];
  const seen = SEEN.find(by(city, x, z));
  const bare = look?.bare.path.map(([lon, lat]) => {
    const [dx, dz] = [((lon - city.west) / (city.east - city.west)) * city.width - x, ((city.north - lat) / (city.north - city.south)) * city.depth - z];
    return [dx * cos + dz * sin, dx * sin - dz * cos];
  });
  const made = {
    model: 'bridge', ...(look && { look, bare: { path: bare, half: look.bare.width / 2 } }), sown: true, within: BRIDGE_WITHIN, near: APPROACH_NEAR, seed: i + 1, x, z, turn, wide, long, base, ramps, dead, turned,
    // The year the road along it opens (mark_highway.py), or the one it is first seen in.
    from: seen?.from ?? (row[5] || SINCE), to: Infinity, items,
    under: Array.from({ length: steps + 1 }, (_, k) => at((k / steps) * long - half)),
    approach: [-1, 1].map((side, e) => [0, 0.5, 1].map((f) => at(side * (half + f * ramps[e])))),
    beyond: [at(-half - 12), at(half + 12)],
  };
  // The ground under the outer side of that lip, which is not the ground under the middle of the way.
  const lip = look?.lip && [0, 0.5, 1].map((f) => {
    const [s, o] = [look.lip.end * (half + f * ramps[(look.lip.end + 1) / 2]), look.lip.edge * (wide / 2 + 0.7)];
    return heightAt(x + cos * s + sin * o, z + sin * s - cos * o) - base;
  });
  // Beside that paving the approach is bedded on the ground at every corner, and needs it on both its sides.
  const bed = look && [-1, 1].map((side, e) => BED.map((f) => [-1, 0, 1].map((k) => {
    const [s, o] = [side * (half + f * ramps[e]), k * (wide / 2 + BEDDED_OUT)];
    return heightAt(x + cos * s + sin * o, z + sin * s - cos * o) - base;
  })));
  // The look as seen comes first: whoever asks for the bridge at a place means that one.
  return look ? [{ ...made, bed, lip, from: look.since }, { ...made, bed, from: made.from, to: look.since, look: { ...look, ...PLAIN } }] : [made];
  });
};

// The deck rests on the higher bank, and higher still when the road beyond it climbs.
export const deckOf = ({ wide, approach, beyond, look }) =>
  Math.max(approach[0][0], approach[1][0], Math.max(...beyond) - 0.4) + (look?.lift ?? FORM[wide <= FOOT_WIDE ? 'foot' : 'road'].lift);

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
  const beneath = (f, o) => {
    const j = Math.min(BED.length - 2, Math.floor(f * (BED.length - 1)));
    const t = f * (BED.length - 1) - j;
    const v = Math.max(-1, Math.min(1, o / (one.wide / 2 + BEDDED_OUT)));
    const k = v < 0 ? 0 : 1;
    const at = (row) => row[k] + (row[k + 1] - row[k]) * (v - k + 1);
    return at(one.bed[e][j]) + (at(one.bed[e][j + 1]) - at(one.bed[e][j])) * t;
  };
  return (f, o = 0) => {
    const s = side * (one.long / 2 + f * long);
    if (one.bed) {
      // Down from the deck to lie a finger over the road and the paving, all of which lie on the ground: lower, it would
      // cross them and flicker.
      const ground = beneath(f, o);
      const rise = Math.max(0, deck - beneath(0, o) - ON_BED);
      return { s, ground, long, top: ground + ON_BED + rise * (1 - smooth(0, 0.6, f)) };
    }
    const k = f < 0.5 ? 0 : 1;
    const ground = heights[k] + (heights[k + 1] - heights[k]) * (f * 2 - k);
    const end = heights[2] + (lifted ? ON_ROAD : 0.03);
    const slant = deck + (end - deck) * f;
    return { s, ground, long, top: lifted ? Math.max(slant, ground + ON_ROAD) : slant };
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
  const tone = shade(one.look?.paved ?? ASPHALT, age * (1 + 0.1 * track - 0.09 * drip * drift(s / 1.1, one.seed + 5)));
  const side = o < 0 ? 0 : 7;
  const bank = half - 0.32 - 0.75 * drift(s / 1.7, one.seed + side + 11) ** 2 - 0.2 * drift(s / 0.4, one.seed + side + 12);
  return mix(tone, shade(one.look?.strewn ?? SAND, 0.92 + 0.16 * drift(s / 0.6, one.seed + side + 13)), 0.9 * smooth(bank - 0.25, bank + 0.3, Math.abs(o)));
};

const vertex = (place, color, role) => [...place, 0, 1, 0, ...color, role];
const ASPHALT_ROLE = coat(ASPHALT, 'asphalt')[3];
const EARTH_ROLE = coat(EARTH, 'earth')[3];
// Two rows of corners, each a list of place and color, sewn into faces of one role.
const sewn = (near, far, role, turned) => near.slice(1).flatMap((_, i) => {
  const [a, b, c, d] = [near[i], near[i + 1], far[i], far[i + 1]];
  // Two roles are one for each side of the strip, so that a cover can thin out across it.
  const of = (corner) => (Array.isArray(role) ? role[corner === b || corner === d ? 1 : 0] : role);
  return (turned ? [d, b, a, c, d, a] : [a, b, d, a, d, c]).flatMap((corner) => vertex(corner[0], corner[1], of(corner)));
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
  const earth = one.look?.earth;
  const parts = rows.slice(1).flatMap((next, r) => sewn(rows[r], next, earth ? EARTH_ROLE : ASPHALT_ROLE, false));
  if (light || earth) return parts;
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
  const turned = one.turned?.[side < 0 ? 0 : 1];
  // Where the pavement gives out along the approach: at once on a track, past the road it meets where that turns away.
  const end = dead ? 0.16 : turned ? 0.64 : 1;
  const half = one.wide / 2;
  const at = slope(one, side, deck);
  const { long } = at(0);
  const rows = light ? (dead || turned ? 6 : 2) : Math.ceil(long / 0.5);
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
      const { top } = at(f, o);
      let color = worn(one, p.s, o);
      if (dead) {
        const earth = shade(EARTH, 0.85 + 0.3 * luck(seed + r * 3, k));
        const ruts = Math.abs(Math.abs(v) - 0.45) < 0.2 ? 0 : 1;
        color = mix(mix(color, earth, smooth(0.04, 0.3, f + 0.12 * (luck(seed + r, k) - 0.5))), GRASS, smooth(0.4, 0.9, f) * (0.35 + 0.65 * ruts));
      } else if (turned) {
        // Tongues of earth and grass run along the way, each column of the face its own length.
        const ragged = f + 0.4 * (luck(seed + k * 11, 1) - 0.5) + 0.16 * (luck(seed + r * 5, k) - 0.5);
        const soil = mix(shade(SAND, 0.9 + 0.2 * luck(seed + r, k + 3)), shade(EARTH, 0.85 + 0.3 * luck(seed + r * 3, k)), smooth(0.68, 0.85, ragged));
        color = mix(mix(color, soil, smooth(0.5, 0.7, ragged)), GRASS, smooth(0.85, 1.05, ragged));
      }
      // A bedded approach stands over the paving as it is, with no need of the lift.
      return [F.at(s, o, top + (!one.bed && light ? 0.03 : !one.bed && turned ? 0.035 : 0.012 * (1 - smooth(0.6, 1, f)))), color];
    });
    const bank = (edge, k) => [F.at(p.s + jitter(30 + k, 0.4), edge * (wide + spread), at(f, edge * (wide + spread)).ground - 0.12), shade(GRASS, 0.88 + 0.22 * luck(seed + r * 7, k + 20))];
    return [bank(-1, 0), ...surface, bank(1, 1)];
  });
  const loose = (cover) => LOOSE + cover;
  const faces = grid.slice(1).flatMap((next, r) => {
    const [a, b] = [grid[r], next];
    const f = (r + 0.5) / rows;
    // Over a track the faces are loose, and less of them hold the farther it goes.
    const paved = !foot && !one.look?.earth && f <= end;
    const middle = paved ? ASPHALT_ROLE : foot ? coat(WORN, 'concrete')[3] : loose(0.98 * (1 - smooth(turned ? 0.7 : 0.55, 1.02, f)));
    const last = a.length - 1;
    const shoulder = dead ? loose(0.9 * (1 - smooth(0.5, 1, f))) : loose(0);
    // Both kinds of surface never meet inside one face: the number that tells them apart would be blended across it.
    const edges = foot
      ? sewn(a.slice(1, 3), b.slice(1, 3), loose(0.98), side < 0).concat(sewn(a.slice(last - 2, last), b.slice(last - 2, last), loose(0.98), side < 0))
      : [];
    // Where the road turns away the asphalt gives out column by column, so that no line across it ends it.
    const broken = () => Array.from({ length: last - 2 }, (_, k) => {
      const reach = f - 0.3 * (luck(seed + k * 7, 3) - 0.5);
      const held = reach <= end && !one.look?.earth ? ASPHALT_ROLE : loose(0.98 * (1 - smooth(0.68, 1.02, reach)));
      // A bedded approach lies over other floors, and its outer strips give out in grains: solid, its sides were ruled lines.
      const beside = one.lip && one.look.lip.end === side && one.look.lip.edge === (k ? 1 : -1);
      const thinning = one.bed && !beside && (k === 0 ? [0.05, 0.98] : k === last - 3 && [0.98, 0.05]);
      const role = thinning ? thinning.map(loose) : held;
      return sewn(a.slice(k + 1, k + 3), b.slice(k + 1, k + 3), role, side < 0);
    }).flat();
    const walked = foot ? sewn(a.slice(2, last - 1), b.slice(2, last - 1), middle, side < 0) : turned || one.bed ? broken() : sewn(a.slice(1, last), b.slice(1, last), middle, side < 0);
    return [...sewn(a.slice(0, 2), b.slice(0, 2), shoulder, side < 0), ...edges, ...walked, ...sewn(a.slice(last - 1), b.slice(last - 1), shoulder, side < 0)];
  });
  return one.lip && one.look.lip.end === side ? faces.concat(lipped(one, F, side, deck, rows)) : faces;
};

// Where paving runs beside an approach and under its level, the side comes down into it: a rounded edge of worn asphalt,
// then grit that thins out over the paving, never twice as wide.
const lipped = (one, F, side, deck, rows) => {
  const edge = one.look.lip.edge;
  const at = slope(one, side, deck);
  const seed = one.seed * 13 + side * 5 + 9;
  const lines = Array.from({ length: rows + 1 }, (_, r) => {
    const f = r / rows;
    const p = at(f, edge * one.wide / 2);
    const k = f < 0.5 ? 0 : 1;
    const foot = Math.min(p.top, one.lip[k] + (one.lip[k + 1] - one.lip[k]) * (f * 2 - k) + ON_PAVING);
    const reach = 0.5 + 0.7 * drift(Math.abs(p.s) / 0.8, seed + 71) + 0.25 * (luck(seed + r, 72) - 0.5);
    const out = (share, fall, color) => [F.at(p.s + (r && share ? 0.2 * (luck(seed + r * 7, 73 + Math.round(share * 4)) - 0.5) : 0),
      edge * (one.wide / 2 - 0.02 + share * reach), p.top + 0.012 * (1 - share) + (foot - p.top) * fall), color];
    const grit = shade(SAND, 0.72 + 0.3 * luck(seed + r * 5, 74));
    return [out(0, 0, worn(one, p.s, edge * one.wide / 2)), out(0.35, 0.3, mix(worn(one, p.s, edge * one.wide / 2), grit, 0.35)),
      out(0.65, 0.75, grit), out(1, 1, shade(EARTH, 0.95 + 0.3 * luck(seed + r * 3, 75)))];
  });
  // The asphalt of the edge goes on as far as that of the approach. Past it the whole edge thins out with the rest, or a
  // strip of it ran on alone, ruled straight along its inner side.
  return lines.slice(1).flatMap((next, r) => {
    const f = (r + 0.5) / rows;
    const left = 0.98 * (1 - smooth(0.68, 1.02, f));
    const roles = f <= 0.64 ? [ASPHALT_ROLE, LOOSE + 0.97, LOOSE + 0.6] : [LOOSE + left, LOOSE + 0.9 * left, LOOSE + 0.6 * left];
    return roles.flatMap((role, j) => sewn(
      edge < 0 ? [lines[r][j + 1], lines[r][j]] : [lines[r][j], lines[r][j + 1]],
      edge < 0 ? [next[j + 1], next[j]] : [next[j], next[j + 1]], role, side < 0));
  });
};

// Weeds and pebbles on the shoulders of an approach.
const overgrown = (one, put, side, deck) => {
  const foot = one.wide <= FOOT_WIDE;
  const form = FORM[foot ? 'foot' : 'road'];
  const half = one.wide / 2;
  const seed = one.seed * 13 + side * 5 + 9;
  const along = slope(one, side, deck);
  const clear = (s, o) => !one.bare || !one.bare.path.slice(1).some((b, i) => off(s, o, [...one.bare.path[i], ...b]) < one.bare.half);
  [-1, 1].forEach((edge) => Array.from({ length: Math.round(form.ramp * (foot ? 22 : 14)) }, (_, i) => {
    const n = seed * 101 + i + edge * 37;
    const [u, v] = [luck(n, 61), luck(n, 62)];
    const p = along(u);
    const spread = 0.35 + 0.8 * Math.max(0, p.top - p.ground);
    const o = edge * (half - 0.04 + v * spread);
    const here = along(u, o);
    if (clear(p.s, o)) put.weed(p.s, o, here.top + (here.ground - here.top) * v - 0.05, (foot ? 1.2 : 1.6) * (0.7 + 0.8 * luck(n, 63)), n);
  }));
  Array.from({ length: Math.round(form.ramp * Math.min(one.wide, 5)) }, (_, i) => {
    const p = along(luck(seed, i + 300));
    // Pebbles lie at the sides: the wheels throw them off the middle.
    const off = (luck(seed, i + 302) - 0.5) * 2;
    const o = Math.sign(off) * half * (0.88 + 0.2 * Math.abs(off));
    if (clear(p.s, o)) put.stone(p.s, o, along(luck(seed, i + 300), o).top - 0.01, 0.04 + 0.07 * luck(seed, i + 301) ** 2, seed * 71 + i);
  });
};

// A board one meter each way standing on its foot, its length along z: soft runs of grain lengthwise, its middle worn
// pale by feet, fading out to the ends, and two nail heads over each beam.
export const plankShape = (v) => {
  const seed = 877 + v * 41;
  const role = coat([1, 1, 1], 'earth')[3];
  const [across, along] = [8, 8];
  const point = (x, y, z, tone) => [x, y, z, 0, 1, 0, ...tone, role];
  const corner = (i, j) => {
    const [x, z] = [i / across - 0.5, j / along - 0.5];
    const grain = 0.14 * (luck(seed, i) - 0.5) + 0.05 * (drift(j * 0.45, seed + i * 7) - 0.5);
    const feet = 0.1 * Math.exp(-(((z - 0.1 * (luck(seed, 90) - 0.5)) / 0.24) ** 2));
    const tone = Math.min(1.2, 0.95 + grain + feet);
    // The runs wander a little: a straight one reads as ruled.
    return point(x + (i && i < across ? 0.04 * (drift(j * 0.6, seed + i) - 0.5) : 0), 1, z, [tone, tone, tone]);
  };
  const quad = (a, b, c, d) => [a, c, d, a, d, b].flat();
  const top = Array.from({ length: across }, (_, i) => Array.from({ length: along }, (_, j) => quad(corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)))).flat(2);
  // Rusted heads, a centimeter and a half on a board of a usual size.
  const nails = [-1, 1].flatMap((edge) => [-0.2, 0.2].flatMap((x, k) => {
    const [cx, cz] = [x + 0.08 * (luck(seed, k + edge + 30) - 0.5), edge * 0.37];
    const rust = luck(seed, k * 3 + edge + 40) > 0.5 ? [0.55, 0.36, 0.24] : [0.34, 0.3, 0.28];
    const at = (dx, dz) => point(cx + dx * 0.045, 1.01, cz + dz * 0.0035, rust);
    return quad(at(-1, -1), at(1, -1), at(-1, 1), at(1, 1));
  }));
  const whole = box([-0.5, 0, -0.5], [0.5, 1, 0.5], coat([0.85, 0.85, 0.85], 'earth'));
  // box() has its own top, which the grain above replaces.
  const sides = Array.from({ length: whole.length / 30 }, (_, k) => whole.slice(k * 30, k * 30 + 30)).filter((face) => !(face[1] === 1 && face[11] === 1 && face[21] === 1));
  return [...top, ...nails, ...sides.flat()];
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
      // A board that has warped stands proud of its neighbors.
      const warp = luck(i, one.seed + 12) > 0.86 ? 0.01 : 0;
      // One board, one tone from rail to rail: its grain, the wear of its middle and its nails are in its shape.
      put.plank(a, b, ends[0], ends[1], top - 0.045, top + warp, tone, i);
      // A short split along the grain, from an end.
      if (luck(i, one.seed + 15) > 0.82) {
        const end = luck(i, 16) > 0.5 ? 1 : 0;
        const x = a + (b - a) * (0.3 + 0.4 * luck(i, 17));
        const stop = ends[end] + (end ? -1 : 1) * (0.05 + 0.11 * luck(i, 18));
        put.box(x - 0.0015, x + 0.0015, Math.min(ends[end], stop), Math.max(ends[end], stop), top - 0.01, top + warp + 0.001, shade(tone, 0.55));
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
      if (luck(i, up * 9 + edge) > 0.7) put.box(stands[i] + 0.03, stands[i] + 0.1 + 0.14 * luck(i, up * 5), out - 0.002, out + 0.002, deck + up + sag + 0.07, deck + up + sag + 0.086, shade(paint, 0.6));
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
  const tubes = one.look?.rails === 'tubes';
  const stands = places(one.long, tubes ? 2.1 : every);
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
      // Tube rails are held by thin posts, flush with the top tube.
      if (tubes) {
        put.box(s - 0.05 + lean, s + 0.05 + lean, out - 0.065, out + 0.065, splashed, deck + rail + 0.05, paint);
        return;
      }
      put.box(s - 0.09 + lean, s + 0.09 + lean, out - 0.09, out + 0.09, splashed, deck + rail, paint);
      if (!light) put.box(s - 0.11 + lean, s + 0.11 + lean, out - 0.11, out + 0.11, deck + rail, deck + rail + 0.06, paint);
    });
    if (tubes) return;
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
    plank: (s0, s1, o0, o1, y0, y1, color, n) => place(`plank-${n % 4}`, (s0 + s1) / 2, (o0 + o1) / 2, y0, [s1 - s0, y1 - y0, o1 - o0], color, band),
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

// The rails of round tube, in lengths that sag a little between their posts, the old turquoise gone pale or to rust length
// by length. On the side down the river some bays are closed by plates.
const tubeRails = (one, F, deck, light) => {
  const out = one.wide / 2 - 0.11;
  const stands = places(one.long, 2.1);
  const paint = (seed) => {
    const k = luck(one.seed + 71, seed);
    return coat(k > 0.82 ? mix(TURQUOISE, RUST, 0.4 + 0.6 * luck(seed, 72)) : shade(mix(TURQUOISE, FADED, luck(seed, 73)), 0.85 + 0.3 * luck(seed, 74)), 'concrete');
  };
  return [-1, 1].flatMap((edge) => stands.slice(1).flatMap((b, i) => {
    const a = stands[i];
    const rails = (light ? [0.42, 0.96] : [0.36, 0.66, 0.96]).flatMap((up, j) => {
      const sag = 0.022 * luck(i + j * 31, edge + 75);
      const at = (s, drop) => F.at(s, edge * out, deck + up - drop);
      const run = light ? [at(a, 0), at(b, 0)] : [at(a, 0), at((a * 2 + b) / 3, sag), at((a + b * 2) / 3, sag * 0.9), at(b, 0)];
      return rod(run.map((p) => [...p, 0.033]), light ? 3 : 8, paint(i * 6 + j * 2 + edge));
    });
    // Plates are riveted in narrow leaves, each with its own wear and a rusted foot.
    const plates = edge > 0 || light || luck(i, one.seed + 76) < 0.6 ? [] : Array.from({ length: 6 }, (_, k) => {
      const [s0, s1] = [a + 0.07 + ((b - a - 0.14) * k) / 6, a + 0.07 + ((b - a - 0.14) * (k + 1)) / 6 - 0.008];
      const o = edge * out + 0.006 * (luck(i * 7 + k, 77) - 0.5);
      const rusted = 0.2 + 0.07 * luck(i * 7 + k, 78);
      // block() counts from the start of the deck, at() from its middle.
      const [w0, w1] = [s0 + one.long / 2, s1 + one.long / 2];
      return [...F.block(w0, w1, o - 0.012, o + 0.012, deck + 0.14, deck + rusted, coat(shade(RUST, 0.8 + 0.4 * luck(i + k, 79)), 'concrete')),
        ...F.block(w0, w1, o - 0.012, o + 0.012, deck + rusted, deck + 0.93 - 0.012 * luck(k, i + 80), paint(i * 11 + k + 500))];
    }).flat();
    return [...rails, ...plates];
  }));
};

const approaches = (one, light, cast = false) => {
  const whole = front([-one.long / 2, 0], [one.long / 2, 0]);
  // Along and across from the middle of the bridge, not from one end of it.
  const F = { ...whole, at: (s, out, up) => whole.at(s + one.long / 2, out, up) };
  const deck = deckOf(one);
  return [...(one.wide > FOOT_WIDE ? course(one, F, deck, light) : []), ...[-1, 1].flatMap((side) => (cast ? solid(ramp(one, F, side, deck, light)) : ramp(one, F, side, deck, light))),
    ...(one.look?.rails === 'tubes' ? tubeRails(one, F, deck, light) : [])];
};

// The approach of a bridge with a look of its own lies on the road and throws no shadow there: seen through the grains
// its edges give out in, that shadow was black.
export const bridge = (one) => ({ body: approaches(one, false), far: approaches(one, true), ...(one.look && { caster: approaches(one, true, true) }) });

const solid = (faces) => faces.filter((_, i) => {
  const role = faces[i - (i % 30) + 9];
  return role < LOOSE - 0.5 && role !== ASPHALT_ROLE;
});
