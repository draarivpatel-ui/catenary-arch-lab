#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { generateArchMeshes, geometrySelfCheck } = require('./geometry.js');
const { encodeBinarySTL } = require('./stl.js');

function usage() {
  return [
    'Usage: node src/generate-stl.js [options]',
    '',
    'Options (all dimensions are in the same unit, normally mm):',
    '  --span 120             clear span between springing centerlines',
    '  --rise 45              crown height above springing line',
    '  --voussoirs 11         number of arch blocks',
    '  --thickness 10         radial arch-ring thickness',
    '  --depth 18             extrusion depth',
    '  --clearance 0.35       total joint clearance',
    '  --key-depth 2.2        interlocking joint key depth',
    '  --key-width 3.2        key width measured through the joint',
    '  --out dist             output directory',
    '  --no-abutments         omit base abutment solids',
    '  --help                 show this help'
  ].join('\n');
}

function parseArgs(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--no-abutments') {
      values.includeAbutments = false;
      continue;
    }
    if (!arg.startsWith('--')) throw new Error('unexpected argument: ' + arg);
    const eq = arg.indexOf('=');
    const key = arg.slice(2, eq === -1 ? undefined : eq);
    const raw = eq === -1 ? argv[++i] : arg.slice(eq + 1);
    if (raw === undefined) throw new Error('missing value for ' + arg);
    values[key] = raw;
  }
  return values;
}

function numberOption(args, cliName, propertyName, fallback) {
  if (args[cliName] === undefined) return fallback;
  const value = Number(args[cliName]);
  if (!Number.isFinite(value)) throw new Error('--' + cliName + ' must be numeric');
  return value;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const params = {
    span: numberOption(args, 'span', 'span', 120),
    rise: numberOption(args, 'rise', 'rise', 45),
    voussoirCount: Math.round(numberOption(args, 'voussoirs', 'voussoirCount', 11)),
    thickness: numberOption(args, 'thickness', 'thickness', 10),
    depth: numberOption(args, 'depth', 'depth', 18),
    clearance: numberOption(args, 'clearance', 'clearance', 0.35),
    keyDepth: numberOption(args, 'key-depth', 'keyDepth', 2.2),
    keyWidth: numberOption(args, 'key-width', 'keyWidth', 3.2),
    includeAbutments: args.includeAbutments !== false
  };

  const outDir = path.resolve(args.out || 'dist');
  const generated = generateArchMeshes(params);
  const check = geometrySelfCheck(params);
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = {
    generator: 'catenary-arch-lab pure-Node binary STL generator',
    units: 'same unit as input parameters; millimeters recommended',
    params: generated.params,
    files: [],
    checks: {
      valid: check.valid,
      totalTriangles: check.totalTriangles,
      clearance: check.clearance,
      separation: check.separation,
      meshes: check.meshReports.map((report) => ({
        name: report.name,
        valid: report.valid,
        manifold: report.manifold,
        triangleCount: report.triangleCount,
        degenerateTriangles: report.degenerateTriangles,
        polygonSelfIntersections: report.polygonSelfIntersections,
        closedVolume: report.closedVolume
      }))
    }
  };

  function writeMesh(mesh, filename) {
    const stl = encodeBinarySTL(mesh.triangles, mesh.name || filename);
    fs.writeFileSync(path.join(outDir, filename), Buffer.from(stl));
    manifest.files.push({
      file: filename,
      triangles: mesh.triangles.length,
      role: mesh.name || filename,
      sha256: crypto.createHash('sha256').update(Buffer.from(stl)).digest('hex')
    });
  }

  generated.voussoirs.forEach((mesh) => writeMesh(mesh, mesh.name + '.stl'));
  generated.abutments.forEach((mesh) => writeMesh(mesh, mesh.name + '.stl'));

  const assemblyTriangles = generated.all.flatMap((mesh) => mesh.triangles);
  const assembly = encodeBinarySTL(assemblyTriangles, 'catenary-arch-assembly');
  fs.writeFileSync(path.join(outDir, 'assembly.stl'), Buffer.from(assembly));
  manifest.files.push({
    file: 'assembly.stl',
    triangles: assemblyTriangles.length,
    role: 'assembly',
    sha256: crypto.createHash('sha256').update(Buffer.from(assembly)).digest('hex')
  });

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  console.log('wrote ' + manifest.files.length + ' STL files to ' + outDir);
  console.log('geometry self-check: ' + (check.valid ? 'PASS' : 'FAIL'));
  console.log('clearance: measured minimum ' + check.clearance.measuredMinimum.toFixed(6) + ', maximum allowed ' + check.clearance.maxAllowed.toFixed(6));
  console.log('triangles: ' + check.totalTriangles);
  if (!check.valid) process.exitCode = 2;
}

try {
  main();
} catch (error) {
  console.error('generation failed: ' + error.message);
  console.error(usage());
  process.exitCode = 1;
}
