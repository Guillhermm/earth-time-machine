// The boat yard sheds by the ramp and the painted board hut across from them, each face set over the volume that holds it.
// Every path runs along a wall with the open side on its left.
import { DETAIL, coat, front, luck, shade, tinted, tufts } from './detail.js';
import { drift, mix, ramp, steelLeaf, through, toneOf, washed } from './lane.js';
import { ROADSIDE } from './roadside.js';
import { rounded, unit } from './seafront.js';
import { plain, quad, rod, tri } from './shapes.js';

const DUST = [0.47, 0.42, 0.33];
const RUST = [0.38, 0.21, 0.11];
const GALVANIZED = [0.66, 0.68, 0.69];
const STEEL = [0.34, 0.35, 0.36];

const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// Ribbed sheet standing on a wall: trapezoid ribs, sheets that lap a little out of line, rows of screws with the rust that
// runs from them, dirt splashed up the foot and chalk where the sun reaches.
const tinwall = ({ path: [a, b], low = 0, high = 3, color = GALVANIZED, seed = 1, out = 0.04, light = false }) => {
  const F = front(a, b);
  const pitch = light ? 1.1 : 0.2;
  const n = Math.max(1, Math.round(F.long / pitch));
  const rows = light ? 1 : Math.max(2, Math.round((high - low) / 0.75));
  const sheet = (s) => Math.floor(s / 1.1);
  const tone = (s, y, k) => {
    const own = 0.92 + 0.14 * luck(seed + sheet(s), 601);
    const foot = ramp(0.25 + 0.55 * drift(s * 1.6, seed), 0, y - low);
    const run = ramp(0.6, 0.9, drift(s * 6, seed + 3)) * ramp(high - 0.4 - 2 * drift(s * 2, seed + 5), high, y);
    const chalk = ramp(0.4, 0.85, drift(s * 0.7 + seed, y * 0.6));
    const base = mix(shade(color, own), mix(color, [0.75, 0.75, 0.72], 0.5), 0.3 * chalk);
    return shade(mix(mix(base, DUST, 0.6 * foot), RUST, 0.45 * run), k);
  };
  const profile = light ? [[0, 0.02, 1]] : [[0, 0, 0.94], [0.45, 0, 0.86], [0.58, 0.035, 1.06], [0.86, 0.035, 0.8]];
  const marks = [...list(n, (i) => profile.map(([at, up, k]) => [(i + at) * (F.long / n), up, k])), [F.long, profile[0][1], profile[0][2]]];
  const wall = marks.slice(1).flatMap(([q, upQ], i) => {
    const [p, upP, k] = marks[i];
    const lip = 0.03 * (luck(seed + sheet(p), 602) - 0.5);
    return list(rows, (r) => {
      const [y0, y1] = [r, r + 1].map((j) => low + ((high - low) * j) / rows);
      const at = [[p, y0, upP], [q, y0, upQ], [q, y1, upQ], [p, y1, upP]];
      return tinted(at.map(([s, y, up]) => F.at(s, out + up, y + (y === high || y === low ? lip : 0))), at.map(([s, y]) => tone(s, y, k)), 'plaster');
    });
  });
  if (light) return wall;
  const screws = list(Math.floor(F.long / 0.6), (i) => [low + 0.12, (low + high) / 2, high - 0.12].flatMap((y, k) => {
    const at = 0.14 + i * 0.6 + 0.05 * (luck(seed + i * 3 + k, 603) - 0.5);
    return F.block(at - 0.008, at + 0.008, out + 0.035, out + 0.047, y - 0.008, y + 0.008, coat(mix(color, STEEL, 0.5), 'plaster'));
  }));
  // A wall taller than one sheet has them lapped: the upper one stands out over the lower, screwed at every rib.
  const laps = list(Math.floor((high - low - 0.4) / 1.9), (k) => {
    const y = low + 1.7 + k * 1.9;
    return list(n, (i) => {
      const s = (i + 0.72) * (F.long / n);
      const sag = 0.012 * (luck(seed + i + k * 97, 605) - 0.5);
      return [
        ...quad(F.at(s - 0.1, out + 0.04, y - 0.012 + sag), F.at(s + 0.1, out + 0.04, y - 0.012 - sag), F.at(s + 0.1, out + 0.041, y + 0.006 - sag), F.at(s - 0.1, out + 0.041, y + 0.006 + sag), coat(shade(color, 0.5), 'plaster')),
        ...F.block(s - 0.008, s + 0.008, out + 0.036, out + 0.048, y + 0.035, y + 0.051, coat(mix(color, STEEL, 0.5), 'plaster')),
      ];
    });
  });

  const trim = coat(shade(color, 0.82), 'plaster');
  return [...wall, ...screws, ...laps,
    ...[0, F.long - 0.07].flatMap((s) => F.block(s, s + 0.07, -0.01, out + 0.055, low, high, trim)),
    ...F.block(0, F.long, -0.01, out + 0.065, high - 0.02, high + 0.06, trim)];
};

