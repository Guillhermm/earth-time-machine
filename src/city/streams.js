// Each stretch of river, as streams.bin holds it (x0, z0, x1, z1, width, distance along), followed by the two points before its start
// and the two after its end on the same river. Where a river begins or ends, the missing points repeat the last one known.
export const STRIDE = 14;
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
    out.set([...p2, ...p1, ...n1, ...n2], i * STRIDE + 6);
  }
  return out;
};
