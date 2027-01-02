// Parts of one stretch of street, listed item by item in landmarks.json and drawn as one mesh: x east, z south, y above the ground
// under each corner. A role in the fourth number of a paint asks the landmark shader for a surface, and its fraction, in 64ths, is
// how high the wall goes, so that the shader can stain it under its eaves.
import { boat, cradle, hut, noticeBoard as board, posts, tractor } from './beach-pieces.js';
import { DETAIL, DETAIL_ROLE, LIGHTENS as CLOSE, LOOSE, coat, shade, front, leanly, standingAt, STREWN, luck, cracks, litter, pierced, tufts, windowIn, backsOf } from './detail.js';
import { ALLEY, ALLEY_FLOOR, ALLEY_LIGHTENS } from './lane.js';
import { GALHETAS, GALHETAS_FLOOR, GALHETAS_LIGHTENS, hollowsOf } from './galhetas.js';
import { GATES, GATES_LIGHTEN } from './gates.js';
import { RIVERSIDE } from './riverside.js';
import { LESTE, LESTE_LIGHTENS, LESTE_FLOOR } from './leste.js';
import { ROADSIDE, ROADSIDE_LIGHTENS } from './roadside.js';
import { SEAFRONT, SEAFRONT_LIGHTENS } from './seafront.js';
import { BOATYARD, BOATYARD_LIGHTENS } from './boatyard.js';
import { FENCES, FENCES_LIGHTENS } from './fences.js';
import { sowable } from './sward.js';
import { WIRE, blob, box, ears, plain, quad, rod, tri, turned } from './shapes.js';

export { WIRE };

export const LAWN_ROLE = 8;
export const SURFACE = { pavers: 9, concrete: 10, sand: 11, corrugated: 12, planks: 13, painted: 14, blocks: 15, cobbles: DETAIL_ROLE.cobbles, soil: DETAIL_ROLE.soil, verge: DETAIL_ROLE.verge, slab: DETAIL_ROLE.slab, asphalt: DETAIL_ROLE.asphalt };
// flat is the plain color, with no surface.
const paint = (color, surface = 'flat', top = 0) => {
  if (surface === 'flat') return [...color, 0];
  // Lime plaster lately painted, with the fine grain the shader gives it up close.
  if (surface === 'plaster') return [...color, DETAIL_ROLE.clean];
  // Grass takes the lawn the landmark shader already draws, so that it matches the other lawns and ignores the color.
  if (surface === 'lawn') return [...color, LAWN_ROLE];
  if (!Object.hasOwn(SURFACE, surface)) throw new Error(`No surface called ${surface}`);
  // Asphalt has no stain under eaves to tell of, and the addition would carry its role onto the cobbles'.
  return [...color, SURFACE[surface] + (surface === 'asphalt' ? 0 : Math.min(top, 16) / 64)];
};

const WHITE = plain([0.88, 0.88, 0.85]);
const WOOD = plain([0.33, 0.22, 0.14]);
const LEAF = plain([0.14, 0.26, 0.10]);
// Old wooden poles: bleached gray brown, darker toward the foot.
const POLE = [0.56, 0.52, 0.45];
const CONCRETE_POLE = plain([0.66, 0.65, 0.61]);
const STEEL = plain([0.55, 0.57, 0.58]);
const DARK = plain([0.07, 0.07, 0.08]);
const GLASS = plain([0.17, 0.29, 0.34]);
const YELLOW = plain([0.85, 0.66, 0.16]);
const RED = plain([0.68, 0.09, 0.08]);

