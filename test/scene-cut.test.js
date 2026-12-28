// Builds the city's scene over a stand-in for WebGL, to see that the cut reaches the graphics card and the camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createScene } from '../src/city/scene.js';
import { readNotch } from '../src/city/notch.js';
import { surfaceAt } from '../src/city/relief.js';
import { toWorld } from '../src/city/camera.js';

const folder = new URL('../data/city/caraguatatuba/', import.meta.url);
const raw = (name, Type) => { const b = readFileSync(new URL(name, folder)); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const json = (name) => JSON.parse(readFileSync(new URL(name, folder)));

// Any method answers with an object and any constant with a number of its own; uploads are kept by texture unit.
const stand = () => {
  const uploads = new Map(), names = new Map(), numbers = new Map();
  let unit = 0;
  const own = {
    activeTexture: (u) => { unit = u - gl.TEXTURE0; },
    texImage2D: (...args) => { uploads.set(unit, args); },
    getUniformLocation: (program, name) => ({ name }),
    uniform1i: ({ name } = {}, value) => { names.set(name, value); },
    getShaderParameter: () => true, getProgramParameter: () => true, getExtension: () => null, getParameter: () => 0,
  };
  const gl = new Proxy({}, {
    get: (_, key) => {
      if (own[key]) return own[key];
      if (key === 'TEXTURE0') return 1000;
      if (/^[A-Z0-9_]+$/.test(key)) return numbers.get(key) ?? numbers.set(key, numbers.size + 1).get(key);
      return () => ({});
    },
  });
  return { gl, uploads };
};

const open = async (gl) => {
  const pen = new Proxy({}, { get: () => () => ({}), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  globalThis.requestAnimationFrame = (done) => setImmediate(done);
  const city = json('city.json');
  const data = (name) => raw(name, Uint16Array);
  return createScene({ getContext: () => gl }, {
    city, growth: raw('growth.bin', Uint8Array), buildings: data('buildings.bin'), roads: data('roads.bin'), drape: data('drape.bin'), shore: data('shore.bin'),
    rocky: json('rocky.json'), notch: data('notch.bin'), streams: data('streams.bin'), bridges: data('bridges.bin'), beach: data('beach.bin'), walls: data('walls.bin'), garden: data('palms.bin'),
    landmarks: ['landmarks.json', 'gates.json', 'pools.json', 'courts.json'].flatMap(json), banks: {}, lawn: {},
    ground: Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10), light: 0,
  });
};

test('the scene hands the cut to the graphics card and reads the camera ground from it', async () => {
  const { gl, uploads } = stand();
  // Nothing here reads a landmark, so the workers answer with none, which spares shaping them all.
  globalThis.Worker = class {
    constructor(url) { this.url = String(url); }
    postMessage(message) {
      if (this.url.includes('landmark')) message.at.forEach((i) => setImmediate(() => this.onmessage({ data: { i, parts: {} } })));
    }
    terminate() {}
  };
  const city = json('city.json');
  const { cols, rows } = city.ground;
  const notch = raw('notch.bin', Uint16Array);
  const scene = await open(gl);

  const squares = [...readNotch(notch).values()];
  const marks = uploads.get(7).at(-1);
  assert.equal(marks.length, cols * rows * 3);
  squares.forEach(({ i, j }, n) => assert.equal(marks[(j * cols + i) * 3 + 2], n + 1));
  const caps = uploads.get(13).at(-1);
  squares.forEach(({ caps: own }, n) => assert.deepEqual(caps.subarray(n * own.length, (n + 1) * own.length), own));

  // In a square cut to the sea, the camera reads the sea today and the hill under a higher sea.
  const ground = Float32Array.from(raw('ground.bin', Int16Array), (v) => v / 10);
  const low = squares.find(({ i, j, caps: own }) => own[40] === 0 && surfaceAt(ground, cols, rows, i + 0.5, j + 0.5, 0) > 4);
  const [x, z] = [((low.i + 1) / cols) * city.width, ((low.j + 1) / rows) * city.depth];
  assert.ok(scene.heightAt(x, z, 3) > 4, 'the hill stands whole above a sea 3 m higher');
  assert.ok(scene.heightAt(x, z, 0) < 0.5, `${scene.heightAt(x, z, 0)} m today`);
});

test('the sidewalks are cut once the streets on their way have laid their ground, and not before', async () => {
  const cuts = [], held = [];
  const floor = () => ({ floor: [{ points: Float32Array.from({ length: 30 }, (_, i) => [0, 3, 6][Math.floor(i / 10)] * (i % 10 === 0) + (i === 22 ? 3 : 0)), order: Uint16Array.of(0, 1, 2) }] });
  // Everything that stands from the opening answers at once; the streets and bridges near the view wait to be let through.
  globalThis.Worker = class {
    constructor(url) { this.url = String(url); }
    postMessage(message) {
      if (this.url.includes('walk')) cuts.push(message);
      if (!this.url.includes('landmark')) return;
      message.placed.forEach((one, k) => {
        const street = one.model === 'street';
        const answer = () => this.onmessage({ data: { i: message.at[k], parts: street ? floor() : {} } });
        if (street || one.model === 'bridge') held.push(answer);
        else setImmediate(answer);
      });
    }
    terminate() {}
  };
  const scene = await open(stand().gl);
  const city = json('city.json');
  const view = { ...toWorld(city, { lon: -45.2765, lat: -23.576 }), distance: 14, yaw: 200, pitch: 0 };
  const moment = { sea: 0, year: 2026 };
  scene.follow(view, moment);
  assert.ok(held.length && scene.due(), 'the streets around the view are on their way');
  while (scene.due()) {
    assert.equal(cuts.length, 0, 'no sidewalk is cut yet');
    held.splice(0).forEach((answer) => answer());
    scene.follow(view, moment);
  }
  for (let i = 0; i < 100 && !cuts.length; i++) {
    held.splice(0).forEach((answer) => answer());
    scene.follow(view, moment);
  }
  assert.equal(cuts.length, 1);
  assert.ok(cuts[0].laid.length, 'the cut knows the ground the streets laid');
});

test('the page loads the cut and hands it to the scene', () => {
  const main = readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8');
  assert.match(main, /const \[[^\]]*rocky, notch, [^\]]*\] = await Promise\.all/);
  assert.match(main, /json\('rocky\.json'\), bytes\('notch\.bin'\)/);
  assert.match(main, /createScene\(\$\('scene'\), \{[^}]*notch: new Uint16Array\(notch\),/);
});
