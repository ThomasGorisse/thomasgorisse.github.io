import { checkDoor, checkHall, checkLift, checkStairs, checkStairsWithLanding, stairsValid, presetDimensions, CM_PER_INCH } from './fit.js';

const form = document.querySelector('[data-checker]');
const mode = form.dataset.checker;
const inputs = [...form.querySelectorAll('[data-size]')];
const unitInputs = [...form.querySelectorAll('[name="unit"]')];
const preset = form.querySelector('#preset');
const title = document.querySelector('#verdict-title');
const margin = document.querySelector('#verdict-margin');
const orientation = document.querySelector('#verdict-carry');
const status = document.querySelector('#verdict');
const widthStatus = document.querySelector('#width-verdict');
const overallStatus = document.querySelector('#overall-verdict');
const appliance = form.dataset.appliance;
const f = Math.fround;
let unit = /^en-US$/i.test(navigator.language || '') ? 'in' : 'cm';
const values = new Map();
const carries = {
  UPRIGHT: mode === 'door' ? 'upright, facing the door' : 'upright, facing ahead',
  UPRIGHT_SIDEWAYS: 'upright, turned sideways',
  ON_ITS_SIDE: 'on its side',
  ON_ITS_SIDE_SIDEWAYS: 'on its side, turned',
  ON_ITS_BACK: 'on its back',
  ON_ITS_BACK_SIDEWAYS: 'on its back, turned',
};
function fieldSideName(id, fallback) {
  const label = form.querySelector(`label[for="${id}"]`);
  if (!label) return fallback;
  const text = (label.textContent || '').split('(')[0].trim().toLowerCase();
  return text || fallback;
}
const sideNames = {
  widthCm: fieldSideName('object-width', 'width'),
  depthCm: fieldSideName('object-depth', 'depth'),
  heightCm: fieldSideName('object-height', 'height'),
};
const axes = {
  UPRIGHT: ['widthCm', 'heightCm'], UPRIGHT_SIDEWAYS: ['depthCm', 'heightCm'],
  ON_ITS_SIDE: ['heightCm', 'widthCm'], ON_ITS_SIDE_SIDEWAYS: ['depthCm', 'widthCm'],
  ON_ITS_BACK: ['widthCm', 'depthCm'], ON_ITS_BACK_SIDEWAYS: ['heightCm', 'depthCm'],
};

function parse(input) {
  const text = input.value.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = f(Number(text));
  const cm = unit === 'in' ? f(number * CM_PER_INCH) : number;
  return Number.isFinite(cm) && cm >= 1 && cm <= 1000 ? cm : null;
}

function fieldNumber(cm) {
  // Keep the underlying Float cm on a toggle; display enough digits to avoid rounding sizes.
  return String(Number((unit === 'in' ? cm / CM_PER_INCH : cm).toFixed(4)));
}

function gapText(cm) {
  // A small miss should never look like an exact fit. One decimal, at least 0.1 if nonzero.
  const raw = Math.abs(cm) / (unit === 'in' ? CM_PER_INCH : 1);
  const rounded = raw === 0 ? 0 : Math.max(0.1, Math.round(raw * 10) / 10);
  return `${rounded} ${unit}`;
}

const FLIGHT_FIELDS = ['space-stair', 'space-stair-headroom', 'space-stair-rise', 'space-stair-going'];
const flightLimits = {
  WIDTH: gap => `${gap} too wide for the stairs`,
  HEADROOM: gap => `${gap} too tall for the stair ceiling, tilted to the slope`,
};

