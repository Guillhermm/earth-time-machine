// The fences and garden walls along the seafront road. Every piece is made on both faces and closed at its ends, since a
// passer sees it from either side. path runs along the middle of the fence.
import { coat, front, luck, shade, tinted } from './detail.js';
import { drift, mix, ramp, steelLeaf, toneOf, washed } from './lane.js';
import { blade } from './boatyard.js';
import { coping, render } from './seafront.js';
import { quad } from './shapes.js';

const DUST = [0.47, 0.42, 0.33];
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// The two faces of a line: each is a front whose out is its own side.
const faces = (a, b) => [front(a, b), front(b, a)];

// A creeper that has come over the top in places: woody stems and leaves hanging down either face.
const creeper = (F, high, thick, seed, light) => {
  if (light) return [];
  return list(Math.floor(F.long / 0.22), (i) => {
    const s = i * 0.22 + 0.2 * luck(seed + i, 701);
    const lush = ramp(0.45, 0.8, drift(s * 0.55 + seed, seed));
    // A thin patch reads as bare sticks on the wall, so it is left out.
    if (lush <= 0.3) return [];
    const hang = 0.15 + 0.75 * lush * luck(seed + i, 702);
    const side = luck(seed + i, 703) < 0.5 ? -1 : 1;
    const stem = F.bar([[s, 0, high + 0.06, 0.012], [s + 0.06, side * (thick / 2 + 0.04), high - 0.05, 0.008], [s + 0.1 * (luck(seed + i, 704) - 0.5), side * (thick / 2 + 0.035), high - hang, 0.004]], 4, coat([0.22, 0.18, 0.12], 'timber'));
    const leaves = list(Math.round(34 + 60 * lush), (k) => {
      const t = luck(seed + i * 53 + k, 705);
      const across = (t < 0.3 ? (luck(seed + i + k, 706) - 0.5) * (thick + 0.2) : side * (thick / 2 + 0.03 + 0.1 * luck(seed + i + k, 707)));
      const y = t < 0.3 ? high + 0.04 + 0.22 * lush * luck(seed + i + k, 708) : high - hang * (t - 0.3) / 0.7;
      const green = shade([0.17, 0.32, 0.1], 0.65 + 0.85 * luck(seed + i + k, 709));
      return blade(F.at(s + 0.3 * (luck(seed + i * 7 + k, 710) - 0.5), across, y), luck(seed + i + k, 711) * Math.PI * 2, 0.07 + 0.07 * luck(seed + k, 712), -0.06 * luck(seed + i + k, 713), green);
    });
    return [...stem, ...leaves];
  });
};

// Old boards gone gray, each its own width and height, on two rails and posts over a low concrete footing.
const paling = ({ path: [a, b], high = 1.9, color = [0.52, 0.5, 0.46], seed = 1, light = false }) => {
  const F = front(a, b);
  const boards = [];
  for (let s = 0, k = 0; s < F.long - 0.03; k++) {
    const wide = Math.min(F.long - s, light ? 1.5 : 0.11 + 0.07 * luck(seed + k, 721));
    boards.push([s, s + wide - (light ? 0 : 0.008 + 0.012 * luck(seed + k, 722)), k]);
    s += wide;
  }
  const board = ([s0, s1, k]) => {
    const top = high + (light ? 0 : 0.09 * (luck(seed + k, 723) - 0.5));
    const slant = light ? 0 : 0.03 * (luck(seed + k, 724) - 0.5);
    const own = 0.78 + 0.4 * luck(seed + k, 725);
    const brown = 0.5 * Math.max(0, luck(seed + k, 726) - 0.55);
    const tone = (y) => {
      const base = mix(shade(color, own), [0.36, 0.28, 0.2], brown);
      return mix(mix(base, [0.68, 0.67, 0.63], 0.35 * ramp(high * 0.55, high, y)), [0.25, 0.22, 0.17], 0.7 * ramp(0.45, 0.08, y));
    };
    const levels = light ? [0.1, top] : [0.1, 0.35, high * 0.6, top];
    const face = (out, flip) => levels.slice(1).flatMap((y1, j) => {
      const y0 = levels[j];
      const up = (y, s) => (y === top ? y + (s === s1 ? slant : -slant) : y);
      const at = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]];
      return tinted((flip ? [...at].reverse() : at).map(([s, y]) => F.at(s, out, up(y, s))), (flip ? [...at].reverse() : at).map(([, y]) => tone(y)), 'timber');
    });
    const dark = coat(shade(color, 0.6 * own), 'timber');
    return [...face(0.026, false), ...face(0, true),
      ...[s0, s1].flatMap((s) => quad(F.at(s, 0, 0.1), F.at(s, 0.026, 0.1), F.at(s, 0.026, top), F.at(s, 0, top), dark)),
      ...quad(F.at(s0, 0, top - slant), F.at(s1, 0, top + slant), F.at(s1, 0.026, top + slant), F.at(s0, 0.026, top - slant), coat(shade(color, 1.05 * own), 'timber'))];
  };
  const wood = coat(shade(color, 0.62), 'timber');
  const rails = [0.45, high - 0.35].flatMap((y) => F.block(0, F.long, -0.045, -0.004, y, y + 0.08, wood));
  const posts = list(Math.max(2, Math.round(F.long / 2.2) + 1), (i) => {
    const n = Math.max(2, Math.round(F.long / 2.2) + 1);
    const s = 0.05 + (i * (F.long - 0.1)) / (n - 1);
    return F.bar([[s, -0.09, -0.05, 0.052], [s, -0.09, high - 0.12, 0.044]], light ? 4 : 8, wood);
  });
  const footing = F.block(0, F.long, -0.08, 0.06, -0.1, 0.09, coat([0.46, 0.44, 0.4], 'plaster'));
  return [...boards.flatMap(board), ...rails, ...posts, ...footing, ...creeper(F, high, 0.1, seed + 5, light)];
};

