/* Binary STL encoding and validation, shared by Node and browser. */
(function attachStl(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CatenarySTL = factory();
  }
})(typeof self !== 'undefined' ? self : globalThis, function createStlTools() {
  'use strict';

  function subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  function triangleNormal(triangle) {
    const ab = subtract(triangle.vertices[1], triangle.vertices[0]);
    const ac = subtract(triangle.vertices[2], triangle.vertices[0]);
    const n = cross(ab, ac);
    const length = Math.hypot(n.x, n.y, n.z);
    if (!Number.isFinite(length) || length === 0) return { x: 0, y: 0, z: 0, length: 0 };
    return { x: n.x / length, y: n.y / length, z: n.z / length, length };
  }

  function writeAscii(target, offset, text, maxLength) {
    const bytes = new Uint8Array(target);
    for (let i = 0; i < Math.min(text.length, maxLength); i += 1) {
      bytes[offset + i] = text.charCodeAt(i) & 0x7f;
    }
  }

  function encodeBinarySTL(triangles, name) {
    if (!Array.isArray(triangles) || triangles.length === 0) {
      throw new RangeError('at least one triangle is required');
    }
    const count = triangles.length;
    const byteLength = 84 + count * 50;
    const buffer = new ArrayBuffer(byteLength);
    const view = new DataView(buffer);
    writeAscii(buffer, 0, 'catenary-arch-lab ' + (name || 'mesh'), 80);
    view.setUint32(80, count, true);

    let offset = 84;
    for (const triangle of triangles) {
      if (!triangle.vertices || triangle.vertices.length !== 3) {
        throw new TypeError('each triangle must have exactly three vertices');
      }
      const normal = triangleNormal(triangle);
      view.setFloat32(offset, normal.x, true); offset += 4;
      view.setFloat32(offset, normal.y, true); offset += 4;
      view.setFloat32(offset, normal.z, true); offset += 4;
      for (const vertex of triangle.vertices) {
        for (const key of ['x', 'y', 'z']) {
          if (!Number.isFinite(vertex[key])) throw new TypeError('vertex coordinates must be finite');
          view.setFloat32(offset, vertex[key], true);
          offset += 4;
        }
      }
      view.setUint16(offset, 0, true);
      offset += 2;
    }
    return buffer;
  }

  function parseBinarySTL(buffer) {
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    if (bytes.byteLength < 84) throw new RangeError('binary STL is shorter than 84 bytes');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    const expected = 84 + count * 50;
    if (bytes.byteLength !== expected) {
      throw new RangeError('binary STL byte length mismatch: expected ' + expected + ', got ' + bytes.byteLength);
    }
    const triangles = [];
    let offset = 84;
    for (let i = 0; i < count; i += 1) {
      const normal = {
        x: view.getFloat32(offset, true),
        y: view.getFloat32(offset + 4, true),
        z: view.getFloat32(offset + 8, true)
      };
      offset += 12;
      const vertices = [];
      for (let v = 0; v < 3; v += 1) {
        vertices.push({
          x: view.getFloat32(offset, true),
          y: view.getFloat32(offset + 4, true),
          z: view.getFloat32(offset + 8, true)
        });
        offset += 12;
      }
      const attributeByteCount = view.getUint16(offset, true);
      offset += 2;
      triangles.push({ normal, vertices, attributeByteCount });
    }
    return { triangleCount: count, triangles, byteLength: bytes.byteLength };
  }

  function validateBinarySTL(buffer) {
    const parsed = parseBinarySTL(buffer);
    let finite = true;
    let unitNormals = true;
    let normalsMatchWinding = true;
    let nonDegenerate = true;
    for (const triangle of parsed.triangles) {
      const normalLength = Math.hypot(triangle.normal.x, triangle.normal.y, triangle.normal.z);
      if (!Number.isFinite(normalLength) || Math.abs(normalLength - 1) > 2e-3) unitNormals = false;
      const recomputed = triangleNormal(triangle);
      if (recomputed.length <= 1e-9) nonDegenerate = false;
      else {
        const dot = triangle.normal.x * recomputed.x + triangle.normal.y * recomputed.y + triangle.normal.z * recomputed.z;
        if (dot < 0.999) normalsMatchWinding = false;
      }
      for (const vertex of triangle.vertices) {
        finite = finite && Number.isFinite(vertex.x) && Number.isFinite(vertex.y) && Number.isFinite(vertex.z);
      }
    }
    return {
      valid: finite && unitNormals && normalsMatchWinding && nonDegenerate,
      finite,
      unitNormals,
      normalsMatchWinding,
      nonDegenerate,
      triangleCount: parsed.triangleCount,
      byteLength: parsed.byteLength
    };
  }

  return {
    triangleNormal,
    encodeBinarySTL,
    parseBinarySTL,
    validateBinarySTL
  };
});
