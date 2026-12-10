import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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

// The fridge is the app's preset (Presets.kt): 60 × 66 × 186 cm.
assert.deepEqual(PRESETS.fridge, [60, 66, 186], 'fit.js fridge must be 60x66x186');
assert.match(boot3d, /id:\s*'fridge'[^\n]*w:\s*60,\s*d:\s*66,\s*h:\s*186/, 'boot3d.js fridge must be 60x66x186');
assert.match(wifIndex, /id:\s*'fridge'[^\n]*w:\s*60,\s*d:\s*66,\s*h:\s*186/, 'willitfit/index.html fridge must be 60x66x186');
const fridgeDoor = readFileSync(join(WIF, 'will-my-fridge-fit-through-the-door', 'index.html'), 'utf8');
assert.equal(fridgeDoor.includes('60 × 65 × 185'), false, 'fridge door page must not keep the old 60x65x185');
assert.ok(fridgeDoor.includes('60 × 66 × 186'), 'fridge door page must use the app preset 60x66x186');

assert.deepEqual(WEB_EXAMPLES.dryer, [60, 65, 85], 'fit.js dryer must be 60x65x85');
assert.match(boot3d, /id:\s*'dryer'[^\n]*w:\s*60,\s*d:\s*65,\s*h:\s*85/, 'boot3d.js dryer must be 60x65x85');
const washerInCar = readFileSync(join(WIF, 'washer-in-car', 'index.html'), 'utf8');
assert.equal(washerInCar.includes('60×64×85'), false, 'washer-in-car must not list old 60x64x85 dryer');
assert.ok(washerInCar.includes('60×65×85'), 'washer-in-car must list canonical 60x65x85 dryer');

// 2. Desk 160x80 thickness must be 6 cm everywhere (never 10 cm).
const deskInCar = readFileSync(join(WIF, 'desk-in-car', 'index.html'), 'utf8');
assert.equal(deskInCar.includes('data-default-h="10"'), false, 'desk-in-car mount must not use 10 cm thickness');
assert.ok(deskInCar.includes('data-default-h="6"'), 'desk-in-car mount must use 6 cm thickness');

// 3. Direct parity against Will It Fit app ground truth (sources.json when available, plus embedded ground truth).
const APP_GROUND_TRUTH = {
  p3008:  { ow: 105,   oh: 82.8,  lUp: 92.5,  w: 105,   lDown: 168   },
  clio:   { ow: 101.2, oh: 74,    lUp: 64.5,  w: 97.4,  lDown: 129.5 },
  tiguan: { ow: 115,   oh: 82.8,  lUp: 90.5,  w: 100.5, lDown: 169   },
  crv:    { ow: 111.3, oh: 83,    lUp: 88,    w: 100.5, lDown: 186   },
  golf:   { ow: 103.5, oh: 77.5,  lUp: 75.5,  w: 101,   lDown: 145   },
  modely: { ow: 100.5, oh: 69,    lUp: 111,   w: 95,    lDown: 193.5 },
  duster: { ow: 98.2,  oh: 84.5,  lUp: 93,    w: 99.5,  lDown: 162   },
  rav4:   { ow: 104,   oh: 86.5,  lUp: 101,   w: 100,   lDown: 180.5 },
  model3: { ow: 99.5,  oh: 51.5,  lUp: 106.5, w: 94.5,  lDown: 186.5 },
  kangoo: { ow: 119.6, oh: 111.1, lUp: 102,   w: 119.4, lDown: 176   }
};