// A masonry wall painted on both faces: the sun has faded it unevenly, the foot is darker where it is splashed, and a cast
// coping caps it. pale is a stretch painted another color, [from, to, color]; piers stiffens it every few meters.
const gardenwall = ({ path: [a, b], high = 2.1, color, pale, piers = false, seed = 1, light = false }) => {
  const [F, back] = faces(a, b);
  const thick = 0.17;
  const side = (G, n, turned) => {
    const own = toneOf(color, { high: () => high, seed: seed + n, foot: 0.8, top: 0.5 });
    const tone = (along, y) => {
      const s = turned ? F.long - along : along;
      const base = pale && s >= pale[0] && s <= pale[1] ? pale[2] : own(along, y);
      const faded = mix(base, [0.86, 0.8, 0.74], 0.22 * ramp(0.35, 0.85, drift(s * 0.8 + seed + n, y * 1.1)));
      const edge = 0.26 + 0.14 * drift(s * 2.3, seed + n);
      const footed = mix(faded, shade(color, 0.55), 0.75 * ramp(edge + 0.07, edge - 0.07, y));
      return mix(footed, DUST, 0.6 * ramp(0.16, 0, y));
    };
    // Laid along G from one distance to another, so that a change of paint is a clean edge and a pier is its own face.
    const length = (from, to, out) => {
      const [[x0, , z0], [x1, , z1]] = [G.at(from, 0, 0), G.at(to, 0, 0)];
      return washed(front([x0, z0], [x1, z1]), out, () => high, (along, y) => tone(from + along, y), { step: light ? 2.5 : 0.22, rise: light ? 1.2 : 0.14, low: -0.1, kind: 'plaster' });
    };
    const cuts = [0, ...(pale ? pale.slice(0, 2).map((s) => (turned ? F.long - s : s)) : []).sort((p, q) => p - q), F.long].filter((s, i, all) => s >= 0 && s <= F.long && (!i || s - all[i - 1] > 0.05));
    const face = cuts.slice(1).flatMap((to, i) => length(cuts[i], to, thick / 2));
    if (light || !piers) return face;
    const bays = Math.max(1, Math.round(F.long / 2.6));
    return [...face, ...list(bays + 1, (i) => {
      const s = Math.min(F.long - 0.25, Math.max(0, (i * F.long) / bays - 0.12));
      return [
        ...length(s, s + 0.25, thick / 2 + 0.03),
        ...[s, s + 0.25].flatMap((edge) => quad(G.at(edge, thick / 2, -0.1), G.at(edge, thick / 2 + 0.03, -0.1), G.at(edge, thick / 2 + 0.03, high - 0.01), G.at(edge, thick / 2, high - 0.01), coat(shade(color, 0.86), 'plaster'))),
      ];
    })];
  };
  const ends = [0, F.long].flatMap((s) => quad(F.at(s, -thick / 2, -0.1), F.at(s, thick / 2, -0.1), F.at(s, thick / 2, high), F.at(s, -thick / 2, high), coat(shade(color, 0.85), 'plaster')));
  return [...side(F, 0, false), ...side(back, 1, true), ...ends, ...coping(F, high - 0.01, -thick / 2 - 0.035, thick / 2 + 0.035, seed, light)];
};

// A wall of old rendered block, gray with weather, under the same coping, the creeper over it.
const blockwall = ({ path: [a, b], high = 2.1, color = [0.6, 0.58, 0.54], seed = 1, light = false }) => {
  const [F, back] = faces(a, b);
  const thick = 0.17;
  const ends = [0, F.long].flatMap((s) => quad(F.at(s, -thick / 2, -0.1), F.at(s, thick / 2, -0.1), F.at(s, thick / 2, high), F.at(s, -thick / 2, high), coat(shade(color, 0.85), 'plaster')));
  return [...render(F, high, thick / 2, color, seed, light), ...render(back, high, thick / 2, color, seed + 11, light), ...ends,
    ...coping(F, high - 0.01, -thick / 2 - 0.035, thick / 2 + 0.035, seed, light), ...creeper(F, high + 0.07, thick, seed + 3, light)];
};

// A gate of ribbed steel between two walls, in its frame, seen from both sides.
const ribgate = ({ path: [a, b], high = 2.1, color = [0.55, 0.57, 0.58], seed = 1, light = false }) => {
  const [F, back] = faces(a, b);
  const frame = coat(shade(color, 0.6), 'plaster');
  return [
    ...[F, back].flatMap((G, n) => steelLeaf(G, 0.07, G.long - 0.07, 0.005, 0.06, high - 0.05, color, seed + n, light, 0.5)),
    ...[0, F.long - 0.07].flatMap((s) => F.block(s, s + 0.07, -0.05, 0.05, -0.05, high, frame)),
    ...F.block(0.07, F.long - 0.07, -0.04, 0.04, high - 0.06, high, frame),
  ];
};

export const FENCES = { paling, gardenwall, blockwall, ribgate };
export const FENCES_LIGHTENS = Object.keys(FENCES);
