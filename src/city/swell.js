// How the swell crosses the bay. A wave of one period slows down in shallow water, so its crests bend until they face the beach.
// The time each point waits for a crest solves the eikonal equation, |gradient of T| = 1 / speed, here by fast sweeping.
export const PERIOD = 9;
const G = 9.81;
const OMEGA = (2 * Math.PI) / PERIOD;
const FROM_SOUTH = 0.3;

// Speed of a crest from the dispersion relation, omega^2 = g k tanh(k h), by Newton's method.
export const speedAt = (depth) => {
  const h = Math.max(depth, 0.2);
  const deep = (OMEGA * OMEGA) / G;
  let k = Math.max(deep, OMEGA / Math.sqrt(G * h));
  for (let i = 0; i < 6; i++) {
    const t = Math.tanh(k * h);
    k -= (k * t - deep) / (t + k * h * (1 - t * t));
  }
  return OMEGA / k;
};

const SPEEDS = Float32Array.from({ length: 2001 }, (_, i) => speedAt(i / 20));

const waitOver = (ground) => Float32Array.from(ground, (h) => 1 / SPEEDS[Math.min(2000, Math.max(0, Math.round(-h * 20)))]);

// Lowers every time to what its neighbors allow, until nothing changes.
const sweep = (times, wait, { cols, rows, dx, dz }) => {
  const [a, b] = [1 / (dx * dx), 1 / (dz * dz)];
  const relax = (at, i, j) => {
    const x = Math.min(i > 0 ? times[at - 1] : 1e6, i < cols - 1 ? times[at + 1] : 1e6);
    const z = Math.min(j > 0 ? times[at - cols] : 1e6, j < rows - 1 ? times[at + cols] : 1e6);
    const s = wait[at];
    let t = Math.min(x + s * dx, z + s * dz);
    if (t > Math.max(x, z)) {
      const gap = x - z;
      t = (a * x + b * z + Math.sqrt(Math.max(0, (a + b) * s * s - a * b * gap * gap))) / (a + b);
    }
    if (t >= times[at] - 1e-3) return 0;
    times[at] = t;
    return 1;
  };
  for (let round = 0, changed = 1; changed && round < 12; round++) {
    changed = 0;
    for (let way = 0; way < 4; way++) {
      for (let n = 0; n < rows; n++) {
        const j = way & 1 ? n : rows - 1 - n;
        for (let m = 0; m < cols; m++) {
          const i = way & 2 ? m : cols - 1 - m;
          changed += relax(j * cols + i, i, j);
        }
      }
    }
  }
  return times;
};

// Seconds until a crest that enters by the eastern edge reaches each cell of the ground. Land counts as the shallowest water.
export const arrivalTimes = (ground, { cols, rows, width, depth }) => {
  const [dx, dz] = [width / cols, depth / rows];
  const wait = waitOver(ground);
  const times = new Float32Array(cols * rows).fill(1e6);
  const open = speedAt(60);
  for (let j = 0; j < rows; j++) {
    const at = j * cols + cols - 1;
    if (ground[at] < -1) times[at] = ((rows - j) * dz * FROM_SOUTH) / open;
  }
  return sweep(times, wait, { cols, rows, dx, dz });
};

const FADE = 190;

// Rock sends the swell back. A returning crest leaves each stretch of rock when the swell gets there and goes straight out, so the
// motion against the rock turns around and the motion along it stays, as in a mirror.
// Four numbers for each cell: how long after the swell the returning crest passes, the slope of its time along x and z, and what is
// left of it, which fades with the distance to the rock.
export const echoTimes = (ground, times, shore, { cols, rows, width, depth }) => {
  const [dx, dz] = [width / cols, depth / rows];
  const gap = new Float32Array(cols * rows).fill(FADE);
  const from = new Int32Array(cols * rows).fill(-1);
  const rock = Array.from({ length: shore.length / 3 }, (_, n) => {
    const turn = (shore[n * 3 + 2] / 65535) * Math.PI * 2;
    return [(shore[n * 3] / 65535) * width, (shore[n * 3 + 1] / 65535) * depth, Math.cos(turn), Math.sin(turn)];
  });
  const read = (grid, x, z) => {
    const [u, v] = [Math.min(cols - 1.001, Math.max(0, x / dx - 0.5)), Math.min(rows - 1.001, Math.max(0, z / dz - 0.5))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a, b) => grid[(j + b) * cols + i + a];
    return (at(0, 0) * (1 - u + i) + at(1, 0) * (u - i)) * (1 - v + j) + (at(0, 1) * (1 - u + i) + at(1, 1) * (u - i)) * (v - j);
  };
  rock.forEach(([x, z], n) => {
    const [i0, i1] = [x - FADE, x + FADE].map((v) => Math.min(cols - 1, Math.max(0, Math.floor(v / dx))));
    const [j0, j1] = [z - FADE, z + FADE].map((v) => Math.min(rows - 1, Math.max(0, Math.floor(v / dz))));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const far = Math.hypot((i + 0.5) * dx - x, (j + 0.5) * dz - z);
      if (far < gap[j * cols + i]) [gap[j * cols + i], from[j * cols + i]] = [far, n];
    }
  });
  let late = new Float32Array(cols * rows);
  const left = new Float32Array(cols * rows);
  from.forEach((n, at) => {
    if (n < 0) return;
    const [x, z, ox, oz] = rock[n];
    const [px, pz] = [((at % cols) + 0.5) * dx - x, (Math.floor(at / cols) + 0.5) * dz - z];
    const steps = Math.ceil(gap[at] / 25) + 1;
    let [wait, open] = [0, 1];
    for (let k = 0; k < steps; k++) {
      const h = read(ground, x + (px * (k + 0.5)) / steps, z + (pz * (k + 0.5)) / steps);
      wait += gap[at] / steps / speedAt(-h);
      if (k > 0 && h > 0.5) open = 0;
    }
    late[at] = read(times, x + ox * 15, z + oz * 15) + 15 / speedAt(1) + wait - times[at];
    const ahead = gap[at] < dx ? 1 : (px * ox + pz * oz) / gap[at];
    left[at] = open * (1 - gap[at] / FADE) ** 2 * Math.min(1, Math.max(0, ahead * 2.5));
  });
  // Where two stretches of rock are as near, their crests would meet in a corner. Real ones blend.
  for (let round = 0; round < 3; round++) {
    late = late.map((own, at) => {
      if (!left[at]) return own;
      let [sum, count] = [0, 0];
      for (const b of [-cols, 0, cols]) for (const a of [-1, 0, 1]) if (left[at + a + b]) [sum, count] = [sum + late[at + a + b], count + 1];
      return sum / count;
    });
  }
  const back = late.map((wait, at) => wait + times[at]);
  const out = new Float32Array(cols * rows * 4);
  for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
    const at = j * cols + i;
    if (!left[at]) continue;
    out.set([late[at], (back[at + 1] - back[at - 1]) / (2 * dx), (back[at + cols] - back[at - cols]) / (2 * dz), left[at]], at * 4);
  }
  return out;
};

