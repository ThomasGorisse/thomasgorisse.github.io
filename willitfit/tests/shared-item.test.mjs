import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Load the exact classic script used by the static pages, without a browser or dependencies.
const context = vm.createContext({ URLSearchParams });
vm.runInContext(readFileSync(new URL('../shared-item.js', import.meta.url), 'utf8'), context);
const { parseDimensions, parseItem, sanitiseName, toCm, buildLink, bannerText } = context.WillItFitSharedItem;
const plain = value => JSON.parse(JSON.stringify(value));
const parseUrl = url => plain(parseItem(new URL(url).searchParams));

assert.deepEqual(plain(parseDimensions('1x1000x123.456')), { w: 1, d: 1000, h: 123.456 });
assert.deepEqual(plain(parseDimensions('00001.0x.999999x10.')), null);
assert.deepEqual(plain(parseDimensions('00001.0x1.00000x10.')), { w: 1, d: 1, h: 10 });
for (const invalid of [null, undefined, '', '1x2', '1x2x3x4', '0x2x3', '0.999x2x3', '1000.1x2x3',
  '1001x2x3', '-1x2x3', '+1x2x3', '1e2x2x3', 'Infinityx2x3', 'NaNx2x3', '1.2.3x2x3',
  '.x2x3', '1..x2x3', ' 1x2x3', '1x2x3 ', '1X2X3', '1x2x3\n', '1x2x<script>',
  '00000001x2x3', '1.000000x2x3', `${'1'.repeat(10000)}x2x3`]) {
  assert.equal(parseDimensions(invalid), null, `reject ${String(invalid).slice(0, 40)}`);
}
assert.equal(parseItem(new URLSearchParams('name=Ignored&o=oops&p=sofa3')), null);
assert.equal(parseItem(new URLSearchParams('name=Ignored&p=sofa3')), null);
assert.deepEqual(plain(parseItem(new URLSearchParams('o=60x60x85&name=Washer&car=golf&u=in'))),
  { obj: { w: 60, d: 60, h: 85 }, name: 'Washer' });
console.log('PASS complete decimal parsing, bounds, number lengths and hostile dimensions');

assert.equal(sanitiseName(' \tShelf\u0000\n\u007f\u0085\u202e\u2066 '), 'Shelf');
assert.equal(sanitiseName('a'.repeat(10000)), 'a'.repeat(60));
assert.equal(Array.from(sanitiseName('🪑'.repeat(80))).length, 60);
assert.equal(sanitiseName(null), '');
assert.equal(sanitiseName({ toString() { throw new Error('Do not coerce'); } }), '');
assert.equal(sanitiseName(' \u0000\t '), '');
const hostileName = '<img src=x onerror=alert(1)> & "quoted" #?=+%';
assert.equal(sanitiseName(hostileName), hostileName); // Plain text, never HTML.
console.log('PASS name trimming, control stripping, Unicode and 60-character cap');

assert.equal(buildLink({ w: 60, d: 60, h: 85 }, '', 'cm'),
  'https://thomasgorisse.github.io/willitfit/?o=60x60x85');
const cmUrl = buildLink({ w: '123.456', d: 60.04, h: 85.05 }, '  Bookshelf\n ', 'cm');
assert.deepEqual(parseUrl(cmUrl), { obj: { w: 123.5, d: 60, h: 85.1 }, name: 'Bookshelf' });
const inchUrl = buildLink({ w: 24, d: 12.5, h: 33 }, 'Cabinet', 'in');
assert.deepEqual(parseUrl(inchUrl), { obj: { w: 61, d: 31.8, h: 83.8 }, name: 'Cabinet' });
assert.deepEqual(parseUrl(buildLink({ w: 1, d: 1000, h: 2 }, '', 'cm')).obj, { w: 1, d: 1000, h: 2 });
for (const unit of ['cm', 'in']) {
  for (const cm of [1, 2.5, 60, 85.1, 999.9, 1000]) {
    const value = cm / (unit === 'in' ? 2.54 : 1);
    const url = buildLink({ w: value, d: value, h: value }, 'Item', unit);
    assert.ok(url, `${cm} cm in ${unit} builds`);
    assert.deepEqual(parseUrl(url).obj, { w: cm, d: cm, h: cm });
  }
}
const hostileUrl = buildLink({ w: 10, d: 20, h: 30 }, hostileName, 'cm');
assert.equal(parseUrl(hostileUrl).name, hostileName);
assert.deepEqual([...new URL(hostileUrl).searchParams.keys()], ['o', 'name']);
assert.equal(new URL(hostileUrl).hash, '');
assert.equal(new URL(hostileUrl).origin, 'https://thomasgorisse.github.io');
for (const bad of ['', ' ', '1e2', '1.2.3', '<script>', 'Infinity', 'NaN', '1'.repeat(10000),
  null, undefined, true, {}, [], -1, 0, 0.99, 1000.01, Infinity, NaN]) {
  assert.equal(buildLink({ w: bad, d: 10, h: 20 }, '', 'cm'), null, `reject builder ${String(bad).slice(0, 40)}`);
}
assert.equal(buildLink({ w: 400, d: 10, h: 20 }, '', 'in'), null);
assert.equal(buildLink({ w: 0.39, d: 10, h: 20 }, '', 'in'), null);
assert.equal(buildLink({ w: 10, d: 10, h: 10 }, '', 'ft'), null);
assert.equal(buildLink(null, '', 'cm'), null);
assert.equal(toCm(1 / 2.54, 'in'), 1);
assert.equal(toCm(1000 / 2.54, 'in'), 1000);
assert.ok(Number.isNaN(toCm('0.999999', 'cm')));
assert.ok(Number.isNaN(toCm('1000.000001', 'cm')));
assert.ok(Number.isNaN(toCm('0'.repeat(10000) + '1', 'cm')));
assert.equal(bannerText({ obj: { w: 25.4, d: 50.8, h: 76.2 }, name: 'Chair' }, 'in'),
  'Shared item: Chair — 10 × 20 × 30 in');
assert.equal(bannerText({ obj: { w: 1, d: 2, h: 3 }, name: '' }, 'cm'),
  'Shared item: Custom item — 1 × 2 × 3 cm');
console.log('PASS cm/in round trips, tenth rounding, safe encoding and item-only links');

// Parse scripts without running a browser; ensure every 3D consumer loads its dependency first.
const { readdirSync, existsSync } = await import('node:fs');
const pages = [new URL('../index.html', import.meta.url), ...readdirSync(new URL('..', import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => new URL(`../${entry.name}/index.html`, import.meta.url))]
  .filter(file => existsSync(file));
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  for (const [, attrs, source] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/src=|type="application\/ld\+json"/.test(attrs)) new vm.Script(source, { filename: page.pathname });
  }
  if (html.includes('/willitfit/boot3d.js')) {
    assert.ok(html.indexOf('/willitfit/shared-item.js') >= 0 &&
      html.indexOf('/willitfit/shared-item.js') < html.indexOf('/willitfit/boot3d.js'), page.pathname);
  }
}
console.log('PASS inline script syntax and shared helper load order on all 3D pages');
