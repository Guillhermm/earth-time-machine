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

export const LANDSCAPE = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 resolution;
uniform float time, horizon, relief, dune, sea, lava, ice, forest, haze, cloud, stars, ejecta, shake, moon, rush;
uniform vec3 sun, skyTop, skyLow, sunInk, far, mid, near, water, shore;
${NOISE}

float ridge(float x, float seed, float layer) {
  float peaks = fbm(vec2(x * (1.5 + layer) + seed, seed));
  float detail = fbm(vec2(x * 11.0 + seed, 3.0)) * 0.1;
  float crest = 1.0 - abs(2.0 * fbm(vec2(x * (2.3 + layer) + seed * 1.7, seed + 4.0)) - 1.0);
  float rock = mix(peaks, crest * crest * 0.85, 0.5) + detail;
  float u = x * (1.1 + layer * 0.5) + seed;
  float swell = fract(u * 0.55 + 0.12 * sin(u * 1.7));
  float sand = 0.2 + (0.42 + 0.14 * sin(u * 1.1)) * (swell < 0.68 ? smoothstep(0.0, 0.68, swell) : 1.0 - smoothstep(0.68, 1.0, swell));
  return mix(rock, sand, dune);
}

vec3 land(vec3 base, vec2 p, float top, float layer, float seed) {
  float below = top - p.y;
  float grain = fbm(p * vec2(26.0, 60.0) + seed);
  float slope = ridge(p.x + 0.012, seed, layer) - ridge(p.x - 0.012, seed, layer);
  vec3 c = base * (0.9 + 0.22 * grain);
  c = mix(c, c * 0.72, smoothstep(0.0, 0.09, -slope) * 0.75);
  c = mix(c, mix(base, sunInk, 0.5), smoothstep(0.0, 0.1, slope) * 0.32);
  c = mix(c, mix(base, sunInk, 0.6), smoothstep(0.006, 0.0, below) * 0.5);
  float folds = fbm(vec2(p.x * 13.0 + (layer < 0.5 ? 1.0 : -1.0) * below * 9.0, p.y * 11.0 + seed) + fbm(p * 9.0) * 1.4);
  c *= 1.0 - 0.2 * smoothstep(0.45, 0.7, folds) * (1.0 - dune);
  float snow = smoothstep(0.25, 0.6, ice + (grain - 0.5) * 0.5);
  c = mix(c, vec3(0.93, 0.96, 0.97) * (0.82 + 0.2 * grain + slope), snow * 0.75);
  float veins = cracks(vec2(p.x * 7.0, p.y * 9.0) + seed);
  c += vec3(1.0, 0.36, 0.08) * veins * lava * (0.45 + 0.25 * sin(time * 0.7 + p.x * 9.0));
  return c;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * resolution) / resolution.y;
  float aspect = resolution.x / resolution.y;
  p += shake * vec2(sin(time * 61.0), sin(time * 47.0)) * 0.0035;
  float h = horizon;

  float up = clamp((p.y - h) / (0.5 - h), 0.0, 1.0);
  float wash = (fbm(p * vec2(2.2, 7.0) + 4.0) - 0.5) * 0.16;
  vec3 c = mix(skyLow, skyTop, pow(clamp(up + wash, 0.0, 1.0), 0.72));

  c += starfield(p * 42.0, 0.22) * smoothstep(0.1, 0.6, up) * stars * (0.75 + 0.25 * sin(time * 1.4 + p.x * 80.0));

  vec2 s = vec2(sun.x * aspect * 0.5, h + sun.y);
  float d = length(p - s);
  float still = 1.0 - smoothstep(0.1, 0.7, rush);
  c = mix(c, sunInk, smoothstep(sun.z + 0.0025, sun.z, d) * still);
  c += sunInk * (0.3 * exp(-d * 7.0) + 0.12 * exp(-d * 2.2)) * still;
  float arc = abs(length(p - vec2(0.0, h - 0.5)) - 0.82);
  c += sunInk * (0.75 * exp(-arc * 70.0) + 0.3 * exp(-arc * 11.0)) * (1.0 - still);

  vec2 m = p - vec2(0.03 * aspect, h + 0.39);
  float md = length(m);
  float face = fbm(m / max(moon, 0.01) * 1.7 + 8.0);
  vec3 moonInk = mix(mix(skyLow, vec3(1.0, 0.97, 0.9), 0.65), vec3(0.95, 0.5, 0.28) * (0.45 + 0.8 * face), lava);
  moonInk += vec3(1.0, 0.5, 0.15) * cracks(m / max(moon, 0.01) * 1.4) * lava;
  float shade = smoothstep(-0.9, 0.7, dot(m / max(moon, 0.001), normalize(vec2(0.8, -0.35))) + 0.45);
  moonInk = mix(mix(skyTop, skyLow, 0.2), moonInk, shade);
  c = mix(c, moonInk * (0.86 + 0.2 * face), smoothstep(moon + 0.002, moon, md) * still * mix(0.75, 1.0, lava));
  c += vec3(1.0, 0.45, 0.2) * 0.22 * exp(-max(md - moon, 0.0) * 12.0) * lava * still;

  vec2 q = vec2(p.x * 1.5 + time * (0.006 + rush * 0.5), (p.y - h) * 7.0);
  float puff = fbm(q + fbm(q * 1.7) * 0.8);
  float clouds = smoothstep(0.86 - cloud * 0.5, 1.02 - cloud * 0.4, puff + 0.16) * smoothstep(0.02, 0.25, up);
  c = mix(c, mix(skyLow, sunInk, 0.35) * mix(1.0, 0.75, lava), clouds * 0.62);

  if (ejecta > 0.01) {
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      vec2 g = vec2(p.x + p.y * (0.22 + 0.07 * k), p.y) * vec2(16.0 + 9.0 * k, 2.1 + k * 0.6);
      float column = floor(g.x);
      g.y += time * (0.9 + 0.8 * hash(vec2(column, k))) + hash(vec2(column, k + 9.0)) * 8.0;
      float trail = fract(g.y);
      float on = step(0.58, hash(vec2(column, floor(g.y) + k)));
      float line = smoothstep(0.1, 0.0, abs(fract(g.x) - 0.5)) * on * pow(1.0 - trail, 5.0) * smoothstep(0.0, 0.02, trail);
      c += vec3(1.0, 0.74, 0.42) * line * ejecta * smoothstep(0.0, 0.2, up);
    }
    c += vec3(0.5, 0.09, 0.01) * ejecta * (0.25 + 0.1 * sin(time * 1.6));
  }

  float back = h + relief * (mix(0.03, 0.0, dune) + 0.46 * ridge(p.x * 1.25, 2.3, 0.0));
  float hills = h + relief * (-0.015 + 0.23 * ridge(p.x, 9.4, 0.7));
  float plain = h - 0.012 + relief * 0.075 * ridge(p.x, 21.0, 2.4);
  float crown = noise(vec2(p.x * 95.0, 1.0)) + 0.6 * noise(vec2(p.x * 210.0, 2.0));
  hills += forest * 0.006 * crown;
  plain += forest * 0.017 * crown;

  if (p.y < back) c = mix(land(far, p, back, 0.0, 2.3), skyLow, haze * (0.62 + 0.38 * smoothstep(back, h, p.y)));
  if (p.y < hills) {
    vec3 ink = land(mid, p, hills, 0.7, 9.4);
    float tufts = fbm(p * vec2(62.0, 95.0));
    ink *= 1.0 - forest * 0.26 * smoothstep(0.38, 0.62, tufts);
    c = mix(ink, skyLow, haze * (0.2 + 0.42 * smoothstep(hills, h, p.y)));
  }
  if (p.y < plain) {
    vec3 ink = land(near, p, plain, 2.4, 21.0);
    float tufts = fbm(p * vec2(38.0, 70.0) + 7.0);
    ink *= 1.0 - forest * 0.36 * smoothstep(0.36, 0.62, tufts);
    c = mix(ink, skyLow, haze * 0.1);
  }

  float coast = h - 0.016 + 0.004 * noise(vec2(p.x * 9.0, 4.0));
  if (p.y < coast) {
    float depth = (coast - p.y) / (0.5 + coast);
    float reach = 1.0 / (depth + 0.055);
    vec3 ground = mix(near, shore, smoothstep(0.0, 0.55, depth));
    float ripples = sin(reach * 34.0 + fbm(vec2(p.x * reach * 1.3, reach * 1.5)) * 11.0);
    ground *= 0.93 + 0.14 * fbm(p * vec2(22.0, 70.0)) + 0.035 * ripples * (0.4 + dune);
    float lee = ridge(p.x + depth * 0.5, 33.0, 0.2) - depth * 0.9;
    ground *= mix(1.0, 0.8 + 0.28 * smoothstep(-0.02, 0.03, lee) + 0.2 * smoothstep(0.02, 0.0, abs(lee)), dune);
    ground = mix(ground, vec3(0.92, 0.95, 0.96) * (0.85 + 0.2 * fbm(p * vec2(9.0, 40.0))), ice * 0.8);

    vec3 wet = mix(water, skyLow, 0.5 * pow(1.0 - depth, 4.0));
    float stroke = fbm(vec2(p.x * reach * 1.6 + time * 0.08, reach * 13.0 + time * 0.22));
    wet = mix(wet, wet * 0.8, smoothstep(0.46, 0.56, stroke));
    wet = mix(wet, mix(water, sunInk, 0.65), smoothstep(0.6, 0.64, stroke) * 0.55);
    float glitter = exp(-abs(p.x - s.x) * (9.0 - 5.0 * depth)) * smoothstep(0.46, 0.58, stroke);
    wet = mix(wet, sunInk, glitter * 0.75 * still);
    vec2 plates = vec2(p.x * reach * 1.5 + time * 0.012, reach * 2.4);
    float crust = fbm(plates);
    vec3 melt = mix(vec3(0.13, 0.05, 0.06), water, smoothstep(0.5, 0.66, crust));
    melt += vec3(1.0, 0.55, 0.16) * cracks(plates * 1.15 + 5.0) * (0.75 + 0.25 * sin(time + crust * 20.0));
    wet = mix(wet, melt, smoothstep(0.3, 0.95, lava));

    vec2 floe = vec2(p.x * reach * 1.1, reach * 2.6);
    float lead = smoothstep(0.035, 0.0, abs(fbm(floe) - 0.48));
    vec3 frozen = vec3(0.9, 0.95, 0.97) * (0.84 + 0.22 * fbm(floe * 3.0));
    wet = mix(wet, mix(frozen, water * 0.75, lead), smoothstep(0.5, 0.85, ice));

    float edge = h - 0.016 - 0.31 * sea + 0.022 * sin(p.x * 2.1 + 0.6) + 0.01 * fbm(vec2(p.x * 5.0, time * 0.1)) + 0.004 * sin(time * 0.6);
    float isSea = smoothstep(edge - 0.001, edge + 0.002, p.y) * step(0.02, sea);
    c = mix(ground, wet, isSea);
    float foam = smoothstep(0.009, 0.0, abs(p.y - edge - 0.004 * noise(vec2(p.x * 40.0, time * 0.5))));
    c = mix(c, vec3(0.99, 0.97, 0.91), foam * 0.75 * step(0.02, sea) * (1.0 - smoothstep(0.1, 0.5, lava)));
    c = mix(c, c * 0.83, smoothstep(0.03, 0.0, edge - p.y) * (1.0 - isSea) * step(0.02, sea) * 0.7);
    c += vec3(1.0, 0.4, 0.1) * cracks(p * vec2(6.0, 15.0)) * lava * (1.0 - isSea) * 0.6;
  }

  float streak = noise(vec2(p.y * 130.0, floor(time * 24.0)));
  c = mix(c, c * (0.92 + 0.18 * streak), rush * 0.55);
  c *= 1.0 + 0.035 * rush * sin(time * 16.0);
  c *= 0.965 + 0.07 * hash(gl_FragCoord.xy + fract(time));
  c *= 1.0 - 0.28 * smoothstep(0.45, 1.15, length(p * vec2(1.0 / max(aspect, 0.8), 1.0)) * 1.35);
  color = vec4(c, 1.0);
}`;

export const GLOBE = `#version 300 es
precision highp float;
precision highp sampler2DArray;
out vec4 color;
uniform vec2 resolution, center;
uniform float radius, space, time, blendAge, known, ice, lava, glow;
uniform vec2 slices;
uniform vec3 east, north, outward, impact;
uniform sampler2DArray elevation;
${NOISE}

