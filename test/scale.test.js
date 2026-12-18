import test from 'node:test';
import assert from 'node:assert/strict';
import { leverToAge, nearestNotch, notchPosition, trueScale, ageBetween, secondsInOneDay } from '../src/scale.js';
import { positionAt } from '../src/track.js';
import { describeAge, describePosition, describeSpeed } from '../src/format.js';
import { strings, initialLanguage } from '../src/strings.js';

const notches = [66, 250, 4500];

test('the lever reaches each destination at its notch and never reverses', () => {
  notches.forEach((age) => assert.ok(Math.abs(leverToAge(notchPosition(age, notches), notches) - age) < 1e-6));
  const ages = Array.from({ length: 101 }, (_, i) => leverToAge(i / 100, notches));
  ages.slice(1).forEach((age, i) => assert.ok(age > ages[i]));
});

test('letting go picks the closest notch, or the present', () => {
  assert.equal(nearestNotch(0.1, notches), null);
  assert.equal(nearestNotch(0.3, notches), 66);
  assert.equal(nearestNotch(1, notches), 4500);
});

test('true scale puts the dinosaurs near the surface', () => {
  assert.ok(trueScale(66) < 0.015);
  assert.ok(trueScale(4500) > 0.98);
});

test('travel starts and ends exactly at both ages', () => {
  assert.ok(Math.abs(ageBetween(66, 0.021, 0) - 66) < 1e-6);
  assert.equal(ageBetween(66, 0, 1), 0);
});

test('a day-long trip from the magma ocean leaves 115 ms for 6,000 years', () => {
  assert.ok(Math.abs(secondsInOneDay(0.006, 4500) - 0.1152) < 1e-9);
});

test('positions interpolate across the date line and stop at the end of the model', () => {
  const track = [[0, 179, 0], [5, -179, 0]];
  assert.ok(Math.abs(Math.abs(positionAt(track, 2.5).lon) - 180) < 1e-6);
  assert.equal(positionAt(track, 6), null);
});

test('ages read naturally at every scale', () => {
  const read = (age, lang) => Object.values(describeAge(age, strings[lang], lang, 2026)).join(' ');
  assert.equal(read(4500, 'pt'), '4,5 bilhões de anos atrás');
  assert.equal(read(66, 'en'), '66 million years ago');
  assert.equal(read(0.021, 'en'), '21,000 years ago');
  assert.equal(read(0, 'pt'), '2026 hoje');
  assert.equal(describeSpeed(12, strings.pt, 'pt'), '12 milhões de anos por segundo');
  assert.equal(describePosition({ lon: -32.4, lat: -27.3 }), '27°S 32°W');
});

test('language follows the stored choice, then the browser, then English', () => {
  assert.equal(initialLanguage('pt', ['en-US']), 'pt');
  assert.equal(initialLanguage(null, ['ja-JP', 'pt-BR']), 'pt');
  assert.equal(initialLanguage(null, ['ja-JP']), 'en');
});
