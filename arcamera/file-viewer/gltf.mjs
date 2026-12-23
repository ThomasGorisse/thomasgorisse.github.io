import {
  Matrix4,
  Matrix3,
  Vector3,
  Quaternion,
} from './vendor/three.core.min.mjs';
import { Model, check, text, MiB, MAX_TRIANGLES } from './model.mjs';
import { resolvePath } from './zip.mjs';

const COMPONENTS = {
  5120: ['Int8', 1, 127],
  5121: ['Uint8', 1, 255],
  5122: ['Int16', 2, 32767],
  5123: ['Uint16', 2, 65535],
  5125: ['Uint32', 4, 4294967295],
  5126: ['Float32', 4, 1],
};
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function container(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || view.getUint32(0, true) !== 0x46546c67) {
    check(bytes.length <= 64 * MiB, 'limit');
    return { json: JSON.parse(text(bytes)) };
  }
  check(
    view.getUint32(4, true) === 2 && view.getUint32(8, true) === bytes.length,
  );
  let json, bin;
  for (let i = 12; i + 8 <= bytes.length;) {
    const length = view.getUint32(i, true),
      type = view.getUint32(i + 4, true);
    i += 8;
    check(i + length <= bytes.length && length % 4 === 0);
    const data = bytes.subarray(i, i + length);
    if (type === 0x4e4f534a) {
      check(length <= 32 * MiB, 'limit');
      json = JSON.parse(text(data));
    }
    if (type === 0x004e4942) bin = data;
    i += length;
  }
  check(json);
  return { json, bin };
}
async function resource(uri, zip, path, limit) {
  check(typeof uri === 'string', 'missing-resource');
  if (uri.startsWith('data:')) {
    const comma = uri.indexOf(',');
    check(comma >= 0 && /;base64$/i.test(uri.slice(0, comma)), 'unsupported');
    check(uri.length - comma <= limit * 1.4, 'limit');
    const decoded = atob(uri.slice(comma + 1));
    return Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  }
  check(zip, 'missing-resource');
  return zip.read(resolvePath(path, decodeURIComponent(uri)), limit);
}
function range(data, offset = 0, length) {
  check(
    data &&
      Number.isSafeInteger(offset) &&
      Number.isSafeInteger(length) &&
      offset >= 0 &&
      length >= 0 &&
      offset + length <= data.length,
  );
  return data.subarray(offset, offset + length);
}
function reader(data, offset, stride, count, component, size, normalized) {
  check(
    component &&
      size &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= 9_600_000,
    'limit',
  );
  const [type, width, max] = component;
  check(Number.isInteger(stride) && stride >= width * size);
  const bytes = range(
    data,
    offset,
    count ? (count - 1) * stride + size * width : 0,
  );
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return (i, j) => {
    check(Number.isInteger(i) && i >= 0 && i < count && j < size);
    const value = view['get' + type](i * stride + j * width, true);
    return normalized ? Math.max(-1, value / max) : value;
  };
}

