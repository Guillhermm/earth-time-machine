import { DETAIL_ROLE, coat, front, luck, meter, shade, tinted, tufts } from './detail.js';
import { drift, mix, ramp } from './lane.js';
import { ROADSIDE } from './roadside.js';
import { plain, quad, tri } from './shapes.js';

const PIER = 0.38;
const DOOR = 1.65;
const HEAD = 2.72;
const SILL = 0.2;
const ALUMINUM = [0.47, 0.48, 0.5];
const FRAME = [0.84, 0.85, 0.83];
const RUST = [0.4, 0.24, 0.13];
const GRIME = [0.33, 0.3, 0.26];

// Gives a quad's corners the normals of the surface it stands for, so that it is lit as that and not as two flat pieces.
export const rounded = (made, normals) => {
  [0, 1, 2, 0, 2, 3].forEach((corner, v) => {
    const at = v * 10 + 3;
    const way = Math.sign(made[at] * normals[corner][0] + made[at + 1] * normals[corner][1] + made[at + 2] * normals[corner][2]) || 1;
    for (let k = 0; k < 3; k++) made[at + k] = way * normals[corner][k];
  });
  return made;
};
export const unit = (v) => {
  const long = Math.hypot(...v) || 1;
  return v.map((k) => k / long);
};

// A roller shutter is a curtain of curved slats: each one throws its lower lip forward and leaves a shadowed groove under
// the next. The foot takes splashes and rust, and what has struck it stays as a shallow dent.
const curtain = (F, s0, s1, out, low, high, seed, light) => {
  const pitch = light ? 0.34 : 0.085;
  const rows = Math.round((high - low) / pitch);
  const parts = light ? 1 : Math.max(2, Math.round((s1 - s0) / 0.22));
  const dent = (s, y) => (light ? 0 : 0.022 * ramp(0.72, 1, drift(s * 1.9 + seed, y * 2.3)));
  const own = 0.9 + 0.2 * luck(seed, 506);
  const tone = (s, y, k) => {
    const foot = ramp(0.06 + 0.22 * drift(s * 1.7, seed) ** 2 + 0.06 * drift(s * 7, y * 5), 0, y - low);
    const streak = ramp(0.65, 0.9, drift(s * 8, seed + 3)) * ramp(0.35, 0.9, drift(s * 2, y * 0.8));
    const chalk = ramp(0.35, 0.85, drift(s * 0.8 + seed, y * 0.7));
    const base = mix(shade(ALUMINUM, own * (0.96 + 0.07 * drift(s * 0.7 + seed, y * 0.9))), [0.56, 0.57, 0.57], 0.25 * chalk);
    const dirty = mix(base, GRIME, Math.min(0.55, 0.5 * foot + 0.22 * streak));
    return shade(mix(dirty, RUST, 0.3 * foot * ramp(0.65, 0.85, drift(s * 6, y * 9 + seed))), k);
  };
  return Array.from({ length: rows }, (_, i) => {
    const y = low + (i * (high - low)) / rows;
    const h = (high - low) / rows;
    return Array.from({ length: parts }, (__, j) => {
      const [p, q] = [s0 + (j * (s1 - s0)) / parts, s0 + ((j + 1) * (s1 - s0)) / parts];
      const band = (y0, y1, o0, o1, k) => tinted(
        [F.at(p, out + o0 - dent(p, y0), y0), F.at(q, out + o0 - dent(q, y0), y0), F.at(q, out + o1 - dent(q, y1), y1), F.at(p, out + o1 - dent(p, y1), y1)],
        [tone(p, y0, k), tone(q, y0, k), tone(q, y1, k), tone(p, y1, k)], 'concrete');
      if (light) return band(y, y + h, 0.018, 0, 1);
      // A rounded rib: up out of the shallow joint, over the crown and back.
      return [...band(y, y + 0.14 * h, 0.002, 0.007, 0.74), ...band(y + 0.14 * h, y + 0.38 * h, 0.007, 0.018, 0.93),
        ...band(y + 0.38 * h, y + 0.7 * h, 0.018, 0.018, 1.02), ...band(y + 0.7 * h, y + h, 0.018, 0.002, 0.98)];
    }).flat();
  }).flat();
};

