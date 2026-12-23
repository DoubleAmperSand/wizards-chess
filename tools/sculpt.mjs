/*
 * Meshes the statues and writes js/models.js.
 *
 *   npm i meshoptimizer && node tools/sculpt.mjs [--draft] [--only king]
 *
 * Every vertex carries baked ambient occlusion and an edge-wear value read
 * straight from the distance field. Each statue is also pre-broken: it is cut
 * into solid Voronoi chunks so that when it shatters in the game it is the
 * actual statue coming apart, with raw stone on the inside faces.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fork } from 'node:child_process';
import os from 'node:os';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { mesh, union, noise, smax, hypot, min, max, clamp, abs } from './sdf.mjs';
import { STATUES } from './statues.mjs';

const args = process.argv.slice(2), draft = args.includes('--draft'), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/models.js');
const CELL = draft ? 0.0085 : 0.0052, CHUNK_CELL = draft ? 0.02 : 0.0118;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

const blobs = []; let offset = 0;
const store = (u8) => { const at = offset; blobs.push(u8); offset += u8.length; return [at, u8.length]; };

function occlusion(f, x, y, z, nx, ny, nz) {
  let o = 0, w = 1;
  for (const h of [0.012, 0.028, 0.055, 0.1, 0.17]) { o += w * max(0, h - f(x + nx * h, y + ny * h, z + nz * h)) / h; w *= 0.72; }
  let a = clamp(1 - o * 0.42, 0, 1);
  return a * clamp(0.62 + (y / 0.12) * 0.38, 0.62, 1);     // contact darkening near the floor
}
function wear(f, x, y, z, e) {
  const m = (f(x + e, y, z) + f(x - e, y, z) + f(x, y + e, z) + f(x, y - e, z) + f(x, y, z + e) + f(x, y, z - e)) / 6 - f(x, y, z);
  return clamp(0.5 + (m / e) * 1.5, 0, 1);
}

/** Simplify to full + low detail that share one vertex buffer, then encode. */
function pack(m, f, tris, lowTris, S, extra, gilt) {
  const n0 = m.pos.length / 3;
  let idx = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, m.nor, 3, [0.35, 0.35, 0.35], null, min(tris * 3, m.idx.length), 0.02, [])[0];
  const low = lowTris ? MeshoptSimplifier.simplifyWithAttributes(idx, m.pos, 3, m.nor, 3, [0.12, 0.12, 0.12], null, min(lowTris * 3, idx.length), 0.2, [])[0] : null;
  const joined = new Uint32Array(idx.length + (low ? low.length : 0)); joined.set(idx); if (low) joined.set(low, idx.length);
  const remap = new Int32Array(n0).fill(-1); let n = 0;
  for (let i = 0; i < joined.length; i++) { const v = joined[i]; if (remap[v] < 0) remap[v] = n++; joined[i] = remap[v]; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let v = 0; v < n0; v++) if (remap[v] >= 0) for (let c = 0; c < 3; c++) { P[remap[v] * 3 + c] = m.pos[v * 3 + c]; N[remap[v] * 3 + c] = m.nor[v * 3 + c]; }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], P[v * 3 + c]); hi[c] = max(hi[c], P[v * 3 + c]); }
  const span = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const buf = new ArrayBuffer(n * 12), u16 = new Uint16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
    u16[v * 6] = Math.round((x - lo[0]) / span * 65535); u16[v * 6 + 1] = Math.round((y - lo[1]) / span * 65535); u16[v * 6 + 2] = Math.round((z - lo[2]) / span * 65535);
    i8[v * 12 + 6] = Math.round(nx * 127); i8[v * 12 + 7] = Math.round(ny * 127); i8[v * 12 + 8] = Math.round(nz * 127);
    u8[v * 12 + 9] = Math.round(occlusion(f, x, y, z, nx, ny, nz) * 255);
    u8[v * 12 + 10] = Math.round((extra ? extra(x, y, z) : wear(f, x, y, z, 0.008)) * 255);
    if (gilt) u8[v * 12 + 11] = gilt(x, y, z) < 0.007 ? 255 : 0;
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(buf), n, 12);
  const hiIdx = joined.slice(0, idx.length), loIdx = joined.slice(idx.length);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(hiIdx.buffer), hiIdx.length, 4);
  const lb = low ? MeshoptEncoder.encodeIndexBuffer(new Uint8Array(loIdx.buffer.slice(loIdx.byteOffset, loIdx.byteOffset + loIdx.byteLength)), loIdx.length, 4) : null;
  return { n, v: store(vb), i: store(ib), ni: hiIdx.length, l: lb ? store(lb) : null, nl: loIdx.length, lo: lo.map((q) => +(q * S).toFixed(5)), s: +(span * S).toFixed(6) };
}

