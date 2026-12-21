import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LINKS, strings } from '../src/shell-strings.js';
import { watchContext } from '../src/context.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const flat = (parts) => parts.map((p) => (Array.isArray(p) ? `${p[0]} ${p[1]}` : p)).join('');
const hrefs = (parts) => parts.filter(Array.isArray).map((p) => p[1]);

test('both languages credit OpenStreetMap, Copernicus and the author, with links', () => {
  ['pt', 'en'].forEach((lang) => {
    const t = strings[lang];
    assert.ok(hrefs(t.credit.city).includes('https://www.openstreetmap.org/copyright'));
    assert.match(flat(t.credit.city), /Copernicus/);
    assert.match(flat(t.credit.city), /2026/);
    assert.ok(hrefs(t.credit.planet).length >= 2);
    assert.equal(t.author, 'Guilherme Almeida Zeni');
    assert.equal(LINKS.repo, 'https://github.com/Guillhermm/earth-time-machine');
    assert.equal(LINKS.author, 'https://github.com/Guillhermm');
    assert.ok(t.credit.made.length && t.credit.source.length);
  });
});

test('the credits panel carries the required license texts in both languages', () => {
  ['pt', 'en'].forEach((lang) => {
    const text = strings[lang].legal.map(flat).join('\n');
    assert.match(text, /produced using Copernicus WorldDEM-30 © DLR e\.V\. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved/);
    assert.match(text, /do not incur any liability|não têm responsabilidade/);
    assert.match(text, /doi:10\.1029\/2008GC002332/);
    assert.match(text, /Pesaresi/);
    assert.match(text, /ODbL/);
    assert.match(text, /SIL Open Font License/);
  });
});

test('vercel.json parses and sets the security headers and the cache', () => {
  const config = JSON.parse(read('vercel.json'));
  const all = config.headers.find((h) => h.source === '/((?!sitemap\\.xml$).*)');
  const value = (key) => all.headers.find((h) => h.key === key)?.value;
  const csp = value('Content-Security-Policy');
  assert.match(csp, /frame-ancestors 'none'/);
  const rule = new RegExp(`^${all.source}$`);
  assert.ok(rule.test('/city.html') && rule.test('/') && rule.test('/sitemap.xml.bak') && !rule.test('/sitemap.xml'));
  // Browsers style their XML tree view inline, so the sitemap gets a policy that allows inline styles and data: images, nothing else.
  const map = config.headers.find((h) => h.source === '/sitemap.xml').headers;
  assert.equal(map.find((h) => h.key === 'Content-Security-Policy').value, "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'");
  assert.equal(map.find((h) => h.key === 'X-Content-Type-Options').value, 'nosniff');
  ['index.html', 'city.html'].forEach((page) => {
    const meta = read(page).match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal(csp, `${meta}; frame-ancestors 'none'`);
  });
  assert.match(value('Strict-Transport-Security'), /max-age=\d+/);
  assert.equal(value('X-Content-Type-Options'), 'nosniff');
  assert.equal(value('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.ok(value('Permissions-Policy'));
  const cache = (source) => config.headers.find((h) => h.source === source).headers[0].value;
  assert.equal(cache('/(.*)\\.(html|js|css)'), 'no-cache');
  assert.match(cache('/(data|fonts)/(.*)'), /must-revalidate/);
  assert.match(read('.vercelignore'), /^tools\/$/m);
  assert.match(read('.vercelignore'), /^test\/$/m);
});

test('the license files exist and name the author and the fonts', () => {
  assert.match(read('LICENSE'), /^MIT License[\s\S]*Copyright \(c\) 2026 Guilherme Almeida Zeni/);
  assert.ok(existsSync(new URL('../DATA-LICENSE.md', import.meta.url)));
  assert.match(read('DATA-LICENSE.md'), /ODbL/);
  const ofl = read('fonts/OFL.txt');
  assert.match(ofl, /Young Serif Project Authors/);
  assert.match(ofl, /Schibsted-Grotesk Project Authors/);
  assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1/);
});

test('both pages have a description and social tags, and the 404 page exists', () => {
  ['index.html', 'city.html'].forEach((page) => {
    const html = read(page);
    assert.match(html, /<meta name="description" content="[^"]{40,}"/);
    assert.match(html, /property="og:title"/);
    assert.match(html, /name="twitter:card"/);
  });
  assert.match(read('404.html'), /Voltar à Terra/);
  assert.match(read('robots.txt'), /User-agent: \*/);
});

test('a lost context is cancelled and a restored one reloads the page', () => {
  const listeners = {};
  const canvas = { addEventListener: (type, fn) => { listeners[type] = fn; } };
  const calls = [];
  watchContext(canvas, { lost: () => calls.push('lost'), reload: () => calls.push('reload') });
  let prevented = false;
  listeners.webglcontextlost({ preventDefault: () => { prevented = true; } });
  listeners.webglcontextrestored();
  assert.ok(prevented);
  assert.deepEqual(calls, ['lost', 'reload']);
});

// Zenodo accepts one license string, so the data licenses are named in the message instead.
test('CITATION.cff names the package version, one license for Zenodo, and the data licenses in its message', () => {
  const cff = read('CITATION.cff');
  const { version } = JSON.parse(read('package.json'));
  assert.match(cff, new RegExp(`^version: "${version.replaceAll('.', '\\.')}"$`, 'm'));
  assert.match(cff, /^license: MIT$/m);
  assert.match(cff, /^doi: "10\.5281\/zenodo\.25509813"$/m);
  ['ODbL 1.0', 'CC BY 4.0', 'CC BY 3.0', 'OFL 1.1', 'DATA-LICENSE.md'].forEach((name) => assert.ok(cff.match(/^message: .*$/m)[0].includes(name), name));
  assert.match(cff, /^repository-code: "https:\/\/github\.com\/Guillhermm\/earth-time-machine"$/m);
});

test('the help panel and the footer link the concept DOI, the one in CITATION.cff', () => {
  assert.equal(LINKS.doi, 'https://doi.org/10.5281/zenodo.25509813');
  assert.ok(read('CITATION.cff').includes(LINKS.doi.replace('https://doi.org/', '')));
  ['pt', 'en'].forEach((lang) => assert.ok(hrefs(strings[lang].cite).includes(LINKS.doi)));
  assert.match(read('src/shell.js'), /external\('DOI', LINKS\.doi\)/);
});
