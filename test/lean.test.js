// What the city's page takes where memory is saved, run from the lines of main.js that decide it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STOPS, momentAt, picturesFor } from '../src/city/timeline.js';

const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');

const opening = ({ lean, light = 0, etc = true }) => {
  const [from, to] = [main.indexOf('const image = async'), main.indexOf('// A street by the beach')];
  assert.ok(from > 0 && to > from);
  const read = [], sized = [];
  const createImageBitmap = async (source, options) => {
    if (options) sized.push(options.resizeWidth);
    return { width: 100, height: 80, close: () => {} };
  };
  const made = new Function('light', 'lean', 'read', 'takesEtc', 'createImageBitmap', 'STOPS', 'momentAt', 'picturesFor', 'address',
    `${main.slice(from, to)}; return { image, picture, past, firstPictures };`)(
    light, lean, async (name) => { read.push(name); return new Uint8Array(4); }, () => etc, createImageBitmap, STOPS, momentAt, picturesFor, {});
  return { ...made, read, sized };
};

test('where memory is saved the pictures are taken in ETC2, and in full WebP by a GPU that cannot', async () => {
  const lean = opening({ lean: true });
  await lean.picture('today');
  assert.deepEqual([lean.read, lean.sized], [['today.ktx'], []]);
  const without = opening({ lean: true, etc: false });
  await without.picture('today');
  assert.deepEqual([without.read, without.sized], [['today.webp'], []], 'not halved: the mode is the normal one');
  const normal = opening({ lean: false });
  await normal.picture('today');
  assert.deepEqual([normal.read, normal.sized], [['today.webp'], []]);
  const light = opening({ lean: true, light: 1, etc: false });
  await light.picture('today');
  assert.deepEqual(light.sized, [50]);
});

test('where memory is saved only the grounds of the opening time are taken at first', () => {
  const lean = opening({ lean: true });
  assert.deepEqual(lean.firstPictures, picturesFor(momentAt(STOPS.length - 1)));
  assert.equal(lean.past('y1975'), null);
  assert.deepEqual(opening({ lean: false }).firstPictures, ['before', 'y1975', 'y2000']);
});

test('where memory is saved the water map is taken at half size', async () => {
  const water = main.match(/image\('water\.webp', \w+\)/)[0];
  for (const [lean, sizes] of [[true, [50]], [false, []]]) {
    const { image, sized } = opening({ lean });
    await new Function('image', 'lean', 'light', `return ${water};`)(image, lean, 0);
    assert.deepEqual(sized, sizes);
  }
});
