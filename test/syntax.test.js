import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// A module that does not parse stops its page before anything is drawn, and most are imported by no test.
test('every script of the site parses', async () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 20);
  await Promise.all(files.map((f) => promisify(execFile)(process.execPath, ['--check', `${src}${f}`])));
});
