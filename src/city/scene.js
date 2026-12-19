import * as source from './shaders.js';
import { growthWeights } from './timeline.js';
import { eyeOf, viewMatrix } from './camera.js';

const TILE = 64;
const GROVE = { step: 8, side: 230, reach: 2600 };
const SUN = [0.52, 0.66, -0.54];

const invert = (m) => {
  const n = [0, 1, 2, 3].map((r) => [...[0, 1, 2, 3].map((c) => m[c * 4 + r]), ...[0, 1, 2, 3].map((c) => +(c === r))]);
  for (let i = 0; i < 4; i++) {
    const p = [...n.keys()].slice(i).reduce((a, b) => (Math.abs(n[b][i]) > Math.abs(n[a][i]) ? b : a));
    [n[i], n[p]] = [n[p], n[i]];
    n[i] = n[i].map((v, _, row) => v / row[i]);
    for (let r = 0; r < 4; r++) if (r !== i) n[r] = n[r].map((v, c) => v - n[r][i] * n[i][c]);
  }
  return new Float32Array([0, 1, 2, 3].flatMap((c) => n.map((row) => row[c + 4])));
};

const build = (gl, vertex, fragment) => {
  const handle = gl.createProgram();
  [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, text]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(handle, shader);
  });
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
  const places = new Map();
  const at = (name) => places.get(name) ?? places.set(name, gl.getUniformLocation(handle, name)).get(name);
  return { handle, at };
};

// One tile of ground with a hanging skirt, which hides the cracks between neighbors of different detail.
const tileMesh = () => {
  const points = [];
  const faces = [];
  const n = TILE + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) points.push(x, y, 0);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const a = y * n + x;
    faces.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const rim = [
    ...Array.from({ length: TILE }, (_, i) => [i, 0, i + 1, 0]), ...Array.from({ length: TILE }, (_, i) => [i, TILE, i + 1, TILE]),
    ...Array.from({ length: TILE }, (_, i) => [0, i, 0, i + 1]), ...Array.from({ length: TILE }, (_, i) => [TILE, i, TILE, i + 1]),
  ];
  rim.forEach(([ax, ay, bx, by]) => {
    const s = points.length / 3;
    points.push(ax, ay, 0, bx, by, 0, ax, ay, 1, bx, by, 1);
    faces.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
  });
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
};

const boxMesh = () => {
  const ring = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  return new Float32Array(ring.flatMap(([x, z], i) => {
    const [u, w] = ring[(i + 1) % 4];
    return [x, 0, z, u, 0, w, u, 1, w, x, 0, z, u, 1, w, x, 1, z, x, 1, z, u, 1, w, 0, 2, 0];
  }));
};

