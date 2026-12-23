import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readFile, openSource, readSource } from '../file-viewer/read.mjs';
import { binaryGLB, binarySTL } from '../file-viewer/export.mjs';
import { crc32 } from '../file-viewer/zip.mjs';

const file = (name, bytes) => new File([bytes], name);
const stl = (count, declared = count) => {
  const bytes = new Uint8Array(84 + count * 50),
    d = new DataView(bytes.buffer);
  d.setUint32(80, declared, true);
  for (let i = 0; i < count; i++) {
    const points = [0, 0, 0, 10, 0, 0, 0, 20, i === count - 1 ? 30 : 1];
    points.forEach((v, j) => d.setFloat32(96 + i * 50 + j * 4, v, true));
  }
  return bytes;
};
function zip(entries, { compressed = false, bomb = false } = {}) {
  const local = [],
    central = [];
  let offset = 0;
  for (const [name, value] of Object.entries(entries)) {
    const raw = Buffer.from(value),
      key = Buffer.from(name),
      data = compressed ? deflateRawSync(raw) : raw;
    const length = bomb ? 0x7fffffff : raw.length;
    const l = Buffer.alloc(30),
      c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50);
    l.writeUInt16LE(20, 4);
    l.writeUInt16LE(compressed ? 8 : 0, 8);
    l.writeUInt32LE(crc32(raw), 14);
    l.writeUInt32LE(data.length, 18);
    l.writeUInt32LE(length, 22);
    l.writeUInt16LE(key.length, 26);
    c.writeUInt32LE(0x02014b50);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(compressed ? 8 : 0, 10);
    c.writeUInt32LE(crc32(raw), 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(length, 24);
    c.writeUInt16LE(key.length, 28);
    c.writeUInt32LE(offset, 42);
    local.push(l, key, data);
    central.push(c, key);
    offset += l.length + key.length + data.length;
  }
  const end = Buffer.alloc(22),
    n = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(n, 8);
  end.writeUInt16LE(n, 10);
  end.writeUInt32LE(
    central.reduce((total, x) => total + x.length, 0),
    12,
  );
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}
const xml = (body, unit = 'millimeter') =>
  `<model unit="${unit}" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">${body}</model>`;
const triangleMesh = (props = '') =>
  `<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="20" z="30"/></vertices><triangles><triangle v1="0" v2="1" v3="2" ${props}/></triangles></mesh>`;
const dimensions = (m) => m.max.map((v, i) => v - m.min[i]);
const close = (actual, expected) =>
  actual.forEach((v, i) =>
    assert.ok(Math.abs(v - expected[i]) < 1e-5, `${v} != ${expected[i]}`),
  );

