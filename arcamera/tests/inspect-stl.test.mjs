import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({ TextDecoder });
vm.runInContext(readFileSync(new URL('../inspect-stl.js', import.meta.url), 'utf8'), context);

const a = [0, 0, 0], b = [6, 0, 0], c = [0, 6, 0], d = [0, 0, 6];
const shell = [[a, c, b], [a, b, d], [a, d, c], [b, c, d]];
const zeroArea = [[a, a, b], [b, [3, 0, 0], a]];

function inspect(triangles) {
  const facets = triangles.map(points => [
    'facet normal 0 0 0', 'outer loop',
    ...points.map(p => 'vertex ' + p.join(' ')),
    'endloop', 'endfacet'
  ].join('\n'));
  const stl = ['solid tetrahedron', ...facets, 'endsolid tetrahedron'].join('\n');
  return context.inspectSTL(new TextEncoder().encode(stl).buffer, 'tetrahedron.stl');
}

test('repeated vertices and collinear facets preserve a closed STL volume', () => {
  assert.equal(inspect(shell).rawVol, 36);
  const withDegenerates = inspect([...zeroArea, ...shell]);
  assert.equal(withDegenerates.rawVol, 36);
  assert.equal(withDegenerates.tris, 6);
});

test('zero-area facets cannot close a missing face or enclose volume alone', () => {
  assert.equal(inspect([...shell.slice(1), ...zeroArea]).rawVol, null);
  assert.equal(inspect(zeroArea).rawVol, null);
});

test('closure holds past the first hash table sizes', () => {
  // 3000 separate tetrahedra: 12 000 vertices and 18 000 edges, enough to grow both tables.
  const many = Array.from({ length: 3000 }, (_, i) => shell.map(face => face.map(([x, y, z]) => [x + 10 * i, y, z]))).flat();
  assert.equal(inspect(many).rawVol, 3000 * 36);
  const flipped = many.map((face, i) => i === 7001 ? [face[0], face[2], face[1]] : face);
  assert.equal(inspect(flipped).rawVol, null);
  assert.equal(inspect(many.slice(0, -1)).rawVol, null);
});
