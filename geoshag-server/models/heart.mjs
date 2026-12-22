// Сердце: снаружи — мышца и сосуды, внутри — четыре камеры. Передняя половина снимается, как крышка.
// Вид спереди: правая сторона сердца — слева на экране (синяя кровь), левая — справа (красная).
import { cone, roundCone, ellipsoid, sphere, curve, bundle, smin, smax, clamp, smoothstep, mix3, hex, noise, sculpt } from './sdf.mjs';

const { min, max, abs } = Math, CUT = 0.1;
const C = { muscle: hex('#E6335A'), muscleR: hex('#CF2C66'), cut: hex('#FFA0A8'), blue: hex('#3F74F2'), blueIn: hex('#2E57D0'),
  red: hex('#FF3B3F'), redIn: hex('#C9182F'), fat: hex('#FFC45C'), blueCut: hex('#B9CCFF'), redCut: hex('#FFC2BE') };

// сосуды: [x, y, z, радиус]
const aorta = curve([[0.16, 0.2, 0.0, 0.19], [0.0, 0.72, 0.05, 0.2], [-0.06, 1.1, 0.03, 0.2], [0.1, 1.42, -0.1, 0.19], [0.4, 1.4, -0.32, 0.175], [0.52, 1.05, -0.48, 0.165], [0.5, 0.55, -0.6, 0.155]], 5);
const branches = [[[-0.05, 1.3, -0.02, 0.085], [-0.16, 1.55, 0.0, 0.08], [-0.28, 1.95, 0.02, 0.078]], [[0.12, 1.45, -0.12, 0.075], [0.12, 1.65, -0.12, 0.072], [0.1, 1.95, -0.1, 0.07]],
  [[0.32, 1.45, -0.24, 0.075], [0.4, 1.64, -0.24, 0.072], [0.52, 1.95, -0.22, 0.07]]].map(b => curve(b, 4));
const pulm = curve([[-0.08, -0.12, 0.3, 0.17], [0.08, 0.24, 0.33, 0.19], [0.24, 0.62, 0.31, 0.19], [0.36, 0.92, 0.14, 0.18], [0.62, 1.02, -0.06, 0.155], [1.2, 1.0, -0.14, 0.135]], 5);
const pulmR = curve([[0.36, 0.94, 0.08, 0.15], [0.1, 1.0, -0.22, 0.14], [-0.45, 0.98, -0.3, 0.13], [-1.2, 0.94, -0.26, 0.125]], 5);
const svc = curve([[-0.62, 0.55, 0.04, 0.18], [-0.6, 1.0, 0.03, 0.17], [-0.55, 1.7, 0.01, 0.165]], 5);
const ivc = curve([[-0.6, 0.25, -0.12, 0.17], [-0.56, -0.2, -0.24, 0.165], [-0.48, -0.95, -0.26, 0.16]], 5);
const pv = [[[0.5, 0.55, -0.26, 0.1], [0.86, 0.62, -0.3, 0.095], [1.25, 0.7, -0.3, 0.09]], [[0.5, 0.42, -0.26, 0.1], [0.88, 0.38, -0.32, 0.095], [1.25, 0.36, -0.34, 0.09]],
  [[-0.4, 0.55, -0.5, 0.1], [-0.88, 0.62, -0.46, 0.095], [-1.25, 0.66, -0.44, 0.09]], [[-0.4, 0.42, -0.5, 0.1], [-0.88, 0.36, -0.48, 0.095], [-1.25, 0.34, -0.46, 0.09]]].map(b => curve(b, 4));
const AO = bundle([aorta]), BR = bundle(branches), PV = bundle(pv), TR = bundle([pulm]), PR = bundle([pulmR]), CAVA = bundle([svc, ivc]);
const RED = (x, y, z) => min(AO(x, y, z), BR(x, y, z), PV(x, y, z)), BLUE = (x, y, z) => min(TR(x, y, z), PR(x, y, z), CAVA(x, y, z));

const lv = (x, y, z) => roundCone(x, y, z, [0.32, 0.0, -0.06], [0.5, -0.92, 0.14], 0.6, 0.27);
const rv = (x, y, z) => roundCone(x, y, z, [-0.26, 0.0, 0.14], [0.26, -0.72, 0.2], 0.57, 0.3);
const ra = (x, y, z) => smin(ellipsoid(x, y, z, [-0.62, 0.42, 0.02], [0.4, 0.46, 0.42]), sphere(x, y, z, [-0.4, 0.66, 0.2], 0.2), 0.2);
const la = (x, y, z) => smin(ellipsoid(x, y, z, [0.42, 0.5, -0.12], [0.42, 0.38, 0.42]), sphere(x, y, z, [0.7, 0.5, 0.14], 0.17), 0.2);
const muscle = (x, y, z) => smin(smin(lv(x, y, z), rv(x, y, z), 0.18), smin(ra(x, y, z), la(x, y, z), 0.1), 0.13);

