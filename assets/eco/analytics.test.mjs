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
  const page = body => `<!doctype html><html><head><title>Counter check</title><script src="/assets/eco/analytics.js"></script></head><body>${body}</body></html>`;
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/assets/eco/analytics.js')) { res.writeHead(200, {'content-type': 'text/javascript'}); res.end(counter); return; }
    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    res.end(page(req.url.startsWith('/framed/') ? '<iframe src="/arcamera/viewer/?url=inner"></iframe>' : '<p>check</p>'));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const profile = mkdtempSync(join(tmpdir(), 'counter-check-'));
  let ws;
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], {stdio: 'ignore'});
  // On a timeout, stop Chrome and the server so the test process can exit.
  t.signal.addEventListener('abort', () => { chrome.kill('SIGKILL'); server.closeAllConnections(); server.close(); if (ws) ws.close(); });
  try {
    let port;
    for (let i = 0; i < 150 && !port; i++) { await sleep(200); try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
    assert.ok(port, 'Chrome did not start');
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {method: 'PUT'})).json();
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
    ws.onclose = () => { for (const settle of pending.values()) settle({error: {message: 'Chrome closed the connection'}}); pending.clear(); };
    const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; pending.set(n, d => d.error ? j(new Error(method + ': ' + d.error.message)) : r(d.result)); ws.send(JSON.stringify({id: n, method, params})); });
    const evaluate = async expression => (await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})).result.value;
    await send('Page.enable'); await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {source: `window.__hits = []; (() => {
      const isHit = u => /google-analytics\\.com|analytics\\.google\\.com/.test(String(u));
      const record = (u, body) => (window.top.__hits || window.__hits).push({url: String(u), body: typeof body === 'string' ? body : ''});
      const f = window.fetch.bind(window); window.fetch = (u, o) => isHit(u) ? (record(u, o && o.body), Promise.resolve(new Response('', {status: 204}))) : f(u, o);
      const b = navigator.sendBeacon && navigator.sendBeacon.bind(navigator); if (b) navigator.sendBeacon = (u, d) => isHit(u) ? (record(u, d), true) : b(u, d);
    })();`});
    const origin = `http://localhost:${server.address().port}`;
    // Every event sent so far, each reading its own parameters first, then its request's
    // (GA4 batches events in the request body).
    const sentEvents = async () => ((await evaluate('window.__hits || []')) || []).flatMap(hit => {
      const shared = new URL(hit.url).searchParams;
      const lines = hit.body ? hit.body.split('\n').filter(Boolean) : [''];
      return lines.map(line => { const own = new URLSearchParams(line); return {get: k => own.has(k) ? own.get(k) : shared.get(k)}; });
    });
    const pageView = async (path, label) => {
      let event;
      for (let i = 0; i < 100 && !event; i++) {
        await sleep(200);
        event = (await sentEvents()).find(e => e.get('en') === 'page_view' && e.get('dl') === origin + path);
      }
      assert.ok(event, `no GA4 page_view for ${label}: gtag.js stopped sending (or did not load)`);
      return event;
    };
    const checkPage = async () => {
      const {cookies} = await send('Network.getAllCookies');
      assert.deepEqual(cookies.map(c => c.name), [], 'no cookie is stored');
      assert.deepEqual(await evaluate('[Object.keys(localStorage), Object.keys(sessionStorage)]'), [[], []], 'nothing in localStorage or sessionStorage');
      for (const e of await sentEvents()) for (const k of ['dl', 'dr']) {
        assert.doesNotMatch(e.get(k) || '', /[?#]/, `${k} of a ${e.get('en')} keeps a query string or fragment`);
      }
    };
    const ids = [];
    // A Will It Fit page, a viewer link with a model address, then a link from it: no query
    // string is sent, as the page's address or as the next page's referrer.
    for (const [path, expected, referrer] of [['/willitfit/', '/willitfit/'], ['/arcamera/viewer/?url=https%3A%2F%2Fexample.com%2Fmodel.glb', '/arcamera/viewer/'], ['/willitfit/sofa/', '/willitfit/sofa/', '/arcamera/viewer/']]) {
      if (referrer) await evaluate(`location.href = ${JSON.stringify(path)}`);
      else await send('Page.navigate', {url: origin + path});
      const hit = await pageView(expected, path);
      assert.equal(hit.get('gcs'), 'G101', 'analytics storage granted, advertising denied');
      assert.match(hit.get('cid'), /^\d+\.\d+$/);
      if (referrer) assert.equal(hit.get('dr'), origin + referrer);
      ids.push(hit.get('cid'));
      await checkPage();
    }
    assert.equal(new Set(ids).size, ids.length, 'each page view has its own id');
    // A page shown in an iframe (the viewer under "View in 3D") is not counted: only the page around it.
    await send('Page.navigate', {url: origin + '/framed/'});
    await pageView('/framed/', 'a page with an iframe');
    await sleep(3000);
    assert.equal((await sentEvents()).filter(e => e.get('en') === 'page_view' && (e.get('dl') || '').startsWith(origin + '/arcamera/viewer/')).length, 0, 'the framed page sends nothing');
    await checkPage();
  } finally {
    if (ws) ws.close();
    chrome.kill('SIGKILL');
    server.closeAllConnections();
    server.close();
    await sleep(300);
    try { rmSync(profile, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch {}
  }
});
