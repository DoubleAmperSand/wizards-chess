/*
 * The six statues. One board square is 1 unit; +y is up and every statue
 * faces +z, so its right hand is on the -x side.
 *
 * Each statue is a set of rigid stone parts that hinge at a pivot. That is
 * what lets them move like animated masonry rather than bending like rubber.
 */
import {
  abs, min, max, sin, cos, atan2, PI, hypot, floor, clamp, mix, smooth, pow, exp,
  sphere, ellipsoid, box, cyl, torus, limb, lathe, extrude,
  smin, smax, union, blend, carve, both, grow, displace, at, mirror, radial, noise
} from './sdf.mjs';

/* ---------------------------------------------------------------- shared */
const plinth = (r) => union(
  lathe([[r, 0], [r, 0.034], [r - 0.012, 0.044], [r - 0.03, 0.05], [r - 0.03, 0.058], [r - 0.014, 0.066], [r - 0.014, 0.088], [r - 0.026, 0.1], [r - 0.034, 0.112]], 0.8),
  radial(at(box(0.011, 0.007, 0.004, 0.002), 0, 0.077, r - 0.014, 0, 0, PI / 4), 28)
);
/** Hanging cloth: a cone whose surface is carved into deepening folds. */
const cloth = (profile, folds, amp, squash = 1, seed = 0) => {
  const y0 = profile[0][1], y1 = profile[profile.length - 1][1], f = lathe(profile, 0.8);
  return (x, y, z) => {
    const zz = z / squash, d = f(x, y, zz); if (d > 0.1) return d;
    const a = atan2(x, zz), t = clamp((y1 - y) / (y1 - y0), 0, 1);
    const w = folds * a + seed + 1.3 * sin(3 * a + seed * 2) + 0.9 * sin(y * 5 + a * 2 + seed);
    const s = sin(w), ridge = 1 - pow(abs(s), 0.75) * 2;           // crisp valleys, round crests
    return d + amp * pow(t, 0.8) * ridge * 0.6 + amp * 0.35 * t * sin(w * 2.1 + 1);
  };
};
/** A carved classical face, one unit from chin to crown, looking along +z. */
const face = ({ brow = 1, jaw = 1, cheek = 1, mouth = 1 } = {}) => {
  const skull = blend(0.2, ellipsoid(0.37, 0.43, 0.43), at(ellipsoid(0.3 * jaw, 0.36, 0.3), 0, -0.2, 0.09), at(sphere(0.1 * jaw), 0, -0.45, 0.25));
  const nose = blend(0.05, limb(0, 0.08, 0.38, 0, -0.13, 0.485, 0.034, 0.052), mirror(at(sphere(0.036), 0.042, -0.145, 0.42)));
  const ridge = mirror(limb(0.05, 0.1, 0.385, 0.24, 0.12, 0.29, 0.045 * brow, 0.034));
  const bone = mirror(at(ellipsoid(0.1, 0.07, 0.08), 0.2, -0.1, 0.275));
  const socket = mirror(at(ellipsoid(0.1, 0.06, 0.09), 0.14, 0.015, 0.42));
  const ball = mirror(at(sphere(0.075), 0.138, 0.01, 0.31));
  const lids = mirror(carve(at(sphere(0.088), 0.138, 0.01, 0.306), at(box(0.14, 0.026, 0.2), 0.138, 0.004, 0.4, 0, 0, -0.06)));
  const lips = blend(0.02, at(ellipsoid(0.098 * mouth, 0.022, 0.05), 0, -0.262, 0.385), at(ellipsoid(0.08 * mouth, 0.026, 0.05), 0, -0.306, 0.378));
  const ear = mirror(at(ellipsoid(0.03, 0.09, 0.06), 0.365, -0.02, -0.02, 0, 0.3, 0));
  return (x, y, z) => {
    let d = skull(x, y, z); if (d > 0.35) return d;
    d = smin(d, bone(x, y, z), 0.12 * cheek); d = smin(d, ridge(x, y, z), 0.09); d = smax(d, -socket(x, y, z), 0.09);
    d = smin(d, nose(x, y, z), 0.06); d = smin(d, ball(x, y, z), 0.012); d = smin(d, lids(x, y, z), 0.012);
    d = smin(d, lips(x, y, z), 0.035); return smin(d, ear(x, y, z), 0.03);
  };
};
const strands = (f, n, amp, wave = 9) => (x, y, z) => {
  const d = f(x, y, z); if (d > 0.06) return d;
  const a = atan2(x, z); return d + amp * sin(a * n + 1.6 * sin(y * wave) + y * 6) + amp * 0.5 * sin(a * n * 2.3 - y * wave * 1.7);
};
const gauntlet = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => at(union(
  box(0.034, 0.028, 0.04, 0.014),
  ...[-0.024, -0.008, 0.008, 0.024].map((o) => blend(0.01, limb(o, 0.006, 0.034, o, -0.014, 0.05, 0.0095), limb(o, -0.014, 0.05, o, -0.034, 0.036, 0.009))),
  limb(0.036, 0, 0.004, 0.03, -0.026, 0.034, 0.0105),
  at(lathe([[0.03, 0], [0.036, 0.03], [0.048, 0.075]], 0.8), 0, 0, -0.026, -PI / 2)
), x, y, z, rx, ry, rz, s);
const blade = (len, w, t) => {             // diamond section, hangs down from y = 0
  const L = hypot(w, t), nx = t / L, nz = w / L, c = (w * t) / L;
  return (x, y, z) => {
    const v = -y / len, k = (1 - 0.25 * clamp(v, 0, 1)) * (1 - pow(clamp((v - 0.86) / 0.14, 0, 1), 1.8));
    const d = max(abs(x) * nx + abs(z) * nz - c * k, y, -y - len);
    const fuller = max(abs(x) - w * 0.2, -y - len * 0.68) ;
    return smax(d - 0.0026, -max(fuller, t * 0.55 - abs(z)), 0.002);
  };
};
/** Overlapping plates: a steep-edged sawtooth without a hard discontinuity. */
const lap = (v) => { const s = ((v % 1) + 1) % 1; return s < 0.86 ? s / 0.86 : (1 - s) / 0.14; };
const rumple = (f, a, k = 1) => displace(f, (x, y, z) => a * (sin((x * 38 + y * 61 - z * 27) * k + 3 * sin(y * 23 * k)) * 0.6 + noise(x * 24 * k, y * 24 * k, z * 24 * k)));

