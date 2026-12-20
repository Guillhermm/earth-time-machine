// The rocky shore between the beaches: wide slabs along the waterline and boulders in front of them.
import { hash } from './palms.js';

const BLOCK = 300;

// Reads points of 3 numbers (place and heading of the open water) and returns rocks of 8:
// center, heading, half sizes along, up and across, and a number of its own. In each block the slabs come first.
export const layRocks = ({ shore, ground, cols, rows, width, depth }) => {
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

// Where the swell hits: one place every 12 m or so, with the heading of the open water and a number of its own.
export const strikes = ({ shore, width, depth }) => {
  const groups = new Map();
  for (let n = 0; n < shore.length / 3; n += 2) {
    const [x, z, turn] = [(shore[n * 3] / 65535) * width, (shore[n * 3 + 1] / 65535) * depth, (shore[n * 3 + 2] / 65535) * Math.PI * 2];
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

// How rocky each cell of the ground is, from 0 to 255, for the shader that colors it.
export const stain = ({ shore, cols, rows, width, depth }) => {
  const mask = new Uint8Array(cols * rows);
  const [cw, cd] = [width / cols, depth / rows];
  for (let n = 0; n < shore.length; n += 3) {
    const [x, z] = [(shore[n] / 65535) * width, (shore[n + 1] / 65535) * depth];
    for (let j = Math.max(0, Math.floor(z / cd) - 2); j <= Math.min(rows - 1, Math.floor(z / cd) + 2); j++) for (let i = Math.max(0, Math.floor(x / cw) - 2); i <= Math.min(cols - 1, Math.floor(x / cw) + 2); i++) {
      const far = Math.hypot((i + 0.5) * cw - x, (j + 0.5) * cd - z);
      mask[j * cols + i] = Math.max(mask[j * cols + i], 255 * Math.min(1, Math.max(0, 1.7 - far / 30)));
    }
  }
  return mask;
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
