// The car tables of the Will It Fit guides are computed in the browser by willitfit/fit-matrix.js
// and also written into the HTML, for readers and crawlers without JavaScript. This writes them
// from the same engine (the app's boot check, fit-core.js) so the two never disagree.
//   node tools/wif-tables.mjs          check, exit 1 if a page is stale
//   node tools/wif-tables.mjs --write  rewrite the stale pages
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const WIF = new URL('../willitfit/', import.meta.url).pathname;
const fm = require(join(WIF, 'fit-matrix.js'));
const UNIT = 'cm';

function row(label, dims, verdict, button) {
  return `          <tr><td><strong>${label}</strong></td><td>${dims}</td><td>${fm.pillHtml(verdict, UNIT)}</td><td>${button}</td></tr>`;
}

export function itemPage(html) {
  const cfg = JSON.parse(html.match(/window\.WillItFitMatrixConfig\s*=\s*(\{[\s\S]*?\});/)[1]);
  const selected = cfg.variants[0];
  const mode = cfg.defaultMode || 'flat';
  const dims = selected[mode] || selected;
  const seatsDown = mode !== 'seatsUp';
  const rows = fm.CARS.map(car => row(car.name, fm.fmtDims(seatsDown ? car.lDown : car.lUp, car.w, car.h, UNIT),
    fm.checkBoxInCar(dims, car, seatsDown, mode !== 'upright', fm.isFlatPack(selected)),
    `<button type="button" class="load-3d-btn" data-load-car="${car.id}">3D check</button>`));
  const readout = selected.label + ': ' + fm.fmtItemDims(dims, UNIT) + (selected.note ? ' — ' + selected.note : '');
  return { rows, readout, carCol: seatsDown ? 'Car (rear seats folded)' : 'Car (rear seats up)' };
}

export function carPage(html) {
  const [, carId, seats] = html.match(/data-matrix="car-fit" data-car-id="(\w+)" data-default-seats="(\w+)"/);
  const car = fm.CAR_DETAILS[carId];
  const seatsDown = seats !== 'up';
  const rows = fm.CAR_CHECK_ITEMS.map(item => row(item.label, fm.fmtItemDims(item, UNIT), fm.checkBoxInCar(item, car, seatsDown, true),
    `<button type="button" class="load-3d-btn" data-load-item="${item.id}">Load in 3D</button>`));
  const cargoL = seatsDown ? car.lDown : car.lUp;
  const openWord = carId === 'model3' ? 'boot opening ' : 'tailgate opening ';
  const n = x => String(Math.round(x * 10) / 10);
  const readout = `${car.name} · ${car.trim} (${seatsDown ? 'rear seats folded' : 'rear seats up'}): ${fm.fmtDims(cargoL, car.w, car.h, UNIT)} · ${openWord}${n(car.ow)} × ${n(car.oh)} cm [${car.source}]`;
  return { rows, readout };
}

export function render(html) {
  const t = html.includes('data-matrix="item-in-car"') ? itemPage(html) : carPage(html);
  let out = html.replace(/(<tbody data-matrix-rows>\n)[\s\S]*?(\n {10}<\/tbody>)/, (_, a, b) => a + t.rows.join('\n') + b);
  const text = t.readout.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  out = out.replace(/(<div data-dim-readout[^>]*>)[^<]*(<\/div>)/, (_, a, b) => a + text + b);
  if (t.carCol) out = out.replace(/(<th data-car-col>)[^<]*(<\/th>)/, (_, a, b) => a + t.carCol + b);
  return out;
}

export function pages() {
  return readdirSync(WIF).filter(d => d.endsWith('-in-car') || d.startsWith('will-it-fit-in-'))
    .map(d => join(WIF, d, 'index.html'))
    .filter(p => { try { return /data-matrix="(item-in-car|car-fit)"/.test(readFileSync(p, 'utf8')); } catch { return false; } });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const write = process.argv.includes('--write');
  const stale = [];
  for (const p of pages()) {
    const html = readFileSync(p, 'utf8');
    const out = render(html);
    if (out === html) continue;
    stale.push(p.slice(WIF.length));
    if (write) writeFileSync(p, out);
  }
  console.log(stale.length ? `${write ? 'Rewrote' : 'Stale'}: ${stale.join(', ')}` : 'Car tables match the engine.');
  if (stale.length && !write) process.exit(1);
}