const SOURCES_PATH = '/Users/thomasgorisse/Projects/will-it-fit/tools/car-boot/sources.json';
if (existsSync(SOURCES_PATH)) {
  const src = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'));
  const list = Array.isArray(src) ? src : (src.vehicles || []);
  const byModel = new Map(list.map(v => [v.name || v.model, v.cm]));
  const mapModel = {
    p3008: 'Peugeot 3008 · 1.5 (2021)',
    clio: 'Renault Clio · TCe (2020)',
    tiguan: 'VW Tiguan · 2.0 TDI (2021)',
    crv: 'Honda CR-V · e:HEV Advance (2024)',
    golf: 'VW Golf · 1.5 eTSI (2020)',
    modely: 'Tesla Model Y · Maximum Range AWD (2021)',
    duster: 'Dacia Duster · Hybrid 140 (2024)',
    rav4: 'Toyota RAV4 (2019)',
    model3: 'Tesla Model 3 (2024)',
    kangoo: 'Renault Kangoo · E-Tech EV45 (2023)'
  };
  for (const [id, modelName] of Object.entries(mapModel)) {
    const cm = byModel.get(modelName);
    assert.ok(cm, `sources.json missing ${modelName}`);
    const exp = APP_GROUND_TRUTH[id];
    assert.equal(cm[0], exp.ow, `${id} ow vs sources.json`);
    assert.equal(cm[1], exp.oh, `${id} oh vs sources.json`);
    assert.equal(cm[2], exp.lUp, `${id} lUp vs sources.json`);
    assert.equal(cm[3], exp.w, `${id} w vs sources.json`);
    assert.equal(cm[5], exp.lDown, `${id} lDown vs sources.json`);
  }
}

for (const [id, exp] of Object.entries(APP_GROUND_TRUTH)) {
  const detail = fm.CAR_DETAILS[id];
  if (detail) {
    assert.equal(detail.ow, exp.ow, `CAR_DETAILS.${id}.ow`);
    assert.equal(detail.oh, exp.oh, `CAR_DETAILS.${id}.oh`);
    assert.equal(detail.lUp, exp.lUp, `CAR_DETAILS.${id}.lUp`);
    assert.equal(detail.w, exp.w, `CAR_DETAILS.${id}.w`);
    assert.equal(detail.lDown, exp.lDown, `CAR_DETAILS.${id}.lDown`);
  }
  const row = fm.CARS.find(c => c.id === id);
  if (row) {
    assert.equal(row.ow, exp.ow, `CARS.${id}.ow`);
    assert.equal(row.oh, exp.oh, `CARS.${id}.oh`);
    assert.equal(row.lUp, exp.lUp, `CARS.${id}.lUp`);
    assert.equal(row.w, exp.w, `CARS.${id}.w`);
    assert.equal(row.lDown, exp.lDown, `CARS.${id}.lDown`);
  }
}

// 4. Every *-in-car page must use the unified guide.css + fit-matrix.js template and match #boot3d-mount defaults.
const itemDirs = readdirSync(WIF).filter(d => d.endsWith('-in-car')).sort();
assert.equal(itemDirs.length, 13, 'Expected 13 *-in-car guide pages');
for (const dir of itemDirs) {
  const html = readFileSync(join(WIF, dir, 'index.html'), 'utf8');
  assert.ok(html.includes('/willitfit/guide.css'), `${dir}: must use unified guide.css template`);
  assert.ok(html.includes('/willitfit/fit-matrix.js'), `${dir}: must use unified fit-matrix.js engine`);
  const cfgMatch = html.match(/window\.WillItFitMatrixConfig\s*=\s*(\{[\s\S]*?\});/);
  assert.ok(cfgMatch, `${dir}: missing WillItFitMatrixConfig`);
  const cfg = JSON.parse(cfgMatch[1]);
  const v0 = cfg.variants[0];
  const mode = cfg.defaultMode || 'flat';
  const active = v0[mode] || v0;
  const mw = html.match(/id="boot3d-mount"[^>]*data-default-w="([^"]+)"/);
  const md = html.match(/id="boot3d-mount"[^>]*data-default-d="([^"]+)"/);
  const mh = html.match(/id="boot3d-mount"[^>]*data-default-h="([^"]+)"/);
  assert.ok(mw && md && mh, `${dir}: #boot3d-mount must declare explicit default dimensions`);
  assert.equal(Number(mw[1]), active.w, `${dir}: mount width (${mw[1]}) must match variants[0] (${active.w})`);
  assert.equal(Number(md[1]), active.d, `${dir}: mount depth (${md[1]}) must match variants[0] (${active.d})`);
  assert.equal(Number(mh[1]), active.h, `${dir}: mount height (${mh[1]}) must match variants[0] (${active.h})`);
  assert.notEqual(cfg.defaultMode, 'upright', `${dir}: defaultMode upright conflicts with boot3d flat-capable simulator`);
}

