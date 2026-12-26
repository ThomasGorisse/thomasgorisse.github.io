#!/usr/bin/env node
// Coherence guardrail for thomasgorisse.github.io (DESIGN.md & brief-hub-un-seul-style.md).
// Zero external dependencies. Run: node tools/check-coherence.mjs

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);
// Exact link text, so "SceneView" is not satisfied by "SceneView 3D for Shopify".
const hasLinkText = (html, label) => new RegExp('>\\s*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*</a>').test(html);

// 1. Required design-system files
if (!existsSync(join(ROOT, 'DESIGN.md'))) fail('DESIGN.md', 'missing root DESIGN.md copy');
const tokensPath = join(ROOT, 'assets/design-tokens.css');
if (!existsSync(tokensPath)) {
  fail('assets/design-tokens.css', 'missing generated design-tokens.css');
} else {
  const tokens = readFileSync(tokensPath, 'utf8');
  if (!tokens.includes('--page: #EEEBE5')) fail('assets/design-tokens.css', 'expected studio-light default paper #EEEBE5');
  if (!tokens.includes('--brand-armv:')) fail('assets/design-tokens.css', 'missing --brand-armv token');
  if (tokens.includes(': undefined')) fail('assets/design-tokens.css', 'contains undefined token value');
  if (!tokens.includes('--shadow-card:') || !tokens.includes('--shadow-stage:') || !tokens.includes('--motion-fast:')) {
    fail('assets/design-tokens.css', 'missing Design DNA v2 depth/motion tokens');
  }
}

// 2. FitPrint archival & removal check
if (!existsSync(join(ROOT, '_archive/fitprint/index.html'))) {
  fail('_archive/fitprint/index.html', 'archived FitPrint source is missing');
}
const fitprintRedirect = readFileSync(join(ROOT, 'fitprint/index.html'), 'utf8');
if (!/name="robots"\s+content="noindex/i.test(fitprintRedirect)) {
  fail('fitprint/index.html', 'FitPrint redirect must be noindex');
}
if (!/http-equiv="refresh"[^>]*url=\//i.test(fitprintRedirect) || /http-equiv="refresh"[^>]*https?:\/\//i.test(fitprintRedirect)) {
  fail('fitprint/index.html', 'FitPrint must use a relative redirect to /');
}
const appPrivacyRedirect = readFileSync(join(ROOT, 'app/privacy/index.html'), 'utf8');
if (!/http-equiv="refresh"[^>]*url=\/arcamera\/privacy\//i.test(appPrivacyRedirect) || /http-equiv="refresh"[^>]*https?:\/\//i.test(appPrivacyRedirect)) {
  fail('app/privacy/index.html', 'app/privacy must use a relative redirect to /arcamera/privacy/');
}
for (const idxFile of ['sitemap.xml', 'llms.txt']) {
  const txt = readFileSync(join(ROOT, idxFile), 'utf8');
  if (/fitprint/i.test(txt)) fail(idxFile, 'must not reference FitPrint');
}

// Walk published files (skip dotdirs, _*, node_modules, tools)
function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_') || entry.name === 'node_modules' || entry.name === 'tools') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const allFiles = walk(ROOT);
const htmlFiles = allFiles.filter((f) => f.endsWith('.html') && !relative(ROOT, f).startsWith('google'));
const cssFiles = allFiles.filter((f) => f.endsWith('.css') && relative(ROOT, f) !== 'assets/design-tokens.css');

const REDIRECT_ONLY = new Set([
  'arcamera/glb-obj-stl-viewer/index.html',
  'SceneformMaintained/index.html',
  'sceneform-android-sdk/index.html',
  'app/index.html',
  'app/privacy/index.html',
  'fitprint/index.html',
  'willitfit/sofa-through-door/index.html',
]);
const EMBED_ONLY = new Set(['willitfit/embed-boot.html']);

const COLOR_RE = /(?:#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\()/g;
const GRADIENT_TEXT_RE = /(?:-webkit-)?background-clip\s*:\s*text/i;
const ALLOWED_FONTS = new Set([
  'inter', 'intervariable', 'jetbrains mono', 'ui-sans-serif', 'system-ui',
  'sans-serif', 'ui-monospace', 'monospace', 'inherit',
]);
const SUPERLATIVE_RE = /\b(stunning|seamless|seamlessly|next-gen|cutting-edge|unleash|elevate|ultimate|revolutionary|game-changer|world-class|haute couture)\b/gi;
const VERSION_CONTEXT_RE = /\b(?:version|release|armv|3d ar viewer|sceneview|will it fit)\s+\d+\.\d+(?:\.\d+)?\b|\bv\d+\.\d+(?:\.\d+)?\b|\b\d+\.\d+\.\d+\b/gi;

function checkCssContent(rel, css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, 'url()');
  // DESIGN.md v3 permits expressive colours, glows and gradient typography; only font family stays checked.
  for (const m of stripped.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) {
    const raw = m[1].trim();
    if (/^var\(/.test(raw)) continue;
    const families = raw.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '').toLowerCase()).filter(Boolean);
    for (const fam of families) {
      if (fam.startsWith('var(')) continue;
      if (!ALLOWED_FONTS.has(fam)) fail(rel, `disallowed font-family "${fam}"`);
    }
  }
}

