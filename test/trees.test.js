import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from '../src/city/palms.js';
import { SPECIES, WOODS, lanesNear, onLane, takenCells, treeShape } from '../src/city/trees.js';

const size = { width: 800, depth: 400 };
const units = (x, z) => [(x / size.width) * 65535, (z / size.depth) * 65535];
const empty = { ...size, buildings: new Uint16Array(0), roads: new Uint16Array(0), streams: new Uint16Array(0) };
const treeOf = (i, j) => [(i + 0.15 + 0.7 * hash(i, j, 1)) * 8, (j + 0.15 + 0.7 * hash(i, j, 2)) * 8];

const corners = (mesh) => Array.from({ length: mesh.length / 9 }, (_, i) => mesh.subarray(i * 9, i * 9 + 9));

test('every species is whole triangles, its near mesh short enough for one buffer and far lighter farther off', () => {
  SPECIES.forEach((kind, i) => {
    const [near, far] = [treeShape(i, true), treeShape(i, false)];
    [near, far].forEach((mesh) => {
      assert.equal(mesh.length % 27, 0, kind.name);
      assert.ok(mesh.every(Number.isFinite), kind.name);
    });
    assert.ok(new Set(corners(near).map(String)).size < 65536, kind.name);
    // A shrub is small up close already, and thins to bare stems if its far mesh is cut as hard as a tree's.
    assert.ok(far.length * (kind.stems ? 3 : 5) < near.length, `${kind.name}: ${far.length} against ${near.length}`);
    assert.ok(far.length / 27 <= 300, kind.name);
  });
});

test('both meshes of a species fill the same crown, so one can take the place of the other', () => {
  SPECIES.forEach((kind, i) => {
    const spread = (fine) => {
      const leaves = corners(treeShape(i, fine)).filter((c) => c[6] >= 1);
      return [Math.max(...leaves.map((c) => c[1])), leaves.reduce((s, c) => s + c[1], 0) / leaves.length, leaves.reduce((s, c) => s + Math.hypot(c[0], c[2]), 0) / leaves.length];
    };
    spread(true).forEach((v, k) => assert.ok(Math.abs(spread(false)[k] - v) < 0.14, `${kind.name} ${k}: ${v} and ${spread(false)[k]}`));
  });
});

test('a near trunk flares into roots at the ground and tapers on the way up', () => {
  SPECIES.filter((k) => !k.stems).forEach((kind) => {
    const wood = corners(treeShape(SPECIES.indexOf(kind), true)).filter((c) => c[6] <= 0.4);
    const reach = (low, high) => Math.max(...wood.filter((c) => c[1] * kind.tall > low && c[1] * kind.tall < high && Math.hypot(c[0], c[2]) * kind.radius < 2.5).map((c) => Math.hypot(c[0], c[2]) * kind.radius));
    assert.ok(reach(-0.3, 0.05) > kind.trunk * 2.4, `${kind.name} at the ground`);
    assert.ok(wood.some((c) => c[1] < -0.01 && c[7] > 0 && c[7] <= kind.trunk * 0.25), `${kind.name}: roots go into the ground`);
  });
});

test('neighbors differ: the species that share a place are different shapes', () => {
  const shapes = SPECIES.map((_, i) => String(treeShape(i, false)));
  assert.equal(new Set(shapes).size, SPECIES.length);
});

test('no tree stands in a river, a street or a house, and the rest of the land stays free', () => {
  const streams = Uint16Array.from([...units(100, 0), ...units(100, 400), 1000, 0]);
  const roads = Uint16Array.from([...units(0, 200), ...units(800, 200), 800, 0]);
  const buildings = Uint16Array.from([...units(600, 80), 2000, 2000, 0, 0, 0, 0]);
  const { cells, cols, rows } = takenCells({ ...size, streams, roads, buildings });
  assert.deepEqual([cols, rows], [100, 50]);
  cells.forEach((held, k) => {
    const [x, z] = treeOf(k % cols, Math.floor(k / cols));
    if (Math.abs(x - 100) < 5) assert.equal(held, 255);
    else if (Math.abs(z - 200) < 4 || Math.hypot(x - 600, z - 80) < 10) assert.ok(held >= 128);
    else if (Math.abs(x - 100) > 8 && Math.abs(z - 200) > 8 && Math.hypot(x - 600, z - 80) > 16) assert.equal(held, 0);
  });
  assert.ok(takenCells(empty).cells.every((v) => v === 0));
});

