// Usage: node tools/build-continents.mjs > data/planet/continents.json
// Prints where a point of each continent was every 10 million years, from the GPlates Web Service.
const POINTS = { southAmerica: [-58, -8], africa: [20, 8], northAmerica: [-98, 46], europe: [26, 54], asia: [104, 60], india: [78, 21], australia: [134, -25], antarctica: [60, -76] };
const names = Object.keys(POINTS);
const ages = Array.from({ length: 55 }, (_, i) => i * 10);

const locate = async (age) => {
  const url = `https://gws.gplates.org/reconstruct/reconstruct_points/?points=${names.flatMap((n) => POINTS[n]).join(',')}&time=${age}&model=PALEOMAP`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`GPlates Web Service returned ${response.status} for ${age} Ma`);
  return (await response.json()).coordinates;
};

const rows = [];
for (let i = 0; i < ages.length; i += 6) rows.push(...(await Promise.all(ages.slice(i, i + 6).map(locate))));
const tracks = names.map((name, k) => {
  const end = rows.findIndex((row) => !row[k] || Math.abs(row[k][0]) > 180);
  return [name, ages.slice(0, end < 0 ? undefined : end).map((age, i) => [age, ...rows[i][k]])];
});
console.log(`{\n${tracks.map(([name, track]) => `  "${name}": ${JSON.stringify(track)}`).join(',\n')}\n}`);
