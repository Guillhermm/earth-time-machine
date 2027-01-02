import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBridges } from '../src/city/bridges.js';
import { STOPS } from '../src/city/timeline.js';
import { EVIDENCE } from '../src/evidence.js';
import { strings } from '../src/city/strings.js';
import { TERRAIN_VERTEX as COMMON_SOURCE } from '../src/city/shaders.js';

const claims = Object.values(EVIDENCE).flatMap((scope) => Object.values(scope).flat());
const texts = (lang) => JSON.stringify(claims.map((c) => c.text[lang]));
const numbers = (text) => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'));
const flat = (lang) => JSON.stringify(strings[lang]);

test('every claim called evidence carries a source', () => {
  claims.filter(({ level }) => level === 'evidence').forEach((c) => assert.ok(c.source?.[1]?.startsWith('http'), c.text.en));
});

test('the Portuguese and English city stops say the same numbers', () => {
  Object.keys(strings.pt.stops).forEach((id) => {
    const [pt, en] = [strings.pt.stops[id], strings.en.stops[id]];
    assert.deepEqual(numbers(pt[2]).sort(), numbers(en[2]).sort(), id);
  });
});

test('the 300 Ma stop puts the place at mid-latitude, with the ice already gone', () => {
  const [, , pt] = strings.pt.stops.gondwanaIce;
  const [, , en] = strings.en.stops.gondwanaIce;
  assert.ok(pt.includes('50°') && en.includes('50°'));
  assert.ok(!/Polo Sul|South Pole/.test(`${pt} ${en}`));
});

test('the ice dates follow the 2023 high-precision ages, not the 2016 ones', () => {
  const dates = claims.find((c) => c.source?.[1].includes('sedgeo.2023.106397'));
  assert.ok(dates && dates.text.en.includes('301.8') && dates.text.pt.includes('301,8'));
  ['307', '308', '298.8'].forEach((old) => assert.ok(!texts('en').includes(old), old));
});

test('dating methods match the papers cited', () => {
  const lava = claims.find((c) => c.source?.[1].includes('G47766.1'));
  assert.deepEqual(lava.methods, ['uranium']);
  const impact = claims.find((c) => c.source?.[1].includes('science.1230492'));
  assert.ok(impact.text.en.includes('32,000') && impact.text.pt.includes('32 mil'));
});

test('the sea level claim separates the global mean from the drawn 120 m', () => {
  const low = claims.find((c) => c.source?.[1].includes('pnas.1411762111'));
  assert.ok(low.text.en.includes('134') && low.text.en.includes('120 m') && low.text.pt.includes('134') && low.text.pt.includes('120 m'));
});

test('the 1500 stop names restinga, mangrove and Tupinambá land, in both languages', () => {
  assert.ok(/restinga/.test(flat('pt')) && /restinga/.test(flat('en')));
  assert.ok(/manguezal/.test(flat('pt')) && /mangrove/.test(flat('en')));
  assert.ok(/tupinambá/.test(flat('pt')) && /Tupinambá/.test(flat('en')));
  assert.ok(!/mata da serra até a areia|forest from the mountains to the sand/.test(`${flat('pt')} ${flat('en')}`));
});

test('the 1500 sources say what they are cited for, and the drawing claim matches the drawing', () => {
  const tupi = claims.filter((c) => c.text.en.includes('Tupinambá'));
  assert.ok(tupi.every((c) => !c.source?.[1].includes('redalyc')), 'Gianesella 2012 does not place the Tupinambá boundary at the Juqueriquerê');
  assert.ok(tupi.some((c) => c.source?.[0].startsWith('Grinet 2015')));
  assert.ok(!/whole plain is drawn as forest|planície toda é desenhada como mata/.test(`${flat('pt')} ${flat('en')}`));
});

test('the belts of 1500 follow the moment that puts back the land cover, not the ice-age forest', () => {
  const tidal = COMMON_SOURCE.match(/float tidal\(\) \{[^}]*\}/)[0];
  assert.ok(tidal.includes('moment.y') && !tidal.includes('moment.w'), 'moment.y is natural, moment.w is cool');
});

test('the mid-Holocene stop carries the earlier-peak caveat', () => {
  assert.ok(strings.pt.stops.highSea[2].includes('6 e 7 mil') && strings.en.stops.highSea[2].includes('6 to 7 thousand'));
});

test('the India collision claim gives a range, and the rift is not said to tear the continent', () => {
  assert.ok(texts('en').includes('between about 60 and 50 million') && texts('pt').includes('entre cerca de 60 e 50 milhões'));
  assert.ok(!/tears open|se rasga/.test(`${flat('pt')} ${flat('en')}`));
});

test('the building fronts are called fronts in English', () => {
  assert.ok(strings.en.stops.today[2].includes('building fronts') && !strings.en.stops.today[2].includes('Walls'));
});

test('the street along the creek is a reconstruction that gives it no name and calls the water a creek', () => {
  const street = claims.filter(({ text }) => /sem nome no OpenStreetMap ao longo do córrego/.test(text.pt));
  assert.ok(street.length > 0);
  street.forEach(({ level, text }) => {
    assert.equal(level, 'reconstruction');
    assert.ok(/along the creek.*unnamed in OpenStreetMap/.test(text.en));
    assert.ok(!/Victor Soares|Rio Tabatinga|river/i.test(`${text.pt} ${text.en}`));
  });
});

test('every year that draws a bridge says how its form is known', () => {
  const raw = readFileSync(new URL('../data/city/caraguatatuba/bridges.bin', import.meta.url));
  const city = JSON.parse(readFileSync(new URL('../data/city/caraguatatuba/city.json', import.meta.url)));
  const crossings = readBridges(new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2), city, () => 2);
  const drawn = STOPS.filter(({ year }) => crossings.some((c) => year >= c.from && year < c.to));
  assert.deepEqual(drawn.map(({ id }) => id), ['y1975', 'y2000', 'today']);
  drawn.forEach(({ id }) => assert.ok(EVIDENCE.city[id].some((c) => c.text.en.startsWith('The form of the bridges')), id));
});
