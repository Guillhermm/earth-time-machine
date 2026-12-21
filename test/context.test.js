import test from 'node:test';
import assert from 'node:assert/strict';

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
