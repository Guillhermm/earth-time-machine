import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EVIDENCE } from '../src/evidence.js';
import { BRIDGE_VERTEX, CENTER, ROAD_FRAGMENT, ROAD_VERTEX, STREAM_FRAGMENT } from '../src/city/shaders.js';
import { compile } from './glsl.js';
import { broadOf } from '../src/city/walks.js';
import { drapedRoads, jointsOf, markLooseEnds, onDrawnGround, roadFace, STRIPS } from '../src/city/joints.js';
import { cityHeight, drape } from '../tools/build_drape.mjs';
import { plantPalms, standing } from '../src/city/palms.js';
import { lanesNear, lotPatches, changedPatches, takenCells } from '../src/city/trees.js';

const data = (name) => readFileSync(new URL(`../data/city/caraguatatuba/${name}`, import.meta.url));
const city = JSON.parse(data('city.json'));
const file = data('roads.bin');
const rows = new Uint16Array(file.buffer, file.byteOffset, file.length / 2);
const meters = (lon, lat) => [((lon - city.west) / (city.east - city.west)) * city.width, ((city.north - lat) / (city.north - city.south)) * city.depth];
const church = meters(CENTER.lon, CENTER.lat);
const SCENE = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');

// The stretch whose middle lies nearest a place, on the highway or off it.
const stretch = (lon, lat, highway) => {
  const at = meters(lon, lat);
  let best = null;
  for (let i = 0; i < rows.length; i += 6) {
    const code = rows[i + 4];
    if ((code % 4 >= 2) !== highway) continue;
    const middle = [((rows[i] + rows[i + 2]) / 131070) * city.width, ((rows[i + 1] + rows[i + 3]) / 131070) * city.depth];
    const far = Math.hypot(middle[0] - at[0], middle[1] - at[1]);
    if (!best || far < best.far) best = { far, highway: highway ? 1 : 0, fromCenter: Math.hypot(middle[0] - church[0], middle[1] - church[1]) };
  }
  return best;
};

const { surfaced } = compile(ROAD_VERTEX, ['surfaced'], {});
const paved = ({ highway, fromCenter }) => [1975, 2000, 2026].map((year) => surfaced(highway, fromCenter, year));

test('the highway was paved in every year, the center from 2000 and the other streets only today', () => {
  const center = stretch(-45.4113, -23.6217, false), tabatinga = stretch(-45.2745, -23.5771, false), highway = stretch(-45.2793, -23.5772, true);
  assert.ok(center.fromCenter < 300 && tabatinga.far < 60 && highway.far < 1500, `${center.fromCenter} ${tabatinga.far} ${highway.far}`);
  assert.deepEqual(paved(center), [0, 1, 1], 'a street of the center');
  assert.deepEqual(paved(tabatinga), [0, 0, 1], 'a street of Tabatinga');
  assert.deepEqual(paved(highway), [1, 1, 1], 'the highway');
});

test('1975 and 2000 say that the paving is a hypothesis', () => {
  ['y1975', 'y2000'].forEach((id) => {
    const claim = EVIDENCE.city[id].find((c) => c.source?.[1] === 'https://sidra.ibge.gov.br/tabela/2409');
    assert.equal(claim?.level, 'hypothesis', id);
  });
});

test('in the past no road is a veil over the grass, and today paving fades in as before', () => {
  const [, expression] = /float solid = (.*?);\n/.exec(ROAD_VERTEX);
  const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const read = new Function('share', 'earth', 'past', 'mix', 'smoothstep', `const moment = { y: 0 }; return ${expression};`);
  const solid = (share, earth, past) => read(share, earth, past, mix, smoothstep);
  [0.15, 0.4, 1].forEach((share) => assert.equal(solid(share, 1, 1), 1, `earth at a share of ${share}`));
  assert.equal(solid(0, 1, 1), 0, 'no earth road where nobody lived');
  [0, 0.4, 1].forEach((share) => assert.equal(solid(share, 0, 1), 1, `old paving at a share of ${share}`));
  assert.equal(solid(0.4, 0, 0), 0.4, 'today');
});

