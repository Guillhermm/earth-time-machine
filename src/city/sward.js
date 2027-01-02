// Grass and shrubs of a street marked as sown, the lawns behind turfed rows, and the pieces of the bridges: a few shapes drawn many times over, each
// turned, sized and tinted on its own, in place of one mesh that holds every one of them.
import { GREENS, card, coat, crownLeaves, front, luck, placesOf, shrub, standingAt, tufts } from './detail.js';
import { meadowClump, meadowSpots, thicketLeaves } from './riverside.js';
import { bridgePieces, plankShape, stoneShape } from './bridges.js';
import { box } from './shapes.js';
import { MEADOW, grassStrips, inRing, mownBlades, yardBlades } from './street.js';

// Floats of one plant: east, south, height, turn, its size along, up and across, whether the height is over the sea and not
// over the ground, and the tint.
export const PLANT = 11;
const VARIANTS = 4;
// A shrub is the heaviest of the shapes, and its turn and size already tell one from the next.
const SHRUBS = 2;
const MODEL = { wide: 1.5, tall: 1.5, gray: 0.5 };
const LEAVES = { fine: { cards: 90, leaf: 0.28 }, broad: { cards: 70, leaf: 0.45 } };
// Within near every plant is whole; from there to far the simple shape stands, fewer of them the farther, down to keep of
// their number; past far the ground alone shows.
export const RANGES = {
  meadow: { near: 12, far: 42, keep: 0.12 },
  tuft: { near: 14, far: 30, keep: 0.15 },
  // A lawn's clump has all its blades only within `whole` meters, and the light modes draw `light` of its clumps, simple.
  lawn: { near: 14, far: 30, keep: 0.15, whole: 4, light: 0.75 },
  // A lawn by a street is wide: it gives way sooner, and the light modes leave it to the ground.
  mown: { near: 10, far: 20, keep: 0.12, whole: 3.5, light: 0 },
  shrub: { near: 22, far: 220, keep: 1 },
  leaves: { near: 30, far: 450, keep: 1 },
};
// Seen from high up, blades are smaller than a pixel and the lawn's own color says as much: past `from` meters over the
// ground they thin, until at `to` only `least` of them stand. Each shrinks over a `band` of ranks before it goes, so that
// none vanishes at once while the eye climbs, and no ring shows on the ground.
export const LIFT = { from: 4, to: 28, least: 0.2, band: 0.25 };
const thinnedAt = (height) => {
  const up = Math.min(1, Math.max(0, (height - LIFT.from) / (LIFT.to - LIFT.from)));
  return 1 + LIFT.band - up * up * (3 - 2 * up) * (1 + LIFT.band - LIFT.least);
};
// The leaves of a tree are drawn in clumps of this many, each clump standing for as many of its cards.
const CLUMP = 8;
const CARD = 0.8;

const gray = [MODEL.gray, MODEL.gray, MODEL.gray];
export const sowable = ({ kind, flower, box, mown }) => Boolean(mown) || kind === 'meadow' || kind === 'verge' || kind === 'foot' || kind === 'grass' || (kind === 'shrubs' && !flower && !box);

// A row whose back stands on turf has its lawn drawn here, sown or not. Finding where its blades stand, like those of a mown
// patch, takes more than a frame has.
const turfed = ({ kind, style }) => kind === 'villa' && Boolean(style?.turf);
export const hasSward = ({ sown, items = [] }) => Boolean(sown) || items.some(turfed);
const grows = (street) => street.items.filter((item) => turfed(item) || (street.sown && (sowable(item) || item.kind === 'crowns' || item.kind === 'thicket')));

// Whether a wall or the skip stands on a spot.
const within = ({ solid }, x, z) => Boolean(solid?.some((ring) => inRing(x, z, ring)));

const leafKey = (kind, leaf, v) => `shrub-${kind}-${leaf <= 0.32 ? 'fine' : 'broad'}-${v}`;

