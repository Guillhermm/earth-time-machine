// The finest scale of a painted wall: the lips a trowel leaves, grain and pinholes of a few millimeters, as one tile that
// repeats without a seam. Its mipmaps fade it with distance, so that it never shimmers.
export const FINISH = { size: 512, meters: 1.28 };

const luck = (n, m) => { const v = Math.sin(n * 127.1 + m * 311.7) * 43758.5453; return v - Math.floor(v); };
const wrap = (i, n) => ((i % n) + n) % n;

// Value noise with `cells` grains across the tile, from -1 to 1, over the whole tile at once.
const noise = (size, cells, seed) => {
  const lattice = Float32Array.from({ length: cells * cells }, (_, i) => luck((i % cells) + seed * 41, Math.floor(i / cells)) * 2 - 1);
  // Which grain each texel falls in, the next one, and how far between them.
  const along = Array.from({ length: size }, (_, x) => {
    const u = (x * cells) / size;
    const i = Math.floor(u);
    const t = u - i;
    return [i, (i + 1) % cells, t * t * (3 - 2 * t)];
  });
  const out = new Float32Array(size * size);
  for (let y = 0, k = 0; y < size; y++) {
    const [j, j1, b] = along[y];
    for (let x = 0; x < size; x++, k++) {
      const [i, i1, a] = along[x];
      const low = lattice[j * cells + i] + (lattice[j * cells + i1] - lattice[j * cells + i]) * a;
      const high = lattice[j1 * cells + i] + (lattice[j1 * cells + i1] - lattice[j1 * cells + i]) * a;
      out[k] = low + (high - low) * b;
    }
  }
  return out;
};

// A value from -1 to 1 as the shader reads it back.
const byte = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));

// RGBA bytes: the slope of the relief along and up in red and green, the change of tone in blue.
export const finishTile = ({ size, meters } = FINISH) => {
  const texel = meters / size;
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  const grains = [[220, 0.00022], [96, 0.00035], [24, 0.0006]].map(([cells, deep], k) => [noise(size, cells, k + 1), deep]);
  const cloud = noise(size, 11, 9);
  for (let i = 0; i < size * size; i++) {
    for (const [field, deep] of grains) height[i] += field[i] * deep;
    tone[i] = 0.035 * cloud[i] + 0.04 * grains[0][0][i];
  }
  // Each stamp covers the square of texels around (cx, cy), wrapping at the edges.
  const stamp = (cx, cy, reach, f) => {
    for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
      for (let x = Math.floor(cx - reach); x <= cx + reach; x++) f(wrap(y, size) * size + wrap(x, size), x - cx, y - cy);
    }
  };
  // Trowel strokes: a bent lip, sharp on one side and dying away on the other.
  const area = (meters / FINISH.meters) ** 2;
  for (let k = 0; k < 110 * area; k++) {
    const [turn, long, bend] = [luck(k, 1) * Math.PI * 2, (0.06 + 0.16 * luck(k, 2)) / texel, (luck(k, 3) - 0.5) * 0.9];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    stamp(luck(k, 4) * size, luck(k, 5) * size, long / 2 + 12, (i, dx, dy) => {
      const u = (dx * c + dy * s) / (long / 2);
      if (Math.abs(u) >= 1) return;
      const v = -dx * s + dy * c - bend * u * u * 14;
      if (v < -1.5 || v > 11) return;
      const lip = (1 - u * u) * (v < 0 ? 1 + v / 1.5 : (1 - v / 11) ** 2);
      height[i] += 0.0009 * lip;
      tone[i] += 0.004 * lip;
    });
  }
  // Pinholes left by air in the mortar, a few millimeters each.
  for (let k = 0; k < 1500 * area; k++) {
    const radius = (1 + 1.8 * luck(k, 6) ** 3) * (size / FINISH.size);
    stamp(luck(k, 7) * size, luck(k, 8) * size, Math.ceil(radius) + 1, (i, dx, dy) => {
      const far = Math.hypot(dx, dy) / radius;
      if (far >= 1) return;
      height[i] -= 0.0016 * (1 - far * far);
      tone[i] -= 0.3 * (1 - far * far);
    });
  }
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      out[i * 4] = byte((height[y * size + wrap(x + 1, size)] - height[y * size + wrap(x - 1, size)]) / (2 * texel));
      out[i * 4 + 1] = byte((height[wrap(y + 1, size) * size + x] - height[wrap(y - 1, size) * size + x]) / (2 * texel));
      out[i * 4 + 2] = byte(tone[i] * 3.5);
      out[i * 4 + 3] = 255;
    }
  }
  return out;
};

