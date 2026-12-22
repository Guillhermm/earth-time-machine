// The foot of the Tabatinga headland, cut where the 28 m grid would stand out of the mapped sea. notch.bin, from
// tools/build_rocky.py, lists the squares of the grid that are drawn finer and the height each of their points may reach.
import { surfaceAt } from './relief.js';

export const NOTCH_CUTS = 8;
export const NOTCH_DEPTH = 10;
const SIDE = NOTCH_CUTS + 1;
const RECORD = 2 + SIDE * SIDE;
// No cut: above any height of the ground.
export const UNCUT = 1e4;

export const readNotch = (data) => new Map(Array.from({ length: data.length / RECORD }, (_, n) => {
  const [i, j] = [data[n * RECORD], data[n * RECORD + 1]];
  return [`${i} ${j}`, { i, j, caps: Float32Array.from(data.subarray(n * RECORD + 2, (n + 1) * RECORD), (v) => v / 10) }];
}));

// The height h of the ground at a place given in cells, after the cut. What is under the sea stays.
export const notched = (squares, across, down, h, sea = 0) => {
  const [i, j] = [Math.floor(across), Math.floor(down)];
  const square = squares.get(`${i} ${j}`);
  if (!square) return h;
  const [u, v] = [(across - i) * NOTCH_CUTS, (down - j) * NOTCH_CUTS];
  const [a, b] = [Math.min(NOTCH_CUTS - 1, Math.floor(u)), Math.min(NOTCH_CUTS - 1, Math.floor(v))];
  const at = (x, y) => square.caps[(b + y) * SIDE + a + x];
  const [f, g] = [u - a, v - b];
  const cap = f + g < 1 ? at(0, 0) + (at(1, 0) - at(0, 0)) * f + (at(0, 1) - at(0, 0)) * g
    : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - f) + (at(1, 0) - at(1, 1)) * (1 - g);
  return Math.max(Math.min(h, cap), h - NOTCH_DEPTH, Math.min(h, sea));
};

// The cut follows today's coast, so it is made only while the sea stands near today's level, as in the shaders.
export const cutsAt = (sea) => Math.abs(sea) < 0.5;

// The ground as it is drawn at a place given in cells. measured is false for the invented grounds, which are never cut.
export const groundHeight = (squares, ground, cols, rows, across, down, sea, measured) => {
  const h = surfaceAt(ground, cols, rows, across, down, sea);
  return measured && cutsAt(sea) ? notched(squares, across, down, h, sea) : h;
};

// What to draw a tile of ground with. Only those at full detail are cut: farther off the foot of the headland is small.
export const tileFor = (x, y, size, full, cut, plain) => (size === full && cut(x, y)) || plain;

// For the shaders: over the grid, the number of each cut square from 1 (none is 0), and a row of caps for each.
export const notchMask = (squares, cols, rows) => {
  const mask = new Uint8Array(cols * rows);
  const caps = new Float32Array(SIDE * SIDE * Math.max(1, squares.size));
  [...squares.values()].forEach((square, n) => {
    mask[square.j * cols + square.i] = n + 1;
    caps.set(square.caps, n * SIDE * SIDE);
  });
  return { mask, caps, wide: SIDE * SIDE };
};

// A tile of ground with the listed squares drawn finer, from the plain tile of n squares to a side. Points are x, y in cells
// of the tile, whether they hang as the skirt, and the height they may reach. Null where the tile has nothing to cut.
export const notchTile = (plain, squares, x, y, n) => {
  const inside = [...squares.values()].filter(({ i, j }) => i >= x && i < x + n && j >= y && j < y + n);
  if (!inside.length) return null;
  const points = [];
  for (let k = 0; k < plain.points.length; k += 3) points.push(plain.points[k], plain.points[k + 1], plain.points[k + 2], UNCUT);
  const cut = new Set(inside.map(({ i, j }) => (j - y) * n + i - x));
  // The plain faces come two to a square, then two to each square's length of skirt: the four sides in turn, n to a side.
  const beside = [(k) => k, (k) => (n - 1) * n + k, (k) => k * n, (k) => k * n + n - 1];
  const squareOf = (face) => (face < n * n * 2 ? Math.floor(face / 2) : beside[Math.floor((face - n * n * 2) / (2 * n))]((Math.floor(face / 2) - n * n) % n));
  const faces = [];
  for (let k = 0; k < plain.faces.length; k += 3) if (!cut.has(squareOf(k / 3))) faces.push(plain.faces[k], plain.faces[k + 1], plain.faces[k + 2]);
  inside.forEach(({ i, j, caps }) => {
    const first = points.length / 4;
    const put = (a, b, hangs) => points.push(i - x + a / NOTCH_CUTS, j - y + b / NOTCH_CUTS, hangs, caps[b * SIDE + a]);
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) put(a, b, 0);
    for (let b = 0; b < NOTCH_CUTS; b++) for (let a = 0; a < NOTCH_CUTS; a++) {
      const s = first + b * SIDE + a;
      faces.push(s, s + SIDE, s + 1, s + 1, s + SIDE, s + SIDE + 1);
    }
    // On the rim of the tile the skirt hangs from the cut ground too, or it would stand above it as a wall.
    [[j === y, (k) => [k, 0]], [j === y + n - 1, (k) => [k, NOTCH_CUTS]], [i === x, (k) => [0, k]], [i === x + n - 1, (k) => [NOTCH_CUTS, k]]].forEach(([rim, at]) => {
      if (rim) for (let k = 0; k < NOTCH_CUTS; k++) {
        const s = points.length / 4;
        [0, 1].forEach((hangs) => { put(...at(k), hangs); put(...at(k + 1), hangs); });
        faces.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
      }
    });
  });
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
};
