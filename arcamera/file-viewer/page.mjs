import {
  formatCount,
  formatDimension,
  formatFileSize,
  formatMeasure,
} from './format.mjs';

const $ = (id) => document.getElementById(id);

const app = $('viewer-app');
const canvas = $('cv');
const overlaySvg = $('dimensions-overlay');
const stageCard = $('stage-card');
const stageLoading = $('stage-loading');
const stageLoadingText = $('stage-loading-text');
const fileInput = $('file');

const errors = {
  unsupported:
    'This file format or one of its features is not supported here. Try STL, 3MF, OBJ, GLB, glTF, PLY or a ZIP containing one.',
  invalid:
    'This file could not be read as a valid 3D model. It may be damaged or incomplete.',
  empty: 'No complete 3D triangles or supported models were found in this file.',
  limit:
    'This file is too large or complex to open safely inside a browser tab.',
  archive:
    'This ZIP archive is damaged, encrypted, or uses an unsupported ZIP format.',
  'missing-resource':
    'A required external resource is missing. Try a self-contained GLB or a ZIP containing all model files.',
  compression: 'The compressed mesh inside this file could not be decoded.',
  timeout:
    'Opening or exporting this model took too long. Try a smaller file.',
  render:
    'WebGL could not start on this device. Check that hardware acceleration or WebGL is enabled in your browser.',
  io: 'The file could not be read or saved locally.',
};

const notices = {
  'partial-stl':
    'Some STL data was truncated or the triangle count did not match. All complete readable triangles are shown.',
  'missing-texture':
    'One or more texture or material files could not be loaded.',
  'unsupported-material':
    'Some advanced material properties are not shown in this browser preview.',
  'unsupported-primitive': 'Some non-triangle geometry was skipped.',
  'static-pose': 'Animated models are shown in their static mesh pose.',
};

const stages = {
  read: 'Reading file locally…',
  parse: 'Reading model geometry…',
  preview: 'Preparing 3D preview…',
  render: 'Rendering model…',
  export: 'Preparing file…',
};

const SAMPLES = {
  cactus: {
    url: '/arcamera/glb-obj-stl-viewer/sample-cactus.3mf',
    name: 'sample-cactus.3mf',
    format: '3MF',
    loading: 'Loading three-color cactus 3MF…',
  },
  bearing: {
    url: '/arcamera/glb-obj-stl-viewer/bearing-mount-608.stl',
    name: 'bearing-mount-608.stl',
    format: 'STL',
    loading: 'Loading 608 bearing mount STL…',
  },
};

let viewer = null;
let viewerPromise = null;
let isSample = false;
let activeSampleKey = '';
let countSave = null;
let fileSize = 0;
let requestId = 0;
let displayName = '';
let archiveName = '';
let displayUnit = 'mm';
let showOverlay = true;
let dragDepth = 0;

function setState(next) {
  app.dataset.state = next;
  stageLoading.hidden = next !== 'loading';
}

async function ensureViewer() {
  if (viewer) return viewer;
  if (!viewerPromise) {
    viewerPromise = Promise.all([
      import('./index.mjs'),
      import('./count.mjs'),
    ]).then(([{ FileViewer }, { countViewer }]) => {
      const instance = new FileViewer(canvas);
      countSave = countViewer(instance, () => isSample);
      bindViewerEvents(instance);
      viewer = instance;
      return instance;
    });
  }
  return viewerPromise;
}

function setControlsDisabled(disabled) {
  for (const id of [
    'zoom-in',
    'zoom-out',
    'reset-btn',
    'save-stl',
    'save-glb',
    'ar-save-glb',
  ]) {
    const el = $(id);
    if (el) el.disabled = disabled;
  }
}

function updateSourceUnitButtons(activeUnit) {
  document.querySelectorAll('[data-source-unit]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.sourceUnit === activeUnit));
  });
}

function updateDisplayUnitButtons() {
  document.querySelectorAll('[data-display-unit]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.displayUnit === displayUnit));
  });
}

function displayDimensions() {
  if (!viewer) return;
  const d = viewer.dimensions(displayUnit);
  if (!d) return;
  for (const [id, value] of [
    ['dim-x', d.width],
    ['dim-z', d.depth],
    ['dim-y', d.height],
  ]) {
    const label = formatMeasure(value, displayUnit);
    $(id).textContent = label;
    $(id).classList.toggle('is-long', label.length > 8);
  }
  renderOverlay();
}