// венечные сосуды: линии «опускаются» на поверхность мышцы
const drop = pts => curve(pts.map(([x, y, z, r]) => {
  for (let i = 0; i < 40; i++) { const d = muscle(x, y, z), e = 0.01; if (abs(d) < 0.002) break;
    const g = [muscle(x + e, y, z) - d, muscle(x, y + e, z) - d, muscle(x, y, z + e) - d], l = Math.hypot(...g) || 1; x -= g[0] / l * d * 0.8; y -= g[1] / l * d * 0.8; z -= g[2] / l * d * 0.8; }
  return [x, y, z, r];
}), 5);
const cor = bundle([
  drop([[0.26, 0.2, 0.8, 0.05], [0.2, 0.0, 0.8, 0.05], [0.25, -0.28, 0.8, 0.046], [0.37, -0.58, 0.8, 0.04], [0.48, -0.85, 0.7, 0.033], [0.54, -1.05, 0.5, 0.026]]),
  drop([[0.22, -0.2, 0.8, 0.038], [0.44, -0.36, 0.7, 0.034], [0.66, -0.6, 0.5, 0.028], [0.74, -0.8, 0.4, 0.022]]),
  drop([[0.21, 0.06, 0.8, 0.04], [0.5, 0.0, 0.7, 0.036], [0.78, -0.2, 0.5, 0.03], [0.88, -0.42, 0.4, 0.024]]),
  drop([[-0.2, 0.3, 0.8, 0.044], [-0.42, 0.12, 0.8, 0.044], [-0.66, -0.1, 0.6, 0.04], [-0.66, -0.34, 0.4, 0.034], [-0.4, -0.62, 0.4, 0.028]]),
  drop([[-0.44, 0.1, 0.8, 0.036], [-0.3, -0.2, 0.8, 0.032], [-0.12, -0.48, 0.8, 0.026], [0.06, -0.7, 0.7, 0.022]])]);
const veins = bundle([
  drop([[0.11, -0.05, 0.8, 0.036], [0.14, -0.3, 0.8, 0.036], [0.22, -0.55, 0.8, 0.03], [0.34, -0.8, 0.8, 0.024]]),
  drop([[-0.36, -0.04, 0.8, 0.034], [-0.44, -0.24, 0.7, 0.03], [-0.32, -0.48, 0.7, 0.024]])]);

// полости
const lumA = bundle([aorta]), cRA = (x, y, z) => ellipsoid(x, y, z, [-0.62, 0.44, 0.05], [0.31, 0.33, 0.32]);
const cLV = (x, y, z) => roundCone(x, y, z, [0.35, -0.06, 0.02], [0.48, -0.72, 0.1], 0.3, 0.13);
const cRV = (x, y, z) => roundCone(x, y, z, [-0.3, -0.04, 0.12], [0.1, -0.56, 0.14], 0.36, 0.16);
const cLA = (x, y, z) => ellipsoid(x, y, z, [0.43, 0.52, -0.06], [0.31, 0.26, 0.26]);
const doorR = (x, y, z) => cone(x, y, z, [-0.56, 0.26, 0.08], [-0.36, 0.02, 0.1], 0.18, 0.18), doorL = (x, y, z) => cone(x, y, z, [0.42, 0.4, 0.02], [0.37, 0.05, 0.04], 0.16, 0.16);
const rightIn = (x, y, z) => smin(smin(cRA(x, y, z), cRV(x, y, z), 0.05), min(doorR(x, y, z), TR(x, y, z, -0.05), PR(x, y, z, -0.05), CAVA(x, y, z, -0.055)), 0.06);
const leftIn = (x, y, z) => smin(smin(cLA(x, y, z), cLV(x, y, z), 0.05), min(doorL(x, y, z), lumA(x, y, z, -0.055)), 0.06);

