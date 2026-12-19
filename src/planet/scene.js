import { program, viewAxes } from '../globe.js';
import { FOCAL } from './camera.js';
import { PLANET } from './shaders.js';

export const MAP_STEP = 5;
export const OLDEST_MAP = 540;

// The two maps around an age and how far it is from one to the other.
export const mapsAround = (age) => {
  const at = Math.min(age, OLDEST_MAP) / MAP_STEP;
  const low = Math.floor(at);
  return { older: Math.min(low + 1, OLDEST_MAP / MAP_STEP) * MAP_STEP, newer: low * MAP_STEP, mixed: 1 - (at - low) };
};

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export const createPlanet = (canvas, { world, region, ice, wind, bounds }) => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const { handle, set } = program(gl, PLANET);
  gl.useProgram(handle);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  ['older', 'newer', 'world', 'region', 'frozen', 'winds'].forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(handle, name), unit));
  const wide = gl.getExtension('EXT_texture_filter_anisotropic');

  const texture = (unit, image, inner, outer, wrap) => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, outer, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return made;
  };
  texture(2, world, gl.RGB8, gl.RGB, gl.REPEAT);
  if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  texture(3, region, gl.RGB8, gl.RGB, gl.CLAMP_TO_EDGE);
  texture(4, ice, gl.R8, gl.RED, gl.REPEAT);
  texture(5, wind, gl.RGB8, gl.RGB, gl.REPEAT);
  set('bounds', bounds.west, bounds.east, bounds.south, bounds.north);

  const maps = new Map();
  const pending = new Map();
  const load = (age) => {
    if (!pending.has(age)) {
      pending.set(age, (async () => {
        const reply = await fetch(`data/elevation/${age}.webp`);
        if (!reply.ok) throw new Error(`Elevation map ${age} Ma: ${reply.status}`);
        const image = await createImageBitmap(await reply.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        maps.set(age, texture(0, image, gl.R8, gl.RED, gl.REPEAT));
      })().catch((error) => { pending.delete(age); throw error; }));
    }
    return pending.get(age);
  };
  const closest = (age) => maps.get([...maps.keys()].reduce((a, b) => (Math.abs(b - age) < Math.abs(a - age) ? b : a)));

  // Slow devices get fewer pixels rather than fewer frames.
  let ratio = Math.min(devicePixelRatio || 1, 1.5);
  let slow = 0;
  const watchSpeed = (ms) => {
    slow = ms > 30 && ms < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 25 && ratio > 0.5) { ratio *= 0.8; slow = 0; }
  };

  const draw = (view, moment, { middle, impactAt, time, veil }) => {
    const [width, height] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    gl.viewport(0, 0, width, height);
    const { older, newer, mixed } = mapsAround(moment.age);
    [older, newer].forEach((age, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, closest(age)); });
    set('resolution', width, height);
    set('center', width / 2, height / 2 + (middle * height) / 2);
    set('range', view.distance);
    set('focal', FOCAL);
    set('time', time);
    set('mixed', mixed);
    set('known', 1 - smooth(OLDEST_MAP, OLDEST_MAP + 50, moment.age));
    set('photo', 1 - smooth(0.1, MAP_STEP, moment.age));
    set('plants', 1 - smooth(360, 430, moment.age));
    set('southCap', moment.south);
    set('northCap', moment.north);
    ['sheets', 'sea', 'lava', 'impact'].forEach((name) => set(name, moment[name]));
    set('veil', veil);
    set('impactAt', ...viewAxes(impactAt).outward);
    Object.entries(viewAxes(view)).forEach(([name, v]) => set(name, ...v));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return { draw, load, watchSpeed };
};
