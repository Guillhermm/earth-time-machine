// Street pieces made to be looked at from a few meters: openings with depth, roof tiles one by one, turned balusters, leaves
// as cutout cards. Each is set out along a front from a to b, "out" being meters to the left of that walk and "up" the height.
import { WIRE, plain, quad, rod, tri, skin } from './shapes.js';
import { limb } from './trees.js';

// Roles the landmark shader gives grain, relief and weather to. A leaf card adds its drawing to LEAF_CARD.
// 15 is the bare blockwork the streets' surfaces draw, joints and all.
export const DETAIL_ROLE = { blocks: 15, plaster: 16, timber: 17, tile: 18, concrete: 19, glass: 20, cobbles: 21, bark: 21.25,
  // Walls of lane.js, which carry their own dirt, old and freshly painted; and beaten sand.
  paint: 16.25, grimed: 16.3125, clean: 16.375, flaked: 16.4375, earth: 19.25, slab: 19.375, soil: 19.0625, verge: 19.09375,
  // Asphalt with the grain the roads of the ground have, where no surface of street.js reaches with its height added.
  asphalt: 20.75,
  // Ribbed sheet whose ribs the shader draws at any distance; and plaster blackened in runs under its top, which is added
  // to the role as meters / 32.
  ribbed: 15.625, eaved: 15.75,
  // The same runs on a wall of lane.js, over its own grain and dirt, the height added the same way.
  rained: 16.5,
  // Field stone laid in mortar, the shader cutting the joints; and one loose stone of the same wall, with none across it.
  stone: 17.375, boulder: 17.625,
  // Plaster thrown on rough and left in its lumps: the shader raises them, so they cost no triangles.
  roughcast: 16.125 };
export const LEAF_CARD = 22;
// Ground with a broken edge, its cover added. Where the cover is full nothing is cut away, and only the rim goes with the
// leaf cards to the program that may discard.
export const LOOSE = 40;
// Beaten sand, which thins out in grains over what lies under it: the share of it left is added. Over pavers it lingers
// in the joints.
export const STREWN = { soil: 42, pavers: 44, asphalt: 46 };
// How earth is banked from a floor down to lower ground, from the floor's edge outward: how much of the ground it covers
// and what part of the step it still stands on. Street edges (brim, track) share it, so that they meet alike.
export const BANK = [{ cover: 0.98, up: 1 }, { cover: 0.75, up: 0.5 }, { cover: 0.05, up: 0 }];
export const isLeafCard = (points, at) => {
  const role = points[at + 9];
  return role >= LEAF_CARD && !(role > LOOSE + 0.95 && role < LOOSE + 1);
};
// Field stone is in a few walls, and its joints make the shader larger for every pixel drawn with it, so only these
// triangles are drawn by the program that knows them.
export const isStone = (points, at) => points[at + 9] > DETAIL_ROLE.stone - 0.01 && points[at + 9] < DETAIL_ROLE.boulder + 0.01;
// The drawing of sprigs() for each kind a street asks for: tufts, flowers, hands, twigs, blades, paddles and willow leaves.
export const LAYER = [0, 4, 2, 3, 6, 7, 8];

// Where the model being made stands in the city, so that two made alike do not crack alike.
let ground = [0, 0];
export const whereabouts = () => ground;
export const standingAt = (at, build) => {
  const was = ground;
  ground = at;
  try { return build(); } finally { ground = was; }
};
// A sown street is at the limit of what its meshes may weigh: its tiles are bent once instead of three times, its glass
// insulators have fewer sides and its walls go without the stains laid on as pieces of their own.
let lean = false;
export const leanly = (on, build) => {
  lean = on;
  try { return build(); } finally { lean = false; }
};
// A number of its own for whatever stands at a spot of a front.
const standing = (F, s, out) => {
  const [x, , z] = F.at(s, out, 0);
  return Math.floor(luck(Math.round((ground[0] + x) * 10), Math.round((ground[1] + z) * 10)) * 9973);
};
export const coat = (color, kind) => [...color, kind ? DETAIL_ROLE[kind] : 0];
export const shade = (color, k) => color.map((v) => Math.min(1, v * k));
// The same number for the same seed, from 0 to 1.
export const luck = (n, m = 0) => (Math.abs(Math.sin(n * 12.9898 + m * 78.233 + 0.5)) * 43758.5453) % 1;

export const front = (a, b) => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [x, z] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const at = (s, out, up) => [a[0] + x * s + z * out, up, a[1] + z * s - x * out];
  // A block between two distances along, two out and two heights.
  const block = (s0, s1, o0, o1, y0, y1, paint) => {
    const p = (i, j, k) => at(i ? s1 : s0, k ? o1 : o0, j ? y1 : y0);
    return [
      ...quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), paint), ...quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), paint),
      ...quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), paint), ...quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), paint),
      ...quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), paint), ...quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), paint),
    ];
  };
  const face = (s0, s1, out, y0, y1, paint) => quad(at(s0, out, y0), at(s1, out, y0), at(s1, out, y1), at(s0, out, y1), paint);
  // A round bar through places given as along, out, up and radius.
  const bar = (path, sides, paint) => rod(path.map(([s, out, up, r]) => [...at(s, out, up), r]), sides, paint);
  return { long, at, block, face, bar };
};

// A turned piece: rings of the radius and height of a profile about an upright axis.
export const lathe = ([cx, cy, cz], profile, sides, paint) => {
  // The last corner of a ring is the first one again, to the bit, so that they are stored once.
  const turn = (i) => ((i % sides) / sides) * Math.PI * 2;
  const ring = ([r, y]) => Array.from({ length: sides + 1 }, (_, i) => [cx + r * Math.cos(turn(i)), cy + y, cz + r * Math.sin(turn(i))]);
  return profile.slice(1).flatMap((next, k) => {
    const [low, high] = [ring(profile[k]), ring(next)];
    if (!lean) return Array.from({ length: sides }, (_, i) => quad(low[i], low[i + 1], high[i + 1], high[i], paint)).flat();
    // Lit round where the street is at its weight: neighboring faces share their corners, each molding keeping its edges.
    const [dr, dy] = [next[0] - profile[k][0], next[1] - profile[k][1]];
    const long = Math.hypot(dr, dy) || 1;
    // The same way the flat faces of quad() look, so that the two are lit alike.
    const lit = (spot, i) => [...spot, (-Math.cos(turn(i)) * dy) / long, dr / long, (-Math.sin(turn(i)) * dy) / long, ...paint];
    return Array.from({ length: sides }, (_, i) => {
      const [p, q, r, t] = [lit(low[i], i), lit(low[i + 1], i + 1), lit(high[i + 1], i + 1), lit(high[i], i)];
      return [...p, ...q, ...r, ...p, ...r, ...t];
    }).flat();
  });
};

export const BALUSTER = [[0.055, 0], [0.055, 0.05], [0.028, 0.09], [0.05, 0.14], [0.072, 0.26], [0.05, 0.4], [0.026, 0.55], [0.034, 0.66], [0.055, 0.7], [0.055, 0.75]];

// A wall face with rectangular openings left out of it, as a grid of the pieces between their edges.
export const pierced = (F, s0, s1, out, y0, y1, holes, paint) => {
  const cuts = (ends, pick) => [...new Set([...ends, ...holes.flatMap(pick)])].filter((v) => v >= ends[0] && v <= ends[1]).sort((p, q) => p - q);
  const along = cuts([s0, s1], (h) => [h.s, h.s + h.wide]);
  const high = cuts([y0, y1], (h) => [h.low, h.high]);
  return along.slice(1).flatMap((right, i) => high.slice(1).flatMap((top, j) => {
    const [s, y] = [(along[i] + right) / 2, (high[j] + top) / 2];
    return holes.some((h) => s > h.s && s < h.s + h.wide && y > h.low && y < h.high) ? [] : F.face(along[i], right, out, high[j], top, paint);
  }));
};

// The four sides of an opening, going back from the face of the wall.
const reveals = (F, { s, wide, low, high }, out, deep, paint) => [
  [[s, low], [s + wide, low]], [[s + wide, low], [s + wide, high]], [[s + wide, high], [s, high]], [[s, high], [s, low]],
].flatMap(([[a, b], [c, d]]) => quad(F.at(a, out, b), F.at(c, out, d), F.at(c, out - deep, d), F.at(a, out - deep, b), paint));

// A louvered shutter hung beside its window: a frame and slats set aslant.
const shutter = (F, s, wide, out, low, high, color) => {
  const paint = coat(color, 'timber');
  return [
    ...[s, s + wide - 0.06].flatMap((x) => F.block(x, x + 0.06, out, out + 0.05, low, high, paint)),
    ...[low, (low + high) / 2 - 0.03, high - 0.07].flatMap((y) => F.block(s + 0.06, s + wide - 0.06, out, out + 0.045, y, y + 0.07, paint)),
    ...Array.from({ length: Math.floor((high - low - 0.14) / 0.085) }, (_, i) => {
      const y = low + 0.09 + i * 0.085;
      return quad(F.at(s + 0.06, out + 0.045, y), F.at(s + wide - 0.06, out + 0.045, y), F.at(s + wide - 0.06, out + 0.005, y + 0.06), F.at(s + 0.06, out + 0.005, y + 0.06), coat(shade(color, 0.9), 'timber'));
    }).flat(),
  ];
};

// How far a frame runs into its wall.
const INTO = 0.002;

export const windowIn = (F, hole, out, { frame, shutters, leaves }) => {
  const { s, wide, low, high } = hole;
  const back = out - 0.2;
  const paint = coat(frame, 'timber');
  const panes = Math.max(2, Math.round(wide / 0.55));
  return [
    // The frame, the sill and the glass stand a little off the reveals and off each other: faces of two materials in one
    // plane flicker, most of all seen by a camera behind the wall.
    ...reveals(F, hole, out, 0.2, coat([0.86, 0.85, 0.8], 'plaster')),
    ...F.face(s, s + wide, back + 0.02, low, high, coat([0.16, 0.22, 0.26], 'glass')),
    ...[s - INTO, s + wide - 0.06].flatMap((x) => F.block(x, x + 0.06 + INTO, back, back + 0.06, low - INTO, high + INTO, paint)),
    ...[low - INTO, high - 0.06].flatMap((y) => F.block(s - INTO, s + wide + INTO, back, back + 0.065, y, y + 0.06 + INTO, paint)),
    ...Array.from({ length: panes - 1 }, (_, i) => F.block(s + ((i + 1) * wide) / panes - 0.022, s + ((i + 1) * wide) / panes + 0.022, back, back + 0.045, low - INTO, high + INTO, paint)).flat(),
    ...F.block(s - 0.07, s + wide + 0.07, out - 0.02, out + 0.13, low - 0.075, low + INTO, coat([0.82, 0.8, 0.74], 'concrete')),
    ...F.block(s - 0.05, s + wide + 0.05, out + INTO, out + 0.035, high, high + 0.06, coat([0.96, 0.95, 0.9], 'plaster')),
    ...(shutters ? [...shutter(F, s - leaves - 0.015, leaves, out + 0.012, low, high, shutters), ...shutter(F, s + wide + 0.015, leaves, out + 0.012, low, high, shutters)] : []),
  ];
};

export const doorIn = (F, hole, out, { color, step = 0.34 }) => {
  const { s, wide, low, high } = hole;
  const back = out - 0.16;
  const paint = coat(color, 'timber');
  const raised = coat(shade(color, 1.12), 'timber');
  return [
    ...reveals(F, hole, out, 0.16, coat([0.9, 0.89, 0.84], 'plaster')),
    ...F.face(s, s + wide, back + 0.01, low, high, paint),
    ...[s - INTO, s + wide - 0.05].flatMap((x) => F.block(x, x + 0.05 + INTO, back, back + 0.07, low - INTO, high + INTO, coat(shade(color, 0.7), 'timber'))),
    ...[0.2, 0.95, 1.55].flatMap((y, row) => [0.13, wide / 2 + 0.05].flatMap((x) => F.block(s + x, s + x + wide / 2 - 0.18, back, back + 0.025, low + y, low + y + (row === 0 ? 0.6 : 0.45), raised))),
    ...F.bar([[s + wide - 0.14, back + 0.02, low + 1.02, 0.018], [s + wide - 0.14, back + 0.07, low + 1.02, 0.018], [s + wide - 0.24, back + 0.07, low + 1.0, 0.012]], 6, plain([0.62, 0.55, 0.32])),
    ...F.block(s - 0.12, s + wide + 0.12, out - 0.16, out + step, -0.1, low + INTO, coat([0.6, 0.58, 0.54], 'concrete')),
  ];
};

const LICHEN = [0.46, 0.47, 0.36];
// Clay tiles one by one down a slope from the ridge (s, out, up) to the eave, each a rounded strip with its lower edge lifted.
export const tiles = (F, s0, s1, [ridgeOut, ridgeUp], [eaveOut, eaveUp], color, seed = 1, light = false) => {
  // From afar the slope is one sheet of the same clay.
  if (light) return quad(F.at(s0, ridgeOut, ridgeUp + 0.04), F.at(s1, ridgeOut, ridgeUp + 0.04), F.at(s1, eaveOut, eaveUp + 0.04), F.at(s0, eaveOut, eaveUp + 0.04), coat(shade(color, 0.99), 'tile'));
  const slope = Math.hypot(eaveOut - ridgeOut, eaveUp - ridgeUp);
  const [across, down] = [Math.max(1, Math.round((s1 - s0) / 0.21)), Math.max(1, Math.round(slope / 0.33))];
  const wide = (s1 - s0) / across;
  const at = (s, t, lift) => F.at(s, ridgeOut + (eaveOut - ridgeOut) * t, ridgeUp + (eaveUp - ridgeUp) * t + lift);
  const cross_ = lean ? [[0.02, 0], [0.5, 0.065], [0.98, 0]] : [[0.02, 0], [0.3, 0.055], [0.7, 0.055], [0.98, 0]];
  // The channel tiles, seen between the cover tiles and from below, and the rafters under them: clay in shadow, darkest at
  // the mouth of the eave.
  const channels = Array.from({ length: across }, (_, i) => {
    const tone = 0.52 + 0.16 * luck(i, seed + 2);
    const [upper, lower] = [1, 0.5].map((k) => coat(shade(color, tone * k), 'tile'));
    const [p, q] = [s0 + i * wide, s0 + (i + 1) * wide];
    const [a, b, c, d] = [at(p, 0, -0.015), at(q, 0, -0.015), at(q, 1, -0.015), at(p, 1, -0.015)];
    const up = tri(a, b, c, upper).slice(3, 6);
    return [a, b, c, a, c, d].flatMap((spot) => [...spot, ...up, ...(spot === a || spot === b ? upper : lower)]);
  }).flat();
  const rafters = Math.max(1, Math.round((s1 - s0) / 0.55));
  const under = [
    ...channels,
    ...Array.from({ length: rafters }, (_, k) => {
      const s = s0 + ((k + 0.5) * (s1 - s0)) / rafters;
      return F.bar([[s, ridgeOut, ridgeUp - 0.055, 0.035], [s, eaveOut, eaveUp - 0.055, 0.035]], 4, coat([0.4, 0.3, 0.21], 'timber'));
    }).flat(),
  ];
  // Lit round, so that the strips of a tile share their corners, which is what keeps a street of tiled roofs in weight.
  const rounded = (section) => {
    const faces = section.slice(1).map(([u, h], k) => {
      const [pu, ph] = section[k];
      return tri(at(s0 + pu * wide, 0, ph * 0.7), at(s0 + u * wide, 0, h * 0.7), at(s0 + u * wide, 1 / down, h + 0.035), [0, 0, 0, 0]).slice(3, 6);
    });
    return section.map((_, k) => {
      const sum = [faces[k - 1], faces[k]].filter(Boolean).reduce((a, b) => a.map((v, i) => v + b[i]));
      return sum.map((v) => v / Math.hypot(...sum));
    });
  };
  // The eave row is the edge seen from the street, so its arch has more segments.
  const arched = Array.from({ length: 6 + 1 }, (_, k) => [0.02 + (0.96 * k) / 6, (lean ? 0.065 : 0.058) * Math.sin((k / 6) * Math.PI) ** 0.75]);
  const [plain_, lip] = [[cross_, rounded(cross_)], [arched, rounded(arched)]];
  return under.concat(Array.from({ length: across * down }, (_, n) => {
    const [i, j] = [n % across, Math.floor(n / across)];
    const slip = j === down - 1 ? 0.35 * luck(n, seed) : 0.08 * luck(n, seed);
    const [t0, t1] = [j / down, (j + 1 + slip) / down];
    const own = shade(color, 0.82 + 0.34 * luck(n, seed + 1));
    // Lichen takes a tile from its lower edge, and more the nearer the tile lies to the eave.
    const grown = (0.1 + 0.9 * Math.min(1, t1) ** 2) * (0.4 + 0.6 * luck(n, seed + 3));
    // The role of a corner at the lower edge is a quarter more than that of one at the upper: the shader reads from it how
    // far down the tile it is, and shapes the lip there.
    const [high, low] = [0.05, 0.32].map((much, k) => [...own.map((v, c) => v + (LICHEN[c] - v) * much * grown), DETAIL_ROLE.tile + 0.25 * k]);
    const [section, round] = j === down - 1 ? lip : plain_;
    return section.slice(1).flatMap(([u, h], k) => {
      const [pu, ph] = section[k];
      const [a, b] = [s0 + (i + pu) * wide, s0 + (i + u) * wide];
      const [p, q, r, v] = [[at(a, t0, ph * 0.7), k, high], [at(b, t0, h * 0.7), k + 1, high], [at(b, t1, h + 0.035), k + 1, low], [at(a, t1, ph + 0.035), k, low]]
        .map(([spot, side, paint]) => [...spot, ...round[side], ...paint]);
      return [...p, ...q, ...r, ...p, ...r, ...v];
    });
  }).flat());
};
// The little roof over a gate: half round tiles running down it one by one, each wider at its foot, showing the thickness
// of its lip and riding on the one above.
export const barrels = (F, s0, s1, [ridgeOut, ridgeUp], [eaveOut, eaveUp], color, seed = 1) => {
  const across = Math.max(1, Math.round((s1 - s0) / 0.19));
  const wide = (s1 - s0) / across;
  // A course is one tile long, so a deeper roof takes more of them.
  const courses = Math.max(2, Math.ceil(Math.hypot(eaveOut - ridgeOut, eaveUp - ridgeUp) / 0.5));
  const at = (s, t, lift) => F.at(s, ridgeOut + (eaveOut - ridgeOut) * t, ridgeUp + (eaveUp - ridgeUp) * t + lift);
  const arc = [0, 1 / 3, 2 / 3, 1].map((k) => [-Math.cos(k * Math.PI), Math.sin(k * Math.PI)]);
  const boards_ = quad(at(s0, 0, -0.008), at(s1, 0, -0.008), at(s1, 1, -0.008), at(s0, 1, -0.008), coat([0.45, 0.34, 0.24], 'timber'));
  // Each corner of a tile takes the normal of the round it stands on, or the few faces read as folded card.
  const unit = (v) => v.map((c) => c / (Math.hypot(...v) || 1));
  const [run, fall] = [at(s1, 0, 0), at(s0, 1, 0)].map((p) => p.map((c, i) => c - at(s0, 0, 0)[i]));
  const out = unit([run[1] * fall[2] - run[2] * fall[1], run[2] * fall[0] - run[0] * fall[2], run[0] * fall[1] - run[1] * fall[0]]);
  const [side, up] = [unit(run), out.map((c) => (out[1] < 0 ? -c : c))];
  const normals = arc.map(([x, y]) => unit(side.map((c, i) => c * x + (up[i] * y) / 0.85)));
  const curved = (a, b, c, d, k, paint) => [[a, k], [b, k + 1], [c, k + 1], [a, k], [c, k + 1], [d, k]].flatMap(([p, n]) => [...p, ...normals[n], ...paint]);
  return [...boards_, ...Array.from({ length: across * courses }, (_, n) => {
    const [i, j] = [n % across, Math.floor(n / across)];
    const middle = s0 + (i + 0.5) * wide + 0.014 * (luck(n, seed) - 0.5);
    const t0 = j && j / courses - 0.02;
    const t1 = j === courses - 1 ? 1 + (0.28 / courses) * luck(n, seed + 2) : (j + 1) / courses + 0.06 + 0.05 * luck(n, seed + 2);
    const paint = coat(shade(color, 0.8 + 0.36 * luck(n, seed + 1)), 'tile');
    const ring = (t, r, lift) => arc.map(([x, y]) => at(middle + x * r, t, lift + y * r * 0.85));
    const [top, foot, lip] = [ring(t0, wide * 0.37, 0.004 + (j ? 0.012 : 0)), ring(t1, wide * 0.47, 0.018), ring(t1, wide * 0.47 - 0.015, 0.008)];
    return arc.slice(1).flatMap((_, k) => [...curved(top[k], top[k + 1], foot[k + 1], foot[k], k, paint), ...quad(foot[k], foot[k + 1], lip[k + 1], lip[k], coat(shade(color, 0.5), 'tile'))]);
  }).flat()];
};

// Half round tiles laid along a ridge or the top of a wall, bedded in mortar. Each is wider at one end, where it rides on the
// narrow end of the one before, none sits quite straight, and lichen takes them unevenly. The run is closed at both ends.
const AROUND = [-0.2, 0.62, 1.57, 2.52, 3.34];
const MORTAR = [0.62, 0.6, 0.55];
export const capping = (F, s0, s1, out, up, color, radius = 0.11, light = false) => {
  if (light) return F.bar([[s0, out, up, radius], [s1, out, up, radius]], 4, coat(shade(color, 0.97), 'tile'));
  const origin = F.at(0, 0, 0);
  const [along, side] = [F.at(1, 0, 0), F.at(0, 1, 0)].map((p) => p.map((v, i) => v - origin[i]));
  const key = Math.round((origin[0] + origin[2] + ground[0] + ground[1] + out * 3 + up) * 10);
  const n = Math.max(1, Math.round((s1 - s0) / 0.36));
  const long = (s1 - s0) / n;
  const tiled = Array.from({ length: n }, (_, i) => {
    const roll = 0.22 * (luck(key + i, 181) - 0.5);
    const tone = shade(color, 0.76 + 0.4 * luck(key + i, 182));
    const ends = [
      { s: Math.max(s0, s0 + i * long - 0.035), o: out + 0.022 * (luck(key + i, 183) - 0.5), y: up + 0.016, r: radius * 1.08 },
      { s: Math.min(s1, s0 + (i + 1) * long + 0.012), o: out + 0.022 * (luck(key + i, 184) - 0.5), y: up, r: radius * 0.9 },
    ];
    const corner = (end, j, r, facing, paint) => {
      const a = AROUND[j] + roll;
      const [c, h] = [Math.cos(a), Math.sin(a)];
      return [...F.at(end.s, end.o + r * c, end.y + r * h), ...(facing ?? [side[0] * c, h, side[2] * c]), ...paint];
    };
    // Gray lichen and black mold, in soft patches from one corner to the next.
    const paint = (e, j) => {
      const l = luck(key + i * 11 + j + e * 5, 185);
      const stain = l < 0.14 ? [0.55, 0.56, 0.45] : l > 0.86 ? [0.24, 0.2, 0.17] : tone;
      return coat(tone.map((v, k) => v + (stain[k] - v) * 0.65), 'tile');
    };
    const back = along.map((v) => -v);
    return AROUND.slice(1).flatMap((_a, j) => {
      const [p, q, r, u] = [corner(ends[0], j, ends[0].r, null, paint(0, j)), corner(ends[1], j, ends[1].r, null, paint(1, j)),
        corner(ends[1], j + 1, ends[1].r, null, paint(1, j + 1)), corner(ends[0], j + 1, ends[0].r, null, paint(0, j + 1))];
      const rim = coat(shade(tone, 0.72), 'tile');
      const lip = [corner(ends[0], j, ends[0].r, back, rim), corner(ends[0], j + 1, ends[0].r, back, rim),
        corner(ends[0], j + 1, ends[0].r - 0.018, back, rim), corner(ends[0], j, ends[0].r - 0.018, back, rim)];
      return [...p, ...q, ...r, ...p, ...r, ...u, ...lip[0], ...lip[1], ...lip[2], ...lip[0], ...lip[2], ...lip[3]];
    });
  }).flat();
  // The bed shows under both edges, never level, and fills the mouth at each end of the run.
  const drop = (k) => 0.02 + 0.035 * luck(key + k, 186);
  const low = up + radius * Math.sin(AROUND[0]);
  const bed = coat(MORTAR, 'concrete');
  const beads = [-1, 1].flatMap((e) => Array.from({ length: n }, (_, i) => {
    const [a, b] = [s0 + i * long, s0 + (i + 1) * long];
    return quad(F.at(a, out + e * radius * 0.9, low + 0.02), F.at(b, out + e * radius * 0.9, low + 0.02), F.at(b, out + e * radius * 0.84, low - drop(i + 1)), F.at(a, out + e * radius * 0.84, low - drop(i)), bed);
  }).flat());
  const plugs = [[s0 + 0.012, radius * 1.04, 0.016], [s1 - 0.012, radius * 0.86, 0]].flatMap(([s, r, lift]) =>
    AROUND.slice(1).flatMap((a, j) => tri(F.at(s, out, up - drop(j) * 0.5), F.at(s, out + r * Math.cos(AROUND[j]), up + lift + r * Math.sin(AROUND[j])), F.at(s, out + r * Math.cos(a), up + lift + r * Math.sin(a)), bed)));
  return [...tiled, ...beads, ...plugs];
};

