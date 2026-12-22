// The drainage veins of the flat at the mouth of the Rio Tabatinga, as one day's Esri World Imagery shows them: they move with every
// tide, so their place is a reconstruction. Meters east and south of VEINS_ORIGIN, from the head of each vein down to its end.
export const VEINS_ORIGIN = { lon: -45.2801514, lat: -23.5765743 };
export const VEINS_REACH = { east: 420, south: 260 };
// Width is the half width in meters at the widest, shade how dark from 0 to 1.
export const VEINS = [
  { width: 1.9, shade: 1.0, path: [[307, 147], [303, 157], [297, 169], [295, 187]] },
  { width: 1.6, shade: 0.9, path: [[320, 149], [313, 160], [308, 173], [304, 188]] },
  { width: 1.4, shade: 0.7, path: [[369, 118], [355, 134], [342, 139], [328, 157], [323, 175], [318, 196], [322, 215], [329, 229]] },
  { width: 1.3, shade: 0.55, path: [[306, 48], [321, 64], [328, 75], [332, 87]] },
  { width: 2.6, shade: 0.35, path: [[371, 116], [374, 131], [365, 147], [345, 164], [332, 184], [327, 193]] },
  { width: 2.2, shade: 0.3, path: [[350, 103], [339, 128], [323, 140], [314, 157]] },
  { width: 1.1, shade: 0.4, path: [[336, 99], [318, 108], [305, 125], [293, 133]] },
  { width: 1.0, shade: 0.35, path: [[288, 172], [279, 190], [281, 209], [272, 226]] },
  { width: 1.0, shade: 0.45, path: [[322, 215], [310, 224], [296, 226], [281, 236]] },
  // Threads that run down to the river and the sea, after tabatinga-1 and tabatinga-3, placed by eye.
  { width: 0.8, shade: 0.6, path: [[352, 190], [335, 203], [314, 207], [291, 212], [272, 209]] },
  { width: 0.6, shade: 0.5, path: [[340, 209], [322, 217], [301, 217], [284, 222]] },
  { width: 0.6, shade: 0.5, path: [[318, 189], [301, 199], [283, 200], [266, 195]] },
];

const segments = VEINS.flatMap(({ path, width, shade }) => path.slice(1).map((end, i) => {
  // A vein starts as a thread, swells and thins out again.
  const taper = (k) => width * (0.35 + 0.65 * Math.sin((Math.PI * (k + 0.6)) / (path.length + 0.2)));
  return `vein(q, vec2(${path[i][0]}.0, ${path[i][1]}.0), vec2(${end[0]}.0, ${end[1]}.0), ${taper(i).toFixed(2)}, ${taper(i + 1).toFixed(2)}, ${shade.toFixed(2)})`;
}));

