// Dependency-free car page compiler. See willitfit/cars/README.md.
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparisons, questions, summary } from './wif-car-copy.mjs';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const fm = require('../willitfit/fit-matrix.js');
const core = require('../willitfit/fit-core.js');
const ORIGIN = 'https://thomasgorisse.github.io';
export const FIELDS = {
  openingWidth: ['Opening width', 'ow', 'openingWidthCm'],
  openingHeight: ['Opening height', 'oh', 'openingHeightCm'],
  floorLengthSeatsUp: ['Floor length (seats up)', 'lUp', 'lengthCm'],
  floorWidth: ['Narrowest floor width', 'w', 'widthCm'],
  height: ['Usable interior height', 'h', 'heightCm'],
  floorLengthSeatsDown: ['Floor length (seats folded)', 'lDown', 'seatsDownLengthCm']
};
export const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const json = (x, indent) => JSON.stringify(x, null, indent).replace(/</g, '\\u003c').replace(/&/g, '\\u0026');
const link = (url, label) => `<a href="${escape(url)}">${escape(label)}</a>`;
const label = c => `${c.make} ${c.model}`;
const years = c => Array.isArray(c.years) ? c.years.join('–') : String(c.years);
const path = c => `/willitfit/cars/${c.id}/`;
const fold = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const slug = x => fold(x).replace(/volkswagen/g, 'vw').replace(/[^a-z0-9]/g, '');
// Match the existing vehicle identity rather than collector-specific ids/generation suffixes.
const HANDMADE = [
  ['Honda CR-V', 'honda-crv'], ['Toyota RAV4', 'toyota-rav4'], ['Tesla Model Y', 'tesla-model-y'],
  ['Tesla Model 3', 'tesla-model-3'], ['VW Golf', 'vw-golf'], ['VW Tiguan', 'vw-tiguan'],
  ['Dacia Duster', 'dacia-duster'], ['Peugeot 3008', 'peugeot-3008'], ['Renault Clio', 'renault-clio']
];
const handmade = new Map(HANDMADE.map(([name, url]) => [slug(name), `/willitfit/will-it-fit-in-${url}/`]));
const handmadeName = new Map(HANDMADE.map(([name, url]) => [`/willitfit/will-it-fit-in-${url}/`, name]));
const manualYears = new Map(Object.values(fm.CAR_DETAILS).map(c => [slug(c.name), Number(c.trim.slice(0,4))]));
function canonicalPath(c) {
  const key = slug(label(c));
  const ref = manualYears.get(key);
  const range = years(c).match(/\d{4}/g)?.map(Number) || [];
  const first = range[0], last = range[1] ?? (/[-–—]\s*$/.test(years(c)) ? Infinity : first);
  // A generation that ends the year the hand-made page's car starts keeps its own page (Golf Mk7 vs Mk8).
  return ref >= first && (ref < last || first === last) ? handmade.get(key) || path(c) : path(c);
}
const guides = ['tv', 'ikea', 'fridge', 'stroller'];
function source(c, index) {
  const s = c.sources?.[index];
  if (!s || !s.name || !/^https?:\/\//.test(s.url)) throw Error(`${c.id}: invalid source ${index}`);
  return s;
}
export function readCars(dir) {
  if (!existsSync(dir)) return [];
  const cars = readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort().map(f => {
    const c = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.id) || f !== `${c.id}.json`) throw Error(`${f}: invalid/mismatched id`);
    if (!c.make || !c.model || !c.years || !c.body || !c.markets?.length) throw Error(`${f}: missing identity/market fields`);
    for (const key of Object.keys(FIELDS)) {
      const d = c.cm?.[key];
      if (!d || !(d.value === null || (Number.isFinite(d.value) && d.value > 0)) || (d.value !== null && typeof d.estimated !== 'boolean')) throw Error(`${f}: invalid ${key}`);
      if (d.value !== null) source(c, d.src);
    }
    for (const key of ['litresSeatsUp', 'cuFtSeatsUp']) {
      const v = c.volume?.[key];
      if (v != null) {
        if (!Number.isFinite(v) || v <= 0) throw Error(`${f}: invalid volume`);
        source(c, c.volume.src);
      }
    }
    return c;
  });
  return cars.sort((a,b) => label(a).localeCompare(label(b), 'en') || a.id.localeCompare(b.id, 'en'));
}
function fallback(c) {
  const body = c.body.toLowerCase();
  const id = /van|mpv/.test(body) ? 'van' : /estate|wagon/.test(body) ? 'generic_estate' : /suv|crossover|pickup/.test(body) ? 'suv' : /city/.test(body) ? 'city' : 'compact';
  return { id, boot: core.BOOT_PRESETS[id] };
}
export function prepare(c) {
  const fb = fallback(c);
  const car = { id: c.id, name: `${label(c)} (${years(c)})`, trim: c.generation || '', body: c.body, cat: c.body, source: 'linked measurements', pageDefined: true, estimated: false };
  const inputs = [];
  for (const [key, [title, short, appKey]] of Object.entries(FIELDS)) {
    const d = c.cm[key];
    const missing = d.value === null;
    // Generic van has no folded extension: retain its seats-up length, as boot3d does.
    car[short] = missing ? (fb.boot[appKey] ?? fb.boot.lengthCm) : d.value;
    car.estimated ||= missing || d.estimated;
    const s = missing ? null : source(c, d.src);
    inputs.push(`<li data-input="${key}">${escape(title)}: <strong>${car[short]} cm${missing || d.estimated ? ' (estimated)' : ''}</strong> — ${missing ? `App generic ${fb.id} preset (fallback for missing measurement)` : link(s.url, s.name)}</li>`);
  }
  car.provenanceHtml = `${car.estimated ? ' · estimated inputs' : ''} · <a href="#calculation-inputs">Calculation sources</a>`;
  car.readout = 'See sourced dimensions and calculation inputs above. Rear seats folded by default.';
  return { car, inputs: `<ul>${inputs.join('')}</ul>` };
}
function measured(c) {
  const entries = Object.entries(FIELDS).map(([key, [title]]) => {
    const d = c.cm[key];
    if (d.value === null) return `<div data-measurement="${key}"><span>${escape(title)}</span><strong>Not reported</strong></div>`;
    const s = source(c, d.src);
    return `<div data-measurement="${key}"><span>${escape(title)}</span><strong>${d.value} cm${d.estimated ? ' (estimated)' : ''}</strong> ${link(s.url, s.name)}${d.note ? `<p>${escape(d.note)}</p>` : ''}</div>`;
  });
  for (const [key, unit] of [['litresSeatsUp', 'litres'], ['cuFtSeatsUp', 'cu ft']]) {
    if (c.volume?.[key] != null) {
      const s = source(c, c.volume.src);
      entries.push(`<div data-measurement="${key}"><span>Volume (seats up)</span><strong>${c.volume[key]} ${unit}</strong> ${link(s.url, s.name)}</div>`);
    }
  }
  return entries.join('\n');
}
// ItemSizes typical carton allowances, width × height × depth in inches.
const cartonSource = 'https://itemsizes.com/tv/box-dimensions/';
const tvQuestions = {
  'honda-cr-v-2023': {
    question: 'Will a 65-inch TV in its box fit in a Honda CR-V?',
    vehicle: c => `US CR-V (${years(c)}, AWD, lower floor)`,
    boxes: [[62, 36, 6], [65, 39, 9]]
  },
  'toyota-prius-prime-2023': {
    question: 'Will a 75-inch TV fit in the trunk of a Prius Prime?',
    vehicle: c => `Prius Prime SE (${years(c)})`,
    boxes: [[70, 41, 6], [73, 44, 9]]
  }
};

