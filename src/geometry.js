/* Voussoir polygon construction, keyed joints, extrusion, and geometry checks. */
(function attachGeometry(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./catenary.js'));
  } else {
    root.CatenaryGeometry = factory(root.CatenaryMath);
  }
})(typeof self !== 'undefined' ? self : globalThis, function createGeometry(math) {
  'use strict';

  const EPS = 1e-10;

  function signedArea(poly) {
    let area = 0;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      area += a.x * b.y - b.x * a.y;
    }
    return area / 2;
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function cleanPolygon(poly) {
    const out = [];
    for (const p of poly) {
      const last = out[out.length - 1];
      if (!last || distance(last, p) > 1e-9) out.push({ x: p.x, y: p.y });
    }
    while (out.length > 1 && distance(out[0], out[out.length - 1]) <= 1e-9) out.pop();

    // Remove collinear vertices, but retain genuine right-angle key corners.
    let changed = true;
    while (changed && out.length > 3) {
      changed = false;
      for (let i = 0; i < out.length; i += 1) {
        const prev = out[(i - 1 + out.length) % out.length];
        const cur = out[i];
        const next = out[(i + 1) % out.length];
        const cross = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
        if (Math.abs(cross) < 1e-11 && Math.abs((cur.x - prev.x) * (next.x - cur.x) + (cur.y - prev.y) * (next.y - cur.y)) >= 0) {
          out.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return out;
  }

  function cross2(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }

  function pointInTriangle(p, a, b, c) {
    const c1 = cross2(a, b, p);
    const c2 = cross2(b, c, p);
    const c3 = cross2(c, a, p);
    const hasNeg = c1 < -EPS || c2 < -EPS || c3 < -EPS;
    const hasPos = c1 > EPS || c2 > EPS || c3 > EPS;
    return !(hasNeg && hasPos);
  }

  // Deterministic ear-clipping triangulation for a simple planar polygon.
  function triangulatePolygon(inputPoly) {
    let poly = inputPoly.map((p) => ({ x: p.x, y: p.y }));
    if (signedArea(poly) < 0) poly.reverse();
    const indices = poly.map((_, i) => i);
    const triangles = [];
    const guardLimit = Math.max(100, indices.length * 2);
    let guard = 0;

    while (indices.length > 3 && guard < guardLimit) {
      guard += 1;
      let clipped = false;
      for (let i = 0; i < indices.length; i += 1) {
        const ia = indices[(i - 1 + indices.length) % indices.length];
        const ib = indices[i];
        const ic = indices[(i + 1) % indices.length];
        const a = poly[ia];
        const b = poly[ib];
        const c = poly[ic];
        if (cross2(a, b, c) <= EPS) continue;

        let contains = false;
        for (const j of indices) {
          if (j === ia || j === ib || j === ic) continue;
          if (pointInTriangle(poly[j], a, b, c)) {
            contains = true;
            break;
          }
        }
        if (!contains) {
          triangles.push([ia, ib, ic]);
          indices.splice(i, 1);
          clipped = true;
          break;
        }
      }
      if (!clipped) {
        throw new Error('unable to triangulate polygon; check for self-intersection or duplicate vertices');
      }
    }
    if (indices.length !== 3) {
      throw new Error('unable to triangulate polygon within the iteration guard');
    }
    triangles.push([indices[0], indices[1], indices[2]]);
    return triangles;
  }

  function jointProfile(x, fromOuter, shift, params) {
    const halfT = params.thickness / 2;
    const halfKey = (fromOuter ? params.keyWidth - 2 * params.clearance : params.keyWidth) / 2;
    const key = params.keyDepth;
    const sequence = fromOuter ? [
      [halfT, 0], [halfKey, 0], [halfKey, key], [-halfKey, key], [-halfKey, 0], [-halfT, 0]
    ] : [
      [-halfT, 0], [-halfKey, 0], [-halfKey, key], [halfKey, key], [halfKey, 0], [halfT, 0]
    ];
    const center = math.centerlinePoint(x, params);
    const frame = math.tangentNormalFrame(x, params);
    return sequence.map(([s, keyOffset]) => ({
      x: center.x + s * frame.normal.x + (keyOffset + shift) * frame.tangent.x,
      y: center.y + s * frame.normal.y + (keyOffset + shift) * frame.tangent.y
    }));
  }

  // One voussoir cross-section in the x/y plane. Internal joints carry a
  // rectangular tongue-and-groove-style key: the right face protrudes toward
  // increasing x while the next block's left face is cut back by the same shape.
  function makeVoussoirPolygon(paramsInput, index) {
    const params = math.normalizeArchParams(paramsInput);
    if (!Number.isInteger(index) || index < 0 || index >= params.voussoirCount) {
      throw new RangeError('voussoir index out of range');
    }
    const x0 = -params.halfSpan + (params.span * index) / params.voussoirCount;
    const x1 = -params.halfSpan + (params.span * (index + 1)) / params.voussoirCount;
    const samples = Math.max(6, params.samplesPerBlock | 0);
    const halfT = params.thickness / 2;
    const halfClearance = params.clearance / 2;
    const rightJoint = jointProfile(x1, true, -halfClearance, params);
    const leftJoint = jointProfile(x0, false, halfClearance, params);
    const points = [];

    // End the curved intrados/extrados samples exactly at their shifted joint
    // endpoints. This avoids tiny clearance connectors that can cross steep
    // joints near the springing points.
    for (let k = 0; k <= samples; k += 1) {
      if (k === 0) points.push(leftJoint[leftJoint.length - 1]);
      else if (k === samples) points.push(rightJoint[0]);
      else {
        const x = x0 + ((x1 - x0) * k) / samples;
        points.push(math.boundaryPoint(x, halfT, params));
      }
    }
    points.push(...rightJoint.slice(1));
    for (let k = samples; k >= 0; k -= 1) {
      if (k === samples) points.push(rightJoint[rightJoint.length - 1]);
      else if (k === 0) points.push(leftJoint[0]);
      else {
        const x = x0 + ((x1 - x0) * k) / samples;
        points.push(math.boundaryPoint(x, -halfT, params));
      }
    }
    points.push(...leftJoint.slice(1));

    return cleanPolygon(points);
  }

  function extrudePolygon(inputPoly, depth) {
    if (!Number.isFinite(depth) || depth <= 0) throw new RangeError('depth must be positive');
    let polygon = cleanPolygon(inputPoly);
    if (polygon.length < 3) throw new Error('polygon must contain at least three vertices');
    if (signedArea(polygon) < 0) polygon = polygon.slice().reverse();
    if (polygonSelfIntersections(polygon).length > 0) {
      throw new Error('polygon self-intersection detected before extrusion');
    }
    const capTriangles = triangulatePolygon(polygon);
    const zFront = depth;
    const zBack = 0;
    const front = polygon.map((p) => ({ x: p.x, y: p.y, z: zFront }));
    const back = polygon.map((p) => ({ x: p.x, y: p.y, z: zBack }));
    const triangles = [];

    for (const tri of capTriangles) {
      triangles.push({ vertices: [front[tri[0]], front[tri[1]], front[tri[2]]] });
      triangles.push({ vertices: [back[tri[0]], back[tri[2]], back[tri[1]]] });
    }
    for (let i = 0; i < polygon.length; i += 1) {
      const j = (i + 1) % polygon.length;
      triangles.push({ vertices: [back[i], back[j], front[j]] });
      triangles.push({ vertices: [back[i], front[j], front[i]] });
    }
    return { triangles, polygon, depth };
  }

  function makeBox(xMin, xMax, yMin, yMax, zMin, zMax) {
    const v000 = { x: xMin, y: yMin, z: zMin };
    const v100 = { x: xMax, y: yMin, z: zMin };
    const v110 = { x: xMax, y: yMax, z: zMin };
    const v010 = { x: xMin, y: yMax, z: zMin };
    const v001 = { x: xMin, y: yMin, z: zMax };
    const v101 = { x: xMax, y: yMin, z: zMax };
    const v111 = { x: xMax, y: yMax, z: zMax };
    const v011 = { x: xMin, y: yMax, z: zMax };
    const triangles = [
      [v000, v010, v110], [v000, v110, v100],
      [v001, v101, v111], [v001, v111, v011],
      [v000, v100, v101], [v000, v101, v001],
      [v100, v110, v111], [v100, v111, v101],
      [v110, v010, v011], [v110, v011, v111],
      [v010, v000, v001], [v010, v001, v011]
    ].map((vertices) => ({ vertices }));
    return { triangles };
  }

  function mirrorPolygonX(polygon) {
    return polygon.map((p) => ({ x: -p.x, y: p.y })).reverse();
  }

  function makeAbutments(paramsInput) {
    const params = math.normalizeArchParams(paramsInput);
    if (params.includeAbutments === false) return [];
    const width = Number.isFinite(params.abutmentWidth) ? params.abutmentWidth : Math.max(params.thickness * 1.6, params.span * 0.09);
    const height = Number.isFinite(params.abutmentHeight) ? params.abutmentHeight : Math.max(params.thickness * 1.5, params.rise * 0.28);
    const halfClearance = params.clearance / 2;
    const matingProfile = jointProfile(params.halfSpan, false, halfClearance, params);
    const outerX = params.halfSpan + width;
    const bottomY = -height;
    const topMargin = params.thickness * 0.2;
    const rootMargin = params.thickness * 0.4;
    const rightPolygon = matingProfile.concat([
      { x: outerX, y: matingProfile[matingProfile.length - 1].y + topMargin },
      { x: outerX, y: bottomY },
      { x: matingProfile[0].x - rootMargin, y: bottomY }
    ]);
    const leftPolygon = mirrorPolygonX(rightPolygon);
    const right = extrudePolygon(rightPolygon, params.depth);
    const left = extrudePolygon(leftPolygon, params.depth);
    return [
      Object.assign(left, { role: 'left-abutment', width, height }),
      Object.assign(right, { role: 'right-abutment', width, height })
    ];
  }

  function generateArchMeshes(paramsInput) {
    const params = math.normalizeArchParams(paramsInput);
    const voussoirs = [];
    for (let i = 0; i < params.voussoirCount; i += 1) {
      const polygon = makeVoussoirPolygon(params, i);
      const mesh = extrudePolygon(polygon, params.depth);
      mesh.name = 'voussoir-' + String(i + 1).padStart(2, '0');
      mesh.index = i;
      voussoirs.push(mesh);
    }
    const abutments = makeAbutments(params);
    abutments.forEach((mesh, i) => {
      mesh.name = i === 0 ? 'left-abutment' : 'right-abutment';
    });
    return { params, voussoirs, abutments, all: voussoirs.concat(abutments) };
  }

  function orientation(a, b, c) {
    const value = cross2(a, b, c);
    if (Math.abs(value) < EPS) return 0;
    return value > 0 ? 1 : -1;
  }

  function segmentsProperlyIntersect(a, b, c, d) {
    const o1 = orientation(a, b, c);
    const o2 = orientation(a, b, d);
    const o3 = orientation(c, d, a);
    const o4 = orientation(c, d, b);
    return o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0 && o1 !== o2 && o3 !== o4;
  }

  function polygonSelfIntersections(poly) {
    const intersections = [];
    const n = poly.length;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        if (i === j || (i + 1) % n === j || (j + 1) % n === i) continue;
        const hit = segmentsProperlyIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n]);
        if (hit) intersections.push([i, j]);
      }
    }
    return intersections;
  }

  function pointSegmentDistanceSquared(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared <= EPS) {
      return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
    }
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
    const x = a.x + t * dx;
    const y = a.y + t * dy;
    return (p.x - x) ** 2 + (p.y - y) ** 2;
  }

  function pointOnSegment(p, a, b) {
    return Math.abs(cross2(a, b, p)) <= EPS
      && p.x >= Math.min(a.x, b.x) - EPS
      && p.x <= Math.max(a.x, b.x) + EPS
      && p.y >= Math.min(a.y, b.y) - EPS
      && p.y <= Math.max(a.y, b.y) + EPS;
  }

  function segmentsTouchOrIntersect(a, b, c, d) {
    const o1 = orientation(a, b, c);
    const o2 = orientation(a, b, d);
    const o3 = orientation(c, d, a);
    const o4 = orientation(c, d, b);
    if (o1 !== o2 && o3 !== o4) return true;
    return (o1 === 0 && pointOnSegment(c, a, b))
      || (o2 === 0 && pointOnSegment(d, a, b))
      || (o3 === 0 && pointOnSegment(a, c, d))
      || (o4 === 0 && pointOnSegment(b, c, d));
  }

  function segmentDistance(a, b, c, d) {
    if (segmentsTouchOrIntersect(a, b, c, d)) return 0;
    return Math.sqrt(Math.min(
      pointSegmentDistanceSquared(a, c, d),
      pointSegmentDistanceSquared(b, c, d),
      pointSegmentDistanceSquared(c, a, b),
      pointSegmentDistanceSquared(d, a, b)
    ));
  }

  function pointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0; i < polygon.length; i += 1) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      if (pointOnSegment(point, a, b)) return true;
      const crosses = (a.y > point.y) !== (b.y > point.y);
      if (crosses) {
        const xIntersection = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y);
        if (xIntersection > point.x) inside = !inside;
      }
    }
    return inside;
  }

  function polygonDistance(first, second) {
    if (first.some((p) => pointInPolygon(p, second)) || second.some((p) => pointInPolygon(p, first))) return 0;
    let minimumSquared = Infinity;
    for (let i = 0; i < first.length; i += 1) {
      const a = first[i];
      const b = first[(i + 1) % first.length];
      for (let j = 0; j < second.length; j += 1) {
        const c = second[j];
        const d = second[(j + 1) % second.length];
        const distance = segmentDistance(a, b, c, d);
        if (distance === 0) return 0;
        minimumSquared = Math.min(minimumSquared, distance * distance);
      }
    }
    return Math.sqrt(minimumSquared);
  }

  function assemblySeparationReport(paramsInput) {
    const params = math.normalizeArchParams(paramsInput);
    const generated = generateArchMeshes(params);
    const entries = generated.all.map((mesh) => ({ name: mesh.name, polygon: mesh.polygon }));
    const pairs = [];
    let minimumDistance = Infinity;
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const distance = polygonDistance(entries[i].polygon, entries[j].polygon);
        minimumDistance = Math.min(minimumDistance, distance);
        pairs.push({
          first: entries[i].name,
          second: entries[j].name,
          distance,
          pass: distance >= 0.25
        });
      }
    }
    return {
      minimumRequiredClearance: 0.25,
      minimumDistance,
      collisionVolumeMm3: minimumDistance > 0 ? 0 : null,
      pass: minimumDistance >= 0.25,
      pairs
    };
  }

  function vertexKey(v) {
    return [v.x, v.y, v.z].map((n) => n.toFixed(7)).join(',');
  }

  function edgeKey(a, b) {
    const ak = vertexKey(a);
    const bk = vertexKey(b);
    return ak < bk ? ak + '|' + bk : bk + '|' + ak;
  }

  function validateMesh(mesh) {
    const edgeCounts = new Map();
    let finite = true;
    let degenerateTriangles = 0;
    let signedVolume = 0;

    for (const triangle of mesh.triangles) {
      const vs = triangle.vertices;
      for (const v of vs) {
        finite = finite && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
      }
      const ab = {
        x: vs[1].x - vs[0].x,
        y: vs[1].y - vs[0].y,
        z: vs[1].z - vs[0].z
      };
      const ac = {
        x: vs[2].x - vs[0].x,
        y: vs[2].y - vs[0].y,
        z: vs[2].z - vs[0].z
      };
      const cross = {
        x: ab.y * ac.z - ab.z * ac.y,
        y: ab.z * ac.x - ab.x * ac.z,
        z: ab.x * ac.y - ab.y * ac.x
      };
      const doubleArea = Math.hypot(cross.x, cross.y, cross.z);
      if (!Number.isFinite(doubleArea) || doubleArea < 1e-9) degenerateTriangles += 1;
      signedVolume += (
        vs[0].x * (vs[1].y * vs[2].z - vs[1].z * vs[2].y)
        - vs[0].y * (vs[1].x * vs[2].z - vs[1].z * vs[2].x)
        + vs[0].z * (vs[1].x * vs[2].y - vs[1].y * vs[2].x)
      ) / 6;

      for (let e = 0; e < 3; e += 1) {
        const key = edgeKey(vs[e], vs[(e + 1) % 3]);
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
      }
    }

    const badEdges = [];
    for (const [key, count] of edgeCounts) {
      if (count !== 2) badEdges.push({ edge: key, count });
    }
    return {
      triangleCount: mesh.triangles.length,
      edgeCount: edgeCounts.size,
      manifold: badEdges.length === 0,
      nonManifoldEdges: badEdges,
      finite,
      degenerateTriangles,
      closedVolume: signedVolume,
      valid: finite && degenerateTriangles === 0 && badEdges.length === 0 && Math.abs(signedVolume) > EPS
    };
  }

  function reverseProfile(profile) {
    return profile.slice().reverse();
  }

  function clearanceReport(paramsInput) {
    const params = math.normalizeArchParams(paramsInput);
    const polygons = [];
    for (let i = 0; i < params.voussoirCount; i += 1) {
      polygons.push(makeVoussoirPolygon(params, i));
    }
    let minimum = Infinity;
    let maximum = 0;
    for (let i = 1; i < params.voussoirCount; i += 1) {
      const d = polygonDistance(polygons[i - 1], polygons[i]);
      minimum = Math.min(minimum, d);
      maximum = Math.max(maximum, d);
    }
    const blockChord = params.span / params.voussoirCount;
    const maxAllowed = Math.min(blockChord * 0.12, params.thickness * 0.18, Math.max(0.05, params.keyDepth * 0.8));
    const withinBounds = params.clearance >= 0 && params.clearance <= maxAllowed;
    return {
      nominalClearance: params.clearance,
      measuredMinimum: Number.isFinite(minimum) ? minimum : params.clearance,
      measuredMaximum: maximum,
      maxAllowed,
      withinBounds,
      pass: withinBounds && Math.abs(minimum - params.clearance) < Math.max(1e-7, params.clearance * 1e-6)
    };
  }

  function geometrySelfCheck(paramsInput) {
    const params = math.normalizeArchParams(paramsInput);
    const clearance = clearanceReport(params);
    let generated;
    try {
      generated = generateArchMeshes(params);
    } catch (error) {
      return {
        valid: false,
        meshReports: [],
        clearance,
        errors: [error.message],
        voussoirCount: params.voussoirCount,
        totalTriangles: 0
      };
    }
    const meshReports = generated.all.map((mesh) => Object.assign({
      name: mesh.name || 'mesh',
      polygonSelfIntersections: mesh.polygon ? polygonSelfIntersections(mesh.polygon).length : 0
    }, validateMesh(mesh)));
    const separation = assemblySeparationReport(params);
    const valid = meshReports.every((report) => report.valid && report.polygonSelfIntersections === 0) && clearance.pass && separation.pass;
    return {
      valid,
      meshReports,
      clearance,
      separation,
      errors: [],
      voussoirCount: generated.params.voussoirCount,
      totalTriangles: meshReports.reduce((sum, report) => sum + report.triangleCount, 0)
    };
  }

  return {
    signedArea,
    cleanPolygon,
    triangulatePolygon,
    jointProfile,
    makeVoussoirPolygon,
    extrudePolygon,
    makeBox,
    makeAbutments,
    generateArchMeshes,
    polygonSelfIntersections,
    validateMesh,
    polygonDistance,
    assemblySeparationReport,
    clearanceReport,
    geometrySelfCheck
  };
});
