// Which trees and shrubs near the viewer are drawn, with which mesh. Picking them here, not in the shader, spares the near
// meshes, which are heavy, every tree that stands elsewhere.
import { hash, standing } from './palms.js';
import { SPECIES } from './trees.js';

// Read from the last of the four numbers of a place, beside those of treesOf() in landmarks.js.
export const FLOWERING = -20;
export const SHRUB = 2000;
export const PICKED = 3000;

// Over this many metres on each side of the near range, the near mesh gives way to the far one.
export const HANDOVER = 5;
// Over this many metres before their reach, the trees of the planting grid give way to the plain ones.
export const LAST = 14;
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

// A few cecropias and blooming crowns stand in today's forest, none in the one of before.
export const plantedSpecies = (i, j, natural) => {
  if (natural < 0.5 && hash(i, j, 13) < 0.06) return CECROPIA;
  if (natural < 0.5 && hash(i, j, 29) < 0.016) return BLOSSOM;
  return common(hash(i, j, 3));
};

export const sorter = () => {
  const groups = Array.from({ length: 2 }, () => SPECIES.map(() => []));
  const list = new Float32Array(ROOM * 4);
  // eye is where the viewer is; near the range of the near meshes, far that of the planting grid; cast, the reach of the
  // shadows, which the far meshes throw alone.
  return ({ eye, sees, height, year, natural, near, far, cast = 0, taken, listed }) => {
    groups.forEach((meshes) => meshes.forEach((group) => { group.length = 0; }));
    // Five numbers an instance, the distance first.
    const put = (species, x, y, z, a, b, c, d) => {
      const away = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      const close = cast ? 0 : nearOf(species, near);
      if (!cast && away < close + HANDOVER + 1) groups[0][species].push(away, a, b, c, d);
      if (cast || away > close - HANDOVER - 1 || !close) groups[1][species].push(away, a, b, c, d);
    };
    const reach = cast || far;
    if (reach) {
      const span = (v) => [Math.floor((v - reach) / CELL), Math.floor((v + reach) / CELL)];
      const [[left, right], [top, bottom]] = [span(eye[0]), span(eye[2])];
      for (let j = top; j <= bottom; j++) {
        for (let i = left; i <= right; i++) {
          const [x, z] = [(i + 0.15 + 0.7 * hash(i, j, 1)) * CELL, (j + 0.15 + 0.7 * hash(i, j, 2)) * CELL];
          if (Math.hypot(x - eye[0], z - eye[2]) > reach || taken(i, j)) continue;
          const y = height(x, z);
          if (sees(x, y + 8, z, 16)) put(plantedSpecies(i, j, natural), x, y, z, i, j, 0, PICKED);
        }
      }
    }
    if (listed) {
      const { list: places, blocks, radius } = listed;
      const to = cast || LISTED_REACH;
      blocks.forEach((block) => {
        const { first, x, z } = block;
        if (Math.hypot(x - eye[0], z - eye[2], eye[1]) - radius > to || !sees(x, 0, z, radius + 20)) return;
        const end = first + standing(block, year);
        for (let k = first * 4; k < end * 4; k += 4) {
          const [a, b, c, d] = [places[k], places[k + 1], places[k + 2], places[k + 3]];
          const away = Math.hypot(a - eye[0], b - eye[2]);
          if (away > to || (d === SHRUB && away > SHRUB_REACH)) continue;
          const y = height(a, b);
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
