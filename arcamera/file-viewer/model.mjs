// Canonical geometry is Y-up, in source units. Full geometry stays in the worker.
export const MiB = 1024 * 1024;
export const MAX_FILE = 160 * MiB;
export const MAX_TRIANGLES = 3_200_000;
export const UNIT_MM = Object.freeze({
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  micron: 0.001,
  ft: 304.8,
});
export const ERROR_CODES = Object.freeze([
  'unsupported',
  'invalid',
  'empty',
  'limit',
  'archive',
  'missing-resource',
  'compression',
  'timeout',
  'render',
  'io',
]);
export class ViewerError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export function check(condition, code = 'invalid') {
  if (!condition) throw new ViewerError(code);
}
export const text = (bytes) => new TextDecoder().decode(bytes);
export const extension = (name) => name.split('.').pop().toLowerCase();
export const zUp = (x, y, z) => [x, z, -y];
export function srgb(value) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}
export function hexColor(value) {
  if (!/^#[a-f\d]{6}([a-f\d]{2})?$/i.test(value || '')) return undefined;
  return [1, 3, 5].map((i) => srgb(parseInt(value.slice(i, i + 2), 16) / 255));
}
export function* lines(source) {
  let start = 0;
  while (start < source.length) {
    let end = source.indexOf('\n', start);
    if (end < 0) end = source.length;
    check(end - start <= MiB, 'limit');
    yield source.slice(start, end).trim();
    start = end + 1;
  }
}
export class Numbers {
  constructor(Type = Float64Array) {
    this.array = new Type(64);
    this.length = 0;
  }
  push(...values) {
    if (this.length + values.length > this.array.length) {
      check(this.array.byteLength * 2 <= 96 * MiB, 'limit');
      const next = new this.array.constructor(this.array.length * 2);
      next.set(this.array);
      this.array = next;
    }
    this.array.set(values, this.length);
    this.length += values.length;
  }
  get(index, size) {
    check(
      Number.isInteger(index) &&
        index >= 0 &&
        (index + 1) * size <= this.length,
    );
    return this.array.subarray(index * size, (index + 1) * size);
  }
}
export const DEFAULT_MATERIAL = {
  color: [0.58, 0.62, 0.68, 1],
  roughness: 0.8,
  metalness: 0,
};
const CHUNK = 8192;
const attributeSize = (chunk, key) =>
  key === 'uv' ? 6 : key === 'c' ? chunk.colorSize * 3 : 9;
export class Model {
  constructor(format, unit = 'mm', unitKnown = false) {
    Object.assign(this, {
      format,
      unit,
      unitKnown,
      triangles: 0,
      chunks: [],
      materials: [DEFAULT_MATERIAL],
      images: [],
      notices: new Set(),
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    });
    this.active = new Map();
    this.allocated = 0;
    this.imageBytes = 0;
  }
  material(material) {
    check(this.materials.length < 512, 'limit');
    return this.materials.push(material) - 1;
  }
  image(bytes, mime) {
    check(
      this.images.length < 128 &&
        bytes.byteLength <= 16 * MiB &&
        this.imageBytes + bytes.byteLength <= 64 * MiB,
      'limit',
    );
    this.imageBytes += bytes.byteLength;
    return this.images.push({ bytes: bytes.slice(), mime }) - 1;
  }
  triangle(p, material = 0, n, c, uv) {
    check(this.triangles < MAX_TRIANGLES, 'limit');
    check(
      this.materials[material] &&
        (!n || n.every(Number.isFinite)) &&
        (!c || c.every(Number.isFinite)) &&
        (!uv || uv.every(Number.isFinite)),
    );
    const colorSize = c ? c.length / 3 : 0;
    check(!c || colorSize === 3 || colorSize === 4);
    const key = material + '/' + !!n + '/' + colorSize + '/' + !!uv;
    let chunk = this.active.get(key);
    if (!chunk || chunk.count === chunk.capacity) {
      const capacity = this.triangles < 1000 ? 256 : CHUNK;
      const bytes =
        capacity * (36 + (n ? 36 : 0) + colorSize * 12 + (uv ? 24 : 0));
      this.allocated += bytes;
      check(this.allocated <= 220 * MiB, 'limit');
      chunk = {
        material,
        capacity,
        count: 0,
        p: new Float32Array(capacity * 9),
      };
      if (n) chunk.n = new Float32Array(capacity * 9);
      if (c) {
        chunk.colorSize = colorSize;
        chunk.c = new Float32Array(capacity * colorSize * 3);
      }
      if (uv) chunk.uv = new Float32Array(capacity * 6);
      this.chunks.push(chunk);
      this.active.set(key, chunk);
    }
    for (let i = 0; i < 9; i++) {
      const value = p[i],
        axis = i % 3;
      check(Number.isFinite(value) && Math.abs(value) <= 1e15);
      if (value < this.min[axis]) this.min[axis] = value;
      if (value > this.max[axis]) this.max[axis] = value;
      chunk.p[chunk.count * 9 + i] = value;
    }
    if (n) chunk.n.set(n, chunk.count * 9);
    if (c) chunk.c.set(c, chunk.count * colorSize * 3);
    if (uv) chunk.uv.set(uv, chunk.count * 6);
    chunk.count++;
    this.triangles++;
  }
  finish() {
    check(this.triangles, 'empty');
    this.active.clear();
    for (const chunk of this.chunks) {
      for (const key of ['p', 'n', 'c', 'uv']) {
        if (chunk[key])
          chunk[key] = chunk[key].subarray(
            0,
            chunk.count * attributeSize(chunk, key),
          );
      }
    }
    return this;
  }
  info() {
    const { format, unit, unitKnown, triangles, min, max } = this;
    return {
      format,
      unit,
      unitKnown,
      triangles,
      min,
      max,
      notices: [...this.notices],
    };
  }
  preview(limit) {
    const stride = Math.max(1, Math.ceil(this.triangles / limit));
    const center = this.min.map((v, i) => (v + this.max[i]) / 2);
    const span = Math.max(...this.max.map((v, i) => v - this.min[i])) || 1;
    if (stride > 1 && this.format === 'STL') {
      const chunk = clusterSTL(this.chunks, this.min, this.max, span, limit);
      if (chunk)
        return {
          chunks: [chunk],
          materials: this.materials,
          images: this.images,
          drawn: chunk.count,
          center,
          span,
          ...this.info(),
        };
    }
    let drawn = 0;
    const chunks = [];
    // Distribute the budget over all parts. Offset the sample within each block
    // to avoid systematically selecting the same face of repeating geometry.
    for (const source of this.chunks) {
      const count = Math.ceil(source.count / stride);
      const chunk = {
        material: source.material,
        count,
        colorSize: source.colorSize,
      };
      for (const key of ['p', 'n', 'c', 'uv']) {
        if (!source[key]) continue;
        const size = attributeSize(source, key);
        const out = new Float32Array(count * size);
        for (let i = 0; i < count; i++) {
          const start = i * stride;
          const index =
            start + ((i * 13 + drawn) % Math.min(stride, source.count - start));
          for (let j = 0; j < size; j++) {
            const v = source[key][index * size + j];
            out[i * size + j] = key === 'p' ? (v - center[j % 3]) / span : v;
          }
        }
        chunk[key] = out;
      }
      drawn += count;
      chunks.push(chunk);
    }
    return {
      chunks,
      materials: this.materials,
      images: this.images,
      drawn,
      center,
      span,
      ...this.info(),
    };
  }
}

// Vertex clustering keeps a continuous coarse surface for dense printing
// meshes. It is intentionally confined to the display copy. If a pathological
// mesh exceeds the clustering budget, use the bounded per-part sample instead.
function clusterSTL(chunks, min, max, span, limit) {
  const cells = Math.min(200, Math.max(8, Math.floor(Math.sqrt(limit / 12))));
  const q = cells / span,
    side = cells + 1,
    plane = side * side;
  const [mx, my, mz] = min;
  const key = (x, y, z) =>
    Math.round((x - mx) * q) +
    Math.round((y - my) * q) * side +
    Math.round((z - mz) * q) * plane;
  const seen = new Set(),
    out = new Float32Array(limit * 9);
  let count = 0;
  // Express the clustered vertices in the same centered preview space.
  const extent = max.map((v, i) => (v - min[i]) / span / 2);
  const put = (vertex, at) => {
    const z = Math.floor(vertex / plane),
      r = vertex - z * plane,
      y = Math.floor(r / side),
      x = r - y * side;
    out[at] = x / cells - extent[0];
    out[at + 1] = y / cells - extent[1];
    out[at + 2] = z / cells - extent[2];
  };
  for (const { p } of chunks)
    for (let i = 0; i < p.length; i += 9) {
      const a = key(p[i], p[i + 1], p[i + 2]),
        b = key(p[i + 3], p[i + 4], p[i + 5]),
        c = key(p[i + 6], p[i + 7], p[i + 8]);
      if (a === b || b === c || a === c) continue;
      const id =
        a < b && a < c
          ? a + '/' + b + '/' + c
          : b < c
            ? b + '/' + c + '/' + a
            : c + '/' + a + '/' + b;
      if (seen.has(id)) continue;
      if (count === limit) return null;
      seen.add(id);
      const at = count++ * 9;
      put(a, at);
      put(b, at + 3);
      put(c, at + 6);
    }
  return count ? { material: 0, count, p: out.slice(0, count * 9) } : null;
}

// Merge the display chunks in the worker and generate flat facet normals.
// The renderer can upload typed arrays directly without CPU-heavy geometry work.
export function preparePreview(preview) {
  const groups = new Map();
  for (const chunk of preview.chunks) {
    const key = [chunk.material, !!chunk.n, chunk.colorSize, !!chunk.uv].join(
      '/',
    );
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(chunk);
  }
  preview.chunks = [...groups.values()].map((chunks) => {
    const first = chunks[0],
      count = chunks.reduce((total, c) => total + c.count, 0);
    const group = {
      material: first.material,
      count,
      colorSize: first.colorSize,
    };
    for (const key of ['p', 'n', 'c', 'uv']) {
      if (!first[key]) continue;
      if (chunks.length === 1) {
        group[key] = first[key];
        continue;
      }
      const out = new Float32Array(count * attributeSize(first, key));
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk[key], offset);
        offset += chunk[key].length;
      }
      group[key] = out;
    }
    if (!group.n) {
      const p = group.p,
        n = new Float32Array(p.length);
      for (let i = 0; i < p.length; i += 9) {
        const ax = p[i + 3] - p[i],
          ay = p[i + 4] - p[i + 1],
          az = p[i + 5] - p[i + 2];
        const bx = p[i + 6] - p[i],
          by = p[i + 7] - p[i + 1],
          bz = p[i + 8] - p[i + 2];
        const x = ay * bz - az * by,
          y = az * bx - ax * bz,
          z = ax * by - ay * bx;
        const length = Math.hypot(x, y, z) || 1;
        for (let j = 0; j < 9; j += 3) {
          n[i + j] = x / length;
          n[i + j + 1] = y / length;
          n[i + j + 2] = z / length;
        }
      }
      group.n = n;
    }
    return group;
  });
  return preview;
}
