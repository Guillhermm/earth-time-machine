const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform mat4 camera;
uniform vec3 eye, sun;
uniform vec2 span, cells;
uniform vec4 moment;
uniform float shares[5];
uniform float time;
uniform sampler2D ground, today, before, growth;
const vec3 HAZE = vec3(0.79, 0.86, 0.89);
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float heightAt(vec2 p) { return textureLod(ground, p / span, 0.0).r; }
float cityAt(vec2 uv) {
  vec4 s = textureLod(growth, uv, 0.0);
  return clamp(dot(s, vec4(shares[0], shares[1], shares[2], shares[3])) + shares[4], 0.0, 1.0) * (1.0 - moment.y);
}
vec3 hazed(vec3 c, vec3 p) {
  float far = distance(p, eye);
  vec2 edge = min(p.xz, span - p.xz);
  float rim = 1.0 - smoothstep(0.0, 1100.0, min(edge.x, edge.y));
  return mix(c, HAZE, max(1.0 - exp(-pow(far / 26000.0, 1.6)), rim));
}`;

export const TERRAIN_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
uniform vec3 tile;
out vec3 spot;
out float raw;
void main() {
  vec2 cell = min(tile.xy + corner.xy * tile.z, cells - 1.0);
  raw = texelFetch(ground, ivec2(cell), 0).r;
  vec2 p = (cell + 0.5) / cells * span;
  spot = vec3(p.x, max(raw, moment.z) - corner.z * 60.0, p.y);
  gl_Position = camera * vec4(spot, 1.0);
}`;

export const TERRAIN_FRAGMENT = `${COMMON}
in vec3 spot;
in float raw;
out vec4 color;
void main() {
  vec2 uv = spot.xz / span;
  float sea = moment.z;
  float far = distance(spot, eye);
  vec2 e = vec2(span.x / cells.x, 0.0);
  vec3 n = normalize(vec3(heightAt(spot.xz - e.xy) - heightAt(spot.xz + e.xy), 2.0 * e.x, heightAt(spot.xz - e.yx) - heightAt(spot.xz + e.yx)));
  float light = 0.62 + 0.55 * max(dot(n, sun), 0.0);
  vec3 now = texture(today, uv).rgb, then = texture(before, uv).rgb;
  vec3 land = mix(then, now, cityAt(uv));
  float close = exp(-far / 900.0);
  float grain = noise(spot.xz * 0.9) * 0.6 + noise(spot.xz * 4.0) * 0.4;
  land *= 1.0 + (grain - 0.5) * 0.5 * close;
  float patches = noise(spot.xz / 260.0) * 0.6 + noise(spot.xz / 70.0) * 0.4;
  vec3 open = mix(vec3(0.60, 0.55, 0.36), vec3(0.36, 0.42, 0.24), patches) * (0.9 + 0.2 * grain);
  land = mix(land, mix(land, open, 0.35 + 0.4 * smoothstep(0.35, 0.65, patches)), moment.w * smoothstep(60.0, 10.0, raw));
  land = mix(land, open, smoothstep(0.2, -0.6, raw) * step(sea, -5.0));
  land *= light * vec3(1.03, 1.0, 0.96);
  land = mix(land, 0.62 + (land - 0.62) * 0.35, step(vec3(0.62), land));

  float depth = sea - raw;
  vec3 look = normalize(spot - eye);
  float calm = exp(-far / 1800.0);
  vec2 w = spot.xz;
  vec3 ripple = normalize(vec3((noise(w * 0.22 + time * 0.5) + noise(w * 0.07 - time * 0.22) - 1.0) * 0.16 * calm, 1.0, (noise(w * 0.2 - time * 0.45 + 9.0) + noise(w * 0.06 + time * 0.2 + 5.0) - 1.0) * 0.16 * calm));
  float rim = pow(1.0 - max(dot(-look, ripple), 0.0), 4.0);
  vec3 shallow = mix(vec3(0.42, 0.50, 0.40), vec3(0.12, 0.36, 0.42), smoothstep(0.0, 9.0, depth));
  vec3 water = mix(shallow, now * 0.9 + vec3(0.02, 0.06, 0.07), (1.0 - moment.y) * smoothstep(0.0, 1.0, -raw));
  water = mix(water, HAZE * 0.96, rim * 0.65);
  water += pow(max(dot(reflect(look, ripple), sun), 0.0), 220.0) * 0.5;
  float foam = smoothstep(0.55, 0.0, abs(depth - 0.45 - 0.35 * sin(time * 0.5 + noise(w * 0.02) * 6.0))) * noise(w * 0.35 + time * 0.2);
  water = mix(water, vec3(0.95), foam * 0.55 * step(abs(sea), 0.5) * exp(-far / 5000.0));

  color = vec4(hazed(mix(land, water, smoothstep(-0.03, 0.06, depth)), spot), 1.0);
}`;