// Painted plaster with small barred openings let into it, a door of ribbed steel, soil splashed at the foot and runs of
// rain from the top. holes are [s, wide, low, high]; door is [s, wide, high].
const plasterwall = ({ path: [a, b], high = 3.3, color = [0.93, 0.76, 0.36], holes = [], door, seed = 1, out = 0.1, light = false }) => {
  const F = front(a, b);
  const open = holes.map(([s, wide, low, top]) => ({ s, wide, low, high: top }));
  const gap = door && { s: door[0], wide: door[1], low: 0, high: door[2] };
  const all = gap ? [...open, gap] : open;
  const paint = toneOf(color, { high: () => high, seed, foot: 1.5, top: 0.35 });
  const damp = (s, y) => Math.max(0, ...open.map((h, i) => ramp(h.wide * 0.9, 0, Math.abs(s - h.s - h.wide / 2)) * ramp(h.low - 0.5 - 0.4 * luck(seed + i, 612), h.low, y) * (y < h.low ? 1 : 0)));
  const tone = (s, y) => mix(mix(paint(s, y), DUST, 0.35 * damp(s, y)), [0.2, 0.17, 0.12], 0.6 * ramp(0.18 + 0.4 * drift(s * 2.2, seed + 7) ** 2, 0, y));
  const wall = washed(F, out, () => high, tone, { holes: all, step: light ? 2 : 0.2, rise: light ? 1.5 : 0.18, low: -0.15, kind: 'plaster' });
  const sides = [0, F.long].flatMap((s) => quad(F.at(s, -0.02, -0.15), F.at(s, out, -0.15), F.at(s, out, high), F.at(s, -0.02, high), coat(shade(color, 0.85), 'paint')));
  const top = F.block(0, F.long, -0.02, out + 0.02, high - 0.015, high + 0.035, coat(shade(color, 0.7), 'concrete'));
  const iron = coat([0.16, 0.13, 0.11], 'concrete');
  const inside = open.flatMap((h, i) => [
    ...(light ? [] : through(F, h, out, 0.004, shade(color, 0.6), 0.5)),
    ...(light ? [] : [[h.s - 0.035, h.s, h.low, h.high + 0.035], [h.s + h.wide, h.s + h.wide + 0.035, h.low, h.high + 0.035], [h.s, h.s + h.wide, h.high, h.high + 0.035]]
      .flatMap(([s0, s1, y0, y1]) => F.block(s0, s1, out - 0.03, out + 0.018, y0, y1, coat([0.4, 0.36, 0.3], 'plaster')))),
    ...F.face(h.s, h.s + h.wide, 0.004, h.low, h.high, coat([0.06, 0.055, 0.05], 'concrete')),
    ...(light ? [] : [
      ...[0.3, 0.7].flatMap((t) => F.bar([[h.s + h.wide * t, out - 0.025, h.low, 0.009], [h.s + h.wide * t, out - 0.025, h.high, 0.009]], 5, iron)),
      ...F.bar([[h.s, out - 0.025, (h.low + h.high) / 2, 0.009], [h.s + h.wide, out - 0.025, (h.low + h.high) / 2, 0.009]], 5, iron),
      ...F.block(h.s - 0.04, h.s + h.wide + 0.04, out - 0.01, out + 0.04, h.low - 0.045, h.low, coat([0.55, 0.5, 0.38], 'concrete')),
    ]),
  ]);
  const entry = gap ? [
    ...steelLeaf(F, gap.s + 0.06, gap.s + gap.wide - 0.06, 0.03, 0.04, gap.high - 0.08, [0.09, 0.15, 0.36], seed + 5, light),
    ...[gap.s, gap.s + gap.wide - 0.07].flatMap((s) => F.block(s, s + 0.07, 0, out + 0.015, 0, gap.high, coat([0.12, 0.14, 0.22], 'concrete'))),
    ...F.block(gap.s, gap.s + gap.wide, 0, out + 0.015, gap.high - 0.09, gap.high, coat([0.12, 0.14, 0.22], 'concrete')),
    ...F.block(gap.s - 0.05, gap.s + gap.wide + 0.05, 0, out + 0.3, -0.1, 0.09, coat([0.56, 0.54, 0.5], 'concrete')),
    ...(light ? [] : [0.3, 1.5, 2.6].flatMap((y) => F.bar([[gap.s + 0.08, 0.075, y, 0.018], [gap.s + 0.08, 0.075, y + 0.14, 0.018]], 8, coat([0.2, 0.2, 0.22], 'concrete')))),
    ...(light ? [] : [...F.block(gap.s + gap.wide - 0.31, gap.s + gap.wide - 0.25, 0.07, 0.094, 0.84, 0.94, coat([0.55, 0.55, 0.53], 'concrete')),
      ...F.block(gap.s + gap.wide - 0.284, gap.s + gap.wide - 0.276, 0.094, 0.096, 0.865, 0.915, coat([0.05, 0.05, 0.05], 'concrete'))]),
    ...(light ? [] : F.bar([[gap.s + gap.wide - 0.28, 0.09, 1, 0.014], [gap.s + gap.wide - 0.28, 0.14, 1.04, 0.014], [gap.s + gap.wide - 0.28, 0.14, 1.18, 0.014], [gap.s + gap.wide - 0.28, 0.09, 1.22, 0.014]], 6, coat([0.6, 0.6, 0.58], 'concrete'))),
  ] : [];
  return [...wall, ...sides, ...top, ...inside, ...entry];
};