test('600k binary STL triangles keep full source dimensions in a reduced preview', async () => {
  const model = await readFile(file('large.stl', stl(600000)));
  assert.equal(model.triangles, 600000);
  assert.equal(model.unitKnown, false);
  assert.deepEqual(dimensions(model), [10, 30, 20]);
  const preview = model.preview(100000);
  assert.ok(preview.drawn < 110000);
  assert.deepEqual(preview.max, model.max);
});
test('binary STL wrong count in either direction and a partial final triangle', async () => {
  for (const declared of [1, 10]) {
    const bytes = stl(3, declared).subarray(0, 84 + 2 * 50 + 20);
    const model = await readFile(file('broken.stl', bytes));
    assert.equal(model.triangles, 2);
    assert.ok(model.notices.has('partial-stl'));
  }
});
test('ASCII STL recovers a complete facet and flags truncated text', async () => {
  const model = await readFile(
    file(
      'ascii.stl',
      'solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 2 0 0\nvertex 0 4 5\nendloop\nendfacet\nfacet normal 1 0 0\nvertex 0 0 0',
    ),
  );
  assert.equal(model.triangles, 1);
  assert.deepEqual(dimensions(model), [2, 5, 4]);
  assert.ok(model.notices.has('partial-stl'));
});
test('large OBJ handles negative indices and does not lose the last triangle', async () => {
  const obj =
    'v 0 0 0\nv 5 0 0\nv 0 6 7\n' +
    'f -3 -2 -1\n'.repeat(160000) +
    'v 200 300 400\nf 1 2 4\n';
  const model = await readFile(file('large.obj', obj));
  assert.equal(model.triangles, 160001);
  assert.deepEqual(dimensions(model), [200, 300, 400]);
});
test('production 3MF reads external objects, recursive transforms, and build units', async () => {
  const root = xml(
    '<resources><object id="1"><components><component objectid="9" p:path="/3D/Objects/part.model" transform="2 0 0 0 2 0 0 0 2 5 6 7"/></components></object></resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 100 200 300"/></build>',
    'centimeter',
  );
  const part = xml(
    '<resources><object id="9">' + triangleMesh() + '</object></resources>',
    'centimeter',
  );
  const model = await readFile(
    file(
      'production.3mf',
      zip(
        { '3D/3dmodel.model': root, '3D/Objects/part.model': part },
        { compressed: true },
      ),
    ),
  );
  assert.equal(model.unit, 'cm');
  assert.equal(model.unitKnown, true);
  assert.deepEqual(model.min, [105, 307, -246]);
  assert.deepEqual(dimensions(model), [20, 60, 40]);
});
test('3MF base materials, color groups and Bambu filament metadata', async () => {
  const root = xml(
    '<resources><basematerials id="3"><base name="red" displaycolor="#FF0000"/></basematerials><m:colorgroup id="4"><m:color color="#00FF00"/><m:color color="#0000FF"/></m:colorgroup><object id="1" pid="3" pindex="0">' +
      triangleMesh() +
      '</object><object id="2">' +
      triangleMesh('pid="4" p1="0" p2="1" p3="0"') +
      '</object><object id="3">' +
      triangleMesh() +
      '</object></resources><build><item objectid="1"/><item objectid="2"/><item objectid="3"/></build>',
  );
  const model = await readFile(
    file(
      'colored.3mf',
      zip({
        '3D/3dmodel.model': root,
        'Metadata/project_settings.config': '{"filament_colour":["#FFFF00"]}',
        'Metadata/model_settings.config':
          '<config><object id="3"><metadata key="extruder" value="1"/></object></config>',
      }),
    ),
  );
  const colors = [...model.chunks[0].c];
  assert.deepEqual(colors.slice(0, 3), [1, 0, 0]);
  assert.deepEqual(colors.slice(9, 18), [0, 1, 0, 0, 0, 1, 0, 1, 0]);
  assert.deepEqual(colors.slice(18, 21), [1, 1, 0]);
  const glb = await binaryGLB(model);
  const reopened = await readFile(file('color.glb', glb));
  assert.deepEqual([...reopened.chunks[0].c], colors);
});
test('two STL archive choices and one automatic choice', async () => {
  const source = await openSource(
    file(
      'two.zip',
      zip(
        { 'first.stl': stl(1), 'dir/second.stl': stl(2) },
        { compressed: true },
      ),
    ),
  );
  assert.deepEqual(source.choices, ['first.stl', 'dir/second.stl']);
  assert.equal((await readSource(source, 'dir/second.stl')).triangles, 2);
  assert.equal(
    (await readFile(file('one.zip', zip({ 'first.stl': stl(1) })))).triangles,
    1,
  );
});
test('malicious zip entry rejected before inflation and invalid paths rejected', async () => {
  await assert.rejects(
    readFile(
      file(
        'bomb.zip',
        zip({ 'bomb.stl': stl(1) }, { compressed: true, bomb: true }),
      ),
    ),
    { code: 'limit' },
  );
  await assert.rejects(
    openSource(file('traversal.zip', zip({ '../bad.stl': stl(1) }))),
    { code: 'archive' },
  );
  const wrong = zip({ 'bad.stl': stl(1) }, { compressed: true });
  // Forge the uncompressed length to make the stream exceed its quota.
  const end = wrong.length - 22,
    central = wrong.readUInt32LE(end + 16);
  wrong.writeUInt32LE(1, central + 24);
  await assert.rejects(readFile(file('wrong.zip', wrong)), { code: 'archive' });
  // A damaged download: same length, wrong checksum.
  const damaged = zip({ 'bad.stl': stl(1) }, { compressed: true });
  const directory = damaged.readUInt32LE(damaged.length - 6);
  damaged.writeUInt32LE(1234, directory + 16);
  await assert.rejects(readFile(file('damaged.zip', damaged)), {
    code: 'archive',
  });
});
test('STL to GLB dimensions round trip uses meters and Y up; STL export uses mm', async () => {
  const model = await readFile(file('source.stl', stl(4)));
  const glb = await binaryGLB(model, 'cm');
  const converted = await readFile(file('converted.glb', glb));
  assert.equal(converted.unit, 'm');
  assert.equal(converted.unitKnown, true);
  close(dimensions(converted), [0.1, 0.3, 0.2]);
  const out = await binarySTL(converted);
  const reopened = await readFile(file('roundtrip.stl', out));
  close(dimensions(reopened), [100, 300, 200]);
});
test('ASCII and binary PLY mesh', async () => {
  const header =
    'ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n';
  const a = await readFile(
    file('mesh.ply', header + '0 0 0\n1 0 0\n0 2 3\n3 0 1 2\n'),
  );
  assert.deepEqual(dimensions(a), [1, 2, 3]);
  const body = Buffer.alloc(49);
  [0, 0, 0, 1, 0, 0, 0, 2, 3].forEach((v, i) => body.writeFloatLE(v, i * 4));
  body[36] = 3;
  [0, 1, 2].forEach((v, i) => body.writeInt32LE(v, 37 + i * 4));
  const b = await readFile(
    file(
      'mesh.ply',
      Buffer.concat([
        Buffer.from(header.replace('ascii', 'binary_little_endian')),
        body,
      ]),
    ),
  );
  assert.deepEqual(dimensions(b), [1, 2, 3]);
});
test('self-contained glTF uses node transforms without external requests', async () => {
  const b = Buffer.alloc(36);
  [0, 0, 0, 1, 0, 0, 0, 2, 3].forEach((v, i) => b.writeFloatLE(v, i * 4));
  const j = {
    asset: { version: '2.0' },
    buffers: [
      {
        byteLength: b.length,
        uri: 'data:application/octet-stream;base64,' + b.toString('base64'),
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: b.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [{ mesh: 0, scale: [2, 3, 4], translation: [1, 2, 3] }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  const m = await readFile(file('test.gltf', JSON.stringify(j)));
  assert.deepEqual(dimensions(m), [2, 6, 12]);
  assert.deepEqual(m.min, [1, 2, 3]);
});
test('OBJ ZIP resolves MTL and a local texture with UVs', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
    'base64',
  );
  const obj =
    'mtllib material.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nusemtl painted\nf 1/1 2/2 3/3\n';
  const model = await readFile(
    file(
      'textured.zip',
      zip({
        'folder/model.obj': obj,
        'folder/material.mtl':
          'newmtl painted\nKd 1 0 0\nmap_Kd textures/pixel.png\n',
        'folder/textures/pixel.png': png,
      }),
    ),
  );
  assert.equal(model.images.length, 1);
  assert.deepEqual(model.materials[1].color, [1, 0, 0, 1]);
  assert.deepEqual([...model.chunks[0].uv], [0, 1, 1, 1, 0, 0]);
  const reopened = await readFile(file('model.glb', await binaryGLB(model)));
  assert.equal(reopened.images.length, 1);
  assert.deepEqual(reopened.materials[2].color, [1, 0, 0, 1]);
});

test('GLB vertex RGBA survives preview preparation and export', async () => {
  const values = new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0.5, 0, 1, 0, 1, 0, 0, 1, 0.25,
  ]);
  const j = {
    asset: { version: '2.0' },
    buffers: [
      {
        byteLength: values.byteLength,
        uri:
          'data:application/octet-stream;base64,' +
          Buffer.from(values.buffer).toString('base64'),
      },
    ],
    bufferViews: [
      { buffer: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 48 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC4' },
    ],
    materials: [
      { alphaMode: 'BLEND', pbrMetallicRoughness: { metallicFactor: 0 } },
    ],
    meshes: [
      {
        primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, material: 0 }],
      },
    ],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
  };
  const model = await readFile(file('alpha.gltf', JSON.stringify(j)));
  const { preparePreview } = await import('../file-viewer/model.mjs');
  assert.equal(preparePreview(model.preview(1000)).chunks[0].colorSize, 4);
  const reopened = await readFile(file('alpha.glb', await binaryGLB(model)));
  assert.deepEqual([...reopened.chunks[0].c], [...values.slice(9)]);
});

