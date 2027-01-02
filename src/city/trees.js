import { broadOf } from './walks.js';
import { hash } from './palms.js';

// A broad-leaved tree seen from nearby: a trunk with its branches, and sprigs of leaves on flat cards.
// LEAFY_VERTEX puts the cards in place, so one mesh serves every kind of tree.
const TURN = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const limb = (path, sides, knot) => {
  let along = 0;
  const ring = ([x, y, z, r], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const [dx, dy, dz] = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (i) along += Math.hypot(x - path[i - 1][0], y - path[i - 1][1], z - path[i - 1][2]);
    const flat = Math.hypot(dy, dx);
    const u = flat > 1e-6 ? [dy / flat, -dx / flat, 0] : [1, 0, 0];
    const v = cross([dx, dy, dz], u);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = ((k % sides) / sides) * TAU;
      const n = u.map((c, j) => c * Math.cos(t) + v[j] * Math.sin(t));
      const out = r * (knot ? knot(t, i) : 1);
      return [x + n[0] * out, y + n[1] * out, z + n[2] * out, ...n, (0.4 * k) / sides, r, along];
    });
  };
  const rings = path.map(ring);
  return rings.slice(1).flatMap((b, i) => Array.from({ length: sides }, (_, k) => [rings[i][k], b[k], rings[i][k + 1], rings[i][k + 1], b[k], b[k + 1]])).flat(2);
};

// Every individual is built in metres for a tree of `radius` and `tall`, then written in shares of those, so that the
// shader can stand it at any size. Layers are those of sprigs(): 0 a tuft, 1 an almond rosette, 2 a cecropia hand,
// 3 a twig of small glossy leaves, 4 flowers, 6 long blades, 7 broad paddles, 8 small narrow leaves.
// The drawing of sprigs() that the far meshes carry.
export const FAR_SPRIGS = 5;
export const SPRIG_LAYERS = 9;

export const SPECIES = [
  { name: 'forest', radius: 4.8, tall: 12, trunk: 0.25, fork: 0.3, boughs: 5, clumps: 21, from: 0.5, leaf: 0.36, cards: 46, layer: 3 },
  { name: 'upright', radius: 4.6, tall: 13, trunk: 0.22, fork: 0.42, boughs: 4, clumps: 19, from: 0.55, leaf: 0.38, cards: 48, layer: 0 },
  { name: 'dense', radius: 5, tall: 11, trunk: 0.29, fork: 0.2, boughs: 6, clumps: 29, from: 0.32, leaf: 0.34, cards: 44, layer: 3 },
  { name: 'almond', radius: 4.7, tall: 7.5, trunk: 0.23, tiers: 4, low: 0.34, leaf: 0.42, cards: 22, layer: 1 },
  { name: 'broadAlmond', radius: 4.7, tall: 7.5, trunk: 0.26, tiers: 3, low: 0.36, leaf: 0.44, cards: 28, layer: 1 },
  // The almonds along the seafront: a deep dome that comes down to some two or three meters and meets its neighbors.
  { name: 'openAlmond', radius: 4.9, tall: 11.5, trunk: 0.24, fork: 0.2, boughs: 6, clumps: 34, from: 0.27, flat: 0.95, leaf: 0.42, cards: 22, layer: 1 },
  { name: 'flowering', radius: 4, tall: 9, trunk: 0.18, fork: 0.28, boughs: 5, clumps: 17, from: 0.48, leaf: 0.3, cards: 44, layer: 3, second: 4, share: 0.45 },
  { name: 'cecropia', radius: 3.3, tall: 15, trunk: 0.17, fork: 0.62, boughs: 5, clumps: 8, from: 0.8, leaf: 0.62, cards: 7, layer: 2, pale: true },
  { name: 'shrub', radius: 0.95, tall: 1.75, trunk: 0.028, stems: 8, clumps: 20, leaf: 0.19, cards: 10, layer: 3 },
];

const drawsFrom = (seed) => {
  let n = 0;
  return () => hash(seed, n++, 77);
};

// A limb from one point to another that rises before it reaches out, and never runs straight.
const bough = (from, to, r0, r1, steps, draw, lift = 0.5) => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps;
  const rise = from[1] + (to[1] - from[1]) * (t + lift * t * (1 - t));
  const kink = i > 0 && i < steps ? Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * 0.055 : 0;
  return [from[0] + (to[0] - from[0]) * t + (draw() - 0.5) * kink, rise + (draw() - 0.5) * kink,
    from[2] + (to[2] - from[2]) * t + (draw() - 0.5) * kink, r0 + (r1 - r0) * t];
});