/* ------------------------------------------------------------------ pawn */
function pawn() {
  const legs = mirror(blend(0.02,
    limb(0.062, 0.52, 0, 0.078, 0.335, 0.018, 0.055, 0.042), limb(0.078, 0.335, 0.018, 0.084, 0.15, -0.004, 0.04, 0.03),
    at(ellipsoid(0.037, 0.036, 0.03), 0.079, 0.338, 0.044), at(ellipsoid(0.042, 0.034, 0.08), 0.092, 0.132, 0.03)));
  const greave = mirror(at(both(lathe([[0.036, -0.075], [0.047, 0], [0.052, 0.08]], 0.8), at(box(0.1, 0.1, 0.1), 0, 0, 0.09)), 0.0825, 0.228, 0.006, 0, 0, 0, 1.05));
  const skirt = cloth([[0.158, 0.27], [0.148, 0.36], [0.112, 0.52]], 12, 0.016, 0.85, 1);
  const tassets = radial(at(box(0.036, 0.055, 0.01, 0.008), 0, 0.45, 0.128, -0.22), 9);
  const chest = blend(0.05, at(ellipsoid(0.128, 0.13, 0.1), 0, 0.64, 0), at(ellipsoid(0.1, 0.09, 0.08), 0, 0.53, 0));
  const keel = at(ellipsoid(0.018, 0.12, 0.03), 0, 0.62, 0.083);
  const belt = (x, y, z) => hypot(hypot(x, z / 0.84) - 0.105, (y - 0.505) * 0.7) - 0.0145;
  const lames = (sx) => union(at(ellipsoid(0.066, 0.05, 0.072), sx * 0.135, 0.725, 0, 0, 0, sx * -0.35), at(ellipsoid(0.06, 0.042, 0.066), sx * 0.15, 0.692, 0, 0, 0, sx * -0.35), at(ellipsoid(0.053, 0.036, 0.06), sx * 0.16, 0.66, 0, 0, 0, sx * -0.35));
  const armL = blend(0.02, limb(0.15, 0.7, 0, 0.185, 0.57, 0.04, 0.04, 0.036), limb(0.185, 0.57, 0.04, 0.115, 0.545, 0.13, 0.036, 0.03));
  // heater shield, curved around the forearm
  const outline = [[-0.13, 0.15], [0, 0.168], [0.13, 0.15], [0.132, 0.03], [0.105, -0.07], [0.055, -0.15], [0, -0.2], [-0.055, -0.15], [-0.105, -0.07], [-0.132, 0.03]];
  const plate = extrude(outline, 0.013, 0.006), inner = extrude(outline.map(([a, b]) => [a * 0.84, b * 0.84]), 0.02, 0.004);
  const device = union(box(0.016, 0.115, 0.012, 0.003), at(box(0.072, 0.016, 0.012, 0.003), 0, 0.036, 0), at(cyl(0.034, 0.013, 0.004), 0, 0.036, 0, PI / 2));
  const shield = at((x, y, z) => { const b = z + x * x * 1.6; return min(smax(plate(x, y, b), -inner(x, y, b - 0.024), 0.004), device(x, y, b - 0.004)); }, 0.115, 0.545, 0.168, -0.06, 0.32, 0);
  const up = 0.085, lift = (f) => at(f, 0, up, 0);
  const helm = union(
    carve(lathe([[0.074, -0.1], [0.082, -0.06], [0.086, 0.0], [0.083, 0.05], [0.066, 0.084], [0.03, 0.1], [0.002, 0.106]], 0.8),
      union(mirror(at(box(0.032, 0.0062, 0.05), 0.041, 0.014, 0.09, 0, 0, 0.06)), ...[0, 1, 2].flatMap((r) => [-2, -1, 1, 2].map((c) => at(sphere(0.0048), c * 0.013, -0.034 - r * 0.016, 0.08)))), 0.002),
    at(box(0.0085, 0.078, 0.01, 0.004), 0, -0.01, 0.083), at(box(0.062, 0.0075, 0.01, 0.003), 0, 0.034, 0.078),
    (x, y, z) => hypot(hypot(x, z) - 0.079, y + 0.094) - 0.0085,
    (x, y, z) => { const a = atan2(z, y - 0.02), r = hypot(y - 0.02, z); return max(hypot(max(r - 0.108 - 0.006 * sin(a * 26), 0), max(abs(x) - 0.009, 0)) - 0.004, 0.02 - y); }
  );
  const place = (f) => at(f, -0.176, 0.624, 0.168, 0.2, 0.25, 0.1);
  const edge = at(blade(0.42, 0.02, 0.0075), 0, 0.03, 0, PI), hilt = union(at(box(0.062, 0.0085, 0.0105, 0.004), 0, 0.022, 0), limb(0, 0.02, 0, 0, -0.06, 0, 0.0095, 0.0085), at(sphere(0.0175), 0, -0.072, 0));
  return {
    height: 1.07, plinth: 0.315, scale: 0.95,
    parts: {
      plinth: { f: plinth(0.315), pivot: [0, 0, 0], live: true },
      body: {
        f: union(legs, greave, lift(union(skirt, tassets, blend(0.012, chest, keel), belt, lames(1), armL, shield, limb(0, 0.72, 0, 0, 0.8, 0.004, 0.06, 0.05)))),
        pivot: [0, 0.58, 0], tris: 7600
      },
      head: { f: at(helm, 0, 0.875 + up, 0.012, 0, 0, 0, 0.93), pivot: [0, 0.79 + up, 0], tris: 2800 },
      armR: {
        f: lift(union(lames(-1), blend(0.018, limb(-0.15, 0.7, 0, -0.205, 0.575, 0.035, 0.04, 0.035), limb(-0.205, 0.575, 0.035, -0.178, 0.6, 0.13, 0.035, 0.03)), gauntlet(-0.176, 0.606, 0.152, 0, 0, PI / 2 - 0.1, 0.92), place(hilt))),
        pivot: [-0.14, 0.715 + up, 0], tris: 3400
      },
      sword: { f: lift(place(edge)), pivot: [-0.14, 0.715 + up, 0], parent: 'armR', live: true }
    },
    eyes: [[-0.034, 0.973, 0.087, 'head'], [0.034, 0.973, 0.087, 'head']], tip: [-0.225, 1.13, 0.25], hilt: [-0.176, 0.624 + 0.085, 0.168, 0.2, 0.25, 0.1]
  };
}

