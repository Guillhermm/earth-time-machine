import { PERIOD } from './swell.js';
import { LEANING, LEDGE_DROWNED, LEDGE_SOIL, OPEN_ALMOND } from './landmarks.js';
import { HANDOVER, PICKED, SHRUB } from './grove.js';
import { LANES, WOODS } from './trees.js';
import { SAND } from './sand.js';
import { DETAIL_ROLE, FOOT_TOP, LOOSE, STREWN } from './detail.js';
import { LIGHT } from './light.js';
import { groundLight, maskLight } from './groundmask.js';
import { KINDS, MATERIALS } from './materials.js';

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
// The camera measured from origin: the eye, or the city's own corner for a lamp. City coordinates are millimeters apart in
// single precision, and put through a camera that carries them their depth comes out wrong by decimeters.
uniform mat4 nearby;
uniform vec3 origin, eye, sun;
uniform vec2 span, cells;
uniform vec4 moment, cover;
uniform vec3 haze, zenith;
uniform float beasts;
uniform float shares[5];
uniform float time, swell, thrown, surveyed;
uniform vec4 bar;
uniform vec2 barSize;
uniform sampler2D ground, today, before, growth, y1975, y2000, arrival, stony, banks, taken, echo, grass, caps;
vec4 seen(vec3 p) { return nearby * vec4(p - origin, 1.0); }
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
// Meters to the sea and to wide rivers, positive on land, and the share of mapped beach.
vec3 bankAt(vec2 uv) { return (textureLod(banks, uv, 0.0).rgb * 255.0 - vec3(128.0, 128.0, 0.0)) * vec3(0.5, 0.5, 1.0 / 255.0); }
// The foot of the headland of Tabatinga, cut where the grid would stand out of the mapped sea, as notched in notch.js does.
float notched(vec2 p, float h) {
  if (surveyed < 0.5) return h;
  vec2 q = p / span * cells - 0.5;
  int row = int(texelFetch(stony, ivec2(floor(q)), 0).b * 255.0 + 0.5) - 1;
  if (row < 0) return h;
  vec2 u = fract(q) * 8.0;
  ivec2 c = min(ivec2(u), 7);
  vec2 f = u - vec2(c);
  int k = c.y * 9 + c.x;
  bool low = f.x + f.y < 1.0;
  float a = texelFetch(caps, ivec2(low ? k : k + 10, row), 0).r;
  float b = texelFetch(caps, ivec2(k + 1, row), 0).r, d = texelFetch(caps, ivec2(k + 9, row), 0).r;
  float cap = low ? a + (b - a) * f.x + (d - a) * f.y : a + (d - a) * (1.0 - f.x) + (b - a) * (1.0 - f.y);
  return max(min(h, cap), h - 10.0);
}
// Where greenery comes down the cut face to the rocks: about a third of its length.
float overgrown(vec2 p) { return smoothstep(0.52, 0.62, noise(p / 31.0) * 0.75 + noise(p / 9.0) * 0.25); }
float heightAt(vec2 p) {
  float h = textureLod(ground, p / span, 0.0).r;
  return max(notched(p, h), min(h, 0.0));
}
// The surface as it is drawn: two triangles to a square, with no corner below the sea. By the shore it stands well above heightAt.
// surfaceAt in relief.js does the same.
float surfaceOver(vec2 p, float sea) {
  vec2 q = clamp(p / span * cells - 0.5, vec2(0.0), cells - 1.001);
  ivec2 i = ivec2(q);
  vec2 f = q - vec2(i);
  float a = max(texelFetch(ground, i, 0).r, sea), b = max(texelFetch(ground, i + ivec2(1, 0), 0).r, sea);
  float c = max(texelFetch(ground, i + ivec2(0, 1), 0).r, sea), d = max(texelFetch(ground, i + 1, 0).r, sea);
  float h = f.x + f.y < 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
  return max(notched(p, h), min(h, sea));
}
float surfaceAt(vec2 p) { return surfaceOver(p, moment.z); }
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
// Meters from p to the nearest sea or wide river, negative in the water. Finer than the ground, which has one point every 28 m.
float ashore(vec2 p) { vec3 b = bankAt(p / span); return min(b.x, b.y); }
// Before the city the plain was not all tall forest (Mantovani 1992): mangrove on the tidal flats by the river mouths, and behind
// the beach creeping plants on the sand, then the jundu, a thicket that rises away from the sea, then restinga forest, lower than
// that of the hills. h is the ground's height above today's sea; it only holds while the sea stands near today's level.
float tidal() { return moment.y * surveyed * smoothstep(4.0, 1.0, abs(moment.z)); }
float mangal(vec3 bank, float h) { return tidal() * smoothstep(1.8, 1.2, h) * smoothstep(63.0, 35.0, bank.y) * step(12.0, bank.x); }
float strand(vec3 bank, float h) { return tidal() * step(0.0, bank.x) * smoothstep(6.0, 3.0, h) * (1.0 - smoothstep(0.2, 0.6, bank.z)); }
// How tall the wild trees grow here, against those of the hills.
float wildHeight(vec3 bank, float h) {
  float jundu = mix(1.0, 0.2 + 0.8 * smoothstep(15.0, 63.0, bank.x), strand(bank, h));
  return jundu * mix(1.0, 0.7, tidal() * smoothstep(10.0, 4.0, h)) * mix(1.0, 0.5, mangal(bank, h));
}
// The headland south of the Rio Tabatinga, where the ground at the water is graded.
const vec2 HEADLAND = vec2(28704.0, 3843.0);
// Height of the ground for the waterline. On low shores the mapped one replaces the one that the 28 m grid would draw.
float shoreGround(vec2 uv, float coarse, vec3 bank, out float trust) {
  // Seaward of it the grid may still hold a bump of sand a few meters high, which is water all the same.
  // On the headland the map draws the line, a little higher up the slope: the 28 m grid would draw it in steps.
  float head = smoothstep(750.0, 700.0, distance(uv * span, HEADLAND));
  trust = surveyed * smoothstep(60.0, 35.0, abs(bank.x)) * (bank.x < 0.0 ? smoothstep(7.0 + 2.0 * head, 4.0 + 2.0 * head, coarse) : smoothstep(3.2, 1.6, coarse));
  // Where rock already stands out of the sea, the map must not paint water on its slope.
  if (bank.x < 4.0 && coarse > 0.1) trust *= 1.0 - smoothstep(0.1, 0.4, coarse) * smoothstep(0.3, 0.6, textureLod(stony, uv, 0.0).g) * (1.0 - smoothstep(0.2, 0.6, bank.z)) * (1.0 - head);
  return mix(coarse, bank.x > 0.0 ? 0.045 * bank.x : 0.035 * bank.x, trust);
}
// Trees grow where the picture is a dark enough green. Forest on a slope facing the sun is lighter, but its green still stands
// well above its red, which pasture's does not.
float wooded(vec3 c) {
  float red = c.g / max(c.r, 0.01);
  return smoothstep(1.02, 1.14, red) * smoothstep(1.0, 1.06, c.g / max(c.b, 0.01)) * max(smoothstep(0.40, 0.28, c.g), smoothstep(1.45, 1.6, red) * smoothstep(0.46, 0.38, c.g));
}
vec3 groundAt(vec2 uv, vec2 dx, vec2 dy) {
  if (moment.y >= 1.0) return textureGrad(before, uv, dx, dy).rgb;
  vec3 now = groundNow(uv, dx, dy);
  return moment.y > 0.0 ? mix(now, textureGrad(before, uv, dx, dy).rgb, moment.y) : now;
}
// How little the water is ruffled here, set where the river slows down at its mouth.
float still = 0.0;
// River water moving downstream at speed m/s. q is meters along and across the current, depth how deep the water is there.
// Over a shallow sandy bed the water is gold, deeper it turns to tea; on top lie the sky and, low down, the trees of the banks.
float ripple(vec2 q, float run, float fine) {
  return 0.5 * noise(vec2((q.x - run) * 0.3, q.y * 0.8))
    + 0.3 * noise(vec2((q.x - run * 1.3) * 1.1, q.y * 2.4) + 7.0)
    + 0.2 * fine * noise(vec2((q.x - run * 1.6) * 3.2, q.y * 5.5) + 3.0);
}
// woods: the way to a wooded bank, east and south, and how far off it stands; below zero where the banks are alike.
vec3 brook(vec3 p, vec2 flow, vec2 q, float speed, float depth, vec3 woodsAt) {
  float under = woodsAt.z < 0.0 ? 0.0 : 1.0 - smoothstep(1.0, 11.0, woodsAt.z);
  vec3 look = normalize(p - eye);
  // How many meters one pixel spans there, stretched on water seen low. No derivatives: this runs in vertex shaders too.
  float far = distance(p, eye), pixel = far * 0.0008 / max(-look.y, 0.08);
  vec2 side = vec2(-flow.y, flow.x);
  float run = time * speed, fine = smoothstep(0.25, 0.06, pixel);
  float h = ripple(q, run, fine);
  vec2 slope = vec2(ripple(q + vec2(0.05, 0.0), run, fine) - h, ripple(q + vec2(0.0, 0.05), run, fine) - h) / 0.05;
  slope *= 0.16 * smoothstep(1.2, 0.1, pixel) * (1.0 - 0.65 * max(under, still));
  vec3 n = normalize(vec3(-(flow * slope.x + side * slope.y), 1.0).xzy);
  vec3 up = reflect(look, n);
  vec3 sky = mix(haze * 0.97, zenith, clamp(up.y * mix(1.6, 3.6, still), 0.0, 1.0));
  // What a ray that leaves the water low would meet: the woods of the bank, read from the picture a few steps away.
  vec2 out2 = normalize(up.xz + 1e-4);
  float woods = wooded(groundAt((p.xz + out2 * 10.0) / span, vec2(0.0), vec2(0.0)));
  sky = mix(sky, vec3(0.07, 0.10, 0.05), woods * smoothstep(0.75, 0.15, up.y));
  // A ray toward the wooded bank that has not climbed over the crowns by the time it gets there meets them.
  if (woodsAt.z >= 0.0) {
    // The length of the direction is how much the two banks differ: the reflection comes in by it, evenly.
    float weight = length(woodsAt.xy), toward = max(dot(out2, woodsAt.xy / max(weight, 1e-4)), 0.0), rise = up.y / max(length(up.xz), 1e-3) * (woodsAt.z + 2.0) / max(toward, 0.05);
    sky = mix(sky, vec3(0.025, 0.040, 0.018), smoothstep(11.0, 6.0, rise) * smoothstep(0.0, 0.35, toward) * weight);
  }
  float mirror = 0.02 + 0.98 * pow(1.0 - max(dot(-look, n), 0.0), 5.0);
  // The bed, seen through the water a little off from where the eye meets the surface: sand in ripples across the current.
  float cosine = sqrt(max(0.0, 1.0 - (1.0 - look.y * look.y) / 1.77));
  vec2 b = p.xz + look.xz / max(cosine, 0.3) * depth * 0.75 + slope * 0.08 * depth;
  vec2 bq = vec2(dot(b, flow), dot(b, side));
  float marks = smoothstep(0.12, 0.03, pixel) * (noise(bq * vec2(2.6, 0.9)) - 0.5);
  vec3 bed = vec3(0.62, 0.52, 0.35) * (0.82 + 0.3 * noise(b * 0.45)) * (1.0 + 0.25 * marks);
  // The tea of the forest takes the blue out first, then the green.
  vec3 through = exp(-depth / max(cosine, 0.3) * vec3(0.9, 1.2, 1.9));
  vec3 body = (bed * through * 0.9 + vec3(0.22, 0.17, 0.10) * (1.0 - through)) * (1.0 - 0.7 * under * smoothstep(0.15, 1.0, depth));
  float sparkle = smoothstep(0.62, 0.9, noise(vec2((q.x - run) * 5.0, q.y * 5.0) + 11.0));
  vec3 c = mix(body, sky, mirror) + pow(max(dot(up, sun), 0.0), 700.0) * sparkle * 1.6 * (1.0 - woods * 0.6);
  // Now and then a thin line of bubbles drifts down with the current.
  float line = 1.0 - smoothstep(0.0, 0.06, abs(noise(vec2((q.x - run) * 0.12, q.y * 0.35) + 5.0) - 0.5));
  return c + vec3(0.85, 0.83, 0.76) * 0.08 * line * smoothstep(0.55, 0.8, h) * smoothstep(0.1, 0.3, depth) * exp(-far / 600.0);
}
// Gneiss: pale pink and gray in bands, with rust where water runs, and lichen.
// The shore rock is gray: in the drone video of the Cocanha, once its warm grade is taken out, the dry rock above the tide is a plain
// mid gray, and rust shows only as faint stains.
// Joints break the rock into slabs, longer along the ledge than tall. Cells in three dimensions, so that nothing is drawn out
// on a steep face. Returns a number of the slab's own, and how close p is to a joint.
float slab(vec3 p, out float joint) {
  vec3 q = vec3(p.x + 0.35 * p.y, p.y * 1.8, p.z) / 6.0;
  // Bent, so that the slabs are not all of one size.
  q += 1.4 * (vec3(noise(p.xz * 0.09), noise(p.xz * 0.11 + 5.0), noise(p.xz * 0.07 + 11.0)) - 0.5);
  vec3 i = floor(q - 0.5);
  float first = 9.0, second = 9.0, own = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = i + vec3(k & 1, (k >> 1) & 1, k >> 2);
    float h = hash(c.xz + c.y * 17.31);
    float d = distance(q, c + 0.2 + 0.6 * fract(h * vec3(7.1, 13.7, 29.3)));
    if (d < first) { second = first; first = d; own = h; } else second = min(second, d);
  }
  joint = 1.0 - smoothstep(0.0, 0.2, second - first);
  return own;
}
// Noise for a face of any slope: a single layer read at p.xz + p.y draws parallel stripes on some of them.
float grain3(vec3 p) { return 0.5 * (noise(p.xz) + noise(vec2(p.y, p.x - p.z) + 31.0)); }
// How much greenery covers the cut face: it hangs from the top, where the cut is shallow, and grows in patches, but none
// within some meters above the sea, where a low face has its top.
float faceGreen(float cliff, float patchy, float above) {
  return max(1.0 - smoothstep(1.0, 4.5, cliff), patchy) * smoothstep(2.0, 4.5, above);
}
// 0 on the beach of the river mouth, north of the headland, which the circle around HEADLAND also takes in.
float offMouth(vec2 p) {
  return smoothstep(3345.0, 3370.0, p.y);
}
// Where the low shore beside the cut is rock.
float ledgeReach(vec2 p) {
  return distance(p, HEADLAND) < 750.0 ? offMouth(p) : 0.0;
}
vec3 gneiss(vec3 p) {
  float band = noise(vec2(dot(p, vec3(0.5, 1.6, 0.3)) * 2.2 + noise(p.xz * 0.5) * 2.0, dot(p.xz, vec2(0.2, -0.4))));
  vec3 c = mix(vec3(0.47, 0.46, 0.44), vec3(0.60, 0.58, 0.55), noise(p.xz * 0.16 + p.y * 0.2));
  c *= 0.82 + 0.34 * band;
  c = mix(c, vec3(0.52, 0.45, 0.39), 0.35 * smoothstep(0.70, 0.88, noise(p.xz * 0.45 + 9.0)));
  c = mix(c, vec3(0.66, 0.64, 0.58), 0.22 * smoothstep(0.62, 0.8, noise(p.xz * 1.6 + p.y)));
  // Around the headland of Tabatinga the rock is a warmer, pinkish granite gneiss, as in an ungraded photo of its boulders.
  return c * mix(vec3(1.0), vec3(1.09, 0.98, 0.9), smoothstep(750.0, 650.0, distance(p.xz, HEADLAND)) * offMouth(p.xz));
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
vec3 toned(vec3 c);
vec3 hazed(vec3 c, vec3 p) {
  float far = distance(p, eye);
  vec2 edge = min(p.xz, span - p.xz);
  float rim = 1.0 - smoothstep(0.0, 1100.0, min(edge.x, edge.y));
  return mix(toned(c), haze, max(1.0 - exp(-pow(far / 26000.0, 1.6)), rim));
}
${LIGHT}`;
// A vertex shader reads the sun once: what it reads at the corners of a card is spread across it anyway.
const CORNERS = COMMON.replace('\n', '\n#define CORNERS 1\n');

const SWELL = `
const float OMEGA = 6.2831853 / float(${PERIOD});
float arrivalOf(ivec2 at) { return texelFetch(arrival, clamp(at, ivec2(0), ivec2(cells) - 1), 0).r; }
// Not every phone filters textures this precise, so the blend between cells is done here.
float arrivalAt(vec2 uv) {
  vec2 g = uv * cells - 0.5, f = fract(g);
  ivec2 i = ivec2(floor(g));
  return mix(mix(arrivalOf(i), arrivalOf(i + ivec2(1, 0)), f.x), mix(arrivalOf(i + ivec2(0, 1)), arrivalOf(i + ivec2(1, 1)), f.x), f.y);
}
// Crests gone by since the start, so a whole number is a crest passing. Near the shore they break up a little.
float crestsBy(float wait, vec2 w, float depth) { return (OMEGA * (time - wait) + 2.2 * noise(w / 140.0) + 0.7 * noise(w / 17.0) * smoothstep(5.0, 1.0, depth)) / 6.2831853; }
// Waves come in groups, some high and some low.
float groupAt(vec2 w) { return 0.45 + 0.8 * noise(w / 210.0 - WIND * time * 0.02); }
// What is left of the swell inside each bay.
float shareOf(ivec2 at) { return texelFetch(arrival, clamp(at, ivec2(0), ivec2(cells) - 1), 0).g; }
float shelterAt(vec2 uv) {
  vec2 g = uv * cells - 0.5, f = fract(g);
  ivec2 i = ivec2(floor(g));
  return mix(mix(shareOf(i), shareOf(i + ivec2(1, 0)), f.x), mix(shareOf(i + ivec2(0, 1)), shareOf(i + ivec2(1, 1)), f.x), f.y);
}
// Half the height of the swell. Waves grow as they slow down, until the depth no longer holds them, and then they break.
float tallAt(float depth, float force) { float d = max(depth, 0.05); return min(0.4 * pow(12.0 / max(d, 0.4), 0.25) * force, 0.39 * d); }
float breakingAt(float depth, float tall) { return smoothstep(0.22, 0.36, tall / max(depth, 0.05)); }
// The shape of a wave from 0 in the trough to 1 at the crest, for the share of it gone by. A breaking one has a steep front and a long back.
float profile(float since, float breaking) {
  float round = 0.5 + 0.5 * cos(since * 6.2831853);
  float steep = since > 0.86 ? smoothstep(0.86, 1.0, since) : exp(-since * 4.5) * (1.0 - since / 0.86);
  return mix(round, max(steep, 0.0), breaking);
}
// Small waves on the back of the swell. They follow its crests, so they also run to the beach.
vec3 chop(float turns, vec2 w) {
  float a = turns * 6.2831853;
  return vec3(0.030 * sin(a * 7.0 + 5.0 * noise(w / 13.0)), 0.018 * sin(a * 13.0 + 6.0 * noise(w / 6.0 + 3.0)), 0.030 * 7.0 * cos(a * 7.0 + 5.0 * noise(w / 13.0)) + 0.018 * 13.0 * cos(a * 13.0 + 6.0 * noise(w / 6.0 + 3.0)));
}
// The broken lines off the river mouth, over a spot placed by hand: how strong the line is here, and how far behind its front,
// from 0 to 1. The front is on the side of the sand.
vec2 barAt(vec2 w, float depth) {
  vec2 off = w - bar.xy;
  float out2sea = dot(off, bar.zw), aside = dot(off, vec2(-bar.w, bar.z));
  float onBar = surveyed * (1.0 - smoothstep(0.6, 1.0, length(vec2(aside / barSize.x, out2sea / barSize.y)))) * smoothstep(0.1, 0.5, depth);
  if (onBar <= 0.0) return vec2(0.0);
  float roll = out2sea / 19.0 + time / float(${PERIOD}) + 0.3 * noise(w / 23.0) + 0.05 * noise(w / 2.5);
  // Just ahead of a front, the face and the rise belong to the line that is coming, so both change hands where they are nothing.
  float line = floor(roll + 0.14);
  // Each line has its own strength and its own gaps, and thins out toward its ends.
  float broken = smoothstep(0.34, 0.68, noise(w * 0.07 + vec2(0.0, line * 3.7)));
  return vec2(onBar * broken * (0.55 + 0.45 * noise(vec2(line * 0.73, 3.1))), fract(roll));
}
const float CALM_FROM = 260.0, CALM_TO = 430.0;
const float SWASH_UP = 0.4;
// How far the water stands above the flat sea. Only close to the viewer, where it can be seen.
float seaLift(vec2 p) {
  float near = swell * (1.0 - smoothstep(CALM_FROM, CALM_TO, distance(vec3(p.x, moment.z, p.y), eye)));
  if (near <= 0.0) return 0.0;
  vec2 uv = p / span;
  float trust, depth = moment.z - shoreGround(uv, heightAt(p), surveyed > 0.0 ? bankAt(uv) : vec3(99.0, 99.0, 0.0), trust);
  if (depth <= 0.0) return 0.0;
  float turns = crestsBy(arrivalAt(uv), p, depth), force = groupAt(p) * shelterAt(uv), tall = tallAt(depth, force);
  vec3 small = chop(turns, p);
  vec2 line = barAt(p, depth);
  float crest = 0.22 * line.x * smoothstep(0.86, 1.0, line.y) + 0.22 * line.x * (1.0 - smoothstep(0.0, 0.2, line.y));
  return near * (2.0 * tall * profile(fract(turns), breakingAt(depth, tall)) + (small.x + small.y + 0.048) * smoothstep(0.1, 1.2, depth) + crest);
}
`;

// One strip of the ground's light seen from above: each texel stands on the ground, or on the sea over it, and reads the
// sun and the darkening there as the ground's shader would.
export const MASK_VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;

export const MASK_FRAGMENT = `${COMMON.replace(LIGHT, () => maskLight(LIGHT))}
uniform vec3 region;
out vec4 color;
void main() {
  vec2 p = clamp(region.xy + gl_FragCoord.xy * region.z, vec2(1.0), span - 1.0);
  vec3 spot = vec3(p.x, max(surfaceAt(p), moment.z), p.y);
  // The sun skims a slope turned from it and draws the flecks of every crown out into stripes, so there the shadows are
  // read over a wider round. The slope is the drawn ground's over a few meters: the height map's misses the cut of the
  // headland.
  vec2 e = vec2(span.x / cells.x, 0.0);
  vec3 n = normalize(vec3(heightAt(p - e.xy) - heightAt(p + e.xy), 2.0 * e.x, heightAt(p - e.yx) - heightAt(p + e.yx)));
  vec2 d = vec2(3.5, 0.0);
  vec3 lie = normalize(vec3(surfaceAt(p - d) - surfaceAt(p + d), 7.0, surfaceAt(p - d.yx) - surfaceAt(p + d.yx)));
  smear = 1.0 - smoothstep(0.6, 0.97, dot(lie, sun) / sun.y);
  soil = true;
  color = vec4(sunAt(spot, n), contact(spot, n), 0.0, 1.0);
}`;

export const TERRAIN_VERTEX = `${CORNERS}
// x and y in cells of the tile, whether the point hangs as the skirt, and the height it may reach where the ground is cut.
layout(location = 0) in vec4 corner;
uniform vec3 tile;
out vec3 spot;
out float coarse;
out float cliff;
void main() {
  vec2 cell = min(tile.xy + corner.xy * tile.z, cells - 1.0);
  // Between the points of the grid, on the same two triangles of each square.
  ivec2 i = ivec2(cell), far = min(i + 1, ivec2(cells) - 1);
  vec2 f = cell - vec2(i);
  float a = texelFetch(ground, i, 0).r, b = texelFetch(ground, ivec2(far.x, i.y), 0).r;
  float c = texelFetch(ground, ivec2(i.x, far.y), 0).r, d = texelFetch(ground, far, 0).r;
  bool low = f.x + f.y < 1.0;
  float raw = low ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
  float sea = moment.z;
  a = max(a, sea), b = max(b, sea), c = max(c, sea), d = max(d, sea);
  float drawn = low ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
  float cap = surveyed > 0.5 ? corner.w : 1e4;
  float y = max(max(min(drawn, cap), drawn - 10.0), min(drawn, sea));
  cliff = drawn - y;
  coarse = max(max(min(raw, cap), raw - 10.0), min(raw, 0.0));
  vec2 p = (cell + 0.5) / cells * span;
  spot = vec3(p.x, y - corner.z * 60.0, p.y);
  gl_Position = seen(spot);
}`;

// The sea around the viewer, in rings that open up with the distance, lifted by the swell. It is painted like the rest of the sea.
export const SEA_VERTEX = `${CORNERS}${SWELL}
layout(location = 0) in vec2 corner;
uniform float wedge, first;
out vec3 spot;
out float coarse;
out float cliff;
void main() {
  cliff = 0.0;
  float r = first * pow(CALM_TO / first, corner.x), a = wedge + corner.y;
  vec2 p = clamp(eye.xz + r * vec2(cos(a), sin(a)), vec2(1.0), span - 1.0);
  coarse = heightAt(p);
  spot = vec3(p.x, surfaceAt(p) + 0.02 + seaLift(p), p.y);
  gl_Position = seen(spot);
}`;

// A program that may drop a pixel keeps the graphics card from skipping what is hidden, so only the sea does it.
const surface = (dry) => `${COMMON.replace(LIGHT, () => groundLight(LIGHT))}${MATERIALS}${SWELL}${SAND}
uniform vec4 field;
uniform vec3 lawn;
in vec3 spot;
in float coarse;
in float cliff;
out vec4 color;
void main() {
  vec2 uv = spot.xz / span;
  float sea = moment.z;
  vec3 bank = surveyed > 0.0 ? bankAt(uv) : vec3(99.0, 99.0, 0.0);
  float trust, raw = shoreGround(uv, coarse, bank, trust);
  // Low ground behind the shore is marsh or riverside, not sea.
  if (surveyed > 0.5 && bank.x > 12.0) raw = max(raw, sea + 1.3);
  float far = distance(spot, eye);
  vec2 e = vec2(span.x / cells.x, 0.0);
  vec3 n = normalize(vec3(heightAt(spot.xz - e.xy) - heightAt(spot.xz + e.xy), 2.0 * e.x, heightAt(spot.xz - e.yx) - heightAt(spot.xz + e.yx)));
  float facing_ = smoothstep(0.05, 0.45, dot(n, sun));
  float sunlit = facing_ > 0.0 ? mix(0.55, sunAt(spot, n), facing_) : 0.55;
  soil = true;
  vec3 lamp = lightOn(spot, n, sunlit);
  float light = dot(lamp, vec3(0.3333));
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec3 now = moment.y < 1.0 ? groundNow(uv, dx, dy) : vec3(0.0);
  vec3 land = moment.y > 0.0 ? mix(now, textureGrad(before, uv, dx, dy).rgb, moment.y) : now;
  float close = exp(-far / 900.0);
  float bare = cover.x + cover.y + cover.z + cover.w;
  // Nothing of the seabed shows through more than a meter of water.
  bool sunk = sea - raw > 1.0;
  float grain = !sunk && (close > 0.02 || bare > 0.0) ? noise(spot.xz * 0.9) * 0.6 + noise(spot.xz * 4.0) * 0.4 : 0.5;
  // The clearing on the hill with the statue, narrower than the pixels of the satellite.
  if (surveyed > 0.5 && lawn.z > 0.0) land = mix(land, mix(vec3(0.27, 0.36, 0.15), vec3(0.42, 0.46, 0.22), grain), 0.8 * smoothstep(lawn.z, lawn.z * 0.75, distance(spot.xz, lawn.xy) + 9.0 * (noise(spot.xz * 0.12) - 0.5)));
  // A mapped forest the satellite saw in the olive of dry crowns is closed canopy seen from above.
  float mapped = 0.0;
  if (surveyed > 0.5 && !sunk) {
    vec2 jitter = 6.0 * vec2(noise(spot.xz * 0.11), noise(spot.xz * 0.11 + 9.0)) - 3.0;
    // Blended between the 8 m cells, or the forest floor ends in straight tiles.
    vec2 at = (spot.xz + jitter) / 8.0 - 0.5, f = fract(at);
    ivec2 c = ivec2(floor(at));
    vec4 four = vec4(texelFetch(taken, c, 0).r, texelFetch(taken, c + ivec2(1, 0), 0).r, texelFetch(taken, c + ivec2(0, 1), 0).r, texelFetch(taken, c + ivec2(1, 1), 0).r);
    vec4 wood = step(abs(four * 255.0 - ${WOODS}.0), vec4(0.5));
    mapped = mix(mix(wood.x, wood.y, f.x), mix(wood.z, wood.w, f.x), f.y);
    land = mix(land, mix(vec3(0.12, 0.19, 0.08), vec3(0.20, 0.27, 0.11), noise(spot.xz / 14.0)), 0.8 * mapped);
  }
  // Over forest the satellite sees crowns, so up close their dark green gives way to fallen leaves.
  float near = exp(-far / 120.0);
  float forest = sunk ? 0.0 : max(mapped, wooded(land));
#ifdef PLAIN
  if (near > 0.02 && !sunk) {
    float under = max(mapped, smoothstep(1.02, 1.14, land.g / max(land.r, 0.01)) * smoothstep(0.30, 0.16, land.g)) * smoothstep(0.6, 2.0, raw);
    // Brown litter, darker where it lies damp, with a few seedlings and herbs coming through.
    vec3 litter = mix(vec3(0.24, 0.19, 0.12), vec3(0.42, 0.33, 0.20), grain);
    litter *= 0.75 + 0.35 * noise(spot.xz * 0.35 + 17.0);
    litter = mix(litter, vec3(0.16, 0.24, 0.09), 0.45 * smoothstep(0.62, 0.8, noise(spot.xz * 0.6 + 5.0)));
    land = mix(land, litter, 0.92 * under * near);
#else
  float under = 0.0;
  if (near > 0.02 && !sunk) under = max(mapped, smoothstep(1.02, 1.14, land.g / max(land.r, 0.01)) * smoothstep(0.30, 0.16, land.g)) * smoothstep(0.6, 2.0, raw);
  // How the ground moves across a pixel, taken out here for the tiles read inside branches.
  vec2 sx = dFdx(spot.xz), sy = dFdy(spot.xz);
  if (under > 0.01) {
    // Leaf litter, twigs and roots over dark earth, with bare patches and herbs a few meters across. The tile is pushed about
    // by up to a step, differently from place to place, which turns and stretches it and hides its repeat.
    vec2 drift = vec2(noise(spot.xz * 0.35), noise(spot.xz * 0.35 + 31.0));
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec4 shed = matterAt(${KINDS.litter}, spot.xz + 1.8 * drift, sx, sy, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), up);
    float patchy = noise(spot.xz * 0.17 + 17.0);
    vec3 litter = mix(vec3(0.37, 0.29, 0.17) * (1.0 + 1.8 * (shed.r - 1.0)), vec3(0.55, 0.41, 0.22) * shed.r, 0.8 * shed.a);
    litter = mix(litter, vec3(0.25, 0.17, 0.10) * (0.6 + 0.4 * shed.r), smoothstep(0.45, 0.25, patchy));
    litter = mix(litter * (0.7 + 0.6 * drift.y), vec3(0.15, 0.23, 0.08) * shed.r, 0.6 * smoothstep(0.62, 0.8, patchy));
    litter *= clamp(dot(up, sun) / max(sun.y, 0.2), 0.6, 1.35);
    land = mix(land, litter, 0.95 * under * near);
#endif
  }
  // Past the planted trees a forest is only its picture, ten meters to a pixel: crowns of a few meters, lit on the side of the sun
  // and dark in the gaps between them, keep it from reading as a lawn.
  // Farther off, where a pixel spans several crowns, the clumps grow with it so they still show without shimmering.
  float footprint = length(fwidth(spot.xz)), sharp = smoothstep(18.0, 8.0, footprint);
  if (forest * sharp > 0.02) {
    vec2 q = spot.xz / max(6.0, 2.5 * footprint);
    float clump = noise(q) * 0.65 + noise(q * 2.3 + 11.0) * 0.35;
    float lit = noise(q + sun.xz * 0.3) - noise(q - sun.xz * 0.3);
    land *= 1.0 + forest * sharp * (1.0 - near) * (0.7 * (clump - 0.5) + 0.7 * lit);
  }
  // At ten meters a pixel the satellite blends roofs, walls and yards into one beige, which reads as bare dirt between the houses.
  // Where streets and houses stand all around, a pale ground is paved yard and sidewalk, cement or tile from one lot to the next;
  // a green one stays a garden or an empty lot.
  if (surveyed > 0.5 && !sunk && mapped < 0.5 && far < 2500.0 && moment.x > 1979.0) {
    // Torn, so that no patch of pavement or of lawn ends along a ruled line.
    vec2 torn = spot.xz + 2.4 * vec2(noise(spot.xz * 0.45), noise(spot.xz * 0.45 + 31.0)) + 0.7 * vec2(noise(spot.xz * 2.6), noise(spot.xz * 2.6 + 57.0)) - 1.55;
    ivec2 cell = ivec2(floor(torn / 8.0)), top = textureSize(taken, 0) - 1;
    float built = 0.0;
    for (int j = -2; j <= 2; j += 2) for (int i = -2; i <= 2; i += 2) built += step(0.4, texelFetch(taken, clamp(cell + ivec2(i, j), ivec2(0), top), 0).r);
    float town = smoothstep(2.5, 5.5, built) * smoothstep(1.06, 0.97, land.g / max(land.r, 0.01)) * smoothstep(2500.0, 1500.0, far) * smoothstep(1.5, 3.0, raw);
    if (town > 0.0) {
      vec2 lot = floor(torn / 6.0);
      float owner = fract(sin(dot(lot, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 paved = mix(vec3(0.60, 0.59, 0.56), vec3(0.48, 0.47, 0.45), owner);
      paved = mix(paved, vec3(0.55, 0.45, 0.40), step(0.93, owner));
      paved *= 0.93 + 0.14 * grain;
      land = mix(land, paved, 0.85 * town);
    }
  }
  // The lawns of Tabatinga, which the satellite blends with sand and roofs.
  vec2 plot = (spot.xz - field.xy) / field.zw;
  if (!sunk && surveyed > 0.5 && moment.x > 1979.0 && plot == clamp(plot, 0.0, 1.0)) {
    float mown = textureLod(grass, plot, 0.0).r;
    if (mown > 0.02) {
      vec3 green = mix(vec3(0.27, 0.38, 0.13), vec3(0.40, 0.49, 0.20), 0.6 * noise(spot.xz / 19.0) + 0.4 * grain);
      green = mix(green, vec3(0.47, 0.45, 0.24), 0.5 * smoothstep(0.62, 0.85, noise(spot.xz / 11.0 + 40.0)));
      green *= 1.0 + 0.35 * exp(-far / 25.0) * (noise(spot.xz * vec2(31.0, 23.0)) - 0.5);
      land = mix(land, green, smoothstep(0.15, 0.75, mown + 0.25 * (noise(spot.xz * 0.7) - 0.5)) * 0.92);
    }
  }
  land *= 1.0 + (grain - 0.5) * 0.5 * close;
  float patches = bare > 0.0 ? noise(spot.xz / 260.0) * 0.6 + noise(spot.xz / 70.0) * 0.4 : 0.5;
  if (moment.w > 0.0) land = mix(land, jungle(spot.xz), moment.w * smoothstep(60.0, 8.0, raw));
  if (moment.y > 0.0 && surveyed > 0.0) {
    float wet = mangal(bank, coarse), shore = strand(bank, coarse) * smoothstep(20.0, 5.0, bank.x);
    land = mix(land, mix(vec3(0.27, 0.24, 0.17), vec3(0.17, 0.22, 0.11), smoothstep(0.4, 0.6, noise(spot.xz / 9.0))), wet);
    land = mix(land, mix(vec3(0.62, 0.58, 0.44), vec3(0.42, 0.46, 0.26), noise(spot.xz / 5.0)), shore);
  }
  land *= mix(vec3(1.0), vec3(0.86, 0.95, 1.0), moment.w);
  float stone = abs(raw - 14.0) < 22.0 && bare <= 0.0 ? textureLod(stony, uv, 0.0).r : 0.0;
  stone *= 1.0 - smoothstep(0.2, 0.6, bank.z);
  // The shoreline of the satellite and that of the terrain differ by a few meters, which leaves sea color on land.
  if (stone > 0.0) land = mix(land, jungle(spot.xz) * (0.75 + 0.5 * grain), smoothstep(36.0, 26.0, raw) * smoothstep(0.0, 0.3, stone) * smoothstep(0.95, 1.25, land.b / max(land.r, 0.01)) * smoothstep(0.0, 0.5, raw));
  if (stone > 0.0) land = mix(land, gneiss(vec3(spot.x, raw, spot.z)) * 0.92, smoothstep(0.25, 0.7, stone) * smoothstep(7.0, 2.5, raw + 4.0 * (noise(spot.xz * 0.11) - 0.5)));
  // Where the foot of the headland was cut, the face it leaves is slabs and ledges of rock, wet and dark by the water,
  // with greenery hanging from its top and, in places, down to the rocks.
  // The low shore of the headland beside the cut, where nothing was cut, is the same rock.
  float ledge = 0.0;
  if (surveyed > 0.5 && !sunk && bank.x < 12.0)
    ledge = ledgeReach(spot.xz) * smoothstep(0.2, 0.5, textureLod(stony, uv, 0.0).g) * (1.0 - smoothstep(6.0, 11.0, bank.x + 5.0 * (noise(spot.xz * 0.19) - 0.5)));
  float cutBare = max(smoothstep(0.05, 0.6, cliff), ledge);
  if (surveyed > 0.5 && cutBare > 0.0) {
    vec3 n3 = normalize(cross(dFdx(spot), dFdy(spot)));
    n3 *= sign(n3.y + 0.0001);
    float joint, own = slab(spot, joint);
    // Pinkish tan granite gneiss with a rust stain here and there, as a photo of 2005 shows it, and dark with lichen and
    // cyanobacteria where the spray reaches.
    vec3 rock = vec3(0.62, 0.54, 0.485) * (0.88 + 0.24 * own) * (1.0 - 0.2 * joint * smoothstep(0.58, 0.75, noise(spot.xz * 0.13 + 3.0)));
    rock = mix(rock, vec3(0.50, 0.33, 0.22), 0.6 * smoothstep(0.66, 0.8, grain3(spot * 0.3)));
    rock *= 0.9 + 0.2 * grain3(spot * 2.0);
    rock *= mix(0.45, 1.0, smoothstep(0.2, 1.6, spot.y - sea + 1.2 * (noise(spot.xz * 0.3 + spot.y * 0.2) - 0.5)));
    rock *= dot(lightOn(spot, n3, sunlit), vec3(0.3333)) / max(light, 0.05);
    float patchy = max(overgrown(spot.xz), smoothstep(0.42, 0.56, grain3(spot * 0.1)));
    float green = faceGreen(cliff + 4.0 * (noise(spot.xz * 0.23) - 0.5), patchy, spot.y - sea + 2.0 * (noise(spot.xz * 0.21) - 0.5));
    rock = mix(rock, jungle(spot.xz) * (0.5 + 0.7 * grain3(spot * 0.9)), green);
    land = mix(land, rock, cutBare);
  }
  float gloss = 0.0, pale = 0.0;
  float strand_ = 0.0;
  // Sand within a few steps: the map's sand fades out before the waterline, and the satellite's picture, a few meters off, then
  // rings the beach in the color of its sea. Rock has no sand near it.
  float sandy = 0.0, beside = 0.0, seaside = 0.0, between = 0.0;
  if (surveyed > 0.0 && coarse < 4.0 && bank.x > -30.0 && bank.x < 14.0) {
    vec2 ring = vec2(18.0, 0.0);
    vec3 a = bankAt((spot.xz + ring.xy) / span), b = bankAt((spot.xz - ring.xy) / span), c = bankAt((spot.xz + ring.yx) / span), d = bankAt((spot.xz - ring.yx) / span);
    beside = max(max(a.z, b.z), max(c.z, d.z));
    // Away from the sea the map's shoreline may still run inside a flat, where it must not draw the band by the water.
    seaside = smoothstep(2.0, -4.0, min(min(a.x, b.x), min(c.x, d.x)));
    sandy = smoothstep(0.3, 0.7, beside);
    // Wet on two opposite sides: the pixel is a gap, not the edge of the damp sand.
    between = smoothstep(0.0, 0.5, max(min(dampAt(a), dampAt(b)), min(dampAt(c), dampAt(d))));
  }
  if (surveyed > 0.5 && bank.x < 63.0 && coarse < 4.0) {
    // The picture is a few meters off the map, so water color on dry sand gives way to sand.
    float blue = smoothstep(0.92, 1.12, land.b / max(land.r, 0.01));
    float shoreline = sandy * smoothstep(-22.0, -12.0, bank.x);
    // A gap between the shoreline and wet sand is wet too, or a dry line would part the two.
    float wet = surveyed * max(smoothstep(0.80, 0.97, bank.z), shoreline * max(1.0 - smoothstep(4.0, 9.0, bank.x), between * (1.0 - smoothstep(12.0, 14.0, bank.x))));
    float cover = (1.0 - stone) * step(0.0, bank.x) * max(max(wet, blue * smoothstep(63.0, 55.0, bank.x)), trust * 0.75 * smoothstep(0.3, 0.8, bank.z) * smoothstep(50.0, 30.0, bank.x));
    cover = max(cover, (1.0 - stone) * shoreline * (1.0 - smoothstep(10.0, 14.0, bank.x)));
    if (cover > 0.0) {
      vec3 sand = beachSand(spot.xz, bank, raw, seaside, wet, grain, far, gloss, pale);
      land = mix(land, sand, cover);
      strand_ = cover;
      gloss *= cover;
      pale *= cover;
    }
  }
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
#ifndef PLAIN
  }
  // From near the ground is trodden earth or sand by the color the picture gives it, with weeds where the earth tile has
  // them and damp patches. Kept to one reading of a tile, near by, and one of noise: the ground fills much of every view.
  float detail = (1.0 - smoothstep(60.0, 150.0, far)) * (1.0 - cover.z) * (1.0 - cover.w) * (1.0 - under) * (1.0 - max(strand_, shoreSand(bank)));
  if (detail > 0.0 && !sunk) {
    vec3 up = n;
    float green = smoothstep(-0.01, 0.05, land.g - land.r);
    bool pale = dot(land, vec3(0.333)) > 0.6;
    // The tile is read only near by; farther off the grain is under a pixel and the patches stand in for its weeds.
    vec4 made = vec4(1.0, 1.0, 1.0, 0.25);
    float grainy = 1.0 - smoothstep(35.0, 50.0, far);
    if (grainy > 0.0) {
      made = mix(made, matterAt(pale ? ${KINDS.sand} : ${KINDS.earth}, spot.xz, sx, sy, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), up), grainy);
      up = normalize(mix(n, up, grainy));
    }
    // Patches a step or a few across: darker where water and feet gather, pale and dry elsewhere.
    // grain, above, already varies over a meter or two.
    float patchy = grain, broad = noise(spot.xz * 0.3 + 19.0);
    vec3 soil = land * (1.0 + 1.8 * (made.rgb - 1.0)) * (1.0 - 0.22 * smoothstep(0.55, 0.8, patchy)) * (0.84 + 0.34 * broad);
    // The sky lights a shaded yard blue, which turned earth into wet cement.
    soil *= mix(vec3(1.11, 1.0, 0.87), vec3(1.0), sunlit);
    float weeds = pale ? 0.0 : made.a * smoothstep(0.3, 0.6, broad);
    soil = mix(soil, vec3(0.19, 0.30, 0.07) * made.r, weeds * (1.0 - green));
    vec3 lawnish = land * (1.0 + 1.6 * (made.r - 1.0)) * (0.86 + 0.28 * patchy);
    float shade = clamp(mix(1.0, max(dot(up, sun), 0.0) / max(dot(n, sun), 0.2), 0.8 * sunlit), 0.6, 1.35);
    land = mix(land, mix(soil, lawnish, green) * shade, detail);
#endif
  }
  // The satellite picture is a shade warm.
  land *= lamp * mix(vec3(1.0), vec3(1.03, 1.0, 0.96), aloft());
  float top = max(land.r, max(land.g, land.b));
  land *= top > 0.62 ? (0.62 + (top - 0.62) * mix(0.35, 0.85, max(cover.z, pale))) / top : 1.0;
  if (gloss > 0.0) {
    vec3 gaze = normalize(spot - eye);
    float mirror = 0.03 + 0.97 * pow(1.0 - max(-gaze.y, 0.0), 4.0);
    land = mix(land, mirrored(gaze), min(0.85, gloss * mirror * 1.15));
  }

  if (cover.w > 0.0) {
    vec2 flow = spot.xz / 340.0 + time * 0.004;
    float vein = abs(noise(flow + noise(flow * 2.3) * 1.4) - 0.5);
    float thin = abs(noise(spot.xz / 38.0 + noise(spot.xz / 90.0) * 2.0) - 0.5);
    float glow = smoothstep(0.02 + 0.20 * cover.w * cover.w, 0.0, vein) + 0.7 * smoothstep(0.05, 0.0, thin) * cover.w * exp(-far / 5000.0);
    glow *= smoothstep(0.05, 0.4, cover.w) * (1.0 - smoothstep(0.1, 0.3, steep)) * (0.85 + 0.15 * sin(time * 1.3 + vein * 60.0));
    land = mix(land, mix(vec3(0.95, 0.26, 0.05), vec3(1.0, 0.80, 0.34), glow), clamp(glow, 0.0, 1.0));
  }

  if (bank.y < 3.0 && bare <= 0.0 && sea - raw < 0.0) {
    vec3 mud = vec3(0.36, 0.30, 0.21) * lamp;
    land = mix(land, mud, smoothstep(3.0, 0.5, bank.y) * 0.8);
    land = mix(land, brook(spot, vec2(0.6, 0.8), vec2(dot(spot.xz, vec2(0.6, 0.8)), dot(spot.xz, vec2(-0.8, 0.6))), 0.05, clamp(-bank.y * 0.15, 0.0, 2.0), vec3(0.0, 0.0, -1.0)), smoothstep(0.4, -0.4, bank.y));
    ${dry ? 'if (bank.y < 0.0) discard;' : ''}
    if (bank.y < 0.0) { color = vec4(hazed(shaded(land, spot, 0.12), spot), 1.0); return; }
  }
  vec2 w = spot.xz;
  bool dryLand = sea - raw < -1.2;
  ${dry ? 'if (dryLand) discard;' : ''}
  float wait = dryLand ? 0.0 : arrivalAt(uv), turns = dryLand ? 0.0 : crestsBy(wait, w, sea - raw);
  float crowded = fwidth(turns);
  if (dryLand) { color = vec4(hazed(shaded(land, spot, 0.26), spot), 1.0); return; }
  // Crests closer than a few pixels would only flicker.
  float crisp = swell * (1.0 - smoothstep(0.12, 0.4, crowded));
  float sets = groupAt(w);
  float since = fract(turns);
  float depth = sea - raw;
  float sheltered = shelterAt(uv), force = sets * sheltered, tall = tallAt(depth, force), breaking = breakingAt(depth, tall);
  float surf = smoothstep(-0.5, 0.1, depth) * breaking * step(-0.5, sea) * crisp;
  float shore = smoothstep(0.8, 0.0, abs(depth)) * crisp * step(-0.5, sea);
  // On a flooded plain the same rise would run inland for hundreds of meters and comb the waterline.
  float slope = mix(length(n.xz) / n.y, 0.045, trust);
  shore *= smoothstep(0.006, 0.022, slope);
  // The swash. Each crest that reaches the beach runs up it as a sheet, slowing down, and the sea then draws the sheet back,
  // faster and thinner, while the next crests keep coming in. The run up is usually the shorter part (see the review by Masselink
  // and Puleo 2006); here it takes 40% of the cycle. The edge ends a little below the waterline, where the next crest meets it.
  float backwash = 0.0, film = 0.0, swashed = 0.0, reach = 0.0, cycle = since, still = depth;
  vec2 flowAt = w, uphill = length(n.xz) > 1e-4 ? -normalize(n.xz) : vec2(0.0, 1.0);
  if (shore > 0.0) {
    // The whole cross-section of the beach keeps the phase of its own point on the waterline, so it moves as one sheet.
    if (surveyed > 0.0) {
      vec2 d = 2.0 / span;
      vec2 g = vec2(bankAt(uv + vec2(d.x, 0.0)).x - bankAt(uv - vec2(d.x, 0.0)).x, bankAt(uv + vec2(0.0, d.y)).x - bankAt(uv - vec2(0.0, d.y)).x);
      if (dot(g, g) > 1e-6) {
        uphill = normalize(g);
        // Read a few meters out, where the crests still arrive in order; right on the waterline neighbors can disagree.
        // Where two trains of crests meet, the arrival bends sharply; along a beach the swash smooths that out over some meters.
        vec2 edge = w - uphill * (bank.x + 6.0), along = vec2(-uphill.y, uphill.x) * 9.0;
        float wait = (arrivalAt((edge - along) / span) + 2.0 * arrivalAt(edge / span) + arrivalAt((edge + along) / span)) / 4.0;
        cycle = fract(crestsBy(wait, edge, 0.3));
      }
    }
    reach = 0.26 * (0.4 + 0.6 * sheltered) * sets;
    float rise = cycle < SWASH_UP ? 1.0 - pow(1.0 - cycle / SWASH_UP, 2.0) : 1.0 - pow((cycle - SWASH_UP) / (1.0 - SWASH_UP), 2.0);
    float level = reach * (1.25 * rise - 0.25) * shore;
    backwash = smoothstep(SWASH_UP - 0.03, SWASH_UP + 0.1, cycle);
    film = still + level;
    // Water runs with the front: where it stands on the beach face it has come as far up the slope as the front has.
    float travel = min((level + 0.25 * reach * shore) / max(slope, 0.012), 14.0);
    flowAt = w - uphill * travel * smoothstep(0.5, -0.1, still);
    // The sheet that runs back is thin, and the sand shows through it.
    depth = film * mix(1.0, mix(1.0, 0.4, backwash), smoothstep(0.4, 0.0, still));
    // The sand the sheet has left is dark and shines, and dries out in a few seconds.
    float up = -still;
    float ragged = up + 0.02 * (noise(w * 0.9) - 0.5);
    if (film <= 0.0 && ragged < reach) {
      float e = (clamp(ragged / max(reach, 0.01), -0.25, 1.0) + 0.25) / 1.25;
      float left = SWASH_UP + (1.0 - SWASH_UP) * sqrt(max(1.0 - e, 0.0));
      swashed = exp(-fract(cycle - left) * float(${PERIOD}) / 3.0) * smoothstep(reach, reach - 0.015, ragged);
    }
    swashed = max(swashed, 0.3 * smoothstep(reach * 1.4, reach * 0.3, ragged)) * shore;
    vec3 gaze = normalize(spot - eye);
    land *= 1.0 - 0.24 * swashed;
    land = mix(land, haze * 0.95, swashed * 0.45 * pow(1.0 - abs(gaze.y), 3.0));
    // The highest reach of the last sheet stays as a thin line of foam, which breaks up as it soaks in.
    float laceUp = 1.0 - 2.4 * abs(noise(w * 0.8 + noise(w * 0.35) * 3.0) - 0.5);
    float mark = backwash * exp(-(cycle - SWASH_UP) * 2.5) * exp(-abs(up - reach) / 0.012) * smoothstep(0.2, 0.7, laceUp) * step(film, 0.0) * shore;
    land = mix(land, vec3(0.9), mark * 0.7);
  }
  ${dry ? 'if (depth < -0.1) discard;' : ''}
  if (depth < -0.1) { color = vec4(hazed(shaded(land, spot, 0.26), spot), 1.0); return; }
  vec3 look = normalize(spot - eye);
  float calm = exp(-far / 1800.0);
  float rough = (0.08 + 0.2 * gust(w)) * calm;
  vec2 tilt = rough * vec2(noise(w * 0.22 - WIND * time * 0.5) + noise(w * 0.07 - WIND * time * 0.22) - 1.0, noise(w * 0.2 - WIND * time * 0.45 + 9.0) + noise(w * 0.06 - WIND * time * 0.2 + 5.0) - 1.0);
  float bounce = 0.0, returned = 0.5;
  if (crisp > 0.0 && depth > 0.0) {
    vec2 cell = span / cells;
    vec2 slow = vec2(arrivalAt(uv + vec2(0.7 / cells.x, 0.0)) - arrivalAt(uv - vec2(0.7 / cells.x, 0.0)), arrivalAt(uv + vec2(0.0, 0.7 / cells.y)) - arrivalAt(uv - vec2(0.0, 0.7 / cells.y))) / (1.4 * cell);
    float rise = (profile(fract(turns + 0.012), breaking) - profile(fract(turns - 0.012), breaking)) / 0.024;
    vec2 lean = crisp * OMEGA * slow * (1.4 * 2.0 * tall * rise / 6.2831853 + exp(-far / 70.0) * chop(turns, w).z * smoothstep(0.1, 1.2, depth) * (1.0 - smoothstep(0.02, 0.12, crowded)));
    tilt += lean * min(1.0, 0.8 / max(length(lean), 0.01));
    // What the rocks send back crosses the swell that comes in. Where both run the same way there is nothing to add.
    vec4 back = textureLod(echo, uv, 0.0);
    if (back.w > 0.01) {
      float again = crestsBy(wait + back.x, w, depth);
      bounce = back.w * (1.0 - smoothstep(0.12, 0.4, fwidth(again))) * crisp * sets;
      returned = fract(again);
      tilt -= 1.2 * bounce * tall * OMEGA * min(1.0, 0.45 / max(length(back.yz), 0.01)) * back.yz * sin(again * 6.2831853);
    }
  }
  // Close by, small ripples break the light of the sun into many sparks.
  float fine = crisp * exp(-far / 55.0);
  vec2 dust = vec2(0.0);
  if (fine > 0.03 && depth > 0.0) {
    vec2 q = w - WIND * time * 0.25;
    dust = vec2(noise(q * 2.9) + noise(q * 7.3 + time * 0.7), noise(q * 2.9 + 31.0) + noise(q * 7.3 - time * 0.6 + 17.0)) - 1.0;
    tilt += 0.16 * fine * dust;
  }
  vec3 ripple = normalize(vec3(tilt.x, 1.0, tilt.y));
  float rim = pow(1.0 - max(dot(-look, ripple), 0.0), 4.0);
  vec3 shallow = mix(vec3(0.42, 0.50, 0.40), vec3(0.12, 0.36, 0.42), smoothstep(0.0, 9.0, depth));
  vec3 water = mix(shallow, now * 0.9 + vec3(0.02, 0.06, 0.07), (1.0 - moment.y) * smoothstep(0.0, 1.0, -raw) * smoothstep(0.95, 1.15, now.b / max(now.r, 0.01)));
  // A closed bay is dark, greenish and opaque, not the bright turquoise the satellite sees over the open sea: in the photos and
  // drone videos of Tabatinga the water is a deep teal, with a golden brown band over the sand. The shelter is that of today's
  // coast, so the color is left out on invented ground and when the sea stood far from where it is. Open water in the lee of an
  // island is as sheltered but deep, and stays as the satellite has it. The brown over the sand also stops at the reach of the shore
  // map.
  // A narrow hole in the seabed grid would cut a turquoise patch out of the dark water, so the fade goes by the lesser of the
  // depth here and the depth around.
  float deep = depth;
  if (depth > 6.0 && sheltered < 0.45) {
    vec2 ring = vec2(180.0, 0.0);
    deep = min(depth, 0.25 * (max(moment.z - heightAt(spot.xz + ring.xy), 0.0) + max(moment.z - heightAt(spot.xz - ring.xy), 0.0) + max(moment.z - heightAt(spot.xz + ring.yx), 0.0) + max(moment.z - heightAt(spot.xz - ring.yx), 0.0)));
  }
  float closed = surveyed * (1.0 - smoothstep(0.12, 0.45, sheltered)) * (1.0 - smoothstep(6.0, 12.0, deep));
  water = mix(water, vec3(0.13, 0.32, 0.29), closed * 0.92);
  // By the spit the shore map jumps from the waterline to its far end within a pixel, which would edge the brown in regular lobes:
  // it is read at four points around, pushed about by noise.
  float reached = bank.x;
  if (closed > 0.0 && depth < 1.8) {
    vec2 at = w + 14.0 * vec2(noise(w / 13.0) - 0.5, noise(w / 13.0 + 7.0) - 0.5), step8 = vec2(8.0, 0.0);
    reached = 0.25 * (bankAt((at + step8.xy) / span).x + bankAt((at - step8.xy) / span).x + bankAt((at + step8.yx) / span).x + bankAt((at - step8.yx) / span).x);
  }
  float silt = closed * max((1.0 - smoothstep(0.2, 1.8, depth)) * smoothstep(-60.0, -35.0, reached) * 0.6, (1.0 - smoothstep(6.0, 64.0, bank.y)) * (1.0 - smoothstep(1.0, 8.0, depth)) * 0.85);
  water = mix(water, vec3(0.40, 0.33, 0.18), silt);
  // The swell shows as broad bands: lighter where the crest lifts the water, darker in the trough. In a sheltered bay the
  // swell is a few centimeters high and the water looks still, as in the drone videos of Tabatinga.
  water *= 1.0 + 0.11 * crisp * min(sets, 1.0) * smoothstep(0.04, 0.3, tall) * smoothstep(0.8, 2.5, depth) * cos(turns * 6.2831853);
  // At the edge of a beach the water is a few centimeters deep and shows the wet sand, not the gold of the shallows.
  water = mix(water, SAND_SOAKED * lamp, 0.8 * sandy * (1.0 - smoothstep(0.05, 0.35, depth)));
  water = mix(water, haze * 0.96, rim * 0.65);
  vec3 spark = normalize(vec3(tilt.x + 0.30 * fine * dust.x, 1.0, tilt.y + 0.30 * fine * dust.y));
  // What floats or stands over the water shades it where the ripples put it, not where the seabed below would be.
  float shade = depth > 0.0 ? sunAt(spot + vec3(spark.x, 0.0, spark.z) * 0.6, vec3(0.0, 1.0, 0.0)) : sunlit;
  water *= mix(vec3(0.52, 0.62, 0.72), vec3(1.0), shade);
  water += shade * pow(max(dot(reflect(look, spark), sun), 0.0), 220.0) * mix(0.10, 0.75, smoothstep(0.1, 0.6, fine));
  // Foam is a thick line at the front that thins out into a net of threads behind it.
  float lace = 1.0 - 2.4 * abs(noise(w * 0.8 + noise(w * 0.35) * 3.0) - 0.5) - 1.2 * abs(noise(w * 2.3 + 7.0) - 0.5);
  float ragged = since + 0.05 * (noise(w * 1.3) - 0.5);
  float foam = surf * min(1.0, sets + 0.2) * smoothstep(0.0, 0.03 + crowded * 2.0, since) * (exp(-max(ragged, 0.0) * 22.0) + 0.75 * exp(-since * 4.0) * smoothstep(0.35 + 0.5 * since, 1.0, lace));
  // On an open beach the swell spills: behind its front a band of white water rolls on toward the sand, and the foam it leaves
  // floats as a thin lace, as the drone videos of Massaguaçu show. Seen from above (Esri World Imagery) the white comes in stretches
  // along each crest, tens of meters long, with gaps between. Inside the bay the waves are too low for it.
  float stretch = smoothstep(0.42, 0.62, noise(w * 0.035 + vec2(0.0, floor(turns) * 3.7)));
  float spill = surf * smoothstep(0.25, 0.6, force) * smoothstep(0.5, 1.0, breaking) * smoothstep(2.4, 1.2, depth);
  foam = max(foam, spill * (0.85 * stretch * smoothstep(0.4, 0.05, since) * smoothstep(0.2, 0.9, lace + 0.45) + 0.15 * smoothstep(0.55, 0.95, lace + 0.15 * noise(w * 0.05 + time * 0.03))));
  // Over the bar off the river mouth small waves spill: a thin bright front that breaks into lace behind it, and the darker face
  // of the wave just ahead.
  vec2 line = barAt(w, depth);
  if (line.x > 0.0) {
    float q = line.y, torn = smoothstep(0.1, 0.9, lace + 0.45);
    float front = smoothstep(0.0, 0.012, q) * (1.0 - smoothstep(0.025, 0.08, q));
    float wake = smoothstep(0.02, 0.07, q) * exp(-q * 7.0) * smoothstep(0.4, 0.95, lace + 0.2);
    float dark = smoothstep(0.86, 0.99, q) + 1.0 - smoothstep(0.0, 0.025, q);
    water *= 1.0 - 0.3 * line.x * dark;
    foam = max(foam, line.x * max(front * (0.7 + 0.3 * torn), 0.85 * wake));
  }
  if (shore > 0.0 && film > 0.0) {
    // Foam rides the sheet: a thick front on the way up, then streaks drawn out down the slope as it runs back.
    float carried = 1.0 - 2.4 * abs(noise(flowAt * 0.8 + noise(flowAt * 0.35) * 3.0) - 0.5) - 1.2 * abs(noise(flowAt * 2.3 + 7.0) - 0.5);
    vec2 frame = vec2(dot(flowAt, vec2(-uphill.y, uphill.x)), dot(flowAt, uphill));
    float streak = noise(vec2(frame.x * 1.1, frame.y * 0.22)) * 0.7 + noise(vec2(frame.x * 3.1, frame.y * 0.5) + 11.0) * 0.3;
    // Meters behind the front, where the foam of the bore has not yet spread out.
    float back = film / max(slope, 0.012);
    float front = (1.0 - backwash) * exp(-film / 0.035) * smoothstep(0.1, 0.6, carried + 0.5);
    float behind = (1.0 - backwash) * exp(-back / 2.5) * smoothstep(0.25, 0.9, carried);
    float drawn = backwash * exp(-(cycle - SWASH_UP) * 1.3) * smoothstep(0.5, 0.75, streak) * smoothstep(-0.2, 0.7, carried + 0.4);
    foam = max(foam, shore * min(1.0, sets + 0.3) * max(front, max(behind, drawn) * 0.8));
  }
  // Against rock the swell breaks into white water that comes and goes with each crest.
  if (stone > 0.0) {
    foam = max(foam, crisp * smoothstep(0.35, 0.9, stone) * smoothstep(1.5, 0.1, depth) * (0.25 + 0.55 * exp(-since * 3.0)) * smoothstep(0.25, 1.0, lace + 0.3 * noise(w * 0.3 + time * 0.2)));
    // The white water of each hit slides back out, and thins as it goes.
    float seaward = -bank.x, front = 2.0 + 26.0 * (1.0 - exp(-1.6 * since)) + 5.0 * (noise(w * 0.12) - 0.5);
    float slide = smoothstep(front + 1.5, front - 1.0, seaward) * (exp(-max(front - seaward, 0.0) / 3.0) + 0.35 * exp(-since * 3.0)) * (1.0 - since);
    foam = max(foam, crisp * smoothstep(0.2, 0.7, stone) * slide * sets * smoothstep(0.1, 0.9, lace + 0.35));
  }
  // A returning crest is too low to break, but it carries threads of that foam and shows as a light line with a dark one behind.
  float edge = smoothstep(0.0, 0.03, returned) * exp(-returned * 8.0);
  water *= 1.0 + min(bounce, 1.0) * (0.30 * edge - 0.16 * smoothstep(0.12, 0.3, returned) * smoothstep(0.6, 0.35, returned));
  foam = max(foam, 0.75 * min(bounce, 1.0) * smoothstep(0.1, 0.8, bounce) * edge * smoothstep(0.1, 0.9, lace));
  water = mix(water, vec3(0.95), min(foam, 1.0) * 0.85 * exp(-far / 6000.0));

  // The sheet of the swash is a few centimeters thick and the sand shows through it.
  float cover = smoothstep(-0.03, 0.06, depth);
  if (shore > 0.0) cover = mix(cover, smoothstep(-0.005, 0.22, depth) * 0.85 + 0.15 * step(0.0, depth), shore * smoothstep(0.5, 0.05, still));
  color = vec4(hazed(shaded(mix(land, water, max(cover, min(foam, 1.0) * step(0.0, depth))), spot, 0.12), spot), 1.0);
}`;

export const TERRAIN_FRAGMENT = surface(false);
export const SEA_FRAGMENT = surface(true);

// The height of a corner says which part of the building it belongs to: 0 and 1 the walls, 2 the ridge, 3 and 4 the eaves,
// 5 and 6 the inside of the parapet, 7 the foot of a pitched roof, 8 and 9 the water tank.
export const BUILDING_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 place;
layout(location = 2) in vec2 size;
layout(location = 3) in vec2 turnTall;
layout(location = 4) in vec2 bornLuck;
out vec3 spot;
out vec3 local;
out float level;
flat out vec3 trait;
flat out vec4 plan;
// The year a modeled street takes the place of this estimated building, in sixteenths, or 0.
layout(location = 5) in float gone;
#ifndef PLAIN
out float woods;
#endif
void main() {
  vec2 center = place * span;
  float tall = turnTall.y * 655.35, luck = bornLuck.y, born = bornLuck.x * 65535.0;
  // The map starts in 1975, so anything older leaves gradually between that year and the empty shore.
  // Styles read from photos: 1 the stepped rows on the Tabatinga headland, 2 the tiled blocks below them. 3 stands inside a gated community: no shops. 4 the white two-story houses of Costa Verde.
  float style = floor(born / 4096.0);
  born -= style * 4096.0;
  bool closed = style > 2.5, modern = style > 3.5;
  if (closed) style = 0.0;
  if (born <= 1975.0) born = 1900.0 + 70.0 * luck;
  float rise = clamp((moment.x - born) / 1.5 + 1.0, 0.0, 1.0);
  vec2 s = size * 655.35;
  bool house = style > 0.5 || (modern ? fract(luck * 41.0) < 0.55 : tall <= 7.0 && s.x * s.y <= 420.0);
  bool sideways = s.y > s.x;
  float lengthy = max(s.x, s.y), narrow = min(s.x, s.y);
  level = corner.y;
  vec2 at = corner.xz * vec2(lengthy, narrow);
  float sunk = style > 0.5 ? 7.0 : 1.5, h = level < 0.5 ? -sunk : tall;
  if (level > 7.5) {
    // Towers carry a machine room, some lower roofs a water tank.
    bool tower = tall > 12.0 && !house, tank = !house && !tower && !modern && fract(luck * 31.7) < 0.45 && narrow > 5.0;
    at = tower ? corner.xz * vec2(min(6.0, lengthy * 0.4), min(4.5, narrow * 0.45)) : corner.xz * 1.2 + vec2(lengthy, narrow) * 0.22;
    h = tall - 1.0 + (level > 8.5 && (tower || tank) ? (tower ? 3.6 : 1.7) : 0.0);
  } else if (house) {
    if (level > 1.5 && level < 2.5) {
      bool gable = fract(luck * 13.1) < 0.45;
      at = vec2(sign(corner.x) * (gable ? lengthy * 0.5 + 0.5 : max(lengthy - narrow, 0.0) * 0.5), 0.0);
      h = tall + narrow * 0.22;
    } else if (level > 2.5) {
      at += sign(corner.xz) * 0.5;
      h = tall - 0.12 + (level > 3.5 ? 0.18 : 0.0);
    }
  } else {
    if (level > 4.5 && level < 6.5) at -= sign(corner.xz) * 0.22;
    if (level > 5.5) h = tall - 0.8;
    if (level > 6.5 || (level > 1.5 && level < 2.5)) { at = vec2(0.0); h = tall - 0.9; }
  }
  if (sideways) at = at.yx;
  float a = turnTall.x * 3.14159265;
  float base = heightAt(center);
  local = vec3(at.x, h, at.y);
  spot = vec3(center.x + at.x * cos(a) - at.y * sin(a), base - sunk + (h + sunk) * rise, center.y + at.x * sin(a) + at.y * cos(a));
  trait = vec3(luck, modern ? (house ? 5.0 : 0.4) : house ? 1.0 + style : closed ? 0.25 : 0.0, tall);
  plan = vec4(cos(a), sin(a), s);
  // Never leave the viewer shut inside a building.
  vec2 off = eye.xz - center;
  vec2 inside = abs(vec2(off.x * cos(a) + off.y * sin(a), -off.x * sin(a) + off.y * cos(a))) - s * 0.5;
  if (max(inside.x, inside.y) < 2.0 && eye.y < base + tall + 1.0) rise = 0.0;
  if (gone > 0.0 && moment.x >= gone / 16.0) rise = 0.0;
#ifndef PLAIN
  // Trees beside a house leave that side of its roof damp.
  vec2 aside = spot.xz + normalize(spot.xz - center + 0.001) * 6.0;
  woods = house && level > 1.5 && rise > 0.0 ? wooded(groundAt(aside / span, vec2(0.0), vec2(0.0))) : 0.0;
#endif
  gl_Position = rise <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : seen(spot);
}`;

export const BUILDING_FRAGMENT = `${COMMON}${MATERIALS}
in vec3 spot;
in vec3 local;
in float level;
flat in vec3 trait;
flat in vec4 plan;
out vec4 color;

#ifndef PLAIN
in float woods;
// How far soot and moss have darkened a roof at a spot, in meters along the eave and up the slope: soft areas that run
// down it, thicker toward the eave and where it stays damp. Nothing here follows the tiles.
float aged(vec2 at, float up, float damp) {
  vec2 w = at + 0.6 * (vec2(noise(at * 0.9), noise(at * 0.9 + 17.0)) - 0.5);
  float broad = noise(vec2(w.x * 0.8, w.y * 0.25));
  float middle = noise(vec2(dot(w, vec2(0.8, 0.6)), dot(w, vec2(-0.6, 0.8))) * vec2(1.9, 1.1) + 31.0);
  float runs = noise(vec2(w.x * 6.0, w.y * 0.7) + 5.0);
  float low = 1.0 - smoothstep(0.0, 1.1, up);
  return smoothstep(0.36, 1.2, 0.46 * broad + 0.26 * middle + 0.28 * runs + 0.26 * low + 0.16 * damp);
}
#endif

vec3 turned(vec3 v) { return vec3(v.x * plan.x + v.z * plan.y, v.y, -v.x * plan.y + v.z * plan.x); }

// Doors, windows, shops and balconies are holes the view goes into, worked out here instead of built from triangles.
vec3 front(vec3 wall, vec3 n, vec3 ray, vec3 light, float fine, float shade, float bright) {
  float luck = trait.x, tall = trait.z;
  bool house = trait.y > 0.5 && trait.y < 1.5, across = abs(n.x) > abs(n.z);
  float face = across ? (n.x > 0.0 ? 0.0 : 1.0) : (n.z > 0.0 ? 2.0 : 3.0);
  float wide = across ? plan.w : plan.z;
  vec3 side = across ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  float ambient = shade, direct = bright - shade;

  float v = local.y, roofline = trait.y > 0.5 ? tall : tall - 0.7;
  float bays = max(1.0, floor(wide / 3.1)), bay = wide / bays;
  float floors = max(1.0, floor(roofline / 2.8)), storey = roofline / floors;
  float u = dot(local, side) + wide * 0.5;
  vec2 cell = vec2(clamp(floor(u / bay), 0.0, bays - 1.0), clamp(floor(v / storey), 0.0, floors - 1.0));
  vec2 p = vec2(u - (cell.x + 0.5) * bay, v - cell.y * storey);
  float own = hash(cell + vec2(face * 17.0, floor(luck * 997.0)));
  float column = hash(vec2(cell.x * 3.0 + face * 41.0, floor(luck * 613.0)));

  // Plaster: stains that run down, a painted skirt, dirt near the ground and shade under the eaves.
  float stain = noise(vec2(u * 1.7 + luck * 90.0, v * 0.22)) * 0.6 + noise(vec2(u * 9.0, v * 1.3)) * 0.4;
  wall *= 1.0 - (trait.y > 4.5 || (trait.y > 0.3 && trait.y < 0.5) ? 0.02 : 0.04 + 0.12 * fract(luck * 61.0)) * smoothstep(0.5, 0.95, stain) * fine;
  wall *= 0.97 + 0.06 * noise(vec2(u, v) * 22.0) * fine;
  if (house && fract(luck * 23.0) < 0.5) wall *= mix(vec3(1.0), vec3(0.66, 0.58, 0.54), step(v, 0.75) * fine);
  ambient *= 0.72 + 0.28 * smoothstep(-0.2, 1.6, v);
  float eaves = trait.y > 0.5 ? smoothstep(0.75, 0.05, tall - v) : 0.0;
  direct *= 1.0 - eaves;
  ambient *= 1.0 - 0.22 * eaves;
  // Floor lines show on towers.
  if (tall > 12.0) wall *= 1.0 - 0.14 * fine * smoothstep(0.10, 0.04, abs(p.y - 0.06));
  vec3 plain = wall * (ambient + direct);
  if (wide < 2.4 || v < -0.2 || v > roofline) return plain;

  // What opens in this cell. Kinds: 1 window, 2 door, 3 garage, 4 shop, 5 balcony.
  float kind = own < (house ? 0.28 : 0.10) ? 0.0 : 1.0;
  float gape = min(bay * 0.36, 0.55 + 0.35 * fract(luck * 11.0)), low = 1.0, high = 2.15, deep = 0.16;
  bool street = cell.y < 0.5;
  float entry = floor(fract(luck * 4.7) * 4.0);
  bool modern = trait.y > 4.5 || (trait.y > 0.3 && trait.y < 0.5), closed = modern || (trait.y > 0.1 && trait.y < 0.5);
  if ((house || closed) && street && face == entry) {
    float door = floor(fract(luck * 91.0) * bays);
    if (cell.x == door) { kind = 2.0; gape = 0.45; low = 0.0; high = 2.1; deep = 0.14; }
    else if (cell.x == mod(door + 1.0, bays) && bay > 2.7) { kind = 3.0; gape = 1.25; low = 0.0; high = 2.25; deep = 0.2; }
  } else if (!house && !closed && trait.y < 1.5 && street && (tall > 12.0 || fract(luck * 7.3) < 0.55)) {
    kind = 4.0; gape = bay * 0.43; low = 0.0; high = min(2.5, storey - 0.7); deep = 0.35;
  } else if (!house && tall > 9.0 && (trait.y > 1.5 ? column > 0.25 && face > 1.5 : column > 0.45 && (face < 1.5) == (fract(luck * 3.9) < 0.5))) {
    kind = 5.0; gape = bay * 0.43; low = 0.12; high = storey - 0.3; deep = 1.3;
  }
  // These houses open to the garden with glass from wall to wall.
  if (modern && kind == 1.0 && column > 0.35) { gape = bay * 0.44; low = street ? 0.05 : 0.75; high = 2.35; }
  if (kind < 0.5) return plain;
  high = min(high, storey - 0.15);

  float pixel = max(fwidth(u), fwidth(v));
  float edge = max(abs(p.x) - gape, max(low - p.y, p.y - high));
  float open = clamp(0.5 - edge / pixel, 0.0, 1.0);
  // A frame around windows and a sill that catches the light.
  if (kind < 1.5) {
    float trim = clamp(0.5 - (edge - 0.07) / pixel, 0.0, 1.0) * step(0.5, fract(luck * 5.9));
    plain = mix(plain, vec3(0.93) * (ambient + direct), trim * 0.7 * fine);
    float sill = step(abs(p.x), gape + 0.1) * smoothstep(0.02, 0.0, abs(p.y - low + 0.05) - 0.04);
    plain = mix(plain, vec3(0.82) * (ambient + direct * 1.15), sill * fine);
    plain *= 1.0 - 0.22 * fine * step(abs(p.x), gape + 0.05) * smoothstep(0.5, 0.0, low - 0.1 - p.y) * step(p.y, low - 0.1);
  }
  if (kind > 3.5 && kind < 4.5 && tall <= 12.0 && own > 0.25) {
    // A painted board over each shop.
    float board = step(abs(p.x), bay * 0.47) * step(high + 0.1, p.y) * step(p.y, high + 0.75);
    vec3 paint = mix(vec3(0.55), 0.5 + 0.4 * cos(6.2831853 * (own * 3.0 + vec3(0.0, 0.33, 0.67))), 0.5);
    plain = mix(plain, paint * 0.8 * (ambient + direct), board);
  }
  if (open <= 0.0) return plain;

  // Follow the view into the hole until it meets the back, a side, the top or the bottom.
  float into = max(-dot(ray, n), 0.02);
  vec2 lean = vec2(dot(ray, side), ray.y) / into;
  float tx = (gape - p.x * sign(lean.x)) / max(abs(lean.x), 1e-4);
  float ty = (lean.y > 0.0 ? high - p.y : p.y - low) / max(abs(lean.y), 1e-4);
  float t = max(min(deep, min(tx, ty)), 0.0);
  bool back = t >= deep - 1e-4;
  vec2 q = p + lean * t;
  // The sun only gets in through the opening.
  float facing = dot(n, light), lit = 0.0;
  if (facing > 0.02) {
    vec2 gap = q + vec2(dot(light, side), light.y) / facing * t;
    float shut = max(abs(gap.x) - gape, max(low - gap.y, gap.y - high));
    lit = smoothstep(0.03, -0.03, shut);
  }
  float dim = kind > 4.5 ? 1.0 - 0.45 * t / deep : 0.9;
  vec3 inner = wall * (ambient * dim * 0.9 + (back ? direct : 0.2 * max(facing, 0.0)) * lit);

  vec3 bounce = reflect(ray, n);
  vec3 sky = mix(haze, zenith, clamp(bounce.y * 1.6 + 0.2, 0.0, 1.0)) * (bounce.y < 0.0 ? vec3(0.62, 0.66, 0.60) : vec3(1.0));
  float shine = 0.22 + 0.68 * pow(1.0 - into, 4.0);
  vec3 room = mix(vec3(0.07, 0.08, 0.09), vec3(0.20, 0.17, 0.14), fract(own * 7.0));
  if (fract(own * 13.0) > 0.45) room = mix(room, mix(vec3(0.75, 0.72, 0.66), vec3(0.55, 0.60, 0.62), fract(own * 29.0)) * (0.5 + 0.12 * sin(q.x * 34.0)), step(fract(own * 5.0) * gape * 1.6 - gape * 0.3, abs(q.x)));
  vec3 glass = mix(room, sky, shine);
  vec3 metal = fract(luck * 19.0) < 0.6 ? vec3(0.86) : vec3(0.22, 0.21, 0.20);
  float day = ambient + direct * lit;
  vec3 c = inner;
  if (back && kind < 1.5) {
    float bars = min(min(gape - abs(q.x), abs(q.x) + 0.015), min(q.y - low, high - q.y));
    c = mix(metal * day, glass, smoothstep(0.03, 0.03 + pixel, bars));
    if (own > 0.86) c = vec3(0.80, 0.78, 0.73) * day * (0.82 + 0.18 * smoothstep(0.1, 0.5, fract(q.y / 0.07)) * fine);
  } else if (back && kind < 2.5) {
    vec3 wood = mix(vec3(0.36, 0.22, 0.13), vec3(0.82, 0.81, 0.78), step(0.6, fract(luck * 37.0)));
    float panel = max(abs(abs(q.x) - 0.2) - 0.13, abs(abs(q.y - 1.05) - 0.5) - 0.36);
    c = wood * day * (0.88 + 0.12 * smoothstep(0.0, 0.02, abs(panel)));
  } else if (back && kind < 3.5) {
    c = mix(vec3(0.78), vec3(0.34, 0.30, 0.27), step(0.55, fract(luck * 43.0))) * day * (0.74 + 0.26 * smoothstep(0.08, 0.2, abs(fract(q.x / 0.16) - 0.5)));
  } else if (back && kind < 4.5) {
    vec3 shutter = vec3(0.60, 0.61, 0.62) * day * (0.75 + 0.25 * sin(q.y * 62.0) * fine);
    float bars = min(gape - abs(q.x), min(abs(q.x) + 0.01, high - q.y));
    c = own < 0.4 ? shutter : mix(metal * day, glass, smoothstep(0.035, 0.035 + pixel, bars));
  } else if (back) {
    float leaf = min(min(gape * 0.8 - abs(q.x), abs(q.x) + 0.01), 2.2 - q.y);
    c = mix(inner, mix(metal * day * 0.8, glass * 0.85, smoothstep(0.04, 0.04 + pixel, leaf)), smoothstep(0.0, pixel, leaf));
  }
  if (kind > 4.5 && p.y < 1.1) {
    float rail = fract(luck * 53.0);
    float bars = rail < 0.4 ? 1.0 : rail < 0.7 ? 0.32 : mix(0.3, smoothstep(0.035, 0.02, abs(fract(u / 0.13) - 0.5) * 0.13), fine);
    vec3 made = rail < 0.4 ? wall * 0.96 : rail < 0.7 ? mix(sky, vec3(0.45, 0.60, 0.58), 0.5) : metal;
    c = mix(c, made * (rail < 0.7 && rail >= 0.4 ? 1.0 : ambient + direct), max(bars, step(1.03, p.y)));
  }
  return mix(plain, c, open);
}

void main() {
  if (thrown > 0.0) { color = vec4(0.0); return; }
  vec3 n = normalize(cross(dFdx(local), dFdy(local)));
  vec3 look = normalize(spot - eye), ray = turned(look), light = turned(sun);
  if (dot(n, ray) > 0.0) n = -n;
  float far = distance(spot, eye), luck = trait.x, pick = fract(luck * 17.3);
  bool house = trait.y > 0.5;
  // How much of the fine work still fits in a pixel.
  float grain = max(length(dFdx(local)), length(dFdy(local)));
  float fine = 1.0 - smoothstep(0.08, 0.45, grain);
  vec3 wall = mix(vec3(0.93, 0.90, 0.84), vec3(0.86, 0.80, 0.70), pick);
  float paint = fract(luck * 7.7);
  if (paint > 0.80) wall = paint > 0.95 ? vec3(0.62, 0.72, 0.76) : paint > 0.90 ? vec3(0.90, 0.76, 0.48) : paint > 0.86 ? vec3(0.76, 0.53, 0.42) : vec3(0.80, 0.70, 0.60);
  // The rows on the crest were ochre and brick in the photos of 2005 and later; the drone video of 2026 shows them all white.
  if (trait.y > 1.5) wall = trait.y < 2.5 ? mix(vec3(0.94, 0.93, 0.90), vec3(0.89, 0.87, 0.83), pick) : vec3(0.94, 0.92, 0.87);
  if (trait.y > 4.5 || (trait.y > 0.3 && trait.y < 0.5)) wall = pick < 0.62 ? vec3(0.95, 0.94, 0.91) : pick < 0.85 ? vec3(0.87, 0.82, 0.73) : vec3(0.62, 0.60, 0.57);
  // Towers are seldom painted in strong colors.
  else if (trait.z > 12.0) wall = mix(wall, vec3(0.90, 0.88, 0.83), 0.7);
  vec3 out3 = vec3(n.x * plan.x - n.z * plan.y, n.y, n.x * plan.y + n.z * plan.x);
  float sunlit = dot(out3, sun) > 0.0 ? sunAt(spot, out3) : 0.0;
#ifdef PLAIN
  vec3 day = lightOn(spot, out3, sunlit), dull = lightOn(spot, out3, 0.0);
#else
  // What the surface is made of, where it is near enough to tell; the maps are still read with the face's own normal.
  float close = 1.0 - smoothstep(0.12, 0.4, grain);
  vec3 bumped = n, finish = vec3(1.0);
  float ridges = 0.0;
  vec2 slope = vec2(0.0);
  if (close > 0.0 && level <= 7.5) {
    if (abs(n.y) < 0.5) {
      vec3 side = abs(n.x) > abs(n.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec2 m = vec2(dot(local, side) + luck * 31.0, local.y);
      finish = vec3(1.0 + 0.025 * finishedOnce(m, side, bumped, 0.7));
      if (level <= 1.5) finish = weather(finish, m.x, local.y, trait.y > 0.5 ? trait.z : trait.z - 0.7, fract(luck * 29.0));
    } else if (n.y > 0.5 && house && n.y < 0.995) {
      vec2 down = normalize(n.xz);
      // Along the eaves and up the slope.
      vec3 east = vec3(-down.y, 0.0, down.x), rise = vec3(-down.x * n.y, length(n.xz), -down.y * n.y);
      slope = vec2(dot(local.xz, east.xz), -dot(local.xz, down) / n.y);
      // Half round tiles in columns down the slope: the light falls round each one.
      ridges = 1.0 - smoothstep(0.04, 0.16, grain);
      bumped = normalize(n - east * cos(slope.x / 0.24 * 6.2831853) * 0.55 * ridges);
    } else if (n.y > 0.5) finish = matter(${KINDS.concrete}, local.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), bumped).rgb;
  }
  vec3 tipped = vec3(bumped.x * plan.x - bumped.z * plan.y, bumped.y, bumped.x * plan.y + bumped.z * plan.x);
  vec3 day = lightOn(spot, tipped, sunlit), dull = lightOn(spot, tipped, 0.0);
#endif
  float bright = dot(day, vec3(0.3333)), shade = dot(dull, vec3(0.3333));
#ifndef PLAIN
  if (abs(n.y) < 0.5) wall *= mix(vec3(1.0), finish, close);
#endif
  vec3 c;
  if (level > 7.5) {
    bool tower = trait.z > 12.0;
    c = (tower ? wall * 0.95 : vec3(0.30, 0.44, 0.58)) * day;
  } else if (n.y > 0.5) {
    vec3 clay = mix(vec3(0.70, 0.40, 0.28), vec3(0.58, 0.34, 0.26), pick);
    clay = mix(clay, vec3(0.66, 0.65, 0.62), trait.y > 1.5 ? 0.0 : step(0.72, fract(luck * 5.1)));
    if (trait.y > 1.5) clay = trait.y < 2.5 ? mix(vec3(0.84, 0.80, 0.74), vec3(0.74, 0.68, 0.60), pick) : vec3(0.80, 0.45, 0.30);
    if (trait.y > 4.5) clay = pick < 0.34 ? vec3(0.74, 0.40, 0.26) : pick < 0.70 ? vec3(0.46, 0.39, 0.35) : vec3(0.70, 0.66, 0.60);
    vec3 slab = mix(vec3(0.74, 0.73, 0.70), vec3(0.60, 0.60, 0.59), pick);
    float mold = grain < 0.7 ? noise(local.xz * 0.9 + luck * 50.0) * 0.6 + noise(local.xz * 4.3) * 0.4 : 0.5;
    float gain = 1.0;
    if (house && n.y < 0.995) {
#ifdef PLAIN
      // Courses of tiles run down the slope, each with its own tone.
      vec2 down = normalize(n.xz);
      vec2 tile = vec2(dot(local.xz, vec2(-down.y, down.x)) / 0.24, dot(local.xz, down) / n.y / 0.38);
      float ridges = 1.0 - smoothstep(0.04, 0.16, grain);
      gain = 1.0 + ridges * (0.26 * sin(tile.x * 6.2831853) - 0.30 * smoothstep(0.80, 1.0, fract(tile.y)));
      clay *= 1.0 + 0.22 * (hash(floor(tile) + luck * 99.0) - 0.5) * ridges;
#else
      // Courses of tiles run down the slope, each with its own tone, fired clay up close.
      vec2 tile = slope / vec2(0.24, 0.38);
      // A tile here and there has slid down its column.
      float slid = step(0.965, hash(floor(tile) + luck * 41.0));
      tile.y += 0.3 * slid;
      float wave = sin(tile.x * 6.2831853), each = hash(floor(tile) + luck * 99.0) - 0.5;
      gain = 1.0 + ridges * (0.14 * wave - 0.30 * smoothstep(0.80, 1.0, 1.0 - fract(tile.y)));
      // A tile here and there has a tone a little off its neighbors'.
      clay *= 1.0 + 0.14 * each * ridges;
      if (grain < 0.03) clay *= 1.0 + 0.22 * (noise(slope * 38.0) - 0.5);
      // Soot and moss keep to what the sun and the trees leave damp.
      // Too far to tell, a roof skips the noise this takes.
      if (close > 0.0) {
        float damp = clamp(1.0 - smoothstep(0.1, 0.6, dot(out3, sun)) + woods, 0.0, 1.0);
        float old = aged(slope + luck * vec2(31.0, 57.0), local.y - trait.z + 0.12, damp);
        old *= close * (0.55 + 0.45 * fract(luck * 13.7)) * (0.75 + 0.5 * noise(slope * 11.0));
        clay *= mix(vec3(1.0), vec3(0.52, 0.53, 0.47), old);
      }
#endif
    }
#ifdef PLAIN
    c = (house ? clay : slab) * (1.0 - 0.20 * (mix(mold, 0.5, smoothstep(0.15, 0.7, grain)) - 0.2)) * gain * day;
#else
    c = (house ? clay : slab * finish) * (1.0 - 0.20 * (mix(mold, 0.5, smoothstep(0.15, 0.7, grain)) - 0.2)) * gain * day;
#endif
  } else if (n.y < -0.5) c = wall * 0.45;
  else if (level > 1.5) c = (house ? mix(vec3(0.50, 0.34, 0.25), wall, step(local.y, trait.z) * 0.3) : wall) * day;
  else {
    c = wall * 0.88 * day;
    if (grain < 1.6) c = mix(c, front(wall, n, ray, light, fine, shade, bright) * (day / max(bright, 0.01)), 1.0 - smoothstep(0.7, 1.6, grain));
  }
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

// The last year whose roads may still be earth.
export const PAST = 2012;
// The center, as a circle round the main church: OpenStreetMap maps no limit for the neighborhood Centro, and in 2010 the
// IBGE counted 96% of its homes on paved streets. In meters of the model, as fractions of the city.
export const CENTER = { lon: -45.412103, lat: -23.622219, radius: 900 };

export const ROAD_VERTEX = `${CORNERS}
// Whether a stretch had paving in a year: the highway always, the center from around 2000, every street today. A hypothesis
// (evidence.js): the IBGE says how many homes stood on paved streets in 2000, not which streets.
float surfaced(float highway, float fromCenter, float year) {
  if (year > ${PAST}.0 || highway > 0.5) return 1.0;
  return year >= 1988.0 && fromCenter < ${CENTER.radius}.0 ? 1.0 : 0.0;
}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec2 wideOpen;
// Set only on the pieces of a cut sidewalk: whether each end goes down into the soil.
layout(location = 3) in vec2 sunk;
// At each end, the way from the middle line to the edge, slanted where another stretch goes on in a bend (joints.js).
layout(location = 4) in vec4 joint;
// 1 at an end the highway reaches (onDrawnGround).
layout(location = 5) in vec2 drawn;
// 1 on a road under a deck too narrow to carry one, 2 on a road of earth, and a year on one that a street's own floor
// covers from then (bridges.js).
layout(location = 6) in float noSidewalk;
uniform float walk;
out vec3 spot;
out float alpha;
out vec3 lane;
out float low;
flat out float oneWay;
flat out float earth;
flat out float sparse;
flat out float past;
// Whether each end of the stretch is loose (markLooseEnds), and its length.
flat out vec3 loose;
// In the past the ground is laid in turns: 1 only its earth, 2 only what is paved, so that asphalt covers where earth meets it.
uniform float lay;
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span;
  // Centimeters of width, one more on a one-way road and two more on the highway.
  float code = floor(wideOpen.x * 65535.0 + 0.5);
  oneWay = mod(code, 2.0);
  // The church, in the fractions of the city its corners are stored in.
  float fromCenter = distance((a + b) * 0.5, vec2(${((CENTER.lon + 45.56) / 0.32).toFixed(5)}, ${((-23.55 - CENTER.lat) / 0.21).toFixed(5)}) * span);
  float highway = step(1.5, mod(code, 4.0));
  // In meters, without the highway's mark: it is as wide as it was before there was one.
  float broad = (code - 2.0 * highway) / 100.0;
  earth = max(step(1.5, noSidewalk), 1.0 - surfaced(highway, fromCenter, moment.x));
  // Out of the center the past has no sidewalk, and there its pass draws nothing.
  float curbed = surfaced(0.0, fromCenter, moment.x);
  vec2 d = b - a;
  vec2 along = d / max(length(d), 0.01);
  past = step(moment.x, ${PAST}.0);
  // An earth road carries its worn verges on the same quad.
  float wide = (broad + walk * 3.6 + earth * 2.4) * (walk > 0.5 ? curbed * (1.0 - min(noSidewalk, 1.0)) : 1.0);
  if (lay > 0.5 && (lay < 1.5) != (earth > 0.5)) wide = 0.0;
  if (noSidewalk > 3.5 && moment.x >= noSidewalk) wide = 0.0;
  vec2 freed = step(vec2(length(joint.xy), length(joint.zw)), vec2(0.5));
  loose = vec3(freed, length(d));
  vec2 from = joint.xy * (1.0 + 15.0 * freed.x), to = joint.zw * (1.0 + 15.0 * freed.y);
  vec2 p = mix(a, b, corner.x) + mix(from, to, corner.x) * corner.z * wide;
  lane = vec3(dot(p - a, along), dot(p - a, vec2(-along.y, along.x)), broad);
  // The highway crosses steep hills, where the ground as it is drawn stands meters over the smoothed height.
  float h = max(highway, mix(drawn.x, drawn.y, corner.x)) > 0.5 ? surfaceAt(p) : heightAt(p);
  low = mix(sunk.x, sunk.y, corner.x);
  spot = vec3(p.x, h + 0.25 - 0.33 * low, p.y);
  float share = cityAt((a + b) * 0.5 / span);
  // Today's paving fades in as its surroundings fill up. In the past a road is ground, never a veil over the grass: what was
  // paved is there however few lived by it, and earth is solid wherever anyone did, grown over where few did.
  float solid = earth > 0.5 ? smoothstep(0.0, 0.12, share) : mix(share, 1.0 - moment.y, past);
  sparse = 1.0 - smoothstep(0.2, 0.8, share);
  // A road appears at its year, and its deck with it (BRIDGE_VERTEX): a fade would leave a deck solid over a half-seen road.
  alpha = solid * step(moment.z - 0.2, h) * step(wideOpen.y * 65535.0, moment.x);
  gl_Position = seen(spot);
  gl_Position.z -= 0.0006 * gl_Position.w;
}`;

export const ROAD_FRAGMENT = `${COMMON.replace(LIGHT, () => groundLight(LIGHT))}${MATERIALS}
in vec3 spot;
in float alpha;
in vec3 lane;
in float low;
flat in float oneWay;
flat in float earth;
flat in float sparse;
flat in float past;
flat in vec3 loose;
uniform float walk;
out vec4 color;
// At most one stone to a square of a size, with a share of them taken: rounded, lit on the sunny side, its shade on the other.
vec3 stones(vec3 ground, vec2 p, float size, float share, float pixel) {
  float shown = 1.0 - smoothstep(0.08, 0.3, pixel / size);
  vec2 id = floor(p / size);
  if (shown <= 0.0 || hash(id + 13.0) > share) return ground;
  float r = size * (0.1 + 0.18 * hash(id + 29.0));
  vec2 q = p - (id + 0.3 + 0.4 * vec2(hash(id), hash(id + 7.0))) * size;
  vec2 lit = normalize(sun.xz + 1e-4);
  float soft = max(pixel, 0.002);
  float out_ = length(q * vec2(1.0, 1.0 + 0.5 * hash(id + 5.0))) * (1.0 + 0.5 * (noise(p * 2.5 / size) - 0.5)) - r;
  float shade = smoothstep(soft + 0.4 * r, -soft, length(q + lit * r * 0.7) - r);
  ground *= 1.0 - 0.3 * shade * shown;
  vec3 stone = mix(vec3(0.40, 0.33, 0.26), vec3(0.68, 0.60, 0.48), hash(id + 3.0)) * (1.0 + 0.25 * clamp(dot(q, lit) / r, -1.0, 1.0));
  return mix(ground, stone, smoothstep(soft, -soft, out_) * shown);
}
void main() {
  float close = 1.0 - smoothstep(120.0, 420.0, distance(spot, eye));
  vec3 c = vec3(0.43, 0.42, 0.41) * (0.94 + 0.12 * noise(spot.xz * 1.4));
#ifdef PLAIN
  c *= 1.0 + close * (0.16 * (noise(spot.xz * 14.0) - 0.5) - 0.12 * smoothstep(0.62, 0.8, noise(spot.xz * 0.35)));
#else
  vec3 up = vec3(0.0, 1.0, 0.0), relief = up;
  c *= 1.0 - close * 0.12 * smoothstep(0.62, 0.8, noise(spot.xz * 0.35));
#endif
  float pixel = fwidth(lane.y);
  if (walk > 0.5) {
    // Sidewalks go down first, so the asphalt of every crossing covers them.
    float joint = min(abs(fract(lane.x / 1.5) - 0.5) * 1.5, abs(fract(lane.y / 1.5) - 0.5) * 1.5);
#ifdef PLAIN
    c = vec3(0.67, 0.65, 0.61) * (0.90 + 0.16 * noise(spot.xz * 2.2)) * (1.0 - 0.18 * smoothstep(0.03 + pixel, 0.01, joint));
#else
    c = vec3(0.67, 0.65, 0.61) * matter(${KINDS.concrete}, spot.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), relief).rgb * (1.0 - 0.18 * smoothstep(0.03 + pixel, 0.01, joint));
#endif
    c = mix(c, vec3(0.80, 0.79, 0.76), step(abs(lane.y), lane.z * 0.5 + 0.18));
    // Earth washed over the end that goes under, on the sidewalk alone: the asphalt laid over the rest lets a little through.
    c = mix(c, vec3(0.38, 0.30, 0.20) * (0.85 + 0.3 * noise(spot.xz * 11.0)), smoothstep(0.2, 0.75, low + 0.45 * (noise(spot.xz * 6.0) - 0.5)) * smoothstep(0.0, 0.1, low) * step(lane.z * 0.5, abs(lane.y)));
  } else if (lane.z > 7.5) {
    float dash = smoothstep(0.08 + pixel, 0.08, abs(lane.y)) * step(fract(lane.x / 6.0), 0.5);
    // Yellow parts traffic going opposite ways; on a one-way road, stored an odd number of centimeters wide, the line is white.
    c = mix(c, oneWay > 0.5 ? vec3(0.86, 0.86, 0.84) : vec3(0.86, 0.72, 0.30), dash * close * 0.8);
  }
#ifndef PLAIN
  // Asphalt is the grain of concrete drawn finer.
  if (walk < 0.5 && earth < 0.5) {
    c *= matter(${KINDS.asphalt}, spot.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), relief).rgb;
    // Few repairs, ragged and nearly the tone of the old mix, with a thin seam round them.
    vec2 stretch = vec2(lane.x / 9.0, lane.y / max(lane.z * 0.5, 1.0) + 0.5 * step(0.0, lane.y));
    vec2 at = fract(stretch) - 0.5;
    float lot = hash(floor(stretch) + floor(spot.xz / 90.0));
    if (lot > 0.9) {
      float d = max(abs(at.x) * 9.0 - 0.7 - 1.6 * fract(lot * 37.0), (abs(at.y) - 0.3) * lane.z * 0.5) + 0.4 * (noise(spot.xz * 2.3) - 0.5) + 0.12 * (noise(spot.xz * 9.0) - 0.5);
      c *= 1.0 + smoothstep(0.02 + pixel, -0.02 - pixel, d) * (fract(lot * 91.0) > 0.5 ? 0.05 : -0.07);
      c *= 1.0 - 0.12 * close * smoothstep(0.02 + pixel, 0.0, abs(d));
    }
    // Thin cracks, broken off, along the paving joint and the wheel paths, a few across with a branch. Under a pixel wide they
    // only weigh what they cover.
    if (close > 0.0 && pixel < 0.06) {
      float wander = 0.22 * (noise(spot.xz * 0.8) - 0.5) + 0.07 * (noise(spot.xz * 4.5) - 0.5) + 0.02 * (noise(spot.xz * 19.0) - 0.5);
      float along = min(abs(lane.y + wander), abs(abs(lane.y) - lane.z * 0.5 + 0.7 + wander));
      float crack = smoothstep(0.004 + pixel, 0.002, along) * smoothstep(0.52, 0.62, noise(spot.xz * 0.23 + 5.0));
      float cell = floor(lane.x / 6.0), own = hash(vec2(cell, floor(spot.x / 90.0 + spot.z / 70.0)));
      if (own > 0.55) {
        float x = lane.x - (cell + 0.25 + 0.5 * fract(own * 17.0)) * 6.0 + 1.5 * wander;
        float side = fract(own * 29.0) > 0.5 ? 1.0 : -1.0, from = (fract(own * 43.0) - 0.6) * lane.z * 0.5;
        float across = smoothstep(0.004 + pixel, 0.002, abs(x)) * smoothstep(from, from + 0.4, lane.y * side);
        float fork = lane.y * side - from - 0.6;
        across = max(across, smoothstep(0.003 + pixel, 0.0015, abs(x - 0.7 * fork + wander)) * step(0.0, fork) * step(fork, 0.3 + 0.7 * fract(own * 7.0)));
        crack = max(crack, across);
      }
      c *= 1.0 - 0.38 * close * crack * min(1.0, 0.012 / max(pixel, 1e-4)) * smoothstep(0.06, 0.04, pixel);
    }
    float dust = smoothstep(0.9, 0.1, lane.z * 0.5 - abs(lane.y) + 0.7 * (noise(spot.xz * 1.9) - 0.5));
    c = mix(c, vec3(0.55, 0.49, 0.38) * (0.85 + 0.3 * noise(spot.xz * 9.0)), 0.55 * dust);
  }