// The open end of the yard: a roof of ribbed sheet on steel posts, its rafters showing, before a wall of old sheet.
const leanto = ({ path: [a, b], deep = 3, tall = 3.1, seed = 1, light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const [back, drip] = [tall + 0.35, tall];
  const n = Math.max(1, Math.round(L / (light ? 2 : 0.15)));
  const roof = list(n, (i) => {
    const [p, q] = [(i * L) / n, ((i + 1) * L) / n];
    const lip = 0.02 * (luck(seed + Math.floor(p / 0.9), 621) - 0.5);
    const up = (j) => (light ? 0 : [0.022, 0][j % 2]);
    const rusted = ramp(0.55, 0.85, drift(p * 2.5, seed));
    const color = mix(shade([0.55, 0.55, 0.53], 0.88 + 0.2 * luck(seed + Math.floor(p / 0.9), 622)), RUST, 0.35 * rusted);
    return [
      ...quad(F.at(p, -deep, back + up(i)), F.at(q, -deep, back + up(i + 1)), F.at(q, 0.6 + lip, drip + up(i + 1) + lip), F.at(p, 0.6 + lip, drip + up(i) + lip), coat(color, 'concrete')),
      ...quad(F.at(p, 0.6 + lip, drip + up(i) + lip - 0.014), F.at(q, 0.6 + lip, drip + up(i + 1) + lip - 0.014), F.at(q, -deep, back + up(i + 1) - 0.014), F.at(p, -deep, back + up(i) - 0.014), coat(shade(color, 0.6), 'concrete')),
    ];
  });
  const wall = tinwall({ path: [[F.at(0, -deep + 0.1, 0)[0], F.at(0, -deep + 0.1, 0)[2]], [F.at(L, -deep + 0.1, 0)[0], F.at(L, -deep + 0.1, 0)[2]]], high: tall + 0.28, color: [0.33, 0.34, 0.36], seed, light });
  const steel = coat(STEEL, 'concrete');
  const posts = [0.1, L / 2, L - 0.1].flatMap((s) => [
    ...F.bar([[s, 0.2, 0, 0.05], [s, 0.2, drip + 0.02, 0.045]], light ? 4 : 10, steel),
    ...(light ? [] : F.block(s - 0.1, s + 0.1, 0.1, 0.3, 0.2, 0.225, steel)),
  ]);
  if (light) return [...roof, ...wall, ...posts];
  const wood = coat([0.26, 0.2, 0.15], 'timber');
  const rafters = list(Math.floor(L / 0.9) + 1, (i) => F.bar([[Math.min(L - 0.05, 0.05 + i * 0.9), -deep + 0.15, back - 0.07, 0.035], [Math.min(L - 0.05, 0.05 + i * 0.9), 0.52, drip - 0.05, 0.03]], 4, wood));
  const beam = F.block(0, L, 0.16, 0.24, drip - 0.15, drip - 0.06, wood);
  const floor = F.block(0, L, -deep, 0.3, -0.05, 0.205, coat([0.5, 0.48, 0.44], 'concrete'));
  return [...roof, ...wall, ...posts, ...rafters, ...beam, ...floor];
};

// A table of loose boards with its two benches, their legs and braces.
const benches = ({ path, seed = 3, light = false }) => path.slice(1).flatMap((b, span) => {
  const F = front(path[span], b);
  const wood = (k) => coat(shade([0.46, 0.34, 0.22], 0.75 + 0.45 * luck(seed + span * 7 + k, 631)), 'timber');
  const top = (out0, out1, y, count, k) => list(count, (i) => {
    const wide = (out1 - out0) / count;
    return F.block(0.02 * luck(seed + i + k, 632), F.long - 0.02 * luck(seed + i + k, 633), out0 + i * wide + 0.006, out0 + (i + 1) * wide - 0.006, y, y + 0.035, wood(i + k));
  });
  const legs = [0.12, F.long - 0.18].flatMap((s, k) => [
    ...[-0.22, 0.18, -0.68, 0.64].flatMap((o, j) => F.block(s, s + 0.06, o, o + 0.05, 0, Math.abs(o) > 0.4 ? 0.43 : 0.73, wood(j + k))),
    ...F.block(s, s + 0.06, -0.72, 0.72, 0.34, 0.4, wood(k + 9)),
  ]);
  const made = [...top(-0.32, 0.32, 0.74, light ? 1 : 5, 0), ...top(-0.76, -0.48, 0.44, light ? 1 : 2, 5), ...top(0.48, 0.76, 0.44, light ? 1 : 2, 8), ...(light ? [] : legs)];
  // They stand on the floor of the walk.
  return made.map((v, i) => (i % 10 === 1 ? v + 0.2 : v));
});

const TURQUOISE = [0.17, 0.52, 0.53];

// Boards laid one lapping the next, each length its own coat: the lower edge of every board stands proud and shades the one
// below. holes are [s, wide, low, high].
const boards = (F, out, high, color, holes, seed, light) => {
  const rise = light ? high / 2 : 0.23;
  const rows = Math.round(high / rise);
  return list(rows, (r) => {
    const [y0, y1] = [r, r + 1].map((j) => (j * high) / rows);
    const cuts = holes.filter(([, , low, top]) => y0 < top && y1 > low).map(([s, wide]) => [s, s + wide]);
    const spans = cuts.sort((p, q) => p[0] - q[0]).reduce((kept, [from, to]) => {
      const [p, q] = kept.pop();
      return [...kept, ...(from > p ? [[p, from]] : []), ...(q > to ? [[to, q]] : [])];
    }, [[0, F.long]]);
    return spans.flatMap(([from, to]) => {
      // Boards of no one length, so that no two rows break in the same places.
      const cuts = [from];
      for (let k = 0; !light && cuts.at(-1) + 5.5 < to; k++) cuts.push(Math.min(to - 1.5, cuts.at(-1) + (k ? 4.2 : 1.8) + 2.6 * luck(seed + r * 31 + k, 644)));
      const n = cuts.length;
      return list(n, (i) => {
        const [p, q] = [cuts[i], i === n - 1 ? to : cuts[i + 1] - 0.003];
        const own = 0.97 + 0.06 * luck(seed + r * 13 + i, 641);
        const tone = (s, y) => {
          const damp = ramp(0.5 + 0.4 * drift(s * 0.9, seed), 0.2, y);
          const fade = ramp(0.45, 0.9, drift(s * 0.35 + seed, y * 0.7));
          return mix(mix(shade(color, own), [0.5, 0.6, 0.58], 0.28 * fade), [0.14, 0.2, 0.17], 0.5 * damp);
        };
        const proud = out + 0.022;
        // Each board leans out at its foot; its head is dark under the one above.
        const [under, lip] = [y1 - 0.012, out + 0.012];
        // Cut along its length only so that the fading and the damp have places to change.
        const parts = light ? 1 : Math.max(1, Math.ceil((q - p) / 0.6));
        const face = list(parts, (k) => {
          const [m, n] = [k, k + 1].map((j) => p + ((q - p) * j) / parts);
          return tinted([F.at(m, proud, y0), F.at(n, proud, y0), F.at(n, lip, under), F.at(m, lip, under)], [tone(m, y0), tone(n, y0), tone(n, under), tone(m, under)], 'plaster');
        });
        if (light) return face;
        const nails = [p + 0.035, q - 0.035].flatMap((s, end) => {
          if (luck(seed + r * 29 + i * 3 + end, 642) < 0.6) return [];
          const up = 0.05 + 0.1 * luck(seed + r * 29 + i + end, 643);
          return F.block(s - 0.004, s + 0.004, out + 0.012, proud + 0.004 - (up / 0.23) * 0.01, y0 + up, y0 + up + 0.008, coat(shade(color, 0.65), 'plaster'));
        });
        const shaded = [shade(tone(p, under), 0.88), shade(tone(q, under), 0.88), shade(tone(q, y1), 0.82), shade(tone(p, y1), 0.82)];
        return [...face, ...nails, ...tinted([F.at(p, lip, under), F.at(q, lip, under), F.at(q, out + 0.004, y1), F.at(p, out + 0.004, y1)], shaded, 'plaster'),
          ...quad(F.at(p, out, y0), F.at(q, out, y0), F.at(q, proud, y0), F.at(p, proud, y0), coat(shade(color, 0.75), 'plaster'))];
      });
    });
  });
};

// A round motif painted on the boards: rings and points in two colors, no letters and nobody's mark.
const rosette = (F, s, y, r, out, light) => {
  const sides = light ? 10 : 48;
  const at = (radius, k, lift) => F.at(s + radius * Math.cos((k / sides) * Math.PI * 2), out + lift, y + radius * Math.sin((k / sides) * Math.PI * 2));
  const disc = (radius, lift, color) => list(sides, (k) => tri(F.at(s, out + lift, y), at(radius, k, lift), at(radius, k + 1, lift), coat(color, 'paint')));
  const spokes = light ? [] : list(5, (i) => {
    const turn = ((i + 0.95) / 5) * sides;
    return quad(at(r * 0.7, turn - sides / 22, 0.009), at(r * 0.7, turn + sides / 22, 0.009), at(r * 0.16, turn + sides / 9, 0.009), at(r * 0.16, turn - sides / 9, 0.009), coat([0.09, 0.14, 0.18], 'paint'));
  });
  return [...disc(r, 0, [0.04, 0.07, 0.09]), ...disc(r * 0.86, 0.003, [0.06, 0.11, 0.15]), ...disc(r * 0.76, 0.006, [0.03, 0.05, 0.07]), ...spokes, ...disc(r * 0.2, 0.012, [0.1, 0.16, 0.2])];
};

// One side of the board hut, every place given by s along the walk. motif is the round painting, ladder the white ladder
// with its climber, post the thin post of arrow boards, cards the small rectangular boards, crate the wooden box and sheet
// the drawn paper; a meter on its board, a low hatch, a red pot and the rafter ends under the eave. tail repaints the wall
// from s = tail.from on. windows are [s, wide].
const DOOR = 0.7;
const PAINTS = { blue: [0.14, 0.24, 0.55], pink: [0.75, 0.2, 0.3], pale: [0.82, 0.8, 0.72], dark: [0.16, 0.14, 0.13], yellow: [0.85, 0.64, 0.14], red: [0.66, 0.1, 0.09], brown: [0.42, 0.25, 0.12], sand: [0.74, 0.6, 0.3], olive: [0.38, 0.4, 0.18] };

// Joined-up brushwork that spells nothing: two or three words of loops, some reaching up or down, leaning as a hand leans.
export const script = (place, from, to, tall, seed, ink) => {
  // Along a front one who faces it sees the distances grow leftward, so the hand is laid from the far end.
  const at = (d, up) => place(from + to - d, up);
  const high = tall * 0.24;
  const lines = [[]];
  // Width, reach and loop of the shapes a running hand makes: a hump, a round, a tall loop, a tail below and a narrow one
  // under its dot. Reach and width are in the height of a small letter.
  const hand = [[1, 0.9, 0.04], [1.25, 1, 0.3], [0.9, 2.1, 0.2], [1, -1.1, 0.22], [0.55, 1.1, 0]];
  const dots = [];
  for (let d = from, k = 0; d < to - high * 0.8; k++) {
    const shape = Math.floor(luck(seed * 37 + k, 658) * hand.length);
    const [across, reach, loop] = hand[shape];
    const wide = high * across * (0.85 + 0.3 * luck(seed * 37 + k, 655));
    const rise = high * reach * (0.85 + 0.3 * luck(seed * 37 + k, 659));
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      const up = (rise * (1 - Math.cos(t * Math.PI * 2))) / 2;
      lines.at(-1).push([d + wide * (t - loop * Math.sin(t * Math.PI * 2)) + 0.3 * up, tall * 0.36 + up]);
    }
    if (shape === 4) dots.push([d + wide * 0.5 + 0.45 * rise, tall * 0.36 + rise * 1.5]);
    d += wide;
    if (luck(seed * 37 + k, 661) > 0.76 && lines.at(-1).length > 18) {
      lines.push([]);
      d += high * 0.8;
    }
  }
  const marks = dots.flatMap(([x, y]) => quad(at(x, y + high * 0.09), at(x + high * 0.09, y), at(x, y - high * 0.09), at(x - high * 0.09, y), ink));
  return marks.concat(lines.flatMap((points) => {
    // Each corner is shared by the pieces on both its sides, so the stroke stays whole; the brush presses and lifts.
    const edges = points.map(([x, y], i) => {
      const [[x0, y0], [x1, y1]] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const long = Math.hypot(x1 - x0, y1 - y0) || 1;
      const half = high * (0.07 + 0.05 * Math.abs(y1 - y0) / long) * Math.min(1, 0.35 + i / 3, 0.35 + (points.length - 1 - i) / 3);
      const [u, v] = [(-(y1 - y0) / long) * half, ((x1 - x0) / long) * half];
      return [at(x - u, y - v), at(x + u, y + v)];
    });
    return edges.slice(1).flatMap(([low, over], i) => quad(edges[i][1], over, low, edges[i][0], ink));
  }));
};

