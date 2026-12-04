'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const math = require('../src/catenary.js');

function closeTo(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('exact hyperbolic catenary implements y = a cosh(x/a)', () => {
  const a = 7;
  const x = 3;
  closeTo(math.catenaryY(x, a), a * Math.cosh(x / a), 1e-12);
  closeTo(math.catenaryY(0, a), a, 1e-15);
  closeTo(math.catenaryY(-x, a), math.catenaryY(x, a), 1e-12);
});

test('catenary parameter solve satisfies span/rise residual deterministically', () => {
  const first = math.solveCatenaryParameter(120, 45);
  const second = math.solveCatenaryParameter(120, 45);
  assert.equal(first.a, second.a);
  assert.ok(first.a > 0);
  assert.ok(Math.abs(first.residual) < 1e-9);
  closeTo(first.a * (Math.cosh(60 / first.a) - 1), 45, 1e-9);
  closeTo(first.a, 46.00207443400917, 1e-9);
});

test('upright arch passes through springings and crown', () => {
  const params = math.normalizeArchParams({ span: 120, rise: 45, voussoirCount: 11 });
  closeTo(math.archY(-60, params), 0, 1e-9);
  closeTo(math.archY(60, params), 0, 1e-9);
  closeTo(math.archY(0, params), 45, 1e-9);
  closeTo(math.archSlope(0, params), 0, 1e-12);
  closeTo(math.archSlope(-20, params), -math.archSlope(20, params), 1e-12);
});

test('tangent-normal frame is unit and orthogonal', () => {
  const params = math.normalizeArchParams({});
  for (const x of [-55, -20, 0, 31, 59]) {
    const frame = math.tangentNormalFrame(x, params);
    closeTo(Math.hypot(frame.tangent.x, frame.tangent.y), 1, 1e-12);
    closeTo(Math.hypot(frame.normal.x, frame.normal.y), 1, 1e-12);
    closeTo(frame.tangent.x * frame.normal.x + frame.tangent.y * frame.normal.y, 0, 1e-12);
  }
});

test('invalid geometry inputs are rejected', () => {
  assert.throws(() => math.normalizeArchParams({ span: 0 }), /span/);
  assert.throws(() => math.normalizeArchParams({ rise: -1 }), /rise/);
  assert.throws(() => math.normalizeArchParams({ voussoirCount: 2 }), /voussoirCount/);
  assert.throws(() => math.normalizeArchParams({ keyWidth: 9.5, thickness: 10 }), /keyWidth/);
  assert.throws(() => math.catenaryY(0, 0), /catenary parameter/);
});

test('negative self-weight and invalid abutment dimensions are rejected', () => {
  assert.throws(() => math.normalizeArchParams({ selfWeight: -1 }), /selfWeight/);
  assert.throws(() => math.normalizeArchParams({ selfWeight: Number.NaN }), /selfWeight/);
  assert.throws(() => math.normalizeArchParams({ abutmentWidth: -5 }), /abutmentWidth/);
  assert.throws(() => math.normalizeArchParams({ abutmentHeight: 0 }), /abutmentHeight/);
});
