import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url).pathname;
const WIF = join(ROOT, 'willitfit');
const fm = require(join(WIF, 'fit-matrix.js'));
const boot3dSrc = readFileSync(join(WIF, 'boot3d.js'), 'utf8');

const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()));

const hubHtml = readFileSync(join(WIF, 'index.html'), 'utf8');
const hubLinks = new Set([...hubHtml.matchAll(/href="(\/willitfit\/[^"#?]+)"/g)].map(m => m[1]));
const APPLE_BANNER = '<meta name="apple-itunes-app" content="app-id=6843017159">';
assert.ok(hubHtml.includes(APPLE_BANNER), 'willitfit/index.html: missing iOS Smart App Banner');

const dirs = readdirSync(WIF, { withFileTypes: true })
  .filter(d => d.isDirectory() && existsSync(join(WIF, d.name, 'index.html')))
  .map(d => d.name);

const NOINDEX_DIRS = new Set(['check', 'sofa-through-door']);
let indexedCount = 0;

for (const dir of dirs) {
  const filePath = join(WIF, dir, 'index.html');
  const html = readFileSync(filePath, 'utf8');
  const expectedPath = `/willitfit/${dir}/`;
  const expectedCanonical = `https://thomasgorisse.github.io${expectedPath}`;

  assert.equal(html.includes('&amp;amp;'), false, `${dir}: double-escaped &amp;amp; found`);

  if (NOINDEX_DIRS.has(dir)) {
    assert.ok(/name="robots"\s+content="noindex/i.test(html), `${dir}: should be noindex`);
    assert.equal(sitemapUrls.has(expectedCanonical), false, `${dir}: noindex page must not be in sitemap`);
    continue;
  }

  if (dir !== 'privacy') indexedCount++;

  // Canonical & meta checks
  assert.match(html, /<title>[^<]{10,}<\/title>/, `${dir}: missing title`);
  assert.match(html, /<meta\s+name="description"\s+content="[^"]{30,}"/, `${dir}: missing meta description`);
  assert.ok(html.includes(`href="${expectedCanonical}"`), `${dir}: canonical must match ${expectedCanonical}`);
  assert.ok(sitemapUrls.has(expectedCanonical), `${dir}: missing from sitemap.xml`);

  if (dir !== 'privacy') {
    assert.ok(hubLinks.has(expectedPath), `${dir}: orphan page not linked from /willitfit/index.html`);
    assert.ok(html.includes(APPLE_BANNER), `${dir}: missing iOS Smart App Banner`);
    assert.ok(html.includes('data-brand="willitfit"'), `${dir}: missing 2026 brand attribute`);
    assert.ok(html.includes('/assets/eco/eco.css'), `${dir}: missing eco.css`);
    assert.ok(html.includes('/assets/eco/eco.js'), `${dir}: missing eco.js`);
    assert.ok(html.includes('eco-masthead'), `${dir}: missing eco-masthead`);
    if (html.includes('/willitfit/boot3d.css')) {
      assert.ok(
        html.indexOf('/willitfit/boot3d.css') < html.indexOf('/assets/eco/eco.css'),
        `${dir}: boot3d.css must precede eco.css for glass HUD contrast`
      );
    }
    assert.ok(
      /https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.gorisse\.thomas\.willitfit&(amp;)?referrer=utm_source/.test(html),
      `${dir}: missing UTM-tagged Play Store link`
    );

    // JSON-LD validation + zero raw HTML entities inside JSON strings
    const jsonLds = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(jsonLds.length >= 2, `${dir}: expected at least 2 JSON-LD blocks (found ${jsonLds.length})`);
    for (const [, raw] of jsonLds) {
      assert.equal(/&(amp|lt|gt|quot);/.test(raw), false, `${dir}: HTML entity inside JSON-LD`);
      const parsed = JSON.parse(raw);
      assert.equal(parsed['@context'], 'https://schema.org', `${dir}: invalid JSON-LD @context`);
      assert.ok(parsed['@type'], `${dir}: missing JSON-LD @type`);
    }

    // Verify static pre-rendered car-fit tables match fit-matrix.js exactly
    const carMatch = html.match(/data-matrix="car-fit"\s+data-car-id="([^"]+)"/);
    if (carMatch) {
      const car = fm.CAR_DETAILS[carMatch[1]];
      assert.ok(car, `${dir}: unknown carId ${carMatch[1]}`);
      assert.ok(html.includes('class="spec-source"'), `${dir}: missing .spec-source attribution`);
      const tbody = html.match(/<tbody data-matrix-rows>([\s\S]*?)<\/tbody>/)?.[1] || '';
      for (const item of fm.CAR_CHECK_ITEMS) {
        const expectedPill = fm.pillHtml(fm.checkBoxInCar(item, car, true, true), 'cm');
        assert.ok(tbody.includes(expectedPill), `${dir}: static HTML pill mismatch for ${item.id} (expected ${expectedPill})`);
      }
    }

    // Verify static pre-rendered item-in-car tables match fit-matrix.js exactly
    if (html.includes('data-matrix="item-in-car"')) {
      const cfgMatch = html.match(/window\.WillItFitMatrixConfig\s*=\s*(\{[\s\S]*?\});/);
      assert.ok(cfgMatch, `${dir}: missing WillItFitMatrixConfig`);
      const cfg = JSON.parse(cfgMatch[1]);
      assert.equal('allowFrontSeatSlide' in cfg, false, `${dir}: unproven allowFrontSeatSlide must be removed`);
      const first = cfg.variants[0];
      const mode = cfg.defaultMode || 'flat';
      const activeDims = first[mode] || first;
      const seatsDown = mode !== 'seatsUp';
      const allowFlat = mode !== 'upright';
      const tbody = html.match(/<tbody data-matrix-rows>([\s\S]*?)<\/tbody>/)?.[1] || '';
      for (const car of fm.CARS) {
        const expectedPill = fm.pillHtml(fm.checkBoxInCar(activeDims, car, seatsDown, allowFlat, fm.isFlatPack(first)), 'cm');
        assert.ok(tbody.includes(expectedPill), `${dir}: static HTML pill mismatch for ${car.id} (expected ${expectedPill})`);
      }
    }
  }

  // Verify all internal /willitfit/* links exist on disk
  for (const [, rawHref] of html.matchAll(/href="(\/willitfit\/[^"#?]*)"/g)) {
    const clean = rawHref.replace(/^\/willitfit\//, '');
    const target = clean ? join(WIF, clean, 'index.html') : join(WIF, 'index.html');
    const direct = clean ? join(WIF, clean) : join(WIF, 'index.html');
    assert.ok(existsSync(target) || existsSync(direct), `${dir}: broken internal link ${rawHref}`);
  }
}

// Verify zero legacy teal #00696f anywhere in willitfit CSS/HTML
for (const asset of ['site.css', 'boot3d.css', 'guide.css']) {
  const css = readFileSync(join(WIF, asset), 'utf8');
  assert.equal(css.toLowerCase().includes('#00696f'), false, `${asset}: legacy teal #00696f must be removed`);
}

// Verify fit-matrix.js logic invariants (2-box KALLAX, Model Y 65" TV, no 16cm seat-slide invention)
const modelY = fm.CAR_DETAILS.modely;
const tv65 = fm.CAR_CHECK_ITEMS.find(x => x.id === 'tv65');
const billy = fm.CAR_CHECK_ITEMS.find(x => x.id === 'billy');
const kallax = fm.CAR_CHECK_ITEMS.find(x => x.id === 'kallax');
assert.equal(fm.checkBoxInCar(tv65, modelY, true, true).status, 'no', 'Model Y 65" TV must not pass against 95cm floor width');
assert.equal(fm.checkBoxInCar(billy, modelY, true, true).status, 'no', 'BILLY 206cm must not pass via invented 16cm seat slide');
assert.equal(kallax.boxes.length, 2, 'KALLAX 4x4 #302.758.61 must specify 2 boxes');
assert.equal(fm.checkBoxInCar(kallax, modelY, true, true).status, 'ok', 'KALLAX 4x4 2 boxes fit in Model Y');
assert.equal(fm.checkBoxInCar(kallax, fm.CAR_DETAILS.clio, true, true).status, 'no', 'KALLAX 4x4 151cm box exceeds Clio 129.5cm floor');

// Verify boot3d.js has every reference car, on the same app catalogue entry (sizes come from fit-core.js)
const allRefCars = new Map([...fm.CARS.map(c => [c.id, c]), ...Object.entries(fm.CAR_DETAILS)]);
for (const [id, c] of allRefCars) {
  const rowRe = new RegExp(`id:\\s*'${id}'[^\\n]*app:\\s*'${c.app}'`);
  assert.match(boot3dSrc, rowRe, `boot3d.js car '${id}' out of sync with fit-matrix.js`);
}

assert.equal(indexedCount, 34, `Expected 34 indexed pSEO guide pages, found ${indexedCount}`);
console.log(`PASS SEO, canonical, JSON-LD, matrix parity, boot3d sync, UTM, sitemap & link audit across ${indexedCount} pSEO pages.`);