const step = (edge, x) => (x < edge ? 0 : 1);
const mod = (x, y) => x - y * Math.floor(x / y);
const [, marking] = /float highway = (.*?);\n/.exec(ROAD_VERTEX);
const [, decoding] = /\n  earth = (.*?);\n/.exec(ROAD_VERTEX);
// Whether the shader draws as earth a stretch with this width code.
const decode = new Function('code', 'fromCenter', 'year', 'noSidewalk', 'surfaced', 'step', 'mod', 'max', `const moment = { x: year }; const highway = ${marking}; return ${decoding};`);
// noSidewalk is 2 on a road a street says is of earth, and 0 on the rest.
const earth = (code, fromCenter, year, noSidewalk = 0) => decode(code, fromCenter, year, noSidewalk, surfaced, step, mod, Math.max);

test('the mark of the highway does not widen it', () => {
  const [, expression] = /float broad = (.*?);\n/.exec(ROAD_VERTEX);
  const width = new Function('code', 'highway', `return ${expression};`);
  assert.deepEqual([[700, 0], [701, 0], [702, 1], [703, 1]].map(([code, highway]) => width(code, highway)), [7, 7.01, 7, 7.01]);
  assert.doesNotMatch(ROAD_VERTEX, /wideOpen\.x \* 655\.35/);
});

test('both marks of the highway keep it paved, one-way or not', () => {
  assert.deepEqual([700, 701, 702, 703].map((code) => earth(code, 5000, 1975)), [1, 1, 0, 0]);
});

