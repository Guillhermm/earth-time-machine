// Measures the city in Chrome at fixed views and in each mode, and compares its draws with the baseline in
// test/performance-baseline.json; exits with 1 when they grew.
// Usage: node tools/measure.mjs [--save] [--modes 0,1,2] [--shots <folder>] [--root <site folder>]
// --save writes the result as the new baseline. --shots saves a picture of each view with motion stilled, to compare two
// versions pixel by pixel; --root measures another copy of the site, such as a git worktree of an older commit.
// Needs Google Chrome; no package is installed.
//
// It serves the site itself, on a free port, and hands the page a hook to place the camera and profile a frame. The hook is
// written into src/city/main.js as it is served, so it never ships with the site; the detail steps of src/city/scene.js are
// turned off the same way, so a run never gives up detail halfway.
import { createServer } from 'node:http';
import { rmSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

const HERE = new URL('..', import.meta.url).pathname;
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const ROOT = option('--root') ?? HERE;
const BASELINE = join(HERE, 'test/performance-baseline.json');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIZE = { width: 1400, height: 800, density: 2 };
export const VIEWS = {
  city: [-45.4, -23.65, { distance: 15500, yaw: 335, pitch: 34 }],
  tabatinga: [-45.2765, -23.5785, { distance: 900, yaw: 200, pitch: 35 }],
  ground: [-45.2768, -23.5786, { distance: 14, yaw: 200, pitch: -4 }],
  forest: [-45.2745, -23.5835, { distance: 14, yaw: 20, pitch: 4 }],
};
// A view or a step counts as worse past these shares of the baseline. Only the draws are judged: they are the same on any
// machine and from one run to the next, while times on a laptop swing with its clock, its heat and what else runs.
export const ALLOWED = { calls: 1.1, triangles: 1.1 };

const HOOK = `window.__measure = {
    go: (lon, lat, rest = {}) => { trip = null; view = settle({ ...view, ...toWorld(city, { lon, lat }), ...rest }, city); mark(); },
    due: () => scene.due?.() ?? 0,
    profile: () => scene.profile(view, momentAt(position), 0),
    // A frame drawn and read back in the same task, before the browser clears it.
    shot: () => { scene.draw(view, momentAt(position), 0); return document.getElementById('scene').toDataURL('image/png'); },
  };
  const fly = (to) => {`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };

const serve = () => new Promise((done) => {
  const server = createServer(async (request, reply) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    if (path.includes('..')) return reply.writeHead(400).end();
    try {
      let body = await readFile(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
      // The detail a slow machine gives up while it runs would make one measurement differ from the next.
      if (path === '/src/city/scene.js') {
        const text = body.toString();
        const pinned = text.replace(/steps: 2 - light/g, 'steps: 0').replace(/steps: 3 \}/g, 'steps: 0 }');
        if (pinned === text) throw new Error('src/city/scene.js no longer offers the pace its detail steps as the tool expects');
        body = Buffer.from(pinned);
      }
      if (path === '/src/city/main.js') {
        const text = body.toString();
        if (!text.includes('  const fly = (to) => {')) throw new Error('src/city/main.js no longer has the line the hook goes before');
        body = Buffer.from(text.replace('  const fly = (to) => {', HOOK));
      }
      reply.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch (error) {
      reply.writeHead(error.code === 'ENOENT' ? 404 : 500).end(String(error.message));
    }
  });
  server.listen(0, '127.0.0.1', () => done(server));
  server.keepAliveTimeout = 100;
});

// Milliseconds any one wait on Chrome may take.
const LIMIT = 120000;
const within = (ms, what, run) => new Promise((done, fail) => {
  const timer = setTimeout(() => fail(new Error(`no ${what} in ${ms / 1000} s`)), ms);
  const settle = (then) => (value) => { clearTimeout(timer); then(value); };
  run(settle(done), settle(fail));
});