#endif
  float there = mix(0.9 + 0.1 * past, close * (0.95 + 0.05 * past), walk);
  if (past > 0.5 && earth < 0.5 && walk < 0.5) {
    // Old asphalt breaks at its sides, and the soil beside it is carried onto them.
    float y = abs(lane.y), side = lane.z * 0.5 - 0.1 + 0.3 * (noise(spot.xz * 0.9) - 0.5) + 0.2 * (noise(spot.xz * 4.0) - 0.5);
    c = mix(c, vec3(0.50, 0.42, 0.30) * (0.85 + 0.3 * noise(spot.xz * 6.0)), 0.45 * smoothstep(side - 0.55, side, y));
    there = 1.0 - smoothstep(side - pixel, side + pixel, y);
  }
  if (earth > 0.5) {
    float inner = lane.z * 0.5, y = abs(lane.y), fine = 1.0 - smoothstep(25.0, 120.0, distance(spot, eye));
    vec3 soil = vec3(0.55, 0.43, 0.29) * (0.86 + 0.28 * noise(spot.xz * 0.7)) * (1.0 - 0.18 * smoothstep(0.55, 0.75, noise(spot.xz * 0.16)));
    float tuft = smoothstep(0.52 - 0.14 * sparse, 0.68 - 0.14 * sparse, noise(spot.xz * 1.7) + 0.3 * (noise(spot.xz * 7.0) - 0.5) * fine);
    vec3 grass = vec3(0.31, 0.38, 0.17) * (0.8 + 0.4 * mix(0.5, noise(spot.xz * 9.0), fine));
    // Toward an end that goes nowhere the road runs out, over some meters or the whole of a shorter stretch.
    float left = min(loose.x > 0.5 ? lane.x : 99.0, loose.y > 0.5 ? loose.z - lane.x : 99.0);
    float run = 1.0 - clamp(left / min(9.0, loose.z), 0.0, 1.0);
    // Growth takes it in patches, few at first and then all of it.
    float patchy = 0.65 * noise(spot.xz * 1.4 + 5.0) + 0.35 * mix(0.5, noise(spot.xz * 4.3), fine);
    float grown = smoothstep(-0.07, 0.07, 0.14 + 0.74 * run - patchy) * smoothstep(0.0, 0.15, run);
    // Two wheel tracks of fine packed dust, growth left between them and along the sides, small stones everywhere else.
    float track = smoothstep(0.55, 0.1, abs(y - min(inner * 0.45, 1.1) + 0.3 * (noise(spot.xz * 0.6) - 0.5))) * (1.0 - smoothstep(0.1, 0.75, run + 0.5 * (noise(spot.xz * 2.0) - 0.5)));
    c = soil * (1.0 + 0.16 * track);
#ifdef PLAIN
    c *= 1.0 + 0.12 * (noise(spot.xz * 37.0) - 0.5) * (1.0 - track * 0.7) * smoothstep(0.02, 0.006, pixel);
#else
    // The grain of the yards' earth, pressed smooth in the tracks.
    c *= mix(matter(${KINDS.earth}, spot.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), relief).rgb, vec3(1.0), 0.6 * track);