function tvQuestion(c, car) {
  const tv = tvQuestions[c.id];
  if (!tv) return;
  const vehicle = tv.vehicle(c);
  const results = tv.boxes.map(box => {
    const [w, h, d] = box.map(inches => inches * 2.54);
    const item = {w, h, d};
    const up = fm.checkBoxInCar(item, car, false, true);
    const down = fm.checkBoxInCar(item, car, true, true);
    const folded = up.status === 'no';
    const best = folded ? down : up;
    const margin = fm.fmtMargin(best.margin, 'cm');
    if (best.status === 'no') return {
      verdict: 'doesn’t fit even when rotated on the cargo floor',
      missed: true,
      detail: `is ${margin} ${best.note} in the best straight position`
    };
    const seats = folded ? 'with the rear seats folded' : 'with the rear seats up';
    const flatOnly = best.carry === 'Flat, lengthwise' && fm.checkBoxInCar(item, car, folded, false).status === 'no';
    const fit = best.status === 'tight' ? 'is a tight fit' : 'likely fits';
    const verdict = flatOnly ? `${fit} flat but not upright ${seats}` : `${fit} ${seats} (${best.carry.toLowerCase()})`;
    return { verdict, detail: `${fit} with ${margin} to spare` };
  });
  const [small, large] = results;
  const verdict = small.missed && large.missed ? 'neither box fits even when rotated on the cargo floor'
    : small.verdict === large.verdict ? `each box ${small.verdict}`
    : `the smaller box ${small.verdict} and the larger box ${large.verdict}`;
  const range = tv.boxes.map(box => box.join(' × ') + ' in').join(' to ');
  const dim = d => `${d.estimated ? 'an estimated ' : ''}${d.value} cm`;
  const { openingWidth, openingHeight, floorLengthSeatsUp, floorLengthSeatsDown } = c.cm;
  const floor = floorLengthSeatsDown.value === null
    ? `a ${car.lDown} cm folded floor (generic ${fallback(c).id.toUpperCase()} fallback, no measurement reported)`
    : `${dim(floorLengthSeatsDown)} of floor length with the rear seats folded`;
  const opening = [];
  if (openingWidth.value !== null) opening.push(`${dim(openingWidth)} wide`);
  if (openingHeight.value !== null) opening.push(`${dim(openingHeight)} high`);
  const dimensions = [];
  if (opening.length) dimensions.push(`The opening is ${opening.join(' by ')}.`);
  if (floorLengthSeatsUp.value !== null) dimensions.push(`With the seats up, the floor is ${dim(floorLengthSeatsUp)} long.`);
  const missing = [];
  for (const [key, [title, short]] of Object.entries(FIELDS)) {
    if (key === 'floorLengthSeatsDown') continue; // Already disclosed in the verdict.
    const d = c.cm[key];
    if (d.value === null) missing.push(`${title.toLowerCase()} (${car[short]} cm)`);
    else if (d.estimated && (key === 'floorWidth' || key === 'height')) {
      dimensions.push(`The ${title.toLowerCase()} is ${dim(d)}.`);
    }
  }
  if (missing.length) dimensions.push(`For unreported dimensions, the model uses the generic ${fallback(c).id} preset to estimate ${missing.join(', ')}.`);
  const paragraphs = [
    `For the ${vehicle}, our model estimates that ${verdict}, assuming ${floor}.`,
    dimensions.join(' '),
    `ItemSizes puts typical boxes at ${range} (width × height × depth). The smaller box ${small.detail}. The larger box ${large.detail}. Measure your own box and follow the manufacturer’s transport instructions.`
  ].filter(Boolean);
  const refs = `${link('#calculation-inputs', car.estimated ? 'Calculation sources and estimated inputs' : 'Calculation sources')} · ${link(cartonSource, 'ItemSizes TV box ranges')}`;
  const html = `      <section aria-labelledby="tv-question"><h2 id="tv-question">${escape(tv.question)}</h2>${paragraphs.map(p => `<p>${escape(p)}</p>`).join('')}<p class="spec-source">${refs}</p></section>\n`;
  return { html, vehicle, faq: [tv.question, paragraphs.join(' ')] };
}