// The curtain with what carries it: channels at both sides, the weighted bottom bar, its lock and its two lifting handles.
const roll = (F, s0, s1, out, low, high, seed, light) => {
  const steel = coat(shade(ALUMINUM, 0.74), 'concrete');
  const dark = coat([0.12, 0.12, 0.13], 'concrete');
  const slats = curtain(F, s0 + 0.05, s1 - 0.05, out, low + 0.09, high, seed, light);
  if (light) return slats;
  const mid = (s0 + s1) / 2;
  return [
    ...slats,
    ...[s0, s1 - 0.07].flatMap((s) => F.block(s, s + 0.07, out - 0.02, out + 0.055, low, high, steel)),
    ...F.block(s0 + 0.05, s1 - 0.05, out - 0.01, out + 0.045, low, low + 0.09, steel),
    ...F.block(mid - 0.07, mid + 0.07, out + 0.04, out + 0.07, low + 0.025, low + 0.075, dark),
    ...[0.26, 0.74].flatMap((t) => {
      const s = s0 + (s1 - s0) * t;
      return F.bar([[s - 0.09, out + 0.045, low + 0.1, 0.012], [s - 0.06, out + 0.1, low + 0.12, 0.012], [s + 0.06, out + 0.1, low + 0.12, 0.012], [s + 0.09, out + 0.045, low + 0.1, 0.012]], 6, dark);
    }),
  ];
};

// A small lifting door in a painted frame, with a louvered light over it.
const door = (F, s0, s1, out, seed, light) => {
  const paint = coat(shade(FRAME, 0.94 + 0.1 * luck(seed, 501)), 'paint');
  const transom = 2.08;
  const jambs = [s0, s1 - 0.09].flatMap((s) => F.block(s, s + 0.09, out - 0.01, out + 0.075, SILL - 0.08, HEAD, paint));
  const rails = [HEAD - 0.08, transom].flatMap((y) => F.block(s0 + 0.09, s1 - 0.09, out - 0.01, out + 0.07, y, y + 0.08, paint));
  const leaves = [...roll(F, s0 + 0.09, s1 - 0.09, out, SILL, transom, seed, light),
    ...curtain(F, s0 + 0.14, s1 - 0.14, out + 0.012, transom + 0.12, HEAD - 0.12, seed + 7, light)];
  if (light) return [...jambs, ...rails, ...leaves];
  const inner = [s0 + 0.09, s1 - 0.14].flatMap((s) => F.block(s, s + 0.05, out, out + 0.055, transom + 0.08, HEAD - 0.08, paint));
  // A brass knob on its plate, with the cylinder of the lock under it.
  const brass = coat([0.55, 0.43, 0.2], 'concrete');
  const knob = [
    ...F.block(s1 - 0.265, s1 - 0.175, out + 0.02, out + 0.045, 0.93, 1.13, coat([0.3, 0.31, 0.32], 'concrete')),
    ...F.bar([[s1 - 0.22, out + 0.045, 1.07, 0.012], [s1 - 0.22, out + 0.08, 1.07, 0.012], [s1 - 0.22, out + 0.1, 1.07, 0.027], [s1 - 0.22, out + 0.112, 1.07, 0.016]], 10, brass),
    ...F.bar([[s1 - 0.22, out + 0.045, 0.98, 0.018], [s1 - 0.22, out + 0.055, 0.98, 0.017]], 10, brass),
    ...F.block(s1 - 0.224, s1 - 0.216, out + 0.055, out + 0.058, 0.966, 0.994, coat([0.05, 0.05, 0.05], 'concrete')),
  ];
  return [...jambs, ...rails, ...leaves, ...inner, ...knob];
};

