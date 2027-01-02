import * as source from './shaders.js';
import { growthWeights } from './timeline.js';
import { shapeGround } from './relief.js';
import { createPace, fit } from '../pace.js';
import { linked } from '../context.js';
import { readKtx } from './ktx.js';
import { createMaterials, MATERIAL_SIZE, MATERIAL_UNIT } from './materials.js';
import { budgetFor } from './budget.js';
import { arrivals } from './arrivals.js';
import { shapeLandmarks, shapersFor } from './shapers.js';
import { createStreets } from './streets.js';
import { jointsOf, markLooseEnds, drapedRoads, onDrawnGround, roadFace, withSidewalks } from './joints.js';
import { PLANT, createSward, hasSward, shapeOf, supply } from './sward.js';
import { deckedRoads, longDecks, noSidewalkRows, readBridges } from './bridges.js';
import { eyeOf, nearPlane, toWorld, viewMatrix } from './camera.js';
import { blocksOf, groundTiles, lens, shareCorners, weaver, cardsLast } from './cull.js';
import { AFLOAT, KINDS, PEOPLE_SINCE, readBeach, thingMeshes } from './beach.js';
import { isLeafCard, isStone } from './detail.js';
import { coverage, walkShelf } from './walks.js';
import { AT_SEA, LAID, goneTable, keptClear, boxOf, drawOrder, lodKeeper, palmFree, palmsOf, placeLandmarks, reachOf, shadowOf, shrubsOf, streetBlocks, streetSwap, swapped, tooFar, treesOf, floorRank } from './landmarks.js';
import { createLamps, lampStamp, MOVERS, planLamps, SUN } from './light.js';
import { createGroundMask } from './groundmask.js';
import { palmMesh, plantPalms, standing } from './palms.js';
import { SPECIES, SPRIG_LAYERS, changedPatches, lanesNear, lotPatches, sprigs, takenCells } from './trees.js';
import { treeMeshes } from './tree-meshes.js';
import { HANDOVER, LAST, bandOf, drawnWith, layersOf, nearOf, sightOf, sorter, takenBy } from './grove.js';
import { ballMesh, drops, layRocks, strikes, coverOf, stainMap, offRock } from './rocks.js';
import { MOUTH, SHOALS, STRIDE, chained } from './streams.js';
import { NOTCH_DEPTH, UNCUT, notchMask, notchTile, readNotch, groundHeight, tileFor } from './notch.js';
import { BAR, unswept } from './swell.js';
import { createHorizon, occluderGrid } from './horizon.js';
import { boxCells, boxHouses, boxRocks, cellsOf, covered, partBalls, runsOf } from './hidden.js';
import { MOUTH_FLAT } from './sand.js';
import { FINISH_UNIT, createFinish } from './grain.js';

const TILE = 64;
// The bit of the stencil left where depth was laid ahead of the land and the rivers.
const UNDERLAID = 0x80;
// Planted in a square of side by side cells around the viewer, drawn in parts.
const GROVE = { step: 8, side: 230, part: 23, reach: 2600 };
// Saplings and shrubs under the forest, near the viewer only.
const UNDERSTORY = { step: 3, side: 24, part: 6 };
const UNDER = 36;
const LEAVES = 40;
const SPRIGS = 165;
const PINES = { step: 30, side: 62, part: 31 };
const HERD = { step: 55, side: 40, part: 10 };
const RICH = 500;
const PALM_NEAR = 55;
// Past this distance the plain crowns are a few dozen pixels, and take half the corners.
const COARSE = 450;
const PALM_FAR = 3500;
const ROCK_NEAR = 130;
const BOULDERS = 1100;
const COLLARS = 300;
const SPRAY = 450;
const WAKES = 420;
const DROPS = 54;
const SHADOWS = 900;
const PEOPLE = 260;
const UMBRELLAS = 1400;
const UMBRELLA_NEAR = 160;
const BOATS = 5000;
const BOAT_NEAR = 350;
const BUOYS = 900;
const MONUMENTS = 7000;
const GATES = 1500;
// A street that arrives in view dissolves in over this long, in seconds.
const ARRIVE = 0.4;
// Milliseconds of a frame given to putting a street on the card, past the first mesh.
const UPLOAD = 3;
const WALLS = 1800;
const POOLS = 900;
// The sea gets its relief in slices around the viewer, up to this height over the ground.
const WEDGES = 8;
const SEA_FROM = 200;
const PAVED = 2600;

const invert = (m) => {
  const n = [0, 1, 2, 3].map((r) => [...[0, 1, 2, 3].map((c) => m[c * 4 + r]), ...[0, 1, 2, 3].map((c) => +(c === r))]);
  for (let i = 0; i < 4; i++) {
    const p = [...n.keys()].slice(i).reduce((a, b) => (Math.abs(n[b][i]) > Math.abs(n[a][i]) ? b : a));
    [n[i], n[p]] = [n[p], n[i]];
    n[i] = n[i].map((v, _, row) => v / row[i]);
    for (let r = 0; r < 4; r++) if (r !== i) n[r] = n[r].map((v, c) => v - n[r][i] * n[i][c]);
  }
  return new Float32Array([0, 1, 2, 3].flatMap((c) => n.map((row) => row[c + 4])));
};

// Compiling starts here and the result is only asked for in check, so drivers that compile on their own threads can do so while
// the geometry is being built.
const build = (gl, vertex, fragment) => {
  const handle = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, text]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    return shader;
  });
  gl.linkProgram(handle);
  const places = new Map();
  const at = (name) => places.get(name) ?? places.set(name, gl.getUniformLocation(handle, name)).get(name);
  const check = () => {
    if (linked(gl, handle, shaders)) return;
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    const broken = shaders.find((shader) => !gl.getShaderParameter(shader, gl.COMPILE_STATUS));
    throw new Error(broken ? gl.getShaderInfoLog(broken) : gl.getProgramInfoLog(handle));
  };
  return { handle, at, check };
};

// Lets the page breathe while the scene is built: at most every 50 ms it waits for a frame, so the cover can show progress.
// A hidden tab gets no frames, hence the timer.
const breather = (progress) => {
  let last = performance.now();
  return async (part) => {
    progress(part);
    if (performance.now() - last < 50) return;
    await new Promise((done) => {
      const timer = setTimeout(done, 100);
      requestAnimationFrame(() => { clearTimeout(timer); setTimeout(done); });
    });
    last = performance.now();
  };
};

// One tile of ground with a hanging skirt, which hides the cracks between neighbors of different detail.
const tileMesh = () => {
  const points = [];
  const faces = [];
  const n = TILE + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) points.push(x, y, 0);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const a = y * n + x;
    faces.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const rim = [
    ...Array.from({ length: TILE }, (_, i) => [i, 0, i + 1, 0]), ...Array.from({ length: TILE }, (_, i) => [i, TILE, i + 1, TILE]),
    ...Array.from({ length: TILE }, (_, i) => [0, i, 0, i + 1]), ...Array.from({ length: TILE }, (_, i) => [TILE, i, TILE, i + 1]),
  ];
  rim.forEach(([ax, ay, bx, by]) => {
    const s = points.length / 3;
    points.push(ax, ay, 0, bx, by, 0, ax, ay, 1, bx, by, 1);
    faces.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
  });
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
};

const SQUARE = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
const band = (from, to) => SQUARE.flatMap(([x, z], i) => {
  const [u, w] = SQUARE[(i + 1) % 4];
  return [x, from, z, u, from, w, u, to, w, x, from, z, u, to, w, x, to, z];
});
const lid = (level) => [0, 1, 2, 0, 2, 3].flatMap((i) => [SQUARE[i][0], level, SQUARE[i][1]]);
const pitched = [[-0.5, 7, -0.5, 0.5, 7, -0.5, 0.5, 2, 0, -0.5, 7, -0.5, 0.5, 2, 0, -0.5, 2, 0], [-0.5, 7, 0.5, 0.5, 7, 0.5, 0.5, 2, 0, -0.5, 7, 0.5, 0.5, 2, 0, -0.5, 2, 0], [0.5, 7, -0.5, 0.5, 7, 0.5, 0.5, 2, 0], [-0.5, 7, -0.5, -0.5, 7, 0.5, -0.5, 2, 0]].flat();
// Heights here are the part numbers that BUILDING_VERTEX places.
const boxMesh = () => new Float32Array([...band(0, 1), ...lid(1), ...pitched]);
const richMesh = () => new Float32Array([...band(0, 1), ...band(1, 3), ...band(3, 4), ...band(4, 5), ...band(5, 6), ...lid(6), ...pitched, ...band(8, 9), ...lid(9)]);

// A thin sheet over the top where the razor wire of the green wall is drawn; up from 2 counts meters above the wall.
const razorSheet = [[0, 2], [1, 2], [1, 2.62], [0, 2], [1, 2.62], [0, 2.62]].flatMap(([i, up]) => [i, 0, up, 0]);
// A stretch of wall: how far along it, meters past that, up (1 is the top) and across.
const wallMesh = () => new Float32Array([[[0, 0], [1, 0], -1, 0.97, 0.08], [[0, -0.05], [1, 0.05], 0.97, 1, 0.14], [[0, -0.19], [0, 0.19], -1, 1.05, 0.19]].flatMap(([[a, da], [b, db], low, top, half]) => {
  const p = (i, j, k) => [i ? b : a, i ? db : da, j ? top : low, k ? half : -half];
  return [[p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)], [p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)], [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], [p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)]]
    .flatMap(([q, r, s, t]) => [q, r, s, q, s, t].flat());
}).concat(razorSheet));
const deckMesh = () => new Float32Array([[-0.5, 0.5, -0.9, 0], [-0.5, -0.46, 0, 0.95], [0.46, 0.5, 0, 0.95]].flatMap(([a, b, low, top]) => {
  const face = (p, q, r, s) => [p, q, r, p, r, s].flat();
  const [p, q, r, s] = [[a, low], [b, low], [b, top], [a, top]];
  const at = (x) => ([z, y]) => [x, y, z];
  return [[p, q], [q, r], [r, s], [s, p]].flatMap(([m, n]) => face(at(0)(m), at(1)(m), at(1)(n), at(0)(n))).concat([0, 1].flatMap((x) => face(...[p, q, r, s].map(at(x)))));
}));

