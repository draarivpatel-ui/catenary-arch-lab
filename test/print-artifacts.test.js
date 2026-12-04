'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('path');
const geometry = require('../src/geometry.js');
const stl = require('../src/stl.js');

const root = path.resolve(__dirname, '..');
const printableNames = [
  ...Array.from({ length: 11 }, (_, i) => 'voussoir-' + String(i + 1).padStart(2, '0')),
  'left-abutment',
  'right-abutment'
];

function arrayBuffer(file) {
  const bytes = fs.readFileSync(file);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function parseFile(file) {
  return stl.parseBinarySTL(arrayBuffer(file));
}

function normalAndArea(triangle) {
  const [a, b, c] = triangle.vertices;
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  const doubleArea = Math.hypot(x, y, z);
  return { x: x / doubleArea, y: y / doubleArea, z: z / doubleArea, area: doubleArea / 2 };
}

function printMetrics(parsed) {
  let zmin = Infinity;
  for (const triangle of parsed.triangles) {
    for (const vertex of triangle.vertices) zmin = Math.min(zmin, vertex.z);
  }
  let bedContactArea = 0;
  let unsupportedOver45Area = 0;
  for (const triangle of parsed.triangles) {
    const n = normalAndArea(triangle);
    const atBed = triangle.vertices.every((vertex) => Math.abs(vertex.z - zmin) <= 1e-5);
    if (atBed && n.z < -0.999) {
      bedContactArea += n.area;
      continue;
    }
    const angle = Math.atan2(-n.z, Math.hypot(n.x, n.y)) * 180 / Math.PI;
    if (angle > 45 + 1e-7) unsupportedOver45Area += n.area;
  }
  return { zmin, bedContactArea, unsupportedOver45Area };
}

function xyKey(point) {
  return point.x.toFixed(6) + ',' + point.y.toFixed(6);
}

function extractBottomBoundary(parsed, zmin) {
  const edges = new Map();
  for (const triangle of parsed.triangles) {
    if (!triangle.vertices.every((vertex) => Math.abs(vertex.z - zmin) <= 1e-5)) continue;
    for (let i = 0; i < 3; i += 1) {
      const a = triangle.vertices[i];
      const b = triangle.vertices[(i + 1) % 3];
      const ka = xyKey(a);
      const kb = xyKey(b);
      const key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (!edges.has(key)) edges.set(key, { count: 0, ka, kb, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
      edges.get(key).count += 1;
    }
  }
  const boundary = [...edges.values()].filter((edge) => edge.count === 1);
  const adjacency = new Map();
  const coordinates = new Map();
  for (const edge of boundary) {
    coordinates.set(edge.ka, edge.a);
    coordinates.set(edge.kb, edge.b);
    if (!adjacency.has(edge.ka)) adjacency.set(edge.ka, []);
    if (!adjacency.has(edge.kb)) adjacency.set(edge.kb, []);
    adjacency.get(edge.ka).push(edge.kb);
    adjacency.get(edge.kb).push(edge.ka);
  }
  if (boundary.length === 0 || ![...adjacency.values()].every((neighbors) => neighbors.length === 2)) {
    throw new Error('bottom cap does not form one closed boundary');
  }
  const start = [...adjacency.keys()][0];
  const polygon = [];
  let previous = null;
  let current = start;
  do {
    polygon.push(coordinates.get(current));
    const neighbors = adjacency.get(current);
    const next = neighbors[0] === previous ? neighbors[1] : neighbors[0];
    previous = current;
    current = next;
  } while (current !== start && polygon.length <= boundary.length + 1);
  if (current !== start || polygon.length !== boundary.length) throw new Error('bottom cap boundary is not a single loop');
  return polygon;
}

function loadPrintableBoundaries() {
  const entries = new Map();
  for (const name of printableNames) {
    const parsed = parseFile(path.join(root, 'dist', name + '.stl'));
    const metrics = printMetrics(parsed);
    entries.set(name, { parsed, metrics, polygon: extractBottomBoundary(parsed, metrics.zmin) });
  }
  return entries;
}

test('tracked printable binary STLs start at zmin zero with real bed contact and zero over-45 area', () => {
  for (const [name, entry] of loadPrintableBoundaries()) {
    assert.equal(stl.validateBinarySTL(arrayBuffer(path.join(root, 'dist', name + '.stl'))).valid, true, name);
    assert.ok(Math.abs(entry.metrics.zmin) <= 1e-6, `${name} zmin ${entry.metrics.zmin}`);
    assert.ok(entry.metrics.bedContactArea > 20, `${name} bed contact ${entry.metrics.bedContactArea}`);
    assert.equal(entry.metrics.unsupportedOver45Area, 0, `${name} over-45 area`);
  }
});

test('tracked binary STL boundaries have at least 0.25 mm separation and therefore zero collision volume', () => {
  const entries = [...loadPrintableBoundaries()];
  let minimum = Infinity;
  let checked = 0;
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const distance = geometry.polygonDistance(entries[i][1].polygon, entries[j][1].polygon);
      minimum = Math.min(minimum, distance);
      checked += 1;
      assert.ok(distance >= 0.25, `${entries[i][0]}/${entries[j][0]} separation ${distance}`);
    }
  }
  assert.equal(checked, 78);
  assert.ok(minimum >= 0.25, `minimum separation ${minimum}`);
  const rightPair = entries.find(([name]) => name === 'voussoir-11') && entries.find(([name]) => name === 'right-abutment');
  assert.ok(rightPair);
  const endDistance = geometry.polygonDistance(
    entries.find(([name]) => name === 'voussoir-11')[1].polygon,
    entries.find(([name]) => name === 'right-abutment')[1].polygon
  );
  assert.ok(endDistance >= 0.25, `voussoir-11/right-abutment separation ${endDistance}`);
});

test('assembly STL is also bedded at zmin zero', () => {
  const metrics = printMetrics(parseFile(path.join(root, 'dist', 'assembly.stl')));
  assert.ok(Math.abs(metrics.zmin) <= 1e-6, `assembly zmin ${metrics.zmin}`);
});