function lockSource(locked) {
  $('archive-choices').disabled = locked;
  document.querySelectorAll('[data-source-unit]').forEach((b) => {
    b.disabled = locked;
  });
}

function resetInspector() {
  setControlsDisabled(true);
  lockSource(false); // a save may have been under way
  $('notices').replaceChildren();
  $('archive-bar').hidden = true;
  $('unit-row').hidden = true;
  $('known-unit').hidden = true;
  $('known-unit').textContent = '';
  $('status').textContent = '';
  for (const id of ['dim-x', 'dim-y', 'dim-z', 'triangles', 'size']) {
    $(id).textContent = '—';
  }
  overlaySvg.replaceChildren();
}

function bindViewerEvents(instance) {
  instance.addEventListener('progress', (e) => {
    const label = stages[e.detail.stage] || 'Working…';
    stageLoadingText.textContent = label;
    $('status').textContent = label;
  });

  instance.addEventListener('choice', (e) => {
    const list = $('choice-list');
    list.replaceChildren();
    const count = e.detail.choices.length;
    $('choice-title').textContent =
      archiveName || 'Choose a model from the archive';
    $('choice-subtitle').textContent =
      count + ' supported 3D models found in this ZIP. Tap one to inspect it.';

    const select = $('archive-choices');
    select.replaceChildren();

    for (const entryPath of e.detail.choices) {
      const parts = entryPath.split('/');
      const base = parts.at(-1) || entryPath;
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
      const ext = (base.split('.').pop() || '').toUpperCase();

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-item';
      const textWrap = document.createElement('span');
      textWrap.className = 'choice-item-text';
      const nameEl = document.createElement('span');
      nameEl.className = 'choice-item-name';
      nameEl.textContent = base;
      textWrap.append(nameEl);
      if (folder) {
        const pathEl = document.createElement('span');
        pathEl.className = 'choice-item-path';
        pathEl.textContent = folder;
        textWrap.append(pathEl);
      }
      const extEl = document.createElement('span');
      extEl.className = 'choice-item-ext';
      extEl.textContent = ext;
      btn.append(textWrap, extEl);
      btn.onclick = () => openArchiveChoice(entryPath);
      list.append(btn);

      select.append(new Option(entryPath, entryPath));
    }

    $('file-format').textContent = 'ZIP';
    $('model-name').textContent = archiveName || 'Archive';
    setState('choice');
  });

  instance.addEventListener('notice', (e) => {
    const { code, drawn, triangles } = e.detail;
    const message =
      code === 'reduced-preview'
        ? 'Preview shows ' +
          formatCount(drawn) +
          ' of ' +
          formatCount(triangles) +
          ' triangles for smooth orbiting. Dimensions and saved files use all triangles.'
        : notices[code];
    if (!message) return;
    const li = document.createElement('li');
    li.textContent = message;
    $('notices').append(li);
  });

  instance.addEventListener('error', (e) => {
    const msg = errors[e.detail.code] || errors.invalid;
    if (e.detail.operation === 'save') {
      $('status').textContent = msg;
      return;
    }
    $('error-title').textContent = displayName
      ? 'Could not open ' + displayName
      : 'Could not open this file';
    $('error-message').textContent = msg;
    setControlsDisabled(true);
    setState('error');
  });

  instance.addEventListener('ready', (e) => {
    const info = e.detail;
    displayName = info.name.split('/').at(-1) || displayName;
    $('model-name').textContent = displayName;
    $('file-format').textContent = info.format;
    $('triangles').textContent = formatCount(info.triangles);
    $('size').textContent = formatFileSize(fileSize);

    if (info.unitKnown) {
      $('unit-row').hidden = true;
      $('known-unit').hidden = false;
      $('known-unit').textContent =
        'Unit declared in ' + info.format + ' file: ' + info.unit + '.';
    } else {
      $('unit-row').hidden = false;
      $('known-unit').hidden = true;
      $('unit-row-hint').textContent = info.format + ' has no built-in unit';
      updateSourceUnitButtons(info.unit || 'mm');
    }

    if (instance.choices && instance.choices.length > 1) {
      $('archive-bar').hidden = false;
      $('archive-choices').value = info.name;
    } else {
      $('archive-bar').hidden = true;
    }

    const switchRow = $('sample-switch-row');
    if (switchRow) {
      switchRow.hidden = !isSample;
      switchRow.querySelectorAll('[data-open-sample]').forEach((btn) => {
        btn.setAttribute(
          'aria-pressed',
          String(btn.dataset.openSample === activeSampleKey),
        );
      });
    }

    $('status').textContent = 'Opened locally in your browser.';
    setControlsDisabled(false);
    setState('ready');
    displayDimensions();
  });

  instance.addEventListener('dimensions', displayDimensions);
  instance.addEventListener('frame', renderOverlay);
}

