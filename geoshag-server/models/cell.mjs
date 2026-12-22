// Живая клетка животного: круглая чаша с желе, в которой лежат «рабочие места». Верх снимается, как крышка.
import { ellipsoid, sphere, box, capsule, smin, smax, clamp, smoothstep, mix3, hex, noise, sculpt } from './sdf.mjs';

const { min, max, abs, hypot, sin, atan2 } = Math, R = 1.3, WALL = 0.085;
const C = { skin: hex('#FF8E5E'), skin2: hex('#FFB37A'), rim: hex('#FFE0C2'), jelly: hex('#7FE3D6'), jelly2: hex('#A9F1E4'), nuc: hex('#6A48F2'), nucIn: hex('#A996FF'), dna: hex('#5334D6'), core: hex('#FF6FA8'), er: hex('#4C8DFF'), er2: hex('#8DB9FF'),
  golgi: hex('#FFC928'), golgi2: hex('#FF9F2E'), lys: hex('#22B566'), lys2: hex('#8DF0B4') };
export const N = [-0.24, 0.2, 0.03];

const ball = (x, y, z) => sphere(x, y, z, [0, 0, 0], R) + 0.035 * noise(x * 2.1, y * 2.1, z * 2.1);
const nucleusAt = (c, r) => ({
  solid: (x, y, z) => { const s = sphere(x, y, z, c, r), bite = max(c[0] - 0.02 - x, c[2] + 0.02 - z); return smax(s, -max(bite, s + 0.0), 0.015); },
  core: (x, y, z) => sphere(x, y, z, [c[0] + r * 0.32, c[1] - r * 0.1, c[2] + r * 0.02], r * 0.34),
  shade(x, y, z, nx, ny, nz) {
    if (this.core(x, y, z) < 0.012) return { part: 'nucleolus', color: C.core };
    const s = sphere(x, y, z, c, r), pore = smoothstep(0.55, 0.8, sin(x * 34) * sin(y * 34) + 0.6 * sin(z * 30));
    if (s < -0.02) return { part: 'nucleus', color: s > -0.05 ? C.nuc : mix3(C.nucIn, C.dna, smoothstep(0.1, 0.5, abs(noise(x * 11, y * 11, z * 11)) < 0.16 ? 1 : 0)) };
    return { part: 'nucleus', color: mix3(C.nuc, C.dna, pore * 0.8) };
  }
});
export { nucleusAt };
const nuc = nucleusAt(N, 0.46);

const er = (x, y, z) => {
  const dx = x - N[0], dy = y - N[1], r = hypot(dx, dy), t = atan2(dy, dx); let d = 1e9;
  if (r > 1.1) return r - 0.9;
  for (let k = 0; k < 3; k++) { const rk = 0.575 + 0.1 * k + 0.022 * sin(6 * t + k * 1.3), mid = -2.45 + 0.1 * k, half = 1.0 - 0.13 * k; let a = abs(((t - mid + 9.42478) % 6.28318) - 3.14159); d = min(d, smax(abs(r - rk) - 0.026, (a - half) * r, 0.04)); }
  return smax(d, abs(z - 0.02) - 0.17, 0.04);
};
const G = [0.62, -0.42];
const golgi = (x, y, z) => {
  const u = x - G[0], v = y - G[1]; if (hypot(u, v) > 0.7) return hypot(u, v) - 0.5; let d = 1e9;
  for (let k = 0; k < 5; k++) { const half = 0.3 - 0.035 * abs(k - 2), yy = (k - 2) * 0.088 - u * u * 1.1 + 0.02, t = clamp(u, -half, half); d = min(d, hypot(u - t, (v - ((k - 2) * 0.088 - t * t * 1.1 + 0.02)) * 0.95) - (0.03 + 0.014 * smoothstep(half * 0.6, half, abs(u)))); }
  return smax(d, abs(z - 0.02) - 0.14, 0.04);
};
const bags = [[0.12, 0.98, 0.02, 0.14], [0.5, -0.98, 0.02, 0.12], [-0.72, 0.8, 0.02, 0.11], [1.02, 0.02, 0.02, 0.1]];
const lys = (x, y, z) => { let d = 1e9; for (const b of bags) d = min(d, sphere(x, y, z, b, b[3])); return d; };

