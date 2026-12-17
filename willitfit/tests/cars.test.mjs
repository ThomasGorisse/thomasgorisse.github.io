import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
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
function sandbox(records = fixtures) {
  const root = mkdtempSync(join(tmpdir(), 'wif-cars-'));
  mkdirSync(join(root, 'willitfit'), { recursive:true });
  writeFileSync(join(root, 'sitemap.xml'), `<urlset><url><loc>${origin}/existing/</loc></url></urlset>`);
  writeFileSync(join(root, 'willitfit/index.html'), '<main>Existing home</main><footer></footer>');
  mkdirSync(join(root, 'willitfit/tv-in-car'));
  writeFileSync(join(root, 'willitfit/tv-in-car/index.html'), '<table>Curated rows</table><footer></footer>');
  cpSync(records, join(root, 'willitfit/data/cars'), { recursive:true });
  return root;
}
test('fixture compilation, SEO, citations, canonical choice and deterministic check/write', () => {
  const root = sandbox();
  try {
    assert.equal(cars.length, 3);
    const before = build({root});
    const sitemap = before.get(join(root, 'sitemap.xml'));
    assert.ok(sitemap.includes(`${origin}/existing/`));
    assert.deepEqual([...before.keys()].filter(p => p.endsWith('.xml')), [join(root, 'sitemap.xml')]);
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
      assert.equal(sitemap.includes(`<loc>${origin}/willitfit/cars/${c.id}/</loc>`), c.make !== 'Honda');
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
      for (const [, key, input] of html.matchAll(/<li data-input="([^"]+)">([\s\S]*?)<\/li>/g)) {
        if (c.cm[key].value == null) assert.match(input, /App generic .* preset/);
        else assert.match(input, /<a href="https:\/\/example.com\//);
      }
      assert.doesNotMatch(html, /<a [^>]*href="[^"]*\.js"/);
      const {car} = prepare(c);
      assert.ok(html.includes(fm.carRowsHtml(car, true, 'cm')));
      for (const row of html.match(/<tbody data-matrix-rows>([\s\S]*?)<\/tbody>/)[1].matchAll(/<tr>(.*?)<\/tr>/g)) {
        assert.match(row[1], /Typical app package<\/td>/);
        assert.match(row[1], /href="#calculation-inputs"/);
        if (car.estimated) assert.match(row[1], /estimated inputs/);
      }
      for (const [,raw] of html.matchAll(/type="application\/ld\+json">(.*?)<\/script>/g)) assert.equal(JSON.parse(raw)['@context'], 'https://schema.org');
      const cfg = JSON.parse(html.match(/window.WillItFitCar = (.*?);<\/script>/)[1]);
      for (const [, [,short]] of Object.entries(FIELDS)) assert.equal(cfg[short], car[short]);
      assert.doesNotMatch(html, /undefined|NaN|{{\w+}}/);
    }
    const hub = before.get(join(root, 'willitfit/cars/index.html'));
    for (const c of cars) assert.equal(hub.includes(`/willitfit/cars/${c.id}/`), c.make !== 'Honda');
    assert.ok(hub.includes('class="car-card" href="/willitfit/will-it-fit-in-honda-crv/"'));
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

test('lastmod follows the rendered page, including edits with no new source date', () => {
  const root = sandbox();
  try {
    generate({root, today:'2026-12-11'}, true);
    const file = join(root, 'willitfit/data/cars/example-estate.json');
    const car = JSON.parse(readFileSync(file, 'utf8'));
    car.sources[0].read = '2026-12-12';
    writeFileSync(file, JSON.stringify(car));
    assert.deepEqual(generate({root, today:'2026-12-12'}), []);
    car.cm.floorWidth.note = 'Measured between the wheel arches.';
    writeFileSync(file, JSON.stringify(car));
    generate({root, today:'2026-12-13'}, true);
    const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    assert.ok(sitemap.includes('example-estate/</loc><lastmod>2026-12-13</lastmod>'));
    assert.ok(sitemap.includes('example-hatch/</loc><lastmod>2026-12-11</lastmod>'));
    assert.ok(sitemap.includes('/cars/</loc><lastmod>2026-12-11</lastmod>'));
    assert.deepEqual(generate({root, today:'2026-12-14'}), []);
  } finally { rmSync(root, {recursive:true, force:true}); }
});

const site = new URL('../../', import.meta.url).pathname;
const read = p => readFileSync(join(site, p), 'utf8');
const directory = read('willitfit/cars/index.html');
const catalogue = readCars(join(site, 'willitfit/data/cars'));

test('one sitemap lists every canonical once and directory cards follow it', () => {
  assert.deepEqual(readdirSync(site).filter(f => /^sitemap.*\.xml$/.test(f)), ['sitemap.xml']);
  assert.deepEqual(read('robots.txt').match(/^Sitemap:.*$/gmi), [`Sitemap: ${origin}/sitemap.xml`]);
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  const listed = new Set(urls);
  assert.equal(listed.size, urls.length);
  for (const url of urls) {
    assert.ok(url.startsWith(origin + '/'));
    assert.ok(read(new URL(url).pathname + 'index.html').includes(`rel="canonical" href="${url}"`), url);
  }
  const cards = [...directory.matchAll(/class="car-card" href="([^"]+)"/g)].map(m => origin + m[1]);
  const targets = catalogue.map(c => {
    const path = `/willitfit/cars/${c.id}/`;
    const html = read(path + 'index.html');
    const url = html.match(/rel="canonical" href="([^"]+)"/)[1];
    assert.ok(listed.has(url), c.id);
    if (url !== origin + path) {
      assert.ok(!listed.has(origin + path));
      const guide = read(new URL(url).pathname + 'index.html');
      assert.ok(guide.includes('href="/willitfit/cars/"'));
      for (const peer of catalogue.filter(x => x.make === c.make && x.model === c.model && x.id !== c.id))
        assert.ok(guide.includes(`href="/willitfit/cars/${peer.id}/"`), peer.id);
    }
    return url;
  });
  assert.deepEqual(cards.sort(), targets.sort());
});

test('directory anchors are unique, accent-free and point to existing groups', () => {
  const ids = [...directory.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const id of ['make-smart', 'make-citroen', 'make-skoda']) assert.ok(ids.includes(id));
  for (const [,id] of directory.matchAll(/href="#(make-[^"]+)"/g)) {
    assert.match(id, /^make-[a-z0-9-]+$/);
    assert.ok(ids.includes(id));
  }
});

