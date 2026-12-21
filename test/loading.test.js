import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createLoading } from '../src/loading.js';

// Just enough of the DOM for the cover: elements that hold children, attributes, classes and a style.
const element = (doc, tag) => {
  const node = {
    tag, ownerDocument: doc, children: [], attributes: {}, style: {}, textContent: '', className: '', listeners: {},
    classList: { names: new Set(), add(n) { this.names.add(n); }, contains(n) { return this.names.has(n); } },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids; },
    setAttribute(k, v) { this.attributes[k] = v; },
    removeAttribute(k) { delete this.attributes[k]; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
  };
  return node;
};
const page = () => {
  const doc = { defaultView: { location: { reload() { doc.reloaded = true; } } } };
  doc.createElement = (tag) => element(doc, tag);
  return { doc, node: element(doc, 'p') };
};
const WORDS = { loading: 'Opening the city…', retry: 'Try again' };
// A file whose bytes come in the given chunks, one chunk per pull.
const serve = (chunks) => { globalThis.fetch = async () => new Response(new ReadableStream({ pull(c) { if (chunks.length) c.enqueue(new Uint8Array(chunks.shift())); else c.close(); } })); };
const bar = (node) => node.children.find((n) => n.attributes?.role === 'progressbar');

test('text, 0% and an empty bar are there from the first moment, so nothing moves when progress starts', () => {
  const { node } = page();
  createLoading({ node, words: WORDS });
  assert.equal(node.children[0].children[0].textContent, WORDS.loading);
  assert.equal(node.children[0].children[1].textContent, ' 0%');
  const p = bar(node);
  assert.ok(p, 'the bar is already in place');
  assert.equal(p.children[0].style.width, '0%');
  assert.equal(p.attributes['aria-valuenow'], '0');
});

test('one bar: bytes against the expected sizes fill its first share, never backward', async () => {
  const { node } = page();
  const loading = createLoading({ node, words: WORDS, sizes: { 'a.bin': 100, 'b.bin': 300 }, share: 0.5 });
  const p = bar(node);
  const parts = { 'a.bin': [100], 'b.bin': [200, 200] };
  let open;
  const gate = new Promise((done) => { open = done; });
  globalThis.fetch = async (url) => {
    if (url === 'b.bin') await gate;
    return new Response(new ReadableStream({ pull(c) { const q = parts[url]; if (q.length) c.enqueue(new Uint8Array(q.shift())); else c.close(); } }));
  };
  const a = loading.read('a.bin');
  const b = loading.read('b.bin');
  const bytes = await a;
  assert.equal(bytes.byteLength, 100);
  assert.equal(p.children[0].style.width, '12.5%');
  open();
  await b;
  assert.equal(p.children[0].style.width, '50%', 'a file larger than expected does not go past its share');
  loading.expect({ 'b.bin': 10000 });
  assert.equal(p.children[0].style.width, '50%', 'never backward');
  assert.equal(p.attributes['aria-valuenow'], '50', 'announced in steps of ten');
});

test('without sizes the download counts files', async () => {
  const { node } = page();
  const loading = createLoading({ node, words: WORDS, share: 0.5 });
  serve([5]);
  await loading.read('a.bin');
  serve([5]);
  await loading.read('b.bin');
  assert.equal(bar(node).children[0].style.width, '50%');
});

test('building fills the rest of the same bar, the words never change, and done clears the cover', () => {
  const { node } = page();
  const loading = createLoading({ node, words: WORDS, share: 0.5 });
  loading.building(0.5);
  const p = bar(node);
  assert.equal(p.children[0].style.width, '75%');
  assert.equal(node.children[0].children[0].textContent, WORDS.loading);
  loading.building(0.2);
  assert.equal(p.children[0].style.width, '75%', 'never backward');
  loading.done();
  assert.equal(p.children[0].style.width, '100%');
  assert.equal(node.children.length, 0);
});

test('a failure says what happened and offers to try again', () => {
  const { doc, node } = page();
  const loading = createLoading({ node, words: WORDS });
  loading.fail('Something failed while opening.');
  assert.equal(node.children[0].children[0].textContent, 'Something failed while opening.');
  const retry = node.children[1];
  assert.equal(retry.textContent, WORDS.retry);
  retry.listeners.click();
  assert.ok(doc.reloaded);
});

test('data/sizes.json matches every file under data/', () => {
  const root = new URL('../data/', import.meta.url).pathname;
  const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
  const disk = Object.fromEntries(walk(root).map((p) => [relative(root, p), statSync(p).size]).filter(([p]) => p !== 'sizes.json'));
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'sizes.json'), 'utf8')), disk, 'run node tools/write_sizes.mjs');
});

test('both pages have the words the cover needs, in both languages', async () => {
  for (const file of ['../src/city/strings.js', '../src/planet/strings.js']) {
    const { strings } = await import(file);
    ['pt', 'en'].forEach((lang) => ['loading', 'retry'].forEach((k) => assert.ok(strings[lang][k], `${file} ${lang} ${k}`)));
  }
});

test('a failure shows its cause in small print between the message and the button, on one line', () => {
  const { node } = page();
  const loading = createLoading({ node, words: WORDS });
  loading.fail('Something failed.', '\nERROR: 0:12: too many uniforms\nmore lines · Mali-G52');
  const [line, why, retry] = node.children;
  assert.equal(line.children[0].textContent, 'Something failed.');
  assert.equal(why.className, 'cause');
  assert.equal(why.textContent, 'ERROR: 0:12: too many uniforms more lines · Mali-G52');
  assert.equal(retry.className, 'retry');
  const quiet = page();
  createLoading({ node: quiet.node, words: WORDS }).fail('Something failed.');
  assert.equal(quiet.node.children.length, 2, 'no empty small print without a cause');
});
