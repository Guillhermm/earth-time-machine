// The boxes around what the scene draws by blocks, for horizon.js to tell which of them the ground hides. A box is
// [x0, z0, x1, z1, top, bottom], and the ball around it is what the lens is asked about.

const ROAD_STEP = 25;
// Roads and rivers are sorted into squares of this many meters, so that each can be left out on its own.
const CELL = 500;

const ballOf = ([x0, z0, x1, z1, top, bottom]) => [(x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, top - bottom, z1 - z0) / 2];

// A spot is [x, z, half, tall, sunk]: something on the ground that reaches half meters to each side of (x, z), tall meters
// up and sunk meters down.
const boxAround = (spots, heightAt) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity, -Infinity, Infinity];
  spots.forEach(([x, z, half, tall, sunk]) => {
    const h = heightAt(x, z);
    box[0] = Math.min(box[0], x - half);
    box[1] = Math.min(box[1], z - half);
    box[2] = Math.max(box[2], x + half);
    box[3] = Math.max(box[3], z + half);
    box[4] = Math.max(box[4], h + tall);
    box[5] = Math.min(box[5], h - sunk);
  });
  return box;
};

const set = (block, box) => Object.assign(block, { box, ball: ballOf(box) });

// sorted and blocks are what blocksOf made of the building table. Over its walls a house has a roof that rises with its
// width, a tank or a machine room, and on a slope its walls go down into the ground.
export const boxHouses = ({ sorted, blocks }, { width, depth }, heightAt) => blocks.forEach((block) => {
  set(block, boxAround(Array.from({ length: block.count }, (_, n) => {
    const i = (block.first + n) * 8;
    const [w, d, tall] = [sorted[i + 2] / 100, sorted[i + 3] / 100, sorted[i + 5] / 100];
    return [(sorted[i] / 65535) * width, (sorted[i + 1] / 65535) * depth, Math.hypot(w, d) / 2 + 2, tall + 0.25 * Math.max(w, d) + 4, 9];
  }), heightAt));
});

// rocks and blocks are what layRocks made: x, y, z, heading, the half sizes and a number for each rock.
export const boxRocks = ({ rocks, blocks }) => blocks.forEach((block) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity, -Infinity, Infinity];
  for (let k = block.first * 8; k < (block.first + block.count) * 8; k += 8) {
    const [x, y, z, , wide, up, deep] = rocks.subarray(k, k + 7);
    const half = 1.5 * Math.hypot(wide, deep);
    box[0] = Math.min(box[0], x - half);
    box[1] = Math.min(box[1], z - half);
    box[2] = Math.max(box[2], x + half);
    box[3] = Math.max(box[3], z + half);
    box[4] = Math.max(box[4], y + 1.5 * up);
    box[5] = Math.min(box[5], y - 1.5 * up);
  }
  set(block, box);
});

// Sorts stretches of road or river, whose first four numbers are the two ends and the fifth the width in centimeters, into
// squares, row after row, so that neighbors mostly stay next to each other.
export const cellsOf = (table, stride, { width, depth }) => {
  const count = table.length / stride;
  const ids = Uint32Array.from({ length: count }, (_, n) => {
    const i = n * stride;
    const [x, z] = [((table[i] + table[i + 2]) / 131070) * width, ((table[i + 1] + table[i + 3]) / 131070) * depth];
    return Math.floor(z / CELL) * 4096 + Math.floor(x / CELL);
  });
  const order = Uint32Array.from({ length: count }, (_, i) => i).sort((a, b) => ids[a] - ids[b] || a - b);
  const sorted = new table.constructor(table.length);
  const blocks = [];
  order.forEach((from, to) => {
    sorted.set(table.subarray(from * stride, (from + 1) * stride), to * stride);
    if (blocks.at(-1)?.id !== ids[from]) blocks.push({ id: ids[from], first: to, count: 0 });
    blocks.at(-1).count++;
  });
  return { sorted, blocks };
};

export const boxCells = ({ sorted, blocks }, stride, { width, depth }, heightAt) => blocks.forEach((block) => {
  const spots = [];
  for (let i = block.first * stride; i < (block.first + block.count) * stride; i += stride) {
    const [ax, az, bx, bz] = [0, 1, 2, 3].map((k) => (sorted[i + k] / 65535) * (k % 2 ? depth : width));
    const half = sorted[i + 4] / 100 + 10;
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / ROAD_STEP));
    for (let s = 0; s <= steps; s++) spots.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps, half, 4, 4]);
  }
  set(block, boxAround(spots, heightAt));
});

// Trees rise this high, and spread this far past the square they are planted in.
const TALL = 30;
const SPREAD = 10;

// The ball around a square of the grove, of half meters to each side, from the lowest to the highest ground in it. The points
// of the grid around the square bound the ground inside it. Kept for each square once asked, on a ground that does not change.
export const partBalls = (heightAt, cellX, cellZ) => {
  const known = new Map();
  return (x, z, half) => {
    const id = `${x} ${z} ${half}`;
    let ball = known.get(id);
    if (!ball) {
      let low = Infinity, high = -Infinity;
      const end = (v, cell) => Math.ceil(v / cell - 0.5);
      for (let j = Math.floor((z - half) / cellZ - 0.5); j <= end(z + half, cellZ); j++) {
        for (let i = Math.floor((x - half) / cellX - 0.5); i <= end(x + half, cellX); i++) {
          const h = heightAt((i + 0.5) * cellX, (j + 0.5) * cellZ);
          low = Math.min(low, h);
          high = Math.max(high, h);
        }
      }
      // Cut ground at the foot of the headland lies up to 10 m under its points.
      ball = ballOf([x - half - SPREAD, z - half - SPREAD, x + half + SPREAD, z + half + SPREAD, high + TALL, low - 10]);
      known.set(id, ball);
    }
    return ball;
  };
};

// Asks a horizon map about a block once: the answer holds for as long as the map does, which is many frames.
export const covered = (map, block) => {
  if (block.map !== map) {
    block.map = map;
    block.covered = map.hides(...block.box);
  }
  return block.covered;
};

// The runs of instances, as [first, count], that the shown blocks hold, neighbors joined into one. No more than most runs
// come back: past that the narrowest gaps are drawn too, since each run is a draw call.
export const runsOf = (blocks, shown, most = Infinity) => {
  const runs = [];
  blocks.forEach((block) => {
    if (!shown(block)) return;
    const last = runs.at(-1);
    if (last && last[0] + last[1] === block.first) last[1] += block.count;
    else runs.push([block.first, block.count]);
  });
  const gap = (i) => runs[i + 1][0] - runs[i][0] - runs[i][1];
  while (runs.length > most) {
    let narrowest = 0;
    for (let i = 1; i + 1 < runs.length; i++) if (gap(i) < gap(narrowest)) narrowest = i;
    const [first] = runs[narrowest];
    const [next, count] = runs[narrowest + 1];
    runs.splice(narrowest, 2, [first, next + count - first]);
  }
  return runs;
};