// An outdoor unit of an air conditioner on two angle brackets: the fan behind its round guard, the service panel beside it,
// the insulated pipes bent back into the wall, the drain hose and the stain its drips leave on a wall of the given tone.
export const conditioner = (F, s, out, up, tone) => {
  const body = coat([0.84, 0.84, 0.81], 'concrete');
  const dark = plain([0.1, 0.1, 0.11]);
  const iron = coat([0.34, 0.33, 0.31], 'concrete');
  const front_ = out + 0.28;
  const [cx, cy] = [s + 0.29, up + 0.27];
  const spot = (r, turn, o) => F.at(cx + r * Math.cos(turn), o, cy + r * Math.sin(turn));
  const around = (i) => (i / 16) * Math.PI * 2;
  const annulus = (r0, r1, o, paint) => Array.from({ length: 16 }, (_, i) => quad(spot(r0, around(i), o), spot(r1, around(i), o), spot(r1, around(i + 1), o), spot(r0, around(i + 1), o), paint)).flat();
  const fan = [
    ...annulus(0, 0.205, front_ + 0.002, dark),
    ...[0, 1, 2].flatMap((i) => {
      const turn = 0.5 + (i * Math.PI * 2) / 3;
      return quad(spot(0.03, turn - 0.5, front_ + 0.004), spot(0.185, turn - 0.2, front_ + 0.006), spot(0.185, turn + 0.55, front_ + 0.008), spot(0.03, turn + 0.6, front_ + 0.006), plain([0.27, 0.28, 0.29]));
    }),
    ...[0.075, 0.125, 0.17].flatMap((r) => annulus(r, r + 0.008, front_ + 0.018, body)),
    ...annulus(0.2, 0.222, front_ + 0.022, body),
    ...annulus(0, 0.035, front_ + 0.022, body),
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => quad(spot(0.03, around(2 * i) - 0.12, front_ + 0.02), spot(0.205, around(2 * i) - 0.02, front_ + 0.02),
      spot(0.205, around(2 * i) + 0.02, front_ + 0.02), spot(0.03, around(2 * i) + 0.12, front_ + 0.02), body)),
  ];
  const pipe = (lift, deep) => F.bar([[s + 0.76, out + deep, up + lift, 0.022], [s + 0.88, out + deep, up + lift - 0.02, 0.022], [s + 0.93, out + deep - 0.03, up + lift - 0.11, 0.022],
    [s + 0.93 + lift * 0.1, out + 0.035, up - 0.3, 0.022], [s + 0.91 + lift * 0.1, out - 0.01, up - 0.36, 0.022]], 6, coat([0.74, 0.73, 0.69], 'plaster'));
  // Darkest under the hose and the wall's own tone all around, or its edge reads as a patch.
  const stain = () => {
    const corner = (i, k) => {
      const fade = [0, 0.7, 1, 0][i] * [0, 0.8, 0][k];
      return [...F.at(s + 0.6 + i * 0.075 + k * 0.012 * (i - 1.5), out + 0.004 - 0.01, up - [0.38, 0.62, 1.15][k] - 0.03 * i * (k % 2)), ...F.at(0, 1, 0).map((v, a) => v - F.at(0, 0, 0)[a]), ...coat(tone.map((v, a) => v * (1 - [0.2, 0.22, 0.27][a] * fade)), 'plaster')];
    };
    return [0, 1, 2].flatMap((i) => [0, 1].flatMap((k) => [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k), corner(i + 1, k + 1), corner(i, k + 1)].flat()));
  };
  // The round plate that closes the hole the pipes go into, dished a little.
  const collar = () => {
    const at = (r, i, o) => F.at(s + 0.944 + r * Math.cos((i / 8) * Math.PI * 2), o, up - 0.36 + r * Math.sin((i / 8) * Math.PI * 2));
    const paint = coat([0.7, 0.69, 0.66], 'concrete');
    return Array.from({ length: 8 }, (_, i) => quad(at(0.004, i, out + 0.016), at(0.055, i, out - 0.006), at(0.055, i + 1, out - 0.006), at(0.004, i + 1, out + 0.016), paint)).flat();
  };
  return [
    ...F.block(s, s + 0.78, out + 0.04, out + 0.262, up + 0.035, up + 0.505, body),
    ...F.block(s + 0.035, s + 0.745, out + 0.04, front_, up, up + 0.54, body),
    ...[[0.035, 0.035], [0.745, 0.035], [0.035, 0.505], [0.745, 0.505]].flatMap(([x, y]) => F.bar([[s + x, out + 0.04, up + y, 0.035], [s + x, out + 0.264, up + y, 0.035]], 6, body)),
    ...F.block(s - 0.004, s + 0.784, out + 0.03, front_ + 0.012, up + 0.54, up + 0.565, coat([0.73, 0.73, 0.7], 'concrete')),
    // The coil shows as fins along the side.
    ...Array.from({ length: 11 }, (_, i) => F.face(s + 0.04, s + 0.2, out + 0.039, up + 0.07 + i * 0.038, up + 0.085 + i * 0.038, iron)).flat(),
    ...Array.from({ length: 6 }, (_, i) => F.face(s + 0.57, s + 0.71, front_ + 0.001, up + 0.3 + i * 0.03, up + 0.31 + i * 0.03, iron)).flat(),
    ...F.face(s + 0.545, s + 0.549, front_ + 0.002, up + 0.02, up + 0.52, iron),
    ...fan,
    ...[s + 0.09, s + 0.66].flatMap((x) => [...F.block(x, x + 0.035, out, out + 0.32, up - 0.035, up, iron), ...F.block(x, x + 0.035, out, out + 0.025, up - 0.3, up, iron),
      ...F.bar([[x + 0.017, out + 0.02, up - 0.27, 0.012], [x + 0.017, out + 0.27, up - 0.03, 0.012]], 4, iron)]),
    ...pipe(0.17, 0.12),
    ...pipe(0.09, 0.12),
    ...collar(),
    ...F.bar([[s + 0.7, out + 0.14, up, 0.009], [s + 0.72, out + 0.07, up - 0.14, 0.009], [s + 0.705, out + 0.03, up - 0.4, 0.009]], 4, plain([0.5, 0.5, 0.47])),
    ...(tone ? stain() : []),
  ];
};

// A meter box set on a wall: a case, a door with a round window, and the conduit that feeds it from above.
export const meter = (F, s, out, up) => [
  ...F.block(s, s + 0.34, out, out + 0.11, up, up + 0.46, coat([0.55, 0.56, 0.55], 'concrete')),
  ...F.block(s + 0.025, s + 0.315, out + 0.11, out + 0.125, up + 0.025, up + 0.435, coat([0.66, 0.67, 0.66], 'concrete')),
  // The joint round the door, its two hinges, the latch and the rust run down from it.
  ...[[0.016, 0.324, 0.016, 0.444, 0.113, [0.2, 0.2, 0.19]], [0.012, 0.038, 0.09, 0.145, 0.127, [0.3, 0.26, 0.22]], [0.012, 0.038, 0.33, 0.385, 0.127, [0.3, 0.26, 0.22]], [0.27, 0.29, 0.15, 0.19, 0.127, [0.22, 0.21, 0.2]]]
    .flatMap(([s0, s1, y0, y1, o, color]) => F.face(s + s0, s + s1, out + o, up + y0, up + y1, coat(color, 'concrete'))),
  ...[[0.272, 0.008, 0.07], [0.286, 0.005, 0.11]].flatMap(([x, w, foot]) => F.face(s + x, s + x + w, out + 0.128, up + foot, up + 0.15, coat([0.5, 0.4, 0.31], 'concrete'))),
  // The glass the dial is read through.
  ...Array.from({ length: 10 }, (_, i) => {
    const rim = (k) => F.at(s + 0.17 + 0.068 * Math.cos((k * Math.PI) / 5), out + 0.148, up + 0.29 + 0.068 * Math.sin((k * Math.PI) / 5));
    return tri(F.at(s + 0.17, out + 0.148, up + 0.29), rim(i), rim(i + 1), coat([0.24, 0.31, 0.36], 'glass'));
  }).flat(),
  ...F.bar([[s + 0.17, out + 0.12, up + 0.29, 0.07], [s + 0.17, out + 0.15, up + 0.29, 0.066]], 10, coat([0.2, 0.26, 0.3], 'glass')),
  // Its conduit goes back into the wall by an elbow.
  ...F.bar([[s + 0.17, out + 0.04, up + 0.46, 0.02], [s + 0.17, out + 0.04, up + 2.2, 0.02], [s + 0.17, out + 0.02, up + 2.24, 0.02], [s + 0.17, out - 0.03, up + 2.25, 0.02]], 6, coat([0.4, 0.4, 0.4], 'concrete')),
  ...F.block(s + 0.135, s + 0.205, out, out + 0.012, up + 2.215, up + 2.285, coat([0.66, 0.65, 0.6], 'concrete')),
];

// A leaf card: a drawing of leaves on a flat square turned at random. The shader reads where in the drawing each corner falls
// from the place of the normal, so these carry no normal of their own.
export const card = ([x, y, z], size, kind, color, seed) => {
  const [a, b] = [luck(seed, 11) * Math.PI * 2, (luck(seed, 12) - 0.5) * 2.2];
  const u = [Math.cos(a) * size / 2, 0, Math.sin(a) * size / 2];
  const v = [-Math.sin(a) * Math.sin(b) * size / 2, Math.cos(b) * size / 2, Math.cos(a) * Math.sin(b) * size / 2];
  const corner = (i, j) => [x + u[0] * i + v[0] * j, y + u[1] * i + v[1] * j, z + u[2] * i + v[2] * j, (i + 1) / 2, (j + 1) / 2, 0, ...color, LEAF_CARD + LAYER[kind]];
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, -1), corner(1, 1), corner(-1, 1)].flat();
};

