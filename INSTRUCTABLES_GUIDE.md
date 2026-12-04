# Draft Instructables Guide — Parametric Catenary Arch & Voussoir Stability Lab

**Contest framing:** Made with Math  
**Published-state framing for this repository:** CAD-render and browser-simulation project only  
**Deadline noted in the project brief:** January 25, 2027

> Important honesty note: this draft intentionally does **not** claim that a physical arch has been printed, cut, assembled, load-tested, or certified. All current evidence is mathematical output, CAD geometry, browser visualization, and generated STL/SVG files. If a physical build is completed later, replace the CAD-only language with dated, verifiable photographs and measurements. Do not use renders as if they were physical evidence.

## Title options

1. Parametric Catenary Arch & Voussoir Stability Lab
2. Make a Keyed Catenary Arch with Exact Hyperbolic Geometry
3. Explore Masonry Arch Stability with Math, SVG Templates, and STL Blocks

## Summary

This project turns the catenary equation `y = a cosh(x/a)` into an interactive arch laboratory. A small browser app calculates the arch curve, divides it into keyed voussoirs, estimates a thrust line under point loads, and exports binary STL and SVG templates. A pure-Node generator independently creates validated STL geometry, while an OpenSCAD file provides a parametric CAD companion.

The project is entirely local and zero-dependency: no cloud service, account, npm package, or external library is needed.

## What makes it “Made with Math”

The arch is not drawn as an arbitrary spline. Its centerline is derived directly from the hyperbolic cosine catenary:

```text
y = a cosh(x/a)
```

For an upright arch, the curve is inverted and shifted so the springings sit at zero and the crown reaches the chosen rise. The scale parameter is determined by solving:

```text
rise = a (cosh((span/2)/a) - 1)
```

The implementation uses a deterministic bisection solve in the dimensionless variable `u=(span/2)/a`. Every change to span or rise changes the exact mathematical curve, the wedge angles, the keyed joints, the exported mesh, the cutting template, and the stability estimate.

## Supplies and tools

### Required for the digital project

- A computer
- Node.js for command-line generation and tests
- A modern browser for the offline companion
- OpenSCAD for CAD inspection or rendering

### Optional for a future physical prototype

Only list these if actually used later. Possibilities include a laser cutter, CNC router, 3D printer, cardstock, plywood, foam board, or plastic sheet. Do not list a specific material or tool as “used” unless it was actually used.

## Step 1 — Start with the catenary

Show a labeled diagram or CAD screenshot of:

- span,
- rise,
- springing points,
- crown,
- centerline,
- intrados and extrados,
- radial thickness.

Explain that a hanging chain forms a catenary and that inverting the shape is a classical starting point for compression-form exploration. Keep the explanation approachable: the exact equation is doing the design work, not a hand-smoothed curve.

## Step 2 — Solve for the shape parameter

Describe the nonlinear equation and why direct guessing is awkward. Then show the substitution:

```text
u = (span/2)/a
rise/(span/2) = (cosh(u)-1)/u
```

The project solves this monotone equation by bisection, which is deterministic and easy to audit.

## Step 3 — Divide the arch into voussoirs

Explain that voussoirs are wedge-like arch blocks. The model samples the centerline into a configurable number of blocks. Joint planes follow the local tangent/normal frame rather than remaining vertical, so the blocks visually behave like arch stones rather than rectangular slices.

Each internal joint includes a rectangular key. One face protrudes and the mating face is cut back by the same profile. A configurable clearance separates the mating faces.

Include a CAD close-up render of one joint. Label it clearly as a render.

## Step 4 — Generate validated STL geometry

Run the local generator:

```sh
node src/generate-stl.js --span 120 --rise 45 --voussoirs 11 --out dist
```

The generator writes individual block meshes, optional abutments, an assembly mesh, and a manifest. It checks:

- closed-manifold edge sharing,
- degenerate triangles,
- polygon self-intersections,
- finite coordinates,
- binary STL size and normal validity, and
- measured versus configured joint clearance, and
- at least 0.25 mm of exact planar separation between every pair of exported voussoir/abutment solids, which proves zero collision volume for these constant-depth extrusions.

Do not claim physical printability solely from manifold validation. Say that these are geometric checks, not slicer, material, machine, or structural validation.

## Step 5 — Explore thrust lines in the browser

Open `web/index.html` locally. The canvas shows:

- keyed voussoir geometry,
- the exact catenary centerline,
- a red thrust line,
- point-load arrows,
- edge margin, and
- middle-third margin.

Explain the approximation honestly: vertical loads create a beam bending moment `M`, and the funicular thrust ordinate is modeled as `M/H`, with constant horizontal thrust `H` fitted to the arch shape. This is an educational equilibrium visualization, not a professional structural analysis.

A positive edge margin means the computed line remains inside the physical ring. A positive middle-third margin is stricter and corresponds to the traditional no-tension heuristic.

## Step 6 — Export SVG cutting/assembly templates

The browser downloads an SVG sheet with separated, labeled voussoir outlines and a small assembly map. Before any fabrication, verify scale against a known dimension in the file. The SVG is a template output, not evidence that parts were cut.

## Step 7 — Inspect the OpenSCAD companion

Open `openscad/catenary_arch.scad` in OpenSCAD. Parameters control:

- span and rise,
- voussoir count,
- radial thickness and depth,
- clearance,
- key width and depth, and
- abutment inclusion and size.

Use OpenSCAD renderings as project figures. Caption them as CAD renders.

## Step 8 — Test the mathematics

Run:

```sh
node --test
```

The tests are deterministic and cover:

- the exact hyperbolic catenary equation,
- solver residuals,
- springing/crown geometry,
- static vertical and moment equilibrium,
- bending-moment shape under point loads,
- clearance measurements and bounds,
- manifold mesh topology, and
- binary STL byte count, finite vertices, and unit normals.

## Safety and engineering disclaimer

Do not use this educational model for a load-bearing structure. A real arch requires qualified engineering review, appropriate materials, correct load combinations, construction tolerances, lateral stability checks, foundation design, and local code compliance. Small physical demonstrations should be restrained so blocks cannot fall on people or property.

## Suggested figures

All should be generated specifically for the final article and honestly labeled:

1. CAD render of the complete keyed arch.
2. CAD close-up of an interlocking joint.
3. Browser screenshot showing a stable thrust line.
4. Browser screenshot showing how moving a point load changes the margin.
5. SVG template sheet screenshot.
6. Annotated equation diagram.
7. Terminal output showing tests passing.

## Draft conclusion

The project shows how one exact mathematical curve can drive interactive geometry, CAD, fabrication templates, equilibrium visualization, and automated verification. Its current form is a reproducible digital laboratory. Any future physical prototype should be documented as a separate, truthful extension rather than implied by these CAD results.

## Pre-publication checklist

- [ ] Replace every placeholder figure with a newly generated render or screenshot.
- [ ] Caption renders as renders.
- [ ] Do not claim printing, cutting, assembly, physical testing, or structural performance unless independently performed and documented.
- [ ] Remove personal information, account names, machine paths, and identifying metadata from screenshots.
- [ ] Verify the current contest rules and deadline directly before submission.
- [ ] Do not submit until a human author reviews the final text and images.
