// Read the default scene in its static pose. Keep imported buffers on the device.
function inspectGLB(buffer, name) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 || view.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error('Expected a binary glTF 2.0 file.');
  }
  const headerSize = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, headerSize)));
  const chunk = 20 + headerSize;
  const hasBin = chunk + 8 <= buffer.byteLength && view.getUint32(chunk + 4, true) === 0x004e4942;
  const nodes = doc.nodes || [];
  const scene = doc.scenes?.[doc.scene ?? 0];
  const rawMin = [Infinity, Infinity, Infinity], rawMax = [-Infinity, -Infinity, -Infinity];
  const edges = [], notes = new Set(), visited = new Set();
  let tris = 0;

  function reader(accessor, dimensions) {
    const bv = doc.bufferViews?.[accessor?.bufferView];
    if (!hasBin || !bv || bv.buffer !== 0 || accessor.sparse || bv.extensions?.EXT_meshopt_compression) return null;
    const types = { 5120: [1, 'getInt8'], 5122: [2, 'getInt16'], 5121: [1, 'getUint8'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] };
    const type = types[accessor.componentType];
    if (!type) return null;
    const stride = bv.byteStride || type[0] * dimensions;
    const start = (bv.byteOffset || 0) + (accessor.byteOffset || 0);
    const end = start + stride * (accessor.count - 1) + type[0] * dimensions;
    if (end > (bv.byteOffset || 0) + bv.byteLength || end > view.getUint32(chunk, true) || chunk + 8 + end > buffer.byteLength) {
      throw new Error('Incomplete GLB geometry.');
    }
    return (i, axis = 0) => {
      if (i >= accessor.count) throw new Error('Invalid GLB vertex index.');
      return view[type[1]](chunk + 8 + start + stride * i + type[0] * axis, true);
    };
  }

  function include(point) {
    for (let k = 0; k < 3; k++) {
      if (!Number.isFinite(point[k])) throw new Error('Invalid vertex position.');
      rawMin[k] = Math.min(rawMin[k], point[k]);
      rawMax[k] = Math.max(rawMax[k], point[k]);
    }
    return point;
  }

  function visit(id, parent) {
    const node = nodes[id];
    if (!node || visited.has(id)) throw new Error('Invalid GLB scene hierarchy.');
    visited.add(id);
    let matrix;
    if (node.matrix) matrix = parent.multiply(new DOMMatrix(node.matrix));
    else {
      const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
      matrix = parent.translate(...(node.translation || [0, 0, 0]));
      if (x || y || z) matrix = matrix.rotateAxisAngle(x, y, z, 2 * Math.atan2(Math.hypot(x, y, z), w) * 180 / Math.PI);
      matrix = matrix.scale(...(node.scale || [1, 1, 1]));
    }
    function world(x, y, z) {
      return [matrix.m11*x + matrix.m21*y + matrix.m31*z + matrix.m41,
              matrix.m12*x + matrix.m22*y + matrix.m32*z + matrix.m42,
              matrix.m13*x + matrix.m23*y + matrix.m33*z + matrix.m43];
    }
    for (const prim of doc.meshes?.[node.mesh]?.primitives || []) {
      const pos = doc.accessors?.[prim.attributes?.POSITION];
      if (!pos) continue;
      const idx = doc.accessors?.[prim.indices];
      const count = (idx || pos).count;
      const mode = prim.mode ?? 4;
      const triangles = mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
      tris += triangles;
      const maximum = {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[pos.componentType];
      const coordinate = value => pos.normalized ? Math.max(-1, value / maximum) : value;
      const posAt = !prim.extensions?.KHR_draco_mesh_compression && reader(pos, 3);
      if (node.skin != null || prim.targets) notes.add('Base mesh before deformation');
      if (node.extensions?.EXT_mesh_gpu_instancing) throw new Error('Instanced GLB bounds are not supported.');
      if (posAt) {
        const vertex = i => world(coordinate(posAt(i)), coordinate(posAt(i, 1)), coordinate(posAt(i, 2)));
        const indexAt = idx ? reader(idx, 1) : i => i;
        if (indexAt) {
          for (let i = 0; i < count; i++) include(vertex(indexAt(i)));
        } else {
          for (let i = 0; i < pos.count; i++) include(vertex(i));
          notes.add('Bounds include all stored vertices');
        }
        if (indexAt) {
          const step = Math.max(1, Math.ceil(triangles / 350));
          for (let t = 0; t < triangles && edges.length < 4500; t += step) {
            const first = mode === 4 ? t * 3 : t;
            const a = vertex(indexAt(mode === 6 ? 0 : first));
            const b = vertex(indexAt(first + 1)), c = vertex(indexAt(first + 2));
            edges.push([a, b], [b, c], [c, a]);
          }
        }
      } else {
        if (!pos.min || !pos.max) throw new Error('The model has no readable position bounds.');
        notes.add('Estimated from stored mesh bounds');
        const corners = Array.from({length: 8}, (_, i) => include(world(
          coordinate((i & 1 ? pos.max : pos.min)[0]), coordinate((i & 2 ? pos.max : pos.min)[1]), coordinate((i & 4 ? pos.max : pos.min)[2]))));
        for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push([corners[i], corners[i | bit]]);
      }
    }
    for (const child of node.children || []) visit(child, matrix);
  }
  for (const id of scene?.nodes || []) visit(id, new DOMMatrix());
  if (!Number.isFinite(rawMin[0])) throw new Error('No measurable mesh in the default scene.');
  for (const [label, entries] of [['Materials', doc.materials], ['Textures', doc.images], ['Animations', doc.animations]]) {
    if (Array.isArray(entries) && entries.length) notes.add(label + ': ' + entries.length);
  }
  return { name, rawMin, rawMax, tris, bytes: buffer.byteLength, format: 'GLB', defaultUnit: 'm', notes: [...notes], edges };
}
