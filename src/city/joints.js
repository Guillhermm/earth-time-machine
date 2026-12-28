// The map's roads are one quad to a stretch. Where two stretches meet in a bend, both end on the same slanted line, so that
// they neither open a wedge on the outside nor lie over each other on the inside.
import { SIDE, broadOf } from './walks.js';

// Past this turn the slanted line would run far up both stretches, which then keep their square ends.
const SHARPEST = -Math.cos((134 * Math.PI) / 180);

// Each table holds stretches, stride numbers each: the two ends, then the width and the year, as roads.bin has them. unit
// takes its numbers to those of roads.bin, 1 as they are and 65535 from shares of one. Returns for each table four numbers
// a stretch: at each end, the vector from its middle line to the edge, per meter of the whole width.
export const jointsOf = (tables, { width, depth }) => {
  const [sx, sz] = [width / 65535, depth / 65535];
  const nodes = new Map();
  const made = tables.map(({ table, stride, unit }) => {
    const out = new Float32Array((table.length / stride) * 4);
    for (let k = 0, i = 0; k < table.length; k += stride, i += 4) {
      const at = [0, 1, 2, 3].map((v) => table[k + v] * unit);
      const [dx, dz] = [(at[2] - at[0]) * sx, (at[3] - at[1]) * sz];
      const long = Math.hypot(dx, dz);
      const [ux, uz] = long ? [dx / long, dz / long] : [1, 0];
      out.set([-uz, ux, -uz, ux], i);
      // A year past the last stands for a stretch that is not drawn.
      if (!long || table[k + 5] * unit >= 65535) continue;
      const half = broadOf(Math.round(table[k + 4] * unit)) / 200 + SIDE;
      [0, 1].forEach((end) => {
        const id = Math.round(at[2 * end]) * 65536 + Math.round(at[2 * end + 1]);
        const here = nodes.get(id) ?? nodes.set(id, []).get(id);
        // The direction from the shared point into the stretch.
        here.push({ out, i: i + 2 * end, end, long, half, x: end ? -ux : ux, z: end ? -uz : uz });
      });
    }
    return out;
  });

  nodes.forEach((here) => {
    if (here.length < 2) return;
    // Where several meet, those that run straightest into each other are paired first.
    const pairs = [];
    for (let a = 0; a < here.length; a++) {
      for (let b = a + 1; b < here.length; b++) {
        const straight = here[a].x * here[b].x + here[a].z * here[b].z;
        if (straight < SHARPEST) pairs.push([straight, here[a], here[b]]);
      }
    }
    pairs.sort((p, q) => p[0] - q[0]).forEach(([, a, b]) => {
      if (a.paired || b.paired) return;
      a.paired = b.paired = true;
      // The normals of the way in along a and of the way out along b, and the line halfway between them.
      const [ax, az, bx, bz] = [a.z, -a.x, -b.z, b.x];
      const spread = 1 + ax * bx + az * bz;
      let [mx, mz] = [(ax + bx) / spread, (az + bz) / spread];
      // The slant only slides the corners along each stretch, so that its width stays what it is from end to end. A sharp
      // turn slides them farther than the half width: there a stretch too short to hold it leaves both ends square.
      const half = Math.max(a.half, b.half), reach = Math.hypot(mx - ax, mz - az) * half;
      if (reach > Math.max(half, 0.5 * Math.min(a.long, b.long))) return;
      // Each takes the line by its own normal, which points the other way when it runs against this walk.
      const from = a.end ? 1 : -1, to = b.end ? -1 : 1;
      a.out[a.i] = from * mx;
      a.out[a.i + 1] = from * mz;
      b.out[b.i] = to * mx;
      b.out[b.i + 1] = to * mz;
    });
  });
  return made;
};

// An end with no other road of its time, where an earth road runs out into the grass: its two numbers are stored a sixteenth
// of their size, shorter than any slant, and ROAD_VERTEX gives them their size back. table: rows as roads.bin has them.
// size, in meters, also keeps the ends that only seem to stop: by the edge of the map, or lying on another road of their time.
export const markLooseEnds = (table, joints, decks = [], size = null) => {
  const first = new Map();
  const at = (rows, k, end) => rows[k + 2 * end] * 65536 + rows[k + 2 * end + 1];
  // The earliest two years of the roads at each point. A bridge carries its road on: its deck counts as one more.
  [table, decks].forEach((rows) => {
    for (let k = 0; k < rows.length; k += 6) {
      [0, 1].forEach((end) => {
        const id = at(rows, k, end), year = rows[k + 5];
        const [a, b] = first.get(id) ?? [Infinity, Infinity];
        first.set(id, year < a ? [year, a] : [a, Math.min(b, year)]);
      });
    }
  });
  let loose = [];
  for (let k = 0; k < table.length; k += 6) {
    [0, 1].forEach((end) => {
      const [a, b] = first.get(at(table, k, end));
      // The other road is the second if this one is the first.
      if ((table[k + 5] === a ? b : a) > table[k + 5]) loose.push({ k, end });
    });
  }
  if (size) loose = stopping(table, loose, size);
  loose.forEach(({ k, end }) => {
    const i = (k / 6) * 4 + 2 * end;
    joints[i] /= 16;
    joints[i + 1] /= 16;
  });
  return joints;
};