// The colors are read from the photos taken in a neutral light (tabatinga-2, tabatinga-9, tabatinga-11 and the drone videos):
// those of the late sun (tabatinga-1, tabatinga-10, rio-tabatinga-1) run much warmer and are left out.
export const SAND = `
uniform vec2 mouth;
const vec3 SAND_DRY = vec3(0.742, 0.680, 0.602);
const vec3 SAND_DAMP = vec3(0.585, 0.545, 0.490);
const vec3 SAND_SOAKED = vec3(0.478, 0.443, 0.395);
float vein(vec2 q, vec2 a, vec2 b, float from, float to, float shade) {
  vec2 ab = b - a;
  float t = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
  float d = length(q - a - ab * t) / mix(from, to, t);
  // A faint wet margin around a darker thread.
  return shade * (0.45 * (1.0 - smoothstep(0.4, 2.2, d)) + 0.55 * (1.0 - smoothstep(0.1, 0.8, d)));
}
float mouthVeins(vec2 w) {
  vec2 q = w - mouth;
  if (q != clamp(q, vec2(0.0), vec2(${VEINS_REACH.east}.0, ${VEINS_REACH.south}.0))) return 0.0;
  q += 9.0 * vec2(noise(w / 13.0) - 0.5, noise(w / 13.0 + 31.0) - 0.5) + 2.6 * vec2(noise(w / 2.7) - 0.5, noise(w / 2.7 + 5.0) - 0.5);
  float v = 0.0;
  ${segments.map((s) => `v = max(v, ${s});`).join('\n  ')}
  // The dark stands in streaks within a vein, not as one band.
  return v * (0.35 + 0.65 * noise(w / 6.0 + 9.0)) * (0.7 + 0.6 * noise(w * vec2(0.9, 0.7)));
}
// Ripple marks some 25 cm apart, broken into short crescents. Two fixed grains, taking turns over some tens of meters: the shore
// map jumps by the mouth, so a direction read from it would cut the ripples along straight lines.
float ripplesAlong(vec2 w, float angle) {
  vec2 along = vec2(cos(angle), sin(angle));
  return sin(dot(w - mouth, along) * 25.0 + 7.0 * noise(w * 1.3 + angle * 11.0) + 3.0 * noise(w * 3.4));
}
float ripples(vec2 w) {
  return mix(ripplesAlong(w, 2.9), ripplesAlong(w, 2.2), smoothstep(0.35, 0.65, noise(w / 23.0 + 41.0)));
}
// Prints of bare feet on dry sand: at most one to a square of 0.6 m, long, turned by lot. Returns how much lighter or darker the
// sand is there: a hollow, shaded on the side toward the sun and lit on the far one.
float footprints(vec2 w) {
  vec2 cell = floor(w / 0.6);
  if (hash(cell + 7.0) < 0.4) return 0.0;
  vec2 q = w - (cell + 0.3 + 0.4 * vec2(hash(cell), hash(cell + 19.0))) * 0.6;
  float a = 6.2831853 * hash(cell + 43.0);
  vec2 toe = vec2(cos(a), sin(a));
  float r = length(vec2(dot(q, toe) / 0.19, dot(q, vec2(-toe.y, toe.x)) / 0.08));
  float slope = dot(q, normalize(sun.xz + 1e-4)) / 0.1;
  return (1.0 - smoothstep(0.7, 1.25, r)) * (clamp(slope, 0.0, 1.0) * -0.2 + clamp(-slope, 0.0, 1.0) * 0.14 - 0.09);
}
// The color of the sand before the light. wet is 1 where the tide comes and goes; gloss comes out as how much of a film of water
// lies on it; pale as how far the color may stay above what the light is held to elsewhere.
vec3 beachSand(vec2 w, vec3 bank, float wet, float grain, float far, out float gloss, out float pale) {
  // Meters of sand to a pixel, from the height of the eye: the derivatives jump from one triangle of the ground to the next.
  float footprint = far * 0.0012 / sqrt(clamp((eye.y - surfaceAt(w)) / max(far, 1.0), 0.02, 1.0));
  float edge = bank.x + 4.0 * (noise(w / 9.0) - 0.5);
  // By the water a band of smooth wet sand, on every beach.
  float band = (1.0 - smoothstep(5.0, 10.0, edge)) * smoothstep(0.55, 0.75, bank.z);
  float damp = max(wet, band);
  gloss = 0.0;
  pale = 1.0 - damp;
  float fine = exp(-far / 60.0);
  vec3 dry = SAND_DRY * (0.95 + 0.1 * grain);
  if (pale > 0.0) {
    // Trodden sand is mottled with shallow hollows; up close each print shows.
    float near = smoothstep(75.0, 35.0, far) * step(1979.0, moment.x) * step(moment.y, 0.0) * smoothstep(9.0, 16.0, bank.x) * smoothstep(0.09, 0.03, footprint);
    if (near > 0.0) dry *= 1.0 + footprints(w) * near;
    dry *= 1.0 + 0.09 * fine * smoothstep(0.5, 0.1, footprint) * (noise(w * 1.7) - 0.5);
  }
  if (damp <= 0.0) return dry;
  float soaked = 0.0;
  vec3 sand = SAND_DAMP * (0.96 + 0.05 * grain + 0.06 * noise(w / 31.0));
  if (bank.z > 0.5) {
    // The tide map ends in straight runs of its pixels: what is drawn on the sand fades out over a wider and ragged margin.
    float firm = smoothstep(0.55, 0.95, bank.z + 0.25 * (noise(w / 7.0) - 0.5)) * (1.0 - band);
    float low = wet * (1.0 - band);
    float line = mouthVeins(w) * firm;
    sand = mix(sand, SAND_SOAKED * 0.80, min(1.0, line * 1.2));
    // Low on the flat, sheets of water stay behind in the shallowest hollows.
    float pool = low * (1.0 - smoothstep(14.0, 34.0, edge)) * smoothstep(0.36, 0.82, 0.55 * noise(w / 21.0 + 57.0) + 0.3 * noise(w / 6.0 + 71.0) + 0.15 * noise(w / 1.6));
    sand = mix(sand, SAND_SOAKED, 0.45 * pool);
    soaked = max(soaked, max(line * 0.8, pool));
    float close = firm * (1.0 - pool) * smoothstep(0.09, 0.025, footprint) * exp(-far / 35.0);
    if (close > 0.0) sand *= 1.0 + 0.10 * close * ripples(w) * smoothstep(0.3, 0.55, noise(w / 3.5 + 13.0));
  }
  sand = mix(sand, SAND_SOAKED, band);
  gloss = damp * max(1.0 - smoothstep(2.0, 11.0, edge), 0.8 * smoothstep(0.2, 1.0, soaked));
  return mix(dry, sand, damp);
}
// What the film of water on the sand gives back: the sky, or the woods and hills that stand in the way of the mirrored ray.
vec3 mirrored(vec3 p, vec3 look) {
  vec3 up = vec3(look.x, -look.y, look.z);
  vec3 sky = mix(haze * 0.97, zenith, clamp(up.y * 1.6, 0.0, 1.0));
  vec2 out2 = up.xz / max(length(up.xz), 1e-4);
  float climb = up.y / max(length(up.xz), 1e-4);
  float wall = wooded(groundAt((p.xz + out2 * 30.0) / span, vec2(0.0), vec2(0.0))) * smoothstep(0.36, 0.2, climb);
  float hill = max(smoothstep(-3.0, 8.0, heightAt(p.xz + out2 * 160.0) - p.y - climb * 160.0), smoothstep(-5.0, 20.0, heightAt(p.xz + out2 * 520.0) - p.y - climb * 520.0));
  // Leaves and ripples break up what the woods give back.
  float leaves = noise(out2 * 40.0 + up.y * 90.0);
  return mix(sky, mix(vec3(0.09, 0.13, 0.08), vec3(0.18, 0.23, 0.14), leaves), max(wall, hill * 0.85) * (0.6 + 0.4 * leaves));
}
`;
