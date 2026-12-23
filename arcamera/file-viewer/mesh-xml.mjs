import { MiB, check, text } from './model.mjs';

// A 3MF mesh is one XML element per vertex and per triangle: a sculpted figurine
// is 100 MB of them. Read those lists straight from the bytes and hand the rest
// of the document to the XML parser.
//
// Returns the byte ranges left to parse, and the lists in document order.
export function readMeshLists(bytes) {
  const ranges = [],
    vertices = [],
    triangles = [];
  let kept = 0,
    i = 0;
  while ((i = bytes.indexOf(60, i)) >= 0) {
    if (bytes[i + 1] === 33 || bytes[i + 1] === 63) {
      i = skipSpecial(bytes, i);
      continue;
    }
    const { start, end } = tagName(bytes, i + 1);
    const list = bytes[i + 1] === 47 ? 0 : listKind(bytes, start, end);
    i = tagEnd(bytes, end);
    if (!list) continue;
    if (bytes[i - 2] === 47) {
      (list === 3 ? vertices : triangles).push(new Growing(list));
      continue;
    }
    ranges.push([kept, i]);
    const out = new Growing(list);
    i = kept = readList(bytes, i, list, out);
    (list === 3 ? vertices : triangles).push(out);
  }
  ranges.push([kept, bytes.length]);
  return { ranges, vertices, triangles };
}

// Vertices: x, y, z. Triangles: v1, v2, v3, pid, p1, p2, p3, then the byte where
// the slicer's paint code starts; -1 when absent.
class Growing {
  constructor(size) {
    this.array = size === 3 ? new Float64Array(96) : new Int32Array(256);
    this.length = 0;
  }
  reserve(size) {
    if (this.length + size <= this.array.length) return;
    check(this.array.byteLength * 2 <= 128 * MiB, 'limit');
    const next = new this.array.constructor(this.array.length * 2);
    next.set(this.array);
    this.array = next;
  }
}

function tagName(bytes, i) {
  if (bytes[i] === 47) i++;
  let start = i;
  while (i < bytes.length && bytes[i] > 32 && bytes[i] !== 47 && bytes[i] !== 62) {
    if (bytes[i] === 58) start = i + 1;
    i++;
  }
  return { start, end: i };
}
const same = (bytes, start, end, name) => {
  if (end - start !== name.length) return false;
  for (let i = 0; i < name.length; i++)
    if (bytes[start + i] !== name.charCodeAt(i)) return false;
  return true;
};
const listKind = (bytes, start, end) =>
  same(bytes, start, end, 'vertices')
    ? 3
    : same(bytes, start, end, 'triangles')
      ? 8
      : 0;
function tagEnd(bytes, i) {
  let quote = 0;
  for (; i < bytes.length; i++) {
    const c = bytes[i];
    if (quote) {
      if (c === quote) quote = 0;
    } else if (c === 34 || c === 39) quote = c;
    else if (c === 62) return i + 1;
  }
  check(false);
}
function skipSpecial(bytes, i) {
  const comment = bytes[i + 2] === 45 && bytes[i + 3] === 45;
  if (!comment && bytes[i + 1] === 33 && bytes[i + 2] !== 91) return i + 1; // doctype: refused by the XML parser
  const [a, b] = comment ? [45, 45] : bytes[i + 1] === 63 ? [0, 63] : [93, 93];
  i += 4;
  while ((i = bytes.indexOf(62, i)) >= 0) {
    if (bytes[i - 1] === b && (!a || bytes[i - 2] === a)) return i + 1;
    i++;
  }
  check(false);
}

// Bambu Studio and Orca write paint_color, PrusaSlicer slic3rpe:mmu_segmentation.
const isPaint = (bytes, start, length) =>
  (length === 11 && same(bytes, start, start + length, 'paint_color')) ||
  (length === 25 && same(bytes, start + 9, start + length, 'mmu_segmentation'));