#endif
    c = stones(c, spot.xz, 0.07, 0.5 * (1.0 - 0.85 * track), pixel);
    c = stones(c, spot.xz + 31.0, 0.19, 0.25 * (1.0 - 0.9 * track), pixel);
    c = mix(c, grass, 0.85 * tuft * (1.0 - track) * max(smoothstep(0.5, 0.1, y), smoothstep(inner - 0.9, inner, y)));
    c = mix(c, grass, max(grown, 0.8 * tuft * smoothstep(0.0, 0.4, run)));
    float edge = inner - 0.15 - 0.55 * sparse - 0.75 * inner * run + 2.6 * run * (noise(spot.xz * 0.8 + 9.0) - 0.5) + 0.7 * (noise(spot.xz * 0.45) - 0.5) + 0.4 * (noise(spot.xz * 2.1) - 0.5) * fine;
    c = mix(c, mix(soil * 0.85, grass, 0.8 * tuft), smoothstep(edge - 0.3, edge + 0.15, y));
    there = 1.0 - smoothstep(edge, edge + 0.75, y + 0.5 * (noise(spot.xz * 3.1) - 0.5) * fine);
    // Toward the end what has grown over is the ground's own grass, and at the very end nothing is left.
    there *= (1.0 - grown * smoothstep(0.55, 0.95, run)) * (1.0 - 0.3 * smoothstep(0.4, 0.9, run));
    there *= 1.0 - smoothstep(0.82, 1.02, run + 0.4 * (patchy - 0.5));
    there *= smoothstep(0.0, 0.4, left);
  }
#ifdef PLAIN
  c *= daylight(spot, vec3(0.0, 1.0, 0.0));
#else
  c *= daylight(spot, relief);
#endif
  color = vec4(hazed(shaded(c, spot, 0.26), spot), alpha * there * (1.0 - smoothstep(5000.0, 11000.0, distance(spot, eye))));
}`;

export const STREAM_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec2 wideAlong;
layout(location = 3) in vec4 upstream;
layout(location = 4) in vec4 downstream;
layout(location = 5) in vec2 beside;
// 1 where the head or the foot this stretch sees is a true end (streams.js).
layout(location = 6) in vec2 dead;
out vec3 spot;
flat out vec2 halves;
// The end of a river that goes on into wide water, and the way it goes on.
flat out vec4 meets;
// The meters along the way on over which the water thins out.
flat out vec2 thins;
// The places in pts of the true ends where the creek dies away on land, the head's and the foot's; 0 for none.
flat out vec2 stops;
// The strip as drawn, pulled toward the eye: unlike spot, what is interpolated of it lies on the pixel's own ray.
out vec3 drawn;
// The stretch and two more on each side of it, so that where stretches overlap each reads the same river.
flat out vec4 back, middle, ahead;
flat out vec3 lowBack, lowAhead, lopBack;
flat out vec3 sized;
flat out vec2 lopAhead;
// The water at a point of the river: the lowest ground close around it, the same for every stretch that reads that point.
float waterAt(vec2 p) {
  float h = min(heightAt(p), min(min(heightAt(p + vec2(4.0, 0.0)), heightAt(p - vec2(4.0, 0.0))), min(heightAt(p + vec2(0.0, 4.0)), heightAt(p - vec2(0.0, 4.0)))));
  return max(h, moment.z - 0.6) + 0.2;
}
// A wood laid down on the map.
float woodedAt(vec2 w) {
  float mapped = float(abs(texelFetch(taken, ivec2(floor(w / 8.0)), 0).r * 255.0 - ${WOODS}.0) < 0.5);
  return mapped;
}
// A river narrower than NARROW whose true end has wide water within 10 m goes on into it, ONWARD meters if it is on its edge.
const float NARROW = 8.0, ONWARD = 5.0;
// Which way the wide water lies from a point, and straight on where it cannot be told.
vec2 toWater(vec2 p, vec2 onward) {
  vec2 down = vec2(bankAt((p - vec2(3.0, 0.0)) / span).y - bankAt((p + vec2(3.0, 0.0)) / span).y, bankAt((p - vec2(0.0, 3.0)) / span).y - bankAt((p + vec2(0.0, 3.0)) / span).y);
  return normalize(length(down) > 1.0 && bankAt(p / span).y > 0.0 ? down : onward + vec2(1e-6));
}
// The bank on the north side of the current less that on the south, at the middle of a stretch.
float unlike(vec2 from, vec2 to, float beyond) {
  vec2 way = to - from, mid = (from + to) * 0.5;
  if (dot(way, way) < 0.01) return 0.0;
  vec2 side = normalize(vec2(-way.y, way.x)) * beyond;
  return woodedAt(mid + side) - woodedAt(mid - side);
}
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span;
  float wide = wideAlong.x * 655.35;
  back = upstream * span.xyxy;
  middle = vec4(a, b);
  ahead = downstream * span.xyxy;
  lowBack = vec3(waterAt(back.xy), waterAt(back.zw), waterAt(a));
  lowAhead = vec3(waterAt(b), waterAt(ahead.xy), waterAt(ahead.zw));
  float size = max(distance(a, b), 0.01), rim = wide * 0.5 + 5.0, s = wideAlong.y * 65535.0;
  bool dug = s >= 32768.0;
  sized = vec3(wide * 0.5, mod(s, 32768.0) * 0.1, float(dug));
  halves = beside * 655.35 * 0.5;
  float beyond = wide * 0.5 + 9.0;
  // A stretch paints no wider than itself or the ones next to it, and a narrow river is left even: the rest skip the lookups.
  bool broad = surveyed > 0.0 && max(wide, 2.0 * max(halves.x, halves.y)) > 8.0;
  lopBack = broad ? vec3(unlike(back.xy, back.zw, beyond), unlike(back.zw, a, beyond), unlike(a, b, beyond)) : vec3(0.0);
  lopAhead = broad ? vec2(unlike(b, ahead.xy, beyond), unlike(ahead.xy, ahead.zw, beyond)) : vec2(0.0);
  vec2 flow = (b - a) / size;
  // Where the river is chained to nothing more, chained() repeats its last point. A creek whose end is on or beside wide
  // water (water.webp) goes on into it, or it would stop short in a round cap.
  bool footHere = distance(ahead.xy, b) < 0.01, headHere = distance(back.zw, a) < 0.01;
  bool footNext = !footHere && distance(ahead.zw, ahead.xy) < 0.01, headNext = !headHere && distance(back.xy, back.zw) < 0.01;
  vec2 foot = footHere ? b : ahead.xy, head = headHere ? a : back.zw;
  meets = vec4(-1e6);
  thins = vec2(0.0, 1.0);
  // A dug channel is lined and ends where it is cut, so it does not die away into the grass.
  stops = wide < NARROW && !dug ? vec2((headHere || headNext) && dead.x > 0.5 ? (headHere ? 2.0 : 1.0) : 0.0, (footHere || footNext) && dead.y > 0.5 ? (footHere ? 3.0 : 4.0) : 0.0) : vec2(0.0);
  // Nor does a creek that reaches the sea: it runs whole to its end.
  if (surveyed > 0.0 && stops.x > 0.5 && bankAt(head / span).x < 2.0) stops.x = 0.0;
  if (surveyed > 0.0 && stops.y > 0.5 && bankAt(foot / span).x < 2.0) stops.y = 0.0;
  float further = 0.0;
  if (surveyed > 0.0 && wide < NARROW) {
    // The end seen, if it is one where nothing goes on, and the way the river was heading into it.
    bool atFoot = (footHere || footNext) && dead.y > 0.5, atHead = !atFoot && (headHere || headNext) && dead.x > 0.5;
    if (atFoot || atHead) {
      vec2 end = atFoot ? foot : head;
      vec2 way = toWater(end, atFoot ? (footHere ? b - a : ahead.xy - b) : (headHere ? a - b : back.zw - a));
      // How far on the wide water begins, if it does within reach.
      float gap = -1.0;
      for (int i = 0; i <= 10; i++) if (gap < 0.0 && bankAt((end + way * float(i)) / span).y <= 0.5) gap = float(i);
      if (gap >= 0.0) {
        // A river on the water's edge opens out over its last meters; one short of it stays whole until it gets there.
        bool touching = bankAt(end / span).y <= 1.5;
        meets = vec4(end + way * (touching ? 0.0 : gap), way);
        thins = touching ? vec2(-3.0, ONWARD) : vec2(0.0, 2.0);
        further = (touching ? ONWARD : gap + 2.0);
        if (atFoot) stops.y = 0.0;
        else stops.x = 0.0;
        vec2 on = end + way * further;
        if (atFoot && footHere) ahead = vec4(on, on);
        else if (atFoot) ahead.zw = on;
        else if (headHere) back = vec4(on, on);
        else back.xy = on;
      }
    }
  }
  float along = mix(-max(rim, further), size + max(rim, further), corner.x), across = corner.z * 2.0 * rim;
  vec2 p = a + flow * along + vec2(-flow.y, flow.x) * across;
  float h = mix(lowBack.z, lowAhead.x, clamp(along / size, 0.0, 1.0));
  spot = vec3(p.x, h, p.y);
  // Drawn as if closer, at the same place on screen: the river cuts into sloping ground instead of vanishing under it.
  drawn = mix(spot, eye, min(0.3, 2.2 / distance(spot, eye)));
  gl_Position = seen(drawn);
  gl_Position.z -= 0.0005 * gl_Position.w;
  if ((dug && moment.x < 1900.0) || (wide < 4.0 && distance(spot, eye) > 2500.0)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const STREAM_FRAGMENT = `${COMMON.replace(LIGHT, () => groundLight(LIGHT))}${SAND}
