import { broadOf } from './walks.js';

// Where the coconut palms of the beach stand, and the shape of one.

export const hash = (a, b, c) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
};

const REACH = 75;
export const SLIM = 200;
const COMPASS = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)]);
const BLOCK = 200;

const lasting = (p) => p.gone ?? Number.MAX_VALUE;
// How many of a square still stand in a year: a street modeled later takes some away from then on.
export const standing = ({ count, leaves = [], born = -Infinity }, year) => (year >= born ? count - leaves.filter((from) => year >= from).length : 0);

// The same places sorted into squares, each with where its own begin and how many they are. Those with a year to go come last
// in their square, the first to go at the very end, so that drawing fewer leaves them out. Those born in a later year have
// squares of their own, drawn from that year on.
export const inBlocks = (places) => {
  const groups = new Map();
  [...places].sort((a, b) => lasting(b) - lasting(a)).forEach((p) => {
    const id = Math.floor(p[1] / BLOCK) * 4096 + Math.floor(p[0] / BLOCK);
    const key = `${id} ${p.born ?? ''}`;
    if (!groups.has(key)) groups.set(key, { id, born: p.born, held: [] });
    groups.get(key).held.push(p);
  });
  let first = 0;
  const blocks = [...groups.values()].map(({ id, born, held }) => {
    const block = { first, count: held.length, ...(born && { born }), leaves: held.flatMap((p) => p.gone ?? []), x: ((id % 4096) + 0.5) * BLOCK, z: (Math.floor(id / 4096) + 0.5) * BLOCK };
    first += held.length;
    return block;
  });
  return { list: new Float32Array([...groups.values()].flatMap(({ held }) => held).flat()), blocks, radius: BLOCK * 0.75 };
};