const faqEntity = ([name, text]) => ({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}});

export function renderCar(c, cars, template, stats = comparisons(cars)) {
  const { car, inputs } = prepare(c);
  const word = /^(US|CA)(-|$)/i.test(c.markets[0]) ? 'trunk' : 'boot';
  const duplicate = cars.filter(x => label(x) === label(c) && years(x) === years(c)).length > 1;
  const variant = duplicate ? ` — ${c.generation || c.body} [${c.id}]` : '';
  const title = `${label(c)} (${years(c)}) ${word} dimensions: what fits?${variant}`;
  const figures = Object.entries(FIELDS).filter(([k]) => c.cm[k].value !== null).map(([k, [title]]) => `${title.toLowerCase()} ${c.cm[k].value} cm${c.cm[k].estimated ? ' (estimated)' : ''}`);
  const description = `${label(c)} (${years(c)}) ${word}: ${figures.join('; ') || 'measurements not reported'}. Compare TVs, IKEA boxes and appliances using sourced fit estimates.${variant}`;
  const url = ORIGIN + path(c);
  const canonical = ORIGIN + canonicalPath(c);
  const faq = questions(c, car, word);
  const tv = canonical === url && tvQuestion(c, car);
  const allQuestions = tv ? [tv.faq, ...faq] : faq;
  // Neighbours in the sorted list, both sides and wrapping round, so every car is linked from its
  // siblings (same make, then same body) instead of every page pointing at the same first few.
  const around = (group, n) => {
    const i = group.findIndex(x => x.id === c.id);
    const out = [];
    for (let k = 1; out.length < n && k < group.length; k++)
      for (const j of [i + k, i - k]) { const x = group[(j % group.length + group.length) % group.length]; if (x.id !== c.id && !out.includes(x) && out.length < n) out.push(x); }
    return out;
  };
  const relatedCars = [...new Set([...around(cars.filter(x => x.make === c.make), 4), ...around(cars.filter(x => x.body === c.body), 8)])].slice(0, 8);
  const values = { summary: summary(c, stats), title, description, canonical, url, name: label(c), years: years(c), generation: c.generation || c.body, word, id: c.id };
  const raw = {
    specs: measured(c), inputs,
    readout: escape(car.readout), rows: fm.carRowsHtml(car, true, 'cm'),
    carJson: json(car),
    applicationJson: json({'@context':'https://schema.org', '@type':'WebApplication', name:title, description, url, applicationCategory:'UtilitiesApplication', operatingSystem:'Web', isAccessibleForFree:true}),
    breadcrumbJson: json({'@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:[['Will It Fit','/willitfit/'], ['All cars','/willitfit/cars/'], [label(c),path(c)]].map(([name,p],i) => ({'@type':'ListItem',position:i+1,name,item:ORIGIN+p}))}),
    tvQuestion: tv?.html || '',
    faqJson: json({'@context':'https://schema.org', '@type':'FAQPage', mainEntity:allQuestions.map(faqEntity)}),
    faq: faq.map(([q,a]) => `<h3>${escape(q)}</h3><p>${escape(a)}</p>`).join('\n'),
    related: [...relatedCars.map(x => `<li>${link(canonicalPath(x), `${label(x)} (${years(x)})`)}</li>`), ...guides.map(g => `<li>${link(`/willitfit/${g}-in-car/`, `${g.toUpperCase()} in car guide`)}</li>`), '<li><a href="/willitfit/cars/">Browse all cars</a></li>'].join('\n')
  };
  return template.replace(/{{(\w+)}}/g, (_, key) => {
    if (key in raw) return raw[key];
    if (!(key in values)) throw Error(`Unknown template token: ${key}`);
    return escape(values[key]);
  });
}
function block(html, content, before, tag = 'wif-car-pages') {
  const START = `<!-- ${tag}:start -->`;
  const END = `<!-- ${tag}:end -->`;
  const region = `${START}\n${content}\n${END}`;
  if (html.includes(START)) return html.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => region);
  if (!html.includes(before)) throw Error(`Missing insertion point ${before}`);
  return html.replace(before, () => `${region}\n${before}`);
}
// Keep the collector vehicle separate from the curated guide’s reference trim and table.
function curatedTv(html, c) {
  if (!c && !html.includes('<!-- wif-tv:start -->')) return html;
  let tv;
  if (c) {
    const { car, inputs } = prepare(c);
    tv = tvQuestion(c, car);
    const content = `    <section class="panel">
${tv.html}      <h3 id="calculation-inputs">TV calculation inputs for the ${escape(tv.vehicle)}</h3>
      ${inputs}
    </section>`;
    html = block(html, content, '    <section class="faq-section"', 'wif-tv');
  } else {
    html = html.replace(/<!-- wif-tv:start -->[\s\S]*?<!-- wif-tv:end -->\n/, '');
  }
  let updated = false;
  html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (script, raw) => {
    const schema = JSON.parse(raw);
    if (schema['@type'] !== 'FAQPage') return script;
    schema.mainEntity = schema.mainEntity.filter(q => q['@id'] !== '#tv-question');
    if (tv) schema.mainEntity.unshift({ '@id': '#tv-question', ...faqEntity(tv.faq) });
    updated = true;
    return script.replace(raw, () => `\n${json(schema, 2)}\n  `);
  });
  if (!updated) throw Error(`${c?.id || 'TV guide'}: missing curated FAQPage`);
  return html;
}
const slugId = x => fold(x).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const BODY_LABELS = { suv: 'SUV', mpv: 'MPV', hatchback: 'Hatchback', sedan: 'Sedan', estate: 'Wagon / Estate', van: 'Van', crossover: 'Crossover', pickup: 'Pickup' };
const bodyLabel = b => BODY_LABELS[String(b || '').toLowerCase()] || String(b || '');
const bodyKind = b => {
  const s = String(b || '').toLowerCase();
  if (/suv|crossover/.test(s)) return 'suv';
  if (/hatch/.test(s)) return 'hatchback';
  if (/sedan/.test(s)) return 'sedan';
  if (/estate|wagon/.test(s)) return 'estate';
  if (/van|mpv|pickup/.test(s)) return 'van';
  return 'other';
};
function cardDims(c) {
  const parts = [];
  const ow = c.cm?.openingWidth?.value, oh = c.cm?.openingHeight?.value;
  if (ow != null && oh != null) parts.push(`${ow} × ${oh} cm opening`);
  else if (ow != null) parts.push(`${ow} cm wide opening`);
  const lDown = c.cm?.floorLengthSeatsDown?.value, lUp = c.cm?.floorLengthSeatsUp?.value;
  if (lDown != null) parts.push(`${lDown} cm folded`);
  else if (lUp != null) parts.push(`${lUp} cm floor`);
  return parts.join(' · ') || bodyLabel(c.body);
}
const DIRECTORY_SCRIPT = `  <script>
  (() => {
    const q = document.getElementById('car-search');
    const chips = [...document.querySelectorAll('[data-body-filter]')];
    const cards = [...document.querySelectorAll('.car-card')];
    const groups = [...document.querySelectorAll('.make-group')];
    const count = document.getElementById('cars-count');
    const empty = document.getElementById('cars-empty');
    if (!q || !cards.length) return;
    const fold = ${fold};
    const search = cards.map(card => fold([
      card.querySelector('.car-card__title').textContent,
      card.querySelector('.car-card__years').textContent,
      card.dataset.generation,
      card.querySelector('.car-card__badge').textContent
    ].join(' ')));
    let body = 'all';
    const apply = () => {
      const needle = fold(q.value.trim());
      let shown = 0;
      for (const [i, card] of cards.entries()) {
        const matchBody = body === 'all' || card.dataset.body === body;
        const matchText = !needle || search[i].includes(needle);
        const ok = matchBody && matchText;
        card.hidden = !ok;
        if (ok) shown++;
      }
      for (const g of groups) g.hidden = !g.querySelector('.car-card:not([hidden])');
      if (count) count.textContent = 'Showing ' + shown + ' of ' + cards.length + ' vehicles';
      if (empty) empty.hidden = shown > 0;
    };
    q.addEventListener('input', apply);
    for (const c of chips) c.addEventListener('click', () => {
      body = c.dataset.bodyFilter;
      for (const x of chips) x.setAttribute('aria-pressed', String(x === c));
      apply();
    });
  })();
  </script>`;
