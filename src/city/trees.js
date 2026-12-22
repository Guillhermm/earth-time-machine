import { hash } from './palms.js';

// A broad-leaved tree seen from nearby: a trunk with its branches, and sprigs of leaves on flat cards.
// LEAFY_VERTEX puts the cards in place, so one mesh serves every kind of tree.
const TURN = Math.PI * (3 - Math.sqrt(5));
const FORKS = 5;

export const limb = (path, sides) => {
  const ring = ([x, y, z, r], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const ahead = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(...ahead);
    const [dx, dy, dz] = ahead.map((v) => v / long);
    const flat = Math.hypot(dy, dx);
    const u = flat > 1e-6 ? [dy / flat, -dx / flat, 0] : [1, 0, 0];
    const v = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = ((k % sides) / sides) * Math.PI * 2;
      const n = u.map((c, j) => c * Math.cos(t) + v[j] * Math.sin(t));
      return [x + n[0] * r, y + n[1] * r, z + n[2] * r, ...n, 0, r, 0];
    });
  };
  const rings = path.map(ring);
  return rings.slice(1).flatMap((b, i) => Array.from({ length: sides }, (_, k) => [rings[i][k], b[k], rings[i][k + 1], rings[i][k + 1], b[k], b[k + 1]])).flat(2);
};

// Nine numbers per corner. Wood: place, normal, then 0, the radius there and 0. Cards: corner from -1 to 1 and index, a direction, then 1 and two numbers of its own.
export const leafyMesh = (cards, sides) => {
  const wood = [
    ...limb([[0, -0.04, 0, 0.1], [0, 0.04, 0, 0.066], [0.02, 0.34, 0, 0.05], [0, 0.66, 0, 0.02]], sides),
    ...Array.from({ length: FORKS }, (_, k) => {
      const [c, s] = [Math.cos((k * Math.PI * 2) / FORKS), Math.sin((k * Math.PI * 2) / FORKS)];
      return limb([[0, 0.3 + 0.03 * (k % 3), 0, 0.034], [c * 0.2, 0.46, s * 0.2, 0.024], [c * 0.46, 0.6, s * 0.46, 0.01]], Math.max(3, sides - 3));
    }).flat(),
  ];
  const leaves = Array.from({ length: cards }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / cards;
    const r = Math.sqrt(1 - y * y);
    const own = [Math.cos(i * TURN) * r, y, Math.sin(i * TURN) * r, 1, (i * 0.618034) % 1, (i * 0.754878) % 1];
    return [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [u, v, i, ...own]);
  }).flat();
  return new Float32Array([...wood, ...leaves]);
};

const CELL = 8;

// Cells of the planting grid whose tree would stand in a river (255) or in a street or house (128).
// Cells of a mapped forest hold WOODS, below anything else, so a road or a house in it still keeps its trees off.
export const WOODS = 40;
// Where the tree of a cell of the planting grid stands.
const planting = (i, j) => [(i + 0.15 + 0.7 * hash(i, j, 1)) * CELL, (j + 0.15 + 0.7 * hash(i, j, 2)) * CELL];
export const takenCells = ({ width, depth, buildings, roads, streams, clear = [], woods = [] }) => {
  const [cols, rows] = [Math.ceil(width / CELL), Math.ceil(depth / CELL)];
  const cells = new Uint8Array(cols * rows);
  const [sx, sz] = [width / 65535, depth / 65535];
  const mark = (x0, z0, x1, z1, value, covers) => {
    for (let j = Math.max(0, Math.floor(z0 / CELL)); j <= Math.min(rows - 1, Math.floor(z1 / CELL)); j++) {
      for (let i = Math.max(0, Math.floor(x0 / CELL)); i <= Math.min(cols - 1, Math.floor(x1 / CELL)); i++) {
        if (cells[j * cols + i] < value && covers(...planting(i, j))) cells[j * cols + i] = value;
      }
    }
  };
  woods.forEach((rings) => {
    const all = rings.flat();
    const inside = (x, z) => rings.reduce((odd, ring) => ring.reduce((o, [ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length];
      return (az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !o : o;
    }, odd), false);
    mark(Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1])), WOODS, inside);
  });
  [[roads, 128, 1], [streams, 255, 0.8]].forEach(([ways, value, rim]) => {
    for (let k = 0; k < ways.length; k += 6) {
      const [ax, az, bx, bz, r] = [ways[k] * sx, ways[k + 1] * sz, ways[k + 2] * sx, ways[k + 3] * sz, ways[k + 4] / 200 + rim];
      const [dx, dz] = [bx - ax, bz - az];
      const size = dx * dx + dz * dz || 1;
      mark(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, value, (x, z) => {
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / size));
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < r;
      });
    }
  });
  for (let k = 0; k < buildings.length; k += 8) {
    const [cx, cz, r] = [buildings[k] * sx, buildings[k + 1] * sz, Math.hypot(buildings[k + 2], buildings[k + 3]) / 200 + 0.5];
    mark(cx - r, cz - r, cx + r, cz + r, 128, (x, z) => Math.hypot(x - cx, z - cz) < r);
  }
  clear.forEach(({ x, z, clear: r }) => mark(x - r, z - r, x + r, z + r, 128, (a, b) => Math.hypot(a - x, b - z) < r));
  return { cells, cols, rows };
};

