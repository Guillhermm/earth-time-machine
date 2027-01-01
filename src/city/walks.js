// The map lays a sidewalk along both sides of every road, 25 cm up so that the terrain cannot swallow it, which also
// lifts it over the ground a modeled street lays. Where such ground is, the map's sidewalk is cut out square across, and
// what remains ends in a short ramp that goes down into the soil.
export const SIDE = 1.8;
const CLEAR = 0.3;
const RAMP = 0.7;
// Stretches of sidewalk shorter than these are leftovers that would lie about as loose slabs.
const GAP = 6;
const CELL = 16;

// The floor of one modeled place as triangles on the plan of the city, six numbers each.
export const coverage = (mesh, { x, z, turn = 0 }) => {
  const points = mesh.points ?? mesh;
  const order = mesh.order ?? { length: points.length / 10 };
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const out = [];
  for (let t = 0; t < order.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const at = (mesh.order ? order[t + k] : t + k) * 10;
      out.push(x + c * points[at] - s * points[at + 2], z + s * points[at] + c * points[at + 2]);
    }
  }
  return out;
};

const cellsUnder = (x0, z0, x1, z1, visit) => {
  for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) visit(j * 65536 + i);
  }
};

const clip = (ring, keep) => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length];
  const [da, db] = [keep(a), keep(b)];
  return [...(da >= 0 ? [a] : []), ...(da * db < 0 ? [[a[0] + (b[0] - a[0]) * (da / (da - db)), a[1] + (b[1] - a[1]) * (da / (da - db))]] : [])];
});

// A row's width in centimeters without the mark of the highway (tools/mark_highway.py), for all that goes by its width.
export const broadOf = (code) => (code % 100 >= 2 ? code - 2 : code);

