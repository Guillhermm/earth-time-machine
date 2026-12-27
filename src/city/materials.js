// The tiles of grain.js on the card and in the shaders: a surface keeps its own color and takes from them its grain, joints,
// cracks and relief.
import { KINDS, MATERIALS_OF } from './grain.js';

export { KINDS };
// Units 0 to 13 hold the pictures of the city, 14 the sun maps and 15 and 16 the ground pictures of light.
export const MATERIAL_UNIT = 18;
// How long the tiles take to come in once they have arrived, in milliseconds.
export const MATERIAL_FADE = 600;
// The light modes take no tiles: their surfaces are compiled without them (PLAIN in shaders.js).
export const MATERIAL_SIZE = 512;
// Bytes of graphics memory the array takes, mipmaps and all.
export const materialBytes = (size) => Math.round(size * size * 4 * MATERIALS_OF.length * (4 / 3));

// The texture array on its own unit: plain pixels until the worker hands the tiles over. Returns how much of them to show,
// from 0 to 1, with make() to ask for them: the city does once it has opened, so that they do not hold the opening back.
export const createMaterials = (gl, worker, size, wide, now = () => performance.now()) => {
  const texture = gl.createTexture();
  const upload = (side, pixels) => {
    gl.activeTexture(gl.TEXTURE0 + MATERIAL_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, side, side, MATERIALS_OF.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE0);
  };
  upload(1, new Uint8Array(MATERIALS_OF.flatMap(() => [128, 128, 128, 0])));
  gl.activeTexture(gl.TEXTURE0 + MATERIAL_UNIT);
  [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]
    .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, name, value));
  if (wide) gl.texParameterf(gl.TEXTURE_2D_ARRAY, wide.TEXTURE_MAX_ANISOTROPY_EXT, 2);
  gl.activeTexture(gl.TEXTURE0);
  let since = null;
  worker.onmessage = ({ data }) => {
    upload(size, data);
    since = now();
    worker.terminate();
  };
  const shown = () => (since === null ? 0 : Math.min(1, (now() - since) / MATERIAL_FADE));
  shown.make = () => worker.postMessage(size);
  return shown;
};

// A chain of choices, since some phone drivers refuse an array built in the shader.
const periods = MATERIALS_OF.map(({ period: [u, v] }, i) => {
  const size = `vec2(${u.toFixed(2)}, ${v.toFixed(2)})`;
  return i < MATERIALS_OF.length - 1 ? `kind == ${i} ? ${size} : ` : size;
}).join('');
// Shared by every shader through its common head.
export const MATERIALS = `
uniform mediump sampler2D finishMap;
uniform float finishShown;
// The finest scale of a painted or plastered wall, from the tile of grain.js read at two shifts that trade places, so that no
// repeat shows. lean is how far the relief tips the face.
float finished(vec2 q, vec3 along, inout vec3 n, float lean) {
  vec2 uv = q / 1.28, dx = dFdx(uv), dy = dFdy(uv);
  // Past a few centimeters to a pixel none of it shows, and one of the two readings is all there is outside the trade.
  float seen = 1.0 - smoothstep(0.015, 0.035, 1.28 * max(length(dx), length(dy)));
  if (seen <= 0.0) return 0.0;
  float turn = smoothstep(0.4, 0.6, noise(q * 1.9 + 5.0));
  vec3 t = turn < 1.0 ? textureGrad(finishMap, uv, dx, dy).rgb : vec3(0.0);
  if (turn > 0.0) t = mix(t, textureGrad(finishMap, uv.yx + vec2(0.37, 0.61), dx.yx, dy.yx).grb, turn);
  vec3 v = (t * (255.0 / 127.0) - 128.0 / 127.0) * finishShown * seen;
  n = normalize(n - (along * v.x + vec3(0.0, 1.0, 0.0) * v.y) * lean);
  return v.z * 3.0;
}
uniform mediump sampler2DArray materials;
uniform float materialsShown;
vec2 periodOf(int kind) { return ${periods}; }
// What a surface of a kind is made of at m, in meters along and up it: the factor its color takes in rgb and the mark of the
// tile in a. The relief tips n, along and across being the directions of m; dx and dy are how m changes across a pixel.
vec4 matterAt(int kind, vec2 m, vec2 dx, vec2 dy, vec3 along, vec3 across, inout vec3 n) {
  vec2 size = periodOf(kind), uv = m / size;
  dx /= size;
  dy /= size;
  // One reading: a second, to hide the repeat, cost more than the frame could give. Shaders vary the color over meters instead.
  vec4 t = textureGrad(materials, vec3(uv, float(kind)), dx, dy);
  vec3 v = (t.rgb * (255.0 / 127.0) - 128.0 / 127.0) * materialsShown;
  n = normalize(n - along * v.x - across * v.y);
  return vec4(vec3(1.0 + v.z * 0.5), t.a * materialsShown);
}
// The same for a surface of its own, not read at all where a pixel covers more than its joints are wide.
vec4 matter(int kind, vec2 m, vec3 along, vec3 across, inout vec3 n) {
  vec2 dx = dFdx(m), dy = dFdy(m);
  float seen = 1.0 - smoothstep(0.03, 0.06, max(length(dx), length(dy)));
  if (seen <= 0.0) return vec4(1.0, 1.0, 1.0, 0.0);
  vec3 tipped = n;
  vec4 made = matterAt(kind, m, dx, dy, along, across, tipped);
  n = normalize(mix(n, tipped, seen));
  return mix(vec4(1.0, 1.0, 1.0, 0.0), made, seen);
}
// The same tile read once, for the walls of houses, which have no paint of their own to break a repeat.
float finishedOnce(vec2 q, vec3 along, inout vec3 n, float lean) {
  vec2 dx = dFdx(q), dy = dFdy(q);
  // As above, not read where a pixel covers more than any of it.
  float seen = 1.0 - smoothstep(0.04, 0.08, max(length(dx), length(dy)));
  if (seen <= 0.0) return 0.0;
  vec3 v = (textureGrad(finishMap, q / 1.28, dx / 1.28, dy / 1.28).rgb * (255.0 / 127.0) - 128.0 / 127.0) * finishShown * seen;
  n = normalize(n - (along * v.x + vec3(0.0, 1.0, 0.0) * v.y) * lean);
  return v.z * 3.0;
}
// Dirt where weather puts it: runs below the eaves, at h = top, and splashed earth at the foot, each t meters along.
vec3 weather(vec3 c, float t, float h, float top, float age) {
  float fine = 1.0 - smoothstep(0.05, 0.4, fwidth(t));
  // Most of a wall is neither under its eaves nor at its foot: none of the noise is worked out there.
  if (top > 0.5 && h > top - 2.0 && fine > 0.0) {
    float run = smoothstep(0.55, 0.85, noise(vec2(t * 9.0, h * 0.35))) * smoothstep(0.4, 0.75, noise(vec2(t * 1.3, 3.0)));
    float under = top > 0.5 ? smoothstep(top - 0.6 - 1.4 * noise(vec2(t * 2.1, 9.0)), top - 0.05, h) : 0.0;
    c *= 1.0 - (0.08 + 0.26 * age) * run * under * fine;
  }
  if (h >= 1.0) return c;
  float splash = smoothstep(0.55, 0.0, h - 0.3 * noise(vec2(t * 3.0, h * 4.0)) - 0.15 * noise(vec2(t * 17.0, h * 17.0)) * fine);
  return mix(c, c * vec3(0.66, 0.58, 0.48), splash * (0.35 + 0.5 * age));
}
`;
