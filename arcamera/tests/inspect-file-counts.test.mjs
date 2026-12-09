import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// The fixture has a single node with no transforms.
class IdentityMatrix {
  m11 = 1; m22 = 1; m33 = 1;
  m12 = 0; m13 = 0; m21 = 0; m23 = 0; m31 = 0; m32 = 0;
  m41 = 0; m42 = 0; m43 = 0;
  translate() { return this; }
  scale() { return this; }
}

const context = vm.createContext({ TextDecoder, DOMMatrix: IdentityMatrix });
for (const file of ['inspect-glb.js', 'inspect-obj.js']) {
  vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}

function triangleGLB(resources) {
  // A JSON chunk with an external buffer exercises the stored-bounds method note.
  const doc = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: 48, uri: 'triangle.bin' }],
    bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 12 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [2] },
    ],
    ...resources,
  };
  const json = Buffer.from(JSON.stringify(doc));
  const chunkSize = Math.ceil(json.length / 4) * 4;
  const glb = Buffer.alloc(20 + chunkSize, 0x20);
  glb.write('glTF', 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(chunkSize, 12);
  glb.write('JSON', 16);
  json.copy(glb, 20);
  return glb.buffer;
}

const triangle = triangleGLB({
  materials: [{ name: 'clay' }, { name: 'glaze' }],
  images: [{ uri: 'red.png' }, { uri: 'blue.png' }, { uri: 'green.png' }],
  textures: [{ source: 0 }],
  animations: [{
    samplers: [{ input: 1, output: 0 }],
    channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
  }],
});

for (const count of ['Materials: 2', 'Textures: 3', 'Animations: 1']) {
  test('GLB shows ' + count + ' alongside the method note', () => {
    const { notes } = context.inspectGLB(triangle, 'triangle.glb');
    assert.ok(notes.includes(count));
    assert.ok(notes.includes('Estimated from stored mesh bounds'));
  });
}

test('GLB omits badges for missing or empty resource lists', () => {
  const { notes } = context.inspectGLB(triangleGLB({ materials: [] }), 'plain.glb');
  assert.deepEqual(Array.from(notes), ['Estimated from stored mesh bounds']);
});

test('OBJ counts vertex records, including unused positions, alongside the unit note', () => {
  const obj = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 2 2 2\nvt 0 0\nvn 0 0 1\nf 1 2 3\n';
  const { notes } = context.inspectOBJ(new TextEncoder().encode(obj).buffer, 'triangle.obj');
  assert.ok(notes.includes('Vertices: 4'));
  assert.ok(notes.includes('Select the export unit for this OBJ'));
});