// Where the leaves of a crown gather: each clump with its middle, its half sizes and the height its limb leaves the trunk.
const crown = (kind, draw) => {
  const { radius: R, tall: T } = kind;
  if (kind.tiers) {
    return Array.from({ length: kind.tiers }, (_, level) => {
      const reach = R * (1 - 0.17 * level) * (kind.tiers < 4 ? 1.02 : 1);
      const y = T * (kind.low + ((0.96 - kind.low) * level) / (kind.tiers - 0.7));
      const arms = 6 - (level > 1 ? 1 : 0);
      return Array.from({ length: arms }, (_, i) => {
        const a = (i / arms) * TAU + level * 1.1 + (draw() - 0.5) * 0.7;
        return [0.74, 0.4].map((out, k) => ({
          at: [Math.cos(a + k * 0.5) * reach * out * (0.85 + 0.3 * draw()), y - 0.03 * T * out + (draw() - 0.5) * 0.4, Math.sin(a + k * 0.5) * reach * out * (0.85 + 0.3 * draw())],
          half: [reach * 0.29, T * 0.055, reach * 0.29], from: y - T * 0.08, inner: k,
        }));
      }).flat();
    }).flat();
  }
  if (kind.stems) {
    return Array.from({ length: kind.clumps }, (_, i) => {
      const a = i * TURN;
      const away = R * 0.72 * Math.sqrt((i + 0.5) / kind.clumps);
      // Every third clump sits on the ground, so that no stem shows under the leaves.
      const y = T * (i % 3 ? 0.28 + 0.6 * draw() * (1 - 0.35 * (away / R)) : 0.08 + 0.1 * draw());
      return { at: [Math.cos(a) * away, y, Math.sin(a) * away], half: [R * 0.3, T * 0.14, R * 0.3], from: 0, inner: 0 };
    });
  }
  const floor = kind.from;
  return Array.from({ length: kind.clumps }, (_, i) => {
    // Spread over a dome, unevenly, so that the outline has bays and knobs.
    const up = (i + 0.5) / kind.clumps;
    const a = i * TURN + draw();
    const round = Math.sqrt(1 - (up * 0.92) ** 2) * (0.55 + 0.42 * draw());
    const at = [Math.cos(a) * R * round, T * (floor + (0.94 - floor) * up + (draw() - 0.5) * 0.07), Math.sin(a) * R * round];
    const big = 0.2 + 0.13 * draw();
    return { at, half: [R * big, T * (floor > 0.75 ? 0.025 : (kind.flat ?? 1) * 0.075), R * big], from: T * (kind.fork + (floor - kind.fork) * 0.75 * draw()), inner: 0 };
  });
};

const trunkOf = (kind, draw, sides, fine) => {
  const { radius: R, tall: T, trunk: r } = kind;
  const top = T * (kind.tiers ? 0.93 : kind.fork + 0.2);
  const bend = [(draw() - 0.5) * r * 3.2, (draw() - 0.5) * r * 3.2];
  const heights = fine ? [-0.25, 0, 0.12, 0.34, 0.8, ...Array.from({ length: 6 }, (_, i) => 1.5 + ((top - 1.5) * i) / 5)] : [-0.25, 0.35, top * 0.5, top];
  const path = heights.map((y) => {
    const h = Math.max(0, y) / top;
    const flare = 1 + 1.3 * Math.exp(-Math.max(0, y) / (r * 1.5));
    // The stem thins to a shoot inside the crown, where it ends out of sight.
    return [bend[0] * Math.sin(h * 3.1), y, bend[1] * Math.sin(h * 4.4), r * flare * (1 - 0.4 * h - 0.5 * h ** 4)];
  });
  // Ridges where the roots come in, dying out as the trunk rises.
  const lobes = 4 + Math.floor(draw() * 3);
  const phase = draw() * TAU;
  const knot = (t, i) => 1 + (fine ? 0.2 * Math.exp(-Math.max(0, heights[i]) / (r * 2.2)) * Math.cos(t * lobes + phase) + 0.07 * Math.sin(t * 3 + heights[i] * 2.3 + phase) : 0);
  const at = (y) => {
    const h = Math.max(0, y) / top;
    return [bend[0] * Math.sin(h * 3.1), y, bend[1] * Math.sin(h * 4.4)];
  };
  return { wood: limb(path, sides, knot), at, girth: (y) => r * (1 - (0.5 * y) / top), lobes, phase };
};

const rootsOf = (kind, draw, { lobes, phase }) => Array.from({ length: lobes }, (_, k) => {
  // The mesh turns the ring the other way round from the angle in the ground.
  const a = -((k * TAU - phase) / lobes) + Math.PI;
  const [c, s, r] = [Math.cos(a), Math.sin(a), kind.trunk];
  const long = r * (1.8 + 1 * draw());
  const sway = (draw() - 0.5) * long * 0.45;
  // Half sunk, so only the backs of the roots show.
  return limb([[c * r * 0.35, r * 1.5, s * r * 0.35, r * 0.66], [c * r * 1.1, r * 0.35, s * r * 1.1, r * 0.55],
    [c * long * 0.85 - s * sway, -0.02, s * long * 0.85 + c * sway, r * 0.4], [c * long - s * sway, -0.3, s * long + c * sway, r * 0.22]], 9);
}).flat();