const stretches = Array.from({ length: rows.length / 6 }, (_, i) => {
  const [ax, az, bx, bz, code] = rows.subarray(i * 6, i * 6 + 5);
  const a = [(ax / 65535) * city.width, (az / 65535) * city.depth], b = [(bx / 65535) * city.width, (bz / 65535) * city.depth];
  return { from: `${ax},${az}`, to: `${bx},${bz}`, code, year: rows[i * 6 + 5], length: Math.hypot(b[0] - a[0], b[1] - a[1]), middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
});
const touching = new Map();
stretches.forEach((s) => [[s.from, s.to], [s.to, s.from]].forEach(([p, q]) => {
  if (!touching.has(p)) touching.set(p, []);
  touching.get(p).push({ q, s });
}));

test('no highway is broken by earth in 1975 or 2000', () => {
  // Where a highway older than these years stops; the new bypasses are not there to break.
  const ends = new Set([...touching].filter(([, out]) => out.filter(({ s }) => s.code % 4 >= 2 && !s.year).length === 1).map(([p]) => p));
  [1975, 2000].forEach((year) => {
    const unpaved = (s) => earth(s.code, Math.hypot(s.middle[0] - church[0], s.middle[1] - church[1]), year) > 0.5;
    const broken = [...ends].filter((start) => {
      const best = new Map([[start, 0]]), queue = [start];
      while (queue.length) {
        const p = queue.shift();
        if (p !== start && ends.has(p)) return true;
        touching.get(p).forEach(({ q, s }) => {
          const far = best.get(p) + s.length;
          if (unpaved(s) && far < 150 && far < (best.get(q) ?? Infinity)) {
            best.set(q, far);
            queue.push(q);
          }
        });
      }
      return false;
    });
    assert.deepEqual(broken, [], `${year}`);
  });
});

test('the former gaps in the old highways are marked', () => {
  [
    [-45.37081, -23.60409], [-45.33687, -23.59139], [-45.3372, -23.59168], [-45.44043, -23.68774], [-45.43085, -23.61508],
  ].forEach(([lon, lat]) => {
    const at = meters(lon, lat);
    const near = stretches.filter((s) => Math.hypot(s.middle[0] - at[0], s.middle[1] - at[1]) < 45 && s.code % 4 >= 2);
    assert.ok(near.length, `${lon},${lat}`);
  });
});

test('today roads and sidewalks are as see-through as before there were earth ones, and in the past solid', () => {
  const [, expression] = /float there = (.*?);\n/.exec(ROAD_FRAGMENT);
  const mix = (a, b, t) => a + (b - a) * t;
  const there = new Function('close', 'walk', 'past', 'mix', `return ${expression};`);
  [0, 0.4, 1].forEach((close) => {
    assert.ok(Math.abs(there(close, 0, 0, mix) - 0.9) < 1e-9, 'road today');
    assert.ok(Math.abs(there(close, 1, 0, mix) - close * 0.95) < 1e-9, 'sidewalk today');
    assert.equal(there(close, 0, 1, mix), 1, 'road in the past');
    assert.ok(Math.abs(there(close, 1, 1, mix) - close) < 1e-9, 'sidewalk in the past');
  });
  assert.equal(earth(700, 5000, 2026), 0, 'and today no road of the map is earth by its year');
  assert.equal(earth(700, 5000, 2026, 2), 1, 'one a street says is of earth stays so');
});

test('in the past the earth is laid under the sidewalks and the asphalt, and today in one go as before', () => {
  const [, expression] = /\(moment\.year <= source\.PAST \? (.*?) : paved\)/.exec(SCENE);
  const order = new Function('paved', `return ${expression};`);
  assert.deepEqual(order([[1, 0], [0, 0]]), [[0, 1], [1, 0], [0, 2]]);
  assert.match(SCENE, /const paved = clearance < 400 \? \[\[1, 0\], \[0, 0\]\] : \[\[0, 0\]\];/);
  assert.match(ROAD_VERTEX, /if \(lay > 0\.5 && \(lay < 1\.5\) != \(earth > 0\.5\)\) wide = 0\.0;/);
});

test('the bypass and its interchange are not there before they opened', () => {
  // North and south of the two roundabouts below the city, and the road that joins them.
  const at = [[-45.4665, -23.712625], [-45.4665, -23.713095], [-45.46761, -23.712545], [-45.46761, -23.713015], [-45.4671, -23.7128]];
  const years = at.map(([lon, lat]) => {
    const [x, z] = meters(lon, lat);
    const far = (s) => Math.hypot(s.middle[0] - x, s.middle[1] - z);
    const nearest = stretches.reduce((best, s) => (far(s) < far(best) ? s : best));
    assert.ok(far(nearest) < 8, `${lon},${lat}: ${Math.round(far(nearest))} m`);
    return nearest.year;
  });
  assert.deepEqual(years, [2023, 2023, 2023, 2023, 2023]);
  const [, shown] = /alpha = solid \* .*?\* (step\(.*?\));\n/.exec(ROAD_VERTEX);
  const alpha = new Function('moment', 'wideOpen', 'step', `return ${shown};`);
  assert.deepEqual([1975, 2000, 2022.9, 2023, 2026].map((x) => alpha({ x }, { y: 2023 / 65535 }, (edge, v) => (v < edge ? 0 : 1))), [0, 0, 0, 1, 1]);
});

test('a road of a known year takes nothing from the ground before it', () => {
  const size = { width: 800, depth: 800 };
  const road = (year) => new Uint16Array([0, 32768, 65535, 32768, 700, year]);
  const taken = (cells) => cells.reduce((n, v) => n + (v === 128), 0);
  const whole = takenCells({ ...size, buildings: [], roads: road(0), streams: [] });
  const grid = takenCells({ ...size, buildings: [], roads: road(2023), streams: [] });
  assert.ok(taken(whole.cells) > 50);
  assert.equal(taken(grid.cells), 0);
  const { years, patches } = lotPatches(grid, []);
  assert.deepEqual(years, [2023]);
  const cells = grid.cells.slice();
  [[1, whole.cells], [0, grid.cells]].forEach(([state, expected]) => {
    patches.forEach(({ left, top, width, data }) => data[state].forEach((v, k) => { cells[(top + Math.floor(k / width)) * grid.cols + left + (k % width)] = v; }));
    assert.deepEqual(cells, expected, `state ${state}`);
  });
  const lanes = (year) => lanesNear(road(2023), size, [400, 400], 40, year).halves.filter((half) => half >= 0).length;
  assert.deepEqual([1975, 2000, 2026].map(lanes), [0, 0, 1]);
  const ground = new Float32Array(100 * 100).fill(3).fill(-1, 0, 100 * 40);
  const beach = { ground, cols: 100, rows: 100, width: 800, depth: 800, buildings: new Uint16Array() };
  const open = plantPalms({ ...beach, roads: new Uint16Array() }).palms.length / 4;
  const along = new Uint16Array([0, 28000, 65535, 28000, 1200, 2023]);
  const { palms, blocks } = plantPalms({ ...beach, roads: along });
  assert.equal(palms.length / 4, open, 'none is left out of the city for good');
  const count = (year) => blocks.reduce((n, b) => n + standing(b, year), 0);
  assert.equal(count(1975), open);
  assert.ok(count(2026) < open, `${count(2026)} of ${open}`);
});

test('only an end with no other road of its time is loose, and the shader gets its corners back', () => {
  // A road of no date, going on into another of no date and then into one of 2023.
  const table = new Uint16Array([0, 0, 100, 0, 700, 0, 100, 0, 200, 0, 700, 0, 200, 0, 300, 0, 700, 2023]);
  const plain = jointsOf([{ table, stride: 6, unit: 1 }], { width: 65535, depth: 65535 })[0];
  const marked = markLooseEnds(table, plain.slice());
  const loose = [0, 1, 2].map((row) => [0, 1].map((end) => Math.hypot(marked[row * 4 + 2 * end], marked[row * 4 + 2 * end + 1]) < 0.5));
  assert.deepEqual(loose, [[true, false], [false, true], [false, true]]);
  const freed = /vec2 freed = step\(vec2\(length\(joint\.xy\), length\(joint\.zw\)\), vec2\((.*?)\)\);/.exec(ROAD_VERTEX)[1];
  const back = Number(/from = joint\.xy \* \(1\.0 \+ (.*?) \* freed\.x\)/.exec(ROAD_VERTEX)[1]) + 1;
  marked.forEach((v, i) => {
    const long = Math.hypot(marked[i - (i % 2)], marked[i - (i % 2) + 1]);
    assert.equal(v * (long <= Number(freed) ? back : 1), plain[i], `${i}`);
  });
  assert.match(SCENE, /markLooseEnds\(roadRows, jointsOf\(/);
});

test('no slant of the city is short enough to pass for a loose end, and only earth runs out', () => {
  const joints = jointsOf([{ table: rows, stride: 6, unit: 1 }], city)[0];
  for (let i = 0; i < joints.length; i += 2) assert.ok(Math.hypot(joints[i], joints[i + 1]) > 0.99, `${i}`);
  assert.ok(joints.every((v) => Math.abs(v) < 8));
  const earthOnly = ROAD_FRAGMENT.slice(ROAD_FRAGMENT.indexOf('if (earth > 0.5) {'));
  assert.ok(!ROAD_FRAGMENT.slice(0, ROAD_FRAGMENT.indexOf('if (earth > 0.5) {')).includes('loose.x') && earthOnly.includes('loose.x'));
});

test('the dated roads cost the opening no planting beyond that of the lots', () => {
  const size = { width: 4096, depth: 4096 };
  const roads = new Uint16Array([0, 0, 65535, 65535, 700, 2023]);
  const bare = takenCells({ ...size, buildings: [], roads: new Uint16Array(), streams: [] });
  const dated = takenCells({ ...size, buildings: [], roads, streams: [] });
  const circles = [{ x: 200, z: 200, clear: 15, from: 2021 }];
  assert.equal(lotPatches(dated, []).worked, 0);
  assert.ok(lotPatches(dated, []).patches.length > 10);
  assert.equal(lotPatches(dated, circles).worked, lotPatches(bare, circles).worked);
});

test('the mark of the highway widens nothing that goes by the width of a road', () => {
  assert.deepEqual([700, 701, 702, 703].map(broadOf), [700, 701, 700, 701]);
  const size = { width: 800, depth: 800 };
  const road = (code) => new Uint16Array([0, 32000, 65535, 33500, code, 0]);
  const grid = (code) => takenCells({ ...size, buildings: [], roads: road(code), streams: [] }).cells;
  assert.deepEqual(grid(1202), grid(1200));
  assert.deepEqual(lanesNear(road(1202), size, [400, 400], 40).halves, lanesNear(road(1200), size, [400, 400], 40).halves);
});

test('an end that a bridge carries on is not loose', () => {
  const road = new Uint16Array([0, 0, 1000, 0, 700, 0]);
  const loose = (decks) => [...markLooseEnds(road, new Float32Array([1, 0, 1, 0]), decks)];
  assert.deepEqual(loose(undefined), [1 / 16, 0, 1 / 16, 0]);
  assert.deepEqual(loose(new Uint16Array([1000, 0, 2000, 0, 700, 0])), [1 / 16, 0, 1, 0]);
});

const u16 = (name) => new Uint16Array(data(name).buffer, data(name).byteOffset, data(name).length / 2);
const flat = { width: 10000, depth: 10000 };
const road = (ax, az, bx, bz, wide = 700, year = 0) => [...[ax, az, bx, bz].map((v) => Math.round((v / 10000) * 65535)), wide, year];
const looseEnds = (rows) => {
  const marked = markLooseEnds(new Uint16Array(rows.flat()), new Float32Array(rows.length * 4).fill(1), [], flat);
  return rows.map((_, i) => [0, 2].map((e) => marked[i * 4 + e] < 1));
};

test('a road that leaves the map does not fade inside it', () => {
  assert.deepEqual(looseEnds([road(60, 5000, 400, 5000)]), [[false, true]]);
  assert.deepEqual(looseEnds([road(5000, 9990, 5000, 9700)]), [[false, true]]);
});

test('an end that lies on another road of its time does not fade', () => {
  const side = road(5000, 5006, 5000, 5100, 400);
  assert.deepEqual(looseEnds([side, road(4900, 5000, 5100, 5000, 1403)])[0], [false, true]);
  assert.deepEqual(looseEnds([side, road(4900, 5000, 5100, 5000, 1403, 2023)])[0], [true, true]);
  assert.deepEqual(looseEnds([side, road(4900, 4990, 5100, 4990, 700)])[0], [true, true]);
  // The stretch it goes on from is no other road, however close its far end.
  assert.deepEqual(looseEnds([road(5000, 5000, 5000, 5003), road(5000, 5003, 5000, 5006)])[1], [false, true]);
});

test('a year of new roads sends only the patches it changes, and the lots over them', () => {
  const size = { width: 4096, depth: 4096 };
  const roads = new Uint16Array([0, 0, 65535, 65535, 700, 2023, 0, 65535, 65535, 0, 700, 2010]);
  const held = takenCells({ ...size, buildings: [], roads, streams: [] });
  const { patches, years } = lotPatches(held, [{ x: 200, z: 200, clear: 15, from: 2021 }]);
  const due = (year) => years.filter((from) => year >= from).length;
  const sent = changedPatches(patches, due(2009), due(2010));
  assert.ok(sent.length > 0 && sent.length < patches.length * 0.6, `${sent.length} of ${patches.length}`);
  assert.deepEqual(changedPatches(patches, due(2010), due(2010)), []);
  const later = changedPatches(patches, due(2022), due(2023));
  assert.ok(later.some((p) => !p.roads), 'the lot the road crosses goes up again');
});

test('in the past a stream has earth banks with grass, and today the ones it had', () => {
  const [, when, block] = /if \((moment\.x <= \d+\.0 && sandy < 1\.0) && close < 1\.0\) \{([^}]*)\}/.exec(STREAM_FRAGMENT);
  const stands = new Function('moment', 'sandy', `return ${when}`);
  assert.deepEqual([1975, 2000, 2026].map((x) => stands({ x }, 0)), [true, true, false]);
  assert.equal(stands({ x: 1975 }, 1), false, 'a beach keeps its sand');
  assert.match(block, /wall = mix\(earthen \* lit, wall, sandy\);/, 'earth turns to sand gradually');
});

test('a bridge waits for the year its road opens', () => {
  const decks = data('bridges.bin');
  const table = new Uint16Array(decks.buffer, decks.byteOffset, decks.length / 2);
  // The deck over the roundabouts at the south of the city belongs to the bypass of 2023.
  const at = meters(-45.46716, -23.71282);
  const year = Array.from({ length: table.length / 6 }, (_, i) => i)
    .filter((i) => Math.hypot(((table[i * 6] + table[i * 6 + 2]) / 131070) * city.width - at[0], ((table[i * 6 + 1] + table[i * 6 + 3]) / 131070) * city.depth - at[1]) < 20)
    .map((i) => table[i * 6 + 5]);
  assert.deepEqual(year, [2023]);
  const [, hidden] = /\|\| (moment\.x < .*?)\) gl_Position/.exec(BRIDGE_VERTEX);
  const waits = new Function('moment', 'wide', `return ${hidden};`);
  const hides = (now, opens) => waits({ x: now }, { y: opens / 65535 });
  assert.deepEqual([1975, 2000, 2026].map((now) => hides(now, 2023)), [true, true, false]);
  assert.equal(hides(1975, 0), false, 'a bridge of no known date stays');
});

// The highway's ends with nothing of it beyond, as longitude, latitude and why each stays open.
const OPEN_ENDS = [
  [-45.43306, -23.62552, 'the bypass of 2023 leaves from here'],
  [-45.42871, -23.61924, 'the bypass of 2023 leaves from here'],
  [-45.45719, -23.65604, 'only stretches of the works of 2022 go on'],
  [-45.45758, -23.65558, 'only stretches of the works of 2022 go on'],
  [-45.45923, -23.6477, 'only stretches of the works of 2022 go on'],
  [-45.45923, -23.64755, 'only stretches of the works of 2022 go on'],
  [-45.47863, -23.57904, 'only stretches of the works of 2022 go on'],
  [-45.4736, -23.57975, 'a short lane beside the old line, which is whole; what it goes on into is dated and leads to no old road'],
  [-45.4571, -23.58365, 'a short lane beside the old line, which is whole; what it goes on into is dated and leads to no old road'],
  [-45.40206, -23.73178, 'the map’s highway ends here today too'],
  [-45.42803, -23.60793, 'the map’s highway ends here today too'],
  [-45.43485, -23.66109, 'the map’s highway ends here today too'],
  [-45.34549, -23.60164, 'the map’s highway ends here today too'],
  [-45.41281, -23.75623, 'the map’s highway ends here today too'],
];
const openEnds = (year) => {
  const raw = data('roads.bin');
  const t = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  const at = (i, k) => [(t[i + k] / 65535) * city.width, (t[i + k + 1] / 65535) * city.depth];
  const alive = Array.from({ length: t.length / 6 }, (_, i) => i * 6).filter((i) => t[i + 4] % 4 >= 2 && t[i + 5] <= year);
  const node = new Map();
  const grid = new Map();
  alive.forEach((i) => {
    [0, 2].forEach((k) => node.set(`${t[i + k]},${t[i + k + 1]}`, (node.get(`${t[i + k]},${t[i + k + 1]}`) ?? 0) + 1));
    const [a, b] = [at(i, 0), at(i, 2)];
    for (let x = Math.floor((Math.min(a[0], b[0]) - 20) / 100); x <= Math.floor((Math.max(a[0], b[0]) + 20) / 100); x++) {
      for (let z = Math.floor((Math.min(a[1], b[1]) - 20) / 100); z <= Math.floor((Math.max(a[1], b[1]) + 20) / 100); z++) {
        if (!grid.has(`${x},${z}`)) grid.set(`${x},${z}`, []);
        grid.get(`${x},${z}`).push(i);
      }
    }
  });
  return alive.flatMap((i) => [0, 2].flatMap((k) => {
    if (node.get(`${t[i + k]},${t[i + k + 1]}`) > 1) return [];
    const p = at(i, k);
    const touched = grid.get(`${Math.floor(p[0] / 100)},${Math.floor(p[1] / 100)}`).some((j) => {
      if (j === i) return false;
      const [a, b] = [at(j, 0), at(j, 2)];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const f = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dz * f) < Math.max(1, t[j + 4] / 200);
    });
    // At the border the map stops, not the road.
    return touched || Math.min(p[0], p[1], city.width - p[0], city.depth - p[1]) < 50 ? []
      : [[-45.56 + (p[0] / city.width) * 0.32, -23.55 - (p[1] / city.depth) * 0.21]];
  }));
};