test('generated pages keep scripts out of anchors and visible questions match JSON-LD', () => {
  const faqs = new Set();
  for (const c of catalogue) {
    const html = read(`willitfit/cars/${c.id}/index.html`);
    assert.doesNotMatch(html, /<a\b[^>]*\bhref=["'][^"']*\.js(?:[?#"'])/i, c.id);
    for (const script of ['fit-core', 'fit-matrix']) assert.ok(html.includes(`<script src="/willitfit/${script}.js"`));
    const faq = html.match(/<h2 id="faq-title">.*?<\/h2>([\s\S]*?)<\/section>/)[1];
    const schema = [...html.matchAll(/type="application\/ld\+json">(.*?)<\/script>/g)]
      .map(m => JSON.parse(m[1])).find(x => x['@type'] === 'FAQPage');
    const unescape = s => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');
    const visible = [...faq.matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)].map(([,q,a]) => [unescape(q), unescape(a)]);
    const tv = html.match(/<h2 id="tv-question">(.*?)<\/h2>(.*?)<\/section>/);
    const path = `/willitfit/cars/${c.id}/`;
    const canonical = new URL(html.match(/rel="canonical" href="([^"]+)"/)[1]).pathname;
    const expectsTv = tvCars.some(record => record.id === c.id);
    assert.equal(!!tv, expectsTv && canonical === path, c.id);
    if (expectsTv && canonical !== path) assertTvAnswer(read(canonical + 'index.html'));
    if (tv) {
      const answer = [...tv[2].matchAll(/<p>(.*?)<\/p>/g)].map(m => unescape(m[1])).join(' ');
      visible.unshift([unescape(tv[1]), answer]);
    }
    assert.deepEqual(visible, schema.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), c.id);
    assert.ok(visible.length > 0);
    faqs.add(faq);
  }
  assert.equal(faqs.size, catalogue.length);
});