async function openFile(file) {
  if (!file) return;
  const id = ++requestId;
  isSample = false;
  activeSampleKey = '';
  fileSize = file.size;
  displayName = file.name;
  archiveName = file.name;
  stageCard.classList.remove('has-interacted');
  resetInspector();
  $('model-name').textContent = file.name;
  $('file-format').textContent = (file.name.split('.').pop() || '3D').toUpperCase();
  stageLoadingText.textContent = 'Reading file locally…';
  setState('loading');

  try {
    const instance = await ensureViewer();
    if (id !== requestId) return;
    instance.open(file);
  } catch {
    if (id !== requestId) return;
    $('error-title').textContent = 'Could not start the 3D viewer';
    $('error-message').textContent = errors.io;
    setState('error');
  }
}

function openArchiveChoice(entryPath) {
  if (!viewer) return;
  requestId++;
  displayName = entryPath.split('/').at(-1) || entryPath;
  stageCard.classList.remove('has-interacted');
  resetInspector();
  $('model-name').textContent = displayName;
  $('file-format').textContent = (displayName.split('.').pop() || '3D').toUpperCase();
  stageLoadingText.textContent = 'Reading model from archive…';
  setState('loading');
  viewer.choose(entryPath);
}

async function openSample(key = 'bearing') {
  const sample = SAMPLES[key] || SAMPLES.bearing;
  const id = ++requestId;
  viewer?.cancel(); // or the file being read would appear as the sample
  isSample = true;
  activeSampleKey = key in SAMPLES ? key : 'bearing';
  displayName = sample.name;
  archiveName = sample.name;
  stageCard.classList.remove('has-interacted');
  resetInspector();
  $('model-name').textContent = sample.name;
  $('file-format').textContent = sample.format;
  stageLoadingText.textContent = sample.loading;
  setState('loading');

  try {
    const [instance, response] = await Promise.all([
      ensureViewer(),
      fetch(sample.url),
    ]);
    if (!response.ok) throw new Error('sample');
    const blob = await response.blob();
    if (id !== requestId) return;
    fileSize = blob.size;
    instance.open(new File([blob], sample.name));
  } catch {
    if (id !== requestId) return;
    $('error-title').textContent = 'Sample could not be loaded';
    $('error-message').textContent =
      'Try opening a local 3D file from your device instead.';
    setState('error');
  }
}

