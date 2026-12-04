/*
 * Exact catenary mathematics for the Parametric Catenary Arch Lab.
 * UMD-style export lets the same zero-dependency file run in Node tests and
 * as a classic browser script without a build step or network access.
 */
(function attachCatenary(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CatenaryMath = factory();
  }
})(typeof self !== 'undefined' ? self : globalThis, function createCatenaryMath() {
  'use strict';

  function cosh(x) {
    const e = Math.exp(x);
    return (e + 1 / e) / 2;
  }

  function sinh(x) {
    const e = Math.exp(x);
    return (e - 1 / e) / 2;
  }

  function assertPositiveFinite(name, value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(name + ' must be a positive finite number');
    }
  }

  // Exact hyperbolic catenary, as requested: y = a cosh(x/a).
  function catenaryY(x, a) {
    assertPositiveFinite('catenary parameter a', a);
    if (!Number.isFinite(x)) throw new RangeError('x must be finite');
    return a * cosh(x / a);
  }

  function catenarySlope(x, a) {
    assertPositiveFinite('catenary parameter a', a);
    return sinh(x / a);
  }

  // Solve rise = a * (cosh((span/2)/a) - 1). Putting u=(span/2)/a
  // makes the equation monotone in u and numerically well behaved:
  // (cosh(u)-1)/u = rise/(span/2).
  function solveCatenaryParameter(span, rise, options) {
    assertPositiveFinite('span', span);
    assertPositiveFinite('rise', rise);
    const tolerance = options && options.tolerance ? options.tolerance : 1e-13;
    const halfSpan = span / 2;
    const ratio = rise / halfSpan;

    let lo = 1e-12;
    let hi = Math.max(1e-6, 2 * ratio);
    const f = (u) => (cosh(u) - 1) / u - ratio;
    while (f(hi) < 0 && hi < 1e8) {
      hi *= 2;
    }

    // Bisection is deterministic and robust for the monotone positive root.
    for (let i = 0; i < 240; i += 1) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) hi = mid;
      else lo = mid;
      if ((hi - lo) / Math.max(1, hi) < tolerance) break;
    }

    const u = (lo + hi) / 2;
    const a = halfSpan / u;
    const residual = a * (cosh(halfSpan / a) - 1) - rise;
    return {
      a,
      dimensionlessParameter: u,
      residual,
      iterations: 240,
      equation: 'rise = a*(cosh((span/2)/a)-1)'
    };
  }

  function normalizeArchParams(input) {
    const params = Object.assign({
      span: 120,
      rise: 45,
      voussoirCount: 11,
      thickness: 10,
      depth: 18,
      clearance: 0.35,
      keyDepth: 2.2,
      keyWidth: 3.2,
      samplesPerBlock: 16
    }, input || {});

    assertPositiveFinite('span', params.span);
    assertPositiveFinite('rise', params.rise);
    assertPositiveFinite('thickness', params.thickness);
    assertPositiveFinite('depth', params.depth);
    if (!Number.isInteger(params.voussoirCount) || params.voussoirCount < 3) {
      throw new RangeError('voussoirCount must be an integer of at least 3');
    }
    if (!Number.isFinite(params.clearance) || params.clearance < 0) {
      throw new RangeError('clearance must be a non-negative finite number');
    }
    if (!Number.isFinite(params.keyDepth) || params.keyDepth < 0) {
      throw new RangeError('keyDepth must be a non-negative finite number');
    }
    if (!Number.isFinite(params.keyWidth) || params.keyWidth <= 0) {
      throw new RangeError('keyWidth must be positive');
    }
    if (params.keyWidth >= params.thickness * 0.9) {
      throw new RangeError('keyWidth must be less than 90% of thickness');
    }
    if (params.keyWidth <= 2 * params.clearance) {
      throw new RangeError('keyWidth must exceed twice the joint clearance so the tongue retains positive width');
    }
    if (params.selfWeight !== undefined && (!Number.isFinite(params.selfWeight) || params.selfWeight < 0)) {
      throw new RangeError('selfWeight must be a non-negative finite number');
    }
    if (params.abutmentWidth !== undefined && (!Number.isFinite(params.abutmentWidth) || params.abutmentWidth <= 0)) {
      throw new RangeError('abutmentWidth must be a positive finite number');
    }
    if (params.abutmentHeight !== undefined && (!Number.isFinite(params.abutmentHeight) || params.abutmentHeight <= 0)) {
      throw new RangeError('abutmentHeight must be a positive finite number');
    }
    if (params.samplesPerBlock !== undefined && (!Number.isInteger(params.samplesPerBlock) || params.samplesPerBlock < 6)) {
      throw new RangeError('samplesPerBlock must be an integer of at least 6');
    }
    if (params.rise >= params.span) {
      throw new RangeError('rise must be smaller than span for this arch solver');
    }

    const solution = solveCatenaryParameter(params.span, params.rise);
    params.a = solution.a;
    params.catenaryResidual = solution.residual;
    params.halfSpan = params.span / 2;
    return params;
  }

  // Upright inverted-catenary arch centerline. The springing points are at
  // y=0 for x=+/-span/2 and the crown is at y=rise for x=0.
  function archY(x, params) {
    const p = params && params.a ? params : normalizeArchParams(params);
    if (!Number.isFinite(x)) throw new RangeError('x must be finite');
    return catenaryY(p.halfSpan, p.a) - catenaryY(x, p.a);
  }

  // Upright arch slope is the negative derivative of the hanging catenary.
  function archSlope(x, params) {
    const p = params && params.a ? params : normalizeArchParams(params);
    return -sinh(x / p.a);
  }

  function centerlinePoint(x, params) {
    return { x, y: archY(x, params) };
  }

  function tangentNormalFrame(x, params) {
    const slope = archSlope(x, params);
    const length = Math.hypot(1, slope);
    const tangent = { x: 1 / length, y: slope / length };
    // Rotating the increasing-x tangent counterclockwise points toward the
    // extrados (outside/top of the inverted catenary) for this curve family.
    const normal = { x: -tangent.y, y: tangent.x };
    return { tangent, normal, slope };
  }

  function boundaryPoint(x, signedDistance, params) {
    const center = centerlinePoint(x, params);
    const frame = tangentNormalFrame(x, params);
    return {
      x: center.x + signedDistance * frame.normal.x,
      y: center.y + signedDistance * frame.normal.y
    };
  }

  function sampleCenterline(params, count) {
    const p = normalizeArchParams(params);
    const n = Number.isInteger(count) && count >= 2 ? count : 101;
    const points = [];
    for (let i = 0; i < n; i += 1) {
      const x = -p.halfSpan + (p.span * i) / (n - 1);
      points.push(centerlinePoint(x, p));
    }
    return points;
  }

  return {
    cosh,
    sinh,
    catenaryY,
    catenarySlope,
    solveCatenaryParameter,
    normalizeArchParams,
    archY,
    archSlope,
    centerlinePoint,
    tangentNormalFrame,
    boundaryPoint,
    sampleCenterline
  };
});
