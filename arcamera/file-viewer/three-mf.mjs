import sax from './vendor/sax.mjs';
import { Matrix4, Vector3 } from './vendor/three.core.min.mjs';
import {
  Model,
  Numbers,
  check,
  text,
  hexColor,
  zUp,
  UNIT_MM,
  MiB,
} from './model.mjs';
import { resolvePath } from './zip.mjs';

const units = {
  micron: 'micron',
  millimeter: 'mm',
  centimeter: 'cm',
  meter: 'm',
  inch: 'in',
  foot: 'ft',
};
function xml(bytes, open, close = () => {}) {
  const parser = sax.parser(true, { xmlns: false, strictEntities: true });
  let depth = 0;
  parser.ondoctype = () => check(false);
  parser.onopentag = (tag) => {
    check(++depth <= 64, 'limit');
    open(tag.name.split(':').at(-1), tag.attributes);
  };
  parser.onclosetag = (name) => {
    close(name.split(':').at(-1));
    depth--;
  };
  const decoder = new TextDecoder();
  for (let i = 0; i < bytes.length; i += 65536)
    parser.write(
      decoder.decode(bytes.subarray(i, i + 65536), { stream: true }),
    );
  parser.write(decoder.decode()).close();
}
function transform(value) {
  if (!value) return new Matrix4();
  const a = value.trim().split(/\s+/).map(Number);
  check(a.length === 12 && a.every(Number.isFinite));
  return new Matrix4().fromArray([
    a[0],
    a[1],
    a[2],
    0,
    a[3],
    a[4],
    a[5],
    0,
    a[6],
    a[7],
    a[8],
    0,
    a[9],
    a[10],
    a[11],
    1,
  ]);
}
function reference(a, path) {
  const external =
    a['p:path'] ||
    Object.entries(a).find(([key]) => key.endsWith(':path'))?.[1];
  return {
    id: a.objectid,
    path: external ? resolvePath(path, external) : path,
    matrix: transform(a.transform),
  };
}
function parseDocument(bytes, path) {
  const doc = {
    unit: 'mm',
    objects: new Map(),
    palettes: new Map(),
    build: [],
  };
  let object, palette;
  xml(
    bytes,
    (name, a) => {
      if (name === 'model') {
        doc.unit = units[a.unit || 'millimeter'];
        check(doc.unit);
      } else if (name === 'object') {
        check(a.id && !doc.objects.has(a.id) && doc.objects.size < 10000);
        object = {
          pid: a.pid,
          pindex: a.pindex,
          vertices: new Numbers(),
          triangles: new Numbers(),
          components: [],
        };
        doc.objects.set(a.id, object);
      } else if (name === 'vertex' && object) {
        const p = [Number(a.x), Number(a.y), Number(a.z)];
        check(p.every(Number.isFinite));
        object.vertices.push(...p);
      } else if (name === 'triangle' && object) {
        object.triangles.push(
          Number(a.v1),
          Number(a.v2),
          Number(a.v3),
          Number(a.pid ?? object.pid ?? -1),
          Number(a.p1 ?? object.pindex ?? -1),
          Number(a.p2 ?? a.p1 ?? object.pindex ?? -1),
          Number(a.p3 ?? a.p1 ?? object.pindex ?? -1),
        );
      } else if (name === 'component' && object)
        object.components.push(reference(a, path));
      else if (name === 'item') doc.build.push(reference(a, path));
      else if (name === 'basematerials' || name === 'colorgroup') {
        palette = [];
        doc.palettes.set(Number(a.id), palette);
      } else if (palette && (name === 'base' || name === 'color'))
        palette.push(hexColor(a.displaycolor || a.color));
    },
    (name) => {
      if (name === 'object') object = null;
      if (name === 'basematerials' || name === 'colorgroup') palette = null;
    },
  );
  return doc;
}

