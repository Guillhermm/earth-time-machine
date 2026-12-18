import { mix, clamp } from './scale.js';

// The same view, era by era. Colors are screen-print inks; the numbers drive the landscape shader.
// relief: ridge height, dune: smooth sand shapes, sea/lava/ice/forest/haze/cloud: 0 to 1,
// moon: radius in screen heights, sun: [x, y, radius], flora: plant silhouettes and their strength.
const BASE = { relief: 0.5, dune: 0, sea: 1, lava: 0, ice: 0, forest: 0, haze: 0.35, cloud: 0.35, stars: 0, ejecta: 0, shake: 0, moon: 0.012, sun: [0.36, 0.3, 0.042] };

const era = (age, inks, shape = {}, flora = {}) => {
  const [skyTop, skyLow, sunInk, far, mid, near, water, shore] = inks.split(' ');
  return { ...BASE, age, skyTop, skyLow, sunInk, far, mid, near, water, shore, ...shape, flora };
};

export const ERAS = [
  era(0, '#2f7f9b #f3d9a4 #fff3cf #3f7f86 #2a6a5c #1d4f3f #3f9aa0 #e7c48f', { relief: 0.95, forest: 1 }, { palm: 1 }),
  era(0.0005, '#2c7a90 #f6cf93 #fff0c4 #3b7a7d #27664f #19493a #3b9195 #e3bd86', { relief: 0.95, forest: 1 }, { palm: 1, canoe: 1 }),
  era(0.0055, '#3a86a0 #f2dcae #fff5d8 #47878a #2f6f5c #205443 #4aa3a8 #d9b67f', { relief: 0.95, forest: 0.9, sea: 1.35 }, { palm: 0.5 }),
  era(0.021, '#5f7f95 #e9d5b5 #fff2da #6d838a #66745b #8a8456 #6f95a3 #c9ae7c', { relief: 0.9, forest: 0.25, sea: 0, haze: 0.5 }, { shrub: 1 }),
  era(30, '#3f8794 #f0cf9a #ffefc8 #4c827c #2f6a50 #1f4d3b #3f9196 #d9b581', { relief: 0.85, forest: 0.9 }, { palm: 0.7, conifer: 0.3 }),
  era(62, '#5f7780 #d8b48c #ffe2b4 #65746f #4f6750 #3a5140 #5a8488 #b99a72', { relief: 0.9, forest: 0.5, haze: 0.6 }, { fern: 1 }),
  era(66, '#2d6f86 #f7c795 #ffe9ba #52737a #39654f #234a38 #3c8790 #d8a96f', { relief: 0.9, forest: 0.85 }, { conifer: 1, titanosaur: 1 }),
  era(85, '#5b4a63 #f29a66 #ffd79a #66495a #4a3d45 #2f3437 #7b6a78 #6b4a3f', { relief: 1.1, forest: 0.3, haze: 0.55, cloud: 0.7 }, { conifer: 0.8 }),
  era(133, '#3a2b3f #e5673c #ffc27a #4a2f3b #33252d #241c22 #8a3d2c #2c2024', { relief: 0.55, lava: 0.55, haze: 0.6, cloud: 0.8, sea: 0.7 }),
  era(180, '#b06a44 #f6cf97 #fff0c6 #c07a4c #a85f3a #8c4a30 #b98a62 #d9985c', { relief: 0.3, dune: 1, sea: 0, cloud: 0.1 }, { shrub: 0.3 }),
  era(250, '#c4633c #f8cd8e #fff0c0 #bf6f4a #a5502f #7f3a27 #b98a62 #d98a4e', { relief: 0.62, dune: 1, sea: 0, haze: 0.5, cloud: 0.12, sun: [0.3, 0.33, 0.06] }, { shrub: 0.6, tetrapod: 1 }),
  era(255, '#7a8f86 #f0d3a0 #fff0cc #7f8a78 #66754f #4f5d3c #7d9a94 #b59a68', { relief: 0.5, forest: 0.45, sea: 0 }, { conifer: 0.6, shrub: 0.5 }),
  era(300, '#6d93ac #e6e4d8 #fffaf0 #a9bfcc #c6d4da #dbe3e4 #7fa3b3 #b9c3c4', { relief: 0.7, ice: 0.85, haze: 0.5, cloud: 0.5 }),
  era(420, '#4d8791 #efd5a6 #fff0cf #7d7f74 #6f6a52 #5c5f41 #4f949b #bfa173', { relief: 0.5, forest: 0.08, sea: 0.8 }),
  era(560, '#4b6f86 #f0c79d #ffeccb #7c7078 #5f5358 #4a4145 #54808e #9a7c68', { relief: 1.2, haze: 0.45, cloud: 0.5 }, { mound: 0.5 }),
  era(700, '#7fa6bd #e9eef0 #ffffff #b7cbd6 #d3e0e6 #e9f0f2 #b5d0da #eef3f3', { relief: 0.6, ice: 1, haze: 0.5, cloud: 0.25, moon: 0.014 }),
  era(1200, '#5f8f8c #eed09c #ffeec6 #8a7166 #775748 #5e4339 #5b8f88 #a37a5a', { relief: 0.5, moon: 0.015 }, { mound: 1 }),
  era(2400, '#6f93a0 #f1c48a #ffe8ba #8f6656 #7a4a3a #5d372f #7f7f5c #a3603f', { relief: 0.55, moon: 0.017 }, { mound: 1 }),
  era(3480, '#b5733f #f0bd78 #ffe3a8 #7d5746 #5f4238 #46322d #5f7c58 #7a5540', { relief: 0.5, haze: 0.6, moon: 0.022 }, { mound: 1 }),
  era(4300, '#6b4a45 #d98a55 #ffd08a #5a4040 #453236 #33272c #4a5a55 #3c2d2e', { relief: 0.45, lava: 0.08, haze: 0.75, cloud: 0.95, moon: 0.06 }),
  era(4500, '#1a0d16 #b5321c #ffb36b #35161c #230f16 #170a10 #d24a1c #1a0c10', { relief: 0.4, lava: 1, haze: 0.5, cloud: 0.3, stars: 1, moon: 0.17, sun: [0.62, 0.02, 0.04] }),
];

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

const RESOLVED = ERAS.map(resolve);
const MOMENTS = IMPACT_MOMENTS.map(resolve);

export const sceneAt = (age) => {
  const i = clamp(RESOLVED.findIndex((e) => e.age >= age), 1, RESOLVED.length - 1);
  const [a, b] = [RESOLVED[i - 1], RESOLVED[i]];
  const log = (x) => Math.log(x + 0.0002);
  return blend(a, b, clamp((log(age) - log(a.age)) / (log(b.age) - log(a.age))));
};

export const withMoment = (scene, index) => ({ ...scene, ...MOMENTS[index] });
