import { FileViewer } from './index.mjs';

const $ = (id) => document.getElementById(id);
const viewer = new FileViewer($('cv'));
const controls = ['zoom-in', 'zoom-out', 'reset-btn', 'save-stl', 'save-glb'];
const errors = {
  unsupported: 'This file or one of its features is not supported.',
  invalid: 'The model could not be read. The file may be damaged.',
  empty: 'No complete triangles or supported models were found in this file.',
  limit: 'This file is too large or complex to open safely in this browser.',
  archive: 'The ZIP archive is damaged or uses an unsupported ZIP format.',
  'missing-resource':
    'A required model resource is missing. Try a self-contained GLB or ZIP with all its files.',
  compression: 'The compressed model could not be decoded.',
  timeout: 'Opening or saving this model took too long. Try a smaller file.',
  render: 'The 3D preview could not start. Try a browser with WebGL enabled.',
  io: 'The file could not be read or saved.',
};
const notices = {
  'partial-stl':
    'Some STL data is missing or the triangle count is inconsistent. Complete readable triangles are shown.',
  'missing-texture': 'Some textures or material files could not be loaded.',
  'unsupported-material': 'Some advanced material features are unavailable.',
  'unsupported-primitive': 'Some non-triangle geometry was skipped.',
  'static-pose': 'The model is shown in its static mesh pose.',
};
const stages = {
  read: 'Reading file locally…',
  parse: 'Reading model geometry…',
  preview: 'Preparing preview…',
  render: 'Rendering model…',
  export: 'Preparing download…',
};
let fileSize = 0,
  request = 0,
  displayName = '';
