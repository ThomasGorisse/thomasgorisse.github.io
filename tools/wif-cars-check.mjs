#!/usr/bin/env node
// Dependency-free structural and plausibility checks; source accuracy needs human review.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = process.argv[2] ?? fileURLToPath(new URL('../willitfit/data/cars/', import.meta.url));
const bodies = new Set('hatchback sedan estate suv mpv van pickup coupe'.split(' '));
const kinds = new Set('manufacturer press-kit brochure comparator open-data ridc archive'.split(' '));
const fields = {
  // Saloon and coupé boot lids can open under 40 cm above the sill (A6 saloon, Logan, Mustang).
  openingWidth: [40, 200], openingHeight: [20, 200],
  floorLengthSeatsUp: [30, 350], floorLengthSeatsDown: [30, 350],
  // Three-row cars: floor length behind the second row with the third row folded (optional).
  floorLengthSeatsUp5: [30, 350],
  floorWidth: [40, 200], height: [30, 200],
};
const optional = new Set(['floorLengthSeatsUp5']);
let errors = 0;
const fail = (file, message) => { console.error(`${file}: ${message}`); errors++; };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

try {
  const files = (await readdir(dir)).filter(f => f.endsWith('.json')).sort();
  if (!files.length) fail(dir, 'no car JSON files');
  const ids = new Set();
  for (const file of files) {
    let car;
    try { car = JSON.parse(await readFile(path.join(dir, file), 'utf8')); }
    catch (error) { fail(file, `invalid JSON: ${error.message}`); continue; }
    const check = (condition, message) => { if (!condition) fail(file, message); };
    if (!object(car)) { fail(file, 'root must be an object'); continue; }
    check(text(car.id) && /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(car.id), 'invalid kebab-case id');
    check(car.id === file.slice(0, -5), 'id must match filename');
    check(!ids.has(car.id), 'duplicate id'); ids.add(car.id);
    for (const key of ['make', 'model', 'generation', 'years']) check(text(car[key]), `${key} must be nonempty text`);
    check(typeof car.years === 'string' && /^\d{4}[–-]\d{4}$/.test(car.years) &&
      Number(car.years.slice(0, 4)) <= Number(car.years.slice(-4)), 'years must be an inclusive YYYY–YYYY range');
    check(bodies.has(car.body), 'invalid body');
    check(Array.isArray(car.markets) && car.markets.length > 0 && car.markets.every(m => /^[A-Z]{2}$/.test(m)) &&
      new Set(car.markets).size === car.markets.length, 'markets must be unique two-letter country codes');
    for (const key of ['names', 'trunkWord']) {
      check(object(car[key]) && text(car[key]['en-US']), `${key}.en-US is required`);
      if (object(car[key])) for (const [locale, value] of Object.entries(car[key])) {
        check(/^[a-z]{2}-[A-Z]{2}$/.test(locale) && text(value), `invalid ${key} locale/value: ${locale}`);
      }
    }
    check(Array.isArray(car.sources) && car.sources.length > 0, 'sources must be a nonempty array');
    const validSrc = src => Number.isInteger(src) && src >= 0 && src < (car.sources?.length ?? 0);
    if (Array.isArray(car.sources)) for (const [i, source] of car.sources.entries()) {
      if (!object(source)) { fail(file, `sources[${i}] must be an object`); continue; }
      check(text(source.name) && kinds.has(source.kind) && date(source.read), `invalid sources[${i}] name/kind/read`);
      try { check(['https:', 'http:'].includes(new URL(source.url).protocol), `invalid sources[${i}] URL protocol`); }
      catch { fail(file, `invalid sources[${i}] URL`); }
    }
    check(object(car.cm), 'cm must be an object');
    if (object(car.cm)) {
      for (const [key, [min, max]] of Object.entries(fields)) {
        const entry = car.cm[key];
        if (entry === undefined && optional.has(key)) continue;
        if (!object(entry)) { fail(file, `cm.${key} must be an object`); continue; }
        check(entry.value === null || finite(entry.value), `cm.${key}.value must be a finite number or null`);
        if (finite(entry.value)) {
          check(entry.value >= min && entry.value <= max, `cm.${key} outside ${min}–${max} cm`);
          check(Math.abs(entry.value * 10 - Math.round(entry.value * 10)) < 1e-8, `cm.${key} exceeds one decimal`);
          check(typeof entry.estimated === 'boolean', `cm.${key}.estimated is required`);
          check(validSrc(entry.src), `invalid cm.${key}.src`);
          if (entry.estimated) check(text(entry.note), `estimated cm.${key} needs a derivation note`);
        }
        if ('src' in entry) check(validSrc(entry.src), `invalid cm.${key}.src`);
        if ('note' in entry) check(text(entry.note), `invalid cm.${key}.note`);
      }
      for (const key of Object.keys(car.cm)) check(key in fields, `unknown cm field ${key}`);
      const known = key => finite(car.cm[key]?.value);
      check((known('floorLengthSeatsUp') || known('floorLengthSeatsDown')) && known('floorWidth') &&
        (known('openingWidth') || known('openingHeight')), 'insufficient dimensions; record this car in _missing.md');
    }
    check(object(car.volume), 'volume must be an object');
    if (object(car.volume)) {
      for (const key of ['litresSeatsUp', 'cuFtSeatsUp']) {
        const value = car.volume[key];
        check(value === null || (finite(value) && value > 0 && value <= (key === 'litresSeatsUp' ? 10000 : 350)), `invalid volume.${key}`);
      }
      if (finite(car.volume.litresSeatsUp) || finite(car.volume.cuFtSeatsUp) || 'src' in car.volume) {
        check(validSrc(car.volume.src), 'invalid volume.src');
      }
    }
  }
  if (!errors) console.log(`OK: ${files.length} car generation files validated.`);
} catch (error) { fail(dir, error.message); }
if (errors) { console.error(`${errors} error(s).`); process.exitCode = 1; }
