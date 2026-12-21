import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DOWNLOAD_SHARE, KEEP_FOR, SHOW_AFTER, createLoading } from '../src/loading.js';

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
const WORDS = { loading: 'Opening the city…', building: 'Building the city…', retry: 'Try again' };
const clock = () => {
  let t = 0;
  const timers = [];
  return {
    now: () => t,
    later: (fn, ms) => timers.push({ at: t + ms, fn }),
    pass(ms) { t += ms; timers.filter((x) => x.at <= t).forEach((x) => { timers.splice(timers.indexOf(x), 1); x.fn(); }); },
  };
};
// A file whose bytes come in the given chunks, one chunk per pull.
const serve = (chunks) => { globalThis.fetch = async () => new Response(new ReadableStream({ pull(c) { if (chunks.length) c.enqueue(new Uint8Array(chunks.shift())); else c.close(); } })); };
const bar = (node) => node.children.find((n) => n.attributes?.role === 'progressbar');

test('a fast load shows only the text, never a bar', async () => {
  const { node } = page();
  const time = clock();
  const loading = createLoading({ node, words: WORDS, now: time.now, later: time.later });
  serve([10, 10]);
  const bytes = await loading.read('a.bin');
  assert.equal(bytes.byteLength, 20);
  time.pass(100);
  loading.building();
  loading.done();
  time.pass(SHOW_AFTER);
  assert.equal(node.children.length, 0);
});

test('a slow load fills the bar by bytes against the expected sizes, never backward, and stops short for the build', async () => {
  const { node } = page();
  const time = clock();
  const loading = createLoading({ node, words: WORDS, sizes: { 'a.bin': 100, 'b.bin': 300 }, now: time.now, later: time.later });
  time.pass(SHOW_AFTER);
  const p = bar(node);
  assert.ok(p, 'bar after the delay');
  assert.equal(p.attributes['aria-valuenow'], '0');
  const parts = { 'a.bin': [100], 'b.bin': [200, 200] };
  let open;
  const gate = new Promise((done) => { open = done; });
  globalThis.fetch = async (url) => {
    if (url === 'b.bin') await gate;
    return new Response(new ReadableStream({ pull(c) { const q = parts[url]; if (q.length) c.enqueue(new Uint8Array(q.shift())); else c.close(); } }));
  };
  const a = loading.read('a.bin');
  const b = loading.read('b.bin');
  await a;
  const early = parseFloat(p.children[0].style.width);
  assert.equal(early, 0.25 * DOWNLOAD_SHARE * 100);
  open();
  await b;
  assert.equal(p.children[0].style.width, `${DOWNLOAD_SHARE * 100}%`, 'a file larger than expected does not go past its share');
  loading.expect({ 'b.bin': 10000 });
  assert.equal(p.children[0].style.width, `${DOWNLOAD_SHARE * 100}%`, 'never backward');
  assert.equal(p.attributes['aria-valuenow'], '80', 'announced in steps of ten');
});

test('without sizes the bar counts files', async () => {
  const { node } = page();
  const time = clock();
  const loading = createLoading({ node, words: WORDS, now: time.now, later: time.later });
  time.pass(SHOW_AFTER);
  serve([5]);
  await loading.read('a.bin');
  serve([5]);
  const second = loading.read('b.bin');
  await second;
  assert.equal(bar(node).children[0].style.width, `${DOWNLOAD_SHARE * 100}%`);
});

test('building says so, drops the value and keeps the bar moving; done waits until the bar has been seen', () => {
  const { node } = page();
  const time = clock();
  const loading = createLoading({ node, words: WORDS, now: time.now, later: time.later });
  time.pass(SHOW_AFTER);
  loading.building();
  const p = bar(node);
  assert.equal(node.children[0].children[0].textContent, WORDS.building);
  assert.ok(p.classList.contains('busy'));
  assert.equal(p.attributes['aria-valuenow'], undefined);
  time.pass(100);
  loading.done();
  assert.ok(node.children.length > 0, 'still up');
  time.pass(KEEP_FOR);
  assert.equal(node.children.length, 0);
});

test('a failure says what happened and offers to try again', () => {
  const { doc, node } = page();
  const time = clock();
  const loading = createLoading({ node, words: WORDS, now: time.now, later: time.later });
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
    ['pt', 'en'].forEach((lang) => ['loading', 'building', 'retry'].forEach((k) => assert.ok(strings[lang][k], `${file} ${lang} ${k}`)));
  }
});
