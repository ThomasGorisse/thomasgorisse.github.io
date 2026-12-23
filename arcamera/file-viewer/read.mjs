import { MAX_FILE, MiB, check, extension, ViewerError } from './model.mjs';
import { Zip } from './zip.mjs';

const formats = new Set(['stl', 'obj', 'ply', '3mf', 'glb', 'gltf']);
const isModel = (name) => /^3D\/[^/]+\.model$/i.test(name);
export async function openSource(file) {
  check(file.size <= MAX_FILE, 'limit');
  check(file.size > 0, 'empty');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = extension(file.name);
  check(formats.has(ext) || ext === 'zip', 'unsupported');
  if (ext === 'zip') {
    const zip = new Zip(bytes);
    const choices = [...zip.entries.keys()].filter(
      (name) =>
        formats.has(extension(name)) &&
        !name.startsWith('__MACOSX/') &&
        !name.split('/').at(-1).startsWith('.'),
    );
    // A 3MF is a ZIP, and some apps rename it that way.
    if (!choices.length && [...zip.entries.keys()].some(isModel))
      return { bytes, name: file.name.replace(/\.zip$/i, '.3mf') };
    check(choices.length, 'empty');
    return { zip, choices };
  }
  return { bytes, name: file.name };
}
export async function readSource(source, choice) {
  let { bytes, name, zip } = source;
  if (source.choices) {
    name = choice ?? source.choices[0];
    check(source.choices.includes(name));
    zip.expanded = 0; // the quota is for one model, not for a visit
    bytes = await zip.read(name);
  }
  const ext = extension(name);
  let model;
  if (ext === '3mf') {
    const { parse3MF } = await import('./three-mf.mjs');
    model = await parse3MF(new Zip(bytes));
  } else if (ext === 'glb' || ext === 'gltf') {
    const { parseGLTF } = await import('./gltf.mjs');
    model = await parseGLTF(bytes, zip, name);
  } else {
    const { parseSTL, parseOBJ, parsePLY } = await import('./mesh-formats.mjs');
    model =
      ext === 'stl'
        ? parseSTL(bytes)
        : ext === 'obj'
          ? await parseOBJ(bytes, zip, name)
          : parsePLY(bytes);
  }
  await validateImages(model);
  return model;
}
export async function readFile(file, choice) {
  return readSource(await openSource(file), choice);
}

// Check compressed image headers before browser decoding. Limit total decoded
// pixels, including textures embedded in otherwise very small files.
// What the file is, whatever its name says.
const imageType = (b) =>
  b[0] === 0x89 && b[1] === 0x50
    ? 'image/png'
    : b[0] === 0xff && b[1] === 0xd8
      ? 'image/jpeg'
      : b[0] === 0x52 && b[8] === 0x57
        ? 'image/webp'
        : null;
function imageSize({ bytes, mime }) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mime === 'image/png') {
    check(d.getUint32(0) === 0x89504e47 && d.getUint32(12) === 0x49484452);
    return [d.getUint32(16), d.getUint32(20)];
  }
  if (mime === 'image/webp') {
    check(d.getUint32(0) === 0x52494646 && d.getUint32(8) === 0x57454250);
    const kind = d.getUint32(12);
    if (kind === 0x56503858)
      return [
        1 + bytes[24] + bytes[25] * 256 + bytes[26] * 65536,
        1 + bytes[27] + bytes[28] * 256 + bytes[29] * 65536,
      ];
    if (kind === 0x5650384c) {
      const v = d.getUint32(21, true);
      return [1 + (v & 16383), 1 + ((v >>> 14) & 16383)];
    }
    if (kind === 0x56503820)
      return [d.getUint16(26, true) & 16383, d.getUint16(28, true) & 16383];
  }
  if (mime === 'image/jpeg') {
    check(d.getUint16(0) === 0xffd8);
    let p = 2;
    while (p + 4 < bytes.length) {
      if (bytes[p++] !== 255) break;
      while (bytes[p] === 255) p++;
      const marker = bytes[p++],
        size = d.getUint16(p);
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker)
      )
        return [d.getUint16(p + 5), d.getUint16(p + 3)];
      check(size >= 2);
      p += size;
    }
  }
  throw new ViewerError('invalid');
}
async function validateImages(model) {
  let pixels = 0,
    bytes = 0;
  check(model.images.length <= 128, 'limit');
  for (const image of model.images) {
    check((bytes += image.bytes.length) <= 64 * MiB, 'limit');
    image.mime = imageType(image.bytes) || image.mime;
    const [w, h] = imageSize(image);
    check(
      w > 0 &&
        h > 0 &&
        w <= 8192 &&
        h <= 8192 &&
        (pixels += w * h) <= 300_000_000,
      'limit',
    );
    image.width = w;
    image.height = h;
  }
}
