/*
 * A small signed-distance sculpting kit.
 * A solid is a function (x, y, z) -> distance. Everything the pieces are made
 * of is built by blending, carving and displacing these.
 */
export const { abs, min, max, sqrt, sin, cos, atan2, PI, hypot, floor, pow, exp } = Math;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------ primitives */
export const sphere = (r) => (x, y, z) => sqrt(x * x + y * y + z * z) - r;
export const ellipsoid = (a, b, c) => (x, y, z) => {
  const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
export const box = (a, b, c, r = 0) => (x, y, z) => {
  const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
/** Upright cylinder of half-height h. */
export const cyl = (rad, h, r = 0) => (x, y, z) => {
  const dx = hypot(x, z) - rad + r, dy = abs(y) - h + r;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - r;
};
export const torus = (R, r) => (x, y, z) => hypot(hypot(x, z) - R, y) - r;
/** Tapered capsule between two points. */
export const limb = (ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const t = clamp((px * dx + py * dy + pz * dz) / L, 0, 1);
    return hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(ra, rb, t);
  };
};
/** Surface of revolution from a [radius, y] profile, smoothly interpolated. */
export const lathe = (pts, sharp = 0.85) => {
  const n = pts.length, y0 = pts[0][1], y1 = pts[n - 1][1];
  return (x, y, z) => {
    const r = hypot(x, z), yy = clamp(y, y0, y1);
    let i = 0; while (i < n - 2 && yy > pts[i + 1][1]) i++;
    const a = pts[i], b = pts[i + 1], t = clamp((yy - a[1]) / (b[1] - a[1] || 1), 0, 1);
    const s = t * t * (3 - 2 * t);
    const d = (r - mix(a[0], b[0], s)) * sharp;
    return max(d, y0 - y, y - y1);
  };
};
/** Extrude a 2D polygon (in x,y) along z by half-depth h. */
export const extrude = (poly, h, r = 0) => (x, y, z) => {
  const n = poly.length;
  let d = 1e9, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const qx = wx - ex * t, qy = wy - ey * t;
    d = min(d, qx * qx + qy * qy);
    const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  const d2 = s * sqrt(d) + r, dz = abs(z) - h + r;
  return min(max(d2, dz), 0) + hypot(max(d2, 0), max(dz, 0)) - r;
};

/* ------------------------------------------------------------- operators */
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const union = (...f) => (x, y, z) => { let d = 1e9; for (const g of f) { const v = g(x, y, z); if (v < d) d = v; } return d; };
export const blend = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const carve = (a, b, k = 0.004) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const both = (a, b, k = 0.004) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k);
export const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;
export const grow = (f, r) => (x, y, z) => f(x, y, z) - r;
export const displace = (f, g) => (x, y, z) => { const d = f(x, y, z); return d > 0.12 ? d - 0.04 : d + g(x, y, z); };
/** Raised or incised line work where surface `f` meets field `g` = 0. */
export const at = (f, px, py, pz, rx = 0, ry = 0, rz = 0, s = 1) => {
  // inverse of T * Rz * Ry * Rx * S
  const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz);
  const m00 = cz * cy, m01 = cz * sy * sx - sz * cx, m02 = cz * sy * cx + sz * sx;
  const m10 = sz * cy, m11 = sz * sy * sx + cz * cx, m12 = sz * sy * cx - cz * sx;
  const m20 = -sy, m21 = cy * sx, m22 = cy * cx, k = 1 / s;
  return (x, y, z) => {
    const a = (x - px) * k, b = (y - py) * k, c = (z - pz) * k;
    return s * f(m00 * a + m10 * b + m20 * c, m01 * a + m11 * b + m21 * c, m02 * a + m12 * b + m22 * c);
  };
};
export const mirror = (f) => (x, y, z) => f(abs(x), y, z);
export const radial = (f, n, off = 0) => {
  const step = (2 * PI) / n;
  return (x, y, z) => {
    let a = atan2(x, z) + off; a -= step * Math.round(a / step);
    const r = hypot(x, z);
    return f(r * sin(a), y, r * cos(a));
  };
};

/* ----------------------------------------------------------------- noise */
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => {
  const X = floor(x), Y = floor(y), Z = floor(z); let u = x - X, v = y - Y, w = z - Z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(X, Y, Z), hash(X + 1, Y, Z), u), l(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v),
    l(l(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), l(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
};

/* ---------------------------------------------------------------- meshing */
/**
 * Sparse surface nets: blocks that cannot contain the surface are skipped,
 * then every vertex is pulled onto the true surface and given its exact normal.
 */
export function mesh(f, bounds, cell) {
  const [x0, y0, z0, x1, y1, z1] = bounds, B = 6;
  const nx = Math.ceil((x1 - x0) / cell / B) * B + 1, ny = Math.ceil((y1 - y0) / cell / B) * B + 1, nz = Math.ceil((z1 - z0) / cell / B) * B + 1;
  const V = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
  const reach = B * cell * 0.87 * 1.7;
  for (let bk = 0; bk < nz - 1; bk += B) for (let bj = 0; bj < ny - 1; bj += B) for (let bi = 0; bi < nx - 1; bi += B) {
    const c = f(x0 + (bi + B / 2) * cell, y0 + (bj + B / 2) * cell, z0 + (bk + B / 2) * cell);
    const far = abs(c) > reach;
    for (let k = bk; k <= bk + B; k++) for (let j = bj; j <= bj + B; j++) for (let i = bi; i <= bi + B; i++) {
      const q = id(i, j, k);
      if (far) { if (V[q] === 1 && c < 0) V[q] = -1; }
      else V[q] = f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
    }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = corner[c]; g[c] = V[id(i + o[0], j + o[1], k + o[2])]; if (g[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = g[a] / (g[a] - g[b]), A = corner[a], C = corner[b];
      sx += A[0] + (C[0] - A[0]) * t; sy += A[1] + (C[1] - A[1]) * t; sz += A[2] + (C[2] - A[2]) * t; n++;
    }
    vid[id(i, j, k)] = P.length / 3;
    P.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[id(i, j, k)] < 0;
    if (s !== V[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j - 1, k)], vid[id(i, j, k)], !s);
    if (s !== V[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], s);
    if (s !== V[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i - 1, j, k)], vid[id(i, j, k)], !s);
  }
  const pos = new Float32Array(P), nor = new Float32Array(P.length), e = cell * 0.35;
  for (let v = 0; v < pos.length; v += 3) {
    let x = pos[v], y = pos[v + 1], z = pos[v + 2], gx, gy, gz;
    for (let it = 0; it < 3; it++) {
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const L = hypot(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L;
      if (it < 2) { const d = clamp(f(x, y, z), -cell * 0.5, cell * 0.5) * 0.8; x -= gx * d; y -= gy * d; z -= gz * d; }
    }
    pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; nor[v] = gx; nor[v + 1] = gy; nor[v + 2] = gz;
  }
  return { pos, nor, idx: new Uint32Array(I) };
}
