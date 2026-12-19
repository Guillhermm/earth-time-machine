// Usage: node tools/build-places.mjs > data/places.json
// Prints where each searchable place was every 5 million years, from the GPlates Web Service.
import { PLACES } from '../src/places.js';

const ages = Array.from({ length: 109 }, (_, i) => i * 5);

const locate = async (age) => {
  const url = `https://gws.gplates.org/reconstruct/reconstruct_points/?points=${PLACES.flatMap((p) => [p.lon, p.lat]).join(',')}&time=${age}&model=PALEOMAP`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`GPlates Web Service returned ${response.status} for ${age} Ma`);
  return (await response.json()).coordinates;
};

const rows = [];
for (let i = 0; i < ages.length; i += 6) rows.push(...(await Promise.all(ages.slice(i, i + 6).map(locate))));
const tracks = PLACES.map(({ id }, k) => {
  const end = rows.findIndex((row) => !row[k] || Math.abs(row[k][0]) > 180);
  return [id, ages.slice(0, end < 0 ? undefined : end).map((age, i) => [age, ...rows[i][k].map((v) => Number(v.toFixed(2)))])];
});
console.log(`{\n${tracks.map(([id, track]) => `  "${id}": ${JSON.stringify(track)}`).join(',\n')}\n}`);
