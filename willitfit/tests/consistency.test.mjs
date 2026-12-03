import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PRESETS, WEB_EXAMPLES } from '../fit.js';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url).pathname;
const WIF = join(ROOT, 'willitfit');
const fm = require(join(WIF, 'fit-matrix.js'));

const boot3d = readFileSync(join(WIF, 'boot3d.js'), 'utf8');
const wifIndex = readFileSync(join(WIF, 'index.html'), 'utf8');

// 1. Canonical object dimensions must match across fit.js, boot3d.js, fit-matrix.js, and HTML pages.
assert.deepEqual(PRESETS.sofa3, [220, 95, 85], 'fit.js sofa3 must be 220x95x85');
assert.match(boot3d, /id:\s*'sofa3'[^\n]*w:\s*220,\s*d:\s*95,\s*h:\s*85/, 'boot3d.js sofa3 must be 220x95x85');
assert.match(wifIndex, /id:\s*'sofa3'[^\n]*w:\s*220,\s*d:\s*95,\s*h:\s*85/, 'willitfit/index.html sofa3 must be 220x95x85');

assert.deepEqual(PRESETS.fridge, [60, 65, 185], 'fit.js fridge must be 60x65x185');
assert.match(boot3d, /id:\s*'fridge'[^\n]*w:\s*60,\s*d:\s*65,\s*h:\s*185/, 'boot3d.js fridge must be 60x65x185');
assert.match(wifIndex, /id:\s*'fridge'[^\n]*w:\s*60,\s*d:\s*65,\s*h:\s*185/, 'willitfit/index.html fridge must be 60x65x185');
const fridgeDoor = readFileSync(join(WIF, 'will-my-fridge-fit-through-the-door', 'index.html'), 'utf8');
assert.equal(fridgeDoor.includes('60 × 66 × 186'), false, 'fridge door page must not keep old 60x66x186');
assert.ok(fridgeDoor.includes('60 × 65 × 185'), 'fridge door page must use canonical 60x65x185');

assert.deepEqual(WEB_EXAMPLES.dryer, [60, 65, 85], 'fit.js dryer must be 60x65x85');
assert.match(boot3d, /id:\s*'dryer'[^\n]*w:\s*60,\s*d:\s*65,\s*h:\s*85/, 'boot3d.js dryer must be 60x65x85');
const washerInCar = readFileSync(join(WIF, 'washer-in-car', 'index.html'), 'utf8');
assert.equal(washerInCar.includes('60×64×85'), false, 'washer-in-car must not list old 60x64x85 dryer');
assert.ok(washerInCar.includes('60×65×85'), 'washer-in-car must list canonical 60x65x85 dryer');

// 2. Desk 160x80 thickness must be 6 cm everywhere (never 10 cm).
const deskInCar = readFileSync(join(WIF, 'desk-in-car', 'index.html'), 'utf8');
assert.equal(deskInCar.includes('data-default-h="10"'), false, 'desk-in-car mount must not use 10 cm thickness');
assert.ok(deskInCar.includes('data-default-h="6"'), 'desk-in-car mount must use 6 cm thickness');

// 3. Stroller page must not list a second conflicting Model Y boot height (56 cm vs 64.5 cm).
const strollerInCar = readFileSync(join(WIF, 'stroller-in-car', 'index.html'), 'utf8');
assert.equal(/id:\s*'modely'[^\n]*uh:\s*56\b/.test(strollerInCar), false, 'stroller-in-car must not contradict Model Y 64.5 cm height with 56 cm');
assert.match(strollerInCar, /id:\s*'modely'[^\n]*uh:\s*64\.5\b/, 'stroller-in-car Model Y uh must match 64.5 cm');

// 4. Every matrix-backed item-in-car page must have its #boot3d-mount default dimensions equal to variants[0].
for (const dir of readdirSync(WIF).filter(d => d.endsWith('-in-car')).sort()) {
  const html = readFileSync(join(WIF, dir, 'index.html'), 'utf8');
  const cfgMatch = html.match(/window\.WillItFitMatrixConfig\s*=\s*(\{[\s\S]*?\});/);
  if (!cfgMatch) continue;
  const cfg = JSON.parse(cfgMatch[1]);
  const v0 = cfg.variants[0];
  const mw = html.match(/id="boot3d-mount"[^>]*data-default-w="([^"]+)"/);
  const md = html.match(/id="boot3d-mount"[^>]*data-default-d="([^"]+)"/);
  const mh = html.match(/id="boot3d-mount"[^>]*data-default-h="([^"]+)"/);
  assert.ok(mw && md && mh, `${dir}: #boot3d-mount must declare explicit default dimensions`);
  assert.equal(Number(mw[1]), v0.w, `${dir}: mount width (${mw[1]}) must match matrix variants[0] (${v0.w})`);
  assert.equal(Number(md[1]), v0.d, `${dir}: mount depth (${md[1]}) must match matrix variants[0] (${v0.d})`);
  assert.equal(Number(mh[1]), v0.h, `${dir}: mount height (${mh[1]}) must match matrix variants[0] (${v0.h})`);
  assert.notEqual(cfg.defaultMode, 'upright', `${dir}: defaultMode upright conflicts with boot3d flat-capable simulator`);
}

// 5. Model Y page must not contradict KALLAX margin or TV 65" pinch wording.
const modelYPage = readFileSync(join(WIF, 'will-it-fit-in-tesla-model-y', 'index.html'), 'utf8');
assert.equal(modelYPage.includes('(96 cm tall)'), false, 'Model Y notice must state 96 cm wide when laid flat');
assert.ok(modelYPage.includes('36.5 cm'), 'Model Y FAQ must state the +36.5 cm tightest margin matching the table');

// 6. All inline CARS arrays across *-in-car pages must match fit-matrix.js CARS dimensions exactly.
const refCars = new Map(fm.CARS.map(c => [c.id, c]));
for (const dir of readdirSync(WIF).filter(d => d.endsWith('-in-car')).sort()) {
  const html = readFileSync(join(WIF, dir, 'index.html'), 'utf8');
  for (const m of html.matchAll(/\{\s*id:\s*'([^']+)'[^}]*l:\s*([\d.]+),\s*w:\s*([\d.]+),\s*h:\s*([\d.]+),\s*ow:\s*([\d.]+),\s*oh:\s*([\d.]+)/g)) {
    const [, id, l, w, h, ow, oh] = m;
    const ref = refCars.get(id);
    assert.ok(ref, `${dir}: unknown inline car ${id}`);
    assert.equal(Number(l), ref.lDown, `${dir} ${id}: l mismatch`);
    assert.equal(Number(w), ref.w, `${dir} ${id}: w mismatch`);
    assert.equal(Number(h), ref.h, `${dir} ${id}: h mismatch`);
    assert.equal(Number(ow), ref.ow, `${dir} ${id}: ow mismatch`);
    assert.equal(Number(oh), ref.oh, `${dir} ${id}: oh mismatch`);
  }
}

console.log('PASS Will It Fit cross-page object, car, and top/bottom simulator-matrix consistency checks.');