export function build({root = ROOT, today = new Date().toISOString().slice(0, 10), dataDir = join(root, 'willitfit/data/cars'), template = readFileSync(join(ROOT, 'willitfit/cars/_template.html'), 'utf8')} = {}) {
  const cars = readCars(dataDir);
  const out = new Map();
  const stats = comparisons(cars);
  for (const c of cars) out.set(join(root, 'willitfit', path(c).slice('/willitfit/'.length), 'index.html'), renderCar(c, cars, template, stats));
  // Reuse the same editable shell for the directory, replacing only the car-specific main content.
  const sample = cars[0] || { id:'directory', make:'All', model:'cars', years:'directory', body:'compact', markets:['UK'], cm:Object.fromEntries(Object.keys(FIELDS).map(k => [k,{value:null,estimated:false,src:0}])), sources:[] };
  let hub = renderCar(sample, cars, template, stats);
  const mainStart = hub.indexOf('    <!-- car-content:start -->');
  const mainEnd = hub.indexOf('    <!-- car-content:end -->');
  if (mainStart < 0 || mainEnd < 0) throw Error('Template must retain car-content markers');
  const groups = new Map();
  for (const c of cars) {
    const id = slugId(c.make);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(c);
  }
  const makes = [...groups.values()];
  const brandNav = makes.length ? `<nav class="brand-nav" aria-label="Jump to brand">${makes.map(group => {
    const make = group[0].make;
    return `<a class="brand-pill" href="#make-${slugId(make)}">${escape(make)} <span>(${group.length})</span></a>`;
  }).join('')}</nav>` : '';
  const bodyFilters = [
    ['all', 'All'], ['suv', 'SUV'], ['hatchback', 'Hatchback'], ['sedan', 'Sedan'], ['estate', 'Wagon / Estate'], ['van', 'Minivan / Van']
  ].filter(([k]) => k === 'all' || cars.some(c => bodyKind(c.body) === k));
  const toolbar = cars.length ? `<section class="panel cars-toolbar" aria-label="Filter cars"><label for="car-search" class="eyebrow" style="margin:0">Search by make, model, or year</label><input id="car-search" class="cars-search" type="search" placeholder="e.g. Honda CR-V, Subaru, 2024…" autocomplete="off"><div class="cars-filter-row"><div class="chips" role="group" aria-label="Body type">${bodyFilters.map(([k, lbl], i) => `<button type="button" class="chip" data-body-filter="${k}" aria-pressed="${i === 0}">${lbl}</button>`).join('')}</div><p class="cars-count" id="cars-count" aria-live="polite">Showing ${cars.length} of ${cars.length} vehicles</p></div></section>` : '';
  const listing = makes.map(groupCars => {
    const make = groupCars[0].make;
    const cards = groupCars.map(c => `<a class="car-card" href="${escape(canonicalPath(c))}" data-body="${bodyKind(c.body)}" data-generation="${escape(c.generation)}"><div class="car-card__head"><div><span class="car-card__title">${escape(label(c))}</span><span class="car-card__years">${escape(years(c))}</span></div><span class="car-card__badge">${escape(bodyLabel(c.body))}</span></div><p class="car-card__dims">${escape(cardDims(c))}</p></a>`).join('\n');
    return `<section class="panel make-group" id="make-${slugId(make)}"><h2>${escape(make)} <span>(${groupCars.length})</span></h2><div class="cars-grid">${cards}</div></section>`;
  }).join('\n');
  hub = hub.slice(0, mainStart) + `<p class="eyebrow">Will It Fit · Vehicle database</p><h1>Car trunk and boot dimensions</h1><p class="sub">Browse ${cars.length} vehicles with sourced opening widths, floor lengths, and instant 3D cargo fit estimates.</p>${toolbar}${brandNav}${listing || '<p class="panel">New car measurements will appear here as they are collected.</p>'}<p class="panel cars-empty" id="cars-empty" hidden>No matching cars found. Clear your search or switch body filter to see all ${cars.length} vehicles.</p><section class="related-section" aria-labelledby="existing-guides-title"><h2 id="existing-guides-title">Curated popular guides</h2><ul class="related-grid">${[...handmade].map(([name,p]) => `<li>${link(p, handmadeName.get(p) || p)}</li>`).join('')}</ul></section><div class="ctas"><a class="btn" href="https://play.google.com/store/apps/details?id=com.gorisse.thomas.willitfit&amp;referrer=utm_source%3Dweb_seo%26utm_medium%3Dcars" data-ios="Measure in iPhone AR">Measure in Android AR</a></div>\n` + hub.slice(mainEnd);
  hub = hub.replace('<div class="eco-context"><a href="/willitfit/">Will It Fit</a> <span aria-hidden="true">/</span> <a href="/willitfit/cars/">All cars</a></div>', '<div class="eco-context"><a href="/willitfit/">← Back to 3D Fit Simulator</a></div>')
    .replace(/<title>.*?<\/title>/, '<title>Car trunk and boot dimensions — Will It Fit</title>')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, '$1Browse sourced car trunk and boot dimensions, opening widths and fit estimates for TVs, furniture and appliances.')
    .replace(/(<meta property="og:title" content=")[^"]*/g, '$1Car trunk and boot dimensions — Will It Fit')
    .replace(/(<(?:link rel="canonical" href|meta property="og:url" content)=")[^"]*/g, `$1${ORIGIN}/willitfit/cars/`)
    .replace(/  <script>window.WillItFitCar = .*?;<\/script>\n/, '')
    .replace(/  <script type="application\/ld\+json">[\s\S]*?<\/script>\n/g, '')
    .replace('</body>', `${DIRECTORY_SCRIPT}\n</body>`);
  hub = hub.replace('</head>', `<script type="application/ld+json">${json({'@context':'https://schema.org','@type':'CollectionPage', name:'Car trunk and boot dimensions', url:ORIGIN+'/willitfit/cars/'})}</script>\n<script type="application/ld+json">${json({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Will It Fit',item:ORIGIN+'/willitfit/'},{'@type':'ListItem',position:2,name:'All cars',item:ORIGIN+'/willitfit/cars/'}]})}</script>\n</head>`);
  out.set(join(root, 'willitfit/cars/index.html'), hub);
  const home = join(root, 'willitfit/index.html');
  out.set(home, block(readFileSync(home,'utf8'), '<p><a href="/willitfit/cars/">Browse all car trunk and boot dimensions</a></p>', '<footer'));
  for (const d of readdirSync(join(root, 'willitfit')).filter(x => x.endsWith('-in-car'))) {
    const p = join(root, 'willitfit', d, 'index.html');
    out.set(p, block(readFileSync(p,'utf8'), `<p><a href="/willitfit/cars/">See all ${cars.length} cars</a></p>`, '<footer'));
  }
  for (const [model, url] of handmade) {
    const file = join(root, url, 'index.html');
    if (!existsSync(file)) continue;
    const siblings = cars.filter(c => slug(label(c)) === model && canonicalPath(c) !== url);
    const links = siblings.map(c => link(canonicalPath(c), `${label(c)} (${years(c)})`));
    links.push(link('/willitfit/cars/', 'Browse all cars'));
    const html = block(readFileSync(file, 'utf8'), links.map(a => `        <li>${a}</li>`).join('\n'), '      </ul>');
    const signal = cars.find(c => tvQuestions[c.id] && canonicalPath(c) === url);
    out.set(file, curatedTv(html, signal));
  }

  const sitemap = join(root, 'sitemap.xml');
  const xml = readFileSync(sitemap, 'utf8');
  // Keep the published date across rebuilds and fresh checkouts. A source read
  // alone doesn't change the page, while a template or peer comparison can.
  const dates = new Map();
  const updated = xml.replace(/(<loc>([^<]+)<\/loc>\s*<lastmod>)([\d-]+)/g, (_, prefix, url, date) => {
    const file = join(root, new URL(url).pathname, 'index.html');
    const changed = out.has(file) && (!existsSync(file) || readFileSync(file, 'utf8') !== out.get(file));
    dates.set(url, changed ? today : date);
    return prefix + dates.get(url);
  });
  const entry = p => `  <url><loc>${ORIGIN}${p}</loc><lastmod>${dates.get(ORIGIN + p) || today}</lastmod></url>`;
  const own = cars.filter(c => canonicalPath(c) === path(c));
  const entries = [entry('/willitfit/cars/'), ...own.map(c => entry(path(c)))];
  out.set(sitemap, block(updated, entries.join('\n'), '</urlset>'));
  return out;
}
export function generate(options = {}, write = false) {
  const stale = [];
  for (const [p, content] of build(options)) {
    if (existsSync(p) && readFileSync(p,'utf8') === content) continue;
    stale.push(p);
    if (write) { mkdirSync(dirname(p), {recursive:true}); writeFileSync(p, content); }
  }
  return stale;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write');
  try {
    const stale = generate({}, write);
    console.log(stale.length ? `${write ? 'Wrote' : 'Stale'}: ${stale.map(p => p.slice(ROOT.length+1)).join(', ')}` : 'Car pages match the data.');
    if (stale.length && !write) process.exitCode = 1;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