in vec3 spot, drawn;
flat in vec4 back, middle, ahead;
flat in vec3 lowBack, lowAhead, lopBack;
flat in vec3 sized;
flat in vec2 lopAhead, halves;
flat in vec4 meets;
flat in vec2 thins;
flat in vec2 stops;
// Stretches overlap where they meet. Step 0 marks the spots any of them covers, step 1 paints each spot once,
// step 2 gives the ground back its own depth, so nothing standing by the river is cut by the water drawn in front of it.
uniform float step;
uniform vec4 mouth, shoals[2];
out vec4 color;
const float CUT = 0.3, ONWARD = 5.0;
struct Near { float off, along, level; vec2 axis, flow; float woods; vec2 course; };
vec2 pts[6];
float low[6], s[6], lop[5];
void chain() {
  // One by one: the Mali driver refuses an array constructor here, as having no precision.
  pts[0] = back.xy; pts[1] = back.zw; pts[2] = middle.xy; pts[3] = middle.zw; pts[4] = ahead.xy; pts[5] = ahead.zw;
  low[0] = lowBack.x; low[1] = lowBack.y; low[2] = lowBack.z; low[3] = lowAhead.x; low[4] = lowAhead.y; low[5] = lowAhead.z;
  lop[0] = lopBack.x; lop[1] = lopBack.y; lop[2] = lopBack.z; lop[3] = lopAhead.x; lop[4] = lopAhead.y;
  s[2] = sized.y;
  s[1] = s[2] - distance(pts[1], pts[2]);
  s[0] = s[1] - distance(pts[0], pts[1]);
  s[3] = s[2] + distance(pts[2], pts[3]);
  s[4] = s[3] + distance(pts[3], pts[4]);
  s[5] = s[4] + distance(pts[4], pts[5]);
}
// The water level under a point, read off the straight stretches: enough to find where a ray meets the water.
float levelAt(vec2 p) {
  float best = 1e9, level = low[2];
  for (int i = 0; i < 5; i++) {
    vec2 d = pts[i + 1] - pts[i];
    float k = clamp(dot(p - pts[i], d) / max(dot(d, d), 1e-4), 0.0, 1.0), off = distance(p, pts[i] + d * k);
    if (off < best) { best = off; level = mix(low[i], low[i + 1], k); }
  }
  return level;
}
// The river runs along a smooth curve through the middles of the stretches, bent at each mapped point: OpenStreetMap
// draws rivers with corners that the water does not have. Four bends are known here, enough for every spot this stretch covers.
Near nearest(vec2 p) {
  Near best = Near(1e9, 0.0, low[2], pts[2], normalize(pts[3] - pts[2] + 1e-6), lop[2], pts[3] - pts[2]);
  for (int k = 1; k < 5; k++) {
    vec2 p0 = (pts[k - 1] + pts[k]) * 0.5, p1 = pts[k], p2 = (pts[k] + pts[k + 1]) * 0.5;
    vec3 l = vec3((low[k - 1] + low[k]) * 0.5, low[k], (low[k] + low[k + 1]) * 0.5);
    vec3 a = vec3((s[k - 1] + s[k]) * 0.5, s[k], (s[k] + s[k + 1]) * 0.5);
    // The curve keeps inside the triangle of its three points: skip it when that is farther than the best so far.
    vec2 c0 = p0 - p, c1 = p1 - p, c2 = p2 - p;
    vec2 lo = min(min(c0, c1), c2), hi = max(max(c0, c1), c2);
    if (length(max(max(lo, -hi), 0.0)) > best.off) continue;
    vec2 from = p0;
    float fromLevel = l.x, fromAlong = a.x;
    for (int j = 1; j <= 4; j++) {
      float u = float(j) * 0.25, w0 = (1.0 - u) * (1.0 - u), w1 = 2.0 * u * (1.0 - u), w2 = u * u;
      vec2 to = p0 * w0 + p1 * w1 + p2 * w2;
      float toLevel = dot(l, vec3(w0, w1, w2)), toAlong = dot(a, vec3(w0, w1, w2));
      vec2 d = to - from;
      float size = length(d);
      if (size > 0.01) {
        float q = clamp(dot(p - from, d) / (size * size), 0.0, 1.0);
        vec2 axis = from + d * q;
        float off = distance(p, axis);
        // Ties go upstream, which every stretch that sees both agrees on.
        if (off < best.off) {
          best = Near(off, mix(fromAlong, toAlong, q), mix(fromLevel, toLevel, q), axis, d / size, mix(lop[k - 1], lop[k], u - 0.25 * (1.0 - q)),
            mix(p1 - p0, p2 - p1, u - 0.25 * (1.0 - q)));
        }
      }
      from = to;
      fromLevel = toLevel;
      fromAlong = toAlong;
    }
  }
  return best;
}
// The finest grain is left out in the light modes.
float grit(vec2 q) {
  if (lavish < 0.5) return 0.5;
  return noise(q);
}
// A shallow creek under trees, seen from near: it lies sunk between banks of mud, so the ray is followed down from the level
// of the land until it meets them or the water. x is meters across from the middle of the channel, a meters along it.
const float SUNK = 0.34, SLOPE = 0.95;
// Its finer grain is read only from near: at 0 nothing is read, and the middle of the noise stands for it.
float some(vec2 q, float near) {
  return near > 0.0 ? 0.5 + near * (noise(q) - 0.5) : 0.5;
}
float shore(float x, float a, float half_, float near) {
  float north = sign(x);
  return abs(x) - half_ - 0.75 * (noise(vec2(a * 0.45, north * 3.0 + 9.0)) - 0.5) - 0.1 * (some(vec2(a * 1.7, north * 7.0), near) - 0.5);
}
float bedUnder(float x, float a, float half_, float near) {
  float up = smoothstep(0.0, SLOPE, shore(x, a, half_, near));
  return SUNK * (up - 1.0) + 0.11 * (some(vec2(a * 2.6, x * 2.6), near) - 0.5) * up * (1.0 - up) * 4.0;
}
// Round things lying about, one to a cell at most: how much of one is here, the way to its middle and its own number.
vec4 strewnAt(vec2 q, float often) {
  vec2 id = floor(q), from = fract(q) - 0.5;
  float own = hash(id);
  from -= 0.3 * (vec2(fract(own * 13.7), fract(own * 29.1)) - 0.5);
  float turn = own * 40.0;
  from = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * from;
  float there = float(fract(own * 7.3) > 1.0 - often) * smoothstep(0.34, 0.27, length(from * vec2(1.0, 1.55)));
  return vec4(there, from, own);
}
// Where the mud of the lip gives way to the land that was there, e meters past the water.
float lipSeen(float e, vec2 at, float near) {
  return 1.0 - smoothstep(SLOPE * 0.8, SLOPE + 0.45, e + 0.8 * (noise(at * 2.2) - 0.5) + 0.3 * (some(at * 9.0, near) - 0.5));
}
// Whether the nearest point is the very end of a river: there chained() repeats the last point it knows.
float tip(vec2 a, vec2 b, vec2 axis) {
  return length(a - b) < 0.01 && length(axis - a) < 0.05 ? 1.0 : 0.0;
}
// Which way the creek runs at its nearest point. At the very end of a river the curve has no heading left, and one made up
// there drew water straight across the channel.
vec2 heading(vec2 course, vec2 flow) {
  return normalize(dot(course, course) > 1e-6 ? course : flow);
}
// How much is left of a creek that dies away on land, this many meters short of its mapped end, negative past it.
// It goes in ragged patches, not as a film thinning over the lawn.
float ebb(float left, float grain, float tuft) {
  return smoothstep(0.35, 0.65, smoothstep(-0.8, 3.5, left + grain) + 0.6 * (tuft - 0.5));
}
// Where two streams meet neither knows the other, so each pixel goes to whichever stretch has its water nearest, the sooner
// the smaller this is: water before any bank, a side bank before the round end of another. A creek's water stops some 0.3 m
// inside the mapped width, deep meters past it.
float claimed(float deep, float beyond) {
  float past = 0.3 - deep;
  return past > 0.0 ? 0.5 + 0.1 * min((past + beyond) / 2.5, 1.0) : 0.5;
}
vec4 creek(vec3 p, vec3 look, vec2 flow, float across, float along, float half_) {
  vec2 side = vec2(-flow.y, flow.x), ground = look.xz / max(length(look.xz), 1e-4);
  float sideways = dot(ground, side), onward = dot(ground, flow);
  float detail = smoothstep(40.0, 28.0, distance(p, eye));
  int steps = detail > 0.0 ? 8 : 3;
  float run = min(SUNK * length(look.xz) / max(-look.y, 0.02), 3.0), far = 0.0, under = -bedUnder(across, along, half_, detail), before_ = under;
  // Down the ray until it goes below the land's own shape.
  for (int i = 1; i <= steps; i++) {
    far = float(i) / float(steps);
    under = -SUNK * far - bedUnder(across + sideways * run * far, along + onward * run * far, half_, detail);
    if (under <= 0.0) break;
    before_ = under;
  }
  if (under <= 0.0) far -= 1.0 / float(steps) * clamp(-under / max(before_ - under, 1e-4), 0.0, 1.0);
  float x = across + sideways * run * far, a = along + onward * run * far, e = shore(x, a, half_, detail);
  vec3 at = vec3(p.x + ground.x * run * far, p.y, p.z + ground.y * run * far);
  float sunlit = sunAt(at, vec3(0.0, 1.0, 0.0));
  vec2 q = vec2(a, x);
  float fine = smoothstep(40.0, 12.0, distance(at, eye));
  if (e <= 0.0) {
    float deep = 0.015 + 0.26 * smoothstep(0.1, 1.2, -e);
    vec3 bed = mix(vec3(0.26, 0.2, 0.1), vec3(0.55, 0.45, 0.25), noise(q * 2.3)) * (0.8 + 0.4 * some(q * 9.0, detail));
    vec4 pebble = strewnAt(q * 5.5, 0.55);
    bed = mix(bed, mix(vec3(0.2, 0.19, 0.14), vec3(0.45, 0.39, 0.27), fract(pebble.w * 3.1)) * (1.0 + 0.7 * pebble.y), pebble.x * fine);
    vec4 leaf = strewnAt(q * 7.0 + 3.0, 0.2);
    bed = mix(bed, vec3(0.3, 0.14, 0.04), leaf.x * fine * 0.8);
    vec3 through = exp(-deep * vec3(2.4, 2.8, 5.5));
    vec3 body = (bed * through + vec3(0.07, 0.085, 0.035) * (1.0 - through)) * lightOn(at, vec3(0.0, 1.0, 0.0), sunlit);
    vec2 wave = vec2((a - time * 0.25) * 2.2, x * 3.4);
    vec2 slope = vec2(0.0);
    if (detail > 0.0) {
      float h = noise(wave) + 0.4 * noise(wave * 2.7 + 5.0);
      slope = vec2(noise(wave + vec2(0.1, 0.0)) + 0.4 * noise((wave + vec2(0.1, 0.0)) * 2.7 + 5.0), noise(wave + vec2(0.0, 0.1)) + 0.4 * noise((wave + vec2(0.0, 0.1)) * 2.7 + 5.0)) - h;
      slope *= 0.55 * detail * smoothstep(60.0, 8.0, distance(at, eye));
    }
    vec3 n = normalize(vec3(-(flow.x * slope.x + side.x * slope.y), 1.0, -(flow.y * slope.x + side.y * slope.y)));
    vec3 up = reflect(look, n);
    // Above a creek stand its banks and the crowns, with the sky in the gaps between them.
    vec2 over = at.xz + up.xz / max(up.y, 0.15) * 5.0;
    float crowns = noise(over * 0.55) * 0.65 + some(over * 2.1, detail) * 0.35;
    vec3 leaves = mix(vec3(0.035, 0.06, 0.015), vec3(0.2, 0.29, 0.08), smoothstep(0.25, 0.75, some(over * 3.3, detail))) * (0.6 + 0.6 * sunlit);
    vec3 sky = mix(haze * 0.9, zenith, clamp(up.y * 1.6, 0.0, 1.0));
    vec3 above = mix(leaves, sky, smoothstep(0.43, 0.6, crowns) * smoothstep(0.1, 0.45, up.y));
    // Water takes more of what stands over it than a mirror law alone gives, or from above it reads as a hole. The shallows
    // stay clear to the bed.
    float mirror = min(0.04 + 0.96 * pow(1.0 - max(dot(-look, n), 0.0), 4.0) + 0.22 * smoothstep(0.1, 0.6, -e), 0.7);
    vec3 c = mix(body, above, mirror);
    c += vec3(1.0, 0.95, 0.8) * pow(max(dot(up, sun), 0.0), 300.0) * sunlit * 0.8;
    // A broken thread of light where the surface climbs the mud, and stones that stand out of the shallows.
    c += sky * 0.25 * smoothstep(-0.05, -0.01, e) * smoothstep(0.55, 0.8, some(q * 7.0, detail));
    vec4 standing = strewnAt(q * vec2(3.0, 3.6) + 11.0, 0.3 * smoothstep(-0.4, -0.05, e));
    vec3 top = mix(vec3(0.2, 0.19, 0.16), vec3(0.46, 0.41, 0.32), fract(standing.w * 5.7)) * (0.8 + 0.4 * some(q * 14.0, detail)) * (1.0 + 0.9 * standing.z);
    c = mix(c, top * lightOn(at, vec3(0.0, 1.0, 0.0), sunlit), standing.x * fine);
    return vec4(c, 1.0);
  }
  float up = smoothstep(0.0, SLOPE, e);
  // Mud pales as it dries, up from a wet glossy foot whose height wanders.
  float dried = up + 0.2 * (noise(q * 1.6) - 0.5);
  vec3 soil = mix(mix(vec3(0.14, 0.1, 0.055), vec3(0.3, 0.22, 0.12), smoothstep(0.08, 0.3, dried)), vec3(0.48, 0.39, 0.25), smoothstep(0.3, 0.75, dried));
  soil *= 0.65 + 0.45 * noise(q * 4.0) + 0.25 * fine * some(q * 23.0, detail);
  // Roots that the current laid bare run down the slope, lit along one side.
  if (detail > 0.0) {
    float wind = a * 3.1 + 1.4 * noise(vec2(a * 0.8, e * 2.4));
    float root = smoothstep(0.09, 0.03, abs(noise(vec2(wind, e * 0.7 + 4.0)) - 0.5)) * smoothstep(0.08, 0.25, up) * smoothstep(0.95, 0.7, up);
    float lit = smoothstep(0.09, 0.03, abs(noise(vec2(wind - 0.09, e * 0.7 + 4.0)) - 0.5));
    soil = mix(soil, mix(vec3(0.11, 0.08, 0.05), vec3(0.34, 0.25, 0.15), lit), root * detail);
  }
  vec4 stone = strewnAt(q * vec2(3.0, 3.6) + 11.0, 0.3 * smoothstep(0.75, 0.15, up) + 0.08);
  vec3 rock = mix(vec3(0.19, 0.18, 0.15), vec3(0.42, 0.37, 0.29), fract(stone.w * 5.7)) * (0.8 + 0.4 * some(q * 14.0, detail));
  rock = mix(rock * 0.45, rock, smoothstep(0.02, 0.2, up)) * (1.0 + 0.9 * stone.z);
  soil = mix(soil, rock, stone.x);
  vec4 leaf = strewnAt(q * 9.0, 0.3 * smoothstep(0.3, 0.8, up));
  soil = mix(soil, mix(vec3(0.33, 0.17, 0.05), vec3(0.45, 0.34, 0.1), fract(leaf.w * 11.0)) * (0.8 + 0.8 * abs(leaf.z)), leaf.x * fine);
  // Grass hangs over the lip in tufts, its blades down the slope.
  float tuft = noise(vec2(a * 1.4, sign(x) * 5.0));
  float blade = detail > 0.0 ? mix(0.5, noise(vec2(a * 34.0 + e * 11.0 * (noise(vec2(a * 3.0, 2.0)) - 0.5), e * 7.0)), detail) : 0.5;
  float grown = smoothstep(-0.04, 0.04, up + 1.6 * (tuft - 0.5) + 0.5 * (blade - 0.5) + 0.5 * (some(q * 11.0, detail) - 0.5) - 0.6);
  vec3 green = mix(vec3(0.07, 0.11, 0.025), vec3(0.27, 0.36, 0.09), 0.6 * blade + 0.4 * some(q * 17.0, detail)) * (0.8 + 0.4 * some(q * 6.0, detail));
  soil = mix(soil, green, grown);
  // The slope faces the water, so one bank takes the sun and the other stands in its own shade.
  float steep = SUNK / SLOPE * 3.5 * up * (1.0 - up) + 0.1;
  vec3 n = normalize(vec3(-sign(x) * side.x * steep, 1.0, -sign(x) * side.y * steep));
  vec3 c = soil * lightOn(at, n, sunlit) * (0.85 + 0.15 * smoothstep(0.0, 0.35, up));
  c += haze * 0.18 * smoothstep(0.14, 0.0, up) * smoothstep(0.4, 0.8, some(q * 11.0, detail));
  return vec4(c, lipSeen(e, at.xz, detail));
}
void main() {
  vec3 dir = normalize(drawn - eye);
  // Each stretch reads the pixel where the ray meets the water, not where its flat strip happens to be drawn.
  chain();
  float t = distance(spot, eye);
  if (dir.y < -0.002) for (int i = 0; i < 3; i++) t = clamp((levelAt(eye.xz + dir.xz * t) - eye.y) / dir.y, 0.3, t * 4.0);
  vec3 p = eye + dir * t;
  Near at = nearest(p.xz);
  vec2 flow = at.flow, side = vec2(-flow.y, flow.x), axis = at.axis;
  float off = at.off, along = at.along, across = dot(p.xz - axis, side);
  // The width runs from the middle of one stretch to the middle of the next, so neighbors agree where they overlap.
  float past = along - (s[2] + s[3]) * 0.5;
  float reach = mix(sized.x, past < 0.0 ? halves.x : halves.y, clamp(abs(past) / max(s[3] - s[2], 1.0), 0.0, 1.0));
  // Across a sandy beach the bank is now a low scarp, now a wet slope, in long stretches along each side.
  vec3 bank = surveyed > 0.0 ? bankAt(p.xz / span) : vec3(99.0, 99.0, 0.0);
  float sandy = surveyed * smoothstep(0.4, 0.7, bank.z) * smoothstep(4.0, 8.0, 2.0 * reach);
  float north = float(across >= 0.0);
  // The banks wander slowly, as a current leaves them, with a little grit on the edge. A scarp keeps a clean one.
  float shift = min(reach * 0.3, 1.2) * (noise(p.xz * 0.05) - 0.5) * 2.0 + 0.14 * (grit(p.xz * 0.6) - 0.5) * (1.0 - sandy);
  float deep = reach - off + shift, pixel = fwidth(deep);
  // Near the sea, how far down the last stretch this is, with a wandering edge: the river spreads and fades over its last meters.
  float seaward = dot(p.xz - mouth.xy, mouth.zw), atMouth = surveyed * (1.0 - smoothstep(55.0, 80.0, distance(p.xz, mouth.xy)));
  if (atMouth > 0.0) seaward += 9.0 * (noise(p.xz * 0.09) - 0.5) + 4.0 * (grit(p.xz * 0.35 + 7.0) - 0.5);
  float spread = atMouth * smoothstep(-32.0, 0.0, seaward);
  deep += 3.5 * spread;
  // Over its last meters into wide water the banks open, and water and banks thin out over the other's.
  float past_ = dot(p.xz - meets.xy, meets.zw), joining = distance(p.xz, meets.xy) < 2.0 * ONWARD ? smoothstep(thins.x, thins.y, past_ + 1.5 * (noise(p.xz * 0.9) - 0.5)) : 0.0;
  // It waves a little over some meters.
  if (sandy > 0.0) deep += sandy * 0.45 * (noise(vec2(along / 6.0, north * 5.0)) - 0.5);
  if (deep < -1.8 - 4.0 * spread - 2.4 * sandy) discard;
  // Only narrow streams, away from sand and mouth, and only near enough to tell; the light modes keep the plain strip, and so
  // do canals, drains and ditches, which are dug and lined more often than not.
  float close = lavish * float(sandy + atMouth < 0.001) * (1.0 - smoothstep(2.6, 3.6, reach)) * (1.0 - smoothstep(120.0, 220.0, t)) * float(moment.z <= 0.0) * float(sized.z < 0.5);
  if (step > 1.5) {
    // The water stands in depth only where it is drawn: past its edge a rock lower than the water's level would be hidden behind
    // water nobody sees.
    vec4 ground = seen(vec3(p.x, deep > 0.0 ? min(heightAt(p.xz), p.y) : heightAt(p.xz), p.z));
    // A creek lies below that ground: its depth goes down with it, along the ray, so what stands in it is seen to the water.
    if (close > 0.0 && deep > 0.0 && dir.y < -0.05) ground = seen(eye + dir * ((min(heightAt(p.xz), p.y) - (SUNK - 0.2) - eye.y) / dir.y));
    gl_FragDepth = clamp(ground.z / ground.w * 0.5 + 0.5, 0.0, 1.0);
    color = vec4(0.0);
    return;
  }
  // The ground is drawn in triangles 28 m wide, which bridge a narrow bed. The water is pulled halfway to the eye to stand above them,
  // and ground that truly rises between it and the eye hides it all the same.
  // How far past the round end of a river this is. Only at a true end: round a bend too the nearest point can lie at a slant.
  float ends = max(max(tip(pts[0], pts[1], axis), tip(pts[1], pts[2], axis)), max(tip(pts[2], pts[3], axis), max(tip(pts[3], pts[4], axis), tip(pts[4], pts[5], axis))));
  float beyond = ends * abs(dot(p.xz - axis, flow));
  // Toward a true end on land the channel narrows, and past what is left of it grass and earth break through.
  float left = 1e3;
  if (stops.x > 0.5) left = along - (stops.x > 1.5 ? s[2] : s[1]);
  if (stops.y > 0.5) left = min(left, (stops.y > 3.5 ? s[4] : s[3]) - along);
  left -= beyond;
  float thread = left < 7.0 ? mix(0.15, 1.0, smoothstep(-0.5, 6.0, left + 1.6 * (noise(p.xz * 0.7) - 0.5))) : 1.0;
  deep -= reach * (1.0 - thread);
  float near = t * (close > 0.0 ? claimed(deep, beyond) : 0.5);
  vec4 q = seen(eye + dir * max(near, 0.2));
  gl_FragDepth = clamp(q.z / q.w * 0.5 + 0.5 - (step > 0.5 ? 2e-7 : 0.0), 0.0, 1.0);
  if (step < 0.5) {
    for (int i = 1; i <= 6; i++) {
      vec3 s = eye + dir * mix(near, t, float(i) / 7.0);
      if (s.y < heightAt(s.xz) - 0.25) discard;
    }
    color = vec4(0.0);
    return;
  }
  float low2 = 0.26 + 0.16 * (1.0 - north);
  float scarp = sandy > 0.0 ? sandy * smoothstep(low2, low2 + 0.22, noise(vec2(along / 42.0, 3.3 + north * 7.7))) : 0.0;
  // The current ate a step a hand high into the bank. Its face shows on the far side; on the near side its top hides the water's edge.
  vec2 outward = (p.xz - axis) / max(off, 1e-3);
  vec2 toEye = normalize(eye.xz - p.xz + 1e-4);
  float facing = dot(-outward, toEye), lean = max(-dir.y, 0.03) / sqrt(max(1.0 - dir.y * dir.y, 1e-4));
  // Across a beach the step is the edge of the berm, which at low water stands twice as high over the bed.
  float tall = mix(CUT * (1.0 + strand(bank, p.y)), sandy > 0.0 ? mix(0.03, 0.2, scarp * (0.25 + 1.0 * noise(vec2(along / 7.0, north * 3.0 + 1.0)) + 0.5 * (grit(vec2(along / 1.1, 5.0)) - 0.5))) : 0.0, sandy) * (1.0 - atMouth * smoothstep(-24.0, -6.0, seaward));
  // The sand thins to nothing where the scarp turns away from the eye, and from above it may slump some meters.
  float face = min(tall * mix(abs(facing), smoothstep(0.0, 0.5, facing), sandy) / lean, mix(1.5, 2.4, sandy));
  // Its top breaks every meter or two, while the foot stays with the water, so it is not drawn like a rail.
  if (scarp > 0.0) face *= 1.0 + scarp * (1.5 * grit(vec2(along / 2.3, north * 5.0 + 2.0)) - 0.75);
  float edge = float(facing < 0.0) * face * (1.0 - sandy), seen = float(facing > 0.0) * face;
  float depthm = mix(0.35, 1.2, smoothstep(2.0, 12.0, reach)) * (1.0 - exp(-max(deep - edge, 0.0) / max(0.25 * reach, 0.4)));
  // Where one bank is wooded and the other open, the current runs deep and dark under the trees and shoals onto the sand.
  vec3 woodsAt = vec3(0.0, 0.0, -1.0);
  // Only rivers broad enough to have a deep side and a shallow one.
  float lopsided = smoothstep(0.15, 0.85, abs(at.woods)) * smoothstep(8.0, 10.0, 2.0 * reach), to = sign(at.woods);
  if (lopsided > 0.0) {
    // The edge of the shade follows the crowns, not the course of the river.
    float into = across * to + 5.0 * (noise(p.xz * 0.2) - 0.5) + 2.0 * (grit(p.xz * 0.75 + 4.0) - 0.5);
    woodsAt = vec3(side * to * lopsided, mix(30.0, max(reach - into, 0.0), lopsided));
    float sunk = smoothstep(-0.6, 0.8, into / reach);
    depthm = mix(depthm, mix(0.04 + 0.5 * smoothstep(0.0, reach, deep - edge), 1.9, sunk), lopsided * smoothstep(0.0, 0.6, deep - edge));
  }
  // Toward the sea the channel loses its depth.
  depthm *= 1.0 - 0.9 * atMouth * smoothstep(-45.0, -5.0, seaward);
  // The bars, shaped by how deep the water over them is: a long tongue that comes out of it and a patch just under it.
  vec2 bars = vec2(0.0);
  if (surveyed > 0.0 && distance(p.xz, mouth.xy) < 150.0) for (int i = 0; i < 2; i++) {
    vec2 from = p.xz - shoals[i].xy;
    float u = dot(from, flow), v = dot(from, side) - 0.22 * u;
    bars[i] = surveyed * (1.0 - smoothstep(0.2, 1.35, length(vec2(u, v) / max(shoals[i].zw, vec2(0.1)))));
  }
  depthm *= (1.0 - smoothstep(0.0, 0.65, bars[0])) * (1.0 - 0.92 * bars[1]);
  still = atMouth;
  // Narrow streams run faster than broad rivers.
  vec3 c = close < 1.0 ? brook(p, flow, vec2(along, across), mix(0.9, 0.35, smoothstep(2.0, 12.0, reach)), depthm, woodsAt) : vec3(0.0);
  // Behind a sandy bank the water thins out into the wet sand.
  float soft = pixel + 2.5 * spread + 0.8 * sandy * float(facing < 0.0);
  float water = smoothstep(edge - soft, edge + soft, deep) * mix(smoothstep(-11.0, 0.0, bank.x), 1.0, atMouth);
  // Out of the water the bar is sand like that of the banks, damp at its edges and a little drier along its back.
  // The flat is lit as level ground is, so sand laid over the river takes the same light and meets it without a seam.
  bool level = close < 1.0 || left < 6.0;
  float sunlit = level ? sunAt(p, vec3(0.0, 1.0, 0.0)) : 0.0;
  vec3 lit = level ? lightOn(p, vec3(0.0, 1.0, 0.0), sunlit) : vec3(0.0);
  c *= mix(vec3(0.74, 0.80, 0.86), vec3(1.0), sunlit);
  if (bars[0] > 0.0) c = mix(c, mix(SAND_SOAKED, SAND_DAMP, smoothstep(0.6, 1.0, bars[0])) * lit * (0.95 + 0.1 * grit(p.xz * 3.0)), smoothstep(0.08, 0.75, bars[0]) * water);
  // The face of the step: wet sand standing up, lit or not by the sun.
  vec3 wall = close < 1.0 ? SAND_SOAKED * (0.85 + 0.3 * grit(p.xz * vec2(3.0, 0.7))) * lightOn(p, normalize(vec3(-outward.x, 0.25, -outward.y)), sunlit) : vec3(0.0);
  float cut = smoothstep(-seen - pixel, -seen + pixel, deep) * (1.0 - water) * float(seen > 0.01);
  if (sandy > 0.0) {
    // A scarp is a low wall of wet sand, dark in the shade of its own lip, crumbled in streaks. It sinks into the slope at both ends.
    float rise = clamp(-deep / max(seen, 0.05), 0.0, 1.0);
    vec3 broken = SAND_SOAKED * mix(0.4, 0.4 + 0.4 * grit(vec2(along * 2.5, rise * 2.0)), smoothstep(0.05, 0.3, rise));
    broken = mix(broken, mix(SAND_DAMP, SAND_DRY, 0.5) * lit, smoothstep(0.82, 0.92, rise));
    wall = mix(wall, broken, sandy);
    // It stands only past the water's edge, however thin the water is there.
    cut *= mix(1.0, smoothstep(0.02, 0.12, scarp) * (1.0 - smoothstep(edge - pixel, edge + pixel, deep)), sandy);
  }
  // Before any paving, a stream's bank is earth that grass comes down from the lip.
  if (moment.x <= ${PAST}.0 && sandy < 1.0 && close < 1.0) {
    float grown = smoothstep(0.4, 0.6, noise(p.xz * 1.7) + 0.3 * (grit(p.xz * 7.0) - 0.5));
    vec3 earthen = mix(vec3(0.36, 0.27, 0.17), vec3(0.31, 0.38, 0.17), grown) * (0.8 + 0.4 * grit(p.xz * 9.0));
    wall = mix(earthen * lit, wall, sandy);
  }
  // Beyond the step the sand is damp for a stride or two.
  float damp = mix(0.22, mix(0.26, 0.08, scarp), sandy) * smoothstep(mix(-1.8, -1.3, sandy), -0.2, deep) * (1.0 - cut) * (1.0 - water);
  float fade = smoothstep(-1.0, 3.0, bank.x) * exp(-distance(p, eye) / 6000.0);
  cut *= fade * (1.0 - atMouth * smoothstep(-24.0, -6.0, seaward));
  damp *= fade * (1.0 - spread);
  // With the sea higher than today, what it covers is no longer a river.
  float a = water + cut + damp;
  if (moment.z > 0.0) a *= smoothstep(0.2, 0.7, p.y - moment.z);
  float kept = 1.0 - atMouth * smoothstep(-24.0, 6.0, seaward);
  a *= kept;
  if (a < 0.003) { if (close <= 0.0) discard; }
  vec3 rgb = close < 1.0 ? (hazed(shaded(c, p, 0.2), p) * water + hazed(shaded(wall, p, 0.2), p) * cut) / max(water + cut + damp, 1e-4) : vec3(0.0);
  if (close > 0.0) {
    // Its banks are read along the curve's own heading, or they step where one chord hands over to the next.
    vec2 course = heading(at.course, flow);
    // Past the end of a river the distance to it runs in circles, and rings with it: there the bank is read by the ground.
    bool over = beyond > 0.0;
    vec2 aside = p.xz - axis;
    vec4 near_ = creek(p, dir, course, over ? dot(aside, vec2(-course.y, course.x)) : across < 0.0 ? -off : off, over ? along + dot(aside, course) : along, max(reach + shift - 0.3, 0.35) * thread + 1.8 * joining);
    rgb = mix(rgb, hazed(shaded(near_.rgb, p, 0.2), p), close);
    a = mix(a, near_.a * fade, close);
  }
  // Past a true end water and bank give way to the ground, along a ragged line.
  float ended = 1.0 - smoothstep(0.35, 1.1, beyond * (1.0 + 0.6 * (noise(p.xz * 2.1) - 0.5)));
  a *= ended * (1.0 - joining);
  if (left < 6.0) {
    // What is left of the water sinks into damp earth before the grass takes over.
    vec3 damp_ = hazed(shaded(vec3(0.2, 0.15, 0.08) * (0.7 + 0.6 * noise(p.xz * 4.3)) * lit, p, 0.2), p);
    rgb = mix(rgb, damp_, 0.85 * smoothstep(3.5, 0.5, left + 2.0 * (noise(p.xz * 1.9) - 0.5)));
    a *= ebb(left, 2.2 * (noise(p.xz * 0.9) - 0.5) + noise(p.xz * 3.1) - 0.5, noise(p.xz * 6.0));
  }
  if (a < 0.003) discard;
  color = vec4(rgb, a);
}`;

// The bridges too long for bridges.js: a bare deck and its curbs, set on the card from the two ends.
export const BRIDGE_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec2 wide;
out vec3 spot;
out vec3 part;
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span, along = (b - a) / max(distance(a, b), 0.01);
  a -= along * 5.0;
  b += along * 5.0;
  float deck = max(max(heightAt(a), heightAt(b)), max(heightAt(a - along * 12.0), heightAt(b + along * 12.0)) - 0.4) + 0.45;
  vec2 p = mix(a, b, corner.x) + vec2(-along.y, along.x) * corner.z * wide.x * 655.35;
  part = vec3(corner.xy, corner.z * wide.x * 655.35);
  spot = vec3(p.x, deck + corner.y, p.y);
  gl_Position = seen(spot);
  // A deck waits for its road (the year in bridges.bin).
  if (distance(spot, eye) > 4000.0 || moment.x < wide.y * 65535.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const BRIDGE_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 part;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (dot(n, eye - spot) < 0.0) n = -n;
  bool road = n.y > 0.7 && part.y < 0.1;
  vec3 c = road ? vec3(0.43, 0.42, 0.41) : vec3(0.72, 0.70, 0.66);
  c *= 0.9 + 0.2 * noise(spot.xz * 2.0 + spot.y);
  color = vec4(hazed(shaded(c * daylight(spot, n), spot, 0.26), spot), 1.0);
}`;

