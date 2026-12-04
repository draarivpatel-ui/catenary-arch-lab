# Parametric Catenary Arch & Voussoir Stability Lab

A zero-dependency, local-only mathematics laboratory for exploring an inverted catenary arch divided into keyed voussoir blocks. It combines:

- exact hyperbolic-cosine catenary calculations,
- a pure-JavaScript binary STL generator,
- manifold, degenerate-triangle, self-intersection, joint-clearance, and zero-overlap separation checks,
- a static offline browser companion using HTML5 Canvas and SVG export,
- a parametric OpenSCAD companion model, and
- deterministic tests using Node's built-in test runner.

No npm package, CDN, network service, build step, account, deployment, or submission endpoint is required.

## Repository layout

```text
src/catenary.js          exact catenary solver and centerline geometry
src/thrust.js            vertical-load funicular thrust-line approximation
src/geometry.js          keyed voussoir polygons, extrusion, abutments, checks
src/stl.js               binary STL encoder/parser/validator
src/generate-stl.js      command-line STL generator
openscad/catenary_arch.scad
web/index.html           offline browser companion
web/js/                  browser rendering, application, and SVG export modules
web/css/style.css
test/                    node:test suites
INSTRUCTABLES_GUIDE.md   draft contest documentation
```

## Requirements

- A current Node.js runtime for tests and STL generation. The project itself has no dependencies.
- OpenSCAD only if you want to inspect or render the `.scad` companion.
- A modern browser only if you want to use the offline companion.

## Run the test suite

From the repository root:

```sh
node --test
```

`npm test` runs the same command, but npm install is unnecessary because there are no dependencies.

## Generate binary STL files

```sh
node src/generate-stl.js \
  --span 120 \
  --rise 45 \
  --voussoirs 11 \
  --thickness 10 \
  --depth 18 \
  --clearance 0.35 \
  --out dist
```

The generator writes individual keyed voussoir STL files, left/right mating abutments, `assembly.stl`, and `manifest.json` containing geometry self-check results and artifact hashes. Verified default artifacts are tracked under `dist/`. Every printable piece is exported with zmin exactly 0. It exits nonzero if manifold validation, degenerate-triangle validation, polygon self-intersection checks, joint-clearance bounds, or the whole-assembly minimum-separation check fails.

Use `--help` for all options and `--no-abutments` to omit the bases.

## Open the offline browser companion

Open `web/index.html` directly in a browser. The classic scripts intentionally avoid a module server, bundler, CDN, and network access. The page lets you vary geometry and point loads, compare the exact catenary centerline with the computed thrust line, inspect edge and middle-third margins, and download:

- a binary STL assembly, and
- an SVG sheet with separated cutting templates plus an assembly map.

## Open the OpenSCAD model

Open `openscad/catenary_arch.scad` in OpenSCAD. Geometry, keyed joints, clearance, block count, depth, and abutments are exposed as parameters near the top of the file and through the OpenSCAD Customizer in supporting versions.

## Mathematical model

The base curve is the exact hyperbolic catenary

```text
y = a cosh(x/a)
```

For the upright arch, the curve is inverted and vertically shifted so the springing points lie at `y=0` and the crown lies at `y=rise`. The scale parameter `a` is solved deterministically from

```text
rise = a (cosh((span/2)/a) - 1)
```

using bisection on the monotone dimensionless variable `u=(span/2)/a`.

The stability companion uses the transparent educational approximation `y=M/H` for vertical gravity loads, where `M` is the simply supported beam bending moment and `H` is constant horizontal thrust fitted by least squares to the arch centerline. Margin results compare the perpendicular eccentricity with half the arch-ring thickness and with the stricter middle-third heuristic.

This is not a structural engineering certification. Real masonry behavior depends on material strength, construction quality, load combinations, support movement, impact factors, redundancy, and applicable professional standards.

## Honesty and scope

All output is generated mathematics/CAD geometry. The repository does not claim that a physical object has been printed, cut, assembled, tested, or certified. Any future physical fabrication should be documented separately and honestly.
