import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readAddress, writeAddress } from '../src/address.js';
import { STOPS as CITY_STOPS, approach } from '../src/city/timeline.js';
import { NEAREST, degreesApart, flight, homeDistance, pick, project, settle } from '../src/planet/camera.js';
import { mapsAround } from '../src/planet/scene.js';
import { EVIDENCE, LEVELS } from '../src/evidence.js';
import { strings } from '../src/planet/strings.js';
import { strings as cityStrings } from '../src/city/strings.js';
import { STOPS, momentAt, toCityStop, toPlanetStop } from '../src/planet/timeline.js';
import { positionAt } from '../src/track.js';

const data = (path) => new URL(`../data/${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(data(path)));
const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const caragua = { lon: -45.41, lat: -23.62 };

test('planet stops run forward in time and blend into each other', () => {
  STOPS.slice(1).forEach((s, i) => assert.ok(s.age < STOPS[i].age));
  STOPS.forEach((s, i) => ['age', 'south', 'north', 'sheets', 'sea', 'lava', 'impact'].forEach((f) => near(momentAt(i)[f], s[f])));
  assert.deepEqual(momentAt(99), momentAt(STOPS.length - 1));
});

test('every planet time opens a city time, and the other way round', () => {
  STOPS.forEach((s) => assert.ok(CITY_STOPS.some(({ id }) => id === toCityStop(s.id))));
  CITY_STOPS.forEach((s) => assert.ok(STOPS.some(({ id }) => id === toPlanetStop(s.id))));
  assert.equal(toCityStop('pangaea'), 'pangaea');
  assert.equal(toCityStop('snowball'), 'gondwanaIce');
  assert.equal(toCityStop('india'), 'chicxulub');
  assert.equal(toPlanetStop('y1975'), 'today');
  assert.equal(toPlanetStop('nonsense'), null);
  assert.equal(toPlanetStop(null), null);
});

test('a point on screen and the point picked there are the same', () => {
  const view = { lon: -60, lat: 10, distance: 3 };
  const p = pick(view, project(view, caragua));
  near(p.lon, caragua.lon, 1e-6);
  near(p.lat, caragua.lat, 1e-6);
  near(project(view, view).x, 0);
  assert.ok(project(view, { lon: -50, lat: 10 }).x > 0);
  assert.equal(project(view, { lon: 120, lat: -10 }), null);
  assert.equal(pick(view, { x: 5, y: 0 }), null);
});

test('the whole globe fits the screen on arrival, tall or wide', () => {
  [0.46, 1, 2].forEach((aspect) => {
    const distance = homeDistance(aspect);
    assert.ok(pick({ lon: 0, lat: 0, distance }, { x: aspect, y: 0 }) === null);
    assert.ok(distance > NEAREST && settle({ lon: 0, lat: 0, distance }, aspect).distance === distance);
  });
});

test('a flight goes the short way and ends on the place', () => {
  const at = flight({ lon: 170, lat: 0, distance: 3 }, { lon: -170, lat: 20, distance: 1.04 });
  near(at(1).lon, 190);
  near(at(1).distance, 1.04);
  near(at(0).distance, 3);
  near(degreesApart(at(1), { lon: -170, lat: 20 }), 0, 1e-4);
});

test('maps around an age exist and mix to it', () => {
  [0, 0.021, 66, 250, 540, 4500].forEach((age) => {
    const { older, newer, mixed } = mapsAround(age);
    [older, newer].forEach((a) => assert.ok(existsSync(data(`elevation/${a}.webp`)), `${a} Ma`));
    near(newer + (older - newer) * (1 - mixed), Math.min(age, 540));
  });
});

test('continents sit where the maps can show them', () => {
  const continents = json('planet/continents.json');
  Object.values(strings).forEach((t) => assert.deepEqual(Object.keys(t.continents), Object.keys(continents)));
  Object.values(continents).forEach((track) => [0, 66, 250, 530].forEach((age) => assert.ok(Number.isFinite(positionAt(track, age).lon))));
  const apart = (age) => degreesApart(positionAt(continents.southAmerica, age), positionAt(continents.africa, age));
  assert.ok(apart(250) < apart(0) - 25);
});

test('both planet languages cover every stop', () => {
  assert.deepEqual(Object.keys(strings.pt), Object.keys(strings.en));
  Object.values(strings).forEach((t) => {
    assert.deepEqual(Object.keys(t.stops), STOPS.map((s) => s.id));
    STOPS.forEach((s) => assert.ok(LEVELS[s.evidence] && t.tags[s.id]));
  });
});

test('every published ice outline is credited in both languages and cited in the panel', () => {
  const cited = JSON.stringify(EVIDENCE.planet.iceAge);
  ['Dalton 2023', 'Hughes 2016', 'Gowan'].forEach((study) => {
    assert.ok(cited.includes(study), study);
    Object.values(strings).forEach((t) => assert.ok(t.credits.includes(study), study));
  });
});

test('Batchelor 2019 is cited in the panel but none of its files ships, so it is not in the image credits', () => {
  assert.ok(JSON.stringify(EVIDENCE.planet.iceAge).includes('Batchelor 2019'));
  Object.values(strings).forEach((t) => assert.ok(!t.credits.includes('Batchelor')));
});

test('the detailed image holds the place', () => {
  const { west, east, south, north } = json('planet/region.json');
  assert.ok(west < caragua.lon && caragua.lon < east && south < caragua.lat && caragua.lat < north);
  assert.ok(existsSync(data('planet/ice.webp')));
  ['world.webp', 'region.webp'].forEach((f) => assert.ok(statSync(data(`planet/${f}`)).size > 1e5));
});

test('the address carries time, language and destination and ignores unknown ones', () => {
  const sent = { time: 'pangaea', lang: 'pt', from: 'planet', place: null, continent: null, spot: 'martim' };
  const link = writeAddress('city.html', sent);
  assert.equal(link, 'city.html?time=pangaea&lang=pt&from=planet&spot=martim');
  assert.deepEqual(readAddress(link.split('?')[1]), sent);
  assert.equal(readAddress('?lang=xx').lang, 'en');
  assert.equal(readAddress('').lang, 'en', 'English by default, even in a Portuguese browser');
  assert.equal(readAddress('?lang=pt').lang, 'pt');
});

test('time approaches its goal and never passes it', () => {
  let p = 0;
  for (let i = 0; i < 400; i++) { const next = approach(p, 5, 1 / 60); assert.ok(next >= p && next <= 5); p = next; }
  assert.equal(p, 5);
});

test('planet and city carry the same name', () => {
  Object.keys(strings).forEach((lang) => {
    assert.equal(cityStrings[lang].brand, strings[lang].brand);
  });
});

test('every time with clouds says where their wind comes from', () => {
  Object.entries(EVIDENCE.planet).filter(([id]) => id !== 'magma').forEach(([id, claims]) => assert.ok(claims.some(({ source }) => source?.[0].includes('NCEP')), id));
  Object.values(strings).forEach((t) => assert.ok(t.credits.includes('NOAA PSL')));
  assert.ok(existsSync(data('planet/wind.webp')));
});