// The shapes a name stands for, whole and simple, built about the origin.
export const shapeOf = (name) => {
  const [family, ...rest] = name.split('-');
  const v = Number(rest.at(-1));
  if (family === 'box') {
    // One meter each way, standing on its foot.
    const whole = box([-0.5, 0, -0.5], [0.5, 1, 0.5], coat([1, 1, 1], rest[0]));
    return [whole, whole];
  }
  if (family === 'plank') return [plankShape(v), plankShape(v)];
  if (family === 'stone') return [stoneShape(v), stoneShape(v)];
  if (family === 'blot') return [blotShape(v), blotShape(v)];
  if (family === 'meadow') return [meadowClump(v, false), meadowClump(v, true)];
  if (family === 'tuft') {
    const whole = tufts(front([0, 0], [1, 0]), 0, 0, 1, 17 + v * 29, 0, 1);
    // tufts() sets its one clump somewhere along the meter it is given.
    const along = luck(0, 17 + v * 29);
    const points = whole.map((q, i) => (i % 10 === 0 ? q - along : q));
    return [points, points.slice(0, points.length / 2)];
  }
  if (family === 'lawn') {
    return [lawnClump(v, 16), lawnClump(v, 6, 1.6)];
  }
  if (family === 'mown') return [lawnClump(v, 12, 1.3), lawnClump(v, 5, 2)];
  if (family === 'leaves') {
    const [kind] = rest;
    const clump = (many, size) => Array.from({ length: many }, (_, i) => {
      const n = v * 89 + i;
      const at = [luck(n, 41) - 0.5, (luck(n, 42) - 0.5) * 0.8, luck(n, 43) - 0.5];
      return card(at, size * (0.7 + 0.6 * luck(n, 44)), Number(kind), gray, n);
    }).flat();
    return [clump(CLUMP, CARD), clump(3, CARD * 1.5)];
  }
  const [kind, size] = rest;
  return [false, true].map((light) => shrub([0, 0], { wide: MODEL.wide, tall: MODEL.tall, ...LEAVES[size], color: gray, seed: 31 + v * 57, kinds: [Number(kind)], light }));
};

// A clump of mown grass: short narrow blades, some lying over, the color of the ground at the root and paler at the tip.
// Lit as the ground is, so that none reads dark against it.
const TIP = [1.75, 1.65, 1.35];
// From farther off fewer blades, broader, cover as much.
const lawnClump = (v, blades, broad = 1) => Array.from({ length: blades }, (_, i) => {
  const n = v * 37 + i;
  const [a, r, turn] = [luck(n, 51) * Math.PI * 2, 0.07 * Math.sqrt(luck(n, 52)), luck(n, 53) * Math.PI * 2];
  const [x, z] = [r * Math.cos(a), r * Math.sin(a)];
  const lying = luck(n, 54) < 0.22;
  const [reach, high] = lying ? [0.04 + 0.025 * luck(n, 55), 0.012] : [0.008 + 0.03 * luck(n, 55), 0.035 + 0.042 * luck(n, 56)];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  // Tipped a little the way the blade leans, so that the sun tells one from the next.
  const corner = (px, y, pz, color) => [px, y, pz, 0.34 * c, 0.94, 0.34 * s, ...color, 0];
  const tip = MEADOW.map((m, k) => m * TIP[k] * (0.78 + 0.34 * luck(n, 57)));
  const half = 0.006 * broad;
  return [...corner(x - s * half, 0, z + c * half, MEADOW), ...corner(x + s * half, 0, z - c * half, MEADOW), ...corner(x + c * reach, high, z + s * reach, tip)];
}).flat();

