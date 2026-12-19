import { PERIOD } from './swell.js';

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform mat4 camera;
uniform vec3 eye, sun;
uniform vec2 span, cells;
uniform vec4 moment, cover;
uniform vec3 haze, zenith;
uniform float beasts;
uniform float shares[5];
uniform float time, swell;
uniform sampler2D ground, today, before, growth, y1975, y2000, arrival;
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
float clearing(vec2 p) { return smoothstep(0.58, 0.66, noise(p / 230.0) * 0.8 + noise(p / 60.0) * 0.2); }
vec3 jungle(vec2 p) {
  float n = noise(p / 420.0) * 0.5 + noise(p / 60.0) * 0.3 + noise(p / 14.0) * 0.2;
  return mix(vec3(0.13, 0.24, 0.11), vec3(0.27, 0.38, 0.17), n);
}
float heightAt(vec2 p) { return textureLod(ground, p / span, 0.0).r; }
float cityAt(vec2 uv) {
  vec4 s = textureLod(growth, uv, 0.0);
  return clamp(dot(s, vec4(shares[0], shares[1], shares[2], shares[3])) + shares[4], 0.0, 1.0) * (1.0 - moment.y);
}
// Only the pictures in use are read: the trees run this for millions of corners.
vec3 groundNow(vec2 uv, vec2 dx, vec2 dy) {
  float y = moment.x;
  if (y <= 1975.0) return textureGrad(y1975, uv, dx, dy).rgb;
  if (y >= 2026.0) return textureGrad(today, uv, dx, dy).rgb;
  vec3 middle = textureGrad(y2000, uv, dx, dy).rgb;
  if (y == 2000.0) return middle;
  return y < 2000.0 ? mix(textureGrad(y1975, uv, dx, dy).rgb, middle, (y - 1975.0) / 25.0) : mix(middle, textureGrad(today, uv, dx, dy).rgb, (y - 2000.0) / 26.0);
}
vec3 groundAt(vec2 uv, vec2 dx, vec2 dy) {
  if (moment.y >= 1.0) return textureGrad(before, uv, dx, dy).rgb;
  vec3 now = groundNow(uv, dx, dy);
  return moment.y > 0.0 ? mix(now, textureGrad(before, uv, dx, dy).rgb, moment.y) : now;
}
// One wind moves the clouds, their shadows, the trees and the ripples. It comes from the east-northeast, as it does here on average.
const vec2 WIND = vec2(-0.87, 0.49);
const float CEILING = 1500.0;
float gust(vec2 p) {
  vec2 q = p - WIND * time * 9.0;
  return noise(q / 75.0) * 0.65 + noise(q / 24.0 + 4.0) * 0.35;
}
// Clouds go three times faster than the gusts, or they would seem to stand still.
float puffs(vec2 p) {
  vec2 q = (p - WIND * time * 27.0) / CEILING;
  return noise(q * 1.6) * 0.55 + noise(q * 3.7 + time * 0.012) * 0.3 + noise(q * 8.0 - time * 0.02) * 0.15;
}
vec3 shaded(vec3 c, vec3 p, float dark) {
  return c * (1.0 - dark * smoothstep(0.50, 0.72, puffs(p.xz + sun.xz / sun.y * (CEILING - p.y))) * (1.0 - step(0.05, cover.w)));
}
vec3 hazed(vec3 c, vec3 p) {
  float far = distance(p, eye);
  vec2 edge = min(p.xz, span - p.xz);
  float rim = 1.0 - smoothstep(0.0, 1100.0, min(edge.x, edge.y));
  return mix(c, haze, max(1.0 - exp(-pow(far / 26000.0, 1.6)), rim));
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
const float OMEGA = 6.2831853 / float(${PERIOD});
float arrivalOf(ivec2 at) { return texelFetch(arrival, clamp(at, ivec2(0), ivec2(cells) - 1), 0).r; }
// Not every phone filters textures this precise, so the blend between cells is done here.
float arrivalAt(vec2 uv) {
  vec2 g = uv * cells - 0.5, f = fract(g);
  ivec2 i = ivec2(floor(g));
  return mix(mix(arrivalOf(i), arrivalOf(i + ivec2(1, 0)), f.x), mix(arrivalOf(i + ivec2(0, 1)), arrivalOf(i + ivec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 uv = spot.xz / span;
  float sea = moment.z;
  float far = distance(spot, eye);
  vec2 e = vec2(span.x / cells.x, 0.0);
  vec3 n = normalize(vec3(heightAt(spot.xz - e.xy) - heightAt(spot.xz + e.xy), 2.0 * e.x, heightAt(spot.xz - e.yx) - heightAt(spot.xz + e.yx)));
  float light = 0.62 + 0.55 * max(dot(n, sun), 0.0);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec3 now = moment.y < 1.0 ? groundNow(uv, dx, dy) : vec3(0.0);
  vec3 land = moment.y > 0.0 ? mix(now, textureGrad(before, uv, dx, dy).rgb, moment.y) : now;
  float close = exp(-far / 900.0);
  float bare = cover.x + cover.y + cover.z + cover.w;
  float grain = close > 0.02 || bare > 0.0 ? noise(spot.xz * 0.9) * 0.6 + noise(spot.xz * 4.0) * 0.4 : 0.5;
  land *= 1.0 + (grain - 0.5) * 0.5 * close;
  float patches = bare > 0.0 ? noise(spot.xz / 260.0) * 0.6 + noise(spot.xz / 70.0) * 0.4 : 0.5;
  if (moment.w > 0.0) land = mix(land, jungle(spot.xz), moment.w * smoothstep(60.0, 8.0, raw));
  land *= mix(vec3(1.0), vec3(0.86, 0.95, 1.0), moment.w);
  float steep = 1.0 - n.y;
  vec3 rock = mix(vec3(0.42, 0.38, 0.34), vec3(0.55, 0.49, 0.42), patches);
  if (cover.x > 0.0) {
    vec3 meadow = mix(vec3(0.37, 0.43, 0.19), vec3(0.28, 0.37, 0.15), grain);
    vec3 wood = mix(mix(jungle(spot.xz), meadow, clearing(spot.xz) * (0.3 + 0.6 * exp(-far / 4000.0))), rock, smoothstep(0.22, 0.42, steep));
    wood = mix(wood, vec3(0.78, 0.71, 0.55), smoothstep(4.0, 1.0, raw));
    land = mix(land, wood, cover.x);
  }
  if (cover.y > 0.0) {
    float lines = 0.5 + 0.5 * sin(dot(spot.xz, vec2(0.75, 0.33)) * 1.5 + noise(spot.xz * 0.12) * 7.0);
    vec3 dune = mix(vec3(0.80, 0.52, 0.32), vec3(0.90, 0.66, 0.42), patches) * (1.0 - 0.10 * lines * close);
    land = mix(land, mix(dune, rock * vec3(1.05, 0.82, 0.68), smoothstep(0.20, 0.34, steep)), cover.y);
  }
  if (cover.z > 0.0) {
    vec3 snow = mix(vec3(0.88, 0.93, 0.96), vec3(0.97), patches);
    float crack = smoothstep(0.035, 0.0, abs(noise(spot.xz * vec2(0.012, 0.004)) - 0.5)) * exp(-far / 6000.0);
    snow = mix(snow, vec3(0.45, 0.66, 0.78), crack * 0.6);
    land = mix(land, mix(snow, rock * 0.8, smoothstep(0.16, 0.30, steep)), cover.z);
  }
  if (cover.w > 0.0) {
    vec3 crust = mix(vec3(0.13, 0.10, 0.10), vec3(0.24, 0.19, 0.17), patches) * (0.8 + 0.4 * grain);
    land = mix(land, crust, smoothstep(0.0, 0.4, cover.w));
  }
  land *= light * vec3(1.03, 1.0, 0.96);
  float top = max(land.r, max(land.g, land.b));
  land *= top > 0.62 ? (0.62 + (top - 0.62) * mix(0.35, 0.85, cover.z)) / top : 1.0;

  if (cover.w > 0.0) {
    vec2 flow = spot.xz / 340.0 + time * 0.004;
    float vein = abs(noise(flow + noise(flow * 2.3) * 1.4) - 0.5);
    float thin = abs(noise(spot.xz / 38.0 + noise(spot.xz / 90.0) * 2.0) - 0.5);
    float glow = smoothstep(0.02 + 0.20 * cover.w * cover.w, 0.0, vein) + 0.7 * smoothstep(0.05, 0.0, thin) * cover.w * exp(-far / 5000.0);
    glow *= smoothstep(0.05, 0.4, cover.w) * (1.0 - smoothstep(0.1, 0.3, steep)) * (0.85 + 0.15 * sin(time * 1.3 + vein * 60.0));
    land = mix(land, mix(vec3(0.95, 0.26, 0.05), vec3(1.0, 0.80, 0.34), glow), clamp(glow, 0.0, 1.0));
  }

  vec2 w = spot.xz;
  bool dryLand = sea - raw < -1.2;
  float turns = dryLand ? 0.0 : (OMEGA * (time - arrivalAt(uv)) + 2.2 * noise(w / 140.0) + 0.7 * noise(w / 17.0) * smoothstep(5.0, 1.0, sea - raw)) / 6.2831853;
  float crowded = fwidth(turns);
  if (dryLand) { color = vec4(hazed(shaded(land, spot, 0.26), spot), 1.0); return; }
  // Crests closer than a few pixels would only flicker.
  float crisp = swell * (1.0 - smoothstep(0.12, 0.4, crowded));
  float sets = 0.45 + 0.8 * noise(w / 210.0 - WIND * time * 0.02);
  float since = fract(turns);
  float depth = sea - raw;
  float surf = smoothstep(-0.5, 0.1, depth) * smoothstep(2.8, 1.2, depth) * step(-0.5, sea) * crisp;
  float shore = smoothstep(0.8, 0.0, abs(depth)) * crisp * step(-0.5, sea);
  depth += shore * 0.22 * sets * sin(turns * 6.2831853 - 1.2);
  land *= 1.0 - 0.28 * shore * smoothstep(-0.45, -0.1, depth);
  if (depth < -0.1) { color = vec4(hazed(shaded(land, spot, 0.26), spot), 1.0); return; }
  vec3 look = normalize(spot - eye);
  float calm = exp(-far / 1800.0);
  float rough = (0.08 + 0.2 * gust(w)) * calm;
  vec2 tilt = rough * vec2(noise(w * 0.22 - WIND * time * 0.5) + noise(w * 0.07 - WIND * time * 0.22) - 1.0, noise(w * 0.2 - WIND * time * 0.45 + 9.0) + noise(w * 0.06 - WIND * time * 0.2 + 5.0) - 1.0);
  if (crisp > 0.0 && depth > 0.0) {
    vec2 cell = span / cells;
    vec2 slow = vec2(arrivalAt(uv + vec2(0.7 / cells.x, 0.0)) - arrivalAt(uv - vec2(0.7 / cells.x, 0.0)), arrivalAt(uv + vec2(0.0, 0.7 / cells.y)) - arrivalAt(uv - vec2(0.0, 0.7 / cells.y))) / (1.4 * cell);
    // Waves grow as they slow down, until the depth no longer holds them.
    float tall = min(0.4 * pow(12.0 / max(depth, 0.4), 0.25), 0.39 * depth) * sets;
    tilt -= 1.7 * crisp * tall * OMEGA * slow * sin(turns * 6.2831853);
  }
  vec3 ripple = normalize(vec3(tilt.x, 1.0, tilt.y));
  float rim = pow(1.0 - max(dot(-look, ripple), 0.0), 4.0);
  vec3 shallow = mix(vec3(0.42, 0.50, 0.40), vec3(0.12, 0.36, 0.42), smoothstep(0.0, 9.0, depth));
  vec3 water = mix(shallow, now * 0.9 + vec3(0.02, 0.06, 0.07), (1.0 - moment.y) * smoothstep(0.0, 1.0, -raw));
  water = mix(water, haze * 0.96, rim * 0.65);
  water += pow(max(dot(reflect(look, ripple), sun), 0.0), 220.0) * 0.5;
  float lace = noise(w * 0.55) * 0.5 + noise(w * 1.9 + 3.0) * 0.5;
  float foam = surf * sets * exp(-since * 3.5) * smoothstep(0.0, 0.03 + crowded * 2.0, since) * smoothstep(0.25 + 0.4 * since, 0.75, lace + 0.25);
  foam = max(foam, shore * smoothstep(0.22, 0.0, abs(depth - 0.04)) * lace * 0.9);
  water = mix(water, vec3(0.95), min(foam, 1.0) * 0.85 * exp(-far / 6000.0));

  color = vec4(hazed(shaded(mix(land, water, smoothstep(-0.03, 0.06, depth)), spot, 0.12), spot), 1.0);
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
  // Never leave the viewer shut inside a building.
  vec2 off = eye.xz - center;
  vec2 inside = abs(vec2(off.x * cos(a) + off.y * sin(a), -off.x * sin(a) + off.y * cos(a))) - s * 0.5;
  if (max(inside.x, inside.y) < 2.0 && eye.y < base + tall + 1.0) rise = 0.0;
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
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

export const ROAD_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec2 wideOpen;
out vec3 spot;
out float alpha;
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span;
  vec2 d = b - a;
  vec2 along = d / max(length(d), 0.01);
  vec2 p = mix(a, b, corner.x) + vec2(-along.y, along.x) * corner.z * wideOpen.x * 655.35;
  float h = heightAt(p);
  spot = vec3(p.x, h + 0.25, p.y);
  alpha = cityAt((a + b) * 0.5 / span) * step(moment.z - 0.2, h) * clamp(moment.x - wideOpen.y * 65535.0 + 1.0, 0.0, 1.0);
  gl_Position = camera * vec4(spot, 1.0);
  gl_Position.z -= 0.0006 * gl_Position.w;
}`;

export const ROAD_FRAGMENT = `${COMMON}
in vec3 spot;
in float alpha;
out vec4 color;
void main() {
  vec3 c = vec3(0.43, 0.42, 0.41) * (0.94 + 0.12 * noise(spot.xz * 1.4));
  color = vec4(hazed(shaded(c, spot, 0.26), spot), alpha * 0.9 * (1.0 - smoothstep(5000.0, 11000.0, distance(spot, eye))));
}`;

export const TREE_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
uniform vec4 grove;
uniform vec3 part;
uniform float detail, pine;
out vec3 spot;
out vec3 tint;
out vec3 facing;
out float up;
void main() {
  float side = grove.w;
  vec2 cell = floor(grove.xy / grove.z) + part.xy + vec2(mod(float(gl_InstanceID), part.z), floor(float(gl_InstanceID) / part.z)) - side * 0.5;
  vec2 luck = vec2(hash(cell), hash(cell + 71.0));
  vec2 p = (cell + 0.15 + 0.7 * luck) * grove.z;
  vec2 uv = p / span;
  float h = heightAt(p);
  if (h < moment.z + 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 c = groundAt(uv, vec2(0.0), vec2(0.0));
  c = mix(c, jungle(p), max(cover.x, moment.w * smoothstep(60.0, 8.0, h)));
  float green = smoothstep(1.02, 1.14, c.g / max(c.r, 0.01)) * smoothstep(1.0, 1.06, c.g / max(c.b, 0.01)) * smoothstep(0.40, 0.28, c.g);
  float grow = green * step(0.6 - 120.0 * moment.w, h) * step(moment.z + 0.3, h) * step(0.02, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
  grow *= 1.0 - smoothstep(0.75, 1.0, distance(p, grove.xy) / (side * 0.5 * grove.z));
  grow *= (1.0 - cover.x * clearing(p)) * (1.0 - step(0.05, cover.y + cover.z + cover.w))
    * step(9.0, distance(p, eye.xz));
  // Within 85 m the detailed tree stands in for the simple one.
  grow *= pine > 0.5 ? step(0.5, moment.w) : abs(1.0 - detail - step(distance(vec3(p.x, h, p.y), eye), 85.0));
  if (grow < 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float size = (3.6 + 3.2 * luck.y + pine * 1.6) * grow;
  float tall = (9.0 + 7.0 * luck.x + pine * 16.0) * grow;
  up = corner.y;
  float lump = 0.78 + 0.5 * hash(cell + corner.xz * 7.0 + corner.y);
  lump = mix(lump, 1.0, detail);
  facing = detail > 0.5 ? normal : normalize(vec3(corner.x, (corner.y - 0.45) * 0.9, corner.z));
  spot = vec3(p.x + corner.x * size * lump, h - 0.5 + corner.y * tall, p.y + corner.z * size * lump);
  // Crowns lean with each gust and spring back, and turned leaves look lighter, so gusts are seen crossing the slope.
  float blow = gust(p);
  float give = corner.y * corner.y * (1.0 - 0.6 * pine);
  spot.xz += WIND * give * (1.5 * blow * blow + 0.22 * sin(time * 1.9 + luck.x * 40.0) * (0.3 + blow));
  spot.xyz += detail * give * 0.09 * blow * sin(time * vec3(5.3, 6.1, 4.7) + corner * 9.0 + luck.y * 40.0);
  tint = mix(c, vec3(0.20, 0.34, 0.15), 0.45) * (0.8 + 0.5 * luck.y) * (0.84 + 0.32 * smoothstep(0.25, 0.8, blow)) * mix(vec3(1.0), vec3(0.62, 0.78, 0.86), pine);
  gl_Position = camera * vec4(spot, 1.0);
}`;

export const TREE_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 tint;
in vec3 facing;
in float up;
uniform float detail, pine;
out vec4 color;
void main() {
  bool bark = detail > 0.5 && up < mix(0.37, 0.79, pine);
  // Ragged edges, so a crown reads as leaves.
  if (detail > 0.5 && !bark && abs(dot(normalize(facing), normalize(eye - spot))) < 0.75 * noise(spot.xz * 5.0 + spot.y * 6.0)) discard;
  vec3 bump = vec3(noise(spot.xy * 1.9), noise(spot.yz * 1.9 + 7.0), noise(spot.xz * 1.9 + 3.0)) - 0.5;
  vec3 n = normalize(normalize(facing) + bump * 1.5);
  float leaf = noise(spot.xz * 2.3 + spot.y * 1.7) * 0.6 + noise(spot.zy * 5.0 + spot.x) * 0.4;
  vec3 c = tint * (0.45 + 0.6 * up) * (0.65 + 0.5 * max(dot(n, sun), 0.0)) * (0.7 + 0.6 * leaf);
  if (bark) c = vec3(0.34, 0.28, 0.21) * (0.55 + 0.5 * max(dot(n, sun), 0.0));
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

export const PALM_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in float leaf;
uniform vec4 grove;
uniform vec3 part;
out vec3 spot;
out float leafy;
void main() {
  float side = grove.w;
  vec2 cell = floor(grove.xy / grove.z) + part.xy + vec2(mod(float(gl_InstanceID), part.z), floor(float(gl_InstanceID) / part.z)) - side * 0.5;
  vec2 luck = vec2(hash(cell + 5.0), hash(cell + 43.0));
  vec2 p = (cell + 0.1 + 0.8 * luck) * grove.z;
  float h = heightAt(p), r = 75.0;
  if (h < 1.0 || h > 9.0 || hash(cell + 91.0) > 0.42) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float shore = min(min(heightAt(p + vec2(r, 0.0)), heightAt(p - vec2(r, 0.0))), min(heightAt(p + vec2(0.0, r)), heightAt(p - vec2(0.0, r))));
  float grow = step(shore, -0.1) * cityAt(p / span) * step(6.0, distance(p, eye.xz));
  if (grow < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float tall = 7.0 + 5.0 * luck.x, a = luck.y * 6.2832;
  vec3 c = vec3(corner.x * cos(a) - corner.z * sin(a), corner.y, corner.x * sin(a) + corner.z * cos(a));
  float lean = c.y * c.y * 0.9;
  leafy = leaf;
  spot = vec3(p.x + c.x * 2.7 + lean * cos(a * 3.0), h - 0.3 + corner.y * tall, p.y + c.z * 2.7 + lean * sin(a * 3.0));
  float blow = gust(p);
  spot.xz += WIND * (c.y * c.y * (1.3 * blow * blow + 0.2 * sin(time * 1.3 + luck.x * 20.0)) + leaf * leaf * 1.1 * blow);
  spot.y += leaf * leaf * (0.1 + 0.3 * blow) * sin(time * 3.1 + a + corner.x * 2.0 + corner.z * 3.0);
  gl_Position = camera * vec4(spot, 1.0);
}`;

export const PALM_FRAGMENT = `${COMMON}
in vec3 spot;
in float leafy;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (dot(n, eye - spot) < 0.0) n = -n;
  vec3 c = mix(vec3(0.52, 0.45, 0.36), mix(vec3(0.20, 0.34, 0.12), vec3(0.42, 0.50, 0.20), leafy), step(0.01, leafy));
  color = vec4(hazed(c * (0.6 + 0.5 * max(dot(n, sun), 0.0)), spot), 1.0);
}`;

export const BEAST_VERTEX = `${COMMON}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
uniform vec4 grove;
uniform vec3 part;
out vec3 spot;
out vec3 facing;
out vec3 skin;
void main() {
  float side = grove.w;
  vec2 cell = floor(grove.xy / grove.z) + part.xy + vec2(mod(float(gl_InstanceID), part.z), floor(float(gl_InstanceID) / part.z)) - side * 0.5;
  vec2 luck = vec2(hash(cell + 17.0), hash(cell + 29.0));
  vec2 p = (cell + 0.1 + 0.8 * luck) * grove.z;
  float h = heightAt(p), slope = length(vec2(heightAt(p + vec2(25.0, 0.0)) - h, heightAt(p + vec2(0.0, 25.0)) - h)) / 25.0;
  float here = step(0.9, clearing(p)) * step(slope, 0.36) * step(2.0, h) * step(hash(cell + 3.0), 0.28) * step(22.0, distance(p, eye.xz)) * smoothstep(0.6, 1.0, beasts);
  float a = luck.x * 6.2832 + 0.08 * sin(time * 0.2 + luck.y * 30.0), size = (0.55 + 0.45 * luck.y) * here;
  vec3 c = corner;
  c.z += smoothstep(3.0, 10.0, abs(c.x)) * 1.3 * sin(time * 0.45 + luck.x * 40.0 + c.x * 0.2);
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 q = turn * c.xz * size;
  vec2 m = turn * normal.xz;
  facing = vec3(m.x, normal.y, m.y);
  spot = vec3(p.x + q.x, h - 0.15 + c.y * size, p.y + q.y);
  skin = mix(vec3(0.42, 0.36, 0.28), vec3(0.50, 0.46, 0.36), luck.y) * (0.8 + 0.2 * smoothstep(1.0, 5.0, corner.y));
  gl_Position = here < 0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : camera * vec4(spot, 1.0);
}`;

export const BEAST_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 facing;
in vec3 skin;
out vec4 color;
void main() {
  float hide = 0.88 + 0.24 * noise(spot.xz * 3.0 + spot.y * 4.0);
  color = vec4(hazed(skin * hide * (0.55 + 0.6 * max(dot(normalize(facing), sun), 0.0)), spot), 1.0);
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
  vec3 c = mix(haze, zenith, smoothstep(0.0, 0.5, d.y));
  vec2 q = d.xz / max(d.y + 0.12, 0.05);
  float puff = puffs(eye.xz + q * CEILING);
  c = mix(c, mix(vec3(0.97), haze, 0.5 * step(0.05, cover.w)), smoothstep(0.56, 0.8, puff) * smoothstep(0.03, 0.25, d.y) * 0.8);
  c += pow(max(dot(d, sun), 0.0), 900.0) * 0.6;
  color = vec4(c, 1.0);
}`;
