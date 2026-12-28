import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { constants, deflateRawSync, inflateRawSync } from 'node:zlib';
import { compare, connect, evaluate, VIEWS } from '../tools/measure.mjs';

const step = (name, calls, triangles) => ({ name, cpu: 0.1, calls, triangles });
const result = (trees) => ({ modes: { normal: { views: { ground: { calls: 100 + trees.calls, triangles: 1e6 + trees.triangles, steps: [step('sky', 1, 1), step('trees and palms', trees.calls, trees.triangles)] } } } } });

test('draws that grow past the allowance are reported, with their view and step', () => {
  const before = result({ calls: 50, triangles: 900000 });
  assert.deepEqual(compare(before, before), []);
  assert.deepEqual(compare(before, result({ calls: 52, triangles: 950000 })), [], 'under a tenth more');
  const worse = compare(before, result({ calls: 50, triangles: 1200000 }));
  assert.ok(worse.includes('normal ground trees and palms triangles: 900000 → 1200000'));
  assert.ok(!worse.some((line) => line.includes('calls')));
});

test('a view or mode missing from the baseline is not judged', () => {
  assert.deepEqual(compare({}, result({ calls: 500, triangles: 9e6 })), []);
});

test('the baseline holds every view the tool measures, and the hook still has its place in main.js', () => {
  const baseline = JSON.parse(readFileSync(new URL('./performance-baseline.json', import.meta.url)));
  Object.values(baseline.modes).forEach(({ views }) => assert.deepEqual(Object.keys(views), Object.keys(VIEWS)));
  assert.ok(readFileSync(new URL('../src/city/main.js', import.meta.url), 'utf8').includes('  const fly = (to) => {'));
  const scene = readFileSync(new URL('../src/city/scene.js', import.meta.url), 'utf8');
  assert.ok(scene.includes('steps: 2 - light') && scene.includes('steps: 3 }'), 'the tool pins these to 0');
});

test('a run cut by a time limit leaves no Chrome and no profile behind', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'cut-'));
  try {
    const chrome = join(folder, 'chrome.sh');
    writeFileSync(chrome, `#!/bin/sh\necho $$ > "${folder}/pid"\nexec sleep 30\n`, { mode: 0o755 });
    const run = spawn(process.execPath, [fileURLToPath(new URL('../tools/measure.mjs', import.meta.url))], { env: { ...process.env, CHROME: chrome, TMPDIR: folder }, stdio: 'ignore' });
    const ended = new Promise((done) => run.once('exit', done));
    const started = () => existsSync(join(folder, 'pid')) && readFileSync(join(folder, 'pid'), 'utf8').trim();
    for (let i = 0; i < 100 && !started(); i += 1) await wait(50);
    assert.ok(started(), 'the stand-in for Chrome started');
    run.kill('SIGALRM');
    assert.equal(await ended, 142);
    assert.throws(() => process.kill(Number(started()), 0), { code: 'ESRCH' });
    assert.deepEqual(readdirSync(folder).filter((name) => name.startsWith('measure-')), []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

// Chrome's end of the DevTools socket, with the compression Chrome agrees to. answer() gives the value of an expression.
const standIn = async (answer) => {
  const sockets = [];
  const server = createServer().on('upgrade', (request, socket) => {
    sockets.push(socket);
    const accept = createHash('sha1').update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Extensions: permessage-deflate; client_no_context_takeover; server_no_context_takeover\r\n\r\n`);
    socket.on('error', () => {});
    const reply = (message) => {
      const body = deflateRawSync(JSON.stringify(message), { finishFlush: constants.Z_SYNC_FLUSH }).subarray(0, -4);
      const head = Buffer.alloc(10);
      head[0] = 0xc1;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(body.length), 2);
      socket.write(Buffer.concat([head, body]));
    };
    let held = Buffer.alloc(0);
    socket.on('data', async (chunk) => {
      held = Buffer.concat([held, chunk]);
      while (held.length >= 2) {
        const short = held[1] & 127;
        const at = short === 126 ? 4 : short === 127 ? 10 : 2;
        if (held.length < at) return;
        const length = short === 126 ? held.readUInt16BE(2) : short === 127 ? Number(held.readBigUInt64BE(2)) : short;
        if (held.length < at + 4 + length) return;
        const [first, mask] = [held[0], held.subarray(at, at + 4)];
        const body = Buffer.from(held.subarray(at + 4, at + 4 + length).map((byte, i) => byte ^ mask[i % 4]));
        held = held.subarray(at + 4 + length);
        if ((first & 15) !== 1) return socket.end();
        const text = first & 0x40 ? inflateRawSync(Buffer.concat([body, Buffer.from([0, 0, 255, 255])]), { finishFlush: constants.Z_SYNC_FLUSH }) : body;
        const { id, params } = JSON.parse(text);
        const value = await answer(params.expression);
        if (value !== null) reply({ id, result: { result: { value } } });
      }
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { url: `ws://127.0.0.1:${server.address().port}`, close: () => { sockets.forEach((socket) => socket.destroy()); server.close(); } };
};

test('a value over 4 MiB comes back whole', async () => {
  const window = {};
  const context = vm.createContext({ window });
  const chrome = await standIn((expression) => vm.runInContext(expression, context));
  const page = await connect(chrome.url, 5000);
  try {
    assert.equal((await evaluate(page, `'a'.repeat(6e6)`)).length, 6e6);
    assert.equal(await evaluate(page, 'undefined'), undefined);
    assert.equal(window.__long, undefined);
  } finally {
    page.close();
    chrome.close();
  }
});

test('a reply too long for the socket, or none at all, fails instead of waiting', async () => {
  const chrome = await standIn((expression) => (expression === 'silent' ? null : 'a'.repeat(6e6)));
  try {
    const page = await connect(chrome.url, 5000);
    await assert.rejects(page.send('Runtime.evaluate', { expression: 'long' }), /DevTools connection at .* (failed|closed)/);
    await assert.rejects(page.send('Runtime.evaluate', { expression: 'long' }), /DevTools connection/);
    const quiet = await connect(chrome.url, 200);
    await assert.rejects(quiet.send('Runtime.evaluate', { expression: 'silent' }), /no reply to Runtime.evaluate in 0.2 s/);
    quiet.close();
  } finally {
    chrome.close();
  }
});