// A minimal client of the DevTools protocol over the WebSocket that Node ships with.
export const connect = (url, limit = LIMIT) => within(limit, `DevTools connection at ${url}`, (done, fail) => {
  const socket = new WebSocket(url);
  const waiting = new Map();
  let next = 0;
  let lost;
  const drop = (why) => {
    lost ??= new Error(`DevTools connection at ${url} ${why}`);
    fail(lost);
    waiting.forEach((pending) => pending.fail(lost));
    waiting.clear();
  };
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const pending = waiting.get(message.id);
    if (!pending) return;
    waiting.delete(message.id);
    if (message.error) pending.fail(new Error(message.error.message));
    else pending.done(message.result);
  });
  socket.addEventListener('error', ({ error }) => drop(`failed: ${error?.message || 'socket error'}`));
  socket.addEventListener('close', ({ code }) => drop(`closed with ${code}`));
  socket.addEventListener('open', () => done({
    send: (method, params = {}) => within(limit, `reply to ${method}`, (ok, no) => {
      if (lost) return no(lost);
      const id = ++next;
      waiting.set(id, { done: ok, fail: no });
      socket.send(JSON.stringify({ id, method, params }));
    }),
    close: () => socket.close(),
  }));
});

const launch = async () => {
  const profile = await mkdtemp(join(tmpdir(), 'measure-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${SIZE.width},${SIZE.height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  // A cut run (Ctrl+C, a kill or a time limit) takes Chrome and its profile along, or both would stay behind.
  const cut = (code) => {
    chrome.once('exit', () => {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      process.exit(code);
    });
    chrome.kill('SIGKILL');
  };
  Object.entries({ SIGINT: 130, SIGALRM: 142, SIGTERM: 143 }).forEach(([signal, code]) => process.once(signal, () => cut(code)));
  const address = await within(LIMIT, 'DevTools address from Chrome', (done, fail) => {
    let text = '';
    chrome.stderr.on('data', (chunk) => {
      text += chunk;
      const found = text.match(/DevTools listening on (ws:\/\/\S+)/);
      if (found) done(found[1]);
    });
    chrome.on('exit', (code) => fail(new Error(`Chrome quit with ${code}: ${text.slice(-400)}`)));
  });
  say('chrome at', address);
  const browser = await connect(address);
  return {
    browser,
    address,
    stop: async () => {
      const gone = new Promise((done) => chrome.once('exit', done));
      chrome.kill();
      const force = setTimeout(() => chrome.kill('SIGKILL'), 4000);
      await gone;
      clearTimeout(force);
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
};

const SLICE = 1 << 20;
// Node's WebSocket drops a compressed reply over 4 MiB, which the picture of a detailed view passes, so every value comes
// back as text in slices.
export const evaluate = async (page, expression) => {
  const run = async (code) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const size = await run(`(async () => { window.__long = JSON.stringify(await (${expression})); return window.__long?.length ?? 0; })()`);
  let text = '';
  for (let at = 0; at < size; at += SLICE) text += await run(`window.__long.slice(${at}, ${at + SLICE})`);
  await run('delete window.__long');
  return size ? JSON.parse(text) : undefined;
};

const say = (...words) => { if (process.env.VERBOSE) console.error(...words); };
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

const measureMode = async (browser, address, base, light, shots) => {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const page = await connect(address.replace(/browser\/.*$/, `page/${targetId}`));
  await page.send('Emulation.setDeviceMetricsOverride', { width: SIZE.width, height: SIZE.height, deviceScaleFactor: SIZE.density, mobile: false });
  if (shots) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: light ? `sessionStorage.setItem('earth-time-machine-light', '${light}')` : 'sessionStorage.clear()' });
  await page.send('Page.enable');
  const began = Date.now();
  say('navigate', light);
  await page.send('Page.navigate', { url: `${base}/city.html?time=today&lang=en` });
  const opened = await evaluate(page, `new Promise((done, fail) => {
    const t0 = performance.timeOrigin;
    const check = () => {
      const status = document.getElementById('status')?.textContent;
      if (window.__measure && status === '') return done(Math.round(performance.now()));
      if (/lost|failed|broken/i.test(status ?? '')) return fail(new Error(status));
      setTimeout(check, 50);
    };
    check();
  })`);
  say('opened', opened);
  const graphics = await evaluate(page, `(() => { const gl = document.createElement('canvas').getContext('webgl2'); const i = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER); })()`);
  const views = {};
  for (const [name, [lon, lat, rest]] of Object.entries(VIEWS)) {
    await evaluate(page, `__measure.go(${lon}, ${lat}, ${JSON.stringify(rest)})`);
    say('view', name);
    // The streets of a view are shaped when the camera gets there; give the page a frame to ask for them, then wait.
    await evaluate(page, `new Promise((done) => { const check = () => (__measure.due() ? setTimeout(check, 100) : done()); requestAnimationFrame(() => requestAnimationFrame(check)); })`);
    await wait(3000);
    const frames = await evaluate(page, `new Promise((done) => {
      const gaps = []; let last = performance.now(); const end = last + 3000;
      const tick = (now) => { gaps.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else done(gaps); };
      requestAnimationFrame(tick);
    })`);
    if (shots) {
      const url = await evaluate(page, '__measure.shot()');
      await writeFile(join(shots, `${light ? `light${light}` : 'normal'}-${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
    const profiled = await evaluate(page, '__measure.profile()');
    const steps = profiled.steps.map((step) => ({ ...step, cpu: +step.cpu.toFixed(2) }));
    views[name] = {
      frame: { median: +median(frames).toFixed(1), p95: +frames.toSorted((a, b) => a - b)[Math.floor(frames.length * 0.95)].toFixed(1) },
      size: `${profiled.width}x${profiled.height}`,
      ms: +profiled.ms.toFixed(2),
      cpu: +steps.reduce((s, x) => s + x.cpu, 0).toFixed(2),
      calls: steps.reduce((s, x) => s + x.calls, 0),
      triangles: steps.reduce((s, x) => s + x.triangles, 0),
      steps,
    };
  }
  page.close();
  await browser.send('Target.closeTarget', { targetId });
  return { opened, wall: Date.now() - began, graphics, views };
};

// The views and steps whose draws grew past what the baseline allows, as lines to print.
export const compare = (baseline, now) => Object.entries(now.modes).flatMap(([mode, { views }]) => Object.entries(views).flatMap(([view, v]) => {
  const was = baseline.modes?.[mode]?.views?.[view];
  if (!was) return [];
  const worse = (label, a, b, share, least) => (b > a * share && b - a >= least ? [`${mode} ${view} ${label}: ${a} → ${b}`] : []);
  const judge = (label, old, now) => [
    ...worse(`${label}calls`, old.calls, now.calls, ALLOWED.calls, 5),
    ...worse(`${label}triangles`, old.triangles, now.triangles, ALLOWED.triangles, 5000),
  ];
  return [
    ...judge('', was, v),
    ...v.steps.flatMap((step) => {
      const old = was.steps.find((s) => s.name === step.name);
      return old ? judge(`${step.name} `, old, step) : [];
    }),
  ];
}));

const table = (result) => Object.entries(result.modes).flatMap(([mode, { opened, views }]) => [
  `${mode}: opened in ${(opened / 1000).toFixed(1)} s`,
  ...Object.entries(views).flatMap(([name, v]) => [
    `  ${name.padEnd(10)} ${v.size.padEnd(10)} frame ${v.frame.median} ms (p95 ${v.frame.p95}), timed ${v.ms} ms of which CPU ${v.cpu} ms, ${v.calls} calls, ${(v.triangles / 1e6).toFixed(2)} M triangles`,
    ...v.steps.filter((s) => s.calls).map((s) => `      ${s.name.padEnd(18)} CPU ${String(s.cpu).padStart(5)} ms ${String(s.calls).padStart(6)} calls ${(s.triangles / 1e6).toFixed(2).padStart(6)} M`),
  ]),
]).join('\n');

const main = async () => {
  const args = process.argv.slice(2);
  const modes = (option('--modes') ?? '0,1,2').split(',').map(Number);
  const shots = option('--shots');
  if (shots) await mkdir(shots, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const { browser, address, stop } = await launch();
  try {
    const result = { date: new Date().toISOString().slice(0, 10), size: SIZE, modes: {} };
    for (const light of modes) {
      result.modes[light ? `light ${light}` : 'normal'] = await measureMode(browser, address, base, light, shots);
    }
    result.graphics = Object.values(result.modes)[0]?.graphics;
    console.log(`${result.graphics}\n${table(result)}`);
    if (args.includes('--save')) {
      await writeFile(BASELINE, `${JSON.stringify(result, null, 1)}\n`);
      console.log(`saved ${BASELINE}`);
      return;
    }
    const baseline = JSON.parse(await readFile(BASELINE, 'utf8').catch(() => '{}'));
    const worse = compare(baseline, result);
    if (worse.length) {
      console.log(`\nWorse than the baseline of ${baseline.date}:\n${worse.map((w) => `  ${w}`).join('\n')}`);
      process.exitCode = 1;
    } else if (baseline.date) console.log(`\nWithin the baseline of ${baseline.date}.`);
  } finally {
    browser.close();
    await stop();
    server.closeAllConnections();
    server.close();
  }
};

if (import.meta.url === `file://${process.argv[1]}`) await main();
