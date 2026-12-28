// The light of the city: a fixed sun, the depth maps of what stands in its way, and the GLSL every shader lights a surface with.

export const SUN = [0.52, 0.66, -0.54];
export const UNIT = 14;
// Half the side, in meters at eye height, of the squares of ground each sun map covers: one close enough for a baluster, one for
// the street, one for the town. The footprint map looks straight down and tells what stands on the ground.
export const RANGES = [28, 140, 800];
export const FOOT = 40;
// Strollers and boats never stand still, so they have a map of their own around the eye, drawn on every frame.
export const MOVERS = 4;
export const MOVING = 60;
const HIGHEST = 3200;

// How many maps each mode draws and how fine: the light modes drop the town map and the footprints, and the second all of them.
export const lampsFor = (light) => (light > 1 ? { size: 1, layers: [] } : light ? { size: 1024, layers: [0, 1] } : { size: 2048, layers: [0, 1, 2, 3, MOVERS] });

const normal = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const toward = normal(SUN.map((v) => -v));
const rightward = normal(cross(toward, [0, 1, 0]));
const SUNWARD = { r: rightward, u: cross(rightward, toward), f: toward };
const DOWNWARD = { r: [1, 0, 0], u: [0, 0, -1], f: [0, -1, 0] };

// An orthographic camera: half meters to each side of the center, deep meters before and behind it.
export const lampMatrix = ({ r, u, f }, center, half, deep) => new Float32Array([
  r[0] / half, u[0] / half, f[0] / deep, 0,
  r[1] / half, u[1] / half, f[1] / deep, 0,
  r[2] / half, u[2] / half, f[2] / deep, 0,
  -dot(r, center) / half, -dot(u, center) / half, -dot(f, center) / deep, 1,
]);

// The maps a view wants. A map's center moves in steps of a quarter of its half side, a whole number of its texels, so shadows do
// not crawl as the eye moves and the map is drawn again only past a step. Ranges double as the eye rises.
export const planLamps = ({ eye, target, clearance, ground, light = 0 }) => {
  const { size, layers } = lampsFor(light);
  const grow = 2 ** Math.floor(Math.log2(Math.max(1, clearance / 25)));
  const [x, z] = clearance < 25 ? [eye[0], eye[2]] : [target[0], target[1]];
  return layers.flatMap((layer) => {
    const flat = layer === 3;
    const half = flat ? FOOT : layer === MOVERS ? MOVING : RANGES[layer] * grow;
    if (half > HIGHEST || ((flat || layer === MOVERS) && clearance > 60)) return [];
    const basis = flat ? DOWNWARD : SUNWARD;
    const step = half / 4;
    const snapped = (axis, at) => Math.round(dot(axis, at) / step) * step;
    const at = [x, ground(x, z), z];
    const [a, b, c] = [basis.r, basis.u, basis.f].map((axis) => snapped(axis, at));
    const center = [0, 1, 2].map((i) => basis.r[i] * a + basis.u[i] * b + basis.f[i] * c);
    const deep = flat ? 60 : Math.max(250, half * 2.2);
    return [{
      layer, size, half, deep, center,
      key: `${a} ${b} ${c} ${half}`,
      matrix: lampMatrix(basis, center, half, deep),
      // How far from the eye a caster may stand and still be on the map.
      reach: Math.hypot(center[0] - eye[0], center[2] - eye[2]) + half * 1.8,
    }];
  });
};

// The time a map was drawn for: one of another time is not read. What else redraws a map belongs in its key.
export const lampStamp = ({ year, from, to, blend, sea }, surveyed) => `${year} ${from} ${to} ${blend} ${sea} ${surveyed}`;

