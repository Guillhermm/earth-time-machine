// What stands along the creek in Tabatinga and no other street has yet: the meadow of the bank, the feathery tree at its
// bend, the block of flats, the unfinished wall, a timber veranda and the things left about the yards.
import { barrels, card, coat, conditioner, front, lathe, luck, pierced, shade, soilHeap, stem, tiles, tufts, windowIn, wooden } from './detail.js';
import { plain, quad, tri } from './shapes.js';

const BLADES = [[0.38, 0.54, 0.14], [0.45, 0.6, 0.17], [0.32, 0.46, 0.12], [0.55, 0.6, 0.24]];
// Where each clump of a meadow stands, how high its drift lets it grow and its green.
export const meadowSpots = ({ path: [a, b], from = 0, to = 4, per = 30, tall = 0.7, seed = 1, light = false }) => {
  const F = front(a, b);
  return Array.from({ length: Math.round(F.long * per * (light ? 0.35 : 1)) }, (_, i) => {
    const n = seed * 7919 + i;
    const [s, out] = [luck(n, 71) * F.long, from + luck(n, 72) * (to - from)];
    const drift = 0.72 + 0.28 * Math.sin(s * 0.8 + seed) * Math.sin(out * 1.9 + s * 0.31);
    const [x, , z] = F.at(s, out, 0);
    return { n, at: [x, z], high: tall * drift * (0.55 + 0.6 * luck(n, 73) ** 2), color: BLADES[Math.floor(luck(n, 74) * (luck(n, 75) < 0.88 ? 3 : 4))] };
  });
};
// One clump of bent blades about the origin.
const clump = (n, [x, z], high, color, light) => {
  const [blades, wide] = light ? [3, 0.09] : [7, 0.022];
  return Array.from({ length: blades }, (__, k) => {
    const m = n * 11 + k;
    const [turn, reach, long] = [luck(m, 76) * Math.PI * 2, 0.06 + 0.24 * luck(m, 77), high * (0.6 + 0.4 * luck(m, 78))];
    const [ds, dout] = [Math.cos(turn), Math.sin(turn)];
    const at = (far, up, side) => [x + ds * far - dout * side, up, z + dout * far + ds * side];
    const tone = plain(shade(color, 0.82 + 0.34 * luck(m, 79)));
    const [low, mid] = [at(0, 0.06, -wide / 2), at(reach * 0.35, long * 0.7, -wide / 3)];
    return [...quad(low, at(0, 0.06, wide / 2), at(reach * 0.35, long * 0.7, wide / 3), mid, tone),
      ...tri(mid, at(reach * 0.35, long * 0.7, wide / 3), at(reach, long * (0.78 + 0.25 * luck(m, 80)), 0), tone)];
  }).flat();
};
// A clump one meter high in white, for the sward to size and tint.
export const meadowClump = (v, light) => clump(503 + v * 71, [0, 0], 1, [1, 1, 1], light);
// Grass left to grow: clumps of bent blades, taller in drifts, between two distances out from the front.
const meadow = (item) => meadowSpots(item).flatMap(({ n, at, high, color }) => clump(n, at, high, color, item.light));

