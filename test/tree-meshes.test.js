import test from 'node:test';
import assert from 'node:assert/strict';
import { shareCorners, weaver } from '../src/city/cull.js';
import { SPECIES, treeShape } from '../src/city/trees.js';
import { treeMeshes } from '../src/city/tree-meshes.js';

const welded = (species, near) => shareCorners(new Float32Array(treeShape(species, near)), 9);

// A card that keeps what each vertex array was given.
const card = () => {
  let array = null;
  const uploads = [];
  const calls = {
    createVertexArray: () => ({ divisors: {} }),
    createBuffer: () => ({}),
    bindVertexArray: (value) => { array = value; },
    bufferData: (target, data) => { uploads.push(data); array[target] = data; },
    vertexAttribDivisor: (i, n) => { array.divisors[i] = n; },
  };
  const gl = new Proxy(calls, { get: (own, name) => own[name] ?? (/^[A-Z_0-9]+$/.test(name) ? name : () => {}) });
  return { gl, uploads };
};

// The worker's own handler behind a worker that holds its messages until asked, and drops them once it is ended.
let own = null;
const worker = async () => {
  const sent = [];
  globalThis.postMessage = (data) => sent.push(data);
  if (!own) {
    globalThis.onmessage = null;
    await import('../src/city/tree-worker.js');
    own = globalThis.onmessage;
  }
  const shaping = {
    ended: false,
    postMessage: () => own(),
    terminate: () => { shaping.ended = true; },
    deliver: (most = Infinity) => {
      for (let n = 0; n < most && sent.length && !shaping.ended; n++) shaping.onmessage({ data: sent.shift() });
    },
  };
  return shaping;
};

test('each species takes its own near mesh from the worker, uploaded once, and all of them arrive', async () => {
  const { gl, uploads } = card();
  const shaping = await worker();
  const meshes = treeMeshes(gl, weaver(gl), () => shaping);
  const far = uploads.length;
  assert.equal(far, 2 * SPECIES.length);
  assert.equal(meshes.close(0), undefined, 'nothing has come yet');
  shaping.deliver(SPECIES.length - 1);
  assert.equal(shaping.ended, false, 'the worker is left running until the last one');
  assert.equal(meshes.close(SPECIES.length - 1), undefined);
  shaping.deliver();
  assert.equal(shaping.ended, true);
  assert.equal(uploads.length, far, 'nothing goes to the card before it is asked for');
  SPECIES.forEach(({ name }, i) => {
    const mesh = meshes.close(i);
    assert.ok(mesh, `${name} never arrived`);
    const { points, order } = welded(i, true);
    assert.equal(mesh.count, order.length, name);
    assert.deepEqual(mesh.array.ARRAY_BUFFER, points, name);
    assert.deepEqual(mesh.array.ELEMENT_ARRAY_BUFFER, order, name);
    assert.equal(meshes.close(i), mesh);
  });
  assert.equal(uploads.length, far + 2 * SPECIES.length);
});

test('every mesh takes one instance to a tree, near and far', async () => {
  const { gl } = card();
  const shaping = await worker();
  const meshes = treeMeshes(gl, weaver(gl), () => shaping);
  shaping.deliver();
  SPECIES.forEach((_, i) => {
    assert.equal(meshes.distant(i).count, welded(i, false).order.length);
    assert.deepEqual([meshes.distant(i).array.divisors[3], meshes.close(i).array.divisors[3]], [1, 1]);
  });
});

test('without a worker the trees keep their far meshes', () => {
  const { gl } = card();
  const { warn } = console;
  console.warn = () => {};
  const meshes = treeMeshes(gl, weaver(gl), () => { throw new Error('no module workers'); });
  console.warn = warn;
  assert.equal(meshes.close(0), undefined);
  assert.ok(meshes.distant(0).count > 0);
});