export const BUILDING_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 place;
layout(location = 2) in vec2 size;
layout(location = 3) in vec2 turnTall;
layout(location = 4) in vec2 bornLuck;
out vec3 spot;
out vec3 local;
flat out vec4 trait;
void main() {
  vec2 center = place * span;
  float tall = turnTall.y * 655.35, luck = bornLuck.y, born = bornLuck.x * 65535.0;
  // The map starts in 1975, so anything older leaves gradually between that year and the empty shore.
  if (born <= 1975.0) born = 1900.0 + 70.0 * luck;
  float rise = clamp((moment.x - born) / 1.5 + 1.0, 0.0, 1.0);
  vec2 s = size * 655.35;
  float house = step(tall, 7.0) * step(s.x * s.y, 420.0);
  float peak = corner.y > 1.5 ? house * min(s.x, s.y) * 0.22 : 0.0;
  float a = turnTall.x * 3.14159265;
  vec2 p = corner.xz * s * (corner.y > 0.5 ? 1.0 + house * 0.06 : 1.0);
  float base = heightAt(center);
  local = vec3(corner.xz * s, min(corner.y, 1.0) * tall + peak);
  spot = vec3(center.x + p.x * cos(a) - p.y * sin(a), base - 1.5 + (local.z + 1.5) * rise, center.y + p.x * sin(a) + p.y * cos(a));
  trait = vec4(luck, house, tall, corner.y);
  gl_Position = rise <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : camera * vec4(spot, 1.0);
}`;

export const BUILDING_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 local;
flat in vec4 trait;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (dot(n, eye - spot) < 0.0) n = -n;
  float roof = smoothstep(0.5, 0.7, n.y);
  float luck = trait.x, pick = fract(luck * 17.3);
  vec3 wall = mix(vec3(0.93, 0.90, 0.84), vec3(0.86, 0.80, 0.70), pick);
  wall = mix(wall, vec3(0.80, 0.70, 0.60), step(0.86, fract(luck * 7.7)));
  float far = distance(spot, eye);
  float floors = fract(max(local.z, 0.0) / 3.1), along = fract((abs(n.x) > abs(n.z) ? spot.z : spot.x) / 3.4);
  float pane = step(0.35, floors) * step(floors, 0.75) * step(0.25, along) * step(along, 0.7) * step(0.2, local.z);
  wall = mix(wall, vec3(0.28, 0.34, 0.38), pane * 0.75 * exp(-far / 700.0));
  vec3 tile = mix(vec3(0.70, 0.40, 0.28), vec3(0.58, 0.34, 0.26), pick);
  tile = mix(tile, vec3(0.66, 0.65, 0.62), step(0.72, fract(luck * 5.1)));
  vec3 slab = mix(vec3(0.74, 0.73, 0.70), vec3(0.60, 0.60, 0.59), pick);
  vec3 c = mix(wall, mix(slab, tile, trait.y), roof);
  c *= 0.58 + 0.55 * max(dot(n, sun), 0.0);
  color = vec4(hazed(c, spot), 1.0);
}`;