/* ------------------------------------------------------------------ rook */
function rook() {
  const wall = lathe([[0.275, 0.11], [0.262, 0.2], [0.232, 0.36], [0.218, 0.6], [0.222, 0.8], [0.262, 0.88], [0.272, 0.93], [0.272, 1.0], [0.268, 1.01]], 0.85);
  const course = 0.078;
  const masonry = (x, y, z) => {
    const row = floor((y - 0.11) / course), a = atan2(x, z) + (row % 2 ? 0.17 : 0) + row * 0.03, n = 13, u = a * n / (2 * PI);
    const fy = abs(((y - 0.11) / course) - row - 0.5) , fx = abs(u - floor(u) - 0.5);
    const r = hypot(x, z), ey = (0.5 - fy) * course, ex = (0.5 - fx) * (2 * PI * r / n);
    const lift = 0.006 * noise(row * 7.1 + 3, floor(u) * 3.7, 1.5);
    return 0.0115 * (1 - smooth(0, 0.011, min(ex, ey))) - lift - 0.0035 * noise(x * 30, y * 30, z * 30);
  };
  const arch = (w, h) => (x, y) => max(abs(x) - w, min(hypot(x, max(y - h, 0)) - w, 9), -y);
  const gate = arch(0.078, 0.12), rim = arch(0.1, 0.12);
  const doorway = (x, y, z) => max(gate(x, y - 0.13), 0.17 - z), surround = (x, y, z) => max(rim(x, y - 0.125), 0.1 - z, z - 0.283 + (y - 0.13) * 0.16);
  const bars = (x, y, z) => max(gate(x, y - 0.13), min(hypot(abs(abs(x) - 0.026) - 0.026, z - 0.2), hypot(abs(y - 0.13 - floor((y - 0.13) / 0.05 + 0.5) * 0.05), z - 0.2)) - 0.007);
  const slit = union(box(0.011, 0.06, 0.1), at(box(0.027, 0.01, 0.1), 0, 0.012, 0));
  const slits = radial(at(slit, 0, 0.66, 0.25), 4), floorCut = at(cyl(0.2, 0.09), 0, 1.09, 0);
  const merlons = radial(at(carve(box(0.066, 0.062, 0.031, 0.007), at(box(0.01, 0.034, 0.05), 0, -0.004, 0)), 0, 1.055, 0.24), 7);
  const corbels = radial(blend(0.012, at(box(0.018, 0.03, 0.026, 0.006), 0, 0.855, 0.238), at(box(0.018, 0.018, 0.036, 0.006), 0, 0.885, 0.246)), 14);
  const buttress = radial(at(box(0.04, 0.2, 0.05, 0.008), 0, 0.23, 0.225, -0.2), 4, PI / 4);
  const band = (y, r) => (x, yy, z) => hypot(hypot(x, z) - r, yy - y) - 0.0155;
  const tower = displace(union(wall, buttress), masonry);
  const f = (x, y, z) => {
    let d = tower(x, y, z); d = min(d, band(0.965, 0.266)(x, y, z), band(0.79, 0.219)(x, y, z), corbels(x, y, z), merlons(x, y, z));
    d = min(d, surround(x, y, z)); d = smax(d, -doorway(x, y, z), 0.005); d = smax(d, -slits(x, y, z), 0.004); d = smax(d, -floorCut(x, y, z), 0.005);
    return min(d, bars(x, y, z));
  };
  const chip = (g, a) => (x, y, z) => { const d = g(x, y, z); return d > 0.08 ? d : d + a * (0.7 * noise(x * 19, y * 19, z * 19) + 0.45 * noise(x * 43, y * 43, z * 43)); };
  const arm = (s) => chip(union(
    at(box(0.066, 0.066, 0.07, 0.03), s * 0.275, 0.735, 0.01, 0.2, 0.2, s * 0.5),
    at(box(0.047, 0.095, 0.05, 0.022), s * 0.335, 0.6, 0.012, 0, 0, s * 0.22),
    at(cyl(0.041, 0.054, 0.012), s * 0.36, 0.5, 0.02, 0, 0, PI / 2),
    at(box(0.056, 0.1, 0.06, 0.022), s * 0.358, 0.395, 0.045, -0.2, 0, s * -0.05), at(box(0.064, 0.018, 0.068, 0.008), s * 0.356, 0.325, 0.058, -0.2),
    at(box(0.062, 0.05, 0.066, 0.02), s * 0.352, 0.25, 0.075, -0.2),
    ...[-0.045, -0.015, 0.015, 0.045].map((o) => at(box(0.021, 0.038, 0.0145, 0.008), s * 0.31, 0.232, 0.075 + o, -0.2)), at(box(0.03, 0.017, 0.02, 0.008), s * 0.33, 0.262, 0.15, -0.2, s * 0.4)
  ), 0.0055);
  return {
    height: 1.12, plinth: 0.36, scale: 1,
    parts: {
      plinth: { f: plinth(0.36), pivot: [0, 0, 0], live: true },
      body: { f, pivot: [0, 0.11, 0], tris: 15000 },
      armL: { f: arm(1), pivot: [0.27, 0.735, 0.01], tris: 2600 }, armR: { f: arm(-1), pivot: [-0.27, 0.735, 0.01], tris: 2600 }
    },
    eyes: [[0, 0.68, 0.2, 'body', 1.6]], tip: [0, 0.3, 0.3]
  };
}

