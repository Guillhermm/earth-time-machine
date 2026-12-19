import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createLandscape, withMoment, IMPACT_MOMENTS } from '../src/eras.js';
import { PLACES, choosePlace } from '../src/places.js';
import { strings } from '../src/strings.js';

const root = new URL('../data/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root)));
const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
  return typeof value;
};
const LEVELS = Object.keys(strings.en.evidence);

readdirSync(new URL('places/', root)).forEach((id) => {
  const place = read(`places/${id}/place.json`);

  test(`${id}: stops run from oldest to youngest and cover the destinations`, () => {
    place.stops.slice(1).forEach((stop, i) => assert.ok(stop.age < place.stops[i].age));
    place.destinations.forEach((d) => assert.ok(place.stops.some((s) => s.id === d)));
    place.stops.forEach((s) => assert.ok(LEVELS.includes(s.evidence)));
  });

  Object.keys(strings).forEach((lang) => {
    test(`${id}: ${lang} covers every stop with the same structure as English`, () => {
      const copy = read(`places/${id}/${lang}.json`);
      assert.deepEqual(Object.keys(copy), place.stops.map((s) => s.id));
      assert.deepEqual(shape(copy), shape(read(`places/${id}/en.json`)));
      place.destinations.forEach((d) => copy[d].facts.forEach(([, , level]) => assert.ok(LEVELS.includes(level))));
      assert.equal(copy.chicxulub.moments.length, IMPACT_MOMENTS.length);
    });
  });

  test(`${id}: the landscape is ordered, covers every stop and blends without gaps`, () => {
    const eras = read(`places/${id}/landscape.json`);
    assert.equal(eras[0].age, 0);
    assert.ok(eras.at(-1).age >= place.stops[0].age);
    eras.slice(1).forEach((e, i) => assert.ok(e.age > eras[i].age));
    eras.forEach(({ inks }) => assert.match(inks, /^#[0-9a-f]{6}( #[0-9a-f]{6}){7}$/));
    const sceneAt = createLandscape(eras);
    [0, 0.001, 40, 251, ...place.stops.map((s) => s.age)].forEach((age) => {
      const { flora, age: _, ...values } = withMoment(sceneAt(age), 2);
      [...Object.values(values).flat(), ...Object.values(flora)].forEach((v) => assert.ok(Number.isFinite(v)));
    });
  });

  test(`${id}: temperatures on the cards match the climate model`, () => {
    const at = (age) => read(`places/${id}/climate.json`).find((row) => row[0] === age);
    const copy = read(`places/${id}/en.json`);
    assert.equal(copy.pangaea.facts[0][1], `${Math.round(at(250)[2])} °C`);
    assert.equal(copy.chicxulub.facts[0][1], `${Math.round(at(70)[2])} °C`);
    assert.equal(copy.chicxulub.facts[3][1], `${Math.round(at(65)[2])} °C`);
  });

  test(`${id}: the track starts at the place itself and has a map for each age`, () => {
    const track = read(`places/${id}/track.json`);
    assert.deepEqual(track[0], [0, place.lon, place.lat]);
    track.forEach(([age]) => assert.ok(existsSync(new URL(`elevation/${age}.webp`, root))));
  });
});

test('every interface language has the same strings', () => {
  Object.values(strings).forEach((s) => assert.deepEqual(shape(s), shape(strings.en)));
});

test('the list of places matches the folders, and an unknown place falls back to the first', () => {
  const folders = readdirSync(new URL('places/', root)).sort();
  assert.deepEqual(PLACES.map(({ id }) => id).sort(), folders);
  PLACES.forEach(({ id, name }) => assert.equal(read(`places/${id}/place.json`).name, name));
  assert.equal(choosePlace('?place=campinas'), 'campinas');
  assert.equal(choosePlace(''), PLACES[0].id);
  assert.equal(choosePlace('?place=../secret'), PLACES[0].id);
});