const plants = (item) => {
  if (item.kind === 'crowns' || item.kind === 'thicket') {
    // Every eighth card gives its place, size and green to a clump.
    return (item.kind === 'crowns' ? crownLeaves : thicketLeaves)(item).filter((_, i) => i % CLUMP === 0)
      .map(({ at: [x, y, z], size, kind, tone, n }) => [`leaves-${kind}-${n % VARIANTS}`, x, z, y, luck(n, 35) * Math.PI * 2, size / CARD, size / CARD, size / CARD, 0, ...tone.map((c) => c / MODEL.gray)]);
  }
  if (item.mown) {
    return mownBlades(item).filter(({ x, z }) => !within(item, x, z)).map(({ x, z, y, tall, tint, n }) => [`mown-${n % (VARIANTS + 2)}`, x, z, y, luck(n, 116) * Math.PI * 2, 1.6, tall, 1.6, 0, ...tint]);
  }
  if (item.kind === 'meadow') {
    return meadowSpots(item).filter(({ at: [x, z] }) => !within(item, x, z)).map(({ at: [x, z], high, color, n }) => [`meadow-${n % (VARIANTS + 2)}`, x, z, 0, luck(n, 31) * Math.PI * 2, 1, high, 1, 0, ...color]);
  }
  if (item.kind === 'shrubs') {
    const { wide = 1.2, tall = 1.4, leaf = 0.34, color, kinds = [0], seed = 0, skip = [] } = item;
    return placesOf(item).flatMap(([x, z], i) => {
      if (skip.includes(i)) return [];
      const n = i + seed + Math.round(tall * 13);
      const tone = color ?? GREENS[n % GREENS.length];
      const high = tall * (0.75 + 0.5 * luck(i, 5));
      // The shape is stretched to the plant, its leaves with it: pick the one whose leaves come out nearest.
      const stretch = Math.sqrt((wide / MODEL.wide) * (high / MODEL.tall));
      return [[leafKey(kinds[Math.floor(luck(n, 7) * kinds.length)], leaf / stretch, n % SHRUBS), x, z, 0, luck(n, 33) * Math.PI * 2, wide / MODEL.wide, high / MODEL.tall, wide / MODEL.wide, 0, ...tone.map((c) => c / MODEL.gray)]];
    });
  }
  if (item.kind === 'villa') {
    return yardBlades(item).map(({ x, z, y, tall, tint, n }) => [`lawn-${n % (VARIANTS + 2)}`, x, z, y, luck(n, 116) * Math.PI * 2, 1.5, tall, 1.5, 0, ...tint]);
  }
  return grassStrips(item).flatMap(([a, b, o0, o1, per, y, tall, seed]) => {
    const F = front(a, b);
    return Array.from({ length: Math.round(F.long * per) }, (_, i) => {
      const [x, , z] = F.at(luck(i, seed) * F.long, o0 + luck(i, seed + 1) * (o1 - o0), 0);
      if (within(item, x, z)) return null;
      return [`tuft-${(i + seed) % (VARIANTS + 2)}`, x, z, y, luck(i, seed + 9) * Math.PI * 2, 1, tall * (0.6 + 0.8 * luck(i, seed + 3)), 1, 0, 1, 1, 1];
    }).filter(Boolean);
  });
};

// Finding where the grass of a row may stand builds the whole of its houses, more than a frame has: the worker that shapes
// the street finds it, and it comes with the street.
const found = new WeakMap();
const plantsOf = (item, street) => found.get(item) ?? standingAt([street.x, street.z], () => plants(item));
export const lawnsOf = (street) => (street.items ?? []).flatMap((item, i) => (turfed(item) || item.mown ? [[i, plantsOf(item, street)]] : []));
export const supply = (street, lawns) => lawns.forEach(([i, list]) => found.set(street.items[i], list));

// Every plant of the sown streets, in city meters, with a rank that says which give way first as they thin out.
export const sow = (placed) => placed.filter(hasSward).flatMap((street) => grows(street)
  // What stands where decides how the back of a house is laid out.
  .flatMap((item) => plantsOf(item, street).map(([name, x, z, ...rest]) => ({ name, row: [street.x + x, street.z + z, ...rest], from: street.from, to: street.to })))
  // The eighth number of a row is 1 on a piece of a bridge, and -1 on a plant of a street laid on the terrain.
  .map((plant) => { if (street.laid === 'terrain') plant.row[7] = -1; return plant; }))
  .concat(placed.filter(({ model }) => model === 'bridge').flatMap(bridgePieces))
  .map((plant, i) => Object.assign(plant, { rank: luck(i, 77) }));

