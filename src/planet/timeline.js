import { STOPS as CITY_STOPS } from '../city/timeline.js';

// age: millions of years ago. south and north: how far the ice caps reach, from 0 to 1.1 for the whole globe.
// sheets: the northern ice of the last ice age. sea: meters above today's level. lava: molten surface. impact: the asteroid.
// eastward and northward: degrees the view turns away from the place, to show what the text talks about.
const stop = (id, age, evidence, rest = {}) => ({ id, age, evidence, south: 0, north: 0, sheets: 0, sea: 0, lava: 0, impact: 0, eastward: 0, northward: 0, ...rest });

export const STOPS = [
  stop('magma', 4500, 'hypothesis', { lava: 1 }),
  stop('snowball', 700, 'hypothesis', { south: 1.1, north: 1.1 }),
  stop('gondwanaIce', 300, 'reconstruction', { south: 0.3 }),
  stop('pangaea', 250, 'reconstruction'),
  stop('atlantic', 133, 'reconstruction'),
  stop('chicxulub', 66, 'reconstruction', { impact: 1, eastward: -15, northward: 16 }),
  stop('india', 50, 'reconstruction', { eastward: 64, northward: 8 }),
  stop('iceAge', 0.021, 'reconstruction', { south: 0.1, north: 0.04, sheets: 1, sea: -120, eastward: -10, northward: 42 }),
  stop('today', 0, 'evidence', { south: 0.08, north: 0.02 }),
];

const FIELDS = ['age', 'south', 'north', 'sheets', 'sea', 'lava', 'impact', 'eastward', 'northward'];

export const momentAt = (position) => {
  const p = Math.min(STOPS.length - 1, Math.max(0, position));
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  const t = p - i;
  return Object.fromEntries(FIELDS.map((f) => [f, STOPS[i][f] + (STOPS[i + 1][f] - STOPS[i][f]) * t]));
};

// The planet and the city stop at different times, so each one opens on its closest to where the other was.
const closest = (stops, id, other, yearOf, otherYearOf) => {
  const wanted = other.find((s) => s.id === id);
  if (stops.some((s) => s.id === id)) return id;
  if (!wanted) return null;
  return stops.reduce((a, b) => (Math.abs(yearOf(b) - otherYearOf(wanted)) < Math.abs(yearOf(a) - otherYearOf(wanted)) ? b : a)).id;
};
const planetYear = (s) => 2026 - s.age * 1e6;
const cityYear = (s) => s.year;
export const toCityStop = (id) => closest(CITY_STOPS, id, STOPS, cityYear, planetYear);
export const toPlanetStop = (id) => closest(STOPS, id, CITY_STOPS, planetYear, cityYear);