async function bambuColors(zip) {
  const result = new Map();
  if (
    !zip.entries.has('Metadata/project_settings.config') ||
    !zip.entries.has('Metadata/model_settings.config')
  )
    return result;
  try {
    const settings = JSON.parse(
      text(await zip.read('Metadata/project_settings.config', 4 * MiB)),
    );
    const palette = settings.filament_colour || settings.filament_color;
    if (!Array.isArray(palette)) return result;
    let object, part;
    xml(
      await zip.read('Metadata/model_settings.config', 4 * MiB),
      (name, a) => {
        if (name === 'object') object = a.id;
        if (name === 'part') part = a.id;
        if (name === 'metadata' && object && a.key === 'extruder') {
          const color = hexColor(palette[Number(a.value) - 1]);
          if (color) result.set(part ? object + '/' + part : object, color);
        }
      },
      (name) => {
        if (name === 'part') part = null;
        if (name === 'object') object = null;
      },
    );
  } catch {
    /* Optional slicer metadata may use another schema. */
  }
  return result;
}

export async function parse3MF(zip) {
  let root = '3D/3dmodel.model';
  if (zip.entries.has('_rels/.rels')) {
    xml(await zip.read('_rels/.rels', MiB), (name, a) => {
      if (name === 'Relationship' && /\/3dmodel$/i.test(a.Type || ''))
        root = resolvePath('', a.Target);
    });
  }
  const docs = new Map();
  let xmlBytes = 0;
  async function load(path) {
    if (!docs.has(path)) {
      const bytes = await zip.read(path, 48 * MiB);
      xmlBytes += bytes.length;
      check(xmlBytes <= 64 * MiB, 'limit');
      docs.set(path, parseDocument(bytes, path));
    }
    return docs.get(path);
  }
  const main = await load(root),
    model = new Model('3MF', main.unit, true);
  const colors = await bambuColors(zip);
  const white = model.material({
    color: [1, 1, 1, 1],
    roughness: 0.8,
    metalness: 0,
  });
  const point = new Vector3();
  let visits = 0;
  async function visit(ref, parent, parentUnit, rootId, inherited, ancestry) {
    check(++visits <= 20000 && ancestry.length < 48, 'limit');
    const key = ref.path + '#' + ref.id;
    check(!ancestry.includes(key));
    const doc = await load(ref.path),
      object = doc.objects.get(ref.id);
    check(object);
    const scale = UNIT_MM[doc.unit] / UNIT_MM[parentUnit];
    const matrix = parent
      .clone()
      .multiply(ref.matrix)
      .multiply(new Matrix4().makeScale(scale, scale, scale));
    const fallback =
      doc.palettes.get(Number(object.pid))?.[Number(object.pindex)] ||
      colors.get(rootId + '/' + ref.id) ||
      inherited ||
      colors.get(rootId);
    for (const component of object.components)
      await visit(component, matrix, doc.unit, rootId, fallback, [
        ...ancestry,
        key,
      ]);
    const reverse = matrix.determinant() < 0;
    for (let i = 0; i < object.triangles.length; i += 7) {
      const t = object.triangles.array;
      const p = [],
        c = [];
      const palette = doc.palettes.get(t[i + 3]);
      for (const j of reverse ? [0, 2, 1] : [0, 1, 2]) {
        point.fromArray(object.vertices.get(t[i + j], 3)).applyMatrix4(matrix);
        p.push(...zUp(point.x, point.y, point.z));
        const color = palette?.[t[i + 4 + j]] || fallback;
        if (color) c.push(...color);
      }
      if (t[i + 3] >= 0 && !palette) model.notices.add('unsupported-material');
      model.triangle(
        p,
        c.length === 9 ? white : 0,
        undefined,
        c.length === 9 ? c : undefined,
      );
    }
  }
  for (const ref of main.build)
    await visit(ref, new Matrix4(), main.unit, ref.id, undefined, []);
  return model.finish();
}
