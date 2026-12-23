import sax from './vendor/sax.mjs';
import { Matrix4 } from './vendor/three.core.min.mjs';
import {
  Model,
  check,
  text,
  hexColor,
  UNIT_MM,
  MiB,
} from './model.mjs';
import { resolvePath } from './zip.mjs';
import { readMeshLists, paintedTriangles } from './mesh-xml.mjs';

const units = {
  micron: 'micron',
  millimeter: 'mm',
  centimeter: 'cm',
  meter: 'm',
  inch: 'in',
  foot: 'ft',
};
function xml(bytes, open, close = () => {}, ranges = [[0, bytes.length]]) {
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
  for (const [start, end] of ranges)
    for (let i = start; i < end; i += 65536)
      parser.write(
        decoder.decode(bytes.subarray(i, Math.min(end, i + 65536)), {
          stream: true,
        }),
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
    bytes,
    unit: 'mm',
    objects: new Map(),
    palettes: new Map(),
    build: [],
  };
  let object, palette;
  const lists = readMeshLists(bytes);
  const empty = { array: new Float64Array(0), length: 0 };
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
          vertices: empty,
          triangles: empty,
          components: [],
        };
        doc.objects.set(a.id, object);
      } else if (name === 'vertices' || name === 'triangles') {
        const list = lists[name].shift();
        check(object && list && !object[name].length);
        object[name] = list;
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
    lists.ranges,
  );
  return doc;
}

