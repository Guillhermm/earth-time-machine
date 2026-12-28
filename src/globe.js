import { linked } from './context.js';

export const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

export const NOISE = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float starfield(vec2 p, float density) {
  vec2 cell = floor(p);
  vec2 spot = vec2(hash(cell + 11.0), hash(cell + 23.0)) * 0.7 + 0.15;
  float size = 0.05 + 0.1 * pow(hash(cell + 5.0), 4.0);
  return step(1.0 - density, hash(cell)) * smoothstep(size, size * 0.3, length(fract(p) - spot));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 4; i++) { sum += amp * noise(p); p = p * 2.03 + 17.1; amp *= 0.5; }
  return sum;
}
float cracks(vec2 p) {
  float n = abs(fbm(p) - 0.47) * 2.0;
  return smoothstep(0.09, 0.0, n);
}`;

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
  const shaders = [compile(gl, gl.VERTEX_SHADER, VERTEX), compile(gl, gl.FRAGMENT_SHADER, fragment)];
  shaders.forEach((shader) => gl.attachShader(handle, shader));
  gl.bindAttribLocation(handle, 0, 'corner');
  gl.linkProgram(handle);
  if (!linked(gl, handle, shaders)) throw new Error(gl.getProgramInfoLog(handle));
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
