// OBJ geometry uses the exporting application's coordinate units.
function inspectOBJ(buffer, name) {
  const vertices = [], edges = [];
  const rawMin = [Infinity, Infinity, Infinity], rawMax = [-Infinity, -Infinity, -Infinity];
  let tris = 0;
  for (const line of new TextDecoder().decode(buffer).split(/\r?\n/)) {
    const [kind, ...fields] = line.split('#')[0].trim().split(/\s+/);
    if (kind === 'v') {
      const point = fields.slice(0, 3).map(Number);
      if (point.length !== 3 || !point.every(Number.isFinite)) throw new Error('Invalid OBJ vertex.');
      vertices.push(point);
      point.forEach((value, k) => {
        rawMin[k] = Math.min(rawMin[k], value);
        rawMax[k] = Math.max(rawMax[k], value);
      });
    } else if (kind === 'f') {
      if (fields.length < 3) throw new Error('Incomplete OBJ face.');
      const face = fields.map(field => {
        const index = Number(field.split('/')[0]);
        const point = vertices[index < 0 ? vertices.length + index : index - 1];
        if (!Number.isInteger(index) || !point) throw new Error('Invalid OBJ face index.');
        return point;
      });
      tris += face.length - 2;
      for (let i = 0; i < face.length && edges.length < 1500; i++) {
        edges.push([face[i], face[(i + 1) % face.length]]);
      }
    }
  }
  if (!vertices.length) throw new Error('No measurable OBJ vertices.');
  return { name, rawMin, rawMax, tris, bytes: buffer.byteLength, format: 'OBJ', defaultUnit: 'mm',
    notes: ['Select the export unit for this OBJ'], edges };
}
