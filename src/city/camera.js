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
export const viewMatrix = (view, eye, aspect, clearance) => {
  const f = gaze(view);
  const a = view.yaw * RAD;
  const r = [Math.cos(a), 0, Math.sin(a)];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const fov = aspect < 1 ? FOV * 1.25 : FOV;
  const sy = 1 / Math.tan(fov / 2);
  const sx = sy / aspect;
  const near = clamp(clearance * 0.12, 0.25, 400);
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