test('in the past the highway has no open end but those at the border and those listed', () => {
  const listed = OPEN_ENDS.map(([lon, lat]) => `${lon.toFixed(5)} ${lat.toFixed(5)}`).sort();
  [1975, 2000].forEach((year) => assert.deepEqual(openEnds(year).map(([lon, lat]) => `${lon.toFixed(5)} ${lat.toFixed(5)}`).sort(), listed, `${year}`));
});

// What ground inside a short part, or between two lines of the face, still covers.
const COVERED = [1800, 75];
// Meters of highway in parts with the ground more than `limit` over their face somewhere, looked at finer than the parting
// looks.
// The face runs between the ground at its four corners.
const buried = (table, size, heightAt, limit) => {
  let meters = 0;
  for (let i = 0; i < table.length; i += 6) {
    if (table[i + 4] % 4 < 2) continue;
    const [ax, az, bx, bz] = [0, 1, 2, 3].map((k) => (table[i + k] / 65535) * (k % 2 ? size.depth : size.width));
    const long = Math.hypot(bx - ax, bz - az);
    const half = (table[i + 4] - (table[i + 4] % 4)) / 200;
    const [u, v] = long ? [((bz - az) / long) * half, ((ax - bx) / long) * half] : [0, 0];
    const corner = (t, o) => heightAt(ax + (bx - ax) * t + u * o, az + (bz - az) * t + v * o);
    const lines = Array.from({ length: STRIPS + 1 }, (_, k) => (k / STRIPS) * 2 - 1);
    const ends = lines.map((o) => [corner(0, o), corner(1, o)]);
    const steps = Math.max(1, Math.ceil(long));
    let over = false;
    for (let k = 0; k <= steps && !over; k++) {
      const t = k / steps;
      for (let o = -1; o <= 1 && !over; o += 0.25) {
        const n = Math.min(STRIPS - 1, Math.floor(((o + 1) / 2) * STRIPS));
        const across = ((o + 1) / 2) * STRIPS - n;
        const [left, right] = [n, n + 1].map((l) => ends[l][0] + (ends[l][1] - ends[l][0]) * t);
        const face = left + (right - left) * across;
        over = corner(t, o) - face > limit;
      }
    }
    if (over) meters += long;
  }
  return Math.round(meters);
};