// How open each cell is to the swell, from 0 to 1. The swell comes from the open sea between east and south, so each of those
// directions counts by how far one sees over water before land. A deep bay with headlands on both sides is calm. Looked at every few cells.
const OPEN_WAY = 12000;
const COARSE = 6;
export const opennessOf = (ground, { cols, rows, width, depth }) => {
  const [dx, dz] = [width / cols, depth / rows];
  const [w, h] = [Math.ceil(cols / COARSE), Math.ceil(rows / COARSE)];
  const ways = Array.from({ length: 13 }, (_, k) => ((-15 + k * 10) / 180) * Math.PI).map((a) => [Math.cos(a), Math.sin(a), Math.cos(a - (45 / 180) * Math.PI)]);
  const whole = ways.reduce((sum, [, , share]) => sum + share, 0);
  const open = Float32Array.from({ length: w * h }, (_, at) => {
    const [x, z] = [((at % w) + 0.5) * COARSE, (Math.floor(at / w) + 0.5) * COARSE];
    return ways.reduce((sum, [a, b, share]) => {
      let far = 60;
      for (; far < OPEN_WAY; far += 60) {
        const [i, j] = [Math.floor(x + (a * far) / dx), Math.floor(z + (b * far) / dz)];
        if (i < 0 || j < 0 || i >= cols || j >= rows) { far = OPEN_WAY; break; }
        if (ground[j * cols + i] > 0.5) break;
      }
      return sum + share * Math.min(1, far / OPEN_WAY);
    }, 0) / whole;
  });
  return Float32Array.from({ length: cols * rows }, (_, at) => {
    const [u, v] = [Math.max(0, ((at % cols) + 0.5) / COARSE - 0.5), Math.max(0, (Math.floor(at / cols) + 0.5) / COARSE - 0.5)];
    const [i, j] = [Math.min(w - 1, Math.floor(u)), Math.min(h - 1, Math.floor(v))];
    const [i1, j1] = [Math.min(w - 1, i + 1), Math.min(h - 1, j + 1)];
    return (open[j * w + i] * (1 - u + i) + open[j * w + i1] * (u - i)) * (1 - v + j) + (open[j1 * w + i] * (1 - u + i) + open[j1 * w + i1] * (u - i)) * (v - j);
  });
};

// What a bay keeps of the swell, from 0 to 1. Where the swell has to turn in behind headlands, as in the bay of Tabatinga, the
// photos and drone videos show water with no crests and only a thin lace at the sand, so below about a third of openness the
// share falls away quickly to a small floor: even a closed bay is not quite still. Open beaches keep what they had.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const STILLEST = 0.05;
export const shelterOf = (open) => STILLEST + (0.16 + 0.84 * open - STILLEST) * smooth(0.05, 0.3, open);

// The arrival texture until the worker answers: no crest yet, and the whole sea open, or it would all be painted as a closed bay.
export const unswept = (cells) => Float32Array.from({ length: cells * 2 }, (_, i) => i % 2);

// Off the mouth of the Rio Tabatinga photos show broken lines of surf in water the bay otherwise leaves still. Nothing in the data
// sets that bar apart (the ground grid is 3 m deep there and the shore map stops short), so it is placed by hand: its middle, the
// way out to sea as east and south parts of a unit step, and how far it reaches along the shore and across it, in meters.
export const BAR = { lon: -45.278, lat: -23.5784, seaward: [-0.91, -0.42], along: 85, across: 32 };
