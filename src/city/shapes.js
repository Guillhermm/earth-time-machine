import { limb } from './trees.js';

// Ten numbers per corner: place, normal, color, and a role that each shader reads in its own way.
export const plain = (color) => [...color, 0];
export const role = (n) => [1, 1, 1, n];

export const minus = (a, b) => a.map((v, i) => v - b[i]);
export const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Written out in full: every street is made of hundreds of thousands of these, and spreads and flatMap cost several times more.
export const tri = (a, b, c, paint) => {
  const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  x /= l; y /= l; z /= l;
  const [r, g, k, w] = paint;
  return [a[0], a[1], a[2], x, y, z, r, g, k, w, b[0], b[1], b[2], x, y, z, r, g, k, w, c[0], c[1], c[2], x, y, z, r, g, k, w];
};
export const quad = (a, b, c, d, paint) => [...tri(a, b, c, paint), ...tri(a, c, d, paint)];

export const rod = (path, sides, paint) => {
  const corners = limb(path, sides);
  const out = [];
  for (let i = 0; i < corners.length; i += 9) out.push(corners[i], corners[i + 1], corners[i + 2], corners[i + 3], corners[i + 4], corners[i + 5], ...paint);
  return out;
};

export const blob = ([x, y, z], [rx, ry, rz], paint, around = 7, up = 5) => {
  const at = (i, j) => {
    const [u, v] = [(i / around) * Math.PI * 2, (j / up) * Math.PI];
    const n = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    return [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz, ...unit([n[0] / rx, n[1] / ry, n[2] / rz]), ...paint];
  };
  return Array.from({ length: around * up }, (_, k) => [k % around, Math.floor(k / around)])
    .flatMap(([i, j]) => [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)].flat());
};

export const box = ([x0, y0, z0], [x1, y1, z1], paint, lean = 0) => {
  const p = (i, j, k) => [(i ? x1 : x0) + j * lean, j ? y1 : y0, k ? z1 : z0];
  return [
    quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), paint), quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), paint),
    quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), paint), quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), paint),
    quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), paint), quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), paint),
  ].flat();
};

export const turned = (parts, c, s, x, z) => {
  const out = new Array(parts.length);
  for (let i = 0; i < parts.length; i += 10) {
    const [px, pz, nx, nz] = [parts[i], parts[i + 2], parts[i + 3], parts[i + 5]];
    out[i] = px * c - pz * s + x; out[i + 1] = parts[i + 1]; out[i + 2] = px * s + pz * c + z;
    out[i + 3] = nx * c - nz * s; out[i + 4] = parts[i + 4]; out[i + 5] = nx * s + nz * c;
    for (let k = 6; k < 10; k++) out[i + k] = parts[i + k];
  }
  return out;
};

// A bent sheet: f gives a point for u and v from 0 to 1, and the normal follows the bend. shade darkens what lies deep in a fold.
export const skin = (f, nu, nv, paint, shade = () => 1) => {
  const at = (i, j) => {
    const [u, v] = [i / nu, j / nv];
    const n = unit(cross(minus(f(u + 1e-3, v), f(u - 1e-3, v)), minus(f(u, Math.min(1, v + 1e-3)), f(u, Math.max(0, v - 1e-3)))));
    const k = shade(u, v);
    return [...f(u, v), ...n, ...paint.slice(0, 3).map((c) => c * k), paint[3]];
  };
  return Array.from({ length: nu * nv }, (_, k) => [k % nu, Math.floor(k / nu)])
    .flatMap(([i, j]) => [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)].flat());
};

// Turned on a lathe around the upright through x and z. path: height and radius.
export const lathe = ([x, z], path, sides, paint) => path.slice(1).flatMap(([y1, r1], k) => {
  const [y0, r0] = path[k];
  const p = (i, y, r) => [x + Math.cos(((i + 0.5) / sides) * Math.PI * 2) * r, y, z + Math.sin(((i + 0.5) / sides) * Math.PI * 2) * r];
  return Array.from({ length: sides }, (_, i) => quad(p(i, y0, r0), p(i, y1, r1), p(i + 1, y1, r1), p(i + 1, y0, r0), paint)).flat();
});

// What follows is drawn on a front, as pairs of z and y, and given a thickness along x.
export const slab = (outline, x0, x1, paint) => {
  const mid = [0, 1].map((k) => outline.reduce((sum, p) => sum + p[k], 0) / outline.length);
  return outline.flatMap(([z, y], i) => {
    const [w, v] = outline[(i + 1) % outline.length];
    return [...tri([x1, y, z], [x1, v, w], [x1, mid[1], mid[0]], paint), ...quad([x0, y, z], [x0, v, w], [x1, v, w], [x1, y, z], paint)];
  });
};
export const trim = (path, half, x0, x1, paint) => path.slice(1).flatMap(([w, v], i) => {
  const [z, y] = path[i];
  const l = Math.hypot(w - z, v - y) || 1;
  const [a, b] = [(-(v - y) / l) * half, ((w - z) / l) * half];
  return slab([[z + a, y + b], [w + a, v + b], [w - a, v - b], [z - a, y - b]], x0, x1, paint);
});

// Cuts a flat outline into triangles, ear by ear. Outlines go around so that their area is positive.
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const holds = (a, b, c, p) => turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0;
export const ears = (outline) => {
  const left = [...outline];
  const out = [];
  while (left.length > 3) {
    const n = left.length;
    let i = left.findIndex((b, k) => {
      const [a, c] = [left[(k + n - 1) % n], left[(k + 1) % n]];
      return turn(a, b, c) > 1e-9 && !left.some((p) => ![a, b, c].some((q) => q[0] === p[0] && q[1] === p[1]) && holds(a, b, c, p));
    });
    if (i < 0) i = left.findIndex((b, k) => Math.abs(turn(left[(k + n - 1) % n], b, left[(k + 1) % n])) <= 1e-9);
    if (i < 0) i = 0;
    out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
    left.splice(i, 1);
  }
  return [...out, left];
};
// One outline that goes around a hole, joined to it by a cut at their closest corners.
export const pierced = (outline, hole) => {
  const gaps = outline.flatMap((a, i) => hole.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), i, j]));
  const [, i, j] = gaps.reduce((a, b) => (b[0] < a[0] ? b : a));
  const inner = [...hole.slice(j), ...hole.slice(0, j + 1)].reverse();
  return [...outline.slice(0, i + 1), ...inner, ...outline.slice(i)];
};

// A wire is finer than a texel of every sun map, which would draw its shadow as dashes, so what carries this mark casts none.
export const WIRE = [0.07, 0.07, 0.08, 0.25];

// How far a patch of wear reaches at a turn: a few broad swells and no corner of its own, or it reads as a star.
export const lobed = (turn, seed) => 1 + 0.16 * Math.sin(turn * 2 + seed * 1.7) + 0.13 * Math.sin(turn * 3 + seed * 4.3) + 0.08 * Math.sin(turn * 5 + seed * 2.9) + 0.035 * Math.sin(turn * 9 + seed * 5.3);

// The light on the broken edge of a patch, by the turn round it: caught along the bottom, shaded under the top, and in
// stretches nothing, so that no line goes all the way round.
export const lip = (turn, seed) => {
  const here = Math.sin(turn * 4 + seed * 2.3) + Math.sin(turn * 7 + seed * 0.9);
  const facing = Math.sin(turn);
  return here < 0 ? 1 : facing < -0.3 ? 1.1 : facing > 0.4 ? 0.9 : 1;
};