// Side in meters of the squares the plants are filed by, so that those far from the viewer are passed over together.
const CELL = 8;
// The plants as typed arrays, one square after another, so that gathering them as the viewer walks is a loop over numbers
// with room for its answer already made.
export const arrange = (plants) => {
  const cellOf = ({ row }) => `${Math.floor(row[0] / CELL)} ${Math.floor(row[1] / CELL)}`;
  const filed = new Map();
  plants.filter(({ band }) => !band).forEach((plant) => {
    const key = cellOf(plant);
    if (!filed.has(key)) filed.set(key, []);
    filed.get(key).push(plant);
  });
  const sorted = [...filed.values()].flat();
  const pieces = plants.filter(({ band }) => band);
  const names = [...new Set([...sorted.flatMap(({ name }) => [name, `${name}:far`]), ...pieces.map(({ name }) => name)])];
  const beds = new Map(names.map((name, i) => [name, i]));
  const sizes = new Int32Array(names.length);
  sorted.forEach(({ name }) => {
    sizes[beds.get(name)] += PLANT;
    sizes[beds.get(`${name}:far`)] += PLANT;
  });
  pieces.forEach(({ name }) => { sizes[beds.get(name)] += PLANT; });
  // A piece of a bridge comes and goes with the whole of it, so those of one bridge and one distance are copied together,
  // and measured from the bridge and not from itself.
  const wholes = new Map();
  pieces.forEach(({ name, row, from, to, about, band }) => {
    const key = `${about.x} ${about.z} ${band}`;
    if (!wholes.has(key)) wholes.set(key, { ...about, from, to, band, rows: new Map() });
    const { rows: shapes } = wholes.get(key);
    if (!shapes.has(beds.get(name))) shapes.set(beds.get(name), []);
    shapes.get(beds.get(name)).push(...row);
  });
  const groups = [...wholes.values()].map((group) => ({ ...group, rows: [...group.rows].map(([bed, list]) => [bed, Float32Array.from(list)]) }));
  const column = (of, Type = Float64Array) => Type.from(sorted, of);
  let first = 0;
  const cells = [...filed.values()].map((list) => {
    const [xs, zs] = [0, 1].map((k) => list.map(({ row }) => row[k]));
    const [x, z] = [xs, zs].map((v) => (Math.min(...v) + Math.max(...v)) / 2);
    const families = [...new Set(list.map(({ name }) => name.slice(0, name.indexOf('-'))))];
    const cell = { x, z, reach: Math.max(...list.map(({ row }) => Math.hypot(row[0] - x, row[1] - z))), first, end: first + list.length, far: Math.max(...families.map((f) => RANGES[f].far)) };
    first = cell.end;
    return cell;
  });
  const rows = new Float32Array(sorted.length * PLANT);
  sorted.forEach(({ row }, i) => rows.set(row, i * PLANT));
  return {
    names, cells, groups, rows,
    x: column(({ row }) => row[0]), z: column(({ row }) => row[1]),
    from: column(({ from }) => from), to: column(({ to }) => to),
    whole: column(({ name }) => beds.get(name), Int32Array), simple: column(({ name }) => beds.get(`${name}:far`), Int32Array),
    families: sorted.map(({ name }) => name.slice(0, name.indexOf('-'))), rank: column(({ rank }) => rank),
    // Drawn apart from the rank: distance takes the high ranks first, and height would then take the same plants.
    lift: Float64Array.from(sorted, (_, i) => luck(i, 91)),
    blades: column(({ name }) => (RANGES[name.slice(0, name.indexOf('-'))].keep < 1 ? 1 : 0), Uint8Array),
    // The squares of the distances within which each plant is whole and past which it is gone, for one detail.
    near: new Float64Array(sorted.length), gone: new Float64Array(sorted.length), detail: null,
    out: names.map((_, i) => new Float32Array(sizes[i])), filled: new Int32Array(names.length),
  };
};

// The light modes bring every distance in, and thin the grass more.
const rerange = (field, detail) => {
  field.families.forEach((family, i) => {
    const { near, far, keep, whole = near, light = 1 } = RANGES[family];
    const kept = keep < 1 ? keep * detail : 1;
    const share = kept < 1 ? Math.min(1, (1 - field.rank[i]) / (1 - kept)) : 1;
    field.near[i] = detail < 1 && light < 1 ? 0 : (whole * detail) ** 2;
    // Drawn apart from the rank and the lift, which thin by distance and by height.
    field.gone[i] = detail < 1 && luck(i, 92) >= light ? 0 : ((near + share * (far - near)) * detail) ** 2;
  });
  field.detail = detail;
};

