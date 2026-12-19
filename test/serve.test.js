import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('the local server leaves nothing in the browser cache', async () => {
  const server = spawn('python3', ['tools/serve.py', '0'], { cwd: new URL('..', import.meta.url) });
  try {
    const [line] = await once(server.stdout, 'data');
    const base = String(line).match(/http:\S+/)[0];
    const page = await fetch(`${base}?lang=pt`);
    const entry = (await page.text()).match(/src="(\/fresh\/src\/[^"]+)"/)[1];
    const script = await fetch(new URL(entry, base));
    assert.ok(script.ok);
    assert.match(script.headers.get('content-type'), /javascript/);
    [page, script].forEach((r) => assert.equal(r.headers.get('cache-control'), 'no-store'));
    assert.equal((await fetch(`${base}missing.html`)).status, 404);
  } finally {
    server.kill();
  }
});
