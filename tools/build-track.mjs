// Usage: node tools/build-track.mjs <lon> <lat>
// Prints the paleoposition of a place every 5 million years, from the GPlates Web Service.
const [lon, lat] = process.argv.slice(2).map(Number);
const ages = Array.from({ length: 109 }, (_, i) => i * 5);

const locate = async (age) => {
  const url = `https://gws.gplates.org/reconstruct/reconstruct_points/?points=${lon},${lat}&time=${age}&model=PALEOMAP`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`GPlates Web Service returned ${response.status} for ${age} Ma`);
  const [x, y] = (await response.json()).coordinates[0];
  return [age, x, y];
};

const track = [];
for (let i = 0; i < ages.length; i += 6) {
  track.push(...(await Promise.all(ages.slice(i, i + 6).map(locate))));
}
console.log(`[\n${track.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n]`);
