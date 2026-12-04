'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const geometry = require('../src/geometry.js');

function closeTo(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('default keyed voussoir geometry passes manifold and clearance self-checks', () => {
  const report = geometry.geometrySelfCheck({});
  assert.equal(report.valid, true);
  assert.equal(report.voussoirCount, 11);
  assert.ok(report.totalTriangles > 0);
  assert.equal(report.clearance.pass, true);
  for (const mesh of report.meshReports) {
    assert.equal(mesh.valid, true, mesh.name);
    assert.equal(mesh.manifold, true, mesh.name);
    assert.equal(mesh.degenerateTriangles, 0, mesh.name);
    assert.equal(mesh.polygonSelfIntersections, 0, mesh.name);
  }
});

test('measured keyed joint clearance matches configured clearance', () => {
  const report = geometry.clearanceReport({ clearance: 0.5 });
  closeTo(report.measuredMinimum, 0.5, 1e-9);
  closeTo(report.measuredMaximum, 0.5, 1e-9);
  assert.equal(report.withinBounds, true);
  assert.equal(report.pass, true);
});

test('excessive clearance is detected by deterministic bounds', () => {
  const report = geometry.clearanceReport({ clearance: 1.5 });
  assert.equal(report.measuredMinimum > 1.2, true);
  assert.equal(report.withinBounds, false);
  assert.equal(report.pass, false);
  assert.equal(geometry.geometrySelfCheck({ clearance: 1.5 }).valid, false);
});

test('clearance too large for a positive tongue is rejected', () => {
  assert.throws(() => geometry.clearanceReport({ clearance: 3 }), /positive width/);
});

test('voussoir polygons are nondegenerate and keyed profiles create concave vertices', () => {
  for (let i = 0; i < 11; i += 1) {
    const polygon = geometry.makeVoussoirPolygon({}, i);
    assert.ok(polygon.length >= 20);
    assert.ok(Math.abs(geometry.signedArea(polygon)) > 50);
    assert.equal(geometry.polygonSelfIntersections(polygon).length, 0);
  }
});

test('mesh generation is deterministic for identical parameters', () => {
  const first = geometry.generateArchMeshes({ span: 100, rise: 38, voussoirCount: 7 });
  const second = geometry.generateArchMeshes({ span: 100, rise: 38, voussoirCount: 7 });
  assert.deepEqual(first.voussoirs[0].polygon, second.voussoirs[0].polygon);
  assert.deepEqual(first.voussoirs[0].triangles, second.voussoirs[0].triangles);
  assert.equal(first.voussoirs.length, 7);
  assert.equal(first.abutments.length, 2);
});

test('abutments can be omitted', () => {
  const generated = geometry.generateArchMeshes({ includeAbutments: false });
  assert.equal(generated.abutments.length, 0);
  assert.equal(generated.all.length, generated.voussoirs.length);
});

test('ear clipping rejects self-intersecting bowtie polygon', () => {
  const bowtie = [
    { x: 0, y: 0 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
    { x: 2, y: 0 }
  ];
  assert.throws(() => geometry.extrudePolygon(bowtie, 1), /triangulate|self-intersection/);
});
