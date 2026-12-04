'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const geometry = require('../src/geometry.js');
const stl = require('../src/stl.js');

function closeTo(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('binary STL has exact byte layout and correct triangle normal winding', () => {
  const triangle = {
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 }
    ]
  };
  const encoded = stl.encodeBinarySTL([triangle], 'unit-test');
  assert.equal(encoded.byteLength, 134);
  const view = new DataView(encoded);
  assert.equal(view.getUint32(80, true), 1);
  closeTo(view.getFloat32(84, true), 0);
  closeTo(view.getFloat32(88, true), 0);
  closeTo(view.getFloat32(92, true), 1);
  const validation = stl.validateBinarySTL(encoded);
  assert.equal(validation.valid, true);
  assert.equal(validation.unitNormals, true);
  assert.equal(validation.normalsMatchWinding, true);
  assert.equal(validation.nonDegenerate, true);
});

test('generated voussoir mesh encodes to a valid binary STL', () => {
  const generated = geometry.generateArchMeshes({ voussoirCount: 5 });
  const mesh = generated.voussoirs[0];
  const encoded = stl.encodeBinarySTL(mesh.triangles, mesh.name);
  const parsed = stl.parseBinarySTL(encoded);
  assert.equal(parsed.triangleCount, mesh.triangles.length);
  assert.equal(encoded.byteLength, 84 + 50 * mesh.triangles.length);
  const validation = stl.validateBinarySTL(encoded);
  assert.equal(validation.valid, true);
  for (const triangle of parsed.triangles) {
    for (const vertex of triangle.vertices) {
      assert.ok(Number.isFinite(vertex.x));
      assert.ok(Number.isFinite(vertex.y));
      assert.ok(Number.isFinite(vertex.z));
    }
  }
});

test('STL parser rejects a byte-count mismatch', () => {
  const generated = geometry.generateArchMeshes({ voussoirCount: 3, includeAbutments: false });
  const encoded = stl.encodeBinarySTL(generated.voussoirs[0].triangles, 'truncation-test');
  const truncated = encoded.slice(0, encoded.byteLength - 1);
  assert.throws(() => stl.parseBinarySTL(truncated), /byte length mismatch/);
});

test('CLI generation writes individual STLs, assembly, and passing manifest', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'catenary-arch-lab-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repoRoot = path.resolve(__dirname, '..');
  const output = execFileSync(process.execPath, [
    path.join(repoRoot, 'src', 'generate-stl.js'),
    '--span', '90',
    '--rise', '32',
    '--voussoirs', '7',
    '--out', tmp
  ], { cwd: repoRoot, encoding: 'utf8' });

  assert.match(output, /geometry self-check: PASS/);
  const manifest = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
  assert.equal(manifest.checks.valid, true);
  assert.equal(manifest.files.length, 10);
  for (const entry of manifest.files) {
    const bytes = fs.readFileSync(path.join(tmp, entry.file));
    const validation = stl.validateBinarySTL(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    assert.equal(validation.valid, true, entry.file);
    assert.equal(validation.triangleCount, entry.triangles, entry.file);
  }
});
