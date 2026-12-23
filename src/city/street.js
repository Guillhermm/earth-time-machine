// Parts of one stretch of street, listed item by item in landmarks.json and drawn as one mesh: x east, z south, y above the ground
// under each corner. A role in the fourth number of a paint asks the landmark shader for a surface, and its fraction, in 64ths, is
// how high the wall goes, so that the shader can stain it under its eaves.
import { FLEET } from './boats.js';
import { DETAIL, DETAIL_ROLE, LIGHTENS } from './detail.js';
import { blob, box, ears, plain, quad, rod, tri, turned } from './shapes.js';

export const LAWN_ROLE = 8;
export const SURFACE = { pavers: 9, concrete: 10, sand: 11, corrugated: 12, planks: 13, painted: 14, blocks: 15, cobbles: DETAIL_ROLE.cobbles, soil: DETAIL_ROLE.concrete };
// flat is the plain color, with no surface.
const paint = (color, surface = 'flat', top = 0) => {
  if (surface === 'flat') return [...color, 0];
  // Grass takes the lawn the landmark shader already draws, so that it matches the other lawns and ignores the color.
  if (surface === 'lawn') return [...color, LAWN_ROLE];
  if (!Object.hasOwn(SURFACE, surface)) throw new Error(`No surface called ${surface}`);
  return [...color, SURFACE[surface] + Math.min(top, 16) / 64];
};

const WHITE = plain([0.88, 0.88, 0.85]);
const WOOD = plain([0.33, 0.22, 0.14]);
const LEAF = plain([0.14, 0.26, 0.10]);
const POLE = plain([0.20, 0.16, 0.13]);
const CONCRETE_POLE = plain([0.66, 0.65, 0.61]);
const STEEL = plain([0.55, 0.57, 0.58]);
const DARK = plain([0.07, 0.07, 0.08]);
const GLASS = plain([0.17, 0.29, 0.34]);
const YELLOW = plain([0.85, 0.66, 0.16]);
const RED = plain([0.68, 0.09, 0.08]);

const along = ([ax, az], [bx, bz]) => {
  const long = Math.hypot(bx - ax, bz - az);
  return { long, dir: [(bx - ax) / long, (bz - az) / long] };
};
// Points every so many meters along a path.
const spots = (path, every, from = 0) => {
  const out = [];
  let due = from;
  path.slice(1).forEach((b, i) => {
    const { long, dir } = along(path[i], b);
    for (; due <= long; due += every) out.push({ x: path[i][0] + dir[0] * due, z: path[i][1] + dir[1] * due, dir });
    due -= long;
  });
  return out;
};
const wound = (ring) => (ring.reduce((sum, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * z; }, 0) > 0 ? ring : [...ring].reverse());
const up = (a, b, c, paint_) => [a, b, c].flatMap(([x, y, z]) => [x, y, z, 0, 1, 0, ...paint_]);
// Cut small enough to follow the ground under it.
const laid = (a, b, c, y, coat) => {
  const sides = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ long: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q, r }));
  const { long, p, q, r } = sides.reduce((x, s) => (s.long > x.long ? s : x));
  if (long <= 4) return up([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], coat);
  const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  return [...laid(p, mid, r, y, coat), ...laid(mid, q, r, y, coat)];
};
// Bare ground has no ruled edge: each side is cut every couple of meters and pushed in or out by up to ragged meters.
const frayed = (ring, ragged) => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length];
  const { long, dir } = along(a, b);
  const n = Math.max(1, Math.round(long / 2));
  return Array.from({ length: n }, (_, k) => {
    const off = k ? ragged * Math.sin(k * 12.9 + i * 78.2) : 0;
    return [a[0] + dir[0] * long * (k / n) - dir[1] * off, a[1] + dir[1] * long * (k / n) + dir[0] * off];
  });
});
const patch = (ring, y, coat) => ears(wound(ring)).flatMap(([a, b, c]) => laid(a, b, c, y, coat));
// A path widened into a band, its corners mitered.
const banks = (path, half) => path.map((p, i) => {
  const [a, b] = [along(path[Math.max(0, i - 1)], path[Math.max(1, i)]).dir, along(path[Math.min(i, path.length - 2)], path[Math.min(i + 1, path.length - 1)]).dir];
  const n = [-(a[1] + b[1]), a[0] + b[0]];
  const l = Math.hypot(...n) || 1;
  const k = half / Math.max(0.5, (-a[1] * n[0] + a[0] * n[1]) / l) / l;
  return [[p[0] + n[0] * k, p[1] + n[1] * k], [p[0] - n[0] * k, p[1] - n[1] * k]];
});
const ribbon = (path, width, y, coat) => {
  const edge = banks(path, width / 2);
  return edge.slice(1).flatMap(([l, r], i) => [...laid(edge[i][0], l, r, y, coat), ...laid(edge[i][0], r, edge[i][1], y, coat)]);
};

