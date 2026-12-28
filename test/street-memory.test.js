// Counts what the scene makes and deletes on a stand-in for WebGL as streets arrive and leave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createScene } from '../src/city/scene.js';
import { cutWalks, walkSets } from '../src/city/walks.js';
import { settle, toWorld } from '../src/city/camera.js';
import { AHEAD, LANDING } from '../src/city/streets.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));

const stand = (sources = []) => {
  const numbers = new Map();
  const live = { buffer: new Set(), vertexArray: new Set(), texture: new Set() };
  const make = (kind, made = {}) => { live[kind].add(made); return made; };
  const vertexArray = () => ({ at: [], elements: null });
  const none = vertexArray();
  let array = none, bound = null;
  const own = {
    canvas: { width: 800, height: 600 },
    createVertexArray: () => make('vertexArray', vertexArray()),
    deleteVertexArray: (one) => live.vertexArray.delete(one),
    bindVertexArray: (next) => { array = next ?? none; },
    createBuffer: () => make('buffer'),
    deleteBuffer: (one) => live.buffer.delete(one),
    createTexture: () => make('texture'),
    deleteTexture: (one) => live.texture.delete(one),
    bindBuffer: (target, buffer) => {
      if (target === gl.ARRAY_BUFFER) bound = buffer;
      else array.elements = buffer;
    },
    vertexAttribPointer: (i) => { array.at[i] = bound; },
    getVertexAttrib: (i) => array.at[i] ?? null,
    getParameter: (name) => (name === gl.ARRAY_BUFFER_BINDING ? bound : name === gl.ELEMENT_ARRAY_BUFFER_BINDING ? array.elements : 0),
    getUniformLocation: (program, name) => ({ name }),
    shaderSource: (shader, text) => sources.push(text),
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
  return { gl, counts: () => Object.fromEntries(Object.entries(live).map(([kind, set]) => [kind, set.size])) };
};

// One triangle of ground and one of wall for every street, quicker than shaping them.
const triangle = () => ({ points: Float32Array.from({ length: 30 }, (_, i) => [0, 3, 6][Math.floor(i / 10)] * (i % 10 === 0) + (i === 22 ? 3 : 0)), order: Uint16Array.of(0, 1, 2) });

// Opens the city over the stand-ins, noting in order the streets the workers are asked to shape.
const open = async (light = 0) => {
  const sources = [];
  const { gl, counts } = stand(sources);
  const asked = [];
  const bridges = [];
  const pen = new Proxy({}, { get: () => () => ({}), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  globalThis.requestAnimationFrame = (done) => setImmediate(done);
  globalThis.Worker = class {
    constructor(url) { this.url = String(url); }
    postMessage(message) {
      if (this.url.includes('walk')) {
        walkSets(message.laid).forEach(([key, triangles]) => this.onmessage({ data: { key, ...cutWalks(message.roads, message.size, triangles) } }));
        this.onmessage({ data: { done: true } });
      }
      if (!this.url.includes('landmark')) return;
      message.placed.forEach((one, k) => {
        if (one.model === 'street') asked.push(one);
        if (one.model === 'bridge') bridges.push(one);
        const parts = one.model === 'street' ? { floor: [triangle()], body: [triangle()] } : {};
        setImmediate(() => this.onmessage({ data: { i: message.at[k], parts } }));
      });
    }
    terminate() {}
  };
  const city = json('city.json');
  const data = (name) => raw(name, Uint16Array);
  const canvas = { width: 800, height: 600, clientWidth: 800, clientHeight: 600, style: {}, getContext: () => gl };
  const scene = await createScene(canvas, {
    city, growth: raw('growth.bin', Uint8Array), buildings: data('buildings.bin'), roads: data('roads.bin'), shore: data('shore.bin'),
    rocky: json('rocky.json'), notch: data('notch.bin'), streams: data('streams.bin'), bridges: data('bridges.bin'), beach: data('beach.bin'), walls: data('walls.bin'), garden: data('palms.bin'),
    landmarks: ['landmarks.json', 'gates.json', 'pools.json', 'courts.json'].flatMap(json), banks: {}, lawn: {},
    ground: Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10), light,
  });
  const at = (lon, lat) => settle({ ...toWorld(city, { lon, lat }), distance: 14, yaw: 200, pitch: 0 }, city);
  return { scene, counts, asked, bridges, city, at, sources };
};
const moment = { sea: 0, year: 2026, from: null, to: null, blend: 0, sand: 0, ice: 0, lava: 0, natural: 0, cool: 0, beasts: 0 };

test('a street that leaves takes every buffer and vertex array it brought', async () => {
  const { scene, counts, at } = await open();
  const [there, away] = [at(-45.2765, -23.576), at(-45.4125, -23.6203)];
  const visit = async (view) => {
    for (let i = 0; i < 2000; i++) {
      scene.follow(view, moment);
      await new Promise((done) => setImmediate(done));
      if (i > 200 && !scene.due()) break;
    }
    // The streets fade in, and only then stand on the screen.
    await new Promise((done) => setTimeout(done, 700));
    scene.follow(view, moment);
    scene.draw(view, moment, 0);
    return counts();
  };
  await visit(away);
  const arrived = await visit(there);
  const left = await visit(away);
  const back = await visit(there);
  const gone = await visit(away);
  assert.ok(arrived.vertexArray > left.vertexArray + 20 && arrived.buffer > left.buffer + 40, `${JSON.stringify(arrived)} then ${JSON.stringify(left)}`);
  assert.deepEqual(back, arrived);
  assert.deepEqual(gone, left);

  // With no time to spare a street goes up one mesh a frame, and one left half way takes what it brought.
  const real = performance.now.bind(performance);
  let slow = 0;
  performance.now = () => real() + (slow += 10);
  let half = gone;
  for (let i = 0; i < 2000 && half.vertexArray === gone.vertexArray; i++) {
    scene.follow(there, moment);
    await new Promise((done) => setImmediate(done));
    half = counts();
  }
  performance.now = real;
  assert.equal(half.vertexArray, gone.vertexArray + 1);
  assert.deepEqual(await visit(away), gone);
});

test('during a flight the street at its destination is shaped before any other', async () => {
  const { scene, asked, city, at } = await open();
  // From the center of town toward Rua Raimundo Muniz, whose streets to the west are the nearest to where the flight set out.
  const [from, to] = [at(-45.4125, -23.6203), at(-45.27373, -23.57642)];
  scene.follow(from, moment, to);
  const [first] = asked;
  const goal = toWorld(city, { lon: -45.27373, lat: -23.57642 });
  const reached = [first.path, ...first.items.map((item) => item.path)].filter(Boolean).flat()
    .some(([x, z]) => Math.hypot(first.x + x - goal.x, first.z + z - goal.z) < LANDING + 5);
  assert.ok(reached, `${first.id} was asked first`);
});

test('the light modes spare the reading of trees beside each roof corner', async () => {
  for (const light of [0, 1]) {
    const { sources } = await open(light);
    const roofs = sources.filter((text) => text.includes('woods = house'));
    assert.equal(roofs.length, 1);
    assert.equal(roofs[0].includes('#define PLAIN 1'), light > 0);
  }
});

test('a bridge is shaped only as the eye comes near it', async () => {
  const { scene, bridges, city, at } = await open();
  assert.equal(bridges.length, 0, 'none at the opening');
  const view = at(-45.27532, -23.57537);
  for (let i = 0; i < 300; i++) {
    scene.follow(view, moment);
    await new Promise((done) => setImmediate(done));
  }
  assert.ok(bridges.length > 0 && bridges.length < 12, `${bridges.length}`);
  const goal = toWorld(city, { lon: -45.27532, lat: -23.57537 });
  bridges.forEach(({ x, z, long, within }) => assert.ok(Math.hypot(x - goal.x, z - goal.z) - long / 2 < within + AHEAD + 60));
});
