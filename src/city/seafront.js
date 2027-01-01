import { DETAIL_ROLE, coat, front, luck, shade } from './detail.js';
import { drift } from './lane.js';
import { ROADSIDE } from './roadside.js';
import { quad, tri } from './shapes.js';

const PIER = 0.38;
const DOOR = 1.65;
const HEAD = 2.72;
const SILL = 0.2;
const ALUMINUM = [0.5, 0.52, 0.54];
const FRAME = [0.84, 0.85, 0.83];
const RUST = [0.4, 0.24, 0.13];
const GRIME = [0.33, 0.3, 0.26];

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const ramp = (from, to, v) => Math.max(0, Math.min(1, (v - from) / (to - from)));

// A quad whose corners each take their own color, so that wear runs across it instead of filling it.
const tinted = (corners, colors, kind) => [[0, 1, 2], [0, 2, 3]].flatMap((three) => {
  const made = tri(...three.map((i) => corners[i]), [...colors[three[0]], DETAIL_ROLE[kind]]);
  three.forEach((corner, k) => colors[corner].forEach((v, c) => { made[k * 10 + 6 + c] = v; }));
  return made;
});

// A roller shutter is a curtain of curved slats: each one throws its lower lip forward and leaves a shadowed groove under
// the next. The foot takes splashes and rust, and what has struck it stays as a shallow dent.
const curtain = (F, s0, s1, out, low, high, seed, light) => {
  const pitch = light ? 0.34 : 0.085;
  const rows = Math.round((high - low) / pitch);
  const parts = light ? 1 : Math.max(2, Math.round((s1 - s0) / 0.22));
  const dent = (s, y) => (light ? 0 : 0.022 * ramp(0.72, 1, drift(s * 1.9 + seed, y * 2.3)));
  const own = 0.9 + 0.2 * luck(seed, 506);
  const tone = (s, y, k) => {
    const foot = ramp(0.12 + 0.6 * drift(s * 1.7, seed) ** 2 + 0.12 * drift(s * 7, y * 5), 0, y - low);
    const streak = ramp(0.6, 0.85, drift(s * 8, seed + 3)) * ramp(0.25, 0.9, drift(s * 2, y * 0.8));
    const chalk = ramp(0.35, 0.85, drift(s * 0.8 + seed, y * 0.7));
    const base = mix(shade(ALUMINUM, own * (0.93 + 0.12 * drift(s * 0.7 + seed, y * 0.9))), [0.62, 0.63, 0.62], 0.3 * chalk);
    const dirty = mix(base, GRIME, Math.min(0.75, 0.7 * foot + 0.55 * streak));
    return shade(mix(dirty, RUST, 0.7 * foot * ramp(0.55, 0.8, drift(s * 6, y * 9 + seed))), k);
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
      // Groove, lower lip, belly.
      return [...band(y, y + 0.16 * h, 0, 0, 0.42), ...band(y + 0.16 * h, y + 0.36 * h, 0, 0.028, 0.86), ...band(y + 0.36 * h, y + h, 0.028, 0, 1.08)];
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
  const knob = F.bar([[s1 - 0.22, out + 0.03, 1.05, 0.012], [s1 - 0.22, out + 0.09, 1.05, 0.02]], 8, coat([0.55, 0.43, 0.2], 'concrete'));
  return [...jambs, ...rails, ...leaves, ...inner, ...knob];
};

// A masonry pier between two bays, its corners eased, with a plinth the rain splashes and paint that has come off in places.
const pier = (F, s0, s1, top, color, seed, light) => {
  const paint = (k) => coat(shade(color, k), 'paint');
  const [near, far] = [0.17, 0.145];
  const body = [
    ...quad(F.at(s0 + 0.025, near, -0.1), F.at(s1 - 0.025, near, -0.1), F.at(s1 - 0.025, near, top), F.at(s0 + 0.025, near, top), paint(1)),
    ...quad(F.at(s0, far, -0.1), F.at(s0 + 0.025, near, -0.1), F.at(s0 + 0.025, near, top), F.at(s0, far, top), paint(1.14)),
    ...quad(F.at(s1 - 0.025, near, -0.1), F.at(s1, far, -0.1), F.at(s1, far, top), F.at(s1 - 0.025, near, top), paint(0.88)),
    ...[s0, s1].flatMap((s) => quad(F.at(s, -0.02, -0.1), F.at(s, far, -0.1), F.at(s, far, top), F.at(s, -0.02, top), paint(0.9))),
  ];
  if (light) return body;
  // Mud thrown up by the rain, dense at the ground and gone a few hands above it.
  const splashed = Array.from({ length: 12 }, (_, i) => {
    const [p, q] = [i, i + 1].map((k) => s0 + 0.025 + (k * (s1 - s0 - 0.05)) / 12);
    const reach = (x) => 0.2 + 0.22 * drift(x * 3.1 + seed, 2);
    const mud = mix(color, [0.5, 0.45, 0.37], 0.45);
    return tinted([F.at(p, near + 0.002, 0), F.at(q, near + 0.002, 0), F.at(q, near + 0.002, reach(q)), F.at(p, near + 0.002, reach(p))], [mud, mud, color, color], 'paint');
  }).flat();
  const flakes = Array.from({ length: 5 }, (_, i) => {
    const [s, y, r] = [s0 + 0.07 + (s1 - s0 - 0.14) * luck(seed + i, 502), 0.3 + 2.1 * luck(seed + i, 503) ** 2, 0.012 + 0.035 * luck(seed + i, 504) ** 2];
    const ring = Array.from({ length: 7 }, (_, k) => {
      const turn = (k / 7) * Math.PI * 2;
      const reach = r * (0.5 + luck(seed + i * 7 + k, 505));
      return F.at(s + reach * Math.cos(turn), near + 0.003, y + reach * 1.3 * Math.sin(turn));
    });
    return ring.flatMap((p, k) => quad(F.at(s, near + 0.003, y), p, ring[(k + 1) % 7], F.at(s, near + 0.003, y), coat([0.58, 0.55, 0.5], 'concrete')));
  }).flat();
  return [...body, ...splashed, ...flakes];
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
  const closing = F.block(0, long, -0.02, 0.012, 3.04, back - 0.004, coat([0.3, 0.2, 0.18], 'paint'));
  return [...roof, ...rafters, ...gutter, ...ends, ...closing];
};

// The front of a row of garages and shops: path runs along the wall with the street on its left. bays names them from the
// first corner on, "roll" or "door"; doors are of one width and the rolls share what is left.
const garages = ({ path: [a, b], color = [0.3, 0.2, 0.18], bays = ['roll'], seed = 1, light = false }) => {
  const F = front(a, b);
  const doors = bays.filter((k) => k === 'door').length;
  const wide = (F.long - PIER * (bays.length + 1) - DOOR * doors) / (bays.length - doors || 1);
  const head = coat(color, 'paint');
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

// The back of the same row, toward the lots behind: high windows, the pipes that bring the rain down and what the weather
// leaves. path runs with the open side on its left.
const rear = ({ path: [a, b], color = [0.3, 0.2, 0.18], seed = 1, light = false }) => {
  const F = front(a, b);
  const count = Math.floor(F.long / 6.5);
  const pipe = coat([0.55, 0.56, 0.55], 'paint');
  const windows = Array.from({ length: count }, (_, i) => {
    const s = (i + 0.35 + 0.3 * luck(seed + i, 521)) * (F.long / count);
    const [x0, , z0] = F.at(s, 0, 0);
    const [x1, , z1] = F.at(s + 0.9 + 0.4 * luck(seed + i, 522), 0, 0);
    return ROADSIDE.casement({ path: [[x0, z0], [x1, z1]], out: 0.03, low: 1.65, high: 2.4, light });
  }).flat();
  const pipes = light ? [] : Array.from({ length: count + 1 }, (_, i) => {
    const s = 0.15 + (i * (F.long - 0.3)) / count;
    return [
      ...F.bar([[s, 0.07, 3.15, 0.045], [s, 0.07, 0.22, 0.045], [s, 0.2, 0.08, 0.045]], 8, pipe),
      ...[0.6, 1.7, 2.8].flatMap((y) => F.block(s - 0.07, s + 0.07, 0, 0.125, y, y + 0.035, coat([0.25, 0.25, 0.26], 'concrete'))),
    ];
  }).flat();
  const plinth = F.block(0, F.long, 0, 0.035, -0.1, 0.45, coat(mix(color, [0.5, 0.46, 0.4], 0.5), 'concrete'));
  const stains = ROADSIDE.weathered({ path: [a, b], out: 0.015, top: 3.1, color, streaked: true, seed, light });
  return [...plinth, ...windows, ...pipes, ...stains];
};

export const SEAFRONT = { garages, rear };
export const SEAFRONT_LIGHTENS = Object.keys(SEAFRONT);