// Two corners in one place give no direction: none is said, where dividing by their distance would say NaN.
const along = ([ax, az], [bx, bz]) => {
  const long = Math.hypot(bx - ax, bz - az);
  return { long, dir: long ? [(bx - ax) / long, (bz - az) / long] : [0, 0] };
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
export const frayed = (ring, ragged) => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length];
  const { long, dir } = along(a, b);
  const n = Math.max(1, Math.round(long / 2));
  return Array.from({ length: n }, (_, k) => {
    const off = k ? ragged * Math.sin(k * 12.9 + i * 78.2) : 0;
    return [a[0] + dir[0] * long * (k / n) - dir[1] * off, a[1] + dir[1] * long * (k / n) + dir[0] * off];
  });
});
const patch = (ring, y, coat) => ears(wound(ring)).flatMap(([a, b, c]) => laid(a, b, c, y, coat));
const distinct = (path) => path.filter((p, i) => !i || p[0] !== path[i - 1][0] || p[1] !== path[i - 1][1]);
// A path widened into a band, its corners mitered.
const banks = (given, half) => distinct(given).map((p, i, path) => {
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

// Across a paved lane, from one edge to the other: how far out (of half the width) and how the stones are stained there.
// Sand gathers at the edges, the wheels darken two tracks and the crown between them stays paler.
const LANE = [[-1, 1.1, 0.5], [-0.82, 1.02, 0.2], [-0.55, 0.84, 0], [-0.36, 0.8, 0], [-0.17, 1.0, 0], [0, 1.06, 0.12], [0.17, 1.0, 0], [0.36, 0.8, 0], [0.55, 0.84, 0], [0.82, 1.02, 0.2], [1, 1.1, 0.5]];
const SAND = [0.66, 0.58, 0.43];
// A lane of earth or old concrete under trees: the damp stays along its middle and the wheels have bleached two tracks.
const SODDEN = [[-1, 0.9, 0.08], [-0.82, 1.04, 0.05], [-0.55, 1.14, 0], [-0.36, 1.04, 0], [-0.17, 0.8, 0], [0, 0.7, 0], [0.17, 0.78, 0], [0.36, 1.0, 0], [0.55, 1.12, 0], [0.82, 1.02, 0.05], [1, 0.9, 0.08]];
// A worn roadway for cars: a pair of wheel tracks each way, paler between them, and dust along both edges.
const CAR_LANE = [[-1, 1.04, 0.6], [-0.86, 1.0, 0.25], [-0.68, 0.98, 0], [-0.56, 0.87, 0], [-0.44, 1.03, 0], [-0.24, 0.89, 0], [-0.1, 1.02, 0], [0, 1.1, 0.06], [0.1, 1.02, 0], [0.24, 0.89, 0], [0.44, 1.03, 0], [0.56, 0.87, 0], [0.68, 0.98, 0], [0.86, 1.0, 0.25], [1, 1.04, 0.6]];
// Worn paving, colored corner by corner so that the tracks and the drifts of sand have soft edges and come and go along it.
const tracked = (path, width, y, color, lane = LANE, surface = 'cobbles', { to = color, ease, fray = [], reach = 8, calm, swept = 0, rim } = {}) => {
  const points = distinct(path);
  const stations = points.slice(1).flatMap((b, i) => {
    const a = points[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    return Array.from({ length: n + (i === points.length - 2 ? 1 : 0) }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
  const roll = (i, j) => (Math.abs(Math.sin((i + 1) * 12.9898 + j * 78.233)) * 43758.5453) % 1;
  const edge = banks(stations, width / 2);
  const run = stations.reduce((sum, p, i) => [...sum, i ? sum[i - 1] + Math.hypot(p[0] - stations[i - 1][0], p[1] - stations[i - 1][1]) : 0], []);
  // Where nobody cut its end the paving runs on, breaking up: past is how far beyond the end, as a share of reach.
  const beyond = (end) => {
    const [p, q] = end === 'start' ? [points[1], points[0]] : [points.at(-2), points.at(-1)];
    const { dir } = along(p, q);
    const [l, r] = edge.at(end === 'start' ? 0 : -1);
    return Array.from({ length: Math.round(reach / 0.5) + 1 }, (_, k) => ({ l: [l[0] + dir[0] * k * 0.5, l[1] + dir[1] * k * 0.5], r: [r[0] + dir[0] * k * 0.5, r[1] + dir[1] * k * 0.5], i: (end === 'start' ? -100 : stations.length + 100) + k, past: (k * 0.5) / reach, on: end === 'start' ? -k * 0.5 : run.at(-1) + k * 0.5 }));
  };
  // The grain of what breaks up, so that no change of surface shows where the fray begins.
  const grains = surface === 'asphalt' ? STREWN.asphalt : STREWN.soil;
  const made = edge.map(([l, r], i) => ({ l, r, i, on: run[i] }));
  // Enough places across for the broken edge to be uneven.
  const across = lane.slice(1).flatMap((next, j) => [lane[j], lane[j].map((v, k) => (v + next[k]) / 2)]).concat([lane.at(-1)]);
  const row = (columns) => ({ l, r, i, on, past }) => columns.map(([at, stain, sand], j) => {
    const luck = roll(i, j);
    // A paving that runs into another takes its tone along the way.
    const turned = Math.max(0, Math.min(1, (on - (run.at(-1) + (fray.includes('end') ? reach : 0) - (ease ?? run.at(-1)))) / (ease ?? (run.at(-1) || 1))));
    // Traffic turning there sweeps that share of the sand off the sides of the stretch it eases over.
    const drift = sand * (0.3 + 1.4 * luck) * (1 - Math.min(1, 3 * (past ?? 0))) * (1 - swept * Math.min(1, 3 * turned));
    // With rim the sides take the tone of what lies beside, so that no step shows between the two.
    const side = rim ? Math.min(1, Math.max(0, (Math.abs(at) - 0.3) / 0.7)) : 0;
    const own = color.map((c, k) => c + (to[k] - c) * turned).map((c, k) => (side ? c + (rim[k] - c) * side : c));
    // A road for cars wears less evenly than a paved lane: its tracks come and go.
    // A calm one changes slowly along the way, so that no band of tone runs across it.
    const fade = calm ? 1 + (stain - 1) * (0.55 + 0.25 * Math.sin((on ?? 0) * 0.13 + j * 1.7)) + 0.012 * (luck - 0.5)
      : 1 + (stain - 1) * (surface === 'asphalt' ? 0.1 + 1.8 * luck : 0.5 + luck) + 0.06 * (luck - 0.5);
    const t = (at + 1) / 2;
    const tone = own.map((c, k) => c * fade + (SAND[k] - c * fade) * drift);
    // The first station stands where the paving ends, whole; the sides give way before the middle.
    const cover = past === undefined ? undefined : past === 0 ? 0.98 : Math.max(0, Math.min(0.98, 1 - past - 0.25 * past * Math.abs(at) + 0.7 * (roll(i * 3, j * 5) - 0.5) * Math.min(1, 3 * past) * (1 - past)));
    const lift = past === undefined ? 0 : 0.013 * Math.min(1, past * reach);
    return [l[0] + (r[0] - l[0]) * t, y + lift, l[1] + (r[1] - l[1]) * t, 0, 1, 0, ...(cover === undefined ? paint(tone, surface) : [...tone, grains + cover])];
  });
  const laid_ = (rows) => rows.slice(1).flatMap((next, i) => next.slice(1).flatMap((d, j) => {
    const [a, b, c] = [rows[i][j], rows[i][j + 1], next[j]];
    return [...a, ...b, ...d, ...a, ...d, ...c];
  }));
  return [...laid_(made.map(row(lane))), ...fray.flatMap((end) => laid_(beyond(end).map(row(across))))];
};

// A wall from a to b, facing either way.
const face = ([ax, az], [bx, bz], low, high, coat) => quad([ax, low, az], [bx, low, bz], [bx, high, bz], [ax, high, az], coat);
// A box set along a to b: from s0 to s1 meters of it, out meters to its left and deep to its right.
const slice = (a, b, s0, s1, out, deep, low, high, coat) => {
  const { dir } = along(a, b);
  const parts = box([s0, low, -out], [s1, high, deep], coat);
  return turned(parts, dir[0], dir[1], a[0], a[1]);
};

// A wall with real windows: the face opened, frame and glass set back in it and, behind most panes, a curtain drawn to one
// side. Holes give their distance along the side as listed in the path, which runs from a to b when forward.
const windowed = (a, b, forward, tall, coat, holes) => {
  // The outside of the ring is to the left of the walk, where a front has its positive out.
  const F = front(a, b);
  const openings = holes.map(({ at, wide, low, high }) => ({ s: forward ? at : F.long - at - wide, wide, low, high }));
  return [...pierced(F, 0, F.long, 0, -1, tall, openings, coat),
    ...openings.flatMap((hole, k) => [...windowIn(F, hole, 0, { frame: [0.93, 0.93, 0.9], wear: 0 }), ...curtain(F, hole, Math.round(a[0] * 7 + a[1] * 13) + k)])];
};
const curtain = (F, { s, wide, low, high }, seed) => {
  if (luck(seed, 45) < 0.2) return [];
  const [left, share] = [luck(seed, 46) < 0.5, 0.35 + 0.35 * luck(seed, 47)];
  const [from, long] = [left ? s + 0.06 : s + wide - 0.06 - wide * share, wide * share];
  const cloth = [[0.84, 0.8, 0.7], [0.88, 0.88, 0.85], [0.62, 0.68, 0.72]][Math.floor(3 * luck(seed, 48))];
  const folds = 9;
  return Array.from({ length: folds }, (_, i) => {
    const [p, q] = [from + (i * long) / folds, from + ((i + 1) * long) / folds];
    const [near, far] = [-0.19 + 0.012 * (i % 2), -0.19 + 0.012 * ((i + 1) % 2)];
    const tone = [...cloth.map((c) => c * (i % 2 ? 0.72 : 0.96)), 0];
    return quad(F.at(p, near, low + 0.06), F.at(q, far, low + 0.06), F.at(q, far, high - 0.06), F.at(p, near, high - 0.06), tone);
  }).flat();
};
const shed = ({ path, tall, color, roof, surface = 'corrugated', details = [], light = false, sown }) => {
  const ring = wound(path);
  const coat = paint(color, surface, tall);
  // The inside of a ring wound this way is to the right of the walk, given along the side from path[from] to path[from + 1].
  const outward = ring === path;
  const windows = details.filter((d) => d.surface === 'window').map((d) => {
    const [a, b] = [path[d.from], path[(d.from + 1) % path.length]];
    const [p, q] = outward ? [a, b] : [b, a];
    const F = front(p, q);
    return { p, q, F, hole: { s: outward ? d.at : F.long - d.at - d.wide, wide: d.wide, low: d.low, high: d.high }, shutters: d.color };
  });
  // Only plaster cracks in hairlines: sheet and block have joints of their own. A sown street has no weight to spare.
  const walls = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const holes = details.filter((d) => d.window && ((path[d.from] === a && path[(d.from + 1) % path.length] === b) || (path[d.from] === b && path[(d.from + 1) % path.length] === a)));
    const same = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 1e-9;
    const open = holes.length ? [] : windows.filter(({ p, q }) => (same(p, a) && same(q, b)) || (same(p, b) && same(q, a)));
    // The outside of the ring is to the left of the walk, where a front has its positive out.
    const F = open.length ? open[0].F : front(a, b);
    const openings = open.length ? open.map((w) => w.hole) : holes.map(({ at, wide, low, high }) => ({ s: outward ? at : F.long - at - wide, wide, low, high }));
    const wall = open.length ? pierced(F, 0, F.long, 0, -1, tall, openings, coat)
      : holes.length ? windowed(a, b, outward, tall, coat, holes) : face(a, b, -1, tall, coat);
    return [...wall, ...(surface === 'plaster' && !light && !sown ? cracks(F, 0, { top: tall, holes: openings, tone: color }) : [])];
  });
  const cap = ears(ring).flatMap(([a, b, c]) => up([a[0], tall, a[1]], [b[0], tall, b[1]], [c[0], tall, c[1]], paint(roof, 'corrugated')));
  // A window is let into the wall, with its frame, glass and a pair of shutters folded back.
  const glazed = windows.flatMap(({ F, hole, shutters }) => windowIn(F, hole, 0, { frame: [0.78, 0.77, 0.72], shutters, leaves: hole.wide / 2 - 0.02 }));
  // Doors, bands and ribbed panels stand just proud of a wall.
  const [out, deep] = outward ? [0.08, -0.01] : [-0.01, 0.08];
  const extra = details.filter((d) => !d.window && d.surface !== 'window')
    .flatMap(({ from, at, wide, low, high, color: own, surface: kind }) => slice(path[from], path[(from + 1) % path.length], at, at + wide, out, deep, low, high, paint(own, kind, tall)));
  return [...walls, ...cap, ...glazed, ...windows.flatMap(({ F, hole }, k) => mended(F, hole, k)), ...extra];
};

// A boat shed's windows are barred, and no two panes have weathered alike: the glass is of several tones, one pane here
// and there is boarded up, and a top light stands open.
const mended = (F, { s, wide, low, high }, k) => {
  const panes = Math.max(2, Math.round(wide / 0.55));
  const [sill, rail] = [low + 0.06, low + (high - low) * 0.68];
  const lights = Array.from({ length: panes }, (_, i) => {
    const [a, b] = [s + (i * wide) / panes + 0.04, s + ((i + 1) * wide) / panes - 0.04];
    const lot = (i * 5 + k * 3) % 7;
    const tone = 0.7 + 0.11 * lot;
    if (lot === 4) return F.face(a, b, -0.19, sill, rail, coat([0.5, 0.4, 0.27], 'timber'));
    const pane = F.face(a, b, -0.19, sill, rail, coat([0.16 * tone, 0.22 * tone, 0.24 * tone], 'glass'));
    return lot === 1 ? [...pane, ...quad(F.at(a, -0.14, high - 0.07), F.at(b, -0.14, high - 0.07), F.at(b, -0.02, rail + 0.08), F.at(a, -0.02, rail + 0.08), coat([0.3, 0.38, 0.4], 'glass'))] : pane;
  });
  const iron = plain([0.3, 0.22, 0.17]);
  return [
    ...lights.flat(),
    ...F.block(s, s + wide, -0.19, -0.13, rail, rail + 0.045, plain([0.66, 0.65, 0.6])),
    ...Array.from({ length: panes * 2 - 1 }, (_, i) => F.block(s + ((i + 1) * wide) / (panes * 2) - 0.008, s + ((i + 1) * wide) / (panes * 2) + 0.008, -0.075, -0.06, low, high, iron)).flat(),
    ...[0.2, 0.8].flatMap((t) => F.block(s, s + wide, -0.085, -0.07, low + (high - low) * t, low + (high - low) * t + 0.02, iron)),
  ];
};

// A ridge closed with bent sheet in lengths, each lapping the last, lying on both slopes and no two weathered alike.
const ridge = (a, b, at, half, top, fall, color) => {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1));
  const along = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return Array.from({ length: n }, (_, i) => {
    const [p, q] = [along(i / n), along(Math.min(1, (i + 1.06) / n))];
    const lift = 0.014 + 0.006 * (i % 2);
    const tone = shade(color, 0.86 + 0.24 * luck(i + Math.round(a[0] * 7), 655));
    return [-1, 1].flatMap((side) => {
      const reach = (0.17 + 0.012 * luck(i * 2 + side, 656)) / half;
      const edge = (end, out, y) => at(end, side * out, y);
      const low = top - reach * half * fall + lift;
      return [
        ...quad(edge(p, reach, low), edge(q, reach, low), edge(q, 0, top + lift + 0.012), edge(p, 0, top + lift + 0.012), coat(tone, 'concrete')),
        ...quad(edge(p, reach, low - 0.012), edge(q, reach, low - 0.012), edge(q, reach, low), edge(p, reach, low), coat(shade(tone, 0.6), 'concrete')),
      ];
    });
  }).flat();
};

// The two slopes of a roof over the flat top of a shed, from one end of the ridge to the other, with its gable ends.
const gable = ({ path: [a, b], half, tall, rise, color, cap }) => {
  const { dir } = along(a, b);
  const coat = paint(color, 'corrugated', tall + rise);
  const at = ([x, z], side, y) => [x - dir[1] * half * side, y, z + dir[0] * half * side];
  return [-1, 1].flatMap((side) => [
    ...quad(at(a, side, tall), at(b, side, tall), at(b, 0, tall + rise), at(a, 0, tall + rise), coat),
    ...[a, b].flatMap((end) => tri(at(end, side, tall), at(end, 0, tall), at(end, 0, tall + rise), coat)),
  ]).concat(cap === 'sheet' ? ridge(a, b, at, half, tall + rise, rise / half, color) : rod([[a[0], tall + rise, a[1], 0.16], [b[0], tall + rise, b[1], 0.16]], 4, plain([0.72, 0.72, 0.70])));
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

// Concertina along the top of a wall or a gate, its axis at y: round loops that lean one way and the other so that they
// cross, small barbs on them, two wires strung through and a bracket every few meters. The light one has no barbs.
const coil = ({ path, y, radius = 0.22, light }) => {
  const sides = light ? 8 : 12;
  const loops = spots(path, light ? 0.3 : 0.18).flatMap(({ x, z, dir: [dx, dz] }, i) => {
    const lean = i % 2 ? 0.6 : -0.6;
    const r = radius * (0.92 + 0.16 * luck(i, 61));
    const at = (k, out) => {
      const turn = (k / sides) * Math.PI * 2;
      const [across, up] = [(r + out) * Math.cos(turn), (r + out) * Math.sin(turn)];
      return [x - dz * across * Math.cos(lean) + dx * across * Math.sin(lean), y + up, z + dx * across * Math.cos(lean) + dz * across * Math.sin(lean)];
    };
    return Array.from({ length: sides }, (_, k) => [
      ...quad(at(k, -0.004), at(k + 1, -0.004), at(k + 1, 0.004), at(k, 0.004), STEEL),
      ...(!light && k % 3 === i % 3 ? tri(at(k, -0.022), at(k + 0.18, 0), at(k, 0.022), STEEL) : []),
    ]).flat();
  });
  const strung = path.slice(1).flatMap((b, i) => [radius * 0.9, -radius * 0.5].flatMap((up) => rod([[path[i][0], y + up, path[i][1], 0.004], [b[0], y + up, b[1], 0.004]], 3, STEEL)));
  const brackets = spots(path, 2.4, 0.05).flatMap(({ x, z }) => rod([[x, y - radius - 0.12, z, 0.018], [x, y + radius * 0.9, z, 0.014]], 4, STEEL));
  return [...loops, ...strung, ...brackets];
};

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
const POST_WOOD = plain([0.66, 0.50, 0.30]);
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

// A satellite dish on its mast, the bowl tipped up and looking along turn, with the arm that holds the receiver.
const dish = ({ path: [p], y = 3, turn = 0, radius = 0.6, color = [0.62, 0.63, 0.62] }) => {
  const [tip, sides] = [0.65, 18];
  const at = (r, i) => {
    const [a, deep] = [(i / sides) * Math.PI * 2, 0.28 * radius * ((r / radius) ** 2 - 1)];
    const [u, v] = [r * Math.sin(a), r * Math.cos(a)];
    return [deep * Math.cos(tip) - u * Math.sin(tip), y + u * Math.cos(tip) + deep * Math.sin(tip), v];
  };
  const coat = paint(color, 'painted');
  return facing([
    ...[0.34, 0.67, 1].flatMap((k) => Array.from({ length: sides }, (_, i) => quad(at(radius * (k - 0.34), i), at(radius * (k - 0.34), i + 1), at(radius * Math.min(1, k), i + 1), at(radius * Math.min(1, k), i), coat)).flat()),
    ...rod(Array.from({ length: sides + 1 }, (_, i) => [...at(radius, i), 0.015]), 4, STEEL),
    ...rod([[-0.2, y - 1.0, 0, 0.03], [-0.2, y - 0.1, 0, 0.03]], 6, STEEL),
    ...rod([[...at(radius, sides / 2), 0.01], [0.45 * radius, y + 0.3 * radius, 0, 0.01]], 4, STEEL),
    ...rod([[0.45 * radius, y + 0.3 * radius, 0, 0.04], [0.55 * radius, y + 0.37 * radius, 0, 0.04]], 8, DARK),
  ], turn, p);
};

// Sand, gravel or earth tipped in a heap.
const pile = ({ path, radius = 1.6, tall = 0.9, color }) => path.flatMap(([x, z]) => blob([x, -0.1, z], [radius, tall, radius * 0.8], paint(color, 'sand'), 10, 5));

// Old tires painted and stacked as planters.
const tires = ({ path }) => path.flatMap(([x, z], i) => [RED, plain([0.16, 0.45, 0.30]), RED].slice(0, 2 + (i % 2))
  .flatMap((coat, k) => rod([[x, k * 0.24, z, 0.36], [x, k * 0.24 + 0.22, z, 0.36]], 9, coat)));

// Cast kerb stones a meter long, laid with a gap of earth between them: none sits quite level, the arrises are knocked off,
// each has its own gray and the splash of the gutter darkens its foot.
const curb = ({ path, wide = 0.25, high = 0.22, color = [0.70, 0.69, 0.64], light }) => path.slice(1).flatMap((b, i) => {
  const a = path[i];
  const { long, dir: [dx, dz] } = along(a, b);
  if (light || !long) return slice(a, b, 0, long, wide / 2, wide / 2, -0.3, high, plain(color));
  const stones = Math.max(1, Math.round(long));
  const at = (s, out, y) => [a[0] + dx * s + dz * out, y, a[1] + dz * s - dx * out];
  return Array.from({ length: stones }, (_, k) => {
    const n = Math.round(a[0] * 13 + a[1] * 7) + k;
    const [s0, s1] = [(k * long) / stones + 0.008, ((k + 1) * long) / stones - 0.008];
    const tone = luck(n, 171) < 0.3 ? color : shade(color, 0.8 + 0.3 * luck(n, 175));
    const top = high + 0.02 * (luck(n, 172) - 0.5);
    const chip = (j) => 0.03 * luck(n * 8 + j, 173) ** 2;
    // Seen from above: the two ends, each with its two arrises.
    const ring = [[s0, -1], [s1, -1], [s1, 1], [s0, 1]].map(([s, side], j) => ({ s: s + (s === s0 ? chip(j) : -chip(j)), out: (side * wide) / 2, up: top - chip(j + 4) }));
    const crown = ring.map((c) => at(c.s, c.out * 0.84, c.up + 0.012));
    const rim = ring.map((c) => at(c.s, c.out, c.up - 0.018));
    const waist = ring.map((c) => at(c.s, c.out * 1.01, 0.05 + 0.04 * luck(n + Math.round(c.s * 9), 174)));
    const foot = ring.map((c) => at(c.s, c.out * 1.01, -0.3));
    const paint = plain(tone);
    const damp = plain(shade(tone, 0.62));
    const band = (upper, lower, coat) => upper.flatMap((p, j) => quad(lower[j], lower[(j + 1) % 4], upper[(j + 1) % 4], p, coat));
    return [...quad(...crown, paint), ...band(crown, rim, plain(shade(tone, 1.08))), ...band(rim, waist, paint), ...band(waist, foot, damp)];
  }).flat();
});
const bollards = ({ path, every = 1.3, color, tall = 0.8 }) => spots(path, every).flatMap(({ x, z }) => rod([[x, -0.1, z, 0.07], [x, tall, z, 0.06]], 6, color ? plain(color) : DARK));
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
// A wooden post hung with blank plates, and the round sign that forbids parking.
const signpost = ({ path: [p], turn = 0 }) => facing([
  ...rod([[0, -0.3, 0, 0.13], [0, 3.9, 0, 0.11]], 7, WOOD),
  ...[[3.35, 0.14, 0.95, WHITE], [2.65, 0.14, 0.95, WHITE], [3.0, -1.35, -0.2, plain([0.10, 0.09, 0.09])]].flatMap(([y, z0, z1, coat]) => box([-0.03, y, z0], [0.04, y + (z1 < 0 ? 0.95 : 0.55), z1], coat)),
], turn, p);
// On its own post, or without one, fixed to the face of the pole that stands at the same place.
const noParking = ({ path: [p], turn = 0, radius = 0.36, post = true, mark }) => {
  const [k, out] = [radius / 0.36, post ? 0.05 : 0.19];
  return facing([
    ...(post ? rod([[0, -0.3, 0, 0.035], [0, 2.3, 0, 0.035]], 6, STEEL) : []),
    ...Array.from({ length: 16 }, (_, i) => {
      const at = (j, r) => [out, 2.6 + r * k * Math.sin((j / 16) * Math.PI * 2), r * k * Math.cos((j / 16) * Math.PI * 2)];
      return [...quad(at(i, 0.36), at(i + 1, 0.36), at(i + 1, 0.28), at(i, 0.28), RED), ...tri([out - 0.005, 2.6, 0], at(i, 0.3), at(i + 1, 0.3), WHITE)];
    }).flat(),
    // The stroke across it: red from corner to corner, or a level dark bar, as some signs carry.
    ...rod([[out + 0.015, 2.6 + (mark ? 0 : 0.23 * k), -0.23 * k, 0.035 * k], [out + 0.015, 2.6 - (mark ? 0 : 0.23 * k), 0.23 * k, 0.035 * k]], 4, mark ? DARK : RED),
  ], turn, p);
};

// Fallen leaves under trees and shrubs.
const leaves = ({ path, reach = 2, many = 150, y = 0.2, seed = 1, light }) => (light ? [] : path.flatMap(([x, z], i) => litter([x, z], reach, many, seed * 37 + i, y)));

// Poles in a row with their crossarms, the wires sagging from one to the next, and a curved lamp arm toward lamp, a compass heading.
const TALL = 10;
const ARMS = [TALL - 0.25, TALL - 1.6];
const WIRES = [[ARMS[0] + 0.12, -0.75], [ARMS[0] + 0.12, 0.75], [ARMS[1] + 0.12, -0.55], [ARMS[1] + 0.12, 0.55], [7.1, 0.05], [6.4, -0.05]];
const poles = ({ path, concrete = false }) => {
  const crossways = (i) => {
    const d = along(path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]).dir;
    return [-d[1], d[0]];
  };
  // A pole that leans has its head, with all it carries, that far from its foot.
  const heads = path.map(([x, z, { lean = [0, 0] } = {}]) => [x + lean[0], z + lean[1]]);
  const stands = path.flatMap(([footX, footZ, { lamp, base, transformer, bare } = {}], i) => {
    // Where two lines of wire share a post, one of them draws it.
    if (bare) return [];
    const [nx, nz] = crossways(i);
    const [x, z] = heads[i];
    const timber = (from, to, r0, r1, tone) => rod([[...from, r0], [...to, r1]], 7, coat(tone, 'timber'));
    const at = (t) => [footX + (x - footX) * t, -0.5 + (TALL + 0.5) * t, footZ + (z - footZ) * t];
    const post = concrete ? rod([[footX, -0.5, footZ, 0.17], [x, TALL, z, 0.11]], 7, CONCRETE_POLE) : [
      ...Array.from({ length: 6 }, (_, k) => timber(at(k / 6), at((k + 1) / 6), 0.17 - 0.01 * k, 0.16 - 0.01 * k, POLE.map((c) => c * (0.8 + 0.06 * k + 0.12 * ((k * 0.618 + i * 0.3) % 1))))).flat(),
      // The checks that split old timber along the grain.
      ...[0, 2.2, 4.3].flatMap((turn, k) => {
        const on = (t) => { const [px, py, pz] = at(t); const r = 0.168 - 0.06 * t; return [px + r * Math.cos(turn), py, pz + r * Math.sin(turn), 0.006]; };
        return rod([on(0.12 + 0.11 * k), on(0.3 + 0.13 * k)], 3, plain([0.14, 0.12, 0.1]));
      }),
    ];
    const arm = lamp === undefined ? [] : facing([
      ...rod([[0, 8.0, 0, 0.05], [0.7, 8.8, 0, 0.045], [1.7, 9.2, 0, 0.045], [2.8, 9.25, 0, 0.04]], 5, STEEL),
      ...box([2.7, 9.12, -0.14], [3.25, 9.32, 0.14], CONCRETE_POLE),
    ], lamp, [x, z]);
    return [
      ...post,
      ...(base ? rod([[footX, -0.3, footZ, 0.185], [footX, 2.4, footZ, 0.165]], 7, YELLOW) : []),
      ...(concrete ? [] : ARMS.flatMap((y) => [
        ...rod([[x - nx * 0.85, y, z - nz * 0.85, 0.05], [x + nx * 0.85, y, z + nz * 0.85, 0.05]], 4, coat([0.38, 0.33, 0.27], 'timber')),
        ...[-0.75, -0.4, 0.4, 0.75].flatMap((s) => rod([[x + nx * s, y, z + nz * s, 0.035], [x + nx * s, y + 0.17, z + nz * s, 0.03]], 4, GLASS)),
      ])),
      ...arm,
      ...(transformer ? rod([[x + nz * 0.45, 7.3, z - nx * 0.45, 0.32], [x + nz * 0.45, 8.3, z - nx * 0.45, 0.32]], 8, CONCRETE_POLE) : []),
    ];
  });
  const wires = heads.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = heads[i];
    const [n, m] = [crossways(i), crossways(i + 1)];
    return (concrete ? WIRES.slice(4) : WIRES).flatMap(([y, s], w) => rod(Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return [ax + n[0] * s + (bx + m[0] * s - ax - n[0] * s) * t, y - (0.25 + 0.04 * w) * 4 * t * (1 - t), az + n[1] * s + (bz + m[1] * s - az - n[1] * s) * t, 0.012];
    }), 3, WIRE));
  });
  return [...stands, ...wires];
};