// Where a tree of the grid, or one of the list that shades the beach, stands and how it grows. ring: the distances this mesh is for.
const ROOTED = `
// What the headland of Tabatinga makes of a tree of the planting grid: -1 none, 1 a shrub, 0 as elsewhere. Its cut face is
// bare of trees but for shrubs hanging from its top and coming down where it is overgrown, and along its rock the forest ends
// some meters from the sea, in shrubs. The river does not count, and the trees listed one by one stand where they were put.
float headlandTree(float listed, float cut, vec3 bank, float away, float green) {
  if (listed > 0.5) return 0.0;
  float shoreward = away < 750.0 ? bank.x : 99.0;
  if (shoreward < 6.0) return -1.0;
  if (cut > 4.0 && (green < 0.5 || bank.x < 7.0)) return -1.0;
  if (cut > 0.3 || shoreward < 11.0) return 1.0;
  return 0.0;
}
uniform vec4 grove;
uniform vec3 part;
uniform vec2 ring;
uniform float pine, listed, under;
// The stretches of road around the viewer, from lanesNear() in trees.js: no young plant of the forest floor stands on one.
uniform vec4 lanes[${LANES}];
uniform float laneHalf[${LANES}];
bool onLane(vec2 p) {
  for (int i = 0; i < ${LANES}; i++) {
    if (laneHalf[i] < 0.0) return false;
    vec2 a = lanes[i].xy, d = lanes[i].zw - a;
    if (distance(p, a + d * clamp(dot(p - a, d) / max(dot(d, d), 1.0), 0.0, 1.0)) < laneHalf[i]) return true;
  }
  return false;
}
// The same numbers as hash() in palms.js, which marks the cells where a tree would stand in a river, a street or a house.
float grain(vec2 cell, uint c) {
  uvec2 q = uvec2(ivec2(cell));
  uint h = ((q.x ^ 0x9e3779b9u) * 0x85ebca6bu) ^ ((q.y + 0x7f4a7c15u) * 0xc2b2ae35u) ^ ((c + 1u) * 0x27d4eb2fu);
  h = (h ^ (h >> 15)) * 0x2c1b3c6du;
  h = (h ^ (h >> 12)) * 0x297a2d39u;
  return float((h ^ (h >> 15)) >> 8) / 16777216.0;
}
struct Tree { vec2 p, cell, luck; float h, grow, shrub; vec3 c; };
bool rooted(vec4 place, out Tree t) {
  float side = grove.w;
  t.cell = floor(grove.xy / grove.z) + part.xy + vec2(mod(float(gl_InstanceID), part.z), floor(float(gl_InstanceID) / part.z)) - side * 0.5;
  // Those picked one by one carry their place; a planted cell picked for its own mesh carries its cell, and a last number of ${PICKED}.
  bool set_ = listed > 0.5 && place.w < ${(PICKED - 0.5).toFixed(1)};
  if (listed > 0.5) t.cell = set_ ? floor(place.xy) : place.xy;
  t.luck = vec2(grain(t.cell, 1u), grain(t.cell, 2u));
  t.p = set_ ? place.xy : (t.cell + 0.15 + 0.7 * t.luck) * grove.z;
  vec2 uv = t.p / span;
  t.h = heightAt(t.p);
  float far = distance(vec3(t.p.x, t.h, t.p.y), eye);
  // The roads date from the same year as the lots that line them.
  if (under > 0.5 && surveyed > 0.0 && moment.x > 1950.0 && onLane(t.p)) return false;
  float cut = surveyed > 0.0 ? textureLod(ground, uv, 0.0).r - t.h : 0.0;
  float edge_ = surveyed > 0.0 && offMouth(t.p) > 0.5 ? headlandTree(set_ ? 1.0 : 0.0, cut, bankAt(uv), distance(t.p, HEADLAND), overgrown(t.p)) : 0.0;
  if (edge_ < 0.0) return false;
  t.shrub = edge_;
  if (t.h < moment.z + 0.3 || (pine < 0.5 && (far < ring.x || far >= ring.y))) return false;
  if (set_) { t.grow = cityAt(uv); t.c = vec3(0.26, 0.36, 0.14); return t.grow > 0.5 && (surveyed <= 0.0 || ashore(t.p) > 1.0); }
  // The understory grid is finer than the cells of the planting grid.
  ivec2 lot = under > 0.5 ? ivec2(floor(t.p / 8.0)) : ivec2(t.cell);
  float held = pine > 0.5 ? 0.0 : texelFetch(taken, clamp(lot, ivec2(0), textureSize(taken, 0) - 1), 0).r;
  if (surveyed > 0.0 && (held > 0.75 || (held > 0.25 && moment.x > 1950.0))) return false;
  if (surveyed > 0.0 && (ashore(t.p) < 2.0 || bankAt(uv).z > 0.5)) return false;
  if (surveyed > 0.0 && strand(bankAt(uv), t.h) > 0.5 && bankAt(uv).x < 15.0) return false;
  t.c = groundAt(uv, vec2(0.0), vec2(0.0));
  t.c = mix(t.c, jungle(t.p), max(cover.x, moment.w * smoothstep(60.0, 8.0, t.h)));
  t.grow = wooded(t.c) * step(0.6 - 120.0 * moment.w, t.h) * step(0.02, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
  if (surveyed > 0.0 && abs(held * 255.0 - ${WOODS}.0) < 0.5) t.grow = max(t.grow, 0.8 + 0.2 * t.luck.y);
  t.grow *= 1.0 - smoothstep(0.75, 1.0, distance(t.p, grove.xy) / (side * 0.5 * grove.z)) * step(400.0, side * grove.z);
  t.grow *= (1.0 - cover.x * clearing(t.p)) * (1.0 - step(0.05, cover.y + cover.z + cover.w)) * step(under > 0.5 ? 1.5 : 7.0, distance(t.p, eye.xz));
  // Young plants shrink away towards the edge of their ring rather than pop.
  if (under > 0.5) t.grow *= smoothstep(ring.y, ring.y * 0.7, far);
  if (pine > 0.5) t.grow *= step(0.5, moment.w);
  t.grow = mix(t.grow, max(t.grow, 0.8), t.shrub * step(0.001, t.grow));
  return t.grow >= 0.25;
}`;

// Which of the mesh's detail a pixel keeps at this distance: in over band.x to band.y, out over band.z to band.w. Two meshes
// sharing a band split its pixels between them, so one turns into the other with nothing to see.
const DITHER = `
uniform vec4 band;
bool dithered(float far) {
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return n >= smoothstep(band.x, band.y, far) || n < smoothstep(band.z, band.w, far);
}`;

