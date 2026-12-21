import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeGround } from '../src/city/relief.js';

test('the relief worker sends back the same ground the page would shape, one message per time', async () => {
  const sent = [];
  globalThis.postMessage = (data, transfer) => sent.push({ data, transfer });
  globalThis.onmessage = null;
  await import('../src/city/relief-worker.js');
  const size = { cols: 48, rows: 32, width: 4800, depth: 3200 };
  const ids = ['dunes', 'youngRange'];
  globalThis.onmessage({ data: { ids, size } });
  assert.deepEqual(sent.map(({ data }) => data.id), ids);
  sent.forEach(({ data, transfer }) => {
    assert.deepEqual(data.ground, shapeGround(data.id, size));
    assert.equal(transfer[0], data.ground.buffer, 'handed over, not copied');
  });
});