// The app's stairs check (StairsCheck.kt): the object rests on the step noses, tilted to the pitch.
function updateStairWidth(obj) {
  const fields = ['object-width', 'object-depth', 'object-height', ...FLIGHT_FIELDS];
  const present = FLIGHT_FIELDS.every(id => document.getElementById(id));
  const invalid = !present || fields.some(id => values.get(id) === null);
  const stairs = present ? {
    widthCm: values.get('space-stair'), headroomCm: values.get('space-stair-headroom'),
    riseCm: values.get('space-stair-rise'), goingCm: values.get('space-stair-going'), turn: false,
  } : null;
  document.querySelector('#width-title').textContent = 'Stair flight';
  if (invalid || !stairsValid(stairs)) {
    document.querySelector('#width-margin').textContent = invalid
      ? 'Enter the object sizes, the narrowest clear stair width, the headroom and one step.'
      : 'A step is 10 to 30 cm high and 15 to 40 cm deep (about 4 to 11.8 in and 6 to 15.7 in).';
    document.querySelector('#width-carry').textContent = 'The object rests on the step noses, tilted to the slope.';
    return null;
  }
  const w = checkStairs(obj, stairs);
  w.stairs = stairs;
  const [across, up] = axes[w.carry];
  const gap = gapText(w.marginCm);
  document.querySelector('#width-margin').textContent = w.fits
    ? `${gap} to spare · ${w.limit === 'HEADROOM' ? 'headroom' : 'stair width'}`
    : flightLimits[w.limit](gap);
  document.querySelector('#width-carry').textContent = `${w.fits ? 'Carry it' : 'Closest orientation:'} ${carries[w.carry]}, tilted ${Math.round(w.pitchDeg)}° to the slope. Object ${sideNames[across]} across, ${sideNames[up]} up.`;
  return w;
}

// One carry has to clear the whole climb, as in the app's stairs check with a turn: the flight and the
// landing each clearing a different way is not a yes.
const climbLimits = {
  WIDTH: gap => `${gap} too wide for the stairs`,
  LANDING_WIDTH: gap => `${gap} too wide for the landing`,
  HEADROOM: gap => `${gap} too tall for the stair ceiling, tilted to the slope`,
  CEILING: gap => `${gap} too tall for the landing headroom`,
  TURN: gap => `${gap} too long to make the landing turn`,
};
const climbSpare = { WIDTH: 'stair width', LANDING_WIDTH: 'landing width', HEADROOM: 'stair headroom', CEILING: 'landing headroom', TURN: 'landing turn' };

function updateOverallStairs(w, v, obj, space) {
  if (!overallStatus) return;
  const oTitle = document.querySelector('#overall-title');
  const oMargin = document.querySelector('#overall-margin');
  const oDetail = document.querySelector('#overall-detail');
  if (!w || !v) {
    overallStatus.dataset.state = 'empty';
    oTitle.textContent = 'Overall stair verdict';
    oMargin.textContent = 'Enter all object, stair flight, and landing measurements.';
    oDetail.textContent = 'One way of carrying it has to clear both the flight and the landing.';
    return;
  }
  const climb = checkStairsWithLanding(obj, w.stairs, { widthCm: space.widthCm, turnWidthCm: space.turnWidthCm, ceilingCm: space.ceilingCm });
  const [across, up] = axes[climb.carry];
  const carried = `${carries[climb.carry]}, tilted ${Math.round(climb.pitchDeg)}° on the flight. Object ${sideNames[across]} across, ${sideNames[up]} up.`;
  if (climb.fits) {
    overallStatus.dataset.state = climb.isTight ? 'tight' : 'yes';
    oTitle.textContent = climb.isTight ? "Yes, but it's a tight fit" : 'Yes, it clears both stairs and landing';
    oMargin.textContent = `${gapText(climb.marginCm)} to spare · ${climbSpare[climb.limit]}, carried the same way up the flight and round the turn.`;
    oDetail.textContent = `Carry it ${carried} Getting it into position and turning it on the landing are not simulated.`;
    return;
  }
  if (w.fits && v.fits) {
    overallStatus.dataset.state = 'no';
    oTitle.textContent = 'No, not carried one way';
    oMargin.textContent = `The flight and the landing each clear a different way, but no single way clears both: ${climbLimits[climb.limit](gapText(climb.marginCm))}.`;
    oDetail.textContent = `Closest: ${carried}`;
    return;
  }
  if (!w.fits && !v.fits) {
    overallStatus.dataset.state = 'no';
    oTitle.textContent = "No, it won't fit up these stairs";
    oMargin.textContent = 'Both the stair flight and the 90° landing turn block this size.';
    oDetail.textContent = 'See the exact clearances for both checks below.';
  } else if (!w.fits) {
    overallStatus.dataset.state = 'no';
    oTitle.textContent = w.limit === 'HEADROOM' ? 'No, the stair ceiling is too low' : 'No, the stair flight is too narrow';
    oMargin.textContent = 'The stair flight blocks this size, even though the 90° landing turn clears.';
    oDetail.textContent = 'Both checks below must pass for the object to go upstairs.';
  } else if (!v.fits) {
    overallStatus.dataset.state = 'no';
    oTitle.textContent = 'No, the landing turn blocks it';
    oMargin.textContent = 'The 90° landing turn blocks this size, even though the stair flight clears.';
    oDetail.textContent = 'Both checks below must pass for the object to go upstairs.';
  }
}

