import { DETAIL_ROLE, coat, front, luck, shade, tufts } from './detail.js';
import { drift } from './lane.js';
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
  const flakes = Array.from({ length: luck(seed, 500) < 0.6 ? 1 : 0 }, (_, i) => {
    const [s, y, r] = [s0 + 0.07 + (s1 - s0 - 0.14) * luck(seed + i, 502), 0.28 + 0.5 * luck(seed + i, 503) ** 2, 0.01 + 0.018 * luck(seed + i, 504) ** 2];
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
  const stains = ROADSIDE.weathered({ path: [a, b], out: 0.015, top: 3.1, color: shade(color, 0.82), streaked: true, seed, light });
  return [...plinth, ...windows, ...pipes, ...stains];
};

// A column of rough pale stone: every ring of it a little out of true, the joints and lumps left to the shader.
const column = (F, s0, s1, out0, out1, top, seed, light) => {
  const rise = light ? top : 0.22;
  const rows = Math.ceil(top / rise);
  const across = light ? 1 : 3;
  const ring = (j) => {
    const y = Math.min(top, j * (top / rows));
    const at = (s, out, k) => {
      const jog = light ? 0 : 0.035;
      return F.at(s + jog * (luck(seed + j * 17 + k, 531) - 0.5), out + jog * (luck(seed + j * 19 + k, 532) - 0.5), y + (j && j < rows ? 0.05 * (luck(seed + j * 23 + k, 533) - 0.5) : 0));
    };
    const side = (a, b) => Array.from({ length: across }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / across, a[1] + ((b[1] - a[1]) * i) / across]);
    const corners = [[s0, out0], [s0, out1], [s1, out1], [s1, out0]];
    return corners.flatMap((c, i) => side(c, corners[(i + 1) % 4])).map(([s, out], k) => at(s, out, k));
  };
  const rings = Array.from({ length: rows + 1 }, (_, j) => ring(j));
  const n = rings[0].length;
  const stones = rings.slice(1).flatMap((high, j) => high.flatMap((_, i) => {
    const k = (i + 1) % n;
    const tone = shade([0.68, 0.66, 0.62], 0.8 + 0.3 * luck(seed + j * 31 + i, 534));
    return quad(rings[j][i], rings[j][k], high[k], high[i], coat(tone, 'roughcast'));
  }));
  const cap = rings[rows].flatMap((p, i) => tri(F.at((s0 + s1) / 2, (out0 + out1) / 2, top + 0.04), rings[rows][(i + 1) % n], p, coat([0.6, 0.58, 0.54], 'roughcast')));
  return [...stones, ...cap];
};

// Where the shutters end: the post with its meter box, two stone pillars with a gate of old planks under reddish sheets, a
// wooden stand and a strip of grass. path runs on from the end of the row, the street on its left.
const gateway = ({ path: [a, b], seed = 3, light = false }) => {
  const F = front(a, b);
  const concrete = coat([0.58, 0.57, 0.54], 'concrete');
  const post = [
    ...F.bar([[0.18, 0.1, -0.1, 0.13], [0.18, 0.1, 5.4, 0.095]], light ? 4 : 10, concrete),
    ...F.block(0.04, 0.34, 0.2, 0.34, 1.15, 1.62, coat([0.66, 0.67, 0.66], 'paint')),
    ...(light ? [] : [
      ...F.block(0.08, 0.3, 0.34, 0.345, 1.28, 1.5, coat([0.12, 0.16, 0.19], 'glass')),
      ...F.bar([[0.19, 0.25, 1.62, 0.022], [0.19, 0.23, 4.9, 0.022]], 6, coat([0.16, 0.16, 0.17], 'concrete')),
    ]),
  ];
  const pillars = [...column(F, 0.45, 1.05, -0.2, 0.2, 4.5, seed, light), ...column(F, 3.05, 3.55, -0.2, 0.2, 3.6, seed + 9, light)];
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
  return [...post, ...pillars, ...planks, ...sheets, ...rails, ...stand, ...grass, ...blades];
};

export const SEAFRONT = { garages, rear, gateway };
export const SEAFRONT_LIGHTENS = Object.keys(SEAFRONT);
