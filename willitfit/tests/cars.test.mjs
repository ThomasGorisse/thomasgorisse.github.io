import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { build, generate, readCars, renderCar, prepare, FIELDS } from '../../tools/wif-car-pages.mjs';
const require = createRequire(import.meta.url);
const fm = require('../fit-matrix.js');
const fixtures = new URL('./fixtures/cars/', import.meta.url).pathname;
const cars = readCars(fixtures);
const template = readFileSync(new URL('../cars/_template.html', import.meta.url), 'utf8');
const origin = 'https://thomasgorisse.github.io';
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'wif-cars-'));
  mkdirSync(join(root, 'willitfit'), { recursive:true });
  writeFileSync(join(root, 'sitemap.xml'), `<urlset><url><loc>${origin}/existing/</loc></url></urlset>`);
  writeFileSync(join(root, 'willitfit/index.html'), '<main>Existing home</main><footer></footer>');
  mkdirSync(join(root, 'willitfit/tv-in-car'));
  writeFileSync(join(root, 'willitfit/tv-in-car/index.html'), '<table>Curated rows</table><footer></footer>');
  cpSync(fixtures, join(root, 'willitfit/data/cars'), { recursive:true });
  return root;
}
test('fixture compilation, SEO, citations, canonical choice and deterministic check/write', () => {
  const root = sandbox();
  try {
    assert.equal(cars.length, 3);
    const before = build({root});
    const sitemap = before.get(join(root, 'sitemap.xml'));
    assert.ok(sitemap.includes(`${origin}/existing/`));
    const titles = new Set(), descriptions = new Set();
    for (const c of cars) {
      const p = join(root, 'willitfit/cars', c.id, 'index.html');
      const html = before.get(p);
      assert.ok(html, p);
      const title = html.match(/<title>(.*?)<\/title>/)[1];
      const description = html.match(/name="description" content="([^"]*)"/)[1];
      assert.ok(!titles.has(title)); titles.add(title);
      assert.ok(!descriptions.has(description)); descriptions.add(description);
      assert.match(title, /\(2024–2026\) (trunk|boot) dimensions: what fits\?/);
      assert.ok(sitemap.includes(`${origin}/willitfit/cars/${c.id}/`));
      const carsMap = before.get(join(root, 'sitemap-cars.xml'));
      assert.equal(carsMap.includes(`<loc>${origin}/willitfit/cars/${c.id}/</loc>`), c.make !== 'Honda', `${c.id}: sitemap-cars lists canonical car pages only`);
      assert.ok(before.get(join(root, 'sitemap-index.xml')).includes(`<loc>${origin}/sitemap-cars.xml</loc>`));
      const canonical = html.match(/rel="canonical" href="([^"]*)"/)[1];
      assert.equal(canonical, origin + (c.make === 'Honda' ? '/willitfit/will-it-fit-in-honda-crv/' : `/willitfit/cars/${c.id}/`));
      assert.ok(html.includes(`referrer=utm_source%3Dweb_seo%26utm_medium%3Dcar_${c.id}`));
      assert.equal((html.match(/<tr><td>/g) || []).length, fm.CAR_CHECK_ITEMS.length);
      assert.equal((html.match(/in car guide<\/a>/g) || []).length, 4);
      for (const m of html.matchAll(/<div data-measurement="([^"]+)">([\s\S]*?)<\/div>/g)) {
        const d = c.cm[m[1]];
        if (d?.value === null) { assert.match(m[2], /Not reported/); assert.doesNotMatch(m[2], /\d/); }
        else { assert.match(m[2], /href="https:\/\/example.com\//); if (d?.estimated) assert.match(m[2], /estimated/); }
      }
      for (const [, input] of html.matchAll(/<li data-input="[^"]+">([\s\S]*?)<\/li>/g)) assert.match(input, /<a href="https:\/\//);
      const {car} = prepare(c);
      assert.ok(html.includes(fm.carRowsHtml(car, true, 'cm')));
      for (const row of html.match(/<tbody data-matrix-rows>([\s\S]*?)<\/tbody>/)[1].matchAll(/<tr>(.*?)<\/tr>/g)) {
        assert.match(row[1], /Typical app package<\/a>/);
        assert.match(row[1], /href="#calculation-inputs"/);
        if (car.estimated) assert.match(row[1], /estimated inputs/);
      }
      for (const [,raw] of html.matchAll(/type="application\/ld\+json">(.*?)<\/script>/g)) assert.equal(JSON.parse(raw)['@context'], 'https://schema.org');
      const cfg = JSON.parse(html.match(/window.WillItFitCar = (.*?);<\/script>/)[1]);
      for (const [, [,short]] of Object.entries(FIELDS)) assert.equal(cfg[short], car[short]);
      assert.doesNotMatch(html, /undefined|NaN|{{\w+}}/);
    }
    const hub = before.get(join(root, 'willitfit/cars/index.html'));
    for (const c of cars) assert.ok(hub.includes(`/willitfit/cars/${c.id}/`));
    const guide = before.get(join(root, 'willitfit/tv-in-car/index.html'));
    assert.ok(guide.includes('<table>Curated rows</table>'));
    assert.match(guide, /See all 3 cars/);
    assert.ok(generate({root}).length > 0);
    generate({root}, true);
    assert.deepEqual(generate({root}), []);
    writeFileSync(join(root, 'willitfit/cars', cars[0].id, 'index.html'), 'stale');
    assert.ok(generate({root}).includes(join(root, 'willitfit/cars', cars[0].id, 'index.html')));
    generate({root}, true);
    const file = join(root, 'willitfit/data/cars', cars[0].id+'.json');
    const bad = structuredClone(cars[0]); bad.cm.openingWidth.value = 100; bad.cm.openingWidth.src = 50;
    writeFileSync(file, JSON.stringify(bad));
    assert.throws(() => build({root}), /invalid source/);
  } finally { rmSync(root, {recursive:true, force:true}); }
});
test('missing values use app generic presets, metadata and script text are escaped', () => {
  const c = structuredClone(cars.find(c => c.id === 'example-hatch'));
  const {car} = prepare(c);
  assert.equal(car.h, require('../fit-core.js').BOOT_PRESETS.suv.heightCm);
  assert.equal(car.estimated, true);
  c.model = '</script><img src=x onerror=alert(1)> & "';
  const html = renderCar(c, [c], template);
  assert.ok(html.includes('&lt;/script&gt;'));
  assert.doesNotMatch(html, /<img src=x/);
  JSON.parse(html.match(/window.WillItFitCar = (.*?);<\/script>/)[1]);
  const duplicate = {...c, id:'another', generation:'Other'};
  assert.notEqual(renderCar(c,[c,duplicate],template).match(/<title>(.*?)<\/title>/)[1], renderCar(duplicate,[c,duplicate],template).match(/<title>(.*?)<\/title>/)[1]);
});
test('a different generation keeps its own canonical', () => {
  const c = {...cars.find(c => c.make === 'Honda'), years:'2030–2035'};
  assert.ok(renderCar(c,[c],template).includes(`rel="canonical" href="${origin}/willitfit/cars/${c.id}/"`));
});

