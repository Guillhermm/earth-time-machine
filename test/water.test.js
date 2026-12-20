import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const city = JSON.parse(readFileSync(new URL('city.json', folder)));
const { west, east, north, south, width, depth, ground: { cols, rows } } = city;
const ground = raw('ground.bin', Int16Array);
const heightAt = (u, v) => {
  const [x, y] = [Math.min(cols - 1.001, Math.max(0, u * cols - 0.5)), Math.min(rows - 1.001, Math.max(0, v * rows - 0.5))];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (a, b) => ground[(j + b) * cols + i + a] / 10;
  return (at(0, 0) * (1 - x + i) + at(1, 0) * (x - i)) * (1 - y + j) + (at(0, 1) * (1 - x + i) + at(1, 1) * (x - i)) * (y - j);
};
const streams = raw('streams.bin', Uint16Array);
const near = (lon, lat) => {
  const [x, z] = [((lon - west) / (east - west)) * width, ((north - lat) / (north - south)) * depth];
  return Array.from({ length: streams.length / 6 }, (_, i) => Math.hypot((streams[i * 6] / 65535) * width - x, (streams[i * 6 + 1] / 65535) * depth - z)).reduce((a, b) => Math.min(a, b));
};

test('houses stand on land', () => {
  const b = raw('buildings.bin', Uint16Array);
  const sunk = Array.from({ length: city.buildings }, (_, i) => [b[i * 8] / 65535, b[i * 8 + 1] / 65535])
    .filter(([u, v]) => u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99 && heightAt(u, v) < 0);
  assert.ok(sunk.length < 5, `${sunk.length} below the sea`);
});

test('the rivers are where they should be', () => {
  assert.equal(streams.length, city.streams * 6);
  assert.equal(raw('bridges.bin', Uint16Array).length, city.bridges * 6);
  assert.ok(near(-45.27611, -23.5782) < 20, 'Rio Tabatinga at the beach');
  assert.ok(near(-45.2774, -23.5794) < 20, 'Rio Tabatinga at the sea');
  assert.ok(near(-45.4164, -23.6312) < 20, 'Rio Santo Antônio');
  assert.ok(near(-45.2836, -23.5722) > 60, 'none on the middle of Tabatinga beach');
});

test('water on the plain hardly ever climbs', () => {
  let [climbs, count] = [0, 0];
  for (let i = 0; i < streams.length; i += 6) {
    const [a, b] = [heightAt(streams[i] / 65535, streams[i + 1] / 65535), heightAt(streams[i + 2] / 65535, streams[i + 3] / 65535)];
    if (a > 40) continue;
    count++;
    if (b > a + 1) climbs++;
  }
  assert.ok(climbs / count < 0.03, `${climbs} of ${count}`);
});