// A wall from a to b, facing either way.
const face = ([ax, az], [bx, bz], low, high, coat) => quad([ax, low, az], [bx, low, bz], [bx, high, bz], [ax, high, az], coat);
// A box set along a to b: from s0 to s1 meters of it, out meters to its left and deep to its right.
const slice = (a, b, s0, s1, out, deep, low, high, coat) => {
  const { dir } = along(a, b);
  const parts = box([s0, low, -out], [s1, high, deep], coat);
  return turned(parts, dir[0], dir[1], a[0], a[1]);
};

const shed = ({ path, tall, color, roof, surface = 'corrugated', details = [] }) => {
  const ring = wound(path);
  const coat = paint(color, surface, tall);
  const walls = ring.flatMap((a, i) => face(a, ring[(i + 1) % ring.length], -1, tall, coat));
  const cap = ears(ring).flatMap(([a, b, c]) => up([a[0], tall, a[1]], [b[0], tall, b[1]], [c[0], tall, c[1]], paint(roof, 'corrugated')));
  // Doors, bands and ribbed panels stand just proud of a wall, given along the side from path[from] to path[from + 1].
  // The inside of a ring wound this way is to the right of the walk.
  const [out, deep] = ring === path ? [0.08, -0.01] : [-0.01, 0.08];
  const extra = details.flatMap(({ from, at, wide, low, high, color: own, surface: kind }) => slice(path[from], path[(from + 1) % path.length], at, at + wide, out, deep, low, high, paint(own, kind, tall)));
  return [...walls, ...cap, ...extra];
};

// The two slopes of a roof over the flat top of a shed, from one end of the ridge to the other, with its gable ends.
const gable = ({ path: [a, b], half, tall, rise, color }) => {
  const { dir } = along(a, b);
  const coat = paint(color, 'corrugated', tall + rise);
  const at = ([x, z], side, y) => [x - dir[1] * half * side, y, z + dir[0] * half * side];
  return [-1, 1].flatMap((side) => [
    ...quad(at(a, side, tall), at(b, side, tall), at(b, 0, tall + rise), at(a, 0, tall + rise), coat),
    ...[a, b].flatMap((end) => tri(at(end, side, tall), at(end, 0, tall), at(end, 0, tall + rise), coat)),
  ]).concat(rod([[a[0], tall + rise, a[1], 0.16], [b[0], tall + rise, b[1], 0.16]], 4, plain([0.72, 0.72, 0.70])));
};

const panel = ({ path: [a, b], low = 0, high, thick = 0.36, color, surface }) => slice(a, b, 0, along(a, b).long, thick / 2, thick / 2, low, high, paint(color, surface, high));

// An open shed: a roof on posts before a back wall.
const lean = ({ path: [a, b], deep, tall, color, roof = [0.50, 0.50, 0.48], out = 0.5 }) => {
  const { long } = along(a, b);
  return [
    ...slice(a, b, 0, long, out, deep, tall, tall + 0.2, paint(roof, 'corrugated')),
    ...slice(a, b, 0, long, -(deep - 0.1), deep + 0.1, -1, tall, paint(color, 'corrugated', tall)),
    ...[0.15, long / 2, long - 0.15].flatMap((s) => slice(a, b, s - 0.07, s + 0.07, out - 0.3, 0.45 - out, -0.5, tall, STEEL)),
  ];
};