// A masonry pier between two bays, its corners eased, its paint uneven up the height and the plinth splashed by the rain.
const pier = (F, s0, s1, top, color, seed, light) => {
  const rows = light ? 1 : 16;
  const [near, far] = [0.17, 0.145];
  const tone = (s, y, k) => {
    const splash = ramp(0.2 + 0.3 * drift(s * 3.1 + seed, y * 2), 0, y);
    const own = 0.9 + 0.14 * drift(s * 2.3 + seed, y * 1.3) + 0.06 * drift(s * 7, y * 4 + seed);
    return shade(mix(color, [0.5, 0.45, 0.37], 0.45 * splash), k * own);
  };
  const strip = (p, o0, q, o1, k) => Array.from({ length: rows }, (_, i) => {
    const [y0, y1] = [i, i + 1].map((j) => -0.1 + ((top + 0.1) * j) / rows);
    return tinted([F.at(p, o0, y0), F.at(q, o1, y0), F.at(q, o1, y1), F.at(p, o0, y1)], [tone(p, y0, k), tone(q, y0, k), tone(q, y1, k), tone(p, y1, k)], 'plaster');
  }).flat();
  const mid = (s0 + s1) / 2;
  return [
    ...strip(s0 + 0.025, near, mid, near, 1), ...strip(mid, near, s1 - 0.025, near, 1),
    ...strip(s0, far, s0 + 0.025, near, 1.14), ...strip(s1 - 0.025, near, s1, far, 0.88),
    ...[s0, s1].flatMap((s) => strip(s, -0.02, s, far, 0.9)),
  ];
};

// Corrugated sheets laid from the wall out over the bays, each a little out of line, with the rafters and the soffit seen
// from under them and a gutter along the drip.
const eave = (F, long, seed, light) => {
  const [back, drip, reach] = [3.4, 3.02, 0.92];
  const white = [0.88, 0.88, 0.85];
  const step = light ? 2.4 : 0.06;
  const n = Math.round(long / step);
  const sheet = (s) => Math.floor(s / 1.05);
  const lip = (s) => 0.018 * (luck(seed + sheet(s), 511) - 0.5);
  const ridge = (i) => (light ? 0 : [0, 0.018, 0.022, 0.018, 0, 0][i % 6]);
  const roof = Array.from({ length: n }, (_, i) => {
    const [p, q] = [(i * long) / n, ((i + 1) * long) / n];
    const tone = shade(white, 0.9 + 0.1 * luck(seed + sheet(p), 512) - 0.14 * Math.max(0, drift(p * 3, seed) - 0.65));
    const out = reach + lip(p) * 2;
    return [
      ...quad(F.at(p, 0, back + ridge(i)), F.at(q, 0, back + ridge(i + 1)), F.at(q, out, drip + ridge(i + 1) + lip(p)), F.at(p, out, drip + ridge(i) + lip(p)), coat(tone, 'concrete')),
      ...(light ? [] : quad(F.at(p, out, drip + ridge(i) + lip(p) - 0.012), F.at(q, out, drip + ridge(i + 1) + lip(p) - 0.012), F.at(q, 0, back - 0.012 + ridge(i + 1)), F.at(p, 0, back - 0.012 + ridge(i)), coat(shade(tone, 0.72), 'concrete'))),
    ];
  }).flat();
  if (light) return roof;
  const wood = coat([0.24, 0.17, 0.13], 'timber');
  const rafters = Array.from({ length: Math.floor(long / 1.05) }, (_, i) => F.bar([[0.5 + i * 1.05, 0, back - 0.08, 0.035], [0.5 + i * 1.05, reach - 0.08, drip - 0.045, 0.028]], 4, wood)).flat();
  const gutter = Array.from({ length: Math.ceil(long / 3) }, (_, i) => {
    const [p, q] = [i * 3, Math.min(long, (i + 1) * 3)];
    const sag = 0.012 * (luck(seed + i, 513) - 0.5);
    return F.bar([[p, reach + 0.015, drip - 0.035 + sag, 0.038], [q, reach + 0.015, drip - 0.045 + sag, 0.038]], 8, coat([0.72, 0.73, 0.72], 'paint'));
  }).flat();
  // A board closes each end, cut to the fall of the sheets.
  const ends = [0, long].flatMap((s) => [...quad(F.at(s, 0, back - 0.16), F.at(s, reach, drip - 0.08), F.at(s, reach, drip + 0.02), F.at(s, 0, back + 0.02), coat([0.24, 0.17, 0.13], 'timber'))]);
  // The wall goes on up to the sheets, so that no sky shows under their back edge.
  const closing = F.block(0, long, -0.02, 0.012, 3.04, back - 0.004, coat([0.3, 0.2, 0.18], 'plaster'));
  return [...roof, ...rafters, ...gutter, ...ends, ...closing];
};

