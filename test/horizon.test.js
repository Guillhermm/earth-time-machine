import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLIMBED, WALKED, createHorizon, horizonAt, occluderGrid } from '../src/city/horizon.js';
import { NOTCH_DEPTH, groundHeight, readNotch } from '../src/city/notch.js';

// Flat ground 6 km square with a 100 m ridge running north to south at 1000 m, from z = 2000 to z = 4000.
const flat = () => {
  const cols = 200, rows = 200;
  const ground = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (i >= 31 && i <= 36 && j >= 66 && j <= 133) ground[j * cols + i] = 100;
  }
  return occluderGrid({ ground, cols, rows, width: 6000, depth: 6000 });
};
const EYE = [100, 2, 3000];

test('a box behind a ridge is hidden, and one that rises above it is not', () => {
  const { hides } = horizonAt(flat(), EYE);
  assert.ok(hides(1600, 2900, 1800, 3100, 20));
  assert.ok(!hides(1600, 2900, 1800, 3100, 400));
});

test('what stands before the ridge, past its end or around the eye stays', () => {
  const { hides } = horizonAt(flat(), EYE);
  assert.ok(!hides(500, 2900, 700, 3100, 10), 'before the ridge');
  assert.ok(!hides(1600, 200, 1800, 400, 10), 'past its end');
  assert.ok(!hides(1600, 2900, 1800, 5800, 10), 'reaching past its end');
  assert.ok(!hides(50, 2900, 150, 3100, 10), 'around the eye');
});

test('the western bearings are searched across the turn of the circle', () => {
  const { hides } = horizonAt(flat(), [2000, 2, 3000]);
  assert.ok(hides(200, 2900, 400, 3100, 20));
  assert.ok(!hides(200, 200, 400, 400, 20));
});

test('a map is made again only once the eye has strayed past its margins', () => {
  const at = createHorizon(flat());
  const first = at(EYE);
  assert.equal(at([EYE[0] + WALKED, EYE[1] + CLIMBED, EYE[2]]), first);
  assert.notEqual(at([EYE[0] + WALKED + 0.1, EYE[1], EYE[2]]), first);
  const second = at(EYE);
  assert.notEqual(at([EYE[0], EYE[1] + CLIMBED + 0.1, EYE[2]]), second);
});

const bytes = (name) => {
  const file = readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
};

test('on the city ground, nothing called hidden is in sight by exact rays, from anywhere within the margins', () => {
  const city = JSON.parse(new TextDecoder().decode(bytes('city.json')));
  const { cols, rows } = city.ground;
  const ground = Float32Array.from(new Int16Array(bytes('ground.bin')), (v) => v / 10);
  const notches = readNotch(new Uint16Array(bytes('notch.bin')));
  const [cellX, cellZ] = [city.width / cols, city.depth / rows];
  const heightAt = (x, z) => groundHeight(notches, ground, cols, rows, x / cellX - 0.5, z / cellZ - 0.5, 0, true);
  const grid = occluderGrid({ ground, cols, rows, width: city.width, depth: city.depth, cut: notches.values(), cutDepth: NOTCH_DEPTH });

  let seed = 7;
  const random = (low = 0, high = 1) => {
    seed = (seed * 48271) % 2147483647;
    return low + (seed / 2147483647) * (high - low);
  };
  const land = (near) => {
    for (;;) {
      const [x, z] = near ? [near[0] + random(-2500, 2500), near[1] + random(-2500, 2500)] : [random(500, city.width - 500), random(500, city.depth - 500)];
      if (heightAt(x, z) > 1) return [x, z];
    }
  };
  // Walks each ray from the eye to a point of the top of the box; one that clears the ground puts the box in sight.
  const inSight = (eye, [x0, z0, x1, z1, top]) => {
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const [x, z] = [x0 + ((x1 - x0) * i) / 6, z0 + ((z1 - z0) * j) / 6];
      const far = Math.hypot(x - eye[0], z - eye[2]);
      let clear = true;
      for (let s = 3; clear && s < far; s += 4) {
        const t = s / far;
        clear = heightAt(eye[0] + (x - eye[0]) * t, eye[2] + (z - eye[2]) * t) <= eye[1] + (top - eye[1]) * t;
      }
      if (clear) return true;
    }
    return false;
  };

  let hidden = 0;
  for (let e = 0; e < 20; e++) {
    const [x, z] = land();
    const eye = [x, heightAt(x, z) + (e % 4 === 3 ? random(30, 300) : random(1.8, 8)), z];
    const { hides } = horizonAt(grid, eye, { clearance: eye[1] - heightAt(x, z) });
    for (let b = 0; b < 1000; b++) {
      const [cx, cz] = land([x, z]);
      const half = random(15, 200);
      let top = 0;
      for (let u = -1; u <= 1; u += 0.25) for (let v = -1; v <= 1; v += 0.25) top = Math.max(top, heightAt(cx + u * half, cz + v * half));
      const box = [cx - half, cz - half, cx + half, cz + half, top + random(2, 30)];
      if (!hides(...box)) continue;
      hidden++;
      const turn = random(0, Math.PI * 2);
      const stray = [eye[0] + Math.cos(turn) * WALKED * 0.99, eye[1] + (b % 2 ? CLIMBED : -1), eye[2] + Math.sin(turn) * WALKED * 0.99];
      stray[1] = Math.max(stray[1], heightAt(stray[0], stray[2]) + 1);
      if (stray[1] > eye[1] + CLIMBED) continue;
      assert.ok(!inSight(eye, box), `eye ${e} box ${b} from the map's own eye`);
      assert.ok(!inSight(stray, box), `eye ${e} box ${b} from ${WALKED} m away`);
    }
  }
  assert.ok(hidden > 4000, `only ${hidden} of 20000 hidden`);
});