// A small painted board: pointed toward tip (-1 back along the walk, 1 onward, 0 square), a few brushed strokes on it that
// spell nothing, and the nail it hangs from.
const plank = (F, [s, y, wide, tall, name, tip = 0], out, seed) => {
  const color = PAINTS[name];
  const tilt = 0.06 * (luck(seed, 652) - 0.5);
  const at = (d, up, lift = 0) => F.at(s + d, out + lift, y + up + tilt * (d / wide - 0.5));
  const worn = [0, 1, 2, 3].map((k) => mix(color, [0.46, 0.36, 0.25], 0.55 * luck(seed * 11 + k, 653) ** 2));
  const [from, to] = [tip < 0 ? 0.08 : 0, wide - (tip > 0 ? 0.08 : 0)];
  const ink = coat(luck(seed, 654) < 0.5 || name === 'pale' || name === 'sand' || name === 'yellow' ? [0.14, 0.12, 0.1] : [0.86, 0.84, 0.76], 'paint');
  return [
    ...tinted([at(from, 0), at(to, 0.004), at(to, tall), at(from, tall - 0.004)], worn, 'timber'),
    ...(tip ? tri(...(tip > 0 ? [at(to, 0.004), at(wide, tall / 2), at(to, tall)] : [at(from, tall - 0.004), at(0, tall / 2), at(from, 0)]), coat(color, 'timber')) : []),
    ...script((d, up) => at(d, up, 0.003), from + 0.025, to - 0.025, tall, seed, ink),
    ...F.block(s + wide / 2 - 0.007, s + wide / 2 + 0.007, out, out + 0.012, y + tall - 0.012, y + tall + 0.02, coat(STEEL, 'plaster')),
  ];
};

// A parasol furled and tied: its stick and ferrule, the cloth hanging in folds from the top and the band round them.
const parasol = (F, s, out, seed) => {
  const [x, , z] = F.at(s, out, 0);
  const rings = [[0.44, 0.03], [0.52, 0.1], [0.68, 0.085], [0.76, 0.05], [0.8, 0.062], [0.94, 0.045], [1.1, 0.012]];
  const at = (i, k) => {
    const [y, r] = rings[i];
    const turn = (k / 18) * Math.PI * 2;
    const fold = r * (k % 2 ? 0.55 : 1) * (0.88 + 0.24 * luck(seed + (k % 18), 741 + i));
    return [x + fold * Math.cos(turn), y + (i ? 0 : 0.05 * luck(seed + (k % 18), 749)), z + fold * Math.sin(turn)];
  };
  const cloth = rings.slice(1).flatMap((_, i) => list(18, (k) => quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), coat(shade([0.74, 0.2, 0.36], k % 2 ? 0.72 : 1), 'plaster'))));
  return [
    ...cloth,
    ...rod([[x, 0.2, z, 0.012], [x, 1.2, z, 0.01]], 6, coat([0.45, 0.33, 0.2], 'timber')),
    ...rod([[x, 0.75, z, 0.058], [x, 0.79, z, 0.066]], 12, coat([0.82, 0.8, 0.72], 'plaster')),
  ];
};

