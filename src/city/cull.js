// Keeps the graphics card from working on what is not seen or was already done.

// Tells whether a ball touches what a camera matrix shows. The far side is left open.
export const lens = (m) => {
  const row = (r) => [m[r], m[4 + r], m[8 + r], m[12 + r]];
  const w = row(3);
  const planes = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]].map(([r, sign]) => {
    const side = row(r);
    const plane = w.map((v, i) => v + sign * side[i]);
    const size = Math.hypot(plane[0], plane[1], plane[2]);
    return plane.map((v) => v / size);
  });
  return (x, y, z, radius) => planes.every(([a, b, c, d]) => a * x + b * y + c * z + d > -radius);
};

// Sorts instances of 8 numbers, whose first two are the place, into square blocks that can be drawn one by one.
export const blocksOf = (table, { width, depth }, size = 800) => {
  const count = table.length / 8;
  const wide = Math.ceil(width / size);
  const at = (i) => Math.floor((table[i * 8 + 1] / 65535) * depth / size) * wide + Math.floor((table[i * 8] / 65535) * width / size);
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const block = Uint32Array.from(order, at);
  order.sort((a, b) => block[a] - block[b]);
  const sorted = new Uint16Array(table.length);
  const blocks = [];
  order.forEach((from, to) => {
    sorted.set(table.subarray(from * 8, from * 8 + 8), to * 8);
    const id = block[from];
    if (blocks.at(-1)?.id !== id) blocks.push({ id, first: to, count: 0, x: (id % wide + 0.5) * size, z: (Math.floor(id / wide) + 0.5) * size });
    blocks.at(-1).count++;
  });
  return { sorted, blocks, radius: size * 0.75 };
};

// Corners that repeat are kept once, so each is placed a single time per tree or building.
export const shareCorners = (points, each) => {
  const known = new Map();
  const kept = [];
  const order = Uint16Array.from({ length: points.length / each }, (_, i) => {
    const corner = points.subarray(i * each, (i + 1) * each);
    const key = corner.reduce((text, v) => `${text}${Math.round(v * 1e4)},`, '');
    if (!known.has(key)) { known.set(key, known.size); kept.push(...corner); }
    return known.get(key);
  });
  return { points: new Float32Array(kept), order };
};

// Palms only stand on low ground next to the sea. Tells whether a square around a point has both.
export const onShore = (ground, { cols, rows, width, depth }, x, z, reach) => {
  const span = (at, size, cells) => [at - reach, at + reach].map((v) => Math.min(cells - 1, Math.max(0, Math.floor((v / size) * cells))));
  const [[a, b], [c, d]] = [span(x, width, cols), span(z, depth, rows)];
  let [low, sea] = [false, false];
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
    const h = ground[j * cols + i];
    low ||= h > 0.5 && h < 9.5;
    sea ||= h < 0;
    if (low && sea) return true;
  }
  return false;
};