/* ---------------------------------------------------------------- knight */
function knight() {
  const barrel = blend(0.09, at(ellipsoid(0.122, 0.135, 0.2), 0, 0.6, -0.03), at(ellipsoid(0.122, 0.145, 0.125), 0, 0.615, 0.13), at(ellipsoid(0.128, 0.14, 0.13), 0, 0.615, -0.19));
  const hind = mirror(blend(0.035, limb(0.075, 0.58, -0.2, 0.09, 0.42, -0.17, 0.095, 0.062), limb(0.09, 0.42, -0.17, 0.09, 0.3, -0.262, 0.05, 0.033), limb(0.09, 0.3, -0.262, 0.09, 0.175, -0.232, 0.029, 0.025), at(lathe([[0.044, -0.035], [0.034, 0.012], [0.027, 0.035]], 0.8), 0.09, 0.147, -0.215)));
  const caparison = (x, y, z) => {       // cloth trapper hanging from the barrel
    const a = atan2(x, z), g = hypot(x / 0.155, (z + 0.03) / 0.315); let d = (g - 1) * 0.15;
    const t = clamp((0.62 - y) / 0.27, 0, 1), w = sin(a * 19 + 2 * sin(a * 5)) ; d += 0.008 * t * w - 0.016 * t;
    const hem = 0.375 + 0.02 * sin(a * 13), front = smooth(0.2, 0.33, z) * 0.1;
    return max(abs(d) - 0.0085, hem + front - y, y - 0.64);
  };
  const saddle = union(both(at(ellipsoid(0.132, 0.05, 0.115), 0, 0.725, -0.04), at(box(1, 1, 1), 0, 1.69, 0)), at(both(torus(0.085, 0.02), at(box(0.2, 0.2, 0.2), 0, 0, -0.17)), 0, 0.768, -0.13, -PI / 2 + 0.25), at(ellipsoid(0.05, 0.05, 0.022), 0, 0.775, 0.066, 0.2));
  const crupper = (x, y, z) => { const d = barrel(x, y, z); const s = 0.5 + 0.5 * sin((z + 0.34) * 62); return max(d - 0.013 - 0.006 * s, z + 0.12, 0.6 - y); };
  const peytral = (x, y, z) => { const d = barrel(x, y, z); const s = lap((y - 0.45) * 17); return max(d - 0.012 - 0.008 * s, 0.13 - z, 0.5 - y); };
  const tail = strands(blend(0.05, limb(0, 0.67, -0.3, 0, 0.58, -0.385, 0.035, 0.05), limb(0, 0.58, -0.385, 0, 0.36, -0.38, 0.05, 0.028), limb(0, 0.36, -0.38, 0, 0.24, -0.41, 0.028, 0.008)), 9, 0.006, 22);
  const throat = blend(0.07, limb(0, 0.66, 0.15, 0, 0.84, 0.235, 0.115, 0.085), limb(0, 0.84, 0.235, 0, 1.0, 0.255, 0.082, 0.06));
  const lamed = (x, y, z) => { const d = throat(x, y, z), t = (y * 0.9 - z * 0.45); const s = lap(t * 21); return max(d - 0.009 - 0.009 * s, 0.24 - (z + (y - 0.75) * -0.55 + 0.22) - 0.16, 0.7 - y - z * 0.3, y - 1.02); };
  const skull = blend(0.05, at(ellipsoid(0.056, 0.066, 0.08), 0, 1.03, 0.29), limb(0, 1.02, 0.3, 0, 0.9, 0.43, 0.052, 0.034), at(ellipsoid(0.036, 0.032, 0.042), 0, 0.885, 0.446, 0.6), mirror(at(ellipsoid(0.026, 0.05, 0.05), 0.03, 0.985, 0.285)));
  const chanfron = (x, y, z) => { const d = skull(x, y, z), along = (z - 0.3) * 0.7 - (y - 1.02) * 0.72; return max(d - 0.0105, abs(x) - 0.04 + clamp(along, 0, 1) * 0.09, 0.012 - ((z - 0.33) * 0.75 + (y - 1.0) * 0.72), along - 0.135, -0.055 - along); };
  const ears = mirror(at(carve(ellipsoid(0.017, 0.05, 0.015), at(ellipsoid(0.01, 0.036, 0.012), 0, -0.004, 0.012)), 0.034, 1.115, 0.27, -0.2, 0.2, -0.22));
  const holes = union(mirror(at(ellipsoid(0.008, 0.011, 0.012), 0.021, 0.885, 0.478, 0, 0.5)), at(box(0.03, 0.0032, 0.03), 0, 0.86, 0.462, 0.75));
  const eyes = mirror(blend(0.006, at(sphere(0.0145), 0.048, 1.012, 0.334), carve(at(sphere(0.019), 0.046, 1.012, 0.334), at(box(0.04, 0.0065, 0.03), 0.07, 1.012, 0.34, 0.5))));
  const mane = (x, y, z) => {
    const t = clamp((y - 0.72) / 0.4, 0, 1), cz = mix(0.1, 0.2, smooth(0, 1, t)), wave = 0.013 * sin(y * 58 + z * 40);
    const d = hypot(max(abs(x) - 0.013, 0), max(cz - 0.05 + wave - z, 0), max(z - cz - 0.1, 0), max(y - 1.13, 0), max(0.72 - y, 0)) - 0.012;
    return d + 0.0048 * sin((y - z * 0.8) * 120 + x * 40);
  };
  const bridle = (x, y, z) => { const d = skull(x, y, z), a = (z - 0.3) * 0.7 - (y - 1.02) * 0.72; return min(max(d - 0.008, abs(a - 0.115) - 0.0075), max(d - 0.008, abs(a - 0.005) - 0.007)); };
  const plume = displace(blend(0.03, limb(0, 1.09, 0.262, 0, 1.2, 0.2, 0.022, 0.033), limb(0, 1.2, 0.2, 0, 1.18, 0.1, 0.033, 0.008)), (x, y, z) => 0.0055 * sin(y * 90 + z * 120 + abs(x) * 90));
  const fore = (s, lift) => {
    const kx = s * 0.074;
    return lift
      ? blend(0.03, limb(kx, 0.54, 0.15, kx, 0.41, 0.262, 0.066, 0.042), limb(kx, 0.41, 0.262, kx, 0.285, 0.205, 0.036, 0.026), at(ellipsoid(0.034, 0.034, 0.034), kx, 0.41, 0.27), at(lathe([[0.04, -0.032], [0.031, 0.012], [0.025, 0.032]], 0.8), kx, 0.255, 0.178, 0.75))
      : blend(0.03, limb(kx, 0.54, 0.15, kx, 0.34, 0.17, 0.068, 0.042), limb(kx, 0.34, 0.17, kx, 0.18, 0.165, 0.034, 0.026), at(ellipsoid(0.034, 0.034, 0.034), kx, 0.34, 0.18), at(lathe([[0.043, -0.034], [0.033, 0.012], [0.026, 0.034]], 0.8), kx, 0.146, 0.178));
  };
  return {
    height: 1.24, plinth: 0.375, scale: 1,
    parts: {
      plinth: { f: plinth(0.375), pivot: [0, 0, 0], live: true },
      body: { f: union(barrel, hind, caparison, saddle, crupper, peytral, tail), pivot: [0, 0.13, -0.22], tris: 12000 },
      head: { f: union(carve(blend(0.03, throat, skull), holes), lamed, chanfron, ears, eyes, mane, bridle, plume), pivot: [0, 0.7, 0.14], tris: 10000 },
      legL: { f: fore(1, false), pivot: [0.074, 0.54, 0.15], tris: 1500 }, legR: { f: fore(-1, true), pivot: [-0.074, 0.54, 0.15], tris: 1500 }
    },
    eyes: [[-0.062, 1.012, 0.337, 'head'], [0.062, 1.012, 0.337, 'head']], tip: [0, 0.2, 0.25]
  };
}