// A narrow white ladder stood upright against the wall, leaning a little, dark between its close rungs, small pots on it and a
// climber hanging down the side toward the end of the walk.
const ladder = (F, s, out, seed, light) => {
  const [wide, foot, head, lean] = [0.62, 0.48, 2.18, 0.045];
  const white = coat([0.84, 0.84, 0.8], 'plaster');
  const shift = (y) => (y - foot) * lean;
  const bar = (d0, d1, y0, y1, out0, out1, tone) => {
    const corners = [[d0, y0], [d1, y0], [d1, y1], [d0, y1]];
    const [back, face] = [out0, out1].map((o) => corners.map(([d, y]) => F.at(s + d + shift(y), o, y)));
    return [...quad(...face, tone), ...corners.flatMap((c, i) => quad(back[i], back[(i + 1) % 4], face[(i + 1) % 4], face[i], tone))];
  };
  const dark = coat([0.1, 0.15, 0.16], 'plaster');
  const frame = [
    ...bar(0.05, wide - 0.05, foot + 0.1, head - 0.08, out + 0.02, out + 0.028, dark),
    ...[0, wide - 0.065].flatMap((d) => bar(d, d + 0.065, foot, head, out + 0.028, out + 0.075, white)),
    ...list(light ? 3 : 12, (i) => bar(0, wide, foot + 0.12 + i * (light ? 0.6 : 0.133), foot + 0.18 + i * (light ? 0.6 : 0.133), out + 0.06, out + 0.085, white)),
  ];
  if (light) return frame;
  const pots = [[0.16, 0.85], [0.44, 1.25], [0.2, 1.65]].flatMap(([d, y], i) => {
    const [x, , z] = F.at(s + d + shift(y), out + 0.14, 0);
    return [
      ...rod([[x, y, z, 0.04], [x, y + 0.085, z, 0.058]], 10, coat([0.55, 0.28, 0.17], 'plaster')),
      ...list(22, (k) => blade([x, y + 0.08 + 0.05 * luck(seed + k, 701 + i), z], luck(seed + k, 702 + i) * Math.PI * 2, 0.05 + 0.04 * luck(seed + k, 703), 0.06 - 0.09 * luck(seed + k, 704), shade([0.17, 0.34, 0.11], 0.7 + 0.7 * luck(seed + k, 705)))),
    ];
  });
  const stem = F.bar([[s + wide + 0.06 + shift(2.25), out + 0.03, 2.25, 0.008], [s + wide + 0.1 + shift(1.6), out + 0.07, 1.6, 0.006], [s + wide + 0.02 + shift(0.8), out + 0.09, 0.8, 0.003]], 4, coat([0.22, 0.18, 0.12], 'timber'));
  const climber = list(420, (k) => {
    const t = luck(seed + k, 711);
    const y = 2.28 - 1.5 * t;
    const spread = 0.17 * (1 - 0.6 * t) + 0.03;
    const p = F.at(s + wide + 0.05 + shift(y) + (luck(seed + k, 712) - 0.5) * spread * 2, out + 0.05 + 0.09 * luck(seed + k, 713), y);
    return blade(p, luck(seed + k, 714) * Math.PI * 2, 0.06 + 0.05 * luck(seed + k, 715), -0.07 * luck(seed + k, 716), shade([0.17, 0.33, 0.1], 0.6 + 0.8 * luck(seed + k, 717)));
  });
  return [...frame, ...pots, ...stem, ...climber];
};