// Where the sprays gather: most of them near the middle, the rest thinning outward and up.
const tipsOf = (x, z, at, up, round, trunks) => Array.from({ length: trunks * 5 }, (_, i) => {
    const [a, far] = [i * 2.4 + luck(at + i, 81), round * luck(at + i, 82) ** 0.75];
    const high = up * (0.42 + 0.55 * luck(at + i, 83)) - (far / round) ** 2 * up * 0.14;
    return [x + Math.cos(a) * far, Math.max(3.1, high), z + Math.sin(a) * far];
});
const thicketCards = ({ at, tips, many, size, color }) => Array.from({ length: many }, (_, i) => {
  const n = at * 613 + i;
  const tip = tips[i % tips.length];
  const [a, far, lift] = [luck(n, 86) * Math.PI * 2, Math.sqrt(luck(n, 87)) * 1.1, luck(n, 88) * 2 - 1];
  const on = [tip[0] + Math.cos(a) * far, Math.max(3.2, tip[1] + lift * 0.8 - far * 0.35), tip[2] + Math.sin(a) * far];
  return { at: on, size: size * (0.7 + 0.6 * luck(n, 89)), kind: 6, tone: shade(color, 0.72 + 0.4 * Math.max(0, lift) + 0.22 * luck(n, 90)), n };
});
// A tree of many thin trunks from one foot, wide, dense at its middle and ragged at the rim, in countless small leaves.
const thicket = ({ path, up = 7, round = 4, trunks = 9, cards: many = 900, leaf = 0.6, color = [0.46, 0.57, 0.3], seed = 1, light = false, sown, under, lie }) => path.flatMap(([x, z], k) => {
  const at = seed + k * 97;
  const tips = tipsOf(x, z, at, up, round, trunks);
  const wood = Array.from({ length: trunks }, (_, i) => {
    const [a, tip] = [i * 2.4, tips[i]];
    const foot = [x + Math.cos(a) * 0.7 * luck(at + i, 84), -0.2, z + Math.sin(a) * 0.7 * luck(at + i, 85)];
    // The boughs leave above head height, so that none reaches over a street beside it.
    const knee = [foot[0] + (tip[0] - foot[0]) * 0.2, Math.max(2.8, tip[1] * 0.5), foot[2] + (tip[2] - foot[2]) * 0.2];
    return [[...foot, 0.1], [...knee, 0.055], [...tip, 0.012]];
  });
  const boughs = tips.slice(trunks, trunks * 3).map((tip, i) => [[...wood[i % trunks][1].slice(0, 3), 0.03], [...tip, 0.006]]);
  const size = light ? leaf * 2.2 : leaf;
  return [
    ...wood.flatMap((twig, i) => stem(twig, at * 31 + i, { sides: light ? 3 : 5, rooted: !light, soil: false, ground: under?.[k], lie: lie?.[k] })),
    // One heap for the clump: one to each trunk, they lay over one another.
    ...(light ? [] : soilHeap([x, z], 0.42, at, under?.[k], undefined, lie?.[k])),
    ...boughs.flatMap((bough) => wooden(bough, light ? 3 : 4)),
    ...(sown ? [] : thicketCards({ at, tips, many: light ? Math.ceil(many / 5) : many, size, color }).flatMap(({ at: on, size: wide, kind, tone, n }) => card(on, wide, kind, tone, n))),
  ];
});

const DRY = [0.45, 0.34, 0.18];
// The leaves of the thickets of an item, for the sward to draw in clumps.
export const thicketLeaves = ({ path, up = 7, round = 4, trunks = 9, cards: many = 900, leaf = 0.6, color = [0.46, 0.57, 0.3], seed = 1 }) => path.flatMap(([x, z], k) => {
  const at = seed + k * 97;
  return thicketCards({ at, tips: tipsOf(x, z, at, up, round, trunks), many, size: leaf, color });
});

// A clump of tall palms grown close: ringed trunks, dense dark crowns and the dead fronds still hanging under them.
const palms = ({ path, tall = 8, seed = 1, dead, light = false }) => path.flatMap(([x, z], k) => {
  const at = seed * 131 + k;
  const high = tall * (0.74 + 0.34 * luck(at, 121));
  const lean = [(luck(at, 122) - 0.5) * 0.9, (luck(at, 123) - 0.5) * 0.9];
  const spine = [0, 0.35, 0.7, 1].map((t) => [x + lean[0] * t * t, t * high - 0.15 * (1 - t), z + lean[1] * t * t, 0.11 - 0.04 * t]);
  const top = spine[3].slice(0, 3);
  const many = light ? 9 : 22;
  const leaflets = light ? 6 : 24;
  const fronds = Array.from({ length: many }, (_, i) => {
    const n = at * 29 + i;
    const dry = i >= many - (light ? Math.min(2, dead ?? 2) : dead ?? 5);
    const turn = i * 2.4 + luck(n, 124);
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const long = (dry ? 1.5 : 1.9) + 0.5 * luck(n, 125);
    const rise = dry ? 0 : 0.25 + 1.1 * (i / many);
    // The rachis rises and bends over; a dead one hangs against the trunk.
    const spot = (t) => (dry
      ? [top[0] + dx * long * 0.3 * Math.sin(t * 2), top[1] - 0.2 - long * t, top[2] + dz * long * 0.3 * Math.sin(t * 2)]
      : [top[0] + dx * long * t, top[1] + long * (rise * t - 0.95 * t * t), top[2] + dz * long * t]);
    const tone = shade(dry ? DRY : [0.13, 0.27, 0.1], 0.8 + 0.45 * luck(n, 126));
    const blades = Array.from({ length: leaflets }, (__, j) => {
      const t = 0.12 + (0.88 * j) / leaflets;
      const side = j % 2 ? 1 : -1;
      const reach = (light ? 0.75 : 0.62) * (1 - 0.5 * t);
      const [p, q] = [spot(t), spot(Math.min(1, t + (light ? 0.14 : 0.06)))];
      const out = side * reach * (dry ? 0.35 : 1);
      const end = [p[0] - dz * out + dx * reach * 0.45, p[1] - reach * (0.35 + 0.3 * luck(n + j, 127)), p[2] + dx * out + dz * reach * 0.45];
      return tri(p, q, end, plain(shade(tone, 0.85 + 0.3 * luck(n * 3 + j, 128))));
    }).flat();
    const rachis = light ? [] : wooden([0, 0.35, 0.7, 1].map((t) => [...spot(t), 0.022 * (1 - t) + 0.004]), 3);
    return [...rachis, ...blades];
  }).flat();
  return [...wooden(spine, light ? 5 : 8), ...fronds];
});