const rocks = ({ path }) => path.flatMap(([x, z], i) => blob([x, 0.15, z], [0.9 - 0.2 * (i % 2), 0.55, 0.6 + 0.2 * (i % 3)], plain([0.72, 0.70, 0.64]), 7, 4));

// River stones along a wall's foot to hold the bank: two uneven rows on a bed of wet mud, each stone worn round, no two
// alike, dark where the water wets it and some gone green.
const rubble = ({ path: [a, b] }) => {
  const { long, dir: [dx, dz] } = along(a, b);
  const spot = (s, out, y) => [a[0] + dx * s + dz * out, y, a[1] + dz * s - dx * out];
  const bed = quad(spot(-0.2, -0.5, 0.115), spot(long + 0.2, -0.5, 0.115), spot(long + 0.2, 0.75, 0.115), spot(-0.2, 0.75, 0.115), coat([0.2, 0.16, 0.11], 'earth'));
  return [...bed, ...Array.from({ length: Math.round(long / 0.14) }, (_, k) => {
    const n = k + Math.round(a[0] * 11 + a[1] * 5);
    const row = k % 2;
    const middle = spot(k * 0.14 + 0.08 * (luck(n, 181) - 0.5), (row ? 0.3 : -0.06) + 0.16 * (luck(n, 182) - 0.5), row ? 0.14 : 0.19);
    const [wide, high, deep] = [0.11 + 0.11 * luck(n, 183), 0.07 + 0.09 * luck(n, 184), 0.09 + 0.09 * luck(n, 187)];
    const turn = luck(n, 185) * 6.3;
    const [c, q] = [Math.cos(turn), Math.sin(turn)];
    const tone = shade(luck(n, 195) < 0.22 ? [0.27, 0.3, 0.18] : [0.4, 0.35, 0.28], 0.75 + 0.5 * luck(n, 196));
    const corner = (i, j) => {
      const [around, up] = [(i / 7) * Math.PI * 2, (j / 4 - 0.5) * Math.PI];
      const lump = 1 + 0.28 * (luck(n * 40 + (i % 7) * 5 + j, 188) - 0.5);
      const [u, v, w] = [Math.cos(around) * Math.cos(up), Math.sin(up), Math.sin(around) * Math.cos(up)];
      const [px, py, pz] = [u * wide * lump, v * high * lump, w * deep * lump];
      const size = Math.hypot(u / wide, v / high, w / deep);
      const [nx, nz] = [u / wide / size, w / deep / size];
      const at = [middle[0] + px * c - pz * q, middle[1] + py, middle[2] + px * q + pz * c];
      const wet = at[1] < 0.21 ? 0.4 : 1;
      return [...at, nx * c - nz * q, v / high / size, nx * q + nz * c, ...coat(shade(tone, wet), 'concrete')];
    };
    return Array.from({ length: 7 }, (_, i) => [0, 1, 2, 3].flatMap((j) => [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)].flat())).flat();
  }).flat()];
};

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