// What lies round the foot of a tree of the street: bare earth with a broken, uneven edge, pieces of paving its roots have
// lifted and dry leaves. In the corners the radius tells them from bark: -1 to -2 earth, by the way out to its edge, -3 a
// piece of paving, -4 a dry leaf. Earth lies just over the paving, where the shader lets it thin out.
const soilOf = (kind, draw) => {
  const flat = (x, y, z, code, along, normal = [0, 1, 0]) => [x, y, z, ...normal, 0, code, along];
  const n = 30;
  const lobe = draw() * TAU;
  const rim = Array.from({ length: n }, (_, k) => kind.trunk * (3.4 + 1.2 * Math.sin((k / n) * TAU * 2 + lobe) + 0.9 * Math.sin((k / n) * TAU * 5) + 2 * draw()));
  const corner = (k, share) => {
    const a = ((k % n) / n) * TAU;
    const away = share * rim[k % n];
    return flat(Math.cos(a) * away, 0.166 - 0.004 * share, Math.sin(a) * away, -1 - share, away);
  };
  const earth = Array.from({ length: n }, (_, k) => [
    flat(0, 0.19, 0, -1, 0), corner(k, 0.45), corner(k + 1, 0.45),
    corner(k, 0.45), corner(k, 1), corner(k + 1, 0.45), corner(k + 1, 0.45), corner(k, 1), corner(k + 1, 1),
  ].flat()).flat();
  // Broken along the joints and tipped up on the side of the trunk's roots.
  const slabs = Array.from({ length: 7 }, (_, i) => {
    const a = i * TURN + lobe;
    const away = kind.trunk * (4 + 1.6 * draw());
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (out, side, y) => [c * (away + out) - s * side, y, s * (away + out) + c * side];
    const [deep, wide, lift] = [0.13 + 0.09 * draw(), 0.14 + 0.12 * draw(), 0.012 + 0.028 * draw()];
    const ring = [at(-deep, -wide * 0.7, 0.17 + lift), at(-deep * 0.8, wide, 0.17 + lift * 0.7), at(deep * 0.2, wide * 0.8, 0.175), at(deep, wide * 0.1, 0.16), at(deep * 0.7, -wide, 0.17)];
    const tilt = unit([c * lift / (deep * 2), 1, s * lift / (deep * 2)]);
    const top = ring.slice(1, -1).flatMap((q, k) => [ring[0], q, ring[k + 2]].flatMap((v) => flat(...v, -3, away, tilt)));
    // Its broken side, where it stands over the earth.
    const low = (q) => [q[0], 0.155, q[2]];
    const edge = [ring[0], ring[1], low(ring[0]), low(ring[0]), ring[1], low(ring[1])].flatMap((v) => flat(...v, -3, away, [-c, 0, -s]));
    return [...top, ...edge];
  }).flat();
  const fallen = Array.from({ length: 22 }, (_, i) => {
    const a = draw() * TAU;
    const away = kind.trunk * (2 + 7 * draw());
    const turn = draw() * TAU;
    const long = 0.16 + 0.1 * draw();
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const at = (along, side, y) => flat(x + Math.cos(turn) * along - Math.sin(turn) * side, y, z + Math.sin(turn) * along + Math.cos(turn) * side, -4, (i * 0.618034) % 1);
    // Narrow at the stalk and wide near the tip, its edges curled up.
    const outline = [[0, 0, 0.185], [0.45, 0.12, 0.195], [0.75, 0.22, 0.2], [1, 0, 0.19], [0.75, -0.22, 0.2], [0.45, -0.12, 0.195]].map(([u, v, y]) => at(u * long, v * long, y));
    return outline.slice(1, -1).flatMap((q, k) => [outline[0], q, outline[k + 2]].flat());
  }).flat();
  return [...earth, ...slabs, ...fallen];
};