let dracoPromise;
async function decodeDraco(data, ext, primitive, json) {
  check(data && data.length <= 64 * MiB, 'limit');
  const position = json.accessors[primitive.attributes.POSITION],
    indicesAccessor = json.accessors[primitive.indices];
  check(
    position &&
      Number.isInteger(position.count) &&
      position.count <= 9_600_000 &&
      position.count >= 0 &&
      (!indicesAccessor ||
        (indicesAccessor.count >= 0 &&
          indicesAccessor.count <= MAX_TRIANGLES * 3)),
    'limit',
  );

  if (!dracoPromise)
    dracoPromise = import('./vendor/draco.mjs').then(
      async ({ default: factory }) => {
        const response = await fetch(
          new URL('./vendor/draco_decoder.wasm', import.meta.url),
        );
        check(response.ok, 'compression');
        const wasmBinary = await response.arrayBuffer();
        return new Promise((resolve, reject) =>
          factory({
            wasmBinary,
            onModuleLoaded: (module) => resolve({ module }),
            onAbort: reject,
          }),
        );
      },
    );
  const { module: d } = await dracoPromise;
  const decoder = new d.Decoder(),
    mesh = new d.Mesh();
  const attributes = {};
  try {
    const status = decoder.DecodeArrayToMesh(
      new Int8Array(data.buffer, data.byteOffset, data.byteLength),
      data.length,
      mesh,
    );
    check(status.ok() && mesh.ptr, 'compression');
    check(
      mesh.num_faces() <= MAX_TRIANGLES && mesh.num_points() <= 9_600_000,
      'limit',
    );
    const count = mesh.num_faces() * 3;
    let decodedBytes = count * 4;
    let ptr = d._malloc(count * 4);
    check(ptr, 'limit');
    let indices;
    try {
      check(
        decoder.GetTrianglesUInt32Array(mesh, count * 4, ptr),
        'compression',
      );
      indices = new Uint32Array(d.HEAPU8.buffer, ptr, count).slice();
    } finally {
      d._free(ptr);
    }
    for (const [name, id] of Object.entries(ext.attributes)) {
      if (!['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0'].includes(name))
        continue;
      const a = decoder.GetAttributeByUniqueId(mesh, id),
        size = a.num_components();
      const length = mesh.num_points() * size;
      check(
        length <= 24_000_000 && (decodedBytes += length * 4) <= 128 * MiB,
        'limit',
      );
      const accessor = json.accessors[primitive.attributes[name]];
      const type = accessor.componentType,
        normalized = accessor.normalized;
      ptr = d._malloc(length * 4);
      check(ptr, 'limit');
      let values;
      try {
        check(
          decoder.GetAttributeDataArrayForAllPoints(
            mesh,
            a,
            d.DT_FLOAT32,
            length * 4,
            ptr,
          ),
          'compression',
        );
        values = new Float32Array(d.HEAPU8.buffer, ptr, length).slice();
      } finally {
        d._free(ptr);
      }
      attributes[name] = { count: mesh.num_points(), size };
      const n = mesh.num_points();
      attributes[name].get = (i, j) => {
        check(Number.isInteger(i) && i >= 0 && i < n && j < size);
        return normalized
          ? Math.max(-1, values[i * size + j] / COMPONENTS[type][2])
          : values[i * size + j];
      };
    }
    return { attributes, indices: { count, size: 1, get: (i) => indices[i] } };
  } finally {
    d.destroy(mesh);
    d.destroy(decoder);
  }
}