for (const file of cssFiles) {
  checkCssContent(relative(ROOT, file), readFileSync(file, 'utf8'));
}

function stripNonVisible(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}

let checkedPages = 0;
for (const file of htmlFiles) {
  const rel = relative(ROOT, file);
  const html = readFileSync(file, 'utf8');

  // Check CSS inside <style> and inline style=""
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const inlineStyles = [...html.matchAll(/\sstyle="([^"]*)"/gi)].map((m) => m[1]).join('\n');
  if (styles) checkCssContent(`${rel} <style>`, styles);
  if (inlineStyles) checkCssContent(`${rel} style=""`, inlineStyles);

  if (REDIRECT_ONLY.has(rel)) {
    if (!/http-equiv="refresh"/i.test(html)) fail(rel, 'expected meta refresh on redirect page');
    continue;
  }
  if (EMBED_ONLY.has(rel)) continue;

  checkedPages++;

  // Must link shared tokens and chrome
  if (!html.includes('/assets/design-tokens.css')) fail(rel, 'missing /assets/design-tokens.css');
  if (!html.includes('/assets/eco/eco.css')) fail(rel, 'missing /assets/eco/eco.css');
  if (!html.includes('/assets/eco/fonts.css')) fail(rel, 'missing /assets/eco/fonts.css');

  // Must not link to FitPrint
  if (/href="[^"]*fitprint/i.test(html)) fail(rel, 'must not link to /fitprint/');

  // Unified header check (4 entries + theme toggle)
  const headerMatch = html.match(/<header class="eco-masthead[\s\S]*?<\/header>/);
  if (!headerMatch) {
    fail(rel, 'missing unified <header class="eco-masthead">');
  } else {
    const hdr = headerMatch[0];
    for (const label of ['SceneView', '3D AR Viewer', 'Will It Fit', 'SceneView 3D for Shopify']) {
      if (!hasLinkText(hdr, label)) fail(rel, `masthead missing "${label}"`);
    }
    if (!hdr.includes('eco-theme')) fail(rel, 'masthead missing theme toggle (.eco-theme)');
  }

  // Unified footer check
  const footerMatch = html.match(/<footer class="eco-footer[\s\S]*?<\/footer>/);
  if (!footerMatch) {
    fail(rel, 'missing unified <footer class="eco-footer">');
  } else {
    const ftr = footerMatch[0];
    for (const label of ['SceneView', '3D AR Viewer', 'Will It Fit', 'SceneView 3D for Shopify', 'Privacy']) {
      if (!hasLinkText(ftr, label)) fail(rel, `footer missing "${label}"`);
    }
  }

  // Visible text checks: hand-typed versions (superlative bans removed per DESIGN.md v3)
  const visible = stripNonVisible(html);

  // Exclude SKU/article codes like #302.758.61 and #002.638.50 and #506.172.41 before version scan
  const visibleNoSku = visible.replace(/#\d+\.\d+\.\d+/g, '');
  const versions = visibleNoSku.match(VERSION_CONTEXT_RE);
  if (versions) fail(rel, `hand-typed version number(s) in visible text: ${[...new Set(versions)].join(', ')}`);

  // Canvas count <= 1
  const canvases = (html.match(/<canvas\b/gi) || []).length;
  if (canvases > 1) fail(rel, `more than one <canvas> (${canvases})`);

  // Vehicle pages: ensure no orphaned duplicate car-specs block
  if (rel.startsWith('willitfit/will-it-fit-in-')) {
    if (html.includes('<span>Seats up length</span>')) {
      fail(rel, 'contains outdated duplicate car-specs block');
    }
  }
}

// Mobile 3D guard checks on 3D loaders
const guardChecks = [
  ['assets/eco/eco.js', 'max-width: 820px'],
  ['arcamera/viewer/loader.js', 'max-width: 820px'],
];
for (const [rel, needle] of guardChecks) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  if (!src.includes(needle)) fail(rel, `missing mobile 3D guard (${needle})`);
}
const hubJsFiles = readdirSync(join(ROOT, 'assets/hub-2026/assets')).filter((f) => f.startsWith('index-') && f.endsWith('.js'));
if (!hubJsFiles.length || !readFileSync(join(ROOT, 'assets/hub-2026/assets', hubJsFiles[0]), 'utf8').includes('max-width: 820px')) {
  fail('assets/hub-2026', 'compiled hub bundle missing mobile 3D guard (max-width: 820px)');
}

if (errors.length) {
  console.error(`FAIL check-coherence (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`PASS check-coherence: ${checkedPages} public pages, ${cssFiles.length} stylesheets, FitPrint archived & redirected, mobile 3D guards verified.`);
