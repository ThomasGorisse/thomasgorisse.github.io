// OBJ geometry uses the exporting application's coordinate units.
function inspectOBJ(buffer, name) {
  const vertices = [], faces = [], edges = [];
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
        if (!Number.isInteger(index) || index === 0 || index < -vertices.length) throw new Error('Invalid OBJ face index.');
        // Negative indices are relative to the vertices defined at this face.
        return index < 0 ? vertices.length + index : index - 1;
      });
      tris += face.length - 2;
      faces.push(face);
    }
  }
  if (!vertices.length) throw new Error('No measurable OBJ vertices.');
  const step = Math.max(1, Math.ceil(faces.length / 500));
  faces.forEach((face, index) => {
    if (face.some(i => i >= vertices.length)) throw new Error('Invalid OBJ face index.');
    if (index % step !== 0) return;
    for (let i = 0; i < face.length && edges.length < 1500; i++) {
      edges.push([vertices[face[i]], vertices[face[(i + 1) % face.length]]]);
    }
  });
  return { name, rawMin, rawMax, tris, bytes: buffer.byteLength, format: 'OBJ', defaultUnit: 'm',
    notes: ['Select the export unit for this OBJ', 'Vertices: ' + vertices.length.toLocaleString()], edges };
}