// An open timber frame: posts left as they grew, two plank rails, a plank floor and a low counter at the back. The sea shows through.
const kiosk = ({ a, b, long, deep, tall, color }) => {
  // The rails, the floor and the counter are the same timber, each a shade darker.
  const shade = (k) => paint(color.map((v) => v * k), 'planks');
  const rail = (s0, s1, out, back, y) => slice(a, b, s0, s1, out, back, y, y + 0.14, shade(0.9));
  const posts_ = Array.from({ length: 5 }, (_, i) => (i * (long - 0.14)) / 4);
  return [
    ...posts_.flatMap((s) => [...slice(a, b, s, s + 0.14, 0, 0.14, -0.2, tall, plain(color)), ...slice(a, b, s, s + 0.14, -(deep - 0.14), deep, -0.2, tall, plain(color))]),
    ...[0.45, 1.0].flatMap((y) => [...rail(0, long, 0.04, 0.03, y), ...rail(0, long, -(deep - 0.03), deep + 0.04, y)]),
    ...[0.02, long - 0.1].flatMap((s) => rail(s, s + 0.08, 0, deep, 1.0)),
    ...slice(a, b, 0, long, 0, deep, -0.3, 0.16, shade(0.78)),
    ...slice(a, b, 0.5, long * 0.6, -(deep - 0.8), deep - 0.25, 0.16, 1.05, shade(0.68)),
  ];
};

const POST_WOOD = plain([0.66, 0.50, 0.30]);
// A hut with its front from a to b, the back to the right of that walk. plank and white are closed, kiosk is open.
const hut = ({ path: [a, b], deep, tall, color, look, sign }) => {
  const { long } = along(a, b);
  const roof = paint(look === 'kiosk' ? [0.45, 0.43, 0.40] : [0.52, 0.50, 0.47], 'corrugated');
  const top = slice(a, b, -0.25, long + 0.25, 0.55, deep + 0.3, tall, tall + 0.14, roof);
  const gable = slice(a, b, 0.1, long - 0.1, -0.5, deep - 0.5, tall + 0.14, tall + 0.34, roof);
  if (look === 'kiosk') return [...kiosk({ a, b, long, deep, tall, color }), ...top, ...gable];
  const body = slice(a, b, 0, long, 0, deep, -1, tall, paint(color, look === 'white' ? 'painted' : 'planks', tall));
  const front = [
    ...slice(a, b, long * 0.1, long * 0.1 + 0.9, 0.04, 0, 0, 2.05, look === 'white' ? GLASS : paint([0.45, 0.31, 0.17], 'planks')),
    ...[0.02, long - 0.14].flatMap((s) => slice(a, b, s, s + 0.12, 0.06, 0, -0.2, tall, look === 'white' ? WHITE : POST_WOOD)),
    ...(look === 'plank' ? slice(a, b, 0, long, 0.05, 0, 1.0, 1.12, POST_WOOD) : []),
  ];
  const board = sign ? slice(a, b, long * 0.42, long * 0.92, 0.1, 0, 1.35, 2.25, plain(sign)) : [];
  return [...body, ...top, ...gable, ...front, ...board];
};

// A roof of four slopes over a house, from one end of the ridge to the other: half is its reach to each side, and the ridge
// stops that far short of each end.
const hip = ({ path: [a, b], half, tall, rise, color }) => {
  const { dir, long } = along(a, b);
  const coat = paint(color, 'corrugated');
  const at = (s, side, y) => [a[0] + dir[0] * s - dir[1] * side, y, a[1] + dir[1] * s + dir[0] * side];
  const [r0, r1] = [at(Math.min(half, long / 2), 0, tall + rise), at(Math.max(long - half, long / 2), 0, tall + rise)];
  return [
    ...[-1, 1].flatMap((side) => quad(at(0, half * side, tall), at(long, half * side, tall), r1, r0, coat)),
    ...tri(at(0, -half, tall), at(0, half, tall), r0, coat), ...tri(at(long, -half, tall), at(long, half, tall), r1, coat),
  ];
};