// The front of a row of garages and shops: path runs along the wall with the street on its left. bays names them from the
// first corner on, "roll" or "door"; doors are of one width and the rolls share what is left.
const garages = ({ path: [a, b], color = [0.3, 0.2, 0.18], bays = ['roll'], seed = 1, light = false }) => {
  const F = front(a, b);
  const doors = bays.filter((k) => k === 'door').length;
  const wide = (F.long - PIER * (bays.length + 1) - DOOR * doors) / (bays.length - doors || 1);
  const head = coat(color, 'plaster');
  let s = 0;
  const parts = bays.flatMap((kind, i) => {
    const from = s + PIER;
    const to = from + (kind === 'door' ? DOOR : wide);
    const post = pier(F, s, from, 3.08, color, seed + i * 11, light);
    s = to;
    return [
      ...post,
      ...(kind === 'door' ? door(F, from, to, 0.04, seed + i * 17, light) : roll(F, from, to, 0.04, SILL, HEAD, seed + i * 17, light)),
      // The box the curtain winds into, and the worn sill it comes down on.
      ...F.block(from - 0.02, to + 0.02, 0, 0.125, HEAD, 3.06, head),
      ...F.block(from, to, 0, 0.24 + 0.03 * luck(seed + i, 514), -0.05, SILL + 0.004, coat([0.55, 0.53, 0.49], 'concrete')),
    ];
  });
  return [...parts, ...pier(F, s, F.long, 3.08, color, seed + 997, light), ...eave(F, F.long, seed, light)];
};

// An old rendered wall of blocks: its tone wanders over meters, the courses of the blocks show faintly through and damp
// climbs from the foot. Its role is that of plaster under an eave, so the shader draws the runs down from its top.
// from is how far along a longer wall this length begins, so that its courses and weather run on from the one before.
export const render = (F, high, out, color, seed, light, { from = 0, ends: closed = true } = {}) => {
  const course = 0.2;
  const levels = light ? [-0.1, 0.5, 1.4, high] : [-0.1, ...Array.from({ length: Math.floor(high / course) }, (_, j) => [0.014, 0.045, 0.184].map((d) => j * course + d)).flat(), high];
  const step = light ? 1.4 : 0.2;
  const first = Math.floor(from / step);
  const stops = Array.from({ length: Math.ceil((from + F.long) / step) - first }, (_, i) => (light ? [0] : [0, 0.03, 0.17]).map((d) => (first + i) * step + d - from)).flat();
  const along = [0, ...stops.filter((s) => s > 0.001 && s < F.long - 0.001), F.long];
  const joint = (s, y) => {
    const row = Math.floor(y / course + 1e-6);
    const bed = ramp(0.026, 0.008, Math.abs(y - row * course - 0.014));
    const head = ramp(0.03, 0.005, Math.abs(((s + (row % 2) * 0.2) % 0.4) - 0.2));
    return Math.max(bed, head);
  };
  const tone = ([at, y]) => {
    const s = at + from;
    const seam = light ? 0 : joint(s, y) * ramp(0.38, 0.75, drift(s * 1.1, y * 1.4 + seed));
    const wander = 0.84 + 0.2 * drift(s * 0.45 + seed, y * 0.6) + 0.12 * drift(s * 2.1, y * 2.4 + seed) + 0.1 * drift(s * 9, y * 9);
    const damp = ramp(0.35 + 0.75 * drift(s * 0.8, seed + 2) ** 2 + 0.2 * drift(s * 4, y * 3), 0, y);
    return shade(mix(shade(color, wander), [0.3, 0.3, 0.22], 0.55 * damp), 1 - 0.13 * seam);
  };
  // The runs are told of a top a little above the real one, which keeps them faint.
  // Every point faces as the wall does: the shader lays its grain by the way a face looks.
  const [ox, , oz] = F.at(0, 0, 0);
  const [fx, , fz] = F.at(0, 1, 0);
  const facing = [fx - ox, 0, fz - oz];
  const panel = (corners) => {
    const made = rounded(tinted(corners.map(([s, y]) => F.at(s, out, y)), corners.map(tone), 'plaster'), corners.map(() => facing));
    for (let i = 9; i < made.length; i += 10) made[i] = DETAIL_ROLE.eaved + (high + 0.25) / 32;
    return made;
  };
  const face = along.slice(1).flatMap((s1, i) => levels.slice(1).flatMap((y1, j) => panel([[along[i], levels[j]], [s1, levels[j]], [s1, y1], [along[i], y1]])));
  const ends = (closed ? [0, F.long] : []).flatMap((e) => quad(F.at(e, out - 0.035, -0.1), F.at(e, out + 0.006, -0.1), F.at(e, out + 0.006, high), F.at(e, out - 0.035, high), coat(shade(color, 0.85), 'plaster')));
  return [...face, ...ends];
};

