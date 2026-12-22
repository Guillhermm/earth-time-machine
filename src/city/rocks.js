// The rocky shore between the beaches: wide slabs along the waterline and boulders in front of them.
import { hash } from './palms.js';
import { notched } from './notch.js';
import { surfaceAt } from './relief.js';

const BLOCK = 300;
// The highest ground a rock of a listed stretch stands on.
const FOOT = 3;

// How rock stands on a stretch listed in rocky.json, per shore point (one every 6 m): the chance of a wide slab and of a boulder
// of several meters, the mean number of loose ones, how far inland and out to sea of the drawn waterline they lie, their least
// and greatest half size in meters, and how strongly and how far the ground is painted as rock. Shore that is not listed keeps the even belt.
export const COVERS = {
  ledge: { slab: 0.5, big: 0.25, loose: 8.68, inland: 6, out: 4, size: [0.25, 1.8], stain: 0.5, reach: 24 },
  boulders: { slab: 0, big: 0.5, loose: 9, inland: 5, out: 4, size: [0.25, 1.8], stain: 0.45, reach: 22 },
  cobbles: { slab: 0, big: 0, loose: 4, inland: 0, out: 10, size: [0.25, 0.8], stain: 0.55, reach: 20 },
  thin: { slab: 0, big: 0.08, loose: 3, inland: 4, out: 2, size: [0.15, 1.2], stain: 0.6, reach: 18 },
  // Forest down to the water. Half the paint stays: with less, the steps of the ground's 28 m grid show from above along the
  // shore. Any paint also turns the satellite's sea color on land into forest.
  hidden: { slab: 0, big: 0.03, loose: 0.8, inland: 2, out: 2, size: [0.2, 1.2], stain: 0.5, reach: 20 },
  sand: { slab: 0, big: 0, loose: 0, inland: 0, out: 0, size: [0.15, 0.15], stain: 0.25, reach: 20 },
  // The south beach of the river mouth keeps the even belt and its boulders; it is listed for the grading of the ground.
  belt: null,
};

// The cover of each shore point with where its waterline is drawn, or undefined where no stretch is listed. A stretch names its two ends by place, so that it
// survives a rebuild of shore.bin, and runs along the points between them.
export const coverOf = (stretches, shore, { west, east, north, south, width, depth }) => {
  // The point of shore.bin nearest to a place among those from `first` to `last`, if one is within 20 m.
  const nearest = ([lon, lat], first, last) => {
    const [x, z] = [((lon - west) / (east - west)) * 65535, ((north - lat) / (north - south)) * 65535];
    const [sx, sz] = [width / 65535, depth / 65535];
    let best = -1;
    let far = 20;
    for (let n = first; n <= Math.min(last, shore.length / 3 - 1); n++) {
      const d = Math.hypot((shore[n * 3] - x) * sx, (shore[n * 3 + 1] - z) * sz);
      if (d < far) [best, far] = [n, d];
    }
    return best;
  };
  const covers = new Array(shore.length / 3);
  stretches.forEach(({ kind, from, to, edge }) => {
    if (COVERS[kind] === undefined) throw new Error(`rocky.json names an unknown cover: ${kind}`);
    const a = nearest(from, 0, Infinity);
    // The far end is looked for only ahead of the near one: an islet's coast may pass by the same place.
    const b = a < 0 ? -1 : nearest(to, a, a + 80);
    if (b < 0) throw new Error(`rocky.json: the ${kind} stretch from ${from} no longer follows the shore`);
    if (edge.length !== b - a + 1) throw new Error(`rocky.json: the ${kind} stretch from ${from} is out of date, run tools/build_rocky.py`);
    if (COVERS[kind]) edge.forEach((waterline, i) => { covers[a + i] = { kind, waterline, ...COVERS[kind] }; });
  });
  return covers;
};

