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
    assert.equal(model.triangles, Math.min(declared, 2));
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

test('dimension and count formatting always uses English dot decimals and clean precision', async () => {
  const { formatDimension, formatMeasure, formatCount, formatFileSize } =
    await import('../file-viewer/format.mjs');
  assert.equal(formatMeasure(77.427, 'mm'), '77.43 mm');
  assert.equal(formatMeasure(72, 'mm'), '72 mm');
  assert.equal(formatMeasure(23.8, 'mm'), '23.8 mm');
  assert.equal(formatMeasure(2.8346, 'in'), '2.83 in');
  assert.equal(formatMeasure(1250.44, 'mm'), '1,250 mm');
  assert.equal(formatDimension(0.1254), '0.125');
  assert.equal(formatDimension(0), '0');
  assert.equal(formatCount(12450), '12,450');
  assert.equal(formatFileSize(178200), '178.2 KB');
  assert.equal(formatFileSize(2450000), '2.45 MB');
});

test('selectDimensionLines chooses exterior silhouette edges and outward normals across camera angles', async () => {
  const { selectDimensionLines } = await import('../file-viewer/dimensions.mjs');
  const min = [-36, 0, -14];
  const max = [36, 46, 14];
  const center = [0, 23, 0];
  const values = { width: 72, height: 46, depth: 28 };

  // Simple orthographic-like projection helper for arbitrary yaw/pitch around center.
  function makeProjector(yaw, pitch) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const cam = [sy * cp, sp, cy * cp];
    // Right vector in world space: (cos(yaw), 0, -sin(yaw))
    const right = [cy, 0, -sy];
    // Up vector in screen space: (-sin(yaw)*sin(pitch), cos(pitch), -cos(yaw)*sin(pitch))
    const up = [-sy * sp, cp, -cy * sp];
    const project = (p) => {
      const dx = p[0] - center[0],
        dy = p[1] - center[1],
        dz = p[2] - center[2];
      return {
        x: 300 + (dx * right[0] + dy * right[1] + dz * right[2]) * 3,
        y: 200 - (dx * up[0] + dy * up[1] + dz * up[2]) * 3,
        visible: true,
      };
    };
    return { cam, project };
  }

  for (const [yaw, pitch] of [
    [0.75, 0.42],
    [-0.85, 0.35],
    [2.35, 0.4],
    [-2.2, -0.35],
  ]) {
    const { cam, project } = makeProjector(yaw, pitch);
    const lines = selectDimensionLines({
      min,
      max,
      values,
      unit: 'mm',
      cameraDir: cam,
      project,
    });
    assert.equal(lines.length, 3);
    const center2d = project(center);
    for (const line of lines) {
      const mx = (line.start.x + line.end.x) / 2;
      const my = (line.start.y + line.end.y) / 2;
      const dot =
        line.outward.x * (mx - center2d.x) + line.outward.y * (my - center2d.y);
      assert.ok(
        dot >= -1e-6,
        `axis ${line.axis} outward vector must point away from model center (dot=${dot})`,
      );
    }
    // Height edge must sit on the outer horizontal silhouette, never near the horizontal center.
    const heightLine = lines.find((l) => l.axis === 'height');
    const heightX = Math.abs(heightLine.start.x - center2d.x);
    assert.ok(
      heightX > 80,
      `height line should sit on outer silhouette, got offset ${heightX}`,
    );
  }
});

test('bundled bearing-mount-608.stl sample parses with expected 72 x 28 x 46 mm dimensions', async () => {
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync(
    new URL('../glb-obj-stl-viewer/bearing-mount-608.stl', import.meta.url),
  );
  const model = await readFile(file('bearing-mount-608.stl', bytes));
  assert.equal(model.format, 'STL');
  assert.equal(model.unitKnown, false);
  close(dimensions(model), [72, 46, 28]);
});

