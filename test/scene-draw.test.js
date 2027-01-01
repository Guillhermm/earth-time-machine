// Draws the city over a stand-in for WebGL that keeps the vertex arrays and buffers, and holds each instanced draw to the
// rule of the graphics card: every enabled attribute must have data for all its instances, or the draw is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createScene } from '../src/city/scene.js';
import { settle, toWorld } from '../src/city/camera.js';
import { momentAt, STOPS } from '../src/city/timeline.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));

const BYTES = { FLOAT: 4, UNSIGNED_SHORT: 2, SHORT: 2, UNSIGNED_BYTE: 1, BYTE: 1, UNSIGNED_INT: 4, INT: 4 };

const stand = ({ stencil = true } = {}) => {
  const numbers = new Map();
  const vertexArray = () => ({ on: [], at: [], every: [] });
  const none = vertexArray();
  let array = none, bound = null, drawn = 0;
  const refused = [], astray = [], sent = new Set(), faces = [];
  const check = (instances, count) => {
    drawn += 1;
    // The joints of the roads are a buffer of their own, read from the same instance as the rows they slant.
    const [, row, , , joint, ends] = array.at;
    if (row?.stride === 12 && joint?.stride === 28) {
      sent.add(row.offset / 12);
      faces.push({ count, instances, first: row.offset / 12 });
      // A pointer set on an attribute that is off reads nothing: every road would lose its bend and its height.
      if ([4, 5].some((i) => !array.on[i] || array.every[i] !== 1)) astray.push(['off', count, row.offset / 12]);
      if (joint.offset / 28 !== row.offset / 12 || ends.offset !== joint.offset + 16 || array.at[6].offset !== joint.offset + 24) astray.push([row.offset / 12, joint.offset / 28]);
    }
    painted.push(['draw']);
    array.on.forEach((on, i) => {
      const every = array.every[i], from = array.at[i];
      if (!on || !every || !from) return;
      const bytes = from.size * Object.entries(BYTES).find(([name]) => gl[name] === from.type)[1];
      const end = from.offset + (Math.ceil(instances / every) - 1) * (from.stride || bytes) + bytes;
      if (end > from.buffer.size) refused.push({ attribute: i, instances, needs: end, holds: from.buffer.size });
    });
  };
  const painted = [];
  const own = {
    colorMask: (...args) => painted.push(['mask', ...args]),
    enable: (flag) => painted.push(['on', flag]),
    disable: (flag) => painted.push(['off', flag]),
    clearColor: (...args) => painted.push(['color', ...args]),
    clear: (bits) => painted.push(['clear', bits]),
    drawArrays: () => painted.push(['draw']),
    drawElements: () => painted.push(['draw']),
    canvas: { width: 800, height: 600 },
    stencilMask: (mask) => painted.push(['writes', mask]),
    stencilFunc: (...args) => painted.push(['test', ...args]),
    stencilOp: (...args) => painted.push(['then', ...args]),
    createVertexArray: vertexArray,
    bindVertexArray: (next) => { array = next ?? none; },
    createBuffer: () => ({ size: 0 }),
    bindBuffer: (target, buffer) => { if (target === gl.ARRAY_BUFFER) bound = buffer; },
    bufferData: (target, data) => { if (target === gl.ARRAY_BUFFER && bound) bound.size = typeof data === 'number' ? data : data.byteLength; },
    enableVertexAttribArray: (i) => { array.on[i] = true; },
    disableVertexAttribArray: (i) => { array.on[i] = false; },
    vertexAttribPointer: (i, size, type, normalized, stride, offset) => { array.at[i] = { buffer: bound, size, type, stride, offset }; },
    vertexAttribDivisor: (i, every) => { array.every[i] = every; },
    drawElementsInstanced: (mode, count, type, offset, instances) => check(instances, count),
    drawArraysInstanced: (mode, first, count, instances) => check(instances),
    getContextAttributes: () => ({ stencil }),
    getParameter: (name) => (name === gl.ARRAY_BUFFER_BINDING ? bound : 0),
    getUniformLocation: (program, name) => ({ name }),
    getShaderParameter: () => true, getProgramParameter: () => true, getExtension: () => null,
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
  };
  const gl = new Proxy(own, {
    get: (target, key) => {
      if (key in target) return target[key];
      if (/^[A-Z0-9_]+$/.test(key)) return numbers.get(key) ?? numbers.set(key, numbers.size + 1000).get(key);
      return () => ({});
    },
  });
  return { gl, refused, astray, sent, faces, painted, count: () => drawn };
};

