import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { LOCAL, startAnalytics } from '../src/analytics.js';
import { canonical, momentOf, withLanguage } from '../src/shell.js';
import { strings } from '../src/shell-strings.js';

const SITE = 'https://earthtimemachine.zenus.systems';
const file = (name) => new URL(`../${name.replace(/^\//, '')}`, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const manifest = JSON.parse(read('manifest.webmanifest'));
const PAGES = { 'index.html': '/', 'city.html': '/city.html' };

const pngSize = (name) => { const b = readFileSync(file(name)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
const jpegSize = (name) => {
  const b = readFileSync(file(name));
  for (let i = 2; i < b.length;) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc2) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${name}: no frame header`);
};

test('the manifest makes the site installable under its own id', () => {
  assert.equal(manifest.id, '/earth-time-machine');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(['standalone', 'fullscreen', 'minimal-ui'].includes(manifest.display));
  assert.ok(manifest.name && manifest.short_name.length <= 12);
  assert.notEqual(manifest.prefer_related_applications, true);
  ['any', 'maskable'].forEach((purpose) => ['192x192', '512x512'].forEach((size) => {
    const icon = manifest.icons.find((i) => i.purpose === purpose && i.sizes === size);
    assert.ok(icon, `${purpose} ${size}`);
    assert.equal(pngSize(icon.src), size);
  }));
});

test('every image the manifest and the pages name exists at its stated size', () => {
  manifest.screenshots.forEach((s) => assert.equal(jpegSize(s.src), s.sizes, s.src));
  assert.ok(manifest.screenshots.some((s) => s.form_factor === 'wide') && manifest.screenshots.some((s) => s.form_factor === 'narrow'));
  assert.equal(pngSize('icons/apple-touch-icon.png'), '180x180');
  assert.ok(existsSync(file('favicon.ico')) && existsSync(file('icon.svg')));
  Object.keys(PAGES).forEach((page) => {
    const image = read(page).match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(jpegSize(image.replace(SITE, '')), '1200x630');
  });
});

test('both pages carry the head that search engines and link previews read', () => {
  Object.entries(PAGES).forEach(([page, path]) => {
    const html = read(page);
    const meta = (attr, key) => html.match(new RegExp(`${attr}="${key}" content="([^"]*)"`))?.[1];
    const url = `${SITE}${path}`;
    assert.ok(html.match(/<title>([^<]+)<\/title>/)[1].length <= 65, page);
    assert.ok(meta('name', 'description').length <= 160, page);
    assert.equal(meta('property', 'og:url'), url);
    assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    [['en', url], ['pt-BR', `${url}?lang=pt`], ['x-default', url]].forEach(([lang, href]) => assert.ok(html.includes(`hreflang="${lang}" href="${href}"`), `${page} ${lang}`));
    assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest">'));
    const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
    assert.ok(!ld.includes('<'));
    assert.equal(JSON.parse(ld)['@type'], 'WebApplication');
    assert.equal(JSON.parse(ld).url, url);
    assert.match(html, /<noscript>[\s\S]*<h1>/);
    assert.ok(html.includes('<meta name="google-site-verification" content="rkg6DyBZ44QyNpVlFY7fIc9RAp6hZkBTdyDLKzNcZQI">'));
  });
});

test('the sitemap lists both pages in both languages, and robots.txt points to it', () => {
  const map = read('sitemap.xml');
  Object.values(PAGES).forEach((path) => {
    assert.ok(map.includes(`<loc>${SITE}${path}</loc>`) && map.includes(`<loc>${SITE}${path}?lang=pt</loc>`), path);
  });
  assert.ok(!map.includes('xhtml'), 'Chrome runs XHTML-namespaced sitemap entries together as text');
  assert.match(read('robots.txt'), new RegExp(`^Sitemap: ${SITE}/sitemap.xml$`, 'm'));
});

