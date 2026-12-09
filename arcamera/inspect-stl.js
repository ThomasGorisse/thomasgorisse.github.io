// STL coordinates have no units. Callers choose units and display axes.
// A volume is reported only for a closed, consistently wound mesh: every edge
// is shared by exactly two facets that walk it in opposite directions.
// Vertices match on exact coordinates through typed-array hash tables, which
// keeps the check close to the cost of reading the file.
function inspectSTL(buffer, name, yUp = false) {
  const view = new DataView(buffer);
  const declared = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  const binary = buffer.byteLength >= 84 && 84 + declared * 50 === buffer.byteLength;
  const rawMin = [Infinity, Infinity, Infinity], rawMax = [-Infinity, -Infinity, -Infinity];
  const edges = [], p = new Float64Array(9);
  let tris = 0, signedVolume = 0, ox = 0, oy = 0, oz = 0, hasOrigin = false, manifold = true;
  const step = binary ? Math.max(1, Math.ceil(declared / 450)) : 1;

  // A closed mesh has about half as many vertices and 1.5 times as many edges as facets.
  const expected = binary ? declared : buffer.byteLength / 250;
  const sized = count => 2 ** Math.ceil(Math.log2(Math.max(1024, count)));
  // Binary coordinates are Float32, so a Float32Array keeps them exactly.
  const Coordinates = binary ? Float32Array : Float64Array;
  let vCap = sized(expected), vSlots = new Int32Array(vCap), vXYZ = new Coordinates(3 * (vCap >> 1)), vCount = 0;
  // An edge slot holds the first facet's walk, from + 1 then to + 1 (0 marks an
  // empty slot); to turns negative once the opposite facet has closed the edge.
  let eCap = sized(2 * expected), eSlots = new Int32Array(2 * eCap), eCount = 0, openEdges = 0;
  const word = new Float64Array(1), words = new Uint32Array(word.buffer);

  function mix(h, k) {
    k = Math.imul(k, 0xcc9e2d51); k = k << 15 | k >>> 17; k = Math.imul(k, 0x1b873593);
    h ^= k; h = h << 13 | h >>> 19;
    return Math.imul(h, 5) + 0xe6546b64 | 0;
  }
  function finish(h) {
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    return h ^ h >>> 16;
  }
  function mixCoordinate(h, value) {
    word[0] = value + 0; // -0 and 0 are the same vertex
    return mix(mix(h, words[0]), words[1]);
  }
  const hashPoint = (x, y, z) => finish(mixCoordinate(mixCoordinate(mixCoordinate(0, x), y), z));
  const hashEdge = (lo, hi) => finish(mix(mix(0, lo), hi));

  function vertexId(x, y, z) {
    const mask = vCap - 1;
    let slot = hashPoint(x, y, z) & mask;
    for (let known; (known = vSlots[slot] - 1) >= 0; slot = slot + 1 & mask) {
      if (vXYZ[3 * known] === x && vXYZ[3 * known + 1] === y && vXYZ[3 * known + 2] === z) return known;
    }
    const id = vCount++;
    if (3 * vCount > vXYZ.length) {
      const grown = new Coordinates(2 * vXYZ.length);
      grown.set(vXYZ);
      vXYZ = grown;
    }
    vXYZ[3 * id] = x; vXYZ[3 * id + 1] = y; vXYZ[3 * id + 2] = z;
    vSlots[slot] = id + 1;
    if (2 * vCount > vCap) {
      vCap *= 2;
      vSlots = new Int32Array(vCap);
      const grownMask = vCap - 1;
      for (let known = 0; known < vCount; known++) {
        let at = hashPoint(vXYZ[3 * known], vXYZ[3 * known + 1], vXYZ[3 * known + 2]) & grownMask;
        while (vSlots[at]) at = at + 1 & grownMask;
        vSlots[at] = known + 1;
      }
    }
    return id;
  }

  function walkEdge(a, b) {
    const mask = eCap - 1;
    let slot = (a < b ? hashEdge(a, b) : hashEdge(b, a)) & mask;
    for (let from; (from = eSlots[2 * slot] - 1) >= 0; slot = slot + 1 & mask) {
      const to = eSlots[2 * slot + 1], end = (to < 0 ? -to : to) - 1;
      if ((from === a && end === b) || (from === b && end === a)) {
        if (to > 0 && from === b) { eSlots[2 * slot + 1] = -to; openEdges--; }
        // A third facet on this edge, or two facets walking it the same way.
        else manifold = false;
        return;
      }
    }
    eSlots[2 * slot] = a + 1; eSlots[2 * slot + 1] = b + 1;
    openEdges++;
    if (4 * ++eCount > 3 * eCap) {
      const old = eSlots;
      eCap *= 2;
      eSlots = new Int32Array(2 * eCap);
      const grownMask = eCap - 1;
      for (let at = 0; at < old.length; at += 2) {
        if (!old[at]) continue;
        const from = old[at] - 1, end = Math.abs(old[at + 1]) - 1;
        let next = (from < end ? hashEdge(from, end) : hashEdge(end, from)) & grownMask;
        while (eSlots[2 * next]) next = next + 1 & grownMask;
        eSlots[2 * next] = old[at]; eSlots[2 * next + 1] = old[at + 1];
      }
    }
  }

  function triangle() {
    for (let i = 0; i < 9; i += 3) {
      if (!Number.isFinite(p[i]) || !Number.isFinite(p[i + 1]) || !Number.isFinite(p[i + 2])) throw new Error('Invalid STL coordinate.');
      if (yUp) { const y = p[i + 1]; p[i + 1] = p[i + 2]; p[i + 2] = y; }
      for (let k = 0; k < 3; k++) {
        rawMin[k] = Math.min(rawMin[k], p[i + k]);
        rawMax[k] = Math.max(rawMax[k], p[i + k]);
      }
    }
    if (edges.length < 1500 && tris % step === 0) {
      const a = [p[0], p[1], p[2]], b = [p[3], p[4], p[5]], c = [p[6], p[7], p[8]];
      edges.push([a,b], [b,c], [c,a]);
    }
    tris++;

    const abX = p[3] - p[0], abY = p[4] - p[1], abZ = p[5] - p[2];
    const acX = p[6] - p[0], acY = p[7] - p[1], acZ = p[8] - p[2];
    const nx = abY * acZ - abZ * acY;
    const ny = abZ * acX - abX * acZ;
    const nz = abX * acY - abY * acX;
    // A zero-area facet is in the file but contributes no surface or volume.
    if (nx === 0 && ny === 0 && nz === 0) return;
    if (manifold) {
      const a = vertexId(p[0], p[1], p[2]), b = vertexId(p[3], p[4], p[5]), c = vertexId(p[6], p[7], p[8]);
      walkEdge(a, b); walkEdge(b, c); walkEdge(c, a);
    }
    if (!hasOrigin) { ox = p[0]; oy = p[1]; oz = p[2]; hasOrigin = true; }
    const x = p[0] - ox, y = p[1] - oy, z = p[2] - oz;
    signedVolume += (x * nx + y * ny + z * nz) / 6;
  }

  if (binary) {
    for (let offset = 96; offset < buffer.byteLength; offset += 50) {
      for (let k = 0; k < 9; k++) p[k] = view.getFloat32(offset + 4 * k, true);
      triangle();
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const re = /^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)\s*$/gmi;
    let match, count = 0;
    while ((match = re.exec(text)) !== null) {
      p[3 * count] = Number(match[1]); p[3 * count + 1] = Number(match[2]); p[3 * count + 2] = Number(match[3]);
      if (++count === 3) { triangle(); count = 0; }
    }
    if (count) throw new Error('Incomplete STL triangle.');
  }
  if (!tris) throw new Error('No measurable STL triangles.');
  const closed = manifold && openEdges === 0;
  const rawVol = closed && Number.isFinite(signedVolume) && signedVolume !== 0 ? Math.abs(signedVolume) : null;
  const notes = rawVol === null ? ['Volume unavailable: a closed, consistently wound mesh is required'] : [];
  return { name, rawMin, rawMax, rawVol, tris, edges, notes, bytes: buffer.byteLength,
    defaultUnit: 'mm', format: binary ? 'STL (Binary)' : 'STL (ASCII)' };
}
