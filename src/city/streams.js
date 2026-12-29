// Each stretch of river, as streams.bin holds it (x0, z0, x1, z1, width, distance along), followed by the two points before its start
// and the two after its end on the same river. Where a river begins or ends, the missing points repeat the last one known.
// Then the widths of the stretch before and the one after, so a river that widens does so without steps. Last, whether the
// head and the foot the stretch sees are true ends, where nothing goes on: at a junction the chain stops, the water does not.
export const STRIDE = 18;
// The distance along is told in decimeters, and added up from the head of each river across its ways: the meters of the
// table, rounded at each stretch and starting again with each way, made whatever is drawn along the water jump.
export const chained = (streams, { width, depth } = { width: 65535, depth: 65535 }) => {
  const count = streams.length / 6;
  const out = new Uint16Array(count * STRIDE);
  // A river mapped as several ways carries on in a row further off. It is followed only where one stretch ends and one starts:
  // where two streams meet, neither has a single way on.
  const starts = new Map(), ends = new Map();
  const note = (map, key, i) => map.set(key, map.has(key) ? -1 : i);
  for (let i = 0; i < count; i++) {
    note(starts, `${streams[i * 6]} ${streams[i * 6 + 1]}`, i);
    note(ends, `${streams[i * 6 + 2]} ${streams[i * 6 + 3]}`, i);
  }
  const carried = (i, k) => {
    const at = `${streams[i * 6 + 2]} ${streams[i * 6 + 3]}`;
    return ends.get(at) === i && (starts.get(at) ?? -1) === k;
  };
  const after_ = (i) => (i >= 0 ? starts.get(`${streams[i * 6 + 2]} ${streams[i * 6 + 3]}`) ?? -1 : -1);
  const before_ = (i) => (i >= 0 ? ends.get(`${streams[i * 6]} ${streams[i * 6 + 1]}`) ?? -1 : -1);
  const joins = (i, k) => k >= 0 && k < count && streams[k * 6 + 2] === streams[i * 6] && streams[k * 6 + 3] === streams[i * 6 + 1];
  const previous = (i) => (i < 0 ? -1 : joins(i, i - 1) ? i - 1 : before_(i) >= 0 && carried(before_(i), i) ? before_(i) : -1);
  const following = (i) => (i < 0 ? -1 : i + 1 < count && joins(i + 1, i) ? i + 1 : after_(i) >= 0 && carried(i, after_(i)) ? after_(i) : -1);
  const long = (i) => Math.hypot(((streams[i * 6 + 2] - streams[i * 6]) / 65535) * width, ((streams[i * 6 + 3] - streams[i * 6 + 1]) / 65535) * depth);
  // Two ways drawn toward or away from one point make a single creek where one lies ahead of the other.
  const spokes = new Map();
  for (let i = 0; i < count; i++) {
    for (const [end, far] of [[0, 2], [2, 0]]) {
      const key = `${streams[i * 6 + end]} ${streams[i * 6 + end + 1]}`;
      spokes.set(key, [...(spokes.get(key) ?? []), [streams[i * 6 + far], streams[i * 6 + far + 1]]]);
    }
  }
  const goesOn = (k, end) => {
    const x = streams[k * 6 + end], z = streams[k * 6 + end + 1];
    const toward = (to) => [(to[0] - x) * width, (to[1] - z) * depth];
    const [bx, bz] = toward([streams[k * 6 + 2 - end], streams[k * 6 + 3 - end]]);
    return spokes.get(`${x} ${z}`).some((spoke) => {
      const [ox, oz] = toward(spoke);
      return -(ox * bx + oz * bz) > 0.5 * Math.hypot(ox, oz) * Math.hypot(bx, bz);
    });
  };
  // A tributary often ends partway along a stretch of the river it feeds, with no point in common: it has no end there
  // either. Its own creek, some way back from the end, does not count.
  const joined = new Map();
  const sx = width / 65535, sz = depth / 65535;
  // The stretches by the cells their bounds cover, widened by their reach: an end looks only at those of its own cell, or
  // the whole town's would be measured for every end while it loads.
  const cells = new Map(), CELL = 64;
  for (let j = 0; j < count; j++) {
    const [ax, az, bx, bz, wide] = streams.subarray(j * 6, j * 6 + 5), reach = wide / 200 + 1;
    for (let cx = Math.floor((Math.min(ax, bx) * sx - reach) / CELL); cx <= Math.floor((Math.max(ax, bx) * sx + reach) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(az, bz) * sz - reach) / CELL); cz <= Math.floor((Math.max(az, bz) * sz + reach) / CELL); cz++) {
        const key = `${cx} ${cz}`;
        if (cells.has(key)) cells.get(key).push(j);
        else cells.set(key, [j]);
      }
    }
  }
  const feeds = (k, end) => {
    const key = 2 * k + end / 2;
    if (joined.has(key)) return joined.get(key);
    const x = streams[k * 6 + end], z = streams[k * 6 + end + 1];
    const own = new Set();
    for (let j = k, run = 0; j >= 0 && !own.has(j) && run < 20; j = end ? previous(j) : following(j)) {
      own.add(j);
      run += long(j);
    }
    const found = (cells.get(`${Math.floor((x * sx) / CELL)} ${Math.floor((z * sz) / CELL)}`) ?? []).some((j) => {
      const [ax, az, bx, bz, wide] = streams.subarray(j * 6, j * 6 + 5);
      if (own.has(j) || (ax === x && az === z) || (bx === x && bz === z)) return false;
      const dx = (bx - ax) * sx, dz = (bz - az) * sz, px = (x - ax) * sx, pz = (z - az) * sz;
      const at = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(px - dx * at, pz - dz * at) <= wide / 200 + 1;
    });
    joined.set(key, found);
    return found;
  };
  for (let i = 0; i < count; i++) {
    out.set(streams.subarray(i * 6, i * 6 + 6), i * STRIDE);
    const one = previous(i), two = previous(one);
    const next = following(i), later = following(next);
    const point = (k, end) => [streams[k * 6 + end], streams[k * 6 + end + 1]];
    const p1 = one >= 0 ? point(one, 0) : point(i, 0);
    const p2 = two >= 0 ? point(two, 0) : p1;
    const n1 = next >= 0 ? point(next, 2) : point(i, 2);
    const n2 = later >= 0 ? point(later, 2) : n1;
    out.set([...p2, ...p1, ...n1, ...n2, streams[(one >= 0 ? one : i) * 6 + 4], streams[(next >= 0 ? next : i) * 6 + 4]], i * STRIDE + 6);
    const head = one < 0 ? i : previous(one) < 0 ? one : -1, foot = next < 0 ? i : following(next) < 0 ? next : -1;
    const dead = (map, k, end) => (k >= 0 && !map.has(`${streams[k * 6 + end]} ${streams[k * 6 + end + 1]}`) && !goesOn(k, end) && !feeds(k, end) ? 65535 : 0);
    out.set([dead(ends, head, 0), dead(starts, foot, 2)], i * STRIDE + 16);
  }
  const told = new Set();
  const tell = (head) => {
    let total = streams[head * 6 + 5] % 32768;
    for (let i = head; i >= 0 && !told.has(i); i = following(i)) {
      out[i * STRIDE + 5] = (Math.round(total * 10) % 32768) + (streams[i * 6 + 5] >= 32768 ? 32768 : 0);
      told.add(i);
      total += long(i);
    }
  };
  for (let i = 0; i < count; i++) if (previous(i) < 0) tell(i);
  // A river that closes on itself has no head.
  for (let i = 0; i < count; i++) if (!told.has(i)) tell(i);
  return out;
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