// A paint code is a tree, one hexadecimal digit per node, last digit first. The low
// two bits say how many sides of the triangle are split, the high two which filament
// a leaf uses, or which corner a split starts from. Returns [corners, slot] pairs,
// as few as the colours need.
export function paintedTriangles(bytes, start, corners) {
  let at = start;
  while (hexDigit(bytes[at]) >= 0) at++;
  const next = () => (at > start ? hexDigit(bytes[--at]) : 0);
  const middle = (a, b) => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
  ];
  let nodes = 0;
  return (function walk(triangle, depth) {
    check(depth < 24 && ++nodes <= 200000, 'limit');
    const code = next(),
      sides = code & 3,
      high = code >> 2;
    if (!sides) return [[triangle, high === 3 ? 3 + next() : high]];
    const a = triangle[high % 3],
      b = triangle[(high + 1) % 3],
      c = triangle[(high + 2) % 3];
    const ab = sides > 1 && middle(a, b),
      bc = sides !== 2 && middle(b, c),
      ca = sides > 1 && middle(c, a);
    const children =
      sides === 1
        ? [
            [a, b, bc],
            [bc, c, a],
          ]
        : sides === 2
          ? [
              [a, ab, ca],
              [ab, b, ca],
              [b, c, ca],
            ]
          : [
              [a, ab, ca],
              [ab, b, bc],
              [bc, c, ca],
              [ab, bc, ca],
            ];
    const pieces = children.reverse().flatMap((child) => walk(child, depth + 1));
    return pieces.length === children.length &&
      pieces.every(([, slot]) => slot === pieces[0][1])
      ? [[triangle, pieces[0][1]]]
      : pieces;
  })(corners, 0);
}
function hexDigit(c) {
  return c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
}

let cursor = 0;
// Plain decimals of up to 15 digits divide exactly; anything else goes through Number.
function number(bytes, i, quote) {
  const start = i;
  let value = 0,
    digits = 0,
    decimals = -1,
    negative = false;
  if (bytes[i] === 45) {
    negative = true;
    i++;
  } else if (bytes[i] === 43) i++;
  for (; ; i++) {
    const c = bytes[i];
    if (c >= 48 && c <= 57) {
      value = value * 10 + c - 48;
      if (value) digits++;
      if (decimals >= 0) decimals++;
    } else if (c === 46 && decimals < 0) decimals = 0;
    else break;
  }
  if (
    bytes[i] === quote &&
    digits <= 15 &&
    decimals <= 22 &&
    i > start + (decimals >= 0 ? 1 : 0)
  ) {
    cursor = i;
    if (decimals > 0) value /= 10 ** decimals;
    return negative ? -value : value;
  }
  const end = bytes.indexOf(quote, start);
  check(end > start && end - start <= 64);
  cursor = end;
  value = Number(text(bytes.subarray(start, end)));
  check(Number.isFinite(value));
  return value;
}

function readList(bytes, i, size, out) {
  const element = size === 3 ? 'vertex' : 'triangle';
  const slot = new Float64Array(size);
  while ((i = bytes.indexOf(60, i)) >= 0) {
    const next = bytes[i + 1];
    if (next === 33 || next === 63) {
      i = skipSpecial(bytes, i);
      continue;
    }
    const { start, end } = tagName(bytes, i + 1);
    if (next === 47) {
      if (listKind(bytes, start, end) === size) return i;
      i = tagEnd(bytes, end);
      continue;
    }
    if (!same(bytes, start, end, element)) {
      i = tagEnd(bytes, end);
      continue;
    }
    slot.fill(size === 3 ? NaN : -1);
    i = end;
    while (true) {
      while (bytes[i] <= 32 || bytes[i] === 47) i++;
      check(i < bytes.length);
      if (bytes[i] === 62) break;
      const name = i;
      while (i < bytes.length && bytes[i] !== 61 && bytes[i] > 32) i++;
      const length = i - name;
      while (bytes[i] <= 32) i++;
      check(bytes[i++] === 61);
      while (bytes[i] <= 32) i++;
      const quote = bytes[i++];
      check(quote === 34 || quote === 39);
      let at = -1;
      const a = bytes[name],
        b = bytes[name + 1];
      if (size === 3) at = length === 1 ? a - 120 : -1;
      else if (length === 2 && b >= 49 && b <= 51)
        at = a === 118 ? b - 49 : a === 112 ? b - 45 : -1;
      else if (length === 3 && a === 112 && b === 105) at = 3;
      if (at >= 0 && at < 7) {
        slot[at] = number(bytes, i, quote);
        i = cursor + 1;
      } else {
        if (size === 8 && isPaint(bytes, name, length)) slot[7] = i;
        i = bytes.indexOf(quote, i) + 1;
        check(i > 0);
      }
    }
    if (size === 3) check(slot[0] + slot[1] + slot[2] < Infinity);
    out.reserve(size);
    out.array.set(slot, out.length);
    out.length += size;
  }
  check(false);
}
