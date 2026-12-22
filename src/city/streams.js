// Each stretch of river, as streams.bin holds it (x0, z0, x1, z1, width, distance along), followed by the two points before its start
// and the two after its end on the same river. Where a river begins or ends, the missing points repeat the last one known.
// Last come the widths of the stretch before and the one after, so a river that widens does so without steps.
export const STRIDE = 16;
export const chained = (streams) => {
  const count = streams.length / 6;
  const out = new Uint16Array(count * STRIDE);
  const joins = (i, k) => k >= 0 && k < count && streams[k * 6 + 2] === streams[i * 6] && streams[k * 6 + 3] === streams[i * 6 + 1];
  for (let i = 0; i < count; i++) {
    out.set(streams.subarray(i * 6, i * 6 + 6), i * STRIDE);
    const one = joins(i, i - 1), two = one && joins(i - 1, i - 2);
    const next = joins(i + 1, i), after = next && joins(i + 2, i + 1);
    const point = (k, end) => [streams[k * 6 + end], streams[k * 6 + end + 1]];
    const p1 = one ? point(i - 1, 0) : point(i, 0);
    const p2 = two ? point(i - 2, 0) : p1;
    const n1 = next ? point(i + 1, 2) : point(i, 2);
    const n2 = after ? point(i + 2, 2) : n1;
    out.set([...p2, ...p1, ...n1, ...n2, streams[(one ? i - 1 : i) * 6 + 4], streams[(next ? i + 1 : i) * 6 + 4]], i * STRIDE + 6);
  }
  return out;
};

// The stretches with an end within reach of a spot, from chained data. width and depth are those of the city, in meters.
export const nearby = (rows, x, z, reach, width, depth) => {
  const close = (a, b) => Math.hypot((a / 65535) * width - x, (b / 65535) * depth - z) < reach;
  const out = new Uint16Array(rows.length);
  let count = 0;
  for (let i = 0; i < rows.length; i += STRIDE) {
    if (close(rows[i], rows[i + 1]) || close(rows[i + 2], rows[i + 3])) out.set(rows.subarray(i, i + STRIDE), count++ * STRIDE);
  }
  return out.subarray(0, count * STRIDE);
};

// Where the Rio Tabatinga meets the sea, and the way out from there as east and south parts of a unit step. The shore map
// jumps within a pixel here, so the river cannot fade by it: the point is placed by hand.
export const MOUTH = { lon: -45.27745, lat: -23.57879, seaward: [-0.96, -0.28] };

// The sand bars in its channel, from two photos, placed by hand: the pale tongue that stands out of the water and, nearer the
// sea, a patch just under it. Half their length along the current and half their width across it, in meters.
export const SHOALS = [
  { lon: -45.27690, lat: -23.578794, along: 15, across: 2.9 },
  { lon: -45.27742, lat: -23.578775, along: 9, across: 3.2 },
];