const boardwall = ({ path: [a, b], high = 2.55, color = TURQUOISE, tail, windows = [], door, motif, ladder: rack, post, cards = [], crate, sheet, meter, hatch, pot, brackets = [], seed = 1, out = 0.03, light = false }) => {
  const F = front(a, b);
  const holes = [...windows.map(([s, wide]) => [s, wide, 0.95, 1.9]), ...(door === undefined ? [] : [[door, DOOR, 0, 2.3]])];
  const painted = tail ? [...holes, [tail.from, F.long - tail.from, 0, high]] : holes;
  const rest = () => {
    const [x, , z] = F.at(tail.from, 0, 0);
    return boards(front([x, z], b), out, high, tail.color, holes.map(([s, ...more]) => [s - tail.from, ...more]), seed + 5, light);
  };
  const wall = [...boards(F, out, high, color, painted, seed, light), ...(tail ? rest() : [])];
  const glazed = windows.flatMap(([s, wide]) => {
    const [[x0, , z0], [x1, , z1]] = [F.at(s, 0, 0), F.at(s + wide, 0, 0)];
    return ROADSIDE.casement({ path: [[x0, z0], [x1, z1]], out, low: 0.95, high: 1.9, frame: [0.85, 0.84, 0.76], light });
  });
  const corner = coat(shade(color, 0.8), 'timber');
  const posts = [-0.05, F.long - 0.05].flatMap((s) => F.block(s, s + 0.1, out - 0.03, out + 0.04, -0.05, high, corner));
  const white = coat([0.84, 0.84, 0.8], 'plaster');
  // A door of upright boards in its frame, on a sill.
  const leaf = [0.4, 0.17, 0.12];
  const boardsOfLeaf = light ? 1 : 3;
  const entry = door === undefined ? [] : [
    ...list(boardsOfLeaf, (i) => {
      const [p, q] = [door + 0.05 + (0.6 * i) / boardsOfLeaf, door + 0.05 + (0.6 * (i + 1)) / boardsOfLeaf - (light ? 0 : 0.006)];
      const tone = (y) => mix(shade(leaf, 0.86 + 0.28 * luck(seed + i, 656)), DUST, 0.5 * ramp(0.35, 0, y));
      return [[0.04, 0.5], [0.5, 1.4], [1.4, 2.25]].flatMap(([y0, y1]) => tinted([F.at(p, out + 0.005, y0), F.at(q, out + 0.005, y0), F.at(q, out + 0.005, y1), F.at(p, out + 0.005, y1)], [tone(y0), tone(y0), tone(y1), tone(y1)], 'timber'));
    }),
    ...F.face(door, door + DOOR, out - 0.005, 0, 2.3, coat(shade(leaf, 0.35), 'plaster')),
    ...[door, door + DOOR - 0.05].flatMap((s) => F.block(s, s + 0.05, out - 0.02, out + 0.05, 0, 2.3, coat(shade(leaf, 0.7), 'timber'))),
    ...F.block(door, door + DOOR, out - 0.02, out + 0.05, 2.25, 2.31, coat(shade(leaf, 0.7), 'timber')),
    ...F.block(door - 0.05, door + DOOR + 0.05, -0.02, out + 0.16, -0.08, 0.05, coat([0.55, 0.53, 0.49], 'plaster')),
    ...(light ? [] : [...F.bar([[door + 0.13, out + 0.012, 1.08, 0.012], [door + 0.13, out + 0.06, 1.08, 0.012], [door + 0.21, out + 0.06, 1.08, 0.01]], 6, coat(STEEL, 'plaster')),
      ...[0.35, 1.9].flatMap((y) => F.block(door + 0.55, door + 0.64, out + 0.005, out + 0.016, y, y + 0.09, coat(STEEL, 'plaster')))]),
  ];
  // The thin post with its arrow boards stacked one over another, a pink thing at its foot and a white slip up beside it.
  const arrows = post === undefined ? [] : [
    ...F.block(post - 0.022, post + 0.022, out + 0.02, out + 0.064, -0.05, 2.05, coat([0.16, 0.12, 0.09], 'timber')),
    ...(light ? [] : [
      ...[[-0.16, 1.82, 0.36, 0.11, 'blue', -1], [-0.24, 1.6, 0.46, 0.12, 'pink', 1], [-0.17, 1.4, 0.34, 0.1, 'pale', -1], [-0.32, 1.17, 0.64, 0.13, 'dark', 1], [-0.13, 0.94, 0.28, 0.11, 'yellow', -1]]
        .flatMap(([d, y, ...more], i) => plank(F, [post + d, y, ...more], out + 0.07 + 0.002 * i, seed + i)),
      ...parasol(F, post + 0.03, out + 0.16, seed),
      ...F.block(post - 0.72, post - 0.52, out + 0.028, out + 0.036, 1.9, 2.14, white),
    ]),
  ];
  const small = light ? [] : cards.flatMap(([s, y, name], i) => plank(F, [s, y, 0.34, 0.13, name], out + 0.04, seed + 20 + i));
  const brown = coat(PAINTS.brown, 'timber');
  const box = crate === undefined || light ? [] : [
    ...F.block(crate, crate + 0.28, out + 0.022, out + 0.04, 1.55, 1.92, coat(shade(PAINTS.brown, 0.6), 'timber')),
    ...[[0, 0.035, 1.55, 1.92], [0.245, 0.28, 1.55, 1.92], [0, 0.28, 1.55, 1.585], [0, 0.28, 1.885, 1.92]].flatMap(([d0, d1, y0, y1]) => F.block(crate + d0, crate + d1, out + 0.04, out + 0.11, y0, y1, brown)),
  ];
  const drawing = sheet === undefined || light ? [] : [
    ...F.block(sheet, sheet + 0.3, out + 0.026, out + 0.034, 1.02, 1.42, white),
    // Loose strokes round a ring: a drawing, not writing.
    ...list(14, (i) => {
      const ring = (k) => {
        const [turn, r] = [(k / 14) * Math.PI * 2, 0.07 + 0.035 * luck(seed + (k % 14), 721)];
        return [sheet + 0.15 + r * Math.cos(turn), 1.22 + r * Math.sin(turn)];
      };
      const [[s0, y0], [s1, y1]] = [ring(i), ring(i + 1)];
      return quad(F.at(s0, out + 0.036, y0), F.at(s1, out + 0.036, y1), F.at(s1, out + 0.036, y1 + 0.009), F.at(s0, out + 0.036, y0 + 0.009), coat([0.2, 0.22, 0.24], 'paint'));
    }),
    ...list(9, (i) => {
      const [s0, y0, s1, y1] = [0, 1].flatMap((k) => [sheet + 0.15 + 0.09 * (luck(seed + i * 2 + k, 722) - 0.5), 1.22 + 0.09 * (luck(seed + i * 2 + k, 723) - 0.5)]);
      return quad(F.at(s0, out + 0.036, y0), F.at(s1, out + 0.036, y1), F.at(s1, out + 0.036, y1 + 0.007), F.at(s0, out + 0.036, y0 + 0.007), coat([0.3, 0.42, 0.55], 'paint'));
    }),
  ];
  const cased = coat([0.8, 0.79, 0.74], 'plaster');
  const metering = meter === undefined ? [] : [
    ...F.block(meter, meter + 0.46, out + 0.022, out + 0.05, 1.05, 1.95, coat([0.42, 0.33, 0.22], 'timber')),
    ...F.block(meter + 0.08, meter + 0.38, out + 0.05, out + 0.17, 1.3, 1.78, cased),
    ...F.block(meter + 0.06, meter + 0.4, out + 0.05, out + 0.2, 1.78, 1.82, coat([0.66, 0.65, 0.6], 'plaster')),
    ...F.block(meter + 0.1, meter + 0.36, out + 0.17, out + 0.184, 1.33, 1.75, coat([0.72, 0.71, 0.66], 'plaster')),
    ...F.face(meter + 0.16, meter + 0.3, out + 0.186, 1.52, 1.66, coat([0.07, 0.09, 0.11], 'glass')),
    ...[[0.14, 0.32, 1.5, 1.52], [0.14, 0.32, 1.66, 1.68], [0.14, 0.16, 1.52, 1.66], [0.3, 0.32, 1.52, 1.66]].flatMap(([d0, d1, y0, y1]) => F.block(meter + d0, meter + d1, out + 0.184, out + 0.2, y0, y1, coat([0.5, 0.5, 0.47], 'plaster'))),
    ...(light ? [] : [
      ...F.bar([[meter + 0.23, out + 0.09, 1.82, 0.022], [meter + 0.23, out + 0.07, 2.48, 0.022]], 8, coat([0.45, 0.45, 0.45], 'plaster')),
      ...F.bar([[meter + 0.23, out + 0.09, 1.3, 0.018], [meter + 0.23, out + 0.06, 0.6, 0.018], [meter + 0.23, out + 0.05, 0, 0.018]], 6, coat([0.4, 0.4, 0.4], 'plaster')),
      ...[2.05, 2.32].flatMap((y) => F.block(meter + 0.19, meter + 0.27, out + 0.05, out + 0.1, y, y + 0.03, coat(STEEL, 'plaster'))),
    ]),
  ];
  const lining = coat(shade(color, 0.55), 'timber');
  const opening = hatch === undefined ? [] : [
    ...F.face(hatch, hatch + 0.85, out + 0.028, 0.06, 0.82, coat([0.025, 0.025, 0.025], 'plaster')),
    ...[[-0.08, 0, 0, 0.9], [0.85, 0.93, 0, 0.9], [0, 0.85, 0.82, 0.9]].flatMap(([d0, d1, y0, y1]) => F.block(hatch + d0, hatch + d1, out + 0.02, out + 0.17, y0, y1, lining)),
    ...F.block(hatch - 0.1, hatch + 0.95, out + 0.02, out + 0.21, -0.02, 0.07, coat([0.5, 0.48, 0.44], 'plaster')),
    ...F.block(hatch - 0.1, hatch + 0.95, out + 0.02, out + 0.2, 0.9, 0.93, coat(shade(color, 0.8), 'timber')),
  ];
  const drum = pot === undefined ? [] : [0.31, 0.47].flatMap((y) => { const [x, , z] = F.at(pot, out + 0.4, 0); return lyingTire([x, y, z], [0.38, 0.06, 0.05], light); });
  const tails = brackets.flatMap((s) => [
    ...F.block(s - 0.04, s + 0.04, 0.03, 0.5, high - 0.12, high - 0.02, white),
    ...(light ? [] : F.bar([[s, out + 0.03, high - 0.36, 0.022], [s, 0.4, high - 0.11, 0.022]], 4, white)),
  ]);
  return [...wall, ...posts, ...glazed, ...entry, ...(rack === undefined ? [] : ladder(F, rack, out, seed, light)), ...arrows, ...small, ...box, ...drawing, ...metering, ...opening, ...drum, ...tails,
    ...(motif === undefined ? [] : rosette(F, motif, 1.65, 0.5, out + 0.045, light))];
};

