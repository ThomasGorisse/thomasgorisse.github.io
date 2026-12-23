# Local 3D file viewer

Static browser ES modules, with no build step or CDN. Use a same-origin HTTP(S)
server (including GitHub Pages). The input is a local `File`; the worker never
fetches model resources from arbitrary URLs. The only engine network requests
are the static modules and, when needed, the bundled Draco decoder. The page
may independently fetch its public sample files.

## API

```js
import { FileViewer, ERROR_CODES } from '/arcamera/file-viewer/index.mjs';

const viewer = new FileViewer(document.querySelector('canvas'), {
  previewTriangles: 250000,  // optional; defaults to 250k coarse pointer, 600k desktop
  timeout: 60000             // optional; milliseconds for an operation
});

viewer.addEventListener('progress', ({ detail }) => showProgress(detail.stage));
viewer.addEventListener('choice', ({ detail }) => {
  // display the archive paths; call viewer.choose(path) on selection
  showChoices(detail.choices);
});
viewer.addEventListener('ready', ({ detail }) => showDetails(detail));
viewer.addEventListener('notice', ({ detail }) => showNotice(detail.code));
viewer.addEventListener('error', ({ detail }) => showError(detail.code));

viewer.open(file);               // local File, cancels and replaces previous model
viewer.choose(archivePath);      // also works after opening another model in that ZIP
viewer.setUnit('in');            // reinterpret a unitless source, no re-read
viewer.dimensions('mm');         // { width, depth, height, unit, unitKnown, sourceUnit }
viewer.dimensions('in');         // same physical dimensions in inches
viewer.reset();                 // reframe
viewer.zoom(0.8);                // < 1 closer, > 1 farther
const stl = await viewer.save('stl'); // Blob with millimeter coordinates, Z up
const glb = await viewer.save('glb'); // Blob with meter coordinates, Y up
viewer.cancel();                // stop current operation and clear model
viewer.dispose();               // stop worker, release WebGL and input observers
```

All events are `CustomEvent` instances carrying `detail`.

| Event | Detail |
| --- | --- |
| `progress` | `{ stage }` with one of `read`, `parse`, `preview`, `render`, `export` |
| `choice` | `{ choices: string[] }` containing model paths inside an archive |
| `ready` | `{ name, format, unit, unitKnown, triangles, drawn, min, max, center, span, notices, dimensions }` |
| `notice` | `{ code }` and, for reduced previews, `drawn` and `triangles` |
| `error` | `{ code, operation? }` where `operation` is `save` for a recoverable export error |
| `dimensions` | Updated dimensions following `setUnit` |
| `frame` | Camera projection updated after an interaction or resize |

Errors use the closed set exported as `ERROR_CODES`. The presentation layer
owns error messages.

| Error code | Meaning |
| --- | --- |
| `unsupported` | File format or required format feature is unsupported |
| `invalid` | Invalid or malformed model |
| `empty` | No complete supported geometry |
| `limit` | File, geometry, archive or decoded resource quota exceeded |
| `archive` | Invalid or unsupported ZIP container |
| `missing-resource` | Required local dependency absent |
| `compression` | Mesh compression decoder failure |
| `timeout` | Operation exceeded time budget |
| `render` | WebGL initialization, rendering or context failure |
| `io` | Worker or requested operation unavailable |

Notices use `partial-stl`, `reduced-preview`, `missing-texture`,
`unsupported-material`, `unsupported-primitive` and `static-pose`.
The engine does not display prose.

## Dimensions and overlay

The canonical coordinate system is Y up, with width along X, height along Y
and depth along Z. STL and 3MF are rotated from Z up at input. glTF uses
meters. 3MF uses its declared unit (default millimeter). STL, OBJ and PLY
have `unitKnown: false`; they initially use millimeters. The engine treats
OBJ and PLY as Y up. `setUnit` accepts mm, cm, m and in for unitless formats.
`dimensions` also accepts micron and ft as output units.

