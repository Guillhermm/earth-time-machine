// Which trees and shrubs near the viewer are drawn, with which mesh. Picking them here, not in the shader, spares the near
// meshes, which are heavy, every tree that stands elsewhere.
import { hash, standing } from './palms.js';
import { FAR_SPRIGS, SPECIES } from './trees.js';

// Read from the last of the four numbers of a place, beside those of treesOf() in landmarks.js.
export const FLOWERING = -20;
export const SHRUB = 2000;
export const PICKED = 3000;

// Over this many metres on each side of the near range, the near mesh gives way to the far one.
export const HANDOVER = 1.5;
// Over this many metres before their reach, the trees of the planting grid give way to the plain ones.
export const LAST = 3;
export const LISTED_REACH = 600;
export const SHRUB_REACH = 160;
const CELL = 8;
const ROOM = 16384;

export const speciesOf = (name) => SPECIES.findIndex((kind) => kind.name === name);
const [FOREST, UPRIGHT, DENSE, ALMOND, BROAD, OPEN, BLOSSOM, CECROPIA, BUSH] = ['forest', 'upright', 'dense', 'almond', 'broadAlmond', 'openAlmond', 'flowering', 'cecropia', 'shrub'].map(speciesOf);

// Shrubs are low and many: their near mesh is for those a few steps away.
export const SHRUB_NEAR = 13;
export const nearOf = (species, near) => (species === BUSH ? Math.min(near, SHRUB_NEAR) : near);
const common = (luck) => (luck < 0.4 ? DENSE : luck < 0.7 ? FOREST : UPRIGHT);

// A planted cell is left out where a house or a way stands on it, and where a lot of a street does, from 1950 on.
export const heldBack = (held, year) => held > 191 || (held > 63 && year > 1950);
// What the sorter takes of the moment: the year says whether sea almonds stand, the natural state and the cold what grows.
export const sightOf = ({ year, natural, cool }) => ({ year, natural, cool });
// Whether a cell of the planting grid is built over, from the bytes of takenCells as they stand in the year.
export const takenBy = ({ cols, rows }, lots, surveyed, year) => (i, j) => Boolean(surveyed) && i >= 0 && j >= 0 && i < cols && j < rows && heldBack(lots[j * cols + i], year);
// The mesh of a draw, and whether it is the near one: a tree close by wears the far mesh until the near one is ready.
export const drawnWith = (draw, close, distant) => {
  const fine = draw.near ? close(draw.species) : undefined;
  return { shape: fine ?? distant(draw.species), fine: Boolean(fine) };
};
// The drawings on the cards of a mesh, for its leaves and its flowers. The cards of a far mesh are several times larger, so
// they carry a drawing of their own, of fine grain; the hands of the cecropia keep theirs.
export const layersOf = ({ layer, second }, fine) => {
  const leaves = fine || layer === 2 ? layer : FAR_SPRIGS;
  return [leaves, second ?? leaves];
};
// The `band` of the dither for a draw: where the near meshes give way to the far ones, and where the far ones of the
// planting grid give way to the plain trees.
export const bandOf = (isNear, close, far) => (isNear ? [-2, -1, close - HANDOVER, close + HANDOVER]
  : [close ? close - HANDOVER : -2, close ? close + HANDOVER : -1, far ? far - LAST : 1e8, far || 2e8]);

// The sea almond reached Brazil after 1500, on a date not found; it is drawn from the first year the city has pictures of.
export const ALMOND_SINCE = 1975;

// The codes are those the trees were listed with: almonds from -9 up, those of the seafront from 7, and the rest below.
export const listedSpecies = (x, z, code, year) => {
  if (code === SHRUB) return BUSH;
  const luck = hash(Math.floor(x), Math.floor(z), 3);
  if (code >= -9 && year >= ALMOND_SINCE) {
    if (code < 6.5) return luck < 0.5 ? ALMOND : BROAD;
    // The photos show other broad-leaved trees among the sea almonds of the seafront, some on tall bare trunks.
    const kind = hash(Math.floor(x), Math.floor(z), 17);
    return kind < 0.64 ? OPEN : kind < 0.82 ? UPRIGHT : DENSE;
  }
  return code === FLOWERING ? BLOSSOM : common(luck);
};