// A thin roof jutting out from a wall that runs from a to b, out to the left of that walk, on posts or hung from the wall.
const canopy = ({ path: [a, b], out, tall, color, posts: held = false }) => {
  const { long } = along(a, b);
  return [
    ...slice(a, b, 0, long, out, 0, tall, tall + 0.1, paint(color, 'corrugated')),
    ...(held ? [0.05, long / 2, long - 0.15].flatMap((s) => slice(a, b, s, s + 0.1, out - 0.1, 0.2 - out, -0.3, tall, paint(color, 'painted'))) : []),
  ];
};

// Ribs lying across a wall from a to b, such as the slats of a roller shutter or boards nailed flat. The path lies just proud of it.
const slats = ({ path: [a, b], low = 0, high, every = 0.2, thick = 0.04, color }) => Array.from({ length: Math.floor((high - low) / every) },
  (_, i) => face(a, b, low + i * every, low + i * every + thick, plain(color))).flat();

// Razor wire in a coil along the top of a wall, at y.
const coil = ({ path, y, radius = 0.22 }) => spots(path, 0.09).map(({ x, z, dir }, i) => {
  const a = i * 1.1;
  return [x - dir[1] * radius * Math.cos(a), y + radius * Math.sin(a), z + dir[0] * radius * Math.cos(a), 0.008];
}).reduce((out, p, i, all) => (i ? [...out, ...quad(all[i - 1].slice(0, 3), p.slice(0, 3), [p[0], p[1] + 0.025, p[2]], [all[i - 1][0], all[i - 1][1] + 0.025, all[i - 1][2]], STEEL)] : out), []);

// The bus shelter of the seafront: a roof bent like a wave front over two posts, a panel behind and a bench. Its open side looks along turn.
const shelter = ({ path: [p], turn = 0, color }) => {
  const coat = paint(color, 'painted');
  const arc = [[-1.0, 2.0], [-0.95, 2.55], [-0.7, 2.9], [-0.2, 3.1], [0.5, 3.12], [1.1, 3.02]];
  return facing([
    ...arc.slice(1).flatMap(([x, y], i) => quad([arc[i][0], arc[i][1], -2.1], [x, y, -2.1], [x, y, 2.1], [arc[i][0], arc[i][1], 2.1], coat)),
    ...[-1.95, 1.85].flatMap((z) => box([-1.0, -0.3, z], [-0.88, 2.5, z + 0.1], coat)),
    ...box([-0.93, 0.7, -1.85], [-0.9, 2.1, 1.85], WHITE),
    ...box([-0.8, 0.45, -1.6], [-0.35, 0.52, 1.6], STEEL),
  ], turn, p);
};

// Two slatted bins of wood on one post.
const bins = ({ path: [p], turn = 0 }) => facing([
  ...box([-0.05, -0.2, -0.05], [0.05, 1.25, 0.05], DARK),
  ...[-0.55, 0.07].flatMap((z) => Array.from({ length: 5 }, (_, i) => box([0.18, 0.35, z + i * 0.1], [0.22, 1.15, z + i * 0.1 + 0.07], POST_WOOD)).flat()
    .concat(box([-0.2, 0.35, z], [0.18, 0.95, z + 0.47], WOOD))),
], turn, p);

// The yellow diamond that warns of a road hump, with no drawing on it.
const diamond = ({ path: [p], turn = 0 }) => facing([
  ...rod([[0, -0.3, 0, 0.035], [0, 2.3, 0, 0.035]], 6, STEEL),
  ...quad([0.04, 2.2, 0], [0.04, 2.6, 0.4], [0.04, 3.0, 0], [0.04, 2.6, -0.4], YELLOW),
], turn, p);

