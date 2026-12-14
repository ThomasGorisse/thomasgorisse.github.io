// Use the source fields here. The simulator fills gaps with generic presets.
import matrix from '../willitfit/fit-matrix.js';

const dimensions = {
  openingWidth: ['opening', 'wider', 'narrower', 'width'],
  openingHeight: ['opening', 'taller', 'lower', 'height'],
  floorLengthSeatsUp: ['floor with the seats up', 'longer', 'shorter', 'length'],
  floorLengthSeatsDown: ['floor with the seats folded', 'longer', 'shorter', 'length'],
  floorWidth: ['floor', 'wider', 'narrower', 'width']
};
const bodyNames = { suv: 'SUV', mpv: 'MPV' };
const modelKey = c => (c.make + ' ' + c.model).toLowerCase().replace(/['’]/g, '');
const firstYear = c => parseInt(c.years, 10);
const cm = value => Math.round(Math.abs(value) * 100) / 100 + ' cm';

const size = d => (d.estimated ? 'about ' : '') + cm(d.value);

function medians(group) {
  const result = {};
  for (const key of Object.keys(dimensions)) {
    const values = group.map(c => c.cm[key].value).filter(Number.isFinite).sort((a,b) => a - b);
    if (!values.length) continue;
    const mid = Math.floor(values.length / 2);
    result[key] = { value: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2 };
  }
  return result;
}

export function comparisons(cars) {
  const bodies = new Map(), previous = new Map(), latest = new Map();
  for (const c of [...cars].sort((a,b) => firstYear(a) - firstYear(b))) {
    if (!bodies.has(c.body)) bodies.set(c.body, []);
    bodies.get(c.body).push(c);
    const key = modelKey(c);
    const prev = latest.get(key);
    if (prev && firstYear(prev) < firstYear(c)) previous.set(c.id, prev);
    latest.set(key, c);
  }
  return { previous, byBody: new Map([...bodies].map(([body, group]) => [body, medians(group)])) };
}

function compare(c, baseline, reference) {
  const parts = [];
  for (const keys of [['openingWidth', 'openingHeight'], ['floorLengthSeatsUp', 'floorLengthSeatsDown', 'floorWidth']]) {
    const key = keys.find(k => c.cm[k].value != null && baseline[k]?.value != null);
    if (!key) continue;
    const [noun, greater, smaller, unit] = dimensions[key];
    const delta = c.cm[key].value - baseline[key].value;
    const approx = c.cm[key].estimated || baseline[key].estimated ? 'about ' : '';
    const change = Math.abs(delta) < 0.001 ? 'the same ' + unit : cm(delta) + ' ' + (delta > 0 ? greater : smaller);
    parts.push(`the ${noun} is ${approx}${change}`);
  }
  return parts.length ? `${reference}, ${parts.join(' and ')}.` : '';
}

export function summary(c, { byBody, previous }) {
  const median = byBody.get(c.body);
  const sentences = [];
  if (median) sentences.push(compare(c, median, `Compared with the catalogue median for ${bodyNames[c.body] || c.body} models`));
  const prev = previous.get(c.id);
  if (prev) sentences.push(compare(c, prev.cm, `Relative to the ${prev.years} ${prev.make} ${prev.model}`));
  return sentences.filter(Boolean).join(' ');
}

function clearance(margin, dimension) {
  return (dimension.estimated && margin !== 0 ? 'about ' : '') + cm(margin);
}

function examples(results) {
  // Show the closest match on either side of the threshold if both exist.
  results.sort((a,b) => Math.abs(a.margin) - Math.abs(b.margin));
  const pass = results.find(r => r.margin >= 0);
  const fail = results.find(r => r.margin < 0);
  return pass && fail ? [pass, fail] : results.slice(0, 2);
}

function fitQuestion(c, car) {
  const down = c.cm.floorLengthSeatsDown.value != null;
  const seats = down ? 'with the seats folded' : 'with the seats up';
  const length = down ? c.cm.floorLengthSeatsDown : c.cm.floorLengthSeatsUp;
  const width = c.cm.floorWidth;
  if (length.value == null || width.value == null) return;
  const { openingWidth, openingHeight, height } = c.cm;
  const openingKnown = openingWidth.value != null && openingHeight.value != null;
  if (openingKnown && height.value != null) {
    const limits = {
      OPENING_WIDTH: ['opening width', openingWidth], OPENING_HEIGHT: ['opening height', openingHeight],
      LENGTH: ['floor length', length], WIDTH: ['floor width', width], HEIGHT: ['interior height', height]
    };
    const results = matrix.CAR_CHECK_ITEMS.map(item => ({
      name: item.label.split(' (')[0], ...matrix.checkBoxInCar(item, car, down, true)
    }));
    const answer = examples(results).map(r => {
      const [limit, dimension] = limits[r.limit];
      const gap = clearance(r.margin, dimension);
      if (r.status === 'no') return `The ${r.name} exceeds the ${limit} by ${gap}.`;
      const fit = r.status === 'tight' ? 'is a tight fit' : 'likely fits';
      return `The ${r.name} ${fit} (${r.carry.toLowerCase()}), with ${gap} to spare on ${limit}.`;
    });
    return [`Which loads are closest to the limit ${seats}?`, answer.join(' ')];
  }

  // Check only known clearances, in the matrix's flat, lengthwise orientation.
  // Never claim a full fit based on the simulator's fallback dimensions.
  const boxes = matrix.CAR_CHECK_ITEMS.filter(item => /^tv\d+$/.test(item.id)).map(item => {
    const gaps = [
      { margin: length.value - item.w, limit: 'floor length', dimension: length },
      { margin: width.value - item.h, limit: 'floor width', dimension: width }
    ];
    if (openingKnown) gaps.push(
      { margin: openingWidth.value - item.h, limit: 'opening width', dimension: openingWidth },
      { margin: openingHeight.value - item.d, limit: 'opening height', dimension: openingHeight }
    );
    return { name: item.label.split(' ')[0], ...gaps.sort((a,b) => a.margin - b.margin)[0] };
  });
  const scope = openingKnown ? 'opening and floor' : 'floor';
  const answer = examples(boxes).map(({name, margin, limit, dimension}) => {
    const gap = clearance(margin, dimension);
    if (margin < 0) return `The ${name} box exceeds the ${limit} by ${gap}.`;
    return `The ${name} box clears the ${scope} with ${gap} to spare on ${limit}.`;
  });
  const check = openingKnown ? 'Check interior height separately.' : 'Check the opening and interior height separately.';
  return [`Which TV boxes clear the ${c.model} ${scope} ${seats}?`,
    `For a flat box placed lengthwise, the floor measures ${size(length)} by ${size(width)}. ${answer.join(' ')} ${check}`];
}

export function questions(c, car, word) {
  const { openingWidth: width, openingHeight: height, floorLengthSeatsUp: up, floorLengthSeatsDown: down } = c.cm;
  const faq = [];
  const opening = [];
  if (width.value != null) opening.push(size(width) + ' wide');
  if (height.value != null) opening.push(size(height) + ' high');
  if (opening.length) faq.push([`How big is the ${car.name} ${word} opening?`, `The opening is ${opening.join(' and ')}.`]);
  const floor = [];
  if (up.value != null) floor.push(size(up) + ' with the rear seats up');
  if (down.value != null) floor.push(size(down) + (up.value == null ? ' with the rear seats folded' : ' with them folded'));
  if (floor.length) faq.push([`How long is the ${c.model} load floor?`, `It measures ${floor.join(' and ')}.`]);
  const fit = fitQuestion(c, car);
  if (fit) faq.push(fit);
  return faq;
}
