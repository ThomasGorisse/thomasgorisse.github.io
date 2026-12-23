import { check, UNIT_MM, MiB } from './model.mjs';

function normal(p, i) {
  const ax = p[i + 3] - p[i],
    ay = p[i + 4] - p[i + 1],
    az = p[i + 5] - p[i + 2];
  const bx = p[i + 6] - p[i],
    by = p[i + 7] - p[i + 1],
    bz = p[i + 8] - p[i + 2];
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx;
  const length = Math.hypot(x, y, z);
  return length ? [x / length, y / length, z / length] : [0, 1, 0];
}
function scaleFor(model, unit) {
  const scale = UNIT_MM[model.unitKnown ? model.unit : unit || model.unit];
  check(scale);
  return scale;
}
export function binarySTL(model, unit) {
  const scale = scaleFor(model, unit),
    header = new Uint8Array(84);
  header.set(
    new TextEncoder().encode('3D AR Viewer - binary STL in millimeters'),
  );
  new DataView(header.buffer).setUint32(80, model.triangles, true);
  const parts = [header];
  for (const chunk of model.chunks) {
    const bytes = new Uint8Array(chunk.count * 50),
      view = new DataView(bytes.buffer);
    for (let t = 0; t < chunk.count; t++) {
      const i = t * 9,
        offset = t * 50,
        n = normal(chunk.p, i);
      const put = (at, x, y, z) => {
        view.setFloat32(at, x, true);
        view.setFloat32(at + 4, -z, true);
        view.setFloat32(at + 8, y, true);
      };
      put(offset, ...n);
      for (let j = 0; j < 9; j += 3)
        put(
          offset + 12 + j * 4,
          chunk.p[i + j] * scale,
          chunk.p[i + j + 1] * scale,
          chunk.p[i + j + 2] * scale,
        );
    }
    parts.push(bytes);
  }
  return new Blob(parts, { type: 'model/stl' });
}