/* ---------------------------------------------------------------- bishop */
function bishop() {
  const cassock = cloth([[0.232, 0.1], [0.212, 0.2], [0.17, 0.5], [0.142, 0.78], [0.128, 0.9], [0.075, 0.965]], 15, 0.026, 0.9, 0.6);
  const copeShape = cloth([[0.262, 0.2], [0.24, 0.4], [0.21, 0.66], [0.178, 0.86], [0.12, 0.97], [0.07, 1.0]], 11, 0.03, 0.9, 2.2);
  const opening = (x, y, z) => max(abs(x) - 0.052 - (0.98 - y) * 0.13, -z);
  const cope = carve(copeShape, opening, 0.012);
  const orphrey = (x, y, z) => max(copeShape(x, y, z) - 0.012, abs(abs(x) - 0.066 - (0.98 - y) * 0.13) - 0.0145, -z);
  const hem = (x, y, z) => max(copeShape(x, y, z) - 0.009, abs(y - 0.232) - 0.013, -opening(x, y, z) + 0.01);
  const stole = (x, y, z) => { const d = cassock(x, y, z), b = abs(x) - 0.04; return max(d - 0.011 + 0.004 * smooth(0, 0.004, 0.012 - abs(b)), abs(b) - 0.019, -z, 0.25 - y, y - 0.8); };
  const morse = at(union(cyl(0.032, 0.011, 0.004), at(sphere(0.013), 0, 0.012, 0)), 0, 0.935, 0.108, PI / 2 - 0.35);
  const armL = rumple(blend(0.03, limb(0.14, 0.88, 0, 0.2, 0.73, 0.06, 0.066, 0.06), limb(0.2, 0.73, 0.06, 0.1, 0.715, 0.18, 0.056, 0.042)), 0.0045);
  const book = at(union(box(0.056, 0.074, 0.019, 0.004), at(box(0.062, 0.08, 0.0055, 0.002), 0, 0, 0.019), at(box(0.062, 0.08, 0.0055, 0.002), 0, 0, -0.019), at(box(0.009, 0.05, 0.026, 0.002), 0, 0, 0), at(box(0.03, 0.009, 0.026, 0.002), 0, 0.014, 0)), 0.062, 0.745, 0.215, -0.2, -0.25, -0.2);
  const headUnit = face({ brow: 1.25, jaw: 0.95 });
  const beard = strands(blend(0.09, at(ellipsoid(0.27, 0.25, 0.16), 0, -0.42, 0.2), at(ellipsoid(0.19, 0.36, 0.13), 0, -0.72, 0.2), at(ellipsoid(0.075, 0.25, 0.07), 0, -1.02, 0.2)), 17, 0.017, 7);
  const moustache = mirror(at(ellipsoid(0.13, 0.045, 0.06), 0.09, -0.225, 0.39, 0, 0.25, -0.4));
  const mitreFront = [[-0.092, 0], [0.092, 0], [0.112, 0.09], [0.1, 0.16], [0.052, 0.235], [0, 0.282], [-0.052, 0.235], [-0.1, 0.16], [-0.112, 0.09]];
  const horn = extrude(mitreFront, 0.0145, 0.006);
  const mitre = (x, y, z) => {
    const a = abs(z), lean = 0.074 + 0.012 * sin(clamp(y / 0.28, 0, 1) * PI) - y * 0.12 - x * x * 3.8;
    let d = horn(x, y, a - lean);
    d = min(d, max(hypot(x / 1.0, z / 0.9) - 0.093 - 0.02 * sin(clamp(y / 0.18, 0, 1) * 1.6), -y, y - 0.14));
    const trim = max(horn(x, y, a - lean - 0.006), min(abs(y - 0.021) - 0.02, abs(x) - 0.0125));
    const cross = max(abs(z) - 1, horn(x, y, a - lean - 0.009), min(max(abs(x) - 0.007, abs(y - 0.13) - 0.05), max(abs(y - 0.145) - 0.007, abs(x) - 0.034)));
    return min(d, trim, cross);
  };
  const lappets = mirror(at(box(0.017, 0.11, 0.0065, 0.003), 0.036, 1.0, -0.12, 0.14));
  const hs = 0.152, hy = 1.08;
  const crook = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < 34; i++) { const t = i / 33, a = -PI / 2 + t * PI * 3.1, r = mix(0.075, 0.014, pow(t, 0.9)); d = min(d, hypot(x - r * cos(a + PI / 2) * -1, y - r * sin(a + PI / 2) - 0.012 * 0, z) - mix(0.0145, 0.0095, t)); }
    return d;
  };
  const sx = -0.232, sz = 0.172;
  const staff = union(limb(sx, 0.115, sz, sx, 1.29, sz, 0.0125, 0.0115), at(lathe([[0.016, 0], [0.026, 0.02], [0.017, 0.04], [0.027, 0.06], [0.014, 0.085]], 0.8), sx, 1.235, sz),
    at(crook, sx + 0.075, 1.375, sz), limb(sx, 1.29, sz, sx, 1.375, sz, 0.0125, 0.0145), at(sphere(0.02), sx + 0.074, 1.375, sz), ...[0.4, 0.75].map((h) => at(torus(0.012, 0.0065), sx, h, sz)));
  return {
    height: 1.47, plinth: 0.33, scale: 1,
    parts: {
      plinth: { f: plinth(0.33), pivot: [0, 0, 0], live: true },
      body: { f: union(cassock, cope, orphrey, hem, stole, morse, armL, book, gauntlet(0.112, 0.7, 0.2, 0, -1.3, 0, 0.72), limb(0, 0.95, 0, 0, 1.05, 0.008, 0.07, 0.046)), pivot: [0, 0.5, 0], tris: 13500 },
      head: { f: union(at(union(headUnit, blend(0.03, beard, moustache)), 0, hy, 0.014, 0, 0, 0, hs), at(mitre, 0, 1.112, 0.004, -0.05), lappets), pivot: [0, 1.0, 0], tris: 8500 },
      armR: {
        f: union(rumple(blend(0.03, limb(-0.135, 0.885, 0, -0.225, 0.77, 0.04, 0.066, 0.06), limb(-0.225, 0.77, 0.04, -0.235, 0.84, 0.118, 0.052, 0.036)), 0.0045),
          (x, y, z) => { const px = x + 0.232, pz = z - 0.085, py = y - 0.79, t = clamp(-py / 0.2, 0, 1); return max(abs(hypot(px * 1.25, pz * 0.9) - 0.05 - 0.022 * t + 0.006 * t * sin(atan2(px, pz) * 8 + t * 2)) - 0.0075, py - 0.045, -py - 0.2 + pz * 0.4) * 0.75; }, gauntlet(sx, 0.872, 0.152, 0.1, 0, PI / 2, 0.78)),
        pivot: [-0.135, 0.885, 0], tris: 3000
      },
      staff: { f: staff, pivot: [-0.135, 0.885, 0], tris: 3000, parent: 'armR', mat: 'gold' }
    },
    eyes: [[-0.021, 1.0815, 0.0735, 'head'], [0.021, 1.0815, 0.0735, 'head']], tip: [sx, 1.4, sz]
  };
}