function format(value) {
  return new Intl.NumberFormat(undefined, {
    maximumSignificantDigits: 5,
  }).format(value);
}
function displayDimensions() {
  const d = viewer.dimensions();
  if (!d) return;
  $('dim-x').textContent = format(d.width) + ' mm';
  $('dim-y').textContent = format(d.height) + ' mm';
  $('dim-z').textContent = format(d.depth) + ' mm';
  overlay();
}
function resetUI() {
  controls.forEach((id) => ($(id).disabled = true));
  $('open-choice').disabled = $('source-unit').disabled = false;
  $('notices').replaceChildren();
  $('choice-row').hidden = true;
  $('unit-row').hidden = true;
  $('known-unit').textContent = '';
  $('model-name').textContent = 'Model details';
  for (const id of ['dim-x', 'dim-y', 'dim-z', 'triangles', 'size'])
    $(id).textContent = '—';
  $('dimensions-overlay').replaceChildren();
}
function open(file) {
  if (!file) return;
  resetUI();
  fileSize = file.size;
  viewer.open(file);
}
viewer.addEventListener('progress', (e) => {
  $('status').textContent = stages[e.detail.stage];
});
viewer.addEventListener('choice', (e) => {
  $('status').textContent = 'Several models are available.';
  $('choices').replaceChildren(
    ...e.detail.choices.map((name) => new Option(name, name)),
  );
  $('choice-row').hidden = false;
});
$('open-choice').onclick = () => {
  const choice = $('choices').value;
  resetUI();
  viewer.choose(choice);
};
viewer.addEventListener('notice', (e) => {
  const { code, drawn, triangles } = e.detail;
  const message =
    code === 'reduced-preview'
      ? 'Preview shows ' +
        drawn.toLocaleString() +
        ' of ' +
        triangles.toLocaleString() +
        ' triangles. Dimensions and saved files use the complete mesh.'
      : notices[code];
  if (message) {
    const li = document.createElement('li');
    li.textContent = message;
    $('notices').append(li);
  }
});
viewer.addEventListener('error', (e) => {
  $('status').textContent = errors[e.detail.code] || errors.invalid;
  if (e.detail.operation !== 'save')
    controls.forEach((id) => ($(id).disabled = true));
});
viewer.addEventListener('ready', (e) => {
  const info = e.detail;
  displayName = info.name.split('/').at(-1);
  $('model-name').textContent = displayName;
  $('status').textContent = 'Model opened locally.';
  $('triangles').textContent = info.triangles.toLocaleString();
  $('size').textContent =
    fileSize >= 1000000
      ? format(fileSize / 1000000) + ' MB'
      : format(fileSize / 1000) + ' KB';
  $('unit-row').hidden = info.unitKnown;
  $('known-unit').textContent =
    info.format + (info.unitKnown ? ' · Source unit: ' + info.unit : '');
  $('source-unit').value = 'mm';
  $('choice-row').hidden = !viewer.choices;
  controls.forEach((id) => ($(id).disabled = false));
  displayDimensions();
});
viewer.addEventListener('dimensions', displayDimensions);
$('source-unit').onchange = () => viewer.setUnit($('source-unit').value);
$('reset-btn').onclick = () => viewer.reset();
$('zoom-in').onclick = () => viewer.zoom(0.8);
$('zoom-out').onclick = () => viewer.zoom(1.25);
$('show-overlay').onchange = overlay;
viewer.addEventListener('frame', overlay);
function svg(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attributes).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}
function overlay() {
  const container = $('dimensions-overlay');
  container.replaceChildren();
  if (!$('show-overlay').checked) return;
  for (const line of viewer.dimensionLines()) {
    const { start: a, end: b, value, axis } = line;
    if (!a?.visible || !b?.visible || Math.hypot(b.x - a.x, b.y - a.y) < 12)
      continue;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy),
      off = 10;
    const ox = (-dy / length) * off,
      oy = (dx / length) * off;
    const x1 = a.x + ox,
      y1 = a.y + oy,
      x2 = b.x + ox,
      y2 = b.y + oy;
    const color = 'currentColor';
    container.append(
      svg('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 1.4 }),
      svg('line', {
        x1: a.x,
        y1: a.y,
        x2: x1 + ox / 2,
        y2: y1 + oy / 2,
        stroke: color,
        'stroke-width': 1,
      }),
      svg('line', {
        x1: b.x,
        y1: b.y,
        x2: x2 + ox / 2,
        y2: y2 + oy / 2,
        stroke: color,
        'stroke-width': 1,
      }),
    );
    const label = svg('text', {
      x: (x1 + x2) / 2 + ox,
      y: (y1 + y2) / 2 + oy,
      'text-anchor': 'middle',
      'font-size': 11,
      fill: color,
      stroke: 'var(--surface-raised)',
      'stroke-width': 3,
      'paint-order': 'stroke',
    });
    label.textContent = axis[0].toUpperCase() + ' ' + format(value) + ' mm';
    container.append(label);
  }
}
async function save(formatName) {
  $('save-stl').disabled = $('save-glb').disabled = true;
  $('open-choice').disabled = $('source-unit').disabled = true;
  const id = request;
  try {
    const blob = await viewer.save(formatName);
    if (id !== request) return;
    const url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = displayName.replace(/\.[^.]*$/, '') + '.' + formatName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    $('status').textContent = 'Download prepared locally.';
  } catch (error) {
    if (id === request)
      $('status').textContent =
        errors[error.message] || 'Could not save this model.';
  } finally {
    if (id === request && viewer.worker) {
      $('save-stl').disabled = $('save-glb').disabled = false;
      $('open-choice').disabled = $('source-unit').disabled = false;
    }
  }
}
$('save-stl').onclick = () => save('stl');
$('save-glb').onclick = () => save('glb');
$('file').onchange = (e) => {
  request++;
  open(e.target.files[0]);
  e.target.value = '';
};
const drop = $('drop');
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add('drag');
};
drop.ondragleave = () => drop.classList.remove('drag');
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove('drag');
  request++;
  open(e.dataTransfer.files[0]);
};
document.querySelectorAll('[data-sample]').forEach(
  (button) =>
    (button.onclick = async () => {
      const id = ++request,
        key = button.dataset.sample;
      viewer.cancel();
      resetUI();
      $('status').textContent = 'Loading sample…';
      try {
        const path =
          key === 'sheen-chair'
            ? '/assets/sheen-chair.glb'
            : '/assets/hub-2026-media/models/' + key + '.glb';
        const response = await fetch(path);
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (id === request) open(new File([blob], key + '.glb'));
      } catch {
        if (id === request)
          $('status').textContent =
            'Sample unavailable. Choose a local file or try another sample.';
      }
    }),
);