// Sand, gravel or earth tipped in a heap.
const pile = ({ path, radius = 1.6, tall = 0.9, color }) => path.flatMap(([x, z]) => blob([x, -0.1, z], [radius, tall, radius * 0.8], paint(color, 'sand'), 10, 5));

// Old tires painted and stacked as planters.
const tires = ({ path }) => path.flatMap(([x, z], i) => [RED, plain([0.16, 0.45, 0.30]), RED].slice(0, 2 + (i % 2))
  .flatMap((coat, k) => rod([[x, k * 0.24, z, 0.36], [x, k * 0.24 + 0.22, z, 0.36]], 9, coat)));

const curb = ({ path, wide = 0.25, high = 0.22, color = [0.70, 0.69, 0.64] }) => path.slice(1).flatMap((b, i) => slice(path[i], b, 0, along(path[i], b).long, wide / 2, wide / 2, -0.3, high, plain(color)));
const posts = ({ path, every = 1.4, color }) => spots(path, every).flatMap(({ x, z }) => [...box([x - 0.09, -0.2, z - 0.09], [x + 0.09, 0.85, z + 0.09], color ? plain(color) : WHITE)]);
const bollards = ({ path, every = 1.3 }) => spots(path, every).flatMap(({ x, z }) => rod([[x, -0.1, z, 0.07], [x, 0.8, z, 0.06]], 6, DARK));
// Where the shrubs of hedges and of tire planters stand, with their height and how far above the ground: they are drawn
// with the trees, leaf by leaf. Set a little off the line and uneven, so that a hedge does not read as a row of equals.
export const shrubbery = (items) => items.flatMap(({ kind, path, wide = 1.6, tall = 1.9 }) => {
  if (kind === 'tires') return path.map(([x, z], i) => [x, z, 0.55, (2 + (i % 2)) * 0.24]);
  if (kind !== 'hedge') return [];
  return spots(path, wide * 0.62).map(({ x, z }, i) => {
    const luck = (k) => (Math.abs(Math.sin((i + 1) * 12.9898 + k * 78.233)) * 43758.5453) % 1;
    return [x + wide * 0.3 * (luck(3) - 0.5), z + wide * 0.3 * (luck(4) - 0.5), tall * (0.78 + 0.22 * luck(2)), 0];
  });
});

const facing = (parts, turn, [x, z]) => {
  const a = (turn * Math.PI) / 180;
  return turned(parts, Math.sin(a), -Math.cos(a), x, z);
};
// Boards look along x before they are turned to their heading.
const board = ({ path: [p], turn = 0, wide = 2.4, tall = 1.7, low = 1.0, color = [0.10, 0.27, 0.62], face: front = [0.88, 0.88, 0.85] }) => facing([
  ...box([-0.05, low, -wide / 2], [0.05, low + tall, wide / 2], plain(color)),
  ...box([0.05, low + 0.12, -wide / 2 + 0.12], [0.07, low + tall - 0.45, wide / 2 - 0.12], plain(front)),
  ...[-1, 1].flatMap((s) => box([-0.06, -0.2, s * (wide / 2 - 0.15) - 0.05], [0.04, low, s * (wide / 2 - 0.15) + 0.05], STEEL)),
], turn, p);

// A wooden post hung with blank plates, and the round sign that forbids parking.
const signpost = ({ path: [p], turn = 0 }) => facing([
  ...rod([[0, -0.3, 0, 0.13], [0, 3.9, 0, 0.11]], 7, WOOD),
  ...[[3.35, 0.14, 0.95, WHITE], [2.65, 0.14, 0.95, WHITE], [3.0, -1.35, -0.2, plain([0.10, 0.09, 0.09])]].flatMap(([y, z0, z1, coat]) => box([-0.03, y, z0], [0.04, y + (z1 < 0 ? 0.95 : 0.55), z1], coat)),
], turn, p);
const noParking = ({ path: [p], turn = 0 }) => facing([
  ...rod([[0, -0.3, 0, 0.035], [0, 2.3, 0, 0.035]], 6, STEEL),
  ...Array.from({ length: 16 }, (_, i) => {
    const at = (k, r) => [0.05, 2.6 + r * Math.sin((k / 16) * Math.PI * 2), r * Math.cos((k / 16) * Math.PI * 2)];
    return [...quad(at(i, 0.36), at(i + 1, 0.36), at(i + 1, 0.28), at(i, 0.28), RED), ...tri([0.045, 2.6, 0], at(i, 0.3), at(i + 1, 0.3), WHITE)];
  }).flat(),
  ...rod([[0.065, 2.83, -0.23, 0.035], [0.065, 2.37, 0.23, 0.035]], 4, RED),
], turn, p);