// Units 0 to 13 hold the pictures of the city, 14 the sun maps and 15 and 16 the ground pictures of light.
export const FINISH_UNIT = 17;
// How long the relief takes to come in once the tile has arrived, in milliseconds.
export const FINISH_FADE = 600;

// The texture of the tile on its own unit: a plain pixel until the worker hands the tile over, then the tile with its
// mipmaps. Returns how much of its relief to show, from 0 to 1.
export const createFinish = (gl, worker, wide, now = () => performance.now()) => {
  const texture = gl.createTexture();
  const upload = (size, pixels) => {
    gl.activeTexture(gl.TEXTURE0 + FINISH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  upload(1, new Uint8Array([128, 128, 128, 255]));
  [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]
    .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D, name, value));
  if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.activeTexture(gl.TEXTURE0);
  let since = null;
  worker.onmessage = ({ data }) => {
    upload(FINISH.size, data);
    gl.activeTexture(gl.TEXTURE0);
    since = now();
    worker.terminate();
  };
  worker.postMessage(null);
  return () => (since === null ? 0 : Math.min(1, (now() - since) / FINISH_FADE));
};

// The other materials of the city, one layer each of a texture array, which takes a single sampler however many there are.
// A layer holds the slope of its relief in red and green, the change of tone in blue and in alpha a mark the shader colors:
// grass in the joints of the pavers, weeds on the earth, shells in the sand, dry leaves in the litter. period is what a tile covers,
// across and up, in meters.
export const MATERIALS_OF = [
  { name: 'block', period: [1.6, 1.6] },
  { name: 'concrete', period: [2.4, 2.4] },
  { name: 'asphalt', period: [1.28, 1.28] },
  { name: 'pavers', period: [1.2, 2.08] },
  { name: 'earth', period: [2.56, 2.56] },
  { name: 'sand', period: [1.6, 1.6] },
  { name: 'litter', period: [2.56, 2.56] },
];
export const KINDS = Object.fromEntries(MATERIALS_OF.map(({ name }, i) => [name, i]));

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// What a tile is drawn on: height in meters, change of tone and mark, with the tools that draw on them.
const canvas = (size, [across, up]) => {
  const [height, tone, mark] = [0, 1, 2].map(() => new Float32Array(size * size));
  const [du, dv] = [across / size, up / size];
  // f gets the texel and its place from the lower corner of the tile, in meters.
  const every = (f) => {
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) f(i, (x + 0.5) * du, (y + 0.5) * dv);
  };
  // Grains of the given size in meters, each with the given depth and change of tone.
  const speckle = (grain, seed, deep, shade = 0) => {
    const field = noise(size, Math.max(1, Math.round(across / grain)), seed);
    for (let i = 0; i < field.length; i++) {
      height[i] += field[i] * deep;
      tone[i] += field[i] * shade;
    }
    return field;
  };
  // Round things strewn at random: stones, pores, pits. f gets the texel, how far out it is from 0 to 1, and which one.
  const strew = (count, seed, least, most, f) => {
    for (let k = 0; k < count; k++) {
      const [cx, cy] = [luck(k, seed) * size, luck(k, seed + 1) * size];
      const radius = (least + (most - least) * luck(k, seed + 2) ** 3) / du;
      // Not quite round, or they would read as dots.
      const [squash, turn] = [0.6 + 0.4 * luck(k, seed + 3), luck(k, seed + 4) * Math.PI];
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
        for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
          const far = Math.hypot((x - cx) * c + (y - cy) * s, ((y - cy) * c - (x - cx) * s) / squash) / radius;
          if (far < 1) f(wrap(y, size) * size + wrap(x, size), far, k);
        }
      }
    }
  };
  // A crack wandering from a random place, fine at its end.
  const cracks = (count, seed, long, wide, f) => {
    for (let k = 0; k < count; k++) {
      let [x, y, turn] = [luck(k, seed) * size, luck(k, seed + 1) * size, luck(k, seed + 2) * Math.PI * 2];
      const steps = Math.round((long * (0.5 + luck(k, seed + 3))) / du);
      for (let j = 0; j < steps; j++) {
        turn += (luck(k * 977 + Math.floor(j / 5), seed + 4) - 0.5) * 0.5;
        x += Math.cos(turn);
        y += Math.sin(turn);
        const half = (wide / du) * (1 - j / steps);
        const reach = Math.ceil(half);
        for (let b = -reach; b <= reach; b++) {
          for (let a = -reach; a <= reach; a++) {
            const near = 1 - Math.hypot(a, b) / (half + 0.7);
            if (near > 0) f(wrap(Math.round(y) + b, size) * size + wrap(Math.round(x) + a, size), Math.min(1, near * 1.6));
          }
        }
      }
    }
  };
  return { height, tone, mark, every, speckle, strew, cracks, du, dv };
};