// The rectangle of the grid around each lot of a street, as it reads before the first year of the lots and from each of their
// years on. Made once, so that crossing a year sends a few cells and not the whole grid, which takes a third of a second to rebuild.
export const lotPatches = ({ cells, cols, rows }, circles) => {
  const years = [...new Set(circles.map((c) => c.from))].sort((a, b) => a - b);
  const span = (at, reach, last) => [Math.max(0, Math.floor((at - reach) / CELL)), Math.min(last, Math.floor((at + reach) / CELL))];
  const patches = circles.flatMap(({ x, z, clear }) => {
    const [[left, right], [top, bottom]] = [span(x, clear, cols - 1), span(z, clear, rows - 1)];
    const [width, height] = [right - left + 1, bottom - top + 1];
    if (width < 1 || height < 1) return [];
    // Lots overlap, so each rectangle holds what every lot near it takes.
    const near = circles.filter((c) => Math.abs(c.x - x) < c.clear + clear + CELL && Math.abs(c.z - z) < c.clear + clear + CELL);
    const data = [-Infinity, ...years].map((year) => Uint8Array.from({ length: width * height }, (_, k) => {
      const [i, j] = [left + (k % width), top + Math.floor(k / width)];
      const [px, pz] = planting(i, j);
      const taken = near.some((c) => year >= c.from && Math.hypot(px - c.x, pz - c.z) < c.clear);
      return Math.max(cells[j * cols + i], taken ? 128 : 0);
    }));
    return [{ left, top, width, height, data }];
  });
  return { years, patches };
};

// Sprigs drawn once, one square for each kind: common leaves, rosettes of the tropical almond, the hand of a cecropia.
export const sprigs = (size) => {
  const luck = (i, c) => hash(i, 7, c);
  const draw = (fill) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [size, size];
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.scale(size / 2, size / 2);
    pen.translate(1, 1);
    fill((x, y, turn, long, wide, [r, g, b], full = 0.5) => {
      const tone = (k) => `rgb(${[r, g, b].map((c) => Math.min(255, Math.round(c * k))).join()})`;
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      const side = (s) => {
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.bezierCurveTo(long * full * 0.5, s * wide * 0.75, long * full * 1.2, s * wide * 0.75, long, 0);
        pen.closePath();
        pen.fill();
      };
      pen.fillStyle = tone(1);
      side(1);
      pen.fillStyle = tone(0.84);
      side(-1);
      pen.strokeStyle = tone(1.22);
      pen.lineWidth = Math.max(0.006, wide * 0.07);
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.lineTo(long * 0.94, 0);
      pen.stroke();
      pen.lineWidth /= 2.5;
      for (let v = 1; v < 6; v++) [-1, 1].forEach((s) => {
        pen.beginPath();
        pen.moveTo(long * v * 0.15, 0);
        pen.lineTo(long * (v * 0.15 + 0.1), s * wide * 0.3);
        pen.stroke();
      });
      pen.restore();
    });
    return canvas;
  };
  const gray = (v) => [v, v, v];
  return [
    draw((leaf) => {
      for (let i = 0; i < 170; i++) {
        const [turn, away] = [i * TURN, 0.8 * Math.sqrt(1 - (i + 0.5) / 170)];
        leaf(Math.cos(turn) * away, Math.sin(turn) * away, turn + (luck(i, 1) - 0.5) * 2.4, 0.15 + 0.07 * luck(i, 2), 0.07 + 0.03 * luck(i, 3), gray(125 + 95 * luck(i, 4)));
      }
    }),
    draw((leaf) => {
      [[-0.42, -0.38], [0.46, -0.3], [-0.3, 0.46], [0.44, 0.42], [0.02, 0.02]].forEach(([x, y], k) => {
        for (let i = 0; i < 11; i++) {
          const n = k * 20 + i;
          leaf(x, y, i * TURN + k, (0.5 - 0.02 * i) * (0.85 + 0.2 * luck(n, 1)), 0.23, luck(n, 2) < 0.07 ? [235, 85, 50] : gray(130 + 80 * luck(n, 3) + 3 * i), 0.8);
        }
      });
    }),
    draw((leaf) => {
      for (let i = 0; i < 10; i++) leaf(0, 0, (i / 10) * Math.PI * 2 + 0.2 * luck(i, 1), 0.82 + 0.15 * luck(i, 2), 0.36, gray(160 + 60 * luck(i, 3)), 0.85);
    }),
  ];
};