// A coping cast in lengths from out0 to out1 across a wall's top at y, with the drip under its outer lip in shadow.
export const coping = (F, y, out0, out1, seed, light) => {
  const run = light ? F.long : 1.2;
  return Array.from({ length: Math.ceil(F.long / run) }, (_, i) => {
    const [s0, s1] = [i * run, Math.min(F.long, (i + 1) * run) - (light ? 0 : 0.007)];
    const sit = y + 0.008 * luck(seed + i, 523);
    const cast = coat(shade([0.6, 0.57, 0.52], 0.86 + 0.22 * luck(seed + i, 524)), 'plaster');
    return [
      ...F.block(s0, s1, out0, out1, sit, sit + 0.08, cast),
      ...(light ? [] : F.block(s0, s1, out1 - 0.03, out1 - 0.015, sit - 0.018, sit, coat([0.3, 0.28, 0.25], 'plaster'))),
      // Mortar fills the joint, set back a little: an open one showed the sky through.
      ...(light ? [] : F.block(s1, s1 + 0.007, out0 + 0.002, out1 - 0.004, sit, sit + 0.08, coat([0.36, 0.33, 0.29], 'plaster'))),
    ];
  }).flat();
};

// The back of the same row, toward the lots behind: high windows, the pipes that bring the rain down and the old render.
// path runs with the open side on its left.
const rear = ({ path: [a, b], color = [0.72, 0.62, 0.55], seed = 1, light = false }) => {
  const F = front(a, b);
  const count = Math.floor(F.long / 6.5);
  const pipe = coat([0.55, 0.56, 0.55], 'paint');
  const windows = Array.from({ length: count }, (_, i) => {
    const s = (i + 0.35 + 0.3 * luck(seed + i, 521)) * (F.long / count);
    const [x0, , z0] = F.at(s, 0, 0);
    const [x1, , z1] = F.at(s + 0.9 + 0.4 * luck(seed + i, 522), 0, 0);
    return ROADSIDE.casement({ path: [[x0, z0], [x1, z1]], out: 0.05, low: 1.65, high: 2.4, light });
  }).flat();
  const pipes = light ? [] : Array.from({ length: count + 1 }, (_, i) => {
    const s = 0.15 + (i * (F.long - 0.3)) / count;
    return [
      ...F.bar([[s, 0.1, 3.15, 0.045], [s, 0.1, 0.22, 0.045], [s, 0.2, 0.08, 0.045]], 10, pipe),
      ...[0.6, 1.7, 2.8].flatMap((y) => F.block(s - 0.07, s + 0.07, 0.03, 0.155, y, y + 0.035, coat([0.25, 0.25, 0.26], 'concrete'))),
    ];
  }).flat();
  // Its back stays behind the wall's line, where the shed under the same roof shows its inner face.
  return [...render(F, 3.16, 0.04, color, seed, light), ...coping(F, 3.15, 0.005, 0.125, seed, light), ...windows, ...pipes];
};