export async function parseGLTF(bytes, zip, path = '') {
  const { json: j, bin } = container(bytes);
  check(j.asset?.version?.startsWith('2'), 'unsupported');
  const supported = new Set([
    'EXT_meshopt_compression',
    'KHR_draco_mesh_compression',
    'KHR_mesh_quantization',
    'EXT_texture_webp',
    'KHR_texture_transform',
    'KHR_materials_unlit',
  ]);
  const model = new Model(extensionName(path), 'm', true);
  model.materials[0] = { color: [1, 1, 1, 1], roughness: 1, metalness: 1 };
  if ((j.extensionsUsed || []).some((x) => !supported.has(x)))
    model.notices.add('unsupported-material');
  check(
    (j.extensionsRequired || []).every((x) => supported.has(x) || /^KHR_(materials_|lights_|xmp)/.test(x),
    ),
    'unsupported',
  );
  check(
    (j.nodes || []).length <= 20000 &&
      (j.bufferViews || []).length <= 20000 &&
      (j.accessors || []).length <= 20000,
    'limit',
  );
  let total = 0;
  const buffers = [];
  for (const [i, b] of (j.buffers || []).entries()) {
    check(
      Number.isSafeInteger(b.byteLength) &&
        b.byteLength >= 0 &&
        (total += b.byteLength) <= 200 * MiB,
      'limit',
    );
    buffers.push(
      b.uri
        ? await resource(b.uri, zip, path, 160 * MiB)
        : i === 0
          ? bin
          : undefined,
    );
  }
  const views = [];
  for (const v of j.bufferViews || []) {
    const ext = v.extensions?.EXT_meshopt_compression;
    if (ext) {
      check(
        Number.isInteger(ext.count) &&
          Number.isInteger(ext.byteStride) &&
          ext.count * ext.byteStride === v.byteLength &&
          v.byteLength >= 0 &&
          (total += v.byteLength) <= 240 * MiB,
        'limit',
      );
      const { MeshoptDecoder } = await import('./vendor/meshopt.mjs');
      await MeshoptDecoder.ready;
      const out = new Uint8Array(v.byteLength);
      const input = range(buffers[ext.buffer], ext.byteOffset, ext.byteLength);
      try {
        MeshoptDecoder.decodeGltfBuffer(
          out,
          ext.count,
          ext.byteStride,
          input,
          ext.mode,
          ext.filter,
        );
      } catch {
        check(false, 'compression');
      }
      views.push(out);
    } else views.push(range(buffers[v.buffer], v.byteOffset, v.byteLength));
  }
  const cache = new Map();
  function accessor(id) {
    if (id === undefined) return undefined;
    if (cache.has(id)) return cache.get(id);
    const a = j.accessors[id],
      component = COMPONENTS[a.componentType],
      size = SIZES[a.type];
    check(
      component &&
        size &&
        Number.isInteger(a.count) &&
        a.count >= 0 &&
        a.count <= 9_600_000,
      'limit',
    );
    let get =
      a.bufferView === undefined
        ? () => 0
        : reader(
            views[a.bufferView],
            a.byteOffset || 0,
            j.bufferViews[a.bufferView].byteStride || component[1] * size,
            a.count,
            component,
            size,
            a.normalized,
          );
    if (a.sparse) {
      const s = a.sparse,
        sc = COMPONENTS[s.indices.componentType];
      check(s.count <= a.count && s.count <= 1_000_000 && sc, 'limit');
      const index = reader(
        views[s.indices.bufferView],
        s.indices.byteOffset || 0,
        sc[1],
        s.count,
        sc,
        1,
        false,
      );
      const value = reader(
        views[s.values.bufferView],
        s.values.byteOffset || 0,
        component[1] * size,
        s.count,
        component,
        size,
        a.normalized,
      );
      const sparse = new Map();
      for (let i = 0; i < s.count; i++) sparse.set(index(i, 0), i);
      const base = get;
      get = (i, k) => (sparse.has(i) ? value(sparse.get(i), k) : base(i, k));
    }
    const result = { get, size, count: a.count };
    cache.set(id, result);
    return result;
  }

  const imageIds = new Map();
  async function texture(info) {
    if (!info) return undefined;
    const t = j.textures[info.index],
      index = t.extensions?.EXT_texture_webp?.source ?? t.source;
    const transform = info.extensions?.KHR_texture_transform || {};
    if ((transform.texCoord ?? info.texCoord ?? 0) !== 0) {
      model.notices.add('unsupported-material');
      return undefined;
    }
    if (!imageIds.has(index)) {
      const image = j.images[index];
      const data = image.uri
        ? await resource(image.uri, zip, path, 16 * MiB)
        : views[image.bufferView];
      const mime =
        image.mimeType ||
        /^data:([^;]+)/.exec(image.uri || '')?.[1] ||
        (/\.png$/i.test(image.uri)
          ? 'image/png'
          : /\.webp$/i.test(image.uri)
            ? 'image/webp'
            : 'image/jpeg');
      check(
        data &&
          data.length <= 16 * MiB &&
          ['image/png', 'image/jpeg', 'image/webp'].includes(mime),
        'limit',
      );
      imageIds.set(index, model.image(data, mime));
    }
    const sampler = j.samplers?.[t.sampler] || {};
    return {
      image: imageIds.get(index),
      wrapS: sampler.wrapS ?? 10497,
      wrapT: sampler.wrapT ?? 10497,
      offset: transform.offset,
      scale: transform.scale,
      rotation: transform.rotation,
    };
  }
  for (const m of j.materials || []) {
    const old = m.extensions?.KHR_materials_pbrSpecularGlossiness;
    const p =
      m.pbrMetallicRoughness ||
      (old && {
        baseColorFactor: old.diffuseFactor,
        baseColorTexture: old.diffuseTexture,
        metallicFactor: 0,
        roughnessFactor: 1 - (old.glossinessFactor ?? 1),
      }) ||
      {};
    model.material({
      color: p.baseColorFactor || [1, 1, 1, 1],
      metalness: p.metallicFactor ?? 1,
      roughness: p.roughnessFactor ?? 1,
      baseTexture: await texture(p.baseColorTexture),
      mrTexture: await texture(p.metallicRoughnessTexture),
      normalTexture: await texture(m.normalTexture),
      normalScale: m.normalTexture?.scale ?? 1,
      emissiveTexture: await texture(m.emissiveTexture),
      emissive: m.emissiveFactor,
      aoTexture: await texture(m.occlusionTexture),
      aoStrength: m.occlusionTexture?.strength,
      alphaMode: m.alphaMode,
      alphaCutoff: m.alphaCutoff,
      doubleSided: m.doubleSided,
      unlit: !!m.extensions?.KHR_materials_unlit,
    });
  }
  const scene = j.scenes?.[j.scene ?? 0],
    nodes = j.nodes || [];
  const children = new Set(nodes.flatMap((n) => n.children || []));
  const roots =
    scene?.nodes || nodes.map((_, i) => i).filter((i) => !children.has(i));
  let visits = 0;
  const v = new Vector3(),
    normal = new Vector3();
  const decoded = new Map();
  async function visit(id, parent, ancestry) {
    check(++visits <= 20000 && ancestry.length < 64, 'limit');
    check(!ancestry.includes(id) && nodes[id]);
    const node = nodes[id];
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3().fromArray(node.translation || [0, 0, 0]),
          new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]),
          new Vector3().fromArray(node.scale || [1, 1, 1]),
        );
    const matrix = parent.clone().multiply(local),
      normalMatrix = new Matrix3().getNormalMatrix(matrix);
    if (node.skin !== undefined || node.weights)
      model.notices.add('static-pose');
    for (const prim of j.meshes?.[node.mesh]?.primitives || []) {
      if (![4, 5, 6].includes(prim.mode ?? 4)) {
        model.notices.add('unsupported-primitive');
        continue;
      }
      let attributes, indices;
      const draco = prim.extensions?.KHR_draco_mesh_compression;
      if (draco) {
        if (!decoded.has(prim))
          decoded.set(
            prim,
            await decodeDraco(views[draco.bufferView], draco, prim, j),
          );
        ({ attributes, indices } = decoded.get(prim));
      } else {
        attributes = Object.fromEntries(
          Object.entries(prim.attributes).map(([k, a]) => [k, accessor(a)]),
        );
        indices = accessor(prim.indices);
      }
      const pos = attributes.POSITION,
        norm = attributes.NORMAL,
        color = attributes.COLOR_0,
        uv = attributes.TEXCOORD_0;
      check(
        pos?.size === 3 &&
          (!norm || norm.size === 3) &&
          (!uv || uv.size === 2) &&
          (!color || [3, 4].includes(color.size)),
      );
      if (prim.targets) model.notices.add('static-pose');
      const length = indices?.count ?? pos.count,
        mode = prim.mode ?? 4;
      const reverse = matrix.determinant() < 0;
      const index = (i) => (indices ? indices.get(i, 0) : i);
      const ntri = mode === 4 ? Math.floor(length / 3) : length - 2;
      check(ntri >= 0 && ntri + model.triangles <= MAX_TRIANGLES, 'limit');
      const p = new Float64Array(9),
        n = norm && new Float32Array(9),
        c = color && new Float32Array(color.size * 3),
        u = uv && new Float32Array(6);
      for (let t = 0; t < ntri; t++) {
        const face =
          mode === 4
            ? [3 * t, 3 * t + 1, 3 * t + 2]
            : mode === 5
              ? t % 2
                ? [t + 1, t, t + 2]
                : [t, t + 1, t + 2]
              : [0, t + 1, t + 2];
        if (reverse) [face[1], face[2]] = [face[2], face[1]];
        for (let k = 0; k < 3; k++) {
          const i = index(face[k]);
          check(Number.isInteger(i) && i >= 0 && i < pos.count);
          v.set(pos.get(i, 0), pos.get(i, 1), pos.get(i, 2))
            .applyMatrix4(matrix)
            .toArray(p, k * 3);
          if (norm)
            normal
              .set(norm.get(i, 0), norm.get(i, 1), norm.get(i, 2))
              .applyNormalMatrix(normalMatrix)
              .toArray(n, k * 3);
          if (color)
            for (let a = 0; a < color.size; a++)
              c[k * color.size + a] = color.get(i, a);
          if (uv) {
            u[k * 2] = uv.get(i, 0);
            u[k * 2 + 1] = uv.get(i, 1);
          }
        }
        model.triangle(
          p,
          prim.material === undefined ? 0 : prim.material + 1,
          n,
          c,
          u,
        );
      }
    }
    for (const child of node.children || [])
      await visit(child, matrix, [...ancestry, id]);
  }
  for (const id of roots) await visit(id, new Matrix4(), []);
  return model.finish();
}
function extensionName(path) {
  return path.toLowerCase().endsWith('.gltf') ? 'glTF' : 'GLB';
}