// A lump of field stone about `mid`, its half sizes along the wall, up and across it, no two corners at one distance.
const AROUND = 11;
const boulder = (mid, [u, w], half, seed, paint, rings = [-0.85, -0.15, 0.55]) => {
  const luck = (k) => (Math.abs(Math.sin((seed + 1) * 12.9898 + k * 78.233)) * 43758.5453) % 1;
  const axes = [[u[0], 0, u[1]], [0, 1, 0], [w[0], 0, w[1]]];
  const corner = (lat, turn, far) => {
    // Squared off somewhat, as split stone is.
    const d = [Math.cos(lat) * Math.cos(turn), Math.sin(lat), Math.cos(lat) * Math.sin(turn)].map((v) => Math.sign(v) * Math.abs(v) ** 0.75);
    const p = [0, 1, 2].map((i) => mid[i] + far * axes.reduce((sum, axis, a) => sum + axis[i] * d[a] * half[a], 0));
    const n = [0, 1, 2].map((i) => axes.reduce((sum, axis, a) => sum + (axis[i] * d[a]) / half[a], 0));
    return [...p, ...n.map((v) => v / Math.hypot(...n)), ...paint];
  };
  const loops = rings.map((lat, r) => Array.from({ length: AROUND }, (_, k) => corner(lat + 0.35 * (luck(r * 31 + k) - 0.5),
    ((k + 0.5 * r + 0.7 * (luck(r * 17 + k + 100) - 0.5)) / AROUND) * Math.PI * 2, 0.74 + 0.4 * luck(r * 23 + k + 200))));
  const [foot, head] = [corner(-Math.PI / 2, 0, 0.95), corner(Math.PI / 2, 0, 0.8 + 0.3 * luck(7))];
  return loops[0].flatMap((_, k) => {
    const j = (k + 1) % AROUND;
    return [...foot, ...loops[0][k], ...loops[0][j], ...head, ...loops.at(-1)[j], ...loops.at(-1)[k],
      ...loops.slice(1).flatMap((up, r) => [...loops[r][k], ...up[k], ...up[j], ...loops[r][k], ...up[j], ...loops[r][j]])];
  });
};

// A wall of field stone in mortar, built through. Its faces are flat and the shader cuts the stones in them; what shows
// against the sky or past an end is stone by stone, and here and there one stands out of a face.
const THICK = 0.24;
const fieldStone = ({ path: [a, b], high, color, light = false }) => {
  const { long, dir } = along(a, b);
  const side = [dir[1], -dir[0]];
  const at = (s, y, proud = 0) => [a[0] + dir[0] * s + side[0] * proud, y, a[1] + dir[1] * s + side[1] * proud];
  const luck = (i, k) => (Math.abs(Math.sin((i + 1) * 12.9898 + k * 78.233)) * 43758.5453) % 1;
  const top = high - 0.1;
  const face = coat(color, 'stone');
  const own = (n) => coat(color.map((c, k) => c * (0.78 + 0.45 * luck(n, 3) + 0.12 * (luck(n, 6 + k) - 0.5))), 'boulder');
  const rings = light ? [-0.5, 0.4] : undefined;
  const stone = (s, y, proud, half, n, loops = rings) => boulder(at(s, y, proud), [dir, side], half, n, own(n), loops);
  const body = [
    ...quad(at(0, -0.3, 0.02), at(0, top, 0.02), at(long, top, 0.02), at(long, -0.3, 0.02), face),
    ...quad(at(0, -0.3, -THICK), at(long, -0.3, -THICK), at(long, top, -THICK), at(0, top, -THICK), face),
    ...quad(at(0, top, -THICK), at(long, top, -THICK), at(long, top, 0.02), at(0, top, 0.02), face),
    ...quad(at(0, -0.3, -THICK), at(0, top, -THICK), at(0, top, 0.02), at(0, -0.3, 0.02), face),
    ...quad(at(long, -0.3, 0.02), at(long, top, 0.02), at(long, top, -THICK), at(long, -0.3, -THICK), face),
  ];
  const lumps = [];
  // Along the top: large stones bedded unevenly, and small ones wedged where they leave room.
  for (let s = 0, k = 0; s < long - 0.04; k++) {
    const wide = Math.min(long - s, 0.16 + 0.3 * luck(k, 30) ** 1.5);
    const tall = 0.055 + 0.07 * luck(k, 33);
    lumps.push(stone(s + wide / 2, top + tall * 0.1, -THICK / 2 + 0.05 * (luck(k, 31) - 0.5), [wide * 0.58, tall * 1.2, THICK * (0.66 + 0.16 * luck(k, 32))], k));
    if (!light && luck(k, 34) < 0.75) {
      lumps.push(stone(s + wide, top + 0.025, -THICK * (0.15 + 0.7 * luck(k, 35)), [0.05 + 0.03 * luck(k, 36), 0.04, 0.06], 900 + k, [-0.4, 0.5]));
    }
    s += wide;
  }
  // Up both ends, so that neither is cut square.
  [0, long].forEach((s, end) => {
    for (let y = 0.02, k = 0; y < top - 0.05; k++) {
      const tall = 0.09 + 0.09 * luck(k, 40 + end);
      lumps.push(stone(s, y + tall / 2, -THICK / 2, [0.05 + 0.05 * luck(k, 42 + end), tall * 0.6, THICK * 0.6], 2000 + end * 100 + k));
      y += tall;
    }
  });
  // A stone set proud of a face now and then.
  for (let s = 0.4, k = 0; !light && s < long - 0.3; k++) {
    const proud = k % 2 ? 0.015 : -THICK + 0.005;
    lumps.push(stone(s, 0.15 + (top - 0.35) * luck(k, 51), proud, [0.08 + 0.07 * luck(k, 52), 0.05 + 0.05 * luck(k, 53), 0.05], 3000 + k));
    s += 0.45 + 0.7 * luck(k, 50);
  }
  return [...body, ...lumps.flat()];
};

// River stones set in the face of a wall: flat six sided pieces in staggered courses along the path, each its own shade.
const stones = (item) => {
  if (item.grain) return fieldStone(item);
  const { path: [a, b], high, color } = item;
  const tinted = plain;
  const { long, dir } = along(a, b);
  // Proud is out of the wall, to the left of the way along it.
  const at = (s, y, proud = 0) => [a[0] + dir[0] * s + dir[1] * proud, y, a[1] + dir[1] * s - dir[0] * proud];
  const luck = (i, k) => (Math.abs(Math.sin((i + 1) * 12.9898 + k * 78.233)) * 43758.5453) % 1;
  const rows = Math.floor(high / 0.26);
  const joint = tinted(color.map((c) => c * 0.62));
  const laid = Array.from({ length: rows }, (_, row) => {
    const reach = [];
    // Each stone takes the width it happens to have, so no two courses break at the same places.
    for (let s = 0.02; s < long - 0.16;) {
      const n = row * 101 + reach.length;
      const wide = Math.min(long - s, 0.2 + 0.3 * luck(n, 1));
      reach.push([n, s, wide]);
      s += wide + 0.012;
    }
    return reach.flatMap(([n, s, wide]) => {
      const [mid, up_] = [s + wide / 2, row * 0.26 + 0.13 + 0.03 * (luck(n, 2) - 0.5)];
      const own = tinted(color.map((c) => c * (0.72 + 0.6 * luck(n, 3))));
      const heart = at(mid + 0.04 * (luck(n, 4) - 0.5), up_, 0.035 + 0.03 * luck(n, 5));
      const rim = Array.from({ length: 7 }, (__, k) => {
        const turn = ((k + 0.6 * (luck(n, 10 + k) - 0.5)) / 7) * Math.PI * 2;
        const out = 0.8 + 0.35 * luck(n, 20 + k);
        // Squarish stones, not round ones: the corners are pushed out toward the sides of the joint.
        const [c, v] = [Math.cos(turn), Math.sin(turn)].map((q) => Math.sign(q) * Math.abs(q) ** 0.7);
        return at(Math.max(0, Math.min(long, mid + (c * out * wide) / 2)), Math.max(0, Math.min(high, up_ + v * out * 0.125)), 0.006);
      });
      return rim.flatMap((p, k) => tri(heart, p, rim[(k + 1) % 7], own));
    });
  });
  return [...quad(at(0, 0, 0.002), at(long, 0, 0.002), at(long, rows * 0.26, 0.002), at(0, rows * 0.26, 0.002), joint), ...laid.flat()];
};

// Loose earth or growth: full inside, and a rim of about 20 cm where the shader breaks it up. The number after the color
// is how much of the ground is covered there, in the fraction of the role.
const FADE = 0.1;
const loose = (ring, y, color) => {
  const points = wound(ring).filter((p, i, all) => Math.hypot(p[0] - all.at(i - 1)[0], p[1] - all.at(i - 1)[1]) > 0.01);
  const rims = points.map((p, i) => {
    const [before, after] = [points.at(i - 1), points[(i + 1) % points.length]];
    const [a, b] = [along(before, p), along(p, after)];
    const n = [-(a.dir[1] + b.dir[1]), a.dir[0] + b.dir[0]];
    // Never so far as to cross the middle of a small patch.
    const out = Math.min(FADE, 0.35 * Math.min(a.long, b.long)) / (Math.hypot(...n) || 1);
    const inward = [p[0] + n[0] * out, p[1] + n[1] * out];
    return { inner: inward, outer: [2 * p[0] - inward[0], 2 * p[1] - inward[1]] };
  });
  const [full, none] = [[...color, LOOSE + 0.98], [...color, LOOSE]];
  return [
    ...patch(rims.map((r) => r.inner), y, full),
    ...rims.flatMap((a, i) => {
      const b = rims[(i + 1) % rims.length];
      const corner = ([x, z], coat) => [x, y, z, 0, 1, 0, ...coat];
      return [...corner(a.inner, full), ...corner(a.outer, none), ...corner(b.outer, none), ...corner(a.inner, full), ...corner(b.outer, none), ...corner(b.inner, full)];
    }),
  ];
};

