// Мини-набор для лепки моделей: формы задаются функцией расстояния (SDF), сетка строится методом surface nets.
// Нормали и мягкие тени (AO) берутся из самой функции, поэтому даже небольшая сетка выглядит гладкой.
import fs from 'node:fs';

const { min, max, abs, sqrt, hypot } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

export const sphere = (x, y, z, c, r) => hypot(x - c[0], y - c[1], z - c[2]) - r;
export function ellipsoid(x, y, z, c, r) {
  x -= c[0]; y -= c[1]; z -= c[2];
  const k0 = hypot(x / r[0], y / r[1], z / r[2]), k1 = hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k1 < 1e-9 ? -min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
}
export function box(x, y, z, c, h, r = 0) {
  const qx = abs(x - c[0]) - h[0] + r, qy = abs(y - c[1]) - h[1] + r, qz = abs(z - c[2]) - h[2] + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
}
// Конус со скруглёнными концами разного радиуса
export function cone(x, y, z, a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r1, r2, t);
}
export const capsule = (x, y, z, a, b, r) => cone(x, y, z, a, b, r, r);

// Точный конус со скруглением (без складки на плечах) — для крупных форм
export function roundCone(x, y, z, a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, Y = px * bx + py * by + pz * bz, Z = Y - l2;
  const qx = px * l2 - bx * Y, qy = py * l2 - by * Y, qz = pz * l2 - bz * Y, x2 = qx * qx + qy * qy + qz * qz, y2 = Y * Y * l2, z2 = Z * Z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(Z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(Y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + Y * rr) * il2 - r1;
}

// Гладкая линия через точки (Catmull-Rom); pts: [x, y, z, r]
export function curve(pts, seg = 8) {
  const out = [], P = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < seg; s++) {
    const t = s / seg, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push([0, 1, 2, 3].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  out.push([...pts[pts.length - 1]]);
  return out;
}
// Трубка вдоль линии; add — прибавка к радиусу
export function tube(x, y, z, line, add = 0) {
  let d = 1e9;
  for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1]; d = min(d, cone(x, y, z, a, b, a[3] + add, b[3] + add)); }
  return d;
}
// Много трубок: сначала грубая проверка по шару вокруг каждой
export function bundle(lines) {
  const parts = lines.flatMap(l => { const out = []; for (let i = 0; i < l.length - 1; i += 4) out.push(l.slice(i, i + 5)); return out; });
  const items = parts.map(l => {
    const c = [0, 1, 2].map(k => l.reduce((s, p) => s + p[k], 0) / l.length);
    return { l, c, R: max(...l.map(p => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + p[3])) };
  });
  return (x, y, z, add = 0) => {
    let d = 1e9;
    for (const it of items) {
      const far = hypot(x - it.c[0], y - it.c[1], z - it.c[2]) - it.R - add;
      if (far < d) d = min(d, tube(x, y, z, it.l, add));
    }
    return d;
  };
}

export const hex = s => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// Простой плавный шум для лёгкой неровности и пятен
export function noise(x, y, z) {
  return (Math.sin(x * 1.7 + Math.sin(y * 2.3 + z)) + Math.sin(y * 1.9 + Math.sin(z * 2.1 + x * 1.3)) + Math.sin(z * 1.5 + Math.sin(x * 2.7 + y))) / 3;
}