// A round of wood that wears bark: in place of a color, each corner says how far round the stem it is, how far up it and how
// thick the stem is there, so that the bark keeps its size whatever the girth and shows no seam.
export const wooden = (path, sides) => {
  const c = limb(path, sides);
  const out = [];
  for (let i = 0; i < c.length; i += 9) out.push(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5], c[i + 6] * 5 * Math.PI, c[i + 8], c[i + 7], DETAIL_ROLE.bark);
  return out;
};
// Wood that ends in the air runs out to a twig: cut off square, it shows a flat sawn end.
const pointed = (path) => {
  const [a, b] = path.slice(-2);
  const run = [0, 1, 2].map((k) => b[k] - a[k]);
  const reach = Math.min(0.3, b[3] * 12) / (Math.hypot(...run) || 1);
  return [...path, [...run.map((v, k) => b[k] + v * reach), 0.001]];
};
// The last of a trunk before the ground, above which the plain round of the stem takes over: it widens in uneven lobes,
// each running out into a root that goes under. Its lowest ring is buried, so no cut edge shows. Soil is heaped against it,
// and grass and dead leaves touch the bark. A negative girth tells the bark shader that the height it is given is measured
// from the floor, less FOOT_TOP, which is also what the stem above counts from.
export const FOOT_TOP = 0.3;
const SOIL_DAMP = [0.25, 0.18, 0.12];
const BLADES = [[0.27, 0.4, 0.14], [0.34, 0.47, 0.17], [0.45, 0.46, 0.22]];
// Height over the floor, how wide the round is there between two roots, and how much farther it reaches along one.
// The top ring lies inside the five-sided stem of the thinnest trunk, whose flats are at 0.81 of its girth.
const FLARE = [[0.4, 0.76, 0], [0.29, 1.03, 0.02], [0.18, 1.08, 0.14], [0.09, 1.14, 0.45], [0.02, 1.22, 1.05], [-0.07, 1.3, 1.9]];
// Damp soil, beaten sand that thins out in grains over the floor: the share of it left is in the role. The profile gives,
// from the middle out, how far in girths, how high and how much cover. It is banked unevenly, so that the line where it
// meets the bark is not the mesh's.
const BANKED = [[0.9, 0.047, 0.92], [1.5, 0.032, 0.54], [2.4, 0.006, 0.05]];
// The same under many trunks at once, closed over the middle.
const SHARED = [[0, 0.04, 0.9], [1.5, 0.03, 0.54], [2.4, 0.006, 0.05]];
// How far out from a trunk something may reach and still lie on its floor: past a floor's edge it would stand as a dark
// skirt down to the ground below.
const held = (drop, cx, cz, a, far, least) => {
  let reach = far;
  while (reach > least && drop(cx + Math.cos(a) * reach, cz + Math.sin(a) * reach) < -0.05) reach = Math.max(least, reach - 0.02);
  return reach;
};
export const soilHeap = ([cx, cz], r, seed, ground = 0, profile = SHARED, lie = undefined) => {
  const drop = dropOf(lie, ground);
  const heap = skin((u, v) => {
    const k = Math.min(1, Math.floor(v * 2)), t = v * 2 - k;
    const [far, h] = [0, 1].map((q) => profile[k][q] + (profile[k + 1][q] - profile[k][q]) * t);
    const [a, lift] = [u * Math.PI * 2, 0.5 + 0.8 * luck(seed, (Math.round(u * 18) % 18) + 190)];
    const out = held(drop, cx, cz, a, r * far, r * 0.9);
    const [x, z] = [cx + Math.cos(a) * out, cz + Math.sin(a) * out];
    return [x, ground + h * (far ? lift : 1) + drop(x, z), z];
  }, 18, 2, [...SOIL_DAMP, STREWN.soil], (u, v) => 0.75 + 0.5 * luck(seed + Math.round(v * 2), Math.round(u * 18) % 18));
  for (let i = 0; i < heap.length; i += 10) {
    const far = Math.hypot(heap[i] - cx, heap[i + 2] - cz) / r;
    heap[i + 9] += profile.reduce((best, [at, , cover]) => (Math.abs(at - far) < Math.abs(best[0] - far) ? [at, cover] : best), [Infinity, 0])[1];
  }
  return heap;
};
// How far the floor has dropped below the one a tree stands on, where a foot reaches past the edge of it.
const dropOf = (lie, ground) => (lie ? (x, z) => Math.min(0, lie(x, z) - ground) : () => 0);
const foot = (centre, r, seed, ground, soil, lie, deepest = -1) => {
  const drop = dropOf(lie, ground);
  const many = 3 + (seed % 3);
  const around = 30;
  const wander = (i, v) => 0.25 * v * v * Math.sin(seed + i * 4 + v * 5);
  // Each ridge leaves the floor on a column of the mesh, so it ends in a point: between two columns it ends square.
  const onColumn = (a, i) => Math.round((a + wander(i, 0.8)) / (Math.PI * 2 / around)) * (Math.PI * 2 / around) - wander(i, 0.8);
  const roots = Array.from({ length: many }, (_, i) => [onColumn(((i + 0.6 * luck(seed, i + 110)) / many) * Math.PI * 2, i), 0.6 + 0.6 * luck(seed, i + 115)]);
  // A root wanders as it leaves the trunk, so its ridge does not run out straight.
  const lobe = (a, v = 0) => Math.max(...roots.map(([to, long], i) => long * Math.max(0, Math.cos(a - to - wander(i, v))) ** (8 + 14 * v * v)));
  const spread = (a, v) => {
    const k = Math.min(FLARE.length - 2, Math.floor(v * (FLARE.length - 1)));
    const t = v * (FLARE.length - 1) - k;
    const [h, wide, out] = FLARE[k].map((q, j) => q + (FLARE[k + 1][j] - q) * t);
    return [h - 0.09 * lobe(a, v) * v ** 3, r * (wide + out * lobe(a, v) + 0.05 * Math.sin(a * 5 + seed) * (1 - wide / 1.6))];
  };
  const spot = (a, far, h) => {
    const [cx, , cz] = centre(ground + Math.max(0, h));
    const out = held(drop, cx, cz, a, far, Math.min(far, r));
    const [x, z] = [cx + Math.cos(a) * out, cz + Math.sin(a) * out];
    // Where even the bare stem stands past the edge, its foot goes down with the floor.
    return [x, ground + Math.max(h, deepest) + drop(x, z) * Math.min(1, Math.max(0, (0.09 - h) / 0.07)), z];
  };
  // Low down each column reaches its own distance, or the floor would meet the foot in long straight chords.
  const ragged = (u, v) => 1 + 0.22 * Math.max(0, v - 0.5) * (luck(seed, (Math.round(u * around) % around) + 210) - 0.5) * 2;
  const wood = skin((u, v) => { const [h, far] = spread(u * Math.PI * 2, v); return spot(u * Math.PI * 2, far * ragged(u, v), h); }, around, FLARE.length - 1, [0, 0, 0, DETAIL_ROLE.bark]);
  // The turn runs against the angle, as it does on the stem above.
  for (let i = 0; i < wood.length; i += 10) {
    const k = Math.floor(i / 60), corner = (i / 10) % 6;
    const column = (k % around) + [0, 0, 1, 1, 0, 1][corner];
    wood[i + 6] = -(column / around) * Math.PI * 2;
    wood[i + 7] = wood[i + 1] - ground - FOOT_TOP;
    wood[i + 8] = -r;
  }
  const grass = Array.from({ length: 36 }, (_, i) => {
    const tuft = Math.floor(i / 4);
    const a = (tuft / 9) * Math.PI * 2 + 0.5 * luck(seed, tuft + 130) + 0.12 * (i % 4);
    const [, near] = spread(a, 0.8);
    const [x, high_, z] = spot(a, near + 0.02 * luck(seed, i + 141), 0.025);
    // spot has already taken a share of the drop at this height; a tuft takes all of it.
    const y = high_ + drop(x, z) * (1 - (0.09 - 0.025) / 0.07);
    const [wide, high, lean_] = [0.006 + 0.004 * luck(seed, i + 152), 0.05 + 0.08 * luck(seed, i + 163), (luck(seed, i + 174) - 0.45) * 0.09];
    const [ax, az] = [-Math.sin(a) * wide, Math.cos(a) * wide];
    return tri([x - ax, y - 0.02, z - az], [x + Math.cos(a) * lean_, y + high, z + Math.sin(a) * lean_], [x + ax, y - 0.02, z + az], plain(BLADES[(seed + i) % BLADES.length]));
  }).flat();
  const [cx, , cz] = centre(ground);
  return [...wood, ...(soil ? soilHeap([cx, cz], r, seed, ground, BANKED, lie) : []), ...grass, ...litter([cx, cz], r * 3.2, 6, seed + 3, ground + 0.035, 0.6, lie && ((x, z) => drop(x, z)))];
};
// A stem near the eye: it splays into the soil, wanders off the straight, swells at its knots and thins, may fork, and throws
// out thin twigs, each with a leaf at its end.
export const stem = (path, seed, { sides = 5, fork = false, twigs = 0, kind = 0, color, ground = 0, rooted = true, soil = true, lie } = {}) => {
  const [[x, y, z, r], next] = path;
  const off = (k) => luck(seed, k) - 0.5;
  const bent = path.slice(1).flatMap((b, i) => {
    const a = path[i];
    const sway = 0.14 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mid = [0, 1, 2, 3].map((k) => (a[k] + b[k]) / 2);
    return [[mid[0] + sway * off(i * 3 + 62), mid[1], mid[2] + sway * off(i * 3 + 63), mid[3] * (0.9 + 0.3 * luck(seed, i + 70))], b];
  });
  const run = (next[1] - y) || 1;
  const above = (up) => [x + ((next[0] - x) * (up - y)) / run, up, z + ((next[2] - z) * (up - y)) / run];
  const trunk = y < 0 && r >= 0.04;
  // Near the eye a trunk begins above its foot, which is built apart.
  const flared = trunk && rooted;
  // Inside its foot the stem runs straight on down into the ground, and sways only above it: swaying lower it would let
  // the foot's top show beside it, and a bend below the join would fold it back.
  const join = ground + 0.4;
  // A raised floor has no face down its edge: from the low side one looks under it, and would see a stem that ran on
  // down to the terrain. By an edge, one wholly on the floor stops just under it.
  const covered = flared && lie && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => Math.abs(lie(x + Math.cos((k * Math.PI) / 4) * 0.15, z + Math.sin((k * Math.PI) / 4) * 0.15) - ground) < 0.05);
  const from = covered ? ground - 0.02 : y;
  const whole = flared ? [[...above(from), r], [...above(join), r], ...bent.filter((p, i) => p[1] > join + 0.15 || i === bent.length - 1)]
    : [[x, y, z, r * 2.3], [...above(0.02), r * 1.6], [...above(0.12), r * 1.05], ...bent];
  const out = wooden(pointed(whole), sides);
  if (flared) {
    // The bark is measured from the floor on the stem as on the foot, or its grain would jump where one takes over.
    for (let i = 7; i < out.length; i += 10) out[i] -= ground + FOOT_TOP - from;
    out.push(...foot(above, r, seed, ground, soil, lie, covered ? -0.02 : undefined));
  }
  if (fork) {
    const [px, py, pz, pr] = whole[flared ? 2 : 3];
    const turn = luck(seed, 64) * Math.PI * 2;
    const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
    out.push(...wooden(pointed([[px, py, pz, pr * 0.65], [px + cx * 0.11, py + 0.17, pz + cz * 0.11, pr * 0.42], [px + cx * 0.17, py + 0.42, pz + cz * 0.17, pr * 0.15]]), 4));
  }
  for (let t = 0; t < twigs; t++) {
    const along = 2 + (t + luck(seed, t + 80)) * ((whole.length - 3) / twigs);
    const k = Math.min(whole.length - 2, Math.floor(along));
    const [px, py, pz] = [0, 1, 2].map((a) => whole[k][a] + (whole[k + 1][a] - whole[k][a]) * (along - k));
    const turn = luck(seed, t + 84) * Math.PI * 2;
    const long = 0.07 + 0.09 * luck(seed, t + 88);
    const tip = [px + Math.cos(turn) * long, py + long * (0.2 + 0.7 * luck(seed, t + 92)), pz + Math.sin(turn) * long];
    out.push(...wooden([[px, py, pz, 0.0045], [...tip, 0.0015]], 3), ...card(tip, 0.07, kind, color ?? GREENS[(seed + t) % GREENS.length], seed * 7 + t));
  }
  return out;
};
// Dead leaves lying about the foot of a plant, each pointed, curled at one tip and of its own brown.
const FALLEN = [[0.42, 0.29, 0.13], [0.33, 0.21, 0.11], [0.55, 0.42, 0.16], [0.24, 0.17, 0.1]];
// The outline of a fallen leaf: from the stalk, how far along it and how far to each side, out to the point.
const BLADE = [[-0.95, 0], [-0.4, 0.48], [0.4, 0.38], [1, 0.02], [0, -0.46]];
// y and lift lay them on a floor other than the soil, flatter than under a plant.
// A blade takes five corners where a square took four: three leaves in four keep the streets at their weight.
export const litter = ([x, z], reach, many, seed, y = 0, lift = 1, drop = () => 0) => Array.from({ length: Math.floor(many * 0.76) }, (_, i) => {
  const n = seed * 131 + i;
  const [a, turn, far] = [luck(n, 65) * Math.PI * 2, luck(n, 66) * Math.PI * 2, reach * Math.sqrt(luck(n, 67))];
  const [long, high] = [0.04 + 0.045 * luck(n, 68), (0.012 + 0.014 * luck(n, 69)) * lift];
  const [cx, cz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
  const on = y + drop(cx, cz);
  const [u, v] = [Math.cos(turn) * long, Math.sin(turn) * long];
  const paint = plain(FALLEN[n % FALLEN.length]);
  // Curled: one side of it, and its point, lie higher than the midrib.
  const rim = BLADE.map(([along, side], k) => [cx + u * along - v * side, on + high * (side < 0 ? 1.1 : 0.7) + (k === 3 ? 0.025 * luck(n, 70) * lift : 0), cz + v * along + u * side]);
  return rim.slice(2).flatMap((p, k) => tri(rim[0], rim[k + 1], p, paint));
}).flat();

export const GREENS = [[0.2, 0.34, 0.11], [0.27, 0.42, 0.13], [0.16, 0.28, 0.1], [0.34, 0.45, 0.14], [0.22, 0.36, 0.16]];
// A mass of leaf cards about a place, with stems from the ground: a shrub, a hedge or the undergrowth, according to its size.
// How much larger than the small leaves a card of each drawing is cut, for the same cover.
const CUT_OF = [1, 1, 1, 1.15, 1.45, 1.3, 1.2];
export const shrub = ([x, z], { wide = 1.2, tall = 1.4, cards: many = 60, leaf: size = 0.34, color, flower, seed = 1, box = false, light = false, kinds = [0] }) => {
  // One plant, one kind of leaf: mixed by the card they would read as a single speckled species.
  const kind = kinds[Math.floor(luck(seed, 7) * kinds.length)];
  // From afar a fifth of the cards, each larger, covers about as much.
  const [cards, leaf] = light ? [Math.ceil(many / 5), size * 2] : [many, size];
  const shoots = Array.from({ length: box ? (light ? 1 : 2) : 5 }, (_, i) => {
    // Out to every side, some upright in the middle and some leaning well out.
    const turn = i * 2.4 + 6 * luck(seed, 8) + 1.1 * luck(seed, i + 20);
    const reach = wide * (box ? 0.4 * luck(seed, i + 30) : 0.15 + 0.45 * luck(seed, i + 30));
    const [dx, dz] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
    const high = tall * (box ? 0.65 + 0.25 * luck(seed, i + 40) : 0.5 + 0.48 * luck(seed, i + 40));
    return { dx, dz, path: [[x, -0.1, z, 0.022], [x + dx * 0.45, high * 0.62, z + dz * 0.45, 0.015], [x + dx, high, z + dz, 0.006]] };
  });
  // Where a shoot passes at a given height.
  const beside = ([foot, knee, tip], y) => {
    const [p, q] = y < knee[1] ? [foot, knee] : [knee, tip];
    const t = Math.max(0, Math.min(1, (y - p[1]) / (q[1] - p[1])));
    return [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t];
  };
  // One color or a list of them, a plant taking one. Anything else would make corners that are not numbers, on which the
  // sharing of corners never ends.
  const bloom = Array.isArray(flower?.[0]) ? flower[Math.floor(luck(seed, 8) * flower.length)] : flower;
  if (flower && !(Array.isArray(bloom) && bloom.length === 3 && bloom.every(Number.isFinite))) throw new Error(`shrub flower is not a color or a list of colors: ${JSON.stringify(flower)}`);
  return [
  ...shoots.flatMap(({ dx, dz, path }, i) => {
    // From afar one stands for them all, and the leaves still gather where each grows.
    if (light) return i ? [] : rod(path, 4, coat([0.3, 0.22, 0.14], 'timber'));
    // Each comes out of the soil a little apart from the others. Inside a clipped hedge they are barely seen.
    const [ox, oz] = [dx * 0.07, dz * 0.07];
    return stem(path.map(([a, b, c, r]) => [a + ox, b, c + oz, r]), seed * 53 + i, box ? { sides: 4 } : { fork: i % 2 === 0, twigs: 3, kind, color });
  }),
  ...(light ? [] : litter([x, z], wide * 0.45, box ? 4 : 9, seed)),
  ...Array.from({ length: cards }, (_, i) => {
    const n = seed * 977 + i;
    const [u, v, w] = [luck(n, 1) * 2 - 1, luck(n, 2), luck(n, 3) * 2 - 1];
    const round = box ? 1 : Math.sqrt(Math.max(0.2, 1 - (v * 1.7 - 0.85) ** 2));
    let at = [x + (u * wide * round) / 2, 0.08 + v * (tall - 0.1), z + (w * wide * round) / 2];
    // Leaves grow on their shoots: each hangs within a hand or two of one, anywhere from low on it to just past its tip.
    if (!box) {
      const { path } = shoots[i % shoots.length];
      const high = Math.min(tall, path[2][1] * (0.22 + 0.86 * v));
      const [sx, sz] = beside(path, high);
      at = [sx + u * wide * 0.17, high + 0.06 * w, sz + w * wide * 0.17];
    }
    const green = color ?? GREENS[Math.floor(luck(n, 4) * GREENS.length)];
    const bloomed = flower && v > 0.45 && luck(n, 5) < 0.28;
    return card(at, bloomed ? leaf * 0.55 : leaf * CUT_OF[kind] * (0.75 + 0.5 * luck(n, 6)), bloomed ? 1 : kind, bloomed ? bloom : shade(green, 0.75 + 0.55 * v), n);
  }).flat(),
  ];
};

// Tufts of grass: thin bent blades in clumps along a strip between two distances out from the front.
export const tufts = (F, o0, o1, per = 9, seed = 7, y = 0.09, tall = 1, tint = [1, 1, 1]) => Array.from({ length: Math.round(F.long * per) }, (_, i) => {
  const [s, out] = [luck(i, seed) * F.long, o0 + luck(i, seed + 1) * (o1 - o0)];
  return Array.from({ length: 6 }, (__, k) => {
    const n = i * 7 + k;
    const [a, high] = [luck(n, seed + 2) * Math.PI * 2, (0.05 + 0.13 * luck(i, seed + 3) * (0.5 + luck(n, seed + 4))) * tall];
    const [ds, dout] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
    const color = [0.27 + 0.2 * luck(n, seed + 5), 0.4 + 0.12 * luck(n, seed + 6), 0.13].map((c, j) => c * tint[j]);
    return tri(F.at(s + dout * 0.15, out - ds * 0.15, y), F.at(s - dout * 0.15, out + ds * 0.15, y), F.at(s + ds * 1.6, out + dout * 1.6, y + 0.01 + high), plain(color));
  }).flat();
}).flat();

// A fence of pickets with pointed tips between capped posts, none quite like the next.
const palings = ({ path: [a, b], high = 1.15, color = [0.95, 0.95, 0.91], pier = false, light = false }) => {
  const F = front(a, b);
  const paint = coat(color, 'timber');
  const posts = Math.max(1, Math.round(F.long / 2.0));
  const stone = coat(color, 'plaster');
  return [
    // A masonry pier where the fence starts: a plinth, the shaft and a cap that oversails it.
    ...(pier ? [...F.block(-0.42, -0.02, -0.22, 0.2, -0.2, 0.28, coat(shade(color, 0.8), 'concrete')), ...F.block(-0.39, -0.05, -0.19, 0.17, 0.28, high + 0.42, stone),
      ...F.block(-0.45, 0.01, -0.25, 0.23, high + 0.42, high + 0.5, stone), ...lathe(F.at(-0.22, -0.01, high + 0.5), [[0.17, 0], [0.12, 0.06], [0.06, 0.09], [0.1, 0.17], [0, 0.23]], 10, stone)] : []),
    ...[0.22, high - 0.3].flatMap((y) => F.block(0, F.long, -0.035, 0.0, y, y + 0.09, paint)),
    ...Array.from({ length: Math.floor(F.long / 0.15) }, (_, k) => {
      const [s, lean, h] = [k * 0.15 + 0.02 + 0.022 * (luck(k, 44) - 0.5), 0.045 * (luck(k, 41) - 0.5), high + 0.09 * (luck(k, 42) - 0.6)];
      // Some have lost their paint and gone gray.
      const own = coat(luck(k, 45) > 0.9 ? shade(color, 0.72) : shade(color, 0.86 + 0.18 * luck(k, 43)), 'timber');
      const outline = (out) => [[s, 0.05], [s + 0.085, 0.05], [s + 0.085 + lean, h - 0.07], [s + 0.0425 + lean, h], [s + lean, h - 0.07]].map(([x, y]) => F.at(x, out, y));
      // From afar only the face of each picket is drawn, and the posts go without their caps.
      if (light) return [[0, 1, 2], [0, 2, 4], [4, 2, 3]].flatMap((t) => tri(...t.map((i) => outline(0.022)[i]), own));
      const [p, q] = [outline(0.022), outline(0)];
      return [[0, 1, 2], [0, 2, 4], [4, 2, 3]].flatMap(([i, j, l]) => tri(p[i], p[j], p[l], own))
        .concat(p.flatMap((v, i) => quad(v, p[(i + 1) % 5], q[(i + 1) % 5], q[i], own)));
    }).flat(),
    ...Array.from({ length: posts + 1 }, (_, i) => {
      const s = (i * (F.long - 0.11)) / posts;
      return [...F.block(s, s + 0.11, -0.06, 0.05, -0.2, high + 0.07, paint), ...F.block(s - 0.02, s + 0.13, -0.08, 0.07, high + 0.07, high + 0.11, paint), ...(light ? [] : lathe(F.at(s + 0.055, -0.005, high + 0.11), [[0.05, 0], [0.035, 0.05], [0, 0.07]], 6, paint))];
    }).flat(),
  ];
};

// A front yard wall that sweeps in a quarter circle from the house to the fence, coped with a round molding and ending in a
// round pier.
const sweep = (F, s, yard, seed, tone, light) => {
  const reach = 1.5;
  const at = (k) => [s + reach * (1 - Math.cos((k * Math.PI) / 2)), yard * Math.sin((k * Math.PI) / 2), 2.55 - 1.25 * k ** 1.4];
  const many = light ? 5 : 15;
  const steps = Array.from({ length: many }, (_, i) => at(i / (many - 1)));
  const paint = coat(shade(tone, 0.97 + 0.04 * luck(seed, 51)), 'plaster');
  return [
    ...steps.slice(1).flatMap(([s1, o1, h1], i) => {
      const [s0, o0, h0] = steps[i];
      return [0, 0.17].flatMap((thick) => quad(F.at(s0 + thick, o0, -0.2), F.at(s1 + thick, o1, -0.2), F.at(s1 + thick, o1, h1), F.at(s0 + thick, o0, h0), paint));
    }),
    ...steps.slice(1).flatMap(([s1, o1, h1], i) => {
      const [s0, o0, h0] = steps[i];
      const own = coat(shade([0.93, 0.92, 0.86], 0.93 + 0.1 * luck(seed + i, 52)), 'concrete');
      const [a, b] = [0.012 * luck(i, 53), 0.012 * luck(i + 1, 53)];
      return [...quad(F.at(s0 - 0.04, o0, h0 + a), F.at(s1 - 0.04, o1, h1 + b), F.at(s1 + 0.21, o1, h1 + b), F.at(s0 + 0.21, o0, h0 + a), own),
        ...[-0.04, 0.21].flatMap((x) => quad(F.at(s0 + x, o0, h0 - 0.07), F.at(s1 + x, o1, h1 - 0.07), F.at(s1 + x, o1, h1 + b), F.at(s0 + x, o0, h0 + a), own))];
    }),
    ...lathe(F.at(s + reach + 0.085, yard, -0.2), [[0.14, 0], [0.14, 1.52], [0.19, 1.55], [0.19, 1.63], [0.12, 1.7], [0, 1.73]], 12, paint),
  ];
};

// The pieces a house may have or lack, and where they are when it has them.
const PARTS = {
  balcony: { floor: 2.9, out: 1.22, rail: 0.75 },
  roof: { color: [0.85, 0.8, 0.72], rise: 1.3 },
  lamp: { s: 1.56, low: 1.86 },
  pot: { s: 1.75, out: 0.3 },
};
// What a house of a row is like unless its row, or the house itself, says otherwise. Openings are measured along the front
// from the house's own corner; those of the end wall, from the front corner back. Wear runs from 0, freshly painted, upward.
export const STYLE = {
  tone: [0.97, 0.97, 0.93], frame: [0.93, 0.93, 0.9], door: [0.36, 0.22, 0.13], shutters: null, unit: false, pot: false, wear: 1,
  openings: [
    { s: 0.45, wide: 0.95, low: 0.12, high: 2.22, type: 'door' },
    { s: 2.35, wide: 1.6, low: 0.92, high: 2.12 },
    { s: 0.55, wide: 1.3, low: 3.0, high: 4.9, type: 'french' },
    { s: 3.05, wide: 1.0, low: 3.62, high: 4.7 },
  ],
  end: [{ s: 2.5, wide: 1.1, low: 0.95, high: 2.15, hood: true }, { s: 2.4, wide: 1.0, low: 3.55, high: 4.65 }, { s: 4.8, wide: 0.7, low: 3.8, high: 4.5 }],
  balcony: PARTS.balcony, roof: PARTS.roof, lamp: PARTS.lamp,
  planting: [[1.9, [0.72, 0.62, 0.1]], [3.1, [0.6, 0.16, 0.08]], [4.3, null]],
};
// The house that stands i-th in a row: the row's style over the common one, and the house's own over both.
const houseOf = ({ style = {}, houses = [] }, i) => {
  const own = houses.length ? houses[i % houses.length] : {};
  const spec = { ...STYLE, ...style, ...own };
  Object.keys(PARTS).forEach((key) => { if (spec[key]) spec[key] = { ...PARTS[key], ...style[key], ...own[key] }; });
  return spec;
};

// The end of a row is seen from up the street: it has its own windows, plinth and downpipe.
const gableEnd = (F, s, { deep, tall }, { end, frame, shutters, wear, tone, roof }, light) => {
  const [a, b] = [F.at(s, -deep, 0), F.at(s, -0.09, 0)];
  const G = front([a[0], a[2]], [b[0], b[2]]);
  const paint = coat(tone, 'plaster');
  const openings = end.map((o) => ({ ...o, s: G.long - o.s })).filter((o) => o.s > 0.2 && o.s + o.wide < G.long - 0.2);
  return [
    ...pierced(G, 0, G.long, 0, -0.4, tall, openings, paint),
    ...openings.flatMap((o) => [
      ...windowIn(G, o, 0, { frame, shutters: o.wide > 0.8 ? shutters : undefined, leaves: 0.36 }),
      // A little tiled hood on two struts.
      ...(o.hood ? [...(light ? tiles : barrels)(G, o.s - 0.2, o.s + o.wide + 0.2, [0.02, o.high + 0.53], [0.55, o.high + 0.23], roof.color, 17),
        ...[o.s - 0.15, o.s + o.wide + 0.1].flatMap((x) => G.bar([[x, 0, o.high - 0.05, 0.025], [x, 0.45, o.high + 0.23, 0.025]], 5, coat([0.5, 0.36, 0.24], 'timber')))] : []),
    ]),
    ...G.block(0, G.long, -0.01, 0.035, -0.4, 0.34, coat(shade(tone, 1 - 0.2 * wear), 'concrete')),
    ...G.bar([[0.25, 0.08, -0.1, 0.045], [0.25, 0.08, tall - 0.15, 0.045]], 8, coat(shade(tone, 0.82), 'concrete')),
    ...meter(G, G.long - 0.75, 0.005, 1.0),
  ];
};

// A tiled roof that falls to all four sides, with deep eaves: each slope laid course by course, every course shorter than the
// one under it, and a ridge of round tiles over the hips.
const hipped = (F, s0, s1, { color, rise }, { deep, tall, seed, light }) => {
  const [over, run, eave] = [0.9, deep / 2, tall - 0.15];
  const [total, courses] = [run + over, 6];
  const up = (k) => eave + ((tall + rise - eave) * k) / courses;
  const inward = (k) => -over + (total * k) / courses;
  const end = (s, from, to) => front(...[from, to].map((out) => { const [x, , z] = F.at(s, out, 0); return [x, z]; }));
  const slopes = [
    [F, s0, s1, 0, 1], [F, s0, s1, -deep, -1], [end(s0, -deep, 0), 0, deep, 0, 1], [end(s1, 0, -deep), 0, deep, 0, 1],
  ];
  const trim = coat([0.86, 0.83, 0.74], 'timber');
  return [
    ...slopes.flatMap(([G, a, b, wall, way], side) => Array.from({ length: courses }, (_, k) => {
      const half = inward(k + 0.5);
      return tiles(G, a + half, b - half, [wall - way * inward(k + 1), up(k + 1)], [wall - way * inward(k), up(k)], color, seed + side * 7 + k, light);
    }).flat()),
    ...capping(F, s0 + run, s1 - run, -run, tall + rise + 0.04, color, 0.11, light),
    ...[[s0, 1, 0, -1], [s1, -1, 0, -1], [s0, 1, -deep, 1], [s1, -1, -deep, 1]].flatMap(([s, to, wall, way]) => F.bar(
      [[s - to * over, wall - way * over, eave + 0.05, 0.08], [s + to * run, -run, tall + rise + 0.05, 0.08]], light ? 4 : 7, coat(shade(color, 0.9), 'tile'))),
    ...[[over - 0.05, over], [-deep - over, -deep - over + 0.05]].flatMap(([p, q]) => F.block(s0 - over, s1 + over, p, q, eave - 0.16, eave, trim)),
    ...[s0 - over, s1 + over - 0.05].flatMap((s) => F.block(s, s + 0.05, -deep - over, over, eave - 0.16, eave, trim)),
  ];
};

// The back wall of a house, walked so that "out" is away from it.
const rearOf = (F, s0, s1, deep) => front(...[s1, s0].map((s) => { const [x, , z] = F.at(s, -deep, 0); return [x, z]; }));

// What opens in a back wall, along from its own corner: the door and the kitchen window on one side, a high bathroom window
// on the other, and upstairs a bathroom and a bedroom. Each house has its own places, some of them mirrored.
export const backOpenings = (wide, tall, seed, dressed = false) => {
  const roll = (n) => luck(seed * 13 + n, 47);
  const flip = roll(1) < 0.5;
  const set = (s, size, low, high, kind) => ({ s: flip ? wide - s - size : s, wide: size, low, high, kind });
  // A dressed house may have its kitchen window before the door, and more room to set each thing in.
  const swapped = dressed && roll(11) < 0.45;
  const door = 0.3 + (dressed ? 0.9 : 0.35) * roll(2);
  const cook = 0.9 + (dressed ? 0.7 : 0.35) * roll(4);
  const pane = dressed ? 0.45 + 0.6 * roll(14) : 0.55;
  const bath = wide - 0.5 - pane - (dressed ? 1.3 : 0.4) * roll(6);
  const list = [
    set(swapped ? door + cook + 0.3 + 0.3 * roll(3) : door, 0.82, 0.05, 2.12, 'door'),
    set(swapped ? door : door + 1.15 + 0.25 * roll(3), cook, 1.3 + 0.15 * roll(5), 2.1, 'kitchen'),
    set(bath, pane, 1.65, 2.15, 'bath'),
    ...(dressed && roll(12) < 0.3 ? [set(bath - 0.8, 0.55, 1.65, 2.15, 'bath')] : []),
    ...(tall > 4.5 ? [
      set(0.5 + 0.7 * roll(7), 0.6, tall - 1.55, tall - 0.95, 'bath'),
      set(wide * 0.5 + 0.1 + 0.5 * roll(8), 1 + 0.2 * roll(9), tall - 2.05 + 0.2 * roll(10), tall - 0.95, 'room'),
    ] : []),
  ];
  const inside = list.filter((o) => o.s > 0.1 && o.s + o.wide < wide - 0.1 && o.high < tall - 0.2);
  // The side of the door the kitchen is not on, which is where a lean-to reaches from.
  const toward = flip !== swapped;
  if (!dressed) return { toward, list: inside };
  const apart = (o, p) => o.s > p.s + p.wide + 0.1 || p.s > o.s + o.wide + 0.1 || o.low > p.high || p.low > o.high;
  const kept = inside.filter((o, i) => inside.slice(0, i).every((p) => apart(o, p)));
  // A long wall is not left blank between those: a bedroom window in each wide stretch, and on some a second door.
  const spare = (under, over) => stretches(kept.filter((o) => o.low < over && o.high > under), wide)
    .flatMap(([p, q], n) => Array.from({ length: Math.floor((q - p) / 2.6) }, (_, i) => {
      const own = n * 17 + i + (under > 2.5 ? 200 : 0);
      const size = 0.9 + 0.3 * roll(20 + own);
      const at = p + ((i + 0.3 + 0.4 * roll(50 + own)) * (q - p)) / Math.floor((q - p) / 2.6) - size * 0.5 + 0.5;
      if (under < 2.5 && roll(80 + own) < 0.18) return { s: at, wide: 0.8, low: 0.05, high: 2.08, kind: 'door' };
      return { s: at, wide: size, low: under + 0.95, high: under + 2.1 - 0.15 * roll(90 + own), kind: 'room' };
    })).filter((o) => o.s > 0.1 && o.s + o.wide < wide - 0.1 && o.high < tall - 0.2);
  const more = [...spare(0, 2.4), ...(tall > 4.5 ? spare(tall - 2.95, tall) : [])];
  return { toward, list: [...kept, ...more.filter((o) => kept.every((p) => apart(o, p)))] };
};

// Hairline cracks in plaster, on the face at out and proud toward its side: short straight runs that turn at an angle, now
// and then forked, starting at a corner of an opening, at the foot or at the top, and thinning to nothing. Many walls have
// none.
export const cracks = (F, out, { from = 0, to = F.long, foot = 0, top, holes = [], tone }) => {
  const seed = standing(F, from, out);
  const many = [0, 0, 0, 0, 1, 1, 2][Math.floor(luck(seed, 131) * 7)];
  const proud = out + (out < 0 ? -0.003 : 0.003);
  const paint = coat(shade(tone, 0.5), 'concrete');
  const open = (s, y) => s > from + 0.02 && s < to - 0.02 && y >= foot && y <= top
    && !holes.some((h) => s > h.s + 0.004 && s < h.s + h.wide - 0.004 && y > h.low + 0.004 && y < h.high - 0.004);
  const run = (s, y, heading, steps, width, n) => {
    // One crack runs nearly straight and the next one kinks hard.
    const [wander, jogs] = [0.6 + 1.3 * luck(n, 146), 0.05 + 0.25 * luck(n, 147)];
    const made = [];
    for (let k = 0, [a, b] = [s, y]; k < steps; k++) {
      const kink = wander * (luck(n + k, 132) - 0.5) + (luck(n + k, 133) < jogs ? (luck(n + k, 134) < 0.5 ? -1.2 : 1.2) : 0);
      // Never so far off its course that it doubles back on itself.
      const turn = heading + Math.max(-1.1, Math.min(1.1, kink));
      const long = 0.03 + 0.06 * luck(n + k, 135);
      const [c, d] = [a + long * Math.cos(turn), b + long * Math.sin(turn)];
      if (!open(c, d)) break;
      const [w0, w1] = [width * (1 - k / steps), width * (1 - (k + 1) / steps)];
      const [x, z] = [-Math.sin(turn) / 2, Math.cos(turn) / 2];
      made.push(...quad(F.at(a + x * w0, proud, b + z * w0), F.at(a - x * w0, proud, b - z * w0), F.at(c - x * w1, proud, d - z * w1), F.at(c + x * w1, proud, d + z * w1), paint));
      [a, b] = [c, d];
      if (n % 1000 < 500 && k === Math.floor(steps / 2) && luck(n, 136) < 0.45) made.push(...run(a, b, heading + (luck(n, 137) < 0.5 ? -0.7 : 0.7), Math.ceil(steps / 3), w1 * 0.8, n + 500));
    }
    return made;
  };
  return Array.from({ length: many }, (_, i) => {
    const n = seed * 1000 + i * 41;
    const steps = 7 + Math.floor(luck(n, 138) * 8);
    if (holes.length && luck(n, 139) < 0.5) {
      const hole = holes[Math.floor(luck(n, 140) * holes.length)];
      const [right, up] = [luck(n, 141) < 0.5, hole.low <= foot + 0.2 || luck(n, 142) < 0.5];
      return run(hole.s + (right ? hole.wide + 0.01 : -0.01), up ? hole.high : hole.low - 0.08, Math.atan2(up ? 1 : -1, right ? 0.7 : -0.7) + 0.9 * (luck(n, 148) - 0.5), steps, 0.005, n);
    }
    const low = luck(n, 143) < 0.5;
    return run(from + (to - from) * (0.1 + 0.8 * luck(n, 144)), low ? foot : top, (low ? 1 : -1) * Math.PI / 2 + 0.8 * (luck(n, 145) - 0.5), steps, 0.005, n);
  }).flat();
};

// The stretches of a wall, from 0 to long, that none of the openings takes, with room to spare beside each.
const stretches = (openings, long) => [...openings].sort((p, q) => p.s - q.s)
  .reduce((list, o) => [...list.slice(0, -1), [list.at(-1)[0], o.s - 0.25], [o.s + o.wide + 0.25, long - 0.2]], [[0.2, long - 0.2]])
  .filter(([p, q]) => q > p);

// A laundry sink of cast cement against the wall: a hollow basin with a thick rounded rim, a ribbed washboard sloping into
// one half of it, on brick piers or a cement foot, its tap over the other half and the stains the water leaves. On a row
// drawn for weight it keeps its shape with fewer pieces.
export const washTub = (G, s, seed, spare = false) => {
  const cement = coat([0.67, 0.66, 0.61], 'concrete');
  const inside = coat([0.55, 0.55, 0.5], 'concrete');
  const stain = coat([0.37, 0.36, 0.29], 'concrete');
  const metal = coat([0.5, 0.51, 0.5], 'concrete');
  const [wide, near, far, under, top] = [0.56, 0.02, 0.46, 0.8, 1.05];
  const left = luck(seed, 110) < 0.5;
  const [board, hollow] = left ? [s + 0.04, s + wide / 2 + 0.02] : [s + wide / 2, s + 0.02];
  const span = wide / 2 - 0.04;
  const slope = (t) => [far - 0.04 - 0.3 * t, top - 0.02 - 0.17 * t];
  const tap = hollow + span / 2;
  const brick = !spare && luck(seed, 111) < 0.6;
  const piers = brick ? [s + 0.02, s + wide - 0.13].flatMap((x, k) => [
    ...G.block(x + 0.008, x + 0.102, near + 0.038, far - 0.068, -0.3, under, coat([0.62, 0.6, 0.55], 'concrete')),
    ...Array.from({ length: 9 }, (_, c) => G.block(x + 0.006 * luck(seed + k, 120 + c), x + 0.11, near + 0.03, far - 0.06, 0.14 + 0.074 * c, 0.202 + 0.074 * c,
      coat(shade([0.62, 0.3, 0.2], 0.8 + 0.35 * luck(seed * 3 + k, 130 + c)), 'concrete'))).flat(),
  ]) : [...G.block(s + 0.13, s + wide - 0.13, near, far - 0.1, -0.3, under, cement), ...(spare ? [] : G.block(s + 0.09, s + wide - 0.09, near, far - 0.06, -0.3, 0.27, inside))];
  const rim = (from, to) => G.bar([[...from, 0.027], [...to, 0.027]], spare ? 4 : 8, cement);
  const fan = (x, out, y, r, n) => Array.from({ length: 9 }, (_, k) => {
    const corner = (j) => { const a = ((j % 9) / 9) * Math.PI * 2; const reach = r * (0.55 + 0.75 * luck(seed + n, 140 + (j % 9))); return G.at(x + reach * Math.cos(a), out + reach * Math.sin(a), y); };
    return tri(G.at(x, out, y), corner(k), corner(k + 1), stain);
  }).flat();
  return [
    ...piers,
    ...G.block(s, s + wide, near, far, under, under + 0.05, cement),
    ...G.block(s, s + wide, near, near + 0.045, under + 0.05, top + 0.02, cement),
    ...G.block(s, s + wide, far - 0.045, far, under + 0.05, top, cement),
    ...[s, s + wide - 0.045].flatMap((x) => G.block(x, x + 0.045, near + 0.045, far - 0.045, under + 0.05, top, cement)),
    ...rim([s + 0.02, far - 0.022, top], [s + wide - 0.02, far - 0.022, top]),
    ...rim([s + 0.022, near + 0.02, top], [s + 0.022, far - 0.02, top]),
    ...rim([s + wide - 0.022, near + 0.02, top], [s + wide - 0.022, far - 0.02, top]),
    ...quad(...[[0, 0], [span, 0], [span, 1], [0, 1]].map(([x, t]) => G.at(board + x, ...slope(t))), inside),
    ...Array.from({ length: spare ? 4 : 7 }, (_, k) => {
      const [out, y] = slope((k + 0.5) / (spare ? 4 : 7));
      if (spare) return quad(...[[0.01, -0.012], [span - 0.01, -0.012], [span - 0.01, 0.012], [0.01, 0.012]].map(([x, d]) => G.at(board + x, out + d, y + 0.008 + d / 2)), cement);
      return G.bar([[board + 0.01, out, y + 0.006, 0.009], [board + span - 0.01, out, y + 0.006, 0.009]], 4, cement);
    }).flat(),
    // Where the water falls and dries, on the floor of the basin and down the wall of it.
    ...(spare ? [] : fan(tap, 0.23, under + 0.052, 0.08, 1)),
    ...quad(G.at(tap - 0.022, near + 0.047, top - 0.02), G.at(tap + 0.018, near + 0.047, top - 0.02), G.at(tap + 0.035, near + 0.047, under + 0.06), G.at(tap - 0.03, near + 0.047, under + 0.06), stain),
    ...G.bar([[tap, 0, 1.3, 0.016], [tap, 0.15, 1.3, 0.016], [tap, 0.17, 1.24, 0.013]], 6, metal),
    ...(spare ? [] : [...G.block(tap - 0.035, tap + 0.035, 0.11, 0.125, 1.325, 1.34, metal),
      ...G.bar([[tap, 0.24, under, 0.028], [tap, 0.24, 0.48, 0.028], [tap, 0.17, 0.4, 0.028], [tap, 0, 0.4, 0.028]], 6, coat([0.36, 0.37, 0.37], 'concrete'))]),
  ];
};

// The newer mortar some back walls were mended with: where it would cross an opening it goes to the next clear stretch,
// and a wall with none has no patch.
export const mortarPatch = (long, list, seed) => {
  if (luck(seed, 64) >= 0.45) return null;
  const [wide, low, high] = [0.7 + 0.5 * luck(seed, 65), 0.55, 1.05 + 0.3 * luck(seed, 66)];
  const near = list.filter((o) => o.low < high && o.high > low);
  const s = [long * 0.42, ...stretches(near, long).map(([p]) => p)]
    .find((at) => at + wide < long - 0.1 && near.every((o) => at > o.s + o.wide + 0.05 || at + wide < o.s - 0.05));
  return s === undefined ? null : { s, wide, low, high };
};

// What is fixed to a back wall between its openings, a different thing from house to house: a tap over its drain, a meter
// box, a pipe down from a bathroom, a laundry sink.
const fixtures = (G, list, seed, tall, taken) => {
  const metal = coat([0.5, 0.51, 0.5], 'concrete');
  const stone = coat([0.66, 0.65, 0.6], 'concrete');
  const free = stretches([...list.filter((o) => o.low < 2.4), ...taken], G.long).flatMap(([p, q]) =>
    Array.from({ length: Math.ceil((q - p) / 2.2) }, (_, i) => [p + ((q - p) * i) / Math.ceil((q - p) / 2.2), p + ((q - p) * (i + 1)) / Math.ceil((q - p) / 2.2)]))
    .filter(([p, q]) => q - p > 0.7);
  return free.flatMap(([p, q], i) => {
    const s = p + 0.15 + (q - p - 0.7) * luck(seed * 11 + i, 70);
    const kind = (seed + i + Math.floor(luck(seed, 71) * 4)) % 4;
    if (kind === 0) {
      // A tap on its pipe, and the drain under it.
      return [...G.bar([[s, 0.03, -0.2, 0.014], [s, 0.03, 0.62, 0.014], [s, 0.12, 0.66, 0.014], [s, 0.13, 0.59, 0.012]], 4, metal),
        ...G.block(s - 0.16, s + 0.16, 0.03, 0.34, -0.3, 0.03, stone)];
    }
    if (kind === 1) return meter(G, s, 0.01, 1.05 + 0.3 * luck(seed + i, 72));
    if (kind === 2) {
      // A waste pipe from high on the wall to the ground, held by two collars.
      const top = Math.min(tall - 0.6, 1.7 + 1.6 * luck(seed + i, 73));
      // Out of the wall by an elbow, through a ring of mortar.
      return [...G.bar([[s, -0.03, top + 0.14, 0.038], [s, 0.035, top + 0.13, 0.038], [s, 0.074, top + 0.09, 0.038], [s, 0.08, top, 0.038], [s, 0.08, 0.12, 0.038], [s, 0.2, 0.02, 0.038]], 6, metal),
        ...G.block(s - 0.075, s + 0.075, 0, 0.012, top + 0.07, top + 0.21, stone),
        ...[0.45, top - 0.3].flatMap((y) => G.block(s - 0.06, s + 0.06, 0, 0.13, y, y + 0.035, metal))];
    }
    return washTub(G, s, seed * 5 + i);
  });
};

// A roof of corrugated sheets on two posts over the laundry by the back door, or a short one of tiles.
const leanTo = (G, s0, s1, seed, light, dressed) => {
  const reach = 1.15 + 0.35 * luck(seed, 51);
  const [high, low] = [2.55, 2.22];
  const timber_ = coat([0.42, 0.31, 0.21], 'timber');
  const posts = [s0 + 0.08, s1 - 0.08].flatMap((s) => G.bar([[s, reach - 0.08, -0.05, 0.04], [s, reach - 0.08, low - 0.02, 0.04]], light ? 4 : 6, timber_));
  const beam = G.block(s0, s1, reach - 0.13, reach - 0.04, low - 0.1, low, timber_);
  if (luck(seed, 52) < 0.4) return [...posts, ...beam, ...(light ? tiles : barrels)(G, s0 - 0.1, s1 + 0.1, [0.02, high], [reach + 0.1, low], [0.66, 0.36, 0.24], seed, light)];
  const color = [[0.56, 0.58, 0.58], [0.68, 0.69, 0.68], [0.5, 0.38, 0.32]][Math.floor(luck(seed, 53) * 3)];
  // A dressed row is seen from its yard even when drawn for weight: its sheet keeps the waves.
  const n = light && !dressed ? 4 : Math.round((s1 - s0 + 0.2) / 0.09);
  const at = (i) => [s0 - 0.1 + (i * (s1 - s0 + 0.2)) / n, i % 2 ? 0.035 : 0];
  return [...posts, ...beam, ...Array.from({ length: n }, (_, i) => {
    const [[p, up], [q, next]] = [at(i), at(i + 1)];
    return quad(G.at(p, 0.02, high + up), G.at(q, 0.02, high + next), G.at(q, reach + 0.1, low + next), G.at(p, reach + 0.1, low + up), coat(shade(color, 0.92 + 0.14 * luck(seed + i, 54)), 'concrete'));
  }).flat()];
};

// A kitchen gas cylinder (13 kg): a foot ring, a body with round shoulders, an open guard about the valve, and on the one in
// use the regulator with its hose into the wall. The paint is chipped to rust, most near the ground, and dust lies on top.
const RUST = [0.36, 0.22, 0.14];
const DUST = [0.62, 0.55, 0.44];
export const gasBottle = (G, s, seed, hose, floor = 0) => {
  const out = 0.24;
  const paint = shade(luck(seed, 69) < 0.6 ? [0.3, 0.42, 0.58] : [0.55, 0.57, 0.58], 0.9 + 0.2 * luck(seed, 70));
  const [x, , z] = G.at(s, out, 0);
  // Turned on the upright: u goes round, against the angle so that the faces look outward, and v up the profile.
  const turned_ = (profile, color, sides, from = 0, round = 1) => skin((u, v) => {
    const k = v * (profile.length - 1);
    const i = Math.min(profile.length - 2, Math.floor(k));
    const [r, y] = [0, 1].map((n) => profile[i][n] + (profile[i + 1][n] - profile[i][n]) * (k - i));
    const a = -(from + u * round) * Math.PI * 2;
    return [x + r * Math.cos(a), floor + y, z + r * Math.sin(a)];
  }, sides, profile.length - 1, coat(color, 'concrete'));
  const body = turned_([[0.001, 0.05], [0.1, 0.045], [0.16, 0.065], [0.18, 0.11], [0.181, 0.2], [0.181, 0.235], [0.181, 0.33], [0.172, 0.385], [0.14, 0.425], [0.08, 0.45], [0.001, 0.455]], paint, 16);
  const foot = turned_([[0.14, 0], [0.146, 0.012], [0.138, 0.07]], shade(paint, 0.85), 16);
  // Both faces of the guard, which is open toward the street.
  const turn = 0.2 + 0.6 * luck(seed, 71);
  const guard = [[[0.115, 0.435], [0.12, 0.525], [0.112, 0.535]], [[0.104, 0.535], [0.106, 0.525], [0.102, 0.445]]].flatMap((ring) => turned_(ring, shade(paint, 0.92), 12, turn, 0.74));
  const weathered_ = [...body, ...foot, ...guard];
  for (let i = 0; i < weathered_.length; i += 10) {
    const [px, up, pz, , ny] = weathered_.slice(i, i + 5);
    const y = up - floor;
    // By place, so that the faces that share a corner agree.
    const spot = luck(Math.round(px * 90) + seed * 7, Math.round(y * 90) * 31 + Math.round(pz * 90));
    const chipped = spot < (y < 0.09 ? 0.45 : 0.07);
    const dusty = Math.max(0, ny) * (y > 0.3 ? 0.55 : 0) + (y < 0.03 ? 0.5 : 0);
    for (let k = 0; k < 3; k++) {
      const c = chipped ? RUST[k] : weathered_[i + 6 + k];
      weathered_[i + 6 + k] = c + (DUST[k] - c) * dusty;
    }
  }
  const brass = coat([0.55, 0.47, 0.26], 'concrete');
  const valve = [
    ...G.bar([[s, out, floor + 0.45, 0.022], [s, out, floor + 0.5, 0.022]], 6, brass),
    ...(hose
      ? [...G.bar([[s, out, floor + 0.495, 0.048], [s, out, floor + 0.54, 0.048]], 8, coat([0.6, 0.61, 0.62], 'concrete')),
        ...G.bar([[s + 0.04, out, floor + 0.52, 0.009], [s + 0.13, out - 0.03, floor + 0.55, 0.009], [s + 0.17, out - 0.12, floor + 0.66, 0.009], [s + 0.17, out - 0.2, floor + 0.74, 0.009], [s + 0.17, -0.02, floor + 0.76, 0.009]], 5, coat([0.78, 0.68, 0.3], 'concrete')),
        ...G.bar([[s + 0.17, 0, floor + 0.76, 0.022], [s + 0.17, 0.02, floor + 0.76, 0.022]], 8, brass)]
      // The one in reserve still has its seal.
      : G.bar([[s, out, floor + 0.495, 0.028], [s, out, floor + 0.515, 0.028]], 6, coat([0.82, 0.8, 0.74], 'concrete'))),
  ];
  return [...weathered_, ...valve];
};

// The laundry under it: the basin on its two legs, a line with washing and the gas bottles.
const laundry = (G, s0, s1, seed, light, dressed, floor) => {
  const stone = coat([0.7, 0.69, 0.64], 'concrete');
  const basin = [...G.block(s0 + 0.15, s0 + 0.75, 0.02, 0.5, 0.62, 0.68, stone), ...G.block(s0 + 0.15, s0 + 0.75, 0.45, 0.5, 0.68, 0.9, stone),
    ...[s0 + 0.15, s0 + 0.7].flatMap((s) => [...G.block(s, s + 0.05, 0.02, 0.5, 0.68, 0.9, stone), ...G.block(s, s + 0.05, 0.3, 0.45, 0, 0.62, stone)])];
  if (light) return dressed ? washTub(G, s0 + 0.15, seed, true) : basin;
  const sink = dressed ? washTub(G, s0 + 0.15, seed) : basin;
  const washing = [[0.85, 0.3, 0.26], [0.9, 0.89, 0.84], [0.24, 0.36, 0.55], [0.82, 0.68, 0.3]];
  const line = G.bar([[s0 + 0.1, 1.05, 1.78, 0.006], [s1 - 0.1, 1.05, 1.76, 0.006]], 3, plain([0.2, 0.2, 0.2]));
  const cloths = Array.from({ length: 4 }, (_, i) => {
    const p = s0 + 0.3 + i * 0.44;
    if (luck(seed + i, 55) < 0.25 || p > s1 - 0.45) return [];
    const long = 0.35 + 0.45 * luck(seed + i, 56);
    // Hung in folds, each turned to the light its own way, with a hem that does not hang level.
    const fold = (k) => [p + 0.068 * k, k % 2 ? 1.085 : 1.035, 1.8 - long - 0.05 * luck(seed * 5 + i, k)];
    return Array.from({ length: 5 }, (_, k) => {
      const [[a, out, low], [b, next, hem]] = [fold(k), fold(k + 1)];
      return quad(G.at(a, 1.05, 1.77), G.at(b, 1.05, 1.77), G.at(b, next, hem), G.at(a, out, low), coat(shade(washing[(seed + i) % washing.length], k % 2 ? 0.82 : 1), 'plaster'));
    }).flat();
  }).flat();
  const bottles = luck(seed, 57) < 0.5 ? [] : [s1 - 0.75, s1 - 0.36].flatMap((at, i) => gasBottle(G, at, seed + i * 13, i === 0, floor));
  return [...sink, ...line, ...cloths, ...bottles];
};

// From afar a window or a door is what is seen through its hole.
const filled = (F, o, color = [0.16, 0.22, 0.26], role = 'glass') => F.face(o.s, o.s + o.wide, -0.12, o.low, o.high, coat(color, role));

// A window fixed on the face of a side wall, proud of it.
const stuck = (F, s, wide, low, high) => [
  ...F.face(s, s + wide, 0.008, low, high, coat([0.16, 0.22, 0.26], 'glass')),
  ...[s - 0.05, s + wide / 2 - 0.02, s + wide].flatMap((x) => F.block(x, x + 0.05, 0, 0.045, low, high, coat([0.6, 0.61, 0.6], 'concrete'))),
  ...[low - 0.04, high].flatMap((y) => F.block(s - 0.05, s + wide + 0.05, 0, 0.05, y, y + 0.05, coat([0.6, 0.61, 0.6], 'concrete'))),
  ...F.block(s - 0.08, s + wide + 0.08, 0, 0.11, low - 0.11, low - 0.04, coat([0.8, 0.78, 0.72], 'concrete')),
];

// The wall that parts one back yard from the next.
// parting is how far the lot goes back, where a street leaves it less than the usual.
const dividing = (F, s, deep, tone, seed, parting = Infinity, coped = false) => {
  const long = Math.min(parting, 2.6 + 1.1 * luck(seed, 58));
  const high = 1.65 + 0.35 * luck(seed, 59);
  const paint = coat(shade(tone, 0.86), 'plaster');
  const wall = F.block(s - 0.07, s + 0.07, -deep - long, -deep, -0.3, high, paint);
  const skirt = F.block(s - 0.08, s + 0.08, -deep - long - 0.01, -deep, -0.3, 0.16 + 0.1 * luck(seed, 60), coat(shade(tone, 0.6), 'concrete'));
  if (long <= 0) return [];
  if (!coped) return [...wall, ...F.block(s - 0.1, s + 0.1, -deep - long - 0.03, -deep, high, high + 0.06, coat([0.62, 0.6, 0.54], 'concrete')), ...skirt];
  // Cast slabs laid one after the other, an open joint between two and none quite level, and the plaster under them
  // blackened in the runs the rain draws from their edges.
  const slabs = Math.ceil((long + 0.03) / 0.55);
  return [...blackened(wall, () => high), ...skirt, ...times(slabs, (i) => {
    const [from, to] = [i, i + 1].map((k) => -deep - long - 0.03 + (k * (long + 0.03)) / slabs);
    const lift = 0.018 * luck(seed + i, 62);
    return F.block(s - 0.11, s + 0.11, from + 0.007, to - 0.007, high + lift * 0.3, high + 0.045 + lift, coat(shade([0.6, 0.55, 0.45], 0.72 + 0.42 * luck(seed + i, 63)), 'concrete'));
  })];
};

// The back wall with its door and windows set into it.
const rearWall = (F, s0, s1, { tone, door, dressed }, { deep, tall, mark, light, afar }) => {
  const G = rearOf(F, s0, s1, deep);
  const { list } = backOpenings(G.long, tall, mark, dressed);
  const own = shade(tone, 0.9 + 0.08 * luck(mark, 67));
  return [
    ...pierced(G, 0, G.long, 0, -0.4, tall, list, coat(own, 'plaster')),
    ...(light ? [] : cracks(G, 0, { top: tall, holes: list, tone: own })),
    ...list.flatMap((o) => (afar ? filled(G, o, ...(o.kind === 'door' ? [door, 'timber'] : [])) : o.kind === 'door' ? [...doorIn(G, o, 0, { color: door }), ...(dressed ? G.block(o.s - 0.1, o.s + o.wide + 0.1, -0.02, 0.32, -0.3, 0.23 + 0.04 * luck(mark, 74), coat([0.6, 0.58, 0.53], 'concrete')) : [])]
      : [...windowIn(G, o, 0, { frame: o.kind === 'room' ? [0.36, 0.24, 0.15] : [0.62, 0.63, 0.62], leaves: 0.36 }),
        // Bars over the kitchen window.
        ...(o.kind === 'kitchen' && luck(mark, 68) < 0.6 ? Array.from({ length: 5 }, (_, i) => G.bar([[o.s + ((i + 0.5) * o.wide) / 5, 0.03, o.low, 0.008], [o.s + ((i + 0.5) * o.wide) / 5, 0.03, o.high, 0.008]], 4, plain([0.2, 0.2, 0.19]))).flat() : [])])),
  ];
};

// The height at the wall of a soffit that stays under a slope reaching past it, down to an eave.
const underSlope = (eave, rise, deep, reach) => eave + ((rise + 0.1) * reach) / (deep / 2 + reach) - 0.06;

// One house of a row, between s0 and s1 of the front, its wall at out 0 and the street toward positive out. part says which
// of its pieces to make, since all of them together are more corners than one mesh can tell apart.
const HOUSE = {
  walls: (F, s0, s1, house, size) => {
    const { tone, frame, door, shutters, wear } = house;
    const { deep, tall, seed, light, afar } = size;
    const paint = coat(tone, 'plaster');
    const openings = house.openings.map((o) => ({ ...o, s: s0 + o.s })).filter((o) => o.s + o.wide < s1 - 0.2 && o.high < tall);
    const plinth = coat(shade(tone, 1 - 0.2 * wear), 'concrete');
    const doors = openings.filter((o) => o.type === 'door');
    // The plinth stops at each door.
    const spans = doors.sort((p, q) => p.s - q.s).reduce((list, d) => [...list.slice(0, -1), [list.at(-1)[0], d.s], [d.s + d.wide, s1]], [[s0, s1]]);
    return [
      ...pierced(F, s0, s1, 0, -0.4, tall, openings, paint),
      ...(light ? [] : cracks(F, 0, { from: s0, to: s1, foot: 0.34, top: tall, holes: openings, tone })),
      ...openings.flatMap((o) => (afar ? filled(F, o, ...(o.type === 'door' ? [door, 'timber'] : [])) : o.type === 'door' ? doorIn(F, o, 0, { color: door })
        : windowIn(F, o, 0, { frame: o.type === 'french' ? [0.36, 0.24, 0.15] : frame, shutters: o.type === 'french' ? undefined : shutters, leaves: 0.36 }))),
      ...spans.filter(([p, q]) => q - p > 0.05).flatMap(([p, q]) => F.block(p, q, -0.01, 0.035, -0.4, 0.34, plinth)),
      // The sides, rounded at the front corners, and the back.
      ...(seed === 1 && house.end.length ? gableEnd(F, s0, size, house, light) : quad(F.at(s0, -0.09, -0.4), F.at(s0, -deep, -0.4), F.at(s0, -deep, tall), F.at(s0, -0.09, tall), paint)),
      ...quad(F.at(s1, -0.09, -0.4), F.at(s1, -deep, -0.4), F.at(s1, -deep, tall), F.at(s1, -0.09, tall), paint),
      // From afar each rounded corner is one flat cut.
      ...[[s0, 0.09], [s1, -0.09]].flatMap(([s, in_]) => (afar ? quad(F.at(s, -0.09, -0.4), F.at(s + in_, 0, -0.4), F.at(s + in_, 0, tall), F.at(s, -0.09, tall), paint)
        : lathe(F.at(s + in_, -0.09, -0.4), [[0.092, 0], [0.092, tall + 0.4]], 12, paint))),
      ...(house.back ? rearWall(F, s0, s1, house, size) : F.face(s0, s1, -deep, -0.4, tall, paint)),
    ];
  },
  // What a house seen from behind has besides its openings. No photo shows any back.
  back: (F, s0, s1, house, { deep, tall, seed, mark, last, light, afar }) => {
    if (!house.back) return [];
    const { tone, roof } = house;
    const G = rearOf(F, s0, s1, deep);
    const { toward, list } = backOpenings(G.long, tall, mark, house.dressed);
    const door = list.find((o) => o.kind === 'door');
    const eave = tall - (roof.hip ? 0.15 : 0.1);
    const reach = roof.hip ? 0.9 : 0.45;
    const wood = [0.6, 0.53, 0.43];
    const board = coat(wood, 'timber');
    const pipe = coat([0.55, 0.57, 0.57], 'concrete');
    const [a, b] = door ? (toward ? [door.s - 1.75, door.s + door.wide + 0.15] : [door.s - 0.15, door.s + door.wide + 1.75]) : [0, 0];
    const covered = door && !house.parting && b - a > 1.5 && a > 0 && b < G.long && luck(mark, 61) < 0.8;
    const drop = toward ? 0.14 : G.long - 0.14;
    const courses = (side) => [0.18, 0.4, 0.62, 0.84].flatMap((t) => {
      const [out, up] = [-deep / 2 + side * t * (deep / 2 + (side > 0 ? 0.55 : 0.45)) , tall + roof.rise - t * (roof.rise + 0.1)];
      return quad(F.at(s0 - 0.3, out, up + 0.075), F.at(s1 + 0.3, out, up + 0.075), F.at(s1 + 0.3, out + side * 0.09, up + 0.05), F.at(s0 - 0.3, out + side * 0.09, up + 0.05), coat(shade(roof.color, 0.68), 'tile'));
    });
    const ends = last ? front(...[0, -deep].map((out) => { const [x, , z] = F.at(s1, out, 0); return [x, z]; })) : null;
    return [
      // The eave: its soffit, the board along the edge, the rafter ends, the gutter and the pipe down from it.
      ...(roof.hip ? [] : [...quad(F.at(s0 - 0.3, -deep - reach, eave - 0.03), F.at(s1 + 0.3, -deep - reach, eave - 0.03), F.at(s1 + 0.3, -deep, underSlope(eave, roof.rise, deep, reach)), F.at(s0 - 0.3, -deep, underSlope(eave, roof.rise, deep, reach)), coat(shade(wood, 0.8), 'timber')),
        ...F.block(s0 - 0.3, s1 + 0.3, -deep - reach - 0.05, -deep - reach, eave - 0.13, eave, board),
        ...Array.from({ length: light ? 0 : Math.floor((s1 - s0) / 0.6) + 1 }, (_, i) => F.block(s0 + i * 0.6, s0 + i * 0.6 + 0.07, -deep - reach, -deep, eave - 0.1, eave - 0.03, board)).flat(),
        // From afar the slopes are flat sheets, so their courses are lined on them.
        ...(light ? [...courses(1), ...courses(-1)] : [])]),
      ...F.bar([[s0 - 0.3, -deep - reach - 0.09, eave - 0.07, 0.055], [s1 + 0.3, -deep - reach - 0.09, eave - 0.11, 0.055]], light ? 4 : 7, pipe),
      ...G.bar([[drop, reach + 0.09, eave - 0.12, 0.045], [drop, 0.09, eave - 0.55, 0.045], [drop, 0.09, 0.2, 0.045], [drop, house.parting === 0 ? 0.09 : 0.28, 0.06, 0.045]], light ? 4 : 7, pipe),
      ...(covered ? leanTo(G, a, b, mark, light, house.dressed && !afar) : []),
      ...(covered && !afar ? laundry(G, toward ? a : door.s + door.wide, toward ? door.s : b, mark, light, house.dressed, house.turf ? 0.2 : 0) : []),
      // A dressed wall has things fixed to it.
      ...(!house.dressed || light ? [] : fixtures(G, list, mark, tall, covered ? [{ s: a, wide: b - a }] : [])),
      // On some walls a patch of newer mortar.
      ...[!afar && mortarPatch(G.long, list, mark)].flatMap((o) => (o ? G.face(o.s, o.s + o.wide, 0.005, o.low, o.high, coat(shade(tone, 0.84), 'concrete')) : [])),
      ...dividing(F, s0 - 0.45, deep, tone, seed, house.parting, house.coped && !afar),
      ...(ends ? [...dividing(F, s1 + 0.45, deep, tone, seed + 1, house.parting, house.coped && !afar), ...(afar ? [] : stuck(ends, deep * 0.55, 0.6, 1.65, 2.2)), ...(tall > 4.5 && !afar ? stuck(ends, deep * 0.3, 0.8, tall - 1.8, tall - 0.95) : []),
        ...ends.bar([[deep - 0.2, 0.08, -0.1, 0.045], [deep - 0.2, 0.08, tall - 0.2, 0.045]], light ? 4 : 7, pipe),
        ...(!house.dressed || light ? [] : meter(ends, 1 + (deep - 2.5) * luck(mark, 75), 0.012, 0.95 + 0.3 * luck(mark, 76)))] : []),
    ];
  },
  balcony: (F, s0, s1, { tone, balcony }, { light }) => {
    if (!balcony) return [];
    const { floor: b, out, rail } = balcony;
    const paint = coat(tone, 'plaster');
    const stone = coat([0.9, 0.89, 0.85], 'concrete');
    const many = Math.max(2, Math.floor((s1 - s0 - 0.4) / 0.24));
    const [reach, under] = [out * 0.57, b - 0.24];
    const turned_ = BALUSTER.map(([r, y]) => [r, (y * rail) / 0.75]);
    return [
      ...F.block(s0, s1, 0, out, under, b - 0.08, paint),
      ...F.block(s0 - 0.03, s1 + 0.03, 0, out + 0.06, b - 0.08, b, stone),
      // Brackets under the slab, each a single slanted cheek.
      ...[s0 + 0.14, s1 - 0.26].flatMap((s) => [s, s + 0.12].flatMap((x) => tri(F.at(x, 0, under), F.at(x, reach, under), F.at(x, 0, under - 0.38), paint))
        .concat(quad(F.at(s, reach, under), F.at(s + 0.12, reach, under), F.at(s + 0.12, 0, under - 0.38), F.at(s, 0, under - 0.38), paint))),
      ...Array.from({ length: many }, (_, i) => {
        const [s, paint_] = [s0 + 0.3 + (i * (s1 - s0 - 0.6)) / (many - 1), coat(shade([0.98, 0.98, 0.94], 0.95 + 0.07 * luck(i, 61)), 'plaster')];
        return light ? F.face(s - 0.05, s + 0.05, out - 0.08, b, b + rail, paint_) : lathe(F.at(s, out - 0.1, b), turned_, 8, paint_);
      }).flat(),
      ...F.block(s0, s1, out - 0.2, out, b + rail, b + rail + 0.06, stone),
      ...F.block(s0 - 0.02, s1 + 0.02, out - 0.22, out + 0.03, b + rail + 0.06, b + rail + 0.13, stone),
      ...[s0, s1 - 0.16].flatMap((s) => [...F.block(s, s + 0.16, out - 0.19, out - 0.01, b, b + rail + 0.03, paint), ...F.block(s + 0.025, s + 0.135, out - 0.16, out - 0.04, b + rail + 0.13, b + 2.12, paint)]),
    ];
  },
  roof: (F, s0, s1, { roof, balcony, tone }, { deep, tall, seed, light }) => {
    if (roof.hip) return hipped(F, s0, s1, roof, { deep, tall, seed, light });
    const { color, rise } = roof;
    const [mid, ridge, eave] = [-deep / 2, tall + rise, tall - 0.1];
    const board = coat([0.92, 0.91, 0.86], 'timber');
    return [
      ...tiles(F, s0 - 0.3, s1 + 0.3, [mid, ridge], [0.55, eave], color, seed, light),
      ...tiles(F, s0 - 0.3, s1 + 0.3, [mid, ridge], [-deep - 0.45, eave], color, seed + 9, light),
      ...capping(F, s0 - 0.32, s1 + 0.32, mid, ridge + 0.04, color, 0.11, light),
      // The soffit under the eave, the board along its edge, the rafter ends and the gable walls.
      ...quad(F.at(s0 - 0.3, 0.55, eave - 0.03), F.at(s1 + 0.3, 0.55, eave - 0.03), F.at(s1 + 0.3, 0, underSlope(eave, rise, deep, 0.55)), F.at(s0 - 0.3, 0, underSlope(eave, rise, deep, 0.55)), coat([0.78, 0.76, 0.7], 'timber')),
      ...F.block(s0 - 0.3, s1 + 0.3, 0.52, 0.57, eave - 0.14, eave - 0.01, board),
      ...Array.from({ length: light ? 0 : Math.floor((s1 - s0) / 0.55) + 1 }, (_, i) => F.block(s0 + i * 0.55, s0 + i * 0.55 + 0.08, 0, 0.52, eave - 0.11, eave - 0.03, board)).flat(),
      ...[s0, s1].flatMap((s) => tri(F.at(s, 0, tall), F.at(s, -deep, tall), F.at(s, mid, ridge - 0.08), coat(tone, 'plaster'))),
      // The small roof over the balcony.
      ...(balcony ? [...(light ? tiles : barrels)(F, s0 - 0.08, s1 + 0.08, [0.02, balcony.floor + 2.52], [balcony.out + 0.16, balcony.floor + 2.08], color, seed + 3, light),
        ...F.block(s0 - 0.06, s1 + 0.06, balcony.out + 0.06, balcony.out + 0.14, balcony.floor + 2.0, balcony.floor + 2.1, board)] : []),
    ];
  },
  fittings: (F, s0, s1, { unit, pot, lamp, tone }, { tall, seed, light, afar }) => {
    const pipe = coat(shade(tone, 0.82), 'concrete');
    const top = tall - 0.45;
    // From afar only the box of the air conditioner is more than a speck.
    if (afar) return unit ? F.block(s1 - 1.1, s1 - 0.32, 0.01, 0.29, 2.0 + (seed % 2) * 0.12, 2.54 + (seed % 2) * 0.12, coat([0.8, 0.8, 0.78], 'concrete')) : [];
    return [
      ...(!unit ? meter(F, s1 - 0.62, 0.005, 0.85)
        : light ? F.block(s1 - 1.1, s1 - 0.32, 0.01, 0.29, 2.0 + (seed % 2) * 0.12, 2.54 + (seed % 2) * 0.12, coat([0.8, 0.8, 0.78], 'concrete'))
          : conditioner(F, s1 - 1.1, 0.01, 2.0 + (seed % 2) * 0.12, tone)),
      ...(seed % 2 ? meter(F, s1 - 0.5, 0.005, 0.7) : []),
      ...F.bar([[s1 - 0.09, 0.09, -0.1, 0.045], [s1 - 0.09, 0.09, top, 0.045], [s1 - 0.09, 0.45, top + 0.27, 0.045]], 8, pipe),
      ...[0.5, 2.3, 4.3].filter((y) => y < top).flatMap((y) => F.block(s1 - 0.15, s1 - 0.03, 0, 0.14, y, y + 0.04, pipe)),
      // A lamp by the door.
      ...(lamp ? [...F.block(s0 + lamp.s, s0 + lamp.s + 0.12, 0, 0.09, lamp.low, lamp.low + 0.22, plain([0.16, 0.14, 0.11])),
        ...F.block(s0 + lamp.s + 0.015, s0 + lamp.s + 0.105, 0.02, 0.105, lamp.low + 0.03, lamp.low + 0.16, coat([0.75, 0.68, 0.45], 'glass'))] : []),
      ...(pot ? [...lathe(F.at(s0 + pot.s, pot.out, 0.05), [[0.11, 0], [0.19, 0.32], [0.21, 0.34], [0.18, 0.36]], 10, coat([0.66, 0.34, 0.2], 'tile')),
        ...shrub([F.at(s0 + pot.s, pot.out, 0)[0], F.at(s0 + pot.s, pot.out, 0)[2]], { wide: 0.55, tall: 0.95, cards: 40, leaf: 0.22, seed, light })] : []),
    ];
  },
  // A house flush with the street has no front garden: its walls and shrubs would fold onto the facade.
  yard: (F, s0, s1, { planting, tone }, { yard, seed, light }) => (yard <= 0 ? [] : [
    ...sweep(F, s0 - 0.45, yard, seed, tone, light),
    // Shrubs behind the fence, some with red or yellow leaves.
    ...planting.flatMap(([d, color], k) => {
      if (luck(seed, k + 70) < 0.3) return [];
      const [x, , z] = F.at(s0 + d, yard - 0.55, 0);
      return shrub([x, z], { wide: 0.7 + 0.4 * luck(seed, k + 71), tall: 0.8 + 0.8 * luck(seed, k + 72), cards: 55, leaf: 0.24, color: color ?? undefined, seed: seed * 10 + k, light });
    }),
  ]),
};
// The front of one house of a row: with a step, each stands that much further back than the one before.
const houseFront = ([a, b], step, i) => {
  const F = front(a, b);
  if (!step) return F;
  const [x, z] = [(b[0] - a[0]) / F.long, (b[1] - a[1]) / F.long];
  const moved = ([u, v]) => [u - z * step * i, v + x * step * i];
  return front(moved(a), moved(b));
};
// What a house's back is made after: where it stands on a dressed row, so that no two are alike, and on the others its
// place in the row.
const markOf = (F, s0, house, deep, seed) => (house.dressed ? standing(F, s0, -deep) : seed);
// The back of each house of a row: the front its wall is made on, out being away from it, and what opens in it.
export const backsOf = ({ path, count, deep = 6, tall = 5.7, step = 0, ...item }) => {
  const wide = front(...path).long / count;
  return Array.from({ length: count }, (_, i) => {
    const house = houseOf(item, i);
    const [F, s0] = [houseFront(path, step, i), i * wide + 0.45];
    const mark = markOf(F, s0, house, deep, i + 1);
    const { list } = backOpenings(wide - 0.9, tall, mark, house.dressed);
    return { G: rearOf(F, s0, s0 + wide - 0.9, deep), wide: wide - 0.9, tall, mark, list, house };
  });
};
const villa = (item) => {
  const { path, count, part, deep = 6, yard = 2.2, tall = 5.7, step = 0, light = false, afar = false } = item;
  const F = front(...path);
  const wide = F.long / count;
  // Without a part the whole row is made; the mesh is split later if it is more than one can hold.
  const asked = part ? [part] : Object.keys(HOUSE);
  return Array.from({ length: count }, (_, i) => {
    const [front_, house] = [houseFront(path, step, i), houseOf(item, i)];
    const size = { deep, tall, yard, light, afar, seed: i + 1, mark: markOf(front_, i * wide + 0.45, house, deep, i + 1), last: i === count - 1 };
    return asked.flatMap((name) => HOUSE[name](front_, i * wide + 0.45, (i + 1) * wide - 0.45, house, size));
  }).flat()
    // The recess between each house and the next, set back and lower.
    .concat(!asked.includes('walls') ? [] : Array.from({ length: count - 1 }, (_, i) => {
      const s = (i + 1) * wide - 0.45;
      const F = houseFront(path, step, i + 1);
      return [...F.face(s, s + 0.9, -1.4, -0.4, tall - 0.6, coat(shade(houseOf(item, i).tone, 0.88), 'plaster')), ...F.block(s, s + 0.9, -1.55, -1.3, tall - 0.6, tall - 0.5, coat([0.8, 0.78, 0.72], 'concrete'))];
    }).flat());
};
// What stands for a row from afar: its walls and roofs, drawn a little inside the detailed ones.
const villaShell = (item) => {
  const { path, count, deep = 6, tall = 5.7, step = 0 } = item;
  const wide = front(...path).long / count;
  return Array.from({ length: count }, (_, i) => {
    const { tone, roof } = houseOf(item, i);
    const F = houseFront(path, step, i);
    const [s0, s1] = [i * wide + 0.5, (i + 1) * wide - 0.5];
    // Behind openings set into a back wall the shell has to stop short of their glass.
    const rear = houseOf(item, i).back ? 0.25 : 0.05;
    return [
      ...F.block(s0, s1, -deep + rear, -0.25, -0.4, tall - 0.05, plain(shade(tone, 0.95))),
      ...[0.5, -deep - 0.4].flatMap((out) => quad(F.at(s0, out, tall - 0.2), F.at(s1, out, tall - 0.2), F.at(s1, -deep / 2, tall + roof.rise - 0.1), F.at(s0, -deep / 2, tall + roof.rise - 0.1), plain(shade(roof.color, 0.85)))),
    ];
  }).flat();
};

// A wall of plaster with its plinth, uneven top and coping of clay tiles. A rough one was thrown on by hand, and has
// blackened in runs under its top.
const rendered = ({ path: [a, b], high, color, level = false, rough = false, runs = false, aged = false, light = false }) => {
  const F = front(a, b);
  const paint = coat(color, 'plaster');
  const n = Math.max(1, Math.round(F.long / 0.5));
  // Each coat is carried up into the bed of the coping.
  const top = (i) => high + 0.03 + 0.03 * (luck(i, 81) - 0.5);
  const bulge = (i) => 0.012 * (luck(i, 82) - 0.5);
  // Whitewash thrown on by the handful: a face that swells and sinks by the finger, lit smoothly, with the dark runs
  // the rain has drawn down it from under the coping, each its own width and length.
  const thrown = () => {
    const mix = (a_, b_, t) => a_ + (b_ - a_) * t;
    const [across, upward] = [Math.round(F.long / 0.085), Math.round((high + 0.3) / 0.11)];
    const wave = (s, long, k) => { const i = Math.floor(s / long); const t = s / long - i; return mix(luck(i, k), luck(i + 1, k), t * t * (3 - 2 * t)); };
    const grid = (s, y, k) => { const i = Math.floor(y / 0.14); const t = y / 0.14 - i; return mix(wave(s + 7.3 * i, 0.13, k), wave(s + 7.3 * (i + 1), 0.13, k), t * t * (3 - 2 * t)); };
    const proud = (s, y) => 0.1 + 0.038 * grid(s, y, 83);
    const origin = F.at(0, 0, 0);
    const [along, out] = [F.at(1, 0, 0), F.at(0, 1, 0)].map((p) => p.map((q, a) => q - origin[a]));
    const points = Array.from({ length: across + 1 }, (_, i) => Array.from({ length: upward + 1 }, (__, k) => {
      const [s, y] = [(i * F.long) / across, -0.3 + (k * (high + 0.33)) / upward];
      const below = high - y;
      const length = high * (0.1 + 0.95 * wave(s, 0.45, 84) ** 2);
      const run = Math.max(0, Math.min(1, (wave(s, 0.1, 85) - 0.55) * 4)) * Math.max(0, Math.min(1, 1.6 - (1.6 * below) / length));
      const dark = Math.max(0.6 * run, 0.45 * Math.max(0, 1 - below / (0.12 + 0.2 * wave(s, 0.3, 86))));
      const [ds, dy] = [(proud(s + 0.03, y) - proud(s - 0.03, y)) / 0.06, (proud(s, y + 0.03) - proud(s, y - 0.03)) / 0.06];
      const normal = [out[0] - along[0] * ds, -dy, out[2] - along[2] * ds];
      const size = Math.hypot(...normal);
      return { at: F.at(s, proud(s, y), y), normal: normal.map((q) => q / size), color: shade(color, (1 - dark) * (0.95 + 0.08 * grid(s, y, 87))) };
    }));
    const facet = (...ends) => {
      const made = tri(...ends.map((p) => p.at), coat(color, 'plaster'));
      ends.forEach((p, n) => made.splice(n * 10 + 3, 6, ...p.normal, ...p.color));
      return made;
    };
    return Array.from({ length: across }, (_, i) => Array.from({ length: upward }, (__, k) => {
      const [p, q, r, t] = [points[i][k], points[i + 1][k], points[i + 1][k + 1], points[i][k + 1]];
      return [...facet(p, q, r), ...facet(p, r, t)];
    }).flat()).flat();
  };
  const faces = rough && !light ? [-0.1] : [0.1, -0.1];
  const wall = [
    ...(rough && !light ? thrown() : []),
    ...Array.from({ length: n }, (_, i) => {
      const [s0, s1] = [(i * F.long) / n, ((i + 1) * F.long) / n];
      return faces.flatMap((o) => quad(F.at(s0, o + bulge(i), -0.3), F.at(s1, o + bulge(i + 1), -0.3), F.at(s1, o + bulge(i + 1), top(i + 1)), F.at(s0, o + bulge(i), top(i)), paint));
    }).flat(),
    ...[0, F.long].flatMap((s) => F.bar([[s, 0, -0.3, 0.11], [s, 0, high, 0.11]], 10, paint)),
    ...F.block(0, F.long, -0.13, 0.13, -0.3, 0.3, coat(shade(color, 0.72), 'concrete')),
    ...(level ? F.block(0, F.long, -0.12, 0.12, high - 0.02, high + 0.06, coat(shade(color, 0.93), 'concrete')) : [
      ...capping(F, 0, F.long, 0, high + 0.06, [0.69, 0.34, 0.21], 0.145, light),
    ]),
  ];
  if (!light && !rough) wall.push(...[0.108, -0.108].flatMap((out) => cracks(F, out, { foot: 0.3, top: high - 0.02, tone: color })));
  // A tall front under an eave gathers no runs: its age is a tone of its own at each corner, dimmer under the top.
  if (aged) for (let at = 0; at < wall.length; at += 10) {
    if (wall[at + 9] !== DETAIL_ROLE.plaster) continue;
    const own = luck(Math.round(wall[at] * 7) + Math.round(wall[at + 2] * 11), 88);
    const dim = wall[at + 1] > high - 0.5 ? 0.8 + 0.12 * own : 0.93 + 0.1 * own;
    for (let c = 6; c < 9; c++) wall[at + c] *= dim;
  }
  return rough || runs ? blackened(wall, () => high) : wall;
};

// Plaster blackens in runs under its top, which the shader draws: each corner says how high the top is above it.
export const blackened = (wall, under) => {
  const rains = { [DETAIL_ROLE.plaster]: DETAIL_ROLE.eaved, [DETAIL_ROLE.paint]: DETAIL_ROLE.rained };
  for (let at = 0; at < wall.length; at += 10) if (rains[wall[at + 9]]) wall[at + 9] = rains[wall[at + 9]] + Math.min(7.9, under(wall[at], wall[at + 2])) / 32;
  return wall;
};

// The tiled edge of a roof that comes down to a gable wall, sloping from one end of it to the other.
const verge = (F, top, light) => {
  const tile = [0.68, 0.34, 0.2];
  const n = light ? 1 : Math.round(F.long / 0.34);
  const back = [[0, -2.2], [F.long, -2.2], [F.long, 0.2], [0, 0.2]].map(([s, out]) => F.at(s, out, top(s) + 0.07));
  return [
    ...quad(...back, coat(tile, 'tile')),
    ...[0.16, -0.12, -0.45, -0.8].flatMap((out, row) => Array.from({ length: n }, (_, i) => {
      const [s0, s1] = [(i * F.long) / n, Math.min(F.long, ((i + 1.12) * F.long) / n)];
      return F.bar([[s0, out, top(s0) + 0.08, 0.075], [s1, out, top(s1) + 0.1, 0.088]], light ? 4 : 7, coat(shade(tile, 0.8 + 0.35 * luck(i, row)), 'tile'));
    }).flat()),
  ];
};

// A wall of concrete blocks under whitewash, each block its own, a little proud or sunk, with chamfered edges. With a
// rise it is the gable end of a roof: it climbs that much from its first end to its last.
// The stops along one way of a wall: even steps, and the edges of its openings so that none is crossed.
const stops = (from, to, step, edges) => [...new Set([...Array.from({ length: Math.ceil((to - from) / step - 1e-6) }, (_, i) => from + i * step), ...edges, to].map((v) => Math.round(v * 1000) / 1000))]
  .filter((v) => v >= from && v <= to).sort((p, q) => p - q);

// A concrete block with chamfered edges, proud of the mortar it is laid in. No two corners are whole alike: each is
// knocked off or out of square by its own amount.
const laid = (F, s0, s1, y0, y1, back, face_, paint, n) => {
  const chip = (k, way) => way * 0.022 * luck(n * 8 + k, 191) ** 2;
  const at = (k, inset, out, [s, y, ds, dy]) => F.at(s + ds * (inset + chip(k, 1)), out, y + dy * (inset + chip(k + 4, 1)));
  const corners = [[s0, y0, 1, 1], [s1, y0, -1, 1], [s1, y1, -1, -1], [s0, y1, 1, -1]];
  const root = corners.map((c, k) => at(k, 0, back, c));
  const front_ = corners.map((c, k) => at(k, 0.006, face_, c));
  return [...quad(...front_, paint), ...root.flatMap((p, k) => quad(p, root[(k + 1) % 4], front_[(k + 1) % 4], front_[k], paint))];
};

// Mortar the trowel left smeared over a joint: an uneven flat daub, thin enough to follow the face.
const daub = (F, s, y, out, n) => {
  const [wide, high] = [0.05 + 0.11 * luck(n, 192), 0.014 + 0.03 * luck(n, 193)];
  const rim = Array.from({ length: 6 }, (_, k) => {
    const turn = (k / 6) * Math.PI * 2;
    const reach = 0.55 + 0.75 * luck(n * 6 + k, 194);
    return F.at(s + wide * reach * Math.cos(turn), out, y + high * reach * Math.sin(turn));
  });
  const paint = coat(shade([0.66, 0.64, 0.58], 0.9 + 0.2 * luck(n, 195)), 'concrete');
  return rim.flatMap((p, k) => tri(F.at(s, out, y), p, rim[(k + 1) % 6], paint));
};

// A small window left in an unfinished wall: the reveal through the render, a sill, a timber frame, two bars and the dark room.
const hatch = (F, { at, wide, low, high }) => {
  const [s0, s1] = [at, at + wide];
  const cement = coat([0.66, 0.64, 0.58], 'concrete');
  const wood = coat([0.36, 0.27, 0.18], 'timber');
  return [
    ...reveals(F, { s: at, wide, low, high }, 0.1, 0.18, cement),
    ...F.face(s0, s1, -0.08, low, high, coat([0.09, 0.1, 0.11], 'glass')),
    ...[s0, (s0 + s1) / 2 - 0.02, s1 - 0.05].flatMap((s) => F.block(s, s + (s === (s0 + s1) / 2 - 0.02 ? 0.04 : 0.05), -0.04, 0.01, low, high, wood)),
    ...[low, high - 0.05].flatMap((y) => F.block(s0, s1, -0.04, 0.012, y, y + 0.05, wood)),
    ...[0.34, 0.66].flatMap((f) => F.bar([[s0, 0.05, low + (high - low) * f, 0.008], [s1, 0.05, low + (high - low) * f, 0.008]], 4, coat([0.3, 0.2, 0.14], 'concrete'))),
    ...F.block(s0 - 0.07, s1 + 0.07, 0.06, 0.17, low - 0.07, low, cement),
    ...F.block(s0 - 0.09, s1 + 0.09, 0.08, 0.125, high, high + 0.09, cement),
    // From the yard: the back of the frame, with its own sill and lintel.
    ...reveals(F, { s: at, wide, low, high }, -0.1, -0.02, cement),
    ...F.block(s0 - 0.06, s1 + 0.06, -0.15, -0.1, low - 0.06, low, cement),
    ...F.block(s0 - 0.08, s1 + 0.08, -0.13, -0.1, high, high + 0.08, cement),
    ...[s0, (s0 + s1) / 2 - 0.02, s1 - 0.05].flatMap((s) => F.block(s, s + 0.04, -0.115, -0.085, low, high, wood)),
  ];
};

// Where a wall stands, for numbers its neighbor of the same shape does not share.
const placeOf = (F) => {
  const [x, , z] = F.at(0, 0, 0);
  return Math.round((x + ground[0] + (z + ground[1]) * 3) * 10) * 613;
};

// Cement render put on over blocks in several goes and broken away in places: it has a thickness, bulges a little, is darker
// where it was mended, and where it is gone the blocks and their joints show behind it.
const rendering = (F, top, color, holes, light) => {
  const here = placeOf(F);
  const step = light ? 0.5 : 0.17;
  const inside = (s, y) => holes.some((h) => s > h.at && s < h.at + h.wide && y > h.low && y < h.high);
  const across = stops(0, F.long, step, holes.flatMap((h) => [h.at, h.at + h.wide]));
  const up = stops(-0.3, Math.max(top(0), top(F.long)), step, holes.flatMap((h) => [h.low, h.high]));
  const broken = (s, y) => Math.sin(s * 2.1 + y * 1.6) + Math.sin(s * 0.8 - y * 2.7) + Math.sin(s * 5.3 + 1.7) * Math.sin(y * 4.9) * 0.6 > 1.25 && y < top(s) - 0.2;
  const patch = (s, y) => Math.sin(s * 1.3 - y * 0.7 + 2) + Math.sin(s * 3.1 + y * 2.2) * 0.6;
  // One place for each corner, so that neighbors meet.
  const corner = (i, j) => {
    const [s, y] = [across[i], Math.min(up[j], top(across[i]))];
    const n = here + i * 191 + j;
    const edge = holes.some((h) => (Math.abs(s - h.at) < 1e-3 || Math.abs(s - h.at - h.wide) < 1e-3 || Math.abs(y - h.low) < 1e-3 || Math.abs(y - h.high) < 1e-3));
    const mended = patch(s, y);
    // Newer cement shades off into the old: a tone of its own at each corner reads as zigzags.
    const share = (from) => Math.max(0, Math.min(1, (from - 0.4) / 0.6));
    const tone = 0.97 - 0.14 * share(mended) + 0.11 * share(-mended - 0.1) + 0.015 * (luck(n, 92) - 0.5);
    const paint = coat(shade(color, tone), 'plaster');
    // Inside the wall no corner keeps to the grid, or every break would step like a staircase.
    const free = !edge && i > 0 && i < across.length - 1 && j > 0 && y < top(s) - 0.09;
    const [ds, dy] = free ? [0.13 * (luck(n, 196) - 0.5), 0.13 * (luck(n, 197) - 0.5)] : [0, 0];
    return [...F.at(s + ds, edge ? 0.1 : 0.1 + 0.008 * Math.sin(s * 3.1 + y * 1.7) + 0.004 * (luck(n, 91) - 0.5), y + dy), ...F.at(0, 1, 0).map((v, k) => v - F.at(0, 0, 0)[k]), ...paint];
  };
  const cells = across.slice(1).map((s1, i) => up.slice(1).map((y1, j) => {
    const [s, y] = [(across[i] + s1) / 2, (up[j] + y1) / 2];
    if (inside(s, y) || up[j] >= Math.max(top(across[i]), top(s1))) return null;
    return broken(s, y) && !light ? 'bare' : 'kept';
  }));
  const kind = (i, j) => cells[i]?.[j];
  const skin = cells.flatMap((column, i) => column.flatMap((cell, j) => {
    if (cell !== 'kept') return [];
    const [p, q, r, t] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
    // The broken edge of the coat, down to the blocks.
    const lips = [[-1, 0, t, p], [1, 0, q, r], [0, -1, p, q], [0, 1, r, t]].flatMap(([di, dj, from, to]) => (kind(i + di, j + dj) !== 'bare' ? [] : (() => {
      const sunk = (v) => [v[0] - F.at(0, 0.035, 0)[0] + F.at(0, 0, 0)[0], v[1], v[2] - F.at(0, 0.035, 0)[2] + F.at(0, 0, 0)[2]];
      return quad(from.slice(0, 3), to.slice(0, 3), sunk(to), sunk(from), coat(shade(color, 0.9), 'concrete'));
    })()));
    return [...p, ...q, ...r, ...p, ...r, ...t, ...lips];
  }));
  if (light) return skin;
  // Blocks only where they can be seen: under the breaks.
  const shows = (s0, s1, y0, y1) => cells.some((column, i) => across[i] < s1 && across[i + 1] > s0 && column.some((cell, j) => cell === 'bare' && up[j] < y1 && up[j + 1] > y0));
  const blocks = Array.from({ length: Math.ceil((Math.max(top(0), top(F.long)) + 0.2) / 0.2) }, (_, j) => Array.from({ length: Math.ceil(F.long / 0.4) + 1 }, (__, i) => {
    const n = here + j * 131 + i;
    const [s0, s1] = [Math.max(0, i * 0.4 - (j % 2) * 0.2) + 0.008, Math.min(F.long, (i + 1) * 0.4 - (j % 2) * 0.2) - 0.008];
    const y0 = -0.2 + j * 0.2;
    if (s1 - s0 < 0.05 || !shows(s0, s1, y0, y0 + 0.2) || inside((s0 + s1) / 2, y0 + 0.1) || y0 + 0.2 > top((s0 + s1) / 2) + 0.01) return [];
    const block = laid(F, s0, s1, y0 + 0.008, y0 + 0.192, 0.052, 0.074 + 0.008 * (luck(n, 93) - 0.5), coat(shade([0.56, 0.54, 0.49], 0.8 + 0.3 * luck(n, 94)), 'concrete'), n);
    return luck(n, 198) < 0.45 ? [...block, ...daub(F, s0 + (s1 - s0) * luck(n, 199), y0 + 0.2 * Math.round(luck(n, 200)), 0.0785, n)] : block;
  }).flat()).flat();
  return [...skin, ...blocks];
};

const BRICK_RED = [0.68, 0.33, 0.18];
// Courses of hollow clay bricks left on top of a wall, each its own, bedded in mortar, the last course unfinished.
const tiers = ({ path: [a, b], low, high, light = false }) => {
  const F = front(a, b);
  const courses = Math.max(1, Math.round((high - low) / 0.105));
  if (light) return F.block(0, F.long, -0.07, 0.07, low, high, coat(BRICK_RED, 'tile'));
  return [
    ...F.block(0.02, F.long - 0.02, -0.05, 0.05, low, low + (courses - 1) * 0.105, coat([0.62, 0.6, 0.55], 'concrete')),
    ...Array.from({ length: courses }, (_, j) => Array.from({ length: Math.ceil(F.long / 0.2) + 1 }, (__, i) => {
      const n = j * 97 + i;
      const [s0, s1] = [Math.max(0, i * 0.2 - (j % 2) * 0.1) + 0.006, Math.min(F.long, (i + 1) * 0.2 - (j % 2) * 0.1) - 0.006];
      if (s1 - s0 < 0.04 || (j === courses - 1 && luck(n, 95) < 0.3)) return [];
      const out = 0.072 + 0.014 * (luck(n, 96) - 0.5);
      return F.block(s0, s1, -out, out, low + j * 0.105, low + j * 0.105 + 0.09, coat(shade(BRICK_RED, 0.75 + 0.45 * luck(n, 97)), 'tile'));
    }).flat()).flat(),
  ];
};

const blockwork = ({ path: [a, b], high, color, rise = 0, worn = false, coping = true, holes = [], rendering: broken = false, light = false }) => {
  const F = front(a, b);
  const top = (s) => high + (rise * s) / F.long;
  const courses = Math.floor(Math.max(high, high + rise) / 0.2);
  // Old whitewash hides the joints. Where it has worn off, the blocks show in patches.
  const bare = (s, y, n) => Math.sin(s * 1.7 + y * 2.3) + Math.sin(s * 0.6 - y * 1.9) + 1.6 * (luck(n, 94) - 0.5) > 0.9;
  const face = worn ? 'plaster' : 'concrete';
  // A level wall is carried up into the bed of its coping, or the sky shows under the tiles.
  const lid = (s) => (rise ? top(s) - 0.04 : courses * 0.2 + 0.05);
  const backing = (out, paint) => quad(F.at(0, out, -0.3), F.at(F.long, out, -0.3), F.at(F.long, out, lid(F.long)), F.at(0, out, lid(0)), paint);
  const openings = holes.map((h) => ({ s: h.at, wide: h.wide, low: h.low, high: h.high }));
  const lowest = Math.min(lid(0), lid(F.long));
  // An old wall is open where its windows are: the mortar behind the coat is cut there too.
  const behind = () => [
    ...pierced(F, 0, F.long, 0.052, -0.3, lowest, openings, coat([0.44, 0.43, 0.39], 'concrete')),
    ...(rise ? quad(F.at(0, 0.052, lowest), F.at(F.long, 0.052, lowest), F.at(F.long, 0.052, lid(F.long)), F.at(0, 0.052, lid(0)), coat([0.44, 0.43, 0.39], 'concrete')) : []),
    ...pierced(F, 0, F.long, -0.1, -0.3, lowest, openings, coat(color, 'blocks')),
    ...rendering(F, top, color, holes, light),
    ...holes.flatMap((h) => hatch(F, h)),
  ];
  const wall = [
    ...(broken ? behind() : [
      ...backing(worn ? 0.1 : 0.085, coat(shade(color, worn ? 1 : 0.8), face)),
      ...backing(-0.1, coat(color, 'blocks')),
      ...Array.from({ length: courses }, (_, j) => Array.from({ length: Math.ceil(F.long / 0.4) + 1 }, (__, i) => {
        const n = placeOf(F) + j * 131 + i;
        const [s0, s1] = [Math.max(0, i * 0.4 - (j % 2) * 0.2) + 0.007, Math.min(F.long, (i + 1) * 0.4 - (j % 2) * 0.2) - 0.007];
        if (s1 - s0 < 0.05 || (j + 1) * 0.2 > top((s0 + s1) / 2) + 0.01) return [];
        const [y0, y1, o] = [j * 0.2 + 0.007, j * 0.2 + 0.193, 0.1 + 0.014 * (luck(n, 91) - 0.5)];
        if (worn) {
          if (!bare((s0 + s1) / 2, y1, n)) return [];
          const rough = coat(shade([0.8, 0.78, 0.71], 0.92 + 0.14 * luck(n, 92)), 'plaster');
          const skew = (k) => 0.03 * (luck(n, k) - 0.5);
          return quad(F.at(s0 + skew(95), 0.102, y0 + skew(96)), F.at(s1 + skew(97), 0.102, y0 + skew(98)), F.at(s1 + skew(99), 0.102, y1 + skew(100)), F.at(s0 + skew(101), 0.102, y1 + skew(102)), rough);
        }
        const block = laid(F, s0, s1, y0, y1, 0.085, o, coat(shade(color, 0.9 + 0.15 * luck(n, 92)), 'concrete'), n);
        return !light && luck(n, 198) < 0.3 ? [...block, ...daub(F, s0 + (s1 - s0) * luck(n, 199), y0 + 0.19 * Math.round(luck(n, 200)), 0.109, n)] : block;
      }).flat()).flat(),
    ]),
    ...(rise ? verge(F, top, light) : !coping ? F.block(0, F.long, -0.12, 0.12, courses * 0.2, courses * 0.2 + 0.07, coat(shade(color, 0.72), 'concrete')) : [
    ...capping(F, 0, F.long, 0, courses * 0.2 + 0.06, [0.67, 0.33, 0.21], 0.14, light),
    ]),
  ];
  return worn ? blackened(wall, (x, z) => top(Math.max(0, Math.min(F.long, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / F.long)))) : wall;
};

// A low white fence of upright slats between slim posts, on a narrow footing: the garden shows through the gaps.
const louvers = ({ path: [a, b], high = 1.5, color = [0.96, 0.96, 0.93] }) => {
  const F = front(a, b);
  const posts = Math.max(1, Math.round(F.long / 2.6));
  const span = F.long / posts;
  return [
    ...F.block(0, F.long, -0.07, 0.07, -0.3, 0.1, coat([0.6, 0.58, 0.52], 'concrete')),
    ...Array.from({ length: posts + 1 }, (_, i) => {
      const s = Math.min(F.long - 0.08, i * span);
      return F.block(s, s + 0.08, -0.045, 0.045, 0.1, high + 0.07, coat(shade(color, 0.94), 'timber'));
    }).flat(),
    ...[0.2, high - 0.14].flatMap((y) => F.block(0, F.long, -0.02, 0.012, y, y + 0.07, coat(color, 'timber'))),
    ...Array.from({ length: Math.floor(F.long / 0.11) }, (_, k) => {
      const [s, top, lean] = [k * 0.11 + 0.012 + 0.008 * (luck(k, 95) - 0.5), high + 0.03 * (luck(k, 94) - 0.5), 0.012 * (luck(k, 93) - 0.5)];
      const own = coat(shade(color, 0.88 + 0.15 * luck(k, 96)), 'timber');
      return [...quad(F.at(s, 0.035, 0.13), F.at(s + 0.072, 0.035, 0.13), F.at(s + 0.072 + lean, 0.035, top), F.at(s + lean, 0.035, top), own),
        ...quad(F.at(s + 0.072, 0.035, 0.13), F.at(s + 0.072, 0.012, 0.13), F.at(s + 0.072 + lean, 0.012, top), F.at(s + 0.072 + lean, 0.035, top), coat(shade(color, 0.7), 'timber'))];
    }).flat(),
  ];
};

// A gate of upright boards in a frame, with its hinges and handle, under a small roof of tiles.
const boards = ({ path: [a, b], high = 2.2, color, chevron = false, light = false }) => {
  const F = front(a, b);
  const n = Math.floor((F.long - 0.24) / 0.13);
  const iron = plain([0.13, 0.12, 0.11]);
  return [
    ...Array.from({ length: n }, (_, i) => F.block(0.12 + i * 0.13 + 0.006, 0.12 + (i + 1) * 0.13 - 0.006, -0.02 + 0.008 * luck(i, 97), 0.02 + 0.008 * luck(i, 97), 0.08 + 0.03 * luck(i, 98), high, coat(shade(color, 0.82 + 0.35 * luck(i, 99)), 'timber'))).flat(),
    // Battens nailed over the boards, rising from both posts to meet in the middle.
    ...(chevron && !light ? Array.from({ length: Math.floor((high - 0.3) / 0.19) }, (_, i) => {
      const [y, half] = [0.14 + i * 0.19, F.long / 2 - 0.14];
      const rise = Math.min(half * 0.75, high - 0.1 - y);
      return [-1, 1].flatMap((side) => {
        const [s0, s1] = [F.long / 2 + side * half, F.long / 2 + side * half * (1 - rise / (half * 0.75))];
        return quad(F.at(s0, 0.042, y), F.at(s1, 0.042, y + rise), F.at(s1, 0.042, y + rise + 0.075), F.at(s0, 0.042, y + 0.075), coat(shade(color, 1.15 + 0.4 * luck(i, 100 + side)), 'timber'));
      });
    }).flat() : []),
    ...[0, F.long - 0.14].flatMap((s) => F.block(s, s + 0.14, -0.08, 0.1, -0.2, high + 0.28, coat(shade(color, 0.6), 'timber'))),
    ...F.block(0, F.long, -0.06, 0.06, high, high + 0.12, coat(shade(color, 0.7), 'timber')),
    ...[0.35, high - 0.4].flatMap((y) => [...F.block(0.14, F.long * 0.45, 0.02, 0.04, y, y + 0.05, iron), ...F.block(F.long * 0.55, F.long - 0.14, 0.02, 0.04, y, y + 0.05, iron)]),
    ...F.block(F.long / 2 - 0.012, F.long / 2 + 0.012, 0.02, 0.03, 0.1, high, iron),
    ...F.bar([[F.long / 2 + 0.1, 0.03, 1.05, 0.02], [F.long / 2 + 0.1, 0.09, 1.05, 0.02], [F.long / 2 + 0.1, 0.09, 0.95, 0.014]], 6, iron),
    ...[0.55, -0.55].flatMap((eave, k) => (light ? tiles : barrels)(F, -0.2, F.long + 0.2, [0, high + 0.62], [eave, high + 0.26], [0.75, 0.38, 0.23], 5 + k, light)),
    ...capping(F, -0.22, F.long + 0.22, 0, high + 0.66, [0.7, 0.34, 0.21], 0.08, light),
  ];
};

// A point of a pole's path may say how far its top has gone out of plumb, east and south, in meters.
const leant = ([x, z, dx = 0, dz = 0], up, tall) => [x + (dx * up) / tall, z + (dz * up) / tall];

// A triangle or a quad whose corners each have their own color.
export const tinted = (corners, colors, kind) => {
  const role = DETAIL_ROLE[kind] ?? 0;
  const order = corners.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
  return order.flatMap((three) => {
    const flat = tri(corners[three[0]], corners[three[1]], corners[three[2]], [...colors[three[0]], role]);
    three.forEach((corner, k) => {
      for (let c = 0; c < 3; c++) flat[k * 10 + 6 + c] = colors[corner][c];
    });
    return flat;
  });
};

// A street pole, of square concrete with the openings of its web or of weathered round timber: crossarms with glass
// insulators, a transformer with its fins and bushings, coils of spare cable, the conduit down its side and its meter.
// tone stains the timber another color, and it is painted footTone up to the height of foot; arm carries the lamp high
// and far on a long curve toward turn.
const pylon = ({ path: [point], tall = 9.6, turn = 0, transformer = true, wood = false, lamp = false, girth = 1, tone, foot = 0, footTone = [0.66, 0.64, 0.58], arm, tilt = [0, 0], sleeve, box, crossarms = true }) => {
  const [x, z] = point;
  const a = (turn * Math.PI) / 180;
  const F = front([x, z], [x + Math.cos(a), z + Math.sin(a)]);
  const timber = coat([0.5, 0.46, 0.39], 'timber');
  const iron = plain([0.3, 0.3, 0.31]);
  const at = (k) => (wood ? 0.19 - 0.08 * k : 0.17 - 0.06 * k) * girth;
  const insulator = (s, o, y) => lathe(F.at(s, o, y), lean ? [[0.014, 0], [0.052, 0.07], [0.03, 0.095], [0.048, 0.115], [0, 0.18]] : [[0.014, 0], [0.014, 0.05], [0.052, 0.07], [0.03, 0.095], [0.048, 0.115], [0.022, 0.14], [0.032, 0.17], [0, 0.19]], lean ? 6 : 9, coat([0.3, 0.45, 0.42], 'glass'));
  const shaft = () => {
    if (wood) {
      // Eleven sides that wander a little with height, each stave weathered its own way, and the cracks of old timber.
      const ring = (j) => Array.from({ length: 11 }, (_, i) => {
        const [k, turned_] = [j / 12, (i / 11) * Math.PI * 2];
        const r = at(k) * (0.93 + 0.12 * luck(i, 24) + 0.05 * luck(i * 13 + j, 25));
        return F.at(r * Math.cos(turned_), r * Math.sin(turned_), -0.4 + (tall + 0.4) * k);
      });
      const rings = Array.from({ length: 13 }, (_, j) => ring(j));
      return [
        ...rings.slice(1).flatMap((high, j) => high.flatMap((p, i) => quad(rings[j][i], rings[j][(i + 1) % 11], high[(i + 1) % 11], p, coat(shade((j / 12) * tall < foot ? footTone : tone ?? (j < 4 && luck(i * 7 + j, 23) > 0.55 ? [0.36, 0.38, 0.27] : [0.56, 0.52, 0.45]), 0.8 + 0.25 * luck(i, 26) + 0.12 * luck(i + j * 11, 27)), 'timber')))),
        ...rings[12].slice(2).flatMap((p, i) => tri(rings[12][0], rings[12][i + 1], p, timber)),
        ...Array.from({ length: 7 }, (_, i) => {
          const [turned_, y] = [luck(i, 28) * Math.PI * 2, 0.6 + luck(i, 29) * (tall - 2)];
          const r = at(y / tall) * 1.06;
          return F.bar([[r * Math.cos(turned_), r * Math.sin(turned_), y, 0.006], [r * Math.cos(turned_ + 0.12), r * Math.sin(turned_ + 0.12), y + 0.35 + 0.5 * luck(i, 30), 0.004]], 3, plain([0.1, 0.08, 0.06]));
        }).flat(),
      ];
    }
    const concrete = coat([0.8, 0.78, 0.72], 'concrete');
    const ring = (k) => {
      const [r, c] = [at(k), 0.035];
      return [[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]].map(([s, o]) => F.at(s, o, -0.4 + (tall + 0.4) * k));
    };
    const [low, high] = [ring(0), ring(1)];
    return [
      ...low.flatMap((p, i) => quad(p, low[(i + 1) % 8], high[(i + 1) % 8], high[i], concrete)),
      ...high.slice(2).flatMap((p, i) => tri(high[0], high[i + 1], p, concrete)),
      // A foot painted over the concrete, its upper edge brushed on unevenly.
      ...(foot ? low.flatMap((p, i) => {
        const out = ([x0, y0, z0], y) => {
          const [cx, , cz] = F.at(0, 0, 0);
          const taper = 1 - (1 - at(1) / at(0)) * (y / tall);
          return [cx + (x0 - cx) * taper * 1.02, y, cz + (z0 - cz) * taper * 1.02];
        };
        const q = low[(i + 1) % 8];
        const [h0, h1] = [i, (i + 1) % 8].map((k) => foot + 0.16 * (luck(k, 66) - 0.5));
        return quad(out(p, -0.1), out(q, -0.1), out(q, h1), out(p, h0), coat(shade(footTone, 0.92 + 0.12 * luck(i, 67)), 'plaster'));
      }) : []),
      ...Array.from({ length: 9 }, (_, i) => F.block(-0.035, 0.035, at((i + 1) / 11) - 0.004, at((i + 1) / 11) + 0.004, 1.2 + i * 0.75, 1.55 + i * 0.75, coat([0.24, 0.23, 0.2], 'concrete'))).flat(),
    ];
  };
  // Old paint round the foot: faded by patches, scuffed down to the timber, its upper edge brushed on unevenly and the
  // dirt of the ground on it.
  const painted = () => {
    const [sides, rows] = [14, 20];
    const top = (i) => 1.85 + 0.32 * luck(i % sides, 61);
    const point = (i, j) => {
      const y = (top(i) * j) / rows;
      const r = at(y / tall) * 1.15;
      return [x + r * Math.cos((i / sides) * Math.PI * 2), y, z + r * Math.sin((i / sides) * Math.PI * 2)];
    };
    // Shared by the quads that meet at a corner, so the paint wears in blends and not in squares.
    const worn = (i, j) => {
      const [k, dirt] = [i % sides, Math.max(0, 1 - j / 5)];
      const scuffed = luck(k * 31 + j, 62) < (j > rows - 4 ? 0.22 : 0.07);
      const fade = 0.25 + 0.5 * luck(k * 17 + (j >> 2), 63);
      const base = scuffed ? [0.47, 0.41, 0.3] : sleeve.map((c, n) => c + ([0.72, 0.67, 0.5][n] - c) * fade);
      return base.map((c, n) => (c + ([0.34, 0.28, 0.2][n] - c) * dirt * (0.55 + 0.4 * luck(k * 7 + j, 64))) * (0.93 + 0.1 * luck(k * 5 + j * 3, 65)));
    };
    return Array.from({ length: sides }, (_, i) => Array.from({ length: rows }, (__, j) => {
      const ring = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      return tinted(ring.map(([p, q]) => point(p, q)), ring.map(([p, q]) => worn(p, q)), 'concrete');
    })).flat(2);
  };
  const corners = [
    ...shaft(),
    // A band of paint round the foot, where drivers must see it.
    ...(sleeve ? painted() : []),
    ...(crossarms ? [tall - 0.3, tall - 1.45] : []).flatMap((y) => [
      ...F.block(-0.85, 0.85, 0.12, 0.21, y, y + 0.1, timber),
      ...[-0.76, -0.42, 0.42, 0.76].flatMap((s) => insulator(s, 0.165, y + 0.1)),
      ...[-0.5, 0.5].flatMap((s) => F.bar([[s, 0.165, y, 0.014], [0, 0.14, y - 0.42, 0.014]], 4, iron)),
    ]),
    // The rack of the telephone lines, and a coil of the cable left over.
    ...[6.0, 6.35, 6.7].flatMap((y) => F.block(-0.2, 0.2, -0.17, 0.17, y, y + 0.045, iron)),
    ...[0, 1, 2].flatMap((n) => F.bar(Array.from({ length: 15 }, (_, i) => {
      const turned_ = (i / 14) * Math.PI * 2;
      const r = 0.24 + 0.025 * n;
      return [r * Math.cos(turned_), -0.2 - 0.02 * n, 5.45 + r * 1.25 * Math.sin(turned_), 0.011];
    }), 3, plain([0.05, 0.05, 0.055]))),
    ...(transformer ? [
      ...lathe(F.at(0, -0.44, 7.0), [[0, 0], [0.27, 0.02], [0.29, 0.08], [0.29, 0.82], [0.31, 0.84], [0.31, 0.9], [0.12, 0.98], [0, 0.99]], 16, coat([0.55, 0.58, 0.56], 'concrete')),
      ...Array.from({ length: 10 }, (_, i) => {
        const [c, s] = [Math.cos(((i + 0.5) / 10) * Math.PI * 2), Math.sin(((i + 0.5) / 10) * Math.PI * 2)];
        return quad(F.at(c * 0.29, -0.44 + s * 0.29, 7.13), F.at(c * 0.37, -0.44 + s * 0.37, 7.17), F.at(c * 0.37, -0.44 + s * 0.37, 7.7), F.at(c * 0.29, -0.44 + s * 0.29, 7.75), coat([0.45, 0.48, 0.47], 'concrete'));
      }).flat(),
      ...[-0.13, 0, 0.13].flatMap((s) => [...insulator(s, -0.44, 7.97), ...F.bar([[s, -0.44, 8.16, 0.008], [s * 2.5, -0.2, 8.45, 0.008], [s * 4.5, 0.16, tall - 1.3, 0.008]], 3, iron)]),
      ...F.block(-0.2, 0.2, -0.2, -0.12, 7.15, 7.23, plain([0.2, 0.2, 0.2])),
    ] : []),
    // A lamp on a bent arm over the street, to the left of the way the pole is turned.
    // The long arm reaches the way the pole is turned, in line with the crossarms: turned across the street, it is over it.
    ...(lamp && arm ? [
      ...F.bar([[0.1, 0, tall - 2.6, 0.05], [0.55, 0, tall - 1.7, 0.046], [1.15, 0, tall - 0.95, 0.043], [1.85, 0, tall - 0.5, 0.04], [2.6, 0, tall - 0.34, 0.038]], 8, coat([0.72, 0.74, 0.76], 'concrete')),
      ...F.block(2.5, 3.15, -0.15, 0.15, tall - 0.44, tall - 0.28, coat([0.78, 0.79, 0.77], 'concrete')),
      ...F.block(2.68, 3.06, -0.1, 0.1, tall - 0.5, tall - 0.44, coat([0.75, 0.78, 0.72], 'glass')),
    ] : lamp ? [
      ...F.bar([[0, 0.1, tall - 2.3, 0.035], [0, 0.6, tall - 1.85, 0.032], [0, 1.25, tall - 1.7, 0.03], [0, 1.6, tall - 1.74, 0.028]], 8, iron),
      ...lathe(F.at(0, 1.78, tall - 1.9), [[0, 0], [0.1, 0.02], [0.17, 0.1], [0.13, 0.2], [0.05, 0.24], [0, 0.25]], 12, coat([0.5, 0.52, 0.52], 'concrete')),
      ...lathe(F.at(0, 1.78, tall - 1.97), [[0, 0], [0.08, 0.02], [0.1, 0.08]], 10, coat([0.75, 0.78, 0.72], 'glass')),
    ] : []),
    ...F.bar([[0.05, at(0) + 0.02, -0.1, 0.028], [0.05, at(0.55) + 0.02, 5.2, 0.028], [0.12, at(0.6) + 0.05, 5.6, 0.028]], 6, coat([0.42, 0.42, 0.42], 'concrete')),
    ...(box === 'none' ? [] : meter(F, -0.12, at(0.15), 1.35)),
    // The painted stub some meters are set on, up against the pole.
    ...(box === 'stub' ? F.block(-0.17, 0.25, at(0) - 0.02, at(0.15) + 0.03, -0.1, 1.4, coat([0.88, 0.87, 0.83], 'plaster')) : []),
  ];
  // A pole knocked out of true leans from its foot.
  return corners.map((v, i) => (i % 10 === 0 ? v + leant(point, corners[i + 1], tall)[0] - x + tilt[0] * Math.max(0, corners[i + 1]) : i % 10 === 2 ? v + leant(point, corners[i - 1], tall)[1] - z + tilt[1] * Math.max(0, corners[i - 1]) : v));
};

// The wires of a street from pole to pole: the bare conductors on the two crossarms and, below, the tangle of telephone and
// internet cables, each with its own sag and thickness.
const WIRES = [
  // Height under the top of the pole, offset across the street, radius and sag.
  ...[-0.76, -0.42, 0.42, 0.76].flatMap((o) => [[0.01, o, 0.007, 0.3], [1.16, o, 0.009, 0.42]]),
  ...Array.from({ length: 9 }, (_, i) => [2.9 + 0.33 * (i % 3) + 0.2 * luck(i, 31), 0.34 * (luck(i, 32) - 0.5), 0.007 + 0.022 * luck(i, 33) ** 2, 0.22 + 0.5 * luck(i, 34)]),
];
const wiring = ({ path, tall = 9.6, strands = WIRES.length }) => path.slice(1).flatMap((b, span) => {
  const a = path[span];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const across = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
  return WIRES.slice(0, strands).flatMap(([under, out, thick, sag], w) => {
    const [from, to] = [leant(a, tall - under, tall), leant(b, tall - under, tall)];
    const hang = sag * (0.75 + 0.5 * luck(w, span + 35));
    const parts = lean ? 8 : 12;
    return rod(Array.from({ length: parts + 1 }, (_, k) => {
      const t = k / parts;
      return [from[0] + (to[0] - from[0]) * t + across[0] * out, tall - under - hang * 4 * t * (1 - t), from[1] + (to[1] - from[1]) * t + across[1] * out, thick];
    }), 3, WIRE);
  });
});

// Cables sagging between two places each given with its height, of the thickness given: the drops to the houses.
const cables = ({ path, lines }) => lines.flatMap(([from, up0, to, up1, thick = 0.012, sag = 0.25]) => {
  const [a, b] = [path[from], path[to]];
  const parts = lean ? 10 : 14;
  return rod(Array.from({ length: parts + 1 }, (_, k) => {
    const t = k / parts;
    return [a[0] + (b[0] - a[0]) * t, up0 + (up1 - up0) * t - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t, thick];
  }), 4, WIRE);
});

// Planting as masses of leaves at the places given, and a hedge or undergrowth along a path.
export const placesOf = ({ path, every }) => (!every ? path : path.slice(1).flatMap((b, i) => {
  const [a, n] = [path[i], Math.max(1, Math.round(Math.hypot(b[0] - path[i][0], b[1] - path[i][1]) / every))];
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n]);
}));
// skip lists the plants of an item that no view shows, behind those shown so little that the far shape serves at any distance.
const shrubs = (item) => {
  const { wide, tall, cards, leaf, color, flower, box, light, kinds, seed = 0, skip, behind } = item;
  return placesOf(item).flatMap((p, i) => (skip?.includes(i) ? [] : shrub(p, { wide, tall: tall * (box ? 1 : 0.75 + 0.5 * luck(i, 5)), cards, leaf, color, flower, box, light: light || behind?.includes(i), kinds, seed: i + seed + Math.round(tall * 13) })));
};
// Climbers that have taken a wall: one uneven face of leaves with a ragged top up to high, dark large leaves behind it so that a
// single layer closes it, and strands trailing down in front. Deep layers of cards would cost far more to draw.
const creeper = ({ path: [a, b], low = 0, high = 3, swell = 0.35, leaf = 0.26, color = [0.2, 0.34, 0.1], seed = 1, light = false }) => {
  const F = front(a, b);
  // Smooth noise: the heights and bulges change over a meter or two, not from card to card.
  const wave = (s, k) => {
    const i = Math.floor(s);
    const t = (s - i) ** 2 * (3 - 2 * (s - i));
    return luck(seed + i, k) * (1 - t) + luck(seed + i + 1, k) * t;
  };
  const top = (s) => low + (high - low) * (0.62 + 0.38 * wave(s / 1.3, 61)) - Math.max(0, 0.7 - s, s - F.long + 0.7) * 0.6;
  const out = (s, y) => swell * (wave(s / 0.9 + 7 * Math.floor(y / 0.8), 62) - 0.3);
  // The sun takes the upper sprays, lighter and yellower. Flowers keep their own color.
  const sunned = color[1] > color[0] ? [1.55, 1.4, 0.8] : [1, 1, 1];
  const tone = (s, y, n) => {
    const own = shade(color, 0.7 + 0.45 * wave(s / 0.7 + 13 * Math.floor(y / 0.6), 64) + 0.2 * luck(n, 65));
    return y > low + 0.55 * (top(s) - low) && luck(n, 72) < 0.45 ? own.map((v, k) => Math.min(1, v * sunned[k])) : own;
  };
  const size = light ? 2.3 : 1;
  // The dark inside: large leaves set back, whose outline is as ragged as the face. A solid sheet showed its edges.
  const backing = Array.from({ length: Math.round(F.long * (high - low) * 3.2) }, (_, k) => {
    const n = seed * 1021 + k;
    const s = luck(n, 61) * F.long;
    const y = low + Math.max(0.3, top(s) - 0.55 - low) * luck(n, 63);
    return card(F.at(s, out(s, y) - 0.12 - 0.12 * luck(n, 60), y), 0.85, 3, shade(color, 0.34 + 0.2 * luck(n, 59)), n);
  }).flat();
  const face = Array.from({ length: Math.round((F.long * (high - low) * 26) / size ** 2) }, (_, k) => {
    const n = seed * 1013 + k;
    const s = luck(n, 66) * F.long;
    const y = low + (top(s) - low + 0.1) * luck(n, 67);
    return card(F.at(s, out(s, y) + 0.1 * luck(n, 68), Math.max(0.1, y)), leaf * size * (0.75 + 0.5 * luck(n, 69)), 3, tone(s, y, n), n);
  }).flat();
  const strands = light ? [] : Array.from({ length: Math.round(F.long * 1.3) }, (_, k) => {
    const n = seed * 1019 + k;
    const s = luck(n, 70) * F.long;
    const [from, long] = [top(s) - 0.15, 0.4 + 1.3 * luck(n, 71) ** 2];
    return Array.from({ length: Math.ceil(long / 0.14) }, (_r, j) => card(F.at(s + 0.08 * Math.sin(j + k), out(s, from - j * 0.14) + 0.2, Math.max(0.15, from - j * 0.14)), leaf * 0.6, 3, tone(s, from, n + j), n * 31 + j)).flat();
  }).flat();
  return [...backing, ...face, ...strands];
};
// A hedge kept by the shears: a dense lumpy body with leaves only over its faces, where they are seen. Leaves through the
// whole of it would cost several times the memory for the same look.
const clipped = ({ path: [a, b], wide = 0.85, tall = 1, color = [0.16, 0.31, 0.09], leaf = 0.15, seed = 1, light = false }) => {
  const F = front(a, b);
  const along = Math.max(1, Math.round(F.long / (light ? 2 : 0.22)));
  // The section from the foot of one face, over the top, to the foot of the other.
  const rim = [[-0.42, 0.04], [-0.47, 0.5], [-0.43, 0.9], [-0.28, 0.99], [0, 1], [0.28, 0.99], [0.43, 0.9], [0.47, 0.5], [0.42, 0.04]];
  const at = (i, j) => {
    const [out, up] = rim[j];
    const n = seed * 977 + i * 13 + j;
    const loose = light || i === 0 || i === along ? 0 : 0.09;
    return F.at((i * F.long) / along, out * wide + loose * (luck(n, 1) - 0.5) * 2, up * tall + loose * (luck(n, 2) - 0.5));
  };
  const tone = (i, j) => shade(color, 0.66 + 0.34 * rim[j][1] + 0.18 * luck(seed + i * 7 + j, 3));
  const body = Array.from({ length: along }, (_, i) => rim.slice(1).map((__, j) => quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), plain(tone(i, j)))).flat()).flat();
  const ends = [0, along].flatMap((i) => rim.slice(2).flatMap((_, j) => tri(at(i, 0), at(i, j + 1), at(i, j + 2), plain(tone(i, j)))));
  const around = 2 * tall + wide;
  const cards = Array.from({ length: Math.round(F.long * around * (light ? 6 : 55)) }, (_, k) => {
    const n = seed * 1009 + k;
    const [s, t] = [luck(n, 4) * F.long, luck(n, 5) * around];
    const proud = 0.01 + 0.05 * luck(n, 6) ** 2;
    const [out, up] = t < tall ? [-wide / 2 - proud, t] : t < tall + wide ? [t - tall - wide / 2, tall + proud] : [wide / 2 + proud, around - t];
    return card(F.at(s, out * 0.96, Math.max(0.08, up)), leaf * (light ? 2.4 : 0.75 + 0.5 * luck(n, 7)), 3, shade(color, 0.8 + 0.5 * (up / tall) * luck(n, 8) + 0.2 * luck(n, 9)), n);
  }).flat();
  return [...body, ...ends, ...cards];
};
// One great tree behind a wall that runs from a to b, its trunk at the third point: limbs from the fork carry clumps of
// leaves high and far back, lower at the wall, and hanging down its face on the left of that walk.
const drape = ({ path: [a, b, at = a], low = 1.5, out = 1.4, color = [0.14, 0.25, 0.08], leaf = 0.3, seed = 1, light = false }) => {
  const F = front(a, b);
  const wood = coat([0.3, 0.24, 0.18], 'timber');
  const step = light ? 2.6 : 1.1;
  const many = Math.max(1, Math.round(F.long / step));
  const fork = [at[0], 3.4, at[1]];
  const trunk = rod([[at[0], -0.3, at[1], 0.34], [...fork, 0.24]], light ? 5 : 9, wood);
  // From the face down to the top: how far out and how high each layer of clumps lies.
  const layers = [[0.2, out, low + 0.35, 3], [-0.9, out * 0.8, 3, 5], [-3.2, 0.3, 4.8, 7.4]];
  return [...trunk, ...layers.flatMap(([near, far, foot, top], layer) => Array.from({ length: many }, (_, k) => {
    const n = seed * 431 + layer * 97 + k;
    const s = (k + 0.5 + 0.9 * (luck(n, 1) - 0.5)) * (F.long / many);
    const centre = F.at(s, near + (far - near) * luck(n, 2), foot + (top - foot) * luck(n, 3));
    const bend = fork.map((q, i) => (q + centre[i]) / 2 + (i === 1 ? 1 : 0));
    const cards = Array.from({ length: light ? 20 : 100 }, (__, i) => {
      const m = n * 181 + i;
      const [u, v, w] = [luck(m, 9) * 2 - 1, luck(m, 10) * 2 - 1, luck(m, 11) * 2 - 1];
      const loose = [u * 0.8 * Math.sqrt(1 - (v * v) / 2), v * 0.6, w * 0.8 * Math.sqrt(1 - (u * u) / 2)];
      const p = centre.map((q, j) => q + loose[j]);
      // Darker underneath and deep in the crown, where the sky does not reach.
      return card([p[0], Math.max(low, p[1]), p[2]], leaf * (light ? 2.6 : 0.7 + 0.6 * luck(m, 12)), 0, shade(color, 0.7 + 0.2 * layer + 0.3 * v + 0.2 * luck(m, 13)), m);
    }).flat();
    const limb = k % 2 || light ? [] : rod([[...fork, 0.09], [...bend, 0.05], [...centre, 0.015]], 4, wood);
    return [...limb, ...cards];
  }).flat())];
};