const DRAW = {
  // Bare concrete blocks, 40 by 20 cm, the joints of one course over the middle of the blocks below.
  block: ({ height, tone, every, speckle, strew }) => {
    every((i, u, v) => {
      const row = Math.floor(v / 0.2);
      const run = u / 0.4 + 0.5 * (row % 2);
      const edge = Math.min(Math.abs(v / 0.2 - Math.round(v / 0.2)) * 0.2, Math.abs(run - Math.round(run)) * 0.4);
      const mortar = 1 - smooth(0.006, 0.011, edge);
      const own = luck(Math.floor(run) % 4, row % 8) - 0.5;
      height[i] = -0.004 * mortar;
      tone[i] = mortar > 0.5 ? -0.14 : 0.14 * own;
    });
    speckle(0.006, 11, 0.0006, 0.05);
    speckle(0.05, 12, 0.0008, 0.04);
    strew(2600, 13, 0.003, 0.009, (i, far) => {
      height[i] -= 0.002 * (1 - far * far);
      tone[i] -= 0.16 * (1 - far);
    });
  },
  // Old cast concrete: blotches, grain, pits and a few hairline cracks.
  concrete: ({ height, tone, speckle, strew, cracks }) => {
    speckle(0.6, 31, 0, 0.05);
    speckle(0.14, 32, 0.0012, 0.04);
    speckle(0.012, 33, 0.0005, 0.05);
    strew(1800, 34, 0.003, 0.012, (i, far) => {
      height[i] -= 0.0018 * (1 - far * far);
      tone[i] -= 0.2 * (1 - far);
    });
    cracks(5, 39, 0.8, 0.004, (i, near) => {
      height[i] -= 0.002 * near;
      tone[i] -= 0.22 * near;
    });
  },
  // Asphalt: chips of stone of every gray packed in dark binder.
  asphalt: ({ height, tone, speckle, strew }) => {
    tone.fill(-0.08);
    strew(9000, 41, 0.004, 0.011, (i, far, k) => {
      const lift = 1 - far ** 4;
      height[i] = Math.max(height[i], 0.0025 * lift);
      tone[i] = -0.08 + (luck(k, 46) ** 2 * 0.42 - 0.02) * lift;
    });
    speckle(0.4, 47, 0, 0.035);
    speckle(0.006, 48, 0.0004, 0.05);
  },
  // Hexagonal concrete pavers, each tilted and toned its own way, chipped at the edges, sand and grass in the joints.
  pavers: ({ height, tone, mark, every, speckle }) => {
    const size = Math.sqrt(height.length);
    const chips = noise(size, 40, 51);
    const [wide, long] = [0.3, 0.52];
    const joints = new Uint8Array(height.length);
    every((i, u, v) => {
      // The nearer of two rectangular lattices, half a cell apart.
      const near = (ou, ov) => {
        const [cu, cv] = [Math.floor((u - ou) / wide), Math.floor((v - ov) / long)];
        return [u - ou - (cu + 0.5) * wide, v - ov - (cv + 0.5) * long, ((cu % 4) + 4) % 4, ((cv % 4) + 4) % 4];
      };
      const a = near(0, 0);
      const b = near(wide / 2, long / 2);
      const second = a[0] ** 2 + a[1] ** 2 > b[0] ** 2 + b[1] ** 2;
      const [gu, gv, cu, cv] = second ? b : a;
      const id = cu + 4 * cv + (second ? 16 : 0);
      const chip = chips[i] * 0.004;
      const edge = 0.15 - Math.max(Math.abs(gu), Math.abs(gu) * 0.5 + Math.abs(gv) * 0.866) + chip;
      if (edge < 0.006) {
        joints[i] = 1;
        height[i] = -0.006;
        tone[i] = -0.2;
      } else {
        height[i] = 0.004 * smooth(0.006, 0.028, edge) + (luck(id, 52) - 0.5) * gu * 0.04 + (luck(id, 53) - 0.5) * gv * 0.02;
        tone[i] = 0.2 * (luck(id, 54) - 0.5);
      }
    });
    speckle(0.01, 55, 0.0005, 0.04);
    speckle(0.09, 56, 0.0006, 0.035);
    const green = speckle(0.3, 57, 0, 0);
    const tufts = speckle(0.012, 58, 0, 0);
    for (let i = 0; i < mark.length; i++) if (joints[i]) mark[i] = smooth(-0.1, 0.5, green[i]) * smooth(-0.5, 0.3, tufts[i]);
  },
  // Trodden earth: clods, crumbs and pebbles half sunk in it.
  earth: ({ height, tone, mark, speckle, strew }) => {
    speckle(0.5, 61, 0.004, 0.06);
    speckle(0.11, 62, 0.004, 0.06);
    speckle(0.025, 63, 0.0018, 0.07);
    speckle(0.008, 64, 0.0008, 0.06);
    // Crumbs, then stones.
    strew(7000, 65, 0.004, 0.012, (i, far, k) => {
      const lift = 1 - far * far;
      height[i] += 0.003 * lift;
      tone[i] += 0.22 * (luck(k, 70) - 0.45) * lift;
    });
    strew(520, 71, 0.008, 0.035, (i, far, k) => {
      const lift = Math.sqrt(1 - far * far);
      height[i] = Math.max(height[i], 0.009 * lift);
      tone[i] += (0.12 + 0.3 * luck(k, 76) - tone[i]) * smooth(0, 0.5, lift);
    });
    // Weeds come up in tufts, marked for the shader to color: blades that fan out from one root.
    const size = Math.sqrt(height.length);
    for (let k = 0; k < 150; k++) {
      const [cx, cy] = [luck(k, 77) * size, luck(k, 78) * size];
      for (let blade = 0; blade < 14; blade++) {
        const turn = luck(k * 31 + blade, 79) * Math.PI * 2;
        const long = ((0.03 + 0.08 * luck(k * 31 + blade, 80)) / 2.56) * size;
        for (let t = 0; t < long; t += 0.5) {
          const at = wrap(Math.round(cy + Math.sin(turn) * t), size) * size + wrap(Math.round(cx + Math.cos(turn) * t), size);
          mark[at] = 1;
          height[at] += 0.002 * (1 - t / long);
          tone[at] = 0.25 * (t / long) - 0.05;
        }
      }
    }
  },
  // The floor of the forest: fallen leaves one over another, the dry ones pale, with twigs and the roots that run among them.
  litter: ({ height, tone, mark, every, speckle, cracks }) => {
    const size = Math.sqrt(height.length);
    speckle(0.3, 91, 0.004, 0.05);
    speckle(0.03, 92, 0.002, 0.08);
    every((i) => { tone[i] -= 0.12; });
    for (let k = 0; k < 900; k++) {
      const [cx, cy, turn] = [luck(k, 93) * size, luck(k, 94) * size, luck(k, 95) * Math.PI * 2];
      // From 8 to 22 cm long, a little under half as wide, the tip finer than the foot.
      const long = ((0.04 + 0.07 * luck(k, 96) ** 2) / 2.56) * size;
      const wide = long * (0.38 + 0.2 * luck(k, 97));
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const own = luck(k, 98) - 0.5;
      const dry = luck(k, 99) > 0.86;
      for (let y = Math.floor(cy - long); y <= cy + long; y++) {
        for (let x = Math.floor(cx - long); x <= cx + long; x++) {
          const u = ((x - cx) * c + (y - cy) * s) / long;
          const v = ((y - cy) * c - (x - cx) * s) / (wide * (1 - 0.3 * u));
          const far = u * u + v * v;
          if (far >= 1) continue;
          const at = wrap(y, size) * size + wrap(x, size);
          // The midrib and the veins that leave it.
          const rib = Math.abs(v) < 0.1 || (Math.abs(((u * 4 - Math.abs(v)) % 1 + 1) % 1 - 0.5) < 0.09 && far < 0.7) ? 1 : 0;
          // Each leaf lies over those before it, curled up at one side.
          height[at] = 0.002 + 0.006 * luck(k, 100) + 0.004 * v + 0.001 * rib;
          // A dark rim sets each leaf off from those under it.
          tone[at] = 0.36 * own + 0.07 * v - 0.14 * rib - (far > 0.72 ? 0.2 : 0);
          mark[at] = dry ? 0.9 : 0;
        }
      }
    }
    const lay = (deep, shade) => (i, near) => {
      height[i] = Math.max(height[i], deep * near);
      tone[i] += (shade - tone[i]) * near;
      mark[i] *= 1 - near;
    };
    cracks(60, 101, 0.45, 0.007, lay(0.014, -0.26));
    // Roots stay the color of wet bark: pale ones read as worms, the same ones in every tile.
    cracks(4, 111, 1.3, 0.035, lay(0.03, -0.1));
  },
  // Coarse sand trodden into dents, with bits of shell.
  sand: ({ height, tone, mark, speckle, strew }) => {
    speckle(0.28, 81, 0.006, 0.03);
    speckle(0.07, 82, 0.0025, 0.03);
    speckle(0.008, 83, 0.0008, 0.1);
    strew(1400, 84, 0.003, 0.012, (i, far, k) => {
      height[i] += 0.0015 * (1 - far * far);
      if (luck(k, 89) > 0.5) mark[i] = Math.max(mark[i], 1 - far);
      else tone[i] -= 0.25 * (1 - far);
    });
  },
};

// One layer of a material: RGBA bytes of size by size. Tone is stored about zero, so from far off a surface keeps its color.
const layer = (name, period, size) => {
  const { height, tone, mark, du, dv } = (() => {
    const drawn = canvas(size, period);
    DRAW[name](drawn);
    return drawn;
  })();
  const mean = tone.reduce((sum, v) => sum + v, 0) / tone.length;
  const out = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      out[i * 4] = byte((height[y * size + wrap(x + 1, size)] - height[y * size + wrap(x - 1, size)]) / (2 * du));
      out[i * 4 + 1] = byte((height[wrap(y + 1, size) * size + x] - height[wrap(y - 1, size) * size + x]) / (2 * dv));
      out[i * 4 + 2] = byte((tone[i] - mean) * 2);
      out[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, mark[i])));
    }
  }
  return out;
};

// Every layer one after the other, as a texture array takes them.
export const materialTiles = (size) => {
  const out = new Uint8Array(size * size * 4 * MATERIALS_OF.length);
  MATERIALS_OF.forEach(({ name, period }, i) => out.set(layer(name, period, size), i * size * size * 4));
  return out;
};