// The colours of the loaded filaments, in slot order.
async function filaments(zip) {
  try {
    if (zip.entries.has('Metadata/project_settings.config')) {
      const settings = JSON.parse(
        text(await zip.read('Metadata/project_settings.config', 4 * MiB)),
      );
      return (settings.filament_colour || settings.filament_color).map(hexColor);
    }
    const config = text(await zip.read('Metadata/Slic3r_PE.config', 4 * MiB));
    for (const key of ['extruder_colour', 'filament_colour']) {
      const line = config.match(new RegExp(`^; ${key} = (.*)$`, 'm'));
      const list = line?.[1].split(';').map((c) => hexColor(c.trim())) || [];
      if (list.some(Boolean)) return list;
    }
  } catch {
    /* No slicer settings, or another schema. */
  }
  return [];
}
async function bambuColors(zip) {
  const result = new Map();
  result.filaments = await filaments(zip);
  result.helpers = new Set();
  result.volumes = await prusaVolumes(zip, result.filaments);
  if (!zip.entries.has('Metadata/model_settings.config')) return result;
  try {
    let object, part;
    xml(
      await zip.read('Metadata/model_settings.config', 4 * MiB),
      (name, a) => {
        if (name === 'object') object = a.id;
        if (name === 'part') {
          part = a.id;
          // Modifiers, negative volumes and support painting are never printed.
          if (a.subtype && a.subtype !== 'normal_part')
            result.helpers.add(object + '/' + part);
        }
        if (name === 'metadata' && object && a.key === 'extruder') {
          const color = result.filaments[Number(a.value) - 1];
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

// PrusaSlicer keeps the parts of an object in one mesh, as ranges of triangles.
async function prusaVolumes(zip, filaments) {
  const objects = new Map();
  const path = [...zip.entries.keys()].find((name) =>
    /^Metadata\/(Slic3r|Prusa|SuperSlicer)\w*_model\.config$/i.test(name),
  );
  if (!path) return objects;
  try {
    let object, volume;
    xml(
      await zip.read(path, 4 * MiB),
      (name, a) => {
        if (name === 'object') {
          object = { volumes: [] };
          objects.set(a.id, object);
        } else if (name === 'volume' && object) {
          volume = { first: Number(a.firstid), last: Number(a.lastid) };
          object.volumes.push(volume);
        } else if (name === 'metadata' && object) {
          const target = volume || object;
          if (a.key === 'extruder')
            target.color = filaments[Number(a.value) - 1] || target.color;
          // Modifiers, negative volumes and support painting are never printed.
          if (volume && a.key === 'volume_type')
            volume.helper = a.value !== 'ModelPart';
          if (volume && a.key === 'modifier' && a.value === '1')
            volume.helper = true;
        }
      },
      (name) => {
        if (name === 'volume') volume = null;
        if (name === 'object') object = null;
      },
    );
  } catch {
    /* Optional slicer metadata may use another schema. */
  }
  return objects;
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
      const bytes = await zip.read(path, 160 * MiB);
      xmlBytes += bytes.length;
      check(xmlBytes <= 200 * MiB, 'limit');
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
  const p = new Array(9),
    c = new Array(9);
  // Painted triangles are cut along their colours in a second model, for the eye and
  // for GLB. The first keeps the source mesh: a cut mesh would not print.
  let look = null,
    painted = false;
  const add = (points, color) => {
    model.triangle(points, color ? white : 0, undefined, color);
    look?.triangle(points, color ? white : 0, undefined, color);
  };
  let visits = 0;
  async function visit(ref, parent, parentUnit, rootId, inherited, ancestry) {
    check(++visits <= 20000 && ancestry.length < 48, 'limit');
    const key = ref.path + '#' + ref.id;
    check(!ancestry.includes(key));
    const doc = await load(ref.path),
      object = doc.objects.get(ref.id);
    check(object);
    if (ancestry.length && colors.helpers.has(rootId + '/' + ref.id)) return;
    const scale = UNIT_MM[doc.unit] / UNIT_MM[parentUnit];
    const matrix = parent
      .clone()
      .multiply(ref.matrix)
      .multiply(new Matrix4().makeScale(scale, scale, scale));
    const sliced = colors.volumes.get(ref.id);
    let fallback =
      doc.palettes.get(Number(object.pid))?.[Number(object.pindex)] ||
      colors.get(rootId + '/' + ref.id) ||
      inherited ||
      colors.get(rootId) ||
      sliced?.color ||
      colors.filaments[0]; // sliced with the first filament unless told otherwise
    for (const [index, component] of object.components.entries()) {
      // Flush parts of a multicolour object: the last one wins, as when sliced.
      if (!ancestry.length) {
        model.part = Math.min(index, 12);
        if (look) look.part = model.part;
      }
      await visit(component, matrix, doc.unit, rootId, fallback, [
        ...ancestry,
        key,
      ]);
    }
    const count = object.triangles.length;
    if (!count) return;
    const m = matrix.elements,
      source = object.vertices.array,
      points = new Float64Array(object.vertices.length);
    for (let i = 0; i < points.length; i += 3) {
      const x = source[i],
        y = source[i + 1],
        z = source[i + 2];
      points[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      points[i + 1] = m[2] * x + m[6] * y + m[10] * z + m[14]; // Z up to Y up
      points[i + 2] = -(m[1] * x + m[5] * y + m[9] * z + m[13]);
    }
    const reverse = matrix.determinant() < 0,
      order = reverse ? [0, 2, 1] : [0, 1, 2];
    const t = object.triangles.array;
    const objectPid = Number(object.pid ?? -1),
      objectIndex = Number(object.pindex ?? -1);
    const base = fallback;
    let volume;
    for (let i = 0; i < count; i += 8) {
      if (sliced) {
        const at = i / 8;
        if (!volume || at < volume.first || at > volume.last) {
          const index = sliced.volumes.findIndex(
            (v) => at >= v.first && at <= v.last,
          );
          volume = sliced.volumes[index];
          fallback = volume?.color || base;
          model.part = Math.max(0, Math.min(index, 12));
          if (look) look.part = model.part;
        }
        if (volume?.helper) continue;
      }
      const pid = t[i + 3] >= 0 ? t[i + 3] : objectPid;
      const palette = doc.palettes.get(pid);
      let colored = 0;
      for (let k = 0; k < 3; k++) {
        const j = order[k],
          v = t[i + j] * 3;
        check(v >= 0 && v < points.length);
        p[k * 3] = points[v];
        p[k * 3 + 1] = points[v + 1];
        p[k * 3 + 2] = points[v + 2];
        let index = t[i + 4 + j];
        if (index < 0) index = t[i + 4] >= 0 ? t[i + 4] : objectIndex;
        const color = palette?.[index] || fallback;
        if (color) {
          c[k * 3] = color[0];
          c[k * 3 + 1] = color[1];
          c[k * 3 + 2] = color[2];
          colored++;
        }
      }
      if (pid >= 0 && !palette) model.notices.add('unsupported-material');
      const own = colored === 3 ? c : undefined;
      if (t[i + 7] < 0 || !colors.filaments.length) {
        add(p, own);
        continue;
      }
      if (!painted) {
        painted = true;
        look = copyOf(model);
      }
      const areas = new Map();
      const whole = [p.slice(0, 3), p.slice(3, 6), p.slice(6, 9)];
      const pieces = paintedTriangles(
        doc.bytes,
        t[i + 7],
        // The code counts corners in file order.
        reverse ? [whole[0], whole[2], whole[1]] : whole,
      );
      for (const piece of pieces) {
        piece[1] = piece[1] ? colors.filaments[piece[1] - 1] : undefined;
        areas.set(piece[1], (areas.get(piece[1]) || 0) + area(piece[0]));
      }
      const [widest] = [...areas].reduce((a, b) => (b[1] > a[1] ? b : a));
      const color = widest ? [...widest, ...widest, ...widest] : own;
      model.triangle(p, color ? white : 0, undefined, color);
      if (!look) continue;
      if (look.triangles + pieces.length > LOOK_TRIANGLES) {
        look = null; // Too finely painted: one colour per source triangle.
        continue;
      }
      for (const [[a, b, d], paint] of pieces) {
        const q = reverse ? [...a, ...d, ...b] : [...a, ...b, ...d];
        const shade = paint ? [...paint, ...paint, ...paint] : own;
        look.triangle(q, shade ? white : 0, undefined, shade);
      }
    }
  }
  for (const ref of main.build) {
    model.part = 0;
    if (look) look.part = 0;
    await visit(ref, new Matrix4(), main.unit, ref.id, undefined, []);
  }
  if (look && look.triangles > model.triangles) model.look = look.finish();
  return model.finish();
}
const LOOK_TRIANGLES = 1_200_000;
function area([a, b, c]) {
  const u = b.map((v, i) => v - a[i]),
    w = c.map((v, i) => v - a[i]);
  return Math.hypot(
    u[1] * w[2] - u[2] * w[1],
    u[2] * w[0] - u[0] * w[2],
    u[0] * w[1] - u[1] * w[0],
  );
}
function copyOf(model) {
  const copy = new Model(model.format, model.unit, model.unitKnown);
  copy.materials = model.materials;
  copy.part = model.part;
  copy.triangles = model.triangles;
  copy.allocated = model.allocated;
  copy.min = [...model.min];
  copy.max = [...model.max];
  copy.chunks = model.chunks.map((chunk) => ({
    ...chunk,
    capacity: chunk.count,
    p: chunk.p.slice(0, chunk.count * 9),
    ...(chunk.c && { c: chunk.c.slice(0, chunk.count * chunk.colorSize * 3) }),
  }));
  return copy;
}
