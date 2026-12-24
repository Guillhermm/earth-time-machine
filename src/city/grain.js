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
    const radius = 1 + 1.8 * luck(k, 6) ** 3;
    stamp(luck(k, 7) * size, luck(k, 8) * size, Math.ceil(radius) + 1, (i, dx, dy) => {
      const far = Math.hypot(dx, dy) / radius;
      if (far >= 1) return;
      height[i] -= 0.0016 * (1 - far * far);
      tone[i] -= 0.3 * (1 - far * far);
    });
  }
  const byte = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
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
