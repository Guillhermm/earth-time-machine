import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVIDENCE, LEVELS, METHODS } from '../src/evidence.js';
import { PLACES } from '../src/places.js';
import { STOPS as CITY_STOPS } from '../src/city/timeline.js';
import { STOPS } from '../src/planet/timeline.js';
import { FAMOUS, everything, search } from '../src/search.js';

const tracks = JSON.parse(readFileSync(new URL('../data/places.json', import.meta.url)));
const items = { pt: everything('pt'), en: everything('en') };
const first = (query, filter, lang = 'pt') => search(items[lang], query, filter)[0]?.key;

test('search ignores accents, case and the language typed', () => {
  assert.equal(first('CARAGUA'), 'place:caraguatatuba');
  assert.equal(first('toquio'), 'place:tokyo');
  assert.equal(first('tokyo'), 'place:tokyo');
  ['pangeia', 'pangaea', 'PANG'].forEach((q) => assert.equal(first(q), 'moment:pangaea'));
  assert.equal(first('dinossauros', 'all', 'en'), 'moment:chicxulub');
  assert.equal(first('martim de sa'), 'spot:martim');
  assert.deepEqual(search(items.pt, 'xyzzy'), []);
});

test('each filter keeps only its kind', () => {
  assert.ok(search(items.pt, '', 'moments').every((i) => i.kind === 'moment'));
  assert.ok(search(items.pt, '', 'places').every((i) => i.kind !== 'moment'));
  assert.ok(search(items.pt, '', 'model').every((i) => i.model));
  assert.equal(search(items.pt, '').length, items.pt.length);
  assert.equal(first('toquio', 'model'), undefined);
});

test('both languages find the same things, and each one once', () => {
  assert.deepEqual(items.pt.map((i) => i.key), items.en.map((i) => i.key));
  assert.equal(new Set(items.pt.map((i) => i.key)).size, items.pt.length);
  Object.values(items).flat().forEach((i) => assert.ok(i.title && !i.words.includes('undefined'), i.key));
});

test('every suggestion exists', () => Object.values(FAMOUS).flat().forEach((key) => assert.ok(items.pt.some((i) => i.key === key), key)));

test('every place has its position through time, starting where it is now', () => {
  assert.deepEqual(Object.keys(tracks), PLACES.map((p) => p.id));
  PLACES.forEach((p) => assert.deepEqual(tracks[p.id][0], [0, p.lon, p.lat]));
});

test('every time explains itself with known levels, methods and secure links', () => {
  [['planet', STOPS], ['city', CITY_STOPS]].forEach(([page, stops]) => stops.forEach(({ id }) => {
    const claims = EVIDENCE[page][id];
    assert.ok(claims?.length >= 2, `${page} ${id}`);
    claims.forEach(({ level, text, methods, source }) => {
      assert.ok(LEVELS[level] && text.pt && text.en);
      methods.forEach((m) => assert.ok(METHODS[m].pt.length === 2 && METHODS[m].en.length === 2));
      assert.ok(!source || new URL(source[1]).protocol === 'https:');
      if (level === 'evidence') assert.ok(source, `${page} ${id}: evidence needs a source`);
    });
  }));
});

test('radiocarbon is used only where it still works', () => {
  const uses = (page, id) => EVIDENCE[page][id].some((c) => c.methods.includes('carbon'));
  STOPS.filter((s) => s.age > 0.05).forEach((s) => assert.ok(!uses('planet', s.id), s.id));
  CITY_STOPS.filter((s) => s.year < -50000).forEach((s) => assert.ok(!uses('city', s.id), s.id));
});
