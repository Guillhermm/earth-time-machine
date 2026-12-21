// relief: the ground to use, today's when absent. natural: 1 puts back the land cover before the city.
// sea: meters above today's level. cool: the forest of the ice age, which also covers the dry bay. wild, sand, ice, lava: what covers invented ground.
// beasts: plant-eating dinosaurs. haze, sky: colors of the air.
const DAY = { haze: [0.79, 0.86, 0.89], sky: [0.36, 0.6, 0.8] };
const stop = (id, year, evidence, rest = {}) => ({ id, year, evidence, natural: 1, sea: 0, cool: 0, wild: 0, sand: 0, ice: 0, lava: 0, beasts: 0, ...DAY, ...rest });
const MA = -1e6;
const DRAINED = -500;

export const STOPS = [
  stop('magma', 4500 * MA, 'hypothesis', { relief: 'moltenSea', sea: DRAINED, lava: 1, haze: [0.42, 0.16, 0.1], sky: [0.1, 0.04, 0.06] }),
  stop('gondwanaIce', 300 * MA, 'hypothesis', { relief: 'iceSheet', sea: DRAINED, ice: 1, haze: [0.85, 0.9, 0.93], sky: [0.45, 0.63, 0.78] }),
  stop('pangaea', 250 * MA, 'hypothesis', { relief: 'dunes', sea: DRAINED, sand: 1, haze: [0.93, 0.82, 0.66], sky: [0.5, 0.65, 0.74] }),
  stop('atlantic', 133 * MA, 'hypothesis', { relief: 'lavaPlain', sea: DRAINED, lava: 0.45, haze: [0.63, 0.5, 0.45], sky: [0.35, 0.33, 0.38] }),
  stop('chicxulub', 66 * MA, 'hypothesis', { relief: 'youngRange', wild: 1, beasts: 1, haze: [0.84, 0.86, 0.83], sky: [0.35, 0.6, 0.76] }),
  stop('iceAge', -19000, 'reconstruction', { sea: -120, cool: 1 }),
  stop('highSea', -3500, 'reconstruction', { sea: 3 }),
  stop('tupi', 1500, 'hypothesis'),
  stop('y1975', 1975, 'reconstruction', { natural: 0 }),
  stop('y2000', 2000, 'reconstruction', { natural: 0 }),
  stop('today', 2026, 'evidence', { natural: 0 }),
];

const FIELDS = ['year', 'natural', 'sea', 'cool', 'wild', 'sand', 'ice', 'lava', 'beasts', 'haze', 'sky'];

export const momentAt = (position) => {
  const p = Math.min(STOPS.length - 1, Math.max(0, position));
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  const t = p - i;
  const [a, b] = [STOPS[i], STOPS[i + 1]];
  const mix = (u, v) => (Array.isArray(u) ? u.map((n, k) => mix(n, v[k])) : u + (v - u) * t);
  return { ...Object.fromEntries(FIELDS.map((f) => [f, mix(a[f], b[f])])), from: a.relief ?? null, to: b.relief ?? null, blend: t };
};

// One step of the way to the chosen time, faster when it is far.
export const approach = (position, goal, seconds) => {
  const left = Math.abs(goal - position);
  return left < 0.004 ? goal : position + Math.sign(goal - position) * Math.min(left, seconds * Math.max(0.45, left * 1.2));
};

// Weights that read the built share of a year out of the growth map, whose channels hold every year but the last.
export const growthWeights = (year, years) => {
  const y = Math.min(years.at(-1), Math.max(years[0], year));
  const i = Math.max(0, years.findLastIndex((v) => v <= y));
  const t = i === years.length - 1 ? 0 : (y - years[i]) / (years[i + 1] - years[i]);
  return years.map((_, k) => (k === i ? 1 - t : k === i + 1 ? t : 0));
};

// The pictures of the ground a moment draws besides today's: the land before the city, and the photos of 1975 and 2000.
export const picturesFor = ({ year, natural }) => [
  ...(natural > 0 ? ['before'] : []),
  ...(natural < 1 && year < 2000 ? ['y1975'] : []),
  ...(natural < 1 && year > 1975 && year < 2026 ? ['y2000'] : []),
];
// Those drawn anywhere on the way between two positions of the timeline.
export const picturesAlong = (from, to) => {
  const [a, b] = [Math.min(from, to), Math.max(from, to)];
  const steps = Math.max(1, Math.ceil((b - a) * 8));
  return [...new Set(Array.from({ length: steps + 1 }, (_, k) => picturesFor(momentAt(a + ((b - a) * k) / steps))).flat())];
};
