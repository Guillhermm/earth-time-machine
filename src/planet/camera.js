import { viewAxes } from '../renderer.js';

const RAD = Math.PI / 180;
export const FOCAL = 2.2;
export const NEAREST = 1.05;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Distances are in Earth radii from the center. Screen positions are in half screen heights from the middle of the globe.
export const homeDistance = (aspect) => Math.hypot(1, FOCAL / Math.min(0.65, aspect * 0.88));

export const settle = ({ lon, lat, distance }, aspect) => ({
  lon: ((((lon + 180) % 360) + 360) % 360) - 180,
  lat: clamp(lat, -89, 89),
  distance: clamp(distance, NEAREST, homeDistance(aspect) * 1.5),
});

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Null when the point is behind the globe.
export const project = (view, point) => {
  const { east, north, outward } = viewAxes(view);
  const p = viewAxes(point).outward;
  const z = dot(p, outward);
  return z <= 1 / view.distance ? null : { x: (FOCAL * dot(p, east)) / (view.distance - z), y: (FOCAL * dot(p, north)) / (view.distance - z) };
};

// The point of the globe under a screen position, or null out in space.
export const pick = (view, { x, y }) => {
  const { east, north, outward } = viewAxes(view);
  const ray = [0, 1, 2].map((i) => x * east[i] + y * north[i] - FOCAL * outward[i]);
  const size = Math.hypot(...ray);
  const along = (view.distance * FOCAL) / size;
  const inside = 1 - (view.distance ** 2 - along ** 2);
  if (inside < 0) return null;
  const t = (along - Math.sqrt(inside)) / size;
  const p = outward.map((v, i) => v * view.distance + ray[i] * t);
  return { lon: Math.atan2(p[1], p[0]) / RAD, lat: Math.asin(clamp(p[2], -1, 1)) / RAD };
};

export const degreesApart = (a, b) => Math.acos(clamp(dot(viewAxes(a).outward, viewAxes(b).outward), -1, 1)) / RAD;

export const flight = (from, to) => {
  const turn = ((((to.lon - from.lon + 540) % 360) + 360) % 360) - 180;
  return (t) => {
    const k = clamp(t, 0, 1);
    const ease = k * k * (3 - 2 * k);
    // Aim first, then drop.
    const aim = 1 - (1 - ease) ** 2;
    return {
      lon: from.lon + turn * aim,
      lat: from.lat + (to.lat - from.lat) * aim,
      distance: 1 + Math.exp(Math.log(from.distance - 1) + (Math.log(to.distance - 1) - Math.log(from.distance - 1)) * ease),
    };
  };
};
