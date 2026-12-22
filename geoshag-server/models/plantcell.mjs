// Клетка растения: жёсткая стенка-коробочка, большая вакуоль с водой и зелёные хлоропласты.
import { ellipsoid, box, smin, smax, clamp, smoothstep, mix3, hex, noise, sculpt } from './sdf.mjs';
import { nucleusAt, mitochondrion } from './cell.mjs';

const { min, max, abs, sin } = Math;
const C = { wall: hex('#4CC463'), wall2: hex('#7EDB7A'), rim: hex('#D8F7C6'), skin: hex('#FFB37A'), jelly: hex('#C9F3A9'), jelly2: hex('#E3FBC8'), vac: hex('#4FB4FF'), vac2: hex('#9AD7FF'), chl: hex('#1F9E4B'), chl2: hex('#8BE04E') };
const H = [1.36, 1.06, 0.8];
const boxy = (x, y, z) => box(x, y, z, [0, 0, 0], H, 0.34) + 0.012 * noise(x * 2.4, y * 2.4, z * 2.4);
const nuc = nucleusAt([-0.78, 0.4, 0.03], 0.32);
const vac = (x, y, z) => smin(ellipsoid(x, y, z, [0.34, 0.02, -0.04], [0.62, 0.52, 0.3]), ellipsoid(x, y, z, [-0.12, -0.22, -0.05], [0.42, 0.32, 0.26]), 0.2);
const greens = [[-0.12, 0.68, 0.1], [0.55, 0.74, -0.12], [1.05, 0.38, -1.1], [1.04, -0.42, 1.2], [0.42, -0.74, 0.12], [-0.28, -0.76, -0.1], [-0.92, -0.5, 0.7]];
const chl = (x, y, z) => { let d = 1e9; for (const [cx, cy, a] of greens) { const c = Math.cos(a), s = sin(a), u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c; d = min(d, ellipsoid(u, v, z, [0, 0, 0.0], [0.23, 0.13, 0.13])); } return d; };
const stripe = (x, y) => { let best = 1e9, k = 0; for (const [cx, cy, a] of greens) { const c = Math.cos(a), s = sin(a), u = (x - cx) * c + (y - cy) * s, d = Math.hypot(x - cx, y - cy); if (d < best) { best = d; k = sin(u * 58); } } return k; };
const jelly = (x, y, z) => smax(boxy(x, y, z) + 0.15, z + 0.07, 0.05);
const wall = (x, y, z) => { const b = boxy(x, y, z); return smax(max(b, -b - 0.1), z, 0.03); }, skin = (x, y, z) => { const b = boxy(x, y, z); return smax(max(b + 0.115, -b - 0.155), z + 0.025, 0.02); };
const back = (x, y, z) => { const bowl = min(wall(x, y, z), skin(x, y, z), jelly(x, y, z)); return z < -0.4 ? bowl : smin(bowl, min(nuc.solid(x, y, z), nuc.core(x, y, z), vac(x, y, z), chl(x, y, z)), 0.025); };
const lid = (x, y, z) => { const b = boxy(x, y, z); return smax(max(b, -b - 0.1), 0.004 - z, 0.03); };
const green = (x, y, z) => mix3(C.wall, C.wall2, smoothstep(-0.1, 0.5, noise(x * 9, y * 2.2, z * 9)));

function shade(x, y, z, nx, ny, nz) {
  const list = [['n', min(nuc.solid(x, y, z), nuc.core(x, y, z))], ['vac', vac(x, y, z)], ['chl', chl(x, y, z)], ['wall', wall(x, y, z)], ['skin', skin(x, y, z)], ['jelly', jelly(x, y, z)]];
  let k = list[0]; for (const i of list) if (i[1] < k[1]) k = i;
  if (k[0] === 'n') return nuc.shade(x, y, z, nx, ny, nz);
  if (k[0] === 'vac') return { part: 'vacuole', color: mix3(C.vac, C.vac2, smoothstep(0.0, 0.26, z)) };
  if (k[0] === 'chl') return { part: 'chloroplast', color: mix3(C.chl, C.chl2, smoothstep(0.1, 0.8, stripe(x, y)) * smoothstep(0.02, 0.08, z)) };
  if (k[0] === 'wall') return { part: 'wall', color: abs(nz) > 0.8 && z > -0.05 ? C.rim : green(x, y, z) };
  if (k[0] === 'skin') return { part: 'membrane', color: C.skin };
  return { part: 'cytoplasm', color: mix3(C.jelly, C.jelly2, clamp(noise(x * 3.5, y * 3.5, 2) * 0.6 + 0.4)) };
}
export default h => ({ pieces: {
  back: sculpt(back, shade, [[-1.45, -1.15, -0.9], [1.45, 1.15, 0.4]], h), front: sculpt(lid, (x, y, z) => ({ part: 'wall', color: boxy(x, y, z) < -0.03 ? C.rim : green(x, y, z) }), [[-1.45, -1.15, -0.08], [1.45, 1.15, 0.9]], h * 1.35), mito: mitochondrion() } });