const tvFixtures = new URL('./fixtures/tv-cars/', import.meta.url).pathname;
const tvCars = readCars(tvFixtures);
const crvPath = 'willitfit/will-it-fit-in-honda-crv/index.html';
const tvSection = html => html.match(/<h2 id="tv-question">(.*?)<\/section>/)[1];

function assertTvAnswer(html, scope) {
  const section = tvSection(html);
  const schema = [...html.matchAll(/type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1])).find(x => x['@type'] === 'FAQPage');
  const question = section.split('</h2>')[0];
  const answer = [...section.matchAll(/<p>(.*?)<\/p>/g)].map(m => m[1]).join(' ');
  if (scope) assert.ok(answer.startsWith(`For the ${scope},`), answer);
  assert.deepEqual(schema.mainEntity.filter(q => q.name === question).map(q => q.acceptedAnswer.text), [answer]);
}

function tvSandbox() {
  const root = sandbox(tvFixtures);
  mkdirSync(join(root, 'willitfit/will-it-fit-in-honda-crv'));
  writeFileSync(join(root, crvPath), `<script type="application/ld+json">{"@type":"FAQPage","mainEntity":[]}</script>
    <section class="faq-section"></section>
    <ul>
      </ul>`);
  return root;
}

test('fixed TV boxes and vehicle dimensions produce the expected estimates', t => {
  const root = tvSandbox();
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const pages = build({root});
  const honda = pages.get(join(root, crvPath));
  const prime = pages.get(join(root, 'willitfit/cars/toyota-prius-prime-2023/index.html'));
  assert.doesNotMatch(pages.get(join(root, 'willitfit/cars/honda-cr-v-2023/index.html')), /Will a 65-inch TV in its box fit|ItemSizes/);
  assertTvAnswer(honda, 'US CR-V (2023–2026, AWD, lower floor)');
  assertTvAnswer(prime, 'Prius Prime SE (2023–2026)');
  for (const html of [honda, prime]) {
    const section = tvSection(html);
    assert.match(section, /href="#calculation-inputs">Calculation sources and estimated inputs/);
    assert.equal(html.match(/id="calculation-inputs"/g).length, 1);
  }
  const crv = tvSection(honda);
  assert.match(crv, /US CR-V.*model estimates.*flat but not upright.*rear seats folded.*175 cm folded floor .*generic SUV fallback/);
  assert.match(crv, /62 × 36 × 6 in to 65 × 39 × 9 in.*12\.7 cm to spare.*5 cm to spare/);
  assert.match(tvSection(prime), /model estimates.*neither box fits.*rotated on the cargo floor.*144\.8 cm.*estimated 48\.3 cm/);
  assert.match(tvSection(prime), /70 × 41 × 6 in to 73 × 44 × 9 in.*33 cm too long.*40\.6 cm too long/);
});

