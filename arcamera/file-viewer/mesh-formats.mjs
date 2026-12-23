import {
  Model,
  Numbers,
  check,
  text,
  lines,
  zUp,
  srgb,
  MiB,
  MAX_TRIANGLES,
  extension,
} from './model.mjs';
import { resolvePath } from './zip.mjs';
import { ShapeUtils, Vector2 } from './vendor/three.core.min.mjs';

export function parseSTL(bytes) {
  const model = new Model('STL');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declared = bytes.length >= 84 ? view.getUint32(80, true) : 0;
  const complete = Math.max(0, Math.floor((bytes.length - 84) / 50));
  // Bytes after the announced triangles are padding or a signature, not a mesh.
  const available = declared && declared < complete ? declared : complete;
  const header = text(bytes.subarray(0, 256));
  const binary =
    bytes.length >= 84 &&
    (bytes.length === 84 + 50 * declared ||
      !/^\s*solid\b/i.test(header) ||
      /[\x00-\x08\x0e-\x1f]/.test(header));
  if (binary) {
    check(available <= MAX_TRIANGLES, 'limit');
    if (declared !== available || (bytes.length - 84) % 50)
      model.notices.add('partial-stl');
    // Binary STL is the large-file hot path. Decode straight into bounded
    // batches without allocating a JS object or array per triangle.
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    for (let start = 0; start < available; start += 65536) {
      const capacity = Math.min(65536, available - start),
        p = new Float32Array(capacity * 9);
      let count = 0;
      for (
        let i = 0, offset = 96 + start * 50;
        i < capacity;
        i++, offset += 50
      ) {
        const ax = view.getFloat32(offset, true),
          az = -view.getFloat32(offset + 4, true),
          ay = view.getFloat32(offset + 8, true);
        const bx = view.getFloat32(offset + 12, true),
          bz = -view.getFloat32(offset + 16, true),
          by = view.getFloat32(offset + 20, true);
        const cx = view.getFloat32(offset + 24, true),
          cz = -view.getFloat32(offset + 28, true),
          cy = view.getFloat32(offset + 32, true);
        if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) {
          model.notices.add('partial-stl');
          continue;
        }
        const k = count++ * 9;
        p[k] = ax;
        p[k + 1] = ay;
        p[k + 2] = az;
        p[k + 3] = bx;
        p[k + 4] = by;
        p[k + 5] = bz;
        p[k + 6] = cx;
        p[k + 7] = cy;
        p[k + 8] = cz;
        minX = Math.min(minX, ax, bx, cx);
        minY = Math.min(minY, ay, by, cy);
        minZ = Math.min(minZ, az, bz, cz);
        maxX = Math.max(maxX, ax, bx, cx);
        maxY = Math.max(maxY, ay, by, cy);
        maxZ = Math.max(maxZ, az, bz, cz);
      }
      if (count)
        model.chunks.push({
          material: 0,
          count,
          capacity,
          p: p.subarray(0, count * 9),
        });
      model.triangles += count;
    }
    model.min = [minX, minY, minZ];
    model.max = [maxX, maxY, maxZ];
    if (model.triangles)
      check([...model.min, ...model.max].every((v) => Math.abs(v) <= 1e15));
  } else {
    check(bytes.length <= 64 * MiB, 'limit');
    const source = text(bytes);
    check(/^\s*solid\b/i.test(source), 'invalid');
    let p = [],
      ended = false,
      extra = false;
    function facet() {
      if (p.length === 9 && !extra && p.every(Number.isFinite))
        model.triangle(p);
      else if (p.length || extra) model.notices.add('partial-stl');
      p = [];
      extra = false;
    }
    for (const match of source.matchAll(
      /\b(vertex)\s+(\S+)\s+(\S+)\s+(\S+)|\b(endfacet|facet|endsolid)\b/gi,
    )) {
      if (match[1]) {
        if (p.length < 9)
          p.push(...zUp(Number(match[2]), Number(match[3]), Number(match[4])));
        else extra = true;
      } else {
        const tag = match[5].toLowerCase();
        if (tag !== 'endfacet' && p.length) model.notices.add('partial-stl');
        facet();
        if (tag === 'endsolid') ended = true;
      }
    }
    if (!ended || p.length) model.notices.add('partial-stl');
    facet();
  }
  return model.finish();
}

function objIndex(raw, count) {
  const index = Number(raw);
  check(Number.isInteger(index) && index !== 0);
  return index < 0 ? count + index : index - 1;
}
const finite = (values) => values.every(Number.isFinite);

