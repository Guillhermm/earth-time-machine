import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readKtx } from '../src/city/ktx.js';
import { STOPS, picturesAlong, picturesFor, momentAt } from '../src/city/timeline.js';

const file = (name) => {
  const b = readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

test('the ETC2 pictures hold every mipmap level of the full picture', () => {
  [['today', 3264, 2328], ['before', 3264, 2328], ['y1975', 1632, 1164], ['y2000', 1632, 1164]].forEach(([name, w, h]) => {
    const { format, width, height, levels } = readKtx(file(`${name}.ktx`));
    assert.equal(format, 0x9274, 'COMPRESSED_RGB8_ETC2');
    assert.deepEqual([width, height], [w, h]);
    assert.equal(levels.length, Math.floor(Math.log2(Math.max(w, h))) + 1);
    levels.forEach((data, i) => {
      const [lw, lh] = [Math.max(1, w >> i), Math.max(1, h >> i)];
      assert.equal(data.byteLength, Math.ceil(lw / 4) * Math.ceil(lh / 4) * 8, `${name} level ${i}`);
    });
  });
});

test('a file that is not KTX, or is cut short, is refused', () => {
  assert.throws(() => readKtx(new ArrayBuffer(80)), /not a KTX 1 file/);
  assert.throws(() => readKtx(file('y1975.ktx').slice(0, 5000)), /cut short/);
});

test('a moment asks only for the pictures of past grounds it draws', () => {
  const at = (id) => STOPS.findIndex((s) => s.id === id);
  assert.deepEqual(picturesFor(momentAt(at('today'))), []);
  assert.deepEqual(picturesFor(momentAt(at('y2000'))), ['y2000']);
  assert.deepEqual(picturesFor(momentAt(at('y1975'))), ['y1975']);
  assert.deepEqual(picturesFor(momentAt((at('y1975') + at('y2000')) / 2)), ['y1975', 'y2000']);
  assert.deepEqual(picturesFor(momentAt(at('tupi'))), ['before']);
  assert.deepEqual(picturesFor(momentAt(at('magma'))), ['before']);
  assert.deepEqual(picturesFor(momentAt((at('tupi') + at('y1975')) / 2)), ['before', 'y1975']);
  assert.deepEqual(picturesAlong(at('today'), at('today')), []);
  assert.deepEqual(picturesAlong(at('today'), at('tupi')).sort(), ['before', 'y1975', 'y2000']);
  assert.deepEqual(picturesAlong(at('y2000'), at('today')), ['y2000']);
});
