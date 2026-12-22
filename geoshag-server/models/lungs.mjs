// Лёгкие: правое из трёх долей (на экране слева), левое из двух — рядом место для сердца. Внутри — дерево бронхов.
import { ellipsoid, sphere, curve, bundle, smin, smax, clamp, smoothstep, mix3, hex, noise, sculpt } from './sdf.mjs';

const { min, max, abs, exp } = Math, CUT = 0.03;
const C = { a: hex('#FF8FA9'), b: hex('#FF7D9C'), c: hex('#FF9FB3'), cut: hex('#FFD3DA'), dots: hex('#F88BA3'), tube: hex('#FFF1E0'), ring: hex('#F5B9A0'), deep: hex('#FFC9B8') };

const body = (x, y, z) => {
  const u = abs(x);
  let d = ellipsoid(u, y, z, [0.76, -0.1, 0], [0.55, 1.18, 0.6]);
  d = smax(d, -ellipsoid(u, y, z, [0, -0.2, 0.08], [0.4, 0.98, 0.6]), 0.14);
  d = smax(d, -sphere(u, y, z, [0.62, -1.92, 0], 1.02), 0.08);
  if (x > 0) d = smax(d, -sphere(x, y, z, [0.26, -0.52, 0.5], 0.42), 0.12);
  return d;
};
const f1 = (x, y, z) => (y * 0.75 + z * 0.65 + 0.3) + 0.05 * x, f2 = (x, y, z) => y - 0.12 - 0.12 * (x + 0.7);
const lung = (x, y, z) => { const p = f1(x, y, z); let d = body(x, y, z) + 0.05 * exp(-((p / 0.03) ** 2)); if (x < 0 && p > 0) d += 0.05 * exp(-((f2(x, y, z) / 0.03) ** 2)); return d + 0.008 * noise(x * 8, y * 8, z * 8); };

// дерево бронхов растёт внутри лёгких: каждая трубочка делится на две
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lines = [], tips = [], routes = [];
function grow(p, dir, len, r, depth, route, turn) {
  const q = p.map((v, k) => v + dir[k] * len), mid = p.map((v, k) => (v + q[k]) / 2 + (rnd() - 0.5) * 0.05);
  if (depth > 1 && body(...q) > -0.09) { tips.push(p); routes.push(route); return; }
  const line = curve([[...p, r], [...mid, r * 0.92], [...q, r * 0.82]], 3); lines.push(line);
  const way = [...route, mid, q];
  if (depth >= 5) { tips.push(q); routes.push(way); return; }
  const a = 0.5 + rnd() * 0.22, plane = turn ? 1 : 0.3;
  for (const s of [-1, 1]) {
    const c = Math.cos(a * s), n = Math.sin(a * s), d = [dir[0] * c - dir[1] * n, dir[0] * n + dir[1] * c, dir[2] + s * (turn ? 0.45 : 0.12) * (1 - plane * 0.2)], l = Math.hypot(...d);
    grow(q, d.map(v => v / l), len * (0.74 + rnd() * 0.14), max(r * 0.72, 0.024), depth + 1, way, !turn);
  }
}
const top = [0, 1.62, -0.02], fork = [0, 0.66, -0.02];
const trachea = curve([[...top, 0.14], [0, 1.15, -0.02, 0.135], [...fork, 0.13]], 4); lines.push(trachea);
for (const [x, y] of [[-0.44, 0.34], [0.46, 0.32]]) {
  const p = [x, y, -0.02]; lines.push(curve([[...fork, 0.11], [x * 0.5, 0.53, -0.02, 0.1], [...p, 0.09]], 4));
  for (const [dir, len] of [[[Math.sign(x) * 0.42, 0.9, 0.05], 0.3], [[Math.sign(x) * 0.75, -0.62, 0.05], 0.32], [[Math.sign(x) * 0.12, -0.98, -0.12], 0.4]]) { const l = Math.hypot(...dir); grow(p, dir.map(v => v / l), len, 0.068, 1, [top, [0, 1.15, -0.02], fork, [x * 0.5, 0.53, -0.02], p], false); }
}
const T = bundle(lines), TRA = bundle([trachea]);
const tree = (x, y, z) => { const ring = TRA(x, y, z) < 0.1 && y > 0.7 ? 0.014 * smoothstep(-0.2, 0.7, Math.sin(y * 44)) : 0; const d = T(x, y, z) - ring; return y > 1.4 ? smax(smax(d, y - 1.56, 0.015), -(TRA(x, y, z, -0.04)), 0.012) : d; };

const wide = y => 1 - smoothstep(0.35, 0.75, y);
const tissue = (x, y, z, nx, ny, nz) => {
  if (lung(x, y, z) < -0.012 && abs(nz) > 0.6) return { part: 'inside', color: mix3(C.cut, C.dots, 0.75 * smoothstep(0.1, 0.75, noise(x * 17, y * 17, 3))), w: 1 };
  const p = f1(x, y, z), lobe = p < 0 ? C.b : x < 0 && f2(x, y, z) < 0 ? C.c : C.a;
  return { part: 'lung', color: mix3(lobe, [1, 1, 1], 0.12 * clamp(noise(x * 5, y * 5, z * 5))), w: 1 };
};
const pipe = (x, y, z) => {
  const main = min(TRA(x, y, z)) < 0.03 && y > 0.62;
  return { part: main ? 'trachea' : 'bronchi', color: main ? (y > 1.5 && TRA(x, y, z) < -0.03 ? C.ring : mix3(C.ring, C.tube, smoothstep(-0.3, 0.6, Math.sin(y * 44)))) : mix3(C.tube, C.deep, smoothstep(0.2, -0.9, y) * 0.8), w: wide(y) };
};
const round = v => v.map(n => Math.round(n * 1000) / 1000);
export default h => ({
  pieces: { back: sculpt((x, y, z) => smax(lung(x, y, z), z - CUT, 0.014), tissue, [[-1.42, -1.25, -0.72], [1.42, 1.15, CUT + 3 * h]], h),
    front: sculpt((x, y, z) => smax(lung(x, y, z), CUT + 0.004 - z, 0.014), tissue, [[-1.42, -1.25, CUT - 3 * h], [1.42, 1.15, 0.72]], h),
    tree: sculpt(tree, pipe, [[-1.3, -1.1, -0.6], [1.3, 1.62, 0.6]], h * 0.72, { ao: 0.1 }) },
  meta: { tips: tips.map(round), routes: routes.filter((_, i) => i % 3 === 0).map((w, i) => [...w, tips[i * 3]].map(round)) }
});