export const TREE_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
${ROOTED}
out vec3 spot;
out vec3 tint;
out vec3 facing;
out float up;
flat out float remote;
// Leaves read the sun at their corners: a card is small, and overdrawn many times.
out float shining;
void main() {
  Tree t;
  if (!rooted(vec4(0.0), t)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float size = (3.6 + 3.2 * t.luck.y + pine * 1.6) * t.grow;
  float tall = (9.0 + 7.0 * t.luck.x + pine * 16.0) * t.grow;
  if (surveyed > 0.0 && pine < 0.5) tall *= wildHeight(bankAt(t.p / span), t.h);
  tall *= 1.0 - 0.65 * t.shrub;
  remote = distance(vec3(t.p.x, t.h, t.p.y), eye);
  up = corner.y;
  float lump = mix(0.78 + 0.5 * hash(t.cell + corner.xz * 7.0 + corner.y), 1.0, pine);
  facing = pine > 0.5 ? normal : normalize(vec3(corner.x, (corner.y - 0.45) * 0.9, corner.z));
  spot = vec3(t.p.x + corner.x * size * lump, t.h - 0.5 + corner.y * tall, t.p.y + corner.z * size * lump);
  // Crowns lean with each gust and spring back, and turned leaves look lighter, so gusts are seen crossing the slope.
  float blow = gust(t.p);
  float give = corner.y * corner.y * (1.0 - 0.6 * pine);
  spot.xz += WIND * give * (1.5 * blow * blow + 0.22 * sin(time * 1.9 + t.luck.x * 40.0) * (0.3 + blow));
  tint = mix(t.c, vec3(0.20, 0.34, 0.15), 0.45) * (0.8 + 0.5 * t.luck.y) * (0.84 + 0.32 * smoothstep(0.25, 0.8, blow)) * mix(vec3(1.0), vec3(0.62, 0.78, 0.86), pine);
  shining = thrown > 0.0 ? 1.0 : sunAt(spot, vec3(0.0, 1.0, 0.0));
  gl_Position = seen(spot);
}`;

export const TREE_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 tint;
in vec3 facing;
in float up;
flat in float remote;
uniform float pine;
${DITHER}
out vec4 color;
in float shining;
void main() {
  if (thrown <= 0.0 && dithered(remote)) discard;
  if (thrown > 0.0) { color = vec4(0.0); return; }
  bool bark = pine > 0.5 && up < 0.79;
  // Ragged edges, so a crown reads as leaves.
  if (!bark && abs(dot(normalize(facing), normalize(eye - spot))) < 0.6 * noise(spot.xz * 1.7 + spot.y * 2.0)) discard;
  vec3 bump = vec3(noise(spot.xy * 1.9), noise(spot.yz * 1.9 + 7.0), noise(spot.xz * 1.9 + 3.0)) - 0.5;
  vec3 n = normalize(normalize(facing) + bump * 1.5);
  float leaf = noise(spot.xz * 2.3 + spot.y * 1.7) * 0.6 + noise(spot.zy * 5.0 + spot.x) * 0.4;
  vec3 c = tint * (0.45 + 0.6 * up) * lightOn(spot, n, dot(n, sun) > 0.0 ? shining : 0.0) * (0.7 + 0.6 * leaf);
  if (bark) c = vec3(0.34, 0.28, 0.21) * lightOn(spot, n, dot(n, sun) > 0.0 ? shining : 0.0);
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

// A leaf card coming up to the eye shrinks about its middle, where its twig is, until it is gone: kept goes from 1 to 0.
// Needs the sprigs sampler declared before it.
// Bark, of trees and of street plants: q is meters around and up the stem, fine fades the furrows before they shimmer.
const BARK = `
// Two layers of the flat noise, far apart, blended: what is read round a stem and up it then has no slant.
float noise3(vec3 p) {
  float low = floor(p.z), t = p.z - low;
  vec2 step_ = vec2(17.3, 41.7);
  return mix(noise(p.xy + step_ * low), noise(p.xy + step_ * (low + 1.0)), t * t * (3.0 - 2.0 * t));
}
// soft is half a pixel in cells, and relief comes back as the slope of the furrows' depth over q, which taken from pixel to
// pixel would jump at every crack.
vec3 barkColor(vec2 q, float fine, float soft, out float furrow, out float flake, out vec2 relief) {
  // Tight scales a few centimeters across and taller than wide, as on a sea almond: one around each point strewn over the
  // trunk, cracked where two meet. The slight warp keeps their sides from running straight.
  vec2 p = q * vec2(58.0, 25.0) + (noise(q * vec2(47.0, 31.0)) - 0.5) * 0.8;
  vec2 home = floor(p);
  vec2 own = home, beside = home, toOwn = vec2(1.0), toBeside = vec2(1.0);
  float near_ = 8.0, next = 8.0;
  for (int i = 0; i < 9; i++) {
    vec2 cell = home + vec2(float(i - i / 3 * 3), float(i / 3)) - 1.0;
    // Kept off the sides of its cell, or the second nearest could lie beyond the nine looked at.
    vec2 to = cell + 0.15 + 0.7 * vec2(hash(cell), hash(cell + 19.7)) - p;
    float d = length(to);
    if (d < near_) {
      next = near_, beside = own, toBeside = toOwn;
      near_ = d, own = cell, toOwn = to;
    } else if (d < next) next = d, beside = cell, toBeside = to;
  }
  // Some cracks have closed, so that scales run into one another and no net shows.
  float closed = smoothstep(0.48, 0.82, noise(q * vec2(28.0, 13.0) + 3.0));
  float apart = next - near_;
  furrow = mix(smoothstep(-soft, 0.4 + soft, apart), 1.0, closed);
  float t = clamp((apart + soft) / (0.4 + 2.0 * soft), 0.0, 1.0);
  vec2 away = toOwn / max(near_, 0.001) - toBeside / max(next, 0.001);
  relief = away * vec2(58.0, 25.0) * (6.0 * t * (1.0 - t) / (0.4 + 2.0 * soft)) * (1.0 - closed);
  flake = noise(q * vec2(60.0, 34.0));
  float patch_ = noise(q * vec2(7.0, 2.6) + 11.0);
  vec3 c = mix(vec3(0.29, 0.26, 0.22), vec3(0.47, 0.44, 0.39), mix(0.6, smoothstep(0.05, 0.75, furrow) * 0.55 + 0.45 * flake, fine));
  // Each scale has its own tone.
  // Two scales meet halfway between their tones, and where the crack has closed the tones have too, or flat shapes with
  // sharp sides would show.
  float tone = mix(hash(beside + 5.3), hash(own + 5.3), 0.5 + 0.5 * smoothstep(0.0, 0.35 + soft, apart));
  c *= mix(1.0, (1.0 + 0.36 * (tone - 0.5) * (1.0 - closed)) * (0.9 + 0.2 * noise(q * vec2(110.0, 70.0))), fine);
  // Lichen lies pale in patches and moss dark green near the ground.
  c = mix(c, vec3(0.52, 0.53, 0.45), 0.35 * smoothstep(0.62, 0.85, patch_));
  return mix(c, vec3(0.16, 0.20, 0.09), 0.5 * smoothstep(0.55, 0.3, patch_) * (1.0 - smoothstep(0.2, 1.4, q.y)));
}`;
const CARD_AT_EYE = `
float eyeRoom(float away) { return smoothstep(0.6, 1.8, away); }
vec4 shrunkCard(vec2 uv, float layer, float kept) {
  vec2 held = 0.5 + (uv - 0.5) / max(kept, 0.001);
  vec4 drawn = textureGrad(sprigs, vec3(held, layer), dFdx(uv), dFdy(uv));
  if (held != clamp(held, 0.0, 1.0)) drawn.a = 0.0;
  return drawn;
}`;

export const LEAFY_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 card;
layout(location = 3) in vec4 place;
uniform float species;
uniform vec2 nominal;
${ROOTED}
out vec3 spot;
out vec3 ray;
out vec3 tint;
out vec3 facing;
out vec3 leaf;
out vec3 bark;
flat out float remote;
// Leaves read the sun at their corners: a card is small, and overdrawn many times.
out float shining;
void main() {
  Tree t;
  if (!rooted(place, t)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // The species is one of SPECIES in trees.js, which shapes the mesh; here it only takes its size and color.
  bool almond = species > 2.5 && species < 5.5, cecropia = species > 6.5 && species < 7.5, shrub = species > 7.5;
  // How tall and wide follows the place, whatever mesh stands there: the code of a listed tree, the cell of a planted one.
  bool coded = listed > 0.5 && place.w >= -9.5 && place.w < ${(SHRUB - 0.5).toFixed(1)};
  bool pale = place.w > ${(PICKED - 0.5).toFixed(1)} && hash(t.cell + 13.0) < 0.06 && moment.w < 0.5;
  float size = (pale ? 2.8 + 1.0 * t.luck.y : coded ? 3.6 + 2.2 * t.luck.y : 3.6 + 3.2 * t.luck.y) * t.grow;
  float tall = (pale ? 12.0 + 6.0 * t.luck.x : coded ? 6.0 + 3.0 * t.luck.x : 9.0 + 7.0 * t.luck.x) * t.grow;
  if (under > 0.5) {
    // Under a closed forest stand the young of its trees and the shrubs, most knee to head high, a few already poles of five or six meters.
    float young = t.luck.x * t.luck.x;
    tall = (0.7 + 5.5 * young) * t.grow;
    size = (0.6 + 0.8 * t.luck.y + 0.5 * young) * t.grow;
  }
  if (surveyed > 0.0 && (listed < 0.5 || place.w > ${(PICKED - 0.5).toFixed(1)})) tall *= wildHeight(bankAt(t.p / span), t.h);
  tall *= 1.0 - 0.65 * t.shrub;
  float lift = 0.0;
  if (shrub) {
    // The third number is the height of the shrub, plus eight times the decimetres it is planted above the ground.
    float high = mod(place.z, 8.0);
    lift = floor(place.z / 8.0) * 0.1;
    tall = high * (0.8 + 0.4 * t.luck.x);
    size = high * (0.36 + 0.16 * t.luck.y);
  }
  // On a forest edge the trees lean out over the open side with wide crowns, held high on trunks that reach for the light,
  // as over the Tabatinga.
  float edge = listed * step(place.w, ${(LEANING + 0.5).toFixed(1)});
  float heading = radians(${LEANING.toFixed(1)} - place.w);
  vec2 out_ = vec2(cos(heading), sin(heading));
  size *= 1.0 + 0.2 * edge;
  tall *= 1.0 + 0.15 * edge;
  // Taller than the others, on a long bare trunk.
  if (coded && place.w >= ${(OPEN_ALMOND - 0.5).toFixed(1)}) tall *= 1.55;
  // Shrubs share their cell of the grid, so their turn comes from the place itself.
  float turn = (shrub ? fract(dot(place.xy, vec2(0.618034, 0.754878))) : t.luck.x) * 6.2832;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float isCard = step(0.5, card.x);
  float away = distance(vec3(t.p.x, t.h, t.p.y), eye);
  float open = length(normal);
  vec3 at = corner;
  facing = normal / open;
  facing.xz = spin * facing.xz;
  at.xz = spin * at.xz;
  spot = vec3(t.p.x, t.h + lift - (shrub ? 0.02 : 0.05), t.p.y) + at * vec3(size, tall, size);
  // The trunk bends out and the crown follows it, more the higher it goes; some trees lean far, most stand nearly straight.
  float bend = 0.10 + 0.38 * t.luck.y * t.luck.y;
  spot.xz += edge * out_ * (bend * max(at.y, 0.0) * tall + 0.25 * size * max(dot(at.xz, out_), 0.0));
  float blow = gust(t.p), give = at.y * at.y * (shrub ? 0.05 : 1.0);
  spot.xz += WIND * give * (1.3 * blow * blow + 0.22 * sin(time * 1.9 + t.luck.x * 40.0) * (0.3 + blow));
  spot += isCard * (shrub ? 0.015 : 0.07) * (0.25 + blow) * sin(time * vec3(3.3, 4.1, 3.7) + card.x * 31.0 + card.y * 1.3 + card.z);
  tint = species < 0.5 ? vec3(0.23, 0.37, 0.13) : species < 1.5 ? vec3(0.28, 0.41, 0.15) : species < 2.5 ? vec3(0.17, 0.30, 0.14)
    : almond ? vec3(0.17, 0.28, 0.095) : species < 6.5 ? vec3(0.22, 0.33, 0.14) : cecropia ? vec3(0.37, 0.43, 0.27) : vec3(0.19, 0.32, 0.11);
  if (species < 2.5) tint = mix(t.c, tint, 0.7);
  if (shrub) tint *= 0.75 + 0.6 * fract(dot(place.xy, vec2(1.7, 2.3)));
  tint *= (0.82 + 0.36 * fract(t.luck.x * 7.3 + t.luck.y * 3.1)) * (0.9 + 0.22 * smoothstep(0.25, 0.8, blow)) * (1.0 - 0.2 * under);
  // Flowers are pink but for one tree in four of the forest's, which bloom yellow.
  float yellow = species > 5.5 && species < 6.5 && place.w > ${(PICKED - 0.5).toFixed(1)} && fract(t.luck.y * 19.0) < 0.25 ? 1.0 : 0.0;
  leaf = vec3(card.yz, isCard > 0.5 ? card.x : 0.0);
  // Depth inside the crown, and whether the flowers of this tree turn yellow.
  bark = isCard > 0.5 ? vec3(open, yellow, 0.0) : card.y < 0.0 ? vec3(-card.y - 1.0, card.z, card.y) : vec3(card.x * 15.708 * card.y, card.z, card.y);
  // Nothing green hangs where people walk: the low leaves and thin limbs of a tree are drawn up under its crown.
  float above = spot.y - t.h;
  float pliant = isCard > 0.5 ? 1.0 : step(1.0, above) * (1.0 - smoothstep(0.07, 0.14, card.y)) * step(0.0, card.y);
  if (!shrub && under < 0.5 && tall > 4.5 && above < 3.6) spot.y = mix(spot.y, t.h + 2.7 + 0.25 * above, pliant);
  // Those listed one by one never give way to the plain trees of far off.
  remote = place.w > ${(PICKED - 0.5).toFixed(1)} || under > 0.5 ? away : min(away, 100.0);
  // From the eye, in numbers small enough that the difference between two pixels is not lost, as it is city-wide.
  ray = spot - eye;
  shining = thrown > 0.0 || isCard < 0.5 ? 1.0 : sunAt(spot, vec3(0.0, 1.0, 0.0));
  gl_Position = seen(spot);
  // The bed of earth casts nothing: the map looking down would read it as a thing standing on the ground.
  if (isCard < 0.5 && card.y < 0.0 && (!coded || thrown > 0.0)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const LEAFY_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 ray;
in vec3 tint;
in vec3 facing;
in vec3 leaf;
in vec3 bark;
flat in float remote;
uniform float species;
uniform vec2 layers;
uniform mediump sampler2DArray sprigs;
${BARK}
${CARD_AT_EYE}
${DITHER}
out vec4 color;
in float shining;
void main() {
  if (thrown <= 0.0 && dithered(remote)) discard;
  float solid = 1.0, layer = layers.x;
  vec3 look = normalize(eye - spot), own = normalize(cross(dFdx(ray), dFdy(ray)));
  vec4 drawn = vec4(1.0);
  bool card = leaf.z > 0.5;
  // Both are taken for every pixel, as the derivatives of a texture must be.
  vec2 g = leaf.xy * 0.5 + 0.5, pixel = fwidth(g) * float(textureSize(sprigs, 0).x);
  if (leaf.z > 1.5) layer = layers.y;
  // Flat cards give themselves away when seen from the side. Far off they thin out; close by, where a thinned leaf is a
  // stipple, they shrink. A leaf coming up to the eye shrinks too, about the middle of its card, where its twig is.
  float facet = card && thrown <= 0.0 ? smoothstep(0.08, 0.34, abs(dot(own, look))) : 1.0;
  float afar = smoothstep(6.0, 12.0, distance(eye, spot));
  float kept = card && thrown <= 0.0 ? eyeRoom(distance(eye, spot)) * mix(facet, 1.0, afar) : 1.0;
  drawn = shrunkCard(g, layer, kept);
  if (card) {
    // Smaller copies of a drawing average its leaves with the gaps, and crowns would thin out with distance.
    solid = clamp(drawn.a * (1.0 + 0.3 * max(0.0, log2(max(pixel.x, pixel.y)))), 0.0, 1.0);
    solid *= mix(1.0, facet, afar);
    // Onto a sun map the leaves go as drawn, not thickened as they are for the eye.
    if (thrown > 0.0 ? drawn.a < 0.5 || sunFleck(spot) : solid < 0.18) discard;
    drawn.rgb /= max(drawn.a, 0.01);
  }
  if (thrown > 0.0) { color = vec4(0.0); return; }
  vec3 n = normalize(facing);
  vec3 c;
  if (!card && bark.z < 0.0) {
    float grain = noise(spot.xz * 23.0), clod = noise(spot.xz * 7.0 + 5.0);
    if (bark.z > -2.5) {
      // Toward the edge the earth breaks into crumbs over the paving.
      float crumb = noise(spot.xz * 9.0 + 17.0) * 0.55 + noise(spot.xz * 31.0) * 0.45;
      solid = 1.0 - smoothstep(-0.06, 0.06, smoothstep(0.35, 1.0, bark.x) - crumb - 0.04);
      if (solid < 0.2) discard;
      c = mix(vec3(0.27, 0.23, 0.18), vec3(0.46, 0.40, 0.31), clod) * (0.75 + 0.5 * grain);
      // Damper against the trunk, pebbles here and there.
      c *= mix(0.68, 1.0, smoothstep(0.1, 0.5, bark.x));
      c = mix(c, vec3(0.60, 0.57, 0.50), step(0.83, noise(spot.xz * 19.0 + 3.0)));
    } else if (bark.z > -3.5) {
      c = vec3(0.70, 0.67, 0.61) * (0.9 + 0.18 * grain) * (normalize(facing).y < 0.5 ? 0.75 : 1.0);
      c = mix(c, vec3(0.36, 0.31, 0.23), smoothstep(0.5, 0.75, clod) * 0.5);
    } else {
      c = mix(mix(vec3(0.60, 0.48, 0.17), vec3(0.47, 0.19, 0.08), step(0.3, bark.y)), vec3(0.40, 0.31, 0.19), step(0.55, bark.y)) * (0.8 + 0.4 * grain);
    }
    c *= daylight(spot, bark.z > -3.5 && bark.z <= -2.5 ? normalize(facing) : vec3(0.0, 1.0, 0.0));
  } else if (!card) {
    // Furrows run up the trunk, broken here and there, deeper on the thick wood; far off they average out.
    vec2 at_ = vec2(bark.x, bark.y);
    float fine = 1.0 - smoothstep(0.015, 0.09, fwidth(at_.x) + fwidth(at_.y));
    float furrow, flake;
    vec2 relief;
    vec2 along = dFdx(at_), down = dFdy(at_);
    float soft = 0.5 * length((abs(along) + abs(down)) * vec2(58.0, 25.0));
    vec3 wood = barkColor(at_, fine, soft, furrow, flake, relief);
    float deep = fine * smoothstep(0.02, 0.12, bark.z);
    float height = flake * 0.002 * deep;
    relief *= 0.0022 * deep;
    // From the eye, not from the map's corner: tens of kilometers out a float steps by millimeters, as much as a pixel
    // covers, and the bumps came out as black and white grains.
    vec3 dx = dFdx(ray), dy = dFdy(ray);
    vec3 r1 = cross(dy, own), r2 = cross(own, dx);
    float det = dot(dx, r1);
    vec3 round_ = normalize(n * sign(dot(n, look) + 0.3));
    vec3 lit = normalize(abs(det) * round_ - sign(det) * ((dFdx(height) + dot(relief, along)) * r1 + (dFdy(height) + dot(relief, down)) * r2));
    c = wood;
    if (species > 6.5 && species < 7.5) c = vec3(0.64, 0.63, 0.58) * (0.8 + 0.25 * flake) * (1.0 - 0.35 * smoothstep(0.8, 1.0, fract(at_.y * 2.6)) * fine);
    // The sky and the ground light the undersides too.
    // The maps and the turn from the sun are both read with the smooth normal: taken with the bumps, a crack's wall put
    // single pixels in shadow on the lit side and in sun on the other.
    float sunlit = dot(round_, sun) > 0.0 ? sunAt(spot, round_) : 0.0;
    c *= lightOn(spot, lit, sunlit);
  } else {
    own *= sign(dot(own, look) + 0.0001);
    float shade = bark.x;
    vec3 lit = normalize(n * 1.6 + own * 0.35);
    float sunlit = shining;
    float vary = fract(leaf.z * 17.0);
    vec3 green = tint * (0.9 + 0.22 * vary) * drawn.g * 1.35;
    // Some sprays are of young leaves, lighter and yellower.
    green *= mix(vec3(1.0), vec3(1.16, 1.1, 0.82), step(0.9, vary));
    // Leaves drawn yellow or red are old almond leaves about to fall; drawn pink or white, flowers. Only one spray in four
    // carries an old one, or every card would repeat it and the crown would read as speckled.
    float aged = layer > 3.5 ? 1.0 : step(0.75, fract(leaf.z * 31.0));
    if (layer < 3.5) green = mix(green, vec3(0.50, 0.40, 0.05), aged * clamp((drawn.g - drawn.b) * 2.5 - 0.4, 0.0, 1.0));
    float warm = clamp((drawn.r - drawn.g) * 2.5, 0.0, 1.0);
    // The other sprays have a green leaf in that place.
    green = mix(green, tint * 1.1, warm * (1.0 - aged));
    warm *= aged;
    green = mix(green, layer > 3.5 ? mix(drawn.rgb * 0.82, drawn.rgb.rrg * vec3(0.95, 0.85, 0.3), bark.y) : vec3(0.55, 0.20, 0.07), warm);
    c = green * (0.3 + 0.7 * shade) * lightOn(spot, lit, sunlit);
    // Seen from the side the sun does not reach, a leaf glows with what comes through it, brightest toward the sun.
    float behind = step(dot(own, sun), 0.0);
    c += sunlit * green * vec3(1.15, 1.25, 0.4) * shade * (behind * (0.35 + 0.9 * pow(max(dot(-look, sun), 0.0), 2.0)));
    // The top of a sea almond leaf is glossy.
    c += vec3(0.9, 0.95, 1.0) * shade * (1.0 - behind) * (0.16 * sunlit * pow(max(dot(reflect(-sun, own), look), 0.0), 16.0) + 0.035 * pow(1.0 - abs(dot(own, look)), 3.0));
    // A crown seen from above shows the leaves the sky lights, and reads as mid green, not as a dark blot.
    c *= 1.0 + 0.3 * smoothstep(0.1, 0.8, look.y);
  }
  color = vec4(hazed(shaded(c, spot, 0.26), spot), solid);
}`;
export const ROCK_VERTEX = `${CORNERS}${SWELL}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 body;
uniform float detail, close;
out vec3 spot;
out vec3 facing;
out float luck;
flat out float wait;
// A ball with a few flat breaks and some lumps.
vec3 broken(vec3 d) {
  vec3 q = d * (0.93 + 0.09 * sin(dot(d, vec3(2.3, 1.1, 3.1)) + luck * 40.0) + 0.05 * sin(dot(d, vec3(-5.1, 4.3, 2.7)) + luck * 90.0));
  for (int i = 0; i < 5; i++) {
    vec3 r = fract(luck * vec3(13.7, 57.1, 91.3) + float(i) * vec3(0.37, 0.61, 0.83)) * 2.0 - 1.0;
    r.y = r.y * 0.6 + 0.25;
    vec3 n = normalize(r + 0.001);
    float over = dot(q, n) - (0.60 + 0.28 * fract(luck * 31.0 + float(i) * 0.71));
    q -= n * max(over, 0.0) * 0.88;
  }
  return q * body.xyz;
}
void main() {
  luck = body.w;
  if (abs(detail - step(distance(place.xyz, eye), close)) > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // Rocks on the cut ground are set to its height, so where the ground is not cut they would be buried or hang in the sea.
  if (surveyed < 0.5 && texelFetch(stony, ivec2(floor(place.xz / span * cells - 0.5)), 0).b > 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 q = broken(corner);
  vec3 u = normalize(cross(corner, abs(corner.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), v = cross(corner, u);
  vec3 n = normalize(cross(broken(normalize(corner + u * 0.12)) - q, broken(normalize(corner + v * 0.12)) - q));
  if (dot(n, corner) < 0.0) n = -n;
  mat2 turn = mat2(cos(place.w), sin(place.w), -sin(place.w), cos(place.w));
  q.xz = turn * q.xz;
  n.xz = turn * n.xz;
  facing = n;
  spot = place.xyz + q;
  wait = arrivalAt(place.xz / span);
  gl_Position = seen(spot);
}`;

export const ROCK_FRAGMENT = `${COMMON}${SWELL}
in vec3 spot;
in vec3 facing;
in float luck;
flat in float wait;
out vec4 color;
void main() {
  float grain = length(fwidth(spot)), fine = 1.0 - smoothstep(0.05, 0.4, grain);
  vec3 n = normalize(facing);
  if (fine > 0.0) {
    vec3 p = spot * 2.6;
    n = normalize(n + fine * 0.55 * (vec3(noise(p.xy), noise(p.yz + 7.0), noise(p.xz + 3.0)) - 0.5) + fine * 0.35 * (vec3(noise(p.yx * 3.7), noise(p.zy * 3.7), noise(p.zx * 3.7)) - 0.5));
  }
  vec3 c = gneiss(spot) * (0.86 + 0.28 * luck);
  // Cracks, then the dark belt that the tide keeps wet, with algae in it.
  float crack = abs(noise(spot.xz * 0.55 + spot.y * 0.4 + luck * 50.0) - 0.5);
  c *= 1.0 - 0.22 * smoothstep(0.03, 0.0, crack) * fine;
  float wet = smoothstep(1.5, 0.5, spot.y - moment.z + 0.9 * (noise(spot.xz * 0.7) - 0.5));
  vec3 algae = mix(vec3(0.15, 0.14, 0.11), vec3(0.25, 0.28, 0.11), smoothstep(0.5, 0.75, noise(spot.xz * 1.1 + 4.0)));
  c = mix(c, algae, wet * 0.82);
  c *= daylight(spot, n);
  vec3 look = normalize(spot - eye);
  if (swell > 0.0 && grain < 1.5 && spot.y - moment.z < 2.8) {
    // Each crest climbs the rock in a second and drains off it until the next one.
    float since = fract(crestsBy(wait, spot.xz, 1.0)), high = groupAt(spot.xz), up = spot.y - moment.z;
    float climb = 1.9 * high * smoothstep(0.0, 0.10, since) * exp(-2.6 * since) + 0.25 * (noise(spot.xz * 1.7) - 0.5);
    float under = smoothstep(climb + 0.12, climb - 0.12, up) * swell;
    float left = smoothstep(1.9 * high, 0.6 * high, up + 0.5 * noise(spot.xz * 1.3)) * exp(-1.4 * since) * smoothstep(0.0, 0.1, since) * swell;
    float threads = smoothstep(0.60, 0.80, noise(vec2((spot.x + spot.z) * 3.1, spot.y * 0.9 + since * 3.0)));
    c = mix(c, c * 0.72, left);
    float churn = smoothstep(0.25, 0.75, noise(vec2((spot.x - spot.z) * 2.1, spot.y * 2.4 - since * 9.0)) * 0.6 + noise(spot.xz * 5.0 + spot.y * 4.0) * 0.4);
    float lip = smoothstep(0.55, 0.0, abs(up - climb));
    c = mix(c, mix(vec3(0.42, 0.56, 0.54), vec3(0.97), max(churn, lip * 0.8)), under * (0.45 + 0.5 * max(churn, lip)));
    c = mix(c, vec3(0.92, 0.95, 0.95), left * threads * 0.7);
    wet = max(wet, left);
  }
  c += wet * 0.25 * pow(max(dot(reflect(look, n), sun), 0.0), 24.0);
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

export const PALM_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 blade;
layout(location = 2) in vec3 normal;
layout(location = 3) in vec4 palm;
uniform float detail, close;
out vec3 spot;
out vec3 facing;
out vec4 leaf;
out float luck;
out float royal;
flat out float slim;
flat out float remote;
// Leaves read the sun at their corners: a card is small, and overdrawn many times.
out float shining;
void main() {
  vec2 p = palm.xy;
  luck = palm.z;
  // Royal palms, planted in rows along avenues, come with their lean past 50: a smooth gray column, straight, with a green
  // crownshaft under a crown that keeps no dead fronds and bears no coconuts.
  // Past 150 it is the slim palm of the gardens, and the rest of the number is its height: a thin gray ringed trunk, a green
  // shaft and a few short arched fronds.
  slim = palm.w > 150.0 ? palm.w - 200.0 : 0.0;
  royal = step(50.0, palm.w) * (1.0 - step(150.0, palm.w));
  float upright = step(150.0, palm.w);
  float h = heightAt(p), part = blade.z;
  remote = distance(vec3(p.x, h, p.y), eye);
  vec4 lucky = fract(luck * vec4(7.13, 31.7, 97.3, 211.9));
  bool gone = part > 1.5 && part < 2.5 && (lucky.w > 0.25 || royal + upright > 0.5) || part > 2.5 && (lucky.z < 0.35 || royal + upright > 0.5) || part == 1.0 && blade.w > 0.72 + 0.4 * lucky.y - 0.2 * royal;
  // Every other frond of the younger ones leaves a slim crown of about a dozen, spread all around.
  if (upright > 0.5 && part == 1.0) gone = mod(floor(blade.w * 25.0 + 0.5), 2.0) > 0.5 || blade.w > 0.85;
  if (gone || h < moment.z + 0.6 || surveyed > 0.0 && ashore(p) < 1.5 || cityAt(p / span) < 0.5 || (thrown > 0.0 ? abs(detail - step(remote, close)) > 0.5 : detail > 0.5 ? remote > close + ${HANDOVER.toFixed(1)} : remote < close - ${HANDOVER.toFixed(1)}) || wooded(groundAt(p / span, vec2(0.0), vec2(0.0))) > 0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float tall = mix(4.5 + 8.5 * lucky.x, 10.0 + 4.0 * lucky.x, royal), big = mix(0.82 + 0.3 * lucky.y, 1.05 + 0.15 * lucky.y, royal), turn = luck * 6.2832;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  if (upright > 0.5) { tall = slim; big = 0.46 + 0.08 * lucky.y; }
  // Trunks set out leaning, mostly to the open side over the sea, then straighten up.
  float lean = palm.w + (lucky.z - 0.5) * 2.4, reach = tall * mix(0.04 + 0.30 * lucky.w * lucky.w, 0.01, max(royal, upright));
  float y = part < 0.5 ? corner.y : 1.0;
  float blow = gust(p);
  vec2 sway = WIND * y * y * tall * 0.012 * (3.0 * blow * blow + sin(time * 1.1 + luck * 40.0));
  vec2 axis = p + vec2(cos(lean), sin(lean)) * reach * (1.0 - (1.0 - y) * (1.0 - y)) + sway;
  leaf = blade;
  if (part < 0.5) {
    float up = y * tall;
    float r = mix(0.125 + 0.035 * (1.0 - y) + 0.15 * exp(-up * 2.2), 0.19 + 0.05 * sin(3.1416 * min(y * 1.4, 1.0)) + 0.12 * exp(-up * 1.5) - 0.03 * step(tall - 1.9, up), royal) * (0.9 + 0.25 * lucky.y);
    if (upright > 0.5) r = y > 0.79 ? mix(0.11, 0.06, (y - 0.8) * 5.0) : 0.07 + 0.05 * exp(-up * 3.0);
    spot = vec3(axis.x + corner.x * r, h - 0.3 + up, axis.y + corner.z * r);
    facing = normal;
    leaf.x = up;
  } else {
    vec3 c = corner * big;
    c.xz = spin * c.xz;
    facing = vec3(spin * normal.xz, normal.y).xzy;
    float loose = part < 2.5 ? blade.x * blade.x : 0.0, phase = luck * 60.0 + blade.w * 37.0;
    c.xz += WIND * loose * (1.5 * blow * blow + 0.10 * sin(time * 1.7 + phase));
    c.y += loose * (0.12 + 0.30 * blow) * sin(time * 2.3 + phase) + 0.07 * abs(blade.y) * blow * sin(time * 6.1 + phase + blade.x * 14.0);
    // The leaflets of a slim palm hang from the stalk, more the farther out on the frond.
    if (upright > 0.5 && part < 2.5) c.y -= (0.45 * abs(blade.y) + 0.25 * loose) * blade.x * big;
    spot = vec3(axis.x, h - 0.35 + tall, axis.y) + c;
  }
  shining = thrown > 0.0 || part < 0.5 || part > 2.5 ? 1.0 : sunAt(spot, vec3(0.0, 1.0, 0.0));
  gl_Position = seen(spot);
}`;

export const PALM_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 facing;
in vec4 leaf;
in float luck;
in float royal;
flat in float slim;
flat in float remote;
${DITHER}
out vec4 color;
in float shining;
void main() {
  if (thrown <= 0.0 && dithered(remote)) discard;
  float part = leaf.z, t = leaf.x, s = abs(leaf.y), solid = 1.0, one = 0.5;
  if (part > 0.5 && part < 2.5) {
    // Half the 80 to 100 pairs of a real frond, each twice as wide, or they would only shimmer.
    // Too small to tell apart, they become a thinner blade.
    float x = t * 46.0, fine = fwidth(x);
    one = hash(vec2(floor(x) + 100.0 * step(0.0, leaf.y), floor(leaf.w * 40.0) + floor(luck * 900.0)));
    float fill = mix(0.74, 0.10, s * s) * step(s, 0.62 + 0.38 * one) * step(0.05, one);
    float teeth = clamp((fill - abs(fract(x) - 0.5 - 0.5 * s * (fract(one * 7.0) - 0.5)) * 2.0) / max(2.0 * fine, 0.001) + 0.5, 0.0, 1.0);
    solid = mix(teeth, mix(0.75, 0.08, s * s), smoothstep(0.35, 0.9, fine));
    solid = max(solid, 1.0 - smoothstep(0.03, 0.05 + fwidth(s), s));
    if (solid < (thrown > 0.0 ? 0.3 : 0.12)) discard;
  }
  if (thrown > 0.0) { color = vec4(0.0); return; }
  vec3 look = normalize(eye - spot), n = normalize(facing);
  vec3 c;
  if (part < 0.5) {
    // Every fallen frond leaves a ring.
    float ring = abs(fract(t * 7.0 + 0.18 * sin(atan(n.z, n.x) + t * 3.0)) - 0.5) * 2.0, fine = fwidth(t * 7.0);
    float stain = noise(vec2(atan(n.z, n.x) * 2.0, t * 1.3) + luck * 30.0);
    c = mix(vec3(0.62, 0.57, 0.50), vec3(0.45, 0.41, 0.36), stain);
    c *= 1.0 - 0.24 * smoothstep(0.6, 1.0, ring) * (1.0 - smoothstep(0.3, 1.0, fine));
    if (royal > 0.5) {
      // A royal palm's trunk is pale gray and nearly smooth; the top two meters are the green sheaths of the crownshaft.
      float top = 10.0 + 4.0 * fract(luck * 7.13);
      c = mix(vec3(0.70, 0.69, 0.66), vec3(0.56, 0.55, 0.52), stain) * (1.0 - 0.08 * smoothstep(0.7, 1.0, ring) * (1.0 - smoothstep(0.3, 1.0, fine)));
      c = mix(c, mix(vec3(0.30, 0.43, 0.16), vec3(0.40, 0.52, 0.22), stain), step(top - 1.9, t));
    }
    if (slim > 0.0) {
      // Thin leaf scars on smooth gray, none alike in spacing or strength and worn away near the ground, with pale lichen,
      // under a shaft of green sheaths.
      float scars = t * 6.5 + 0.9 * noise(vec2(t * 2.3, luck * 40.0)), blur = fwidth(scars);
      float band = abs(fract(scars) - 0.5) * 2.0;
      float worn = (0.3 + 0.7 * hash(vec2(floor(scars + 0.5), floor(luck * 900.0)))) * smoothstep(0.2, 2.4, t);
      c = mix(vec3(0.55, 0.54, 0.49), vec3(0.45, 0.43, 0.39), stain) * (1.0 - 0.26 * worn * smoothstep(0.72, 0.95, band) * (1.0 - smoothstep(0.3, 1.0, blur)));
      c = mix(c, vec3(0.62, 0.64, 0.54), 0.65 * smoothstep(0.58, 0.78, noise(vec2(atan(n.z, n.x) * 2.5, t * 4.0) + luck * 30.0)));
      c = mix(c, mix(vec3(0.27, 0.41, 0.13), vec3(0.45, 0.55, 0.21), stain), smoothstep(0.79, 0.81, t / slim));
    }
    c *= daylight(spot, n);
  } else if (part < 2.5) {
    float side = dot(n, look) < 0.0 ? -1.0 : 1.0, lit = dot(n, sun) * side;
    vec3 green = mix(vec3(0.15, 0.27, 0.08), vec3(0.30, 0.39, 0.13), 0.45 * s + 0.35 * one + 0.3 * fract(luck * 53.0));
    // The oldest fronds turn yellow from the tip, then brown.
    green = mix(green, vec3(0.50, 0.44, 0.17), smoothstep(0.75, 1.0, leaf.w) * smoothstep(0.2, 1.0, t) * 0.7);
    if (part > 1.5) green = mix(vec3(0.42, 0.31, 0.19), vec3(0.54, 0.43, 0.28), one);
    if (slim > 0.0) green *= vec3(1.12, 1.18, 0.95);
    green = mix(vec3(0.46, 0.45, 0.22), green, smoothstep(0.02, 0.06, s));
    float inner = 0.6 + 0.4 * smoothstep(0.0, 0.5, t);
    float sunlit = shining;
    c = green * inner * lightOn(spot, n * side, sunlit);
    // Seen against the sun, a blade lets the light through.
    c += green * vec3(1.0, 0.95, 0.35) * 0.55 * max(-lit, 0.0) * inner * sunlit;
    c += 0.16 * pow(max(dot(reflect(-sun, n * side), look), 0.0), 18.0) * step(part, 1.5) * step(0.0, lit) * sunlit;
  } else {
    c = mix(vec3(0.42, 0.52, 0.18), vec3(0.76, 0.60, 0.20), step(0.6, fract(luck * 17.0))) * daylight(spot, n);
  }
  color = vec4(hazed(shaded(c, spot, 0.26), spot), solid);
}`;

export const BEAST_VERTEX = `${CORNERS}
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
  gl_Position = here < 0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : seen(spot);
}`;

export const BEAST_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 facing;
in vec3 skin;
out vec4 color;
void main() {
  float hide = 0.88 + 0.24 * noise(spot.xz * 3.0 + spot.y * 4.0);
  color = vec4(hazed(skin * hide * daylight(spot, normalize(facing)), spot), 1.0);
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

// What stands on the beach or floats off it. kind follows KINDS in beach.js.
// How a boat rides: the crest that will break on the beach lifts it, tips its bow and rolls it, and a small hull also rocks at its own pace.
const AFLOAT = `
vec2 hullOf(float kind, float luck) { return (kind < 6.5 ? vec2(3.2, 1.1) : kind < 7.5 ? vec2(7.5, 2.1) : kind < 8.5 ? vec2(4.4, 1.35) : kind < 9.5 ? vec2(4.6, 1.4) : kind < 10.5 ? vec2(4.7, 1.4) : vec2(2.6, 1.0)) * (0.85 + 0.35 * fract(luck * 31.7)); }
vec2 runAt(vec2 uv) {
  ivec2 i = ivec2(uv * cells);
  return normalize(vec2(arrivalOf(i + ivec2(1, 0)) - arrivalOf(i - ivec2(1, 0)), arrivalOf(i + ivec2(0, 1)) - arrivalOf(i - ivec2(0, 1))) + 1e-5);
}
// Lift in meters, then pitch and roll in radians.
vec3 rideOf(vec2 p, float turn, float kind, float luck, out float since) {
  vec2 uv = p / span, run = runAt(uv);
  float crest = crestsBy(arrivalAt(uv), p, 4.0), a = crest * 6.2831853, high = groupAt(p) * swell, small = kind > 6.5 && kind < 7.5 ? 0.45 : kind > 9.5 && kind < 10.5 ? 0.7 : 1.0;
  since = fract(crest);
  float ahead = dot(run, vec2(cos(turn), sin(turn))), beam = dot(run, vec2(-sin(turn), cos(turn)));
  float rock = sin(time * (small > 0.9 ? 2.1 : 1.2) + luck * 70.0), rest = 0.5 + 0.5 * sin(time * 0.17 + luck * 40.0);
  high *= mix(0.35, 1.0, shelterAt(uv));
  return vec3(seaLift(p) + 0.05 * sin(time * 1.7 + luck * 90.0) * high,
    small * (0.085 * ahead * high * sin(a) + 0.022 * sin(time * 1.6 + luck * 30.0)),
    small * (0.130 * beam * high * sin(a + 0.5) + 0.075 * rock * rest * (0.5 + 0.5 * high)));
}
`;

export const THING_VERTEX = `${CORNERS}${SWELL}${AFLOAT}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 paint;
layout(location = 3) in vec4 thing;
uniform float kind, from, within;
out vec3 spot;
out vec3 facing;
out vec3 dye;
// Cloths seen on the beaches of Caraguatatuba, faded by the sun: red, yellow, blue, white, teal, green and orange, plain or in
// stripes with white.
vec3 umbrellaCloth(float k) {
  int i = int(k);
  if (i == 0 || i == 1 || i == 13) return vec3(0.64, 0.14, 0.12);
  if (i == 2 || i == 3 || i == 14) return vec3(0.86, 0.66, 0.18);
  if (i == 4 || i == 5 || i == 15) return vec3(0.13, 0.26, 0.50);
  if (i == 7 || i == 10) return vec3(0.12, 0.47, 0.50);
  if (i == 8) return vec3(0.15, 0.38, 0.24);
  if (i == 9) return vec3(0.86, 0.42, 0.14);
  if (i == 11) return vec3(0.09, 0.13, 0.27);
  return vec3(0.87, 0.86, 0.82);
}
bool striped(float k) { int i = int(k); return i == 0 || i == 3 || i == 5 || i == 7 || i == 8 || i == 9 || i == 11 || i == 13 || i == 15; }
vec3 shirt(float n) {
  return n < 0.16 ? vec3(0.86, 0.86, 0.83) : n < 0.30 ? vec3(0.10, 0.12, 0.16) : n < 0.42 ? vec3(0.72, 0.15, 0.13) : n < 0.56 ? vec3(0.14, 0.31, 0.56) : n < 0.68 ? vec3(0.88, 0.68, 0.18) : n < 0.80 ? vec3(0.17, 0.48, 0.42) : n < 0.90 ? vec3(0.85, 0.45, 0.52) : vec3(0.45, 0.46, 0.47);
}
void main() {
  vec2 p = thing.xy;
  float part = floor(paint.a), limb = fract(paint.a), luck = thing.z;
  vec4 lucky = fract(luck * vec4(7.13, 31.7, 97.3, 211.9));
  vec3 c = corner, n = normal;
  float h = surfaceAt(p), turn = thing.w;
  bool person = kind > 1.5 && kind < 5.5;
  float lifted = 0.0;
  // The file gives each umbrella, and the table set under it, one of sixteen cloths: a kiosk keeps one for all of its own.
  float cloth = floor(luck * 16.0);
  vec3 one = umbrellaCloth(cloth), two = striped(cloth) ? vec3(0.87, 0.86, 0.82) : one;
  // Resin sets come white, or in the plain color of the kiosk's umbrellas.
  if (kind > 0.5 && kind < 1.5) one = striped(cloth) || cloth == 6.0 || cloth == 12.0 ? vec3(0.90, 0.90, 0.87) : one * 0.95;
  if (kind < 0.5) {
    float reach = length(corner.xz);
    if (lucky.w < 0.12 && reach > 0.04 && corner.y > 1.5) {
      c.y = 2.24 - (2.24 - corner.y) * 0.2 - reach * 0.85;
      c.xz = corner.xz / reach * (0.05 + 0.03 * reach);
    }
    // Poles are stuck in the sand by hand, never quite upright.
    float lean = 0.03 + 0.07 * lucky.x, way = lucky.y * 6.2832;
    c.xz += (c.y * lean + 0.015 * gust(p) * sin(time * 5.0 + luck * 50.0) * step(1.6, c.y)) * vec2(cos(way), sin(way));
  }
  if (person) {
    one = shirt(lucky.x);
    two = shirt(lucky.y);
    float swing = limb > 0.0 ? sign(0.5 - limb) : 0.0;
    if (kind > 3.5 && kind < 4.5) {
      // Strollers go back and forth along the water.
      float way = fract(time * 0.028 + luck), side = way < 0.5 ? 1.0 : -1.0;
      p += vec2(cos(turn), sin(turn)) * (abs(way - 0.5) * 2.0 - 0.5) * -34.0;
      turn += side > 0.0 ? 0.0 : 3.14159;
      h = surfaceAt(p);
      float hip = part > 1.5 && c.y < 0.92 && abs(c.z) < 0.16 ? 0.9 : 1.36;
      c.x += swing * sin(time * 6.2 + luck * 60.0) * 0.42 * max(hip - c.y, 0.0);
    }
    float size = lucky.z < 0.18 ? 0.62 + 0.9 * lucky.z : 0.93 + 0.13 * lucky.w;
    if (kind < 2.5 || kind > 3.5) c *= size;
    // Bathers stand on the bottom, and where it is deep they float with the water at their chest.
    if (kind > 4.5) {
      float trust, deep = moment.z - shoreGround(p / span, heightAt(p), bankAt(p / span), trust), chest = 1.15 * size;
      h += (deep > chest ? seaLift(p) + 0.04 * sin(time * 1.1 + luck * 40.0) : 0.0) - clamp(deep, 0.0, chest);
    }
  }
  if (kind > 5.5) {
    float coat = lucky.x;
    // Colors after the boats moored in Tabatinga: white hulls, black, navy or red for the cloth and the band on the side.
    one = coat < 0.42 ? vec3(0.07, 0.075, 0.09) : coat < 0.72 ? vec3(0.07, 0.12, 0.27) : coat < 0.86 ? vec3(0.62, 0.07, 0.07) : vec3(0.80, 0.76, 0.67);
    two = coat < 0.6 ? vec3(0.83, 0.82, 0.78) : vec3(0.22, 0.23, 0.25);
    if (kind > 6.5 && kind < 7.5 && coat > 0.6) one = vec3(0.93, 0.93, 0.91);
    if (kind > 7.5 && kind < 8.5) {
      one = coat < 0.5 ? vec3(0.10, 0.30, 0.62) : coat < 0.7 ? vec3(0.09, 0.38, 0.27) : coat < 0.85 ? vec3(0.64, 0.10, 0.08) : vec3(0.12, 0.13, 0.15);
      two = lucky.w < 0.6 ? vec3(0.88, 0.27, 0.10) : lucky.w < 0.8 ? vec3(0.12, 0.34, 0.64) : vec3(0.86, 0.83, 0.75);
    }
    c *= 0.85 + 0.35 * lucky.y;
    // The mooring line hangs from the boat and ends on the sea.
    float held = kind > 11.5 ? 0.0 : 1.0 - limb / 0.9;
    float since;
    turn += 0.14 * sin(time * 0.11 + luck * 20.0);
    vec3 ride = distance(vec3(p.x, h, p.y), eye) < 900.0 ? rideOf(p, turn, kind, luck, since) : vec3(0.0);
    ride.yz *= held;
    mat2 tip = mat2(cos(ride.y), sin(ride.y), -sin(ride.y), cos(ride.y)), heel = mat2(cos(ride.z), sin(ride.z), -sin(ride.z), cos(ride.z));
    c.xy = tip * c.xy;
    n.xy = tip * n.xy;
    c.zy = heel * c.zy;
    n.zy = heel * n.zy;
    h = moment.z + ride.x;
    lifted = ride.x * held;
  }
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  c.xz = spin * c.xz;
  n.xz = spin * n.xz;
  facing = n;
  spot = vec3(p.x, h, p.y) + c;
  vec3 skin = mix(vec3(0.30, 0.18, 0.12), vec3(0.83, 0.60, 0.46), lucky.w * lucky.w * 0.5 + lucky.z * 0.5);
  vec3 hair = lucky.x < 0.75 ? vec3(0.07, 0.05, 0.04) : lucky.x < 0.9 ? vec3(0.24, 0.15, 0.08) : vec3(0.52, 0.50, 0.47);
  vec3 canvas = lucky.z < 0.3 ? vec3(0.12, 0.27, 0.52) : lucky.z < 0.55 ? vec3(0.66, 0.16, 0.13) : lucky.z < 0.75 ? vec3(0.13, 0.45, 0.44) : lucky.z < 0.9 ? vec3(0.86, 0.62, 0.16) : vec3(0.16, 0.36, 0.22);
  dye = part < 0.5 ? paint.rgb : part < 1.5 ? one : part < 2.5 ? skin : part < 3.5 ? two * 0.8 : part < 4.5 ? hair : part < 5.5 ? two : mix(vec3(0.86, 0.85, 0.80), canvas, step(0.8, paint.r));
  gl_Position = seen(spot);
  if (distance(vec3(p.x, h, p.y), eye) > within || distance(vec3(p.x, h, p.y), eye) <= from) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const THING_FRAGMENT = `${COMMON}
in vec3 spot;
in vec3 facing;
in vec3 dye;
uniform float kind;
out vec4 color;
void main() {
  if (thrown > 0.0) { color = vec4(0.0); return; }
  vec3 look = normalize(eye - spot), n = normalize(facing);
  float lit = dot(n, sun);
  vec3 c;
  if (kind < 0.5 && dot(n, look) * lit < 0.0 && spot.y - surfaceAt(spot.xz) > 1.6) {
    // Seen from under it, the cloth glows with the sun that comes through, deeper in color than its lit face.
    c = dye * (0.25 + 0.55 * dye) * (0.55 + 0.8 * abs(lit));
  } else {
    if (dot(n, look) < 0.0) { n = -n; lit = -lit; }
    float sunlit = sunAt(spot, n);
    // A hull throws light back into its own shade, which would else take the blue of the sky alone.
    c = dye * lightOn(spot, n, mix(kind > 5.5 ? 0.25 : 0.0, 1.0, sunlit));
    // Aluminum and resin take a soft gleam of the sun; cloth only a sheen.
    c += (kind < 1.5 ? 0.10 : 0.03) * pow(max(dot(reflect(-sun, n), look), 0.0), 18.0) * sunlit;
  }
  if (kind > 5.5) {
    if (dot(n, look) < 0.0) n = -n;
    c += 0.22 * pow(max(dot(reflect(-sun, n), look), 0.0), 30.0);
    // Glass and dark varnish mirror the sky, more so at a slant.
    vec3 back = reflect(-look, n);
    float slant = pow(1.0 - clamp(dot(n, look), 0.0, 1.0), 4.0), dark = 1.0 - smoothstep(0.05, 0.16, max(dye.r, max(dye.g, dye.b)));
    c = mix(c, mix(vec3(0.20, 0.42, 0.42), vec3(0.66, 0.78, 0.86), smoothstep(-0.15, 0.25, back.y)), (0.05 + 0.75 * slant) * mix(0.22, 1.0, dark) + 0.16 * dark);
    c += dark * 0.5 * pow(max(dot(back, sun), 0.0), 120.0);
    // Near the water a hull takes some of its color, and the seats in its shade get less light from the sky.
    c = mix(c * vec3(0.60, 0.74, 0.72), c, smoothstep(-0.05, 0.28, spot.y - moment.z));
  }
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

// A landmark. lies: every corner takes the height of its own spot, as paving and street furniture do.
export const LANDMARK_VERTEX = `${CORNERS}
// One program lays the depth of field stone and another paints it, so both have to put it at the very same one.
invariant gl_Position;
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 paint;
uniform vec3 place;
uniform float lies, floored;
// The street's place measured from the camera's origin. The difference is taken on the processor in double precision, so a
// street does not step as the eye walks.
uniform vec3 shift;
out vec3 spot;
out vec3 ray;
out vec3 local;
out vec3 facing;
out vec4 dye;
// Leaves read the sun at their corners: a card is small, and overdrawn many times.
out float shining;
void main() {
  mat2 spin = mat2(cos(place.z), sin(place.z), -sin(place.z), cos(place.z));
  vec2 p = place.xy + spin * corner.xz;
  facing = vec3(spin * normal.xz, normal.y).xzy;
  // What lies on the ground keeps above both the smooth ground and the triangles the terrain is drawn with, which on a slope
  // can stand higher inside a square.
  // 3 is a street laid on the terrain's triangles alone, where the smooth ground stands far over them and the camera,
  // which walks the triangles, would go under a floor kept over both.
  spot = vec3(p.x, (lies > 2.5 ? surfaceOver(p, -1e4) : lies > 1.5 ? moment.z : lies > 0.5 ? max(heightAt(p), surfaceOver(p, -1e4)) : heightAt(place.xy)) + corner.y, p.y);
  bool bank = paint.a > 5.5 && paint.a < 7.5;
  // Two meters under the ground, deeper than the nudge toward the eye below.
  if (bank) spot.y -= smoothstep(0.0, ${LEDGE_DROWNED.toFixed(1)}, moment.z) * (corner.y + 2.0);
  // The corner is added to the place as already measured from the eye, so it is never rounded at city coordinates.
  vec2 off = shift.xz + spin * corner.xz;
  vec3 from = vec3(off.x, spot.y + shift.y, off.y);
  // From the eye, as for the leaves of the trees: card normals taken from city-wide places are noise up close.
  ray = spot - eye;
  local = corner;
  dye = paint;
  shining = thrown <= 0.0 && dye.a > 21.5 ? sunAt(spot, vec3(0.0, 1.0, 0.0)) : 1.0;
  gl_Position = nearby * vec4(from, 1.0);
  if (floored > 0.5) gl_Position.z -= 0.0003 * floored * gl_Position.w;
  // Bank rock: the ground's 28 m triangles stand above heightAt by the river and would bite straight notches out of its foot,
  // so its depth is taken half a meter nearer the eye.
  if (bank) {
    vec4 nearer = nearby * vec4(from + normalize(eye - spot) * min(0.5, 0.05 * distance(eye, spot)), 1.0);
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }
}`;
// A plant of the sward: one shape, set down, turned, sized and tinted for each of its places.
export const SOWN_VERTEX = `${CORNERS}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 paint;
layout(location = 3) in vec4 sown;
layout(location = 4) in vec4 grown;
layout(location = 5) in vec3 tint;
out vec3 spot;
out vec3 ray;
out vec3 local;
out vec3 facing;
out vec4 dye;
out float shining;
void main() {
  mat2 spin = mat2(cos(sown.w), sin(sown.w), -sin(sown.w), cos(sown.w));
  local = corner * grown.xyz;
  vec2 p = sown.xy + spin * local.xz;
  // A leaf card keeps in its normal where each corner falls on the drawing: those are not to be turned.
  facing = paint.a > 21.5 ? normal : vec3(spin * normal.xz, normal.y).xzy;
  // A piece of a bridge carries its height over the sea; a plant stands on the ground.
  spot = vec3(p.x, (grown.w > 0.5 ? 0.0 : grown.w < -0.5 ? surfaceOver(sown.xy, -1e4) : max(heightAt(sown.xy), surfaceOver(sown.xy, -1e4))) + sown.z + local.y, p.y);
  ray = spot - eye;
  dye = paint;
  if (paint.a < 0.5 || paint.a > 21.5 || grown.w > 0.5) dye.rgb *= tint;
  // As for the leaves of a street: read at the corners, where a card is small and overdrawn many times.
  shining = thrown <= 0.0 && dye.a > 21.5 ? sunAt(spot, vec3(0.0, 1.0, 0.0)) : 1.0;
  gl_Position = seen(spot);
}`;
export const LANDMARK_FRAGMENT = `${COMMON}${MATERIALS}
in vec3 spot;
in vec3 ray;
in vec3 local;
in vec3 facing;
in vec4 dye;
uniform mediump sampler2DArray sprigs;
${BARK}
${CARD_AT_EYE}
${DITHER}
out vec4 color;
// Small stones laid by hand: light ones, with dark ones in waves on the squares and in bands along the street.
vec3 mosaic(vec2 q, bool street) {
  float pixel = max(fwidth(q.x), fwidth(q.y));
  float dark;
  if (street) {
    float a = abs(fract((q.x + q.y) / 9.0) - 0.5) * 9.0, b = abs(fract((q.x - q.y) / 9.0) - 0.5) * 9.0;
    dark = max(smoothstep(0.32 + pixel, 0.32, min(a, b)), step(3.1, abs(q.y)) * step(abs(q.y), 3.6));
  } else {
    float wave = fract((q.y + 1.5 * sin(q.x * 0.52)) / 5.6);
    dark = smoothstep(0.0, pixel * 0.3 + 0.01, wave) * smoothstep(0.38 + pixel * 0.3, 0.37, wave);
  }
  vec3 c = mix(vec3(0.69, 0.66, 0.59), street ? vec3(0.40, 0.32, 0.29) : vec3(0.31, 0.31, 0.32), dark);
  if (street) c = mix(c, vec3(0.50, 0.54, 0.56), step(3.6, abs(q.y)) * step(abs(q.y), 4.0));
  float near = smoothstep(0.05, 0.015, pixel);
  vec2 cell = q * 13.0 + 0.5 * vec2(noise(q * 9.0), noise(q * 9.0 + 7.0)), edge = abs(fract(cell) - 0.5);
  c *= 1.0 + near * (0.22 * (hash(floor(cell)) - 0.5) - 0.35 * smoothstep(0.40, 0.5, max(edge.x, edge.y)));
  return c * (0.93 + 0.14 * noise(q * 0.6));
}
// The seafront walk: pale and dark stones in broad waves that run along it. q is the distance along and across; the dark stones are
// black in the Centro, and grayish brown and finer where brown is 1, as at Martim de Sá.
vec3 seafront(vec2 q, float brown) {
  q *= 1.0 + 1.3 * brown;
  float pixel = max(fwidth(q.x), fwidth(q.y));
  // In the drone video of the Centro a wave runs some 14 m along the walk and swings about a meter to each side, so its crests
  // are wide and round, with a black and a white band every 3.2 m across.
  float band = fract((q.y + 1.1 * sin(q.x * 0.45)) / 3.2);
  float dark = smoothstep(0.5 - pixel, 0.5 + pixel, band) * smoothstep(1.0, 1.0 - pixel * 2.0, band);
  vec3 c = mix(mix(vec3(0.84, 0.82, 0.76), vec3(0.86, 0.80, 0.68), brown), mix(vec3(0.12, 0.12, 0.13), vec3(0.50, 0.44, 0.40), brown), dark);
  float near = smoothstep(0.05, 0.015, pixel);
  vec2 cell = q * 12.0 + 0.5 * vec2(noise(q * 9.0), noise(q * 9.0 + 7.0)), edge = abs(fract(cell) - 0.5);
  c *= 1.0 + near * (0.18 * (hash(floor(cell)) - 0.5) - 0.3 * smoothstep(0.40, 0.5, max(edge.x, edge.y)));
  return c * (0.92 + 0.14 * noise(q * 0.5));
}
// Surfaces of the streets modeled one by one, after street photos of Tabatinga: hexagonal concrete pavers, worn concrete,
// coarse sand, corrugated sheet and boards. Far off each gives way to its mean, so none shimmers.
vec3 surface(vec3 base, float kind, vec3 p, inout vec3 n) {
  vec2 q = p.xz;
  float pixel = max(fwidth(q.x), fwidth(q.y));
#ifndef PLAIN
  vec3 east = vec3(1.0, 0.0, 0.0), south = vec3(0.0, 0.0, 1.0);
#endif
  if (kind < 9.5) {
#ifndef PLAIN
    vec4 m = matter(${KINDS.pavers}, q, east, south, n);
    // The same lattice as the tile's, to work on whole blocks and on their joints.
#endif
    vec2 cell = vec2(0.30, 0.52), h = cell * 0.5;
    vec2 a = mod(q, cell) - h, b = mod(q - h, cell) - h;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
#ifndef PLAIN
    vec2 block = q - g;
#endif
    float edge = 0.15 - max(abs(g.x), dot(abs(g), vec2(0.5, 0.866)));
#ifdef PLAIN
    // The street is old and pale: past a few meters the joints are gone.
#endif
    float near = smoothstep(0.045, 0.012, pixel);
#ifdef PLAIN
    float joint = smoothstep(0.012 + pixel, 0.004, edge);
    vec3 c = base * (0.90 + 0.12 * noise(q * 0.7) + 0.10 * (hash(floor((q - g) * 7.0)) - 0.5) * near);
    return c * (1.0 - 0.18 * joint * near - 0.03 * (1.0 - near));
#else
    vec3 c = base * mix(vec3(1.0), m.rgb, 0.55) * (0.91 + 0.12 * noise(q * 0.7));
    if (m.a > 0.0) c = mix(c, vec3(0.27, 0.33, 0.13), 0.8 * m.a * smoothstep(0.45, 0.65, noise(q * 1.3 + 5.0)));
    // Here and there a few blocks were lifted and laid again, a shade off the rest.
    float relaid = hash(floor(block / vec2(1.4, 1.9)));
    if (relaid > 0.93 && hash(floor(block * 9.0)) > 0.25) c *= fract(relaid * 57.0) > 0.5 ? 1.06 : 0.92;
    // Blown sand lies in the joints and thins to a veil over the blocks.
    float blown = smoothstep(0.45, 0.8, noise(q * 0.45 + 29.0) + 0.25 * (noise(q * 2.7) - 0.5));
    float held = blown * (0.2 + 0.6 * smoothstep(0.05, 0.0, edge) * near);
    return mix(c, vec3(0.70, 0.63, 0.49) * (0.9 + 0.2 * ((near > 0.0 ? noise(q * 23.0) : 0.5)) * near), held);
#endif
  }
#ifdef PLAIN
  if (kind < 10.5) {
    float crack = smoothstep(0.025, 0.0, abs(noise(q * 0.4 + 11.0) - 0.5)) * smoothstep(0.10, 0.03, pixel);
    return base * (0.82 + 0.24 * noise(q * 0.9) + 0.12 * noise(q * 0.17) - 0.16 * crack * smoothstep(0.55, 0.75, noise(q * 0.7 + 3.0)));
  }
  if (kind < 11.5) {
    float grain = noise(q * 17.0) - 0.5, near = smoothstep(0.09, 0.02, pixel);
    return base * (0.86 + 0.16 * noise(q * 0.8) + 0.14 * noise(q * 0.11) + 0.5 * grain * near);
  }
#else
  if (kind < 10.5) return base * matter(${KINDS.concrete}, q, east, south, n).rgb * (0.86 + 0.2 * noise(q * 0.9) + 0.1 * noise(q * 0.17));
  if (kind < 11.5) return base * matter(${KINDS.sand}, q, east, south, n).rgb * (0.86 + 0.16 * noise(q * 0.8) + 0.14 * noise(q * 0.11));
#endif
#ifdef FLOOR
  return base;
#else
  // Height over the ground, for the weather a wall gathers: splashed dark at the foot, streaked from the top.
  float h = p.y - heightAt(q);
  float foot = smoothstep(1.7, 0.2, h + 1.1 * noise(vec2(q.x + q.y, h) * 1.7) - 0.55);
  // The fraction of the role is how high this wall goes, in 64ths; 0 where there are no eaves.
  float top = fract(kind) * 64.0;
  float eaves = step(0.5, top) * smoothstep(top - 2.3, top - 0.1, h) * smoothstep(0.3, 0.75, noise(vec2((q.x + q.y) * 1.8, h * 0.25)));
  vec3 grime = vec3(0.17, 0.15, 0.11);
#ifdef PLAIN
  if (kind > 14.5) {
    // Bare concrete blocks, 40 by 20 cm, the joints staggered from one course to the next.
    float course = floor(h / 0.2), run = dot(q, vec2(-n.z, n.x) / max(length(n.xz), 0.01)) / 0.4 + 0.5 * mod(course, 2.0);
    float fine = max(fwidth(h), fwidth(run * 0.4));
    float joint = max(smoothstep(0.012 + fine, 0.004, abs(fract(h / 0.2 - 0.5) - 0.5) * 0.2), smoothstep(0.012 + fine, 0.004, abs(fract(run - 0.5) - 0.5) * 0.4));
    float each = hash(vec2(floor(run), course)) - 0.5;
    return mix(base * (0.95 + 0.14 * each * smoothstep(0.1, 0.03, fine) + 0.08 * noise(q * 1.7 + h)) * (1.0 - 0.3 * joint * smoothstep(0.08, 0.02, fine)), grime, 0.5 * foot);
  }
#endif
  if (kind > 13.5) {
#ifdef PLAIN
    float blot = smoothstep(0.55, 0.85, noise(vec2((q.x + q.y) * 0.45, h * 0.6)));
    float streak = smoothstep(0.55, 0.85, noise(vec2((q.x - q.y) * 1.9, h * 0.22)));
    return mix(base * (0.96 + 0.08 * noise(q * 3.0 + h) - 0.14 * blot - 0.12 * streak), grime, max(0.6 * foot, 0.4 * eaves));
#else
    bool roof = abs(n.y) > 0.7;
    vec3 along = roof ? east : vec3(-n.z, 0.0, n.x) / max(length(n.xz), 0.01), across = roof ? south : vec3(0.0, 1.0, 0.0);
    vec2 m = vec2(dot(q, along.xz), roof ? q.y : h);
    vec3 c = base * (kind > 14.5 ? matter(${KINDS.block}, m, along, across, n).rgb : vec3(1.0 + 0.025 * finishedOnce(m, along, n, 0.7)));
    return weather(c, m.x, h, top, hash(floor(q / 9.0)));
#endif
  }
  // Along the wall, or slantwise over a roof.
  float t = abs(n.y) > 0.7 ? dot(q, vec2(0.87, 0.5)) : dot(q, vec2(-n.z, n.x) / max(length(n.xz), 0.01));
  float fine = max(fwidth(t), 1e-4);
  if (kind < 12.5) {
    // Waves 26 cm apart: light on each crest and shade in each trough whatever the angle, the normal turning with them.
    float u = fract(t / 0.26), seen = smoothstep(0.11, 0.04, fine);
    float wave = sin(u * 6.2832) * seen;
    bool roof = abs(n.y) > 0.7;
    n = normalize(n - (roof ? vec3(0.87, 0.0, 0.5) : vec3(-n.z, 0.0, n.x) / max(length(n.xz), 0.01)) * 0.55 * cos(u * 6.2832) * seen);
    float stain = smoothstep(0.55, 0.85, noise(vec2(t * 1.3, p.y * 0.35)));
    // Seen from above, the sheets of a roof overlap in long rows.
    float row = roof ? smoothstep(0.08, 0.0, abs(fract((q.x * 0.5 - q.y * 0.87) / 2.2) - 0.5) * 2.2) * smoothstep(0.6, 0.2, pixel) : 0.0;
    vec3 sheet = base * (0.98 + 0.17 * wave - 0.14 * stain - 0.14 * row);
    if (roof) return sheet;
    // Nailed on through the crests about every meter, not every nail where it should be, and some weeping rust, each its own
    // length and strength. The sheets lap, and their lower edges follow the waves.
#ifndef PLAIN
    float tight = smoothstep(0.02, 0.006, fine), cell = floor(t / 0.26), course = floor(h / 1.1 + 0.5);
    float luck = hash(vec2(cell, course)), other = hash(vec2(cell + 31.0, course * 7.0));
    float below = course * 1.1 + 0.09 * (other - 0.5) - h;
    float off = abs(u - 0.25 - 0.08 * (luck - 0.5)) * 0.26;
    float nail = tight * step(0.45, luck) * smoothstep(0.014, 0.008, length(vec2(off, below)));
    float run = 0.05 + 0.5 * other * other;
    float weep = tight * step(0.45, luck) * step(0.35, hash(vec2(cell, course + 13.0))) * smoothstep(0.011, 0.002, off) * step(0.0, below) * smoothstep(run, 0.0, below);
    sheet = mix(mix(sheet, vec3(0.38, 0.2, 0.1), (0.3 + 0.55 * luck) * weep), vec3(0.24, 0.22, 0.2), nail);
#endif
    float edge = h - 2.4 - 0.022 * wave;
    float lap = smoothstep(0.035, 0.0, -edge) * step(edge, 0.0) * seen, lit = smoothstep(0.025, 0.0, edge) * step(0.0, edge) * seen;
    sheet *= 1.0 - 0.42 * lap + 0.16 * lit;
    sheet = mix(sheet, vec3(0.1, 0.085, 0.065), smoothstep(0.012, -0.012, h - 0.17 - 0.03 * wave));
    return mix(sheet, grime, max(0.55 * foot, 0.5 * eaves));
  }
  float seam = smoothstep(0.025 + fine, 0.008, abs(fract(t / 0.19) - 0.5) * 0.19);
  // Old boards: each its own shade, some gone gray, darker where the rain splashes.
  float board = floor(t / 0.19 - 0.5);
  vec3 wood = mix(base, vec3(dot(base, vec3(0.33))) * 1.1, 0.5 * smoothstep(0.55, 0.85, hash(vec2(board, 3.0))));
  return wood * (0.84 + 0.22 * hash(vec2(board, 1.0)) + 0.18 * noise(vec2(board * 7.3, p.y * 2.5)) - 0.4 * seam * smoothstep(0.08, 0.02, fine) - 0.3 * foot);
#endif
}
// The detailed pieces of a street, each job on its own: q is the place on the surface in meters (along and up a wall), and
// near and mid fade what is a centimeter and a decimeter wide before it can shimmer.
vec3 paved(vec3 base, vec2 q, float pixel, float near, float mid, vec3 along, vec3 across, inout vec3 n) {
  // Hexagonal pavers, each its own tone and tilt, their edges worn round, with sand, moss and grass seed in the joints.
  vec2 cell = vec2(0.26, 0.45), half_ = cell * 0.5, w = q + 0.004 * vec2(sin(q.y * 23.0), sin(q.x * 19.0));
  vec2 a = mod(w, cell) - half_, b = mod(w - half_, cell) - half_;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  float edge = 0.13 - max(abs(g.x), dot(abs(g), vec2(0.5, 0.866)));
  vec2 id = floor((w - g) * 9.0 + 0.5);
  float tone = hash(id), worn = smoothstep(0.035, 0.0, edge);
  // A block here and there was lifted and laid again, newer or sunk.
  float relaid = step(0.982, hash(id + 11.0)), sunk = step(0.978, hash(id + 23.0));
  vec2 slant = normalize(g + 1e-5) * worn * 0.6 + (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.12;
  vec2 grain = near > 0.0 ? vec2(noise(q * 38.0), noise(q * 38.0 + 9.0)) - 0.5 : vec2(0.0);
  n = normalize(n + along * (slant.x + 0.7 * grain.x) * near + across * (slant.y + 0.7 * grain.y) * near);
  vec3 c = base * (0.9 + 0.14 * tone * mid + 0.07 * (1.0 - mid) + 0.14 * noise(q * 0.7) + 0.14 * grain.x * near);
  c = mix(c, c * vec3(1.04, 0.97, 0.93), relaid * mid);
  c *= 1.0 - sunk * mid * (0.16 + 0.2 * worn);
  // In patches dirt has filled the joints flush and they all but disappear.
  float buried = smoothstep(0.35, 0.68, noise(q * 0.55 + 13.0));
  float joint = smoothstep(0.012 + pixel, 0.003, edge) * mid * (0.82 - 0.66 * buried);
  vec3 fill = mix(vec3(0.36, 0.32, 0.25), vec3(0.28, 0.33, 0.13), smoothstep(0.5, 0.68, noise(q * 1.3 + 5.0)));
  fill = mix(fill, vec3(0.62, 0.55, 0.4), smoothstep(0.55, 0.75, noise(q * 0.8 + 29.0)));
  c = mix(c, fill, joint);
  c = mix(c, vec3(0.42, 0.36, 0.27), 0.55 * smoothstep(0.6, 0.82, noise(q * 0.35 + 51.0) + 0.25 * noise(q * 3.0) - 0.12));
  // Fallen leaves, brown and yellow, thick under some trees and none elsewhere.
  vec2 spot = q * 11.0 + vec2(noise(q * 9.0), noise(q * 9.0 + 7.0)) * 2.0;
  vec2 lies = floor(spot);
  float leaf = step(0.9, hash(lies)) * step(0.52, noise(q * 0.28 + 77.0)) * smoothstep(0.5, 0.3, length((fract(spot) - 0.5) * vec2(1.0, 1.7))) * near;
  c = mix(c, mix(vec3(0.26, 0.17, 0.08), vec3(0.55, 0.45, 0.14), hash(lies + 5.0)), 0.85 * leaf);
  c *= 1.0 - 0.16 * smoothstep(0.55, 0.8, noise(q * 0.45 + 2.0));
  return c;
}
// Glass: a curtain here and there, and the sky mirrored more the more it is seen aslant.
vec3 glazed(vec3 base, vec2 q, vec3 p, vec3 n) {
  vec3 sight = normalize(p - eye), back = reflect(sight, n);
  float fresnel = 0.3 + 0.55 * pow(1.0 - abs(dot(sight, n)), 3.0);
  // Curtains drawn partway, their folds upright, and the dark of the room below them.
  float curtain = smoothstep(0.42, 0.6, noise(vec2(q.x * 1.7, q.y * 0.35)));
  vec3 inside = mix(base * 0.8, vec3(0.62, 0.6, 0.54) * (0.8 + 0.2 * sin(q.x * 70.0)), 0.7 * curtain);
  vec3 sky = mix(haze, zenith, clamp(back.y * 1.6, 0.0, 1.0));
  return mix(inside, sky, clamp(fresnel * (0.6 + 0.4 * smoothstep(-0.3, 0.6, back.y)), 0.0, 0.85));
}
// Smooth painted plaster: only the broad waves the trowel leaves. Its cracks are pieces of the mesh (detail.js).
float trowelled(vec2 q, float near, float mid, vec3 along, vec3 across, inout vec3 n) {
#ifndef PLAIN
  if (mid > 0.0) {
    vec2 r = q * vec2(3.0, 4.5);
    float here = noise(r);
    n = normalize(n - (along * (noise(r + vec2(0.3, 0.0)) - here) + across * (noise(r + vec2(0.0, 0.3)) - here)) * mid * 0.16);
  }
#endif
  return 0.0;
}
// Old paint by the sea: washed nearly white over large stretches, and come away in dark patches with a ragged rim.
vec3 flaked(vec3 c, vec2 q, float pixel) {
  vec2 r = q + 0.35 * (vec2(noise(q * 2.7), noise(q * 2.7 + 19.0)) - 0.5);
  float washed = smoothstep(0.4, 0.62, noise(r * vec2(0.31, 0.62) + 3.0) * 0.72 + noise(r * 2.1) * 0.2 + noise(r * 7.0) * 0.08);
  c = mix(c, vec3(0.98, 0.99, 0.96), washed * 0.95);
  float cloud = noise(r * vec2(0.9, 1.4) + 57.0) * 0.58 + noise(r * 3.7) * 0.29 + noise(q * 14.0) * 0.13;
  float edge = 0.76 - 0.2 * smoothstep(0.35, 0.75, noise(r * vec2(0.19, 0.45) + 23.0)) * smoothstep(3.6, 1.4, q.y);
  float soft = 0.006 + 1.5 * pixel;
  float off = smoothstep(edge - soft, edge + soft, cloud);
  c *= 1.0 + 0.14 * smoothstep(edge - 0.035, edge - soft, cloud) * (1.0 - off);
  vec3 old = mix(vec3(0.45, 0.52, 0.49), vec3(0.24, 0.25, 0.22), smoothstep(edge + 0.02, edge + 0.07, cloud));
  return mix(c, old * (0.82 + 0.36 * noise(q * 23.0)), off);
}
// The soft gray clouds of damp in old whitewash, and the brown that rain splashes up its foot.
vec3 clouded(vec3 c, vec2 q) {
  float gray = smoothstep(0.46, 0.74, noise(q * vec2(0.55, 0.85) + 71.0) * 0.66 + noise(q * 2.3) * 0.24 + noise(q * 8.0) * 0.1);
  // Faint: any darker and they read as shadows beside the real ones.
  c *= 1.0 - gray * vec3(0.15, 0.135, 0.115);
  float splash = smoothstep(0.85, 0.05, q.y - 0.45 * noise(q * vec2(1.7, 3.0) + 13.0) - 0.16 * noise(q * 11.0));
  return mix(c, c * vec3(0.68, 0.56, 0.41), splash * 0.85);
}
// Lumps of mortar thrown on by the trowel, two sizes of them, each on its own slant so that no lattice shows, and each
// fading out before a pixel grows as wide as it is.
float roughcast(vec2 q, float near, float mid, vec3 along, vec3 across, inout vec3 n) {
#ifdef PLAIN
  return 0.0;
#else
  float pixel = max(fwidth(q.x), fwidth(q.y));
  float big = smoothstep(0.032, 0.012, pixel), fine = smoothstep(0.013, 0.005, pixel);
  float broad = (noise(q * 4.3 + 2.0) - 0.5) * 0.8;
  if (big + fine <= 0.0) return broad;
  vec2 r = mat2(0.86, 0.5, -0.5, 0.86) * q * 24.0 + 0.6 * noise(q * 9.0), s = mat2(0.6, -0.8, 0.8, 0.6) * q * 57.0;
  float lump = noise(r), grit = noise(s);
  vec2 turned = (vec2(noise(r + vec2(0.3, 0.0)), noise(r + vec2(0.0, 0.3))) - lump) * 1.5 * big;
  vec2 slope = mat2(0.86, -0.5, 0.5, 0.86) * turned + (vec2(noise(s + vec2(0.3, 0.0)), noise(s + vec2(0.0, 0.3))) - grit) * 0.9 * fine;
  n = normalize(n - along * slope.x - across * slope.y);
  return (lump - 0.5) * 1.1 * big + (grit - 0.5) * 0.8 * fine + broad;
#endif
}
// Turns the normal by the lumps of wood, clay or concrete and returns their grain.
float relief(vec2 q, float kind, float near, float mid, vec3 along, vec3 across, inout vec3 n) {
#ifndef FLOOR
  if (abs(kind - ${DETAIL_ROLE.roughcast.toFixed(5)}) < 0.02) return roughcast(q, near, mid, along, across, n);
  if (kind < 16.2) return trowelled(q, near, mid, along, across, n);
  if (kind < 16.5) {
    trowelled(q, near, mid, along, across, n);
    return finished(q, along, n, 2.2);
  }
#endif
  if (near <= 0.0) return 0.0;
  // Wood runs upright on a wall: its grain is drawn out along the height.
  vec2 r = q * (kind < 17.5 ? vec2(2.2, 0.12) * 30.0 : vec2(24.0));
  // Cast concrete has a fine grain, its lattice turned or it shows as squares, and it goes sooner with distance.
  if (kind > 18.5) r = mat2(0.8, 0.6, -0.6, 0.8) * q * 110.0, near *= near;
  float fine = noise(r);
  vec2 bump = vec2(noise(r + vec2(0.35, 0.0)), noise(r + vec2(0.0, 0.35))) - fine;
  n = normalize(n - (along * bump.x + across * bump.y) * near * (kind > 18.5 ? 0.45 : 0.8));
  return (fine - 0.5) * near;
}
// Damp on beaten earth: broad soft patches, with no edge to them.
float dampEarth(vec2 q) {
  float wet = noise(q * 0.8 + 9.0);
#ifndef PLAIN
  wet += 0.3 * (noise(q * 3.1) - 0.5);
#endif
  return 1.0 - 0.18 * smoothstep(0.4, 0.85, wet);
}
// The color of loose earth or growth: mottled, grainy up close, and darker where damp.
vec3 trodden(vec3 dye, vec2 q, float near) {
  return dye * (0.9 + 0.2 * noise(q * 2.3) + near * 0.34 * (noise(q * 23.0) - 0.5)) * dampEarth(q);
}
// Damp, runs, chips and the shade of the corner with the ground on a wall; soot and lichen on clay.
vec3 weathered(vec3 c, vec3 base, float kind, vec2 q, vec3 p, vec3 n, float grain, float mid, bool flat_) {
  float h = p.y - heightAt(p.xz);
  vec3 grime = vec3(0.24, 0.21, 0.15);
  // Whitewash and pale paint give back more light than the sums below allow them on a face turned from the sun.
  if (kind < 16.5) c *= 1.0 + 0.16 * smoothstep(0.7, 0.95, min(base.r, base.b));
  if (kind > 17.5 && kind < 18.5) {
    // Fired clay: soot and lichen in blots over the tone of each tile.
    // Faded out with distance, or the soot of many tiles runs together into dark clouds.
    c = mix(c, vec3(0.2, 0.18, 0.15), 0.55 * mid * smoothstep(0.52, 0.8, noise(p.xz * 6.0 + p.y)) * noise(p.xz * 29.0));
#ifdef PLAIN
    // Specks no wider than a tile: broader ones cross the courses as flat patches with a hard rim.
    return mix(c, vec3(0.52, 0.53, 0.42), 0.3 * smoothstep(0.62, 0.86, noise(p.xz * 24.0 + p.y * 7.0)) * smoothstep(0.45, 0.75, noise(p.xz * 5.0 + 4.0)) * mid);
#else
    // Lichen and moss, soft at every edge, where the sun leaves the clay damp. The noise is laid on the world as it stands:
    // turned by each pixel's own normal, coordinates this far from the origin land anywhere and speckle the roof.
    vec2 at = mod(p.xz, 512.0) + vec2(0.0, p.y * 1.7);
    float damp = 1.0 - smoothstep(0.1, 0.7, dot(n, sun));
    float soft = 0.45 * noise(at * 1.6 + 31.0) + 0.35 * noise(at * 6.0 + 5.0) + 0.2 * noise(at * 19.0);
    float old = smoothstep(0.36, 0.76, soft + 0.2 * damp) * mid;
    c *= mix(vec3(1.0), vec3(0.6, 0.66, 0.54), 0.65 * old);
    return mix(c, vec3(0.5, 0.52, 0.41), 0.24 * old * smoothstep(0.45, 0.85, noise(at * 27.0)));
#endif
  }
  // Beaten sand (lane.js) has its damp and its tracks in its own colors.
  // Old concrete: the pebbles of its mix worn bare, pits, and hairline cracks that wander.
  if (flat_ && kind > 19.3) {
    float stones = smoothstep(0.6, 0.72, noise(q * 55.0)), pits = smoothstep(0.7, 0.8, noise(q * 31.0 + 9.0));
    float line = abs(noise(q * 1.6 + 0.5 * noise(q * 7.0) + 5.0) - 0.5);
    c *= 1.0 + mid * (0.16 * stones - 0.22 * pits + 0.14 * (noise(q * 9.0) - 0.5));
    return c * (1.0 - 0.35 * mid * smoothstep(0.012, 0.003, line) * smoothstep(0.4, 0.6, noise(q * 0.7)));
  }
  if (flat_ && kind > 19.1) return c * (1.0 + 0.2 * (noise(q * 47.0) - 0.5) * mid);
  // The bare strip beside a lane: mottled earth with grit and small stones in it, dead leaves, and moss where it stays wet.
  if (flat_ && abs(kind - ${DETAIL_ROLE.verge.toFixed(5)}) < 0.015) {
    c = trodden(c, q, mid);
    c = mix(c, vec3(0.21, 0.25, 0.11), 0.45 * smoothstep(0.58, 0.78, noise(q * 1.3 + 4.0)) * (0.5 + noise(q * 17.0)));
    c = mix(c, vec3(0.5, 0.44, 0.34), 0.4 * mid * smoothstep(0.7, 0.8, noise(q * 48.0 + 2.0)));
    c = mix(c, vec3(0.19, 0.13, 0.08), 0.35 * mid * smoothstep(0.68, 0.8, noise(q * 36.0 + 11.0)));
    return mix(c, vec3(0.34, 0.25, 0.13), 0.35 * mid * smoothstep(0.74, 0.82, noise(q * 24.0 + 31.0)) * smoothstep(0.35, 0.65, noise(q * 0.9)));
  }
  // Yards of earth, told from concrete by their role.
  if (flat_ && kind > ${(DETAIL_ROLE.soil - 0.03).toFixed(3)}) return c * dampEarth(q);
  if (flat_) return c * (1.0 - 0.14 * smoothstep(0.5, 0.8, noise(q * 1.9)));
#ifdef FLOOR
  return c;
#else
  // Damp climbing from the foot and thin runs under whatever juts above.
#ifdef PLAIN
  float damp = h < 1.0 ? smoothstep(0.7, -0.05, h - 0.22 * noise(q * vec2(2.2, 1.0))) : 0.0;
  c = mix(c, grime, 0.34 * damp);
  if (damp > 0.0) c = mix(c, vec3(0.3, 0.33, 0.18), 0.35 * damp * smoothstep(0.55, 0.75, noise(q * 6.0 + 3.0)));
#else
  if (h < 1.3) {
    // One band, its height uneven, densest at the ground and fading over most of it, broken by the grain of the wall.
    float uneven = noise(q * vec2(1.7, 0.8) + 4.0);
    // Two grains turned against each other, or the lattice shows as squares.
    float grit = 0.5;
    if (mid > 0.0) grit = 0.6 * noise(mat2(0.8, 0.6, -0.6, 0.8) * q * 31.0) + 0.4 * noise(mat2(0.6, -0.8, 0.8, 0.6) * q * 73.0);
    float reach = 0.45 + 0.55 * uneven;
    float damp = 1.0 - smoothstep(-0.05, reach, h);
    damp *= 1.0 + mid * 0.6 * (grit - 0.5);
    c = mix(c, mix(grime, vec3(0.27, 0.29, 0.17), 0.3 * uneven), clamp(0.55 * damp * (0.5 + 0.5 * damp), 0.0, 1.0));
    // Earth thrown up by the rain, in grains, and here and there a small flake of paint gone.
    c = mix(c, vec3(0.34, 0.25, 0.16), 0.5 * mid * smoothstep(0.6, 0.8, grit) * smoothstep(0.4, 0.02, h));
    if (kind < 16.2 && h < 0.5) c *= 1.0 - 0.14 * mid * smoothstep(0.86, 0.89, noise(mat2(0.8, 0.6, -0.6, 0.8) * q * 23.0 + 31.0));
  }
#endif
  // Old white paint beside a fresher color holds faint upright grime over its whole height (16.3125).
  if (abs(kind - ${DETAIL_ROLE.grimed.toFixed(4)}) < 0.03) c *= 1.0 - 0.17 * mid * smoothstep(0.5, 0.85, noise(vec2(q.x * 13.0, q.y * 0.15)));
  // A wall painted not long ago (lane.js, 16.375) has no runs.
  if (mid > 0.0 && (kind < 16.3 || kind > 16.5)) c *= 1.0 - 0.07 * mid * smoothstep(0.62, 0.9, noise(vec2(q.x * 11.0, q.y * 0.55)));
#ifdef PLAIN
  // Old paint chips near the ground, where it is knocked.
  if (mid > 0.0 && h < 1.0 && kind < 16.2) c = mix(c, c * 0.8, smoothstep(0.78, 0.83, noise(q * 9.0 + 31.0)) * smoothstep(1.0, 0.2, h) * mid);
#endif
  // Less light reaches into the corner a wall makes with the ground.
  // Where the foot map is read, it darkens that corner instead.
  return c * mix(0.62 + 0.38 * smoothstep(-0.02, 0.4, h), 1.0, lampOn[3]);
#endif
}
// Ribbed sheet: the ribs run down the slope, a third of a meter apart, and give way to their mean before they can shimmer.
// Drawn here and not in the mesh, the roof is the same from any distance.
vec3 ribbed(vec3 base, vec3 p, inout vec3 n) {
  vec2 q = mod(p.xz, 512.0);
  vec2 ridge = normalize(vec2(-n.z, n.x) + vec2(1e-5, 0.0));
  float t = dot(q, ridge) / 0.36, seen = smoothstep(0.34, 0.12, fwidth(t));
  float at = fract(t);
  // Each rib rises, runs flat on top and falls, and the pan between two is flat.
  float crest = smoothstep(0.08, 0.2, at) - smoothstep(0.42, 0.54, at);
  float slope = smoothstep(0.08, 0.12, at) - smoothstep(0.16, 0.2, at) - smoothstep(0.42, 0.46, at) + smoothstep(0.5, 0.54, at);
  n = normalize(n - vec3(ridge.x, 0.0, ridge.y) * slope * 0.7 * seen);
  float stain = smoothstep(0.55, 0.85, noise(vec2(t * 0.45, p.y * 1.4)));
  return base * (1.0 + 0.1 * (crest - 0.34) * seen - 0.1 * stain) * (0.97 + 0.06 * noise(q * 6.0));
}
// The black that rain draws down old whitewash from under the top of a wall: a ragged band along it and runs of every
// length, soft at their edges.
vec3 streaked(vec3 c, vec2 q, float below) {
  if (below > 1.6 || below < -0.1) return c;
  float band = smoothstep(0.26, 0.0, below + 0.22 * (noise(q * vec2(3.0, 5.0)) - 0.5));
  float long_ = 0.15 + 1.3 * noise(vec2(q.x * 2.1, 7.0)) * noise(vec2(q.x * 0.6, 3.0));
  float thread = noise(vec2(q.x * 9.0 + 0.6 * noise(q * 3.0), q.y * 0.9)) * 0.65 + noise(vec2(q.x * 23.0, q.y * 2.2)) * 0.35;
  float run = smoothstep(0.42, 0.75, thread) * smoothstep(long_, 0.0, below);
  float blot = 0.75 + 0.5 * noise(q * 5.0 + 11.0);
  return c * mix(vec3(1.0), vec3(0.36, 0.37, 0.32), clamp((0.75 * band + 0.95 * run) * blot, 0.0, 0.88));
}
// As the roads of the ground are drawn (ROAD_FRAGMENT), so that one runs on into the other.
vec3 asphalted(vec3 base, vec3 p) {
  float close = 1.0 - smoothstep(120.0, 420.0, distance(p, eye));
  vec3 c = base * (0.94 + 0.12 * noise(p.xz * 1.4)), relief = vec3(0.0, 1.0, 0.0);
#ifdef PLAIN
  return c * (1.0 + close * 0.16 * (noise(p.xz * 14.0) - 0.5));
#else
  c *= 1.0 - close * 0.12 * smoothstep(0.62, 0.8, noise(p.xz * 0.35));
  return c * matter(${KINDS.asphalt}, p.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), relief).rgb;
#endif
}
// Three numbers from 0 to 1 for a corner of space.
vec3 lot(vec3 c) {
  c = fract(c * vec3(0.1031, 0.1030, 0.0973));
  c += dot(c, c.yxz + 33.33);
  return fract((c.xxy + c.yxx) * c.zyx);
}
// How far x is inside the border between its two nearest stones, which way lies the nearer one's heart, and which it is.
float fitted(vec3 x, out vec3 inward, out vec3 id) {
  vec3 i = floor(x - 0.5), first = vec3(0.0), second = vec3(0.0);
  float a = 9.0, b = 9.0;
  for (int u = 0; u < 2; u++) for (int v = 0; v < 2; v++) for (int w = 0; w < 2; w++) {
    vec3 c = i + vec3(float(u), float(v), float(w)), heart = c + 0.5 + 0.8 * (lot(c) - 0.5);
    float d = distance(x, heart);
    if (d < a) {
      b = a; second = first; a = d; first = heart; id = c;
    } else if (d < b) {
      b = d; second = heart;
    }
  }
  inward = normalize(first - second);
  return dot(x - 0.5 * (first + second), inward);
}
// Noise through a solid, the same along every way out of a wall: front, top and back take one grain.
float solid(vec3 q, float k) {
  vec3 x = q * k;
  float i = floor(x.z), f = smoothstep(0.0, 1.0, fract(x.z));
  return mix(noise(x.xy + vec2(19.0, 47.0) * mod(i, 61.0)), noise(x.xy + vec2(19.0, 47.0) * mod(i + 1.0, 61.0)), f);
}
// Field stone in mortar. Joints, bulge, pits and growth are all read from the place in space; a loose stone has no joint.
vec3 fieldstone(vec3 base, vec3 p, inout vec3 n, bool jointed) {
  vec3 q = vec3(mod(p.x, 64.0), p.y, mod(p.z, 64.0));
#ifdef PLAIN
  return base * (0.85 + 0.3 * solid(q, 5.0));
#else
  float near = smoothstep(0.05, 0.012, length(fwidth(q)));
  vec3 c = base, id = floor(q * 1.7), inward = vec3(0.0);
  float edge = 1.0, joint = 0.0;
  if (jointed) {
    vec3 warp = vec3(solid(q, 7.0), solid(q.yzx, 7.0), solid(q.zxy, 7.0)) - 0.5;
    edge = fitted((q + 0.09 * warp) * vec3(4.2, 6.0, 4.2), inward, id);
    edge /= 5.0;
    // Chipped borders, and joints of no one width.
    if (near > 0.0) edge += 0.016 * (solid(q, 23.0) - 0.5) - 0.012 * solid(q, 3.0);
    edge -= 0.006;
    joint = 1.0 - smoothstep(-0.002, 0.008, edge);
  }
  vec3 own = lot(id + 17.0);
  c *= (0.72 + 0.62 * own.x) * mix(vec3(1.0), vec3(1.07, 1.0, 0.92), own.y) * mix(vec3(1.0), vec3(0.93, 0.98, 1.05), own.z);
  // Stones sink into their joints: darker at the border, and tipped away from it.
  c *= 0.7 + 0.3 * smoothstep(0.0, 0.04, edge);
  vec3 mortar = mix(base, vec3(0.5, 0.47, 0.4), 0.55) * 0.87;
  vec3 far = mix(c, mortar * 0.8, joint);
  // Past this the pits, growth and relief are too small to be seen, and are not worked out.
  if (near <= 0.0) return far;
  float high = p.y - heightAt(p.xz);
  vec3 rough = vec3(solid(q, 31.0), solid(q.yzx, 31.0), solid(q.zxy, 31.0)) - 0.5;
  // Grain, the dark pits and the pale flecks of the granite.
  c *= 1.0 + 0.3 * (solid(q, 53.0) - 0.5) + 0.16 * (solid(q, 140.0) - 0.5) + 0.2 * (solid(q, 11.0) - 0.5);
  c *= 1.0 - 0.25 * smoothstep(0.7, 0.86, solid(q.zxy, 29.0));
  c = mix(c, c * 1.3 + 0.02, smoothstep(0.74, 0.9, solid(q.yzx, 71.0)));
  // Lichen in crusts, pale gray green, and damp that keeps to its own patches.
  float crust = smoothstep(0.54, 0.66, 0.7 * solid(q.yzx, 2.6) + 0.3 * solid(q, 17.0));
  c = mix(c, vec3(0.52, 0.54, 0.42) * (0.75 + 0.5 * solid(q, 43.0)), 0.75 * crust);
  c *= 1.0 - 0.32 * smoothstep(0.45, 0.75, solid(q.zxy, 1.4));
  mortar *= (0.7 + 0.57 * solid(q, 37.0)) * (1.0 + 0.4 * (solid(q, 97.0) - 0.5));
  c = mix(c, mortar * (0.55 + 0.45 * smoothstep(-0.02, 0.004, -edge)), joint);
  // Moss at the foot and, thinly, in the joints low down.
  float moss = smoothstep(0.42, 0.04, high - 0.3 * solid(q, 5.0)) + 0.6 * joint * smoothstep(0.62, 0.74, solid(q.yzx, 4.0));
  c = mix(c, vec3(0.13, 0.19, 0.06) * (0.6 + 0.8 * solid(q, 61.0)), clamp(moss, 0.0, 0.85));
  vec3 slope = jointed ? inward * (1.0 - joint) * 1.5 * (1.0 - smoothstep(0.0, 0.055, edge)) : vec3(0.0);
  // A loose stone has only its own face to show: it is pitted deeper.
  vec3 bend = slope - (jointed ? 1.0 + 0.8 * joint : 2.0) * rough - 0.5 * (vec3(solid(q, 9.0), solid(q.yzx, 9.0), solid(q.zxy, 9.0)) - 0.5);
  n = normalize(n - near * (bend - dot(bend, n) * n));
  return mix(far, c, near);
#endif
}
#ifndef PLAIN
// The lower edge of a clay tile. The mesh says only how far down its tile a spot lies, in the fraction of its role: near the
// eye the edge is cut to an arc there, gets a worn band a centimeter wide and throws shade on the tile it rides on. Returns
// what to multiply the clay by and how much of the pale of a worn edge to add.
// It takes the ray from the eye, not the spot: the slopes of coordinates some kilometers from the origin are mostly
// rounding, which speckles the whole roof.
vec2 tileLip(vec3 ray, vec3 n, float kind) {
  if (abs(kind - ${(DETAIL_ROLE.tile + 0.125).toFixed(3)}) > 0.13) return vec2(1.0, 0.0);
  float t = (kind - ${DETAIL_ROLE.tile.toFixed(1)}) * 4.0, close_ = 1.0 - smoothstep(8.0, 12.0, length(ray));
  vec3 px = dFdx(ray), py = dFdy(ray), face = cross(px, py);
  vec2 run = vec2(dFdx(kind), dFdy(kind)) * 4.0;
  // The channels and the sheet a slope becomes afar have no edge: the fraction does not change over them.
  if (close_ <= 0.0 || abs(run.x) + abs(run.y) < 1e-5) return vec2(1.0, 0.0);
  vec3 g = (cross(py, face) * run.x + cross(face, px) * run.y) / max(dot(face, face), 1e-20);
  float per = max(length(g), 1e-4);
  // How far round the tile, from the normal it was given: nothing at the crown, one at either side.
  float u = clamp(dot(n, normalize(cross(face, g))) / 0.66, -1.0, 1.0);
  // What is solid is drawn by programs that discard nothing, so the outline is the mesh's and only the light is shaped here.
  float left = (1.0 - t) / per;
  // A thin soft light just inside the edge, gone before the sides, where it would end in a spike.
  float soft = max(fwidth(left), 0.003);
  float worn = smoothstep(0.0, soft, left) * (1.0 - smoothstep(0.004, 0.006 + soft, left)) * (1.0 - smoothstep(0.35, 0.85, abs(u)));
  float under = 1.0 - smoothstep(0.035, 0.085, t / per);
  return vec2(1.0 - 0.55 * under * close_, worn * close_);
}
#else
// The light form keeps the straight lip.
vec2 tileLip(vec3 ray, vec3 n, float kind) {
  return vec2(1.0, 0.0);
}
#endif
vec3 detailed(vec3 base, float kind, vec3 p, inout vec3 n) {
  float under = -1.0;
#ifndef FLOOR
  if (kind < 15.7) return ribbed(base, p, n);
#ifdef STONE
  if (kind > ${(DETAIL_ROLE.stone - 0.01).toFixed(3)} && kind < ${(DETAIL_ROLE.boulder + 0.01).toFixed(3)}) return fieldstone(base, p, n, kind < ${(DETAIL_ROLE.boulder - 0.01).toFixed(3)});
#endif
  // Plaster with runs under its top, told by the fraction of its role.
  if (kind < 16.0) {
    under = (kind - ${DETAIL_ROLE.eaved.toFixed(2)}) * 32.0 - (p.y - heightAt(p.xz));
    kind = ${DETAIL_ROLE.plaster.toFixed(1)};
  }
  if (kind > ${(DETAIL_ROLE.rained - 0.01).toFixed(2)} && kind < ${(DETAIL_ROLE.rained + 0.26).toFixed(2)}) {
    under = (kind - ${DETAIL_ROLE.rained.toFixed(2)}) * 32.0 - (p.y - heightAt(p.xz));
    kind = ${DETAIL_ROLE.paint.toFixed(2)};
  }
#endif
  if (abs(kind - ${DETAIL_ROLE.asphalt.toFixed(5)}) < 0.02) return asphalted(base, p);
  bool flat_ = abs(n.y) > 0.7;
  vec3 along = flat_ ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.z, 0.0, n.x)), across = normalize(cross(n, along));
  vec2 q = flat_ ? mod(p.xz, 512.0) : vec2(mod(dot(p.xz, along.xz), 512.0), p.y - heightAt(p.xz));
  float pixel = max(fwidth(q.x), fwidth(q.y));
  float near = smoothstep(0.024, 0.007, pixel), mid = smoothstep(0.11, 0.035, pixel);
  if (kind > 20.5) return paved(base, q, pixel, near, mid, along, across, n);