const RAIL = [0.14, 0.13, 0.13];
const SLAB = [0.92, 0.86, 0.69];
const WHITE = [0.95, 0.94, 0.9];
// The side of a wall between two points of the front, walked so that "out" is away from the block.
const face = (F, from, to) => front(...[from, to].map(([s, out]) => { const [x, , z] = F.at(s, out, 0); return [x, z]; }));
// A wall of the block with no balconies: its windows floor by floor, a plinth, the down pipe and units.
// Grime washed down from under the parapet and splashed up from the ground dulls the paint, unevenly along the wall.
const weathered = (wall, top) => wall.map((v, i) => {
  const k = i % 10;
  if (k < 6 || k > 8) return v;
  const [x, y, z] = [wall[i - k], wall[i - k + 1], wall[i - k + 2]];
  const near = Math.max(1 - y / 1.6, 1 - (top - y) / 2.4, 0);
  const dull = Math.min(1, near * (0.6 + luck(Math.round(x * 3 + z * 7), 97)));
  return v + ([0.36, 0.32, 0.25][k - 6] - v) * 0.55 * dull;
});

const blankless = (G, floors, story, color, seed, light) => {
  const many = Math.max(2, Math.floor(G.long / 2.9));
  const holes = Array.from({ length: floors }, (_, f) => Array.from({ length: many }, (__, i) => {
    const small = (i + seed) % 3 === 1;
    const wide = small ? 0.6 : 1.15;
    return { s: ((i + 0.5) * G.long) / many - wide / 2, wide, low: f * story + (small ? 1.5 : 1), high: f * story + 2.15, small };
  })).flat();
  const top = floors * story;
  return [
    ...weathered(pierced(G, 0, G.long, 0, -0.4, top, holes, coat(color, 'plaster')), top),
    ...holes.flatMap((o) => windowIn(G, o, 0, { frame: [0.62, 0.63, 0.63], wear: 1 })),
    ...G.block(0, G.long, -0.01, 0.05, -0.4, 0.5, coat([0.5, 0.45, 0.38], 'concrete')),
    ...Array.from({ length: floors - 1 }, (_, f) => G.block(0, G.long, 0, 0.06, (f + 1) * story - 0.1, (f + 1) * story, coat(SLAB, 'concrete'))).flat(),
    ...G.bar([[G.long - 0.25, 0.1, -0.1, 0.055], [G.long - 0.25, 0.1, top, 0.055]], light ? 4 : 7, coat([0.55, 0.56, 0.55], 'concrete')),
    ...(light ? [] : [
      ...holes.filter((o, i) => !o.small && luck(seed + i, 93) < 0.3).flatMap((o) => conditioner(G, o.s + 0.25, 0.02, o.low - 0.75, color)),
    ]),
  ];
};