/* Architectural SVG dimension overlay — exterior silhouette brackets + pill labels */
function svgEl(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const AXIS_PREFIX = { width: 'W', depth: 'D', height: 'H' };

function renderOverlay() {
  overlaySvg.replaceChildren();
  if (!showOverlay || !viewer) return;

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;

  overlaySvg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const lines = viewer.dimensionLines(displayUnit);
  const placedBoxes = [];

  // Safe interior zone so pills never collide with top HUD or bottom zoom controls.
  const padX = 8;
  const padTop = 54;
  const padBottom = 48;

  for (const line of lines) {
    const { start: a, end: b, outward, value, axis } = line;
    if (!a?.visible || !b?.visible) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 18) continue;

    const nx = outward ? outward.x : -dy / len;
    const ny = outward ? outward.y : dx / len;
    const offset = 11;

    const x1 = a.x + nx * offset;
    const y1 = a.y + ny * offset;
    const x2 = b.x + nx * offset;
    const y2 = b.y + ny * offset;

    // Witness extension ticks from bounding-box corners
    overlaySvg.append(
      svgEl('line', {
        x1: a.x + nx * 3,
        y1: a.y + ny * 3,
        x2: x1 + nx * 3,
        y2: y1 + ny * 3,
        stroke: 'var(--stage-dim-tick)',
        'stroke-width': 1,
      }),
      svgEl('line', {
        x1: b.x + nx * 3,
        y1: b.y + ny * 3,
        x2: x2 + nx * 3,
        y2: y2 + ny * 3,
        stroke: 'var(--stage-dim-tick)',
        'stroke-width': 1,
      }),
      svgEl('line', {
        x1,
        y1,
        x2,
        y2,
        stroke: 'var(--stage-dim-line)',
        'stroke-width': 1.25,
        'stroke-linecap': 'round',
      }),
    );

    // Subtle end-cap ticks perpendicular to the dimension line
    const ux = dx / len;
    const uy = dy / len;
    for (const [ex, ey] of [
      [x1, y1],
      [x2, y2],
    ]) {
      overlaySvg.append(
        svgEl('line', {
          x1: ex - nx * 3.5,
          y1: ey - ny * 3.5,
          x2: ex + nx * 3.5,
          y2: ey + ny * 3.5,
          stroke: 'var(--stage-dim-line)',
          'stroke-width': 1.25,
          'stroke-linecap': 'round',
        }),
      );
      overlaySvg.append(
        svgEl('circle', {
          cx: ex + (ex === x1 ? ux : -ux) * 0.5,
          cy: ey + (ex === x1 ? uy : -uy) * 0.5,
          r: 1.5,
          fill: 'var(--brand)',
        }),
      );
    }

    const labelText =
      AXIS_PREFIX[axis] + ' ' + formatDimension(value) + ' ' + displayUnit;
    const pillH = 20;
    const pillW = Math.max(52, Math.ceil(labelText.length * 6.4 + 12));

    // Push the entire pill strictly outside the dimension line using projected half-extent.
    const halfProj = Math.abs(nx) * (pillW / 2) + Math.abs(ny) * (pillH / 2);
    const gap = 6;
    const cx = (x1 + x2) / 2 + nx * (halfProj + gap);
    const cy = (y1 + y2) / 2 + ny * (halfProj + gap);
    let rx = Math.max(padX, Math.min(w - pillW - padX, cx - pillW / 2));
    let ry = cy - pillH / 2;

    // On narrow phones, if the height pill gets clamped back across its vertical line onto the model,
    // dock it cleanly above the top tick of the height line in the open sky.
    if (
      axis === 'height' &&
      ((nx > 0 && rx < x1 + 2) || (nx < 0 && rx + pillW > x1 - 2))
    ) {
      rx = Math.max(padX, Math.min(w - pillW - padX, x1 - pillW / 2));
      ry = Math.min(y1, y2) - pillH - 7;
    }

    const bottomPad = rx + pillW > w - 150 ? 66 : 44;
    ry = Math.max(padTop, Math.min(h - pillH - bottomPad, ry));

    // Avoid pill-to-pill overlap at steep angles by nudging vertically
    for (let tries = 0; tries < 4; tries++) {
      const hit = placedBoxes.find(
        (box) =>
          rx < box.x + box.w + 4 &&
          rx + pillW + 4 > box.x &&
          ry < box.y + box.h + 4 &&
          ry + pillH + 4 > box.y,
      );
      if (!hit) break;
      const shiftDown = ry >= hit.y ? hit.y + hit.h + 5 : hit.y - pillH - 5;
      ry = Math.max(padTop, Math.min(h - pillH - bottomPad, shiftDown));
    }
    placedBoxes.push({ x: rx, y: ry, w: pillW, h: pillH });

    const g = svgEl('g', {});
    g.append(
      svgEl('rect', {
        x: rx,
        y: ry,
        width: pillW,
        height: pillH,
        rx: 6,
        fill: 'var(--stage-pill-bg)',
        stroke: 'var(--stage-pill-border)',
        'stroke-width': 1,
      }),
    );
    const textNode = svgEl('text', {
      x: rx + pillW / 2,
      y: ry + pillH / 2 + 0.5,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 10.5,
      'font-weight': 600,
      'font-family': 'var(--font-code)',
      fill: 'var(--stage-pill-text)',
    });
    textNode.textContent = labelText;
    g.append(textNode);
    overlaySvg.append(g);
  }
}