// 5. Vehicle pages must carry a single reference trim (no secondary-trim numbers).
const forbiddenByCar = {
  'will-it-fit-in-tesla-model-y': ['88 × 64.5', '64.5 cm', 'ADAC'],
  'will-it-fit-in-toyota-rav4': ['77.6 cm', '2021 PHEV'],
  'will-it-fit-in-vw-golf': ['186.5 cm', '147.5 cm'],
  'will-it-fit-in-peugeot-3008': ['73.9 cm', '102.1 cm', '167 cm'],
  'will-it-fit-in-renault-clio': ['133 cm', '99.5 cm', '74.3 cm'],
  'will-it-fit-in-vw-tiguan': ['172 cm', '109.3 cm', '74 cm'],
  'will-it-fit-in-honda-crv': ['82.3 cm']
};
for (const [dir, banned] of Object.entries(forbiddenByCar)) {
  const html = readFileSync(join(WIF, dir, 'index.html'), 'utf8');
  for (const token of banned) {
    assert.equal(html.includes(token), false, `${dir}: must not contain secondary/outdated trim figure "${token}"`);
  }
}

// 6. Model Y page must show +37 cm KALLAX margin and washer green ok (+5 cm), with the app's 65 cm usable height.
const modelYPage = readFileSync(join(WIF, 'will-it-fit-in-tesla-model-y', 'index.html'), 'utf8');
assert.ok(modelYPage.includes('+37 cm'), 'Model Y page must show +37 cm KALLAX margin');
assert.ok(modelYPage.includes('Likely fits · On its side (+5 cm)'), 'Model Y page must show green +5 cm washer verdict');

// 7. No contradictory/mismatched app screenshot (7-verdict.jpg or 8-hall.jpg) rendered on door/hall/stairs/elevator pages.
for (const dir of readdirSync(WIF).filter(d => d.startsWith('will-')).sort()) {
  const fp = join(WIF, dir, 'index.html');
  if (!existsSync(fp)) continue;
  const html = readFileSync(fp, 'utf8');
  assert.equal(/<img[^>]+(7-verdict|8-hall)\.jpg/.test(html), false, `${dir}: must not embed contradictory 7-verdict/8-hall screenshot`);
}

// 8. Privacy page must be English-only without duplicate French section.
const wifPrivacy = readFileSync(join(WIF, 'privacy', 'index.html'), 'utf8');
assert.equal(wifPrivacy.includes('id="ios-fr"'), false, 'willitfit/privacy must not contain French duplicate section');

// 9. Desk figurine sample must match between /arcamera/ and /arcamera/stl-filament-calculator/.
const arcIndex = readFileSync(join(ROOT, 'arcamera', 'index.html'), 'utf8');
const arcStl = readFileSync(join(ROOT, 'arcamera', 'stl-filament-calculator', 'index.html'), 'utf8');
assert.ok(arcIndex.includes("makeBoxSample('Desk figurine (sample)', 120, 150, 95"), 'arcamera/index.html Desk figurine must be 120x150x95');
assert.ok(arcIndex.includes('s.rawVol = 185000'), 'arcamera/index.html Desk figurine volume must be 185 cm3');
assert.ok(arcStl.includes('dx: 120, dy: 95, dz: 150, volCm3: 185'), 'stl-filament-calculator Desk figurine must be 120x95x150 (W x D x H), 185 cm3');
assert.ok(arcStl.includes('Bounding box (W × D × H, mm)</small><b id="bbox">120 × 95 × 150</b>'), 'stl-filament-calculator Bounding box KPI must label W x D x H and match 120 x 95 x 150');

// 10. Rolled 160x200 mattress preset in boot3d.js must match mattress-in-car (112x46x46).
assert.match(boot3d, /id:\s*'mattress'[^\n]*dimsLabel:\s*'112×46×46 cm'[^\n]*w:\s*112,\s*d:\s*46,\s*h:\s*46/, 'boot3d.js mattress preset must be 112x46x46');