test('ground that rises under a long stretch of highway, along its middle or toward one side, parts it', () => {
  const size = { width: 65535, depth: 65535 };
  const table = Uint16Array.from([1000, 500, 1200, 500, 1402, 0, 1000, 900, 1200, 900, 700, 0]);
  // A mound of 2 m under the middle of the road, and one under its edge only, 7 m to the side.
  const middle = (x) => Math.max(0, 2 - Math.abs(x - 1075) / 20);
  const [left, right] = [-1, 1].map((side) => (x, z) => Math.max(0, 2 - Math.abs(x - 1075) / 20) * Math.min(1, Math.max(0, (z - 500) * side - 4) / 3));
  [middle, left, right].forEach((ground) => {
    const parts = drape(table, size, ground);
    const count = parts.length / 6;
    assert.ok(count > 3, `${count}`);
    assert.deepEqual([parts[0], parts.at(-4)], [1000, 1200]);
    for (let n = 1; n < count; n++) assert.equal(parts[n * 6], parts[n * 6 - 4], 'end to end');
    assert.equal(buried(parts, size, ground, 0.6), 0);
    const all = drapedRoads(table, parts);
    assert.equal(all.length, parts.length + 6, 'other roads stay as they are');
  });
});

test('on the city’s own ground the highway stays parted, and drape.bin is up to date', () => {
  const { heightAt, roads } = cityHeight(new URL('../data/city/caraguatatuba/', import.meta.url));
  const stored = u16('drape.bin');
  assert.deepEqual(Buffer.from(stored.buffer, stored.byteOffset, stored.byteLength).equals(Buffer.from(drape(roads, city, heightAt).buffer)), true, 'run node tools/build_drape.mjs');
  const table = drapedRoads(roads, stored);
  const deep = [0.25, 0.5].map((limit) => buried(table, city, heightAt, limit));
  assert.ok(deep[0] <= COVERED[0] && deep[1] <= COVERED[1], `${deep} m over 0.25 and 0.5 m, of ${buried(roads, city, heightAt, 0.25)} and ${buried(roads, city, heightAt, 0.5)} unparted`);
});

