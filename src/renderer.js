import { VERTEX, LANDSCAPE, GLOBE } from './shaders.js';

const SLICE = { width: 720, height: 360, step: 5, count: 109 };
const RAD = Math.PI / 180;

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
};

export const program = (gl, fragment) => {
  const handle = gl.createProgram();
  gl.attachShader(handle, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(handle, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.bindAttribLocation(handle, 0, 'corner');
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
  const locations = new Map();
  const set = (name, ...v) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(handle, name));
    gl[`uniform${v.length}f`](locations.get(name), ...v);
  };
  return { handle, set };
};

export const viewAxes = ({ lon, lat }) => {
  const [a, b] = [lon * RAD, lat * RAD];
  return {
    east: [-Math.sin(a), Math.cos(a), 0],
    north: [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)],
    outward: [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)],
  };
};

// Where a point lands on the drawn disc, in radii from its center; null when on the far side.
export const projectPoint = (view, point) => {
  const { east, north, outward } = viewAxes(view);
  const p = viewAxes(point).outward;
  const dot = (v) => v.reduce((sum, x, i) => sum + x * p[i], 0);
  return dot(outward) > 0 ? { x: dot(east), y: dot(north) } : null;
};

export const createRenderer = (canvas, onError) => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const landscape = program(gl, LANDSCAPE);
  const globe = program(gl, GLOBE);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, SLICE.width, SLICE.height, SLICE.count);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
    .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, name, value));

  const loaded = new Set();
  const pending = new Map();
  const loadSlice = (index) => {
    if (!pending.has(index)) {
      pending.set(index, (async () => {
        const response = await fetch(`data/elevation/${index * SLICE.step}.webp`);
        if (!response.ok) throw new Error(`Elevation map ${index * SLICE.step} Ma: HTTP ${response.status}`);
        const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: SLICE.width, resizeHeight: SLICE.height, resizeQuality: 'medium' });
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, index, SLICE.width, SLICE.height, 1, gl.RED, gl.UNSIGNED_BYTE, image);
        loaded.add(index);
      })().catch((error) => { pending.delete(index); throw error; }));
    }
    return pending.get(index);
  };
  const loadAges = (ages) => Promise.all(ages.map((age) => loadSlice(Math.min(SLICE.count - 1, Math.round(age / SLICE.step)))));
  const loadAll = async () => {
    for (let i = 0; i < SLICE.count; i += 6) {
      await Promise.all(Array.from({ length: Math.min(6, SLICE.count - i) }, (_, k) => loadSlice(i + k)));
    }
  };
  const closestLoaded = (index) => {
    let best = 0;
    loaded.forEach((i) => { if (Math.abs(i - index) < Math.abs(best - index)) best = i; });
    return best;
  };

  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  const resize = () => {
    const width = Math.round(canvas.clientWidth * pixelRatio);
    const height = Math.round(canvas.clientHeight * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    gl.viewport(0, 0, width, height);
  };

  // Slow devices get fewer pixels rather than fewer frames.
  let slow = 0;
  const watchSpeed = (frameMs) => {
    slow = frameMs > 30 && frameMs < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 25 && pixelRatio > 0.6) { pixelRatio *= 0.8; slow = 0; }
  };

  const drawLandscape = (scene, { time, rush, horizon }) => {
    gl.useProgram(landscape.handle);
    gl.disable(gl.BLEND);
    landscape.set('resolution', canvas.width, canvas.height);
    landscape.set('time', time);
    landscape.set('rush', rush);
    landscape.set('horizon', horizon);
    ['relief', 'dune', 'sea', 'lava', 'ice', 'forest', 'haze', 'cloud', 'stars', 'ejecta', 'shake', 'moon'].forEach((k) => landscape.set(k, scene[k]));
    ['sun', 'skyTop', 'skyLow', 'sunInk', 'far', 'mid', 'near', 'water', 'shore'].forEach((k) => landscape.set(k, ...scene[k]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const drawGlobe = (scene, { time, age, view, x, y, radius, space, glow, impact }) => {
    gl.useProgram(globe.handle);
    gl.enable(gl.BLEND);
    const at = Math.min(age / SLICE.step, SLICE.count - 1);
    const [low, high] = [Math.floor(at), Math.min(Math.floor(at) + 1, SLICE.count - 1)];
    const axes = viewAxes(view);
    globe.set('resolution', canvas.width, canvas.height);
    globe.set('center', x * pixelRatio, canvas.height - y * pixelRatio);
    globe.set('radius', radius * pixelRatio);
    globe.set('space', space);
    globe.set('time', time);
    globe.set('slices', closestLoaded(low), closestLoaded(high));
    globe.set('blendAge', at - low);
    globe.set('known', 1 - Math.min(1, Math.max(0, (age - 540) / 40)));
    globe.set('ice', age > 600 && age < 800 ? 1.1 : 0.07 + scene.ice * 0.16);
    globe.set('lava', Math.max(0, (scene.lava - 0.6) / 0.4));
    globe.set('glow', glow);
    globe.set('impact', ...viewAxes(impact).outward);
    Object.entries(axes).forEach(([name, v]) => globe.set(name, ...v));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); onError(new Error('WebGL context lost')); });
  return { resize, watchSpeed, drawLandscape, drawGlobe, loadAges, loadAll };
};