float noise3(vec3 p) {
  float layer = floor(p.z), f = fract(p.z);
  f = f * f * (3.0 - 2.0 * f);
  return mix(noise(p.xy + layer * 37.0), noise(p.xy + (layer + 1.0) * 37.0), f);
}
float bumps(vec3 w) {
  vec3 p = w * 5.0 + 40.0;
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 4; i++) { sum += amp * noise3(p); p = p.yzx * 2.03 + 3.7; amp *= 0.5; }
  return sum;
}

float meters(vec3 w) {
  vec2 uv = vec2(atan(w.y, w.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(w.z, -1.0, 1.0)) / 3.1415927);
  float e = mix(texture(elevation, vec3(uv, slices.x)).r, texture(elevation, vec3(uv, slices.y)).r, blendAge);
  return (e * 255.0 - 128.0) / 127.0;
}

void main() {
  vec2 q = (gl_FragCoord.xy - center) / radius;
  float r = length(q);
  vec3 night = mix(vec3(0.055, 0.075, 0.12), vec3(0.02, 0.03, 0.055), clamp(gl_FragCoord.y / resolution.y, 0.0, 1.0));
  night += starfield(gl_FragCoord.xy / resolution.y * 42.0, 0.3) * 0.85;
  vec3 halo = mix(vec3(0.45, 0.75, 0.85), vec3(1.0, 0.35, 0.12), lava);
  night += halo * 0.5 * exp(-max(r - 1.0, 0.0) * 13.0);
  float edge = 1.5 / radius;
  float disc = smoothstep(1.0, 1.0 - edge * 2.0, r);
  if (disc <= 0.0) { color = vec4(night, space); return; }

  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
  vec3 w = normalize(n.x * east + n.y * north + n.z * outward);
  float e = meters(w) + (bumps(w * 6.0) - 0.47) * 0.035;
  float guess = (bumps(w * 0.55) - 0.49) * 1.8 + (bumps(w * 3.0) - 0.47) * 0.2;
  e = mix(guess, e, known);

  float lat = abs(w.z);
  vec3 ocean = mix(vec3(0.42, 0.72, 0.71), vec3(0.1, 0.27, 0.38), smoothstep(0.0, 0.62, -e));
  float dry = exp(-pow((lat - 0.4) * 5.5, 2.0));
  vec3 soil = mix(vec3(0.36, 0.52, 0.33), vec3(0.87, 0.66, 0.4), clamp(dry + (bumps(w * 2.0) - 0.4) * 0.8, 0.0, 1.0));
  soil = mix(vec3(0.6, 0.42, 0.33), soil, known);
  soil = mix(soil, vec3(0.5, 0.33, 0.26), smoothstep(0.35, 0.75, e));
  vec3 c = mix(ocean, soil, smoothstep(-0.008, 0.008, e));
  c = mix(c, vec3(0.97, 0.93, 0.82), smoothstep(0.03, 0.0, abs(e + 0.012)) * 0.4);
  float relief = meters(normalize(w + north * 0.012 - east * 0.012)) - meters(w);
  c *= 1.0 - clamp(relief * 2.2, -0.3, 0.3) * known;
  float cap = smoothstep(1.02 - ice, 1.06 - ice, lat + (bumps(w * 3.0) - 0.47) * 0.16 + step(0.0, e) * 0.05);
  c = mix(c, vec3(0.94, 0.97, 0.98), cap);
  vec3 magma = mix(vec3(0.14, 0.05, 0.06), vec3(0.85, 0.27, 0.08), smoothstep(0.42, 0.62, bumps(w * 1.3)));
  magma += vec3(1.0, 0.6, 0.2) * smoothstep(0.05, 0.0, abs(bumps(w * 0.8 + 2.0) - 0.47) * 2.0);
  c = mix(c, magma, lava);

  float light = clamp(dot(n, normalize(vec3(0.5, 0.45, 0.75))), 0.0, 1.0);
  c *= mix(0.26 + 0.86 * light, 0.75 + 0.3 * light, lava);
  c += halo * 0.4 * pow(1.0 - n.z, 3.0);
  float away = acos(clamp(dot(w, impact), -1.0, 1.0));
  c += vec3(1.0, 0.55, 0.2) * glow * (exp(-away * 12.0) * 2.0 + 0.5 * smoothstep(0.05, 0.0, abs(away - fract(time * 0.12) * 3.1)));
  color = vec4(mix(night, c, disc), mix(disc, 1.0, space));
}`;