const treeMesh = () => {
  const rings = [[0.22, 0.3], [0.52, 1], [0.84, 0.72]];
  const dot = (ring, i) => {
    const [y, r] = rings[ring];
    const a = ((i + ring * 0.5) / 6) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  return new Float32Array(Array.from({ length: 6 }, (_, i) => [
    ...dot(0, i), ...dot(0, i + 1), ...dot(1, i), ...dot(0, i + 1), ...dot(1, i + 1), ...dot(1, i),
    ...dot(1, i), ...dot(1, i + 1), ...dot(2, i), ...dot(1, i + 1), ...dot(2, i + 1), ...dot(2, i),
    ...dot(2, i), ...dot(2, i + 1), 0, 1, 0,
  ]).flat());
};

export const createScene = (canvas, { city, ground, growth, buildings, roads, today, before }) => {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const { cols, rows } = city.ground;
  const smooth = gl.getExtension('OES_texture_float_linear');
  const wide = gl.getExtension('EXT_texture_filter_anisotropic');

  const texture = (unit, upload, mips) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    upload();
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    if (mips && wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, smooth ? gl.R32F : gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, ground));
  texture(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, today), true);
  texture(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, before), true);
  texture(3, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, city.growth.cols, city.growth.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, growth));

  const mesh = (points, instances, layout, stride) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    if (instances) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STATIC_DRAW);
      layout.forEach(([size, offset], i) => {
        gl.enableVertexAttribArray(i + 1);
        gl.vertexAttribPointer(i + 1, size, gl.UNSIGNED_SHORT, true, stride, offset);
        gl.vertexAttribDivisor(i + 1, 1);
      });
    }
    return { array, count: points.length / 3 };
  };

  const tile = tileMesh();
  const land = mesh(tile.points);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tile.faces, gl.STATIC_DRAW);
  const box = mesh(boxMesh(), buildings, [[2, 0], [2, 4], [2, 8], [2, 12]], 16);
  const road = mesh(new Float32Array([0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 0, 0, 0.5]), roads, [[4, 0], [1, 8]], 10);
  const tree = mesh(treeMesh());
  const empty = gl.createVertexArray();

  const programs = {
    sky: build(gl, source.SKY_VERTEX, source.SKY_FRAGMENT),
    land: build(gl, source.TERRAIN_VERTEX, source.TERRAIN_FRAGMENT),
    box: build(gl, source.BUILDING_VERTEX, source.BUILDING_FRAGMENT),
    road: build(gl, source.ROAD_VERTEX, source.ROAD_FRAGMENT),
    tree: build(gl, source.TREE_VERTEX, source.TREE_FRAGMENT),
  };

  const heightAt = (x, z, sea = 0) => {
    const u = Math.min(cols - 1.001, Math.max(0, (x / city.width) * cols - 0.5));
    const v = Math.min(rows - 1.001, Math.max(0, (z / city.depth) * rows - 0.5));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (a, b) => ground[(j + b) * cols + i + a];
    const top = at(0, 0) * (1 - u + i) + at(1, 0) * (u - i);
    const low = at(0, 1) * (1 - u + i) + at(1, 1) * (u - i);
    return Math.max(sea, top * (1 - v + j) + low * (v - j));
  };

  const cell = city.width / cols;
  const draw = (view, moment, time) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const eye = eyeOf(view, (x, z) => heightAt(x, z, moment.sea));
    const camera = viewMatrix(view, eye, w / h);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const use = ({ handle, at }) => {
      gl.useProgram(handle);
      gl.uniformMatrix4fv(at('camera'), false, camera);
      gl.uniform3fv(at('eye'), eye);
      gl.uniform3fv(at('sun'), SUN);
      gl.uniform2f(at('span'), city.width, city.depth);
      gl.uniform2f(at('cells'), cols, rows);
      gl.uniform4f(at('moment'), moment.year, moment.natural, moment.sea, moment.dry);
      gl.uniform1fv(at('shares'), growthWeights(moment.year, city.growth.years));
      gl.uniform1f(at('time'), time);
      ['ground', 'today', 'before', 'growth'].forEach((name, i) => gl.uniform1i(at(name), i));
      return at;
    };

    gl.disable(gl.DEPTH_TEST);
    let at = use(programs.sky);
    gl.uniformMatrix4fv(at('unproject'), false, invert(camera));
    gl.uniform2f(at('screen'), w, h);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    at = use(programs.land);
    gl.bindVertexArray(land.array);
    const paint = (x, y, size) => {
      const wide = size * cell;
      const dx = Math.max(x * cell - eye[0], 0, eye[0] - x * cell - wide);
      const dz = Math.max(y * cell - eye[2], 0, eye[2] - y * cell - wide);
      const near = Math.hypot(dx, dz, eye[1] * 0.6);
      if (size > TILE && near < wide * 2.4) {
        [0, size / 2].forEach((b) => [0, size / 2].forEach((a) => paint(x + a, y + b, size / 2)));
      } else if (x < cols && y < rows) {
        gl.uniform3f(at('tile'), x, y, size / TILE);
        gl.drawElements(gl.TRIANGLES, tile.faces.length, gl.UNSIGNED_SHORT, 0);
      }
    };
    for (let y = 0; y < rows; y += 512) for (let x = 0; x < cols; x += 512) paint(x, y, 512);

    if (moment.year > 1900) {
      use(programs.box);
      gl.bindVertexArray(box.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, box.count, city.buildings);
    }
    if (eye[1] < GROVE.reach) {
      at = use(programs.tree);
      const ahead = Math.min(view.distance, GROVE.step * GROVE.side * 0.3);
      const back = view.distance > ahead ? view.distance - ahead : 0;
      const a = (view.yaw * Math.PI) / 180;
      gl.uniform4f(at('grove'), view.x - Math.sin(a) * back, view.z + Math.cos(a) * back, GROVE.step, GROVE.side);
      gl.bindVertexArray(tree.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, tree.count, GROVE.side ** 2);
    }
    if (moment.natural < 1) {
      use(programs.road);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(road.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, road.count, city.roads);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    return { camera, eye };
  };

  return { draw, heightAt };
};
