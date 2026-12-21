import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const file = readFileSync(new URL('streams.bin', folder));
const rows = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

test('the Rio Tabatinga widens from 10 m to about 16 m over its last stretch, and only there', () => {
  const lon = (u) => city.west + (u / 65535) * (city.east - city.west);
  const lat = (v) => city.north - (v / 65535) * (city.north - city.south);
  const near = [];
  for (let i = 0; i < rows.length; i += 6) {
    const [a, b] = [lon(rows[i]), lat(rows[i + 1])];
    if (a > -45.2785 && a < -45.2760 && b > -23.5792 && b < -23.5780) near.push(rows[i + 4] / 100);
  }
  assert.ok(near.length > 5);
  assert.ok(Math.max(...near) > 15 && Math.max(...near) <= 16, `widest ${Math.max(...near)} m`);
  const wide = [];
  // Other rivers have their own widths, all whole meters: the widened ones are not.
  for (let i = 0; i < rows.length; i += 6) if (rows[i + 4] % 100 && rows[i + 4] > 1000) wide.push(lon(rows[i]));
  assert.ok(wide.length > 5 && wide.every((a) => a > -45.2785 && a < -45.274), `widened stretches lie by the mouth: ${wide.length}`);
});