// Verges, the foot of walls and open lots are scattered from a seed, so that a street lists each in one line.
const SOIL = [0.55, 0.47, 0.36];
const LAWN = [0.30, 0.40, 0.16];
const DRY = [0.40, 0.41, 0.20];
const DEEP = [0.25, 0.35, 0.13];
const DAMP = [0.34, 0.30, 0.22];
const BARE = [0.50, 0.42, 0.31];
const RUT = [0.27, 0.23, 0.18];

// Places along a path: s meters along it and out meters to one side.
const course = (path, side = 1) => {
  const parts = path.slice(1).map((b, i) => ({ a: path[i], ...along(path[i], b) })).filter(({ long }) => long);
  const long = parts.reduce((sum, part) => sum + part.long, 0);
  const at = (s, out = 0) => {
    let [left, i] = [s, 0];
    while (i < parts.length - 1 && left > parts[i].long) left -= parts[i++].long;
    const { a, dir: [x, z] } = parts[i];
    return [a[0] + x * left + z * out * side, a[1] + z * left - x * out * side];
  };
  return { long, at, parts };
};
const chance = (seed) => (n, m = 0) => luck(seed * 57.31 + n, m);
const stops = (from, to, every) => {
  const gaps = Math.max(1, Math.ceil((to - from) / every));
  return Array.from({ length: gaps + 1 }, (_, i) => from + ((to - from) * i) / gaps);
};
// A patch with no two sides alike.
const heap = ([x, z], wide, deep, [dx, dz], seed) => Array.from({ length: 11 }, (_, k) => {
  const [a, r] = [(k / 11) * Math.PI * 2, wide * (0.45 + 0.85 * luck(seed, k))];
  const [u, v] = [Math.cos(a) * r, Math.sin(a) * r * deep];
  return [x + dx * u - dz * v, z + dz * u + dx * v];
});

// Where paving gives way to asphalt nobody saws it straight: sand lies over the joint in heaps.
const ragged = ({ path, width, y, ragged: ends = [] }) => ends.flatMap((end) => {
  const [p, q] = end === 'start' ? [path[1], path[0]] : [path.at(-2), path.at(-1)];
  const { dir } = along(p, q);
  const at = (s, out) => [q[0] - dir[1] * s + dir[0] * out, q[1] + dir[0] * s + dir[1] * out];
  const heaps = Array.from({ length: 16 }, (_, i) => {
    const s = width * ((i + 0.5) / 16 - 0.5) + 0.3 * (luck(i, 71) - 0.5);
    const color = Math.abs(s) > width * 0.33 && i % 2 ? LAWN : SAND;
    return loose(heap(at(s, 0.7 * (luck(i, 72) - 0.55)), 0.25 + 0.4 * luck(i, 73), 0.5 + 0.6 * luck(i, 74), [-dir[1], dir[0]], 40 + i), y + 0.003 + 0.0005 * (i % 4), color);
  }).flat();
return heaps;
});

// The ground of one side of a street: path is the edge toward the paving, side the hand the verge lies on, width how far it
// reaches. gates and poles are distances along the path where the ground is worn bare.
const vergeFloor = ({ path, side = 1, width = 2.1, seed = 1, gates = [], poles = [] }) => {
  const [run, roll] = [course(path, side), chance(seed)];
  const heading = (s) => { const [a, b] = [run.at(Math.max(0, s - 0.3)), run.at(Math.min(run.long, s + 0.3))]; return along(a, b).dir; };
  // A slow swell with a quicker one over it, so that no run of an edge is straight.
  const edge = (out, reach, n) => stops(0, run.long, 1.3).map((s) => run.at(s, out + reach * (0.6 * Math.sin(s * 0.9 + seed * 2.1 + n) + 0.4 * (2 * roll(s, n) - 1))));
  // Laid station by station, as one outline cut into triangles would cross itself on the inner side of a bend.
  const band = (inner, outer, y, color, n) => {
    const [full, none] = [[...color, LOOSE + 0.98], [...color, LOOSE]];
    const rows = [[inner, -FADE, n, none], [inner, FADE, n, full], [outer, -FADE, n + 1, full], [outer, FADE, n + 1, none]]
      .map(([out, rim, k, coat]) => edge(out + rim, 0.3, k).map(([x, z]) => [x, y, z, 0, 1, 0, ...coat]));
    return rows.slice(1).flatMap((row, i) => row.slice(1).flatMap((d, j) => {
      const [a, b, c] = [rows[i][j], rows[i][j + 1], row[j]];
      return [...a, ...b, ...d, ...a, ...d, ...c];
    }));
  };
  const patchAt = (s, out, wide, deep, y, color, n) => loose(heap(run.at(s, out), wide, deep, heading(s), seed + n), y, color);
  const out = [band(0, width, 0.28, SOIL, 1), band(0.6, width - 0.25, 0.29, LAWN, 3)];
  for (let s = 0.6, k = 0; s < run.long - 0.4; s += 0.9 + 0.9 * roll(k, 6), k++) {
    const q = 0.7 + 1.1 * roll(k, 2);
    out.push(patchAt(s, q, 0.25 + 0.55 * roll(k, 3), 0.55, 0.295, [DRY, DEEP, BARE, DRY, LAWN, DEEP][Math.floor(roll(k, 1) * 6)], k * 4));
    // A second patch across the first breaks its edge.
    out.push(patchAt(s + 0.35, q + 0.3 * (2 * roll(k, 7) - 1), 0.15 + 0.3 * roll(k, 8), 0.6, 0.2935, [DEEP, DRY, LAWN][k % 3], k * 4 + 1));
    // Earth drifted over the pavers, and washed up over the curb.
    if (k % 2 === 0) out.push(patchAt(s + 0.7, -0.3 + 0.3 * roll(k, 4), 0.2 + 0.5 * roll(k, 5), 0.3, 0.126, [SOIL, DAMP, BARE][k % 3], k * 4 + 2));
    else out.push(patchAt(s, -0.2 + 0.2 * roll(k, 9), 0.25 + 0.5 * roll(k, 10), 0.28, 0.2955, [SOIL, DAMP, BARE][k % 3], k * 4 + 3));
  }
  // Ruts where a wheel has pulled off the paving, two grooves on a stretch.
  for (let s = 2 + 6 * roll(0, 11), k = 0; s < run.long - 2; k++) {
    const [to, q] = [Math.min(run.long, s + 3 + 5 * roll(k, 12)), 0.2 + 0.12 * (2 * roll(k, 13) - 1)];
    [0, 0.14].forEach((groove) => {
      const line = (w) => stops(s, to, 1).map((u) => run.at(u, q + groove + w + 0.05 * Math.sin(u * 1.3 + k)));
      out.push(loose([...line(0), ...line(0.05).reverse()], 0.2975, RUT));
    });
    s = to + 9 + 10 * roll(k, 14);
  }
  gates.forEach((s, i) => out.push(patchAt(s, 1.55, 1.3, 0.55, 0.296, BARE, 700 + i), patchAt(s, -0.1, 1.1, 0.35, 0.127, SOIL, 720 + i)));
  poles.forEach((s, i) => out.push(patchAt(s + 0.3, 0.9, 0.9, 0.7, 0.297, BARE, 740 + i)));
  // Fallen leaves in drifts, mostly on the verge.
  for (let s = 1 + 2 * roll(0, 15), k = 0; s < run.long; s += 2 + 3 * roll(k, 16), k++) {
    const verge = k % 3 < 2;
    const leaves = litter(run.at(s, verge ? 0.8 + roll(k, 17) : -0.35), verge ? 1.0 : 0.6, verge ? 30 : 14, seed * 100 + k, verge ? 0.297 : 0.128, 0.04);
    // On the floor they are lit as the floor is.
    out.push(leaves.map((v, i) => (i % 10 === 4 ? 1 : i % 10 === 3 || i % 10 === 5 ? 0 : v)));
  }
  return out.flat();
};
// The strips of grass of a verge, of the foot of a wall or of a strip by itself, as tufts() takes them.
const vergeStrips = ({ path, side = 1, width = 2.1, seed = 1, poles = [] }) => {
  const [run, roll] = [course(path, side), chance(seed)];
  const strip = (s0, s1, o0, o1, per, y, tall, n) => {
    const [a, b] = [run.at(s0), run.at(s1)];
    if (!along(a, b).long) return [];
    return [[a, b, Math.min(o0 * side, o1 * side), Math.max(o0 * side, o1 * side), per, y, tall, seed + n]];
  };
  const cut = stops(0, run.long, 3);
  return [
    ...cut.slice(1).flatMap((s, i) => [
      ...strip(cut[i], s, 0.45, width - 0.15, 24, 0.29, 1, i * 3),
      ...strip(cut[i], s, width - 0.4, width + 0.15, 7, 0.28, 1.9, i * 3 + 1),
      ...strip(cut[i], s, 0.15, 0.5, 5, 0.28, 0.7, i * 3 + 2),
    ]),
    // Taller tufts in the green patches and at the foot of the poles.
    ...stops(0, run.long, 2.7).flatMap((s, k) => strip(s, Math.min(run.long, s + 0.5), 0.6 + roll(k, 18), 1.0 + roll(k, 18), 14, 0.295, 1.5, 300 + k)),
    ...poles.flatMap((s, i) => strip(s - 0.45, s + 0.45, 0.6, 1.2, 34, 0.29, 2.2, 500 + i)),
  ];
};
const footStrips = ({ path, side = 1, seed = 1, y = 0.28 }) => [[...path, Math.min(0.03 * side, 0.29 * side), Math.max(0.03 * side, 0.29 * side), 9, y, 2.1, seed]];
export const grassStrips = (item) => {
  if (item.kind === 'verge') return vergeStrips(item);
  if (item.kind === 'foot') return footStrips(item);
  const { path: [a, b], from = 0, to = 0.6, per = 9, seed = 7, y = 0.09, tall = 1 } = item;
  return [[a, b, from, to, per, y, tall, seed]];
};
const tufted = (strips) => strips.flatMap(([a, b, o0, o1, per, y, tall, seed]) => tufts(front(a, b), o0, o1, per, seed, y, tall));
const vergeGrass = (item) => (item.light ? [] : tufted(vergeStrips(item)));

// Dirt banked against whatever stands on the ground from a to b, on the open side, with taller grass in it.
const footFloor = ({ path, side = 1, seed = 1, y = 0.28 }) => {
  const [run, roll] = [course(path, side), chance(seed)];
  return loose([run.at(0, -0.05), run.at(run.long, -0.05), ...stops(0, run.long, 1.1).reverse().map((s, i) => run.at(s, 0.3 + 0.35 * roll(i, 1)))], y + 0.004, DAMP);
};
const footGrass = (item) => (item.light ? [] : tufted(footStrips(item)));

