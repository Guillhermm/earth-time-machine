// Writes data/sizes.json: the size in bytes of every file under data/, so the loading bar knows what to expect even when the
// server compresses a file and sends no length. Run it after any tool that changes data/. Usage: node tools/write_sizes.mjs
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../data/', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const sizes = Object.fromEntries(walk(root).map((p) => relative(root, p)).filter((p) => p !== 'sizes.json').sort().map((p) => [p, statSync(join(root, p)).size]));
writeFileSync(join(root, 'sizes.json'), `${JSON.stringify(sizes, null, 1)}\n`);
console.log(Object.keys(sizes).length, 'files');