// Which of the wanted maps to draw this frame. Those never drawn are all drawn at once, so a first frame is complete. After that one
// a frame, the closest first: a map keeps the matrix it was drawn with, so it stays right while it waits. With atOnce, every
// stale one is drawn now. The one of what moves is drawn besides, on every frame.
export const dueLamps = (wanted, drawn, stamp, atOnce = false) => {
  const stale = wanted.filter(({ layer, key }) => layer !== MOVERS && (drawn.get(layer)?.key !== key || drawn.get(layer).stamp !== stamp));
  const fresh = stale.filter(({ layer }) => !drawn.has(layer));
  return [...(atOnce ? stale : fresh.length ? fresh : stale.slice(0, 1)), ...wanted.filter(({ layer }) => layer === MOVERS)];
};

// How much of a map shows. One drawn for another time shows nothing, and once drawn again it comes in over a few frames.
export const FADE_FRAMES = 6;
// The shadows come in over this long when the eye comes down to where they show, rather than in one frame.
export const FADE_MS = 400;

export const createLamps = (gl, light = 0) => {
  const { size, layers } = lampsFor(light);
  const depth = (side, count) => {
    const handle = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT16, side, side, count);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v));
    gl.activeTexture(gl.TEXTURE0);
    return handle;
  };
  // Bound while the maps are drawn: a map may not be read and written at once.
  const blank = depth(1, 1);
  // As many layers as the mode draws; a layer's number is its place in the array.
  const count = layers.length ? Math.max(...layers) + 1 : 0;
  const frame = gl.createFramebuffer();
  // A map that cannot be drawn to would read as shade all over. Half the size is tried, and failing that there are no maps
  // and everything stands in full sun.
  const make = (side) => {
    const map = depth(side, count);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.drawBuffers([gl.NONE]);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, map, 0, 0);
    const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (whole) return { map, side };
    gl.deleteTexture(map);
    return null;
  };
  const made = count ? make(size) ?? make(size / 2) : null;
  const maps = made?.map ?? blank;
  const side = made?.side ?? 0;
  const slots = MOVERS + 1;
  const matrices = new Float32Array(16 * slots);
  const on = new Float32Array(slots);
  const texel = new Float32Array(slots);
  const drawn = new Map();
  // When the maps in use began to be, to fade them in.
  let since = null;
  // Counts the drawings of the maps that stay, for what is read off them once.
  let version = 0;
  const NONE = new Float32Array(slots);
  const bind = (map) => {
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
    gl.activeTexture(gl.TEXTURE0);
  };
  bind(maps);

  // paint draws the casters with the given camera. Returns how many maps were drawn.
  // look is what else the maps show, the streets swapped in and the detail of the mode: a change of it redraws them in turn,
  // and each is read as it was until its turn comes, unless all are asked for at once.
  const update = (lamps, stamp, paint, look = '', now, atOnce) => {
    if (now !== undefined) since = lamps.length ? since ?? now : null;
    const faded = now === undefined || since === null ? 1 : Math.min(1, (now - since) / FADE_MS);
    const wanted = (side ? lamps : []).map((lamp) => ({ ...lamp, key: `${lamp.key} ${look}` }));
    const due = dueLamps(wanted, drawn, stamp, atOnce);
    version += due.filter(({ layer }) => layer !== MOVERS).length;
    if (due.length) {
      bind(blank);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.drawBuffers([gl.NONE]);
      gl.viewport(0, 0, side, side);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      due.forEach((lamp) => {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, maps, 0, lamp.layer);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        paint(lamp);
        const old = drawn.get(lamp.layer);
        const late = old !== undefined && old.stamp !== stamp && lamp.layer !== MOVERS;
        drawn.set(lamp.layer, { key: lamp.key, stamp, shown: late ? 0 : old?.shown ?? 1 });
        matrices.set(lamp.matrix, lamp.layer * 16);
        texel[lamp.layer] = (lamp.half * 2) / side;
      });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      bind(maps);
    }
    on.fill(0);
    wanted.forEach(({ layer }) => {
      const map = drawn.get(layer);
      if (!map || map.stamp !== stamp) return;
      map.shown = Math.min(1, map.shown + 1 / FADE_FRAMES);
      on[layer] = map.shown * faded;
    });
    return due.length;
  };
  // While a map is being drawn every map reads as missing.
  const upload = (at, casting = false) => {
    gl.uniform1i(at('lampMaps'), UNIT);
    gl.uniformMatrix4fv(at('lamps'), false, matrices);
    gl.uniform1fv(at('lampTexel'), texel);
    gl.uniform1fv(at('lampOn'), casting ? NONE : on);
  };
  // After maps drawn only in part, all are drawn again, or the one named.
  const forget = (layer) => (layer === undefined ? drawn.clear() : drawn.delete(layer));
  // A mark of the maps as they are read now, or none while one of them is missing or still coming in.
  const mark = () => (on.slice(0, MOVERS).some((v) => v > 0 && v < 1) || !on.slice(0, MOVERS).some(Boolean) ? null : `${version} ${on.slice(0, MOVERS).join('')}`);
  return { update, upload, forget, mark };
};