function update() {
  const obj = { widthCm: values.get('object-width'), depthCm: values.get('object-depth'), heightCm: values.get('object-height') };
  const stairW = mode === 'stairs' ? updateStairWidth(obj) : null;
  // Each stair check depends only on its own measurements.
  const invalid = inputs.filter(input => !FLIGHT_FIELDS.includes(input.id) && values.get(input.id) === null);
  for (const input of inputs) input.setAttribute('aria-invalid', String(values.get(input.id) === null));
  if (invalid.length) {
    if (mode === 'stairs') updateOverallStairs(stairW, null);
    if (mode !== 'stairs') status.dataset.state = 'empty';
    title.textContent = mode === 'stairs' ? '90° landing turn' : 'Enter all your measurements';
    margin.textContent = unit === 'cm' ? 'Use a number from 1 to 1,000 cm in every field.'
      : 'Use a size between 1 and 1,000 cm, expressed in inches (about 0.4–393.7 in).';
    orientation.textContent = 'The result updates as you type.';
    return;
  }
  const space = {
    widthCm: values.get('space-width'),
    heightCm: values.get('space-height'),
    turnWidthCm: values.get('space-turn'),
    ceilingCm: values.get('space-ceiling'),
    doorWidthCm: values.get('space-width'),
    doorHeightCm: values.get('space-height'),
    cabinWidthCm: values.get('space-cabin-w'),
    cabinDepthCm: values.get('space-cabin-d'),
    cabinHeightCm: values.get('space-cabin-h'),
  };
  const v = mode === 'door' ? checkDoor(obj, space)
    : mode === 'lift' ? checkLift(obj, space)
    : checkHall(obj, space);
  const nonUprightAppliance = appliance && v.fits && !v.carry.startsWith('UPRIGHT');
  if (mode !== 'stairs') {
    status.dataset.state = !v.fits ? 'no' : v.isTight || nonUprightAppliance ? 'tight' : 'yes';
  }
  title.textContent = mode === 'door'
    ? (!v.fits ? "No, it won't go through" : nonUprightAppliance ? 'Only a non-upright size match' : v.isTight ? "Yes, but it's tight" : 'Yes, it goes through')
    : mode === 'lift'
      ? (!v.fits ? "No, it won't fit in the elevator" : nonUprightAppliance ? 'Only a non-upright size match' : v.isTight ? 'Yes, tight fit in the elevator' : 'Yes, it fits in the elevator')
    : mode === 'stairs'
      ? '90° landing turn'
    : (!v.fits ? "No, it won't make the turn" : v.isTight ? 'Yes, but the turn is tight' : 'Yes, it makes the turn');
  const gap = gapText(v.marginCm);
  const limits = {
    WIDTH: mode === 'stairs' ? 'landing approach width' : 'hallway width',
    TURN: 'the turn',
    CEILING: mode === 'stairs' ? 'landing headroom' : 'ceiling',
    DOOR_WIDTH: 'elevator door width',
    DOOR_HEIGHT: 'elevator door height',
    CABIN_HEIGHT: 'elevator cabin ceiling',
    CABIN_FLOOR: 'elevator cabin floor',
    ENTRY: 'room to get it in through the door',
  };
  const failReasons = {
    WIDTH: `${gap} too wide for the ${mode === 'stairs' ? 'landing approach' : 'hallway'}`,
    TURN: `${gap} too long to make the turn`,
    CEILING: `${gap} too tall for the ${mode === 'stairs' ? 'landing headroom' : 'ceiling'}`,
    DOOR_WIDTH: `${gap} too wide for the elevator door`,
    DOOR_HEIGHT: `${gap} too tall for the elevator door`,
    CABIN_HEIGHT: `${gap} too tall for the elevator cabin`,
    CABIN_FLOOR: `${gap} too long for the elevator floor (even diagonally)`,
    ENTRY: 'It fits inside the cabin, but there is not enough room to get it in through the door',
  };
  margin.textContent = v.fits
    ? `${gap} to spare${mode !== 'door' ? ` · ${limits[v.limit]}` : ''}${v.diagonal ? ` · diagonal (${Math.round(v.angleDeg)}°)` : ''}`
    : mode === 'door' ? `${gap} too big` : failReasons[v.limit];
  const [across, up] = axes[v.carry];
  orientation.textContent = `${appliance || mode === 'stairs' ? 'Geometric orientation:' : v.fits ? 'Carry it' : 'Closest orientation:'} ${carries[v.carry]}. Object ${sideNames[across]} across, ${sideNames[up]} up.`;
  if (mode === 'stairs') updateOverallStairs(stairW, v, obj, space);
}