// One bay of a balcony in facets: a slab and a solid parapet with its coping, slanted back to the wall at both sides.
const faceted = (F, s0, s1, out, y, high, color) => {
  const chamfer = Math.min(0.8, (s1 - s0) / 4);
  const ring = [[s0, 0], [s0 + chamfer, out], [s1 - chamfer, out], [s1, 0]];
  const flat = (h, tone) => quad(F.at(...ring[0], h), F.at(...ring[3], h), F.at(...ring[2], h), F.at(...ring[1], h), coat(tone, 'concrete'));
  return [
    ...flat(y + 0.06, shade(color, 0.8)), ...flat(y - 0.2, shade(color, 0.6)),
    ...ring.slice(1).flatMap((to, i) => {
      const G = face(F, ring[i], to);
      return [
        ...G.block(0, G.long, -0.13, 0, y - 0.2, y + high, coat(color, 'plaster')),
        ...G.block(-0.02, G.long + 0.02, -0.16, 0.03, y + high, y + high + 0.06, coat(shade(color, 1.04), 'concrete')),
      ];
    }),
  ];
};
// A block of flats of several floors: deep balconies with dark openings and dark railings toward the street, windows on the
// other sides, and a white parapet leaning out over the top.
const flats = ({ path: [a, b], deep = 9, floors = 4, story = 2.9, color = [0.56, 0.48, 0.27], facets = false, light = false }) => {
  const F = front(a, b);
  const top = floors * story;
  const paint = coat(color, 'plaster');
  const bays = Math.max(2, Math.round(F.long / 4.5));
  const bay = F.long / bays;
  const front_ = Array.from({ length: floors }, (_, f) => Array.from({ length: bays }, (__, i) => {
    const [s0, s1, y] = [i * bay + 0.3, (i + 1) * bay - 0.3, f * story];
    const seed = f * 17 + i * 5 + 3;
    const holes = [
      { s: s0 + 0.35, wide: (s1 - s0) * 0.52, low: y + 0.08, high: y + 2.3 },
      { s: s1 - 1.15, wide: 0.75, low: y + 1.05, high: y + 2.2 },
    ];
    const rails = Math.round((s1 - s0) / (light ? 0.55 : 0.13));
    return [
      // The wall at the back of the balcony and what opens in it, with the sides of the recess.
      ...pierced(F, s0, s1, -1.25, y, y + story, holes, coat(shade(color, facets ? 0.68 : 0.86), 'plaster')),
      ...holes.flatMap((o) => windowIn(F, o, -1.25, { frame: [0.3, 0.3, 0.31], wear: 0 })),
      ...[s0, s1].flatMap((s) => quad(F.at(s, -1.25, y), F.at(s, 0, y), F.at(s, 0, y + story), F.at(s, -1.25, y + story), coat(shade(color, 0.93), 'plaster'))),
      ...(f === 0 ? F.block(s0, s1, -1.25, 0, -0.4, 0.08, coat([0.6, 0.57, 0.52], 'concrete')) : facets ? [
        ...F.block(s0, s1, -1.25, 0, y - 0.2, y + 0.06, coat(shade(color, 0.85), 'concrete')),
        // Every other bay stands farther out, so the face steps.
        ...faceted(F, s0 - 0.3, s1 + 0.3, i % 2 ? 0.7 : 1.3, y, 1.05, color),
        ...(!light && luck(seed, 96) < 0.4 ? conditioner(F, s1 - 1.1, -1.23, y + 0.2, shade(color, 0.86)) : []),
      ] : [
        ...F.block(s0 - 0.12, s1 + 0.12, -1.25, 0.42, y - 0.2, y + 0.06, coat(SLAB, 'concrete')),
        ...F.block(s0 - 0.12, s1 + 0.12, 0.3, 0.44, y + 0.06, y + 0.34, coat(SLAB, 'plaster')),
        ...Array.from({ length: rails + 1 }, (_r, r) => {
          const s = s0 - 0.08 + (r * (s1 - s0 + 0.16)) / rails;
          return F.bar([[s, 0.37, y + 0.34, 0.014], [s, 0.37, y + 1.05, 0.014]], 3, plain(RAIL));
        }).flat(),
        ...F.block(s0 - 0.12, s1 + 0.12, 0.33, 0.42, y + 1.05, y + 1.11, plain(RAIL)),
        ...[s0 - 0.11, s1 + 0.09].flatMap((s) => F.block(s, s + 0.03, -0.1, 0.4, y + 1.05, y + 1.09, plain(RAIL))),
        // Something of the people who live here: a towel over the rail or a unit on the wall.
        ...(luck(seed, 94) < 0.25 ? F.face(s0 + 0.5, s0 + 1.2, 0.45, y + 0.45, y + 1.12, coat(luck(seed, 95) < 0.5 ? [0.3, 0.4, 0.62] : [0.85, 0.35, 0.3], 'plaster')) : []),
        ...(!light && luck(seed, 96) < 0.4 ? conditioner(F, s1 - 1.1, -1.23, y + 0.2, shade(color, 0.86)) : []),
      ]),
    ];
  }).flat()).flat();
  const piers = Array.from({ length: bays + 1 }, (_, i) => F.block(Math.max(0, i * bay - 0.3), Math.min(F.long, i * bay + 0.3), -1.25, 0.05, -0.4, top, paint)).flat();
  // The parapet leans out from the top of the walls, in front and at both ends.
  const [rim, lean] = [0.95, 0.6];
  const ring = [[0, -deep], [0, 0.42], [F.long, 0.42], [F.long, -deep]];
  const out_ = [[-lean, -deep - 0.1], [-lean, 0.42 + lean], [F.long + lean, 0.42 + lean], [F.long + lean, -deep - 0.1]];
  const parapet = ring.slice(1).flatMap((next, i) => quad(F.at(...ring[i], top), F.at(...next, top), F.at(...out_[i + 1], top + rim), F.at(...out_[i], top + rim), coat(shade(WHITE, i === 1 ? 1 : 0.94), 'concrete')));
  const corners = [[0, 0], [0, -deep], [F.long, -deep], [F.long, 0]];
  return [
    ...front_,
    ...piers,
    ...corners.slice(1).flatMap((to, i) => blankless(face(F, corners[i], to), floors, story, color, i + 2, light)),
    ...quad(F.at(0, -deep, top), F.at(F.long, -deep, top), F.at(F.long, 0.42, top), F.at(0, 0.42, top), coat([0.62, 0.6, 0.56], 'concrete')),
    // The faceted block ends in slabs that follow its balconies, the other in a parapet leaning out.
    ...(facets ? [
      ...Array.from({ length: bays }, (_, i) => faceted(F, i * bay, (i + 1) * bay, i % 2 ? 0.9 : 1.5, top + 0.2, 0.3, color)).flat(),
      ...[[0, 0], [0, -deep], [F.long, -deep], [F.long, 0]].slice(1).flatMap((to, i) => {
        const G = face(F, [[0, 0], [0, -deep], [F.long, -deep]][i], to);
        return G.block(0, G.long, -0.18, 0.04, top, top + 0.7, coat(color, 'plaster'));
      }),
    ] : [...parapet, ...F.block(-lean, F.long + lean, 0.36 + lean, 0.44 + lean, top + rim - 0.05, top + rim + 0.08, coat(WHITE, 'concrete'))]),
    ...F.block(F.long * 0.32, F.long * 0.32 + 2.2, -deep * 0.6, -deep * 0.6 + 2, top, top + 2, coat(WHITE, 'plaster')),
  ];
};