const outer = (x, y, z) => smin(smin(muscle(x, y, z) + 0.006 * noise(x * 6, y * 6, z * 6), min(RED(x, y, z), BLUE(x, y, z)), 0.07), min(cor(x, y, z), veins(x, y, z)), 0.02);
// ровные срезы сосудов: сверху — вена чуть ниже веточек аорты, по бокам, снизу
const ends = (x, y, z) => max(y - (x < -0.36 ? 1.46 : 1.74), abs(x) - 1.05, z < 0 && x < -0.2 && x > -0.75 ? -0.72 - y : -9);
const solid = (x, y, z) => { const o = outer(x, y, z); return o > 0.12 ? o : smax(smax(o, -min(rightIn(x, y, z), leftIn(x, y, z)), 0.025), ends(x, y, z), 0.02); };
// лёгочный ствол остаётся целым — видно, как синяя кровь уходит из желудочка к лёгким
const trunk = (x, y, z) => max(TR(x, y, z) - 0.012, 0.07 - y - 0.3 * x);
const back = (x, y, z) => { const s = solid(x, y, z); return smax(s, min(z - CUT, trunk(x, y, z)), 0.012); };
const front = (x, y, z) => { const s = solid(x, y, z); return smax(s, -min(z - CUT, trunk(x, y, z)) + 0.004, 0.012); };

function shade(x, y, z, nx, ny, nz) {
  const m = muscle(x, y, z), r = RED(x, y, z), b = BLUE(x, y, z), inR = rightIn(x, y, z), inL = leftIn(x, y, z), o = outer(x, y, z), vent = 1 - smoothstep(-0.05, 0.42, y);
  const deep = o < -0.02, end = deep && ends(x, y, z) > -0.012, isCut = deep && !end && min(inR, inL) > 0.008 && (abs(z - CUT) < 0.02 && abs(nz) > 0.7 || abs(trunk(x, y, z)) < 0.02);
  const vessel = min(r, b) < m, red = r < b;
  if (end && vessel) { const big = min(inR, inL) < 0.03; return { part: red ? (abs(x) > 0.62 ? 'pveins' : 'aorta') : 'vein', color: big ? (red ? C.redIn : C.blueIn) : min(r, b) < -0.04 ? (red ? C.redIn : C.blueIn) : red ? C.redCut : C.blueCut, w: 0 }; }
  if (deep && !isCut && min(inR, inL) < 0.03) {
    const right = inR < inL, atrium = right ? cRA(x, y, z) < cRV(x, y, z) : cLA(x, y, z) < cLV(x, y, z), color = right ? C.blueIn : C.redIn;
    if (m > -0.01) return { part: right ? (CAVA(x, y, z) < TR(x, y, z) ? 'vein' : 'pulm') : 'aorta', color, w: 0 };
    return { part: atrium ? (right ? 'ra' : 'la') : right ? 'rv' : 'lv', color, w: atrium ? 0 : vent };
  }
  if (vessel) {
    const part = red ? (PV(x, y, z) < min(AO(x, y, z), BR(x, y, z)) ? 'pveins' : 'aorta') : CAVA(x, y, z) < min(TR(x, y, z), PR(x, y, z)) ? 'vein' : 'pulm';
    return { part, color: isCut ? (red ? C.redCut : C.blueCut) : red ? C.red : C.blue, w: 0 };
  }
  if (z > CUT - 0.01 && TR(x, y, z) < 0.022 && y < 0.6 && y + 0.3 * x > 0.03) return { part: 'pulm', color: isCut && TR(x, y, z) < -0.01 ? C.blueCut : C.blue, w: 0 };
  if (isCut) return { part: inR < inL ? 'wallR' : 'wallL', color: mix3(C.cut, C.muscle, 0.22 * clamp(noise(x * 14, y * 14, 0) + 0.4)), w: vent };
  if (cor(x, y, z) < 0.008) return { part: 'coronary', color: C.red, w: vent };
  if (veins(x, y, z) < 0.008) return { part: 'coronary', color: C.blue, w: vent };
  let color = mix3(C.muscle, C.muscleR, smoothstep(-0.12, 0.12, lv(x, y, z) - rv(x, y, z)));
  const groove = 1 - smoothstep(0, 0.1, abs(min(ra(x, y, z), la(x, y, z)) - min(lv(x, y, z), rv(x, y, z))));
  color = mix3(color, C.fat, groove * 0.8 * smoothstep(-0.25, 0.4, noise(x * 5, y * 5, z * 5)));
  return { part: 'muscle', color, w: vent };
}

export default h => ({ pieces: {
  back: sculpt(back, shade, [[-1.12, -1.3, -0.95], [1.12, 1.82, 0.62]], h), front: sculpt(front, shade, [[-1.12, -1.3, CUT - 3 * h], [1.12, 1.82, 0.85]], h) } });