// The eave of the gable of thin corrugated sheet that already roofs the hut: the sheet ends in waves over its edge, and
// the purlin and rafter tails under it. eave is how far it reaches past the wall, on a fall of one third of that.
const fringe = ({ path: [a, b], tall = 2.55, eave = 0.7, seed = 1, bare = false, light = false }) => {
  if (light) return [];
  const F = front(a, b);
  const roof = (out) => tall + ((eave - out) * 0.7) / 3;
  const n = Math.max(1, Math.round(F.long / 0.06));
  const wave = (s) => 0.004 + 0.016 * (1 - Math.cos((s / 0.36) * Math.PI * 2));
  const [origin, along] = [F.at(0, 0, 0), F.at(1, 0, 0)];
  const facing = (s) => {
    const climb = 0.016 * ((Math.PI * 2) / 0.36) * Math.sin((s / 0.36) * Math.PI * 2);
    return unit([0, 1, 2].map((k) => (k === 1 ? 1 : 0) - climb * (along[k] - origin[k])));
  };
  const sheets = list(n, (i) => {
    const [p, q] = [(i * F.long) / n, ((i + 1) * F.long) / n];
    const lot = Math.floor(p / 1.1);
    const color = shade([0.62, 0.61, 0.57], 0.85 + 0.2 * luck(seed + lot, 661) - 0.2 * Math.max(0, drift(p * 2.4, seed) - 0.6));
    const [head, lip] = [eave - 0.24, eave + 0.015 + 0.03 * (luck(seed + lot, 662) - 0.5)];
    return [
      ...rounded(quad(F.at(p, head, roof(head) + wave(p)), F.at(q, head, roof(head) + wave(q)), F.at(q, lip, roof(lip) + wave(q)), F.at(p, lip, roof(lip) + wave(p)), coat(color, 'plaster')), [p, q, q, p].map(facing)),
      ...quad(F.at(p, lip, roof(lip) + wave(p) - 0.014), F.at(q, lip, roof(lip) + wave(q) - 0.014), F.at(q, lip, roof(lip) + wave(q)), F.at(p, lip, roof(lip) + wave(p)), coat(shade(color, 0.75), 'plaster')),
    ];
  });
  const wood = coat([0.25, 0.22, 0.18], 'timber');
  const tails = list(Math.floor(F.long / 0.8) + 1, (i) => {
    const s = Math.min(F.long - 0.05, 0.05 + i * 0.8);
    return F.bar([[s, 0, roof(0) - 0.05, 0.032], [s, eave - 0.1, roof(eave - 0.1) - 0.04, 0.028]], 4, wood);
  });
  // bare is the sheet's edge alone, where no wall stands under it to carry timber.
  return bare ? sheets : [...sheets, ...tails, ...F.block(0, F.long, 0.02, 0.09, roof(0.09) - 0.1, roof(0.09) - 0.015, wood)];
};

// A tire laid flat and painted, as a ring of rounded section.
const lyingTire = ([x, y, z], color, light) => {
  const [around, over] = light ? [8, 4] : [48, 18];
  const at = (i, j) => {
    const [turn, roll] = [(i / around) * Math.PI * 2, (j / over) * Math.PI * 2];
    const r = 0.25 + 0.075 * Math.cos(roll);
    return [x + r * Math.cos(turn), y + 0.085 * Math.sin(roll), z + r * Math.sin(turn)];
  };
  const normal = (i, j) => {
    const [turn, roll] = [(i / around) * Math.PI * 2, (j / over) * Math.PI * 2];
    return [Math.cos(roll) * Math.cos(turn), Math.sin(roll), Math.cos(roll) * Math.sin(turn)];
  };
  // Going round the ring the noise is read on a circle, so that it closes on itself.
  const tone = (i, j) => {
    const turn = (i / around) * Math.PI * 2;
    const worn = ramp(0.55, 0.85, drift(x + 2.5 * Math.cos(turn), z + 2.5 * Math.sin(turn) + 0.9 * Math.cos((j / over) * Math.PI * 2)));
    return mix(shade(color, 0.92), [0.12, 0.11, 0.1], 0.7 * worn);
  };
  return list(around, (i) => list(over, (j) => {
    const corners = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
    return rounded(tinted(corners.map(([u, v]) => at(u, v)), corners.map(([u, v]) => tone(u, v)), 'plaster'), corners.map(([u, v]) => normal(u, v)));
  }));
};

// A pointed leaf from base, folded along its midrib: turn is the way it grows and lift what it climbs or hangs.
export const blade = ([x, y, z], turn, long, lift, green) => {
  const way = (t, side, up) => [x + long * t * Math.cos(turn) - side * Math.sin(turn), y + up, z + long * t * Math.sin(turn) + side * Math.cos(turn)];
  const [foot, mid, tip] = [way(0, 0, 0), way(0.5, 0, lift * 0.6), way(1, 0, lift * 0.7)];
  return [-1, 1].flatMap((side) => {
    const coat = plain(shade(green, side < 0 ? 0.88 : 1.08));
    const [low, high] = [way(0.28, side * long * 0.2, lift * 0.5 + 0.012), way(0.65, side * long * 0.19, lift * 0.8 + 0.014)];
    return [...tri(foot, low, mid, coat), ...tri(mid, low, high, coat), ...tri(mid, high, tip, coat)];
  });
};

// The raised edge of the hut's ground along the walk: short lengths of cast curb, grass behind them and painted tires
// planted up.
const edging = ({ path: [a, b], tires = [], stack, bushes = [], seed = 5, light = false }) => {
  const F = front(a, b);
  const n = Math.max(1, Math.round(F.long / 1.2));
  const curb = list(n, (i) => F.block((i * F.long) / n + 0.008, ((i + 1) * F.long) / n - 0.008, -0.09, 0.07 + 0.012 * luck(seed + i, 671), -0.05, 0.3 + 0.03 * luck(seed + i, 672), coat(shade([0.62, 0.6, 0.55], 0.85 + 0.25 * luck(seed + i, 673)), 'concrete')));
  const soil = quad(F.at(0, -0.09, 0.24), F.at(F.long, -0.09, 0.24), F.at(F.long, -0.9, 0.22), F.at(0, -0.9, 0.22), coat([0.4, 0.33, 0.23], 'concrete'));
  const grass = light ? [] : tufts(F, -0.85, -0.14, 45, seed, 0.22, 0.9);
  const paints = [[0.62, 0.12, 0.16], [0.16, 0.5, 0.3], [0.68, 0.2, 0.34]];
  const planters = tires.flatMap((s, i) => {
    const [x, , z] = F.at(s, -0.45, 0);
    const stack = list(2, (k) => lyingTire([x, 0.34 + k * 0.17, z], paints[(i + k) % 3], light));
    const leaves = list(light ? 8 : 110, (k) => {
      const turn = luck(seed + k, 674 + i) * Math.PI * 2;
      const near = 0.17 * Math.sqrt(luck(seed + k, 675));
      const base = [x + near * Math.cos(turn), 0.5 + 0.3 * luck(seed + k, 676 + i), z + near * Math.sin(turn)];
      const green = shade([0.16, 0.33, 0.1], 0.7 + 0.8 * luck(seed + k, 677));
      return blade(base, turn, 0.09 + 0.07 * luck(seed + k, 679), 0.07 - 0.11 * luck(seed + k, 680), green);
    });
    return [...stack, ...leaves];
  });
  const pile = stack === undefined ? [] : (() => {
    const [x, , z] = F.at(stack, -0.45, 0);
    return [0, 1, 2].flatMap((k) => lyingTire([x, 0.34 + k * 0.17, z], k === 1 ? paints[1] : paints[2], light));
  })();
  const shrubs = bushes.flatMap((s, i) => {
    const [x, , z] = F.at(s, -0.5, 0);
    return list(light ? 14 : 240, (k) => {
      const turn = luck(seed + k, 731 + i) * Math.PI * 2;
      const up = luck(seed + k, 732 + i);
      const near = (0.08 + 0.2 * Math.sin(up * Math.PI * 0.9)) * Math.sqrt(luck(seed + k, 733));
      return blade([x + near * Math.cos(turn), 0.26 + 0.7 * up, z + near * Math.sin(turn)], turn, 0.08 + 0.08 * luck(seed + k, 734), 0.06 - 0.1 * luck(seed + k, 735), shade([0.15, 0.31, 0.1], 0.65 + 0.8 * luck(seed + k, 736)));
    });
  });
  return [...curb, ...soil, ...grass, ...planters, ...pile, ...shrubs];
};

