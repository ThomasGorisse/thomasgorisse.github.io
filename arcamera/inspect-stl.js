// STL coordinates have no units. Callers choose units and display axes.
function inspectSTL(buffer, name, yUp = false) {
  const view = new DataView(buffer);
  const binary = buffer.byteLength >= 84 && 84 + view.getUint32(80, true) * 50 === buffer.byteLength;
  const rawMin = [Infinity, Infinity, Infinity], rawMax = [-Infinity, -Infinity, -Infinity];
  const edges = [], vertexIds = new Map(), edgeDirections = new Map();
  let tris = 0, signedVolume = 0, origin, manifold = true;
  const step = binary ? Math.max(1, Math.ceil(view.getUint32(80, true) / 450)) : 1;

  function recordEdge(a, b) {
    const key = a < b ? a + '/' + b : b + '/' + a;
    const direction = a < b ? 1 : -1;
    const previous = edgeDirections.get(key);
    if (previous !== undefined && previous !== -direction) manifold = false;
    edgeDirections.set(key, previous === undefined ? direction : 0);
  }

  function triangle(a, b, c) {
    const points = [a, b, c];
    for (const point of points) {
      if (!point.every(Number.isFinite)) throw new Error('Invalid STL coordinate.');
      if (yUp) [point[1], point[2]] = [point[2], point[1]];
      for (let k = 0; k < 3; k++) {
        rawMin[k] = Math.min(rawMin[k], point[k]);
        rawMax[k] = Math.max(rawMax[k], point[k]);
      }
    }
    if (edges.length < 1500 && tris % step === 0) edges.push([a,b], [b,c], [c,a]);
    tris++;

    const [abX, abY, abZ] = b.map((value, axis) => value - a[axis]);
    const [acX, acY, acZ] = c.map((value, axis) => value - a[axis]);
    const nx = abY * acZ - abZ * acY;
    const ny = abZ * acX - abX * acZ;
    const nz = abX * acY - abY * acX;
    // A zero-area facet is in the file but contributes no surface or volume.
    if (nx === 0 && ny === 0 && nz === 0) return;
    if (manifold) {
      const ids = points.map(point => {
        const key = point.join(',');
        if (!vertexIds.has(key)) vertexIds.set(key, vertexIds.size);
        return vertexIds.get(key);
      });
      recordEdge(ids[0], ids[1]);
      recordEdge(ids[1], ids[2]);
      recordEdge(ids[2], ids[0]);
    }
    origin ??= a;
    const [x, y, z] = a.map((value, axis) => value - origin[axis]);
    signedVolume += (x * nx + y * ny + z * nz) / 6;
  }

  if (binary) {
    const vertex = offset => [0,4,8].map(k => view.getFloat32(offset + k, true));
    for (let offset = 96; offset < buffer.byteLength; offset += 50) {
      triangle(vertex(offset), vertex(offset + 12), vertex(offset + 24));
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const re = /^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)\s*$/gmi;
    let match, vertices = [];
    while ((match = re.exec(text)) !== null) {
      vertices.push(match.slice(1).map(Number));
      if (vertices.length === 3) { triangle(...vertices); vertices = []; }
    }
    if (vertices.length) throw new Error('Incomplete STL triangle.');
  }
  if (!tris) throw new Error('No measurable STL triangles.');
  if (manifold) for (const direction of edgeDirections.values()) {
    if (direction !== 0) { manifold = false; break; }
  }
  const rawVol = manifold && Number.isFinite(signedVolume) && signedVolume !== 0 ? Math.abs(signedVolume) : null;
  const notes = rawVol === null ? ['Volume unavailable: a closed, consistently wound mesh is required'] : [];
  return { name, rawMin, rawMax, rawVol, tris, edges, notes, bytes: buffer.byteLength,
    defaultUnit: 'mm', format: binary ? 'STL (Binary)' : 'STL (ASCII)' };
}