const treeMesh = (coarse) => {
  const rings = coarse ? [[0.22, 0.45], [0.55, 1], [0.85, 0.68]] : [[0.22, 0.3], [0.52, 1], [0.84, 0.72]];
  const sides = coarse ? 4 : 6;
  const dot = (ring, i) => {
    const [y, r] = rings[ring];
    const a = ((i + ring * 0.5) / sides) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  return new Float32Array(Array.from({ length: sides }, (_, i) => [
    ...dot(0, i), ...dot(0, i + 1), ...dot(1, i), ...dot(0, i + 1), ...dot(1, i + 1), ...dot(1, i),
    ...dot(1, i), ...dot(1, i + 1), ...dot(2, i), ...dot(1, i + 1), ...dot(2, i + 1), ...dot(2, i),
    ...dot(2, i), ...dot(2, i + 1), 0, 1, 0,
  ]).flat());
};

// A tall bare trunk under a flat, open crown, as araucarias have.
const pineMesh = () => new Float32Array([
  ...tube([[0, 0, 0, 0.1], [0, 0.45, 0, 0.07], [0, 0.96, 0, 0.03]], 5),
  ...tube([[0, 0.8, 0, 0.1], [0, 0.85, 0, 0.8], [0, 0.89, 0, 0.75], [0, 0.9, 0, 0.1]], 9),
  ...tube([[0, 0.9, 0, 0.1], [0, 0.96, 0, 1], [0, 1, 0, 0.9], [0, 0.985, 0, 0.05]], 9),
]);

const tube = (path, sides) => {
  const ring = ([x, y, z, r], i) => Array.from({ length: sides + 1 }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    const [px, py] = path[Math.max(0, i - 1)];
    const [qx, qy] = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(qx - px, qy - py) || 1;
    const n = [(-(qy - py) / l) * Math.cos(a), ((qx - px) / l) * Math.cos(a), Math.sin(a)];
    return [x + n[0] * r, y + n[1] * r, z + n[2] * r, ...n];
  });
  const rings = path.map(ring);
  return rings.slice(1).flatMap((b, i) => Array.from({ length: sides }, (_, k) => [rings[i][k], b[k], rings[i][k + 1], rings[i][k + 1], b[k], b[k + 1]]).flat(2));
};

// A long-necked plant-eater some 20 m long, built from a spine and four legs.
const beastMesh = () => new Float32Array([
  ...tube([[-11, 2.2, 0, 0.05], [-7, 2.9, 0, 0.35], [-3.6, 3.6, 0, 1], [-1.8, 3.8, 0, 1.45], [0.2, 3.9, 0, 1.6], [2.2, 4.1, 0, 1.3], [3.8, 5.2, 0, 0.75], [5.6, 7.2, 0, 0.45], [7, 9, 0, 0.36], [8, 10, 0, 0.36], [8.8, 10.2, 0, 0.44], [9.7, 9.9, 0, 0.24], [10.1, 9.8, 0, 0.02]], 10),
  ...[[-2, 0.85], [1.9, 0.8], [-1.5, -0.85], [2.4, -0.8]].flatMap(([x, z]) => tube([[x, 3.6, z, 0.62], [x + 0.1, 1.8, z, 0.46], [x, 0, z, 0.48]], 7)),
]);

// The kind of people that walk back and forth along the water.
const STROLLING = KINDS.indexOf('walking');