test('worker retains the full mesh after transferring a preview and allows another archive choice', async () => {
  const { Worker } = await import('node:worker_threads');
  const entry = new URL('../file-viewer/worker.mjs', import.meta.url).href;
  const script = `
    import { parentPort } from 'node:worker_threads';
    globalThis.self={postMessage:(message,transfer)=>parentPort.postMessage(message,transfer)};
    await import(${JSON.stringify(entry)});
    parentPort.on('message', data=>{
      if(data.file)data.file=new File([data.file],data.name);
      self.onmessage({data});
    });
  `;
  const worker = new Worker(
    new URL('data:text/javascript,' + encodeURIComponent(script)),
  );
  function command(data, expected) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('worker timeout'));
      }, 10000);
      function cleanup() {
        clearTimeout(timer);
        worker.off('message', message);
        worker.off('error', error);
      }
      function error(err) {
        cleanup();
        reject(err);
      }
      function message(event) {
        if (event.type === 'error') error(new Error(event.detail.code));
        if (event.type === expected) {
          cleanup();
          resolve(event.detail);
        }
      }
      worker.on('message', message);
      worker.on('error', error);
      worker.postMessage(data);
    });
  }
  try {
    const archive = file(
      'models.zip',
      zip({ 'first.stl': stl(1), 'second.stl': stl(5) }),
    );
    const choice = await command(
      { type: 'open', file: archive, name: archive.name, limit: 1000 },
      'choice',
    );
    assert.deepEqual(choice.choices, ['first.stl', 'second.stl']);
    const first = await command(
      { type: 'choose', choice: 'first.stl', limit: 1000 },
      'ready',
    );
    assert.equal(first.triangles, 1);
    const second = await command(
      { type: 'choose', choice: 'second.stl', limit: 1000 },
      'ready',
    );
    assert.equal(second.triangles, 5);
    assert.equal(second.chunks[0].n.length, 45);
    const saved = await command(
      { type: 'save', format: 'glb', unit: 'mm' },
      'saved',
    );
    assert.equal((await readFile(file('saved.glb', saved.blob))).triangles, 5);
  } finally {
    await worker.terminate();
  }
});

