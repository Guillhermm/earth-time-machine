// The map's roads are one quad to a stretch. Where two stretches meet in a bend, both end on the same slanted line, so that
// they neither open a wedge on the outside nor lie over each other on the inside.
import { SIDE } from './walks.js';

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
      const half = (table[k + 4] * unit) / 200 + SIDE;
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