function renderFields() {
  for (const input of inputs) {
    const cm = values.get(input.id);
    if (cm !== null) input.value = fieldNumber(cm);
  }
  for (const label of form.querySelectorAll('[data-unit]')) label.textContent = unit;
  for (const radio of unitInputs) radio.checked = radio.value === unit;
  update();
}

function applyPreset() {
  if (preset.value === 'custom') return;
  const dims = presetDimensions(preset.value, unit);
  ['object-width', 'object-depth', 'object-height'].forEach((id, i) => values.set(id, dims[i]));
  renderFields();
}

for (const input of inputs) {
  const initial = unit === 'in' ? f(Number(input.dataset.inches) * CM_PER_INCH) : Number(input.value);
  values.set(input.id, initial);
  input.addEventListener('input', () => {
    values.set(input.id, parse(input));
    if (input.id.startsWith('object-')) preset.value = 'custom';
    update();
  });
}
for (const radio of unitInputs) radio.addEventListener('change', () => {
  if (!radio.checked) return;
  // Invalid/incomplete text has no length to convert: clear it when its unit changes.
  for (const input of inputs) if (values.get(input.id) === null) input.value = '';
  unit = radio.value;
  renderFields();
});
preset.addEventListener('change', applyPreset);
for (const btn of document.querySelectorAll('[data-space-preset]')) {
  btn.addEventListener('click', () => {
    const dims = (btn.dataset.spacePreset || '').split('x').map(Number);
    const ids = mode === 'lift'
      ? ['space-width', 'space-height', 'space-cabin-w', 'space-cabin-d', 'space-cabin-h']
      : mode === 'hall'
        ? ['space-width', 'space-turn', 'space-ceiling']
        : ['space-width', 'space-height'];
    if (dims.length !== ids.length || dims.some(n => !Number.isFinite(n))) return;
    ids.forEach((id, i) => {
      values.set(id, dims[i]);
      const el = document.getElementById(id);
      if (el) el.value = fieldNumber(dims[i]);
    });
    for (const other of document.querySelectorAll('[data-space-preset]')) {
      other.setAttribute('aria-pressed', String(other === btn));
    }
    update();
  });
}
// Defensive: even Enter in a field cannot submit sizes or navigate away.
form.addEventListener('submit', event => event.preventDefault());
form.querySelector('.controls').disabled = false;
applyPreset();