// The plants seen from a place, by shape: names end in :far where the simple one stands. The arrays are the field's own,
// good until it is gathered again.
export const gather = (field, [x, height, z], year, detail = 1) => {
  if (field.detail !== detail) rerange(field, detail);
  const { cells, rows, out, filled, near, gone, from, to, whole, simple } = field;
  filled.fill(0);
  const standing = thinnedAt(height);
  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c];
    const [cx, cz, limit] = [cell.x - x, cell.z - z, cell.far * detail + cell.reach];
    if (cx * cx + cz * cz + height * height > limit * limit) continue;
    for (let i = cell.first; i < cell.end; i++) {
      const dx = field.x[i] - x, dz = field.z[i] - z;
      const d = dx * dx + dz * dz + height * height;
      if (d > gone[i] || year < from[i] || year >= to[i]) continue;
      const size = field.blades[i] ? Math.min(1, (standing - field.lift[i]) / LIFT.band) : 1;
      if (size <= 0) continue;
      const bed = d > near[i] ? simple[i] : whole[i];
      const into = out[bed];
      let at = filled[bed];
      for (let k = i * PLANT, end = k + PLANT; k < end; k++) into[at++] = rows[k];
      if (size < 1) for (let k = at - PLANT + 4; k < at - PLANT + 7; k++) into[k] *= size;
      filled[bed] = at;
    }
  }
  field.groups.forEach(({ x: gx, z: gz, reach, band: [lo, hi], from: since, to: until, rows: shapes }) => {
    if (year < since || year >= until) return;
    const away = Math.hypot(gx - x, gz - z) - reach;
    const d = (away > 0 ? away * away : 0) + height * height;
    // The pieces give way to the large ones at a distance the light modes bring in.
    const [first, last] = [lo === 0 ? 0 : lo * detail, lo === 0 ? hi * detail : hi];
    if (d < first * first || d >= last * last) return;
    shapes.forEach(([bed, list]) => {
      out[bed].set(list, filled[bed]);
      filled[bed] += list.length;
    });
  });
  const seen = new Map();
  for (let bed = 0; bed < out.length; bed++) if (filled[bed]) seen.set(field.names[bed], out[bed].subarray(0, filled[bed]));
  return seen;
};

// Sorting a whole street takes tens of milliseconds, more than a frame has. It is sown item by item and sorted so many
// plants at a time, each lot by itself, for about so many milliseconds a frame.
export const SOW_BATCH = 1500;
const SOW_SLICE = 5;

// The plants of the sown streets that stand. raise() is called each frame for a street on its way and returns true once all
// of its plants are sorted; none of them is seen before that. version changes whenever what stands does.
export const createSward = ({ now = () => performance.now(), slice = SOW_SLICE } = {}) => {
  const standing = new Map();
  const rising = new Map();
  let version = 0;
  const raise = (street) => {
    if (standing.has(street)) return true;
    let job = rising.get(street);
    if (!job) {
      // The pieces of a bridge are few, and are had at once.
      job = { todo: street.model === 'bridge' ? [] : grows(street), waiting: street.model === 'bridge' ? sow([street]) : [], lots: [], count: 0 };
      rising.set(street, job);
    }
    const until = now() + slice;
    let worked = false;
    do {
      if (job.waiting.length >= SOW_BATCH || (!job.todo.length && job.waiting.length)) {
        // Sorting a lot takes most of a slice, so it has one to itself.
        if (worked) break;
        job.lots.push(arrange(job.waiting.splice(0, SOW_BATCH)));
        worked = true;
        break;
      }
      worked = true;
      if (job.todo.length) {
        sow([{ ...street, items: [job.todo.shift()] }]).forEach((plant) => {
          plant.rank = luck(job.count++, 77);
          job.waiting.push(plant);
        });
      }
    } while ((job.todo.length || job.waiting.length) && now() < until);
    if (job.todo.length || job.waiting.length) return false;
    rising.delete(street);
    standing.set(street, job.lots);
    version += 1;
    return true;
  };
  return {
    raise,
    drop: (street) => {
      rising.delete(street);
      if (standing.delete(street)) version += 1;
    },
    // By shape, the rows of every lot that stands, to be laid end to end.
    gather: (at, year, detail) => {
      const beds = new Map();
      standing.forEach((lots) => lots.forEach((field) => gather(field, at, year, detail).forEach((rows, name) => {
        if (!beds.has(name)) beds.set(name, []);
        beds.get(name).push(rows);
      })));
      return beds;
    },
    get version() { return version; },
  };
};
