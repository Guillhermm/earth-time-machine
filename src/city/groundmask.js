// The sun and the darkening at the foot of things on the ground, read once into two pictures seen from above, one close
// around the eye and one far, and fetched by the ground from then on: the sun does not move and the ground's height is known.
// Texture units of the two pictures, after the sun maps'.
export const MASK_UNIT = 15;
// Half the side of each, in meters: about 5 cm and 1 m to a texel. The close one holds sun and contact, the far one sun.
export const MASK_REACH = [51.2, 512];
const STRIPS = 16;
// Texels of a first, rough drawing after a jump, done whole in one frame and refined over the next ones.
export const COARSE = 256;
// Milliseconds a picture takes to come in where there was none.
export const MASK_FADE = 300;

export const maskSides = (light) => (light > 1 ? [1, 1] : light ? [1024, 512] : [2048, 1024]);

// Where each picture is centered for an eye: in steps of a quarter of its half side, whole texels, so it does not shimmer.
export const maskCenter = (eye, half) => [eye[0], eye[2]].map((v) => Math.round(v / (half / 4)) * (half / 4) + 0);

export const createGroundMask = (gl, light = 0) => {
  const sides = maskSides(light);
  const frame = gl.createFramebuffer();
  // A picture that cannot be drawn to is not kept: half the size is tried, and failing that there is none, and the ground
  // it would have covered stands in full sun.
  const make = (side, format) => {
    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
    // Two pages: one is read while the other is drawn.
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, format, side, side, 2);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v));
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, map, 0, 0);
    const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (whole) return { map, side };
    gl.deleteTexture(map);
    return null;
  };
  const ranges = MASK_REACH.map((half, r) => {
    gl.activeTexture(gl.TEXTURE0 + MASK_UNIT + r);
    const format = r ? gl.R8 : gl.RG8;
    const made = sides[r] > 1 ? make(sides[r], format) ?? make(sides[r] / 2, format) : null;
    return { half, side: made?.side ?? 0, map: made?.map, front: null, job: null, since: null, shown: 0 };
  });
  gl.activeTexture(gl.TEXTURE0);
  const at2 = new Float32Array(8);
  const page = new Float32Array(4);

  const strip = (range, paint) => {
    const { job, half, map } = range;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, map, 0, job.page);
    gl.viewport(0, 0, job.side, job.side);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, job.strip * (job.side / job.strips), job.side, job.side / job.strips);
    gl.disable(gl.DEPTH_TEST);
    paint([job.center[0] - half, job.center[1] - half, (2 * half) / job.side]);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    job.strip += 1;
    if (job.strip === job.strips) { range.front = job; range.job = null; }
  };

  // paint draws the whole of the given region, [x, z, meters to a texel]. When there is no picture yet, the eye has jumped
  // off it or the time is another, a rough one is drawn at once; the fine one follows a strip a frame, the close one first.
  // A change of the sun maps alone (marks) only redraws by strips. With no marks the maps are not ready, and nothing is
  // drawn. A picture of another time is not shown at all, and one that comes to be shown fades in from now.
  const update = (eye, time, marks, lit, paint, now = 0) => {
    let spent = false;
    const away = (of, half) => Math.max(Math.abs(of.center[0] - eye[0]), Math.abs(of.center[1] - eye[2])) > half / 2;
    ranges.forEach((range) => {
      const { half, side } = range;
      if (lit && side && marks !== null) {
        const { front } = range;
        const center = maskCenter(eye, half);
        const key = `${center} ${time} ${marks}`;
        const turned = front ? 1 - front.page : 0;
        if (!front || front.time !== time || away(front, half)) {
          range.job = { key, time, center, page: turned, side: Math.min(COARSE, side), strip: 0, strips: 1 };
          strip(range, paint);
        } else {
          // A drawing under way is finished before the next begins: the maps are redrawn oftener than it takes, when walking.
          if (!range.job && (front.key !== key || front.side !== side)) range.job = { key, time, center, page: turned, side, strip: 0, strips: STRIPS };
          if (range.job && !spent) { spent = true; strip(range, paint); }
        }
      }
      const { front } = range;
      const shows = lit && front !== null && front.time === time && !away(front, half);
      range.since = shows ? range.since ?? now : null;
      range.shown = shows ? Math.min(1, (now - range.since) / MASK_FADE) : 0;
    });
  };

  const upload = (at) => {
    ranges.forEach(({ front, half, side, shown }, r) => {
      at2.set(front ? [front.center[0] - half, front.center[1] - half, 1 / (2 * half), shown] : [0, 0, 0, 0], r * 4);
      page[r] = front?.page ?? 0;
      page[r + 2] = front ? front.side / side : 1;
    });
    gl.uniform1i(at('maskNear'), MASK_UNIT);
    gl.uniform1i(at('maskFar'), MASK_UNIT + 1);
    gl.uniform4fv(at('maskAt'), at2);
    gl.uniform4fv(at('maskPage'), page);
  };
  return { update, upload };
};