export const createScene = async (canvas, { city, ground: measured, growth, buildings, roads, drape = new Uint16Array(0), shore: coast, rocky = [], notch = new Uint16Array(0), streams, bridges, beach, walls, garden, landmarks, banks, today, before, y1975, y2000, lawn, light = 0 }, progress = () => {}) => {
  const bar = toWorld(city, BAR);
  const plain = toWorld(city, MOUTH_FLAT);
  const mouth = toWorld(city, MOUTH);
  const shoals = new Float32Array(SHOALS.flatMap((s) => { const at = toWorld(city, s); return [at.x, at.z, s.along, s.across]; }));
  let ground = measured;
  const breathe = breather(progress);
  const gl = canvas.getContext('webgl2', { antialias: !light, alpha: false, stencil: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  // A device may give no stencil even when asked. Nothing would then keep the rivers off what is laid for depth.
  const { stencil } = gl.getContextAttributes();
  // The light modes compile the surfaces as they were before the tiles, so that they pay nothing for them.
  const inMode = (shader) => (light ? shader.replace('\n', '\n#define PLAIN 1\n') : shader);
  const defined = (shader, name) => shader.replace('\n', `\n#define ${name} 1\n`);
  const stony = (shader) => defined(shader, 'STONE');
  const programs = {
    sky: build(gl, source.SKY_VERTEX, inMode(source.SKY_FRAGMENT)),
    land: build(gl, source.TERRAIN_VERTEX, inMode(source.TERRAIN_FRAGMENT)),
    box: build(gl, inMode(source.BUILDING_VERTEX), inMode(source.BUILDING_FRAGMENT)),
    sea: build(gl, source.SEA_VERTEX, inMode(source.SEA_FRAGMENT)),
    road: build(gl, source.ROAD_VERTEX, inMode(source.ROAD_FRAGMENT)),
    stream: build(gl, source.STREAM_VERTEX, inMode(source.STREAM_FRAGMENT)),
    bridge: build(gl, source.BRIDGE_VERTEX, inMode(source.BRIDGE_FRAGMENT)),
    tree: build(gl, source.TREE_VERTEX, inMode(source.TREE_FRAGMENT)),
    leafy: build(gl, source.LEAFY_VERTEX, inMode(source.LEAFY_FRAGMENT)),
    landmark: build(gl, source.LANDMARK_VERTEX, inMode(source.LANDMARK_FRAGMENT.replace('if (drawn.a < 0.45) discard;', '').replace('if (thrown <= 0.0 && dithered(distance(spot, eye))) discard;', ''))),
    // A shader that discards costs every surface drawn with it, so only leaf cards and meshes giving way to lighter ones use it.
    // Seen, what is solid has nothing to cut away: a program with no discard at all lets the card leave out what lies behind.
    solid: build(gl, source.LANDMARK_VERTEX, inMode(source.LANDMARK_FRAGMENT.replaceAll('discard;', '{}'))),
    cutout: build(gl, source.LANDMARK_VERTEX, inMode(source.LANDMARK_FRAGMENT)),
    // The same two for the triangles of field stone: the second only while a mesh fades, when all of it is drawn so.
    stony: build(gl, source.LANDMARK_VERTEX, inMode(stony(source.LANDMARK_FRAGMENT).replaceAll('discard;', '{}'))),
    stonyCutout: build(gl, source.LANDMARK_VERTEX, inMode(stony(source.LANDMARK_FRAGMENT))),
    // The floors of the streets are drawn by the same source with what only walls and plants reach left out: the size of a
    // program costs every pixel it draws.
    floor: build(gl, source.LANDMARK_VERTEX, inMode(defined(source.LANDMARK_FRAGMENT, 'FLOOR').replaceAll('discard;', '{}'))),
    floorCutout: build(gl, source.LANDMARK_VERTEX, inMode(defined(source.LANDMARK_FRAGMENT, 'FLOOR'))),
    blades: build(gl, source.SOWN_VERTEX, inMode(source.LANDMARK_FRAGMENT.replace('if (drawn.a < 0.45) discard;', '').replace('if (thrown <= 0.0 && dithered(distance(spot, eye))) discard;', ''))),
    leaves: build(gl, source.SOWN_VERTEX, inMode(source.LANDMARK_FRAGMENT)),
    thing: build(gl, source.THING_VERTEX, inMode(source.THING_FRAGMENT)),
    rock: build(gl, source.ROCK_VERTEX, inMode(source.ROCK_FRAGMENT)),
    collar: build(gl, source.COLLAR_VERTEX, inMode(source.COLLAR_FRAGMENT)),
    wall: build(gl, source.WALL_VERTEX, inMode(source.WALL_FRAGMENT)),
    wake: build(gl, source.WAKE_VERTEX, inMode(source.WAKE_FRAGMENT)),
    spray: build(gl, source.SPRAY_VERTEX, inMode(source.SPRAY_FRAGMENT)),
    palm: build(gl, source.PALM_VERTEX, inMode(source.PALM_FRAGMENT)),
    beast: build(gl, source.BEAST_VERTEX, inMode(source.BEAST_FRAGMENT)),
    mask: build(gl, source.MASK_VERTEX, inMode(source.MASK_FRAGMENT)),
  };
  const { cols, rows } = city.ground;
  const smooth = gl.getExtension('OES_texture_float_linear');
  const wide = gl.getExtension('EXT_texture_filter_anisotropic');

  const texture = (unit, upload, mips) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    upload();
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]
      .forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    if (mips && wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return handle;
  };
  await breathe(0.02);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, smooth ? gl.R32F : gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, ground));
  // A picture of the ground comes decoded, or as ETC2 in a KTX file with its own mipmaps; one not yet loaded is a gray pixel.
  const PICTURE_UNITS = { today: 1, before: 2, y1975: 4, y2000: 5 };
  const etc = gl.getExtension('WEBGL_compressed_texture_etc');
  const onGpu = {};
  const picture = (name, source) => {
    const active = gl.getParameter(gl.ACTIVE_TEXTURE);
    const old = onGpu[name];
    if (source instanceof ArrayBuffer) {
      const { format, width, height, levels } = readKtx(source);
      if (!etc) throw new Error('ETC2 pictures without WEBGL_compressed_texture_etc');
      onGpu[name] = texture(PICTURE_UNITS[name], () => levels.forEach((data, i) => gl.compressedTexImage2D(gl.TEXTURE_2D, i, format, Math.max(1, width >> i), Math.max(1, height >> i), 0, data)));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    } else if (source) onGpu[name] = texture(PICTURE_UNITS[name], () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, source), true);
    else onGpu[name] = texture(PICTURE_UNITS[name], () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128])));
    if (old) gl.deleteTexture(old);
    gl.activeTexture(active);
  };
  Object.entries({ today, before, y1975, y2000 }).forEach(([name, source]) => picture(name, source));
  texture(3, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, city.growth.cols, city.growth.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, growth));

  texture(6, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, cols, rows, 0, gl.RG, gl.FLOAT, unswept(cols * rows)));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST));
  const covers = coverOf(rocky, coast, city);
  const notches = readNotch(notch);
  const stains = stainMap({ shore: coast, cols, rows, width: city.width, depth: city.depth, covers });
  const { mask: cutMask, caps, wide: capsWide } = notchMask(notches, cols, rows);
  texture(13, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, capsWide, caps.length / capsWide, 0, gl.RED, gl.FLOAT, caps));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST));
  const marks = new Uint8Array(cols * rows * 3);
  cutMask.forEach((cut, i) => { marks[i * 3] = stains[i * 2]; marks[i * 3 + 1] = stains[i * 2 + 1]; marks[i * 3 + 2] = cut; });
  texture(7, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, cols, rows, 0, gl.RGB, gl.UNSIGNED_BYTE, marks));
  texture(8, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, banks));
  await breathe(0.08);
  // The bridges of the map are built on the measured ground and drawn with the other landmarks.
  const crossings = readBridges(bridges, city, (x, z) => groundHeight(notches, measured, cols, rows, (x / city.width) * cols - 0.5, (z / city.depth) * rows - 0.5, 0, true), roads);
  const long = longDecks(bridges, city);
  const placed = [...placeLandmarks(landmarks, city), ...crossings];
  // The modeled streets and the bridges are shaped as the viewer comes near them; everything else stands from the opening.
  const coming = (one) => one.model === 'street' || one.model === 'bridge';
  const fixed = placed.filter((one) => !coming(one));
  const workers = shapersFor(navigator.deviceMemory, globalThis.matchMedia?.('(pointer: coarse)').matches);
  const shaped = shapeLandmarks(fixed, { workers });
  // Files the roads by cell now, so that the first step does not wait for it.
  lanesNear(roads, city, [0, 0], 0);
  const held = takenCells({ width: city.width, depth: city.depth, buildings, roads, streams, clear: [...placed.filter((l) => l.clear), ...keptClear(placed).filter((c) => !(c.from > -Infinity))], woods: placed.filter((l) => l.model === 'woods').map((l) => l.rings) });
  texture(9, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, held.cols, held.rows, 0, gl.RED, gl.UNSIGNED_BYTE, held.cells));
  await breathe(0.09);
  // Found again only when the viewer has gone a few meters.
  let lanes = { key: '' };
  const lanesAt = (x, z, reach, year) => {
    // The reach is part of it: detail comes and goes with the camera's rest, and a shorter list would leave plants on a road.
    const key = `${Math.round(x / 4)},${Math.round(z / 4)},${Math.round(reach)},${Math.floor(year)}`;
    if (key !== lanes.key) lanes = { key, ...lanesNear(roads, city, [x, z], reach + 4, year) };
    return lanes;
  };
  const lots = lotPatches(held, keptClear(placed).filter((c) => c.from > -Infinity));
  let lotsShown = 0;
  // The lots of the streets leave the grid of planted trees from the year of their street, so their cells go up again across one.
  // The same cells here, so that the trees picked one by one skip those already built over.
  const lotsHeld = held.cells.slice();
  const clearLots = (year) => {
    const due = lots.years.filter((from) => year >= from).length;
    if (due === lotsShown) return;
    // Only what reads differently now: a year of new roads touches few of the patches.
    const changed = changedPatches(lots.patches, lotsShown, due);
    lotsShown = due;
    changed.forEach(({ left, top, width, height, data }) => {
      for (let j = 0; j < height; j++) lotsHeld.set(data[due].subarray(j * width, (j + 1) * width), (top + j) * held.cols + left);
    });
    gl.activeTexture(gl.TEXTURE9);
    changed.forEach(({ left, top, width, height, data }) => gl.texSubImage2D(gl.TEXTURE_2D, 0, left, top, width, height, gl.RED, gl.UNSIGNED_BYTE, data[due]));
    gl.activeTexture(gl.TEXTURE0);
  };
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, 512, 512, SPRIG_LAYERS);
  await breathe(0.11);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  sprigs(512).forEach((image, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 512, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, image));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE));
  texture(11, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, new Float32Array(cols * rows * 4)));
  texture(12, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, lawn), true);
  const finishShown = createFinish(gl, new Worker(new URL('./grain-worker.js', import.meta.url), { type: 'module' }), wide);
  const materialsShown = light ? Object.assign(() => 0, { make() {} }) : createMaterials(gl, new Worker(new URL('./grain-worker.js', import.meta.url), { type: 'module' }), MATERIAL_SIZE, wide);
  let swellSince = null;
  // pinned: the warm-up is under way and the street it swapped in stays, or each frame would upload it and take it out again.
  let warming = false, pinned = false;
  const crests = new Worker(new URL('./swell-worker.js', import.meta.url), { type: 'module' });
  // Sent whole, the swell is a tenth of a second of uploading in one frame; a band of rows per frame keeps the arrival flight smooth.
  let crestsDue = null;
  const BAND = 48;
  const upload = () => {
    if (!crestsDue) return;
    const { swell, echo, row } = crestsDue;
    const count = Math.min(BAND, rows - row);
    gl.activeTexture(gl.TEXTURE6);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, cols, count, gl.RG, gl.FLOAT, swell.subarray(row * cols * 2, (row + count) * cols * 2));
    gl.activeTexture(gl.TEXTURE11);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, cols, count, gl.RGBA, gl.FLOAT, echo.subarray(row * cols * 4, (row + count) * cols * 4));
    crestsDue.row += count;
    if (crestsDue.row >= rows) { crestsDue = null; swellSince = performance.now(); }
  };
  crests.onmessage = ({ data: { swell, echo } }) => {
    crestsDue = { swell, echo, row: 0 };
    crests.terminate();
  };
  crests.postMessage({ ground: measured, shore: coast, size: { cols, rows, width: city.width, depth: city.depth } });

  const { buffered, wovenFrom, woven } = weaver(gl);
  const share = (points, each) => buffered(shareCorners(points, each));
  const scatter = (count, times) => gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, times);
  // joints, where given, are in a buffer of their own: four floats to an instance, and for the roads three more (withSidewalks).
  const inRuns = (shape, runs, stride, layout, joints) => {
    runs.forEach(([first, times]) => {
      if (joints) {
        gl.bindBuffer(gl.ARRAY_BUFFER, joints);
        gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 28, first * 28);
        gl.vertexAttribPointer(5, 2, gl.FLOAT, false, 28, first * 28 + 16);
        gl.vertexAttribPointer(6, 1, gl.FLOAT, false, 28, first * 28 + 24);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.held);
      layout.forEach(([size, offset], i) => gl.vertexAttribPointer(i + 1, size, gl.UNSIGNED_SHORT, true, stride, first * stride + offset));
      scatter(shape.count, times);
    });
  };

  const mesh = (points, instances, layout, stride) => {
    let held = null;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const count = share(points, 3);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    if (instances) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STATIC_DRAW);
      held = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
      layout.forEach(([size, offset], i) => {
        gl.enableVertexAttribArray(i + 1);
        gl.vertexAttribPointer(i + 1, size, gl.UNSIGNED_SHORT, true, stride, offset);
        gl.vertexAttribDivisor(i + 1, 1);
      });
    }
    return { array, held, count };
  };

  // A slice of the sea around the viewer: how far out, then the angle.
  const slice = (rings, steps) => ({
    points: new Float32Array(Array.from({ length: (rings + 1) * (steps + 1) }, (_, k) => [Math.floor(k / (steps + 1)) / rings, (((k % (steps + 1)) / steps) * Math.PI * 2) / WEDGES]).flat()),
    faces: new Uint16Array(Array.from({ length: rings * steps }, (_, k) => { const a = Math.floor(k / steps) * (steps + 1) + (k % steps); return [a, a + 1, a + steps + 1, a + 1, a + steps + 2, a + steps + 1]; }).flat()),
  });
  await breathe(0.14);
  const tile = tileMesh();
  const ground4 = ({ points, faces }) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    return { array, count: faces.length };
  };
  const land = ground4({ points: new Float32Array(Array.from({ length: tile.points.length / 3 }, (_, i) => [...tile.points.subarray(i * 3, i * 3 + 3), UNCUT]).flat()), faces: tile.faces });
  const cutTiles = new Map();
  const cutTile = (x, y) => {
    const id = `${x} ${y}`;
    if (!cutTiles.has(id)) {
      const shape = notchTile(tile, notches, x, y, TILE);
      cutTiles.set(id, shape && ground4(shape));
    }
    return cutTiles.get(id);
  };
  const cut = slice(150, 64);
  const sea = { array: gl.createVertexArray(), count: cut.faces.length };
  gl.bindVertexArray(sea.array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, cut.points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cut.faces, gl.STATIC_DRAW);
  await breathe(0.17);
  const city3d = blocksOf(buildings, city, 400);
  const [box, rich] = [boxMesh(), richMesh()].map((shape) => mesh(shape, city3d.sorted, [[2, 0], [2, 4], [2, 8], [2, 12]], 16));
  const gone = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gone);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint16Array(city3d.sorted.length / 8), gl.DYNAMIC_DRAW);
  const retake = goneTable(city3d.sorted.length / 8, streetBlocks(city3d.sorted, city, placed));
  // A street hides the plain blocks only once it is there to take their place.
  const swap = streetSwap(placed, (one) => onDemand.built(one));
  let modeled;
  [box, rich].forEach(({ array }) => {
    gl.bindVertexArray(array);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 1, gl.UNSIGNED_SHORT, false, 2, 0);
    gl.vertexAttribDivisor(5, 1);
  });
  await breathe(0.22);
  const flat = new Float32Array([0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 0, 0, 0.5]);
  // Only the streets are culled by cells. The highway, the last rows of the table, goes whole in one run, and only its
  // asphalt needs the face cut into strips.
  const drapedAll = drapedRoads(deckedRoads(roads, city), drape);
  const roadCells = cellsOf(drapedAll.subarray(0, drapedAll.length - drape.length), 6, city);
  const roadRows = drapedAll.slice();
  roadRows.set(roadCells.sorted);
  const highway = [[roadCells.sorted.length / 6, drape.length / 6]];
  const strips = mesh(roadFace(), roadRows, [[4, 0], [2, 8]], 12);
  const road = mesh(flat, roadRows, [[4, 0], [2, 8]], 12);
  const jointed = (joints, stride = 16) => {
    const held = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, held);
    gl.bufferData(gl.ARRAY_BUFFER, joints, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(4, 1);
    if (stride > 16) {
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 2, gl.FLOAT, false, stride, 16);
      gl.vertexAttribDivisor(5, 1);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribPointer(6, 1, gl.FLOAT, false, stride, 24);
      gl.vertexAttribDivisor(6, 1);
    }
    return held;
  };
  const noSidewalk = noSidewalkRows(roadRows, city, landmarks.flatMap((one) => (one.items ?? []).flatMap((item) => (item.unpaved ? [item.unpaved] : []))), landmarks.flatMap((one) => (one.items ?? []).flatMap((item) => (item.kind === 'track' ? [{ line: item.path, from: one.from }] : []))));
  const roadJoints = jointed(withSidewalks(onDrawnGround(roadRows, markLooseEnds(roadRows, jointsOf([{ table: roadRows, stride: 6, unit: 1 }], city)[0], bridges, city)), noSidewalk), 28);
  // The strips read the same joints: inRuns points them at its buffer, so they only need enabling.
  gl.bindVertexArray(strips.array);
  [4, 5, 6].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
  const streamCells = cellsOf(chained(streams, city), STRIDE, city);
  const stretches = streamCells.sorted, reaches = [[4, 0], [2, 8], [4, 12], [4, 20], [2, 28], [2, 32]];
  const stream = mesh(flat, stretches, reaches, STRIDE * 2);
  const bridge = mesh(deckMesh(), long, [[4, 0], [2, 8]], 12);
  const [tree, roughTree] = [false, true].map((coarse) => mesh(treeMesh(coarse)));
  const empty = gl.createVertexArray();
  await breathe(0.26);


  const shore = plantPalms({ ground: measured, cols, rows, width: city.width, depth: city.depth, buildings, roads, shore: coast, streams, shading: [...treesOf(placed), ...shrubsOf(placed)], garden, lined: palmsOf(placed), cleared: [...placed.filter((l) => l.model === 'pool'), ...keptClear(placed), ...palmFree(placed), ...offRock({ shore: coast, width: city.width, depth: city.depth, covers })] });
  await breathe(0.34);
  const planted = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, planted);
  gl.bufferData(gl.ARRAY_BUFFER, shore.palms, gl.STATIC_DRAW);
  const [palm, nearPalm] = [false, true].map((near) => {
    const shape = woven(palmMesh(near), [3, 4, 3]);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribDivisor(3, 1);
    return shape;
  });
  await breathe(0.38);
  const cliffs = layRocks({ shore: coast, ground: measured, cols, rows, width: city.width, depth: city.depth, covers, notches });
  const strewn = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, strewn);
  gl.bufferData(gl.ARRAY_BUFFER, cliffs.rocks, gl.STATIC_DRAW);
  const [rock, nearRock] = [1, 3].map((cuts) => {
    const shape = woven(ballMesh(cuts), [3]);
    [1, 2].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
    return shape;
  });
  // The fine rocks drawn this frame, picked out of their blocks, so the fine mesh is not run for a whole block of far ones.
  const nearStrewn = gl.createBuffer();
  const picked = new Float32Array(cliffs.rocks.length);
  const loose = (points, each, strides) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, each, gl.FLOAT, false, 0, 0);
    strides.forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
    return { array, count: points.length / each };
  };
  await breathe(0.41);
  const collar = loose([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], 2, [1, 2]);
  const fences = blocksOf(walls, city, 400);
  const stretch = loose(wallMesh(), 4, [1, 2]);
  const fenced = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fenced);
  gl.bufferData(gl.ARRAY_BUFFER, fences.sorted, gl.STATIC_DRAW);
  const wake = loose([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], 2, [1]);
  const spray = loose(drops(DROPS), 3, [1]);
  const hits = strikes({ shore: coast, width: city.width, depth: city.depth, covers, rocks: cliffs.rocks });
  const struck = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, struck);
  gl.bufferData(gl.ARRAY_BUFFER, hits.list, gl.STATIC_DRAW);
  await breathe(0.44);
  // Which trees take the near mesh of their species and which the far one is picked every frame.
  const startShaping = () => new Worker(new URL('./tree-worker.js', import.meta.url), { type: 'module' });
  const { distant, close: closeMesh } = treeMeshes(gl, { woven, wovenFrom }, startShaping);
  const picks = sorter();
  const chosen = gl.createBuffer();
  await breathe(0.48);
  const [shapes, rough] = [thingMeshes(), thingMeshes(false)];
  await breathe(0.53);
  const things = readBeach(beach, city.width, city.depth, keptClear(placed)).map((places, kind) => {
    const where = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, where);
    gl.bufferData(gl.ARRAY_BUFFER, places.list, gl.STATIC_DRAW);
    const shape = (mesh, from, within) => {
      const made = woven(mesh, [3, 3, 4]);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribDivisor(3, 1);
      return { ...made, from, within };
    };
    const mesh = shapes[KINDS[kind]];
    const makes = kind === 0 ? [shape(mesh, -1, UMBRELLA_NEAR), shape(rough.umbrella, UMBRELLA_NEAR, UMBRELLAS)]
      : kind < AFLOAT ? [shape(mesh, -1, kind < 2 ? UMBRELLAS : PEOPLE)]
      : KINDS[kind] === 'buoy' ? [shape(mesh, -1, BUOYS)]
        : [shape(mesh, -1, BOAT_NEAR), shape(rough[KINDS[kind]], BOAT_NEAR, BOATS)];
    return { ...places, where, makes };
  });
  await breathe(0.6);
  const monuments = [];
  // Grows with every street that arrives, leaves or returns, after which the maps are drawn again. A tally of what stands now
  // would not do: one leaving as another arrives would leave it the same.
  let changes = 0, shaded = 0;
  // Each shape of the sward once on the card, with a list of places that is filled again as the eye moves.
  // The plants of each sown street that stands, sorted as it arrives and let go with it.
  const sward = createSward();
  const shapes3 = new Map();
  const beds = new Map();
  const bedOf = (key) => {
    let bed = beds.get(key);
    if (!bed) {
      const [name, far] = key.split(':');
      if (!shapes3.has(name)) shapes3.set(name, shapeOf(name));
      const sorted = cardsLast(shareCorners(new Float32Array(shapes3.get(name)[far ? 1 : 0]), 10), 10, isLeafCard);
      bed = { ...woven(sorted, [3, 3, 4]), places: gl.createBuffer(), many: 0, // What is thick enough to shade something; blades are not.
        leafy: /^(shrub|leaves)/.test(name), solid: /^(box|stone)/.test(name) };
      gl.bindBuffer(gl.ARRAY_BUFFER, bed.places);
      [[4, 0], [4, 4], [3, 8]].forEach(([size, offset], i) => {
        gl.enableVertexAttribArray(3 + i);
        gl.vertexAttribPointer(3 + i, size, gl.FLOAT, false, PLANT * 4, offset * 4);
        gl.vertexAttribDivisor(3 + i, 1);
      });
      beds.set(key, bed);
    }
    return bed;
  };
  let gathered = '';
  const replant = (eye, clearance, year, detail) => {
    const at = [eye[0], clearance, eye[2]];
    // The year as the rest of the street has it, to the fraction: what appears in 2021 does so with its walls.
    const key = `${at.map((v) => Math.round(v / 1.5))} ${year} ${detail} ${sward.version}`;
    if (key === gathered) return;
    gathered = key;
    beds.forEach((bed) => { bed.many = 0; });
    sward.gather(at, year, detail).forEach((list, name) => {
      const bed = bedOf(name);
      const size = list.reduce((sum, rows) => sum + rows.length, 0);
      bed.many = size / PLANT;
      gl.bindBuffer(gl.ARRAY_BUFFER, bed.places);
      gl.bufferData(gl.ARRAY_BUFFER, size * 4, gl.DYNAMIC_DRAW);
      list.reduce((from, rows) => (gl.bufferSubData(gl.ARRAY_BUFFER, from * 4, rows), from + rows.length), 0);
    });
  };
  const lodAt = lodKeeper();
  // The ground the modeled streets lay, where the map's own sidewalks give way.
  // It outlives the meshes of its street.
  const laid = [];
  const grounded = new Set();
  let uncut = false;
  // What the worker has not already done for a mesh is done here.
  const weave = (mesh) => {
    const sorted = mesh.cards === undefined ? cardsLast(mesh.order ? mesh : shareCorners(mesh, 10), 10, isLeafCard, isStone) : mesh;
    return { ...woven(sorted, [3, 3, 4]), cards: sorted.cards, rare: sorted.rare };
  };
  const assemble = (one, parts, grounds) => {
    const floors = one.model !== 'street' ? [] : grounds.map((triangles) => ({ from: one.from, to: one.to, triangles }));
    const leafy = Object.values(parts).some((list) => list.some(({ cards }) => cards));
    // Those laid along a way reach far from their middle, so they are kept while any part of them may be seen.
    const reach = reachOf(one);
    return { floors, monument: { ...one, ...parts, place: one, rank: floorRank(placed.indexOf(one)), swaps: swapped(one), reach, leafy, box: parts.far && boxOf(one), lies: LAID.has(one.model) ? (one.laid === 'terrain' ? 3 : 1) : AT_SEA.has(one.model) ? 2 : 0, names: Object.keys(parts) } };
  };
  const groundsOf = (one, shapes) => (shapes.floor ?? []).map((mesh) => Float64Array.from(coverage(mesh, one)));
  const hang = (one, shapes) => assemble(one, Object.fromEntries(Object.entries(shapes).map(([name, list]) => [name, list.map(weave)])), groundsOf(one, shapes));
  const join = ({ floors, monument }) => {
    if (floors.length && !grounded.has(monument.place)) {
      grounded.add(monument.place);
      laid.push(...floors);
      uncut = true;
    }
    monuments.push(monument);
    // Coplanar pieces are told apart by the order they are drawn in, which is that of the list.
    monuments.sort((a, b) => placed.indexOf(a.place) - placed.indexOf(b.place));
  };
  const take = arrivals(fixed, shaped, (one, shapes) => join(hang(one, shapes)));
  for (const i of fixed.keys()) {
    await breathe(0.6 + (0.34 * i) / fixed.length);
    await take(i);
  }
  const free = (array) => {
    gl.bindVertexArray(array);
    const buffers = [gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING), ...[0, 1, 2].map((i) => gl.getVertexAttrib(i, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING))];
    gl.bindVertexArray(null);
    gl.deleteVertexArray(array);
    new Set(buffers).forEach((buffer) => buffer && gl.deleteBuffer(buffer));
  };
  const born = new Map();
  // Those on their way up to the card.
  const rising = new Map();
  // Set once the city has its first view, before which a street may appear whole.
  let open = false;
  const arrived = (one, now = performance.now() / 1000) => Math.min(1, (now - (born.get(one) ?? -Infinity)) / ARRIVE);
  const onDemand = createStreets(placed.filter(coming), {
    limit: GATES,
    workers,
    add: (one, shapes, grounds, lawns) => {
      let job = rising.get(one);
      if (!job) {
        job = { todo: Object.entries(shapes).flatMap(([name, list]) => list.map((mesh) => [name, mesh])), parts: Object.fromEntries(Object.keys(shapes).map((name) => [name, []])) };
        rising.set(one, job);
      }
      // A whole street is tens of megabytes: it goes up over as many frames as it takes, and then its plants are sorted
      // over some more.
      if (job.todo.length) {
        const until = performance.now() + UPLOAD;
        do {
          const [name, mesh] = job.todo.shift();
          job.parts[name].push(weave(mesh));
        } while (job.todo.length && performance.now() < until);
        if (job.todo.length || hasSward(one)) return false;
      }
      if (lawns) supply(one, lawns);
      if (hasSward(one) && !sward.raise(one)) return false;
      rising.delete(one);
      join(assemble(one, job.parts, grounds ?? groundsOf(one, shapes)));
      if (open) born.set(one, performance.now() / 1000);
      return true;
    },
    whole: (one) => arrived(one) === 1,
    drop: (one) => {
      sward.drop(one);
      const at = monuments.findIndex((m) => m.place === one);
      const gone = at < 0 ? rising.get(one)?.parts : monuments.splice(at, 1)[0];
      if (!gone) return;
      (at < 0 ? Object.keys(gone) : gone.names).forEach((name) => gone[name].forEach(({ array }) => free(array)));
      rising.delete(one);
      born.delete(one);
    },
  });
  // Those wholly arrived. From one frame on they stand in place of their estimated houses, on the screen and on the maps.
  const landed = new Set();
  onDemand.listen((one, there) => {
    landed[there ? 'add' : 'delete'](one);
    changes += 1;
  });
  await breathe(0.95);
  const walks = walkShelf(laid, ({ rows, pieces, joints }) => {
    // A copy of the roads for the sidewalk pass, in which the rows that were cut never open.
    const kept = roadRows.slice();
    rows.forEach((row) => { kept[row * 6 + 5] = 65535; });
    const held = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, held);
    gl.bufferData(gl.ARRAY_BUFFER, kept, gl.STATIC_DRAW);
    const { array, count } = mesh(flat);
    const cuts = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cuts);
    gl.bufferData(gl.ARRAY_BUFFER, pieces, gl.STATIC_DRAW);
    [[4, 0], [2, 16], [2, 24]].forEach(([size, offset], i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, 32, offset);
      gl.vertexAttribDivisor(i + 1, 1);
    });
    const bent = jointed(joints);
    return { held, pieces: { array, count, bent, many: pieces.length / 8 } };
  }, ({ held, pieces }) => {
    free(pieces.array);
    gl.deleteBuffer(pieces.bent);
    gl.deleteBuffer(held);
  });
  const walksIn = walks.in;
  // Made off the main thread and not awaited, so nothing waits for it.
  let cutter = null;
  // Without its worker the map's sidewalks stay whole: cutting them here would stall a city already open.
  const recut = () => {
    uncut = false;
    cutter?.terminate();
    try {
      cutter = new Worker(new URL('./walk-worker.js', import.meta.url), { type: 'module' });
    } catch (error) {
      console.warn('Sidewalk worker could not start:', error.message);
      return;
    }
    cutter.onmessage = ({ data: { done, key, ...cut } }) => {
      if (done) cutter.terminate();
      else walks.add(key, cut);
    };
    cutter.onerror = (error) => {
      console.warn('Sidewalk worker failed:', error.message);
      cutter.terminate();
    };
    cutter.postMessage({ roads: roadRows, noSidewalk, size: { width: city.width, depth: city.depth }, laid });
  };
  const pine = woven(pineMesh(), [3, 3]);
  const beast = woven(beastMesh(), [3, 3]);

  const grounds = new Map([[null, measured]]);
  const groundOf = (id) => {
    if (!grounds.has(id)) grounds.set(id, shapeGround(id, { cols, rows, width: city.width, depth: city.depth }));
    return grounds.get(id);
  };
  // The invented grounds are shaped off the main thread; one asked for before its turn comes is shaped here instead.
  const prepare = (ids) => {
    materialsShown.make();
    const shaping = new Worker(new URL('./relief-worker.js', import.meta.url), { type: 'module' });
    let left = ids.length;
    shaping.onmessage = ({ data: { id, ground: shaped } }) => {
      if (!grounds.has(id)) grounds.set(id, shaped);
      if (--left === 0) shaping.terminate();
    };
    shaping.onerror = (error) => { console.warn('Relief worker failed, shaping on demand:', error.message); shaping.terminate(); };
    if (left) shaping.postMessage({ ids, size: { cols, rows, width: city.width, depth: city.depth } });
  };
  const mixed = new Float32Array(measured.length);
  let shown = 'null';
  // The ground itself changes between eras, so the blend lives here and both the shaders and heightAt read it.
  const morph = ({ from, to, blend }) => {
    const key = from === to ? `${from}` : `${from} ${to} ${blend}`;
    if (key === shown) return;
    shown = key;
    const a = groundOf(blend === 1 ? to : from);
    const b = groundOf(blend === 0 ? from : to);
    if (a === b) ground = a;
    else {
      ground = mixed;
      for (let i = 0; i < a.length; i++) ground[i] = a[i] + (b[i] - a[i]) * blend;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, ground);
  };

  const heightAt = (x, z, sea = 0) => groundHeight(notches, ground, cols, rows, (x / city.width) * cols - 0.5, (z / city.depth) * rows - 0.5, sea, ground === measured);
  // Each block of houses, rocks, road and river is boxed on the measured ground, so what the hills hide of it can be left out.
  boxHouses(city3d, city, heightAt);
  boxRocks(cliffs);
  boxCells(roadCells, 6, city, heightAt);
  boxCells(streamCells, STRIDE, city, heightAt);
  const partBall = partBalls(heightAt, city.width / cols, city.depth / rows);
  const horizon = createHorizon(occluderGrid({ ground: measured, cols, rows, width: city.width, depth: city.depth, cut: notches.values(), cutDepth: NOTCH_DEPTH }));
  // Whether a square has any ground above the sea, looked at every 23 m or so.
  const dry = (x, z, size, sea) => {
    const n = Math.ceil(size / 23);
    for (let k = 0; k < (n + 1) ** 2; k++) if (heightAt(x + ((k % (n + 1)) / n - 0.5) * size, z + (Math.floor(k / (n + 1)) / n - 0.5) * size, -1e4) > sea) return true;
    return false;
  };

  // The ground's cells are not square: about 28 m east to west and 31 m north to south.
  const [cellX, cellZ] = [city.width / cols, city.depth / rows];
  // A light mode starts at its lowest resolution: a first frame too heavy for an old GPU can hang it before it is ever timed.
  const FULL = { within: { leaves: LEAVES, sprigs: SPRIGS, shadows: SHADOWS, sward: 1, rocks: ROCK_NEAR, rich: RICH, palms: PALM_NEAR, understory: UNDER }, understory: UNDERSTORY };
  let given = 0;
  let { within, understory } = budgetFor(light, FULL);
  const pace = light ? createPace({ most: 1, least: light > 1 ? 0.4 : 0.6, start: 0, late: 25, steps: 2 - light, rise: false }) : createPace({ least: 0.9, late: 25, steps: 3 });
  const peaks = new Map();
  const peakOf = (heights) => peaks.get(heights) ?? peaks.set(heights, heights.reduce((a, b) => Math.max(a, b), 0)).get(heights);
  let part = [0, 0];
  // Marks the end of the last frame given to the GPU, while frames are taken one at a time.
  let fence = null;
  let fencedAt = 0;
  // A fence some driver never signals must not freeze the picture, so it is given up after a second.
  const ready = () => {
    if (!fence || gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.UNSIGNALED) return true;
    if (performance.now() - fencedAt < 1000) return false;
    gl.deleteSync(fence);
    fence = null;
    return true;
  };
  // While a frame is profiled, where each step of draw() ended, with the draws counted so far.
  let laps = null;
  const lapPixel = new Uint8Array(4);
  const sunMaps = createLamps(gl, light);
  const groundMask = createGroundMask(gl, light);
  const lap = (name) => {
    if (laps) laps.push({ name, at: performance.now(), ...laps.counted });
  };
  const draw = (view, moment, time) => {
    morph(moment);
    upload();
    if (pace.detail() !== given) ({ within, understory } = budgetFor(light, FULL, (given = pace.detail())));
    const [w, h] = (part = fit(canvas, pace.ratio(), pace.full()));
    const eye = eyeOf(view, (x, z) => heightAt(x, z, moment.sea));
    const clearance = eye[1] - heightAt(eye[0], eye[2], moment.sea);
    const camera = viewMatrix(view, eye, w / h, clearance);
    let sees = lens(camera);
    const fromEye = viewMatrix(view, [0, 0, 0], w / h, clearance);
    // The camera in use, and whether it is a lamp's, drawing what casts onto a sun map.
    let seeing = camera, casting = false, texel = 0;
    clearLots(moment.year);
    replant(eye, clearance, moment.year, within.sward);
    // A descent in the middle of the warm-up takes over: the maps it left are partial.
    if (pinned && !warming && clearance < within.shadows) { pinned = false; sunMaps.forget(); }
    const streets = pinned && !warming ? { shown: modeled, changed: false } : swap(eye, clearance);
    modeled = streets.shown;
    // The estimated houses stand until the street that takes their place has wholly arrived.
    const taken = retake(new Set([...modeled].filter((one) => landed.has(one))));
    if (taken) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gone);
      gl.bufferSubData(gl.ARRAY_BUFFER, taken.first * 2, taken.years, taken.first, taken.length);
    }
    const peak = Math.max(peakOf(groundOf(moment.from)), peakOf(groundOf(moment.to)));
    // Also as a street passes in or out of its drawing distance.
    if (taken) changes += 1;
    lap('start');

    const use = ({ handle, at }, cast = 0) => {
      gl.useProgram(handle);
      gl.uniformMatrix4fv(at('nearby'), false, casting ? seeing : fromEye);
      gl.uniform3fv(at('origin'), casting ? [0, 0, 0] : eye);
      sunMaps.upload(at, casting);
      groundMask.upload(at);
      gl.uniform1i(at('materials'), MATERIAL_UNIT);
      gl.uniform1f(at('materialsShown'), materialsShown());
      gl.uniform3fv(at('eye'), eye);
      gl.uniform3fv(at('sun'), SUN);
      gl.uniform2f(at('span'), city.width, city.depth);
      gl.uniform2f(at('cells'), cols, rows);
      gl.uniform4f(at('moment'), moment.year, moment.natural, moment.sea, moment.cool);
      gl.uniform4f(at('cover'), moment.wild, moment.sand, moment.ice, moment.lava);
      gl.uniform3fv(at('haze'), moment.haze);
      gl.uniform3fv(at('zenith'), moment.sky);
      gl.uniform1f(at('beasts'), moment.beasts);
      gl.uniform1fv(at('shares'), growthWeights(moment.year, city.growth.years));
      gl.uniform1f(at('thrown'), cast);
      // Meters to a texel of the sun map being drawn.
      gl.uniform1f(at('lampGrain'), texel);
      gl.uniform1f(at('surveyed'), surveyed ? 1 - Math.min(1, Math.abs(moment.sea)) : 0);
      gl.uniform4f(at('bar'), bar.x, bar.z, ...BAR.seaward);
      gl.uniform2f(at('barSize'), BAR.along, BAR.across);
      gl.uniform2f(at('plain'), plain.x, plain.z);
      gl.uniform1f(at('lavish'), light ? 0 : 1);
      gl.uniform4f(at('mouth'), mouth.x, mouth.z, ...MOUTH.seaward);
      gl.uniform4fv(at('shoals'), shoals);
      gl.uniform1f(at('time'), time);
      gl.uniform1f(at('swell'), swellSince === null ? 0 : Math.min(1, (performance.now() - swellSince) / 1500));
      gl.uniform1f(at('finishShown'), finishShown());
      ['ground', 'today', 'before', 'growth', 'y1975', 'y2000', 'arrival', 'stony', 'banks', 'taken', 'sprigs', 'echo', 'grass', 'caps'].forEach((name, i) => gl.uniform1i(at(name), i));
      gl.uniform1i(at('finishMap'), FINISH_UNIT);
      return at;
    };

    const surveyed = [moment.from, moment.to].every((id) => groundOf(id) === measured);
    // For the eye's own picture only: what hides a house from it may not hide the shadow the house casts.
    const map = surveyed ? horizon(eye, { clearance, near: nearPlane(clearance) }) : null;
    const shown = map ? (block) => sees(...block.ball) && !covered(map, block) : () => true;
    let at;
    const paintSky = () => {
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    at = use(programs.sky);
    gl.uniformMatrix4fv(at('unproject'), false, invert(camera));
    gl.uniform2f(at('screen'), w, h);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    };

    // The bands of a mesh that stays, of the one that gives way and of the one that takes its place when a change of shape
    // has gone as far as kept, from 0 to 1. A band this wide is the same at every distance.
    const stays = [-2, -1, 1e8, 2e8];
    const gives = (kept) => [-2, -1, -kept * 1e7, (1 - kept) * 1e7];
    const takes = (kept) => [-kept * 1e7, (1 - kept) * 1e7, 1e8, 2e8];
    const now = performance.now() / 1000;
    const honor = (part, cast, solidOnly) => {
      let current = null;
      // Everything that discards is drawn after everything that does not. One discarding mesh among the others costs the GPU
      // the hidden surfaces it would have left out, which on these streets was 8 to 11 ms a frame.
      const ordered = drawOrder(monuments, eye);
      (solidOnly && part !== 'floor' ? [false] : [false, true]).forEach((discards) => ordered.forEach((one) => {
        const { model, x, z, turn, from, to, lies, reach } = one;
        // Only the floors of a sown street are laid for depth: they lie in many patches, one over another.
        if (part === 'floor' && solidOnly && !one.sown) return;
        const lod = part === 'body' && one.far && !cast ? lodAt(one, eye, clearance, now) : { shape: 'body', kept: 1 };
        const shape = cast ? shadowOf(one, part) : lod.shape === 'far' ? one.far : one[part];
        if (!shape || moment.year < from || moment.year >= to || (cast && (model === 'pool' || model === 'ledge'))) return;
        const limit = cast || (model !== 'street' && (lies || part === 'floor') ? PAVED : model === 'street' ? GATES : model === 'pool' ? POOLS : /gate/i.test(model) ? GATES : MONUMENTS);
        const off = one.swaps ? !modeled.has(one.place) || (cast && tooFar(one, eye, clearance, cast)) : tooFar(one, eye, clearance, limit);
        // A street is low and lies along its own points, so it needs little margin to be left out when behind the view.
        if (off || !sees(x, heightAt(x, z), z, (model === 'street' ? 30 : 130) + reach)) return;
        // Half faded in it casts nothing yet: its estimated houses still do.
        if (cast && model === 'street' && !landed.has(one.place)) return;
        // Both rounds have to find a street as far in as each other, or one that arrives between them lacks a half.
        const coming = arrived(one.place, now);
        const fading = lod.kept < 1 || coming < 1;
        const other = lod.shape === 'far' ? one[part] : one.far;
        const drawn = coming < 1 ? [[shape, takes(coming)]] : fading ? [[other, gives(lod.kept)], [shape, takes(lod.kept)]] : [[shape, stays]];
        // Laid for depth a floor is whole, while painted it may still be coming in: the land and rivers it kept off would
        // leave the sky in every spot it has yet to fill.
        if (solidOnly && fading) return;
        drawn.forEach(([chunks, band]) => {
          // What discards makes the GPU shade the ground under it as well, so only leaf cards and a fade are drawn that way.
          // Field stone is drawn apart. A sun map and depth alone ask nothing of a surface, so there it goes with the rest.
          const apart = !cast && !solidOnly && model !== 'ledge';
          [false, true].forEach((stone) => {
            // A mesh is in this order: plain, then stone, then cards. While it fades all of it is drawn by those that discard.
            const runs = chunks.flatMap(({ array, count, cards, rare = 0 }) => {
              const own = apart ? rare : 0;
              const [plain, solid] = [count - cards - own, count - cards];
              let ranges = stone ? [[plain, own]] : [[0, plain]];
              if (discards) ranges = stone ? [] : [[solid, cards]];
              if (fading) ranges = !discards ? [] : stone ? [[plain, own]] : own ? [[0, plain], [solid, cards]] : [[0, count]];
              return ranges.filter(([, length]) => length).map((range) => [array, ...range]);
            });
            if (!runs.length) return;
            // The granite of a ledge reaches under the river and is cut off at the water, so it keeps the program that can.
            const street = part === 'floor' && model === 'street';
            const program = discards ? (stone ? programs.stonyCutout : street ? programs.floorCutout : programs.cutout)
              : cast || model === 'ledge' ? programs.landmark : stone ? programs.stony : street ? programs.floor : programs.solid;
            if (current !== program) {
              current = program;
              at = use(program, cast);
              // Laid for its depth alone, a wall is shaded as for a sun map: not at all.
              if (solidOnly) gl.uniform1f(at('thrown'), 1);
            }
            gl.uniform4f(at('band'), ...band);
            gl.uniform3f(at('place'), x, z, turn);
            gl.uniform3f(at('shift'), ...(casting ? [x, 0, z] : [x - eye[0], -eye[1], z - eye[2]]));
            gl.uniform1f(at('lies'), part === 'floor' && lies !== 3 ? 1 : lies);
            gl.uniform1f(at('floored'), part === 'floor' ? 1 + (one.rank ?? 0) : 0);
            runs.forEach(([array, first, length]) => {
              gl.bindVertexArray(array);
              gl.drawElements(gl.TRIANGLES, length, gl.UNSIGNED_SHORT, first * 2);
            });
          });
        });
      }));
    };
    const plantOut = (cast) => ['blades', 'solid', 'leafy'].forEach((kind) => {
      const drawn = [...beds.values()].filter((bed) => bed.many && (bed.leafy ? 'leafy' : bed.solid ? 'solid' : 'blades') === kind);
      // Blades are too thin to shade anything worth the draw.
      if (!drawn.length || (cast && kind === 'blades')) return;
      // Only leaf cards discard: what is solid is shaded once, behind nothing.
      at = use(kind === 'leafy' ? programs.leaves : programs.blades, cast);
      gl.uniform4f(at('band'), -2, -1, 1e8, 2e8);
      drawn.forEach((bed) => {
        gl.bindVertexArray(bed.array);
        gl.drawElementsInstanced(gl.TRIANGLES, bed.count, gl.UNSIGNED_SHORT, 0, bed.many);
      });
    });
    // The walls lay their depth first: ground, shadows and trees behind them are then never shaded, which on a street of
    // walls is most of the ground. They are painted later in their turn.
    const layWalls = () => {
      if (!surveyed || !stencil) return;
      gl.colorMask(false, false, false, false);
      // Whatever lays its depth marks the high bit of the stencil, which keeps the rivers off it: the depth they leave behind
      // is only near the ground's, and where it fell in front of a floor or the foot of a trunk neither that nor the land got
      // painted and the sky showed through.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilMask(UNDERLAID);
      gl.stencilFunc(gl.ALWAYS, UNDERLAID, UNDERLAID);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      honor('body', 0, true);
      // The ground of a street too: then each spot of it is shaded once, and the land under it not at all.
      honor('floor', 0, true);
      gl.disable(gl.STENCIL_TEST);
      gl.stencilMask(255);
      gl.colorMask(true, true, true, true);
    };

    const clearing = placed.find((l) => l.model === 'summit' && moment.year >= l.from);
    const useGround = (program) => {
      at = use(program);
      gl.uniform3f(at('lawn'), clearing?.x ?? 0, clearing?.z ?? 0, clearing?.clear ?? 0);
      gl.uniform4fv(at('field'), city.lawn);
    };
    const paintGround = () => {
    // Land drawn over what was laid hides it, and takes its mark away: a floor under the ground must leave the river above it
    // whole.
    gl.enable(gl.STENCIL_TEST);
    gl.stencilMask(UNDERLAID);
    gl.stencilFunc(gl.ALWAYS, 0, UNDERLAID);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    // First the raised sea, so the flat one under it is never painted.
    if (surveyed && clearance < SEA_FROM && (swellSince !== null || warming) && Math.abs(moment.sea) < 0.5 && moment.sand + moment.ice + moment.lava < 0.05) {
      useGround(programs.sea);
      gl.uniform1f(at('first'), Math.max(1.2, clearance * 0.5));
      gl.bindVertexArray(sea.array);
      for (let k = 0; k < WEDGES; k++) {
        const a = ((k + 0.5) / WEDGES) * Math.PI * 2;
        if (!sees(eye[0] + Math.cos(a) * 230, moment.sea, eye[2] + Math.sin(a) * 230, 250)) continue;
        gl.uniform1f(at('wedge'), (k / WEDGES) * Math.PI * 2);
        gl.drawElements(gl.TRIANGLES, sea.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    useGround(programs.land);
    gl.bindVertexArray(land.array);
    groundTiles({ cols, rows, cellX, cellZ, least: TILE, eye, clearance, peak, sees }).forEach(([x, y, size]) => {
      gl.uniform3f(at('tile'), x, y, size / TILE);
      const drawn = tileFor(x, y, size, TILE, cutTile, land);
      gl.bindVertexArray(drawn.array);
      gl.drawElements(gl.TRIANGLES, drawn.count, gl.UNSIGNED_SHORT, 0);
    });
    gl.disable(gl.STENCIL_TEST);
    gl.stencilMask(255);
    };
    const blend = (paint) => {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      paint();
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    const paintWays = () => {
    if (surveyed && moment.sea > -5) {
      at = use(programs.stream);
      gl.bindVertexArray(stream.array);
      const rivers = runsOf(streamCells.blocks, shown, 2);
      const pass = (step) => {
        gl.uniform1f(at('step'), step);
        inRuns(stream, rivers, STRIDE * 2, reaches);
      };
      gl.enable(gl.STENCIL_TEST);
      // The three passes count in the low bits and pass over every spot still marked as laid.
      gl.stencilMask(UNDERLAID - 1);
      gl.stencilFunc(gl.GEQUAL, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false);
      pass(0);
      gl.colorMask(true, true, true, true);
      // The stretch that claimed a spot paints it, a hair nearer than its claim; the stencil lets only the first of a tie through.
      gl.stencilFunc(gl.EQUAL, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.depthFunc(gl.LEQUAL);
      blend(() => pass(1));
      gl.colorMask(false, false, false, false);
      gl.depthFunc(gl.ALWAYS);
      // Where the river was painted, the depth goes back to the ground under it.
      gl.stencilFunc(gl.NOTEQUAL, 0, UNDERLAID - 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      pass(2);
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.STENCIL_TEST);
      gl.stencilMask(255);
    }
    lap('rivers');
    if (moment.natural < 1) {
      blend(() => {
        at = use(programs.road);
        const ways = runsOf(roadCells.blocks, shown, 2);
        const cut = clearance < 400 ? walksIn(moment.year) : null;
        // A sidewalk has faded out by 420 m (ROAD_FRAGMENT), so no block farther off is sent for it.
        const beside = runsOf(roadCells.blocks, (block) => shown(block) && Math.hypot(...eye.map((v, i) => block.ball[i] - v)) < 420 + block.ball[3], 2);
        // Sidewalks, then the asphalt. In the past the earth goes under both, and what is paved comes last (lay, ROAD_VERTEX).
        const paved = clearance < 400 ? [[1, 0], [0, 0]] : [[0, 0]];
        (moment.year <= source.PAST ? [[0, 1], ...paved.map(([walk]) => [walk, walk ? 0 : 2])] : paved).forEach(([walk, lay]) => {
          gl.uniform1f(at('walk'), walk);
          gl.uniform1f(at('lay'), lay);
          const held = walk && cut ? cut.held : road.held;
          gl.bindVertexArray(road.array);
          inRuns({ held, count: road.count }, walk ? beside : ways, 12, [[4, 0], [2, 8]], roadJoints);
          // The sidewalk lies at the two edges and the past's earth pass draws no highway, so neither needs the strips.
          const face = walk || lay === 1 ? road : strips;
          gl.bindVertexArray(face.array);
          inRuns({ held, count: face.count }, highway, 12, [[4, 0], [2, 8]], roadJoints);
          if (!walk || !cut?.pieces.many) return;
          gl.bindVertexArray(cut.pieces.array);
          scatter(cut.pieces.count, cut.pieces.many);
        });
      });
    }

    lap('roads');
    if (surveyed && moment.year > 1900) {
      use(programs.bridge);
      gl.bindVertexArray(bridge.array);
      scatter(bridge.count, long.length / 6);
    }
    };

    const build3d = (cast) => {
      use(programs.box, cast);
      let shape = null;
      city3d.blocks.forEach((block) => {
        const { first, count, x, z } = block;
        const away = Math.hypot(x - eye[0], z - eye[2], clearance) - city3d.radius;
        // A shadow may reach into the view from a block outside it or out of sight, so the casters keep a wide margin.
        if (cast && away > cast) return;
        if (cast || !surveyed ? !sees(x, heightAt(x, z), z, city3d.radius + 150) : !shown(block)) return;
        // What casts is never the plainer shape, whose flat lid would lie over a recessed roof; the plain roof stands above that one.
        const wanted = cast || away < within.rich ? rich : box;
        if (wanted !== shape) {
          shape = wanted;
          gl.bindVertexArray(shape.array);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, shape.held);
        for (let i = 0; i < 4; i++) gl.vertexAttribPointer(i + 1, 2, gl.UNSIGNED_SHORT, true, 16, first * 16 + i * 4);
        gl.bindBuffer(gl.ARRAY_BUFFER, gone);
        gl.vertexAttribPointer(5, 1, gl.UNSIGNED_SHORT, false, 2, first * 2);
        scatter(shape.count, count);
      });
    };

    const ahead = Math.min(view.distance, GROVE.step * GROVE.side * 0.3);
    const back = view.distance > ahead ? view.distance - ahead : 0;
    const a = (view.yaw * Math.PI) / 180;
    const plant = (cast, kind, shape, grid, [x, z] = [view.x - Math.sin(a) * back, view.z + Math.cos(a) * back], ring = [0, 1e5]) => {
      const { step, side, part } = grid;
      at = use(kind, cast);
      gl.uniform4f(at('grove'), x, z, step, side);
      gl.uniform1f(at('pine'), shape === pine ? 1 : 0);
      gl.uniform1f(at('listed'), 0);
      gl.uniform1f(at('under'), grid === understory ? 1 : 0);
      gl.uniform2f(at('ring'), ...ring);
      if (grid === understory) {
        const { ends, halves } = lanesAt(x, z, ring[1], moment.year);
        gl.uniform4fv(at('lanes'), ends);
        gl.uniform1fv(at('laneHalf'), halves);
      }
      const fade = kind === programs.tree && grid === GROVE && ring[0] > 0;
      gl.uniform4f(at('band'), fade ? ring[0] : -2, fade ? ring[0] + LAST : -1, 1e8, 2e8);
      if (kind === programs.leafy) {
        gl.uniform1f(at('species'), 0);
        gl.uniform2f(at('layers'), SPECIES[0].layer, SPECIES[0].layer);
      }
      gl.bindVertexArray(shape.array);
      const [cx, cz] = [Math.floor(x / step), Math.floor(z / step)];
      const reach = part * step * 0.75;
      const parts = Array.from({ length: (side / part) ** 2 }, (_, k) => [k % (side / part), Math.floor(k / (side / part))].map((v) => v * part));
      // The nearest first, so that what they hide is never painted.
      const off = ([i, j]) => Math.hypot(i + (part - side) / 2, j + (part - side) / 2);
      for (const [i, j] of parts.sort((m, n) => off(m) - off(n))) {
        const [px, pz] = [i, j].map((v, k) => ([cx, cz][k] + v + (part - side) / 2) * step);
        if (Math.hypot(px - x, pz - z) - reach > (side * step) / 2 && kind === programs.tree) continue;
        // Trees stand in the ring of distances this mesh is for; a part all beyond it has none to draw.
        if (shape !== pine && Math.hypot(px - eye[0], pz - eye[2]) - reach >= ring[1]) continue;
        if (cast && Math.hypot(px - eye[0], pz - eye[2], clearance) - reach > cast) continue;
        // The eye's picture takes the ball the part's own ground fills; shadows, and a sea away from today's, a wide margin.
        const met = !cast && surveyed && moment.sea === 0 ? sees(...partBall(px, pz, (part * step) / 2)) : sees(px, heightAt(px, pz, moment.sea), pz, reach + 120);
        if (!met) continue;
        if (kind !== programs.beast && !dry(px, pz, part * step, moment.sea)) continue;
        gl.uniform3f(at('part'), i, j, part);
        const drawn = shape === tree && Math.hypot(px - eye[0], pz - eye[2], clearance) - reach > COARSE ? roughTree : shape;
        gl.bindVertexArray(drawn.array);
        scatter(drawn.count, part ** 2);
      }
    };
    // Onto a sun map go either the things that stay put or those that move.
    const visit = (cast, moving = false) => {
      at = use(programs.thing, cast);
      things.forEach(({ blocks, radius, where, makes }, kind) => makes.forEach(({ array, count, from, within }) => {
        if (cast && moving !== (kind === STROLLING || kind >= AFLOAT)) return;
        // The boats are those of one morning of 2026.
        if (kind >= AFLOAT ? (cast && from > 0) || moment.year < 2015 : moment.year < PEOPLE_SINCE) return;
        const reach = Math.min(within, cast || within);
        gl.uniform1f(at('kind'), kind);
        gl.uniform1f(at('within'), reach);
        gl.uniform1f(at('from'), from);
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, where);
        blocks.forEach((block) => {
          const { first, x, z } = block;
          if (Math.hypot(x - eye[0], z - eye[2], clearance) - radius > reach || !sees(x, 0, z, radius + 20)) return;
          gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, first * 16);
          scatter(count, standing(block, moment.year));
        });
      }));
    };
    const line = (cast) => {
      at = use(programs.palm, cast);
      gl.uniform1f(at('close'), within.palms);
      if (!cast) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      [palm, nearPalm].forEach((shape) => {
        gl.uniform1f(at('detail'), shape === nearPalm ? 1 : 0);
        const [from, to] = [within.palms - HANDOVER, within.palms + HANDOVER];
        if (shape === nearPalm) gl.uniform4f(at('band'), -2, -1, from, to);
        else gl.uniform4f(at('band'), from, to, 1e8, 2e8);
        gl.bindVertexArray(shape.array);
        gl.bindBuffer(gl.ARRAY_BUFFER, planted);
        shore.blocks.forEach((block) => {
          const { first, x, z } = block;
          const away = Math.hypot(x - eye[0], z - eye[2], clearance) - shore.radius;
          if (away > (cast || PALM_FAR) || (shape === nearPalm && away > within.palms + HANDOVER) || !sees(x, 0, z, shore.radius + 30)) return;
          gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, first * 16);
          scatter(shape.count, standing(block, moment.year));
        });
      });
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    };
    const pile = (cast) => {
      at = use(programs.rock);
      gl.uniform1f(at('close'), within.rocks);
      gl.uniform1f(at('detail'), 0);
      gl.bindVertexArray(rock.array);
      gl.bindBuffer(gl.ARRAY_BUFFER, strewn);
      let near = 0;
      cliffs.blocks.forEach((block) => {
        const { first, slabs, count, x, z } = block;
        const away = Math.hypot(x - eye[0], z - eye[2], clearance) - cliffs.radius;
        // A rock the eye does not see may still throw its shadow into the view.
        if (cast ? !sees(x, 0, z, cliffs.radius + 20) : !shown(block)) return;
        [1, 2].forEach((i) => gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, first * 32 + (i - 1) * 16));
        scatter(rock.count, away > BOULDERS ? slabs : count);
        if (away > within.rocks) return;
        // A metre to spare: the shader has the last word on which are near.
        for (let k = first * 8; k < (first + count) * 8; k += 8) {
          const r = cliffs.rocks;
          if (Math.hypot(r[k] - eye[0], r[k + 1] - eye[1], r[k + 2] - eye[2]) > within.rocks + 1) continue;
          picked.set(r.subarray(k, k + 8), near * 8);
          near += 1;
        }
      });
      if (!near) return;
      gl.uniform1f(at('detail'), 1);
      gl.bindVertexArray(nearRock.array);
      gl.bindBuffer(gl.ARRAY_BUFFER, nearStrewn);
      gl.bufferData(gl.ARRAY_BUFFER, picked.subarray(0, near * 8), gl.STREAM_DRAW);
      [1, 2].forEach((i) => gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16));
      scatter(nearRock.count, near);
    };
    const enclose = (cast) => {
      at = use(programs.wall, cast);
      gl.bindVertexArray(stretch.array);
      gl.bindBuffer(gl.ARRAY_BUFFER, fenced);
      fences.blocks.forEach(({ first, count, x, z }) => {
        if (Math.hypot(x - eye[0], z - eye[2], clearance) - fences.radius > (cast || WALLS) || !sees(x, heightAt(x, z), z, fences.radius + 40)) return;
        gl.vertexAttribPointer(1, 4, gl.UNSIGNED_SHORT, true, 16, first * 16);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, false, 16, first * 16 + 8);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, stretch.count, count);
      });
    };
    const splash = (program, { array, count }, held, { blocks, radius }, within, attributes, kind = 0) => blend(() => {
      at = use(program);
      gl.uniform1f(at('kind'), kind);
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, held);
      blocks.forEach(({ first, count: times, x, z }) => {
        if (Math.hypot(x - eye[0], z - eye[2], clearance) - radius > within || !sees(x, 0, z, radius + 20)) return;
        attributes.forEach((i, k) => gl.vertexAttribPointer(i, 4, gl.FLOAT, false, attributes.length * 16, (first * attributes.length + k) * 16));
        gl.drawArraysInstanced(gl.TRIANGLES, 0, count, times);
      });
    });
    // The trees near enough to show their leaves, each with the mesh of its species.
    const leaves = (cast, near, far) => {
      const { list, draws } = picks({
        eye, sees, cast, near, far, ...sightOf(moment),
        height: (x, z) => heightAt(x, z, moment.sea),
        taken: takenBy(held, lotsHeld, surveyed, moment.year),
        listed: moment.natural < 1 && shore.shade,
      });
      if (!draws.length) return;
      at = use(programs.leafy, cast);
      gl.uniform4f(at('grove'), 0, 0, 8, 0);
      gl.uniform1f(at('pine'), 0);
      gl.uniform1f(at('listed'), 1);
      gl.uniform1f(at('under'), 0);
      gl.uniform2f(at('ring'), 0, 1e5);
      gl.bindBuffer(gl.ARRAY_BUFFER, chosen);
      gl.bufferData(gl.ARRAY_BUFFER, list, gl.STREAM_DRAW);
      draws.forEach((draw) => {
        const kind = SPECIES[draw.species];
        const { shape, fine } = drawnWith(draw, closeMesh, distant);
        gl.uniform1f(at('species'), draw.species);
        gl.uniform2f(at('layers'), ...layersOf(kind, fine));
        const close = nearOf(draw.species, near);
        gl.uniform4f(at('band'), ...bandOf(draw.near, close, far));
        gl.bindVertexArray(shape.array);
        gl.bindBuffer(gl.ARRAY_BUFFER, chosen);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, draw.first * 16);
        scatter(shape.count, draw.count);
        // The mesh is shared with the understory, whose draws have no places: left on, the list is too short for them and the card refuses the draw.
        gl.disableVertexAttribArray(3);
      });
    };
    const grow = (cast) => {
      if (clearance >= GROVE.reach) return;
      if (moment.sand + moment.ice + moment.lava < 0.05) {
        const [near, far] = [clearance < within.leaves ? within.leaves : 0, clearance < within.sprigs ? within.sprigs : 0];
        // The nearest first, so that the forest they hide is not shaded.
        if (!cast) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        leaves(cast, near, far);
        if (!cast && clearance < within.understory) plant(0, programs.leafy, distant(0), understory, [eye[0], eye[2]], [0, within.understory]);
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        plant(cast, programs.tree, tree, GROVE, undefined, [far ? far - LAST : 0, 1e5]);
        if (moment.cool > 0.5) plant(cast, programs.tree, pine, PINES);
      }
      if (moment.natural < 1) line(cast);
      if (moment.beasts > 0.6 && !cast) plant(0, programs.beast, beast, HERD);
    };

    // What casts: the same geometry, seen from a lamp. Trees stay off the town map, where they would not be told apart.
    const paintCasters = (lamp) => {
      const view3d = sees;
      seeing = lamp.matrix;
      casting = true;
      texel = (lamp.half * 2) / lamp.size;
      sees = lens(lamp.matrix);
      if (lamp.layer === MOVERS) {
        if (surveyed) visit(lamp.reach, true);
        [seeing, casting, sees] = [camera, false, view3d];
        return;
      }
      if (moment.year > 1900) build3d(lamp.reach);
      if (lamp.layer !== 2) grow(lamp.reach);
      if (surveyed) {
        visit(lamp.reach);
        honor('body', lamp.reach);
        plantOut(lamp.reach);
        if (moment.year > 1975) enclose(lamp.reach);
        if (lamp.layer === 0) pile(lamp.reach);
      }
      [seeing, casting, sees] = [camera, false, view3d];
    };
    const sunny = within.shadows > 0 && clearance < within.shadows && moment.sand + moment.ice + moment.lava < 0.05;
    const casts = sunny ? planLamps({ eye, target: [view.x, view.z], clearance, ground: (x, z) => heightAt(x, z, moment.sea), light }) : [];
    // A street that came or left is on or off every map in the frame that shows it so; other changes take one map a frame.
    sunMaps.update(casts, lampStamp(moment, surveyed), paintCasters, `${changes}`, warming ? undefined : performance.now(), changes !== shaded);
    shaded = changes;
    lap('sun maps');
    // A warming draw is of another time and is never seen.
    if (!warming) {
      const mark = sunMaps.mark();
      groundMask.update(eye, lampStamp(moment, surveyed), mark === null ? null : `${mark} ${changes}`, casts.length > 0, (region) => {
        const at = use(programs.mask);
        gl.uniform3f(at('region'), ...region);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }, performance.now());
      lap('ground mask');
    }
    paintSky();
    lap('sky');
    layWalls();
    lap('wall depth');
    paintGround();
    lap('sea and ground');
    paintWays();
    gl.depthFunc(gl.LEQUAL);
    if (surveyed) honor('floor', 0);
    gl.depthFunc(gl.LESS);
    lap('bridges and floors');
    if (surveyed) pile();
    lap('rocks');
    const breaking = surveyed && Math.abs(moment.sea) < 0.5 && moment.sand + moment.ice + moment.lava < 0.05;
    if (breaking) splash(programs.collar, collar, strewn, cliffs, COLLARS, [1, 2]);
    lap('surf on rocks');
    if (moment.year > 1900) build3d(0);
    lap('buildings');
    grow(0);
    lap('trees and palms');
    if (surveyed) visit(0);
    lap('boats and things');
    // What laid its depth first has to pass at that same depth.
    gl.depthFunc(gl.LEQUAL);
    if (surveyed) ['body', 'rocks'].forEach((part) => honor(part, 0));
    gl.depthFunc(gl.LESS);
    lap('landmarks');
    if (surveyed) plantOut(0);
    lap('sward');
    if (surveyed && moment.year > 1975) enclose(0);
    lap('walls');
    if (breaking && moment.year >= 2015) things.forEach((boats, kind) => { if (kind >= AFLOAT && KINDS[kind] !== 'buoy') splash(programs.wake, wake, boats.where, boats, WAKES, [1], kind); });
    if (breaking) splash(programs.spray, spray, struck, hits, SPRAY, [1]);
    lap('wakes and spray');
    // What blends or covers by alpha leaves the canvas below 1 where it drew. Safari reads and may lay such a canvas over the
    // page although it was made opaque, and pale roads of past years washed out to white.
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
    if (fence) gl.deleteSync(fence);
    fence = pace.slow() ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (fence) {
      fencedAt = performance.now();
      gl.flush();
    }
    return { camera, eye, sunny };
  };

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programList = Object.values(programs);
  while (parallel && !programList.every(({ handle }) => gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR))) await breathe(0.97);
  programList.forEach(({ check }) => check());
  progress(1);
  // What a frame of the view costs, for tools/measure.mjs: the draw calls and triangles of each step, which do not depend on the
  // machine, its CPU time, and the time of the whole frame to its last pixel, timed in bursts since that wait comes in steps of
  // several milliseconds. A GPU that draws by tiles, as phones and Apple's do, paints all of a frame's draws together at its
  // end, so no step can be timed alone on the GPU.
  const profile = (view, moment, time = 0, repeat = 5, burst = 8) => {
    const names = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];
    const kept = names.map((name) => gl[name]);
    const counted = { calls: 0, triangles: 0 };
    names.forEach((name, k) => {
      gl[name] = (...args) => {
        const count = name.startsWith('drawArrays') ? args[2] : args[1];
        counted.calls += 1;
        counted.triangles += Math.floor(count / 3) * (name.endsWith('Instanced') ? args.at(-1) : 1);
        return kept[k].apply(gl, args);
      };
    });
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, lapPixel);
    const middle = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
    const one = () => {
      Object.assign(counted, { calls: 0, triangles: 0 });
      laps = Object.defineProperty([], 'counted', { get: () => counted });
      draw(view, moment, time);
      const done = laps;
      laps = null;
      return done;
    };
    try {
      one();
      const bursts = Array.from({ length: repeat }, () => {
        sync();
        const began = performance.now();
        const marks = Array.from({ length: burst }, one);
        sync();
        return { ms: (performance.now() - began) / burst, marks };
      });
      const marks = bursts.flatMap((b) => b.marks);
      const steps = marks[0].slice(1).map((step, k) => ({
        name: step.name,
        cpu: middle(marks.map((m) => m[k + 1].at - m[k].at)),
        calls: step.calls - marks[0][k].calls,
        triangles: step.triangles - marks[0][k].triangles,
      }));
      return { width: part[0], height: part[1], ms: middle(bursts.map((b) => b.ms)), steps };
    } finally {
      names.forEach((name, k) => { gl[name] = kept[k]; });
      laps = null;
    }
  };
  // Times a few frames of the given view to its last pixel and lowers the resolution until one fits, so it need not change mid-flight.
  const calibrate = (view, moment) => {
    const pixel = new Uint8Array(4);
    const time = () => {
      draw(view, moment, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const began = performance.now();
      draw(view, moment, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - began;
    };
    for (let tries = 0; tries < 4 && pace.judge(time); tries++);
  };
  // The driver sets up a kind of draw the first time it meets it, a tenth of a second or so each, and a street has dozens that the
  // view from high up does not. Once the cover has lifted, a street is drawn once a frame with only one kind not met before let
  // through, ahead of the frame that is shown, which covers it. Says whether any is left. The light modes, taken by phones that
  // already lost their context once, leave each to the first time it is needed.
  const met = new Set();
  const DRAWS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];
  const kindOf = () => {
    const program = Object.values(programs).findIndex(({ handle }) => handle === gl.getParameter(gl.CURRENT_PROGRAM));
    // The driver's work depends on how the corners are laid out too, so one program may meet it more than once.
    const layout = [0, 1, 2, 3, 4, 5].map((at) => (gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_ENABLED) ? `${gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_SIZE)}:${gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_STRIDE)}` : '-'));
    return `${program} ${gl.getParameter(gl.FRAMEBUFFER_BINDING) ? 'map' : 'screen'} ${gl.isEnabled(gl.BLEND)} ${layout}`;
  };
  // One map is drawn again each frame, in turn, so the casters' kinds are met without drawing all the maps every time.
  let turn = 0, clean = 0;
  // A frame drawn with only the draws that are allowed, to be covered by the one that is shown.
  const only = (view, moment, time, allows) => {
    const real = DRAWS.map((name) => gl[name]);
    DRAWS.forEach((name, i) => {
      gl[name] = (...args) => { if (allows(kindOf())) real[i].apply(gl, args); };
    });
    warming = true;
    draw(view, moment, time);
    warming = false;
    DRAWS.forEach((name, i) => { gl[name] = real[i]; });
  };
  const warm = (view, moment, time) => {
    if (light) return false;
    sunMaps.forget(turn);
    turn = (turn + 1) % 5;
    let spent = false, left = false;
    only(view, moment, time, (kind) => {
      if (met.has(kind)) return false;
      if (spent) { left = true; return false; }
      spent = true;
      met.add(kind);
      return true;
    });
    // Done once every map has had its turn with nothing left out.
    clean = left ? 0 : clean + 1;
    pinned = clean < 5;
    if (!pinned) sunMaps.forget();
    return pinned;
  };
  // The sea's program takes the driver longest, about half a second, so it alone is set up under the loading cover.
  const prime = (view, moment) => {
    if (light) return;
    const sea = `${Object.keys(programs).indexOf('sea')} screen `;
    only(view, moment, 0, (kind) => kind.startsWith(sea) && Boolean(met.add(kind)));
    sunMaps.forget();
  };

  const eyeAt = (view, sea) => {
    const eye = eyeOf(view, (x, z) => heightAt(x, z, sea));
    return [eye, eye[1] - heightAt(eye[0], eye[2], sea)];
  };
  // Shapes and frees streets around a view and around the one a flight is heading to; called once a frame.
  const follow = (view, moment, heading) => {
    onDemand.follow([eyeAt(view, moment.sea), ...(heading ? [eyeAt(heading, moment.sea)] : [])], moment.year, heading ?? view);
    if (uncut && onDemand.idle()) recut();
  };
  // Resolves once the streets a view draws are all there, so that a visitor who arrives at one finds it.
  const arrive = async (view, moment) => {
    follow(view, moment);
    while (onDemand.pending()) {
      await new Promise((done) => setTimeout(done, 16));
      follow(view, moment);
    }
    open = true;
  };
  return { draw, prime, warm, follow, arrive, due: onDemand.pending, onStreet: onDemand.listen, heightAt, prepare, calibrate, ready, watchSpeed: pace.watch, picture, profile };
};
