// The middle of the flat at the mouth of the Rio Tabatinga, which the drainage streaks are laid around.
export const MOUTH_FLAT = { lon: -45.27697, lat: -23.57802 };

// The colors are read from the photos taken in a neutral light (tabatinga-2, tabatinga-9, tabatinga-11 and the drone videos):
// those of the late sun (tabatinga-1, tabatinga-10, rio-tabatinga-1) run much warmer and are left out.
export const SAND = `
uniform vec2 mouth;
const vec3 SAND_DRY = vec3(0.732, 0.687, 0.595);
const vec3 SAND_DAMP = vec3(0.585, 0.545, 0.490);
const vec3 SAND_SOAKED = vec3(0.478, 0.443, 0.395);
// Where the falling tide drained, broad damp streaks run side by side: down the flat at its head, turning west along the river
// lower down, as Esri World Imagery shows on one day and the photos show from the sand. One frame bent over the whole flat keeps
// them parallel. They move with every tide, so their places are drawn by lot.
float streaks(vec2 w) {
  vec2 q = w - mouth;
  float reach = 1.0 - smoothstep(95.0, 160.0, length(q));
  if (reach <= 0.0) return 0.0;
  float along = dot(q, vec2(-0.45, 0.89));
  float across = dot(q, vec2(0.89, 0.45)) + 0.006 * along * along + 7.0 * (noise(w / 31.0) - 0.5);
  float wide = 0.65 * noise(vec2(across / 8.0, along / 60.0)) + 0.35 * noise(vec2(across / 4.3 + 19.0, along / 39.0 + 7.0));
  // Each dies out somewhere along its way.
  return reach * smoothstep(0.47, 0.76, wide) * smoothstep(0.22, 0.62, noise(vec2(across / 17.0 + 31.0, along / 34.0)));
}
// Ripple marks a hand or two apart, broken into short crescents. Two fixed grains, taking turns over some tens of meters: the shore
// map jumps by the mouth, so a direction read from it would cut the ripples along straight lines.
float ripplesAlong(vec2 w, float angle) {
  vec2 along = vec2(cos(angle), sin(angle));
  // The noise in the phase pulls the crests closer here and apart there.
  return sin(dot(w - mouth, along) * 22.0 + 16.0 * noise(w * 0.55 + angle * 11.0) + 6.0 * noise(w * 1.9));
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
    float line = streaks(w) * firm;
    sand = mix(sand, SAND_SOAKED * 0.92, 0.85 * line);
    // Low on the flat, sheets of water stay behind in the shallowest hollows.
    float pool = low * (1.0 - smoothstep(14.0, 34.0, edge)) * smoothstep(0.36, 0.82, 0.55 * noise(w / 21.0 + 57.0) + 0.3 * noise(w / 6.0 + 71.0) + 0.15 * noise(w / 1.6));
    sand = mix(sand, SAND_SOAKED, 0.45 * pool);
    soaked = max(soaked, max(line * 0.35, pool));
    float close = firm * (1.0 - pool) * smoothstep(0.09, 0.025, footprint) * exp(-far / 35.0);
    if (close > 0.0) sand *= 1.0 + 0.085 * close * ripples(w) * smoothstep(0.3, 0.6, noise(w / 3.5 + 13.0)) * (0.3 + 0.7 * noise(w * 0.8 + 29.0));
  }
  sand = mix(sand, SAND_SOAKED, band);
  gloss = damp * max(1.0 - smoothstep(2.0, 11.0, edge), 0.8 * smoothstep(0.2, 1.0, soaked));
  return mix(dry, sand, damp);
}
// What the film of water on the sand gives back: the sky, or the woods and hills that stand in the way of the mirrored ray.
vec3 mirrored(vec3 p, vec3 look, float gloss) {
  vec3 up = vec3(look.x, -look.y, look.z);
  vec3 sky = mix(haze * 0.97, zenith, clamp(up.y * 1.6, 0.0, 1.0));
  vec2 out2 = up.xz / max(length(up.xz), 1e-4);
  float climb = up.y / max(length(up.xz), 1e-4);
  float wall = wooded(groundAt((p.xz + out2 * 30.0) / span, vec2(0.0), vec2(0.0))) * smoothstep(0.45, 0.1, climb);
  float hill = max(smoothstep(-10.0, 24.0, heightAt(p.xz + out2 * 160.0) - p.y - climb * 160.0), smoothstep(-20.0, 60.0, heightAt(p.xz + out2 * 520.0) - p.y - climb * 520.0));
  // Sand is a poor mirror: the woods come back only as a faint shade, and only where the film is thickest.
  float shade = max(wall, hill * 0.85) * smoothstep(0.5, 0.95, gloss) * (0.3 + 0.2 * noise(out2 * 40.0 + up.y * 90.0));
  return mix(sky, vec3(0.20, 0.26, 0.21), shade);
}
`;