const jelly = (x, y, z) => smax(ball(x, y, z) + WALL, z + 0.07 + 0.012 * noise(x * 3, y * 3, 1), 0.05);
const skin = (x, y, z) => { const b = ball(x, y, z); return smax(max(b, -b - WALL), z, 0.04); };
const back = (x, y, z) => { const bowl = min(skin(x, y, z), jelly(x, y, z)); return z < -0.35 ? bowl : smin(bowl, min(nuc.solid(x, y, z), nuc.core(x, y, z), er(x, y, z), golgi(x, y, z), lys(x, y, z)), 0.025); };
const lid = (x, y, z) => { const b = ball(x, y, z); return smax(max(b, -b - WALL), 0.004 - z, 0.03); };

function shade(x, y, z, nx, ny, nz) {
  const list = [['n', min(nuc.solid(x, y, z), nuc.core(x, y, z))], ['er', er(x, y, z)], ['golgi', golgi(x, y, z)], ['lys', lys(x, y, z)], ['skin', skin(x, y, z)], ['jelly', jelly(x, y, z)]];
  let k = list[0]; for (const i of list) if (i[1] < k[1]) k = i;
  if (k[0] === 'n') return nuc.shade(x, y, z, nx, ny, nz);
  if (k[0] === 'er') return { part: 'er', color: mix3(C.er, C.er2, smoothstep(0.1, 0.2, z)) };
  if (k[0] === 'golgi') return { part: 'golgi', color: mix3(C.golgi2, C.golgi, smoothstep(0.02, 0.16, z)) };
  if (k[0] === 'lys') return { part: 'lysosome', color: mix3(C.lys, C.lys2, smoothstep(0.3, 0.7, noise(x * 24, y * 24, z * 24))) };
  if (k[0] === 'skin') return { part: 'membrane', color: abs(nz) > 0.8 && z > -0.05 ? C.rim : mix3(C.skin, C.skin2, smoothstep(-0.2, 0.6, noise(x * 4, y * 4, z * 4))) };
  return { part: 'cytoplasm', color: mix3(C.jelly, C.jelly2, clamp(noise(x * 3.5, y * 3.5, 2) * 0.6 + 0.4)) };
}
const lidShade = (x, y, z) => ({ part: 'membrane', color: ball(x, y, z) < -0.03 ? C.rim : mix3(C.skin, C.skin2, smoothstep(-0.2, 0.6, noise(x * 4, y * 4, z * 4))) });

// митохондрия — отдельная деталь, лепится мельче и ставится в клетку несколько раз
const M = { out: hex('#F2483B'), rim: hex('#FFB199'), fold: hex('#FFE28A'), deep: hex('#C92B2B') };
const pill = (x, y, z) => capsule(x, y, z, [-0.17, 0, 0], [0.17, 0, 0], 0.135), fold = (x, y) => abs(y - 0.082 * sin(x * 34)) * 0.36 - 0.011;
const mito = (x, y, z) => { const p = pill(x, y, z), shell = max(p, -p - 0.024, z - 0.045), floor = max(p + 0.01, z + 0.045), f = smax(smax(p + 0.012, fold(x, y), 0.01), z - 0.03, 0.01); return min(shell, floor, f); };
const mitoShade = (x, y, z) => { const p = pill(x, y, z); return { part: 'mito', color: p > -0.008 ? M.out : p > -0.026 && z > 0.03 ? M.rim : fold(x, y) < 0.008 && z > -0.04 ? M.fold : M.deep }; };
export const mitochondrion = () => sculpt(mito, mitoShade, [[-0.33, -0.16, -0.16], [0.33, 0.16, 0.08]], 0.0105, { ao: 0.04 });

export default h => ({ pieces: {
  back: sculpt(back, shade, [[-1.42, -1.42, -1.42], [1.42, 1.42, 0.56]], h), front: sculpt(lid, lidShade, [[-1.42, -1.42, -0.08], [1.42, 1.42, 1.42]], h * 1.35), mito: mitochondrion() } });