// Clumps of leaves held high, for the crowns that close over from the sides.
// Every clump of leaves sits on a bough that leaves the trunk, so that none hangs in the air.
const boughsOf = (k, x, z, up, round) => {
  const fork = [x + 0.2 * (luck(k, 6) - 0.5), up * 0.6, z + 0.2 * (luck(k, 7) - 0.5)];
  const boughs = Array.from({ length: 11 }, (_, j) => {
    const [a, v] = [j * 2.4 + k, ((j * 0.618 + luck(k, 16)) % 1) * 2 - 1];
    const reach = round * (0.55 + 0.35 * luck(k * 31 + j, 17));
    return [x + Math.cos(a) * reach, up + (0.18 + v * 0.48) * round, z + Math.sin(a) * reach];
  });
  // Each bough leaves the trunk at its own height: from one point they would stand as a fan of bare spokes.
  const joins = boughs.map((_, j) => {
    const high = up * (0.46 + 0.44 * luck(k * 31 + j, 19));
    const [from, to] = high < fork[1] ? [[x, -0.2, z], fork] : [fork, [x, up, z]];
    return from.map((q, i) => q + ((to[i] - q) * (high - from[1])) / (to[1] - from[1]));
  });
  return { fork, boughs, joins };
};
const crownCards = ({ k, x, z, up, round, cards, leaf, joins, boughs, color, flower, share, shaded }) => Array.from({ length: cards }, (_, i) => {
  const n = k * 401 + i;
  const j = i % boughs.length;
  const [tip, join] = [boughs[j], joins[j]];
  // Toward the end of the bough, and no farther from it than a card reaches. One in four hangs on the way there, so that
  // no bough shows bare from below.
  const t = Math.floor(i / boughs.length) % 4 === 3 ? 0.3 + 0.4 * luck(n, 18) : 0.7 + 0.3 * luck(n, 18);
  const loose = [luck(n, 8) - 0.5, luck(n, 9) - 0.5, luck(n, 10) - 0.5].map((q) => q * Math.min(round, leaf * 1.3));
  const on = tip.map((q, a) => join[a] + (q - join[a]) * t + (a === 1 ? 0.3 * round * t * (1 - t) : 0) + loose[a]);
  const v = Math.max(-1, Math.min(1, (on[1] - up) / (round * 0.6)));
  // A crown in flower carries most of its color on top.
  const bloomed = flower && v > -0.55 && luck(n, 14) < share;
  // One color, or several that go by the bough, so that the flowers gather in clumps.
  const own = bloomed && (Array.isArray(flower[0]) ? flower[(j + k) % flower.length] : flower);
  // In a deep crown what is far from the skin gets little light.
  const lit = shaded ? 0.45 + 0.65 * Math.min(1, Math.hypot(on[0] - x, (on[1] - up) * 1.3, on[2] - z) / round) : 1;
  return { at: on, size: leaf * (0.7 + 0.6 * luck(n, 13)) * (shaded && bloomed ? 0.8 : 1), kind: bloomed ? 1 : 0, tone: shade(bloomed ? shade(own, 0.85 + 0.3 * luck(n, 15)) : shade(color ?? GREENS[n % GREENS.length], 0.8 + 0.25 * v), lit), n };
});
// A crown seen only from far has fewer cards, each larger.
const crownMass = (light, many, size) => (light ? { cards: Math.ceil(many / 5), leaf: size * 2 } : { cards: many, leaf: size });
const crowns = ({ path, up = 5, round = 1.6, cards: many = 90, leaf: size = 0.8, light: far = false, color, flower, share = 0.75, deep: shaded = false, skip, behind, sown, under, lie }) => path.flatMap(([x, z], k) => {
  if (skip?.includes(k)) return [];
  const light = far || behind?.includes(k);
  const { cards, leaf } = crownMass(light, many, size);
  const wood = coat([0.36, 0.28, 0.2], 'timber');
  // Every clump of leaves sits on a bough that leaves the trunk, so that none hangs in the air.
  const { fork, boughs, joins } = boughsOf(k, x, z, up, round);
  const trunk = [[x, -0.2, z, 0.12], [...fork, 0.08], [x, up, z, 0.03]];
  const bough = (tip, j) => [[...joins[j], 0.05], [...tip.map((q, i) => (q + joins[j][i]) / 2 + (i === 1 ? 0.15 * round : 0)), 0.03], [...tip, 0.008]];
  return [
  ...(light ? rod(trunk, lean ? 4 : 6, wood) : [...stem(trunk, k * 29 + 3, { sides: 7, ground: under?.[k], lie: lie?.[k] }), ...litter([x, z], 0.6, 16, k + 5, under?.[k], 1, lie?.[k] && ((a, b) => Math.min(0, lie[k](a, b) - under[k])))]),
  ...boughs.flatMap((tip, j) => (light ? rod(lean ? [[...joins[j], 0.05], [...tip, 0.008]] : bough(tip, j), 3, wood) : wooden(pointed(bough(tip, j)), 4))),
  ...(sown ? [] : crownCards({ k, x, z, up, round, cards, leaf, joins, boughs, color, flower, share, shaded }).flatMap(({ at, size: wide, kind, tone, n }) => card(at, wide, kind, tone, n))),
  ];
});
// The leaves of the crowns of an item, for the sward to draw in clumps.
export const crownLeaves = ({ path, up = 5, round = 1.6, cards: many = 90, leaf: size = 0.8, color, flower, share = 0.75, deep: shaded = false, skip, behind }) => path.flatMap(([x, z], k) => {
  if (skip?.includes(k)) return [];
  const { boughs, joins } = boughsOf(k, x, z, up, round);
  return crownCards({ k, x, z, up, round, ...crownMass(behind?.includes(k), many, size), joins, boughs, color, flower, share, shaded });
});