async function save(formatName) {
  if (!viewer) return;
  setControlsDisabled(true);
  lockSource(true);

  const id = requestId;
  $('status').textContent =
    formatName === 'glb'
      ? 'Saving GLB at current scale…'
      : 'Saving binary STL in millimeters…';

  try {
    const blob = await viewer.save(formatName);
    if (id !== requestId) return;
    countSave?.(formatName);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const stem = (displayName || 'model').replace(/\.[^.]*$/, '') || 'model';
    link.download = stem + '.' + formatName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    $('status').textContent =
      formatName === 'glb'
        ? 'GLB saved locally (' + formatFileSize(blob.size) + '). Ready for 3D AR Viewer.'
        : 'STL saved locally (' + formatFileSize(blob.size) + ', millimeters).';
  } catch (error) {
    if (id === requestId) {
      $('status').textContent =
        errors[error.message] || 'Could not save this model.';
    }
  } finally {
    if (id === requestId && viewer?.worker) {
      setControlsDisabled(false);
      lockSource(false);
    }
  }
}

/* Wire up UI controls */
// Android knows no type for .stl or .3mf: with a filter, its picker greys them out.
if (/Android/i.test(navigator.userAgent)) fileInput.removeAttribute('accept');
fileInput.onchange = (e) => {
  const picked = e.target.files?.[0];
  e.target.value = '';
  if (picked) openFile(picked);
};

for (const id of ['open-another', 'error-open-another']) {
  const el = $(id);
  if (el) el.onclick = () => fileInput.click();
}

for (const btn of document.querySelectorAll('[data-open-sample]')) {
  btn.onclick = () => openSample(btn.dataset.openSample || 'bearing');
}

$('archive-choices').onchange = (e) => {
  if (e.target.value) openArchiveChoice(e.target.value);
};

document.querySelectorAll('[data-source-unit]').forEach((btn) => {
  btn.onclick = () => {
    if (!viewer) return;
    const unit = btn.dataset.sourceUnit;
    updateSourceUnitButtons(unit);
    viewer.setUnit(unit);
  };
});

document.querySelectorAll('[data-display-unit]').forEach((btn) => {
  btn.onclick = () => {
    displayUnit = btn.dataset.displayUnit;
    updateDisplayUnitButtons();
    displayDimensions();
  };
});

$('toggle-overlay').onclick = () => {
  showOverlay = !showOverlay;
  $('toggle-overlay').setAttribute('aria-pressed', String(showOverlay));
  renderOverlay();
};

$('zoom-in').onclick = () => viewer?.zoom(0.8);
$('zoom-out').onclick = () => viewer?.zoom(1.25);
$('reset-btn').onclick = () => viewer?.reset();

$('save-stl').onclick = () => save('stl');
$('save-glb').onclick = () => save('glb');
$('ar-save-glb').onclick = () => save('glb');

canvas.addEventListener(
  'pointerdown',
  () => {
    stageCard.classList.add('has-interacted');
  },
  { passive: true },
);

/* Local drop zone + full-window drag-and-drop so dropping a second file works anywhere */
const dropLabel = $('drop');
const dropVeil = $('window-drop-veil');

dropLabel.ondragover = (e) => {
  e.preventDefault();
  dropLabel.classList.add('is-drag');
};
dropLabel.ondragleave = () => dropLabel.classList.remove('is-drag');
dropLabel.ondrop = (e) => {
  e.preventDefault();
  dropLabel.classList.remove('is-drag');
  dragDepth = 0;
  dropVeil.hidden = true;
  const dropped = e.dataTransfer?.files?.[0];
  if (dropped) openFile(dropped);
};

window.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  dragDepth++;
  dropVeil.hidden = false;
});
window.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropVeil.hidden = true;
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropVeil.hidden = true;
  if (e.target.closest?.('#drop')) return;
  const dropped = e.dataTransfer?.files?.[0];
  if (dropped) openFile(dropped);
});

/* Re-render SVG overlay when theme switches so pill colors stay crisp */
document.addEventListener('eco:themechange', () => {
  if (showOverlay && viewer) renderOverlay();
});