// The porch at the end of the hut: posts along the street, across its end and along the sea side, a rail on the last two. deep is from the street's line to the sea's, toward the right of the walk from a to b.
const hutporch = ({ path: [a, b], deep = 4.6, tall = 2.55, seed = 1, light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const white = [0.84, 0.83, 0.78];
  const stands = [[0.08, -0.08], [L / 2, -0.08], [L - 0.08, -0.08], [L - 0.08, -deep / 2], [L - 0.08, -deep + 0.08], [L / 2, -deep + 0.08], [0.08, -deep + 0.08]];
  const posts = stands.flatMap(([s, out], i) => [
    ...F.block(s - 0.05, s + 0.05, out - 0.05, out + 0.05, -0.05, tall - 0.05, coat(shade(white, 0.9 + 0.12 * luck(seed + i, 691)), 'plaster')),
    ...(light ? [] : F.block(s - 0.08, s + 0.08, out - 0.08, out + 0.08, -0.05, 0.09, coat([0.5, 0.48, 0.44], 'plaster'))),
  ]);
  const beam = coat(shade(white, 0.86), 'timber');
  // Under the eaves of the porch's own gable, which comes down to tall at its two ends.
  const beams = [[0, L, -0.12, -0.04], [0, L, -deep + 0.04, -deep + 0.12], [L - 0.12, L - 0.04, -deep + 0.08, -0.08]].flatMap(([s0, s1, o0, o1]) => F.block(s0, s1, o0, o1, tall - 0.14, tall - 0.03, beam));
  const wood = coat(shade(white, 0.8), 'timber');
  // The street side stays open, where one steps in.
  const rails = light ? [] : [
    ...F.block(L - 0.11, L - 0.05, -deep + 0.08, -0.08, 0.86, 0.93, wood), ...F.block(0.08, L - 0.08, -deep + 0.05, -deep + 0.11, 0.86, 0.93, wood),
    ...list(8, (i) => F.block(((i + 1) * L) / 9 - 0.02, ((i + 1) * L) / 9 + 0.02, -deep + 0.06, -deep + 0.1, 0, 0.86, wood)),
  ];
  return [...posts, ...beams, ...rails];
};

// A round table of the kind set out under a porch, on a foot.
const cafetable = ({ path: [[x, z]], color = [0.68, 0.08, 0.06], light = false }) => {
  const paint = coat(color, 'timber');
  const sides = light ? 6 : 24;
  return [
    ...rod([[x, 0.69, z, 0.42], [x, 0.73, z, 0.42]], sides, paint),
    ...list(sides, (k) => {
      const rim = (j) => [x + 0.42 * Math.cos((j / sides) * Math.PI * 2), 0.73, z + 0.42 * Math.sin((j / sides) * Math.PI * 2)];
      return tri([x, 0.73, z], rim(k), rim(k + 1), paint);
    }),
    ...rod([[x, 0, z, 0.035], [x, 0.69, z, 0.035]], light ? 4 : 10, paint),
    ...rod([[x, -0.05, z, 0.24], [x, 0.04, z, 0.2]], sides, paint),
  ];
};

// A low bench of painted boards on two feet.
const lowbench = ({ path: [a, b], color = [0.12, 0.4, 0.46], light = false }) => {
  const F = front(a, b);
  const paint = coat(color, 'timber');
  return [
    ...list(light ? 1 : 3, (i) => {
      const wide = 0.36 / (light ? 1 : 3);
      return F.block(0, F.long, -0.18 + i * wide + 0.004, -0.18 + (i + 1) * wide - 0.004, 0.4, 0.45, paint);
    }),
    ...[0.1, F.long - 0.18].flatMap((s) => F.block(s, s + 0.08, -0.15, 0.15, -0.05, 0.4, coat(shade(color, 0.75), 'timber'))),
  ];
};

// The street's poles and their wires as detail.js makes them; from afar a pole is its shaft and two arms, and of the
// wires only the bare conductors are left.
const yardpole = (item) => {
  const { path: [[x, z]], tilt: [dx, dz] = [0, 0], tall = 9.4, turn = 0, wood, crossarms = true, foot = 0, footTone, tone = wood ? [0.4, 0.34, 0.26] : [0.72, 0.7, 0.64] } = item;
  if (!item.light) return DETAIL.pylon(item);
  const at = (y) => [x + dx * Math.max(0, y), y, z + dz * Math.max(0, y)];
  const [u, v] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return [
    ...(foot ? rod([[...at(-0.4), 0.19], [...at(foot), 0.17]], 5, coat(footTone, 'timber')) : []),
    ...rod([[...at(foot || -0.4), 0.17], [...at(tall), 0.11]], 5, coat(tone, 'timber')),
    ...(crossarms ? [tall - 0.25, tall - 1.4] : []).flatMap((y) => {
      const [px, , pz] = at(y);
      return rod([[px - u * 0.85, y, pz - v * 0.85, 0.06], [px + u * 0.85, y, pz + v * 0.85, 0.06]], 4, coat([0.4, 0.35, 0.27], 'timber'));
    }),
  ];
};
const lines = (item) => DETAIL.wiring(item.light ? { ...item, strands: 8 } : item);

export const BOATYARD = { tinwall, plasterwall, leanto, benches, boardwall, fringe, edging, hutporch, cafetable, lowbench, yardpole, lines };
export const BOATYARD_LIGHTENS = Object.keys(BOATYARD);
