import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the graphics chip is read once, with the memory, and the context used to read it is let go', async () => {
  let made = 0;
  let lost = 0;
  const gl = {
    RENDERER: 1,
    getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: () => { lost += 1; } } : { UNMASKED_RENDERER_WEBGL: 2 }),
    getParameter: (k) => (k === 2 ? 'Mali-G52' : 'WebKit WebGL'),
  };
  globalThis.document = { createElement: () => ({ getContext: () => { made += 1; return gl; } }) };
  Object.defineProperty(globalThis, 'navigator', { value: { deviceMemory: 2 }, configurable: true });
  const { graphicsName, takesEtc } = await import('../src/context.js');
  assert.equal(graphicsName(), 'Mali-G52 · 2 GB');
  assert.equal(graphicsName(), 'Mali-G52 · 2 GB');
  assert.equal(takesEtc(), true);
  assert.equal(made, 1, 'one probe context, so a later failure still has the name');
  assert.equal(lost, 1);
});

// Links on the given try, or never, and keeps count.
const linker = (good, { compiled = true, lost = false } = {}) => {
  const seen = { links: 1, steps: '', sources: ['#version 300 es\nvertex', '#version 300 es\nfragment'] };
  const gl = {
    LINK_STATUS: 'link', COMPILE_STATUS: 'compile',
    getProgramParameter: () => seen.links >= good,
    getShaderParameter: () => compiled,
    isContextLost: () => lost,
    getShaderSource: (k) => seen.sources[k],
    shaderSource: (k, text) => { seen.sources[k] = text; seen.steps += 's'; },
    compileShader: () => { seen.steps += 'c'; },
    linkProgram: () => { seen.links += 1; seen.steps += 'l'; },
  };
  return { gl, seen };
};

test('a program whose sound shaders fail to link gets two more tries, each with a new text', async (t) => {
  const warned = t.mock.method(console, 'warn', () => {});
  const { linked } = await import('../src/context.js');
  for (const [good, options, result, links] of [
    [1, {}, true, 1], [2, {}, true, 2], [3, {}, true, 3], [9, {}, false, 3],
    [9, { compiled: false }, false, 1], [9, { lost: true }, false, 1],
  ]) {
    const { gl, seen } = linker(good, options);
    assert.equal(linked(gl, {}, [0, 1]), result);
    assert.equal(seen.links, links);
    assert.equal(seen.steps, 'scscl'.repeat(links - 1), 'compiled again before it is linked');
    assert.equal(warned.mock.callCount(), links - 1);
    warned.mock.resetCalls();
    assert.ok(seen.sources.every((text) => text.startsWith('#version 300 es')));
  }
  const { gl, seen } = linker(3);
  const texts = new Set([seen.sources[1]]);
  gl.compileShader = (k) => { if (k === 1) texts.add(seen.sources[1]); };
  linked(gl, {}, [0, 1]);
  assert.equal(texts.size, 3);
});

test('both pages link through it', () => {
  for (const file of ['../src/globe.js', '../src/city/scene.js']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(text, /linked\(gl, handle, shaders\)/);
    assert.doesNotMatch(text, /LINK_STATUS/);
  }
});