export async function binaryGLB(model, unit) {
  model = model.look ?? model; // painted colours, cut along their edges
  const scale = scaleFor(model, unit) / 1000;
  const j = {
    asset: { version: '2.0', generator: '3D AR Viewer' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [] }],
    materials: [],
    bufferViews: [],
    accessors: [],
    buffers: [{ byteLength: 0 }],
    images: [],
    textures: [],
    samplers: [],
  };
  const binary = [],
    extensions = new Set();
  let length = 0;
  function view(bytes, target) {
    const index =
      j.bufferViews.push({
        buffer: 0,
        byteOffset: length,
        byteLength: bytes.byteLength,
        ...(target ? { target } : {}),
      }) - 1;
    binary.push(bytes);
    length += bytes.byteLength;
    const pad = (4 - (length % 4)) % 4;
    if (pad) {
      binary.push(new Uint8Array(pad));
      length += pad;
    }
    check(length <= 420 * MiB, 'limit');
    return index;
  }
  function attribute(data, size, bounds) {
    const result = {
      bufferView: view(data, 34962),
      componentType: 5126,
      count: data.length / size,
      type: 'VEC' + size,
    };
    if (bounds) {
      result.min = [Infinity, Infinity, Infinity];
      result.max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < data.length; i++) {
        const a = i % 3;
        result.min[a] = Math.min(result.min[a], data[i]);
        result.max[a] = Math.max(result.max[a], data[i]);
      }
    }
    return j.accessors.push(result) - 1;
  }
  for (const image of model.images) {
    let bytes = image.bytes,
      mime = image.mime;
    // Use core glTF image formats for Android import.
    if (mime === 'image/webp') {
      if (
        typeof OffscreenCanvas !== 'undefined' &&
        typeof createImageBitmap !== 'undefined'
      ) {
        const bitmap = await createImageBitmap(
          new Blob([bytes], { type: mime }),
        );
        try {
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          canvas.getContext('2d').drawImage(bitmap, 0, 0);
          bytes = new Uint8Array(
            await (
              await canvas.convertToBlob({ type: 'image/png' })
            ).arrayBuffer(),
          );
          mime = 'image/png';
        } finally {
          bitmap.close();
        }
      } else {
        extensions.add('EXT_texture_webp');
      }
    }
    j.images.push({ bufferView: view(bytes), mimeType: mime });
  }
  const textureCache = new Map();
  function texture(spec) {
    if (spec === undefined) return undefined;
    if (typeof spec === 'number') spec = { image: spec };
    const key = JSON.stringify(spec);
    if (textureCache.has(key)) return textureCache.get(key);
    const sampler =
      j.samplers.push({
        wrapS: spec.wrapS ?? 10497,
        wrapT: spec.wrapT ?? 10497,
      }) - 1;
    const tex = { sampler, source: spec.image };
    if (j.images[spec.image].mimeType === 'image/webp') {
      delete tex.source;
      tex.extensions = { EXT_texture_webp: { source: spec.image } };
    }
    const result = { index: j.textures.push(tex) - 1 };
    if (spec.offset || spec.scale || spec.rotation) {
      extensions.add('KHR_texture_transform');
      result.extensions = {
        KHR_texture_transform: {
          offset: spec.offset,
          scale: spec.scale,
          rotation: spec.rotation,
        },
      };
    }
    textureCache.set(key, result);
    return result;
  }
  for (const mat of model.materials) {
    const p = {
      baseColorFactor: mat.color,
      metallicFactor: mat.metalness,
      roughnessFactor: mat.roughness,
      baseColorTexture: texture(mat.baseTexture),
      metallicRoughnessTexture: texture(mat.mrTexture),
    };
    const normalTexture = texture(mat.normalTexture),
      aoTexture = texture(mat.aoTexture);
    const m = {
      pbrMetallicRoughness: p,
      alphaMode: mat.alphaMode || (mat.color[3] < 1 ? 'BLEND' : 'OPAQUE'),
      alphaCutoff: mat.alphaCutoff,
      doubleSided: mat.doubleSided ?? true,
      emissiveFactor: mat.emissive,
      emissiveTexture: texture(mat.emissiveTexture),
      normalTexture: normalTexture && {
        ...normalTexture,
        scale: mat.normalScale,
      },
      occlusionTexture: aoTexture && { ...aoTexture, strength: mat.aoStrength },
    };
    if (mat.unlit) {
      extensions.add('KHR_materials_unlit');
      m.extensions = { KHR_materials_unlit: {} };
    }
    j.materials.push(m);
  }
  for (const chunk of model.chunks) {
    const p = new Float32Array(chunk.p.length);
    for (let i = 0; i < p.length; i++) p[i] = chunk.p[i] * scale;
    const attributes = { POSITION: attribute(p, 3, true) };
    // glTF clients calculate flat normals for primitives without NORMAL.
    // Avoid doubling the size of an STL conversion with redundant normals.
    if (chunk.n) {
      const n = new Float32Array(chunk.n.length);
      for (let i = 0; i < n.length; i += 3) {
        const x = chunk.n[i],
          y = chunk.n[i + 1],
          z = chunk.n[i + 2],
          len = Math.hypot(x, y, z);
        n[i] = len ? x / len : 0;
        n[i + 1] = len ? y / len : 1;
        n[i + 2] = len ? z / len : 0;
      }
      attributes.NORMAL = attribute(n, 3);
    }
    if (chunk.c) attributes.COLOR_0 = attribute(chunk.c, chunk.colorSize);
    if (chunk.uv) attributes.TEXCOORD_0 = attribute(chunk.uv, 2);
    j.meshes[0].primitives.push({ attributes, material: chunk.material });
  }
  j.buffers[0].byteLength = length;
  for (const key of ['images', 'textures', 'samplers'])
    if (!j[key].length) delete j[key];
  if (extensions.size) j.extensionsUsed = [...extensions];
  if (extensions.has('EXT_texture_webp'))
    j.extensionsRequired = ['EXT_texture_webp'];
  const json = new TextEncoder().encode(JSON.stringify(j)),
    padded = (json.length + 3) & ~3;
  const header = new Uint8Array(20),
    h = new DataView(header.buffer);
  h.setUint32(0, 0x46546c67, true);
  h.setUint32(4, 2, true);
  h.setUint32(8, 28 + padded + length, true);
  h.setUint32(12, padded, true);
  h.setUint32(16, 0x4e4f534a, true);
  const pad = new Uint8Array(padded - json.length).fill(32),
    binHeader = new Uint8Array(8),
    b = new DataView(binHeader.buffer);
  b.setUint32(0, length, true);
  b.setUint32(4, 0x004e4942, true);
  return new Blob([header, json, pad, binHeader, ...binary], {
    type: 'model/gltf-binary',
  });
}
