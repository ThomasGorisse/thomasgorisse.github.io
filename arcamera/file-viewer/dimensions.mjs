// Camera-aware exterior silhouette edge selection for 3D bounding-box dimensions.
// Keeps dimension lines and labels outside the model silhouette instead of crossing the mesh.

export function selectDimensionLines({ min, max, values, unit, cameraDir, project }) {
  const center = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ];
  const center2d = project(center);
  const [cx, cy, cz] = cameraDir || [1, 0.5, 1];

  // Width (X) and Depth (Z) sit on the floor plane when viewed from above, or ceiling from below,
  // along the front-most edges facing the camera so they form a clean bracket outside the model.
  const yPlane = cy >= 0 ? min[1] : max[1];
  const zFront = cz >= 0 ? max[2] : min[2];
  const xFront = cx >= 0 ? max[0] : min[0];

  const widthEdge = [
    [min[0], yPlane, zFront],
    [max[0], yPlane, zFront],
  ];
  const depthEdge = [
    [xFront, yPlane, min[2]],
    [xFront, yPlane, max[2]],
  ];

  // Height (Y) picks the vertical bounding-box edge farthest horizontally from the projected center
  // (the true left or right outer silhouette), never a front/back edge crossing the model.
  const verticalCandidates = [
    [min[0], min[2]],
    [min[0], max[2]],
    [max[0], min[2]],
    [max[0], max[2]],
  ];
  let bestHeight = [
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
  ];
  let bestScore = -1;
  for (const [vx, vz] of verticalCandidates) {
    const mid = project([vx, center[1], vz]);
    if (!mid || !center2d) continue;
    const dist = Math.abs(mid.x - center2d.x);
    // Small deterministic tie-breaker prefers the right silhouette when equidistant.
    const score = dist + (mid.x >= center2d.x ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestHeight = [
        [vx, min[1], vz],
        [vx, max[1], vz],
      ];
    }
  }

  const edges = [
    { axis: 'width', a: widthEdge[0], b: widthEdge[1] },
    { axis: 'depth', a: depthEdge[0], b: depthEdge[1] },
    { axis: 'height', a: bestHeight[0], b: bestHeight[1] },
  ];

  return edges.map(({ axis, a, b }) => {
    const start = project(a);
    const end = project(b);
    let outward = { x: 0, y: 1 };
    if (start && end && center2d) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        let nx = -dy / len;
        let ny = dx / len;
        const mx = (start.x + end.x) / 2;
        const my = (start.y + end.y) / 2;
        const vx = mx - center2d.x;
        const vy = my - center2d.y;
        // Point strictly away from projected center. For height, prefer horizontal outward push.
        if (nx * vx + ny * vy < 0) {
          nx = -nx;
          ny = -ny;
        }
        outward = { x: nx, y: ny };
      }
    }
    return {
      axis,
      start,
      end,
      outward,
      value: values[axis],
      unit,
    };
  });
}
