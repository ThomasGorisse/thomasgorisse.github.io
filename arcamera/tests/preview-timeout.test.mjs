import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const eco = readFileSync(new URL('../../assets/eco/eco.js', import.meta.url), 'utf8');
const loader = readFileSync(new URL('../viewer/loader.js', import.meta.url), 'utf8');

function element() {
  const classes = new Set();
  return Object.assign(new EventTarget(), {
    dataset: {}, hidden: false, children: [],
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    appendChild(child) { this.children.push(child); },
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
  });
}

function preview(kind) {
  const frame = Object.assign(element(), { contentWindow: {}, before(button) { this.button = button; } });
  frame.dataset.ecoSrc = '/arcamera/viewer/?autorotate=true';
  const label = element();
  const button = Object.assign(element(), { querySelector: () => label });
  const ids = { 'load-model': button, status: element(), poster: element(), viewer: element() };
  const link = element();
  link.dataset.modelLink = 'dragon';
  const location = new URL('https://example.test/arcamera/viewer/?model=dragon');
  location.replace = url => { location.href = url; };
  const document = Object.assign(new EventTarget(), {
    documentElement: element(), readyState: 'complete', visibilityState: 'hidden',
    createElement: element, getElementById: id => ids[id], head: element(),
    querySelector: () => null,
    querySelectorAll(selector) {
      if (kind === 'host' && selector === 'iframe[data-eco-src]') return [frame];
      if (selector === '[data-model-link]') return [link];
      return [];
    },
  });
  const matchMedia = () => Object.assign(new EventTarget(), { matches: false });
  const window = Object.assign(new EventTarget(), { matchMedia });
  const context = vm.createContext({ window, document, navigator: {}, location, matchMedia,
    setTimeout, clearTimeout, Event, CustomEvent, URL, URLSearchParams });
  vm.runInContext(eco, context);
  if (kind === 'host') {
    assert.equal(frame.hidden, true);
    assert.equal(frame.button.hidden, false);
    frame.button.dispatchEvent(new Event('click'));
  }
  if (kind === 'viewer') vm.runInContext(loader, context);

  return {
    visibility(state) {
      document.visibilityState = state;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    ready() {
      if (kind === 'viewer') window.dispatchEvent(new Event('sv-viewer-ready'));
      else window.dispatchEvent(Object.assign(new Event('message'), {
        source: frame.contentWindow, origin: location.origin, data: { type: 'sv-webgl-ready' },
      }));
    },
    failed() {
      return kind === 'host' ? frame.hidden : ids.viewer.hidden;
    },
    retry() {
      const retryButton = kind === 'host' ? frame.button : button;
      assert.equal(retryButton.hidden, false);
      assert.equal((kind === 'host' ? retryButton.children[1] : label).textContent, 'Retry 3D preview');
      retryButton.dispatchEvent(new Event('click'));
      if (kind === 'host') assert.equal(frame.hidden, false);
      else assert.equal(location.searchParams.get('interactive'), '1');
    },
  };
}

for (const kind of ['host', 'viewer']) {
  test(kind + ' waits for eight visible seconds and offers a retry on timeout', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const page = preview(kind);
    t.mock.timers.tick(10000);
    assert.equal(page.failed(), false);
    page.visibility('visible');
    t.mock.timers.tick(7000);
    page.visibility('hidden');
    t.mock.timers.tick(10000);
    assert.equal(page.failed(), false);
    page.visibility('visible');
    t.mock.timers.tick(7999);
    assert.equal(page.failed(), false);
    t.mock.timers.tick(1);
    assert.equal(page.failed(), true);
    page.retry();
  });

  test(kind + ' keeps the timer disarmed after the preview is ready', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const page = preview(kind);
    page.visibility('visible');
    page.ready();
    page.visibility('hidden');
    page.visibility('visible');
    t.mock.timers.tick(10000);
    assert.equal(page.failed(), false);
  });
}
