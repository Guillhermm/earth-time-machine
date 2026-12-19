import { mix, clamp } from './scale.js';

// Each place describes its view era by era in landscape.json, youngest first. Inks are colors in the
// order of INKS; `shape` overrides these defaults, and the numbers drive the landscape shader.
// relief: ridge height, dune: smooth sand shapes, sea/lava/ice/forest/haze/cloud: 0 to 1,
// moon: radius in screen heights, sun: [x, y, radius], flora: plant silhouettes and their strength.
const BASE = { relief: 0.5, dune: 0, sea: 1, lava: 0, ice: 0, forest: 0, haze: 0.35, cloud: 0.35, stars: 0, ejecta: 0, shake: 0, moon: 0.012, sun: [0.36, 0.3, 0.042] };

// What the impact does to the scene, one entry per moment of the last day.
export const IMPACT_MOMENTS = [
  {},
  { shake: 1 },
  { ejecta: 1, skyTop: '#7a1c14', skyLow: '#ff8a3c', sunInk: '#ffd9a0', water: '#b04a2c', far: '#5a2a28', mid: '#3d2420', near: '#26191a', shore: '#a8552f' },
  { skyTop: '#16171c', skyLow: '#3d3a3c', sunInk: '#8a6a5a', water: '#2c3034', far: '#2b2c30', mid: '#1f2124', near: '#151619', shore: '#3a3532', haze: 0.85, cloud: 1, forest: 0.4 },
];

const INKS = ['skyTop', 'skyLow', 'sunInk', 'far', 'mid', 'near', 'water', 'shore'];

export const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const blendFlora = (a, b, t) =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, mix(a[k] ?? 0, b[k] ?? 0, t)]));

export const blend = (a, b, t) =>
  Object.fromEntries(
    Object.keys(a).map((key) => {
      if (key === 'flora') return [key, blendFlora(a.flora, b.flora ?? a.flora, t)];
      const to = b[key] ?? a[key];
      return [key, Array.isArray(a[key]) ? a[key].map((v, i) => mix(v, to[i], t)) : mix(a[key], to, t)];
    }),
  );

const resolve = (entry) =>
  Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, INKS.includes(k) ? toRgb(v) : v]));

const MOMENTS = IMPACT_MOMENTS.map(resolve);

const toScene = ({ age, inks, shape, flora }) => {
  const colors = inks.split(' ').map(toRgb);
  return { ...BASE, age, ...Object.fromEntries(INKS.map((name, i) => [name, colors[i]])), ...shape, flora };
};

export const createLandscape = (eras) => {
  const scenes = eras.map(toScene);
  return (age) => {
    const i = clamp(scenes.findIndex((e) => e.age >= age), 1, scenes.length - 1);
    const [a, b] = [scenes[i - 1], scenes[i]];
    const log = (x) => Math.log(x + 0.0002);
    return blend(a, b, clamp((log(age) - log(a.age)) / (log(b.age) - log(a.age))));
  };
};

export const withMoment = (scene, index) => ({ ...scene, ...MOMENTS[index] });