// One stone standing proud of a pillar, knocked out of round and lit as a round thing.
const lump = (F, s, out, y, [wide, high, deep], seed, color) => {
  const [around, over] = [9, 5];
  const center = F.at(s, out, y);
  const at = (i, j) => {
    const [turn, up] = [((i % around) / around) * Math.PI * 2, (j / over - 0.5) * Math.PI];
    const r = j === 0 || j === over ? 1 : 0.88 + 0.24 * luck(seed * 13 + (i % around) * 7 + j, 531);
    return F.at(s + wide * r * Math.cos(up) * Math.cos(turn), out + deep * r * Math.cos(up) * Math.sin(turn), y + high * Math.sin(up));
  };
  const paint = coat(color, 'boulder');
  return Array.from({ length: around }, (_, i) => Array.from({ length: over }, (__, j) => {
    const corners = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const normals = corners.map((p) => unit(p.map((v, k) => v - center[k])));
    return rounded(quad(...corners, paint), normals);
  }).flat()).flat();
};

// A pillar of pale field stone in mortar: the shader cuts the stones in its faces, and along the corners and here and there
// on a face one stands out, so that no edge is ruled.
const column = (F, s0, s1, out0, out1, top, seed, light) => {
  const color = [0.66, 0.63, 0.57];
  const face = coat(color, 'stone');
  const shaft = F.block(s0, s1, out0, out1, -0.1, top, face);
  if (light) return shaft;
  const own = (k) => shade(color, 0.68 + 0.24 * luck(seed + k, 532));
  const stones = [];
  [[s0, out0], [s0, out1], [s1, out1], [s1, out0]].forEach(([s, out], corner) => {
    for (let y = 0.05, k = corner * 100; y < top - 0.08; k++) {
      const tall = 0.11 + 0.13 * luck(seed + k, 533);
      stones.push(...lump(F, s + (s === s0 ? 0.06 : -0.06), out + (out === out0 ? 0.06 : -0.06), y + tall / 2, [0.065 + 0.03 * luck(seed + k, 534), tall * 0.62, 0.065 + 0.03 * luck(seed + k, 535)], seed + k, own(k)));
      y += tall;
    }
  });
  for (let k = 0; k < top * 2; k++) {
    const y = 0.12 + (top - 0.3) * luck(seed + k, 536);
    stones.push(...lump(F, s0 + 0.12 + (s1 - s0 - 0.24) * luck(seed + k, 537), k % 2 ? out0 + 0.028 : out1 - 0.028, y, [0.08 + 0.07 * luck(seed + k, 538), 0.05 + 0.05 * luck(seed + k, 539), 0.045], seed + 900 + k, own(k + 50)));
  }
  // Bedded unevenly along the top.
  for (let s = s0 + 0.08, k = 0; s < s1 - 0.04; k++) {
    stones.push(...lump(F, s, (out0 + out1) / 2, top, [0.09 + 0.05 * luck(seed + k, 540), 0.05 + 0.04 * luck(seed + k, 541), (out1 - out0) * 0.52], seed + 1500 + k, own(k + 80)));
    s += 0.15;
  }
  return [...shaft, ...stones];
};