const BRICK = [0.66, 0.34, 0.2];
const CEMENT = [0.55, 0.54, 0.51];
// What gives an unfinished wall away: a window bricked up, a concrete post tipped against it, rubble and weeds at its foot.
const ruin = ({ path: [a, b], seed = 1, light = false }) => {
  const F = front(a, b);
  const [s, wide, low, high] = [F.long * 0.16, 1.05, 0.55, 1.55];
  const bricks = Array.from({ length: 7 }, (_, row) => Array.from({ length: 5 }, (__, i) => {
    const x = s + i * 0.21 + (row % 2) * 0.09;
    return x + 0.18 > s + wide ? [] : F.block(x, x + 0.19, 0.1, 0.135 + 0.012 * luck(seed + row, i), low + row * 0.14, low + row * 0.14 + 0.12, coat(shade(BRICK, 0.8 + 0.4 * luck(row * 7 + i, 97)), 'tile'));
  }).flat()).flat();
  const stones = Array.from({ length: light ? 12 : 60 }, (_, i) => {
    const [x, out, big] = [luck(seed + i, 101) * F.long, 0.14 + 0.75 * luck(seed + i, 102) ** 2, 0.04 + 0.14 * luck(seed + i, 103) ** 2];
    const tone = luck(seed + i, 104) < 0.3 ? BRICK : CEMENT;
    const [p, q, r, t] = [F.at(x - big, out, 0.02), F.at(x + big, out + big * 0.3, 0.02), F.at(x, out + big * 1.2, 0.02), F.at(x + big * 0.2, out + big * 0.4, big * 0.9)];
    return [p, q, r].flatMap((c, k, ring) => tri(c, ring[(k + 1) % 3], t, coat(shade(tone, 0.85 + 0.3 * luck(i + k, 105)), 'concrete')));
  }).flat();
  return [
    ...F.block(s - 0.07, s + wide + 0.07, 0.06, 0.12, low - 0.09, high + 0.09, coat([0.66, 0.64, 0.58], 'concrete')),
    ...bricks,
    ...F.bar([[F.long * 0.02, 0.55, -0.1, 0.11], [F.long * 0.02 + 0.85, 0.3, 2.75, 0.095]], 4, coat([0.68, 0.67, 0.62], 'concrete')),
    ...stones,
    ...(light ? [] : tufts(F, 0.12, 0.6, 7, seed, 0.02, 2.2)),
  ];
};

