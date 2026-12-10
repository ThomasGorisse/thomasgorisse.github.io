// The page counter (analytics.js) in a real Chrome, with Google's live gtag.js. A gtag release that
// starts storing anything on the device, or stops sending once it cannot, fails this test and the
// coherence check with it. Hits are caught in the page and never reach Google. CI (ubuntu-latest)
// has Google Chrome; a machine without Chrome skips, except in CI where that is a failure.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

const counter = readFileSync(new URL('./analytics.js', import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('the page counter sends page views and stores nothing, in a real browser with live gtag.js', {timeout: 120000}, async t => {
  const chromePath = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
    '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
  if (!chromePath) {
    if (process.env.CI) assert.fail('no Chrome found to check that the page counter stores nothing');
    t.skip('no Chrome on this machine');
    return;
  }
  const page = '<!doctype html><html><head><title>Counter check</title><script src="/assets/eco/analytics.js"></script></head><body><p>check</p></body></html>';
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/assets/eco/analytics.js')) { res.writeHead(200, {'content-type': 'text/javascript'}); res.end(counter); return; }
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(page);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const profile = mkdtempSync(join(tmpdir(), 'counter-check-'));
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], {stdio: 'ignore'});
  try {
    let port;
    for (let i = 0; i < 150 && !port; i++) { await sleep(200); try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
    assert.ok(port, 'Chrome did not start');
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {method: 'PUT'})).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; pending.set(n, d => d.error ? j(new Error(method + ': ' + d.error.message)) : r(d.result)); ws.send(JSON.stringify({id: n, method, params})); });
    const evaluate = async expression => (await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})).result.value;
    await send('Page.enable'); await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {source: `window.__hits = []; (() => {
      const isHit = u => /google-analytics\\.com|analytics\\.google\\.com/.test(String(u));
      const f = window.fetch.bind(window); window.fetch = (u, o) => isHit(u) ? (window.__hits.push(String(u)), Promise.resolve(new Response('', {status: 204}))) : f(u, o);
      const b = navigator.sendBeacon && navigator.sendBeacon.bind(navigator); if (b) navigator.sendBeacon = (u, d) => isHit(u) ? (window.__hits.push(String(u)), true) : b(u, d);
    })();`});
    const ids = [];
    for (const path of ['/willitfit/', '/arcamera/viewer/?url=https%3A%2F%2Fexample.com%2Fmodel.glb']) {
      await send('Page.navigate', {url: `http://localhost:${server.address().port}${path}`});
      let hits = [];
      for (let i = 0; i < 100 && !hits.length; i++) { await sleep(200); hits = (await evaluate('window.__hits || []')) || []; }
      assert.ok(hits.length, `no GA4 hit from ${path}: gtag.js stopped sending (or did not load)`);
      const hit = new URL(hits[0]).searchParams;
      assert.equal(hit.get('en'), 'page_view');
      assert.equal(hit.get('gcs'), 'G101', 'analytics storage granted, advertising denied');
      assert.match(hit.get('cid'), /^\d+\.\d+$/);
      assert.equal(hit.get('dl'), `http://localhost:${server.address().port}${path.split('?')[0]}`, 'no query string is reported');
      ids.push(hit.get('cid'));
      const {cookies} = await send('Network.getAllCookies');
      assert.deepEqual(cookies.map(c => c.name), [], 'no cookie is stored');
      assert.deepEqual(await evaluate('[Object.keys(localStorage), Object.keys(sessionStorage)]'), [[], []], 'nothing in localStorage or sessionStorage');
    }
    assert.notEqual(ids[0], ids[1], 'each page view has its own id');
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
    server.close();
    await sleep(300);
    rmSync(profile, {recursive: true, force: true});
  }
});
