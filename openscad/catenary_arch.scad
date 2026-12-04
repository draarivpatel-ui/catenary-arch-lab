// Parametric Catenary Arch & Voussoir Stability Lab
// Zero-library OpenSCAD companion model. Units are arbitrary; mm recommended.
// This is an educational CAD model, not a structural engineering certification.

/* [Arch geometry] */
span = 120;             // clear span between springing centerlines
rise = 45;              // crown height above springing line
voussoir_count = 11;    // number of arch blocks
thickness = 10;         // radial arch-ring thickness
depth = 18;             // extrusion depth

/* [Keyed joints] */
clearance = 0.35;       // total nominal joint clearance
key_depth = 2.2;        // protrusion into the neighboring block footprint
key_width = 3.2;        // groove width through the joint; tongue is narrower by side clearance

/* [Abutments and rendering] */
include_abutments = true;
abutment_width = 16;
abutment_height = 15;
show_centerline = true;
samples_per_block = 16;
$fn = 32;

half_span = span / 2;
key_tongue_width = key_width - 2 * clearance;

function cosh(x) = (exp(x) + exp(-x)) / 2;
function sinh(x) = (exp(x) - exp(-x)) / 2;
function catenary_ratio(u, ratio) = (cosh(u) - 1) / u - ratio;

// Fixed-depth bisection for rise = a*(cosh((span/2)/a)-1), using u=(span/2)/a.
function catenary_bisect(lo, hi, ratio, n) =
  n <= 0 ? (lo + hi) / 2 :
    let(mid = (lo + hi) / 2)
    catenary_ratio(mid, ratio) > 0 ?
      catenary_bisect(lo, mid, ratio, n - 1) :
      catenary_bisect(mid, hi, ratio, n - 1);

ratio = rise / half_span;
u_root = catenary_bisect(1e-9, max(0.1, 4 * ratio + 0.1), ratio, 90);
catenary_a = half_span / u_root;

// Upright inverted-catenary centerline derived from y=a*cosh(x/a), shifted so
// springings are y=0 and the crown is y=rise.
function arch_y(x) = catenary_a * cosh(half_span / catenary_a) - catenary_a * cosh(x / catenary_a);
function arch_slope(x) = -sinh(x / catenary_a);
function tangent_at(x) = let(s = arch_slope(x), l = sqrt(1 + s * s)) [1 / l, s / l];
function normal_at(x) = let(t = tangent_at(x)) [-t[1], t[0]];
function center_at(x) = [x, arch_y(x)];
function joint_point(x, s, key_offset, shift) =
  center_at(x) + s * normal_at(x) + (key_offset + shift) * tangent_at(x);

function right_joint(x) = [
  joint_point(x,  thickness / 2, 0,         -clearance / 2),
  joint_point(x,  key_tongue_width / 2, 0,         -clearance / 2),
  joint_point(x,  key_tongue_width / 2, key_depth, -clearance / 2),
  joint_point(x, -key_tongue_width / 2, key_depth, -clearance / 2),
  joint_point(x, -key_tongue_width / 2, 0,         -clearance / 2),
  joint_point(x, -thickness / 2, 0,         -clearance / 2)
];

function left_joint(x) = [
  joint_point(x, -thickness / 2, 0,          clearance / 2),
  joint_point(x, -key_width / 2, 0,          clearance / 2),
  joint_point(x, -key_width / 2, key_depth,  clearance / 2),
  joint_point(x,  key_width / 2, key_depth,  clearance / 2),
  joint_point(x,  key_width / 2, 0,          clearance / 2),
  joint_point(x,  thickness / 2, 0,          clearance / 2)
];

function tail(arr) = [for (k = [1:len(arr) - 1]) arr[k]];

function outer_points(x0, x1, lj, rj) = [
  for (k = [0:samples_per_block])
    k == 0 ? lj[len(lj) - 1] :
    k == samples_per_block ? rj[0] :
      let(x = x0 + (x1 - x0) * k / samples_per_block)
      center_at(x) + (thickness / 2) * normal_at(x)
];

function inner_points(x0, x1, lj, rj) = [
  for (k = [samples_per_block:-1:0])
    k == samples_per_block ? rj[len(rj) - 1] :
    k == 0 ? lj[0] :
      let(x = x0 + (x1 - x0) * k / samples_per_block)
      center_at(x) - (thickness / 2) * normal_at(x)
];

module voussoir(index) {
  x0 = -half_span + span * index / voussoir_count;
  x1 = -half_span + span * (index + 1) / voussoir_count;
  lj = left_joint(x0);
  rj = right_joint(x1);
  pts = concat(
    outer_points(x0, x1, lj, rj),
    tail(rj),
    inner_points(x0, x1, lj, rj),
    tail(lj)
  );
  linear_extrude(height = depth, center = false)
    polygon(points = pts);
}

module keyed_voussoir_assembly() {
  for (i = [0:voussoir_count - 1])
    color(i % 2 == 0 ? [0.90, 0.67, 0.38] : [0.78, 0.48, 0.28])
      voussoir(i);
}

module right_abutment() {
  profile = left_joint(half_span);
  outer_x = half_span + abutment_width;
  top_margin = thickness * 0.2;
  root_margin = thickness * 0.4;
  linear_extrude(height = depth, center = false)
    polygon(points = concat(profile, [
      [outer_x, profile[len(profile) - 1][1] + top_margin],
      [outer_x, -abutment_height],
      [profile[0][0] - root_margin, -abutment_height]
    ]));
}

module base_abutments() {
  if (include_abutments)
    color([0.62, 0.59, 0.54]) {
      right_abutment();
      mirror([-1, 0, 0]) right_abutment();
    }
}

module centerline_overlay() {
  if (show_centerline)
    color([0.05, 0.20, 0.35])
      for (k = [0:120])
        let(x = -half_span + span * k / 120)
        translate([x, arch_y(x), depth + 0.25])
          sphere(r = 0.28);
}

module catenary_arch_lab() {
  keyed_voussoir_assembly();
  base_abutments();
  centerline_overlay();
}

// Guardrails are echoed rather than hard-stopped so the Customizer remains usable.
echo(catenary_parameter_a = catenary_a);
echo(root_residual = catenary_a * (cosh(half_span / catenary_a) - 1) - rise);
if (key_width >= thickness * 0.9)
  echo(WARNING = "key_width should be less than 90% of thickness");
if (clearance < 0)
  echo(WARNING = "clearance must not be negative");
if (key_tongue_width <= 0)
  echo(WARNING = "key_width must exceed twice clearance so the tongue retains positive width");

catenary_arch_lab();