test('missing TV inputs stay unreported and other dimensions retain their own sources', () => {
  const c = structuredClone(tvCars.find(c => c.id === 'toyota-prius-prime-2023'));
  c.years = [2024, 2025];
  c.cm.openingWidth = {value: null};
  c.cm.floorLengthSeatsUp = {value: null};
  c.cm.floorWidth = {value: null};
  c.cm.height.estimated = true;
  c.cm.openingHeight.src = c.sources.push({name:'Other source', url:'https://example.com/height'}) - 1;
  const html = renderCar(c, [c], template);
  assertTvAnswer(html, 'Prius Prime SE (2024–2025)');
  assert.match(tvSection(html), /opening is an estimated 48\.3 cm high/);
  assert.doesNotMatch(tvSection(html), /cm wide|Fixture measurements|undefined/);
  assert.match(tvSection(html), /generic compact preset.*opening width.*floor length \(seats up\).*narrowest floor width/);
  assert.match(tvSection(html), /usable interior height.*estimated 57\.2 cm/);
  for (const key of ['openingWidth', 'floorLengthSeatsUp', 'floorWidth']) {
    assert.match(html, new RegExp(`data-measurement="${key}"[^<]*<span>.*?</span><strong>Not reported`));
    const input = html.match(new RegExp(`data-input="${key}">(.*?)</li>`))[1];
    assert.match(input, /estimated.*App generic compact preset/);
    assert.doesNotMatch(input, /href=/);
  }
  assert.match(html, /data-input="openingHeight">[^—]+— <a href="https:\/\/example.com\/height"/);
  assert.match(html, /data-input="floorLengthSeatsDown">[^—]+— <a href="https:\/\/example\.com\/floor/);
});

test('curated TV estimates follow collector updates and canonical changes', () => {
  const root = tvSandbox();
  try {
    const file = join(root, crvPath);
    const honda = structuredClone(tvCars.find(c => c.id === 'honda-cr-v-2023'));
    const data = join(root, 'willitfit/data/cars', honda.id + '.json');
    honda.sources[0].url = 'https://example.com/?price=$&trim=awd';
    honda.cm.floorLengthSeatsDown = {value: 160, estimated: false, src: 0};
    writeFileSync(data, JSON.stringify(honda));
    generate({root}, true);
    const html = readFileSync(file, 'utf8');
    assert.ok(html.includes('href="https://example.com/?price=$&amp;trim=awd"'));
    assert.doesNotMatch(html, /generic SUV|175 cm folded floor/);
    assert.match(tvSection(html), /smaller box likely fits with 2\.5 cm to spare.*larger box is 5\.1 cm too long/);
    assert.deepEqual(generate({root}), []);
    honda.years = '2025–2026';
    writeFileSync(data, JSON.stringify(honda));
    const out = build({root});
    assert.doesNotMatch(out.get(file), /tv-question|Will a 65-inch TV in its box fit/);
    const moved = out.get(join(root, 'willitfit/cars', honda.id, 'index.html'));
    assertTvAnswer(moved, 'US CR-V (2025–2026, AWD, lower floor)');
  } finally { rmSync(root, {recursive:true, force:true}); }
});

test('FAQ uses reported dimensions, never generic inputs, and compares actual matrix limits', () => {
  const faq = c => renderCar(c, cars, template).match(/<section class="faq-section"([\s\S]*?)<\/section>/)[1];
  const hatch = faq(cars.find(c => c.id === 'example-hatch'));
  assert.doesNotMatch(hatch, /boot opening|seats folded|likely fits/);
  assert.match(hatch, /65 cm with the rear seats up/);
  const partial = structuredClone(cars.find(c => c.id === 'example-estate'));
  partial.cm.openingWidth.value = 88;
  const clearance = faq(partial);
  assert.match(clearance, /55″ box clears the opening and floor with 4 cm to spare on opening width/);
  assert.match(clearance, /65″ box exceeds the opening width by 8 cm/);
  assert.match(clearance, /Check interior height separately/);
  assert.doesNotMatch(clearance, /likely fits/);
  const honda = faq(cars.find(c => c.make === 'Honda'));
  assert.notEqual(hatch, honda);
  assert.match(honda, /111.3 cm wide and 83 cm high/);
  assert.match(honda, /88 cm with the rear seats up and 186 cm with them folded/);
  assert.match(honda, /75″ TV Box exceeds the floor width by 11.5 cm/);
});

test('summary uses the body median without missing values and the nearest earlier model', () => {
  const current = cars.find(c => c.make === 'Honda');
  const previous = structuredClone(current);
  previous.id = 'previous';
  previous.years = '2019–2023';
  previous.cm.openingWidth.value = 100;
  const older = {...previous, id:'older', years:'2015–2018', body:'estate'};
  const html = renderCar(current, [current, previous, older, ...cars.filter(c => c !== current)], template);
  assert.match(html, /catalogue median for SUV models, the opening is 5.65 cm wider/);
  assert.match(html, /2019–2023 Honda CR-V, the opening is 11.3 cm wider/);
});