// Shared by every shader through its common head, after heightAt. A surface calls daylight() once for the color to multiply its own
// with: the sum is done in linear light and handed back encoded, which for a plain gamma is the same as lighting linear color.
export const LIGHT = `
precision highp sampler2DArrayShadow;
uniform sampler2DArrayShadow lampMaps;
uniform mat4 lamps[5];
uniform float lampOn[5], lampTexel[5];
const vec3 SUNSHINE = vec3(2.05, 1.85, 1.52), SKYSHINE = vec3(0.23, 0.29, 0.40), EARTHSHINE = vec3(0.44, 0.35, 0.23);
// From high up the ground is the satellite picture and must meet the planet page, so the new light fades out on the way there.
float aloft() { return smoothstep(2000.0, 9000.0, eye.y); }
float taps(int i, vec2 uv, float ref, float spread) {
  float a = texture(lampMaps, vec4(uv + spread * vec2(-0.94, -0.34), float(i), ref));
  float b = texture(lampMaps, vec4(uv + spread * vec2(0.34, -0.94), float(i), ref));
  float c = texture(lampMaps, vec4(uv + spread * vec2(0.94, 0.34), float(i), ref));
  float d = texture(lampMaps, vec4(uv + spread * vec2(-0.34, 0.94), float(i), ref));
  return 0.25 * (a + b + c + d);
}
float softTaps(int i, vec2 uv, float ref, float spread) {
  return 0.2 * texture(lampMaps, vec4(uv, float(i), ref)) + 0.8 * taps(i, uv, ref, 0.75 * spread);
}
// Sun through a crown falls in flecks, which the same ground point sees through every layer of leaves. A leaf card asks this
// while it is drawn onto a map, and leaves the hole open. A map too coarse to hold the flecks takes larger ones: small ones come
// out as stripes on a slope.
uniform float lampGrain;
bool sunFleck(vec3 p) {
  vec2 q = (p.xz - sun.xz / sun.y * p.y) * min(1.0, 0.04 / max(lampGrain, 0.001));
  return noise(q * 1.7) * 0.65 + noise(q * 4.3 + 31.0) * 0.35 > 0.57;
}
// Meters, about, that a shadow is smeared over; none but where the ground's own shader asks.
float smear = 0.0;
// The ground's and every surface's near-ground reading comes off two pictures seen from above (groundmask.js).
precision mediump sampler2DArray;
uniform sampler2DArray maskNear, maskFar;
uniform vec4 maskAt[2];
uniform vec4 maskPage;
vec2 maskedAt(vec2 p) {
  vec2 near = (p - maskAt[0].xy) * maskAt[0].z, far = (p - maskAt[1].xy) * maskAt[1].z;
  // w is how far a picture has faded in; the far one stands under the close one while that one does.
  float close = maskAt[0].w * smoothstep(0.0, 0.06, min(min(near.x, 1.0 - near.x), min(near.y, 1.0 - near.y)));
  if (close >= 1.0) return textureLod(maskNear, vec3(near * maskPage.z, maskPage.x), 0.0).rg;
  vec2 seen = vec2(1.0);
  float outer = maskAt[1].w * smoothstep(0.0, 0.06, min(min(far.x, 1.0 - far.x), min(far.y, 1.0 - far.y)));
  if (outer > 0.0) seen.r = mix(1.0, textureLod(maskFar, vec3(far * maskPage.w, maskPage.y), 0.0).r, outer);
  return close > 0.0 ? mix(seen, textureLod(maskNear, vec3(near * maskPage.z, maskPage.x), 0.0).rg, close) : seen;
}
// What moves is not in the masks: one comparison of its own.
float moving(vec3 p, vec3 n) {
  if (lampOn[4] <= 0.0) return 1.0;
  vec3 s = (lamps[4] * vec4(p + n * 0.05, 1.0)).xyz * 0.5 + 0.5;
  return min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)) > 0.02 && s.z < 1.0 ? texture(lampMaps, vec4(s.xy, 4.0, s.z)) : 1.0;
}
// Whether a map holds a point, and where on it. A surface is read a little off itself so as not to shade itself: more
// where the sun grazes it, and never far.
bool covers(mat4 lamp, float texel, float on, vec3 p, vec3 n, float slant, out vec3 s) {
  float off = min(texel, 0.25);
  s = (lamp * vec4(p + n * off * (0.4 + slant) + sun * off * 0.2, 1.0)).xyz * 0.5 + 0.5;
  return on > 0.0 && min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)) >= 0.02 && s.z < 1.0;
}
#ifndef PLAIN
#ifndef CORNERS
float nearTap(vec2 uv, float ref, vec2 tilt, vec2 off) {
  return texture(lampMaps, vec4(uv + off, 0.0, ref + dot(tilt, off)));
}
// The finest map smoothed over its own texels, which else show as steps: most on a face the sun only grazes, where each is
// drawn out. ln is the face's normal through the map's matrix, side the map's texels, half_ its half side in meters, and
// reach how many texels out it looks: more on a wall, fewer on a floor, where the leaves' own shapes are what shows.
float softSun(vec2 uv, float ref, vec3 ln, float half_, float side, float reach) {
  float deep = max(250.0, half_ * 2.2), facing = clamp(-ln.z * deep, 0.2, 1.0);
  // Each tap is compared with the face's own depth there, so a wide one does not find the face shading itself.
  vec2 tilt = ln.xy * half_ * half_ / (facing * deep);
  vec2 lean = length(ln.xy) > 1e-6 ? normalize(ln.xy) : vec2(1.0, 0.0);
  // Under two texels: at two, a thin line can lie where no outer tap nor the middle one sees it and an inner one would.
  vec2 along = lean * (min(1.8, reach * mix(1.7, 1.0, smoothstep(0.2, 0.65, facing))) / side), across = vec2(-lean.y, lean.x) * (reach * 0.85 / side);
  float outer = nearTap(uv, ref, tilt, along) + nearTap(uv, ref, tilt, -along) + nearTap(uv, ref, tilt, across) + nearTap(uv, ref, tilt, -across);
  float middle = nearTap(uv, ref, tilt, vec2(0.0)), first = outer + middle;
  // Clear sun or clear shade, out there and in the middle, where a thin line may run between them: no more are read.
  if (first <= 0.0 || first >= 5.0) return 0.2 * first;
  vec2 a = 0.5 * (along + across), b = 0.5 * (along - across);
  float inner = nearTap(uv, ref, tilt, a) + nearTap(uv, ref, tilt, -a) + nearTap(uv, ref, tilt, b) + nearTap(uv, ref, tilt, -b);
  return (outer + 1.5 * inner + 2.0 * middle) / 12.0;
}
#endif
#endif
// How much of the sun reaches a point near the eye's finest map, at s on it.
float fineSun(vec3 p, vec3 n, vec3 s) {
#ifndef PLAIN
#ifndef CORNERS
  float close = 1.0 - smoothstep(16.0, 22.0, distance(p, eye));
  if (close > 0.0) {
    float side = float(textureSize(lampMaps, 0).x);
    float soft = softSun(s.xy, s.z, mat3(lamps[0]) * n, 0.5 * lampTexel[0] * side, side, mix(1.3, 0.7, smoothstep(0.7, 0.95, n.y)));
    return close < 1.0 ? mix(texture(lampMaps, vec4(s.xy, 0.0, s.z)), soft, close) : soft;
  }
#endif
#endif
  return texture(lampMaps, vec4(s.xy, 0.0, s.z));
}
// How much of the sun reaches a point: the finest map that holds it, and one comparison for what moves.
float sunAt(vec3 p, vec3 n) {
  float slant = 1.0 - clamp(dot(n, sun), 0.0, 1.0), lit = 1.0;
  vec3 s;
  if (covers(lamps[0], lampTexel[0], lampOn[0], p, n, slant, s)) lit = mix(1.0, fineSun(p, n, s), lampOn[0]);
  else if (covers(lamps[1], lampTexel[1], lampOn[1], p, n, slant, s)) lit = mix(1.0, texture(lampMaps, vec4(s.xy, 1.0, s.z)), lampOn[1]);
  else if (covers(lamps[2], lampTexel[2], lampOn[2], p, n, slant, s)) lit = mix(1.0, texture(lampMaps, vec4(s.xy, 2.0, s.z)), lampOn[2]);
  return min(lit, moving(p, n));
}
// Set by the ground's own shader. A steep bank is no wall: it is shaped apart from the height map, and measured against it as
// one it goes dark in patches.
bool soil = false;
// Less light where things meet: around the foot of what stands on the ground, and low on the walls themselves.
float contact(vec3 p, vec3 n) {
  float over = p.y - heightAt(p.xz);
  if (n.y < 0.6 && !soil) return lampOn[3] > 0.0 ? mix(0.4, 1.0, smoothstep(-0.05, 0.6, over)) : 1.0;
  // Level things standing clear of the ground are not darkened by what is under them.
  return over > 0.3 ? 1.0 : maskedAt(p.xz).g;
}
// The light on a surface facing n, seen being the share of the sun that reaches it.
vec3 lightOn(vec3 p, vec3 n, float seen) {
  vec3 tone = zenith / max(dot(zenith, vec3(0.333)), 0.05);
  vec3 sky = SKYSHINE * mix(vec3(1.0), tone, 0.35);
  // Out of the sun the sunlit road, walls and leaves around light a surface as much as the sky does, and they are warm: half
  // the sky's tint goes, at the same brightness.
  sky = mix(sky, vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), 0.5 * (1.0 - seen));
  vec3 l = SUNSHINE * max(dot(n, sun), 0.0) * seen + sky * (0.5 + 0.5 * n.y) + EARTHSHINE * (0.5 - 0.5 * n.y);
  vec3 d = pow(l * contact(p, n), vec3(1.0 / 2.2));
  return mix(d, vec3(0.62 + 0.55 * max(dot(n, sun), 0.0)), aloft());
}
vec3 daylight(vec3 p, vec3 n) { return lightOn(p, n, dot(n, sun) > 0.0 ? sunAt(p, n) : 0.0); }
// The tone curve of everything on the ground: a soft shoulder for the whites and a little more contrast.
vec3 toned(vec3 c) {
  vec3 t = min(c, vec3(0.76)) + 0.24 * (1.0 - exp(-max(c - 0.76, vec3(0.0)) / 0.3));
  t = mix(t, t * t * (3.0 - 2.0 * t), 0.2);
  return mix(t, c, aloft());
}
`;
