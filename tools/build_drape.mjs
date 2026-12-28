// Parts the highway where the hills would cut it. One flat face between two ends is buried by ground that rises between
// them, so a stretch is halved while the ground stands more than OVER above any of the lines its face has vertices on
// (roadFace), down to parts of LEAST meters. Ground that rises inside a part that short, or between two of those lines,
// still covers some of it. Writes
// drape.bin, the highway rows of roads.bin so parted. Run it after any tool that changes roads.bin, ground.bin or notch.bin.
// Usage: node tools/build_drape.mjs, then node tools/write_sizes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { groundHeight, readNotch } from '../src/city/notch.js';

const OVER = 0.2;
const LEAST = 4;

export const drape = (table, { width, depth }, heightAt) => {
  const place = (x, z) => [(x / 65535) * width, (z / 65535) * depth];
  const rows = [];
  const part = (row) => {
    const [a, b] = [place(row[0], row[1]), place(row[2], row[3])];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long > LEAST) {
      const half = (row[4] - (row[4] % 4)) / 200;
      const side = [((b[1] - a[1]) / long) * half, ((a[0] - b[0]) / long) * half];
      const buried = [-1, -0.5, 0, 0.5, 1].some((edge) => {
        const at = (t) => heightAt(a[0] + (b[0] - a[0]) * t + side[0] * edge, a[1] + (b[1] - a[1]) * t + side[1] * edge);
        const [from, to] = [at(0), at(1)];
        const steps = Math.ceil(long / 2);
        return Array.from({ length: steps - 1 }, (_, i) => (i + 1) / steps).some((t) => at(t) - (from + (to - from) * t) > OVER);
      });
      if (buried) {
        const middle = [Math.round((row[0] + row[2]) / 2), Math.round((row[1] + row[3]) / 2)];
        part([row[0], row[1], ...middle, row[4], row[5]]);
        part([...middle, row[2], row[3], row[4], row[5]]);
        return;
      }
    }
    rows.push(...row);
  };
  for (let i = 0; i < table.length; i += 6) if (table[i + 4] % 4 >= 2) part([...table.subarray(i, i + 6)]);
  return Uint16Array.from(rows);
};

export const cityHeight = (folder) => {
  const city = JSON.parse(readFileSync(new URL('city.json', folder)));
  const words = (name) => { const file = readFileSync(new URL(name, folder)); return new Uint16Array(file.buffer, file.byteOffset, file.length / 2); };
  const ground = Float32Array.from(new Int16Array(words('ground.bin').slice().buffer), (v) => v / 10);
  const notches = readNotch(words('notch.bin').slice());
  const { cols, rows } = city.ground;
  const heightAt = (x, z) => groundHeight(notches, ground, cols, rows, (x / city.width) * cols - 0.5, (z / city.depth) * rows - 0.5, 0, true);
  return { city, roads: words('roads.bin'), heightAt };
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
  const { city, roads, heightAt } = cityHeight(folder);
  const parts = drape(roads, city, heightAt);
  writeFileSync(new URL('drape.bin', folder), parts);
  console.log(parts.length / 6, 'parts of highway');
}
