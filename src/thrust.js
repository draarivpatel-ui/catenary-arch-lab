/* Thrust-line and no-tension stability calculations. */
(function attachThrust(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./catenary.js'));
  } else {
    root.CatenaryThrust = factory(root.CatenaryMath);
  }
})(typeof self !== 'undefined' ? self : globalThis, function createThrust(math) {
  'use strict';

  function cleanLoads(loads, span) {
    const halfSpan = span / 2;
    return (loads || []).map((load, index) => {
      const x = Number(load.x);
      const weight = Number(load.weight);
      if (!Number.isFinite(x) || x < -halfSpan || x > halfSpan) {
        throw new RangeError('load ' + index + ' x position must lie within the span');
      }
      if (!Number.isFinite(weight) || weight < 0) {
        throw new RangeError('load ' + index + ' weight must be non-negative');
      }
      return { x, weight };
    }).filter((load) => load.weight > 0);
  }

  function supportReactions(span, loads) {
    const halfSpan = span / 2;
    const totalWeight = loads.reduce((sum, load) => sum + load.weight, 0);
    const momentAboutLeft = loads.reduce((sum, load) => (
      sum + load.weight * (load.x + halfSpan)
    ), 0);
    const rightVertical = momentAboutLeft / span;
    const leftVertical = totalWeight - rightVertical;
    return {
      leftVertical,
      rightVertical,
      totalWeight,
      verticalEquilibriumResidual: leftVertical + rightVertical - totalWeight,
      momentEquilibriumResidual: rightVertical * span - momentAboutLeft
    };
  }

  function bendingMomentAt(x, span, loads, reactions) {
    const halfSpan = span / 2;
    const r = reactions || supportReactions(span, loads);
    let moment = r.leftVertical * (x + halfSpan);
    for (const load of loads) {
      if (load.x <= x) moment -= load.weight * (x - load.x);
    }
    // Clip tiny floating-point residue at supports only.
    return Math.abs(moment) < 1e-12 ? 0 : moment;
  }

  function selfWeightLoads(params) {
    const p = math.normalizeArchParams(params);
    if (!p.selfWeight) return [];
    const each = p.selfWeight / p.voussoirCount;
    const loads = [];
    for (let i = 0; i < p.voussoirCount; i += 1) {
      const x = -p.halfSpan + ((i + 0.5) * p.span) / p.voussoirCount;
      loads.push({ x, weight: each, kind: 'self-weight' });
    }
    return loads;
  }

  // For vertical gravity loads the funicular thrust-line ordinate is M/H.
  // Horizontal thrust H is selected by least squares so M/H best matches the
  // catenary centerline over the sample set. This does not force agreement;
  // the remaining eccentricity is the stability diagnostic.
  function analyzeThrust(paramsInput, userLoads, optionsInput) {
    const params = math.normalizeArchParams(paramsInput);
    const options = Object.assign({ includeSelfWeight: true, sampleCount: 161 }, optionsInput || {});
    const applied = cleanLoads(userLoads, params.span);
    const combined = applied.concat(options.includeSelfWeight ? selfWeightLoads(params) : []);
    const reactions = supportReactions(params.span, combined);
    const sampleCount = Math.max(9, options.sampleCount | 0);
    const samples = [];

    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < sampleCount; i += 1) {
      const x = -params.halfSpan + (params.span * i) / (sampleCount - 1);
      const arch = math.archY(x, params);
      const moment = Math.max(0, bendingMomentAt(x, params.span, combined, reactions));
      numerator += moment * arch;
      denominator += arch * arch;
      samples.push({ x, archY: arch, moment });
    }

    // Least-squares fit of moment = H * arch ordinate, therefore
    // H = sum(archY*M)/sum(archY^2). Using the moment-only denominator here
    // would invert the dimensions and massively under-estimate thrust.
    const zeroLoad = reactions.totalWeight === 0;
    const horizontalThrust = zeroLoad
      ? 0
      : denominator > 1e-15 ? numerator / denominator : Infinity;
    const thrustLineDefined = !zeroLoad && Number.isFinite(horizontalThrust);
    for (const sample of samples) {
      sample.thrustY = thrustLineDefined ? sample.moment / horizontalThrust : null;
      sample.eccentricY = thrustLineDefined ? sample.thrustY - sample.archY : null;
    }

    const joints = [];
    let maxNormalizedEccentricity = 0;
    let minEdgeMargin = Infinity;
    let minMiddleThirdMargin = Infinity;
    for (let i = 0; i <= params.voussoirCount; i += 1) {
      const x = -params.halfSpan + (params.span * i) / params.voussoirCount;
      const moment = Math.max(0, bendingMomentAt(x, params.span, combined, reactions));
      const thrustY = thrustLineDefined ? moment / horizontalThrust : null;
      const centerY = math.archY(x, params);
      const slope = math.archSlope(x, params);
      // Convert a vertical eccentricity into perpendicular joint eccentricity.
      const normalEccentricity = thrustLineDefined
        ? Math.abs(thrustY - centerY) / Math.hypot(1, slope)
        : 0;
      const normalized = normalEccentricity / (params.thickness / 2);
      const edgeMargin = 1 - normalized;
      const middleThirdMargin = 1 - 3 * normalized;
      maxNormalizedEccentricity = Math.max(maxNormalizedEccentricity, normalized);
      minEdgeMargin = Math.min(minEdgeMargin, edgeMargin);
      minMiddleThirdMargin = Math.min(minMiddleThirdMargin, middleThirdMargin);
      joints.push({
        x,
        centerY,
        thrustY,
        eccentricY: thrustLineDefined ? thrustY - centerY : null,
        normalEccentricity,
        normalizedEccentricity: normalized,
        edgeMargin,
        middleThirdMargin
      });
    }

    return {
      params,
      loads: combined,
      userLoads: applied,
      reactions: Object.assign({ horizontalThrust }, reactions),
      samples,
      joints,
      maxNormalizedEccentricity,
      minEdgeMargin,
      minMiddleThirdMargin,
      zeroLoad,
      thrustLineDefined,
      stableWithinThickness: minEdgeMargin >= 0,
      stableWithinMiddleThird: minMiddleThirdMargin >= 0,
      model: 'vertical-load funicular approximation: thrust ordinate y=M/H; H fitted by least squares'
    };
  }

  return {
    cleanLoads,
    supportReactions,
    bendingMomentAt,
    selfWeightLoads,
    analyzeThrust
  };
});
