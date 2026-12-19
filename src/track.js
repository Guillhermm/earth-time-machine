const RAD = Math.PI / 180;
const toVector = (lon, lat) => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];

// Returns null beyond the plate model: nobody knows where the place was.
export const positionAt = (track, age) => {
  const last = track[track.length - 1][0];
  if (age > last) return null;
  const i = Math.max(1, track.findIndex((row) => row[0] >= age));
  const [a0, lon0, lat0] = track[i - 1];
  const [a1, lon1, lat1] = track[i];
  const t = (age - a0) / (a1 - a0);
  const from = toVector(lon0, lat0);
  const to = toVector(lon1, lat1);
  const [x, y, z] = from.map((v, k) => v + (to[k] - v) * t);
  return { lon: Math.atan2(y, x) / RAD, lat: Math.atan2(z, Math.hypot(x, y)) / RAD };
};