test('the canonical address follows the language', () => {
  const where = { origin: SITE, pathname: '/city.html' };
  assert.equal(canonical(where, 'en'), `${SITE}/city.html`);
  assert.equal(canonical(where, 'pt'), `${SITE}/city.html?lang=pt`);
});

test('analytics loads once on the deployed site and never on a local copy', () => {
  const added = [];
  const doc = { head: { append: (el) => added.push(el) }, createElement: () => ({ dataset: {} }), querySelector: () => added[0] ?? null };
  LOCAL.forEach((host) => assert.equal(startAnalytics(doc, host), false));
  assert.equal(startAnalytics(doc, 'earthtimemachine.zenus.systems'), true);
  assert.equal(startAnalytics(doc, 'earthtimemachine.zenus.systems'), false);
  assert.equal(added.length, 1);
  assert.equal(added[0].src, '/_vercel/insights/script.js');
  assert.ok(added[0].defer);
});

test('the privacy note says that visits are counted, in both languages', () => {
  assert.match(strings.en.legal.flat(2).join(' '), /Vercel Web Analytics, without cookies/);
  assert.match(strings.pt.legal.flat(2).join(' '), /Vercel Web Analytics, sem cookies/);
});

const worker = () => {
  const listeners = {};
  const stored = new Map();
  const store = { put: async (req, res) => stored.set(req.url, res) };
  const env = {
    URL,
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, location: { origin: SITE }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches: { open: async () => store, keys: async () => [], delete: async () => true, match: async (req) => stored.get(req.url) },
    Response: { error: () => 'error' },
    fetch: null,
  };
  runInNewContext(read('sw.js'), env);
  const ask = (url, { method = 'GET', mode = 'cors', range = false } = {}) => {
    let answer;
    const pending = [];
    listeners.fetch({ request: { url, method, mode, headers: { has: (h) => range && h === 'range' } }, respondWith: (p) => { answer = p; }, waitUntil: (p) => pending.push(p) });
    return answer && answer.then(async (r) => { await Promise.all(pending); return r; });
  };
  return { env, ask, stored };
};

test('the service worker serves the network first and its own copy when offline', async () => {
  const { env, ask, stored } = worker();
  const fresh = { ok: true, type: 'basic', clone() { return 'copy'; } };
  env.fetch = async () => fresh;
  assert.equal(await ask(`${SITE}/src/shell.js`), fresh);
  assert.equal(stored.get(`${SITE}/src/shell.js`), 'copy');
  env.fetch = async () => { throw new TypeError('offline'); };
  assert.equal(await ask(`${SITE}/src/shell.js`), 'copy');
  assert.equal(await ask(`${SITE}/never-seen.js`), 'error');
});

test('the service worker leaves analytics, other sites, writes and ranges to the network', () => {
  const { ask } = worker();
  assert.equal(ask(`${SITE}/_vercel/insights/view`), undefined);
  assert.equal(ask('https://example.com/a.js'), undefined);
  assert.equal(ask(`${SITE}/x`, { method: 'POST' }), undefined);
  assert.equal(ask(`${SITE}/data/a.bin`, { range: true }), undefined);
});

test('the present stop is headed by the current year, the others by their age', () => {
  assert.equal(momentOf('Today', 0, 'today', 2026), 'Today, 2026');
  assert.equal(momentOf('Hoje', 0, 'hoje', 2026), 'Hoje, 2026');
  assert.equal(momentOf('Ice age', 21000, '21,000 years ago'), 'Ice age, 21,000 years ago');
  assert.equal(momentOf('1500', 525, '1500'), '1500');
});

test('changing the language writes it into the address and keeps the rest', () => {
  assert.equal(withLanguage('', 'pt'), '?lang=pt');
  assert.equal(withLanguage('?time=iceAge', 'pt'), '?time=iceAge&lang=pt');
  assert.equal(withLanguage('?time=iceAge&lang=pt', 'en'), '?time=iceAge');
  assert.equal(withLanguage('?lang=pt', 'en'), '');
});