async function mtlLibrary(model, zip, path, materials) {
  const source = text(await zip.read(path, 4 * MiB));
  let current;
  for (const line of lines(source)) {
    const [command, ...args] = line.split(/\s+/);
    if (command === 'newmtl') {
      current = { color: [1, 1, 1, 1], roughness: 0.8, metalness: 0 };
      materials.set(args.join(' '), model.material(current));
    } else if (current && command === 'Kd') {
      const color = args.slice(0, 3).map(Number);
      if (color.length === 3 && finite(color))
        current.color = [
          ...color.map((v) => srgb(Math.max(0, Math.min(1, v)))),
          current.color[3],
        ];
    } else if (current && (command === 'd' || command === 'Tr')) {
      const alpha = Number(args[0]);
      if (Number.isFinite(alpha))
        current.color[3] = Math.max(
          0,
          Math.min(1, command === 'Tr' ? 1 - alpha : alpha),
        );
    } else if (current && command === 'Ns') {
      const exponent = Number(args[0]);
      if (Number.isFinite(exponent) && exponent >= 0)
        current.roughness = Math.sqrt(2 / (exponent + 2));
    } else if (current && command === 'map_Kd') {
      // Common texture options plus paths containing spaces.
      const options = {};
      let i = 0,
        supported = true;
      while (args[i]?.startsWith('-')) {
        const flag = args[i++];
        if (flag === '-s' || flag === '-o') {
          const values = [];
          while (
            values.length < 3 &&
            i < args.length &&
            Number.isFinite(Number(args[i]))
          )
            values.push(Number(args[i++]));
          if (!values.length) {
            supported = false;
            break;
          }
          const [x, y] = values;
          if (flag === '-s') options.scale = [x, y ?? 1];
          else options.offset = [x, y ?? 0];
        } else if (flag === '-clamp') {
          if (args[i++] === 'on') options.wrapS = options.wrapT = 33071;
        } else {
          supported = false;
          break;
        }
      }
      if (!supported) {
        model.notices.add('unsupported-material');
        continue;
      }
      let imagePath;
      try {
        imagePath = resolvePath(path, args.slice(i).join(' '));
      } catch {
        model.notices.add('missing-texture');
        continue;
      }
      const ext = extension(imagePath);
      if (
        !zip.entries.has(imagePath) ||
        !['png', 'jpg', 'jpeg', 'webp'].includes(ext)
      ) {
        model.notices.add('missing-texture');
        continue;
      }
      const image = model.image(
        await zip.read(imagePath, 16 * MiB),
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg',
      );
      if (options.offset || options.scale) {
        const [x, y] = options.offset || [0, 0];
        options.offset = [x, 1 - (options.scale?.[1] ?? 1) - y];
      }
      current.baseTexture = { image, ...options };
    }
  }
}