/* ----------------------------------------------------------------- queen */
function queen() {
  const gown = cloth([[0.292, 0.1], [0.262, 0.17], [0.208, 0.36], [0.156, 0.56], [0.104, 0.74]], 17, 0.032, 0.95, 0.3);
  const over = cloth([[0.312, 0.125], [0.275, 0.24], [0.212, 0.44], [0.158, 0.62], [0.108, 0.755]], 9, 0.03, 0.97, 1.7);
  const split = (x, y, z) => max(abs(x) - 0.018 - (0.755 - y) * 0.25, -z);
  const robe = carve(over, split, 0.012), braid = (x, y, z) => max(over(x, y, z) - 0.011, abs(abs(x) - 0.028 - (0.755 - y) * 0.25) - 0.0125, -z);
  const bodice = blend(0.06, at(ellipsoid(0.093, 0.1, 0.08), 0, 0.79, 0), at(ellipsoid(0.112, 0.1, 0.08), 0, 0.915, 0), mirror(at(ellipsoid(0.044, 0.046, 0.034), 0.042, 0.91, 0.05)), limb(-0.1, 0.985, 0, 0.1, 0.985, 0, 0.044));
  const stomacher = (x, y, z) => { const d = bodice(x, y, z), w = 0.018 + (y - 0.72) * 0.26; return min(max(d - 0.006, abs(abs(x) - w) - 0.005, -z, y - 0.94), max(d - 0.0045, abs(x) - w, -z, y - 0.94, abs(((y * 26) % 1) - 0.5) * 0.04 - 0.008)); };
  const girdle = union((x, y, z) => hypot(hypot(x, z / 0.92) - 0.1, (y - 0.748 + 0.045 * smooth(0, 0.1, z)) * 0.75) - 0.0125, at(sphere(0.019), 0, 0.7, 0.108), limb(0, 0.7, 0.112, 0, 0.42, 0.2, 0.0065), at(sphere(0.0135), 0, 0.415, 0.203));
  // tall fanned collar framing the head
  const collar = (x, y, z) => {
    const yy = y - 1.0, a = atan2(x, -(z + 0.0)), r = hypot(x, z), flare = 0.092 + yy * 0.44, h = 0.215 * pow(max(cos(a * 0.52), 0), 0.55) + 0.011 * cos(a * 15);
    return max((abs(r - flare - 0.0045 * cos(a * 30)) - 0.0065) * 0.8, -0.03 - yy, yy - h, z - 0.075);
  };
  const neck = limb(0, 0.98, 0, 0, 1.075, 0.008, 0.042, 0.035), necklace = (x, y, z) => hypot(hypot(x, (z - 0.004) / 0.95) - 0.058, y - 1.002 + z * 0.42) - 0.0082;
  const hs = 0.15, hy = 1.135, headUnit = face({ brow: 0.55, jaw: 0.82, cheek: 1.2, mouth: 0.86 });
  const hairCap = strands(carve(ellipsoid(0.43, 0.47, 0.49), at(ellipsoid(0.31, 0.52, 0.5), 0, -0.2, 0.42)), 21, 0.012, 5);
  const bun = strands(at(ellipsoid(0.24, 0.24, 0.2), 0, 0.1, -0.5), 13, 0.014, 10), locks = mirror(strands(blend(0.08, limb(0.33, -0.05, 0.05, 0.4, -0.45, 0.02, 0.09, 0.075), limb(0.4, -0.45, 0.02, 0.33, -0.85, 0.12, 0.075, 0.03)), 8, 0.02, 12));
  const crown = at((() => {
    const band = (x, y, z) => { const r = hypot(x, z) - 0.07 - y * 0.16; return max(abs(r) - 0.0065, abs(y) - 0.017); };
    const points = radial((x, y, z) => { const w = 0.0155 * (1 - clamp(y / 0.085, 0, 1)); return max(abs(x) - w - 0.0026, abs(z - 0.07 - y * 0.24) - 0.005, -y, y - 0.088); }, 9);
    const beads = radial(at(sphere(0.0115), 0, 0.094, 0.0925), 9), gems = radial(at(ellipsoid(0.0085, 0.0085, 0.006), 0, 0, 0.0765), 9, PI / 9);
    return union(band, points, beads, gems, (x, y, z) => hypot(hypot(x, z) - 0.0725, y + 0.017) - 0.0055);
  })(), 0, 1.215, -0.004, -0.1);
  const sleeve = (s) => union(
    rumple(blend(0.024, limb(s * 0.112, 0.975, 0, s * 0.178, 0.84, 0.03, 0.036, 0.03), limb(s * 0.178, 0.84, 0.03, s * 0.112, 0.845, 0.165, 0.029, 0.019)), 0.003, 1.4),
    (x, y, z) => { // bell cuff falling from the forearm
      const px = x - s * 0.155, py = y - 0.8, pz = z - 0.105, t = clamp(-py / 0.17, 0, 1);
      return max(abs(hypot(px * 1.35, pz * 0.86) - 0.036 - 0.02 * t + 0.005 * sin(atan2(px, pz) * 7 + t * 3)) - 0.006, py - 0.04, -py - 0.17 + pz * 0.5) * 0.75;
    },
    at(union(ellipsoid(0.026, 0.0145, 0.034), ...[-0.017, -0.006, 0.006, 0.017].map((o) => limb(o, 0, 0.024, o * 1.25, 0.012, 0.062 - abs(o) * 0.5, 0.0072, 0.0052)), limb(s * -0.022, 0.004, 0, s * -0.036, 0.02, 0.026, 0.0075, 0.0055)), s * 0.082, 0.85, 0.19, -0.35, s * -0.75, s * 0.5),
    rumple(at(ellipsoid(0.052, 0.048, 0.054), s * 0.122, 0.972, 0), 0.006, 1.3)
  );
  return {
    height: 1.31, plinth: 0.36, scale: 1.1,
    parts: {
      plinth: { f: plinth(0.36), pivot: [0, 0, 0], live: true },
      body: { f: union(gown, robe, braid, bodice, stomacher, girdle, collar, neck, necklace), pivot: [0, 0.72, 0], tris: 15000 },
      head: { f: union(at(union(headUnit, hairCap, bun, locks), 0, hy, 0.012, 0, 0, 0, hs)), pivot: [0, 1.05, 0], tris: 8000 },
      crown: { f: crown, pivot: [0, 1.05, 0], tris: 3200, parent: 'head', mat: 'gold' },
      armL: { f: sleeve(1), pivot: [0.112, 0.975, 0], tris: 2600 }, armR: { f: sleeve(-1), pivot: [-0.112, 0.975, 0], tris: 2600 }
    },
    eyes: [[-0.0207, 1.1365, 0.0705, 'head'], [0.0207, 1.1365, 0.0705, 'head']], orb: [0, 0.905, 0.225], tip: [0, 0.905, 0.225]
  };
}