test('a mapped forest marks its cells, holes left open, under any road through it', async () => {
  const roads = new Uint16Array([...units(0, 200), ...units(800, 200), 1000, 0]);
  const ring = [[200, 100], [700, 100], [700, 350], [200, 350]];
  const hole = [[400, 260], [500, 260], [500, 340], [400, 340]];
  const { cells, cols } = takenCells({ ...empty, roads, woods: [[ring, hole]] });
  cells.forEach((held, k) => {
    const [x, z] = treeOf(k % cols, Math.floor(k / cols));
    if (Math.abs(z - 200) < 4) assert.ok(held >= 128, 'the road keeps its mark');
    else if (x > 210 && x < 690 && z > 110 && z < 340 && Math.abs(z - 200) > 8 && !(x > 390 && x < 510 && z > 250)) assert.equal(held, WOODS);
    else if (Math.abs(z - 200) > 8 && (x < 190 || z < 90 || (x > 410 && x < 490 && z > 270 && z < 330))) assert.equal(held, 0);
  });
  const { LEAFY_VERTEX, TERRAIN_FRAGMENT } = await import('../src/city/shaders.js');
  assert.ok(LEAFY_VERTEX.includes(`held * 255.0 - ${WOODS}.0`), 'the trees read the mark');
  // A step at each cell's side drew the forest floor in straight tiles.
  assert.ok(TERRAIN_FRAGMENT.includes('mapped = mix(mix(wood.x, wood.y, f.x), mix(wood.z, wood.w, f.x), f.y);'), 'the floor is blended between cells');
});

test('forest lit by the sun still reads as forest, while pasture and lawns do not', async () => {
  const { TREE_VERTEX } = await import('../src/city/shaders.js');
  const body = TREE_VERTEX.match(/float wooded\(vec3 c\) \{([\s\S]*?)\n\}/)[1].replace(/float /g, 'const ').replace(/max\(/g, 'Math.max(');
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wooded = (r, g, b) => new Function('smoothstep', 'c', body)(smoothstep, { r, g, b });
  assert.ok(wooded(0.12, 0.22, 0.1) > 0.9, 'shaded forest');
  assert.ok(wooded(0.24, 0.42, 0.18) >= 0.25, 'forest on a slope facing the sun');
  assert.ok(wooded(0.42, 0.46, 0.22) < 0.25, 'pasture');
  assert.ok(wooded(0.4, 0.49, 0.2) < 0.25, 'mown lawn');
});

test('no young plant of the forest floor stands on a carriageway of the map', () => {
  const size = { width: 65535, depth: 65535 };
  // Two roads 7 m wide, one of them a bend away from the cells of the planting grid.
  const roads = new Uint16Array([100, 103, 180, 103, 700, 1, 140, 60, 171, 170, 700, 1]);
  const lanes = lanesNear(roads, size, [140, 110], 40);
  for (let x = 100; x <= 180; x += 0.5) {
    for (const off of [-3.5, -1.7, 0, 2.2, 3.5]) assert.ok(onLane(lanes, x, 103 + off), `${x} ${off}`);
    if (x < 130 || x > 185) assert.ok(!onLane(lanes, x, 115), `${x}`);
  }
  assert.ok(onLane(lanes, 155.5, 115));
  assert.ok(lanesNear(roads, size, [900, 900], 40).halves.every((half) => half < 0));
});

test('the lanes around a place are the same as if every road of the map were looked at, however far apart they are filed', () => {
  const size = { width: 4096, depth: 4096 };
  const unit = 65535 / 4096;
  const at = (metres) => Math.round(metres * unit);
  // A long road that crosses many cells of the file, and a short one far away.
  const roads = new Uint16Array([at(10), at(500), at(900), at(500), 700, 1, at(3000), at(3000), at(3010), at(3000), 700, 1]);
  const lanes = lanesNear(roads, size, [450, 520], 40);
  assert.equal(lanes.halves.filter((half) => half >= 0).length, 1);
  assert.ok(onLane(lanes, 450, 501) && !onLane(lanes, 450, 520));
  assert.equal(lanesNear(roads, size, [3005, 3000], 40).halves.filter((half) => half >= 0).length, 1);
});

test('the shader holds young plants off the lanes and shrinks a leaf that comes up to the eye', () => {
  const shaders = readFileSync(new URL('../src/city/shaders.js', import.meta.url), 'utf8');
  assert.match(shaders, /uniform vec4 lanes\[\$\{LANES\}\];/);
  assert.match(shaders, /distance\(p, a \+ d \* clamp\(dot\(p - a, d\)[^\n]*< laneHalf\[i\]\) return true;/);
  assert.match(shaders, /&& onLane\(t\.p\)\) return false;/);
  assert.match(shaders, /float eyeRoom\(float away\) \{ return smoothstep\(0\.6, 1\.8, away\); \}/);
  assert.match(shaders, /floor\(dye\.a - 21\.5\), thrown > 0\.0 \? 1\.0 : eyeRoom\(distance\(eye, spot\)\)\);/);
});

test('a road filed under another cell than the eye is still found within reach', () => {
  const size = { width: 4096, depth: 4096 };
  const at = (metres) => Math.round((metres * 65535) / 4096);
  const roads = new Uint16Array([at(66), at(10), at(66), at(30), 700, 1]);
  assert.ok(onLane(lanesNear(roads, size, [30, 20], 40), 66, 20));
});
