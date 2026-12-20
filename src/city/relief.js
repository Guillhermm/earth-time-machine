// Invented ground for times whose relief nobody has measured. Heights in meters over the same grid as today's.
const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const noise = (x, y, seed) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j];
  const [s, t] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const top = hash(i, j, seed) * (1 - s) + hash(i + 1, j, seed) * s;
  const low = hash(i, j + 1, seed) * (1 - s) + hash(i + 1, j + 1, seed) * s;
  return top * (1 - t) + low * t;
};

const layered = (x, y, seed, layers) => {
  let [sum, gain, total] = [0, 1, 0];
  for (let i = 0; i < layers; i++) {
    sum += gain * noise(x, y, seed + i);
    total += gain;
    [x, y, gain] = [x * 2.07 + 13.1, y * 2.07 + 7.7, gain * 0.5];
  }
  return sum / total;
};

const ridged = (x, y, seed, layers) => {
  let [sum, gain, total] = [0, 1, 0];
  for (let i = 0; i < layers; i++) {
    const n = 1 - Math.abs(2 * noise(x, y, seed + i) - 1);
    sum += gain * n * n;
    total += gain;
    [x, y, gain] = [x * 2.03 + 5.3, y * 2.03 + 9.1, gain * 0.5];
  }
  return sum / total;
};

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// x runs east and z south, in kilometers. The coast runs from southwest to northeast.
const seaward = (x, z) => (x - 15.1) * 0.65 + (z - 7.9) * 0.76;

// Height of the ground as it is drawn, at a place given in cells: two triangles to a square, with no corner below the sea.
export const surfaceAt = (ground, cols, rows, across, down, sea) => {
  const u = Math.min(cols - 1.001, Math.max(0, across));
  const v = Math.min(rows - 1.001, Math.max(0, down));
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [f, g] = [u - i, v - j];
  const at = (x, y) => Math.max(sea, ground[(j + y) * cols + i + x]);
  const [b, c] = [at(1, 0), at(0, 1)];
  if (f + g < 1) { const a = at(0, 0); return a + (b - a) * f + (c - a) * g; }
  const d = at(1, 1);
  return d + (c - d) * (1 - f) + (b - d) * (1 - g);
};

export const RELIEFS = {
  // The mountains stand where the bay is now, and the shore is out on today's shelf.
  youngRange: (x, z) => {
    const inland = 12.5 + 3.4 * (layered(x / 5, z / 5, 11, 2) - 0.5) - seaward(x, z);
    if (inland < 0) return Math.max(-60, inland * 9);
    const plain = 2 + 14 * smooth(0, 3, inland) + 30 * smooth(2, 4, inland) * layered(x * 1.4, z * 1.4, 21, 3);
    const rise = smooth(3, 12, inland);
    return plain + rise * (260 + 1250 * ridged(x / 4.2, z / 4.2, 31, 6));
  },
  lavaPlain: (x, z) => {
    const high = layered(x / 6, z / 6, 41, 4) * 520;
    const step = 55;
    const level = Math.floor(high / step);
    return 120 + (level + smooth(0.72, 1, high / step - level)) * step + 5 * layered(x * 2, z * 2, 47, 3);
  },
  dunes: (x, z) => {
    const bend = layered(x / 2.2, z / 2.2, 51, 2) * 2.6;
    const run = (x * 0.8 + z * 0.35) / 0.95 + bend;
    const t = run - Math.floor(run);
    const crest = t < 0.7 ? smooth(0, 0.7, t) : 1 - smooth(0.7, 1, t);
    const hills = smooth(0.6, 0.85, layered(x / 7, z / 7, 57, 4)) * 260 * ridged(x / 3, z / 3, 59, 4);
    return 210 + crest * (16 + 42 * layered(x / 3, z / 3, 53, 2)) + 40 * layered(x / 9, z / 9, 55, 2) + hills;
  },
  iceSheet: (x, z) => {
    const peaks = smooth(0.62, 0.8, layered(x / 5, z / 5, 67, 3)) * 520 * ridged(x / 2.6, z / 2.6, 63, 5);
    return 420 + 130 * layered(x / 8, z / 8, 61, 3) + 7 * ridged(x * 1.2, z * 1.2, 65, 2) + peaks;
  },
  moltenSea: (x, z) => 20 + 26 * layered(x / 1.6, z / 1.6, 71, 4) + smooth(0.66, 0.8, layered(x / 3, z / 3, 77, 3)) * 90,
};

export const shapeGround = (id, { cols, rows, width, depth }) => {
  const at = RELIEFS[id];
  const out = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    const z = ((j + 0.5) / rows) * depth / 1000;
    for (let i = 0; i < cols; i++) out[j * cols + i] = at(((i + 0.5) / cols) * width / 1000, z);
  }
  return out;
};
