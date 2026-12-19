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

// Seconds until a crest that enters by the eastern edge reaches each cell of the ground. Land counts as the shallowest water.
export const arrivalTimes = (ground, { cols, rows, width, depth }) => {
  const [dx, dz] = [width / cols, depth / rows];
  const wait = Float32Array.from(ground, (h) => 1 / SPEEDS[Math.min(2000, Math.max(0, Math.round(-h * 20)))]);
  const times = new Float32Array(cols * rows).fill(1e6);
  const open = speedAt(60);
  for (let j = 0; j < rows; j++) {
    const at = j * cols + cols - 1;
    if (ground[at] < -1) times[at] = ((rows - j) * dz * FROM_SOUTH) / open;
  }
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