// Tufts along a path, between two distances to the left of it.
const grass = ({ path: [a, b], from = 0, to = 0.6, per = 9, seed, y, tall, light }) => (light ? [] : tufts(front(a, b), from, to, per, seed, y, tall));
// Curb stones laid one by one, none quite level with the next.
const kerb = ({ path: [a, b], color = [0.68, 0.66, 0.6] }) => {
  const F = front(a, b);
  return Array.from({ length: Math.floor(F.long / 0.62) }, (_, i) => F.block(i * 0.62 + 0.012, (i + 1) * 0.62, -0.08 + 0.012 * luck(i, 15), 0.08 + 0.012 * luck(i, 16), -0.2, 0.14 + 0.022 * luck(i, 17), coat(shade(color, 0.86 + 0.26 * luck(i, 18)), 'concrete'))).flat();
};

// Areca palms grow in clumps: many thin canes of unequal height from one foot, each leaning away from the middle, with
// arched fronds cut into leaflets from the top of each down to the ground. The inside of a clump is in its own shade.
const areca = ({ path, tall = 6.5, color = [0.24, 0.38, 0.1], light = false }) => path.flatMap(([x, z], clump) => {
  const stems = 11 + (clump % 4);
  const frond = ([px, py, pz], turn, long, lift, seed, tone) => {
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const at = (t) => [px + dx * long * t, py + lift * t - (lift + 0.7) * t * t, pz + dz * long * t];
    const many = light ? 4 : 10;
    const coat = plain(color.map((c) => c * tone * (0.8 + 0.4 * luck(seed, 91))));
    return [
      ...rod([0, 0.5, 1].map((t) => [...at(t), 0.018 * (1 - 0.7 * t)]), 3, coat),
      ...Array.from({ length: many }, (_, i) => {
        const t = 0.12 + (0.86 * (i + 0.5)) / many;
        const [a, b] = [at(t - 0.4 / many), at(t + 0.4 / many)];
        const reach = 0.55 * (1 - 0.55 * t) * (0.8 + 0.4 * luck(seed + i, 92));
        return [-1, 1].flatMap((side) => tri(a, b, [(a[0] + b[0]) / 2 - dz * side * reach + dx * reach * 0.5, (a[1] + b[1]) / 2 - reach * 0.45, (a[2] + b[2]) / 2 + dx * side * reach + dz * reach * 0.5], coat));
      }).flat(),
    ];
  };
  return Array.from({ length: stems }, (_, k) => {
    const seed = clump * 37 + k;
    const turn = k * 2.4 + clump;
    const high = tall * (0.3 + 0.7 * luck(seed, 93));
    const lean = 0.2 + 1.0 * luck(seed, 94);
    const foot = [x + 0.25 * Math.cos(turn), z + 0.25 * Math.sin(turn)];
    const top = [foot[0] + lean * Math.cos(turn), high, foot[1] + lean * Math.sin(turn)];
    const cane = plain([0.42, 0.45, 0.18].map((c) => c * (0.7 + 0.5 * luck(seed, 95))));
    return [
      ...rod([[foot[0], -0.2, foot[1], 0.055], [(foot[0] * 2 + top[0]) / 3, high * 0.5, (foot[1] * 2 + top[2]) / 3, 0.045], [...top, 0.035]], light ? 3 : 5, cane),
      ...Array.from({ length: light ? 4 : 7 }, (__, f) => frond(top, turn + (f - 3) * 0.9, 1.3 + 0.7 * luck(seed + f, 96), 1.2 - 0.25 * (f % 3), seed * 7 + f, 1.05 - 0.12 * (f % 3))),
    ].flat();
  }).flat().concat(Array.from({ length: light ? 5 : 11 }, (_, f) => frond([x, 0.5 + 1.3 * luck(clump + f, 97), z], f * 2.4, 1.1 + 0.5 * luck(f, 98), 0.8, clump * 53 + f, 0.55)).flat());
});