// Where the shutters end: the post with its meter box, two stone pillars with a gate of old planks under reddish sheets, a
// wooden stand and a strip of grass. path runs on from the end of the row, the street on its left.
const gateway = ({ path: [a, b], seed = 3, light = false }) => {
  const F = front(a, b);
  const rise = light ? 1 : 12;
  const post = Array.from({ length: rise }, (_, i) => {
    const [y0, y1] = [i, i + 1].map((j) => -0.1 + (5.5 * j) / rise);
    const [r0, r1] = [y0, y1].map((y) => 0.13 - (0.035 * y) / 5.4);
    return F.bar([[0.18, 0.1, y0, r0], [0.18, 0.1, y1, r1]], light ? 4 : 14, coat(shade([0.6, 0.59, 0.55], 0.9 + 0.16 * luck(seed + i, 548)), 'plaster'));
  }).flat();
  // The box the lanes use, smooth: its grain in concrete reads as dots this close.
  const box = light ? F.block(0.01, 0.35, 0.2, 0.32, 1.15, 1.61, coat([0.66, 0.67, 0.66], 'plaster')) : meter(F, 0.01, 0.21, 1.15);
  for (let i = 9; i < box.length; i += 10) if (box[i] === DETAIL_ROLE.concrete) box[i] = DETAIL_ROLE.plaster;
  // The fitting the conduit enters the case by, and the straps that hold it to the post.
  const fittings = light ? [] : [
    ...F.bar([[0.18, 0.25, 1.6, 0.032], [0.18, 0.25, 1.66, 0.028]], 10, coat([0.22, 0.22, 0.23], 'plaster')),
    ...[2.2, 2.9].flatMap((y) => F.block(0.15, 0.21, 0.2, 0.275, y, y + 0.03, coat([0.25, 0.25, 0.26], 'plaster'))),
  ];
  // The near one starts against the post, so that no sliver of sky shows between them.
  const pillars = [...column(F, 0.29, 1.05, -0.2, 0.2, 4.5, seed, light), ...column(F, 3.05, 3.55, -0.2, 0.2, 3.6, seed + 9, light)];
  const planks = Array.from({ length: light ? 1 : 13 }, (_, i) => {
    const wide = 2 / (light ? 1 : 13);
    const [p, top] = [1.05 + i * wide, 1.8 + 0.12 * luck(seed + i, 541)];
    return F.block(p + 0.008, p + wide - 0.008, -0.03, 0.005 + 0.014 * luck(seed + i, 542), 0.16, top, coat(shade([0.43, 0.39, 0.32], 0.75 + 0.45 * luck(seed + i, 543)), 'timber'));
  }).flat();
  const sheets = Array.from({ length: light ? 3 : 10 }, (_, i) => {
    const pitch = light ? 0.45 : 0.135;
    const y = 1.94 + i * pitch;
    const tone = coat(shade([0.55, 0.24, 0.17], 0.82 + 0.36 * luck(seed + i, 544)), 'paint');
    return quad(F.at(1.05, 0, y), F.at(3.05, 0, y + 0.006), F.at(3.05, 0.035, y + pitch * 0.75), F.at(1.05, 0.035, y + pitch * 0.75), tone);
  }).flat();
  const rails = [1.05, 2.02, 2.98].flatMap((p) => F.block(p, p + 0.07, -0.08, -0.02, 0, 3.3, coat([0.3, 0.24, 0.18], 'timber')));
  const wood = coat([0.33, 0.23, 0.15], 'timber');
  const stand = [
    ...F.bar([[0.75, 0.85, 0, 0.05], [0.75, 0.85, 0.98, 0.042]], light ? 4 : 8, wood),
    ...F.block(0.45, 1.08, 0.68, 1.02, 0.98, 1.035, wood),
  ];
  // Grass that has crept over the walk: a ragged patch fanned from its middle, its blades spilling past the edge.
  const rim = Array.from({ length: 34 }, (_, i) => {
    const turn = (i / 34) * Math.PI * 2;
    const reach = 0.72 + 0.4 * luck(seed + i, 545) + 0.12 * Math.sin(turn * 3 + seed);
    return [2.9 + 1.55 * reach * Math.cos(turn), Math.max(0.2, 0.78 + 0.62 * reach * Math.sin(turn))];
  });
  const grass = rim.flatMap(([s, out], i) => {
    const [t, next] = rim[(i + 1) % rim.length];
    return tri(F.at(2.9, 0.78, 0.207), F.at(s, out, 0.205), F.at(t, next, 0.205), plain(shade([0.34, 0.38, 0.19], 0.85 + 0.3 * luck(seed + i, 546))));
  });
  const blades = light ? [] : rim.concat(rim.map(([s, out]) => [(s + 2.9) / 2, (out + 0.78) / 2])).flatMap(([s, out], i) => {
    const [x0, , z0] = F.at(s - 0.11, 0, 0);
    const [x1, , z1] = F.at(s + 0.11, 0, 0);
    return tufts(front([x0, z0], [x1, z1]), out - 0.12, out + 0.1, 48, seed + i, 0.2, 0.75 + 0.5 * luck(seed + i, 547));
  });
  return [...post, ...box, ...fittings, ...pillars, ...planks, ...sheets, ...rails, ...stand, ...grass, ...blades];
};

export const SEAFRONT = { garages, rear, gateway };
export const SEAFRONT_LIGHTENS = Object.keys(SEAFRONT);