#ifndef FLOOR
  if (kind > 19.5) return glazed(base, q, p, n);
#endif
  float grain = relief(q, kind, near, mid, along, across, n);
  vec3 c = base * (1.04 + 0.07 * grain + 0.04 * (noise(q * 2.3) - 0.5));
#ifndef FLOOR
#ifndef PLAIN
  // A plastered house wall takes the finish of the lane's walls, tipped less: it has no old paint to hide a deep relief.
  if (kind < 16.2 && !flat_) c *= 1.0 + 0.025 * finishedOnce(q, along, n, 0.7);
#endif
  if (abs(kind - 16.25) < 0.03) c = clouded(c, q);
  if (abs(kind - 16.4375) < 0.03) c = flaked(c, q, pixel);
  if (!flat_ && under > -0.5) c = streaked(c, q, under);
#endif
  return weathered(c, base, kind, q, p, n, grain, mid, flat_);
}
// Asphalt with the white lines of slanted parking spaces, from the middle of the lawn outward.
vec3 parking(vec2 q) {
  float pixel = max(fwidth(q.x), fwidth(q.y));
  float away = abs(q.y);
  float line = smoothstep(0.08 + pixel, 0.08, abs(fract((q.x - away * 0.6) / 2.6) - 0.5) * 2.6) * step(1.6, away) * step(away, 6.0);
  vec3 c = vec3(0.30, 0.30, 0.31) * (0.9 + 0.2 * noise(q * 0.4));
  return mix(c, vec3(0.82, 0.82, 0.80), line);
}
// How far a spot of the bank's granite stands above the water, negative where it is not drawn: below the ground or under the
// river. Heights come from the ground rather than the corners, so the waterline is a smooth curve, and the water level is guessed
// as the stream guesses it, from the lowest ground nearby.
float emerged(vec3 p) {
  if (p.y - heightAt(p.xz) < -0.08) return -1.0;
  float level = heightAt(p.xz);
  for (int k = 0; k < 4; k++) {
    vec2 d = vec2(k == 0 ? 5.0 : k == 1 ? -5.0 : 0.0, k == 2 ? 5.0 : k == 3 ? -5.0 : 0.0);
    level = min(level, heightAt(p.xz + d));
  }
  level = max(level, moment.z - 0.6) + 0.2;
  // Noise wants small numbers: at city coordinates its finest octaves turn to speckle.
  return p.y - level + 0.05 * (noise(mod(p.xz, 512.0) * 0.9 + time * 0.3) - 0.5);
}
in float shining;
void main() {
  if (thrown <= 0.0 && dithered(distance(spot, eye))) discard;
  if (dye.a > ${STREWN.soil - 0.5}) {
    if (dye.a > ${STREWN.asphalt - 0.5}) {
      // Worn asphalt that nobody cut: it breaks into patches, then crumbs, then grains, lit as the whole road is.
      vec2 q = mod(spot.xz, 512.0);
      float cover = dye.a - ${STREWN.asphalt.toFixed(1)}, crumb = noise(q * 1.7) * 0.45 + noise(q * 6.0) * 0.35 + noise(q * 23.0) * 0.2;
      if (cover < 0.95 && cover * 1.25 - 0.12 < crumb + 0.16 * (hash(floor(q * 60.0)) - 0.5)) discard;
      if (thrown > 0.0) { color = vec4(0.0); return; }
      vec3 n = vec3(0.0, 1.0, 0.0), smooth_ = n;
      vec3 c = detailed(dye.rgb, ${DETAIL_ROLE.asphalt.toFixed(5)}, spot, n);
      c *= lightOn(spot, n, dot(smooth_, sun) > 0.0 ? sunAt(spot, smooth_) : 0.0);
      color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
      return;
    }
    // Beaten sand thins out in grains over what lies under it.
    vec2 q = mod(spot.xz, 512.0);
    bool set = dye.a > ${STREWN.pavers - 0.5};
    float cover = dye.a - (set ? ${STREWN.pavers.toFixed(1)} : ${STREWN.soil.toFixed(1)});
    // The finer the grain that goes first, the softer the edge; past where grains can be told apart only the patches are left.
    float fine = 1.0 - smoothstep(0.006, 0.02, max(fwidth(q.x), fwidth(q.y)));
    float grain = 0.3 * noise(q * 1.9 + 3.0) + 0.25 * noise(q * 6.3) + 0.2 * noise(q * 23.0) + 0.25 * mix(noise(q * 11.0 + 7.0), hash(floor(q * 90.0)), fine);
    float held = 0.0;
    if (set) {
      vec2 cell = vec2(0.26, 0.45), w = q + 0.004 * vec2(sin(q.y * 23.0), sin(q.x * 19.0));
      vec2 a = mod(w, cell) - cell * 0.5, b = mod(w - cell * 0.5, cell) - cell * 0.5;
      vec2 g = dot(a, a) < dot(b, b) ? a : b;
      held = smoothstep(0.03, 0.008, 0.13 - max(abs(g.x), dot(abs(g), vec2(0.5, 0.866)))) * step(0.04, cover);
    }
    // A skin on the ground throws no shadow: its depth would only darken itself and a hand around it.
    if (thrown > 0.0 || cover * 1.5 - 0.22 + 0.45 * held < grain) discard;
    vec3 n = vec3(0.0, 1.0, 0.0);
    vec3 c = detailed(dye.rgb, ${DETAIL_ROLE.earth.toFixed(2)}, spot, n);
    c *= daylight(spot, n);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
  if (dye.a > ${LOOSE - 0.5}) {
    // Loose ground: earth with its damp parts and small stones, or low growth where the color is green. Toward the edge
    // the cover thins out in crumbs the size of a hand.
    vec2 q = mod(spot.xz, 512.0);
    float cover = fract(dye.a), crumb = noise(q * 9.0) * 0.6 + noise(q * 27.0) * 0.4;
    if (cover < 0.95 && cover < crumb * 1.1 - 0.05 + 0.12 * (hash(floor(q * 80.0)) - 0.5)) discard;
    // Where the cover breaks up it throws no shadow: seen through its holes, that was near black. The rest casts.
    if (thrown > 0.0) { if (cover < 0.95) discard; color = vec4(0.0); return; }
    float near = smoothstep(0.08, 0.015, max(fwidth(q.x), fwidth(q.y)));
    vec3 c = trodden(dye.rgb, q, near);
    if (dye.g > dye.r) {
      c *= 1.0 + near * 0.5 * (noise(q * vec2(61.0, 47.0)) - 0.5);
    } else {
      vec2 cell = floor(q * 14.0), off = fract(q * 14.0) - 0.5 - 0.25 * (vec2(hash(cell + 1.0), hash(cell + 2.0)) - 0.5);
      float stone = step(0.88, hash(cell)) * smoothstep(0.34, 0.2, length(off));
      c = mix(c, vec3(0.64, 0.61, 0.55) * (0.6 + 0.6 * hash(cell + 3.0)), stone * near);
    }
    vec3 n = vec3(0.0, 1.0, 0.0);
#ifndef PLAIN
    if (dye.g <= dye.r) {
      vec4 made = matter(${KINDS.earth}, spot.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), n);
      c = mix(c * made.rgb, vec3(0.22, 0.31, 0.1) * made.r, 0.7 * made.a);
    }
#endif
    c *= daylight(spot, n);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
#ifndef FLOOR
  if (dye.a > 21.5) {
    // A card of leaves: where the drawing has none it is not there, nor does it cast a shadow. Its normal carries the place in
    // the drawing, so the light falls by the plane of the card.
    vec4 drawn = shrunkCard(facing.xy, floor(dye.a - 21.5), thrown > 0.0 ? 1.0 : eyeRoom(distance(eye, spot)));
    if (drawn.a < 0.45) discard;
    if (thrown > 0.0) { color = vec4(0.0); return; }
    vec3 own = normalize(cross(dFdx(ray), dFdy(ray))), look = normalize(spot - eye);
    if (dot(own, look) > 0.0) own = -own;
    vec3 leaf = dye.rgb * drawn.rgb / max(drawn.a, 0.01) * 1.55;
    float sunlit = shining;
    vec3 c = leaf * lightOn(spot, own, sunlit) + leaf * vec3(1.0, 0.95, 0.4) * 0.5 * sunlit * max(dot(-own, sun), 0.0);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
#endif
  bool granite = false;
#ifndef FLOOR
  granite = dye.a > 5.5 && dye.a <= 7.5;
#endif
  // A caster has the shape that is drawn. The leaf cards, above, cut themselves out first.
  if (thrown > 0.0) {
#ifndef FLOOR
    if (granite && emerged(spot) < 0.0) discard;
#endif
    // Overhead wires.
    if (dye.a > 0.1 && dye.a < 0.4) discard;
    color = vec4(0.0);
    return;
  }
  vec3 n = normalize(facing);
#ifdef FLOOR
  // A floor carries an upward normal whatever its slope, so one that climbs above the eye would be turned over and go unlit
  // from the horizon up. Only its triangle tells whether it is seen from beneath.
  vec3 side = normalize(cross(dFdx(ray), dFdy(ray)));
  bool beneath = dot(side, ray) > 0.0 ? side.y > 0.5 : side.y < -0.5;
  if (n.y > 0.9 ? beneath : dot(n, eye - spot) < 0.0) n = -n;
#else
  if (dot(n, eye - spot) < 0.0) n = -n;
#endif
#ifndef FLOOR
  if (dye.a > 21.1) {
    // A stem of a street plant, its color the angle round it, the meters up it and its radius. Going round a circle leaves no
    // seam, and the circle grows with the girth, so the cracks stay some millimeters apart on a twig and on a trunk.
    float turn = dye.r, up = dye.g, girth = abs(dye.b);
    bool footing = dye.b < 0.0;
    vec2 ring = vec2(cos(turn), sin(turn)) * clamp(girth * 230.0, 2.0, 24.0);
    float pixel = fwidth(up), fine = 1.0 - smoothstep(0.004, 0.014, pixel), near = 1.0 - smoothstep(0.0015, 0.005, pixel);
    // Cracks run long up the stem; rings cross it every few centimeters, broken; lenticels are short pale dashes.
    float wander = noise3(vec3(ring * 0.7, up * 23.0)) - 0.5;
    float crack = smoothstep(0.3, 0.04, abs(noise3(vec3(ring * 1.1 + wander, up * 9.0)) * 2.0 - 1.0)) * fine;
    float band = fract(up * 26.0 + wander * 0.9);
    float rim = smoothstep(0.13, 0.03, abs(band - 0.5)) * smoothstep(0.42, 0.6, noise(ring * 0.5 + floor(up * 26.0) * 7.1)) * fine;
    float lenticel = smoothstep(0.72, 0.8, noise3(vec3(ring * 0.8 + 3.0, up * 190.0))) * near;
    float grain = noise3(vec3(ring * 1.9, up * 130.0));
    // Where a leaf or a twig once stood: a dark eye with a pale lip under it.
    float cell = floor(up * 11.0), round_to = mod(turn - 6.2832 * hash(vec2(cell, 5.0)) + 3.1416, 6.2832) - 3.1416;
    vec2 from = vec2(round_to * girth * 0.7, (fract(up * 11.0) - 0.5) / 11.0 * 1.5);
    float fallen = step(0.45, hash(vec2(cell, 9.0))) * fine;
    float scar = (1.0 - smoothstep(0.006, 0.009, length(from))) * fallen;
    float lip = (1.0 - smoothstep(0.002, 0.0035, abs(length(from) - 0.0095))) * step(from.y, 0.0) * fallen;
    float lichen = smoothstep(0.56, 0.68, noise3(vec3(ring * 0.45 + 9.0, up * 30.0))) * mix(0.6, smoothstep(0.35, 0.6, noise3(vec3(ring * 1.6, up * 110.0))), fine);
    float tone = noise(local.xz * 4.0 + 13.0);
    vec3 c = mix(vec3(0.24, 0.19, 0.145), vec3(0.45, 0.40, 0.32), tone) * (1.0 + 0.5 * (grain - 0.5) * fine);
    c *= (1.0 - 0.45 * crack) * (1.0 - 0.18 * rim);
    c = mix(c, vec3(0.56, 0.50, 0.40), 0.45 * lenticel + 0.3 * lip);
    c = mix(c, vec3(0.13, 0.095, 0.065), 0.8 * scar);
    c = mix(c, vec3(0.54, 0.57, 0.46), 0.5 * lichen);
    // Damp climbs it unevenly from the soil, mossy in places, and rain splashes earth on its foot.
    float climbed = (footing ? up + ${FOOT_TOP.toFixed(2)} : local.y) - 0.16 * (noise(ring * 1.3 + 5.0) - 0.5);
    float damp = 1.0 - smoothstep(0.04, 0.34, climbed);
    c = mix(c, vec3(0.2, 0.24, 0.1), 0.7 * damp * smoothstep(0.45, 0.75, noise3(vec3(ring * 0.9, up * 60.0))));
    c = mix(c, vec3(0.4, 0.3, 0.19), (1.0 - smoothstep(0.08, 0.22, climbed)) * smoothstep(0.3, 0.7, noise3(vec3(ring * 2.3, up * 70.0))));
    // Wet where it meets the heaped soil.
    if (footing) c *= 1.0 - 0.42 * (1.0 - smoothstep(0.05, 0.12, climbed));
    float height = 0.0012 * rim + 0.0007 * lenticel + (0.0006 * grain) * fine - 0.0022 * crack;
    vec3 dx = dFdx(ray), dy = dFdy(ray), own = normalize(cross(dx, dy));
    vec3 r1 = cross(dy, own), r2 = cross(own, dx);
    float det = dot(dx, r1);
    vec3 lit = normalize(abs(det) * n - sign(det) * (dFdx(height) * r1 + dFdy(height) * r2));
    // One side in the sun and the other well out of it.
    c *= mix(0.82, 1.0, 1.0 - damp) * (0.46 + 0.08 * lit.y + 0.72 * max(dot(lit, sun), 0.0));
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
#endif
  if (dye.a > 15.5) {
    vec3 smooth_ = n;
    vec2 edge = tileLip(ray, n, dye.a);
    vec3 c = detailed(dye.rgb, dye.a, spot, n);
    c = mix(c * edge.x, c * 1.18 + 0.03, edge.y);
    // The maps are read with the face's own normal, so the grain does not speckle the shadow.
    c *= lightOn(spot, n, dot(smooth_, sun) > 0.0 ? sunAt(spot, smooth_) : 0.0);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
  if (dye.a > 8.5) {
    vec3 c = surface(dye.rgb, dye.a, spot, n);
    c *= daylight(spot, n);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
  if (dye.a > 7.5) {
    // A lawn kept by the city, as those of Tabatinga are drawn on the ground: green in patches, yellower where it dries.
    float far = distance(spot, eye), grain = noise(spot.xz * 1.9);
    vec3 green = mix(vec3(0.27, 0.38, 0.13), vec3(0.40, 0.49, 0.20), 0.6 * noise(spot.xz / 19.0) + 0.4 * grain);
    green = mix(green, vec3(0.50, 0.47, 0.25), 0.25 + 0.5 * smoothstep(0.45, 0.85, noise(spot.xz / 23.0 + 40.0)));
    green *= 1.0 + 0.35 * exp(-far / 25.0) * (noise(spot.xz * vec2(31.0, 23.0)) - 0.5);
    green *= daylight(spot, n);
    color = vec4(hazed(shaded(green, spot, 0.26), spot), 1.0);
    return;
  }
#ifndef FLOOR
  if (dye.a > 5.5) {
    // Granite of the river bank, after photos of the mouth of the Tabatinga: gray brown, stained dark where rain runs down,
    // broken by long cracks along the bank, with a pale band of salt above a dark wet line.
    float above = emerged(spot);
    // Under the water the river is drawn instead: its own surface stands in depth there, and a rock deeper than it would show
    // only where that surface happens to stop.
    if (above < 0.0) discard;
    vec2 q = mod(spot.xz, 512.0);
    vec2 bq = q * 1.6;
    float e = 0.15;
    vec2 bump = vec2(noise(bq + vec2(e, 0.0)) - noise(bq - vec2(e, 0.0)), noise(bq + vec2(0.0, e)) - noise(bq - vec2(0.0, e))) / (2.0 * e);
    n = normalize(n - vec3(bump.x, 0.0, bump.y) * 0.10);
    float grain = mix(noise(q * 4.0 + spot.y * 2.0), 0.5, smoothstep(10.0, 40.0, distance(spot, eye)));
    // Base, stain and streak colors are sampled from those photos and raised for the light put on them below.
    vec3 c = mix(vec3(0.47, 0.42, 0.37), vec3(0.69, 0.59, 0.49), smoothstep(0.3, 0.7, noise(q * 0.15 + 4.0))) * (0.92 + 0.16 * grain);
    // Rain runs off the face slantwise, down and toward the sea. dye.yz is meters along and across; the warp keeps the
    // runs from being evenly spaced.
    float slant = dye.y - 1.6 * dye.z + 3.5 * noise(vec2(dye.y * 0.13, dye.z * 0.4));
    // Far off the marks would turn into stripes, so they give way to their average.
    float away = smoothstep(25.0, 90.0, distance(spot, eye));
    float blot = 0.65 * noise(vec2(slant * 0.14 + 3.0, dye.z * 0.35)) + 0.35 * noise(vec2(slant * 0.55, dye.z * 0.8 + 9.0));
    float stain = mix(smoothstep(0.63, 0.40, blot), 0.5, 0.8 * away) * mix(0.3, 1.0, smoothstep(0.5, 2.2, above));
    c = mix(c, vec3(0.15, 0.14, 0.14) * (0.85 + 0.3 * grain), 0.9 * stain);
    // A few thin pale runs, each coming and going along its length.
    float pale = smoothstep(0.57, 0.80, noise(vec2(slant * 0.85, dye.z * 0.1))) * smoothstep(0.30, 0.68, noise(vec2(slant * 0.23 + 17.0, dye.z * 0.6)));
    c = mix(c, vec3(0.90, 0.75, 0.57), 0.85 * pale * (1.0 - 0.75 * away));
    // Two long cracks along the bank, low on the face and halfway up, each broken here and there.
    float crack = 0.0;
    for (int k = 0; k < 2; k++) {
      float at = (k == 0 ? 1.0 : 2.7) + 0.5 * noise(vec2(dye.y * 0.08, float(k) * 9.0 + 1.0));
      crack = max(crack, smoothstep(0.05, 0.015, abs(dye.z - at)) * smoothstep(0.35, 0.55, noise(vec2(dye.y * 0.1, float(k) * 5.0 + 5.0))));
    }
    c *= 1.0 - 0.35 * crack * smoothstep(30.0, 12.0, distance(spot, eye));
    // At the foot a thin band of dark weed, and over it the rock bleached pale, both with ragged upper edges.
    float ragged = above + 0.22 * (noise(q * 0.9 + 11.0) - 0.5) + 0.05 * (noise(q * 3.0) - 0.5);
    float salt = smoothstep(0.08, 0.2, ragged) * smoothstep(0.75, 0.4, ragged);
    c = mix(c, vec3(0.68, 0.63, 0.51), 0.55 * salt);
    float wet = smoothstep(0.14, 0.06, ragged);
    c = mix(c, vec3(0.13, 0.13, 0.07), 0.75 * wet);
    // Over the crest, and wherever the bank is earth rather than rock, the forest floor: dark earth under fallen leaves, with
    // roots across it. The edge of the rock is ragged, and the face of an earth bank is crossed by roots and stones.
    float stone = clamp((dye.a - 6.0) / 0.98, 0.0, 1.0);
    float soil = smoothstep(-0.4, 0.4, dye.z + 2.0 - 11.0 * stone + 3.0 * (noise(vec2(dye.y * 0.3, dye.z * 0.6) + 3.0) - 0.5));
    float floor_ = max(smoothstep(${(LEDGE_SOIL - 0.6).toFixed(2)}, ${(LEDGE_SOIL + 0.2).toFixed(2)}, dye.z), soil);
    float roots = smoothstep(0.03, 0.0, abs(noise(q * vec2(0.9, 0.3) + 11.0) - 0.5)) * floor_;
    vec3 earth = mix(vec3(0.24, 0.18, 0.11), vec3(0.47, 0.37, 0.24), smoothstep(0.35, 0.7, noise(q * 1.4 + 2.0))) * (0.85 + 0.3 * grain);
    // Stones the river has bared in the earth bank, gray among the brown.
    earth = mix(earth, vec3(0.36, 0.34, 0.31) * (0.75 + 0.4 * grain), 0.85 * soil * smoothstep(0.70, 0.76, noise(q * 1.7 + 21.0)));
    c = mix(mix(c, earth, floor_), vec3(0.17, 0.12, 0.08), 0.7 * roots);
    // Ferns and seedlings in patches on the earth, kept off the low cut the river scours.
    vec3 leaves = mix(vec3(0.09, 0.13, 0.05), vec3(0.20, 0.26, 0.11), smoothstep(0.3, 0.75, noise(q * 0.9 + 7.0))) * (0.8 + 0.4 * grain);
    c = mix(c, leaves, soil * smoothstep(0.55, 0.72, noise(q * 0.45 + 17.0)) * smoothstep(0.6, 1.3, above));
    vec3 light = daylight(spot, n);
    vec3 look = normalize(spot - eye);
    // Wet rock shines.
    c = c * light + wet * 0.2 * pow(max(dot(reflect(look, n), sun), 0.0), 40.0);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
  if (dye.a > 3.5) {
    vec3 c = dye.a > 4.5 ? parking(dye.xy) : seafront(dye.xy, dye.z);
    c *= daylight(spot, n);
    color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
    return;
  }
  if (dye.a > 2.5) {
    // A pool: pale tiles seen through water that never quite rests.
    vec2 q = spot.xz;
    vec3 sight = normalize(spot - eye);
    // The floor is seen through the water, so it slides under the surface as the eye moves, and is darker where the sight goes far.
    float under = 1.25 / max(0.45, sqrt(1.0 - (1.0 - sight.y * sight.y) / 1.77));
    vec2 sunk = q + sight.xz * 0.75 * under + 0.10 * vec2(noise(q * 2.6 + time * 0.6), noise(q * 2.6 + 7.0 - time * 0.5));
    float pixel = max(fwidth(q.x), fwidth(q.y));
    vec2 joint = abs(fract(sunk / 0.45) - 0.5);
    float tiles = smoothstep(0.44, 0.49, max(joint.x, joint.y)) * smoothstep(0.12, 0.03, pixel);
    vec2 t = 0.05 * vec2(noise(q * 2.1 + time * 0.5), noise(q * 2.1 + 9.0 - time * 0.45)) - 0.025;
    float net = pow(1.0 - abs(noise(q * 1.6 + time * 0.22) - noise(q * 1.6 + 5.0 - time * 0.19)), 12.0);
    vec3 look = normalize(spot - eye), up = normalize(vec3(t.x, 1.0, t.y));
    vec3 pool = dye.rgb * (0.80 + 0.30 * net) * (1.0 - 0.16 * tiles) * (0.90 + 0.16 * noise(sunk * 0.45));
    pool *= mix(0.72, 1.0, sunAt(spot, vec3(0.0, 1.0, 0.0)));
    pool = mix(pool, haze, 0.7 * pow(1.0 - max(dot(-look, up), 0.0), 4.0)) + 0.5 * pow(max(dot(reflect(look, up), sun), 0.0), 160.0);
    color = vec4(hazed(shaded(pool, spot, 0.26), spot), 1.0);
    return;
  }
  vec3 c = dye.a > 0.5 ? mosaic(dye.xy, dye.a > 1.5) : dye.rgb * (0.97 + 0.04 * noise(vec2(spot.x + spot.z, spot.y) * 1.7));
#else
  vec3 c = dye.rgb * (0.97 + 0.04 * noise(vec2(spot.x + spot.z, spot.y) * 1.7));
#endif
  // Less sky reaches what looks down, and the ground gives some light back.
  c *= daylight(spot, n);
  color = vec4(hazed(shaded(c, spot, 0.26), spot), 1.0);
}`;

// Foam lying on the water around each boulder that stands in it.
export const COLLAR_VERTEX = `${CORNERS}${SWELL}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 body;
out vec3 spot;
out vec2 local;
flat out vec2 size;
flat out float wait;
void main() {
  float above = place.y + body.y - moment.z, below = moment.z - place.y + body.y;
  if (above < 0.1 || below < 0.1 || distance(place.xyz, eye) > 300.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // The cut of the rock at the waterline.
  size = body.xz * 0.88 * sqrt(max(0.05, 1.0 - pow((moment.z - place.y) / body.y, 2.0)));
  local = corner * (size + 5.0);
  vec2 turned = mat2(cos(place.w), sin(place.w), -sin(place.w), cos(place.w)) * local;
  vec2 lies = place.xz + turned;
  spot = vec3(lies.x, moment.z + 0.04 + seaLift(lies), lies.y);
  wait = arrivalAt(place.xz / span);
  gl_Position = seen(spot);
  gl_Position.z -= 0.0004 * gl_Position.w;
}`;

export const COLLAR_FRAGMENT = `${COMMON}${SWELL}
in vec3 spot;
in vec2 local;
flat in vec2 size;
flat in float wait;
out vec4 color;
void main() {
  float off = (length(local / size) - 1.0) * min(size.x, size.y);
  if (off > 4.9 || off < -2.5) discard;
  float since = fract(crestsBy(wait, spot.xz, 1.0)), high = groupAt(spot.xz);
  float lace = 1.0 - 2.4 * abs(noise(spot.xz * 1.3 + noise(spot.xz * 0.6 + time * 0.1) * 2.5) - 0.5) - 1.1 * abs(noise(spot.xz * 3.1 + 7.0) - 0.5);
  float ring = 4.2 * (1.0 - exp(-2.2 * since));
  float foam = smoothstep(0.9, 0.0, off) * 0.55 + smoothstep(ring + 0.5, ring - 0.4, off) * exp(-max(ring - off, 0.0) * 0.5) * exp(-2.2 * since) * high * 1.2;
  foam *= smoothstep(0.15, 0.85, lace + 0.25) * smoothstep(4.9, 3.6, off) * smoothstep(300.0, 220.0, distance(spot, eye)) * smoothstep(1.5, -1.5, bankAt(spot.xz / span).x);
  color = vec4(hazed(shaded(vec3(0.93, 0.95, 0.95), spot, 0.12), spot), min(foam, 0.9) * swell);
}`;

// Spray. Every crest that meets the rock throws drops up and back to sea, higher where it meets it head on.
export const SPRAY_VERTEX = `${CORNERS}${SWELL}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec4 place;
out vec3 spot;
out vec2 card;
out float fade;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec2 uv = place.xy / span, e = 1.0 / cells;
  float turns = crestsBy(arrivalAt(uv), place.xy, 1.0), wave = floor(turns), n = corner.z;
  if (swell < 1.0 || fract(turns) > 0.3 || distance(place.xy, eye.xz) > 450.0) return;
  vec2 seaward = vec2(cos(place.z), sin(place.z)), along = vec2(-seaward.y, seaward.x);
  vec2 run = normalize(vec2(arrivalAt(uv + vec2(e.x, 0.0)) - arrivalAt(uv - vec2(e.x, 0.0)), arrivalAt(uv + vec2(0.0, e.y)) - arrivalAt(uv - vec2(0.0, e.y))) + 1e-5);
  vec4 luck = vec4(hash(vec2(n, place.w * 91.0 + wave)), hash(vec2(n + 31.0, place.w * 57.0 + wave)), hash(vec2(n + 67.0, place.w * 23.0 + wave)), hash(vec2(place.w * 400.0, wave)));
  float power = groupAt(place.xy) * (0.55 + 0.6 * max(0.0, dot(run, -seaward))) * (0.55 + 0.75 * luck.w);
  float s = fract(turns) * float(${PERIOD}) - 0.45 * luck.z * luck.z, rise = (2.8 + 6.4 * luck.x * luck.x) * power;
  float last = 2.0 * rise / 9.8 + 0.35;
  if (power < 0.28 || s < 0.0 || s > last) return;
  bool mist = n < 14.0;
  float drag = (1.0 - exp(-1.3 * s)) / 1.3;
  vec2 drift = seaward * (1.0 + (0.4 + 2.2 * luck.y) * drag * power * 1.4) + along * ((luck.z - 0.5) * 7.0 + (luck.y - 0.5) * 2.5 * drag) + WIND * 0.8 * s * float(mist);
  float y = moment.z + 0.2 + rise * s - 4.9 * s * s * (mist ? 0.75 : 1.0);
  if (y < moment.z - 0.2) return;
  vec3 at = vec3(place.x + drift.x, y, place.y + drift.y);
  float far = distance(at, eye);
  if (far > 450.0) return;
  float size = mist ? (0.35 + 0.5 * luck.y) * (0.6 + 1.5 * s) * (0.6 + power) : max(0.035 + 0.06 * luck.y, far * 0.0009);
  vec3 look = normalize(at - eye), right = normalize(cross(look, vec3(0.0, 1.0, 0.0))), up = cross(right, look);
  spot = at + right * corner.x * size + up * corner.y * size * (mist ? 1.0 : 1.9);
  card = corner.xy;
  fade = (mist ? 0.36 : 0.9) * smoothstep(last, last * 0.45, s) * smoothstep(450.0, 300.0, far);
  gl_Position = seen(spot);
}`;

export const SPRAY_FRAGMENT = `${COMMON}
in vec3 spot;
in vec2 card;
in float fade;
out vec4 color;
void main() {
  float edge = length(card) + 0.5 * (noise(spot.xy * 4.0 + spot.z * 4.0) - 0.5);
  color = vec4(hazed(vec3(0.95, 0.97, 0.98), spot), fade * smoothstep(1.0, 0.25, edge));
}`;

// The water around a moored boat: its dark reflection, rings it sends out as it rocks, and the crest breaking on its side.
export const WAKE_VERTEX = `${CORNERS}${SWELL}${AFLOAT}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 thing;
uniform float kind;
out vec3 spot;
out vec2 local;
flat out vec2 size;
flat out vec2 comes;
flat out vec3 ride;
flat out float since;
flat out float luck;
void main() {
  luck = thing.z;
  size = hullOf(kind, luck);
  float turn = thing.w + 0.14 * sin(time * 0.11 + luck * 20.0);
  ride = rideOf(thing.xy, turn, kind, luck, since);
  local = corner * (size + 7.0);
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  comes = -(runAt(thing.xy / span) * spin);
  vec2 p = thing.xy + spin * local;
  spot = vec3(p.x, moment.z + 0.03 + seaLift(p), p.y);
  gl_Position = seen(spot);
  gl_Position.z -= 0.0003 * gl_Position.w;
  if (distance(spot, eye) > 420.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const WAKE_FRAGMENT = `${COMMON}${SWELL}
in vec3 spot;
in vec2 local;
flat in vec2 size;
flat in vec2 comes;
flat in vec3 ride;
flat in float since;
flat in float luck;
out vec4 color;
void main() {
  // The outline narrows from the middle to the bow.
  float t = clamp(local.x / size.x, -1.0, 1.0), wide = size.y * (t > -0.1 ? sqrt(max(0.0, 1.0 - pow((t + 0.1) / 1.1, 2.0))) : 1.0);
  vec2 over = vec2(max(abs(local.x) - size.x, 0.0), max(abs(local.y) - wide, 0.0));
  float off = length(over);
  if (off > 6.8) discard;
  vec2 side = normalize(vec2(local.x * size.y / size.x, local.y) + 1e-4);
  float facing = max(0.0, dot(side, normalize(comes))), lee = 1.0 - facing;
  float rough = noise(spot.xz * 2.3 + time * 0.3), lace = 1.0 - 2.2 * abs(noise(spot.xz * 1.9 + noise(spot.xz * 0.9 + time * 0.12) * 2.5) - 0.5) - 1.0 * abs(noise(spot.xz * 4.7 + 7.0) - 0.5);
  float fade = smoothstep(420.0, 260.0, distance(spot, eye)) * swell;
  // The crest piles up on the side it comes from, then runs along the hull.
  float hit = exp(-since * 5.0) + 0.35 * exp(-(1.0 - since) * 14.0);
  float reach = 0.22 + (0.5 + 1.5 * facing) * hit * groupAt(spot.xz);
  float foam = smoothstep(reach, reach * 0.25, off + 0.35 * (rough - 0.5)) * smoothstep(0.15, 0.8, lace + 0.15 + 0.35 * hit) * (0.35 + 0.65 * max(facing * hit, 0.35));
  float far = 6.5 * (1.0 - exp(-1.8 * since));
  foam = max(foam, 0.55 * smoothstep(0.7, 0.0, abs(off - far)) * exp(-since * 3.2) * smoothstep(0.3, 0.9, lace) * (0.4 + 0.6 * facing));
  float rings = sin(off * 5.2 - time * 4.2 + luck * 60.0) * exp(-off * 0.55) * (0.35 + 6.0 * abs(ride.z));
  float dark = 0.50 * smoothstep(1.5, 0.0, off) * (0.6 + 0.4 * lee);
  float shade = clamp(dark - 0.22 * rings, 0.0, 0.6), bright = clamp(0.22 * rings, 0.0, 0.25);
  vec3 c = mix(vec3(0.03, 0.13, 0.13), vec3(0.62, 0.78, 0.77), bright / max(bright + shade, 0.001));
  float a = max(shade, bright);
  float whole = max(a, foam);
  color = vec4(hazed(shaded(mix(c, vec3(0.95, 0.97, 0.97), foam / max(whole, 0.001) * step(0.001, foam)), spot, 0.12), spot), whole * fade);
}`;

// Walls and hedges of the gated communities, which follow the ground from one end to the other.
export const WALL_VERTEX = `${CORNERS}
layout(location = 0) in vec4 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec4 trait;
out vec3 spot;
out vec3 facing;
out vec2 face;
flat out vec3 kind;
void main() {
  vec2 a = ends.xy * span, b = ends.zw * span;
  float size = max(distance(a, b), 0.01), tall = trait.z / 100.0;
  vec2 along = (b - a) / size, across = vec2(-along.y, along.x);
  bool hedge = trait.x > 0.5 && trait.x < 1.5;
  float thick = hedge ? corner.w * 5.0 : corner.w, at = corner.x * size + corner.y;
  // The posts of the painted wall hardly stand out of it.
  if (trait.x > 1.5 && abs(corner.w) > 0.18) thick = sign(corner.w) * 0.1;
  // A hedge has no posts.
  bool razor = corner.z > 1.5;
  if (moment.x < trait.y || (hedge && abs(corner.w) > 0.18) || (razor && abs(trait.x - 2.0) > 0.5)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float up = corner.z < 0.0 ? -1.0 : razor ? tall + corner.z - 2.0 : corner.z * tall;
  vec2 p = a + along * at + across * thick;
  float base = heightAt(a + along * clamp(at, 0.0, size));
  spot = vec3(p.x, base + up + (hedge && corner.z >= 0.0 ? 0.25 * (noise(p * 1.7) - 0.5) : 0.0), p.y);
  facing = vec3(across.x, 0.0, across.y);
  face = vec2(at, up);
  kind = vec3(trait.x, trait.w, tall);
  gl_Position = seen(spot);
}`;

export const WALL_FRAGMENT = `${COMMON}${MATERIALS}
in vec3 spot;
in vec3 facing;
in vec2 face;
flat in vec3 kind;
out vec4 color;
void main() {
  float above = face.y - kind.z;
  // The razor wire is too thin to shade anything.
  if (thrown > 0.0) {
    if (above > 0.06) discard;
    color = vec4(0.0);
    return;
  }
  if (above > 0.06) {
    // Razor wire in coils some 50 cm across, a loop every 22 cm, as on the photos of the east side. Each wire is too thin
    // for a pixel past a few meters, so a pixel keeps it by chance, as often as the wire would cover it.
    float wire = 1.0, width = max(fwidth(face.x), fwidth(face.y));
    for (float k = -2.0; k <= 2.0; k += 1.0) {
      float loop = floor(face.x / 0.22) + k;
      vec2 d = vec2(face.x - loop * 0.22 - 0.11 + 0.05 * sin(loop * 7.1), above - 0.3);
      wire = min(wire, abs(length(d * vec2(1.0, 1.0 + 0.15 * sin(loop * 3.7))) - 0.25));
    }
    // Steel arms lean along the wall every 2.5 m and carry the coil.
    float lean = clamp(dot(vec2(mod(face.x, 2.5) - 1.0, above), vec2(0.3, 0.55)) / 0.3925, 0.0, 1.0);
    float arm = length(vec2(mod(face.x, 2.5) - 1.0, above) - lean * vec2(0.3, 0.55)) - 0.012;
    float cover = clamp(0.009 / max(width, 0.009), 0.0, 1.0) * (1.0 - smoothstep(0.0045, 0.0045 + width, wire));
    cover = max(cover, clamp(0.024 / max(width, 0.024), 0.0, 1.0) * (1.0 - smoothstep(0.0, width, arm)));
    if (hash(floor(gl_FragCoord.xy) + fract(face.x)) > cover) discard;
    color = vec4(hazed(shaded(vec3(0.34, 0.35, 0.35), spot, 0.3), spot), 1.0);
    return;
  }
  vec3 look = normalize(eye - spot), n = normalize(cross(dFdx(spot), dFdy(spot)));
  if (dot(n, look) < 0.0) n = -n;
  float fine = 1.0 - smoothstep(0.03, 0.3, length(fwidth(spot)));
  vec3 c;
  if (kind.x > 0.5 && kind.x < 1.5) {
    float leaf = noise(spot.xz * 3.0 + spot.y * 2.0) * 0.5 + noise(vec2(spot.x + spot.z, spot.y) * 9.0) * 0.5 * fine + 0.25 * (1.0 - fine);
    c = mix(vec3(0.09, 0.16, 0.06), vec3(0.27, 0.39, 0.14), leaf) * (0.55 + 0.45 * smoothstep(0.0, 1.8, face.y));
    n = normalize(n + 0.9 * fine * (vec3(noise(spot.xy * 7.0), noise(spot.yz * 7.0 + 3.0), noise(spot.xz * 7.0 + 5.0)) - 0.5));
  } else {
    float tone = hash(vec2(kind.y, 3.0));
    c = tone < 0.5 ? vec3(0.83, 0.80, 0.73) : tone < 0.8 ? vec3(0.80, 0.72, 0.58) : vec3(0.74, 0.74, 0.72);
    if (kind.x > 1.5) {
      // Dark gray green over concrete blocks, 40 by 20 cm, the paint thinning in the joints. Sampled from the photos of the east
      // side in the shade and from the green of the beach gate in the sun.
      c = vec3(0.23, 0.28, 0.245);
#ifdef PLAIN
      float course = floor(face.y / 0.2), joint = max(abs(fract(face.y / 0.2) - 0.5), abs(fract(face.x / 0.4 + 0.5 * course) - 0.5));
      c *= 1.0 - 0.2 * fine * smoothstep(0.45, 0.49, joint) * step(0.0, face.y);
#endif
    }
#ifdef PLAIN
    // Rain runs down from the top and the earth splashes the foot.
    float drip = noise(vec2(spot.x + spot.z, 0.0) * 1.9) * smoothstep(0.6, 2.5, face.y);
    c *= 1.0 - 0.26 * smoothstep(0.45, 0.9, drip) - 0.22 * smoothstep(0.55, 0.0, face.y + 0.3 * noise(spot.xz * 1.5));
    c *= 0.95 + 0.10 * noise(spot.xz * 6.0 + spot.y * 6.0) * fine;
#else
    vec3 along = vec3(facing.z, 0.0, -facing.x);
    // Painted blocks show their courses; the plastered walls are smooth.
    c *= kind.x > 1.5 ? mix(vec3(1.0), matter(${KINDS.block}, face, along, vec3(0.0, 1.0, 0.0), n).rgb, 0.4) : vec3(1.0 + 0.025 * finishedOnce(face, along, n, 0.7));
    c = weather(c, face.x, face.y, kind.z, hash(vec2(kind.y, 7.0)));
#endif
  }
  color = vec4(hazed(shaded(c * daylight(spot, n), spot, 0.26), spot), 1.0);
}`;