// The upper veranda of an old house: boards on brackets, white posts and rails of timber and a roof of tiles over them.
const veranda = ({ path: [a, b], high = 2.75, out = 1.5, color = [0.92, 0.9, 0.84], light = false }) => {
  const F = front(a, b);
  const wood = coat(color, 'timber');
  const posts = Array.from({ length: Math.round(F.long / 2) + 1 }, (_, i) => Math.min(F.long - 0.12, i * 2));
  const eave = high + 2.15;
  return [
    ...F.block(0, F.long, 0, out, high - 0.14, high, coat([0.55, 0.42, 0.3], 'timber')),
    ...posts.flatMap((s) => [
      ...F.block(s, s + 0.11, out - 0.13, out - 0.02, high, eave, wood),
      ...F.bar([[s + 0.05, 0.02, high - 0.7, 0.06], [s + 0.05, out * 0.55, high - 0.14, 0.05]], 4, coat([0.55, 0.42, 0.3], 'timber')),
      ...F.bar([[s + 0.05, out - 0.08, eave - 0.55, 0.035], [s + 0.55, out - 0.08, eave - 0.02, 0.035]], 4, wood),
      ...F.bar([[s + 0.05, 0.02, eave + 0.45, 0.05], [s + 0.05, out + 0.35, eave - 0.08, 0.05]], 4, wood),
    ]),
    ...F.block(0, F.long, out - 0.13, out - 0.02, eave - 0.1, eave + 0.04, wood),
    ...F.block(0, F.long, out - 0.11, out - 0.04, high + 0.9, high + 0.98, wood),
    ...Array.from({ length: Math.floor(F.long / (light ? 0.6 : 0.16)) }, (_, i) => F.bar([[i * (light ? 0.6 : 0.16) + 0.08, out - 0.07, high, 0.018], [i * (light ? 0.6 : 0.16) + 0.08, out - 0.07, high + 0.9, 0.018]], 3, wood)).flat(),
    // The boards under the roof, which is all that shows of it from the street.
    ...quad(F.at(-0.2, 0.02, eave + 0.52), F.at(F.long + 0.2, 0.02, eave + 0.52), F.at(F.long + 0.2, out + 0.45, eave - 0.09), F.at(-0.2, out + 0.45, eave - 0.09), coat([0.5, 0.37, 0.25], 'timber')),
    ...(light ? tiles : barrels)(F, -0.2, F.long + 0.2, [0.02, eave + 0.55], [out + 0.45, eave - 0.06], [0.6, 0.34, 0.24], 7, light),
    // Pots along the rail.
    ...(light ? [] : posts.slice(1).flatMap((s, i) => lathe(F.at(s - 0.7, out - 0.35, high), [[0.001, 0], [0.11, 0.01], [0.15, 0.24], [0.001, 0.25]], 8, coat(i % 2 ? [0.62, 0.32, 0.2] : [0.3, 0.32, 0.34], 'tile')))),
  ];
};

// A leg, rail or slat of the things below, from one place along, out and up to another.
const stick = (F, a, b, r, paint, sides = 4) => F.bar([[...a, r], [...b, r * 0.85]], sides, paint);

