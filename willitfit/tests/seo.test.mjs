import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const WIF = join(ROOT, 'willitfit');

const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()));

const hubHtml = readFileSync(join(WIF, 'index.html'), 'utf8');
const hubLinks = new Set([...hubHtml.matchAll(/href="(\/willitfit\/[^"#?]+)"/g)].map(m => m[1]));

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

    // JSON-LD validation
    const jsonLds = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(jsonLds.length >= 2, `${dir}: expected at least 2 JSON-LD blocks (found ${jsonLds.length})`);
    for (const [, raw] of jsonLds) {
      const parsed = JSON.parse(raw);
      assert.equal(parsed['@context'], 'https://schema.org', `${dir}: invalid JSON-LD @context`);
      assert.ok(parsed['@type'], `${dir}: missing JSON-LD @type`);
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

assert.equal(indexedCount, 34, `Expected 34 indexed pSEO guide pages, found ${indexedCount}`);
console.log(`PASS SEO, canonical, JSON-LD, UTM, sitemap & internal link audit across ${indexedCount} pSEO pages.`);
