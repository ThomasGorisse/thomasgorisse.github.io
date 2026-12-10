// The car tables written into the guide pages must be what fit-matrix.js computes in the browser.
// After a change to the engine or the catalogue: node tools/wif-tables.mjs --write
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pages, render } from '../../tools/wif-tables.mjs';

const list = pages();
assert.ok(list.length >= 22, `expected the 22 car table pages, found ${list.length}`);
for (const p of list) {
  const html = readFileSync(p, 'utf8');
  assert.equal(render(html), html, `${p}: static car table is stale, run node tools/wif-tables.mjs --write`);
}
console.log(`PASS ${list.length} static car tables match the engine.`);