// Reads points of 3 numbers (place and heading of the open water) and returns rocks of 8:
// center, heading, half sizes along, up and across, and a number of its own. In each block the slabs come first.
export const layRocks = ({ shore, ground, cols, rows, width, depth, covers = [], notches = new Map() }) => {
  const heightAt = (x, z) => {
    const [u, v] = [Math.min(cols - 1.001, Math.max(0, (x / width) * cols - 0.5)), Math.min(rows - 1.001, Math.max(0, (z / depth) * rows - 0.5))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a, b) => ground[(j + b) * cols + i + a];
    return (at(0, 0) * (1 - u + i) + at(1, 0) * (u - i)) * (1 - v + j) + (at(0, 1) * (1 - u + i) + at(1, 1) * (u - i)) * (v - j);
  };
  const groups = new Map();
  const put = (slab, x, y, z, ...rest) => {
    const id = Math.floor(z / BLOCK) * 4096 + Math.floor(x / BLOCK);
    if (!groups.has(id)) groups.set(id, [[], []]);
    groups.get(id)[slab ? 0 : 1].push([x, y, z, ...rest]);
  };
  for (let i = 0; i < shore.length; i += 3) {
    const n = i / 3;
    const luck = (k) => hash(n, k, 11);
    const [x, z, a] = [(shore[i] / 65535) * width, (shore[i + 1] / 65535) * depth, (shore[i + 2] / 65535) * Math.PI * 2];
    const at = (out, along) => [x + Math.cos(a) * out - Math.sin(a) * along, z + Math.sin(a) * out + Math.cos(a) * along];
    const cover = covers[n];
    if (cover) {
      const { slab, big, loose, inland, out, size: [least, most], waterline } = cover;
      // Boulders come in groups: every three points share one place along the shore and one fortune.
      const group = Math.floor(n / 3);
      const rich = 0.2 + 1.6 * hash(group, 1, 23);
      const gather = (group * 3 + 1 - n) * 6 * 0.6;
      // A spot so far seaward of the drawn waterline, and the height of the ground as it is drawn there, which by the shore
      // stands well above heightAt: a rock set by the latter is buried. Where the grid climbs straight from the water the spot
      // moves seaward to the foot of the slope, and a rock that finds no foot is left out, so that none is strewn up the hill.
      const beside = (ahead, along) => {
        for (let step = ahead; ; step += 2) {
          const [px, pz] = at(waterline + step, along);
          const [across, down] = [(px / width) * cols - 0.5, (pz / depth) * rows - 0.5];
          const floor = notched(notches, across, down, surfaceAt(ground, cols, rows, across, down, 0));
          if (floor < FOOT) return [px, pz, floor];
          if (step >= ahead + 30) return [px, pz, null];
        }
      };
      if (luck(1) < slab) {
        const [px, pz, floor] = beside(-1 - 4 * luck(2), 4 * luck(3) - 2);
        if (floor !== null) put(true, px, floor - 0.3, pz, a + Math.PI / 2 + (luck(4) - 0.5) * 0.9, 4 + 5 * luck(5), 1.8 + 0.8 * luck(6), 3 + 3 * luck(8), luck(9));
      }
      if (luck(10) < big * rich) {
        const [px, pz, floor] = beside(-inland * 0.6 + (out * 0.7 + inland * 0.6) * luck(11), gather + 4 * luck(12) - 2);
        if (floor !== null) put(true, px, floor + 0.4, pz, luck(13) * Math.PI * 2, 1.9 + 1.7 * luck(14) ** 2, 1.8 + 0.5 * luck(15), 1.6 + 1.5 * luck(16), luck(17));
      }
      const count = Math.floor(loose * rich + luck(18));
      for (let k = 0; k < count; k++) {
        const own = (i) => hash(n, 100 + k * 8 + i, 11);
        const [px, pz, floor] = beside(-inland + (inland + out) * own(0), gather + 9 * own(1) - 4.5);
        // Even steps of luck give even ratios of size: as many fists as heads, as many heads as armchairs.
        const size = least * (most / least) ** (own(2) ** 0.7);
        const up = size * (0.6 + 0.3 * own(5));
        if (floor !== null) put(false, px, floor + up * 0.6, pz, own(3) * Math.PI * 2, size * (1 + 0.6 * own(4)), up, size * (0.8 + 0.4 * own(6)), own(7));
      }
      continue;
    }
    if (n % 2 === 0) {
      const [px, pz] = at(-2 - 4 * luck(1), 0);
      put(true, px, heightAt(px, pz) - 0.6, pz, a + Math.PI / 2 + (luck(2) - 0.5) * 0.7, 5.5 + 4.5 * luck(3), 1.8 + 2 * luck(4), 4.5 + 3 * luck(5), luck(6));
    }
    if (luck(7) < 0.4) {
      const [px, pz] = at(-11 - 6 * luck(8), 4 * luck(9));
      const h = heightAt(px, pz);
      if (h < 4) put(true, px, h - 0.8, pz, a + (luck(10) - 0.5) * 2, 3.5 + 4 * luck(11), 1.8 + 2.2 * luck(12), 3 + 3 * luck(13), luck(14));
    }
    for (let k = 20; k < 60; k += 10) {
      const [px, pz] = at(18 * luck(k) ** 1.7 - 2, 8 * luck(k + 1) - 4);
      const size = 0.35 + 1.5 * luck(k + 2) ** 2.2;
      const y = Math.max(heightAt(px, pz), -0.9) + size * 0.15;
      put(false, px, y, pz, luck(k + 3) * Math.PI * 2, size * (1 + 0.5 * luck(k + 4)), size * (0.6 + 0.3 * luck(k + 5)), size, luck(k + 6));
    }
  }
  let first = 0;
  const blocks = [...groups].map(([id, [slabs, boulders]]) => {
    const block = { first, slabs: slabs.length, count: slabs.length + boulders.length, x: ((id % 4096) + 0.5) * BLOCK, z: (Math.floor(id / 4096) + 0.5) * BLOCK };
    first += block.count;
    return block;
  });
  return { rocks: new Float32Array([...groups.values()].flat(3)), blocks, radius: BLOCK * 0.75 };
};