// Low ground close to the sea, in loose groups, away from buildings, streets, rivers and rocks.
// Each palm is x, z, a number of its own and the direction of the sea, sorted into blocks.
export const plantPalms = ({ ground, cols, rows, width, depth, buildings, roads, shore = [], streams = [], shading = [], garden = [], lined = [], cleared = [] }) => {
  const [cw, cd] = [width / cols, depth / rows];
  const at = (x, z) => ground[Math.min(rows - 1, Math.max(0, Math.floor(z / cd))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / cw)))];
  const low = (h) => h > 1.2 && h < 8;
  const bins = new Map();
  const bin = (x, z) => Math.floor(z / 50) * 4096 + Math.floor(x / 50);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (!low(ground[j * cols + i])) continue;
    const sea = COMPASS.filter(([dx, dz]) => at((i + 0.5) * cw + dx * REACH, (j + 0.5) * cd + dz * REACH) < -0.1);
    if (!sea.length) continue;
    const toSea = Math.atan2(sea.reduce((s, d) => s + d[1], 0), sea.reduce((s, d) => s + d[0], 0));
    const group = hash(i >> 1, j >> 1, 7) ** 2;
    for (let k = 0; k < 9; k++) {
      if (hash(i, j, k) > 0.06 + 0.6 * group) continue;
      const x = (i + ((k % 3) + 0.15 + 0.7 * hash(i, j, k + 20)) / 3) * cw;
      const z = (j + (Math.floor(k / 3) + 0.15 + 0.7 * hash(i, j, k + 40)) / 3) * cd;
      const id = bin(x, z);
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push([x, z, hash(i, j, k + 60), toSea]);
    }
  }

  // A circle with a year takes nothing before it: what it covers is only marked.
  const taken = (p, x, z, r, from) => {
    if (Math.hypot(p[0] - x, p[1] - z) > r) return true;
    if (!(from > -Infinity)) return false;
    p.gone = Math.min(from, lasting(p));
    return true;
  };
  const clear = (x, z, r, from) => {
    for (let v = Math.floor((z - r) / 50); v <= Math.floor((z + r) / 50); v++) for (let u = Math.floor((x - r) / 50); u <= Math.floor((x + r) / 50); u++) {
      const id = v * 4096 + u;
      const near = bins.get(id);
      if (near) bins.set(id, near.filter((p) => taken(p, x, z, r, from)));
    }
  };
  const [sx, sz] = [width / 65535, depth / 65535];
  for (let i = 0; i < buildings.length; i += 8) clear(buildings[i] * sx, buildings[i + 1] * sz, Math.hypot(buildings[i + 2], buildings[i + 3]) / 200 + 1.5);
  [roads, streams].forEach((ways) => { for (let i = 0; i < ways.length; i += 6) {
    const [ax, az, bx, bz] = [ways[i] * sx, ways[i + 1] * sz, ways[i + 2] * sx, ways[i + 3] * sz];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
    // A road of a known year takes nothing before it.
    const from = (ways === roads && ways[i + 5]) || undefined;
    for (let k = 0; k <= steps; k++) clear(ax + ((bx - ax) * k) / (steps || 1), az + ((bz - az) * k) / (steps || 1), (ways === roads ? broadOf(ways[i + 4]) : ways[i + 4]) / 200 + 2.5, from);
  } });

  cleared.filter((c) => !c.palmsOnly).forEach(({ x, z, clear: r, from }) => clear(x, z, r + 1.5, from));
  for (let i = 0; i < shore.length; i += 3) clear(shore[i] * sx, shore[i + 1] * sz, 30);

  // One in six gives its place to a tropical almond, the other tree of these beaches.
  const [palms, almonds] = [[], []];
  [...bins.values()].flat().forEach((p) => (hash(Math.floor(p[0]), Math.floor(p[1]), 5) < 0.17 ? almonds : palms).push(p));
  // A lawn kept by the city has its scattered trees but no coconut palms of the beach.
  const lawns = cleared.filter((c) => c.palmsOnly);
  const wild = palms.splice(0).filter(([x, z]) => !lawns.some((c) => Math.hypot(c.x - x, c.z - z) < c.clear));
  palms.push(...wild);
  // Those of the gardens of Tabatinga come with the city, already clear of everything.
  // Only a street modeled later may still take one away.
  for (let i = 0; i < garden.length; i += 2) {
    const [x, z] = [garden[i] * sx, garden[i + 1] * sz];
    const luck = hash(garden[i], garden[i + 1], 9);
    const p = [x, z, luck, luck * 40];
    if (cleared.every((c) => c.palmsOnly || taken(p, c.x, c.z, c.clear, c.from))) palms.push(p);
  }
  // Those planted in rows, as in the middle of the avenue, stand where they were put.
  // A royal palm is told apart by a lean past 50, which the shader reads, and a slim one of a garden by a lean past 150,
  // which holds its height.
  lined.forEach(({ 0: x, 1: z, 2: kind, 3: tall, born }) => {
    const luck = hash(Math.floor(x * 10), Math.floor(z * 10), 9);
    palms.push(Object.assign([x, z, luck, kind === 'slim' ? SLIM + tall : (kind === 'royal' ? 100 : 0) + luck * 40], born && { born }));
  });
  const shade = inBlocks([...almonds, ...shading]);
  const { list, blocks } = inBlocks(palms);
  return { palms: list, blocks, radius: BLOCK * 0.75, shade };
};

const FRONDS = 26;
const DEAD = 3;
const TURN = Math.PI * (3 - Math.sqrt(5));
const rad = (degrees) => (degrees * Math.PI) / 180;
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const plus = (a, b, k) => a.map((v, i) => v + b[i] * k);

