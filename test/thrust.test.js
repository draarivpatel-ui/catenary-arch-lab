'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const math = require('../src/catenary.js');
const thrust = require('../src/thrust.js');

function closeTo(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('support reactions satisfy vertical and moment equilibrium for centered load', () => {
  const loads = [{ x: 0, weight: 10 }];
  const reactions = thrust.supportReactions(100, loads);
  closeTo(reactions.leftVertical, 5);
  closeTo(reactions.rightVertical, 5);
  closeTo(reactions.totalWeight, 10);
  closeTo(reactions.verticalEquilibriumResidual, 0);
  closeTo(reactions.momentEquilibriumResidual, 0);
});

test('support reactions are correct for an asymmetric point load', () => {
  const loads = [{ x: 25, weight: 10 }];
  const reactions = thrust.supportReactions(100, loads);
  closeTo(reactions.rightVertical, 7.5);
  closeTo(reactions.leftVertical, 2.5);
  closeTo(reactions.verticalEquilibriumResidual, 0);
  closeTo(reactions.momentEquilibriumResidual, 0);
});

test('bending moment is piecewise linear with zero support moments', () => {
  const span = 100;
  const loads = [{ x: 0, weight: 10 }];
  const reactions = thrust.supportReactions(span, loads);
  closeTo(thrust.bendingMomentAt(-50, span, loads, reactions), 0);
  closeTo(thrust.bendingMomentAt(50, span, loads, reactions), 0);
  closeTo(thrust.bendingMomentAt(0, span, loads, reactions), 250);
  closeTo(thrust.bendingMomentAt(-25, span, loads, reactions), 125);
  closeTo(thrust.bendingMomentAt(25, span, loads, reactions), 125);
});

test('thrust analysis returns finite thrust, joint margins, and equilibrium data', () => {
  const params = math.normalizeArchParams({ span: 120, rise: 45, selfWeight: 0 });
  const analysis = thrust.analyzeThrust(params, [{ x: 0, weight: 12 }], { includeSelfWeight: false, sampleCount: 81 });
  assert.ok(Number.isFinite(analysis.reactions.horizontalThrust));
  assert.ok(analysis.reactions.horizontalThrust > 0);
  closeTo(analysis.reactions.leftVertical, 6);
  closeTo(analysis.reactions.rightVertical, 6);
  assert.equal(analysis.joints.length, params.voussoirCount + 1);
  for (const joint of analysis.joints) {
    assert.ok(Number.isFinite(joint.edgeMargin));
    assert.ok(Number.isFinite(joint.middleThirdMargin));
  }
  closeTo(analysis.joints[0].centerY, 0, 1e-9);
  closeTo(analysis.joints[0].thrustY, 0, 1e-9);
  closeTo(analysis.joints[params.voussoirCount].thrustY, 0, 1e-8);
});

test('self weight is distributed deterministically over voussoir centers', () => {
  const params = math.normalizeArchParams({ span: 120, voussoirCount: 10, selfWeight: 20 });
  const first = thrust.selfWeightLoads(params);
  const second = thrust.selfWeightLoads(params);
  assert.deepEqual(first, second);
  assert.equal(first.length, 10);
  closeTo(first.reduce((sum, load) => sum + load.weight, 0), 20);
  assert.equal(first[0].x, -54);
  assert.equal(first[9].x, 54);
});

test('out-of-span and negative loads are rejected', () => {
  assert.throws(() => thrust.cleanLoads([{ x: 100, weight: 1 }], 120), /within the span/);
  assert.throws(() => thrust.cleanLoads([{ x: 0, weight: -1 }], 120), /non-negative/);
});

test('zero total load is explicit instead of producing NaN margins', () => {
  const params = math.normalizeArchParams({ span: 120, rise: 45, selfWeight: 0 });
  const analysis = thrust.analyzeThrust(params, [], { includeSelfWeight: true, sampleCount: 81 });
  assert.equal(analysis.zeroLoad, true);
  assert.equal(analysis.thrustLineDefined, false);
  assert.equal(analysis.reactions.horizontalThrust, 0);
  assert.equal(analysis.stableWithinThickness, true);
  assert.equal(analysis.stableWithinMiddleThird, true);
  for (const sample of analysis.samples) {
    assert.equal(sample.thrustY, null);
    assert.equal(sample.eccentricY, null);
  }
  for (const joint of analysis.joints) {
    assert.equal(Number.isFinite(joint.edgeMargin), true);
    assert.equal(Number.isFinite(joint.middleThirdMargin), true);
    assert.equal(joint.normalEccentricity, 0);
  }
});