// Keeps the palms of the beaches off the rock where the drawn waterline runs apart from the shore points.
export const offRock = ({ shore, width, depth, covers }) => covers.flatMap((c, n) => {
  if (!c || c.kind === 'sand') return [];
  const turn = (shore[n * 3 + 2] / 65535) * Math.PI * 2;
  return [{ x: (shore[n * 3] / 65535) * width + Math.cos(turn) * c.waterline, z: (shore[n * 3 + 1] / 65535) * depth + Math.sin(turn) * c.waterline, clear: 45 }];
});

// Where the swell hits: one place every 12 m or so, with the heading of the open water and a number of its own. On a listed
// stretch it hits at the drawn waterline, and only where one of the rocks stands.
export const strikes = ({ shore, width, depth, covers = [], rocks = [] }) => {
  const standing = (x, z) => {
    for (let k = 0; k < rocks.length; k += 8) if (Math.hypot(rocks[k] - x, rocks[k + 2] - z) - Math.max(rocks[k + 4], rocks[k + 6]) <= 2) return true;
    return false;
  };
  const groups = new Map();
  for (let n = 0; n < shore.length / 3; n += 2) {
    let [x, z] = [(shore[n * 3] / 65535) * width, (shore[n * 3 + 1] / 65535) * depth];
    const turn = (shore[n * 3 + 2] / 65535) * Math.PI * 2;
    const cover = covers[n];
    if (cover) {
      [x, z] = [x + Math.cos(turn) * cover.waterline, z + Math.sin(turn) * cover.waterline];
      if (!standing(x, z)) continue;
    }
    const id = Math.floor(z / BLOCK) * 4096 + Math.floor(x / BLOCK);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push([x, z, turn, hash(n, 3, 17)]);
  }
  let first = 0;
  const blocks = [...groups].map(([id, list]) => {
    const block = { first, count: list.length, x: ((id % 4096) + 0.5) * BLOCK, z: (Math.floor(id / 4096) + 0.5) * BLOCK };
    first += list.length;
    return block;
  });
  return { list: new Float32Array([...groups.values()].flat(2)), blocks, radius: BLOCK * 0.75 };
};

// Little squares, each with its number, that the shader throws in the air.
export const drops = (count) => Float32Array.from(Array.from({ length: count }, (_, i) => [-1, -1, i, 1, -1, i, 1, 1, i, -1, -1, i, 1, 1, i, -1, 1, i]).flat());

// How rocky each cell of the ground is, from 0 to 255, by the covers given.
export const stain = ({ shore, cols, rows, width, depth, covers = [] }) => {
  const mask = new Uint8Array(cols * rows);
  const [cw, cd] = [width / cols, depth / rows];
  for (let n = 0; n < shore.length; n += 3) {
    const [x, z] = [(shore[n] / 65535) * width, (shore[n + 1] / 65535) * depth];
    const { stain: most = 1, reach = 30 } = covers[n / 3] ?? {};
    for (let j = Math.max(0, Math.floor(z / cd) - 2); j <= Math.min(rows - 1, Math.floor(z / cd) + 2); j++) for (let i = Math.max(0, Math.floor(x / cw) - 2); i <= Math.min(cols - 1, Math.floor(x / cw) + 2); i++) {
      const far = Math.hypot((i + 0.5) * cw - x, (j + 0.5) * cd - z);
      mask[j * cols + i] = Math.max(mask[j * cols + i], 255 * Math.min(most, Math.max(0, 1.7 - far / reach)));
    }
  }
  return mask;
};

// Two numbers for each cell: how much the shader paints it as rock, and how firmly it holds the sea off the ground there.
// The second is the belt's own mask on every stretch but sand: thinned with the paint, it would let the sea up the hill.
export const stainMap = ({ covers = [], ...ground }) => {
  const paint = stain({ ...ground, covers });
  const hold = stain({ ...ground, covers: covers.map((c) => (c?.kind === 'sand' ? c : undefined)) });
  const both = new Uint8Array(paint.length * 2);
  paint.forEach((v, i) => { both[i * 2] = v; both[i * 2 + 1] = hold[i]; });
  return both;
};

// A ball of even triangles, which the shader breaks into a rock.
export const ballMesh = (cuts) => {
  const g = (1 + Math.sqrt(5)) / 2;
  const unit = (v) => v.map((c) => c / Math.hypot(...v));
  const p = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => p[i]));
  const middle = (a, b) => unit(a.map((v, i) => v + b[i]));
  for (let k = 0; k < cuts; k++) faces = faces.flatMap(([a, b, c]) => {
    const [d, e, f] = [middle(a, b), middle(b, c), middle(c, a)];
    return [[a, d, f], [d, b, e], [f, e, c], [d, e, f]];
  });
  return new Float32Array(faces.flat(2));
};