test('the face of a road is cut into strips across, so that it lies on a slope', () => {
  const face = roadFace();
  const sides = [...new Set(Array.from({ length: face.length / 3 }, (_, n) => face[n * 3 + 2]))].sort((a, b) => a - b);
  assert.deepEqual(sides, [-0.5, -0.25, 0, 0.25, 0.5]);
  assert.equal(face.length, STRIPS * 18);
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /const strips = mesh\(roadFace\(\), roadRows/);
});

test('a street that meets the highway comes up to the ground the highway stands on', () => {
  const table = Uint16Array.from([0, 0, 100, 0, 702, 0, 100, 0, 100, 50, 700, 0, 100, 50, 200, 50, 700, 0]);
  const out = onDrawnGround(table, Float32Array.from({ length: 12 }, (_, i) => i));
  assert.deepEqual([...out.slice(6, 12)], [4, 5, 6, 7, 1, 0]);
  assert.deepEqual([...out.slice(16, 18)], [0, 0]);
  assert.match(ROAD_VERTEX, /float h = max\(highway, mix\(drawn\.x, drawn\.y, corner\.x\)\) > 0\.5 \? surfaceAt\(p\) : heightAt\(p\);/);
});

test('a road and its deck appear at one moment', () => {
  assert.match(ROAD_VERTEX, /step\(wideOpen\.y \* 65535\.0, moment\.x\)/);
  const [, hidden] = /\|\| (moment\.x < .*?)\) gl_Position/.exec(BRIDGE_VERTEX);
  const hides = new Function('moment', 'wide', `return ${hidden};`);
  [2009.5, 2009.99, 2010, 2022].forEach((x) => assert.equal(hides({ x }, { y: 2010 / 65535 }), x < 2010, `${x}`));
});

test('the highway is laid in the parts of drape.bin', () => {
  assert.match(readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8'), /drapedRoads\(deckedRoads\(roads, city\), drape\)[\s\S]*onDrawnGround\(roadRows,/);
});
