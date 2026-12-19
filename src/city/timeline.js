// natural: 1 puts back the land cover before the city, sea: meters above today's level, dry: cool, open vegetation.
export const STOPS = [
  { id: 'iceAge', year: -19000, natural: 1, sea: -120, dry: 1, evidence: 'model' },
  { id: 'highSea', year: -3500, natural: 1, sea: 3, dry: 0, evidence: 'model' },
  { id: 'tupi', year: 1500, natural: 1, sea: 0, dry: 0, evidence: 'hypothesis' },
  { id: 'y1975', year: 1975, natural: 0, sea: 0, dry: 0, evidence: 'model' },
  { id: 'y1990', year: 1990, natural: 0, sea: 0, dry: 0, evidence: 'model' },
  { id: 'y2000', year: 2000, natural: 0, sea: 0, dry: 0, evidence: 'model' },
  { id: 'y2010', year: 2010, natural: 0, sea: 0, dry: 0, evidence: 'model' },
  { id: 'today', year: 2026, natural: 0, sea: 0, dry: 0, evidence: 'measured' },
];

const FIELDS = ['year', 'natural', 'sea', 'dry'];

export const momentAt = (position) => {
  const p = Math.min(STOPS.length - 1, Math.max(0, position));
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  const t = p - i;
  return Object.fromEntries(FIELDS.map((f) => [f, STOPS[i][f] + (STOPS[i + 1][f] - STOPS[i][f]) * t]));
};

// Weights that read the built share of a year out of the growth map, whose channels hold every year but the last.
export const growthWeights = (year, years) => {
  const y = Math.min(years.at(-1), Math.max(years[0], year));
  const i = Math.max(0, years.findLastIndex((v) => v <= y));
  const t = i === years.length - 1 ? 0 : (y - years[i]) / (years[i + 1] - years[i]);
  return years.map((_, k) => (k === i ? 1 - t : k === i + 1 ? t : 0));
};