export async function parseOBJ(bytes, zip, path = '') {
  check(bytes.length <= 80 * MiB, 'limit');
  const model = new Model('OBJ');
  let source = text(bytes);
  if (/\\\r?\n/.test(source)) source = source.replace(/\\\r?\n/g, ' ');
  const materials = new Map();
  const vertices = new Numbers(),
    normals = new Numbers(Float32Array),
    texcoords = new Numbers(Float32Array),
    colors = new Numbers(Float32Array);
  let white;
  for (const line of lines(source)) {
    if (!/^mtllib\s/.test(line)) continue;
    if (!zip) {
      model.notices.add('missing-texture');
      continue;
    }
    const names = line.slice(6).trim();
    const library = locate(zip, path, names);
    if (zip.entries.has(library))
      await mtlLibrary(model, zip, library, materials);
    else {
      for (const name of names.split(/\s+/)) {
        const candidate = locate(zip, path, name);
        if (zip.entries.has(candidate))
          await mtlLibrary(model, zip, candidate, materials);
        else model.notices.add('missing-texture');
      }
    }
  }
  let material = 0;
  for (const raw of lines(source)) {
    const line = raw.split('#', 1)[0].trim();
    if (!line) continue;
    const [command, ...args] = line.split(/\s+/);
    if (command === 'v' || command === 'vn' || command === 'vt') {
      const size = command === 'vt' ? 2 : 3;
      const values = args.slice(0, size).map(Number);
      check(values.length === size);
      if (command === 'v') {
        check(finite(values));
        const rgb = args.length >= 6 ? args.slice(3, 6).map(Number) : [];
        if (rgb.length && finite(rgb)) {
          // Colours may start late: the vertices before are white.
          while (colors.length < vertices.length) colors.push(1, 1, 1);
          colors.push(...rgb.map((v) => srgb(Math.max(0, Math.min(1, v)))));
        } else if (colors.length) colors.push(1, 1, 1);
      } else if (!finite(values)) values.fill(0); // no usable direction
      (command === 'v'
        ? vertices
        : command === 'vn'
          ? normals
          : texcoords
      ).push(...values);
    } else if (command === 'usemtl') {
      material = materials.get(args.join(' ')) ?? 0;
    } else if (command === 'f') {
      check(args.length >= 3 && args.length <= 4096);
      const refs = args.map((arg) => arg.split('/'));
      const corners = refs.map(([v, t, n]) => ({
        p: vertices.get(objIndex(v, vertices.length / 3), 3),
        n: n ? normals.get(objIndex(n, normals.length / 3), 3) : null,
        uv: t ? texcoords.get(objIndex(t, texcoords.length / 2), 2) : null,
        c: colors.length
          ? colors.get(objIndex(v, vertices.length / 3), 3)
          : null,
      }));
      for (const face of triangulate(corners)) {
        const p = face.flatMap((v) => [...v.p]);
        const n = face.every((v) => v.n && direction(v.n))
          ? face.flatMap((v) => [...v.n])
          : undefined;
        // glTF texture convention (origin top-left).
        const uv = face.every((v) => v.uv)
          ? face.flatMap((v) => [v.uv[0], 1 - v.uv[1]])
          : undefined;
        if (!material && face.every((v) => v.c)) {
          white ??= model.material({
            color: [1, 1, 1, 1],
            roughness: 0.8,
            metalness: 0,
          });
          model.triangle(p, white, n, face.flatMap((v) => [...v.c]), uv);
        } else model.triangle(p, material, n, undefined, uv);
      }
    }
  }
  return model.finish();
}

const direction = (n) => n[0] || n[1] || n[2];

// A library written as an absolute or parent path is usually beside the model.
function locate(zip, path, name) {
  let found;
  try {
    found = resolvePath(path, name);
  } catch {
    /* Outside the archive. */
  }
  if (found && zip.entries.has(found)) return found;
  try {
    return resolvePath(path, name.split(/[\\/]/).at(-1));
  } catch {
    return '';
  }
}

// Ear clipping on the dominant plane. Fast path for triangles, convex polygons
// and most quads; handles concave CAD faces without drawing across their notch.
function* triangulate(corners) {
  if (corners.length === 3) {
    yield corners;
    return;
  }
  const normal = [0, 0, 0];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i].p,
      b = corners[(i + 1) % corners.length].p;
    for (let j = 0; j < 3; j++)
      normal[j] +=
        (a[(j + 1) % 3] - b[(j + 1) % 3]) * (a[(j + 2) % 3] + b[(j + 2) % 3]);
  }
  const axis = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const x = (axis + 1) % 3,
    y = (axis + 2) % 3;
  const cross = (a, b, c) =>
    (b.p[x] - a.p[x]) * (c.p[y] - a.p[y]) -
    (b.p[y] - a.p[y]) * (c.p[x] - a.p[x]);
  const sign = Math.sign(normal[axis]) || 1;
  const polygon = [...corners];
  if (
    polygon.every(
      (b, i) =>
        cross(
          polygon[(i + polygon.length - 1) % polygon.length],
          b,
          polygon[(i + 1) % polygon.length],
        ) *
          sign >=
        0,
    )
  ) {
    for (let i = 1; i + 1 < polygon.length; i++)
      yield [polygon[0], polygon[i], polygon[i + 1]];
    return;
  }
  // Concave, or with a hole joined to its outline by a bridge.
  const outline = polygon.map((v) => new Vector2(v.p[x], v.p[y]));
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) {
    const face = [polygon[a], polygon[b], polygon[c]];
    yield cross(...face) * sign < 0 ? [face[0], face[2], face[1]] : face;
  }
}

const PLY_TYPES = {
  char: ['Int8', 1],
  uchar: ['Uint8', 1],
  short: ['Int16', 2],
  ushort: ['Uint16', 2],
  int: ['Int32', 4],
  uint: ['Uint32', 4],
  float: ['Float32', 4],
  double: ['Float64', 8],
};
for (const [alias, name] of Object.entries({
  int8: 'char',
  uint8: 'uchar',
  int16: 'short',
  uint16: 'ushort',
  int32: 'int',
  uint32: 'uint',
  float32: 'float',
  float64: 'double',
}))
  PLY_TYPES[alias] = PLY_TYPES[name];