// The mask is where the sun is read with many taps and contact with the footprint map, since it is read off once.
const FULL_SUN = `float sunAt(vec3 p, vec3 n) {
  float side = float(textureSize(lampMaps, 0).x);
  float sum = 0.0, left = 1.0, slant = 1.0 - clamp(dot(n, sun), 0.0, 1.0);
  for (int i = 0; i < 3; i++) {
    if (lampOn[i] <= 0.0) continue;
    // A surface is read a little off itself so as not to shade itself: more where the sun grazes it, and never far.
    float off = min(lampTexel[i], 0.25);
    vec3 s = (lamps[i] * vec4(p + n * off * (0.4 + slant) + sun * off * 0.2, 1.0)).xyz * 0.5 + 0.5;
    vec2 m = min(s.xy, 1.0 - s.xy);
    if (min(m.x, m.y) < 0.02 || s.z >= 1.0) continue;
    float here = left * lampOn[i] * smoothstep(0.02, 0.14, min(m.x, m.y));
    float size = lampTexel[i] * side, deep = max(250.0, size * 1.1);
    float wide = 3.0 * smear / size;
    // Where four taps as wide as the softening ever gets agree, the point is in full sun or full shade, and no more are read.
    float seen = taps(i, s.xy, s.z, max(max(1.1 / side, 0.13 / size), wide));
    if (seen > 0.0 && seen < 1.0) {
      // A shadow is soft in the measure of how far off what throws it stands.
      float high = 1.0 - taps(i, s.xy, s.z - 2.5 / (2.0 * deep), 0.16 / size);
      float soft = max(1.1 / side, (0.02 + 0.11 * high) / size);
      seen = wide > soft ? 0.5 * (softTaps(i, s.xy, s.z, wide) + softTaps(i, s.xy, s.z, 0.6 * wide)) : softTaps(i, s.xy, s.z, soft);
    }
    sum += here * seen;
    left -= here;
    if (left < 0.001) break;
  }
  float lit = sum + left;
  return lit;
}
`;
const FULL_CONTACT = `float contact(vec3 p, vec3 n) {
  if (lampOn[3] <= 0.0) return 1.0;
  vec3 s = (lamps[3] * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)) < 0.02) return 1.0;
  float over = p.y - heightAt(p.xz);
  if (n.y < 0.6 && !soil) return mix(0.4, 1.0, smoothstep(-0.05, 0.6, over));
  // The beach is shaped above the height map, so the height over it only rules out what is clearly up on a roof.
  if (over > 2.5) return 1.0;
  // The map holds the highest thing over each spot. Seats and legs stand low over the ground they darken, a table or a bench
  // higher; a crown or a roof is left to the sun maps.
  float low = (lamps[3] * vec4(p + vec3(0.0, 0.08, 0.0), 1.0)).z * 0.5 + 0.5;
  float seat = (lamps[3] * vec4(p + vec3(0.0, 1.1, 0.0), 1.0)).z * 0.5 + 0.5;
  float head = (lamps[3] * vec4(p + vec3(0.0, 2.4, 0.0), 1.0)).z * 0.5 + 0.5;
  float reach = 1.0 / (lampTexel[3] * float(textureSize(lampMaps, 0).x));
  // Open ground, the most of it, is told apart first: nothing stands over it, near or a step away.
  if (min(min(taps(3, s.xy, low, 0.7 * reach), taps(3, s.xy, low, 0.25 * reach)), texture(lampMaps, vec4(s.xy, 3.0, low))) >= 1.0) return 1.0;
  float foot = max(taps(3, s.xy, seat, 0.05 * reach) - taps(3, s.xy, low, 0.05 * reach), 0.0);
  float close = max(softTaps(3, s.xy, seat, 0.25 * reach) - softTaps(3, s.xy, low, 0.25 * reach), 0.0);
  float around = max(taps(3, s.xy, head, 0.7 * reach) - taps(3, s.xy, low, 0.7 * reach), 0.0);
  return max(1.0 - lampOn[3] * (0.6 * foot + 0.55 * close + 0.22 * around), 0.3);
}
`;

const swap = (text, head, body) => {
  const from = text.indexOf(head), to = text.indexOf('\n}\n', from) + 3;
  return text.slice(0, from) + body + text.slice(to);
};
export const maskLight = (light) => swap(swap(light, 'float sunAt(vec3 p, vec3 n) {', FULL_SUN), 'float contact(vec3 p, vec3 n) {', FULL_CONTACT);
// The ground, and what lies flat on it, takes both off the masks.
export const groundLight = (light) => swap(
  swap(light, 'float sunAt(vec3 p, vec3 n) {', 'float sunAt(vec3 p, vec3 n) { return min(maskedAt(p.xz).r, moving(p, n)); }\n'),
  'float contact(vec3 p, vec3 n) {', 'float contact(vec3 p, vec3 n) { return maskedAt(p.xz).g; }\n');