// Rows are those of roads.bin: two ends, width and year. Returns the rows whose sidewalk the map must no longer draw, and
// the pieces drawn in their place, eight numbers each: ends and width and year as the rows have them, in shares of one,
// then whether each end goes down into the soil.
export const cutWalks = (roads, { width, depth }, triangles, noSidewalk = []) => {
  const [sx, sz] = [width / 65535, depth / 65535];
  const bins = new Map();
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (let t = 0; t < triangles.length; t += 6) {
    const xs = [triangles[t], triangles[t + 2], triangles[t + 4]];
    const zs = [triangles[t + 1], triangles[t + 3], triangles[t + 5]];
    const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    box.forEach((v, i) => { bounds[i] = i < 2 ? Math.min(bounds[i], v) : Math.max(bounds[i], v); });
    cellsUnder(...box, (cell) => (bins.get(cell) ?? bins.set(cell, []).get(cell)).push(t));
  }

  const blocked = (k) => {
    const [ax, az, bx, bz] = [roads[k] * sx, roads[k + 1] * sz, roads[k + 2] * sx, roads[k + 3] * sz];
    const half = broadOf(roads[k + 4]) / 200 + SIDE + CLEAR;
    const box = [Math.min(ax, bx) - half, Math.min(az, bz) - half, Math.max(ax, bx) + half, Math.max(az, bz) + half];
    if (box[0] > bounds[2] || box[2] < bounds[0] || box[1] > bounds[3] || box[3] < bounds[1]) return null;
    const long = Math.hypot(bx - ax, bz - az);
    if (!long) return null;
    const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
    const near = new Set();
    cellsUnder(...box, (cell) => bins.get(cell)?.forEach((t) => near.add(t)));
    const spans = [...near].flatMap((t) => {
      const ring = [0, 2, 4].map((i) => {
        const [px, pz] = [triangles[t + i] - ax, triangles[t + i + 1] - az];
        return [px * dx + pz * dz, pz * dx - px * dz];
      });
      const [u, v, w] = ring;
      // A wall or an edge has no area on the plan and covers no ground.
      if (Math.abs((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])) < 1e-4) return [];
      const along = clip(clip(ring, (p) => p[1] + half), (p) => half - p[1]).map((p) => p[0]);
      const [from, to] = [Math.min(...along) - CLEAR, Math.max(...along) + CLEAR];
      return along.length && to > 0 && from < long ? [[Math.max(0, from), Math.min(long, to)]] : [];
    }).sort((a, b) => a[0] - b[0]);
    if (!spans.length) return null;
    const merged = [spans[0]];
    spans.slice(1).forEach(([from, to]) => {
      const last = merged.at(-1);
      if (from - last[1] < GAP) last[1] = Math.max(last[1], to);
      else merged.push([from, to]);
    });
    const edges = [0, ...merged.flat(), long];
    const kept = Array.from({ length: edges.length / 2 }, (_, i) => [edges[2 * i], edges[2 * i + 1]]).filter(([from, to]) => to - from > 0.01);
    return { long, kept };
  };

  const cuts = new Map();
  for (let k = 0; k < roads.length; k += 6) {
    const cut = blocked(k);
    if (cut) cuts.set(k, cut);
  }

  const node = (k, end) => roads[k + 2 * end] * 65536 + roads[k + 2 * end + 1];
  const joined = new Map();
  for (let k = 0; k < roads.length; k += 6) {
    for (let end = 0; end < 2; end++) {
      const at = node(k, end);
      if (!joined.has(at)) joined.set(at, []);
      joined.get(at).push(k);
    }
  }
  // The ends of its row that a piece reaches, as the points it shares with other roads.
  const touches = (k, [from, to]) => [...(from === 0 ? [node(k, 0)] : []), ...(to === cuts.get(k).long ? [node(k, 1)] : [])];
  const pieces = [...cuts].flatMap(([k, { kept }]) => kept.map((span) => ({ k, span })));
  const at = new Map();
  pieces.forEach((piece) => touches(piece.k, piece.span).forEach((p) => (at.get(p) ?? at.set(p, []).get(p)).push(piece)));
  const seen = new Set();
  pieces.forEach((first) => {
    if (seen.has(first)) return;
    seen.add(first);
    const group = [first];
    let [total, open] = [0, false];
    for (let i = 0; i < group.length; i++) {
      const { k, span } = group[i];
      total += span[1] - span[0];
      touches(k, span).forEach((p) => {
        if (joined.get(p).some((other) => !cuts.has(other))) open = true;
        at.get(p).forEach((next) => {
          if (seen.has(next)) return;
          seen.add(next);
          group.push(next);
        });
      });
    }
    if (!open && total < GAP) group.forEach((piece) => { piece.gone = true; });
  });

  const goesOn = (p, k) => joined.get(p).some((other) => other !== k && (!cuts.has(other) || at.get(p)?.some((piece) => piece.k === other && !piece.gone)));
  // Where no other road meets this one the map's sidewalk simply stopped, and still does.
  const ends = (k, end) => joined.get(node(k, end)).some((other) => other !== k) && !goesOn(node(k, end), k);
  const out = pieces.filter((piece) => !piece.gone && !noSidewalk[piece.k / 6]).flatMap(({ k, span: [from, to] }) => {
    const { long } = cuts.get(k);
    const down = [from > 0 || ends(k, 0), to < long || ends(k, 1)];
    const ramp = Math.min(RAMP, (to - from) / 2);
    const [first, last] = [from + (down[0] ? ramp : 0), to - (down[1] ? ramp : 0)];
    const piece = (s0, s1, a, b) => (s1 - s0 > 0.01 ? [s0, s1].flatMap((s) => [0, 1].map((axis) => (roads[k + axis] + (roads[k + 2 + axis] - roads[k + axis]) * (s / long)) / 65535)).concat(roads[k + 4] / 65535, roads[k + 5] / 65535, a, b) : []);
    return [...(down[0] ? piece(from, first, 1, 0) : []), ...piece(first, last, 0, 0), ...(down[1] ? piece(last, to, 0, 1) : [])];
  });
  return { rows: [...cuts.keys()].map((k) => k / 6), pieces: new Float32Array(out) };
};

const standing = (laid, year) => laid.filter(({ from, to }) => year >= from && year < to);
const keyOf = (streets) => [...new Set(streets.map(({ from, to }) => `${from} ${to}`))].join();

const joined = (streets) => {
  const all = new Float64Array(streets.reduce((sum, { triangles }) => sum + triangles.length, 0));
  let at = 0;
  streets.forEach(({ triangles }) => {
    all.set(triangles, at);
    at += triangles.length;
  });
  return all;
};

// Every set of streets that stands in some year, with the ground it lays. It can only change where one appears or goes.
export const walkSets = (laid) => [...new Map([...new Set(laid.flatMap(({ from, to }) => [from, to]))]
  .map((year) => standing(laid, year))
  .filter((streets) => streets.length)
  .map((streets) => [keyOf(streets), streets]))].map(([key, streets]) => [key, joined(streets)]);

// Holds the cuts as they are made, and hands each to the GPU the first time a year asks for it. A year with no street,
// or whose cut is not made yet, has none. A cut made again, when a street has since laid its ground, frees the old one.
export const walkShelf = (laid, upload, free = () => {}) => {
  const made = new Map();
  const held = new Map();
  return {
    add: (key, cut) => {
      made.set(key, cut);
      if (!held.has(key)) return;
      free(held.get(key));
      held.delete(key);
    },
    in: (year) => {
      const key = keyOf(standing(laid, year));
      if (!held.has(key)) {
        if (!made.has(key)) return null;
        held.set(key, upload(made.get(key)));
      }
      return held.get(key);
    },
  };
};