// One leaf card: a square about `middle`, lying mostly flat and facing out and up. The first of its three last numbers is
// 1 or 2 by the drawing it carries, plus a number of its own; the length of its normal is how much of the sky reaches it.
const card = (middle, facing, half, layer, open, draw, uneven = false) => {
  const lie = unit(add(facing, [draw() - 0.5, draw() - 0.5, draw() - 0.5], 1.5));
  const spin = draw() * TAU;
  const u0 = unit(cross(lie, Math.abs(lie[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const v0 = cross(lie, u0);
  const u = add(u0.map((c) => c * Math.cos(spin)), v0, Math.sin(spin));
  const v = cross(lie, u);
  const size = half * (0.75 + 0.5 * draw());
  const own = layer + draw() * 0.98;
  const normal = facing.map((c) => c * open);
  // Long and narrow or short and wide, each card its own.
  const long = uneven ? 0.65 + 0.7 * ((own * 7.31) % 1) : 1;
  return [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
    .flatMap(([a, b]) => [...add(add(middle, u, a * size * long), v, (b * size) / long), ...normal, own, a, b]);
};

const leavesOf = (kind, clumps, draw, fine) => {
  const middle = [0, kind.stems ? kind.tall * 0.3 : kind.tiers ? kind.tall * 0.6 : kind.tall * (kind.from + 0.08), 0];
  // A shrub is dense up close, and must still be dense when its far mesh takes over a few steps away.
  const count = fine ? kind.cards : kind.stems ? 3 : Math.max(kind.tiers ? 1 : 2, Math.round(kind.cards / (kind.layer === 2 ? 2 : 15)));
  return clumps.flatMap(({ at, half, inner }, c) => {
    const flowers = kind.second !== undefined && hash(c, kind.clumps, 5) < kind.share;
    return Array.from({ length: inner ? Math.ceil(count * 0.6) : count }, (_, i) => {
      // Mostly on the skin of the clump, which keeps it from reading as a solid and leaves holes to the sky.
      const y = 1 - (2 * (i + 0.5)) / count;
      const ring = Math.sqrt(1 - y * y);
      const d = [Math.cos(i * TURN + c) * ring, y, Math.sin(i * TURN + c) * ring];
      // A few sprays stand well out of their clump, and keep its outline from reading as a cut edge.
      const deep = fine ? 0.35 + 0.75 * Math.sqrt(draw()) + (draw() < 0.08 ? 0.45 : 0) : 0.6;
      const p = [at[0] + d[0] * half[0] * deep, at[1] + d[1] * half[1] * deep, at[2] + d[2] * half[2] * deep];
      const out = unit(add(unit(add(p, middle, -1)), d, 0.8));
      const facing = kind.tiers || kind.flat || kind.layer === 2 ? unit([out[0] * 0.35, 1, out[2] * 0.35]) : unit([out[0], out[1] + 0.5, out[2]]);
      const sky = Math.min(1, 0.42 + 0.3 * deep + 0.24 * Math.max(0, out[1]) + 0.1 * Math.max(0, d[1]));
      // The far mesh stands fewer, larger cards where the near one has many, and covers as much.
      const size = fine ? kind.leaf * (inner ? 0.9 : 1) : Math.max(half[0], kind.leaf) * (kind.layer === 2 ? 1.3 : kind.stems ? 1.15 : 0.95);
      return card(p, facing, size, flowers && d[1] > -0.2 && deep > 0.7 ? 2 : 1, sky, draw, kind.layer === 0 || kind.layer === 3);
    }).flat();
  });
};

// A tree or a shrub, near (fine) or as drawn farther off, the same clumps on the same limbs in both.
// Nine numbers per corner. Wood: place, normal, how far round (0 to 0.4), the radius and how far along the limb in metres.
// Cards: place, facing, the drawing and its own number, and the corner from -1 to 1.
export const treeShape = (variant, fine) => {
  const kind = SPECIES[variant];
  const draw = drawsFrom(variant * 101 + 3);
  const clumps = crown(kind, draw);
  const trunk = kind.stems ? null : trunkOf(kind, draw, fine ? 14 : 5, fine);
  const roots = fine && trunk ? rootsOf(kind, draw, trunk) : [];
  // A clump closes over the end of the stem, or it would stick out of an open crown as a cut post.
  if (trunk && !kind.tiers) {
    const top = trunk.at(kind.tall * (kind.fork + 0.2));
    clumps.push({ at: top, half: [kind.radius * 0.28, kind.tall * 0.06, kind.radius * 0.28], from: kind.tall * kind.fork, inner: 0 });
  }
  // A few boughs leave the trunk, each at its own height and toward its own clump.
  const boughs = trunk && !kind.tiers ? clumps.slice(0, kind.boughs).map(({ at, from }) => {
    const r = trunk.girth(from) * 0.52;
    return { at, r, path: bough(trunk.at(from), at, r, r * 0.12, fine ? 6 : 2, draw, 0.65) };
  }) : [];
  const wood = kind.stems
    ? Array.from({ length: fine ? kind.stems : 4 }, (_, k) => {
      const tip = clumps[(k * 5) % clumps.length].at;
      // Farther off the stems stop inside the leaves, or they would show as sticks.
      const end = fine ? tip : tip.map((c) => c * 0.7);
      return limb(bough([tip[0] * 0.15, -0.1, tip[2] * 0.15], end, kind.trunk, kind.trunk * 0.4, 3, draw), fine ? 5 : 3);
    }).flat()
    : kind.tiers ? clumps.flatMap(({ at, from }, c) => {
      if (!fine && c % 6) return [];
      const r = trunk.girth(from) * 0.3;
      return limb(bough(trunk.at(from), at, r, r * 0.12, fine ? 5 : 2, draw, 0.1), fine ? 7 : 3);
    })
      : [...boughs.flatMap(({ path }) => limb(path, fine ? 7 : 3)), ...clumps.slice(fine ? kind.boughs : clumps.length).flatMap(({ at }) => {
        // The other clumps hang on short forks of the nearest bough, or their limbs would cross each other like a lattice.
        const far = (p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
        const forks = boughs.flatMap((b) => b.path.slice(1, -1).map((p, k) => ({ p, k, r: b.r })));
        const near = forks.reduce((best, f) => (far(f.p) < far(best.p) ? f : best));
        return limb(bough(near.p.slice(0, 3), at, near.p[3] * 0.6, 0.015, 3, draw, 0.4), 5);
      })];
  const twigs = fine && !kind.stems ? clumps.flatMap(({ at, half }) => Array.from({ length: kind.tiers ? 2 : 4 }, (_, i) => {
    const a = i * TURN + at[0];
    return limb(bough(add(at, [0, -half[1] * 0.3, 0]), add(at, [Math.cos(a) * half[0] * 0.85, (draw() - 0.3) * half[1], Math.sin(a) * half[2] * 0.85]), 0.035, 0.008, 2, draw), 3);
  }).flat()) : [];
  // Every trunk has its bed, which the shader draws only round a listed tree: the forest has no paving to lift.
  const soil = fine && trunk ? soilOf(kind, draw) : [];
  const points = [...soil, ...(trunk?.wood ?? []), ...roots, ...wood, ...twigs, ...leavesOf(kind, clumps, draw, fine)];
  const made = Float32Array.from(points);
  for (let i = 0; i < made.length; i += 9) {
    made[i] /= kind.radius;
    made[i + 1] /= kind.tall;
    made[i + 2] /= kind.radius;
    // Wood keeps its radius and length in metres, for the grain of the bark.
  }
  return made;
};

const CELL = 8;

// Cells of the planting grid whose tree would stand in a river (255) or in a street or house (128).
// Cells of a mapped forest hold WOODS, below anything else, so a road or a house in it still keeps its trees off.
export const WOODS = 40;
// Where the tree of a cell of the planting grid stands.
export const planting = (i, j) => [(i + 0.15 + 0.7 * hash(i, j, 1)) * CELL, (j + 0.15 + 0.7 * hash(i, j, 2)) * CELL];
export const takenCells = ({ width, depth, buildings, roads, streams, clear = [], woods = [] }) => {
  const [cols, rows] = [Math.ceil(width / CELL), Math.ceil(depth / CELL)];
  const cells = new Uint8Array(cols * rows);
  const [sx, sz] = [width / 65535, depth / 65535];
  // Cells a road of a known year takes only from then, as lotPatches puts them in.
  const later = new Map();
  const take = (i, j, value, from) => {
    const k = j * cols + i;
    if (from) later.set(k, Math.min(from, later.get(k) ?? from));
    else cells[k] = value;
  };
  const mark = (x0, z0, x1, z1, value, covers, from = 0) => {
    for (let j = Math.max(0, Math.floor(z0 / CELL)); j <= Math.min(rows - 1, Math.floor(z1 / CELL)); j++) {
      for (let i = Math.max(0, Math.floor(x0 / CELL)); i <= Math.min(cols - 1, Math.floor(x1 / CELL)); i++) {
        if (cells[j * cols + i] < value && covers(...planting(i, j))) take(i, j, value, from);
      }
    }
  };
  woods.forEach((rings) => {
    const all = rings.flat();
    const inside = (x, z) => rings.reduce((odd, ring) => ring.reduce((o, [ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length];
      return (az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !o : o;
    }, odd), false);
    mark(Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1])), WOODS, inside);
  });
  [[roads, 128, 1], [streams, 255, 0.8]].forEach(([ways, value, rim]) => {
    for (let k = 0; k < ways.length; k += 6) {
      const [ax, az, bx, bz, r] = [ways[k] * sx, ways[k + 1] * sz, ways[k + 2] * sx, ways[k + 3] * sz, (ways === roads ? broadOf(ways[k + 4]) : ways[k + 4]) / 200 + rim];
      const [dx, dz] = [bx - ax, bz - az];
      const size = dx * dx + dz * dz || 1;
      mark(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, value, (x, z) => {
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / size));
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < r;
      }, ways === roads ? ways[k + 5] : 0);
    }
  });
  for (let k = 0; k < buildings.length; k += 8) {
    const [cx, cz, r] = [buildings[k] * sx, buildings[k + 1] * sz, Math.hypot(buildings[k + 2], buildings[k + 3]) / 200 + 0.5];
    mark(cx - r, cz - r, cx + r, cz + r, 128, (x, z) => Math.hypot(x - cx, z - cz) < r);
  }
  clear.forEach(({ x, z, clear: r }) => mark(x - r, z - r, x + r, z + r, 128, (a, b) => Math.hypot(a - x, b - z) < r));
  return { cells, cols, rows, later };
};

// How many stretches of road around the viewer the young plants of the forest floor are held off.
export const LANES = 48;
// The stretches of road of the map within reach of a place, nearest first: their ends, and half their width with a margin
// for the leaves. The planting grid is too coarse for plants a few steps apart, so these go to the shader as they are.
export const lanesNear = (roads, { width, depth }, [x, z], reach, year = Infinity) => {
  const [sx, sz] = [width / 65535, depth / 65535];
  const found = [];
  for (const k of stretchesNear(roads, sx, sz, x, z, reach + VERGE + 40)) {
    const [ax, az, bx, bz] = [roads[k] * sx, roads[k + 1] * sz, roads[k + 2] * sx, roads[k + 3] * sz];
    if (roads[k + 5] > year) continue;
    const half = broadOf(roads[k + 4]) / 200 + VERGE;
    const away = offStretch(x, z, ax, az, bx, bz) - half;
    if (away < reach) found.push({ away, ends: [ax, az, bx, bz], half });
  }
  found.sort((a, b) => a.away - b.away);
  const [ends, halves] = [new Float32Array(LANES * 4), new Float32Array(LANES).fill(-1)];
  found.slice(0, LANES).forEach((lane, i) => {
    ends.set(lane.ends, i * 4);
    halves[i] = lane.half;
  });
  return { ends, halves };
};
const VERGE = 1.2;
// The map has tens of thousands of stretches and the list is asked for while walking, so each is filed once under the cells of
// its box, and only the cells around the place are read.
const FILE = 64;
const filed = new WeakMap();
const stretchesNear = (roads, sx, sz, x, z, reach) => {
  if (!filed.has(roads)) {
    const cells = new Map();
    for (let k = 0; k < roads.length; k += 6) {
      const xs = [roads[k] * sx, roads[k + 2] * sx];
      const zs = [roads[k + 1] * sz, roads[k + 3] * sz];
      for (let i = Math.floor(Math.min(...xs) / FILE); i <= Math.floor(Math.max(...xs) / FILE); i++) {
        for (let j = Math.floor(Math.min(...zs) / FILE); j <= Math.floor(Math.max(...zs) / FILE); j++) {
          const key = `${i} ${j}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(k);
        }
      }
    }
    filed.set(roads, cells);
  }
  const found = new Set();
  for (let i = Math.floor((x - reach) / FILE); i <= Math.floor((x + reach) / FILE); i++) {
    for (let j = Math.floor((z - reach) / FILE); j <= Math.floor((z + reach) / FILE); j++) filed.get(roads).get(`${i} ${j}`)?.forEach((k) => found.add(k));
  }
  return found;
};
const offStretch = (x, z, ax, az, bx, bz) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
// Whether a place is on one of those stretches, as the shader decides it.
export const onLane = ({ ends, halves }, x, z) => halves.some((half, i) => half >= 0 && offStretch(x, z, ...ends.subarray(i * 4, i * 4 + 4)) < half);

// The rectangle of the grid around each lot of a street, as it reads before the first year of the lots and from each of their
// years on. Made once, so that crossing a year sends a few cells and not the whole grid, which takes a third of a second to rebuild.
export const lotPatches = ({ cells, cols, rows, later = new Map() }, circles) => {
  const years = [...new Set([...circles.map((c) => c.from), ...later.values()])].sort((a, b) => a - b);
  const states = [-Infinity, ...years];
  const span = (at, reach, last) => [Math.max(0, Math.floor((at - reach) / CELL)), Math.min(last, Math.floor((at + reach) / CELL))];
  // The cells of the dated roads go up in squares of the grid, as they run across the whole city. A square is the grid as it
  // was, with its few dated cells set: nothing is worked out for the rest of it, as this runs while the city opens.
  const squares = new Map();
  later.forEach((from, k) => {
    const id = Math.floor(Math.floor(k / cols) / SQUARE) * cols + Math.floor((k % cols) / SQUARE);
    if (!squares.has(id)) squares.set(id, []);
    squares.get(id).push([k, from]);
  });
  const roads = [...squares].map(([id, dated]) => {
    const [left, top] = [(id % cols) * SQUARE, Math.floor(id / cols) * SQUARE];
    const [width, height] = [Math.min(SQUARE, cols - left), Math.min(SQUARE, rows - top)];
    const base = new Uint8Array(width * height);
    for (let j = 0; j < height; j++) base.set(cells.subarray((top + j) * cols + left, (top + j) * cols + left + width), j * width);
    let held = base, after = -Infinity;
    const data = states.map((year) => {
      const due = dated.filter(([, from]) => from > after && from <= year);
      after = year;
      if (!due.length) return held;
      held = held.slice();
      due.forEach(([k]) => {
        const i = (Math.floor(k / cols) - top) * width + (k % cols) - left;
        held[i] = Math.max(held[i], 128);
      });
      return held;
    });
    return { left, top, width, height, data, roads: true };
  });
  // Lots overlap, each other and the roads, so each rectangle holds what everything near it takes. They go up after the squares.
  let worked = 0;
  const lots = circles.flatMap(({ x, z, clear }) => {
    const [[left, right], [top, bottom]] = [span(x, clear, cols - 1), span(z, clear, rows - 1)];
    const [width, height] = [right - left + 1, bottom - top + 1];
    if (width < 1 || height < 1) return [];
    const near = circles.filter((c) => Math.abs(c.x - x) < c.clear + clear + CELL && Math.abs(c.z - z) < c.clear + clear + CELL);
    worked += width * height;
    const data = states.map((year) => Uint8Array.from({ length: width * height }, (_, k) => {
      const [i, j] = [left + (k % width), top + Math.floor(k / width)];
      const [px, pz] = planting(i, j);
      const taken = later.get(j * cols + i) <= year || near.some((c) => year >= c.from && Math.hypot(px - c.x, pz - c.z) < c.clear);
      return Math.max(cells[j * cols + i], taken ? 128 : 0);
    }));
    // A year that changes nothing here keeps the array of the one before.
    data.forEach((state, n) => { if (n && state.every((v, k) => v === data[n - 1][k])) data[n] = data[n - 1]; });
    return [{ left, top, width, height, data }];
  });
  // worked: the cells whose planting was looked at.
  return { years, patches: [...roads, ...lots], worked };
};
const SQUARE = 32;

// The patches to send again from one state to another, in their order. A square of the dated roads holds nothing of the lots,
// so a lot over one that is sent goes up again after it.
export const changedPatches = (patches, from, to) => {
  const squares = [];
  return patches.filter((p) => {
    const differs = p.data[from] !== p.data[to];
    if (p.roads) {
      if (differs) squares.push(p);
      return differs;
    }
    return differs || squares.some((q) => p.left < q.left + q.width && q.left < p.left + p.width && p.top < q.top + q.height && q.top < p.top + p.height);
  });
};

// Sprigs drawn once, one square for each kind, in the order of SPECIES' layers.
export const sprigs = (size) => {
  const luck = (i, c) => hash(i, 7, c);
  const draw = (fill) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [size, size];
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.scale(size / 2, size / 2);
    pen.translate(1, 1);
    const stroke = (x0, y0, x1, y1, width, [r, g, b]) => {
      pen.strokeStyle = `rgb(${r},${g},${b})`;
      pen.lineWidth = width;
      pen.beginPath();
      pen.moveTo(x0, y0);
      pen.lineTo(x1, y1);
      pen.stroke();
    };
    // One blade from its stalk at (x, y). An obovate one is narrow there and widest near the tip.
    fill((x, y, turn, long, wide, [r, g, b], full = 0.5, obovate = false) => {
      const tone = (k) => `rgb(${[r, g, b].map((c) => Math.min(255, Math.round(c * k))).join()})`;
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      const side = (s) => {
        pen.beginPath();
        pen.moveTo(0, 0);
        if (obovate) pen.bezierCurveTo(long * 0.36, s * wide * 0.08, long * 1.08, s * wide * 0.95, long, 0);
        else pen.bezierCurveTo(long * full * 0.5, s * wide * 0.75, long * full * 1.2, s * wide * 0.75, long, 0);
        pen.closePath();
        pen.fill();
      };
      pen.fillStyle = tone(1);
      side(1);
      pen.fillStyle = tone(0.84);
      side(-1);
      pen.strokeStyle = tone(1.22);
      pen.lineWidth = Math.max(0.006, wide * 0.07);
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.lineTo(long * 0.94, 0);
      pen.stroke();
      pen.lineWidth /= 2.5;
      for (let v = 1; v < 6; v++) [-1, 1].forEach((s) => {
        pen.beginPath();
        pen.moveTo(long * v * 0.15, 0);
        pen.lineTo(long * (v * 0.15 + 0.1), s * wide * 0.3);
        pen.stroke();
      });
      pen.restore();
    }, stroke);
    return canvas;
  };
  const gray = (v) => [v, v, v];
  return [
    // Uneven bunches off center, or every card of a crown would draw the same round pompom.
    draw((leaf, stroke) => {
      for (let k = 0; k < 9; k++) {
        const [bx, by] = [(luck(k, 41) - 0.5) * 1.3, (luck(k, 42) - 0.5) * 1.1];
        const reach = 0.14 + 0.2 * luck(k, 43);
        stroke(0, 0, bx, by, 0.018, gray(68));
        for (let i = 0; i < 19; i++) {
          const n = k * 20 + i;
          const [turn, away] = [i * TURN + k, reach * Math.sqrt((i + 0.5) / 19)];
          leaf(bx + Math.cos(turn) * away, by + Math.sin(turn) * away, turn + (luck(n, 1) - 0.5) * 2.4, 0.13 + 0.07 * luck(n, 2), 0.06 + 0.03 * luck(n, 3), gray(125 + 95 * luck(n, 4)));
        }
      }
    }),
    draw((leaf, stroke) => {
      // Sea almond: rosettes of five to nine long blades at the ends of their twigs, with sky between, a few of them old
      // and turned yellow, then red.
      const old = (n, v) => (n === 22 ? [200, 85, 55] : n === 61 ? [165, 150, 45] : gray(v));
      // Each rosette is seen at a slant of its own, or its blades would make a wheel.
      [[-0.45, -0.34, 6], [0.43, -0.32, 5], [-0.02, 0.02, 7], [-0.4, 0.4, 5], [0.42, 0.38, 6]].forEach(([x, y, count], k) => {
        stroke(0, 0, x, y, 0.024, gray(62));
        for (let i = 0; i < count; i++) {
          const n = k * 20 + i;
          const turn = (i / count) * Math.PI * 2 + k + 0.9 * (luck(n, 4) - 0.5);
          const tilt = k * 2.3;
          const [cos_, sin_] = [Math.cos(turn - tilt), Math.sin(turn - tilt) * 0.55];
          const seen = tilt + Math.atan2(sin_, cos_);
          const long = (0.34 + 0.2 * luck(n, 1)) * (0.45 + 0.55 * Math.hypot(cos_, sin_));
          const [ex, ey] = [x + Math.cos(seen) * 0.04, y + Math.sin(seen) * 0.04];
          stroke(x, y, ex, ey, 0.014, gray(80));
          leaf(ex, ey, seen, long, long * (0.56 + 0.14 * luck(n, 5)), old(n, 100 + 145 * luck(n, 3)), 0.95, true);
        }
      });
      // And single leaves along the twigs.
      for (let i = 0; i < 5; i++) leaf((luck(i, 6) - 0.5) * 0.9, (luck(i, 7) - 0.5) * 0.9, i * TURN, 0.3, 0.17, gray(95 + 90 * luck(i, 8)), 0.95, true);
    }),
    draw((leaf) => {
      for (let i = 0; i < 10; i++) leaf(0, 0, (i / 10) * Math.PI * 2 + 0.2 * luck(i, 1), 0.82 + 0.15 * luck(i, 2), 0.36, gray(160 + 60 * luck(i, 3)), 0.85);
    }),
    draw((leaf, stroke) => {
      // Twigs of uneven length from uneven places, with leaves along them and open sky between.
      for (let k = 0; k < 11; k++) {
        const a = k * TURN + 1.6 * (luck(k, 20) - 0.5);
        const [bx, by] = [(luck(k, 26) - 0.5) * 0.7, (luck(k, 27) - 0.5) * 0.5];
        const long = 0.2 + 0.6 * luck(k, 21);
        const [ex, ey] = [bx + Math.cos(a) * long, (by + Math.sin(a) * long) * 0.85];
        stroke(bx * 0.4, by * 0.4, ex, ey, 0.022, gray(70));
        const count = 4 + Math.round(long * 11);
        for (let i = 0; i < count; i++) {
          const n = k * 16 + i;
          const t = (i + 0.8 * luck(n, 28)) / count;
          const side = i % 2 ? 1 : -1;
          leaf(bx + (ex - bx) * t, by + (ey - by) * t, a + side * (0.5 + 0.9 * luck(n, 22)), 0.14 + 0.1 * luck(n, 23), 0.085 + 0.04 * luck(n, 24), gray(118 + 110 * luck(n, 25)), 0.75);
        }
      }
    }),
    draw((leaf, stroke) => {
      for (let i = 0; i < 26; i++) {
        const [turn, away] = [i * TURN, 0.72 * Math.sqrt((i + 0.5) / 26)];
        leaf(Math.cos(turn) * away, Math.sin(turn) * away, turn + luck(i, 31), 0.24, 0.1, gray(105 + 70 * luck(i, 32)), 0.7);
      }
      for (let k = 0; k < 17; k++) {
        const [turn, away] = [k * TURN + 1, 0.7 * Math.sqrt((k + 0.5) / 17)];
        const [x, y] = [Math.cos(turn) * away, Math.sin(turn) * away];
        const tone = luck(k, 33) < 0.72 ? [226, 80, 168] : [240, 196, 225];
        for (let i = 0; i < 5; i++) leaf(x, y, (i / 5) * Math.PI * 2 + luck(k, 34) * 3, 0.13 + 0.03 * luck(k, 35), 0.11, tone, 0.95);
        stroke(x - 0.012, y, x + 0.012, y, 0.026, [250, 220, 90]);
      }
    }),
    // A crown seen from far off: fine grain, in lumps lighter and darker, with a ragged edge.
    draw((leaf) => {
      for (let k = 0; k < 24; k++) {
        const [turn, away] = [k * TURN, 0.72 * Math.sqrt((k + 0.5) / 24)];
        const [bx, by] = [Math.cos(turn) * away + (luck(k, 51) - 0.5) * 0.2, Math.sin(turn) * away + (luck(k, 52) - 0.5) * 0.2];
        const reach = 0.13 + 0.14 * luck(k, 53);
        const tone = 110 + 120 * luck(k, 54);
        for (let i = 0; i < 28; i++) {
          const n = k * 32 + i;
          const [spin, out] = [i * TURN + k, reach * Math.sqrt((i + 0.5) / 28)];
          leaf(bx + Math.cos(spin) * out, by + Math.sin(spin) * out, spin + luck(n, 55) * 2, 0.085 + 0.04 * luck(n, 56), 0.055, gray(tone - 22 + 44 * luck(n, 57)));
        }
      }
    }),
    // Long narrow blades from a few uneven places, as of gingers and young palms.
    draw((leaf) => {
      [[-0.3, 0.55, 9], [0.28, 0.4, 8], [0.02, 0.1, 7]].forEach(([x, y, count], k) => {
        for (let i = 0; i < count; i++) {
          const n = k * 20 + i;
          const turn = -Math.PI / 2 + ((i + 0.5) / count - 0.5) * 3.8 + 0.3 * (luck(n, 30) - 0.5);
          leaf(x, y, turn, 0.55 + 0.35 * luck(n, 31), 0.09 + 0.05 * luck(n, 32), gray(115 + 110 * luck(n, 33)), 0.55);
        }
      });
    }),
    // A few broad paddles, each at its own slant.
    draw((leaf) => {
      [[-0.1, 0.75, -2.2], [0.05, 0.7, -1.0], [-0.05, 0.3, -2.9], [0.1, 0.25, -0.25], [0, 0.05, -1.65], [0.15, 0.6, 0.35]].forEach(([x, y, turn], i) => {
        leaf(x, y, turn + 0.3 * (luck(i, 40) - 0.5), 0.6 + 0.22 * luck(i, 41), 0.34 + 0.12 * luck(i, 42), gray(125 + 100 * luck(i, 43)), 0.8);
      });
    }),
    // Countless small narrow leaves on fine drooping twigs, as of the light tree beside the creek in Tabatinga.
    draw((leaf, stroke) => {
      for (let k = 0; k < 26; k++) {
        const [turn, away] = [k * TURN, 0.68 * Math.sqrt((k + 0.5) / 26)];
        const [bx, by] = [Math.cos(turn) * away, Math.sin(turn) * away];
        const a = turn + 1.8 * (luck(k, 61) - 0.5);
        const [ex, ey] = [bx + Math.cos(a) * 0.24, by + Math.sin(a) * 0.2 + 0.06];
        stroke(bx, by, ex, ey, 0.009, gray(72));
        for (let i = 0; i < 17; i++) {
          const n = k * 24 + i;
          const t = i / 16;
          leaf(bx + (ex - bx) * t, by + (ey - by) * t, a + (i % 2 ? 1 : -1) * (0.5 + 0.8 * luck(n, 62)), 0.09 + 0.05 * luck(n, 63), 0.034, gray(120 + 125 * luck(n, 64)), 0.6);
        }
      }
    }),
  ];
};