const openScene = async (card) => {
  const made = stand(card);
  const { gl } = made;
  const pen = new Proxy({}, { get: () => () => ({}), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  // One triangle stands for each landmark: the frame still goes through their drawing, without shaping them all.
  const triangle = () => ({ body: [{ points: new Float32Array(30), order: new Uint16Array([0, 1, 2]), cards: 0 }] });
  globalThis.Worker = class {
    constructor(url) { this.url = String(url); }
    postMessage(message) {
      if (this.url.includes('landmark')) message.at.forEach((i) => setImmediate(() => this.onmessage({ data: { i, parts: triangle() } })));
    }
    terminate() {}
  };
  globalThis.requestAnimationFrame = (done) => setImmediate(done);
  const city = json('city.json');
  const data = (name) => raw(name, Uint16Array);
  const canvas = { width: 800, height: 600, clientWidth: 800, clientHeight: 600, style: {}, getContext: () => gl };
  const scene = await createScene(canvas, {
    city, growth: raw('growth.bin', Uint8Array), buildings: data('buildings.bin'), roads: data('roads.bin'), drape: data('drape.bin'), shore: data('shore.bin'),
    rocky: json('rocky.json'), notch: data('notch.bin'), streams: data('streams.bin'), bridges: data('bridges.bin'), beach: data('beach.bin'), walls: data('walls.bin'), garden: data('palms.bin'),
    landmarks: ['landmarks.json', 'gates.json', 'pools.json', 'courts.json'].flatMap(json), banks: {}, lawn: {},
    ground: Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10), light: 0,
  });
  return { ...made, scene, city };
};

// Blending and coverage write alpha as well as color, and Safari lays what is left of it over the page.
test('a frame ends with the canvas made opaque again, after its last draw', async () => {
  const { gl, painted, scene, city } = await openScene();
  const view = settle({ ...toWorld(city, { lon: -45.2742159, lat: -23.5757909 }), distance: 14, yaw: 157, pitch: 30 }, city);
  scene.draw(view, momentAt(STOPS.findIndex((s) => s.id === 'y1975')), 0);
  const after = painted.slice(painted.map(([op]) => op).lastIndexOf('draw') + 1).filter(([op]) => op !== 'on' && op !== 'off');
  assert.deepEqual(after, [['mask', false, false, false, true], ['color', 0, 0, 0, 1], ['clear', gl.COLOR_BUFFER_BIT], ['mask', true, true, true, true]]);
});

test('every instanced draw of a view from above has data for all its instances', async () => {
  const { refused, astray, sent, faces, count, scene, city } = await openScene();
  const today = momentAt(STOPS.length - 1);
  // Rua Victor Soares from above, where the young plants of the forest share a mesh with the trees near by.
  const above = (lon, lat, pitch) => settle({ ...toWorld(city, { lon, lat }), distance: 18, yaw: 122, pitch }, city);
  for (const view of [above(-45.2739013, -23.5760403, 75), above(-45.27445, -23.57708, 86), above(-45.2739013, -23.5760403, 75)]) scene.draw(view, today, 0);
  assert.ok(count() > 100, `${count()} instanced draws`);
  assert.deepEqual(refused.slice(0, 3), []);
  assert.ok([...sent].some((first) => first > 0), 'a run of roads past the first');
  assert.deepEqual(astray.slice(0, 3), [], 'each run of roads with its own joints');
  // Four strips for the highway's rows and no others, all of them in one run after the streets.
  const rows = raw('drape.bin', Uint16Array).length / 6;
  const strips = faces.filter(({ count: indices }) => indices > 6);
  assert.ok(strips.length > 0 && strips.every(({ count: indices, instances }) => indices === 24 && instances === rows), JSON.stringify(strips.slice(0, 3)));
  assert.ok(faces.filter(({ count: indices }) => indices === 6).every(({ first, instances }) => first + instances <= strips[0].first || first === strips[0].first));
});

// What the stencil lets through, followed for one spot of the screen as the graphics card would.
const stenciled = (gl, frame) => {
  const phases = [];
  let writes = 255, open = null;
  frame.forEach(([op, ...args]) => {
    if (op === 'writes') [writes] = args;
    if (op === 'test') open = { writes, func: args[0], ref: args[1], mask: args[2] };
    if (op === 'then' && open) phases.push({ ...open, pass: args[2] });
  });
  return phases;
};
const through = (gl, { func, ref, mask }, held) => {
  const [a, b] = [ref & mask, held & mask];
  return { [gl.ALWAYS]: true, [gl.EQUAL]: a === b, [gl.GEQUAL]: a >= b, [gl.NOTEQUAL]: a !== b, [gl.LESS]: a < b }[func];
};
const written = (gl, { pass, ref, writes }, held) => {
  const next = pass === gl.REPLACE ? ref : pass === gl.INCR ? held + 1 : held;
  return (held & ~writes) | (next & writes);
};

test('the rivers pass over every spot where what was laid for depth lies on top of the land, and over no other', async () => {
  const { gl, painted, scene, city } = await openScene();
  const view = settle({ ...toWorld(city, { lon: -45.2752, lat: -23.5754 }), distance: 14, yaw: 72, pitch: 20 }, city);
  scene.draw(view, momentAt(STOPS.length - 1), 0);
  painted.length = 0;
  scene.draw(view, momentAt(STOPS.length - 1), 0);
  const [laid, land, ...rivers] = stenciled(gl, painted);
  const switched = painted.filter(([op, flag]) => (op === 'on' || op === 'off') && flag === gl.STENCIL_TEST).map(([op]) => op);
  assert.deepEqual(switched, ['on', 'off', 'on', 'off', 'on', 'off'], 'walls and floors, land and rivers each leave the test off behind them');
  assert.equal(rivers.length, 3, 'three passes of the rivers');
  // How many of the passes reach a spot, one after the other.
  const reached = (steps) => rivers.reduce(({ held, count }, pass) => (through(gl, pass, held)
    ? { held: written(gl, pass, held), count: count + 1 } : { held, count }), { held: steps.reduce((held, step) => written(gl, step, held), 0), count: 0 }).count;
  assert.equal(reached([]), 3, 'bare water');
  assert.equal(reached([laid]), 0, 'a wall or floor on top keeps the water off');
  assert.equal(reached([laid, land]), 3, 'land drawn over what is buried gives the spot back');
  assert.equal(reached([land]), 3);
  const before = painted.slice(0, painted.findIndex(([op]) => op === 'clear'));
  assert.deepEqual(painted.filter(([op]) => op === 'writes').at(-1), ['writes', 255], 'the next clear takes every bit');
  assert.ok(before.every(([op, mask]) => op !== 'writes' || mask === 255));
});

test('on a card that gives no stencil nothing is laid for depth, and the rivers are drawn as before', async () => {
  const masked = async (card) => {
    const { gl, painted, scene, city } = await openScene(card);
    const view = settle({ ...toWorld(city, { lon: -45.2752, lat: -23.5754 }), distance: 14, yaw: 72, pitch: 20 }, city);
    scene.draw(view, momentAt(STOPS.length - 1), 0);
    painted.length = 0;
    scene.draw(view, momentAt(STOPS.length - 1), 0);
    const phases = stenciled(gl, painted);
    return { gl, marks: phases.length, rivers: phases.slice(-3).map(({ func }) => func), draws: painted.filter(([op]) => op === 'draw').length };
  };
  const [with_, without] = [await masked(), await masked({ stencil: false })];
  assert.equal(with_.marks, 5, 'what is laid, the land and the three passes of the rivers');
  assert.equal(without.marks, 4);
  assert.ok(without.draws < with_.draws, 'what would be laid is drawn once, in its turn');
  assert.deepEqual(without.rivers, [without.gl.GEQUAL, without.gl.EQUAL, without.gl.NOTEQUAL]);
});