// The longest stretch, in meters: build_city.py drops those that cross the map's edge, so a road that leaves the map stops
// that far short of it at the most.
const EDGE = 120;
const BIN = 50;

const stopping = (table, ends, { width, depth }) => {
  const x = (k, end) => (table[k + 2 * end] / 65535) * width;
  const z = (k, end) => (table[k + 2 * end + 1] / 65535) * depth;
  const bins = new Map();
  ends.forEach((one) => {
    const [px, pz] = [x(one.k, one.end), z(one.k, one.end)];
    if (Math.min(px, pz, width - px, depth - pz) < EDGE) {
      one.goes = true;
      return;
    }
    const id = `${Math.floor(px / BIN)},${Math.floor(pz / BIN)}`;
    if (!bins.has(id)) bins.set(id, []);
    bins.get(id).push(one);
  });
  for (let k = 0; k < table.length; k += 6) {
    const [ax, az, bx, bz] = [x(k, 0), z(k, 0), x(k, 1), z(k, 1)];
    // A meter past its side, as the two were not drawn to meet.
    const reach = broadOf(table[k + 4]) / 200 + 1;
    const [dx, dz] = [bx - ax, bz - az];
    const long = dx * dx + dz * dz || 1;
    for (let i = Math.floor((Math.min(ax, bx) - reach) / BIN); i <= Math.floor((Math.max(ax, bx) + reach) / BIN); i++) {
      for (let j = Math.floor((Math.min(az, bz) - reach) / BIN); j <= Math.floor((Math.max(az, bz) + reach) / BIN); j++) {
        bins.get(`${i},${j}`)?.forEach((one) => {
          if (one.goes || table[k + 5] > table[one.k + 5]) return;
          // Not the stretch itself, nor the one it goes on from.
          const other = 1 - one.end;
          if (k === one.k || [0, 1].some((e) => table[k + 2 * e] === table[one.k + 2 * other] && table[k + 2 * e + 1] === table[one.k + 2 * other + 1])) return;
          const [px, pz] = [x(one.k, one.end), z(one.k, one.end)];
          const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / long));
          if (Math.hypot(px - ax - t * dx, pz - az - t * dz) <= reach) one.goes = true;
        });
      }
    }
  }
  return ends.filter((one) => !one.goes);
};

// roads.bin with its highway rows replaced by the parts of drape.bin (tools/build_drape.mjs).
export const drapedRoads = (roads, drape) => {
  const table = new Uint16Array(roads.length + drape.length);
  let at = 0;
  for (let i = 0; i < roads.length; i += 6) {
    if (roads[i + 4] % 4 >= 2 && drape.length) continue;
    for (let k = 0; k < 6; k++) table[at++] = roads[i + k];
  }
  table.set(drape, at);
  return table.subarray(0, at + drape.length);
};

// What the card takes for each stretch of a table: the four floats of its joints and, for each end, 1 where the highway
// reaches it. The highway lies on the ground as it is drawn, so a street that meets it has to come up to the same height.
export const onDrawnGround = (table, joints) => {
  const rows = table.length / 6;
  const node = (n, e) => table[n * 6 + e * 2] * 65536 + table[n * 6 + e * 2 + 1];
  const highway = new Set();
  for (let n = 0; n < rows; n++) if (table[n * 6 + 4] % 4 >= 2) highway.add(node(n, 0)).add(node(n, 1));
  const out = new Float32Array(rows * 6);
  for (let n = 0; n < rows; n++) {
    out.set(joints.subarray(n * 4, n * 4 + 4), n * 6);
    for (let e = 0; e < 2; e++) out[n * 6 + 4 + e] = highway.has(node(n, e)) ? 1 : 0;
  }
  return out;
};

// The six numbers of onDrawnGround to a row, and whether the row goes without sidewalk.
export const withSidewalks = (joints, noSidewalk) => {
  const out = new Float32Array(noSidewalk.length * 7);
  noSidewalk.forEach((none, row) => {
    out.set(joints.subarray(row * 6, row * 6 + 6), row * 7);
    out[row * 7 + 6] = none;
  });
  return out;
};

// Strips a road's face is cut into across, so that its vertices follow the ground on a slope: corner is (end, 0, side),
// the side from -0.5 to 0.5. One quad would be buried by any ground that rises between its two edges.
export const STRIPS = 4;
export const roadFace = () => new Float32Array(Array.from({ length: STRIPS }, (_, k) => {
  const [a, b] = [k / STRIPS - 0.5, (k + 1) / STRIPS - 0.5];
  return [0, 0, a, 1, 0, a, 1, 0, b, 0, 0, a, 1, 0, b, 0, 0, b];
}).flat());