// Poles in a row with their crossarms, the wires sagging from one to the next, and a curved lamp arm toward lamp, a compass heading.
const TALL = 10;
const ARMS = [TALL - 0.25, TALL - 1.6];
const WIRES = [[ARMS[0] + 0.12, -0.75], [ARMS[0] + 0.12, 0.75], [ARMS[1] + 0.12, -0.55], [ARMS[1] + 0.12, 0.55], [7.1, 0.05], [6.4, -0.05]];
const poles = ({ path, concrete = false }) => {
  const crossways = (i) => {
    const d = along(path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]).dir;
    return [-d[1], d[0]];
  };
  const stands = path.flatMap(([x, z, { lamp, base, transformer } = {}], i) => {
    const [nx, nz] = crossways(i);
    const post = concrete ? CONCRETE_POLE : POLE;
    const arm = lamp === undefined ? [] : facing([
      ...rod([[0, 8.0, 0, 0.05], [0.7, 8.8, 0, 0.045], [1.7, 9.2, 0, 0.045], [2.8, 9.25, 0, 0.04]], 5, STEEL),
      ...box([2.7, 9.12, -0.14], [3.25, 9.32, 0.14], CONCRETE_POLE),
    ], lamp, [x, z]);
    return [
      ...rod([[x, -0.5, z, 0.17], [x, TALL, z, 0.11]], 7, post),
      ...(base ? rod([[x, -0.3, z, 0.185], [x, 2.4, z, 0.165]], 7, YELLOW) : []),
      ...(concrete ? [] : ARMS.flatMap((y) => [
        ...rod([[x - nx * 0.85, y, z - nz * 0.85, 0.05], [x + nx * 0.85, y, z + nz * 0.85, 0.05]], 4, WOOD),
        ...[-0.75, -0.4, 0.4, 0.75].flatMap((s) => rod([[x + nx * s, y, z + nz * s, 0.035], [x + nx * s, y + 0.17, z + nz * s, 0.03]], 4, GLASS)),
      ])),
      ...arm,
      ...(transformer ? rod([[x + nz * 0.45, 7.3, z - nx * 0.45, 0.32], [x + nz * 0.45, 8.3, z - nx * 0.45, 0.32]], 8, CONCRETE_POLE) : []),
    ];
  });
  const wires = path.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = path[i];
    const [n, m] = [crossways(i), crossways(i + 1)];
    return (concrete ? WIRES.slice(4) : WIRES).flatMap(([y, s], w) => rod(Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return [ax + n[0] * s + (bx + m[0] * s - ax - n[0] * s) * t, y - (0.25 + 0.04 * w) * 4 * t * (1 - t), az + n[1] * s + (bz + m[1] * s - az - n[1] * s) * t, 0.012];
    }), 3, DARK));
  });
  return [...stands, ...wires];
};

