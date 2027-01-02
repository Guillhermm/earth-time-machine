// The fences and garden walls along the seafront road. Every piece is made on both faces and closed at its ends, since a
// passer sees it from either side. path runs along the middle of the fence.
import { coat, front, luck, shade, tinted } from './detail.js';
import { aim, leaflet } from './galhetas.js';
import { drift, mix, ramp, steelLeaf, toneOf, washed } from './lane.js';
import { blade, script } from './boatyard.js';
import { coping, render } from './seafront.js';
import { plain, quad, rod } from './shapes.js';

const DUST = [0.47, 0.42, 0.33];
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// The two faces of a line: each is a front whose out is its own side.
const faces = (a, b) => [front(a, b), front(b, a)];

// A creeper come over the top from behind, in clumps with bare wall between them: a mound of leaves on the crest and
// bent stems of uneven length that hang down either face, their leaves hanging with them.
const creeper = (F, high, thick, seed, light) => {
  if (light) return [];
  const [x0, , z0] = F.at(0, 0, 0);
  const [x1, , z1] = F.at(1, 0, 0);
  const along = [x1 - x0, z1 - z0];
  const normal = [along[1], -along[0]];
  const turned = (a, n) => Math.atan2(along[1] * a + normal[1] * n, along[0] * a + normal[0] * n);
  const leaf = (foot, n, rise, turn) => {
    const size = 0.05 + 0.08 * luck(n, 716);
    const green = shade([0.17, 0.32, 0.1], 0.65 + 0.85 * luck(n, 709));
    return leaflet(foot, aim(turn, rise), aim(turn + Math.PI / 2, (luck(n, 718) - 0.5) * 1.1), size, size * 0.44, plain(green));
  };
  return list(Math.ceil(F.long / 0.8), (i) => {
    const lush = ramp(0.35, 0.72, drift((i * 0.8) * 0.6 + seed, seed));
    if (lush <= 0.05) return [];
    const n = seed * 131 + i * 997;
    const middle = Math.min(F.long - 0.2, Math.max(0.2, i * 0.8 + 0.6 * luck(n, 1)));
    const within = (s) => Math.min(F.long, Math.max(0, s));
    const mound = list(Math.round(50 + 90 * lush), (k) => {
      const m = n + k * 7;
      const off = luck(m, 2) + luck(m, 3) - 1;
      const foot = F.at(within(middle + 0.55 * off), (luck(m, 4) - 0.5) * (thick + 0.22), high + 0.03 + 0.24 * lush * (1 - Math.abs(off)) * luck(m, 5));
      return leaf(foot, m, -0.7 + 1.1 * luck(m, 6), luck(m, 7) * Math.PI * 2);
    });
    const trails = list(Math.round(3 + 7 * lush), (t) => {
      const m = n + t * 53;
      const side = luck(m, 8) < 0.5 ? -1 : 1;
      const drop = 0.14 + 0.85 * lush * luck(m, 9) ** 1.6;
      let s = middle + 0.75 * (luck(m, 10) - 0.5);
      const points = [[within(s), 0, high + 0.06], [within(s), side * (thick / 2 + 0.05), high + 0.01]];
      for (let k = 1; k <= 4; k++) {
        s += 0.15 * (luck(m + k, 11) - 0.5);
        points.push([within(s), side * (thick / 2 + 0.035 + 0.06 * luck(m + k, 12)), high - (drop * (k + 0.5 * (luck(m + k, 13) - 0.5))) / 4]);
      }
      const stem = F.bar(points.map(([a, out, up], k) => [a, out, up, 0.006 - 0.0007 * k]), 4, coat([0.22, 0.18, 0.12], 'timber'));
      const count = Math.round(5 + drop * 26);
      const leaves = list(count, (k) => {
        const l = m * 3 + k;
        const at = ((k + luck(l, 14)) / count) * (points.length - 1);
        const p = Math.min(points.length - 2, Math.floor(at));
        const [a, out, up] = points[p].map((v, q) => v + (points[p + 1][q] - v) * (at - p));
        // Each leaf stands off its stem on a stalk of its own, so that no trail reads as beads on a string.
        const foot = F.at(a + 0.1 * (luck(l, 17) - 0.5), out + side * 0.05 * luck(l, 19), up + 0.07 * (luck(l, 20) - 0.5));
        return leaf(foot, l, -1.35 + 1.3 * luck(l, 15), turned((luck(l, 16) - 0.5) * 2.6, side * 0.5));
      });
      return [...stem, ...leaves];
    });
    return [...mound, ...trails];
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

// A masonry wall painted on both faces: the sun has faded it unevenly and the foot is darker where it is splashed. A cast
// coping caps it, unless cap is false: then the paint goes over a top that is not quite level. pale is a stretch painted
// another color, [from, to, color], which the shader marks with upright grime; runs are pale ones near the foot of the whole
// wall; piers stiffens it every few meters.
const gardenwall = ({ path: [a, b], high = 2.1, thick = 0.17, color, pale, cap = true, runs = false, piers = false, seed = 1, light = false }) => {
  const [F, back] = faces(a, b);
  const top = (s) => (cap || light ? high : high + 0.03 * (drift(s * 1.4 + seed, seed) - 0.5) + 0.008 * (drift(s * 6, seed + 3) - 0.5));
  const side = (G, n, turned) => {
    const own = toneOf(color, { high: () => high, seed: seed + n, foot: 0.8, top: 0.5 });
    const tone = (along, y, painted) => {
      const s = turned ? F.long - along : along;
      const base = painted ? pale[2] : own(along, y);
      // Small worn patches, broken by a finer grain so that no edge of one is round or soft.
      const faded = mix(base, [0.86, 0.8, 0.74], 0.2 * ramp(0.62, 0.8, drift(s * 2.3 + seed + n, y * 2.9)) * (0.3 + 1.4 * drift(s * 7 + n, y * 8)));
      const streak = ramp(0.58, 0.8, drift(s * 11 + seed, y * 0.35));
      const marked = runs && !painted ? mix(faded, [0.88, 0.8, 0.6], 0.65 * streak * ramp(1.1, 0.35, y)) : faded;
      const edge = 0.26 + 0.14 * drift(s * 2.3, seed + n);
      // The splash is of the paint's own shade, but on the pale stretch it is the walk's gray brown.
      const footed = mix(marked, painted ? [0.38, 0.34, 0.29] : shade(color, 0.55), 0.75 * ramp(edge + 0.07, edge - 0.07, y));
      return mix(footed, DUST, 0.6 * ramp(0.16, 0, y));
    };
    // Laid along G from one distance to another, so that a change of paint is a clean edge and a pier is its own face.
    const length = (from, to, out, painted) => {
      const [[x0, , z0], [x1, , z1]] = [G.at(from, 0, 0), G.at(to, 0, 0)];
      const step = light ? 2.5 : runs ? 0.07 : 0.22;
      return washed(front([x0, z0], [x1, z1]), out, (along) => top(turned ? F.long - from - along : from + along), (along, y) => tone(from + along, y, painted), { step, rise: light ? 1.2 : 0.14, low: -0.1, kind: painted ? 'grimed' : 'plaster' });
    };
    const span = pale && (turned ? [F.long - pale[1], F.long - pale[0]] : pale.slice(0, 2));
    const cuts = [0, ...(span ?? []), F.long].filter((s, i, all) => s >= 0 && s <= F.long && (!i || s - all[i - 1] > 0.05));
    const face = cuts.slice(1).flatMap((to, i) => {
      const middle = (cuts[i] + to) / 2;
      return length(cuts[i], to, thick / 2, Boolean(span) && middle > span[0] && middle < span[1]);
    });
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
  const under = (s) => (pale && s >= pale[0] && s <= pale[1] ? pale[2] : color);
  const ends = [0, F.long].flatMap((s) => quad(F.at(s, -thick / 2, -0.1), F.at(s, thick / 2, -0.1), F.at(s, thick / 2, top(s)), F.at(s, -thick / 2, top(s)), coat(shade(under(s), 0.85), 'plaster')));
  const pieces = light ? 1 : Math.ceil(F.long / 0.22);
  const head = cap ? coping(F, high - 0.01, -thick / 2 - 0.035, thick / 2 + 0.035, seed, light) : list(pieces, (i) => {
    const [p, q] = [(i * F.long) / pieces, ((i + 1) * F.long) / pieces];
    return quad(F.at(p, -thick / 2, top(p)), F.at(q, -thick / 2, top(q)), F.at(q, thick / 2, top(q)), F.at(p, thick / 2, top(p)), coat(shade(under((p + q) / 2), 0.96), 'plaster'));
  });
  return [...side(F, 0, false), ...side(back, 1, true), ...ends, ...head];
};

// A printed banner tied flat to a wall, rippling: a header of brushwork and a row of framed pictures, none of it readable.
// low and high are its edges, out how far its back stands from the path.
const banner = ({ path: [a, b], low = 0.95, high = 1.85, out = 0.1, seed = 1, light = false }) => {
  const F = front(a, b);
  const long = F.long;
  const tall = high - low;
  const billow = (s, y) => out + (light ? 0 : 0.012 + 0.008 * Math.sin((s / long) * 17 + seed) * Math.sin(((y - low) / tall) * Math.PI));
  const [across, up] = light ? [1, 1] : [24, 8];
  const cloth = list(across, (i) => list(up, (j) => {
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => [(u / across) * long, low + (v / up) * tall]);
    return tinted(corners.map(([s, y]) => F.at(s, billow(s, y), y)), corners.map(([s, y]) => shade([0.84, 0.85, 0.83], 0.92 + 0.12 * drift(s * 3 + seed, y * 4))), 'plaster');
  }));
  if (light) return cloth;
  const on = (s, y, lift = 0) => F.at(s, billow(s, y) + 0.008 + lift, y);
  // In small pieces, so that it bends with the cloth and the ripple never comes through it.
  const patch = (s0, s1, y0, y1, color, lift = 0) => {
    const [nx, ny] = [Math.ceil((s1 - s0) / 0.07), Math.ceil((y1 - y0) / 0.07)];
    return list(nx, (i) => list(ny, (j) => {
      const [p, q, u, v] = [s0 + ((s1 - s0) * i) / nx, s0 + ((s1 - s0) * (i + 1)) / nx, y0 + ((y1 - y0) * j) / ny, y0 + ((y1 - y0) * (j + 1)) / ny];
      return quad(on(p, u, lift), on(q, u, lift), on(q, v, lift), on(p, v, lift), coat(color, 'paint'));
    }));
  };
  const wide = (long - 0.16) / 5;
  const pictures = list(5, (i) => {
    const s = 0.08 + i * wide;
    const food = [[0.62, 0.34, 0.12], [0.8, 0.62, 0.2], [0.5, 0.22, 0.14], [0.72, 0.5, 0.3], [0.42, 0.36, 0.16]][(i + seed) % 5];
    const [cx, cy, r] = [s + wide / 2, low + tall * 0.28, Math.min(wide, tall * 0.4) * 0.36];
    const ground = [0.36, 0.25, 0.18];
    // Soft heaps that fade into the picture's ground, as a small print looks from the walk.
    const heap = list(3, (h) => {
      const [x, y] = [cx + r * 0.7 * (luck(seed * 31 + i * 3 + h, 743) - 0.5), cy + r * 0.5 * (luck(seed * 31 + i * 3 + h, 744) - 0.5)];
      const lit = shade(food, 0.9 + 0.5 * luck(seed + i * 3 + h, 742));
      const rim = (n) => {
        const turn = (n / 18) * Math.PI * 2;
        const reach = r * (h ? 0.65 : 1) * (0.85 + 0.3 * luck(seed * 31 + i * 19 + h * 7 + (n % 18), 741));
        return on(x + reach * Math.cos(turn), y + reach * 0.7 * Math.sin(turn), 0.006 + 0.004 * h);
      };
      const center = on(x, y, 0.008 + 0.004 * h);
      return list(18, (k) => tinted([center, rim(k), rim(k + 1), center], [lit, ground, ground, lit], 'paint'));
    });
    return [...patch(s + 0.012, s + wide - 0.012, low + tall * 0.07, low + tall * 0.5, ground), ...heap];
  });
  const heading = script((d, y) => on(d, low + tall * 0.54 + y, 0.006), 0.14, long - 0.14, tall * 0.34, seed, coat([0.14, 0.3, 0.52], 'paint'));
  const rule = patch(0.06, long - 0.06, low + tall * 0.53, low + tall * 0.555, [0.2, 0.42, 0.62]);
  const ties = [[0.025, low + 0.03], [long - 0.045, low + 0.03], [0.025, high - 0.05], [long - 0.045, high - 0.05]].flatMap(([s, y]) => patch(s, s + 0.02, y, y + 0.02, [0.3, 0.3, 0.3], 0.02));
  return [...cloth, ...pictures.flat(), ...heading, ...rule, ...ties];
};

// A board on two leaning leaves, hinged at the top, set out on the walk: painted with rounds and brushwork that say nothing.
const standee = ({ path: [a, b], floor = 0, seed = 1, light = false }) => {
  const F = front(a, b);
  const [wide, tall, spread] = [F.long, 1.05, 0.26];
  const leaf = (way) => {
    const at = (s, y, lift = 0) => F.at(s, way * (spread * (1 - y / tall) + lift), floor + y);
    const patch = (s0, s1, y0, y1, color, lift = 0) => quad(at(s0, y0, lift), at(s1, y0, lift), at(s1, y1, lift), at(s0, y1, lift), coat(color, 'paint'));
    const frame = coat([0.2, 0.18, 0.16], 'timber');
    const legs = [0, wide - 0.035].flatMap((s) => F.bar([[s + 0.017, way * spread, floor, 0.016], [s + 0.017, 0, floor + tall, 0.016]], 6, frame));
    const sheet = [...patch(0.035, wide - 0.035, 0.18, 0.56, [0.88, 0.72, 0.16]), ...patch(0.035, wide - 0.035, 0.56, tall - 0.02, [0.86, 0.85, 0.8])];
    if (light) return [...sheet, ...legs];
    const round = (s, y, r, color) => list(14, (k) => {
      const rim = (n) => at(s + r * Math.cos((n / 14) * Math.PI * 2), y + r * 0.8 * Math.sin((n / 14) * Math.PI * 2), 0.005);
      return quad(at(s, y, 0.005), rim(k), rim(k + 1), at(s, y, 0.005), coat(color, 'paint'));
    });
    return [
      ...sheet, ...legs,
      ...script((d, y) => at(d, 0.76 + y, 0.005), 0.08, wide - 0.08, 0.2, seed + way, coat([0.16, 0.24, 0.5], 'paint')),
      ...script((d, y) => at(d, 0.38 + y, 0.005), 0.1, wide - 0.1, 0.16, seed + way + 5, coat([0.56, 0.12, 0.1], 'paint')),
      ...round(wide * 0.3, 0.3, 0.085, [0.6, 0.3, 0.12]), ...round(wide * 0.68, 0.66, 0.08, [0.7, 0.42, 0.14]),
    ];
  };
  return [...leaf(1), ...leaf(-1), ...F.block(0, wide, -0.02, 0.02, floor + tall - 0.02, floor + tall + 0.015, coat([0.2, 0.18, 0.16], 'timber'))];
};

// The way in between two lengths of wall: a white faced post, a low step, a potted plant and the painted front set back
// behind them with its door.
const entrance = ({ path: [a, b], color, high = 2.6, deep = 1.5, floor = 0, seed = 1, light = false }) => {
  const F = front(a, b);
  const L = F.long;
  const paint = coat(color, 'plaster');
  const door = [L * 0.25, L * 0.25 + 0.95];
  const line = (out) => [0, L].map((s) => { const [x, , z] = F.at(s, out, 0); return [x, z]; });
  const thick = 0.17;
  const rear = front(...line(-deep));
  // The same wall seen from the yard, where distances run the other way.
  const yard = front(...line(-deep - thick).reverse());
  const tone = toneOf(color, { high: () => high, seed, foot: 0.8, top: 0.5 });
  const [sill, head] = [floor + 0.15, floor + 2.25];
  const pierced = (G, s) => washed(G, 0, () => high, tone, { holes: [{ s, wide: door[1] - door[0], low: sill, high: head }], step: light ? 2 : 0.25, rise: light ? 1.2 : 0.2, low: -0.1, kind: 'plaster' });
  const cap = coat(shade(color, 0.96), 'plaster');
  const behind = [
    ...pierced(rear, door[0]), ...pierced(yard, L - door[1]),
    ...quad(F.at(0, -deep - thick, high), F.at(L, -deep - thick, high), F.at(L, -deep, high), F.at(0, -deep, high), cap),
    ...[0, L].flatMap((s) => quad(F.at(s, -deep - thick, -0.1), F.at(s, -deep, -0.1), F.at(s, -deep, high), F.at(s, -deep - thick, high), coat(shade(color, 0.85), 'plaster'))),
  ];
  const sides = [0.005, L - 0.125].flatMap((s) => F.block(s, s + 0.12, -deep, -0.09, -0.1, high - 0.3, coat(shade(color, 0.8), 'plaster')));
  const dark = quad(F.at(door[0], -deep - 0.12, sill), F.at(door[1], -deep - 0.12, sill), F.at(door[1], -deep - 0.12, head), F.at(door[0], -deep - 0.12, head), coat([0.08, 0.06, 0.05], 'plaster'));
  const wood = coat([0.3, 0.17, 0.1], 'timber');
  const jambs = [[door[0] - 0.06, door[0], sill, head + 0.05], [door[1], door[1] + 0.06, sill, head + 0.05], [door[0], door[1], head, head + 0.06]].flatMap(([s0, s1, y0, y1]) => F.block(s0, s1, -deep - 0.12, -deep + 0.04, y0, y1, wood));
  const post = [
    ...F.block(L - 0.3, L, -0.16, 0.1, -0.05, 2.02, paint),
    ...F.block(L - 0.25, L - 0.05, 0.1, 0.114, 0.08, 1.9, coat([0.84, 0.83, 0.79], 'plaster')),
  ];
  const step = [
    ...F.block(0, L - 0.3, -0.55, 0.14, -0.05, sill, coat(shade(color, 0.72), 'concrete')),
    ...F.block(0, L, -deep, -0.55, -0.05, sill + 0.01, coat([0.56, 0.53, 0.48], 'concrete')),
  ];
  if (light) return [...behind, ...sides, ...dark, ...post, ...step];
  const [x, , z] = F.at(L - 0.65, -0.35, 0);
  const pot = rod([[x, sill, z, 0.12], [x, floor + 0.43, z, 0.17]], 14, coat([0.24, 0.24, 0.26], 'plaster'));
  const plant = list(90, (k) => {
    const turn = luck(seed + k, 751) * Math.PI * 2;
    const near = 0.12 * Math.sqrt(luck(seed + k, 752));
    return blade([x + near * Math.cos(turn), floor + 0.42 + 0.38 * luck(seed + k, 753), z + near * Math.sin(turn)], turn, 0.09 + 0.1 * luck(seed + k, 754), 0.08 - 0.12 * luck(seed + k, 755), shade([0.17, 0.34, 0.11], 0.65 + 0.8 * luck(seed + k, 756)));
  });
  return [...behind, ...sides, ...dark, ...jambs, ...post, ...step, ...pot, ...plant];
};

// What hangs on the front of a wall beside a gate: a blue box and an electricity meter with its conduit.
const wallbox = ({ path: [a, b], out = 0.085, light = false }) => {
  const F = front(a, b);
  const blue = coat([0.08, 0.2, 0.55], 'plaster');
  const cased = coat([0.66, 0.67, 0.65], 'plaster');
  const box = [...F.block(0, 0.52, out, out + 0.2, 1.5, 1.86, blue), ...F.block(-0.02, 0.54, out, out + 0.23, 1.86, 1.9, coat([0.06, 0.15, 0.42], 'plaster'))];
  const meter = [...F.block(0.85, 1.15, out, out + 0.13, 1.25, 1.72, cased), ...F.block(0.83, 1.17, out, out + 0.16, 1.72, 1.76, coat([0.52, 0.53, 0.5], 'plaster'))];
  if (light) return [...box, ...meter];
  return [
    ...box, ...meter,
    ...F.face(0.91, 1.09, out + 0.132, 1.45, 1.62, coat([0.07, 0.09, 0.11], 'glass')),
    ...F.bar([[1, out + 0.05, 1.76, 0.022], [1, out + 0.05, 2.5, 0.022]], 8, coat([0.45, 0.45, 0.45], 'plaster')),
    ...F.bar([[1, out + 0.04, 1.25, 0.016], [1, out + 0.03, 0.05, 0.016]], 6, coat([0.4, 0.4, 0.4], 'plaster')),
  ];
};

// A wall of old rendered block, gray with weather, under the same coping, the creeper over it. Its path may bend: the
// faces and the coping are mitered there and run on, with no end shown.
const blockwall = ({ path, high = 2.1, color = [0.6, 0.58, 0.54], seed = 1, light = false }) => {
  const thick = 0.17;
  const runs = path.slice(1).map((b, i) => front(path[i], b));
  // A front's street side, as a step in the ground plane.
  const normal = (F) => { const [x0, , z0] = F.at(0, 0, 0); const [x1, , z1] = F.at(0, 1, 0); return [x1 - x0, z1 - z0]; };
  const miters = path.map((_, i) => {
    const [p, q] = [normal(runs[Math.max(0, i - 1)]), normal(runs[Math.min(runs.length - 1, i)])];
    const k = 1 + p[0] * q[0] + p[1] * q[1];
    return [(p[0] + q[0]) / k, (p[1] + q[1]) / k];
  });
  const beside = (i, out) => [path[i][0] + miters[i][0] * out, path[i][1] + miters[i][1] * out];
  const reached = runs.reduce((sums, F) => [...sums, sums.at(-1) + F.long], [0]);
  const total = reached.at(-1);
  const faced = (out, turned, own) => {
    let from = 0;
    const order = runs.map((_, i) => i);
    return (turned ? order.reverse() : order).flatMap((i) => {
      const [a, b] = [beside(i, out), beside(i + 1, out)];
      const F = turned ? front(b, a) : front(a, b);
      const made = render(F, high, 0, color, own, light, { from, ends: false });
      from += F.long;
      return made;
    });
  };
  const ends = [0, path.length - 1].flatMap((i) => {
    const [[x0, z0], [x1, z1]] = [beside(i, -thick / 2), beside(i, thick / 2)];
    return quad([x0, -0.1, z0], [x1, -0.1, z1], [x1, high, z1], [x0, high, z0], coat(shade(color, 0.85), 'plaster'));
  });
  // The cross section of the wall at a distance along it, out to one side.
  const section = (t, out) => {
    const at = reached.findIndex((r) => Math.abs(r - t) < 1e-6);
    if (at >= 0) return beside(at, out);
    const i = reached.findIndex((r) => r > t) - 1;
    const [x, , z] = runs[i].at(t - reached[i], out, 0);
    return [x, z];
  };
  // A length of anything laid along the wall, cut where the wall bends.
  const laid = (t0, t1, o0, o1, y0, y1, paint) => {
    const cuts = [t0, ...reached.filter((r) => r > t0 + 1e-6 && r < t1 - 1e-6), t1];
    return cuts.slice(1).flatMap((q, i) => {
      const [a, b, c, d] = [section(cuts[i], o0), section(cuts[i], o1), section(q, o0), section(q, o1)];
      const v = ([x, z], y) => [x, y, z];
      return [
        ...quad(v(a, y1), v(b, y1), v(d, y1), v(c, y1), paint), ...quad(v(a, y0), v(c, y0), v(d, y0), v(b, y0), paint),
        ...quad(v(b, y0), v(d, y0), v(d, y1), v(b, y1), paint), ...quad(v(a, y0), v(a, y1), v(c, y1), v(c, y0), paint),
        ...(cuts[i] === t0 ? quad(v(a, y0), v(b, y0), v(b, y1), v(a, y1), paint) : []),
        ...(q === t1 ? quad(v(c, y0), v(c, y1), v(d, y1), v(d, y0), paint) : []),
      ];
    });
  };
  const run = light ? total : 1.2;
  const half = thick / 2 + 0.035;
  const coped = list(Math.ceil(total / run), (i) => {
    const [t0, t1] = [i * run, Math.min(total, (i + 1) * run) - (light ? 0 : 0.007)];
    const sit = high - 0.01 + 0.008 * luck(seed + i, 523);
    const cast = coat(shade([0.6, 0.57, 0.52], 0.86 + 0.22 * luck(seed + i, 524)), 'plaster');
    const lip = coat([0.3, 0.28, 0.25], 'plaster');
    const drips = light ? [] : [...laid(t0, t1, half - 0.03, half - 0.015, sit - 0.018, sit, lip), ...laid(t0, t1, -half + 0.015, -half + 0.03, sit - 0.018, sit, lip)];
    const joint = light || t1 > total - 0.008 ? [] : laid(t1, t1 + 0.007, -half + 0.002, half - 0.004, sit, sit + 0.08, coat([0.36, 0.33, 0.29], 'plaster'));
    return [...laid(t0, t1, -half, half, sit, sit + 0.08, cast), ...drips, ...joint];
  });
  const grown = runs.flatMap((F, i) => creeper(F, high + 0.07, thick, seed + 3 + i * 17, light));
  return [...faced(thick / 2, false, seed), ...faced(-thick / 2, true, seed + 11), ...ends, ...coped, ...grown];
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

export const FENCES = { paling, gardenwall, blockwall, ribgate, banner, standee, entrance, wallbox };
export const FENCES_LIGHTENS = Object.keys(FENCES);
