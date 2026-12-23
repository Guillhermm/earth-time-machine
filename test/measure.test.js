import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { compare, VIEWS } from '../tools/measure.mjs';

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