export const ROAD_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in float wide;
out vec3 spot;
out float alpha;
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span;
  vec2 d = b - a;
  vec2 along = d / max(length(d), 0.01);
  vec2 p = mix(a, b, corner.x) + vec2(-along.y, along.x) * corner.z * wide * 655.35;
  float h = heightAt(p);
  spot = vec3(p.x, h + 0.25, p.y);
  alpha = cityAt((a + b) * 0.5 / span) * step(moment.z - 0.2, h);
  gl_Position = camera * vec4(spot, 1.0);
  gl_Position.z -= 0.0006 * gl_Position.w;
}`;

export const ROAD_FRAGMENT = `${COMMON}
in vec3 spot;
in float alpha;
out vec4 color;
void main() {
  vec3 c = vec3(0.43, 0.42, 0.41) * (0.94 + 0.12 * noise(spot.xz * 1.4));
  color = vec4(hazed(c, spot), alpha * 0.9 * (1.0 - smoothstep(5000.0, 11000.0, distance(spot, eye))));
}`;

export const TREE_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
uniform vec4 grove;
out vec3 spot;
out vec3 tint;
out float up;
void main() {
  float side = grove.w;
  vec2 cell = floor(grove.xy / grove.z) + vec2(mod(float(gl_InstanceID), side), floor(float(gl_InstanceID) / side)) - side * 0.5;
  vec2 luck = vec2(hash(cell), hash(cell + 71.0));
  vec2 p = (cell + 0.15 + 0.7 * luck) * grove.z;
  vec2 uv = p / span;
  float h = heightAt(p), city = cityAt(uv);
  vec3 c = mix(textureLod(before, uv, 0.0).rgb, textureLod(today, uv, 0.0).rgb, city);
  float green = smoothstep(1.02, 1.14, c.g / max(c.r, 0.01)) * smoothstep(1.0, 1.06, c.g / max(c.b, 0.01)) * smoothstep(0.40, 0.28, c.g);
  float grow = green * step(0.6, h) * step(moment.z + 0.3, h) * step(0.02, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
  grow *= 1.0 - smoothstep(0.75, 1.0, distance(p, grove.xy) / (side * 0.5 * grove.z));
  grow *= 1.0 - step(fract(luck.x * 9.1), moment.w * 0.75);
  float size = (3.6 + 3.2 * luck.y) * grow;
  float tall = (9.0 + 7.0 * luck.x) * grow;
  up = corner.y;
  spot = vec3(p.x + corner.x * size, h - 0.5 + corner.y * tall, p.y + corner.z * size);
  tint = mix(c, vec3(0.20, 0.34, 0.15), 0.45) * (0.8 + 0.5 * luck.y);
  gl_Position = grow < 0.25 ? vec4(2.0, 2.0, 2.0, 1.0) : camera * vec4(spot, 1.0);
}`;

export const TREE_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 tint;
in float up;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (dot(n, eye - spot) < 0.0) n = -n;
  float leaf = noise(spot.xz * 2.3 + spot.y * 1.7) * 0.6 + noise(spot.zy * 5.0 + spot.x) * 0.4;
  vec3 c = tint * (0.45 + 0.6 * up) * (0.65 + 0.5 * max(dot(n, sun), 0.0)) * (0.7 + 0.6 * leaf);
  color = vec4(hazed(c, spot), 1.0);
}`;

export const SKY_VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 1.0, 1.0); }`;

export const SKY_FRAGMENT = `${COMMON}
uniform mat4 unproject;
uniform vec2 screen;
out vec4 color;
void main() {
  vec4 a = unproject * vec4(gl_FragCoord.xy / screen * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(a.xyz / a.w - eye);
  vec3 c = mix(HAZE, vec3(0.36, 0.60, 0.80), smoothstep(0.0, 0.5, d.y));
  vec2 q = d.xz / max(d.y + 0.12, 0.05);
  float puff = noise(q * 1.6 + time * 0.004) * 0.55 + noise(q * 3.7 - time * 0.006) * 0.3 + noise(q * 8.0) * 0.15;
  c = mix(c, vec3(0.97), smoothstep(0.56, 0.8, puff) * smoothstep(0.03, 0.25, d.y) * 0.8);
  c += pow(max(dot(d, sun), 0.0), 900.0) * 0.6;
  color = vec4(c, 1.0);
}`;
