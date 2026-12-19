import { NOISE } from '../globe.js';

export const PLANET = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 resolution, center;
uniform float range, focal, time;
uniform vec3 east, north, outward, impactAt;
uniform sampler2D older, newer, world, region, frozen, winds;
uniform vec4 bounds;
uniform float mixed, known, photo, plants, southCap, northCap, sheets, sea, lava, impact, veil;
${NOISE}

const float PI = 3.14159265;
float noise3(vec3 p) {
  float layer = floor(p.z), f = fract(p.z);
  f = f * f * (3.0 - 2.0 * f);
  return mix(noise(p.xy + layer * 37.0), noise(p.xy + (layer + 1.0) * 37.0), f);
}
float bumps(vec3 w, int layers) {
  vec3 p = w * 5.0 + 40.0;
  float sum = 0.0, amp = 0.5, total = 0.0;
  for (int i = 0; i < layers; i++) { sum += amp * noise3(p); total += amp; p = p.yzx * 2.03 + 3.7; amp *= 0.5; }
  return sum / total;
}
vec2 unroll(vec3 w) { return vec2(atan(w.y, w.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(w.z, -1.0, 1.0)) / PI); }
// Maps keep the sign and the square root of the height, from -1 to 1 for 6,000 m.
float stored(vec3 w, float lod) {
  vec2 uv = unroll(normalize(w));
  return (mix(textureLod(older, uv, lod).r, textureLod(newer, uv, lod).r, mixed) * 255.0 - 128.0) / 127.0;
}
float meters(vec3 w) { float e = stored(w, 0.0); return e * abs(e) * 6000.0; }
vec3 toward(float lon, float lat) { return vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); }
float sheet(vec3 w, float lon, float lat, float reach) {
  return 1.0 - acos(clamp(dot(w, toward(radians(lon), radians(lat))), -1.0, 1.0)) / radians(reach);
}

// One second on screen is one hour of wind. The map has the wind in its top half and storms in the bottom one.
const float HOUR = 3600.0 / 6371000.0;
vec2 blowing(vec3 w, float turn) {
  vec2 uv = unroll(w);
  float row = uv.y * 72.0 + 0.5;
  vec3 wind = textureLod(winds, vec2(uv.x + 0.5 / 144.0, row / 146.0), 0.0).rgb;
  vec2 storm = textureLod(winds, vec2(uv.x + turn, (row + 73.0) / 146.0), 0.0).rg;
  return ((mix(wind.bg * vec2(1.0, 0.0) + vec2(0.0, 128.0 / 255.0), wind.rg, photo) + storm) * 255.0 - 256.0) / 4.0;
}
// Where the air over a point was some hours ago, and the cloud it brought from there.
float carried(vec3 w, float hours, float turn) {
  vec3 lately = w;
  for (int i = 0; i < 4; i++) {
    vec2 v = blowing(w, turn) * hours * 0.25 * HOUR;
    vec3 a = normalize(cross(vec3(0.0, 0.0, 1.0), w) + 1e-5);
    w = normalize(w - a * v.x - cross(w, a) * v.y);
    if (i == 0) lately = w;
  }
  // Small puffs form and vanish on the way, so they follow only the last hours and never stretch into threads.
  float fluff = bumps(lately * 5.0 + turn * 3.0, 5) - 0.5;
  w += turn * 7.0;
  vec3 swirl = vec3(bumps(w * 0.7 + 9.0, 2), bumps(w.yzx * 0.7 + 21.0, 2), 0.0);
  swirl.z = swirl.x - swirl.y;
  return bumps(w * vec3(1.1, 1.1, 1.8) + swirl * 1.1, 4) - 0.5 + fluff * 0.42;
}
// Winds would tear one pattern apart, so two of them take turns: each is replaced while the other is the one seen.
const float SPELL = 40.0;
float clouds(vec3 w) {
  float at = time / SPELL + 0.5, other = at + 0.5;
  float share = 0.5 - 0.5 * cos(2.0 * PI * fract(at));
  float one = carried(w, fract(at) * SPELL, hash(vec2(floor(at), 3.0)));
  float two = carried(w, fract(other) * SPELL, hash(vec2(floor(other), 8.0)));
  return 0.5 + (one * share + two * (1.0 - share)) / sqrt(share * share + (1.0 - share) * (1.0 - share));
}