// The kinds that have a lighter shape, for when the eye is not near.
export const LIGHTENS = new Set(['meadow', 'thicket', 'palms', 'flats', 'ruin', 'veranda', 'villa', 'palings', 'rendered', 'blockwork', 'tiers', 'boards', 'clipped', 'creeper', 'drape', 'shrubs', 'crowns', 'grass', 'areca']);
// A narrow sheet door in a wall: deep jambs, the leaf set back with its panels, a handle and a worn step, rust at the foot.
const irondoor = ({ path: [a, b], high = 2.2, color = [0.07, 0.19, 0.13], wall = [0.79, 0.6, 0.17], seed = 1, light = false }) => {
  const F = front(a, b);
  const jamb = 0.09;
  const frame = coat(shade(color, 0.8), 'timber');
  const leaf = coat(color, 'paint');
  const top = high - 0.16;
  const panel = (low, up) => [...F.block(jamb + 0.09, F.long - jamb - 0.09, -0.05, -0.032, low, up, coat(shade(color, 1.18), 'paint')),
    ...F.block(jamb + 0.14, F.long - jamb - 0.14, -0.034, -0.02, low + 0.05, up - 0.05, leaf)];
  return [
    ...[0, F.long - jamb].flatMap((s) => F.block(s, s + jamb, -0.1, 0.09, -0.3, top + 0.08, frame)),
    ...F.block(0, F.long, -0.1, 0.09, top, top + 0.08, frame),
    ...F.block(0, F.long, -0.13, 0.13, top + 0.08, high + 0.02, coat(shade(wall, 0.9), 'plaster')),
    ...F.block(jamb, F.long - jamb, -0.07, -0.05, 0.14, top, leaf),
    ...(light ? [] : [...panel(0.22, 0.92), ...panel(1.04, top - 0.12),
      ...F.bar([[F.long - jamb - 0.13, -0.03, 0.98, 0.016], [F.long - jamb - 0.13, 0.02, 0.98, 0.016], [F.long - jamb - 0.22, 0.02, 0.98, 0.012]], 6, coat([0.5, 0.49, 0.45], 'concrete')),
      // Rust creeping up from the foot, no two tongues of it alike.
      ...Array.from({ length: 14 }, (_, i) => {
        const [x, w, h] = [jamb + 0.03 + luck(seed, i) * (F.long - jamb * 2 - 0.1), 0.02 + 0.05 * luck(seed, i + 20), 0.04 + 0.2 * luck(seed, i + 40) ** 2];
        return tri(F.at(x - w, -0.0495, 0.145), F.at(x + w, -0.0495, 0.145), F.at(x + w * (luck(seed, i + 60) - 0.5), -0.0495, 0.145 + h), coat([0.34, 0.17, 0.08], 'concrete'));
      }).flat()]),
    // The step, its nosing worn and proud of the riser.
    ...F.block(-0.06, F.long + 0.06, -0.16, 0.38, -0.3, 0.11, coat([0.52, 0.5, 0.45], 'concrete')),
    ...F.block(-0.09, F.long + 0.09, -0.16, 0.42, 0.11, 0.15, coat([0.62, 0.6, 0.54], 'concrete')),
  ];
};