const solid = (parts, hull) => parts.map((v, i) => {
  const at = i % 10;
  const surface = Math.floor(parts[i - at + 9]);
  if (at === 9) return 0;
  return at >= 6 && surface > 0 ? (surface === 5 ? [0.93, 0.93, 0.91] : hull)[at - 6] : v;
});
const wheel = (x, y, z, r, wide) => [...blob([x, y, z], [r, r, wide], DARK, 10, 5), ...blob([x, y, z], [r * 0.45, r * 0.45, wide * 1.15], STEEL, 8, 4)];
// A boat of the bay pulled up on its trailer. The light make of the fleet, painted here since this shader has no roles for it.
const boat = ({ path: [p], turn = 0, make = 'motorboat', color }) => facing([
  ...solid(FLEET[make](false), color).map((v, i) => (i % 10 === 1 ? v + 0.95 : v)),
  ...[-0.8, 0.8].flatMap((z) => [...box([-2.6, 0.42, z - 0.05], [2.2, 0.52, z + 0.05], STEEL), ...wheel(-0.7, 0.34, z * 1.35, 0.34, 0.12)]),
  ...rod([[2.2, 0.47, -0.8, 0.05], [3.9, 0.5, 0, 0.05], [2.2, 0.47, 0.8, 0.05]], 4, STEEL),
], turn, p);
const tractor = ({ path: [p], turn = 0 }) => facing([
  ...box([0.2, 0.65, -0.35], [1.75, 1.35, 0.35], RED), ...box([-1.0, 0.55, -0.45], [0.3, 0.95, 0.45], RED),
  ...box([-0.75, 0.95, -0.25], [-0.3, 1.35, 0.25], DARK), ...box([-0.95, 1.3, -0.25], [-0.8, 1.75, 0.25], DARK),
  ...rod([[0.35, 1.3, 0, 0.03], [0.0, 1.65, 0, 0.03]], 4, DARK), ...rod([[1.3, 1.3, 0.18, 0.05], [1.3, 2.2, 0.18, 0.04]], 6, DARK),
  ...[-0.8, 0.8].flatMap((z) => wheel(-0.65, 0.7, z, 0.7, 0.22)), ...[-0.62, 0.62].flatMap((z) => wheel(1.45, 0.38, z, 0.38, 0.14)),
], turn, p);

const rocks = ({ path }) => path.flatMap(([x, z], i) => blob([x, 0.15, z], [0.9 - 0.2 * (i % 2), 0.55, 0.6 + 0.2 * (i % 3)], plain([0.72, 0.70, 0.64]), 7, 4));

// Tables with a bench on each side, under the roof of an open shed.
const tables = ({ path }) => path.flatMap(([x, z]) => [
  ...box([x - 0.45, 0.72, z - 0.7], [x + 0.45, 0.78, z + 0.7], WHITE), ...box([x - 0.05, -0.1, z - 0.05], [x + 0.05, 0.72, z + 0.05], STEEL),
  ...[-0.75, 0.75].flatMap((s) => [...box([x + s - 0.15, 0.42, z - 0.7], [x + s + 0.15, 0.48, z + 0.7], WOOD), ...box([x + s - 0.04, -0.1, z - 0.04], [x + s + 0.04, 0.42, z + 0.04], STEEL)]),
]);

// Leaves scattered through a mass along the path: a loose bush, or with trimmed a clipped hedge. Each leaf is one small
// triangle, so that a mass reads as foliage and not as a ball; flower is the color a part of them takes on the upper side.
const foliage = ({ path, wide = 1.6, tall = 1.8, leaves = 110, size = 0.24, trimmed = false, flower }) => spots(path, wide * (trimmed ? 0.4 : 0.65)).flatMap(({ x, z, dir }, i) => {
  const luck = (k) => (Math.abs(Math.sin((i + 1) * 12.9898 + k * 78.233)) * 43758.5453) % 1;
  const high = tall * (trimmed ? 1 : 0.7 + 0.6 * luck(1));
  return Array.from({ length: leaves }, (_, n) => {
    const [u, v, w] = [luck(n * 4 + 2), luck(n * 4 + 3), luck(n * 4 + 4)];
    const round = trimmed ? 1 : Math.sqrt(Math.max(0.15, 1 - (2 * v - 1) ** 2));
    const [s, out, y] = [(u - 0.5) * wide * round, (w - 0.5) * wide * round, v * high];
    const p = [x + dir[0] * s - dir[1] * out, y, z + dir[1] * s + dir[0] * out];
    const a = luck(n * 4 + 5) * Math.PI * 2;
    const bloomed = flower && v > 0.55 && luck(n * 4 + 6) < 0.2;
    const coat = plain(bloomed ? flower : LEAF.slice(0, 3).map((c) => c * (0.6 + 0.9 * luck(n * 4 + 7) * (0.4 + v))));
    return tri(p, [p[0] + Math.cos(a) * size, y + size * 0.4, p[2] + Math.sin(a) * size], [p[0] + Math.cos(a + 1.9) * size, y + size * 0.9, p[2] + Math.sin(a + 1.9) * size], coat);
  }).flat();
});