/* f(x,y,z) → расстояние; shade(x,y,z,nx,ny,nz) → { part, color:[r,g,b], w }.  box: [[мин],[макс]], h — шаг сетки */
export function sculpt(f, shade, [lo, hi], h, { ao = 0.16, aoPower = 1 } = {}) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), B = 5;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const half = (B - 1) / 2, d = f(lo[0] + (I + half) * h, lo[1] + (J + half) * h, lo[2] + (K + half) * h);
    const skip = abs(d) > (half + 1) * h * 1.7321 * 1.5;
    for (let k = K; k < min(K + B, nz); k++) for (let j = J; j < min(J + B, ny); j++) for (let i = I; i < min(I + B, nx); i++)
      val[id(i, j, k)] = skip ? d : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const grad = (x, y, z, e = h * 0.35) => {
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  const C = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]], E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => val[id(i + c[0], j + c[1], k + c[2])]);
    let neg = 0; for (const a of v) if (a < 0) neg++;
    if (!neg || neg === 8) continue;
    let s = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]); s++;
      x += mix(C[a][0], C[b][0], t); y += mix(C[a][1], C[b][1], t); z += mix(C[a][2], C[b][2], t);
    }
    let p = [lo[0] + (i + x / s) * h, lo[1] + (j + y / s) * h, lo[2] + (k + z / s) * h];
    for (let it = 0; it < 2; it++) { const d = clamp(f(...p), -h * 0.5, h * 0.5), g = grad(...p); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; }
    vid[id(i, j, k)] = P.length; P.push(p);
  }
  const N = P.map(p => grad(...p));
  const S = P.map((p, i) => {
    const m = N[i], s = shade(p[0], p[1], p[2], m[0], m[1], m[2]);
    // цвет усредняется по окрестности вершины — границы пятен получаются ровными, а не зубчатыми
    const tx = abs(m[1]) < 0.9 ? [m[2], 0, -m[0]] : [0, -m[2], m[1]], tl = hypot(...tx) || 1, T = tx.map(v => v / tl), U = [m[1] * T[2] - m[2] * T[1], m[2] * T[0] - m[0] * T[2], m[0] * T[1] - m[1] * T[0]];
    const col = s.color.map(v => v * 2); let sum = 2;
    for (const [a, b] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) { const c = shade(...[0, 1, 2].map(k => p[k] + (T[k] * a + U[k] * b) * h), m[0], m[1], m[2]).color; for (let k = 0; k < 3; k++) col[k] += c[k]; sum++; }
    let occ = 0, wt = 0;
    for (let q = 1; q <= 5; q++) { const d = ao * q / 5 * 1.6, w = 1 / q; occ += w * clamp((d - f(p[0] + m[0] * d, p[1] + m[1] * d, p[2] + m[2] * d)) / d); wt += w; }
    const dark = 1 - clamp(occ / wt * aoPower) * 0.75;
    return { part: s.part, w: s.w || 0, c: col.map((v, k) => v / sum * mix(dark, 1, k === 0 ? 0.25 : 0)) };   // тень чуть теплее
  });
  const tris = {};
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const t = flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c];
    for (let q = 0; q < 6; q += 3) (tris[S[t[q]].part] ||= []).push(t[q], t[q + 1], t[q + 2]);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j - 1, k)], vid[id(i, j, k)], !s);
    if (s !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], s);
    if (s !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i - 1, j, k)], vid[id(i, j, k)], !s);
  }
  return Object.entries(tris).map(([part, list]) => {
    const map = new Map(), idx = list.map(i => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }), keys = [...map.keys()];
    return { part, pos: keys.map(i => P[i]), nor: keys.map(i => N[i]), col: keys.map(i => [...S[i].c, S[i].w]), idx };
  });
}

/* Файл модели: длина заголовка (uint32), JSON-заголовок, затем массивы. pieces: { имя: [куски sculpt] } */
export function save(file, pieces, meta) {
  const chunks = [], bufs = []; let off = 0, scale = 0;
  for (const list of Object.values(pieces)) for (const c of list) for (const p of c.pos) scale = max(scale, abs(p[0]), abs(p[1]), abs(p[2]));
  const add = arr => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o = off; bufs.push(b); off += b.length; const padn = (4 - off % 4) % 4; if (padn) { bufs.push(Buffer.alloc(padn)); off += padn; } return o; };
  for (const [piece, list] of Object.entries(pieces)) for (const c of list) {
    const n = c.pos.length;
    chunks.push({ piece, part: c.part, n, t: c.idx.length, wide: n > 65535,
      pos: add(Int16Array.from(c.pos.flat(), v => Math.round(v / scale * 32767))),
      nor: add(Int8Array.from(c.nor.flat(), v => Math.round(v * 127))),
      col: add(Uint8Array.from(c.col.flat(), v => Math.round(clamp(v) * 255))),
      idx: add(n > 65535 ? Uint32Array.from(c.idx) : Uint16Array.from(c.idx)) });
  }
  let head = Buffer.from(JSON.stringify({ scale, meta, chunks }));
  head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  fs.writeFileSync(file, Buffer.concat([len, head, ...bufs]));
  const verts = chunks.reduce((s, c) => s + c.n, 0);
  console.log(`${file.split(/[\\/]/).pop()}: ${verts} вершин, ${(4 + head.length + off) / 1000 | 0} КБ, части: ${[...new Set(chunks.map(c => `${c.piece}/${c.part}`))].join(' ')}`);
}