const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// A sea almond cut back to its trunk and the stubs of its limbs, their ends pale, with long shoots of broad leaves breaking
// from them, most of them leaning the way of reach, a point on the ground.
const stump = ({ path, tall = 3, reach, seed = 3, light = false }) => path.flatMap(([x, z], k) => {
  const at = seed + k * 41;
  const fork = [x + 0.05, tall * 0.62, z - 0.03];
  const lean = reach ? Math.atan2(reach[1] - z, reach[0] - x) : 6 * luck(at, 1);
  const limbs = Array.from({ length: 3 }, (_, i) => {
    const turn = i * 2.2 + 6 * luck(at, i);
    const [out, up] = [0.22 + 0.3 * luck(at, i + 10), tall * (0.78 + 0.24 * luck(at, i + 20))];
    const mid = [fork[0] + Math.cos(turn) * out * 0.8, (fork[1] + up) / 2, fork[2] + Math.sin(turn) * out * 0.8];
    return { turn, mid, end: [fork[0] + Math.cos(turn) * out, up, fork[2] + Math.sin(turn) * out], r: 0.08 - 0.012 * i };
  });
  const sides = light ? 5 : 10;
  // Pale gray bark, so not the role of bark, whose brown is the shader's.
  const skin = coat([0.5, 0.47, 0.41], 'concrete');
  const shoots = Array.from({ length: light ? 4 : 7 }, (_, i) => {
    const turn = lean + (i < 5 ? (luck(at, i + 700) - 0.5) * 1.7 : Math.PI + (luck(at, i + 700) - 0.5) * 2);
    const [long, high] = [(i < 5 ? 1.5 : 0.6) + 0.9 * luck(at, i + 720), tall * (0.6 + 0.34 * luck(at, i + 740))];
    const point = (t) => [x + Math.cos(turn) * long * t, high + 0.9 * t - 0.55 * t * t + 0.25 * luck(at, i + 760) * t, z + Math.sin(turn) * long * t];
    return { point };
  });
  // Knotted and swollen where limbs were taken off, never quite plumb.
  const trunk = Array.from({ length: light ? 5 : 16 }, (_, i, all) => i).map((i) => {
    const t = i / (light ? 4 : 15);
    const lump = (luck(at, i + 660) - 0.5) * (light ? 0 : 1);
    return [x + 0.09 * Math.sin(t * 4.1) * t * (1 - t) * 2 + 0.035 * lump, -0.2 + (fork[1] + 0.2) * t + (i === (light ? 4 : 15) ? 0 : 0.02 * lump), z + 0.07 * Math.sin(t * 6.3) * t * (1 - t) * 2,
      (i ? 0.17 - 0.055 * t : 0.23) * (1 + 0.28 * lump)];
  });
  return [
    ...rod(trunk, sides, skin),
    // Bark that has not yet fallen, in ragged patches a shade off the skin under it, and the short level lines of its pores.
    ...(light ? [] : times(260, (i) => {
      const t = luck(at, i + 870) ** 1.3;
      const [cx, cy, cz, r] = trunk[Math.round(t * 15)];
      const pore = i % 3 === 0;
      const [a, y] = [luck(at, i + 800) * Math.PI * 2, cy + 0.1 * (luck(at, i + 830) - 0.5)];
      const [wide, high] = pore ? [0.12 + 0.2 * luck(at, i + 940), 0.006] : [0.25 + 0.6 * luck(at, i + 940), 0.03 + 0.16 * luck(at, i + 970)];
      const paint = coat(shade([0.5, 0.47, 0.41], pore ? 0.62 : 0.8 + 0.34 * luck(at, i + 1010)), 'concrete');
      const out = pore ? 1.045 : 1.012 + 0.02 * luck(at, i + 1040);
      const p = (da, dy) => [cx + Math.cos(a + da) * r * out, Math.max(0, y + dy), cz + Math.sin(a + da) * r * out];
      const rim = Array.from({ length: 6 }, (_, j) => p(Math.cos(j * 1.05) * wide * (0.5 + luck(at + j, i)), Math.sin(j * 1.05) * high * (0.5 + luck(at + i, j))));
      return rim.flatMap((q, j) => tri(p(0, 0), rim[(j + 1) % 6], q, paint));
    })),
    ...limbs.flatMap(({ mid, end, r, turn }, i) => [
      ...rod([[...fork, r * 1.15], [...mid, r], [...end, r * 0.85]], light ? 4 : 8, skin),
      // The cut end, weathered at its rim and paler at the heart.
      ...times(sides, (j) => {
        const rim = (n) => [end[0] + Math.cos((n / sides) * Math.PI * 2) * r * 0.9, end[1] + 0.008 + 0.02 * Math.cos((n / sides) * Math.PI * 2 - turn), end[2] + Math.sin((n / sides) * Math.PI * 2) * r * 0.9];
        return tri([end[0], end[1] + 0.035, end[2]], rim(j + 1), rim(j), coat(shade([0.6, 0.47, 0.31], 0.8 + 0.3 * luck(at, j + 30)), 'timber'));
      }),
    ]),
    ...shoots.flatMap(({ point }, i) => wooden(pointed([0, 0.35, 0.7, 1].map((t) => [...point(t), 0.04 * (1 - 0.75 * t)])), light ? 3 : 5)),
    // Sea almond leaves gather in rosettes toward the ends of the shoots and the cut limbs.
    ...times(light ? 70 : 520, (i) => {
      const own = i % 6 === 0;
      const c = own ? limbs[i % 3].end : shoots[i % shoots.length].point(0.35 + 0.65 * Math.floor(1 + 4 * luck(at, i + 50)) / 4);
      const [a, far] = [luck(at, i + 170) * Math.PI * 2, 0.05 + 0.3 * luck(at, i + 290)];
      return card([c[0] + Math.cos(a) * far, c[1] - 0.12 + 0.34 * luck(at, i + 350), c[2] + Math.sin(a) * far], (light ? 0.55 : 0.27) * (0.7 + 0.6 * luck(at, i + 410)), 3, shade([0.3, 0.47, 0.12], 0.8 + 0.6 * luck(at, i + 530)), at * 131 + i);
    }),
  ];
});