void main() {
  vec2 q = (gl_FragCoord.xy - center) / (resolution.y * 0.5);
  vec3 ray = normalize(q.x * east + q.y * north - focal * outward);
  float along = -range * dot(outward, ray);
  float b = sqrt(max(0.0, range * range - along * along));
  float disc = 1.0 - smoothstep(1.0 - fwidth(b) * 1.5, 1.0, b);

  vec3 air = mix(vec3(0.32, 0.58, 0.95), vec3(1.0, 0.34, 0.10), lava);
  vec2 heaven = unroll(ray) * vec2(420.0, 210.0);
  vec3 space = vec3(0.012, 0.016, 0.03) + starfield(heaven, 0.10) * (0.35 + 0.65 * hash(floor(heaven))) * 0.9;
  float lit = 0.55 + 0.45 * dot(normalize(q + 1e-5), normalize(vec2(-0.6, 0.6)));
  space += air * lit * (0.55 * exp(-max(b - 1.0, 0.0) * 55.0) + 0.16 * exp(-max(b - 1.0, 0.0) * 12.0));
  if (disc <= 0.0) { color = vec4(space, 1.0); return; }

  vec3 w = normalize(range * outward + ray * (along - sqrt(max(0.0, 1.0 - b * b))));
  float facing = clamp(dot(w, -ray), 0.0, 1.0);
  vec2 uv = unroll(w);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);

  float fine = bumps(w * 9.0, 5) - 0.5;
  float e = stored(w, 0.0) + fine * 0.05;
  float guess = (bumps(w * 0.55, 5) - 0.53) * 2.2 + fine * 0.12;
  e = mix(guess, e, known);
  float level = sign(sea) * sqrt(abs(sea) / 6000.0);
  float land = smoothstep(-0.012, 0.012, e - level);

  float lat = abs(w.z);
  float patches = bumps(w * 2.2, 4) - 0.5;
  vec3 a = normalize(cross(vec3(0.0, 0.0, 1.0), w) + 1e-5), up = cross(w, a);
  float wide = 0.0;
  for (int i = 0; i < 6; i++) { float t = float(i) * 1.0472; wide += stored(w + (a * cos(t) + up * sin(t)) * 0.17, 4.0) / 6.0; }
  float inland = smoothstep(-0.12, 0.22, wide) * known;
  float dry = exp(-pow((lat - 0.40) * 5.0, 2.0)) * (0.45 + 0.75 * inland) + inland * 1.05 * smoothstep(0.95, 0.74, lat) * smoothstep(0.15, 0.4, lat) - 0.25 * exp(-lat * lat * 60.0);
  dry = clamp(dry + patches * 0.7, 0.0, 1.0);
  vec3 forest = mix(vec3(0.11, 0.21, 0.09), vec3(0.20, 0.27, 0.13), smoothstep(0.4, 0.9, lat));
  vec3 soil = mix(forest, vec3(0.38, 0.37, 0.19), smoothstep(0.2, 0.5, dry));
  soil = mix(soil, vec3(0.72, 0.55, 0.35), smoothstep(0.45, 0.85, dry));
  soil = mix(mix(vec3(0.44, 0.32, 0.25), vec3(0.57, 0.45, 0.35), patches + 0.5), soil, plants);
  soil = mix(soil, vec3(0.43, 0.35, 0.28), smoothstep(0.42, 0.72, e) * 0.8);
  soil *= 0.95 + 0.3 * fine;
  vec3 ocean = mix(vec3(0.13, 0.36, 0.42), vec3(0.05, 0.14, 0.27), smoothstep(0.0, 0.35, level - e));
  ocean = mix(ocean, vec3(0.022, 0.065, 0.16), smoothstep(0.3, 0.8, level - e));
  vec3 c = mix(ocean, soil, land);

  float s = 0.0065;
  vec2 slope = vec2(meters(w + a * s) - meters(w - a * s), meters(w + up * s) - meters(w - up * s)) / (2.0 * s * 6371000.0);
  slope *= mix(5.0, 14.0, land) * known * (1.0 - photo) * smoothstep(0.02, 0.3, range - 1.0);
  vec3 n = normalize(w - a * slope.x - up * slope.y);

  vec3 seen = textureGrad(world, uv, dx, dy).rgb;
  vec2 spot = vec2((uv.x * 360.0 - 180.0 - bounds.x) / (bounds.y - bounds.x), (bounds.w - 90.0 + uv.y * 180.0) / (bounds.w - bounds.z));
  vec2 rim = min(spot, 1.0 - spot);
  vec2 scale = vec2(360.0 / (bounds.y - bounds.x), 180.0 / (bounds.w - bounds.z));
  seen = mix(seen, textureGrad(region, spot, dx * scale, dy * scale).rgb, smoothstep(0.0, 0.1, min(rim.x, rim.y)));
  float wet = smoothstep(0.0, 0.05, seen.b - max(seen.r, seen.g));
  seen = pow(seen, vec3(0.82)) * 1.06;
  vec3 shelf = mix(vec3(0.42, 0.40, 0.24), vec3(0.58, 0.50, 0.34), patches + 0.5);
  shelf = mix(shelf, vec3(0.16, 0.25, 0.11), smoothstep(0.0, 0.05, sheet(w, -46.0, -24.0, 9.0)));
  seen = mix(seen, shelf, wet * land * smoothstep(0.0, 40.0, -sea));
  c = mix(c, seen, photo);
  float water = mix(1.0 - land, wet * (1.0 - land * smoothstep(0.0, 40.0, -sea)), photo);

  float ragged = patches * 0.14 + fine * 0.04;
  float cap = w.z < 0.0 ? southCap : northCap;
  float ice = smoothstep(0.0, 0.03, lat + ragged * step(0.001, cap) - (1.0 - cap) + land * 0.04) * step(0.001, cap);
  float glacial = w.z > 0.5736 ? smoothstep(0.35, 0.65, textureLod(frozen, vec2(uv.x, (1.0 - asin(min(w.z, 1.0)) / (PI * 0.5)) * 90.0 / 55.0), 0.0).r) : 0.0;
  ice = max(ice * (1.0 - photo * (1.0 - sheets)), glacial * sheets);
  c = mix(c, vec3(0.84, 0.89, 0.94) * (0.93 + fine * 0.5 + patches * 0.12), ice);
  water *= 1.0 - ice;

  float seam = abs(bumps(w * 1.6 + 2.0, 5) - 0.5) * 2.0;
  float pools = smoothstep(0.50, 0.66, bumps(w * 1.1 + 5.0 + time * 0.002, 5));
  vec3 magma = mix(vec3(0.10, 0.035, 0.035), vec3(0.88, 0.24, 0.05), pools) + vec3(1.0, 0.5, 0.14) * smoothstep(0.07, 0.0, seam);
  c = mix(c, magma, lava);

  vec3 sun = normalize(outward * 0.72 - east * 0.5 + north * 0.48);
  float day = smoothstep(-0.12, 0.55, dot(w, sun));
  float shade = clamp(dot(n, sun), 0.0, 1.0) - clamp(dot(w, sun), 0.0, 1.0);
  c *= mix(0.06 + 0.94 * day + shade * 1.3, 0.8 + 0.3 * day, lava);
  vec3 between = normalize(sun - ray);
  c += vec3(1.0, 0.92, 0.78) * pow(max(dot(w, between), 0.0), 90.0) * (0.2 + 0.16 * noise3(w * 60.0 + time * 0.25)) * water * (1.0 - lava);

  float overcast = smoothstep(0.25, 1.2, range - 1.0) * (1.0 - lava) * 0.8;
  float cloud = overcast > 0.0 ? smoothstep(0.52, 0.84, clouds(w) + 0.05 * cos(asin(w.z) * 6.0)) * overcast : 0.0;
  c = mix(c, vec3(1.0) * (0.08 + 0.95 * day), cloud);

  float away = acos(clamp(dot(w, impactAt), -1.0, 1.0));
  c += vec3(1.0, 0.55, 0.2) * impact * (exp(-away * 26.0) * 2.2 + 0.55 * exp(-pow((away - fract(time * 0.1) * 1.6) * 34.0, 2.0)) * (1.0 - fract(time * 0.1)));
  float limb = pow(1.0 - facing, 2.6);
  c = mix(c, air * (0.12 + 0.95 * day), clamp(limb * 0.85, 0.0, 1.0));
  c = mix(space, c, disc);
  color = vec4(mix(c, vec3(0.788, 0.859, 0.890), veil), 1.0);
}`;