test('3MF mesh lists: any XML spelling a writer may choose', async () => {
  const model = await readFile(
    file(
      'spelling.3mf',
      zip({
        '3D/3dmodel.model':
          `<?xml version="1.0"?><!-- <vertices> in a comment --><c:model xmlns:c="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" unit='millimeter'><c:resources><c:object id="1"><c:mesh><c:vertices >
          <!-- > first --><c:vertex z='0' y = "0" x="0"/><c:vertex x="1e1" y="+0.0" z="-0"></c:vertex>
          <c:vertex x="0" y="20.5000000000000000" z="0" /><c:vertex x="0" y="0" z="30"/></c:vertices>
          <c:triangles><c:triangle v1="0" v2="1" v3="2" paint_color="1C2C>4C"/><c:triangle v3="3" v2="1" v1="0"/></c:triangles></c:mesh></c:object></c:resources><c:build><c:item objectid="1"/></c:build></c:model>`,
      }),
    ),
  );
  assert.equal(model.triangles, 2);
  close(dimensions(model), [10, 30, 20.5]);
  for (const mesh of [
    '<vertices><vertex x="a" y="0" z="0"/></vertices><triangles><triangle v1="0" v2="0" v3="0"/></triangles>',
    '<vertices><vertex x="1" y="0"/></vertices><triangles><triangle v1="0" v2="0" v3="0"/></triangles>',
    '<vertices><vertex x="1" y="0" z="0"/></vertices><triangles><triangle v1="0" v2="0" v3="7"/></triangles>',
    '<vertices><vertex x="1" y="0" z="0"/>',
  ])
    await assert.rejects(
      readFile(
        file(
          'broken.3mf',
          zip({
            '3D/3dmodel.model': `<model unit="millimeter"><resources><object id="1"><mesh>${mesh}</mesh></object></resources><build><item objectid="1"/></build></model>`,
          }),
        ),
      ),
      { code: 'invalid' },
    );
});

// A closed torus, coloured, as a 3MF writer would list it.
function torus(rings, sides) {
  const vertices = [],
    triangles = [];
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const a = (i / rings) * 2 * Math.PI,
        b = (j / sides) * 2 * Math.PI,
        r = 40 + 15 * Math.cos(b);
      vertices.push(
        `<vertex x="${(r * Math.cos(a)).toFixed(5)}" y="${(r * Math.sin(a)).toFixed(5)}" z="${(15 * Math.sin(b)).toFixed(5)}"/>`,
      );
      const at = (x, y) => (x % rings) * sides + (y % sides);
      triangles.push(
        `<triangle v1="${at(i, j)}" v2="${at(i + 1, j)}" v3="${at(i + 1, j + 1)}"/><triangle v1="${at(i, j)}" v2="${at(i + 1, j + 1)}" v3="${at(i, j + 1)}"/>`,
      );
    }
  return `<model unit="millimeter"><resources><basematerials id="9"><base name="red" displaycolor="#FF0000"/></basematerials><object id="1" pid="9" pindex="0"><mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
}
test('a dense 3MF is drawn lighter without holes, in its colours, at its size', async () => {
  const model = await readFile(
    file('torus.3mf', zip({ '3D/3dmodel.model': torus(1200, 200) }, { compressed: true })),
  );
  assert.equal(model.triangles, 480000);
  const preview = model.preview(60000);
  assert.ok(preview.drawn > 10000 && preview.drawn <= 60000, `${preview.drawn}`);
  const edges = new Map();
  for (const { p, c, count } of preview.chunks)
    for (let t = 0; t < count; t++) {
      assert.deepEqual([...c.subarray(t * 9, t * 9 + 3)], [1, 0, 0]);
      const corner = (k) =>
        [0, 1, 2].map((j) => p[t * 9 + (k % 3) * 3 + j].toFixed(5)).join(',');
      for (let k = 0; k < 3; k++) {
        const edge = corner(k) + '|' + corner(k + 1);
        edges.set(edge, (edges.get(edge) || 0) + 1);
      }
    }
  let open = 0;
  for (const [edge, n] of edges) {
    const [a, b] = edge.split('|');
    if (edges.get(b + '|' + a) !== n) open++;
  }
  assert.ok(open / edges.size < 0.001, `${open} open edges of ${edges.size}`);
  close(dimensions(preview).map((v) => Math.round(v)), [110, 30, 110]);
});