// Noise with no edges, about one blob to a unit.
const smoothNoise = (x, y, seed) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  const at = (a, b) => luck(seed + a * 57 + b * 131, 17);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
};
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
// A painted sheet between four corners, cut fine so that its wear shades from one point to the next. colorAt takes
// meters along the sheet, its whole length, and meters from the bottom.
const worn = ([p, q, r, s], colorAt) => {
  const long = Math.hypot(...q.map((v, i) => v - p[i]));
  const tall = Math.hypot(...s.map((v, i) => v - p[i]));
  const [nu, nv] = [Math.ceil(long / 0.035), Math.ceil(tall / 0.035)];
  const at = (u, v) => blend(blend(p, q, u), blend(s, r, u), v);
  return times(nu * nv, (n) => {
    const cell = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([du, dv]) => [((n % nu) + du) / nu, (Math.floor(n / nu) + dv) / nv]);
    return [[0, 1, 2], [0, 2, 3]].flatMap((three) => {
      const made = tri(...three.map((k) => at(...cell[k])), coat([0, 0, 0], 'timber'));
      three.forEach((k, i) => made.splice(i * 10 + 6, 3, ...colorAt(cell[k][0] * long, cell[k][1] * tall, long)));
      return made;
    });
  });
};

// A steel refuse skip on casters, wider at the mouth, ribbed, its lid propped a little open.
const dumpster = ({ path: [a, b], color = [0.1, 0.18, 0.36], seed = 5, light = false, afar = false }) => {
  const F = front(a, b);
  const paint = (k) => coat(shade(color, k), 'timber');
  const [low, top, foot, mouth] = [0.24, 1.22, 0.4, 0.56];
  const out = (y) => foot + ((mouth - foot) * (y - low)) / (top - low);
  // Paint chalked by the sun, mud splashed up from the ground, and rust from the corners and the foot.
  const weather = (k, part, sunned = 0) => (u, v, long) => {
    const n = (scale, own) => smoothNoise(u / scale, v / scale, seed * 131 + part * 977 + own);
    const chalk = blend(shade(color, k), [0.2, 0.27, 0.4], sunned + 1.6 * (n(0.3, 1) * 0.7 + n(0.09, 2) * 0.3 - 0.45));
    const muddy = blend(chalk, [0.3, 0.24, 0.16], sunned ? 0 : (0.2 + 0.14 * n(0.12, 3) - v) * 6 + n(0.035, 4) - 0.6);
    const near = Math.max(1 - Math.min(u, long - u) / 0.2, sunned ? 0 : 0.8 * (1 - v / 0.16), 0);
    const eaten = near + 0.7 * (n(0.07, 5) * 0.6 + n(0.03, 6) * 0.4) - 0.95;
    const run = Math.max(0, smoothNoise(u / 0.045, 0.5, seed + part) - 0.68) * Math.max(0, v - 0.45) * 2.4;
    const stained = blend(muddy, [0.27, 0.15, 0.09], run);
    return blend(stained, blend([0.34, 0.16, 0.06], [0.16, 0.08, 0.05], n(0.04, 7)), eaten * 3.5);
  };
  // From afar the weathering of each face is one coat.
  const face = (corners, k, part) => (afar ? quad(...corners, coat(blend(shade(color, k), [0.3, 0.2, 0.13], 0.2), 'timber')) : worn(corners, weather(k, part)));
  const panel = (side, k) => face([F.at(0.08, side * foot, low), F.at(F.long - 0.08, side * foot, low), F.at(F.long, side * mouth, top), F.at(0, side * mouth, top)], k, side + 2);
  return [
    ...panel(1, 1), ...panel(-1, 0.9),
    ...[[0.08, 0], [F.long - 0.08, F.long]].flatMap(([s0, s1], end) => face([F.at(s0, -foot, low), F.at(s0, foot, low), F.at(s1, mouth, top), F.at(s1, -mouth, top)], 0.8, end + 4)),
    ...quad(F.at(0.08, -foot, low), F.at(F.long - 0.08, -foot, low), F.at(F.long - 0.08, foot, low), F.at(0.08, foot, low), paint(0.4)),
    ...[-1, 1].flatMap((side) => F.bar([[0, side * mouth, top, 0.035], [F.long, side * mouth, top, 0.035]], 6, paint(1.15))),
    ...[0, F.long].flatMap((s) => F.bar([[s, -mouth, top, 0.035], [s, mouth, top, 0.035]], 6, paint(1.15))),
    // The dark of the mouth, a little under the rim, and what was thrown in.
    ...quad(F.at(0.05, -mouth + 0.05, top - 0.09), F.at(F.long - 0.05, -mouth + 0.05, top - 0.09), F.at(F.long - 0.05, mouth - 0.05, top - 0.09), F.at(0.05, mouth - 0.05, top - 0.09), coat([0.035, 0.035, 0.04], 'concrete')),
    ...(light ? [] : [
      ...[-1, 1].flatMap((side) => [0.22, 0.5, 0.78].flatMap((t) => F.bar([[0.08 + t * (F.long - 0.16), side * (foot + 0.012), low, 0.022], [t * F.long, side * (mouth + 0.012), top - 0.03, 0.022]], 4, paint(1.45)))),
      // The lid, hinged on the far rim and thrown back, with its own lip.
      ...worn([F.at(0, -mouth, top + 0.03), F.at(F.long, -mouth, top + 0.03), F.at(F.long, -mouth - 0.34, top + 0.46), F.at(0, -mouth - 0.34, top + 0.46)], weather(0.95, 6, 0.3)),
      ...[[0, -mouth, top + 0.03], [F.long, -mouth, top + 0.03]].flatMap(([s0, o, y]) => F.bar([[s0, o, y, 0.022], [s0, o - 0.34, y + 0.43, 0.022]], 6, paint(1.3))),
      ...F.bar([[0, -mouth - 0.34, top + 0.46, 0.025], [F.long, -mouth - 0.34, top + 0.46, 0.025]], 6, paint(1.3)),
      ...[0.14, F.long - 0.14].flatMap((s) => [-1, 1].flatMap((side) => [
        ...F.block(s - 0.05, s + 0.05, side * 0.3 - 0.05, side * 0.3 + 0.05, 0.16, low, coat([0.2, 0.2, 0.21], 'concrete')),
        ...F.bar([[s - 0.035, side * 0.3, 0.085, 0.085], [s + 0.035, side * 0.3, 0.085, 0.085]], 10, coat([0.04, 0.04, 0.04], 'concrete')),
      ])),
      // Lifting pockets at the ends.
      ...[-0.05, F.long - 0.01].flatMap((s) => F.block(s, s + 0.06, -0.24, 0.24, 0.86, 0.98, paint(0.75))),
      // Scratches down to the primer where the truck and the sacks have dragged along it.
      ...times(22, (i) => {
        const [side, at, y] = [i % 2 ? 1 : -1, 0.15 + luck(seed, i + 1400) * (F.long - 0.55), low + 0.2 + (top - low - 0.34) * luck(seed, i + 1500)];
        const [along, rise] = [0.07 + 0.2 * luck(seed, i + 1600), (luck(seed, i + 1700) - 0.6) * 0.1];
        const on = (ds, dy) => F.at(at + ds, side * (out(y + dy) + 0.004), y + dy);
        return tri(on(0, 0), on(along, rise), on(along * 0.3, rise * 0.3 + 0.006), coat(luck(seed, i + 1800) < 0.5 ? [0.45, 0.47, 0.5] : [0.3, 0.17, 0.1], 'concrete'));
      }),
      ...[0.14, F.long - 0.14].flatMap((s) => [-1, 1].flatMap((side) => F.bar([[s - 0.05, side * 0.3, 0.15, 0.045], [s + 0.05, side * 0.3, 0.17, 0.045]], 6, coat([0.26, 0.13, 0.06], 'concrete')))),
      // Grit and scraps that gather round its casters.
      ...times(40, (i) => {
        const [s, o, r] = [luck(seed, i + 600) * F.long, (luck(seed, i + 700) - 0.5) * 1.5, 0.012 + 0.03 * luck(seed, i + 800)];
        return tri(F.at(s - r, o, 0.275), F.at(s + r, o + r * 0.3, 0.278), F.at(s, o + r, 0.285), coat(shade([0.24, 0.2, 0.14], 0.7 + luck(seed, i + 900)), 'concrete'));
      }),
    ]),
  ];
};

export const DETAIL = { irondoor, stump, dumpster, villa, villaShell, palings, rendered, blockwork, tiers, louvers, boards, pylon, wiring, cables, clipped, creeper, drape, shrubs, crowns, grass, kerb, areca };