test('bundled sample-cactus.3mf parses with declared mm units, colors, and expected dimensions', async () => {
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync(
    new URL('../glb-obj-stl-viewer/sample-cactus.3mf', import.meta.url),
  );
  const model = await readFile(file('sample-cactus.3mf', bytes));
  assert.equal(model.format, '3MF');
  assert.equal(model.unit, 'mm');
  assert.equal(model.unitKnown, true);
  assert.ok(model.chunks.some((c) => c.c && c.c.length > 0));
  const dims = dimensions(model);
  assert.ok(Math.abs(dims[0] - 45.1) < 0.2);
  assert.ok(Math.abs(dims[1] - 76.0) < 0.2);
  assert.ok(Math.abs(dims[2] - 44.0) < 0.2);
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

const paintedProject = (codes) =>
  file(
    'painted.3mf',
    zip({
      '3D/3dmodel.model': xml(
        `<resources><object id="1"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="8" y="0" z="0"/><vertex x="0" y="8" z="0"/></vertices><triangles>${codes.map((code) => `<triangle v1="0" v2="1" v3="2"${code}/>`).join('')}</triangles></mesh></object><object id="2"><mesh><vertices><vertex x="0" y="0" z="90"/><vertex x="8" y="0" z="90"/><vertex x="0" y="8" z="90"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object><object id="5"><components><component objectid="1"/><component objectid="2"/></components></object></resources><build><item objectid="5"/></build>`,
      ),
      'Metadata/project_settings.config': JSON.stringify({
        filament_colour: ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF'],
      }),
      'Metadata/model_settings.config':
        '<config><object id="5"><metadata key="extruder" value="1"/><part id="1" subtype="normal_part"/><part id="2" subtype="modifier_part"/></object></config>',
    }),
  );
const facets = (model) =>
  model.chunks.flatMap(({ p, c, count }) =>
    Array.from({ length: count }, (_, i) => ({
      p: [...p.subarray(i * 9, i * 9 + 9)],
      color: [...c.subarray(i * 9, i * 9 + 3)].join(),
    })),
  );
test('Bambu painted triangles: whole, by later filaments, and split; modifiers stay hidden', async () => {
  const whole = await readFile(
    paintedProject(['', ' paint_color="8"', ' paint_color="0C"', ' paint_color="1C"']),
  );
  assert.equal(whole.look, undefined);
  assert.deepEqual(
    facets(whole).map((f) => f.color),
    ['1,0,0', '0,1,0', '0,0,1', '1,1,1'],
  );
  close(dimensions(whole), [8, 0, 8]); // without the modifier at z = 90

  // Read from the end: all three sides split, then centre, and the corners 2, 1, 0.
  const split = await readFile(paintedProject([' paint_color="840C83"']));
  assert.equal(split.triangles, 1); // the source mesh, for STL
  const pieces = facets(split.look);
  assert.equal(pieces.length, 4);
  const at = (x, y) =>
    pieces.find(
      ({ p }) =>
        Math.abs((p[0] + p[3] + p[6]) / 3 - x) < 1e-4 &&
        Math.abs(-(p[2] + p[5] + p[8]) / 3 - y) < 1e-4,
    )?.color;
  assert.equal(at(8 / 3, 8 / 3), '0,1,0'); // centre: 8
  assert.equal(at(4 / 3, 16 / 3), '0,0,1'); // corner 2: C then 0
  assert.equal(at(16 / 3, 4 / 3), '1,0,0'); // corner 1: 4
  assert.equal(at(4 / 3, 4 / 3), '0,1,0'); // corner 0: 8
  const glb = await readFile(file('painted.glb', await binaryGLB(split)));
  assert.equal(glb.triangles, 4);
  const back = await readFile(file('painted.stl', binarySTL(split)));
  assert.equal(back.triangles, 1);
});

test('PrusaSlicer parts: modifiers stay hidden, each part has its filament', async () => {
  const tri = (z) => [
    `<vertex x="0" y="0" z="${z}"/><vertex x="8" y="0" z="${z}"/><vertex x="0" y="8" z="${z}"/>`,
  ];
  const model = await readFile(
    file(
      'prusa.3mf',
      zip({
        '3D/3dmodel.model': xml(
          `<resources><object id="1"><mesh><vertices>${tri(0)}${tri(5)}${tri(90)}</vertices><triangles><triangle v1="0" v2="1" v3="2"/><triangle v1="3" v2="4" v3="5"/><triangle v1="6" v2="7" v3="8"/></triangles></mesh></object></resources><build><item objectid="1"/></build>`,
        ),
        'Metadata/Slic3r_PE.config':
          '; extruder_colour = #FF0000;#00FF00;#0000FF\n',
        'Metadata/Slic3r_PE_model.config':
          '<config><object id="1"><metadata type="object" key="extruder" value="3"/><volume firstid="0" lastid="0"><metadata type="volume" key="volume_type" value="ModelPart"/></volume><volume firstid="1" lastid="1"><metadata type="volume" key="volume_type" value="ModelPart"/><metadata type="volume" key="extruder" value="2"/></volume><volume firstid="2" lastid="2"><metadata type="volume" key="volume_type" value="ParameterModifier"/></volume></object></config>',
      }),
    ),
  );
  close(dimensions(model), [8, 5, 8]);
  assert.deepEqual(
    facets(model).map((f) => f.color),
    ['0,0,1', '0,1,0'],
  );
});
test('padding after a binary STL is not a mesh', async () => {
  const bytes = new Uint8Array(84 + 3 * 50 + 512);
  bytes.set(stl(3));
  for (let i = 84 + 150; i < bytes.length; i++) bytes[i] = 7;
  const model = await readFile(file('padded.stl', bytes));
  assert.equal(model.triangles, 3);
  assert.deepEqual(dimensions(model), [10, 30, 20]);
});
test('archives: odd names, a renamed 3MF, and parts opened many times', async () => {
  const source = await openSource(
    file('odd.zip', zip({ 'Vase: tall.stl': stl(1), 'Vase_ tall.stl': stl(2) })),
  );
  assert.deepEqual(source.choices, ['Vase_ tall.stl', 'Vase_ tall (2).stl']);
  assert.equal((await readSource(source, source.choices[1])).triangles, 2);
  source.zip.expanded = 400 * 1024 * 1024;
  assert.equal((await readSource(source, source.choices[0])).triangles, 1);
  const renamed = await readFile(
    file(
      'part.zip',
      zip({
        '3D/3dmodel.model': xml(
          `<resources><object id="1">${triangleMesh()}</object></resources><build><item objectid="1"/></build>`,
        ),
      }),
    ),
  );
  assert.equal(renamed.format, '3MF');
});
test('OBJ as programs write it: nan normals, far libraries, continued lines, colours, holes', async () => {
  const model = await readFile(
    file(
      'a.zip',
      zip({
        'a.obj':
          'mtllib C:\\work\\a.mtl\nv 0 0 0\nv 10 0 0\nv 0 10 0\nvn nan nan nan\nusemtl red\nf 1//1 \\\n 2//1 3//1\n',
        'a.mtl': 'newmtl red\nKd 1 0 0\n',
      }),
    ),
  );
  assert.equal(model.triangles, 1);
  assert.deepEqual(model.materials[model.chunks[0].material].color, [1, 0, 0, 1]);
  const colored = await readFile(
    file('c.obj', 'v 0 0 0 1 0 0\nv 1 0 0 1 0 0\nv 0 1 0 1 0 0\nf 1 2 3\n'),
  );
  assert.deepEqual([...colored.chunks[0].c.subarray(0, 3)], [1, 0, 0]);
  // A 10 mm square with a 4 mm hole, joined by a bridge walked both ways.
  const ring = [
    [0, 0], [10, 0], [10, 10], [0, 10], [0, 0],
    [3, 3], [3, 7], [7, 7], [7, 3], [3, 3],
  ];
  for (const points of [ring, [...ring].reverse()]) {
    const pierced = await readFile(
      file(
        'h.obj',
        points.map(([x, y]) => `v ${x} ${y} 0\n`).join('') +
          `f ${points.map((_, i) => i + 1).join(' ')}\n`,
      ),
    );
    let signed = 0;
    for (const { p } of pierced.chunks.flatMap(({ p, count }) =>
      Array.from({ length: count }, (_, i) => ({ p: p.subarray(i * 9, i * 9 + 9) })),
    ))
      signed += ((p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0])) / 2;
    assert.equal(Math.round(signed), points === ring ? 84 : -84);
  }
});
test('PLY with nan normals; GLB that requires a material extension', async () => {
  const ply = await readFile(
    file(
      'n.ply',
      'ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nproperty float nx\nproperty float ny\nproperty float nz\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0 nan nan nan\n1 0 0 0 0 1\n0 1 0 0 0 1\n3 0 1 2\n',
    ),
  );
  assert.equal(ply.triangles, 1);
  const positions = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const gltf = await readFile(
    file(
      'old.gltf',
      JSON.stringify({
        asset: { version: '2.0' },
        extensionsUsed: ['KHR_materials_pbrSpecularGlossiness'],
        extensionsRequired: ['KHR_materials_pbrSpecularGlossiness'],
        materials: [
          { extensions: { KHR_materials_pbrSpecularGlossiness: { diffuseFactor: [0, 1, 0, 1] } } },
        ],
        buffers: [{ byteLength: 36, uri: 'data:application/octet-stream;base64,' + positions.toString('base64') }],
        bufferViews: [{ buffer: 0, byteLength: 36 }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
        nodes: [{ mesh: 0 }],
        scenes: [{ nodes: [0] }],
      }),
    ),
  );
  assert.deepEqual(gltf.materials[1].color, [0, 1, 0, 1]);
  assert.ok(gltf.notices.has('unsupported-material'));
});