// A plastic garden chair: splayed legs, a seat and a back of slats with gaps between them and two armrests.
const chair = (F, color) => [
  ...[[0.02, 0.02], [0.43, 0.02], [0.02, 0.43], [0.43, 0.43]].flatMap(([s, o]) => stick(F, [s < 0.2 ? s - 0.035 : s + 0.035, o < 0.2 ? o - 0.035 : o + 0.035, 0], [s, o, 0.43], 0.019, color)),
  ...[0, 1, 2, 3, 4].flatMap((i) => quad(F.at(0, 0.02 + i * 0.09, 0.44), F.at(0.45, 0.02 + i * 0.09, 0.44), F.at(0.45, 0.085 + i * 0.09, 0.44 - (i === 4 ? 0.012 : 0)), F.at(0, 0.085 + i * 0.09, 0.44 - (i === 4 ? 0.012 : 0)), color)),
  ...[[[0, 0], [0.45, 0]], [[0, 0.45], [0.45, 0.45]], [[0, 0], [0, 0.45]], [[0.45, 0], [0.45, 0.45]]].flatMap(([a, b]) => stick(F, [...a, 0.43], [...b, 0.43], 0.016, color)),
  ...[0.02, 0.43].flatMap((s) => stick(F, [s, 0.02, 0.43], [s, -0.07, 0.88], 0.018, color)),
  ...[0.62, 0.74, 0.86].flatMap((y) => {
    const out = 0.02 - (y - 0.43) * 0.2;
    return F.bar([[0.02, out, y, 0.026], [0.13, out - 0.022, y, 0.026], [0.32, out - 0.022, y, 0.026], [0.43, out, y, 0.026]], 6, color);
  }),
  ...[0.02, 0.43].flatMap((s) => [...stick(F, [s, -0.045, 0.66], [s, 0.4, 0.65], 0.022, color), ...stick(F, [s, 0.4, 0.43], [s, 0.4, 0.65], 0.016, color)]),
];

// A crate of thin boards on corner posts, with the gaps between them, and a bucket with its rim and wire handle beside it.
const crate = (F) => {
  const wood = (k) => coat(shade([0.62, 0.49, 0.32], 0.75 + 0.45 * luck(k, 151)), 'timber');
  const slat = (s0, o0, s1, o1, y, k) => quad(F.at(s0, o0, y), F.at(s1, o1, y), F.at(s1, o1, y + 0.075 - 0.012 * luck(k, 152)), F.at(s0, o0, y + 0.075), wood(k));
  return [
    ...[[0, 0], [0.56, 0], [0, 0.38], [0.56, 0.38]].flatMap(([s, o], k) => stick(F, [s + 0.015, o + 0.015, 0], [s + 0.015, o + 0.015, 0.34], 0.022, wood(k + 9))),
    ...[0.02, 0.135, 0.25].flatMap((y, j) => [slat(0, 0, 0.59, 0, y, j), slat(0, 0.41, 0.59, 0.41, y + 0.004 * (j - 1), j + 3), slat(0, 0, 0, 0.41, y, j + 6), slat(0.59, 0, 0.59, 0.41, y, j + 12)].flat()),
    ...[0.02, 0.16, 0.3].flatMap((o, k) => quad(F.at(0.01, o, 0.03), F.at(0.58, o, 0.03), F.at(0.58, o + 0.1, 0.03), F.at(0.01, o + 0.1, 0.03), wood(k + 20))),
  ];
};
const bucket = (F, color) => [
  ...lathe(F.at(0.95, 0.2, 0), [[0.001, 0.012], [0.125, 0], [0.133, 0.02], [0.172, 0.29], [0.19, 0.3], [0.19, 0.315], [0.163, 0.31], [0.128, 0.05], [0.001, 0.045]], 20, color),
  ...F.bar(Array.from({ length: 9 }, (_, i) => {
    const turn = (i / 8) * Math.PI;
    return [0.95 + 0.18 * Math.cos(turn), 0.2 + 0.11 * Math.sin(turn), 0.3 - 0.07 * Math.sin(turn), 0.005];
  }), 3, plain([0.45, 0.46, 0.47])),
];