export function parsePLY(bytes) {
  const header = new TextDecoder('latin1').decode(bytes.subarray(0, 65536));
  const match = /\bend_header\r?\n/.exec(header);
  check(match && header.startsWith('ply'));
  const offset = match.index + match[0].length;
  const elements = [];
  let format;
  for (const line of lines(header.slice(0, offset))) {
    const [command, ...args] = line.split(/\s+/);
    if (command === 'format') format = args[0];
    if (command === 'element') {
      const count = Number(args[1]);
      check(
        Number.isInteger(count) && count >= 0 && count <= 9_600_000,
        'limit',
      );
      elements.push({ name: args[0], count, properties: [] });
    }
    if (command === 'property') {
      const list = args[0] === 'list';
      const type = PLY_TYPES[args[list ? 2 : 0]],
        countType = list && PLY_TYPES[args[1]];
      check(type && (!list || countType));
      elements.at(-1).properties.push({ name: args.at(-1), type, countType });
    }
  }
  check(
    ['ascii', 'binary_little_endian', 'binary_big_endian'].includes(format),
  );
  const ascii = format === 'ascii',
    little = format === 'binary_little_endian';
  if (ascii) check(bytes.length <= 64 * MiB, 'limit');
  const tokens = ascii ? text(bytes.subarray(offset)).matchAll(/\S+/g) : null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let cursor = offset;
  function token() {
    const { value } = tokens.next();
    check(value);
    return Number(value[0]);
  }
  function read(type) {
    const value = ascii
      ? token()
      : view['get' + type[0]](cursor, little);
    if (!ascii) cursor += type[1];
    // Exporters write nan for a normal they cannot compute.
    if (type[0].startsWith('Float') && !Number.isFinite(value)) return NaN;
    check(Number.isFinite(value));
    return value;
  }
  const model = new Model('PLY'),
    vertices = new Numbers(),
    normals = new Numbers(Float32Array),
    colors = new Numbers(Float32Array);
  const colorMaterial = model.material({
    color: [1, 1, 1, 1],
    roughness: 0.8,
    metalness: 0,
  });
  for (const element of elements) {
    const colorType = element.properties.find((p) => p.name === 'red')?.type;
    const colorMax = colorType?.[0].startsWith('Float')
      ? 1
      : colorType?.[1] === 2
        ? 65535
        : 255;
    check(element.properties.length <= 64, 'limit');
    for (let i = 0; i < element.count; i++) {
      const row = Object.create(null);
      for (const prop of element.properties) {
        if (prop.countType) {
          const count = read(prop.countType);
          check(
            Number.isInteger(count) && count >= 0 && count <= 4096,
            'limit',
          );
          row[prop.name] = Array.from({ length: count }, () => read(prop.type));
        } else row[prop.name] = read(prop.type);
      }
      if (element.name === 'vertex') {
        check(finite([row.x, row.y, row.z]));
        vertices.push(row.x, row.y, row.z);
        if ('nx' in row && 'ny' in row && 'nz' in row)
          normals.push(
            ...(finite([row.nx, row.ny, row.nz])
              ? [row.nx, row.ny, row.nz]
              : [0, 0, 0]),
          );
        if (finite([row.red, row.green, row.blue]))
          colors.push(
            ...[row.red, row.green, row.blue].map((v) =>
              srgb(Math.max(0, Math.min(1, v / colorMax))),
            ),
          );
      } else if (element.name === 'face') {
        const indices = row.vertex_indices || row.vertex_index;
        check(indices?.length >= 3);
        const corners = indices.map((index) => ({
          p: vertices.get(index, 3),
          n: normals.length ? normals.get(index, 3) : null,
          c: colors.length ? colors.get(index, 3) : null,
        }));
        for (const face of triangulate(corners))
          model.triangle(
            face.flatMap((v) => [...v.p]),
            colors.length ? colorMaterial : 0,
            normals.length && face.every((v) => direction(v.n))
              ? face.flatMap((v) => [...v.n])
              : undefined,
            colors.length ? face.flatMap((v) => [...v.c]) : undefined,
          );
      }
    }
  }
  return model.finish();
}