test('browser matrix loads page dimensions and keeps citations on seat/unit changes', () => {
  const {car} = prepare(cars[0]);
  const buttons = kind => ['up','down','cm','in'].filter(x => kind === 'seats' ? ['up','down'].includes(x) : ['cm','in'].includes(x)).map(value => ({dataset:{[kind === 'seats' ? 'seatsOpt' : 'unitOpt']:value},setAttribute(){},addEventListener(_,fn){this.click=fn;}}));
  const seats = buttons('seats'), units = buttons('units');
  const rows = {innerHTML:'',querySelectorAll(){return [];}};
  const root = {dataset:{matrix:'car-fit',carId:car.id,defaultSeats:'down'},querySelector(s){return s === '[data-matrix-rows]' ? rows : {};},querySelectorAll(s){return s === '[data-seats-opt]' ? seats : units;}};
  const window = { WillItFitCore:require('../fit-core.js'), WillItFitCar:car };
  const context = {window, navigator:{language:'en-GB'},document:{readyState:'complete',querySelector(){return root;}}};
  vm.runInNewContext(readFileSync(new URL('../fit-matrix.js',import.meta.url),'utf8'), context);
  assert.equal(rows.innerHTML, fm.carRowsHtml(car,true,'cm'));
  seats[0].click(); assert.equal(rows.innerHTML, fm.carRowsHtml(car,false,'cm'));
  units[1].click(); assert.equal(rows.innerHTML, fm.carRowsHtml(car,false,'in'));
});
test('committed generated output is current', () => assert.deepEqual(generate(), []));