Bounds are calculated over every complete source triangle, including build
and node transforms, before preview reduction. `min` and `max` refer to
canonical coordinates in source units. The renderer is centered and scaled
using those bounds, independently of physical units.

```js
viewer.addEventListener('frame', () => {
  // Coordinates in CSS pixels relative to the canvas top-left.
  // Each line is { axis, start: { x, y, visible }, end, value, unit }.
  drawLines(viewer.dimensionLines('mm'));
});
const projected = viewer.project([x, y, z]); // canonical source coordinates
```

Listen for `ready` and `dimensions` as well to refresh label text. For an
independent DOM/SVG overlay, position it over the canvas with pointer events
disabled. The page provides one elementary overlay implementation.

Orbit by dragging inside the canvas, pinch to zoom, double tap to reframe.
Mouse-wheel scrolling over the canvas scrolls the page. Ctrl-wheel/trackpad
pinch zooms the model. The exposed zoom and reset methods also support
external accessible controls. Rendering is on demand and pauses offscreen
or while the document is hidden.

## Support and limits

- Binary and ASCII STL, including complete facets recoverable from a
  truncated file or an incorrect count. STL shading is flat.
- 3MF build items, nested/external components, transforms, units,
  base materials, RGB color groups, and the filament colors of Bambu Studio,
  Orca and PrusaSlicer projects: per object, per part, and painted on faces.
  Painted faces are cut along their colors for the screen and for GLB; STL
  keeps the source mesh. Modifiers and negative volumes are not shown. 3MF
  textures and transparency groups have limited support.
- OBJ polygon meshes, normals, UVs and simple MTL diffuse color/texture maps
  (PNG/JPEG/WebP) inside ZIP; PLY ASCII and binary mesh faces with normals and
  vertex RGB. OBJ and PLY point clouds are outside the mesh viewer scope.
- glTF 2.0 and GLB triangle meshes with node transforms, sparse accessors,
  triangle strips/fans, Draco, meshopt, quantization, base-color, metallic
  roughness, normal, emissive and occlusion textures, alpha modes, texture
  transforms and unlit materials. Advanced material extensions, secondary
  UV sets, morphing and skinning animation have limited support.
- 3MF meshes up to 160 MiB of XML per part and 200 MiB in all (about two
  million triangles). `mesh-xml.mjs` reads the vertex and triangle lists from
  the bytes; SAX only sees the rest of the document.
- ZIP archives using stored or deflate entries, with a choice when there are
  multiple supported models. Paths are resolved entirely in the archive.
- File size limit 160 MiB (includes a 150 MB, three-million-triangle STL).
  Up to 3.2 million triangles and 220 MiB of full mesh attribute storage.
  ZIP entries that are read are bounded at 160 MiB each and 400 MiB in all
  (a sliced project may hold more G-code than that: it is never opened), with a 2,048-entry limit, CRC checks, and bounded inflation.
  Text and XML have their own smaller limits. Encrypted and ZIP64 archives
  are unsupported. Texture dimensions, total pixels and bytes are bounded.
  A worker timeout cancels operations that exceed the time budget.
- Previews above the budget merge neighbouring vertices, so the surface stays
  continuous, with its colours. Only a mesh that exceeds the budget on the
  coarsest grid falls back to a sample of its triangles. Every export uses the
  full mesh.
- STL exports are binary with millimeter positions, Z up. GLB exports use
  meter positions, Y up, with supported colors and materials. WebP textures
  are converted to PNG during browser export for core glTF compatibility.

## Vendored dependencies

All assets are served locally. The `vendor/` directory contains the Three.js
r180 ES module builds (MIT), its bundled meshoptimizer 0.22 decoder (MIT),
and the Draco glTF WebAssembly decoder from the same Three.js release
(Apache-2.0). The SAX 1.4.3 XML parser uses the Blue Oak Model License 1.0.0. License files are
included next to the dependencies. Only module filenames/imports and the
SAX/Draco export wrappers were adapted for static ES module loading. The Draco wrapper also caps WebAssembly heap growth at 256 MiB.