/* ------------------------------------------------------------------ king */
function king() {
  const robe = cloth([[0.25, 0.1], [0.226, 0.22], [0.186, 0.5], [0.15, 0.78]], 14, 0.03, 0.88, 0.9);
  const cape = cloth([[0.318, 0.108], [0.282, 0.28], [0.243, 0.62], [0.212, 0.92], [0.14, 1.09]], 11, 0.038, 0.95, 2.4);
  const mantle = (x, y, z) => smax(cape(x, y, z), z - 0.02 + (1.05 - y) * 0.06 - abs(x) * 0.22, 0.02);
  const trim = (x, y, z) => max(abs(cape(x, y, z)) - 0.014, abs(z - 0.012 + (1.05 - y) * 0.06 - abs(x) * 0.22) - 0.0175);
  const tabard = (x, y, z) => max(robe(x, y, z) - 0.013, abs(x) - 0.066 - (0.78 - y) * 0.03, -z, 0.2 - y, y - 0.79);
  const chest = blend(0.06, at(ellipsoid(0.152, 0.155, 0.112), 0, 0.965, 0.004), at(ellipsoid(0.122, 0.1, 0.098), 0, 0.83, 0));
  const plates = (x, y, z) => { const d = chest(x, y, z), s = lap((y - 0.76) * 21); return max(d - 0.006 - 0.008 * s, y - 0.9); };
  const keel = at(ellipsoid(0.02, 0.12, 0.03), 0, 0.975, 0.1);
  const belt = union((x, y, z) => hypot(hypot(x, z / 0.86) - 0.132, (y - 0.775) * 0.62) - 0.0165, at(box(0.03, 0.026, 0.011, 0.005), 0, 0.775, 0.124));
  const fur = displace((x, y, z) => hypot(hypot(x / 1.35, z) - 0.092, y - 1.085 + abs(z) * 0.0 + z * 0.32) - 0.041, (x, y, z) => 0.0085 * noise(x * 55, y * 40, z * 55) + 0.006 * sin(atan2(x, z) * 26 + y * 60));
  const chain = (x, y, z) => { const d = chest(x, y, z), arc = y - 0.885 - x * x * 7.5; return max(d - 0.017, abs(arc) - 0.0125, -z, abs(x) - 0.14) + 0.0035 * sin(x * 160); };
  const pauldron = (s) => union(...[0, 1, 2, 3].map((i) => at(ellipsoid(0.083 - i * 0.006, 0.052, 0.09 - i * 0.006), s * (0.168 + i * 0.014), 1.07 - i * 0.034, 0, 0, 0, s * -0.42)), at(torus(0.03, 0.007), s * 0.19, 1.104, 0, 0, 0, s * -0.42));
  const hs = 0.172, hy = 1.235, headUnit = face({ brow: 1.35, jaw: 1.02 });
  const hair = strands(blend(0.08, carve(at(ellipsoid(0.44, 0.45, 0.46), 0, 0.02, -0.05), at(ellipsoid(0.32, 0.6, 0.46), 0, -0.1, 0.42)), mirror(limb(0.34, -0.1, -0.08, 0.4, -0.68, -0.02, 0.13, 0.09)), at(ellipsoid(0.36, 0.5, 0.2), 0, -0.3, -0.28)), 19, 0.02, 7);
  const beard = strands(blend(0.09, at(ellipsoid(0.31, 0.24, 0.18), 0, -0.4, 0.18), at(ellipsoid(0.235, 0.3, 0.145), 0, -0.62, 0.21), at(ellipsoid(0.1, 0.2, 0.08), 0, -0.86, 0.22)), 16, 0.02, 8);
  const moustache = mirror(at(ellipsoid(0.16, 0.05, 0.065), 0.11, -0.225, 0.39, 0, 0.3, -0.35));
  const crown = at((() => {
    const wall = (x, y, z) => { const r = hypot(x, z) - 0.0855 - y * 0.18; return max(abs(r) - 0.0085, abs(y) - 0.0235); };
    const rims = (x, y, z) => min(hypot(hypot(x, z) - 0.082, y + 0.0235), hypot(hypot(x, z) - 0.0905, y - 0.0235)) - 0.0075;
    const fleur = radial((x, y, z) => { const zz = z - 0.0905 - (y - 0.02) * 0.26; return max(min(hypot(x, y - 0.074) - 0.0155, hypot(abs(x) - 0.0165, y - 0.055) - 0.0115, max(abs(x) - 0.009, abs(y - 0.045) - 0.028)), abs(zz) - 0.0062); }, 6);
    const spikes = radial((x, y, z) => max(abs(x) - 0.0085 * (1 - clamp((y - 0.02) / 0.036, 0, 1)) - 0.0024, abs(z - 0.0925 - (y - 0.02) * 0.2) - 0.005, 0.01 - y, y - 0.056), 6, PI / 6);
    const arches = radial((x, y, z) => { const a = atan2(y - 0.045, z), r = hypot((y - 0.045) * 1.02, z); return max(hypot(r - 0.098, x) - 0.0088, 0.02 - y); }, 4, 0);
    const gems = radial(at(ellipsoid(0.0115, 0.0125, 0.008), 0, 0, 0.093), 12);
    const cap = at(ellipsoid(0.083, 0.082, 0.083), 0, 0.032, 0);
    const globe = at(sphere(0.022), 0, 0.158, 0), cross = union(at(box(0.0085, 0.036, 0.0075, 0.002), 0, 0.213, 0), at(box(0.027, 0.0085, 0.0075, 0.002), 0, 0.219, 0));
    return union(wall, rims, fleur, spikes, arches, gems, cap, globe, cross);
  })(), 0, 1.318, -0.006, -0.07);
  const hx = 0, hz = 0.246, sword = at(union(at(blade(0.565, 0.0285, 0.0098), 0, -0.135, 0), at(box(0.104, 0.0115, 0.0145, 0.005), 0, -0.128, 0), mirror(at(sphere(0.0175), 0.104, -0.128, 0)), at(ellipsoid(0.026, 0.021, 0.021), 0, -0.128, 0), limb(0, -0.12, 0, 0, 0, 0, 0.0125, 0.0115), at(sphere(0.024), 0, 0.012, 0)), hx, 0.8, hz);
  const upper = limb(0.185, 1.04, 0, 0.24, 0.868, 0.055, 0.05, 0.042), lower = limb(0.24, 0.868, 0.055, 0.06, 0.814, 0.205, 0.041, 0.028);
  const along = (x, y, z) => ((0.24 - x) * 0.18 + (0.868 - y) * 0.054 + (z - 0.055) * 0.15) / 0.0578;     // 0 at elbow, 1 at wrist
  const arms = mirror(union(
    (x, y, z) => upper(x, y, z) - 0.006 * lap((y - 0.86) * 24),
    (x, y, z) => { const t = along(x, y, z), d = lower(x, y, z); return min(d, max(d - 0.007 - 0.0055 * smooth(0.6, 1, t), abs(t - 0.58) - 0.34), max(d - 0.013, min(abs(t - 0.24), abs(t - 0.92)) - 0.028)); },
    at(ellipsoid(0.05, 0.05, 0.052), 0.243, 0.866, 0.046), at(both(cyl(0.062, 0.0075, 0.003), at(box(0.1, 0.1, 0.1), 0, 0, -0.07)), 0.243, 0.866, 0.044, 0.2, 0.6, PI / 2)
  ));
  return {
    height: 1.57, plinth: 0.37, scale: 1.02,
    parts: {
      plinth: { f: plinth(0.37), pivot: [0, 0, 0], live: true },
      body: { f: union(robe, mantle, trim, tabard, blend(0.01, chest, keel), plates, belt, fur, chain, limb(0, 1.06, 0, 0, 1.17, 0.006, 0.058, 0.05)), pivot: [0, 0.76, 0], tris: 14500 },
      head: { f: at(union(headUnit, hair, blend(0.03, beard, moustache)), 0, hy, 0.012, 0, 0, 0, hs), pivot: [0, 1.13, 0], tris: 7500 },
      crown: { f: crown, pivot: [0, 1.13, 0], tris: 5500, parent: 'head', mat: 'gold' },
      arms: { f: union(arms, pauldron(1), pauldron(-1), at(gauntlet(0.022, 0.012, -0.012, 0.55, -0.75, 0, 0.95), hx, 0.812, hz), at(gauntlet(-0.022, -0.012, -0.012, 0.45, 0.75, 0, 0.95), hx, 0.812, hz)), pivot: [0, 1.05, 0], tris: 5200 },
      sword: { f: sword, pivot: [0, 1.05, 0], parent: 'arms', live: true }
    },
    eyes: [[-0.0237, 1.2368, 0.0785, 'head'], [0.0237, 1.2368, 0.0785, 'head']], tip: [0, 0.13, hz], hilt: [0, 0.8, hz, 0, 0, 0]
  };
}

export const STATUES = { pawn: pawn(), knight: knight(), bishop: bishop(), rook: rook(), queen: queen(), king: king() };