// An open lot between a and b and width across: growth, dry ground and tufts over the one tone of the map.
const lotSpots = ({ path, width, count = 30, seed = 1 }) => {
  const [run, roll] = [course(path), chance(seed)];
  return Array.from({ length: count }, (_, j) => ({ at: run.at(roll(j, 1) * run.long, (roll(j, 2) - 0.5) * width), wide: 0.25 + 0.8 * roll(j, 3), dir: along(...path).dir, j }));
};
const lotFloor = (item) => lotSpots(item).flatMap(({ at, wide, dir, j }) => loose(heap(at, wide, 0.8, dir, (item.seed ?? 1) + j), (item.y ?? 0.124) + 0.001 * (j % 4), [LAWN, DRY, DAMP, BARE, DEEP, LAWN][j % 6]));
// The ground behind a house whose row stands on turf: beaten bare against the wall and along the way out from each door,
// with patches of a lighter or a darker growth beyond.
const BEHIND = 0.214;
// The one green of the street's lawns, which the blades of a yard grow from.
export const MEADOW = [0.33, 0.4, 0.2];
// Grass that grows thicker than the lawn round it, and grass the sun has paled.
const [RANK, PALE] = [[0.31, 0.4, 0.17], [0.4, 0.46, 0.21]];
const backYard = (item) => (item.part && item.part !== 'back' ? [] : backsOf(item).filter(({ house }) => house.back && house.turf).map(({ G, list, mark, house }) => {
  const flat = (s, out) => { const [x, , z] = G.at(s, out, 0); return [x, z]; };
  const reach = Math.max(1, (house.parting ?? Infinity) - 0.4);
  const doors = list.filter((o) => o.kind === 'door').map((o, d) => {
    const long = Math.min(reach, 2 + 1.8 * luck(mark + d, 90));
    const sway = (t) => o.s + o.wide / 2 + 0.3 * Math.sin(t * 2.3 + mark) * t / long + (luck(mark + d, 91) - 0.5) * t * 0.5;
    const half = (t, k) => (0.52 - 0.22 * (t / long)) * (0.8 + 0.4 * luck(mark * 3 + k, 92 + d));
    return { long, sway, half, at: stops(0.1, long, 0.4) };
  });
  return { G, mark, flat, reach, doors };
}));
// Where the lawn grows thicker or paler, rounded and uneven: a star of long points would read as paint.
const growthOf = ({ G, mark, flat, reach }) => Array.from({ length: Math.round(G.long * 0.9) }, (_, g) => ({
  at: flat(0.6 + Math.max(0, G.long - 1.2) * luck(mark * 7 + g, 101), 0.8 + Math.max(0, Math.min(3, reach - 0.8)) * luck(mark * 7 + g, 102)),
  out: 0.8 + Math.max(0, Math.min(3, reach - 0.8)) * luck(mark * 7 + g, 102),
  wide: 0.25 + 0.5 * luck(mark + g, 103), turn: luck(mark + g, 104) * 6.3, pale: (mark + g) % 2,
}));
const wornOut = (mark, k) => 0.3 + 0.55 * luck(mark + k, 93) ** 2;
const yardFloor = (item) => backYard(item).flatMap((yard) => {
  const { G, mark, flat, doors } = yard;
  const along_ = stops(0.05, G.long - 0.05, 0.45);
  const strip = [...along_.map((s) => flat(s, -0.2)), ...along_.map((s, k) => flat(s, wornOut(mark, k))).reverse()];
  // Its own lawn, past all that lies on it: not every lot stands on the street's.
  const far = Math.max(Math.min(3.6, yard.reach) + 0.6, ...growthOf(yard).map(({ out, wide }) => out + 1.5 * wide));
  const rim = stops(-0.7, G.long + 0.7, 0.6);
  const lawn = loose([flat(-0.75, -0.45), flat(G.long + 0.75, -0.45), ...rim.map((s, k) => flat(s, far + 0.3 * luck(mark + k, 94))).reverse()], BEHIND - 0.0155, MEADOW);
  const growth = growthOf(yard).flatMap(({ at, wide, turn, pale }, g) => {
    const ring = Array.from({ length: 14 }, (__, k) => {
      const [a, r] = [(k / 14) * Math.PI * 2, wide * (1 + 0.3 * Math.sin(k * 0.9 + turn) + 0.3 * (luck(mark + g * 14 + k, 105) - 0.5))];
      return [at[0] + r * Math.cos(a), at[1] + 0.75 * r * Math.sin(a)];
    });
    return loose(ring, BEHIND - 0.006 + 0.0004 * g, [RANK, PALE][pale]);
  });
  return [...lawn, ...growth, ...loose(strip, BEHIND, BARE), ...doors.flatMap(({ sway, half, at }, d) => loose(
    [...at.map((t, k) => flat(sway(t) - half(t, k), t)), ...at.map((t, k) => flat(sway(t) + half(t, k + 40), t)).reverse()], BEHIND + 0.001 * (d + 1), BARE))];
});

// Side of the squares of which each yard holds one clump of its lawn, in meters.
const BLADES = 0.11;
// How near a clump may come to a step, a sink or a wall between yards.
const CLEAR = 0.1;
const TRODDEN = [1.45, 1.15, 1.05];
// How far a spot of the ground is from the segment between two others.
const offSegment = (x, z, [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
// Side in meters of the squares things are filed by, so that a spot of a yard is tried against those about it alone.
const SQUARE = 0.4;
// Triangles and segments seen from above, filed in the squares their boxes reach with `margin` round them.
const bySquare = (things, margin) => {
  const squares = new Map();
  things.forEach((points) => {
    const [x0, x1, z0, z1] = [0, 1].flatMap((k) => [Math.min(...points.map((p) => p[k])) - margin, Math.max(...points.map((p) => p[k])) + margin]).map((v) => Math.floor(v / SQUARE));
    for (let i = x0; i <= x1; i++) {
      for (let k = z0; k <= z1; k++) {
        const key = `${i} ${k}`;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key).push(points);
      }
    }
  });
  return (x, z) => squares.get(`${Math.floor(x / SQUARE)} ${Math.floor(z / SQUARE)}`) ?? [];
};
// What of a row stands through the height of its grass, as triangles seen from above.
const standingIn = (item) => ['walls', 'back'].flatMap((part) => {
  const body = DETAIL.villa({ ...item, part });
  return Array.from({ length: body.length / 30 }, (_, i) => [0, 10, 20].map((o) => body.slice(i * 30 + o, i * 30 + o + 3)))
    .filter((t) => Math.min(...t.map((p) => p[1])) < BEHIND + 0.14 && Math.max(...t.map((p) => p[1])) > BEHIND - 0.01)
    .map((t) => t.map(([x, , z]) => [x, z]));
});
const blocks = (x, z, [a, b, c]) => {
  const sides = [[a, b], [b, c], [c, a]].map(([p, q]) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]));
  // A wall seen from above is a sliver with no inside.
  const within = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-6 && (sides.every((v) => v >= 0) || sides.every((v) => v <= 0));
  return within || offSegment(x, z, a, b) < CLEAR || offSegment(x, z, b, c) < CLEAR || offSegment(x, z, c, a) < CLEAR;
};
// Whether a spot lies within a ring, seen from above.
export const inRing = (x, z, ring) => ring.reduce((odd, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ax + ((z - az) * (bx - ax)) / (bz - az) ? !odd : odd;
}, false);
// Whether a spot is on a patch laid on the ground, or so near it that a clump would reach over its edge.
export const onPatch = (x, z, ring) => inRing(x, z, ring) || ring.some((a, i) => offSegment(x, z, a, ring[(i + 1) % ring.length]) < CLEAR);
// The blades of the lawns behind a turfed row, which sward.js draws near the eye: none to speak of where people walk, few
// on the beaten strip by the wall, and everywhere else taller and shorter, darker and paler by patches whose edges they
// cross. x and z are in the street's own meters.
export const yardBlades = (item) => {
  const yards = backYard(item);
  if (!yards.length) return [];
  const solids = bySquare(standingIn(item), CLEAR);
  // Paving stones and bare earth that any street lays in the yards.
  const bare = bySquare(item.bare ?? [], CLEAR);
  return yards.flatMap((yard) => {
  const { G, mark, flat, reach, doors } = yard;
  const growth = growthOf(yard);
  const [across, out] = [Math.round((G.long + 0.9) / BLADES), Math.round((Math.min(3.6, reach) - 0.05) / BLADES)];
  return Array.from({ length: across * out }, (_, i) => {
    const n = mark * 3 + i;
    const s = -0.45 + ((i % across) + luck(n, 111)) * BLADES;
    const t = 0.05 + (Math.floor(i / across) + luck(n, 112)) * BLADES;
    const off = Math.min(9, ...doors.filter(({ long }) => t < long).map(({ sway, half }) => Math.abs(s - sway(t)) - half(t, 0)));
    const beaten = off < 0 || t < wornOut(mark, Math.round(s / 0.45));
    if (beaten ? luck(n, 113) > 0.07 : off < 0.2 && luck(n, 113) > 0.5) return null;
    const [x, z] = flat(s, t);
    // Clumps stand thick here and thin there.
    const thick = 0.5 + 0.3 * Math.sin(x * 5.1 + Math.sin(z * 3.3) * 2) + 0.2 * Math.sin(z * 6.7 - x * 2.9);
    if (luck(n, 118) > 0.45 + 0.75 * thick || solids(x, z).some((t) => blocks(x, z, t))
      || bare(x, z).some((ring) => onPatch(x, z, ring))) return null;
    // Ragged by a hand, so that the blades of one growth stand among those of the next.
    const [u, v] = [x + 0.5 * (luck(n, 114) - 0.5), z + 0.5 * (luck(n, 115) - 0.5)];
    const patch = growth.find(({ at, wide }) => Math.hypot(u - at[0], (v - at[1]) / 0.75) < wide * 1.1);
    const swell = 0.5 + 0.25 * Math.sin(x * 2.3 + z * 1.1) + 0.25 * Math.sin(z * 3.7 - x * 1.9);
    const tall = (0.4 + 0.7 * swell) * (0.6 + 0.8 * luck(n, 117)) * (beaten || off < 0.2 ? 0.6 : 1) * (patch ? (patch.pale ? 0.8 : 1.25) : 1);
    // The roots take the color of the ground under them; what is trodden is dry.
    const tint = beaten ? TRODDEN : (patch ? (patch.pale ? PALE : RANK) : MEADOW).map((c, k) => c / MEADOW[k]);
    return { x, z, y: BEHIND - 0.012, tall, tint, n };
  }).filter(Boolean);
  });
};