// A line of washing sagging between two poles: each cloth hangs in folds from two pegs, dipping between them, and its hem
// is nowhere straight.
const washing = (F) => {
  const line = (s) => 1.73 - (0.04 * s) / 2.2 - 0.07 * Math.sin((Math.PI * s) / 2.2);
  const [side, along] = [F.at(0, 1, 0), F.at(1, 0, 0)].map((v) => v.map((c, i) => c - F.at(0, 0, 0)[i]));
  const cloth = (s0, wide, long, color, k) => {
    const [across, down] = [8, 4];
    const fold = (u, v) => v ** 0.6 * (0.05 * Math.sin(u * 11 + k * 2.3) + 0.022 * Math.sin(u * 23 + v * 3 + k));
    const corner = (i, j) => {
      const [u, v] = [i / across, j / down];
      const s = s0 + wide * (0.5 + (u - 0.5) * (1 - 0.1 * Math.sin(Math.PI * v) * (0.5 + luck(k, 153))));
      const hem = j === down ? 0.05 * (luck(k * 17 + i, 154) - 0.5) : 0;
      const slope = (fold(u + 0.03, v) - fold(u - 0.03, v)) / (0.06 * wide);
      const n = side.map((c, a) => c - along[a] * slope);
      const size = Math.hypot(...n);
      const tone = shade(color, 0.92 + 0.1 * Math.cos(u * 11 + k * 2.3) * v);
      return [...F.at(s, fold(u, v), line(s) - 0.012 - 0.035 * Math.sin(Math.PI * u) * (1 - v) - long * v + hem), ...n.map((c) => c / size), ...coat(tone, 'plaster')];
    };
    return [
      ...Array.from({ length: across }, (_, i) => Array.from({ length: down }, (__, j) => [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)].flat()).flat()).flat(),
      ...[0.02, wide - 0.035].flatMap((x) => F.block(s0 + x, s0 + x + 0.014, -0.012, 0.012, line(s0 + x) - 0.035, line(s0 + x) + 0.035, coat([0.6, 0.47, 0.3], 'timber'))),
    ];
  };
  return [
    ...[0, 2.2].flatMap((s) => F.bar([[s, 0, -0.1, 0.038], [s + 0.02, 0.01, 0.9, 0.033], [s, 0, 1.78, 0.028]], 6, coat([0.45, 0.34, 0.24], 'timber'))),
    ...F.bar(Array.from({ length: 7 }, (_, i) => [(i * 2.2) / 6, 0, line((i * 2.2) / 6), 0.005]), 3, plain([0.2, 0.2, 0.2])),
    ...cloth(0.12, 0.48, 0.72, [0.85, 0.84, 0.8], 1),
    ...cloth(0.72, 0.62, 0.5, [0.72, 0.31, 0.27], 2),
    ...cloth(1.5, 0.44, 0.63, [0.28, 0.39, 0.55], 3),
  ];
};

// One of the things left about a yard, at p and turned by turn.
const THINGS = [
  chair,
  // A table of boards.
  (F) => [...[0, 0.27, 0.54].flatMap((o) => F.block(0, 1.3, o, o + 0.25, 0.72, 0.77, coat([0.5, 0.38, 0.26], 'timber'))),
    ...[0.05, 1.17].flatMap((s) => [0.05, 0.68].flatMap((o) => F.block(s, s + 0.08, o, o + 0.08, 0, 0.72, coat([0.4, 0.3, 0.2], 'timber'))))],
  // A barrel.
  (F, color) => lathe(F.at(0, 0, 0), [[0.001, 0.02], [0.27, 0.03], [0.32, 0.25], [0.3, 0.3], [0.33, 0.5], [0.3, 0.7], [0.32, 0.75], [0.27, 0.9], [0.001, 0.88]], 12, color),
  // Bricks stacked and some fallen.
  (F) => Array.from({ length: 22 }, (_, i) => {
    const [row, at] = i < 18 ? [Math.floor(i / 6), i % 6] : [0, i - 11];
    return F.block(at * 0.2, at * 0.2 + 0.18, i < 18 ? 0 : 0.25 + 0.1 * luck(i, 111), (i < 18 ? 0 : 0.25 + 0.1 * luck(i, 111)) + 0.11, row * 0.095, row * 0.095 + 0.085, coat(shade(BRICK, 0.8 + 0.4 * luck(i, 112)), 'tile'));
  }).flat(),
  // Two old tires, one leaning on the other.
  (F) => [0, 0.16].flatMap((up) => lathe(F.at(0, 0, up), [[0.2, 0.02], [0.31, 0.03], [0.33, 0.09], [0.31, 0.16], [0.2, 0.17], [0.19, 0.09], [0.2, 0.02]], 12, coat([0.09, 0.09, 0.09], 'concrete'))),
  washing,
  (F, color) => [...crate(F), ...bucket(F, color)],
];
const COLORS = [[0.9, 0.9, 0.87], [0.2, 0.34, 0.56], [0.72, 0.24, 0.2], [0.3, 0.45, 0.35]];
const clutter = ({ path, seed = 1, y = 0.12 }) => path.flatMap(([x, z], i) => {
  const n = seed * 41 + i;
  const turn = luck(n, 113) * Math.PI * 2;
  const F = front([x, z], [x + Math.cos(turn), z + Math.sin(turn)]);
  const made = THINGS[(seed + i) % THINGS.length](F, coat(COLORS[Math.floor(luck(n, 114) * COLORS.length)], 'concrete'));
  return made.map((v, at) => (at % 10 === 1 ? v + y : v));
});

export const RIVERSIDE = { meadow, thicket, palms, flats, ruin, veranda, clutter };