// The hash() of the shaders, in the float32 of the GPU: it says which planted cells hold a cecropia, and how tall those grow.
const f = Math.fround;
const fract = (v) => f(v - Math.floor(v));
export const shaderHash = (x, y) => {
  const q = [x, y, x].map((v) => fract(f(v * f(0.1031))));
  const k = f(33.33);
  const d = f(f(f(q[0] * f(q[1] + k)) + f(q[1] * f(q[2] + k))) + f(q[2] * f(q[0] + k)));
  const [a, b, c] = q.map((v) => f(v + d));
  return fract(f(f(a + b) * c));
};

// Cecropias stand wherever the climate is not cold; a few crowns bloom in today's forest, none in the one of before.
export const plantedSpecies = (i, j, natural, cool) => {
  if (cool < 0.5 && shaderHash(i + 13, j + 13) < f(0.06)) return CECROPIA;
  if (natural < 0.5 && hash(i, j, 29) < 0.016) return BLOSSOM;
  return common(hash(i, j, 3));
};

export const sorter = () => {
  const groups = Array.from({ length: 2 }, () => SPECIES.map(() => []));
  const list = new Float32Array(ROOM * 4);
  // eye is where the viewer is; near the range of the near meshes, far that of the planting grid; cast, the reach of the
  // shadows, which the far meshes throw alone.
  return ({ eye, sees, height, year, natural, cool, near, far, cast = 0, taken, listed }) => {
    groups.forEach((meshes) => meshes.forEach((group) => { group.length = 0; }));
    // Five numbers an instance, the distance first.
    const put = (species, x, y, z, a, b, c, d) => {
      const away = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      const close = cast ? 0 : nearOf(species, near);
      if (!cast && away < close + HANDOVER + 1) groups[0][species].push(away, a, b, c, d);
      if (cast || away > close - HANDOVER - 1 || !close) groups[1][species].push(away, a, b, c, d);
    };
    // The shadow map may reach hundreds of meters, and past the trees drawn with leaves the plain ones throw theirs.
    const reach = cast ? Math.min(cast, far) : far;
    if (reach) {
      const span = (v) => [Math.floor((v - reach) / CELL), Math.floor((v + reach) / CELL)];
      const [[left, right], [top, bottom]] = [span(eye[0]), span(eye[2])];
      for (let j = top; j <= bottom; j++) {
        for (let i = left; i <= right; i++) {
          const [x, z] = [(i + 0.15 + 0.7 * hash(i, j, 1)) * CELL, (j + 0.15 + 0.7 * hash(i, j, 2)) * CELL];
          if (Math.hypot(x - eye[0], z - eye[2]) > reach || taken(i, j)) continue;
          const y = height(x, z);
          if (sees(x, y + 8, z, 16)) put(plantedSpecies(i, j, natural, cool), x, y, z, i, j, 0, PICKED);
        }
      }
    }
    if (listed) {
      const { list: places, blocks, radius } = listed;
      const to = Math.min(cast || LISTED_REACH, LISTED_REACH);
      blocks.forEach((block) => {
        const { first, x, z } = block;
        if (Math.hypot(x - eye[0], z - eye[2], eye[1]) - radius > to || !sees(x, 0, z, radius + 20)) return;
        const end = first + standing(block, year);
        for (let k = first * 4; k < end * 4; k += 4) {
          const [a, b, c, d] = [places[k], places[k + 1], places[k + 2], places[k + 3]];
          const y = height(a, b);
          // Measured from the eye and not along the ground, or a viewer high up would see leaves farther than the plain trees stop.
          const away = Math.hypot(a - eye[0], y - eye[1], b - eye[2]);
          if ((!cast && away > to) || (cast && Math.hypot(a - eye[0], b - eye[2]) > to) || (d === SHRUB && away > SHRUB_REACH)) continue;
          if (sees(a, y + 6, b, 14)) put(listedSpecies(a, b, d, year), a, y, b, a, b, c, d);
        }
      });
    }
    let used = 0;
    const draws = [];
    groups.forEach((meshes, lod) => meshes.forEach((group, species) => {
      const count = Math.min(group.length / 5, ROOM - used);
      if (!count) return;
      const order = Array.from({ length: count }, (_, k) => k * 5);
      // The near ones front to back, so that what a near crown hides costs nothing.
      if (lod === 0) order.sort((m, n) => group[m] - group[n]);
      order.forEach((from, k) => { for (let v = 0; v < 4; v++) list[(used + k) * 4 + v] = group[from + v + 1]; });
      draws.push({ near: lod === 0, species, first: used, count });
      used += count;
    }));
    return { list: list.subarray(0, used * 4), draws };
  };
};