const seeded = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296);
function sculpt(name) {
  const st = STATUES[name];
  const t0 = Date.now(), S = st.scale, whole = union(...Object.values(st.parts).map((p) => p.f)), R = 0.56, H = st.height + 0.14;
  const rec = { height: st.height * S, plinth: st.plinth * S, eyes: st.eyes.map((e) => [e[0] * S, e[1] * S, e[2] * S, e[3], e[4] || 1]), tip: st.tip.map((q) => q * S), orb: st.orb && st.orb.map((q) => q * S), parts: {}, chunks: [] };
  let full = 0, low = 0;
  if (st.hilt) rec.hilt = st.hilt.map((q, i) => (i < 3 ? q * S : q));
  rec.scale = S;
  for (const [pn, p] of Object.entries(st.parts)) {
    if (p.live) continue;                    // built as crisp geometry by js/statues.js
    const m = mesh(p.f, [-R, -0.02, -R, R, H, R], CELL);
    if (!m.idx.length) throw new Error(name + '.' + pn + ' is empty');
    const tris = draft ? p.tris : p.tris, k = pack(m, whole, tris, Math.max(160, Math.round(tris * 0.2)), S);
    rec.parts[pn] = { ...k, pivot: p.pivot.map((q) => +(q * S).toFixed(5)), parent: p.parent, mat: p.mat }; full += k.ni / 3; low += k.nl / 3;
  }
  // ---- fracture
  if (args.includes('--no-chunks')) return rec;
  const rnd = seeded(name.length * 7919 + name.charCodeAt(0)), COUNT = { pawn: 20, rook: 30, knight: 28, bishop: 28, queen: 28, king: 30 }[name];
  const pool = []; while (pool.length < 2600) { const x = (rnd() * 2 - 1) * R, y = rnd() * H, z = (rnd() * 2 - 1) * R; if (whole(x, y, z) < 0) pool.push([x, y, z]); }
  let sites = pool.slice(0, COUNT).map((q) => q.slice());
  for (let it = 0; it < 7; it++) {             // Lloyd relaxation evens out the chunk sizes
    const acc = sites.map(() => [0, 0, 0, 0]);
    for (const q of pool) { let b = 0, bd = 1e9; sites.forEach((s, i) => { const d = (q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2 + (q[2] - s[2]) ** 2; if (d < bd) { bd = d; b = i; } }); const a = acc[b]; a[0] += q[0]; a[1] += q[1]; a[2] += q[2]; a[3]++; }
    sites = sites.map((s, i) => acc[i][3] ? (it < 5 ? acc[i].slice(0, 3).map((v) => v / acc[i][3]) : s) : s);
  }
  const goldParts = Object.values(st.parts).filter((p) => p.mat === 'gold').map((p) => p.f), gilt = goldParts.length ? union(...goldParts) : null;
  for (let i = 0; i < COUNT; i++) {
    const s = sites[i];
    const planes = sites.map((o, j) => ({ j, o, d: hypot(o[0] - s[0], o[1] - s[1], o[2] - s[2]) })).filter((q) => q.j !== i && q.d < 0.75).map(({ o, d }) => [(o[0] - s[0]) / d, (o[1] - s[1]) / d, (o[2] - s[2]) / d, ((o[0] ** 2 + o[1] ** 2 + o[2] ** 2) - (s[0] ** 2 + s[1] ** 2 + s[2] ** 2)) / (2 * d)]);
    const cell = (x, y, z) => {
      const q = 0.022 * noise(x * 11, y * 11, z * 11) + 0.009 * noise(x * 29 + 5, y * 29, z * 29), r = 0.022 * noise(x * 11 + 40, y * 11, z * 11);
      const px = x + q, py = y + r, pz = z - q; let d = -1e9; for (const p of planes) { const v = p[0] * px + p[1] * py + p[2] * pz - p[3]; if (v > d) d = v; } return d;
    };
    const f = (x, y, z) => smax(whole(x, y, z) - 0.0042, cell(x, y, z), 0.004)   // thin cloth is thickened so it breaks as slabs;
    const reach = 0.42, m = mesh(f, [max(-R, s[0] - reach), max(-0.02, s[1] - reach), max(-R, s[2] - reach), min(R, s[0] + reach), min(H, s[1] + reach), min(R, s[2] + reach)], CHUNK_CELL);
    if (m.idx.length < 60) continue;
    const k = pack(m, whole, 420, 0, S, (x, y, z) => clamp(-whole(x, y, z) / 0.012, 0, 1), gilt);
    let cx = 0, cy = 0, cz = 0; for (let v = 0; v < m.pos.length; v += 3) { cx += m.pos[v]; cy += m.pos[v + 1]; cz += m.pos[v + 2]; } const nn = m.pos.length / 3 / S;
    rec.chunks.push({ ...k, c: [+(cx / nn).toFixed(4), +(cy / nn).toFixed(4), +(cz / nn).toFixed(4)] });
  }
  return rec;
}
const join = () => { const all = new Uint8Array(offset); let at = 0; for (const b of blobs) { all.set(b, at); at += b.length; } return all; };

if (process.send) {                       // child: sculpt one statue
  const name = args[args.indexOf('--piece') + 1], t0 = Date.now(), rec = sculpt(name);
  const sum = (l, k) => Math.round(l.reduce((a, c) => a + c[k] / 3, 0)), parts = Object.values(rec.parts);
  const note = `${name.padEnd(7)} tris ${sum(parts, 'ni')} low ${sum(parts, 'nl')} chunks ${rec.chunks.length} (${sum(rec.chunks, 'ni')} tris) ${((Date.now() - t0) / 1000).toFixed(1)}s`;
  process.send({ name, rec, note, data: Buffer.from(join()).toString('base64') }, () => process.exit(0));
} else {                                  // parent: one process per core
  const queue = Object.keys(STATUES).filter((n) => !only || only.split(',').includes(n)), done = {};
  await Promise.all(Array.from({ length: Math.min(os.cpus().length, queue.length) }, async () => {
    while (queue.length) {
      const name = queue.shift();
      await new Promise((ok, no) => { const c = fork(fileURLToPath(import.meta.url), [...args, '--piece', name]); c.on('message', (m) => { done[name] = m; console.log(m.note); ok(); }); c.on('exit', (code) => code && no(new Error(name + ' failed'))); });
    }
  }));
  const out = {};
  for (const name of Object.keys(STATUES)) {
    if (!done[name]) continue;
    const { rec, data } = done[name], base = store(Buffer.from(data, 'base64'))[0], move = (k) => { for (const q of ['v', 'i', 'l']) if (k[q]) k[q][0] += base; };
    Object.values(rec.parts).forEach(move); rec.chunks.forEach(move); out[name] = rec;
  }
  fs.writeFileSync(outFile, '/* Generated by tools/sculpt.mjs - do not edit by hand. */\nwindow.WC=window.WC||{};window.WC.Models={meta:' + JSON.stringify(out) + ',data:"' + Buffer.from(join()).toString('base64') + '"};\n');
  console.log('wrote', outFile, (fs.statSync(outFile).size / 1048576).toFixed(2) + ' MB');
}