// 11. SVG diagram on /willitfit/ must use design tokens (no literal #b3261e/#137333/#d97706).
assert.equal(/#b3261e|#137333|#d97706/i.test(wifIndex), false, 'willitfit/index.html SVG diagram must use CSS tokens, not literal hex');
assert.ok(wifIndex.includes("var(--danger)"), 'willitfit/index.html SVG diagram must use var(--danger)');

// 12. Item-in-car FAQ copy must match the comparison table specs and verdicts.
assert.equal(deskInCar.includes('Tiguan (172 cm)'), false, 'desk-in-car FAQ must not keep stale Tiguan 172 cm');
assert.equal(deskInCar.includes('3008 (167 cm)'), false, 'desk-in-car FAQ must not keep stale 3008 167 cm');
// The engine fits the KARLBY box there only on its 65 cm edge, angled (review of hub#56).
assert.ok(deskInCar.includes('3008 (168 cm), so there it only goes in standing on its 65 cm edge, angled'), 'desk-in-car FAQ must match the angled 3008 verdict');
assert.ok(deskInCar.includes('Tiguan (169 cm, 100.5 cm between the wheel arches)'), 'desk-in-car FAQ must match the Tiguan miss');

const sofaInCar = readFileSync(join(WIF, 'sofa-in-car', 'index.html'), 'utf8');
for (const bad of ['64.5 cm', '74–83 cm', 'RAV4 2024 Hybrid', '167–193.5 cm']) {
  assert.equal(sofaInCar.includes(bad), false, `sofa-in-car FAQ must not contain stale "${bad}"`);
}
assert.ok(sofaInCar.includes('168–193.5 cm'), 'sofa-in-car FAQ must list 168–193.5 cm SUV range');

const strollerInCar = readFileSync(join(WIF, 'stroller-in-car', 'index.html'), 'utf8');
assert.equal(strollerInCar.includes('+10.5 cm margin turned sideways'), false, 'stroller-in-car FAQ must not contradict Golf +12.5 cm verdict');
assert.equal(strollerInCar.includes('+25 cm upright turned sideways'), false, 'stroller-in-car FAQ must not keep the old turned-sideways wording');
assert.ok(strollerInCar.includes('+21 cm upright, lengthwise'), 'stroller-in-car FAQ must match Model Y upright, lengthwise (+21 cm) verdict');
assert.ok(strollerInCar.includes('+10.5 cm upright, across'), 'stroller-in-car FAQ must match Golf +10.5 cm verdict');
assert.ok(strollerInCar.includes('0.5 cm too long upright'), 'stroller-in-car FAQ must match the Clio miss');

const tvInCar = readFileSync(join(WIF, 'tv-in-car', 'index.html'), 'utf8');
assert.ok(tvInCar.includes('176 cm folded floor length of a passenger 2023 Renault Kangoo (8 cm too short'), 'tv-in-car FAQ must note Kangoo 176 cm floor is 8 cm too short for 184 cm 75" TV box');

// 13. checker.js must derive orientation side names from the form labels (e.g. width/length/thickness).
const checkerJs = readFileSync(join(WIF, 'checker.js'), 'utf8');
assert.ok(checkerJs.includes('fieldSideName'), 'checker.js must derive sideNames from form field labels');

// 14. eco.css must keep .stage-iframe transparent so /arcamera/'s underlying .stage-poster is never occluded.
const ecoCss = readFileSync(join(ROOT, 'assets', 'eco', 'eco.css'), 'utf8');
assert.match(ecoCss, /\[data-brand\]\s+\.stage-iframe\s*\{\s*background:\s*transparent;\s*\}/, 'eco.css must keep [data-brand] .stage-iframe transparent');
assert.equal(/\[data-brand\]\s+\.stage-iframe,\s*\n\[data-brand\]\s+\.ar-video-box\s*\{\s*background:\s*var\(--surface-raised\)/.test(ecoCss), false, 'eco.css must not paint opaque var(--surface-raised) on .stage-iframe');

console.log('PASS Will It Fit & ARMV cross-page, sources.json parity, unified template, and screenshot consistency checks.');
