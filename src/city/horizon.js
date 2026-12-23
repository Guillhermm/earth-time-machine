// What the ground alone hides from the eye. The answer errs on one side only: a box called hidden has no point in sight,
// while one called visible may well be out of sight. Only the height grid is asked, never what stands on it.

const BINS = 1024;
const TURN = Math.PI * 2;
// How far the eye may stray from where a map was made, along the ground and up or down, before the map is made again.
export const WALKED = 8;
export const CLIMBED = 2;
// The finest tiles of ground are this many cells, and are drawn point by point out to 1.5 times the width of one twice as big
// (groundTiles). Each doubling of the distance from there may draw every second, fourth, eighth point of the grid only.
const TILE = 64;
const LEVELS = 4;

// The lowest ground around each point of the grid, over the points from reach before it to reach + 1 after.
const lowest = (from, cols, rows, reach) => {
  const along = new Float32Array(from.length);
  const low = new Float32Array(from.length);
  // The least of each run, in one pass: a queue of the places that may still be the least.
  const queue = new Int32Array(Math.max(cols, rows));
  const sweep = (source, target, count, stride, base) => {
    let head = 0, tail = 0, next = 0;
    for (let i = 0; i < count; i++) {
      for (; next < count && next <= i + reach + 1; next++) {
        const h = source[base + next * stride];
        while (tail > head && source[base + queue[tail - 1] * stride] >= h) tail--;
        queue[tail++] = next;
      }
      while (queue[head] < i - reach) head++;
      target[base + i * stride] = source[base + queue[head] * stride];
    }
  };
  for (let j = 0; j < rows; j++) sweep(from, along, cols, 1, j * cols);
  for (let i = 0; i < cols; i++) sweep(along, low, rows, cols, i);
  return low;
};

// For each level of detail, the lowest the ground may be drawn anywhere across the width of a bearing as far out as that
// level goes. So one reading stands for the whole width. cut lists the squares, as { i, j }, where the ground is drawn up to
// cutDepth meters lower than the grid.
export const occluderGrid = ({ ground, cols, rows, width, depth, cut = [], cutDepth = 0 }) => {
  const own = Float32Array.from(ground);
  [...cut].forEach(({ i, j }) => [0, 1, cols, cols + 1].forEach((step) => {
    const at = j * cols + i + step;
    own[at] = Math.min(own[at], ground[at] - cutDepth);
  }));
  const [cellX, cellZ] = [width / cols, depth / rows];
  // Up to this distance from the eye a level holds, and the last one holds beyond.
  const to = Array.from({ length: LEVELS }, (_, level) => 1.5 * TILE * cellX * 2 ** (level + 1));
  const low = to.map((end, level) => {
    const far = level === LEVELS - 1 ? 2 * end : end;
    // Half the arc between bearings and the walk of the eye, in cells, and the points a coarse triangle reaches across.
    const around = Math.ceil(((far * Math.PI) / BINS + WALKED) / Math.min(cellX, cellZ));
    return lowest(own, cols, rows, around + 2 ** level - 1);
  });
  return { low, to, cols, rows, cellX, cellZ };
};

const stepsTo = (reach) => {
  const out = [];
  for (let d = 4; d < reach; d += Math.min(Math.max(4, d * 0.06), Math.max(14, d * 0.02))) out.push(d);
  return Float32Array.from(out);
};

const WAYS = Array.from({ length: BINS }, (_, b) => [Math.cos(((b + 0.5) / BINS) * TURN), Math.sin(((b + 0.5) / BINS) * TURN)]);

// For every bearing from the eye, the steepest line of sight the ground stops within each distance. near is the near plane of
// the picture, which cuts away ground closer than itself, and clearance how high the eye is over the ground.
export const horizonAt = ({ low, to, cols, rows, cellX, cellZ }, eye, { clearance = 0, near = 0, into } = {}) => {
  const [ex, ey, ez] = eye;
  const steps = stepsTo(to.at(-1) * 2 - WALKED);
  // groundTiles counts six tenths of the height over the ground as distance, which coarsens the ground under a high eye.
  const lift = 0.6 * (clearance + CLIMBED);
  const levels = Array.from(steps, (d) => {
    const level = to.findIndex((end) => Math.hypot(d + WALKED, lift) < end);
    return level < 0 ? (Math.hypot(d, lift) < to.at(-1) * 2 ? to.length - 1 : -1) : level;
  });
  const grids = levels.map((level) => low[level]);
  const rise = into?.length >= BINS * steps.length ? into : new Float32Array(BINS * steps.length);
  const from = near * 2 + WALKED;
  // In cells, as the grid is read.
  const [x0, z0, base] = [ex / cellX - 0.5, ez / cellZ - 0.5, ey + CLIMBED];
  for (let b = 0; b < BINS; b++) {
    const [cos, sin] = WAYS[b];
    const [across, down] = [cos / cellX, sin / cellZ];
    let most = -1e9;
    for (let k = 0, at = b * steps.length; k < steps.length; k++, at++) {
      const d = steps[k];
      if (d >= from && grids[k]) {
        const i = x0 + across * d, j = z0 + down * d;
        if (i >= 0 && j >= 0 && i < cols - 1 && j < rows - 1) {
          const over = grids[k][(j | 0) * cols + (i | 0)] - base;
          if (over > most * d) most = over / d;
        }
      }
      rise[at] = most;
    }
  }

  // Whether nothing of the box from (x0, z0) to (x1, z1) and up to the height top can be seen, from anywhere within WALKED
  // and CLIMBED of the eye the map was made for.
  const hides = (x0, z0, x1, z1, top) => {
    const [left, right, back, front] = [x0 - WALKED - ex, x1 + WALKED - ex, z0 - WALKED - ez, z1 + WALKED - ez];
    const nearest = Math.hypot(Math.max(left, -right, 0), Math.max(back, -front, 0));
    if (!nearest) return false;
    const over = top + CLIMBED - ey;
    const need = over / (over > 0 ? nearest : Math.hypot(Math.max(-left, right), Math.max(-back, front)));
    let lo = 0, hi = steps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (steps[mid] < nearest) lo = mid + 1; else hi = mid;
    }
    if (!lo) return false;
    const middle = Math.atan2((back + front) / 2, (left + right) / 2);
    let first = 0, last = 0;
    for (const [x, z] of [[left, back], [right, back], [left, front], [right, front]]) {
      let turn = Math.atan2(z, x) - middle;
      turn -= TURN * Math.round(turn / TURN);
      first = Math.min(first, turn);
      last = Math.max(last, turn);
    }
    const end = Math.floor(((middle + last) / TURN) * BINS);
    for (let b = Math.floor(((middle + first) / TURN) * BINS); b <= end; b++) {
      if (!(rise[(((b % BINS) + BINS) % BINS) * steps.length + lo - 1] > need)) return false;
    }
    return true;
  };

  const holds = ([x, y, z], clear = 0, close = 0) => Math.hypot(x - ex, z - ez) <= WALKED && Math.abs(y - ey) <= CLIMBED
    && clear <= clearance + CLIMBED && close <= near * 1.25 + 0.25;
  return { hides, holds, rise };
};

// Keeps the last map for as long as it holds. Making one takes a few milliseconds, so a new one is made at once, over the
// memory of the one before: an answer must not be asked of a map after the next call.
export const createHorizon = (grid) => {
  let map = null;
  return (eye, view) => {
    if (!map?.holds(eye, view?.clearance, view?.near)) map = horizonAt(grid, eye, { ...view, into: map?.rise });
    return map;
  };
};