// Shrubs or small trees in flower: a green bush with clusters of color over it.
const bloom = ({ path, tall = 1.4, wide = 0.9, color }) => path.flatMap(([x, z], k) => [
  ...(tall > 2.5 ? rod([[x, -0.3, z, 0.09], [x, tall - wide, z, 0.06]], 5, WOOD) : []),
  ...blob([x, tall - wide * 0.7, z], [wide, wide * 0.7, wide], LEAF, 7, 5),
  ...Array.from({ length: 14 }, (_, i) => {
    const a = i * 2.4 + k;
    const up_ = 1 - (i + 0.5) / 14;
    const r = wide * Math.sqrt(1 - up_ * up_);
    return blob([x + r * Math.cos(a), tall - wide * 0.7 + wide * 0.7 * up_, z + r * Math.sin(a)], [wide * 0.17, wide * 0.13, wide * 0.17], plain(color), 5, 3);
  }).flat(),
]);

// River stones set in the face of a wall: flat six sided pieces in staggered courses along the path, each its own shade.
const stones = ({ path: [a, b], high, color }) => {
  const { long, dir } = along(a, b);
  const at = (s, y) => [a[0] + dir[0] * s, y, a[1] + dir[1] * s];
  return Array.from({ length: Math.floor(high / 0.26) }, (_, row) => Array.from({ length: Math.floor(long / 0.36) }, (__, i) => {
    const luck = Math.abs(Math.sin((i + 1) * 12.9898 + (row + 1) * 78.233));
    const [s, y] = [i * 0.36 + (row % 2) * 0.18 + 0.02, row * 0.26 + 0.13];
    const coat = plain(color.map((c) => c * (0.7 + 0.6 * ((luck * 437.585) % 1))));
    const rim = [[-0.17, 0], [-0.09, 0.12], [0.09, 0.11], [0.16, -0.01], [0.08, -0.12], [-0.1, -0.11]].map(([u, v]) => at(s + 0.16 + u, y + v));
    return rim.slice(1, -1).flatMap((p, k) => tri(rim[0], p, rim[k + 2], coat));
  }).flat()).flat();
};

const BODY = { ...DETAIL, foliage, bloom, stones, tables, shed, gable, panel, lean, hut, curb, posts, bollards, hedge: () => [], slim: () => [], board, signpost, noParking, poles, boat, tractor, rocks, hip, canopy, slats, coil, shelter, bins, diamond, pile, tires };
const FLOOR = {
  ground: ({ path, color, surface, y, ragged }) => patch(ragged ? frayed(path, ragged) : path, y, paint(color, surface)),
  paving: ({ path, width, color, surface = 'pavers', y }) => ribbon(path, width, y, paint(color, surface)),
};

// Items of other kinds, such as the trees and the ground kept clear, are read by landmarks.js.
export const streetscape = ({ items }) => {
  const body = (list) => list.flatMap((item) => BODY[item.kind]?.(item) ?? []);
  const [fine, light] = [body(items), items.some((item) => LIGHTENS.has(item.kind)) && body(items.map((item) => ({ ...item, light: true })))];
  return {
    floor: items.flatMap((item) => FLOOR[item.kind]?.(item) ?? []),
    body: fine,
    // What stands for the close pieces once the eye has moved off, where that is any lighter.
    ...(light && light.length < fine.length && { far: light }),
  };
};
