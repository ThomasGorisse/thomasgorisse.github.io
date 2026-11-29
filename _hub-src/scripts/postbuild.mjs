// Moves the built page from /assets/hub-2026/index.html to the site root.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const built = resolve(root, 'assets/hub-2026/index.html');
const html = readFileSync(built, 'utf8');
writeFileSync(resolve(root, 'index.html'), html);
rmSync(built);
console.log('index.html written to site root');
