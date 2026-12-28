const RAD = Math.PI / 180;
const FOV = 48 * RAD;
export const EYE = 1.8;
export const LIMITS = { near: 12, far: 26000, flat: -8, steep: 88 };

export const toWorld = (city, { lon, lat }) => ({
  x: ((lon - city.west) / (city.east - city.west)) * city.width,
  z: ((city.north - lat) / (city.north - city.south)) * city.depth,
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// yaw is the compass heading of the gaze and pitch how far it looks down, both in degrees.
export const settle = (view, city) => ({
  x: clamp(view.x, 0, city.width),
  z: clamp(view.z, 0, city.depth),
  distance: clamp(view.distance, LIMITS.near, LIMITS.far),
  yaw: ((view.yaw % 360) + 360) % 360,
  pitch: clamp(view.pitch, LIMITS.flat, LIMITS.steep),
});

export const gaze = ({ yaw, pitch }) => {
  const [a, b] = [yaw * RAD, pitch * RAD];
  return [Math.sin(a) * Math.cos(b), -Math.sin(b), -Math.cos(a) * Math.cos(b)];
};

export const eyeOf = (view, heightAt) => {
  const [dx, dy, dz] = gaze(view);
  const x = view.x - dx * view.distance;
  const z = view.z - dz * view.distance;
  return [x, Math.max(heightAt(view.x, view.z) + EYE - dy * view.distance, heightAt(x, z) + EYE), z];
};

// clearance is how high the eye is above the ground under it, not above the sea.
const axes = (view) => {
  const f = gaze(view);
  const a = view.yaw * RAD;
  const r = [Math.cos(a), 0, Math.sin(a)];
  return { f, r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] };
};
const fieldOf = (aspect) => (aspect < 1 ? FOV * 1.25 : FOV);

// Meters across a pixel for each meter of distance, in a picture this many pixels high.
export const footprint = (aspect, height) => (2 * Math.tan(fieldOf(aspect) / 2)) / height;

// How near the picture starts: farther out the higher the eye is over the ground.
export const nearPlane = (clearance) => clamp(clearance * 0.12, 0.25, 400);

export const viewMatrix = (view, eye, aspect, clearance) => {
  const { f, r, u } = axes(view);
  const sy = 1 / Math.tan(fieldOf(aspect) / 2);
  const sx = sy / aspect;
  const near = nearPlane(clearance);
  const far = 60000;
  const [c, d] = [(far + near) / (far - near), (2 * far * near) / (far - near)];
  const dot = (v) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  return new Float32Array([
    r[0] * sx, u[0] * sy, f[0] * c, f[0],
    r[1] * sx, u[1] * sy, f[1] * c, f[1],
    r[2] * sx, u[2] * sy, f[2] * c, f[2],
    -dot(r) * sx, -dot(u) * sy, -dot(f) * c - d, -dot(f),
  ]);
};

export const project = (m, [x, y, z]) => {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return w <= 0 ? null : { x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, y: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w };
};

// The ray from the eye through a point of the screen, sx and sy running from -1 to 1.
export const rayThrough = (view, aspect, sx, sy) => {
  const { f, r, u } = axes(view);
  const tall = Math.tan(fieldOf(aspect) / 2);
  return f.map((v, i) => v + r[i] * sx * tall * aspect + u[i] * sy * tall);
};

// Marches out along the ray until it goes under the ground, then narrows the crossing down.
export const castRay = (eye, ray, heightAt, reach = 40000) => {
  const at = (s) => eye.map((v, i) => v + ray[i] * s);
  const under = (s) => { const [x, y, z] = at(s); return y <= heightAt(x, z); };
  let [near, s] = [0, 1];
  while (s < reach && !under(s)) [near, s] = [s, s * 1.03];
  if (s >= reach) return null;
  for (let i = 0; i < 18; i++) {
    const mid = (near + s) / 2;
    if (under(mid)) s = mid;
    else near = mid;
  }
  const [x, y, z] = at(s);
  return { x, y, z };
};

// Where the ray meets the level y, no farther than reach along the ground, so a ray near the horizon cannot fling the view.
export const levelHit = (eye, ray, y, reach) => {
  const flat = Math.max(Math.hypot(ray[0], ray[2]), 1e-6);
  const s = Math.min(ray[1] < -1e-6 ? (y - eye[1]) / ray[1] : Infinity, reach / flat);
  return { x: eye[0] + ray[0] * s, z: eye[2] + ray[2] * s };
};

// Zooming keeps the point under the pointer still; once the camera is as close as it goes, it walks on toward it.
export const zoomAbout = (view, point, factor) => {
  const distance = clamp(view.distance * factor, LIMITS.near, LIMITS.far);
  const k = distance / view.distance;
  if (!point) return { distance };
  let x = point.x + (view.x - point.x) * k;
  let z = point.z + (view.z - point.z) * k;
  const walk = factor < 1 ? (k - factor) * LIMITS.near * 3 : 0;
  if (walk > 0) {
    const ahead = Math.hypot(point.x - x, point.z - z);
    const a = view.yaw * RAD;
    const [dx, dz] = ahead > walk ? [(point.x - x) / ahead, (point.z - z) / ahead] : [Math.sin(a), -Math.cos(a)];
    [x, z] = [x + dx * walk, z + dz * walk];
  }
  return { distance, x, z };
};

const ease = (t) => t * t * (3 - 2 * t);

// A flight climbs high enough to keep both ends in sight, then comes down.
export const flight = (from, to) => {
  const span = Math.hypot(to.x - from.x, to.z - from.z);
  const turn = ((to.yaw - from.yaw + 540) % 360) - 180;
  const hop = Math.max(0, Math.log(Math.max(span * 0.8, 1)) - Math.log(Math.max(from.distance, to.distance)));
  const at = (t) => {
    const k = ease(clamp(t, 0, 1));
    const mix = (a, b) => a + (b - a) * k;
    const arc = Math.sin(Math.PI * k);
    return {
      x: mix(from.x, to.x),
      z: mix(from.z, to.z),
      distance: Math.exp(mix(Math.log(from.distance), Math.log(to.distance)) + hop * arc),
      yaw: from.yaw + turn * k,
      pitch: mix(from.pitch, to.pitch) + arc * Math.min(1, hop) * 22,
    };
  };
  return { at, seconds: clamp(1.6 + span / 6000, 1.6, 4.5) };
};