// A mown lawn laid as a patch of its own: a dull green broken by thin and parched spots, under clumps that sward.js draws
// near the eye. Sparser than a yard's, which is small and seen from its door.
const MOWN = 0.15;
const RUN = 0.5;
// A dry, pale olive with yellow in it, lighter than the verge.
const DULL = [0.47, 0.48, 0.27];
const PARCHED = [0.61, 0.56, 0.32];
const WORN = [0.57, 0.47, 0.31];
// Where the grass is thin, with the earth showing, or parched: one spot to some 9 m2, each wholly inside the lawn, so that
// the floor and the blades over it agree.
const spotsOf = ({ path, seed = 1 }) => {
  const [xs, zs] = [0, 1].map((k) => path.map((p) => p[k]));
  const [x0, z0, wide, deep] = [Math.min(...xs), Math.min(...zs), Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
  const roll = chance(seed);
  return Array.from({ length: Math.round((wide * deep) / 9) }, (_, i) => {
    const [x, z] = [x0 + wide * roll(i, 1), z0 + deep * roll(i, 2)];
    const out = 0.35 + 0.9 * roll(i, 3) ** 2;
    const ring = Array.from({ length: 12 }, (__, k) => {
      const [a, r] = [(k / 12) * Math.PI * 2, out * (1 + 0.35 * Math.sin(k * 1.7 + i) + 0.4 * (roll(i * 12 + k, 4) - 0.5))];
      return [x + r * Math.cos(a), z + 0.7 * r * Math.sin(a)];
    });
    return { ring, thin: roll(i, 5) < 0.4 };
  }).filter(({ ring }) => ring.every(([x, z]) => inRing(x, z, path)));
};
// Where a mown lawn meets a yard of bare earth: spots along the yard's edge, each with the way into the earth. Ruts and
// wheel patches are too small to count, and between two yards there is no grass.
const YARD_SIZED = 12;
const area = (ring) => Math.abs(ring.reduce((sum, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return sum + ax * bz - bx * az;
}, 0)) / 2;
export const seamOf = ({ path, bare = [] }) => {
  const yards = bare.filter((ring) => area(ring) > YARD_SIZED);
  const onEarth = (x, z) => yards.some((ring) => inRing(x, z, ring));
  return yards.flatMap((ring) => ring.flatMap((a, i) => {
    const { long, dir } = along(a, ring[(i + 1) % ring.length]);
    return Array.from({ length: Math.floor(long / 0.3) }, (_, k) => {
      const [x, z] = [a[0] + dir[0] * (k + 0.5) * 0.3, a[1] + dir[1] * (k + 0.5) * 0.3];
      const [left, right] = [onEarth(x - dir[1] * 0.3, z + dir[0] * 0.3), onEarth(x + dir[1] * 0.3, z - dir[0] * 0.3)];
      if (!inRing(x, z, path) || left === right) return null;
      return { x, z, into: left ? [-dir[1], dir[0]] : [dir[1], -dir[0]] };
    }).filter(Boolean);
  }));
};
// Tongues of grass on the earth and crumbs of earth in the grass, up to half a meter either way, so the two run into each
// other instead of parting on a line.
const seamFloor = (item) => {
  const roll = chance((item.seed ?? 1) + 17);
  return seamOf(item).flatMap(({ x, z, into }, i) => {
    const grass = i % 3 !== 2;
    const far = (grass ? 1 : -1) * (roll(i, 1) ** 1.5) * 0.45;
    const out = 0.07 + 0.2 * roll(i, 2) * (1 - Math.abs(far));
    const ring = Array.from({ length: 7 }, (_, k) => {
      const [a, r] = [(k / 7) * Math.PI * 2, out * (0.55 + 0.9 * roll(i * 7 + k, 3))];
      return [x + into[0] * far + r * Math.cos(a), z + into[1] * far + r * Math.sin(a)];
    });
    if (!ring.every((p) => inRing(p[0], p[1], item.path))) return [];
    return loose(ring, item.y + (grass ? 0.028 : 0.005) + 0.0002 * (i % 5), grass ? DULL : WORN);
  });
};
const mownFloor = (item) => [
  ...seamFloor(item),
  ...loose(frayed(item.path, item.ragged ?? 0.15), item.y, DULL),
  ...spotsOf(item).flatMap(({ ring, thin }, i) => loose(ring, item.y + 0.0004 * (1 + (i % 8)), thin ? WORN : PARCHED)),
];
export const mownBlades = (item) => {
  const edge = frayed(item.path, item.ragged ?? 0.15);
  const [xs, zs] = [0, 1].map((k) => edge.map((p) => p[k]));
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const [across, down] = [Math.ceil((Math.max(...xs) - x0) / MOWN), Math.ceil((Math.max(...zs) - z0) / MOWN)];
  // Grass runs onto a yard's earth, never onto a rut or a wheel patch beside it.
  const [yards, patches] = [true, false].map((big) => bySquare((item.bare ?? []).filter((ring) => area(ring) > YARD_SIZED === big), CLEAR));
  const spots = bySquare(spotsOf(item).map(({ ring, thin }) => Object.assign(ring, { thin })), CLEAR);
  const seam = bySquare(seamOf(item).map(({ x, z }) => [[x, z]]), RUN);
  // How far a spot is from where the lawn meets a yard of earth.
  const off = (x, z) => seam(x, z).reduce((best, [[a, b]]) => Math.min(best, Math.hypot(x - a, z - b)), Infinity);
  const mark = (item.seed ?? 1) * 7919;
  return Array.from({ length: across * down }, (_, i) => {
    const n = mark + i;
    const x = x0 + ((i % across) + luck(n, 111)) * MOWN;
    const z = z0 + (Math.floor(i / across) + luck(n, 112)) * MOWN;
    // The edge of the growth wavers past that of the ground under it.
    if (!inRing(x + 0.2 * Math.sin(z * 4.1 + x * 1.7), z + 0.2 * Math.sin(x * 3.7 - z * 1.3), edge)) return null;
    const spot = spots(x, z).find((ring) => inRing(x, z, ring));
    const thick = 0.5 + 0.3 * Math.sin(x * 2.1 + Math.sin(z * 1.3) * 2) + 0.2 * Math.sin(z * 2.7 - x * 0.9);
    if (luck(n, 118) > (spot?.thin ? 0.12 : 0.4 + 0.7 * thick)) return null;
    // Grass runs on into the earth, ever thinner.
    if (patches(x, z).some((ring) => onPatch(x, z, ring))) return null;
    if (yards(x, z).some((ring) => onPatch(x, z, ring)) && luck(n, 121) > 0.8 * (1 - off(x, z) / RUN)) return null;
    const tall = (0.45 + 0.6 * luck(n, 117)) * (0.6 + 0.8 * thick) * (spot ? 0.6 : 1);
    const shade = 0.85 + 0.3 * luck(n, 114);
    return { x, z, y: item.y - 0.008, tall, tint: (spot ? PARCHED : DULL).map((c, k) => (c * shade) / MEADOW[k]), n };
  }).filter(Boolean);
};

// Sparse grass where a yard of earth gives way to what is beside it.
const yardGrass = ({ path, y, weedy, light, seed = 1 }) => (weedy && !light ? path.flatMap((a, i) => {
  const b = path[(i + 1) % path.length];
  return tufts(front(a, b), -0.3, 0.3, 4, seed + i, y, 2);
}) : []);
const lotGrass = (item) => (item.light ? [] : lotSpots(item).filter(({ j }) => j % 3 === 0).flatMap(({ at: [x, z], j }) => tufts(front([x - 0.5, z], [x + 0.5, z]), -0.3, 0.3, 16, (item.seed ?? 1) + j, (item.y ?? 0.124) + 0.002, 1.6)));

const LIGHTENS = new Set([...CLOSE, ...ALLEY_LIGHTENS, ...GATES_LIGHTEN, ...GALHETAS_LIGHTENS, ...LESTE_LIGHTENS, ...ROADSIDE_LIGHTENS, ...SEAFRONT_LIGHTENS, ...BOATYARD_LIGHTENS, ...FENCES_LIGHTENS, 'verge', 'foot', 'lot', 'ground', 'leaves', 'stones', 'hut', 'boat', 'tractor']);
// A walk poured in bays: each slab a little off in tone and level, dark earth in the joints, the edge by the road knocked
// about, and cracks across some. path runs along the side away from the road, which lies to its left.
const poured = ({ path: [a, b], wide = 2, color = [0.55, 0.54, 0.5], bay = 2.3, y = 0.138, seed = 1, worn = 0.07 }) => {
  const F = front(a, b);
  const roll = (n, k) => (Math.abs(Math.sin(n * 12.9898 + k * 78.233 + seed * 3.7)) * 43758.5453) % 1;
  const face = (points, up, tone, surface = 'concrete') => {
    const at = points.map(([s, out]) => [...F.at(Math.max(0, Math.min(F.long, s)), out, up), 0, 1, 0, ...paint(tone, surface)]);
    return at.slice(2).flatMap((c, i) => [...at[0], ...at[i + 1], ...c]);
  };
  // A thin jagged line from one place to another.
  const line = (n, [s0, o0], [s1, o1], thick, up) => {
    const at = (t) => [s0 + (s1 - s0) * t + (t % 1 ? 0.16 * (roll(n, 40 + t * 7) - 0.5) : 0), o0 + (o1 - o0) * t];
    return Array.from({ length: 6 }, (_, i) => {
      const [p, q] = [at(i / 6), at((i + 1) / 6)];
      return face([[p[0] - thick, p[1]], [p[0] + thick, p[1]], [q[0] + thick, q[1]], [q[0] - thick, q[1]]], up, shade(color, 0.42));
    }).flat();
  };
  const bays = Math.max(1, Math.round(F.long / bay));
  const step = F.long / bays;
  const rows = wide > 1.6 ? Math.round(wide / 1.25) : 1;
  return [
    ...face([[0, 0], [F.long, 0], [F.long, wide - 0.06], [0, wide - 0.06]], y - 0.012, shade(color, 0.48)),
    ...Array.from({ length: bays }, (_, i) => Array.from({ length: rows }, (__, r) => {
      const n = i * 7 + r;
      const [s0, s1] = [i * step + 0.009, (i + 1) * step - 0.009];
      const [o0, o1] = [(r * wide) / rows + 0.008, ((r + 1) * wide) / rows - 0.008];
      const edge = r === rows - 1;
      const ragged = (k) => o1 - (edge ? worn * roll(n, k) ** 2 * 2 : 0);
      const broken = edge && roll(n, 8) < 0.3 ? 0.18 + 0.4 * roll(n, 9) : 0;
      const tone = shade(color, 0.9 + 0.16 * roll(n, 1));
      const up = y + 0.004 * (roll(n, 2) - 0.5);
      const ring = [[s0, o0], [s1, o0], ...(broken ? [[s1, ragged(3) - broken], [s1 - broken, ragged(4)]] : [[s1, ragged(3)]]),
        [s0 + (s1 - s0) * 0.66, ragged(5)], [s0 + (s1 - s0) * 0.33, ragged(6)], [s0, ragged(7)]];
      const stain = roll(n, 20) < 0.35;
      const [cs, co, cr] = [s0 + (s1 - s0) * roll(n, 21), o0 + (o1 - o0) * roll(n, 22), 0.15 + 0.4 * roll(n, 23)];
      return [
        ...face(ring, up, tone),
        ...(roll(n, 10) < 0.4 ? line(n, [s0 + (s1 - s0) * (0.15 + 0.7 * roll(n, 11)), o0], [s0 + (s1 - s0) * (0.15 + 0.7 * roll(n, 12)), o1 - 0.1], 0.005, up + 0.002) : []),
        ...(stain ? face(Array.from({ length: 9 }, (_, k) => {
          const [turn, r_] = [(k / 9) * Math.PI * 2, cr * (0.6 + 0.6 * roll(n * 9 + k, 24))];
          return [Math.max(s0, Math.min(s1, cs + Math.cos(turn) * r_)), Math.max(o0, Math.min(o1 - 0.12, co + Math.sin(turn) * r_ * 0.6))];
        }), up + 0.001, shade(tone, 0.86)) : []),
      ];
    }).flat()).flat(),
  ];
};

const BODY = { poured: () => [], ...DETAIL, ...ALLEY, ...GATES, ...RIVERSIDE, ...GALHETAS, ...LESTE, ...ROADSIDE, ...SEAFRONT, ...BOATYARD, ...FENCES, verge: vergeGrass, foot: footGrass, lot: lotGrass, ground: yardGrass, leaves, foliage, bloom, stones, tables, shed, gable, panel, lean, hut, curb, posts, bollards, hedge: () => [], slim: () => [], board, signpost, noParking, poles, boat, cradle, dish, tractor, rocks, hip, canopy, slats, coil, shelter, bins, diamond, pile, tires, rubble };
const FLOOR = {
  ...ALLEY_FLOOR,
  ...GALHETAS_FLOOR,
  poured,
  villa: yardFloor,
  verge: vergeFloor,
  foot: footFloor,
  lot: lotFloor,
  ground: (item) => {
    const { path, color, surface, y, ragged, loose: broken, mown } = item;
    if (mown) return mownFloor(item);
    const ring = ragged ? frayed(path, ragged) : path;
    return broken ? loose(ring, y, color) : patch(ring, y, paint(color, surface));
  },
  ...LESTE_FLOOR,
  paving: (item) => {
    const { path, width, color, surface = 'pavers', y, damp } = item;
    const band = surface === 'cobbles' || damp ? tracked(path, width, y, color, damp ? SODDEN : LANE, surface, item)
      : surface === 'asphalt' ? tracked(path, width, y, color, CAR_LANE, surface, item) : ribbon(path, width, y, paint(color, surface));
    return [...band, ...ragged(item)];
  },
};

// What no eye can find: a triangle with no area, or one wholly under the ground.
const seen = (mesh) => {
  const kept = [];
  for (let i = 0; i < mesh.length; i += 30) {
    const [ux, uy, uz] = [mesh[i + 10] - mesh[i], mesh[i + 11] - mesh[i + 1], mesh[i + 12] - mesh[i + 2]];
    const [vx, vy, vz] = [mesh[i + 20] - mesh[i], mesh[i + 21] - mesh[i + 1], mesh[i + 22] - mesh[i + 2]];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9 || Math.max(mesh[i + 1], mesh[i + 11], mesh[i + 21]) < -0.03) continue;
    for (let k = i; k < i + 30; k++) kept.push(mesh[k]);
  }
  return kept;
};
// A face pressed against a larger one that looks the other way, as the back of a sill against its wall, is shut inside
// that wall. Two faces of one size are kept: they are the two sides of a sheet.
export const unburied = (mesh) => {
  const count = mesh.length / 30;
  // For each triangle: its normal, how far its plane is from the middle of the street, its area and its box.
  const about = new Float64Array(count * 11);
  const planes = new Map();
  for (let n = 0, i = 0; n < count; n++, i += 30) {
    const [ux, uy, uz] = [mesh[i + 10] - mesh[i], mesh[i + 11] - mesh[i + 1], mesh[i + 12] - mesh[i + 2]];
    const [vx, vy, vz] = [mesh[i + 20] - mesh[i], mesh[i + 21] - mesh[i + 1], mesh[i + 22] - mesh[i + 2]];
    let [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    [x, y, z] = [x / length, y / length, z / length];
    // Both ways of facing in one plane are filed together.
    const way = (Math.abs(x) > 0.05 ? x : Math.abs(y) > 0.05 ? y : z) < 0 ? -1 : 1;
    const far = way * (x * mesh[i] + y * mesh[i + 1] + z * mesh[i + 2]);
    about.set([x, y, z, far, length / 2, way], n * 11);
    for (let k = 0; k < 3; k++) about[n * 11 + 6 + k] = Math.min(mesh[i + k], mesh[i + 10 + k], mesh[i + 20 + k]) - 0.002;
    const key = (Math.round(way * x * 50) + 60) * 1e10 + (Math.round(way * y * 50) + 60) * 1e8 + (Math.round(way * z * 50) + 60) * 1e6 + Math.round(far * 100);
    const plane = planes.get(key);
    if (plane) plane.push(n);
    else planes.set(key, [n]);
  }
  const holds = (n, px, py, pz) => {
    const i = n * 30;
    for (let k = 0; k < 3; k++) {
      const a = i + k * 10, b = i + ((k + 1) % 3) * 10;
      const [ex, ey, ez, wx, wy, wz] = [mesh[b] - mesh[a], mesh[b + 1] - mesh[a + 1], mesh[b + 2] - mesh[a + 2], px - mesh[a], py - mesh[a + 1], pz - mesh[a + 2]];
      const side = (ey * wz - ez * wy) * about[n * 11] + (ez * wx - ex * wz) * about[n * 11 + 1] + (ex * wy - ey * wx) * about[n * 11 + 2];
      if (side < -0.001 * Math.sqrt(ex * ex + ey * ey + ez * ez)) return false;
    }
    return true;
  };
  const buried = new Uint8Array(count);
  planes.forEach((plane) => {
    // Most planes hold faces that all look one way, which nothing can shut.
    if (plane.every((n) => about[n * 11 + 5] === about[plane[0] * 11 + 5])) return;
    // The largest first: the search for covers stops at the first one too small to be one.
    const ways = [1, -1].map((way) => plane.filter((n) => about[n * 11 + 5] === way).sort((a, b) => about[b * 11 + 4] - about[a * 11 + 4]));
    ways.forEach((list, w) => list.forEach((n) => {
      const i = n * 30, at = n * 11;
      let covers, mx, my, mz;
      for (const o of ways[1 - w]) {
        if (about[o * 11 + 4] <= about[at + 4] * 1.3) break;
        if (Math.abs(about[o * 11 + 3] - about[at + 3]) >= 0.001) continue;
        if (covers === undefined) {
          mx = (mesh[i] + mesh[i + 10] + mesh[i + 20]) / 3;
          my = (mesh[i + 1] + mesh[i + 11] + mesh[i + 21]) / 3;
          mz = (mesh[i + 2] + mesh[i + 12] + mesh[i + 22]) / 3;
          covers = [];
        }
        if (about[o * 11 + 6] <= mx && about[o * 11 + 7] <= my && about[o * 11 + 8] <= mz) covers.push(o);
      }
      if (!covers?.length) return;
      // Its middle and its corners, drawn in a little so that a shared edge does not decide.
      for (let corner = 0; corner < 4; corner++) {
        const k = i + corner * 10;
        const px = corner < 3 ? mesh[k] * 0.98 + mx * 0.02 : mx;
        const py = corner < 3 ? mesh[k + 1] * 0.98 + my * 0.02 : my;
        const pz = corner < 3 ? mesh[k + 2] * 0.98 + mz * 0.02 : mz;
        if (!covers.some((o) => holds(o, px, py, pz))) return;
      }
      buried[n] = 1;
    }));
  });
  if (!buried.includes(1)) return mesh;
  const kept = [];
  for (let n = 0; n < count; n++) if (!buried[n]) for (let k = n * 30; k < n * 30 + 30; k++) kept.push(mesh[k]);
  return kept;
};
// Items of other kinds, such as the trees and the ground kept clear, are read by landmarks.js.
// The highest of the floor's triangles over a spot, or the bare terrain.
export const heightOf = (floor, x, z) => {
  let top = 0;
  for (let i = 0; i < floor.length; i += 30) {
    const sides = [0, 10, 20].map((o) => {
      const [a, b] = [i + o, i + ((o + 10) % 30)];
      return (floor[b] - floor[a]) * (z - floor[a + 2]) - (floor[b + 2] - floor[a + 2]) * (x - floor[a]);
    });
    if (floor[i + 1] > top && (sides.every((v) => v >= 0) || sides.every((v) => v <= 0))) top = floor[i + 1];
  }
  return top;
};
// Round a tree whose floor ends within reach of its foot, how high the floor is anywhere near it: heightOf over the few
// triangles there. Undefined elsewhere, where one height serves.
const RIM = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
const edgeOf = (floor, px, pz, reach) => {
  const near = [];
  for (let i = 0; i < floor.length; i += 30) {
    const [xs, zs] = [0, 2].map((a) => [floor[i + a], floor[i + 10 + a], floor[i + 20 + a]]);
    if (Math.min(...xs) <= px + reach && Math.max(...xs) >= px - reach && Math.min(...zs) <= pz + reach && Math.max(...zs) >= pz - reach) {
      for (let j = i; j < i + 30; j++) near.push(floor[j]);
    }
  }
  const top = heightOf(near, px, pz);
  const level = [reach / 4, reach / 2, reach].every((far) => RIM.every(([c, s]) => Math.abs(heightOf(near, px + c * far, pz + s * far) - top) < 0.05));
  return level ? undefined : (x, z) => heightOf(near, x, z);
};
// A floor that stands above what lies past its end comes down to it over the last meters: a ramp brings everything laid
// within span of its line, along path to the cut, from its own height to low.
const sunk = (mesh, ramps) => {
  if (!ramps.length) return mesh;
  const down = ramps.map(({ path: [from, cut], sink, span, drop, reach = 3 }) => ({ cut, dir: along(from, cut).dir, sink, span, drop, far: reach + 1 }));
  const out = mesh.slice();
  for (let i = 0; i < out.length; i += 10) {
    down.forEach(({ cut: [x, z], dir: [u, v], sink, span, drop, far }) => {
      const s = (out[i] - x) * u + (out[i + 2] - z) * v + sink;
      if (s > 0 && s < sink + far && Math.abs((out[i + 2] - z) * u - (out[i] - x) * v) <= span) out[i + 1] -= drop * Math.min(1, s / sink);
    });
  }
  return out;
};
export const streetscape = ({ items, sown, x = 0, z = 0 }) => {
  // The plants of a sown street are not part of its mesh: sward.js draws them.
  // concat copies whole arrays: flatMap over some million numbers is several times slower. The trees of a sown street
  // keep their wood here.
  const ramps = items.filter((item) => item.kind === 'ramp');
  const hollows = hollowsOf(items);
  const floor = sunk(items.flatMap((item) => standingAt([x, z], () => FLOOR[item.kind]?.(item.kind === 'track' ? { ...item, hollows } : item)) ?? []), ramps);
  // What gathers round a trunk lies on whatever the street has laid there.
  const rooted = items.map((item) => (item.kind === 'crowns' || item.kind === 'thicket' ? { ...item, under: item.path.map(([px, pz]) => heightOf(floor, px, pz)), lie: item.path.map(([px, pz]) => edgeOf(floor, px, pz, item.kind === 'thicket' ? 1.3 : 0.65)) } : item));
  // The earth that lies over an edge follows the floor down its ramp.
  const laid = (item, mesh) => (item.kind === 'brim' || item.kind === 'setts' ? sunk(mesh, ramps) : mesh);
  const body = (list) => [].concat(...list.map((item) => (sown && sowable(item) ? [] : standingAt([x, z], () => leanly(sown, () => BODY[item.kind] && laid(item, BODY[item.kind](sown ? { ...item, sown } : item)))) ?? [])));
  const [fine, light] = [body(rooted), items.some((item) => LIGHTENS.has(item.kind)) && body(rooted.map((item) => ({ ...item, light: true, ...(sown && { afar: true }) })))];
  const thrift = sown ? (mesh) => unburied(seen(mesh)) : (mesh) => mesh;
  return {
    floor,
    body: thrift(fine),
    // What stands for the close pieces once the eye has moved off, where that is any lighter.
    ...(light && light.length < fine.length && { far: thrift(light) }),
  };
};