// A frond rises from the crown and bends under its own weight. The young stand up, the old hang.
// Leaflets leave the stalk forward and droop. They are cut out of the blade per pixel.
const frond = (k, along, across) => {
  const dead = k >= FRONDS;
  const age = dead ? 1 : k / (FRONDS - 1);
  const around = k * TURN;
  const start = rad(dead ? -62 : 82 - 98 * age ** 0.85);
  const bend = rad(dead ? 24 : 38 + 42 * Math.sin(Math.PI * Math.min(1, age + 0.15)));
  const long = dead ? 3.4 : 3.4 + 1.8 * Math.min(1, age * 4);
  const out = [Math.cos(around), 0, Math.sin(around)];
  const wide = [-out[2], 0, out[0]];
  const fine = 24;
  const spine = [[0, 0, 0]];
  const tilt = (t) => start - bend * t ** 1.4;
  for (let i = 0; i < fine; i++) {
    const a = tilt((i + 0.5) / fine);
    spine.push(plus(plus(spine[i], out, (Math.cos(a) * long) / fine), [0, 1, 0], (Math.sin(a) * long) / fine));
  }
  const row = (j) => {
    const t = j / along;
    const g = t * fine;
    const i = Math.min(fine - 1, Math.floor(g));
    const p = plus(spine[i], plus(spine[i + 1], spine[i], -1), g - i);
    const a = tilt(t);
    const ahead = plus(out.map((v) => v * Math.cos(a)), [0, 1, 0], Math.sin(a));
    const up = plus(out.map((v) => -v * Math.sin(a)), [0, 1, 0], Math.cos(a));
    const reach = 0.92 * (1 - 0.82 * t ** 2.2) * Math.min(1, Math.max(0.04, (t - 0.1) / 0.2));
    const droop = dead ? 1.25 : 0.25 + 0.75 * age;
    return Array.from({ length: across * 2 + 1 }, (_, n) => {
      const s = (n - across) / across;
      const far = Math.abs(s);
      const fall = droop * (0.5 + 0.8 * far);
      const side = plus(plus(wide.map((v) => v * Math.sign(s) * Math.cos(fall)), up, -Math.sin(fall)), ahead, 0.45 + 0.9 * t);
      const normal = unit(plus(up.map((v) => v * Math.cos(fall)), wide, Math.sign(s) * Math.sin(fall)));
      return [...plus(p, side, reach * far), t, s, dead ? 2 : 1, age, ...normal];
    });
  };
  const rowsOf = Array.from({ length: along + 1 }, (_, j) => row(j));
  return rowsOf.slice(1).flatMap((b, j) => b.slice(1).flatMap((_, n) => [rowsOf[j][n], b[n], rowsOf[j][n + 1], rowsOf[j][n + 1], b[n], b[n + 1]].flat()));
};

const trunk = (levels, sides) => {
  const ring = (y) => Array.from({ length: sides + 1 }, (_, i) => {
    const a = ((i % sides) / sides) * Math.PI * 2;
    return [Math.cos(a), y, Math.sin(a), y, 0, 0, 0, Math.cos(a), 0, Math.sin(a)];
  });
  const rings = levels.map(ring);
  return rings.slice(1).flatMap((b, j) => Array.from({ length: sides }, (_, i) => [rings[j][i], b[i], rings[j][i + 1], rings[j][i + 1], b[i], b[i + 1]].flat()).flat());
};

const nuts = () => Array.from({ length: 11 }, (_, k) => {
  const a = k * TURN;
  const middle = [Math.cos(a) * (0.26 + 0.08 * (k % 3)), -0.12 - 0.035 * k, Math.sin(a) * (0.26 + 0.08 * (k % 3))];
  const dot = (i, j) => {
    const [u, v] = [((i % 6) / 6) * Math.PI * 2, (j / 4) * Math.PI];
    const n = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    return [middle[0] + n[0] * 0.12, middle[1] + n[1] * 0.15, middle[2] + n[2] * 0.12, 0, 0, 3, k / 11, ...n];
  };
  return Array.from({ length: 24 }, (_, q) => {
    const [i, j] = [q % 6, Math.floor(q / 6)];
    return [dot(i, j), dot(i, j + 1), dot(i + 1, j), dot(i + 1, j), dot(i, j + 1), dot(i + 1, j + 1)].flat();
  }).flat();
}).flat();

// Corners are 10 numbers: place, then how far along and across the blade, part and age, then the normal.
// The trunk is one unit thick and tall until the shader gives it its size. The crown is in meters.
// Both shapes hold the same fronds, so nothing jumps when one takes over from the other.
export const palmMesh = (near) => new Float32Array([
  ...trunk(near ? [0, 0.03, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1] : [0, 0.08, 0.35, 0.7, 1], near ? 9 : 4),
  ...Array.from({ length: FRONDS + DEAD }, (_, k) => frond(k, near ? 10 : 4, near ? 2 : 1)).flat(),
  ...(near ? nuts() : []),
]);
